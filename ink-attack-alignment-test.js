// 攻击墨迹与真实判定形状的边界回归测试
const fs = require('fs');
const src = ['battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'build-runtime.js', 'form-passives-runtime.js']
  .map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  return () => {};
}, set() { return true; } });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas, createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }) };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, skillCalc, fireSkill, addSkillStain, spawnEnemy, spawnCycloneStroke, spawnVortexTape, resolveVortexTape,
  update, inkCellAt,
  get BATTLE() { return BATTLE; }, get player() { return player; }, set state(v) { state = v; },
  get enemies() { return enemies; }, get bullets() { return bullets; }, get blades() { return blades; },
  get erupts() { return erupts; }, get clouds() { return clouds; }, get fields() { return fields; },
  get F() { return window.__formPassives; }
};`);
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n')[0]); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh(id = 'candle', lvl = 1) {
  G.resetGame(); G.state = 'play'; G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 9999;
  G.player.actives = [{ id, lvl, supports: [], t: 999, uc: 0 }];
  return G.player.actives[0];
}
function calc(a) { return G.skillCalc(a); }
function owner(x, y) { return G.inkCellAt(x, y).owner; }
function target(x = 400, y = 0) {
  G.spawnEnemy('stick', x, y); const e = G.enemies[G.enemies.length - 1];
  e.hp = e.maxhp = 9999; e.stunT = 999; e.r = 4; return e;
}
function insideOutside(r, inside = 2, outside = 4) {
  assert(owner(r - inside, 0) === 1, '范围内侧没有墨迹，半径 ' + r);
  assert(owner(r + outside, 0) === 0, '范围外侧被错误涂墨，半径 ' + r);
}

test('蜡烛头墨迹使用真实灼烧半径', () => {
  const a = fresh('candle'), c = calc(a); G.addSkillStain(a, c, 1);
  insideOutside(G.BATTLE.skills.closeRadius * c.rad);
});

test('冰可乐墨迹使用真实新星半径', () => {
  const a = fresh('cola'), c = calc(a); G.addSkillStain(a, c, 4);
  insideOutside(G.BATTLE.skills.colaRadius * c.rad);
});

test('子弹技能施法时不再生成无关的通用目标墨团', () => {
  const a = fresh('icespear'), c = calc(a), e = target(400, 0);
  G.fireSkill(a, c); G.addSkillStain(a, c, 2);
  assert(G.bullets.length === 1 && owner(e.x, e.y) === 0, '目标脚下仍存在提前生成的小圆墨团');
});

test('连笔墨迹线宽与实际线段判定一致', () => {
  const a = fresh('cyclone'), c = calc(a), e = target(120, 0);
  const stroke = G.spawnCycloneStroke(c, 0, 1, 0, e, { angle: 0 });
  assert(owner(e.x, stroke.width - 1) === 1, '连笔宽度内侧无墨');
  assert(owner(e.x, stroke.width + 3) === 0, '连笔宽度外侧有墨');
});

test('涂改带在撕页结算时铺设完整矩形而非固定细线', () => {
  const a = fresh('vortex'), c = calc(a), tape = G.spawnVortexTape(c, { x: 200, y: 0 });
  assert(owner(tape.x, tape.y) === 0, '涂改带尚未结算就提前落墨');
  G.resolveVortexTape(tape);
  assert(owner(tape.x + tape.length / 2 - 2, tape.width / 2 - 2) === 1, '矩形边角附近无墨');
  assert(owner(tape.x, tape.width / 2 + 3) === 0, '矩形宽度外有墨');
  assert(owner(tape.x + tape.length / 2 + 3, 0) === 0, '矩形末端外有墨');
});

test('延迟爆发按真实圆形落点涂墨', () => {
  fresh('volcanic');
  G.erupts.push({ x: 100, y: 0, delay: 0, dmg: 0, r: 52, c: { col: '#123456' }, done: false, t: 0 });
  G.update(0.016);
  assert(owner(148, 0) === 1 && owner(156, 0) === 0, '爆发圆形边界不匹配');
});

test('环形爆发只涂环带，不误填中心', () => {
  fresh('cola');
  G.erupts.push({ x: 0, y: 0, delay: 0, dmg: 0, r: 100, ringInner: 60, c: { col: '#123456' }, done: false, t: 0 });
  G.update(0.016);
  assert(owner(0, 0) === 0 && owner(80, 0) === 1 && owner(104, 0) === 0, '环形墨迹边界不匹配');
});

test('毒云和持续区域按当前位置与真实半径落墨', () => {
  fresh('inkrain');
  G.clouds.push({ x: 100, y: 0, t: 2, tick: 0, dmg: 0, r: 55, c: { col: '#123456', retick: 0 } });
  G.fields.push({ kind: 'thunder', x: -150, y: 0, r: 52, t: 2, tick: 0, dmg: 0, c: { col: '#123456' } });
  G.update(0.016);
  assert(owner(152, 0) === 1 && owner(158, 0) === 0, '毒云范围不匹配');
  assert(owner(-100, 0) === 1 && owner(-94, 0) === 0, '持续区域范围不匹配');
});

test('回旋火舌生成当前方向扇形，不遗留整圆通用墨迹', () => {
  const a = fresh('candle'), c = calc(a); G.player.taken.form_candle = true;
  G.fireSkill(a, c); G.addSkillStain(a, c, 1); G.F.update(0.001);
  const sweep = G.F.state.sweeps[0], r = G.BATTLE.skills.closeRadius * c.rad * 0.5;
  assert(owner(Math.cos(sweep.angle) * r, Math.sin(sweep.angle) * r) === 1, '扇形内侧无墨');
  assert(owner(-Math.cos(sweep.angle) * r, -Math.sin(sweep.angle) * r) === 0, '扇形背面被错误涂满');
});

test('悬浮墨雷爆炸墨迹与实际圆形一致', () => {
  const a = fresh('spark'), c = calc(a); G.player.taken.form_spark = true; G.fireSkill(a, c);
  const mine = G.F.state.mines[0]; mine.x = 100; mine.y = 0; mine.t = 0; mine.state = 'arm'; mine.arm = 99;
  G.F.update(0.001);
  assert(owner(150, 0) === 1 && owner(156, 0) === 0, '墨雷爆炸墨迹边界不匹配');
});

console.log(failed ? 'INK_ATTACK_ALIGNMENT_FAILURES: ' + failed : 'INK_ATTACK_ALIGNMENT_OK (' + passed + '/' + passed + ')');
if (failed) process.exitCode = 1;
