/* 搜打撤逐页地形：只复用普通模式的褶皱墙与抠洞；相邻页仅绘制静态暗色缓存。 */
(() => {
  'use strict';
  const C = EXTRACTION_CONFIG;
  const world = { left: -C.pageWidth / 2, top: -C.pageHeight / 2, right: C.pageWidth / 2,
    bottom: C.pageHeight / 2, width: C.pageWidth, height: C.pageHeight };
  const caches = new Map();
  let currentId = '', runSeed = 0, ownInk = null;
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h | 0;
  }
  function seedFor(id) { return hash(String(runSeed) + ':terrain:' + id); }
  function configure(id) {
    TerrainRuntime.configure({ world, stage: 1, seed: seedFor(id), ownInk });
  }
  function makeCache(id) {
    const key = String(runSeed) + ':' + id;
    if (caches.has(key)) return caches.get(key);
    configure(id);
    const scale = 0.36, canvas = document.createElement('canvas');
    canvas.width = Math.ceil(C.pageWidth * scale); canvas.height = Math.ceil(C.pageHeight * scale);
    const g = canvas.getContext('2d');
    g.setTransform(scale, 0, 0, scale, -world.left * scale, -world.top * scale);
    g.fillStyle = '#f5f1e6'; g.fillRect(world.left, world.top, world.width, world.height);
    g.strokeStyle = 'rgba(90,150,200,0.2)'; g.lineWidth = 1.4;
    for (let y = world.top + 42; y < world.bottom; y += 42) {
      g.beginPath(); g.moveTo(world.left, y); g.lineTo(world.right, y); g.stroke();
    }
    TerrainRuntime.drawBase(g); TerrainRuntime.drawForeground(g);
    const entry = { canvas, snapshot: TerrainRuntime.snapshot() };
    caches.set(key, entry);
    return entry;
  }
  function activate(id, seed, inkQuery) {
    currentId = id; runSeed = seed; ownInk = inkQuery;
    configure(id);
    const page = C.pages.find(p => p.id === id);
    const neighbors = C.pages.filter(p => Math.abs(p.row - page.row) + Math.abs(p.col - page.col) === 1);
    for (const neighbor of neighbors) makeCache(neighbor.id);
    configure(id);
    return TerrainRuntime.snapshot();
  }
  function drawAdjacent(g) {
    if (!currentId) return;
    const page = C.pages.find(p => p.id === currentId);
    for (const neighbor of C.pages) {
      const dc = neighbor.col - page.col, dr = neighbor.row - page.row;
      if (Math.abs(dc) + Math.abs(dr) !== 1) continue;
      const cached = makeCache(neighbor.id), dx = dc * (C.pageWidth + C.pageGap), dy = dr * (C.pageHeight + C.pageGap);
      g.save(); g.globalAlpha = 0.9;
      g.drawImage(cached.canvas, world.left + dx, world.top + dy, world.width, world.height);
      g.globalAlpha = 0.64; g.fillStyle = '#242b3b';
      g.fillRect(world.left + dx, world.top + dy, world.width, world.height);
      g.globalAlpha = 0.62; g.strokeStyle = '#172037'; g.lineWidth = 4;
      g.strokeRect(world.left + dx, world.top + dy, world.width, world.height);
      g.fillStyle = '#d8d8d2'; g.textAlign = 'center'; g.font = 'bold 26px sans-serif';
      g.fillText(neighbor.id + ' · 未进入', dx, dy + 34);
      g.restore();
    }
  }
  function safe(point, radius, reference) {
    return TerrainRuntime.findSafe(point.x, point.y, radius || 12, reference || null);
  }
  window.ExtractionTerrain = { activate, drawAdjacent, safe, seedFor,
    snapshot: () => TerrainRuntime.snapshot(),
    clear() { caches.clear(); currentId = ''; } };
})();
