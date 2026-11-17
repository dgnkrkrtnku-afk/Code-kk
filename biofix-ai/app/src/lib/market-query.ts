let pending: string | null = null;
export const setPendingMarketQuery = (q: string) => { pending = q; };
export const takePendingMarketQuery = () => { const q = pending; pending = null; return q; };
