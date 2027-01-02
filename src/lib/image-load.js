// Timeout-guarded image loader (local assets, or CORS-enabled remote photos).
export function loadImage(src, opts = {}) {
  const { timeoutMs = 6000, crossOrigin } = opts;
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    let done = false;
    let timer = null;
    const finish = (val) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve(val);
    };
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.decoding = 'async';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    timer = setTimeout(() => finish(null), timeoutMs);
    img.src = src;
  });
}
