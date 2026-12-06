/* 写实木桌刻字：固定世界坐标，纸张与抠洞缓存共用同一张透明纹理。 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.DeskEngravingRuntime = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const SOURCE = 'assets/desk-engravings.png';
  const WIDTH = 1030, HEIGHT = 340;
  // 与 1280×720、ZOOM 1.3 的示意稿对齐；右侧另一处位于纸张外。
  const PLACEMENTS = Object.freeze([
    Object.freeze({ x: -45, y: 35, w: 475, h: 157, alpha: 0.96 }),
    Object.freeze({ x: 510, y: 120, w: 475, h: 157, alpha: 0.90 })
  ]);
  let image = null, requested = false, loaded = false, drawCount = 0;
  const listeners = [];

  function request() {
    if (requested || typeof Image === 'undefined') return;
    requested = true;
    image = new Image();
    image.onload = () => {
      loaded = true;
      while (listeners.length) listeners.shift()();
    };
    image.onerror = () => { loaded = false; };
    image.src = SOURCE;
  }
  function ready() {
    request();
    return !!(loaded && image && image.complete && image.naturalWidth > 0);
  }
  function onReady(listener) {
    if (typeof listener !== 'function') return;
    if (ready()) listener();
    else listeners.push(listener);
  }
  function draw(ctx) {
    if (!ctx || typeof ctx.drawImage !== 'function') return false;
    if (!ready()) return false;
    ctx.save();
    for (const p of PLACEMENTS) {
      ctx.globalAlpha = p.alpha;
      ctx.drawImage(image, p.x, p.y, p.w, p.h);
      drawCount++;
    }
    ctx.restore();
    return true;
  }
  function snapshot() {
    return { source: SOURCE, requested, ready: ready(), width: WIDTH, height: HEIGHT,
      drawCount, placements: PLACEMENTS.map(p => Object.assign({}, p)) };
  }

  return { request, ready, onReady, draw, snapshot };
});
