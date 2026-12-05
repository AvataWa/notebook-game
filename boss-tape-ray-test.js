// 第 21 页透明胶鳐：正式入口、五招、方向锁定、弹反、连段、留墨与疲惫专项回归。
require('./creature-designs.js');
require('./creature-design-renderer.js');
require('./creature-game-runtime.js');
const fs = require('fs');
const src = ['battle-config.js', 'enemy-config.js', 'main.js', 'boss-ai-runtime.js', 'boss-standard-runtime.js']
  .map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, { get(t, k) { if (k === 'measureText') return () => ({ width: 10 }); return () => {}; }, set() { return true; } });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, spawnBoss, castAbsorb, render, update, curSt, inkCellAt,
  addTemporaryHostileInk, updateTemporaryInkPatches,
  get temporaryInkPatches() { return temporaryInkPatches; },
  get BOSS_DEFS() { return BOSS_DEFS; }, get STAGE_NAMES() { return STAGE_NAMES; }, get STAGE_PAPER() { return STAGE_PAPER; },
  get player() { return player; }, get enemies() { return enemies; }, get floats() { return floats; },
  get ebullets() { return ebullets; }, set state(v) { state = v; }
};`);
const S = globalThis.BossStandardRuntime, AI = globalThis.BossAI;
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('OK  ' + name); } catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack); } }
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function close(a, b, eps = 0.001) { return Math.abs(a - b) <= eps; }
function freshBoss() {
  G.resetGame(); G.state = 'play'; G.player.xpNext = 999999; G.spawnBoss(21);
  const e = G.enemies[G.enemies.length - 1];
  e.x = 0; e.y = 0; e.faceA = 0; e.kbx = e.kby = 0;
  G.player.x = 180; G.player.y = 0; G.player.hurtT = 0; G.player.goldT = 0;
  G.player.hp = G.player.maxhp = 999999; G.player.crit = 0; G.player.eqCrit = 0;
  return e;
}
function beginActive(e) { e.huntT = 0; S.update(e, 0.001); }
function activeAt(e, progress) { e.huntT = Math.max(0.001, e.activeDuration * (1 - progress)); S.update(e, 0.001); }

test('第 21 关正式入口、数值、纸色与独立外观完整，旧 Boss 顺序不变', () => {
  assert(G.BOSS_DEFS.length === 21 && G.STAGE_NAMES.length === 21 && G.STAGE_PAPER.length === 21, '主线数量不是 21');
  assert(G.STAGE_NAMES[20] === '胶带浮洲' && G.STAGE_PAPER[20] === '#e9f1ed', '第 21 关主题或纸色错误');
  assert(G.BOSS_DEFS[19].name === '终页·混生母体' && G.BOSS_DEFS[19].page === 28, '第 20 关旧 Boss 被改动');
  const e = freshBoss(); G.render();
  assert(e.name === '透明胶鳐' && e.type === 'bossTapeRay' && e.creatureId === 'bossTapeRay', '胶鳐正式外观未接入');
  assert(e.r === 64 && e.sp === 68 && e.dmg === 165 && close(e.hp, 235000 * 1.1 * 1.875 * 1.15 * 1.3), '胶鳐基础数值或分关倍率错误');
  G.player.level = 200; assert(G.curSt() === 20, '200 级没有停在第 20 关');
  G.player.level = 201; assert(G.curSt() === 21, '201 级没有进入第 21 关');
  G.player.level = 999; assert(G.curSt() === 21, '当前篇章上限没有收束到第 21 关');
});

test('五招参数完整，每招均可前摇、出手、收招并经过正式渲染', () => {
  const moves = S.PROFILES[21].moves;
  assert(Object.keys(moves).length === 5, '透明胶鳐不是五招');
  assert(moves.raySweep.range === 280 && moves.raySweep.arc === 2 && moves.raySweep.windup === 0.55 && moves.raySweep.active === 0.30 && moves.raySweep.recover === 0.45, '翼缘横扫参数错误');
  assert(moves.rayCharge.range === 680 && moves.rayCharge.width === 64 && moves.rayCharge.speed === 800, '滑翔切页参数错误');
  assert(moves.rayPressure.innerRange === 80 && moves.rayPressure.range === 220 && moves.rayPressure.unparryable, '穹翼风压参数错误');
  for (const kind of Object.keys(moves)) {
    const e = freshBoss(); if (kind === 'rayBackslash') e.phase = 2;
    assert(S.startAttack(e, kind, kind === 'rayBackslash') && e.huntMode === 'windup', kind + ' 未进入前摇');
    G.render(); beginActive(e); assert(e.huntMode === 'active', kind + ' 未进入出手');
    activeAt(e, 0.45); G.render(); e.huntT = 0; S.update(e, 0.001); G.render();
    assert(e.huntMode !== 'active' && e.huntMode !== 'windup', kind + ' 没有离开出手状态');
  }
});

test('翼缘横扫前摇有限追踪，末段方向完全锁定', () => {
  const e = freshBoss(); G.player.x = 400; S.startAttack(e, 'raySweep');
  G.player.y = 180; e.huntT = 0.40; S.update(e, 0.01);
  assert(e.faceA > 0 && e.faceA < Math.atan2(180, 400), '前摇没有有限追踪');
  e.huntT = 0.10; const face = e.faceA; G.player.x = -300; G.player.y = -200; S.update(e, 0.01);
  assert(e.faceA === face, '末段仍然追踪玩家');
});

test('三枚胶泡两个相位都严格为 3 发，弹速、伤害和弹反属性一致', () => {
  for (const phase of [1, 2]) {
    const e = freshBoss(); e.phase = phase; S.startAttack(e, 'rayBubbles'); beginActive(e);
    assert(G.ebullets.length === 3, '相位 ' + phase + ' 胶泡数量不是 3');
    for (const b of G.ebullets) {
      assert(b.reflectable && close(Math.hypot(b.vx, b.vy), 190), '胶泡弹速或弹反属性错误');
      assert(b.dmg === Math.round(e.dmg * 0.55) && b.hitInk.duration === 2 && b.hitInk.radius === 40, '胶泡伤害或留墨参数错误');
    }
    G.render();
  }
});

test('胶泡真实命中留下 2 秒、半径 40 的现有灰墨，且不会误删后续覆盖', () => {
  const e = freshBoss(); S.startAttack(e, 'rayBubbles'); beginActive(e);
  const b = G.ebullets[0]; for (const other of G.ebullets) other.life = other === b ? 1 : 0;
  b.x = G.player.x; b.y = G.player.y; b.vx = b.vy = 0; G.player.hurtT = 0;
  const x = G.player.x, y = G.player.y;
  G.update(0.001);
  const cell = G.inkCellAt(x, y);
  assert(b.life === 0 && cell.owner === 2 && cell.amount === 1, '命中没有留下完整胶泡灰墨：' + JSON.stringify(cell));
  assert(G.inkCellAt(x + 30, y).owner === 2 && G.inkCellAt(x + 60, y).owner !== 2, '灰墨半径不是 40');
  assert(G.temporaryInkPatches.length === 1, '灰墨没有登记限时生命周期');
  G.updateTemporaryInkPatches(1.99);
  assert(G.inkCellAt(x, y).owner === 2, '灰墨在 2 秒前消失');
  // 在旧灰墨到期前覆盖一块新灰墨；旧 patch 不得把新写入一起擦掉。
  G.addTemporaryHostileInk(x + 20, y, 3, 40, e.id);
  G.updateTemporaryInkPatches(0.02);
  assert(G.inkCellAt(x, y).owner === 2 && G.temporaryInkPatches.length === 1, '旧灰墨到期误删了后续覆盖');
  G.updateTemporaryInkPatches(2.99);
  assert(G.inkCellAt(x, y).owner === 0 && G.temporaryInkPatches.length === 0, '新灰墨没有按自身时间消失');
});

test('翼缘横扫、滑翔切页与背鳍回斩都可独立弹反，60 帧内不重复结算', () => {
  for (const kind of ['raySweep', 'rayCharge', 'rayBackslash']) {
    const e = freshBoss();
    if (kind === 'rayBackslash') { e.phase = 2; e.faceA = 0; G.player.x = -70; }
    else G.player.x = 70;
    G.player.y = 0; G.castAbsorb(); const playerHp = G.player.hp;
    S.startAttack(e, kind, kind === 'rayBackslash'); e.huntMode = 'active'; e.huntT = e.activeDuration * 0.8; S.update(e, 0.001);
    const bossHp = e.hp, charge = G.player.special, parryFloat = G.floats.find(f => f.mergeKey === 'parry:' + G.player.absorbParryId);
    assert(e.attackParried && e.huntMode === 'recover' && G.player.hp === playerHp, kind + ' 没有成功弹反并收招');
    assert(parryFloat && parryFloat.count === 1, kind + ' 弹反反馈不是一次');
    for (let i = 0; i < 60; i++) S.update(e, 0.001);
    assert(e.hp === bossHp && G.player.special === charge && G.player.hp === playerHp && parryFloat.count === 1, kind + ' 连续 60 帧重复扣血、充能或弹反');
    if (kind === 'rayCharge') assert(e.ai.combo.length === 0, '滑翔弹反后仍保留后续连段');
  }
});

test('翼缘横扫不出弹反时，多帧出手也只伤害玩家一次', () => {
  const e = freshBoss(); G.player.x = 90; G.player.y = 0; S.startAttack(e, 'raySweep'); beginActive(e);
  const hp = G.player.hp; activeAt(e, 0.9); const after = G.player.hp;
  assert(after < hp && e.actionHit, '翼缘扫到扇形中央后没有真实伤害');
  for (let i = 0; i < 60; i++) S.update(e, 0.001);
  assert(G.player.hp === after, '同一横扫造成重复伤害');
});

test('穹翼风压环带不可弹反，内圈与外圈均安全', () => {
  let e = freshBoss(); G.player.x = 150; G.castAbsorb(); const hp = G.player.hp;
  S.startAttack(e, 'rayPressure'); beginActive(e); activeAt(e, 0.5);
  assert(G.player.hp < hp && G.player.absorbT === 0 && e.attackResolved && !e.attackParried, '风压没有击碎吸墨并造成伤害');
  for (const x of [0, 300]) {
    e = freshBoss(); G.player.x = x; const safeHp = G.player.hp;
    S.startAttack(e, 'rayPressure'); beginActive(e); activeAt(e, 0.5);
    assert(G.player.hp === safeHp, '风压安全区错误：' + x);
  }
});

test('背鳍回斩只作为二阶段滑翔连段，并攻击滑翔方向的后方', () => {
  let e = freshBoss(); S.startAttack(e, 'rayCharge');
  assert(e.ai.combo.length === 0 && !S.debugCandidates(e).includes('rayBackslash'), '一阶段出现背鳍回斩');
  e = freshBoss(); e.phase = 2; assert(!S.debugCandidates(e).includes('rayBackslash'), '背鳍进入普通随机池');
  S.startAttack(e, 'rayCharge'); assert(e.ai.combo.length === 1 && e.ai.combo[0] === 'rayBackslash', '二阶段滑翔缺少背鳍派生');
  beginActive(e); const chargeFace = e.faceA; e.huntT = 0; S.update(e, 0.001);
  assert(e.huntMode === 'comboWait', '滑翔后没有进入独立连段等待');
  e.huntT = 0; S.update(e, 0.001);
  assert(e.attack === 'rayBackslash' && e.huntMode === 'windup' && !e.attackParried, '背鳍没有作为独立招式重新开放');
  assert(close(Math.abs(AI.norm(e.faceA - chargeFace)), Math.PI), '背鳍没有朝向滑翔后方');
});

test('50% 进入二阶段，只强化休息节奏与派生，不提高移速或单招伤害', () => {
  const e = freshBoss(), speed = e.sp, dmg = e.dmg; e.hp = e.maxhp * 0.49; S.update(e, 0.001);
  assert(e.phase === 2 && e.sp === speed && e.dmg === dmg, '二阶段额外面板发生变化');
  e.attack = 'raySweep'; e.huntMode = 'recover'; e.huntT = 0;
  const random = Math.random; Math.random = () => 0.99;
  try { S.update(e, 0.001); } finally { Math.random = random; }
  const expected = (0.35 + 0.99 * 0.35) * 0.82;
  assert(e.huntMode === 'chase' && close(e.huntT, expected), '二阶段休息时间没有乘以 0.82：' + e.huntT);
});

test('完成五招后进入 2.6 秒疲惫大破绽', () => {
  const e = freshBoss(); e.ai.moveCount = 4; e.attack = 'raySweep'; e.huntMode = 'recover'; e.huntT = 0;
  S.update(e, 0.001);
  assert(e.huntMode === 'fatigue' && close(e.huntT, 2.6), '疲惫窗口不是 2.6 秒');
  for (let i = 0; i < 60; i++) S.update(e, 0.001);
  assert(e.huntMode === 'fatigue' && close(e.huntT, 2.54), '疲惫期间状态异常重复结算');
});

if (failed) { console.error('BOSS_TAPE_RAY_TEST_FAILED (' + failed + ')'); process.exit(1); }
console.log('BOSS_TAPE_RAY_TEST_OK (' + passed + '/' + passed + ')');
