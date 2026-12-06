/* 全关卡纸面地形：局内种子派生、无模板随机场、圆形碰撞、缓存 A* 与抛射物挡弹。 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TerrainRuntime = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const COLS = 20, ROWS = 28, COUNT = COLS * ROWS;
  const TYPE = Object.freeze({ NORMAL: 0, HOLE: 1, CURL: 2, WAX: 3, FRAGILE: 4 });
  const TYPE_NAME = ['normal', 'hole', 'curl', 'wax', 'fragile'];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let world = { left: -475, top: -671, width: 950, height: 1342 };
  let cw = world.width / COLS, ch = world.height / ROWS;
  let cells = new Uint8Array(COUNT);
  let enabled = false, currentSeed = 0, currentStage = 1, runSeed = 0, ownInk = null, spawn = { x: 0, y: 0 };
  const images = Object.create(null);
  let imagesRequested = false;
  let regions = [], regionByCell = new Int32Array(COUNT), masks = new Uint8Array(COUNT);
  let underCache = null, overCache = null, cacheDirty = true, paperShadowCache = null;
  const CACHE_SCALE = 1.25, PAPER_SHADOW_PAD = 32;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hash(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function noise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), tx = smooth(x - xi), ty = smooth(y - yi);
    const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed);
    const c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  }
  function field(x, y, seed) {
    // 墙体保留适中的轮廓变化；抠洞使用更完整的独立大区域。
    return noise(x / 3.5, y / 3.5, seed) * 0.55 + noise(x / 1.55, y / 1.55, seed + 977) * 0.45;
  }
  function broadField(x, y, seed) {
    return noise(x / 5.8, y / 5.8, seed) * 0.82 + noise(x / 2.4, y / 2.4, seed + 977) * 0.18;
  }
  function idx(c, r) { return r * COLS + c; }
  function valid(c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS; }
  function center(i) { return { x: world.left + (i % COLS + 0.5) * cw, y: world.top + (Math.floor(i / COLS) + 0.5) * ch }; }
  function cellAt(x, y) {
    const c = Math.floor((x - world.left) / cw), r = Math.floor((y - world.top) / ch);
    return valid(c, r) ? idx(c, r) : -1;
  }
  function cellTypeAt(x, y) { const i = cellAt(x, y); return i < 0 ? TYPE.HOLE : cells[i]; }
  function randomSeed() {
    if (typeof location !== 'undefined') {
      const raw = new URLSearchParams(location.search).get('terrainSeed');
      if (raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw) | 0;
    }
    return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
  }

  function components(passable) {
    const label = new Int32Array(COUNT); label.fill(-1);
    const groups = [], queue = new Int32Array(COUNT);
    for (let s = 0; s < COUNT; s++) {
      if (label[s] >= 0 || !passable(s)) continue;
      const id = groups.length, group = [];
      let head = 0, tail = 0; queue[tail++] = s; label[s] = id;
      while (head < tail) {
        const cur = queue[head++]; group.push(cur);
        const c = cur % COLS, r = Math.floor(cur / COLS);
        for (let k = 0; k < 4; k++) {
          const nc = c + DIRS[k][0], nr = r + DIRS[k][1];
          if (!valid(nc, nr)) continue;
          const ni = idx(nc, nr);
          if (label[ni] < 0 && passable(ni)) { label[ni] = id; queue[tail++] = ni; }
        }
      }
      groups.push(group);
    }
    return { label, groups };
  }

  // 用加权最短路做最小清障；只清除路径上的格子，不生成预设主路或房间。
  function repairConnection(from, to) {
    const g = new Float64Array(COUNT); g.fill(Infinity);
    const came = new Int32Array(COUNT); came.fill(-1);
    const open = [from], closed = new Uint8Array(COUNT); g[from] = 0;
    while (open.length) {
      let bestAt = 0, bestScore = Infinity;
      for (let n = 0; n < open.length; n++) {
        const i = open[n], c = i % COLS, r = Math.floor(i / COLS);
        const tc = to % COLS, tr = Math.floor(to / COLS);
        const score = g[i] + Math.abs(c - tc) + Math.abs(r - tr);
        if (score < bestScore) { bestScore = score; bestAt = n; }
      }
      const cur = open.splice(bestAt, 1)[0];
      if (cur === to) {
        let p = cur;
        while (p !== from && p >= 0) { if (cells[p] === TYPE.HOLE || cells[p] === TYPE.CURL) cells[p] = TYPE.NORMAL; p = came[p]; }
        return;
      }
      if (closed[cur]) continue; closed[cur] = 1;
      const c = cur % COLS, r = Math.floor(cur / COLS);
      for (let k = 0; k < 4; k++) {
        const nc = c + DIRS[k][0], nr = r + DIRS[k][1]; if (!valid(nc, nr)) continue;
        const ni = idx(nc, nr); if (closed[ni]) continue;
        const cost = (cells[ni] === TYPE.HOLE || cells[ni] === TYPE.CURL) ? 18 : 1;
        const ng = g[cur] + cost;
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; if (!open.includes(ni)) open.push(ni); }
      }
    }
  }

  function buildRegions() {
    regions = []; regionByCell = new Int32Array(COUNT); regionByCell.fill(-1); masks = new Uint8Array(COUNT);
    for (let s = 0; s < COUNT; s++) {
      if (cells[s] === TYPE.NORMAL || regionByCell[s] >= 0) continue;
      const id = regions.length, type = cells[s], queue = [s], group = [];
      regionByCell[s] = id;
      for (let head = 0; head < queue.length; head++) {
        const cur = queue[head]; group.push(cur);
        const c = cur % COLS, r = Math.floor(cur / COLS);
        for (let k = 0; k < 4; k++) {
          const nc = c + DIRS[k][0], nr = r + DIRS[k][1]; if (!valid(nc, nr)) continue;
          const ni = idx(nc, nr);
          if (cells[ni] === type && regionByCell[ni] < 0) { regionByCell[ni] = id; queue.push(ni); }
        }
      }
      const region = { id, type, cells: group, variant: Math.floor(hash(id, type, currentSeed + 3301) * 3), loops: [] };
      regions.push(region);
    }
    for (let i = 0; i < COUNT; i++) {
      const id = regionByCell[i]; if (id < 0) continue;
      const c = i % COLS, r = Math.floor(i / COLS);
      if (r > 0 && regionByCell[i - COLS] === id) masks[i] |= 1;
      if (c < COLS - 1 && regionByCell[i + 1] === id) masks[i] |= 2;
      if (r < ROWS - 1 && regionByCell[i + COLS] === id) masks[i] |= 4;
      if (c > 0 && regionByCell[i - 1] === id) masks[i] |= 8;
    }
    for (const region of regions) region.loops = traceRegionLoops(region);
    paperShadowCache = null;
    cacheDirty = true;
  }

  // 沿区域外边追踪轮廓；内部共享边根本不会进入轮廓。
  function traceRegionLoops(region) {
    const edges = new Map();
    const add = (x0, y0, x1, y1, dir) => {
      const key = x0 + ',' + y0;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push({ to: x1 + ',' + y1, x: x1, y: y1, dir });
    };
    for (const i of region.cells) {
      const c = i % COLS, r = Math.floor(i / COLS), id = region.id;
      if (r === 0 || regionByCell[i - COLS] !== id) add(c, r, c + 1, r, 0);
      if (c === COLS - 1 || regionByCell[i + 1] !== id) add(c + 1, r, c + 1, r + 1, 1);
      if (r === ROWS - 1 || regionByCell[i + COLS] !== id) add(c + 1, r + 1, c, r + 1, 2);
      if (c === 0 || regionByCell[i - 1] !== id) add(c, r + 1, c, r, 3);
    }
    const loops = [];
    while (edges.size) {
      const start = edges.keys().next().value; let current = start, previousDir = -1, firstDir = -1;
      const points = []; let closed = false;
      for (let guard = 0; guard < 4096; guard++) {
        const candidates = edges.get(current); if (!candidates || !candidates.length) break;
        let choice = 0, choiceScore = -1;
        for (let k = 0; k < candidates.length; k++) {
          const relative = previousDir < 0 ? 0 : (candidates[k].dir - previousDir + 4) % 4;
          const score = previousDir < 0 ? 1 : (relative === 1 ? 4 : (relative === 0 ? 3 : (relative === 3 ? 2 : 1)));
          if (score > choiceScore) { choiceScore = score; choice = k; }
        }
        const edge = candidates.splice(choice, 1)[0]; if (!candidates.length) edges.delete(current);
        if (firstDir < 0) firstDir = edge.dir;
        const parts = current.split(','), x0 = Number(parts[0]), y0 = Number(parts[1]);
        const wx0 = world.left + x0 * cw, wy0 = world.top + y0 * ch;
        // 只标记真正的网格拐角；边上的手抖采样点仍保持直线，避免把纸笔质感整体抹圆。
        points.push({ x: wx0, y: wy0, corner: previousDir >= 0 && edge.dir !== previousDir });
        const wx1 = world.left + edge.x * cw, wy1 = world.top + edge.y * ch;
        const dx = wx1 - wx0, dy = wy1 - wy0;
        const onPaperEdge = region.type === TYPE.HOLE && (
          (edge.dir === 0 && y0 === 0) || (edge.dir === 1 && x0 === COLS) ||
          (edge.dir === 2 && y0 === ROWS) || (edge.dir === 3 && x0 === 0));
        for (const t of [0.33, 0.67]) {
          const jitter = 1.2 + hash(Math.round(wx0 * 3 + t * 100), Math.round(wy0 * 3), currentSeed + region.id * 17) * 2.4;
          const normals = [[0, 1], [-1, 0], [0, -1], [1, 0]][edge.dir];
          // 贯通纸边的洞口向外溢出，避免手绘抖动在纸边留下发丝级白纸。
          const offset = onPaperEdge ? -8 : jitter;
          points.push({ x: wx0 + dx * t + normals[0] * offset, y: wy0 + dy * t + normals[1] * offset });
        }
        previousDir = edge.dir; current = edge.to;
        if (current === start) { closed = true; break; }
      }
      if (closed && points.length >= 4) {
        points[0].corner = previousDir >= 0 && firstDir !== previousDir;
        if (region.type === TYPE.HOLE) for (const point of points) {
          if (point.x === world.left) point.x -= 8;
          else if (point.x === world.right) point.x += 8;
          if (point.y === world.top) point.y -= 8;
          else if (point.y === world.bottom) point.y += 8;
        }
        loops.push(points);
      }
    }
    return loops;
  }

  function oneCellPockets() {
    // 一格宽、两头封闭、整侧被同一方向障碍夹住的 C/U 形凹槽。
    // 凹槽可以有多格长，因此不能只检查“一个格子有三面障碍”。
    const blocked = i => cells[i] === TYPE.HOLE || cells[i] === TYPE.CURL;
    const open = (c, r) => valid(c, r) && cells[idx(c, r)] === TYPE.NORMAL;
    const shut = (c, r) => valid(c, r) && blocked(idx(c, r));
    const pockets = [];
    for (let c = 0; c < COLS; c++) for (const side of [-1, 1]) {
      let r = 0;
      while (r < ROWS) {
        if (!open(c, r) || !shut(c + side, r)) { r++; continue; }
        const start = r;
        while (r < ROWS && open(c, r) && shut(c + side, r)) r++;
        if (start === 0 || r >= ROWS) continue;
        const before = idx(c, start - 1), after = idx(c, r);
        if (blocked(before) && blocked(after)) pockets.push([before, after]);
      }
    }
    for (let r = 0; r < ROWS; r++) for (const side of [-1, 1]) {
      let c = 0;
      while (c < COLS) {
        if (!open(c, r) || !shut(c, r + side)) { c++; continue; }
        const start = c;
        while (c < COLS && open(c, r) && shut(c, r + side)) c++;
        if (start === 0 || c >= COLS) continue;
        const before = idx(start - 1, r), after = idx(c, r);
        if (blocked(before) && blocked(after)) pockets.push([before, after]);
      }
    }
    return pockets;
  }

  function simplifyTerrain() {
    const blocked = i => cells[i] === TYPE.HOLE || cells[i] === TYPE.CURL;
    // 小区域优先并入完全包围它的另一种障碍，否则还原为正常纸面。
    for (let pass = 0; pass < 16; pass++) {
      let changed = false;
      for (const type of [TYPE.HOLE, TYPE.CURL]) {
        const groups = components(i => cells[i] === type).groups;
        for (const group of groups) {
          if (group.length >= (type === TYPE.HOLE ? 6 : 3)) continue;
          let normalEdges = 0, otherEdges = 0;
          const other = type === TYPE.HOLE ? TYPE.CURL : TYPE.HOLE;
          for (const i of group) {
            const c = i % COLS, r = Math.floor(i / COLS);
            for (let k = 0; k < 4; k++) {
              const nc = c + DIRS[k][0], nr = r + DIRS[k][1]; if (!valid(nc, nr)) continue;
              const nt = cells[idx(nc, nr)];
              if (nt === TYPE.NORMAL) normalEdges++; else if (nt === other) otherEdges++;
            }
          }
          const replacement = normalEdges === 0 && otherEdges > 0 ? other : TYPE.NORMAL;
          for (const i of group) cells[i] = replacement;
          changed = true;
        }
      }
      // 单格死路：打开最容易回到主空间的一侧，而不是封死里面的角色。
      for (let i = 0; i < COUNT; i++) {
        if (blocked(i)) continue;
        const c = i % COLS, r = Math.floor(i / COLS), sides = [];
        for (let k = 0; k < 4; k++) {
          const nc = c + DIRS[k][0], nr = r + DIRS[k][1]; if (!valid(nc, nr)) continue;
          const ni = idx(nc, nr); if (blocked(ni)) sides.push(ni);
        }
        if (sides.length < 3) continue;
        let best = sides[0], bestScore = -Infinity;
        for (const candidate of sides) {
          const cc = candidate % COLS, cr = Math.floor(candidate / COLS);
          let exits = 0;
          for (let k = 0; k < 4; k++) {
            const nc = cc + DIRS[k][0], nr = cr + DIRS[k][1];
            if (valid(nc, nr) && !blocked(idx(nc, nr))) exits++;
          }
          const score = exits * 10 + hash(candidate, pass, currentSeed + 9011);
          if (score > bestScore) { bestScore = score; best = candidate; }
        }
        cells[best] = TYPE.NORMAL; changed = true;
      }
      // 一格宽的多格 C/U 凹槽：打开一个端帽，保留其余地形轮廓。
      for (const pocket of oneCellPockets()) {
        let best = -1, bestScore = -Infinity;
        for (const candidate of pocket) {
          if (!blocked(candidate)) continue;
          const cc = candidate % COLS, cr = Math.floor(candidate / COLS);
          let exits = 0;
          for (let k = 0; k < 4; k++) {
            const nc = cc + DIRS[k][0], nr = cr + DIRS[k][1];
            if (valid(nc, nr) && !blocked(idx(nc, nr))) exits++;
          }
          const score = exits * 10 + hash(candidate, pass, currentSeed + 9137);
          if (score > bestScore) { bestScore = score; best = candidate; }
        }
        if (best >= 0) { cells[best] = TYPE.NORMAL; changed = true; }
      }
      if (!changed) break;
    }
  }

  function ensureTerrainVariety() {
    const isBlocked = () => cells.map(v => v === TYPE.HOLE || v === TYPE.CURL);
    for (const spec of [{ type: TYPE.HOLE, salt: 101 }, { type: TYPE.CURL, salt: 2003 }]) {
      if (cells.includes(spec.type)) continue;
      let best = null, bestScore = -Infinity;
      // 缺口至少保留六格，避免随后的清理把补出的整片区域再次删掉。
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const vertical of [false, true]) {
        let group;
        if (spec.type === TYPE.HOLE) {
          if (c + 1 >= COLS || r + 2 >= ROWS) continue;
          group = [0, 1, 2].flatMap(n => [idx(c, r + n), idx(c + 1, r + n)]);
        } else {
          if ((!vertical && c + 2 >= COLS) || (vertical && r + 2 >= ROWS)) continue;
          group = [0, 1, 2].map(n => idx(c + (vertical ? 0 : n), r + (vertical ? n : 0)));
        }
        if (group.some(i => cells[i] !== TYPE.NORMAL)) continue;
        for (const i of group) cells[i] = spec.type;
        const blocked = isBlocked(); let deadEnds = 0, value = 0;
        for (let i = 0; i < COUNT; i++) {
          if (blocked[i]) continue;
          const cc = i % COLS, rr = Math.floor(i / COLS); let sides = 0;
          for (let k = 0; k < 4; k++) {
            const nc = cc + DIRS[k][0], nr = rr + DIRS[k][1];
            if (valid(nc, nr) && blocked[idx(nc, nr)]) sides++;
          }
          if (sides >= 3) deadEnds++;
        }
        deadEnds += oneCellPockets().length;
        for (const i of group) {
          value += field(i % COLS + 0.37, Math.floor(i / COLS) + 0.61, currentSeed + spec.salt);
          cells[i] = TYPE.NORMAL;
        }
        const score = value - deadEnds * 100;
        if (score > bestScore) { bestScore = score; best = group; }
      }
      if (best) for (const i of best) cells[i] = spec.type;
    }
  }

  function connectEdgeHoles() {
    // 距纸边仅一格的洞口直接贯通边缘，避免留下狭长、难以使用的纸条。
    const source = cells.slice();
    for (let i = 0; i < COUNT; i++) {
      if (source[i] !== TYPE.HOLE) continue;
      const c = i % COLS, r = Math.floor(i / COLS);
      if (c === 1) cells[idx(0, r)] = TYPE.HOLE;
      if (c === COLS - 2) cells[idx(COLS - 1, r)] = TYPE.HOLE;
      if (r === 1) cells[idx(c, 0)] = TYPE.HOLE;
      if (r === ROWS - 2) cells[idx(c, ROWS - 1)] = TYPE.HOLE;
    }
  }

  function clearThinPaperStrips() {
    // 连通修复若重新补上了纸边，则取消这一格洞口；只打开纸面，不会切断通路。
    for (let pass = 0; pass < COUNT; pass++) {
      let changed = false;
      for (let i = 0; i < COUNT; i++) {
        if (cells[i] !== TYPE.HOLE) continue;
        const c = i % COLS, r = Math.floor(i / COLS);
        const thinLeft = c === 1 && cells[idx(0, r)] !== TYPE.HOLE;
        const thinRight = c === COLS - 2 && cells[idx(COLS - 1, r)] !== TYPE.HOLE;
        const thinTop = r === 1 && cells[idx(c, 0)] !== TYPE.HOLE;
        const thinBottom = r === ROWS - 2 && cells[idx(c, ROWS - 1)] !== TYPE.HOLE;
        if (thinLeft || thinRight || thinTop || thinBottom) { cells[i] = TYPE.NORMAL; changed = true; }
      }
      if (!changed) break;
      simplifyTerrain();
    }
  }

  function generate(seed) {
    currentSeed = seed | 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = idx(c, r);
      // 首版只保留正常、抠洞、翘起；涂蜡与脆弱不进入随机地图。
      const hn = broadField(c + 0.37, r + 0.61, currentSeed + 101);
      const cn = field(c + 0.23, r + 0.41, currentSeed + 2003);
      let type = TYPE.NORMAL;
      if (hn > 0.675) type = TYPE.HOLE;
      else if (cn > 0.725) type = TYPE.CURL;
      cells[i] = type;
    }
    const normal = i => cells[i] !== TYPE.HOLE && cells[i] !== TYPE.CURL;
    let comp = components(normal);
    if (!comp.groups.length) { cells[Math.floor(COUNT / 2)] = TYPE.NORMAL; comp = components(normal); }
    comp.groups.sort((a, b) => b.length - a.length);
    const centerIndex = idx(Math.floor(COLS / 2), Math.floor(ROWS / 2));
    let root = comp.groups[0].reduce((best, i) => {
      const a = center(i), b = center(best);
      return Math.hypot(a.x, a.y) < Math.hypot(b.x, b.y) ? i : best;
    }, comp.groups[0][0]);
    // 把零散可通行碎片接回最大区域；主连通区不依赖潜墨。
    for (let n = 1; n < comp.groups.length; n++) {
      const group = comp.groups[n]; if (!group.length) continue;
      let target = root, best = Infinity;
      for (let k = 0; k < group.length; k += Math.max(1, Math.floor(group.length / 8))) {
        const a = center(group[k]);
        for (let j = 0; j < comp.groups[0].length; j += Math.max(1, Math.floor(comp.groups[0].length / 40))) {
          const b = center(comp.groups[0][j]), d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < best) { best = d; root = group[k]; target = comp.groups[0][j]; }
        }
      }
      repairConnection(root, target); root = target;
    }
    simplifyTerrain();
    ensureTerrainVariety();
    simplifyTerrain();
    // 若清理恰好吞掉整类地形，只在已验证无死路的位置补回一块。
    ensureTerrainVariety();
    // 边缘贯通、连通修复和碎块清理会相互影响，迭代到稳定后再生成轮廓。
    for (let pass = 0; pass < 8; pass++) {
      const before = cells.slice();
      connectEdgeHoles();
      comp = components(normal);
      if (!comp.groups.length) { cells[centerIndex] = TYPE.NORMAL; comp = components(normal); }
      comp.groups.sort((a, b) => b.length - a.length);
      root = comp.groups[0].reduce((best, i) => {
        const a = center(i), b = center(best);
        return Math.hypot(a.x, a.y) + Math.abs(i - centerIndex) * 0.01 < Math.hypot(b.x, b.y) + Math.abs(best - centerIndex) * 0.01 ? i : best;
      }, comp.groups[0][0]);
      // 边缘贯通可能截断细条末端；把剩余纸面碎片重新接回主连通区。
      for (let n = 1; n < comp.groups.length; n++) {
        const group = comp.groups[n]; if (!group.length) continue;
        let target = root, best = Infinity;
        for (let k = 0; k < group.length; k += Math.max(1, Math.floor(group.length / 8))) {
          const a = center(group[k]);
          for (let j = 0; j < comp.groups[0].length; j += Math.max(1, Math.floor(comp.groups[0].length / 40))) {
            const b = center(comp.groups[0][j]), d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < best) { best = d; root = group[k]; target = comp.groups[0][j]; }
          }
        }
        repairConnection(root, target); root = target;
      }
      simplifyTerrain();
      let stable = true;
      for (let i = 0; i < COUNT; i++) if (cells[i] !== before[i]) { stable = false; break; }
      if (stable) break;
    }
    clearThinPaperStrips();
    // 最后一轮碎块清理可能恰好吞掉整类地形；补回后再次应用纸边约束。
    if (!cells.includes(TYPE.HOLE) || !cells.includes(TYPE.CURL)) {
      ensureTerrainVariety();
      clearThinPaperStrips();
    }
    comp = components(normal);
    comp.groups.sort((a, b) => b.length - a.length);
    root = comp.groups[0][0];
    buildRegions();
    spawn = findSafe(0, 0, 12, null, true) || center(root);
    return cells;
  }

  function configure(options) {
    options = options || {};
    if (options.world) {
      world = Object.assign({}, world, options.world);
      cw = world.width / COLS; ch = world.height / ROWS;
    }
    ownInk = typeof options.ownInk === 'function' ? options.ownInk : null;
    currentStage = Math.max(1, options.stage === undefined ? 1 : options.stage | 0);
    enabled = true;
    generate(options.seed === undefined ? randomSeed() : options.seed);
    // 一局一个基础种子；之后每关由它派生，重复进入同一关不会重新随机。
    runSeed = (currentSeed - Math.imul(currentStage - 1, 1013904223)) | 0;
    requestImages();
    return api;
  }
  function setStage(stage) {
    const next = Math.max(1, stage | 0), changed = next !== currentStage;
    currentStage = next; enabled = true;
    if (changed) generate((runSeed + Math.imul(currentStage - 1, 1013904223)) | 0);
    return enabled;
  }
  function active() { return enabled; }
  function seed() { return currentSeed; }

  function curlInked(i) {
    if (!ownInk) return false;
    const p = center(i);
    return !!ownInk(p.x, p.y, Math.min(cw, ch) * 0.28, false);
  }
  function canOccupy(x, y, radius, options) {
    if (!enabled) return x - radius >= world.left && x + radius <= world.right && y - radius >= world.top && y + radius <= world.bottom;
    options = options || {}; radius = Math.max(1, radius || 1);
    if (x - radius < world.left || x + radius > world.right || y - radius < world.top || y + radius > world.bottom) return false;
    const c0 = clamp(Math.floor((x - radius - world.left) / cw), 0, COLS - 1);
    const c1 = clamp(Math.floor((x + radius - world.left) / cw), 0, COLS - 1);
    const r0 = clamp(Math.floor((y - radius - world.top) / ch), 0, ROWS - 1);
    const r1 = clamp(Math.floor((y + radius - world.top) / ch), 0, ROWS - 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = idx(c, r), type = cells[i];
      if (type === TYPE.HOLE) return false;
      if (type === TYPE.CURL && !(options.diving && curlInked(i))) return false;
    }
    return true;
  }
  function findSafe(x, y, radius, reference, unrestricted) {
    if (!enabled) return { x: clamp(x, world.left + radius, world.right - radius), y: clamp(y, world.top + radius, world.bottom - radius) };
    if (canOccupy(x, y, radius) && (unrestricted || !reference)) return { x, y };
    const ci = clamp(Math.floor((x - world.left) / cw), 0, COLS - 1), ri = clamp(Math.floor((y - world.top) / ch), 0, ROWS - 1);
    let best = null, bestScore = Infinity;
    for (let ring = 0; ring < Math.max(COLS, ROWS); ring++) {
      for (let r = Math.max(0, ri - ring); r <= Math.min(ROWS - 1, ri + ring); r++) for (let c = Math.max(0, ci - ring); c <= Math.min(COLS - 1, ci + ring); c++) {
        if (Math.max(Math.abs(c - ci), Math.abs(r - ri)) !== ring) continue;
        const p = center(idx(c, r)); if (!canOccupy(p.x, p.y, radius)) continue;
        if (!unrestricted && reference) {
          // 出生点必须与角色处于同一条完整网格路线，不能仅凭直线采样判定。
          const path = findPath(p.x, p.y, reference.x, reference.y, radius);
          if (!path.length) continue;
        }
        const score = Math.hypot(p.x - x, p.y - y) + (reference ? Math.hypot(p.x - reference.x, p.y - reference.y) * 0.03 : 0);
        if (score < bestScore) { bestScore = score; best = p; }
      }
      if (best) return best;
    }
    return null;
  }

  function move(entity, dx, dy, options) {
    if (!enabled) {
      const ox = entity.x, oy = entity.y, r = entity.r || 1;
      entity.x = clamp(entity.x + dx, world.left + r, world.right - r);
      entity.y = clamp(entity.y + dy, world.top + r, world.bottom - r);
      return { x: entity.x, y: entity.y, moved: Math.hypot(entity.x - ox, entity.y - oy), blocked: false };
    }
    const ox = entity.x, oy = entity.y, radius = entity.r || 1;
    const distance = Math.hypot(dx, dy), steps = Math.max(1, Math.ceil(distance / 6));
    let blocked = false;
    for (let s = 0; s < steps; s++) {
      const sx = dx / steps, sy = dy / steps;
      if (canOccupy(entity.x + sx, entity.y + sy, radius, options)) { entity.x += sx; entity.y += sy; continue; }
      blocked = true;
      if (canOccupy(entity.x + sx, entity.y, radius, options)) entity.x += sx;
      if (canOccupy(entity.x, entity.y + sy, radius, options)) entity.y += sy;
    }
    return { x: entity.x, y: entity.y, moved: Math.hypot(entity.x - ox, entity.y - oy), blocked };
  }

  function lineClear(x0, y0, x1, y1, radius, options) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / Math.max(6, Math.min(cw, ch) * 0.3)));
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      if (!canOccupy(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, options)) return false;
    }
    return true;
  }
  function projectileHit(x0, y0, x1, y1, radius) {
    if (!enabled) return null;
    radius = Math.max(1, radius || 1);
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 5));
    for (let s = 1; s <= n; s++) {
      const t = s / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const c0 = clamp(Math.floor((x - radius - world.left) / cw), 0, COLS - 1);
      const c1 = clamp(Math.floor((x + radius - world.left) / cw), 0, COLS - 1);
      const r0 = clamp(Math.floor((y - radius - world.top) / ch), 0, ROWS - 1);
      const r1 = clamp(Math.floor((y + radius - world.top) / ch), 0, ROWS - 1);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (cells[idx(c, r)] === TYPE.CURL)
        return { x, y, cell: idx(c, r), type: TYPE.CURL };
    }
    return null;
  }

  function nearestCell(x, y, radius) {
    const ci = clamp(Math.floor((x - world.left) / cw), 0, COLS - 1), ri = clamp(Math.floor((y - world.top) / ch), 0, ROWS - 1);
    const direct = idx(ci, ri), p = center(direct); if (canOccupy(p.x, p.y, radius)) return direct;
    for (let ring = 1; ring <= 5; ring++) {
      let best = -1, bd = Infinity;
      for (let r = Math.max(0, ri - ring); r <= Math.min(ROWS - 1, ri + ring); r++) for (let c = Math.max(0, ci - ring); c <= Math.min(COLS - 1, ci + ring); c++) {
        if (Math.max(Math.abs(c - ci), Math.abs(r - ri)) !== ring) continue;
        const i = idx(c, r), q = center(i); if (!canOccupy(q.x, q.y, radius)) continue;
        const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  function heapPush(heap, node) {
    heap.push(node); let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= node.f) break; heap[i] = heap[p]; i = p; } heap[i] = node;
  }
  function heapPop(heap) {
    const first = heap[0], last = heap.pop(); if (!heap.length) return first;
    let i = 0; heap[0] = last;
    while (true) {
      let child = i * 2 + 1; if (child >= heap.length) break;
      if (child + 1 < heap.length && heap[child + 1].f < heap[child].f) child++;
      if (heap[child].f >= last.f) break;
      heap[i] = heap[child]; i = child;
    }
    heap[i] = last; return first;
  }
  function findPath(sx, sy, tx, ty, radius, allowPartial = false) {
    if (!enabled) return [];
    const start = nearestCell(sx, sy, radius), goal = nearestCell(tx, ty, radius);
    if (start < 0 || goal < 0) return [];
    if (start === goal) return [center(goal)];
    const g = new Float64Array(COUNT); g.fill(Infinity);
    const came = new Int32Array(COUNT); came.fill(-1);
    const closed = new Uint8Array(COUNT), heap = [];
    const gc = goal % COLS, gr = Math.floor(goal / COLS);
    const heuristic = i => {
      const dx = Math.abs(i % COLS - gc), dy = Math.abs(Math.floor(i / COLS) - gr);
      return Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy);
    };
    g[start] = 0; heapPush(heap, { i: start, f: heuristic(start) });
    let best = start, bestH = heuristic(start), iterations = 0;
    while (heap.length && iterations++ < COUNT * 2) {
      const node = heapPop(heap), cur = node.i; if (closed[cur]) continue;
      closed[cur] = 1;
      const h = heuristic(cur); if (h < bestH) { bestH = h; best = cur; }
      if (cur === goal) { best = goal; break; }
      const c = cur % COLS, r = Math.floor(cur / COLS);
      for (let k = 0; k < DIRS.length; k++) {
        const dc = DIRS[k][0], dr = DIRS[k][1], nc = c + dc, nr = r + dr; if (!valid(nc, nr)) continue;
        const ni = idx(nc, nr); if (closed[ni]) continue;
        const p = center(ni); if (!canOccupy(p.x, p.y, radius)) continue;
        if (dc && dr) {
          const a = center(idx(c + dc, r)), b = center(idx(c, r + dr));
          if (!canOccupy(a.x, a.y, radius) || !canOccupy(b.x, b.y, radius)) continue;
        }
        const ng = g[cur] + (dc && dr ? 1.41421356 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; heapPush(heap, { i: ni, f: ng + heuristic(ni) }); }
      }
    }
    if (best !== goal && !allowPartial) return [];
    if (best === start) return [];
    const path = []; let cur = best;
    while (cur !== start && cur >= 0) { path.push(center(cur)); cur = came[cur]; }
    path.reverse(); return path;
  }

  function navigate(entity, tx, ty, speed, dt) {
    if (!enabled || !speed || !dt) return { moved: 0, blocked: false, path: false };
    const radius = entity.r || 1;
    // 体型增大或旧位置被新地形覆盖时，先回到合法纸面，再重建导航。
    if (!canOccupy(entity.x, entity.y, radius)) {
      ensureSurface(entity);
      if (entity.__terrainNav) {
        entity.__terrainNav.path.length = 0; entity.__terrainNav.age = 9;
        entity.__terrainNav.stuck = 0; entity.__terrainNav.target = -1;
      }
    }
    if (speed < 0) {
      const dx = entity.x - tx, dy = entity.y - ty, d = Math.hypot(dx, dy) || 1;
      tx = entity.x + dx / d * 180; ty = entity.y + dy / d * 180; speed = -speed;
    }
    const direct = lineClear(entity.x, entity.y, tx, ty, radius);
    let nav = entity.__terrainNav;
    if (!nav) nav = entity.__terrainNav = { path: [], age: 9, target: -1, stuck: 0, lastX: entity.x, lastY: entity.y };
    nav.age += dt;
    const targetCell = cellAt(tx, ty);
    let usePath = !direct || nav.stuck > 0.16;
    if (usePath && (nav.age >= 0.42 || nav.target !== targetCell || !nav.path.length)) {
      // 追逐允许局部路径：大体型目标被隔开时仍向最近可达点移动，不原地卡死。
      nav.path = findPath(entity.x, entity.y, tx, ty, radius, true); nav.age = 0; nav.target = targetCell;
    }
    if (direct && nav.stuck <= 0.16) { nav.path.length = 0; usePath = false; }
    let gx = tx, gy = ty;
    if (usePath && nav.path.length) {
      while (nav.path.length > 1 && lineClear(entity.x, entity.y, nav.path[1].x, nav.path[1].y, radius)) nav.path.shift();
      const p = nav.path[0]; gx = p.x; gy = p.y;
      if (Math.hypot(gx - entity.x, gy - entity.y) < Math.min(cw, ch) * 0.22) { nav.path.shift(); if (nav.path.length) { gx = nav.path[0].x; gy = nav.path[0].y; } }
    }
    const dx = gx - entity.x, dy = gy - entity.y, d = Math.hypot(dx, dy);
    const result = d > 0.01 ? move(entity, dx / d * Math.min(speed * dt, d), dy / d * Math.min(speed * dt, d)) : { moved: 0, blocked: false };
    const wanted = Math.min(Math.abs(speed * dt), d);
    if (wanted > 0.3 && result.moved < wanted * 0.12) nav.stuck += dt; else nav.stuck = Math.max(0, nav.stuck - dt * 2);
    if (nav.stuck > 0.16) nav.age = 9;
    result.path = usePath; result.direct = direct; result.stuck = nav.stuck; return result;
  }

  function recover(entity, oldX, oldY, target, dt, allowSteer = true) {
    if (!enabled) return { moved: 0, blocked: false };
    const wantedX = entity.x - oldX, wantedY = entity.y - oldY;
    entity.x = oldX; entity.y = oldY;
    // Boss 初始化或阶段变化可能增大碰撞体，不能把旧位置无条件恢复进障碍。
    if (!canOccupy(entity.x, entity.y, entity.r || 1)) {
      ensureSurface(entity);
      if (entity.__terrainNav) { entity.__terrainNav.path.length = 0; entity.__terrainNav.age = 9; entity.__terrainNav.stuck = 0; }
    }
    const baseX = entity.x, baseY = entity.y;
    let result = move(entity, wantedX, wantedY);
    if (allowSteer && (result.blocked || result.moved < Math.hypot(wantedX, wantedY) * 0.25) && target && dt > 0) {
      const extra = navigate(entity, target.x, target.y, (entity.sp || 50) * 0.72, dt);
      result.blocked = result.blocked || extra.blocked; result.path = extra.path;
      result.moved = Math.hypot(entity.x - baseX, entity.y - baseY);
    }
    return result;
  }
  function ensureSurface(entity) {
    if (!enabled || canOccupy(entity.x, entity.y, entity.r || 1)) return false;
    const safe = findSafe(entity.x, entity.y, entity.r || 1, null, true);
    if (safe) { entity.x = safe.x; entity.y = safe.y; return true; }
    return false;
  }

  function requestImages() {
    if (imagesRequested || typeof Image === 'undefined') return; imagesRequested = true;
    const desk = new Image(); desk.src = 'assets/desk.jpg'; images.desk = desk;
    desk.onload = () => { cacheDirty = true; };
    const engraving = globalThis.DeskEngravingRuntime;
    if (engraving) {
      engraving.request();
      engraving.onReady(() => { cacheDirty = true; });
    }
  }
  function ready(im) { return im && im.complete && im.naturalWidth > 0; }
  function appendRegionPath(ctx, region) {
    for (const loop of region.loops) {
      if (!loop.length) continue;
      const count = loop.length;
      const rounded = loop.map((p, i) => {
        if (!p.corner) return { p, entry: p, exit: p };
        const prev = loop[(i + count - 1) % count], next = loop[(i + 1) % count];
        const prevLength = Math.hypot(prev.x - p.x, prev.y - p.y) || 1;
        const nextLength = Math.hypot(next.x - p.x, next.y - p.y) || 1;
        const trim = (length) => Math.min(16, cw * 0.22, ch * 0.22, length * 0.28);
        const before = trim(prevLength), after = trim(nextLength);
        return {
          p,
          entry: { x: p.x + (prev.x - p.x) * before / prevLength, y: p.y + (prev.y - p.y) * before / prevLength },
          exit: { x: p.x + (next.x - p.x) * after / nextLength, y: p.y + (next.y - p.y) * after / nextLength }
        };
      });
      ctx.moveTo(rounded[0].exit.x, rounded[0].exit.y);
      for (let i = 1; i <= count; i++) {
        const point = rounded[i % count];
        ctx.lineTo(point.entry.x, point.entry.y);
        if (point.p.corner) ctx.quadraticCurveTo(point.p.x, point.p.y, point.exit.x, point.exit.y);
      }
      ctx.closePath();
    }
  }
  function regionPath(ctx, region) {
    ctx.beginPath();
    appendRegionPath(ctx, region);
  }
  function makeCache() {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(world.width * CACHE_SCALE); canvas.height = Math.ceil(world.height * CACHE_SCALE);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(CACHE_SCALE, 0, 0, CACHE_SCALE, -world.left * CACHE_SCALE, -world.top * CACHE_SCALE);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    return { canvas, ctx };
  }
  function strokeWallLine(ctx, x1, y1, x2, y2, seed, width, alpha) {
    const segments = 6, dx = x2 - x1, dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1, nx = -dy / length, ny = dx / length;
    ctx.strokeStyle = `rgba(35,39,48,${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const drift = i > 0 && i < segments ? (hash(i, seed, currentSeed + 17471) - 0.5) * 3.4 : 0;
      const x = x1 + dx * t + nx * drift, y = y1 + dy * t + ny * drift;
      if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 少量干笔飞白保留手绘感，不形成均匀机械网格。
    if (hash(seed, 0, currentSeed + 17479) > 0.46) {
      ctx.strokeStyle = 'rgba(35,39,48,0.16)'; ctx.lineWidth = 0.65;
      ctx.beginPath(); ctx.moveTo(x1 + 1.1, y1 + 0.7); ctx.lineTo(x2 + 1.1, y2 + 0.7); ctx.stroke();
    }
  }
  function drawCurlHatching(ctx, region, bounds) {
    const width = bounds.maxX - bounds.minX, height = bounds.maxY - bounds.minY;
    if (width < 12 || height < 12) return;
    ctx.save(); regionPath(ctx, region); ctx.clip('evenodd');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 墙体不使用独立底色：矩形内外保留同一纸面，仅以交叉排线表示阻挡。
    const pad = 28;
    let lineIndex = 0;
    for (let x = bounds.minX - height - pad; x < bounds.maxX + pad;
      x += 17 + hash(lineIndex, region.id, currentSeed + 17501) * 3, lineIndex++) {
      strokeWallLine(ctx, x, bounds.maxY + pad, x + height + pad * 2, bounds.minY - pad,
        region.id * 997 + lineIndex * 37, 2.15 + hash(lineIndex, region.id, currentSeed + 17509) * 0.75,
        0.67 + hash(lineIndex, region.id, currentSeed + 17513) * 0.16);
    }
    lineIndex = 0;
    for (let x = bounds.minX - height - pad; x < bounds.maxX + pad;
      x += 32 + hash(lineIndex, region.id, currentSeed + 17521) * 5, lineIndex++) {
      strokeWallLine(ctx, x, bounds.minY - pad, x + height + pad * 2, bounds.maxY + pad,
        region.id * 1301 + lineIndex * 53, 1.05, 0.25);
    }
    ctx.restore();
  }
  function drawHoleDirectionalShadow(ctx, region) {
    // 光源在左：仅“左侧是纸、当前格是洞”的竖边向右投影。
    // 使用单个定向渐变，不再沿整个洞口叠加描边。
    const width = Math.min(14, cw * 0.3);
    ctx.save();
    for (const i of region.cells) {
      const c = i % COLS, r = Math.floor(i / COLS);
      if (c === 0 || cells[i - 1] === TYPE.HOLE) continue;
      const x = world.left + c * cw, y = world.top + r * ch;
      const shadow = ctx.createLinearGradient(x, 0, x + width, 0);
      shadow.addColorStop(0, 'rgba(42,27,17,0.56)');
      shadow.addColorStop(0.38, 'rgba(42,27,17,0.34)');
      shadow.addColorStop(1, 'rgba(42,27,17,0)');
      ctx.fillStyle = shadow; ctx.fillRect(x, y, width, ch + 0.2);
    }
    ctx.restore();
  }
  function buildCaches() {
    if (typeof document === 'undefined') return;
    const under = makeCache(), over = makeCache(); if (!under || !over) return;
    const u = under.ctx, o = over.ctx;
    for (const region of regions) {
      if (region.type !== TYPE.CURL) continue;
      const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (const i of region.cells) {
        const c = i % COLS, r = Math.floor(i / COLS);
        bounds.minX = Math.min(bounds.minX, world.left + c * cw); bounds.maxX = Math.max(bounds.maxX, world.left + (c + 1) * cw);
        bounds.minY = Math.min(bounds.minY, world.top + r * ch); bounds.maxY = Math.max(bounds.maxY, world.top + (r + 1) * ch);
      }
      // 手绘墙体直接落在原纸面上，不添加纸纹、灰底或区域阴影。
      drawCurlHatching(u, region, bounds);
    }
    for (const region of regions) {
      if (region.type !== TYPE.HOLE) continue;
      o.save(); regionPath(o, region); o.clip('evenodd');
      o.fillStyle = '#806348'; o.fillRect(world.left, world.top, world.width, world.height);
      if (ready(images.desk)) {
        const ts = 620;
        for (let x = Math.floor(world.left / ts) * ts; x < world.right; x += ts)
          for (let y = Math.floor(world.top / ts) * ts; y < world.bottom; y += ts) o.drawImage(images.desk, x, y, ts, ts);
        o.fillStyle = 'rgba(255,244,224,0.34)'; o.fillRect(world.left, world.top, world.width, world.height);
      }
      if (globalThis.DeskEngravingRuntime) globalThis.DeskEngravingRuntime.draw(o);
      drawHoleDirectionalShadow(o, region);
      o.restore();
    }
    for (const region of regions) {
      if (region.type !== TYPE.CURL) continue;
      // 深墨矩形外框明确墙体边界；错位的淡干笔保留手绘线条质感。
      o.save(); regionPath(o, region); o.clip('evenodd');
      o.lineJoin = 'round'; o.lineCap = 'round';
      regionPath(o, region); o.strokeStyle = 'rgba(35,39,48,0.88)'; o.lineWidth = 3.4; o.stroke();
      o.translate(0.8, 0.6); regionPath(o, region); o.strokeStyle = 'rgba(35,39,48,0.22)'; o.lineWidth = 0.8; o.stroke();
      o.restore();
    }
    underCache = under.canvas; overCache = over.canvas; cacheDirty = false;
  }
  function ensureCaches() { if (cacheDirty) buildCaches(); }
  function buildPaperShadowCache() {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((world.width + PAPER_SHADOW_PAD * 2) * CACHE_SCALE);
    canvas.height = Math.ceil((world.height + PAPER_SHADOW_PAD * 2) * CACHE_SCALE);
    const s = canvas.getContext('2d');
    s.setTransform(CACHE_SCALE, 0, 0, CACHE_SCALE,
      (PAPER_SHADOW_PAD - world.left) * CACHE_SCALE, (PAPER_SHADOW_PAD - world.top) * CACHE_SCALE);
    s.fillStyle = 'rgba(40,30,20,0.28)';
    s.fillRect(world.left + 9, world.top + 11, world.width, world.height);
    // 在独立投影层逐洞擦除，避免复合填充在贯通纸边处残留细条。
    s.globalCompositeOperation = 'destination-out';
    s.fillStyle = '#000000';
    s.save(); s.translate(9, 11);
    for (const region of regions) if (region.type === TYPE.HOLE) {
      regionPath(s, region); s.fill('evenodd');
    }
    s.restore();
    return canvas;
  }
  function drawPaperShadow(ctx) {
    if (!enabled) return;
    if (!paperShadowCache) paperShadowCache = buildPaperShadowCache();
    if (paperShadowCache) ctx.drawImage(paperShadowCache,
      world.left - PAPER_SHADOW_PAD, world.top - PAPER_SHADOW_PAD,
      world.width + PAPER_SHADOW_PAD * 2, world.height + PAPER_SHADOW_PAD * 2);
  }
  function drawBase(ctx) {
    if (!enabled) return; requestImages(); ensureCaches();
    if (underCache) ctx.drawImage(underCache, world.left, world.top, world.width, world.height);
  }
  function drawForeground(ctx) {
    if (!enabled) return; ensureCaches();
    if (overCache) ctx.drawImage(overCache, world.left, world.top, world.width, world.height);
  }
  function counts() {
    const out = { normal: 0, hole: 0, curl: 0, wax: 0, fragile: 0 };
    for (let i = 0; i < COUNT; i++) out[TYPE_NAME[cells[i]]]++;
    return out;
  }
  function snapshot() { return { seed: currentSeed, cols: COLS, rows: ROWS, cellWidth: cw, cellHeight: ch, cells: Array.from(cells), spawn: { x: spawn.x, y: spawn.y }, counts: counts() }; }

  const api = {
    COLS, ROWS, TYPE, configure, setStage, active, seed, generate, snapshot, counts,
    cellAt, cellTypeAt, canOccupy, findSafe, move, navigate, recover, ensureSurface,
    lineClear, projectileHit, findPath, drawPaperShadow, drawBase, drawForeground,
    _components: components, _center: center, _nearestCell: nearestCell,
    _regions: () => regions, _masks: () => masks, _regionByCell: () => regionByCell,
    _regionPath: regionPath,
    _cacheInfo: () => ({ dirty: cacheDirty, under: !!underCache, over: !!overCache, scale: CACHE_SCALE })
  };
  return api;
});
