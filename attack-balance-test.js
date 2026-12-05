// 裸装基础伤害与装备基础攻击的数值回归；不包含生命、减伤和装备专属效果。
const fs = require('fs');
const files = ['battle-config.js', 'enemy-config.js', 'content-config.js', 'boss-collection-config.js', 'main.js'];
const src = files.map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace("'use strict';", '')).join('\n');
const fakeCtx = new Proxy({}, { get(t, k) {
  if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
  return () => {};
}, set() { return true; } });
const fakeCanvas = { getContext: () => fakeCtx, width: 0, height: 0, style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 }) };
global.window = { addEventListener() {}, devicePixelRatio: 1, innerWidth: 375, innerHeight: 667 };
global.document = { getElementById: () => fakeCanvas };
global.requestAnimationFrame = () => {};
eval(src + `
;globalThis.G = {
  resetGame, recomputeEquip, skillCalc, equipmentBaseStats,
  get BATTLE() { return BATTLE; }, get DEFS() { return EQUIPMENT_ITEM_DEFS; },
  get player() { return player; }, set state(v) { state = v; }
};`);

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (error) { failed++; console.log('ERR ' + name + ': ' + error.stack.split('\n')[0]); }
}
function assert(ok, message) { if (!ok) throw new Error(message); }
function near(actual, expected, message) { assert(Math.abs(actual - expected) < 1e-8, message + ': ' + actual + ' / ' + expected); }
function fresh() {
  G.resetGame(); G.state = 'play'; G.player.xpNext = 999999;
  G.player.actives = [{ id: 'cyclone', lvl: 1, supports: [], t: 0, uc: 0 }];
}
function wearSet(rarity, level) {
  for (const [slot, key] of Object.entries({ head: 'crown', hands: 'tailgrip', acc: 'huntergall' })) {
    G.player.equip[slot] = { key, rarity };
    G.player.equipGrowth[slot].level = level;
  }
  G.recomputeEquip();
}

test('裸装基础伤害提升 25% 至 1.625，生命和装备成长规则不变', () => {
  fresh();
  near(G.BATTLE.player.baseDamageMul, 1.625, '基础伤害配置错误');
  near(G.player.dmgMul, 1.625, '基础伤害未在开局生效');
  assert(G.player.maxhp === 100 && G.BATTLE.equipment.levelBaseStep === 0.1, '生命或装备成长被意外修改');
});

test('普通与 Boss 装备基础攻击全部按新档位配置，生命不变', () => {
  const expected = { crown: 8, cap4: 6, blankcap: 6, multicore: 5, scatterband: 6,
    glove: 5, compass: 5, burstglove: 5, parrygrip: 5, surgeglove: 5, shredglove: 5,
    pendant: 4, bookmark: 3, lowink: 4, fullink: 4, inklens: 3, rerollnote: 3, widependant: 4,
    tailgrip: 6, scribblecrown: 7, huntergall: 5,
    tapegrip: 6, tapehelm: 7, tapecore: 5, motherclaw: 6, mothercrown: 7, mothercore: 5 };
  for (const [key, atk] of Object.entries(expected)) assert(G.DEFS[key].atk === atk, key + ' 基础攻击错误：' + G.DEFS[key].atk);
  assert(Object.keys(G.DEFS).length === 137, '装备数量发生变化：' + Object.keys(G.DEFS).length);
  for (const [key, def] of Object.entries(G.DEFS)) assert(def.atk === 0 || [3, 4, 5, 6, 7, 8].includes(def.atk), key + ' 未纳入攻击缩减');
  assert(G.DEFS.crown.hp === 30 && G.DEFS.huntergall.hp === 25 && G.DEFS.stapler.hp === 70, '装备生命被意外修改');
});

test('四档装备攻击与伤害倍率符合平衡方案', () => {
  const tiers = [
    { rarity: null, level: 0, atk: 0, damage: 1.625 },
    { rarity: 0, level: 0, atk: 19, damage: 1.93375 },
    { rarity: 2, level: 5, atk: 50, damage: 2.4375 },
    { rarity: 3, level: 10, atk: 88, damage: 3.055 }
  ];
  for (const tier of tiers) {
    fresh();
    if (tier.rarity !== null) wearSet(tier.rarity, tier.level);
    assert(G.player.eqAtk === tier.atk, '四档装备攻击错误：' + G.player.eqAtk + ' / ' + tier.atk);
    near(G.skillCalc(G.player.actives[0]).dmg, tier.damage, '四档最终伤害错误');
  }
});

console.log(failed ? 'ATTACK_BALANCE_TEST_FAILURES: ' + failed : 'ATTACK_BALANCE_TEST_OK (' + passed + '/' + passed + ')');
process.exit(failed ? 1 : 0);
