/* 搜打撤独立仓库与事务。所有变动先落本地档案，成功撤离才入库；重复结算不会复制物资。 */
(function (root, factory) {
  const api = factory(root.EXTRACTION_CONFIG || (typeof require !== 'undefined' ? require('./extraction-config.js') : null));
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ExtractionInventory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (DEFAULT_CONFIG) {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const int = (value, fallback = 0) => Number.isFinite(+value) ? Math.floor(+value) : fallback;
  function memoryStorage() {
    const data = Object.create(null);
    return { getItem: key => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null,
      setItem: (key, value) => { data[key] = String(value); }, removeItem: key => { delete data[key]; } };
  }
  function defaults() {
    return { version: 1, serial: 1, raidSerial: 1, warehouse: [], equipped: {}, activeRaid: null,
      residue: null, settlements: [], lastSettlement: null, stats: { raids: 0, extracts: 0, deaths: 0, recovered: 0 } };
  }
  function cleanItem(item, serial) {
    if (!item || typeof item !== 'object') return null;
    const kind = ['equipment', 'material', 'consumable'].includes(item.kind) ? item.kind : 'equipment';
    const result = { uid: String(item.uid || ('i' + serial)), kind, key: String(item.key || ''), qty: Math.max(1, int(item.qty, 1)) };
    if (kind === 'equipment') {
      if (!result.key) return null;
      result.rarity = Math.max(0, Math.min(3, int(item.rarity, 0)));
      result.roll = Math.max(50, Math.min(100, int(item.roll, 100)));
      result.free = !!item.free;
    } else {
      result.name = String(item.name || result.key || '物资');
      result.value = Math.max(0, int(item.value, 0));
    }
    return result;
  }
  function createStore(options = {}) {
    const C = options.config || DEFAULT_CONFIG;
    if (!C) throw new Error('缺少搜打撤配置');
    const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : memoryStorage());
    const defs = options.defs || (typeof ITEM_DEFS !== 'undefined' ? ITEM_DEFS : {});
    const slots = options.slots || (typeof SLOTS !== 'undefined' ? SLOTS : ['head', 'body', 'hands', 'feet', 'acc']);
    const meta = options.meta || null;
    const now = options.now || (() => Date.now());
    let data = defaults();
    try {
      const raw = JSON.parse(storage.getItem(C.storageKey) || 'null');
      if (raw && raw.version === 1) {
        data.serial = Math.max(1, int(raw.serial, 1)); data.raidSerial = Math.max(1, int(raw.raidSerial, 1));
        data.warehouse = Array.isArray(raw.warehouse) ? raw.warehouse.map(x => cleanItem(x, data.serial++)).filter(x => x && x.kind === 'equipment') : [];
        data.equipped = raw.equipped && typeof raw.equipped === 'object' ? clone(raw.equipped) : {};
        data.activeRaid = raw.activeRaid && typeof raw.activeRaid === 'object' ? clone(raw.activeRaid) : null;
        data.residue = raw.residue && typeof raw.residue === 'object' ? clone(raw.residue) : null;
        data.settlements = Array.isArray(raw.settlements) ? raw.settlements.slice(-30).map(String) : [];
        data.lastSettlement = raw.lastSettlement || null;
        data.stats = Object.assign(data.stats, raw.stats || {});
      }
    } catch (_) { data = defaults(); }
    function save() { storage.setItem(C.storageKey, JSON.stringify(data)); }
    function itemName(item) { return item.kind === 'equipment' ? ((defs[item.key] && defs[item.key].name) || item.key) : item.name; }
    function newItem(raw) { return cleanItem(Object.assign({}, raw, { uid: 'i' + data.serial++ }), data.serial); }
    function equipmentFor(slot) {
      const uid = data.equipped[slot];
      return data.warehouse.find(item => item.uid === uid) || null;
    }
    function syncEquipped() {
      const valid = {};
      for (const slot of slots) {
        const item = equipmentFor(slot);
        if (item && defs[item.key] && defs[item.key].slot === slot) valid[slot] = item.uid;
      }
      data.equipped = valid;
    }
    function grantMeta(items) {
      let ink = 0, paper = 0;
      for (const item of items) if (item.kind === 'material') {
        if (item.key === 'ink') ink += item.value * item.qty;
        if (item.key === 'paper') paper += item.value * item.qty;
      }
      if (meta && meta.data) {
        meta.data.ink = Math.max(0, int(meta.data.ink) + ink);
        meta.data.paper = Math.max(0, int(meta.data.paper) + paper);
        if (meta.save) meta.save();
      }
      return { ink, paper };
    }
    function storeItems(items, target) {
      for (const item of items) if (item.kind === 'equipment' && !item.free) target.push(clone(item));
    }
    function settleResources(run, items) {
      const gained = grantMeta(items);
      run.earnedInk = (run.earnedInk || 0) + gained.ink;
      run.earnedPaper = (run.earnedPaper || 0) + gained.paper;
      return gained;
    }
    function addToZone(run, zone, raw) {
      const item = newItem(raw);
      if (!item) return { ok: false, reason: 'invalid' };
      const list = run[zone];
      const cap = zone === 'bag' ? C.bagSize : (zone === 'secure' ? C.secureSize : C.consumableSize);
      if (item.kind === 'material' || item.kind === 'consumable') {
        const stack = list.find(x => x.key === item.key && !x.free);
        if (stack) { stack.qty += item.qty; return { ok: true, item: stack }; }
      }
      if (list.length >= cap) return { ok: false, reason: 'full', item };
      list.push(item); return { ok: true, item };
    }
    function beginRaid(seed) {
      if (data.activeRaid) return { ok: false, reason: 'active' };
      syncEquipped();
      const equipment = [];
      for (const slot of slots) {
        const item = equipmentFor(slot);
        if (!item) continue;
        equipment.push(clone(item));
        data.warehouse = data.warehouse.filter(x => x.uid !== item.uid);
      }
      for (const raw of C.freeGear) {
        const slot = defs[raw.key] ? defs[raw.key].slot : (raw.key === 'cap4' ? 'head' : 'feet');
        if (!equipment.some(x => defs[x.key] && defs[x.key].slot === slot)) equipment.push(newItem(Object.assign({ kind: 'equipment', qty: 1 }, raw)));
      }
      const residue = data.residue ? clone(data.residue) : null;
      const runId = 'r' + data.raidSerial++;
      data.activeRaid = { runId, settlementId: 's-' + runId, seed: residue ? residue.seed : (int(seed, now()) >>> 0),
        status: 'active', startedAt: now(), equipment, bag: [], secure: [],
        consumables: [newItem({ kind: 'consumable', key: 'bandage', name: '草稿绷带', qty: 1, value: 40 })],
        world: residue && residue.world ? clone(residue.world) : { looted: [], visits: ['A1'], bossKilled: false },
        residue, recovered: false, kills: 0, earnedInk: 0, earnedPaper: 0 };
      data.stats.raids++; data.lastSettlement = null; save();
      return { ok: true, run: clone(data.activeRaid) };
    }
    function mutateRun(runId, fn) {
      const run = data.activeRaid;
      if (!run || run.runId !== runId || run.status !== 'active') return { ok: false, reason: 'settled' };
      const result = fn(run) || { ok: true }; save(); return result;
    }
    function addLoot(runId, items) {
      return mutateRun(runId, run => {
        const accepted = [], rejected = [];
        for (const raw of items) {
          const zone = raw.kind === 'consumable' ? 'consumables' : 'bag';
          const result = addToZone(run, zone, raw);
          (result.ok ? accepted : rejected).push(result.ok ? result.item : raw);
        }
        return { ok: rejected.length === 0, accepted: clone(accepted), rejected: clone(rejected) };
      });
    }
    function moveItem(runId, uid, from, to) {
      return mutateRun(runId, run => {
        if (!['bag', 'secure'].includes(from) || !['bag', 'secure'].includes(to) || from === to) return { ok: false, reason: 'zone' };
        const index = run[from].findIndex(x => x.uid === uid); if (index < 0) return { ok: false, reason: 'missing' };
        const cap = to === 'bag' ? C.bagSize : C.secureSize;
        if (run[to].length >= cap) return { ok: false, reason: 'full' };
        run[to].push(run[from].splice(index, 1)[0]); return { ok: true };
      });
    }
    function equipFromBag(runId, uid) {
      return mutateRun(runId, run => {
        const index = run.bag.findIndex(x => x.uid === uid && x.kind === 'equipment');
        if (index < 0) return { ok: false, reason: 'missing' };
        const item = run.bag[index], slot = defs[item.key] && defs[item.key].slot;
        if (!slot) return { ok: false, reason: 'slot' };
        const oldIndex = run.equipment.findIndex(x => defs[x.key] && defs[x.key].slot === slot);
        if (oldIndex >= 0) run.bag[index] = run.equipment[oldIndex]; else run.bag.splice(index, 1);
        run.equipment[oldIndex >= 0 ? oldIndex : run.equipment.length] = item;
        return { ok: true, item: clone(item), replaced: oldIndex >= 0 };
      });
    }
    function useConsumable(runId, uid) {
      return mutateRun(runId, run => {
        const item = run.consumables.find(x => x.uid === uid);
        if (!item || item.kind !== 'consumable') return { ok: false, reason: 'missing' };
        item.qty--; run.consumables = run.consumables.filter(x => x.qty > 0);
        return { ok: true, effect: item.key, value: item.value };
      });
    }
    function saveWorld(runId, world, kills) {
      return mutateRun(runId, run => { run.world = clone(world); if (Number.isFinite(kills)) run.kills = Math.max(run.kills, Math.floor(kills)); return { ok: true }; });
    }
    function recoverResidue(runId) {
      return mutateRun(runId, run => {
        if (!run.residue || !Array.isArray(run.residue.items)) return { ok: false, reason: 'missing' };
        const remaining = [], recovered = [];
        for (const item of run.residue.items) {
          const result = addToZone(run, item.kind === 'consumable' ? 'consumables' : 'bag', item);
          if (result.ok) recovered.push(result.item); else remaining.push(item);
        }
        run.residue.items = remaining;
        if (!remaining.length) { run.recovered = true; data.residue = null; data.stats.recovered++; }
        else data.residue = clone(run.residue);
        return { ok: recovered.length > 0, complete: !remaining.length, recovered: clone(recovered), remaining: clone(remaining) };
      });
    }
    function finish(run, outcome, reason, position) {
      const settlementId = run.settlementId;
      if (data.settlements.includes(settlementId)) return { ok: false, reason: 'duplicate', settlement: clone(data.lastSettlement) };
      const success = outcome === 'extracted';
      const secured = success ? run.bag.concat(run.secure, run.consumables) : run.secure;
      const stored = [];
      if (success) storeItems(run.equipment, stored);
      storeItems(secured, stored);
      data.warehouse.push(...stored);
      settleResources(run, secured);
      if (!success) {
        const lost = run.equipment.filter(x => !x.free).concat(run.bag, run.consumables).map(clone);
        data.residue = lost.length ? { seed: run.seed, fromRun: run.runId, createdAt: now(), reason,
          page: position && position.page || 'A1', x: position && position.x || 0, y: position && position.y || 0,
          items: lost, world: clone(run.world) } : null;
        data.stats.deaths++;
      } else {
        data.stats.extracts++;
        if (run.recovered || (run.residue && !run.residue.items.length)) data.residue = null;
        else if (run.residue) data.residue = clone(run.residue);
      }
      data.settlements.push(settlementId); data.settlements = data.settlements.slice(-30);
      const settlement = { runId: run.runId, settlementId, outcome, reason: reason || '', seed: run.seed,
        kills: run.kills, stored: clone(stored), secured: clone(run.secure), earnedInk: run.earnedInk,
        earnedPaper: run.earnedPaper, recovered: !!run.recovered, time: Math.max(0, Math.round((now() - run.startedAt) / 1000)),
        residueLeft: !!data.residue };
      data.lastSettlement = settlement; data.activeRaid = null; data.equipped = {};
      // 成功入库的装备默认继续穿戴，便于下局直接出发。
      if (success) for (const item of stored) if (item.kind === 'equipment' && defs[item.key]) data.equipped[defs[item.key].slot] = item.uid;
      syncEquipped(); save(); return { ok: true, settlement: clone(settlement) };
    }
    function extract(runId, reason = '撤离成功') {
      const run = data.activeRaid;
      if (!run || run.runId !== runId) return { ok: false, reason: 'settled' };
      return finish(run, 'extracted', reason, null);
    }
    function die(runId, reason = '阵亡', position) {
      const run = data.activeRaid;
      if (!run || run.runId !== runId) return { ok: false, reason: 'settled' };
      return finish(run, reason === '收卷超时' ? 'timeout' : 'dead', reason, position);
    }
    function recoverInterrupted() {
      if (!data.activeRaid) return false;
      const run = data.activeRaid;
      die(run.runId, '异常退出', { page: 'A1', x: C.spawn.x, y: C.spawn.y });
      return true;
    }
    function equip(uid) {
      const item = data.warehouse.find(x => x.uid === uid && x.kind === 'equipment');
      if (!item || !defs[item.key]) return false;
      data.equipped[defs[item.key].slot] = uid; save(); return true;
    }
    function unequip(slot) { if (!slots.includes(slot)) return false; delete data.equipped[slot]; save(); return true; }
    function scrap(uid) {
      if (data.activeRaid) return false;
      const item = data.warehouse.find(x => x.uid === uid);
      if (!item || item.free) return false;
      data.warehouse = data.warehouse.filter(x => x.uid !== uid);
      for (const slot of slots) if (data.equipped[slot] === uid) delete data.equipped[slot];
      const value = 4 + item.rarity * 6;
      if (meta && meta.data) { meta.data.paper = Math.max(0, int(meta.data.paper) + value); if (meta.save) meta.save(); }
      save(); return { ok: true, paper: value };
    }
    save();
    return { beginRaid, addLoot, moveItem, equipFromBag, useConsumable, saveWorld, recoverResidue,
      extract, die, recoverInterrupted, equip, unequip, scrap, save, itemName,
      get data() { return data; }, get run() { return data.activeRaid; } };
  }
  return { createStore, memoryStorage };
});
