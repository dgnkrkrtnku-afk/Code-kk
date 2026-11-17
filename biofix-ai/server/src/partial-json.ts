export function parsePartialJson(src: string): unknown {
  const closers: string[] = [];
  let inStr = false;
  let esc = false;
  let keyStr = false;
  let expectKey = false;
  let safe = -1;
  let safeClose = '';
  const close = () => closers.slice().reverse().join('');
  const mark = (i: number) => { safe = i; safeClose = close(); };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') { inStr = false; if (!keyStr) mark(i + 1); }
      continue;
    }
    switch (ch) {
      case '"': inStr = true; keyStr = expectKey; break;
      case '{': closers.push('}'); expectKey = true; mark(i + 1); break;
      case '[': closers.push(']'); expectKey = false; mark(i + 1); break;
      case '}': case ']': closers.pop(); expectKey = false; mark(i + 1); break;
      case ':': expectKey = false; break;
      case ',': mark(i); expectKey = closers[closers.length - 1] === '}'; break;
      default:
    }
  }

  const tryParse = (t: string): unknown => { try { return JSON.parse(t) as unknown; } catch { return undefined; } };
  if (inStr && !keyStr) {
    let body = esc ? src.slice(0, -1) : src;
    const m = /\\u[0-9a-fA-F]{0,3}$/.exec(body);
    if (m) {
      let slashes = 0;
      for (let j = m.index; j >= 0 && body[j] === '\\'; j--) slashes++;
      if (slashes % 2 === 1) body = body.slice(0, m.index);
    }
    const v = tryParse(body + '"' + close());
    if (v !== undefined) return v;
  } else if (!inStr) {
    const v = tryParse(src + close());
    if (v !== undefined) return v;
  }
  return safe < 0 ? undefined : tryParse(src.slice(0, safe) + safeClose);
}
