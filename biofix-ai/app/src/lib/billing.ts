import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import type { ProductSubscriptionAndroid, Purchase } from 'expo-iap';
import { ApiError, type Api } from './api';
import type { Me } from './types';

type Iap = typeof import('expo-iap');

export const playBillingSupported =
  Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let mod: Iap | null | undefined;
function iap(): Iap | null {
  if (!playBillingSupported) return null;
  if (mod === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('expo-iap') as Iap;
    } catch {
      mod = null;
    }
  }
  return mod;
}

export interface PlayPrices {
  subs: Record<string, Record<string, string>>;
  packs: Record<string, string>;
}

interface Session { api: Api; userId: string; catalog: Me['billing']; onMe: (me: Me) => void }
type Waiter = { resolve: () => void; reject: (e: unknown) => void };

let session: Session | null = null;
let connected = false;
let listeners: { remove(): void }[] = [];
const waiters = new Map<string, Waiter>();

const isOurs = (productId: string) =>
  !!session && (Object.values(session.catalog.subs).includes(productId) || session.catalog.packs.some((p) => p.productId === productId));
const isPack = (productId: string) => !!session?.catalog.packs.some((p) => p.productId === productId);

function settleWaiter(productId: string, error?: unknown) {
  const w = waiters.get(productId);
  if (!w) return;
  waiters.delete(productId);
  if (error === undefined) w.resolve();
  else w.reject(error);
}

async function deliver(purchase: Purchase): Promise<void> {
  const m = iap();
  const s = session;
  if (!m || !s || !isOurs(purchase.productId)) return;
  const token = purchase.purchaseToken;
  if (!token) return;
  if (purchase.purchaseState !== 'purchased') {
    settleWaiter(purchase.productId, new ApiError('purchase_pending'));
    return;
  }
  const pack = isPack(purchase.productId);
  try {
    const r = await s.api.post<{ me: Me }>(pack ? '/billing/google/points' : '/billing/google/subscription', {
      productId: purchase.productId, purchaseToken: token,
    });
    s.onMe(r.me);
    await m.finishTransaction({ purchase, isConsumable: pack }).catch(() => { });
    settleWaiter(purchase.productId);
  } catch (e) {
    settleWaiter(purchase.productId, e);
  }
}

function onError(e: { productId?: string | null }) {
  const m = iap();
  const cancelled = !!m && m.isUserCancelledError(e);
  const err = new ApiError(cancelled ? 'cancelled' : 'store_error');
  if (e.productId) settleWaiter(e.productId, err);
  else [...waiters.keys()].forEach((k) => settleWaiter(k, err));
}

export async function startBilling(s: Session): Promise<void> {
  stopBilling();
  session = s;
  const m = iap();
  if (!m || !s.catalog.google) return;
  listeners = [m.purchaseUpdatedListener((p) => { void deliver(p); }), m.purchaseErrorListener(onError)];
  try {
    await m.initConnection();
    if (session !== s) return;
    connected = true;
    await restorePurchases();
  } catch {
    if (session === s) stopBilling();
  }
}

export function stopBilling() {
  listeners.forEach((l) => l.remove());
  listeners = [];
  if (connected) iap()?.endConnection().catch(() => {});
  connected = false;
  session = null;
  [...waiters.keys()].forEach((k) => settleWaiter(k, new ApiError('cancelled')));
}

export const billingReady = () => connected && !!session;

export async function restorePurchases(): Promise<number> {
  const m = iap();
  if (!m || !connected) return 0;
  const owned = (await m.getAvailablePurchases()).filter((p) => isOurs(p.productId));
  for (const p of owned) await deliver(p);
  return owned.length;
}

export async function loadPrices(): Promise<PlayPrices> {
  const out: PlayPrices = { subs: {}, packs: {} };
  const m = iap();
  const s = session;
  if (!m || !s || !connected) return out;
  try {
    const subs = (await m.fetchProducts({ skus: Object.values(s.catalog.subs), type: 'subs' })) ?? [];
    for (const p of subs as ProductSubscriptionAndroid[]) {
      out.subs[p.id] = {};
      for (const o of p.subscriptionOffers ?? []) {
        const base = o.basePlanIdAndroid;
        if (base && (out.subs[p.id][base] === undefined || (o.pricingPhasesAndroid?.pricingPhaseList.length ?? 1) === 1)) {
          out.subs[p.id][base] = o.displayPrice;
        }
      }
    }
    const packs = (await m.fetchProducts({ skus: s.catalog.packs.map((p) => p.productId), type: 'in-app' })) ?? [];
    for (const p of packs) out.packs[p.id] = p.displayPrice;
  } catch { }
  return out;
}

function waitFor(productId: string): Promise<void> {
  settleWaiter(productId, new ApiError('cancelled'));
  return new Promise<void>((resolve, reject) => waiters.set(productId, { resolve, reject }));
}

export async function buySubscription(productId: string, basePlanId: string): Promise<void> {
  const m = iap();
  const s = session;
  if (!m || !s || !connected) throw new ApiError('store_error');

  const products = ((await m.fetchProducts({ skus: [productId], type: 'subs' })) ?? []) as ProductSubscriptionAndroid[];
  const product = products.find((p) => p.id === productId);
  const offers = (product?.subscriptionOffers ?? []).filter((o) => o.basePlanIdAndroid === basePlanId && o.offerTokenAndroid);
  const offer = offers.find((o) => (o.pricingPhasesAndroid?.pricingPhaseList.length ?? 1) === 1) ?? offers[0];
  if (!offer?.offerTokenAndroid) throw new ApiError('no_product');

  const subIds = Object.values(s.catalog.subs);
  const current = (await m.getAvailablePurchases()).find((p) => subIds.includes(p.productId) && p.purchaseToken);
  if (current && current.productId === productId && current.currentPlanId === basePlanId) {
    const done = waitFor(productId);
    void deliver(current);
    return done;
  }

  const done = waitFor(productId);
  try {
    await m.requestPurchase({
      type: 'subs',
      request: {
        google: {
          skus: [productId],
          subscriptionOffers: [{ sku: productId, offerToken: offer.offerTokenAndroid }],
          obfuscatedAccountId: s.userId,
          ...(current?.purchaseToken
            ? {
              purchaseToken: current.purchaseToken,
              subscriptionProductReplacementParams: { oldProductId: current.productId, replacementMode: 'with-time-proration' as const },
            }
            : {}),
        },
      },
    });
  } catch (e) {
    settleWaiter(productId, new ApiError(m.isUserCancelledError(e) ? 'cancelled' : 'store_error'));
  }
  return done;
}

export async function buyPack(productId: string): Promise<void> {
  const m = iap();
  const s = session;
  if (!m || !s || !connected) throw new ApiError('store_error');
  const done = waitFor(productId);
  try {
    await m.requestPurchase({
      type: 'in-app',
      request: { google: { skus: [productId], obfuscatedAccountId: s.userId } },
    });
  } catch (e) {
    settleWaiter(productId, new ApiError(m.isUserCancelledError(e) ? 'cancelled' : 'store_error'));
  }
  return done;
}

export const manageSubscriptionUrl = (productId: string, packageName: string) =>
  `https://play.google.com/store/account/subscriptions?sku=${encodeURIComponent(productId)}&package=${encodeURIComponent(packageName)}`;
