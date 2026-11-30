'use strict';
const assert = require('assert');
const T = require('./terrain-runtime.js');
const world = { left: -475, top: -671, right: 475, bottom: 671, width: 950, height: 1342 };
function setup(seed, ink) {
  T.configure({ world, stage: 1, seed, ownInk: ink || (() => false) });
  return T.snapshot();
}
function pathExists(a, b, radius) {
  return Math.hypot(a.x - b.x, a.y - b.y) < 2 || T.findPath(a.x, a.y, b.x, b.y, radius).length > 0;
}
function findOneCellPockets(map) {
  const cells = map.cells, pockets = [];
  const blocked = (c, r) => c >= 0 && c < 20 && r >= 0 && r < 28 && cells[r * 20 + c] !== T.TYPE.NORMAL;
  const open = (c, r) => c >= 0 && c < 20 && r >= 0 && r < 28 && cells[r * 20 + c] === T.TYPE.NORMAL;
  for (let c = 0; c < 20; c++) for (const side of [-1, 1]) {
    let r = 0;
    while (r < 28) {
      if (!open(c, r) || !blocked(c + side, r)) { r++; continue; }
      const start = r;
      while (r < 28 && open(c, r) && blocked(c + side, r)) r++;
      if (start > 0 && r < 28 && blocked(c, start - 1) && blocked(c, r)) pockets.push({ vertical: true, c, start, end: r - 1 });
    }
  }
  for (let r = 0; r < 28; r++) for (const side of [-1, 1]) {
    let c = 0;
    while (c < 20) {
      if (!open(c, r) || !blocked(c, r + side)) { c++; continue; }
      const start = c;
      while (c < 20 && open(c, r) && blocked(c, r + side)) c++;
      if (start > 0 && c < 20 && blocked(start - 1, r) && blocked(c, r)) pockets.push({ vertical: false, r, start, end: c - 1 });
    }
  }
  return pockets;
}
function runGenerationTests(amount) {
  const started = Date.now();
  let minOpen = 1, maxOpen = 0, bossRoutes = 0;
  for (let seed = 1; seed <= amount; seed++) {
    const map = setup(seed);
    assert.strictEqual(map.cells.length, 560);
    assert(T.canOccupy(map.spawn.x, map.spawn.y, 12), `seed ${seed}: invalid player spawn`);
    const open = (map.counts.normal + map.counts.wax + map.counts.fragile) / 560;
    minOpen = Math.min(minOpen, open); maxOpen = Math.max(maxOpen, open);
    assert(open > 0.42 && open < 0.995, `seed ${seed}: terrain quota ${open}`);
    assert(map.counts.hole > 0 && map.counts.curl > 0, `seed ${seed}: missing terrain variety`);
    assert.strictEqual(map.counts.wax + map.counts.fragile, 0, `seed ${seed}: removed terrain returned`);
    const regionByCell = T._regionByCell(), masks = T._masks(), regions = T._regions();
    for (const region of regions) {
      assert(region.loops.length > 0, `seed ${seed}: region ${region.id} has no outer contour`);
      assert(region.cells.length >= 3, `seed ${seed}: tiny interleaved region ${region.id}`);
    }
    for (let i = 0; i < map.cells.length; i++) {
      if (map.cells[i] === T.TYPE.NORMAL) {
        assert.strictEqual(regionByCell[i], -1);
        const c = i % 20, r = Math.floor(i / 20); let blockedSides = 0;
        for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + d[0], nr = r + d[1];
          if (nc >= 0 && nc < 20 && nr >= 0 && nr < 28 && map.cells[nr * 20 + nc] !== T.TYPE.NORMAL) blockedSides++;
        }
        assert(blockedSides < 3, `seed ${seed}: one-cell C-shaped dead end at ${i}`);
        continue;
      }
      const id = regionByCell[i], c = i % 20, r = Math.floor(i / 20);
      assert(id >= 0 && regions[id].type === map.cells[i], `seed ${seed}: invalid region membership`);
      let expected = 0;
      if (r > 0 && regionByCell[i - 20] === id) expected |= 1;
      if (c < 19 && regionByCell[i + 1] === id) expected |= 2;
      if (r < 27 && regionByCell[i + 20] === id) expected |= 4;
      if (c > 0 && regionByCell[i - 1] === id) expected |= 8;
      assert.strictEqual(masks[i], expected, `seed ${seed}: wrong adjacency mask at ${i}`);
    }
    const pockets = findOneCellPockets(map);
    assert.strictEqual(pockets.length, 0, `seed ${seed}: one-cell-wide C/U pocket ${JSON.stringify(pockets[0])}`);
    const comp = T._components(i => map.cells[i] !== T.TYPE.HOLE && map.cells[i] !== T.TYPE.CURL);
    assert.strictEqual(comp.groups.length, 1, `seed ${seed}: normal terrain disconnected`);
    const boss = T.findSafe(map.spawn.x + 390, map.spawn.y + 80, 51, map.spawn);
    assert(boss && T.canOccupy(boss.x, boss.y, 51), `seed ${seed}: no boss spawn`);
    assert(pathExists(boss, map.spawn, 51), `seed ${seed}: boss cannot reach player`);
    const bossPath = T.findPath(boss.x, boss.y, map.spawn.x, map.spawn.y, 51);
    const bossGoal = T._center(T._nearestCell(map.spawn.x, map.spawn.y, 51));
    assert(bossPath.length > 0, `seed ${seed}: boss full path missing`);
    assert.deepStrictEqual(bossPath[bossPath.length - 1], bossGoal, `seed ${seed}: partial path mistaken for complete route`);
    bossRoutes++;
    let checked = 0;
    for (let i = 0; i < map.cells.length && checked < 8; i += 17) {
      if (map.cells[i] === T.TYPE.HOLE || map.cells[i] === T.TYPE.CURL) continue;
      const p = T._center(i); if (!T.canOccupy(p.x, p.y, 12)) continue;
      assert(pathExists(map.spawn, p, 12), `seed ${seed}: unreachable normal cell ${i}`);
      checked++;
    }
    if (seed % 100 === 0) console.log(`generated ${seed}/${amount}`);
  }
  return { amount, bossRoutes, minOpen, maxOpen, ms: Date.now() - started };
}
function runInteractionTests() {
  let map = setup(20261130);
  let curl = -1, hole = -1;
  for (let i = 0; i < map.cells.length; i++) {
    if (curl < 0 && map.cells[i] === T.TYPE.CURL) curl = i;
    if (hole < 0 && map.cells[i] === T.TYPE.HOLE) hole = i;
  }
  const cp = T._center(curl), hp = T._center(hole);
  assert(!T.canOccupy(cp.x, cp.y, 4), 'curl should block ordinary movement');
  assert(!T.canOccupy(cp.x, cp.y, 4, { diving: true }), 'uninked curl should block diving');
  setup(20261130, (x, y) => Math.hypot(x - cp.x, y - cp.y) < 5);
  assert(T.canOccupy(cp.x, cp.y, 4, { diving: true }), 'inked curl should allow diving');
  assert(!T.canOccupy(cp.x, cp.y, 4), 'inked curl must still block surface movement');
  assert(T.projectileHit(cp.x - 3, cp.y, cp.x + 3, cp.y, 1), 'curl should block projectile');
  assert.strictEqual(T.projectileHit(hp.x - 3, hp.y, hp.x + 3, hp.y, 1), null, 'hole should not block projectile');

  // 大体型被窄道隔开时：默认不得把局部路径当成完整可达，追逐模式才可接近目标。
  setup(1);
  const partialStart = T._center(21), partialGoal = T._center(36);
  assert(T.canOccupy(partialStart.x, partialStart.y, 51) && T.canOccupy(partialGoal.x, partialGoal.y, 51));
  assert.strictEqual(T.findPath(partialStart.x, partialStart.y, partialGoal.x, partialGoal.y, 51).length, 0);
  const partialPath = T.findPath(partialStart.x, partialStart.y, partialGoal.x, partialGoal.y, 51, true);
  assert(partialPath.length > 0, 'partial navigation should approach an unreachable target');
  assert.notDeepStrictEqual(partialPath[partialPath.length - 1], partialGoal);

  // 非法位置脱困：覆盖普通怪导航和 Boss 旧位置恢复两条入口。
  map = setup(20261130);
  const stranded = { x: cp.x, y: cp.y, r: 16 };
  assert(T.ensureSurface(stranded), 'stranded entity should be relocated');
  assert(T.canOccupy(stranded.x, stranded.y, 16));
  const navigating = { x: cp.x, y: cp.y, r: 16 };
  T.navigate(navigating, map.spawn.x, map.spawn.y, 100, 1 / 30);
  assert(T.canOccupy(navigating.x, navigating.y, 16), 'navigate should recover an illegal start');
  const recoveringBoss = { x: cp.x, y: cp.y, r: 51, sp: 50 };
  T.recover(recoveringBoss, cp.x, cp.y, map.spawn, 1 / 30);
  assert(T.canOccupy(recoveringBoss.x, recoveringBoss.y, 51), 'boss recovery should not restore into terrain');

  // 在真实随机场中找一对被地形隔开、但 A* 可达的点，模拟隔墙追逐。
  let pair = null;
  for (let seed = 1; seed <= 80 && !pair; seed++) {
    map = setup(seed);
    const free = [];
    for (let i = 0; i < map.cells.length; i++) {
      const p = T._center(i); if (T.canOccupy(p.x, p.y, 16)) free.push(p);
    }
    for (let a = 0; a < free.length && !pair; a += 3) for (let b = free.length - 1; b >= 0 && !pair; b -= 5) {
      const s = free[a], t = free[b];
      if (Math.hypot(s.x - t.x, s.y - t.y) < 180 || T.lineClear(s.x, s.y, t.x, t.y, 16)) continue;
      if (T.findPath(s.x, s.y, t.x, t.y, 16).length) pair = { seed, start: s, target: t };
    }
  }
  assert(pair, 'no wall-chase fixture found');
  setup(pair.seed);
  const e = { x: pair.start.x, y: pair.start.y, r: 16 };
  const initial = Math.hypot(e.x - pair.target.x, e.y - pair.target.y);
  let usedPath = false;
  for (let frame = 0; frame < 1200; frame++) {
    const result = T.navigate(e, pair.target.x, pair.target.y, 105, 1 / 30);
    usedPath = usedPath || result.path;
    assert(T.canOccupy(e.x, e.y, 16), `wall chase crossed terrain at frame ${frame}`);
    if (Math.hypot(e.x - pair.target.x, e.y - pair.target.y) < 24) break;
  }
  const finalDistance = Math.hypot(e.x - pair.target.x, e.y - pair.target.y);
  assert(usedPath, 'wall chase never used A*');
  assert(finalDistance < 24, `wall chase stuck: ${initial} -> ${finalDistance}`);
  return { curlDive: true, projectileRules: true, wallChase: { seed: pair.seed, initial, finalDistance, usedPath } };
}
function runAllStageTests() {
  const bossRadii = [51, 40, 30, 62, 38, 46, 58, 42, 54, 70, 58, 72, 64, 68, 76, 61, 57, 70, 63, 82];
  let checked = 0;
  for (const baseSeed of [42, 113, 20261130]) {
    setup(baseSeed);
    const seeds = new Set();
    for (let stage = 1; stage <= 20; stage++) {
      if (stage > 1) T.setStage(stage);
      assert(T.active(), `stage ${stage}: terrain disabled`);
      const map = setupSnapshot();
      seeds.add(T.seed());
      assert.strictEqual(map.cells.length, 560);
      assert(T.canOccupy(map.spawn.x, map.spawn.y, 12), `seed ${baseSeed}, stage ${stage}: invalid player spawn`);
      assert(map.counts.hole > 0 && map.counts.curl > 0, `seed ${baseSeed}, stage ${stage}: missing terrain`);
      assert.strictEqual(findOneCellPockets(map).length, 0, `seed ${baseSeed}, stage ${stage}: C/U pocket`);
      const radius = bossRadii[stage - 1];
      const boss = T.findSafe(map.spawn.x + 390, map.spawn.y + 80, radius, map.spawn);
      assert(boss && T.canOccupy(boss.x, boss.y, radius), `seed ${baseSeed}, stage ${stage}: no boss spawn`);
      assert(pathExists(boss, map.spawn, radius), `seed ${baseSeed}, stage ${stage}: boss route missing`);
      const stable = T.snapshot();
      T.setStage(stage);
      assert.deepStrictEqual(T.snapshot().cells, stable.cells, `stage ${stage}: re-entry rerolled map`);
      checked++;
    }
    assert.strictEqual(seeds.size, 20, `seed ${baseSeed}: stage seeds are not distinct`);
  }
  setup(42); T.setStage(7);
  const fixed = T.snapshot();
  setup(42); T.setStage(7);
  assert.deepStrictEqual(T.snapshot().cells, fixed.cells, 'same run seed should reproduce the same stage');
  return { stagesChecked: checked, deterministic: true };
}
function setupSnapshot() { return T.snapshot(); }
const generation = runGenerationTests(1000);
const interactions = runInteractionTests();
const allStages = runAllStageTests();
console.log(JSON.stringify({ generation, interactions, allStages }, null, 2));
