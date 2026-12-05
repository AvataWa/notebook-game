const assert = require('assert');
const C = require('./extraction-config.js');
const { createStore, memoryStorage } = require('./extraction-inventory-runtime.js');
const defs = { cap4: { name: '四色笔帽', slot: 'head' }, shoes: { name: '弹簧拖鞋', slot: 'feet' }, glove: { name: '红笔指套', slot: 'hands' } };
const slots = ['head', 'body', 'hands', 'feet', 'acc'];
let now = 1000;
function setup() {
  const storage = memoryStorage(), meta = { data: { ink: 0, paper: 0 }, save() { this.saved = (this.saved || 0) + 1; } };
  const store = createStore({ storage, defs, slots, meta, now: () => ++now });
  return { store, storage, meta };
}
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

test('出战冻结仓库装备并补免费草稿', () => {
  const { store } = setup();
  store.data.warehouse.push({ uid: 'owned', kind: 'equipment', key: 'glove', rarity: 1, roll: 100, qty: 1, free: false });
  store.equip('owned'); const result = store.beginRaid(42);
  assert(result.ok && !store.data.warehouse.length);
  assert(result.run.equipment.some(x => x.uid === 'owned'));
  assert(result.run.equipment.filter(x => x.free).length === 2);
});

test('成功撤离入库且重复结算幂等', () => {
  const { store, meta } = setup(); const { run } = store.beginRaid(42);
  store.addLoot(run.runId, [{ kind: 'material', key: 'ink', name: '墨点', value: 7, qty: 2 }, { kind: 'equipment', key: 'glove', rarity: 2, roll: 90, qty: 1 }]);
  const first = store.extract(run.runId); assert(first.ok);
  assert.strictEqual(meta.data.ink, 14); assert.strictEqual(store.data.warehouse.length, 1);
  assert.strictEqual(store.extract(run.runId).ok, false); assert.strictEqual(store.data.warehouse.length, 1);
});

test('背包保护格与消耗品各自限制容量', () => {
  const { store } = setup(); const { run } = store.beginRaid(1);
  const loot = Array.from({ length: 9 }, (_, i) => ({ kind: 'material', key: 'mat' + i, name: '物资' + i, value: 1, qty: 1 }));
  const added = store.addLoot(run.runId, loot); assert.strictEqual(added.rejected.length, 1);
  const uid = store.run.bag[0].uid; assert(store.moveItem(run.runId, uid, 'bag', 'secure').ok);
  assert.strictEqual(store.run.secure.length, 1); assert.strictEqual(store.run.bag.length, 7);
});

test('死亡仅保护格直接入库，其余形成同种子残页', () => {
  const { store, meta } = setup(); const { run } = store.beginRaid(99);
  store.addLoot(run.runId, [{ kind: 'material', key: 'paper', name: '纸屑', value: 3, qty: 2 }, { kind: 'equipment', key: 'glove', rarity: 1, roll: 80, qty: 1 }]);
  store.moveItem(run.runId, store.run.bag[0].uid, 'bag', 'secure');
  const result = store.die(run.runId, '阵亡', { page: 'B2', x: 12, y: 34 }); assert(result.ok);
  assert.strictEqual(meta.data.paper, 6); assert.strictEqual(store.data.residue.seed, 99);
  assert.strictEqual(store.data.residue.page, 'B2'); assert.strictEqual(store.data.residue.items.length, 2);
});

test('下局同种子回收且不会刷新已搜容器', () => {
  const { store } = setup(); const first = store.beginRaid(77).run;
  store.addLoot(first.runId, [{ kind: 'equipment', key: 'glove', rarity: 0, roll: 50, qty: 1 }]);
  store.saveWorld(first.runId, { looted: ['a1-cache'], visits: ['A1'], bossKilled: false }, 4);
  store.die(first.runId, '阵亡', { page: 'A1', x: 0, y: 0 });
  const second = store.beginRaid(123).run; assert.strictEqual(second.seed, 77); assert.deepStrictEqual(second.world.looted, ['a1-cache']);
  const recovered = store.recoverResidue(second.runId); assert(recovered.complete);
  assert(store.run.bag.some(x => x.key === 'glove')); assert.strictEqual(store.data.residue, null);
});

test('第二次死亡删除旧残页且不复制保护物资', () => {
  const { store } = setup(); const one = store.beginRaid(5).run;
  store.addLoot(one.runId, [{ kind: 'equipment', key: 'glove', rarity: 0, roll: 50, qty: 1 }]); store.die(one.runId);
  const two = store.beginRaid().run; store.recoverResidue(two.runId);
  store.addLoot(two.runId, [{ kind: 'material', key: 'ink', name: '墨点', value: 1, qty: 1 }]); store.die(two.runId);
  assert.strictEqual(store.data.residue.items.filter(x => x.key === 'glove').length, 1);
  assert.strictEqual(store.data.residue.items.filter(x => x.key === 'ink').length, 1);
});

test('未撤离的回收物资仍随第二次死亡掉落', () => {
  const { store, meta } = setup(); const one = store.beginRaid(8).run;
  store.addLoot(one.runId, [{ kind: 'material', key: 'ink', name: '墨点', value: 9, qty: 1 }]); store.die(one.runId);
  const two = store.beginRaid().run; store.recoverResidue(two.runId); store.die(two.runId);
  assert.strictEqual(meta.data.ink, 0); assert.strictEqual(store.data.residue.items[0].key, 'ink');
});

test('换装在背包与装备间交换不复制', () => {
  const { store } = setup(); const { run } = store.beginRaid(1);
  store.addLoot(run.runId, [{ kind: 'equipment', key: 'glove', rarity: 2, roll: 100, qty: 1 }]);
  const uid = store.run.bag[0].uid; assert(store.equipFromBag(run.runId, uid).ok);
  assert.strictEqual(store.run.equipment.filter(x => x.key === 'glove').length, 1);
  assert.strictEqual(store.run.bag.filter(x => x.key === 'glove').length, 0);
  assert.strictEqual(store.run.bag.filter(x => x.key === 'cap4').length, 0);
});

test('免费草稿不可拆解且死亡不入残页', () => {
  const { store } = setup(); const { run } = store.beginRaid(1);
  assert.strictEqual(store.scrap(run.equipment.find(x => x.free).uid), false);
  store.die(run.runId); assert.strictEqual(store.data.residue.items.filter(x => x.free).length, 0);
});

test('异常退出按死亡事务恢复', () => {
  const first = setup(); const { run } = first.store.beginRaid(66);
  first.store.addLoot(run.runId, [{ kind: 'equipment', key: 'glove', rarity: 1, roll: 100, qty: 1 }]);
  const restored = createStore({ storage: first.storage, defs, slots, meta: first.meta, now: () => ++now });
  assert(restored.recoverInterrupted()); assert.strictEqual(restored.data.residue.seed, 66);
  assert.strictEqual(restored.data.residue.items.length, 2); assert.strictEqual(restored.data.activeRaid, null);
});

let passed = 0;
for (const [name, fn] of tests) {
  try { fn(); passed++; console.log('OK  ' + name); }
  catch (error) { console.error('ERR ' + name + ': ' + error.stack); }
}
console.log(`\n${passed}/${tests.length} 项通过`);
if (passed !== tests.length) process.exitCode = 1;
