// 词条品质、实际倍率、Boss 核心池与保底回归
const fs = require('fs');
const files = [
  'battle-config.js', 'enemy-config.js', 'content-config.js', 'main.js', 'build-runtime.js',
  'hades-runtime.js', 'hades-weapons-runtime.js', 'weapon-passives-expansion.js',
  'form-passives-runtime.js', 'evolution-runtime.js', 'support-expansion-runtime.js',
  'cyclone-support-runtime.js', 'elemental-support-runtime.js', 'trigger-support-runtime.js',
  'build-view.js', 'meta-config.js', 'character-config.js', 'dive-counter-runtime.js',
  'combat-feel-runtime.js', 'equipment-rework-runtime.js', 'boss-set-runtime.js',
  'build-optimization-runtime.js', 'affix-dedup-runtime.js', 'meta-runtime.js',
  'character-runtime.js', 'idle-runtime.js', 'ui-copy.js', 'ui-detail-runtime.js', 'desktop-runtime.js',
  'loadout-runtime.js', 'acquisition-runtime.js', 'option-director-runtime.js',
  'affix-quality-config.js', 'affix-quality-runtime.js'
];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const drawTexts = [], drawStrokes = [], drawTextFills = [];
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k in t) return t[k];
  if (k === 'measureText') return text => ({ width: String(text).length * 8 });
  if (k === 'fillText') return text => {
    drawTexts.push(String(text)); drawTextFills.push({ text: String(text), color: t.fillStyle });
  };
  if (k === 'stroke') return () => drawStrokes.push({ color: t.strokeStyle, width: t.lineWidth });
  return () => {};
}, set(t, k, v) { t[k] = v; return true; } });
const fakeCanvas = {
  getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {},
  setPointerCapture() {}, releasePointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, right: 375, bottom: 667, width: 375, height: 667 })
};
const stored = Object.create(null);
global.localStorage = { getItem: k => stored[k] || null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
global.window = global;
global.PointerEvent = function PointerEvent() {};
Object.assign(global, {
  addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667,
  matchMedia: () => ({ matches: true })
});
global.document = { getElementById: () => fakeCanvas, createElement: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `\n;globalThis.G = {
  resetGame, buildOptions, buildOptionPool, applyOption, skipOption, rerollOptions,
  skillCalc, killEnemy, spawnBoss, render, layoutCards, drawCards,
  get player() { return player; }, get cards() { return cards; }, set cards(v) { cards = v; },
  get state() { return state; }, set state(v) { state = v; },
  get levelupPickAfter() { return levelupPickAfter; }, set levelupPickAfter(v) { levelupPickAfter = v; },
  get finalRewardsPending() { return finalRewardsPending; },
  get enemies() { return enemies; }, get PASSIVES() { return PASSIVES; }, get SUPPORTS() { return SUPPORTS; },
  get Q() { return window.AffixQualityRuntime; }, get M() { return window.__metaRuntime; },
  get C() { return window.CharacterRuntime; }, get A() { return window.AcquisitionRuntime; }
};`);

let passed = 0, failed = 0;
const realRandom = Math.random;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (e) { failed++; console.log('ERR ' + name + ': ' + e.stack.split('\n').slice(0, 3).join('\n')); }
  finally { Math.random = realRandom; }
}
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function near(a, b, eps = 1e-8) { return Math.abs(a - b) < eps; }
function active(id = 'cyclone', supports = []) { return { id, lvl: 1, supports, t: 999, uc: 0 }; }
function fresh(id = 'cyclone') {
  G.M.resetAll(); G.C.selectCharacter('draft'); G.M.beginRun(false);
  if (G.state === 'levelup') G.state = 'play';
  G.player.actives = [active(id)];
  G.player.xpNext = 999999; G.player.hp = G.player.maxhp = 1000;
  G.player.dmgMul = 1; G.player.cdMul = 1; G.player.xpMul = 1; G.player.crit = 0;
  G.state = 'play'; G.levelupPickAfter = 0;
  return G.player;
}
function takePassive(id, quality) {
  G.cards = [{ kind: 'passive', id, name: G.PASSIVES.find(p => p.id === id).name, quality }];
  G.Q.decorateCard(G.cards[0], { quality });
  G.state = 'levelup'; G.levelupPickAfter = 0; G.applyOption(0);
}
function corePool() { return G.buildOptionPool().filter(c => G.Q.isCore(c) && ['support', 'passive', 'opaffix'].includes(c.kind)); }

test('223 条目录、44 条核心与 20 个 Boss 主池完整', () => {
  const v = G.Q.validation;
  assert(v.ok, JSON.stringify(v));
  assert(v.total === 223 && v.coreCount === 44, '总数或核心数错误');
  assert(v.counts.passive === 89, '挂机者角色专属被动未纳入目录');
  const main = new Set(Object.values(G.Q.data.bosses).flatMap(pool => pool.main));
  const cores = new Set(G.Q.data.entries.filter(e => e.core).map(e => e.name));
  assert(main.size === 44 && [...main].every(name => cores.has(name)), '主池没有完整覆盖核心');
});

test('四档概率、颜色与倍率严格使用配置', () => {
  const q = G.Q.qualities;
  assert(q.green.weight === 64 && q.blue.weight === 25 && q.purple.weight === 8 && q.gold.weight === 3, '概率错误');
  assert(q.green.mul === 1 && q.blue.mul === 1.35 && q.purple.mul === 1.75 && q.gold.mul === 2.3, '倍率错误');
  assert(q.green.color === '#4b8c64' && q.blue.color === '#3578c7' && q.purple.color === '#8b52b5' && q.gold.color === '#c28a24', '颜色错误');
});

test('同名一线到底按词条身份区分固定紫与固定蓝', () => {
  assert(G.Q.entryFor({ kind: 'support', sup: 'cycloneline' }).rule === 'purple', '连笔蜡笔一线到底不是固定紫');
  assert(G.Q.entryFor({ kind: 'passive', id: 'pierce_long' }).rule === 'blue', '交叉贯枪一线到底不是固定蓝');
});

test('绿色用力描粗保持原数值，金色只放大伤害', () => {
  const p = fresh(); const a = p.actives[0];
  a.supports = [{ id: 'brutal', lvl: 1, quality: 'green' }];
  const green = G.skillCalc(a);
  assert(near(green.dmg, 1.25) && near(green.releaseRateDown, 0.08), '绿色数值回归');
  a.supports[0].quality = 'gold';
  const gold = G.skillCalc(a);
  assert(near(gold.dmg, 1.575), '金色伤害=' + gold.dmg);
  assert(near(gold.cd, green.cd) && near(gold.releaseRateDown, 0.08), '负向释放代价被品质放大');
  const text = G.Q.describeSupport(a.supports[0]);
  assert(text.includes('57.5%') && text.includes('降低 8%'), '金色描述错误：' + text);
});

test('落雷批注只提升伤害，不缩短品质带来的触发间隔', () => {
  const p = fresh('volcanic'); const sp = { id: 'areastorm', lvl: 1, quality: 'gold' };
  p.actives[0].supports = [sp];
  const c = G.skillCalc(p.actives[0]);
  assert(near(c.areaStorm, 2.3) && c.areaStormRaw === 1, '有效等级或原等级错误');
  const text = G.Q.describeSupport(sp);
  assert(text.includes('每 0.8 秒') && text.includes('49.5%'), '落雷描述错误：' + text);
});

test('固定品质词条不额外叠品质倍率', () => {
  const p = fresh('tornado');
  p.actives[0].supports = [{ id: 'multi', lvl: 1, quality: 'green' }, { id: 'unleash', lvl: 1, quality: 'green' }];
  const c = G.skillCalc(p.actives[0]);
  assert(c.count === 1 && near(c.dmg, 0.92) && c.unleash === 1, '固定金词条被错误放大：count=' + c.count + ' dmg=' + c.dmg + ' unleash=' + c.unleash);
  assert(G.Q.qualityForSupport(p.actives[0].supports[0]) === 'gold', '多重描线固定金身份丢失');
  assert(G.Q.qualityForSupport(p.actives[0].supports[1]) === 'gold', '蓄力重描固定金身份丢失');
});

test('六条多品质通用被动绿色保持原效果', () => {
  const expected = { dmg: ['dmgMul', 1.1], haste: ['cdMul', 0.94], spd: ['speed', null], hpup: ['maxhp', 1020], magnet: ['xpMul', 1.15], crit: ['crit', 0.1] };
  for (const id of Object.keys(expected)) {
    const p = fresh(); const oldSpeed = p.speed;
    takePassive(id, 'green');
    const [prop, value] = expected[id];
    assert(near(p[prop], prop === 'speed' ? oldSpeed * 1.06 : value), id + ' 绿色效果错误：' + p[prop]);
  }
});

test('六条多品质通用被动金色按 230% 实际生效', () => {
  let p = fresh(); takePassive('dmg', 'gold'); assert(near(p.dmgMul, 1.23), '笔力');
  p = fresh(); takePassive('haste', 'gold'); assert(near(p.cdMul, 0.862), '速写');
  p = fresh(); const speed = p.speed; takePassive('spd', 'gold'); assert(near(p.speed, speed * 1.138), '碎步');
  p = fresh(); takePassive('hpup', 'gold'); assert(near(p.maxhp, 1046) && near(p.hp, 1046), '厚纸');
  p = fresh(); takePassive('magnet', 'gold'); assert(near(p.xpMul, 1.345), '灵感');
  p = fresh(); takePassive('crit', 'gold'); assert(near(p.crit, 0.23), '重墨');
});

test('普通辅助升级保留品质，Boss 金色升级提升为金', () => {
  let p = fresh();
  p.actives[0].supports = [{ id: 'brutal', lvl: 1, quality: 'purple' }];
  let card = { kind: 'support+', skill: 'cyclone', sup: 'brutal', name: '用力描粗 Lv2 → 连笔蜡笔', desc: '' };
  G.Q.decorateCard(card, { boss: false });
  assert(card.quality === 'purple' && card.qualityDesc.includes('87.5%') && card.qualityDesc.includes('降低 16%'), '普通升级品质或描述错误');
  G.cards = [card]; G.state = 'levelup'; G.levelupPickAfter = 0; G.applyOption(0);
  assert(p.actives[0].supports[0].lvl === 2 && p.actives[0].supports[0].quality === 'purple', '普通升级没有保留紫');

  p = fresh(); p.actives[0].supports = [{ id: 'brutal', lvl: 1, quality: 'green' }];
  card = { kind: 'support+', skill: 'cyclone', sup: 'brutal', name: '用力描粗 Lv2 → 连笔蜡笔', desc: '', bossReward: true };
  G.Q.decorateCard(card, { boss: true });
  G.cards = [card]; G.state = 'levelup'; G.levelupPickAfter = 0; G.applyOption(0);
  assert(p.actives[0].supports[0].lvl === 2 && p.actives[0].supports[0].quality === 'gold', 'Boss 升级没有升金');
});

test('新辅助与备用库条目保留品质', () => {
  const p = fresh();
  const card = { kind: 'support', skill: 'cyclone', sup: 'brutal', name: '用力描粗', desc: '' };
  G.Q.decorateCard(card, { quality: 'gold' });
  G.cards = [card]; G.state = 'levelup'; G.levelupPickAfter = 0; G.applyOption(0);
  assert(p.actives[0].supports[0].quality === 'gold', '直接装备未保存品质');
  const item = G.A.makeItem(Object.assign({}, card, { acquire: true }));
  assert(item.value.quality === 'gold', '备用库入库丢失品质');
});

test('自然核心不做当前主动硬限制', () => {
  fresh('cyclone');
  const pool = corePool();
  const unbound = pool.filter(c => !G.Q.isActiveBound(c));
  assert(unbound.length > 0, '测试池缺少非主动核心');
  let sawUnbound = false;
  for (let i = 0; i < 40 && !sawUnbound; i++) sawUnbound = !G.Q.isActiveBound(G.Q.chooseCore(pool, 1, 'natural'));
  assert(sawUnbound, '自然核心被错误限制为当前主动');
});

test('首次保底仅当前主动，抽空后回退完整池', () => {
  fresh('cyclone'); const pool = corePool();
  for (let i = 0; i < 30; i++) assert(G.Q.isActiveBound(G.Q.chooseCore(pool, 1, 'pity-first')), '首次保底出现非主动核心');
  const fallback = pool.filter(c => !G.Q.isActiveBound(c));
  assert(fallback.length && G.Q.chooseCore(fallback, 1, 'pity-first'), '抽空后没有回退');
});

test('后续保底保留完整池并只给主动绑定核心 ×3', () => {
  fresh('cyclone'); const pool = corePool();
  const bound = pool.find(G.Q.isActiveBound), other = pool.find(c => !G.Q.isActiveBound(c));
  assert(bound && other, '测试池不完整');
  assert(near(G.Q.coreWeight(bound, 1, 'pity-later'), G.Q.coreWeight(bound, 1, 'natural') * 3), '主动核心未 ×3');
  assert(near(G.Q.coreWeight(other, 1, 'pity-later'), G.Q.coreWeight(other, 1, 'natural')), '通用核心被错误加权');
  assert(pool.includes(G.Q.chooseCore(pool, 1, 'pity-later')), '后续保底不在完整池抽取');
});

test('连续两个 Boss 无核心后第三次触发首次保底', () => {
  fresh('cyclone'); Math.random = () => 0.99;
  G.Q.buildBossOptions(1); assert(G.Q.state.coreMisses === 1 && G.Q.state.pityCount === 0, '第一个 Boss 计数错误');
  G.Q.buildBossOptions(2); assert(G.Q.state.coreMisses === 2 && G.Q.state.pityCount === 0, '第二个 Boss 计数错误');
  const cards = G.Q.buildBossOptions(3);
  assert(cards.filter(c => c.core).length === 1 && G.Q.isActiveBound(cards.find(c => c.core)), '第三次没有当前主动核心');
  assert(G.Q.state.coreMisses === 0 && G.Q.state.pityCount === 1, '首次保底状态没有结算');
});

test('保底无可用核心时不消耗保底资格', () => {
  const p = fresh('cyclone');
  for (const entry of G.Q.data.entries.filter(e => e.core)) {
    if (entry.kind === 'support') {
      const id = Object.keys(G.SUPPORTS).find(key => G.SUPPORTS[key].name === entry.name);
      p.actives[0].supports.push({ id, lvl: 1 });
    } else if (entry.kind === 'passive') {
      const passive = G.PASSIVES.find(def => def.name === entry.name);
      if (passive) p.taken[passive.id] = true;
    } else {
      const operation = G.buildOptionPool().find(c => c.kind === 'opaffix' && G.Q.rawName(c) === entry.name);
      if (operation) p.affixes[operation.skill][operation.id] = true;
    }
  }
  G.Q.state.coreMisses = 2; Math.random = () => 0.99;
  const cards = G.Q.buildBossOptions(3);
  assert(!cards.some(c => c.core), '已抽空核心仍然出现');
  assert(G.Q.state.coreMisses === 2 && G.Q.state.pityCount === 0, '无核心时保底被消耗');
});

test('Boss 每轮最多一核心，固定蓝排除，多品质非核心强制金', () => {
  fresh('cyclone');
  for (const random of [0.01, 0.99]) {
    Math.random = () => random;
    const cards = G.Q.buildBossOptions(2);
    assert(cards.length === 3 && cards.filter(c => c.core).length <= 1, '核心数量错误');
    for (const card of cards) {
      assert(G.Q.entryFor(card).rule !== 'blue', '固定蓝进入 Boss 池');
      if (!card.core && G.Q.entryFor(card).rule === 'multi') assert(card.quality === 'gold', '非核心多品质不是金色');
    }
  }
});

test('Boss 死亡实际弹出金页，不能跳过或刷新，选后返回战斗', () => {
  const p = fresh('cyclone'); Math.random = () => 0.01;
  G.spawnBoss(1); const boss = G.enemies.find(e => e.boss && !e.dead);
  assert(boss, 'Boss 没有生成');
  G.killEnemy(boss);
  assert(G.state === 'levelup' && G.cards.length === 3 && G.cards.every(c => c.bossReward), 'Boss 金页没有打开');
  assert(G.cards.filter(c => c.core).length === 1, '自然核心没有进入实际 Boss 奖励');
  assert(G.skipOption() === false && G.rerollOptions() === false && G.cards.length === 3, 'Boss 金页可跳过或刷新');
  G.levelupPickAfter = 0; G.applyOption(0);
  assert(G.state === 'play', 'Boss 选卡后没有返回战斗');
});

test('第 20 关正常接续，第 21 关仍先给金页再保留最终战利品流程', () => {
  fresh('cyclone'); Math.random = () => 0.99;
  G.spawnBoss(20); let boss = G.enemies.find(e => e.boss && !e.dead);
  G.killEnemy(boss);
  assert(!G.finalRewardsPending && G.state === 'levelup' && G.cards.every(c => c.bossReward), '第 20 关仍提前触发终局或缺少金页');
  G.levelupPickAfter = 0; G.applyOption(0);
  G.spawnBoss(21); boss = G.enemies.find(e => e.boss && !e.dead);
  G.killEnemy(boss);
  assert(G.finalRewardsPending && G.state === 'levelup' && G.cards.every(c => c.bossReward), '第 21 关奖励顺序错误');
});

test('碎步的额外移速转化按逐次品质计算并兼容旧存档', () => {
  const p = fresh(); takePassive('spd', 'gold');
  let source = BuildOptimizationRuntime.speedSources().find(s => s.id === 'passive:spd');
  assert(source && near(source.value, 13.8), '金色碎步转化值错误：' + (source && source.value));
  delete p.passiveQualities; p.passiveCounts.spd = 2;
  source = BuildOptimizationRuntime.speedSources().find(s => s.id === 'passive:spd');
  assert(source && near(source.value, 12), '旧存档回退错误：' + (source && source.value));
});

test('边框、词条名称与类型标签统一品质色，并显示完整品质名称', () => {
  fresh('cyclone');
  G.cards = [
    { kind: 'support', skill: 'cyclone', sup: 'brutal', name: '用力描粗', desc: '', quality: 'green' },
    { kind: 'support', skill: 'cyclone', sup: 'focus', name: '破绽标记', desc: '', quality: 'blue' },
    { kind: 'support', skill: 'cyclone', sup: 'cycloneline', name: '一线到底', desc: '', quality: 'purple' },
    { kind: 'support', skill: 'cyclone', sup: 'oncrit', name: '暴击连携', desc: '', core: true }
  ];
  G.cards.forEach(c => G.Q.decorateCard(c, { quality: c.quality }));
  G.state = 'levelup'; G.layoutCards(4); drawStrokes.length = 0; drawTexts.length = 0; drawTextFills.length = 0; G.drawCards('测试');
  assert(G.cards[0].qualityColor === '#4b8c64' && G.cards[1].qualityColor === '#3578c7' && G.cards[2].qualityColor === '#8b52b5' && G.cards[3].qualityColor === '#c28a24', '卡牌品质色错误');
  const labels = { green: '普通', blue: '稀有', purple: '珍稀', gold: '传说' };
  for (const card of G.cards) {
    const title = drawTextFills.find(item => item.text === card.name);
    assert(title && title.color === card.qualityColor, '词条标题与边框品质色不一致：' + card.name);
    assert(drawTextFills.some(item => item.text === card.typeLabel && item.color === card.qualityColor), '顶部类型标签与边框品质色不一致：' + card.typeLabel);
    const quality = drawTextFills.find(item => item.text === card.qualityLabel);
    assert(card.qualityLabel === labels[card.quality] && quality && quality.color === card.qualityColor, '完整品质名称或颜色错误：' + card.qualityLabel);
  }
  assert(G.cards[3].typeLabel.startsWith('核心') && G.cards[3].tagColor !== G.cards[3].qualityColor, '核心或类型标签职责混淆');
});

test('新主动与主动升级使用深铅笔灰，不生成品质且不影响辅助品质', () => {
  fresh('cyclone');
  G.cards = [
    { kind: 'active', id: 'volcanic', name: '火山压痕', desc: '重击纸面' },
    { kind: 'active+', skill: 'cyclone', name: '连笔蜡笔 Lv2', desc: '伤害提升' },
    { kind: 'support', skill: 'cyclone', sup: 'focus', name: '破绽标记', desc: '', quality: 'blue' }
  ];
  G.cards.forEach(c => G.Q.decorateCard(c, { quality: c.quality }));
  G.state = 'levelup'; G.layoutCards(3); drawStrokes.length = 0; drawTexts.length = 0; drawTextFills.length = 0; G.drawCards('测试');
  for (const card of G.cards.slice(0, 2)) {
    assert(card.quality === null && card.qualityColor === '#3b3a38' && card.qualityLabel === '', '主动卡仍有品质或颜色错误：' + card.name);
    assert(drawTextFills.some(item => item.text === card.name && item.color === '#3b3a38'), '主动标题不是深铅笔灰：' + card.name);
    assert(drawTextFills.some(item => item.text === card.typeLabel && item.color === '#3b3a38'), '主动类型标签不是深铅笔灰：' + card.typeLabel);
    assert(drawTextFills.some(item => item.text === card.roleLabel && item.color === card.tagColor), '主动技能属性标签被品质框架覆盖：' + card.roleLabel);
  }
  assert(drawStrokes.some(item => item.color === '#3b3a38'), '主动卡边框不是深铅笔灰');
  assert(!drawTextFills.some(item => item.text === '普通'), '主动卡仍显示普通品质');
  assert(G.cards[2].quality === 'blue' && G.cards[2].qualityColor === '#3578c7' && G.cards[2].qualityLabel === '稀有', '辅助词条品质被误改');
});

console.log(failed ? 'AFFIX_QUALITY_TEST_FAILURES: ' + failed : 'AFFIX_QUALITY_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
