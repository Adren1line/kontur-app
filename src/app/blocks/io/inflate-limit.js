/**
 * io/inflate-limit.js
 *
 * Decompression with a limit (SEC-15): a file that unpacks into more than the limit or more than it declares is refused
 * while it is being read, before the memory is spent (a «zip bomb» in a .kontur chunk or an .ifczip).
 */
/** Limit of what one compressed part of a file may unpack into, bytes. */
const INFLATE_MAX = 200 * 1024 * 1024;
/**
 * Unpacks u8 ('deflate-raw' by default) by streaming: throws when the output passes `max` or the declared length `want`
 * (when given, the output must also end exactly at it). Returns a Uint8Array.
 */
export async function inflateLimited(u8, want, max = INFLATE_MAX, format = 'deflate-raw') {
  if (typeof DecompressionStream !== 'function') throw new Error('В этом браузере нет распаковки');
  const lim = want != null && want >= 0 ? Math.min(max, want) : max;
  const rd = new Blob([u8]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > lim) {
      rd.cancel().catch(() => {}); // not awaited: the pipe may never settle a cancel
      throw new Error(
        n > max ? 'Файл распаковывается больше чем в 200 МБ — открытие остановлено' : 'Файл повреждён: размер данных'
      );
    }
    parts.push(value);
  }
  if (want != null && n !== want) throw new Error('Файл повреждён: размер данных');
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

