// 小怪差异化：扑击、冲撞、三连扇形、纸飞机掠过、喷墨落点、五向慢弹与攻击令牌回归。
const fs = require('fs');
const src = ['battle-config.js', 'enemy-config.js', 'main.js']
  .map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, {
  get(t, k) {
    if (k === 'measureText') return () => ({ width: 10 });
    if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    return () => {};
  },
  set() { return true; }
});
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 })
};
global.window = {
  addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: false })
};
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
global.__terrainOn = false; global.__wallX = 70;
const terrain = {
  active: () => global.__terrainOn,
  configure() {}, setStage() {},
  canOccupy: (x, y, r) => !global.__terrainOn || x + r <= global.__wallX,
  findSafe: (x, y) => ({ x, y }), ensureSurface() {}, recover() {},
  navigate(e, tx, ty, speed, dt) { e.x += Math.sign(tx - e.x) * speed * dt; e.y += Math.sign(ty - e.y) * speed * dt; },
  move(e, dx, dy) { e.x += dx; e.y += dy; }, projectileHit: () => null
};
global.TerrainRuntime = terrain; global.window.TerrainRuntime = terrain;
eval(src + `
;globalThis.G = {
  resetGame, spawnEnemy, updateSpecialMelee, startSpecialMelee, updateShooter,
  fireInkLob, fireInkRing, fireEnemyShot, reflectEnemyBullet, updateHazards, enemyAttackCounts, isRangedEnemyType,
  isShooter, drawMeleeTelegraph, pickNormalEnemyType,
  get battle() { return BATTLE; }, get player() { return player; }, get enemies() { return enemies; },
  get hazards() { return hazards; }, get ebullets() { return ebullets; },
  get floats() { return floats; }, get temporaryInkPatches() { return temporaryInkPatches; },
  set state(v) { state = v; }, get state() { return state; }
};`);
const G = globalThis.G;
let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack); }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function fresh() {
  global.__terrainOn = false; G.resetGame(); G.state = 'play';
  G.player.x = 0; G.player.y = 0; G.player.hp = G.player.maxhp = 9999;
  G.player.hurtT = 0; G.player.goldT = 0; G.player.xpNext = 999999;
}
function enemy(type, x = 0, y = 0) {
  G.spawnEnemy(type, x, y); return G.enemies[G.enemies.length - 1];
}
function advance(e, seconds) {
  for (let t = 0; t < seconds - 1e-8; t += 0.01) G.updateSpecialMelee(e, Math.min(0.01, seconds - t));
}

test('蜘蛛扑击有预备、锁定方向、单次命中并进入硬直', () => {
  fresh(); const e = enemy('spider', -80, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 80);
  const endX = e.specialEndX;
  G.updateSpecialMelee(e, 0.2);
  assert(e.x === -80 && G.player.hp === hp && e.specialPhase === 'windup', '前摇期间移动或提前伤害');
  advance(e, 1);
  assert(G.player.hp === hp - e.dmg && e.swingDamage, '扑击没有按原伤害命中一次');
  assert(e.specialT === 0 && e.specialPhase === '', '扑击结束后没有释放动作状态');
  assert(endX > -80, '扑击路径没有指向玩家');
});

test('蜘蛛扑击锁定后可通过侧移完整躲开', () => {
  fresh(); const e = enemy('spider', -100, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 100); G.player.y = 100;
  advance(e, 1.2);
  assert(G.player.hp === hp && !e.swingDamage, '离开锁定路径后仍被扑击命中');
});

test('皱纸团撞墙立即停下并进入硬直，不沿墙滑到玩家', () => {
  fresh(); global.__terrainOn = true; global.__wallX = 70;
  const e = enemy('crumple', 0, 0); G.player.x = 180;
  const hp = G.player.hp; G.startSpecialMelee(e, 180);
  assert(e.specialEndX <= 56.01, '预警路径没有截停在墙前：' + e.specialEndX);
  advance(e, 1.1);
  assert(e.specialWallHit && e.specialPhase === 'recover', '撞墙后没有进入硬直');
  assert(e.x <= 56.01 && G.player.hp === hp, '冲撞穿墙或沿墙造成预警外命中');
});

test('扑击与冲撞占用普通攻击令牌', () => {
  fresh(); const group = Array.from({ length: 5 }, () => enemy('spider', -100, 0));
  for (const e of group) { e.swingCd = 0; G.updateSpecialMelee(e, 0.01); }
  assert(group.filter(e => e.specialT > 0).length === 4, '同时扑击数突破普通令牌上限');
  assert(G.enemyAttackCounts().normal === 4, '扑击令牌没有被统计');
});

test('扑击 active 帧可以弹反并立即释放令牌', () => {
  fresh(); const e = enemy('spider', -40, 0), hp = G.player.hp, enemyHp = e.hp;
  G.startSpecialMelee(e, 40); G.updateSpecialMelee(e, 0.39);
  G.player.absorbT = 0.35; G.player.absorbRadius = 65;
  G.updateSpecialMelee(e, 0.02);
  assert(e.specialT === 0 && G.player.hp === hp && e.hp < enemyHp, '扑击弹反没有取消动作或反伤');
});

test('喷墨与墨囊纳入远程类别，不再使用通用近战挥击', () => {
  fresh();
  assert(G.isRangedEnemyType('sprayer') && G.isRangedEnemyType('inksac'), '喷墨怪未计入远程上限');
  const e = enemy('sprayer', 0, -220);
  assert(G.isShooter(e), '喷墨怪仍走通用近战路由');
});

test('喷墨类合计只占普通远程刷怪的百分之二十', () => {
  fresh();
  const pool = ['ink', 'sprayer', 'inksac', 'pencilthrower', 'forkpen'];
  const originalRandom = Math.random, total = 20000;
  let seed = 123456789, lob = 0;
  try {
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < total; i++) {
      const type = G.pickNormalEnemyType(pool);
      if (type === 'sprayer' || type === 'inksac') lob++;
    }
  } finally { Math.random = originalRandom; }
  const share = lob / total;
  assert(Math.abs(share - 0.2) < 0.01, '喷墨类远程占比错误：' + share);
});

test('喷墨预备时锁定落点，飞行途中不提前伤害', () => {
  fresh(); const e = enemy('sprayer', 0, -220), hp = G.player.hp;
  e.shotCd = 0; G.updateShooter(e, 0.01);
  assert(e.shotWindup > 0 && e.lobTargetX === 0 && e.lobTargetY === 0, '前摇没有锁定玩家落点');
  G.player.x = 200; G.updateShooter(e, 0.8);
  assert(G.hazards.length === 1 && G.hazards[0].kind === 'inklob', '前摇结束没有生成喷墨落点');
  assert(G.hazards[0].x === 0 && G.ebullets[0].kind === 'inkdrop', '落点追踪玩家或墨团弹形缺失');
  assert(G.hazards[0].unparryable && G.ebullets[0].reflectable === false, '喷墨落点没有标记为不可弹反');
  G.player.x = 0; G.updateHazards(0.3);
  assert(G.player.hp === hp && !G.hazards[0].done, '墨团飞行途中提前结算伤害');
  G.updateHazards(0.26);
  assert(G.player.hp === hp - e.dmg && G.hazards[0].done, '落地帧没有按原伤害结算');
  assert(G.temporaryInkPatches.length === 1, '落地没有生成限时灰墨区域');
});

test('皱纸团冲撞必须等身体接触才伤害，不会整条路径提前命中', () => {
  fresh(); const e = enemy('crumple', -100, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 100); G.updateSpecialMelee(e, 0.65);
  assert(G.player.hp === hp && !e.swingDamage, '前摇阶段提前伤害');
  G.updateSpecialMelee(e, 0.2);
  assert(G.player.hp === hp && !e.swingDamage && Math.abs(e.x) > e.r + G.player.r, '身体未接触就提前命中');
  G.updateSpecialMelee(e, 0.02);
  assert(G.player.hp === hp - e.dmg && e.swingDamage, '身体接触后没有正常命中');
});

test('皱纸团规划距离与实际冲撞距离都提升至两倍', () => {
  fresh(); const e = enemy('crumple', -100, 0); G.player.x = 100;
  G.startSpecialMelee(e, 200);
  assert(e.specialDistance === 440 && G.battle.specialAttacks.crumple.active === 1.3, '冲撞配置没有完整翻倍');
  advance(e, 1.96);
  assert(Math.abs(e.specialTravel - 440) < 0.001, '实际冲撞仍受旧时长限制：' + e.specialTravel);
});

test('小怪喷墨落点不可弹反，但不会打破吸墨状态', () => {
  fresh(); const e = enemy('sprayer', 0, -220), hp = G.player.hp;
  e.lobTargetX = 0; e.lobTargetY = 0; G.fireInkLob(e);
  G.player.absorbT = 0.35; G.player.absorbRadius = 65; G.updateHazards(0.56);
  assert(G.player.hp === hp - e.dmg && G.hazards[0].done, '不可弹反落点被吸墨消除或没有伤害');
  assert(G.player.absorbT === 0.35, '喷墨落点错误清除了吸墨窗口');
  assert(!G.floats.some(f => f.txt === '弹反破碎！'), '喷墨落点错误触发弹反破碎');
});

test('喷墨实际命中严格等于所画半径，圈外安全', () => {
  fresh(); const e = enemy('sprayer', 0, -220), hp = G.player.hp;
  e.lobTargetX = 0; e.lobTargetY = 0; G.player.x = 44.1;
  assert(G.fireInkLob(e), '喷墨发射失败'); G.updateHazards(0.56);
  assert(G.hazards[0].done && G.player.hp === hp, '落点圈外出现隐形伤害');
});

test('小怪喷墨落点与残留区最多同时保留十二处', () => {
  fresh(); const e = enemy('inksac', 0, -240);
  for (let i = 0; i < 14; i++) { e.lobTargetX = i * 50; e.lobTargetY = 0; G.fireInkLob(e); }
  assert(G.hazards.length === 12 && G.ebullets.length === 12, '落点或飞行墨团超过数量上限');
});

test('铅笔与分叉笔使用不同弹形且仍可弹反', () => {
  fresh(); const pencil = enemy('pencilthrower', 0, -220), fork = enemy('forkpen', 0, -250);
  G.fireEnemyShot(pencil, Math.PI / 2); G.fireEnemyShot(fork, Math.PI / 2);
  assert(G.ebullets.length === 4, '单发或三发散射数量改变');
  assert(G.ebullets[0].kind === 'pencil' && G.ebullets.slice(1).every(b => b.kind === 'fork'), '基础弹形标记错误');
  assert(G.ebullets.every(b => b.reflectable), '新弹形意外改变了弹反规则');
});

test('暴躁涂鸦前摇无伤，锁定后绕到背后可完整躲开', () => {
  fresh(); const e = enemy('rage', -70, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 70);
  const lockedA = e.specialA;
  G.updateSpecialMelee(e, 0.3);
  assert(G.player.hp === hp && e.specialPhase === 'windup', '三连扇形在前摇提前伤害');
  G.player.x = -140; G.player.y = 0;
  advance(e, 1.5);
  assert(e.specialA === lockedA && G.player.hp === hp && !e.swingDamage, '扇形追踪玩家或绕背后仍受伤');
});

test('暴躁涂鸦整套三连只结算一次原伤害', () => {
  fresh(); const e = enemy('rage', -70, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 70); advance(e, 2);
  assert(G.player.hp === hp - e.dmg && e.swingDamage, '三连击伤害次数或数值错误');
  assert(e.specialT === 0 && e.specialPhase === '', '三连击结束后动作未释放');
});

test('暴躁涂鸦 active 帧可弹反并取消后续挥击', () => {
  fresh(); const e = enemy('rage', -70, 0), hp = G.player.hp, enemyHp = e.hp;
  G.startSpecialMelee(e, 70); G.updateSpecialMelee(e, 0.49);
  G.player.absorbT = 0.35; G.player.absorbRadius = 65;
  G.updateSpecialMelee(e, 0.03);
  assert(e.specialT === 0 && G.player.hp === hp && e.hp < enemyHp, '扇形弹反未取消整套动作');
});

test('纸飞机同步朝向并沿锁定直线掠过，侧移后安全', () => {
  fresh(); const e = enemy('plane', -220, 0), hp = G.player.hp;
  G.startSpecialMelee(e, 220); const lockedA = e.specialA, endX = e.specialEndX;
  assert(Math.abs(e.vx - 1) < 1e-8 && Math.abs(e.vy) < 1e-8, '纸飞机身体朝向未同步');
  G.player.y = 140; advance(e, 1.8);
  assert(e.specialA === lockedA && e.specialEndX === endX && e.specialTravel > 0, '纸飞机没有沿锁定路径移动');
  assert(G.player.hp === hp && !e.swingDamage, '离开锁定直线后仍被纸飞机命中');
});

test('浓墨团计入远程并发射五向等间隔慢速空心墨滴', () => {
  fresh(); assert(G.isRangedEnemyType('ink'), '浓墨团未计入远程上限');
  const e = enemy('ink', 0, -180); e.shotCd = 0; G.updateShooter(e, 0.01);
  assert(e.shotWindup > 0 && G.ebullets.length === 0, '浓墨前摇提前发射');
  G.updateShooter(e, 0.81);
  assert(G.ebullets.length === 5 && G.ebullets.every(b => b.kind === 'inkorb'), '五向墨滴数量或弹形错误');
  assert(G.ebullets.every(b => b.reflectable && b.dmg === e.dmg && Math.abs(Math.hypot(b.vx, b.vy) - 82) < 1e-8), '慢弹伤害、速度或弹反规则错误');
  assert(G.ebullets.every(b => b.hitRadius === G.player.r + 9 && b.collisionRadius === 9), '大墨滴未使用匹配轮廓的碰撞半径');
  const angles = G.ebullets.map(b => Math.atan2(b.vy, b.vx));
  for (let i = 1; i < angles.length; i++) {
    const da = angles[i] - angles[i - 1] - Math.PI * 2 / 5;
    assert(Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < 1e-8, '五向角度间隔不均');
  }
});

test('浓墨慢弹可实际弹反且全场不超过三十六枚', () => {
  fresh(); let e = enemy('ink', 0, -180); e.aimA = Math.PI / 2;
  assert(G.fireInkRing(e), '浓墨首轮发射失败');
  const orb = G.ebullets[0]; G.player.absorbT = 0.35;
  assert(G.reflectEnemyBullet(orb) && orb.life === 0, '空心墨滴无法实际弹反');
  fresh(); e = enemy('ink', 0, -180); e.aimA = Math.PI / 2;
  for (let i = 0; i < 8; i++) G.fireInkRing(e);
  assert(G.ebullets.filter(b => b.kind === 'inkorb' && b.life > 0).length === 35, '完整五向图案下数量预算异常');
  assert(G.ebullets.length <= 36, '浓墨慢弹突破全场上限');
});

test('新预警绘制在预备和 active 状态均可执行', () => {
  fresh(); const spider = enemy('spider', -100, 0);
  G.startSpecialMelee(spider, 100); G.drawMeleeTelegraph(spider);
  G.updateSpecialMelee(spider, 0.4); G.drawMeleeTelegraph(spider);
  const rage = enemy('rage', -80, 40); G.startSpecialMelee(rage, 90); G.drawMeleeTelegraph(rage);
  G.updateSpecialMelee(rage, 0.52); G.drawMeleeTelegraph(rage);
  const plane = enemy('plane', -230, 0); G.startSpecialMelee(plane, 230); G.drawMeleeTelegraph(plane);
  const ink = enemy('ink', 0, -180); ink.shotCd = 0; G.updateShooter(ink, 0.01); G.drawMeleeTelegraph(ink);
  const sprayer = enemy('sprayer', 0, -220); sprayer.shotCd = 0; G.updateShooter(sprayer, 0.01);
  G.drawMeleeTelegraph(sprayer);
  assert(true, '预警绘制抛出异常');
});

console.log(failed ? 'ENEMY_VARIETY_TEST_FAILURES: ' + failed : 'ENEMY_VARIETY_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
