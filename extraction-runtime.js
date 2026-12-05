/* 搜打撤战斗状态机：当前页激活、跨页休眠、据点守军、搜索、撤离与死亡分流。 */
(() => {
  'use strict';
  const C = EXTRACTION_CONFIG;
  const store = ExtractionInventory.createStore({ storage: NotebookStorage, defs: ITEM_DEFS, slots: SLOTS, meta: window.__metaRuntime });
  store.recoverInterrupted();
  const S = { currentPage: 'A1', search: null, extract: null, loot: null, prompt: '', message: '',
    alert14: false, alert20: false, patrols: 0, nextPatrolAt: C.patrolAt, lastSave: 0, pageSerial: 0, points: {} };
  const active = () => !!(store.run && window.__metaRuntime.run && window.__metaRuntime.run.mode === 'extraction');
  const pageOf = id => C.pages.find(p => p.id === id) || C.pages[0];
  function pageLinks() {
    const p = pageOf(S.currentPage), links = [];
    if (p.col > 0) links.push({ id: C.pages[p.index - 1].id, side: 'left', x: WORLD_L + 54, y: 0, label: '← ' + C.pages[p.index - 1].id });
    if (p.col < C.cols - 1) links.push({ id: C.pages[p.index + 1].id, side: 'right', x: WORLD_R - 54, y: 0, label: C.pages[p.index + 1].id + ' →' });
    if (p.row > 0) links.push({ id: C.pages[p.index - C.cols].id, side: 'top', x: 0, y: WORLD_T + 38, label: '↑ ' + C.pages[p.index - C.cols].id });
    if (p.row < C.rows - 1) links.push({ id: C.pages[p.index + C.cols].id, side: 'bottom', x: 0, y: WORLD_B - 38, label: '↓ ' + C.pages[p.index + C.cols].id });
    return links;
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const world = () => store.run.world;
  const pointOf = target => S.points[target.id] || target;
  function markVisited(id) {
    const w = world(); w.visits = Array.isArray(w.visits) ? w.visits : [];
    if (!w.visits.includes(id)) w.visits.push(id);
  }
  function saveWorld() {
    if (!active()) return;
    world().currentPage = S.currentPage;
    store.saveWorld(store.run.runId, world(), kills);
  }
  function clearPageEntities() {
    enemies = []; bullets = []; ebullets = []; hazards = []; drops = []; lightnings = []; erupts = [];
    clouds = []; fields = []; brands = []; novas = []; followups = []; blades = []; minions = []; totems = [];
    resetInkField();
  }
  function spawnGuard(group, unit, index, alert = false) {
    const spawnId = (alert ? 'alert-' : '') + group.id + ':' + index;
    world().deadEnemies = world().deadEnemies || [];
    if (world().deadEnemies.includes(spawnId)) return null;
    const angle = index * 2.399 + group.x * 0.01, radius = 42 + (index % 3) * 34;
    const x = clampW(group.x + Math.cos(angle) * radius, 24), y = clampH(group.y + Math.sin(angle) * radius, 24);
    const enemy = summonMob(unit, x, y);
    if (!enemy) return null;
    enemy.extractionSpawnId = spawnId; enemy.extractionGroup = group.id;
    if (alert) { enemy.hp *= 1.25; enemy.maxhp = enemy.hp; enemy.dmg = Math.round(enemy.dmg * 1.15); }
    return enemy;
  }
  function spawnAmbient(page) {
    const elite = C.containers.some(c => c.page === page.id && c.tier === 'elite');
    const bossPage = page.id === C.boss.page && !world().bossKilled;
    const target = bossPage ? 7 : (elite ? Math.min(16, 12 + Math.floor(page.threat / 2)) : Math.min(12, 8 + Math.floor(page.threat / 2)));
    const existing = C.guards.filter(g => g.page === page.id).reduce((n, g) => n + g.units.length, 0) + (bossPage ? 1 : 0);
    const random = rng(hash(String(store.run.seed) + ':ambient:' + page.id));
    const melee = ['stick', 'doodle', 'spider', page.threat > 2 ? 'crumple' : 'stick'];
    for (let i = existing; i < target; i++) {
      const angle = random() * Math.PI * 2, radius = 250 + random() * 190;
      const units = [(i + 1) % 5 === 0 ? 'pencilthrower' : melee[Math.floor(random() * melee.length)]];
      spawnGuard({ id: 'ambient-' + page.id + '-' + i, page: page.id, units,
        x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 1.2 }, units[0], 0);
    }
  }
  function activatePage(id, entry) {
    if (!active()) return;
    S.currentPage = id; S.pageSerial++; markVisited(id);
    const page = pageOf(id); curStage = page.threat; bossStageSpawned = 999;
    S.search = null; S.extract = null; clearPageEntities();
    player.x = entry && Number.isFinite(entry.x) ? entry.x : 0;
    player.y = entry && Number.isFinite(entry.y) ? entry.y : (id === C.boss.page ? 360 : 0);
    ExtractionTerrain.activate(id, store.run.seed, (x, y, r) => inkCircleHas(x, y, r, false));
    const start = ExtractionTerrain.safe(player, player.r, null);
    if (start) { player.x = start.x; player.y = start.y; }
    S.points = {};
    for (const target of C.containers.concat(C.exits)) if (target.page === id) {
      const safe = ExtractionTerrain.safe(target, target.condition ? 44 : 32, player);
      if (safe) S.points[target.id] = { x: safe.x, y: safe.y };
    }
    if (id === C.boss.page && !world().bossKilled) {
      spawnBoss(C.boss.stage);
      const boss = enemies[enemies.length - 1]; if (boss) { boss.extractionSpawnId = 'exam-boss'; terrainSafe(boss, player); }
    }
    for (const group of C.guards) if (group.page === id) group.units.forEach((unit, i) => spawnGuard(group, unit, i));
    spawnAmbient(page);
    for (let i = 1; i <= S.patrols; i++) spawnReinforcements('patrol' + i);
    if (S.alert14) spawnReinforcements(14);
    if (S.alert20) spawnReinforcements(20);
    player.trailX = player.lastSeenX = player.x; player.trailY = player.lastSeenY = player.y;
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2;
    toast(id + ' · ' + page.name + (id === C.boss.page && !world().bossKilled ? ' · Boss 考场' : ''));
    saveWorld();
  }
  function spawnReinforcements(stage) {
    const id = 'alert' + stage + '-' + S.currentPage;
    const patrol = String(stage).startsWith('patrol');
    const units = patrol ? (stage === 'patrol1' ? ['stick', 'doodle'] : ['spider', 'stick', 'pencilthrower']) :
      (stage === 14 ? ['stick', 'stick', 'pencilthrower', 'spider'] : ['rage', 'scissors', 'forkpen', 'crumple', 'pencilthrower', 'stick']);
    const group = { id, page: S.currentPage, units, x: 0, y: -280 };
    const available = Math.max(0, 24 - enemies.filter(e => !e.dead).length);
    units.slice(0, available).forEach((unit, i) => spawnGuard(group, unit, i, true));
  }
  function afterPlayerMove() {
    if (!active()) return;
    const page = pageOf(S.currentPage); let next = null, x = player.x, y = player.y;
    // 主循环会把角色钳制在 14 像素纸边内，因此必须在实际可达边界触发翻页。
    if (player.x <= WORLD_L + 14 && page.col > 0) { next = C.pages[page.index - 1].id; x = WORLD_R - 22; }
    else if (player.x >= WORLD_R - 14 && page.col < C.cols - 1) { next = C.pages[page.index + 1].id; x = WORLD_L + 22; }
    else if (player.y <= WORLD_T + 14 && page.row > 0) { next = C.pages[page.index - C.cols].id; y = WORLD_B - 22; }
    else if (player.y >= WORLD_B - 14 && page.row < C.rows - 1) { next = C.pages[page.index + C.cols].id; y = WORLD_T + 22; }
    if (next) {
      player.x = x; player.y = y; activatePage(next, { x, y });
      player.goldT = Math.max(player.goldT || 0, 0.35);
    }
  }
  function updateChannel(kind) {
    const channel = S[kind]; if (!channel) return;
    const label = kind === 'search' ? '搜索' : '撤离';
    if (Math.hypot(player.x - channel.x, player.y - channel.y) > 10) {
      S[kind] = null; toast(label + '已打断 · 移动会取消读条'); return;
    }
    if (player.hp < channel.hp - 0.001) {
      S[kind] = null; toast(label + '已打断 · 受到攻击'); return;
    }
    if (gameTime >= channel.end) { if (kind === 'search') completeSearch(); else completeExtract(); }
  }
  function update(dt) {
    if (!active()) return;
    if (S.patrols < C.maxPatrols && gameTime >= S.nextPatrolAt) {
      S.patrols++; S.nextPatrolAt = gameTime + C.patrolRepeat;
      spawnReinforcements('patrol' + S.patrols); toast('巡堂脚步声接近 · 本页出现巡逻小队'); saveWorld();
    }
    if (gameTime >= C.alertAt && !S.alert14) {
      S.alert14 = true; spawnReinforcements(14); toast('巡堂增强 · 本页出现一小队巡堂守军'); saveWorld();
    }
    if (gameTime >= C.collectAt && !S.alert20) {
      S.alert20 = true; spawnReinforcements(20); toast('开始收卷 · 守军增强，25:00 前必须撤离'); saveWorld();
    }
    if (gameTime >= C.deadline) { playerDied('收卷超时'); return; }
    updateChannel('search'); updateChannel('extract');
    if (!active()) return;
    if (gameTime - S.lastSave >= 5) { S.lastSave = gameTime; saveWorld(); }
    S.prompt = interactionPrompt();
  }
  function guardsAlive(groupId) {
    return enemies.some(e => !e.dead && e.extractionGroup === groupId);
  }
  function nearestContainer() {
    if (!active()) return null;
    return C.containers.filter(c => c.page === S.currentPage && (!world().looted.includes(c.id) || (S.loot && S.loot[c.id] && S.loot[c.id].length)))
      .map(c => ({ target: c, point: pointOf(c), d: distance(player, pointOf(c)) })).sort((a, b) => a.d - b.d)[0] || null;
  }
  function nearestExit() {
    if (!active()) return null;
    return C.exits.filter(e => e.page === S.currentPage).map(e => ({ target: e, point: pointOf(e), d: distance(player, pointOf(e)) })).sort((a, b) => a.d - b.d)[0] || null;
  }
  function residueHere() {
    const r = store.run && store.run.residue;
    return r && r.page === S.currentPage && Array.isArray(r.items) && r.items.length && Math.hypot(player.x - r.x, player.y - r.y) < 76 ? r : null;
  }
  function interactionPrompt() {
    if (!active()) return '';
    if (S.search) return 'F 取消搜索 · 保持原地，移动或受击会打断';
    if (S.extract) return 'F 取消撤离 · 保持原地，移动或受击会打断';
    if (residueHere()) return 'F 回收草稿残页 · 回收后仍须撤离';
    const exit = nearestExit();
    if (exit && exit.d < 92) {
      if (exit.target.condition === 'boss' && !world().bossKilled) return '满分通道 · 击败 Boss 后开启';
      return 'F ' + exit.target.name + ' · ' + exit.target.seconds + ' 秒';
    }
    const found = nearestContainer();
    if (found && found.d < 78) {
      if (S.loot && S.loot[found.target.id] && S.loot[found.target.id].length) return 'F 查看未带走物资';
      if (guardsAlive(found.target.group)) return '先清除据点守军再搜索';
      return 'F 搜索 ' + RARITY_LIST[found.target.rarity || 0].name + tierName(found.target.tier) + ' · ' + C.searchSeconds + ' 秒';
    }
    const nearLink = pageLinks().find(link =>
      (link.side === 'left' && player.x < WORLD_L + 110) || (link.side === 'right' && player.x > WORLD_R - 110) ||
      (link.side === 'top' && player.y < WORLD_T + 110) || (link.side === 'bottom' && player.y > WORLD_B - 110));
    return nearLink ? '继续走向纸边 · ' + nearLink.label + ' 翻页' : '';
  }
  function tierName(tier) { return ({ normal: '草稿资源点', elite: '精英据点', event: '随机事件页', vault: '高价值加密区' })[tier] || '资源点'; }
  function interact() {
    if (!active() || state !== 'play') return false;
    if (S.search || S.extract) {
      const label = S.search ? '搜索' : '撤离'; S.search = null; S.extract = null; toast('已取消' + label); return true;
    }
    if (residueHere()) {
      const result = store.recoverResidue(store.run.runId);
      toast(result.ok ? (result.complete ? '残页已回收 · 物资在背包中，仍需撤离' : '背包已满 · 残页还有物资未带走') : '没有可回收物资');
      saveWorld(); return true;
    }
    const exit = nearestExit();
    if (exit && exit.d < 92) {
      if (exit.target.condition === 'boss' && !world().bossKilled) { toast('先击败本页 Boss'); return true; }
      S.extract = { id: exit.target.id, started: gameTime, end: gameTime + exit.target.seconds,
        x: player.x, y: player.y, hp: player.hp };
      return true;
    }
    const found = nearestContainer();
    if (!found || found.d >= 78) { toast('靠近资源点、残页或撤离点再按 F'); return true; }
    const c = found.target;
    if (S.loot && S.loot[c.id] && S.loot[c.id].length) { state = 'extractionLoot'; S.loot.current = c.id; return true; }
    if (world().looted.includes(c.id)) return true;
    if (guardsAlive(c.group)) { toast('据点守军仍在 · 无法搜索'); return true; }
    S.search = { id: c.id, started: gameTime, end: gameTime + C.searchSeconds,
      x: player.x, y: player.y, hp: player.hp };
    return true;
  }
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function makeLoot(c) {
    const random = rng(hash(store.run.seed + ':' + c.id));
    const tier = c.tier, quality = c.rarity || 0, count = tier === 'vault' ? 4 : (tier === 'elite' || tier === 'event' ? 3 : 2), result = [];
    const equipmentPool = Object.keys(ITEM_DEFS).filter(key => !ITEM_DEFS[key].bossSet);
    const gearChance = [0.28, 0.42, 0.58, 0.74][quality], rollMin = [40, 50, 60, 70][quality];
    const gear = rarity => ({ kind: 'equipment', key: equipmentPool[Math.floor(random() * equipmentPool.length)],
      rarity, roll: rollMin + Math.floor(random() * (101 - rollMin)), qty: 1 });
    for (let i = 0; i < count; i++) {
      if (random() < gearChance) {
        const roll = random();
        const rarity = quality === 0 ? (roll < 0.06 ? 2 : (roll < 0.35 ? 1 : 0)) :
          (quality === 1 ? (roll < 0.08 ? 3 : (roll < 0.3 ? 2 : 1)) :
          (quality === 2 ? (roll < 0.12 ? 3 : 2) : (roll < 0.25 ? 3 : 2)));
        result.push(gear(rarity));
      } else if (random() < 0.18) result.push({ kind: 'consumable', key: 'bandage', name: '草稿绷带', value: 40, qty: 1 });
      else {
        const ink = random() < 0.48, base = [6, 9, 13, 18][quality];
        result.push({ kind: 'material', key: ink ? 'ink' : 'paper', name: ink ? '墨点' : '纸屑', value: base + Math.floor(random() * base), qty: 1 });
      }
    }
    if (quality === 3 && !result.some(item => item.kind === 'equipment' && item.rarity >= 2)) result[0] = gear(2);
    return result;
  }
  function completeSearch() {
    if (!S.search || !active()) return;
    const c = C.containers.find(x => x.id === S.search.id); S.search = null;
    if (!c) { state = 'play'; return; }
    S.loot = S.loot || {}; S.loot[c.id] = makeLoot(c); S.loot.current = c.id;
    if (!world().looted.includes(c.id)) world().looted.push(c.id);
    saveWorld(); state = 'extractionLoot';
  }
  function takeLoot() {
    if (!active() || !S.loot || !S.loot.current) return false;
    const id = S.loot.current, items = S.loot[id] || [], result = store.addLoot(store.run.runId, items);
    S.loot[id] = result.rejected || [];
    if (!S.loot[id].length) { state = 'play'; S.loot.current = null; toast('物资已收入背包'); }
    else toast('背包或消耗品格已满 · 未带走的物资留在容器');
    saveWorld(); return true;
  }
  function completeExtract() {
    if (!S.extract || !active()) return;
    const exit = C.exits.find(e => e.id === S.extract.id); S.extract = null;
    const result = store.extract(store.run.runId, exit ? exit.name : '撤离成功');
    if (result.ok) { window.__metaRuntime.run.settled = true; state = 'extractionSummary'; }
  }
  function tickOverlay() {
    if (state === 'extractionSearch' && S.search && Date.now() >= S.search.end) completeSearch();
    if (state === 'extractionExtract' && S.extract && Date.now() >= S.extract.end) completeExtract();
  }
  function playerDied(reason = '阵亡') {
    if (!active()) return false;
    const runId = store.run.runId;
    saveWorld();
    const result = store.die(runId, reason, { page: S.currentPage, x: player.x, y: player.y });
    if (result.ok) { window.__metaRuntime.run.settled = true; player.hp = 0; state = 'extractionSummary'; }
    return result.ok;
  }
  function onBossKilled(enemy) {
    if (!active()) return;
    world().bossKilled = true;
    world().deadEnemies = world().deadEnemies || [];
    if (!world().deadEnemies.includes('exam-boss')) world().deadEnemies.push('exam-boss');
    toast('Boss 已击败 · C3 满分通道开启'); saveWorld();
  }
  function onEnemyKilled(enemy) {
    if (!active() || !enemy || !enemy.extractionSpawnId || enemy.boss) return;
    world().deadEnemies = world().deadEnemies || [];
    if (!world().deadEnemies.includes(enemy.extractionSpawnId)) world().deadEnemies.push(enemy.extractionSpawnId);
  }
  function begin(seed) {
    if (active()) return false;
    const result = store.beginRaid(seed);
    if (!result.ok) { toast('上一局尚未结算'); return false; }
    window.__metaRuntime.beginRun();
    const metaRun = window.__metaRuntime.run;
    metaRun.mode = 'extraction'; metaRun.extractionId = result.run.runId;
    S.currentPage = C.spawn.page; S.search = null; S.extract = null; S.loot = {}; S.message = ''; S.points = {};
    S.alert14 = false; S.alert20 = false; S.patrols = 0; S.nextPatrolAt = C.patrolAt; S.lastSave = 0;
    ExtractionTerrain.clear();
    for (const slot of SLOTS) player.equip[slot] = null;
    for (const item of result.run.equipment) if (ITEM_DEFS[item.key]) {
      const slot = ITEM_DEFS[item.key].slot;
      player.equip[slot] = { uid: item.uid, key: item.key, rarity: item.rarity, roll: item.roll, free: !!item.free };
    }
    recomputeEquip(); player.hp = player.maxhp; player.level = 1; player.xp = 0; player.xpNext = xpForNextLevel(1);
    player.x = C.spawn.x; player.y = C.spawn.y; gameTime = 0; kills = 0;
    state = 'play'; activatePage(C.spawn.page, C.spawn);
    toast('搜打撤 · F 搜索／撤离 · B 背包 · M 地图');
    return true;
  }
  function syncEquipment() {
    if (!active()) return;
    for (const slot of SLOTS) player.equip[slot] = null;
    for (const item of store.run.equipment) if (ITEM_DEFS[item.key]) player.equip[ITEM_DEFS[item.key].slot] = { uid: item.uid, key: item.key, rarity: item.rarity, roll: item.roll, free: !!item.free };
    recomputeEquip();
  }
  function drawWorld() {
    if (!active()) return;
    ctx.save();
    for (const link of pageLinks()) {
      ctx.globalAlpha = 0.96; ctx.fillStyle = PAPER; ctx.fillRect(link.x - 43, link.y - 18, 86, 36);
      jrect(link.x - 43, link.y - 18, 86, 36, RED, 1.8);
      ctx.fillStyle = RED; ctx.textAlign = 'center'; ctx.font = 'bold 14px ' + FONT; ctx.fillText(link.label, link.x, link.y + 5);
    }
    for (const c of C.containers) if (c.page === S.currentPage) {
      const p = pointOf(c), looted = world().looted.includes(c.id), rarity = RARITY_LIST[c.rarity || 0], color = rarity.color;
      ctx.globalAlpha = looted ? 0.35 : 0.95;
      ctx.fillStyle = 'rgba(255,250,238,0.88)'; ctx.fillRect(p.x - 27, p.y - 20, 54, 40); jrect(p.x - 27, p.y - 20, 54, 40, color, 2.2);
      jline(p.x - 20, p.y - 4, p.x + 20, p.y - 4, color, 1.4); jline(p.x - 7, p.y - 20, p.x - 7, p.y - 28, color, 1.5); jline(p.x + 7, p.y - 20, p.x + 7, p.y - 28, color, 1.5);
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 11px ' + FONT;
      ctx.fillText(looted ? '已搜索' : rarity.name + ' · ' + tierName(c.tier), p.x, p.y - 34);
    }
    for (const exit of C.exits) if (exit.page === S.currentPage) {
      const p = pointOf(exit), unlocked = exit.condition !== 'boss' || world().bossKilled;
      ctx.globalAlpha = unlocked ? 0.9 : 0.35;
      jcircle(p.x, p.y, 40, unlocked ? '#2f8d68' : GRAY, 3); jcircle(p.x, p.y, 31, unlocked ? '#2f8d68' : GRAY, 1.2);
      ctx.fillStyle = unlocked ? '#2f8d68' : GRAY; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT; ctx.fillText(exit.name, p.x, p.y + 4);
      jline(p.x - 12, p.y + 52, p.x + 12, p.y + 52, unlocked ? '#2f8d68' : GRAY, 2);
    }
    const residue = store.run.residue;
    if (residue && residue.page === S.currentPage && residue.items.length) {
      ctx.globalAlpha = 0.92; ctx.fillStyle = PAPER; ctx.fillRect(residue.x - 24, residue.y - 30, 48, 60); jrect(residue.x - 24, residue.y - 30, 48, 60, RED, 2.2);
      jline(residue.x - 15, residue.y - 14, residue.x + 14, residue.y - 14, RED, 1.4); jline(residue.x - 15, residue.y, residue.x + 14, residue.y, GRAY, 1.2);
      ctx.fillStyle = RED; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT; ctx.fillText('草稿残页', residue.x, residue.y - 40);
    }
    ctx.restore();
  }
  const baseDrawPaper = drawPaper;
  drawPaper = function(st) {
    baseDrawPaper(active() ? pageOf(S.currentPage).paper : st);
    if (!active()) return;
    ExtractionTerrain.drawAdjacent(ctx);
    ctx.save(); ctx.fillStyle = 'rgba(255,250,238,0.9)'; ctx.fillRect(WORLD_L + 34, WORLD_T + 26, 210, 54);
    jrect(WORLD_L + 34, WORLD_T + 26, 210, 54, INK, 1.4);
    ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = 'bold 20px ' + FONT; ctx.fillText(S.currentPage + ' · ' + pageOf(S.currentPage).name, WORLD_L + 48, WORLD_T + 58);
    ctx.restore();
  };
  const baseKillEnemy = killEnemy;
  killEnemy = function(e) { const wasDead = e.dead; baseKillEnemy(e); if (!wasDead && e.dead) onEnemyKilled(e); };
  const baseGoHome = window.__metaRuntime.goHome;
  window.__metaRuntime.goHome = function(...args) {
    if (active()) store.die(store.run.runId, '中途退出', { page: S.currentPage, x: player.x, y: player.y });
    S.search = null; S.extract = null; return baseGoHome(...args);
  };
  window.ExtractionRuntime = {
    begin, active, update, afterPlayerMove, interact, takeLoot, tickOverlay, playerDied, onBossKilled,
    drawWorld, syncEquipment, saveWorld, store,
    openMap() { if (active() && state === 'play') state = 'extractionMap'; },
    openBag() { if (active() && state === 'play') state = 'extractionBag'; },
    closeOverlay() { if (active()) state = 'play'; S.search = null; S.extract = null; S.loot && (S.loot.current = null); },
    get state() { return S; }, get currentPage() { return S.currentPage; },
    debug: { activatePage, completeSearch, completeExtract, makeLoot, spawnReinforcements, interactionPrompt, nearestContainer, nearestExit }
  };
})();
