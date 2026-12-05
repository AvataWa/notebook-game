/* 搜打撤 Canvas 界面：出战、搜索、背包、16 页地图、撤离和老师判卷结算。 */
(() => {
  'use strict';
  const R = ExtractionRuntime, C = EXTRACTION_CONFIG, store = R.store;
  let hits = [], page = 0, scrapUid = null, lastState = '';
  const uiStates = ['extractionLobby', 'extractionSearch', 'extractionLoot', 'extractionBag', 'extractionMap', 'extractionExtract', 'extractionSummary'];
  const desktop = () => !!(window.DesktopRuntime && DesktopRuntime.active);
  const clone = value => JSON.parse(JSON.stringify(value));
  function text(value, x, y, size = 14, color = DARK, align = 'left', bold = false, maxWidth) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.font = (bold ? 'bold ' : '') + Math.round(size * (desktop() ? 1.08 : 1)) + 'px ' + FONT;
    ctx.fillText(String(value), x, y, maxWidth);
  }
  function wrap(value, x, y, width, lineHeight = 19, maxLines = 2) {
    const rows = []; let row = '';
    for (const ch of String(value || '')) {
      if (row && ctx.measureText(row + ch).width > width) { rows.push(row); row = ch; } else row += ch;
    }
    if (row) rows.push(row); rows.slice(0, maxLines).forEach((s, i) => text(s, x, y + i * lineHeight, 12, DARK));
  }
  function button(rect, label, action, options = {}) {
    const enabled = options.enabled !== false, color = options.color || INK;
    ctx.fillStyle = options.active ? 'rgba(211,226,250,0.97)' : 'rgba(255,250,238,0.97)'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    jrect(rect.x, rect.y, rect.w, rect.h, enabled ? color : GRAY, options.active ? 2.5 : 1.6);
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5, options.size || 13, enabled ? color : GRAY, 'center', true, rect.w - 12);
    if (action) hits.push({ rect, action, enabled });
  }
  function panel(title, subtitle = '') {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(90,150,200,0.16)'; ctx.lineWidth = 1;
    for (let y = 86; y < H; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    text(title, desktop() ? 46 : 22, desktop() ? 56 : 48, desktop() ? 28 : 22, INK, 'left', true);
    if (subtitle) text(subtitle, W - (desktop() ? 46 : 22), desktop() ? 53 : 46, 11, GRAY, 'right');
  }
  function modal(title, subtitle = '', width = 560, height = 420) {
    hits = []; ctx.fillStyle = 'rgba(28,25,23,0.65)'; ctx.fillRect(0, 0, W, H);
    const w = Math.min(width, W - 32), h = Math.min(height, H - 46), x = (W - w) / 2, y = (H - h) / 2;
    ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h); jrect(x, y, w, h, INK, 2.3);
    text(title, W / 2, y + 48, 23, INK, 'center', true);
    if (subtitle) text(subtitle, W / 2, y + 76, 12, GRAY, 'center');
    return { x, y, w, h };
  }
  function itemName(item) { return store.itemName(item); }
  function itemDesc(item) {
    if (item.kind === 'equipment') return RARITY_LIST[item.rarity || 0].name + (item.free ? ' · 草稿装备' : '') + ' · ' + SLOT_NAME[ITEM_DEFS[item.key].slot];
    if (item.kind === 'consumable') return '消耗品 · 回复 40% 生命 · ×' + item.qty;
    return item.name + ' · 撤离后入库 · ×' + item.qty;
  }
  function itemColor(item) { return item.kind === 'equipment' ? RARITY_LIST[item.rarity || 0].color : (item.kind === 'consumable' ? '#2f8d68' : PURPLE); }
  function homeEntryRect() { return desktop() ? { x: 486, y: 540, w: 250, h: 52 } : { x: 58, y: 474, w: 259, h: 42 }; }
  function drawHomeEntry() {
    const r = homeEntryRect(); button(r, '搜打撤 · 16 页考场', () => { state = 'extractionLobby'; page = 0; }, { color: RED, size: desktop() ? 14 : 13 });
  }
  function drawMiniMap(x, y, width, height, interactive = false) {
    const gap = desktop() ? 8 : 5, cw = (width - gap * 3) / 4, ch = (height - gap * 3) / 4;
    const w = store.run ? store.run.world : (store.data.residue && store.data.residue.world) || { visits: [] };
    for (const p of C.pages) {
      const r = { x: x + p.col * (cw + gap), y: y + p.row * (ch + gap), w: cw, h: ch };
      const visited = (w.visits || []).includes(p.id), current = store.run && R.currentPage === p.id;
      ctx.fillStyle = current ? 'rgba(205,222,248,0.98)' : (visited ? 'rgba(255,250,238,0.97)' : 'rgba(235,229,215,0.72)'); ctx.fillRect(r.x, r.y, r.w, r.h);
      jrect(r.x, r.y, r.w, r.h, current ? RED : (visited ? INK : GRAY), current ? 2.8 : 1.3);
      text(p.id, r.x + 8, r.y + Math.min(22, ch * 0.32), desktop() ? 14 : 11, current ? RED : INK, 'left', true);
      if (ch > 52) text(p.name, r.x + 8, r.y + ch * 0.58, 10, GRAY, 'left', false, r.w - 16);
      if (p.id === C.boss.page) text(w.bossKilled ? 'Boss ✓' : 'Boss', r.x + r.w - 7, r.y + r.h - 8, 10, w.bossKilled ? '#2f8d68' : RED, 'right', true);
      else if (p.id === 'A1' || p.id === 'D4') text('撤离', r.x + r.w - 7, r.y + r.h - 8, 10, '#2f8d68', 'right', true);
      const qualities = C.containers.filter(c => c.page === p.id && !(w.looted || []).includes(c.id)).map(c => c.rarity || 0);
      if (qualities.length) {
        const color = RARITY_LIST[Math.max(...qualities)].color;
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h - 10, 4, 0, Math.PI * 2); ctx.fill();
      }
      if (store.data.residue && store.data.residue.page === p.id) text('残页', r.x + 8, r.y + r.h - 8, 10, RED, 'left', true);
    }
  }
  function drawLobby() {
    panel('搜打撤 · 16 页考场', '独立仓库 · 本地存档');
    const m = window.__metaRuntime.data;
    text('墨点 ' + m.ink + ' · 纸屑 ' + m.paper + ' · 仓库 ' + store.data.warehouse.length + ' 件', desktop() ? 48 : 22, 86, 12, DARK);
    const residue = store.data.residue;
    text(residue ? '有草稿残页：下局沿用同种子，已搜容器不刷新' : '8 格背包 · 2 格透明书皮 · 2 格消耗品', desktop() ? 48 : 22, 110, 12, residue ? RED : GRAY);
    const left = desktop() ? 48 : 22, top = desktop() ? 142 : 136;
    text('出战装备', left, top, 16, INK, 'left', true);
    const equipped = SLOTS.map(slot => store.data.warehouse.find(x => x.uid === store.data.equipped[slot])).filter(Boolean);
    text(equipped.length ? equipped.map(itemName).join(' · ') : '未携带仓库装备 · 自动提供 2 件免费草稿装备', left, top + 28, 11, equipped.length ? DARK : GRAY, 'left', false, desktop() ? 450 : W - 44);
    if (desktop()) { text('4 × 4 拼接 · 3992 × 5560', left, top + 76, 13, INK, 'left', true); drawMiniMap(left, top + 94, 420, 330); }
    else drawMiniMap(left, top + 52, W - 44, 160);
    const listX = desktop() ? 520 : 22, listY = desktop() ? 142 : 374, listW = desktop() ? W - 568 : W - 44;
    text('仓库 · 点击装备穿戴／卸下', listX, listY, 15, INK, 'left', true);
    const per = desktop() ? 6 : 3, entries = store.data.warehouse, pages = Math.max(1, Math.ceil(entries.length / per)); page = Math.max(0, Math.min(page, pages - 1));
    const shown = entries.slice(page * per, page * per + per);
    shown.forEach((item, i) => {
      const col = desktop() ? i % 2 : 0, row = desktop() ? Math.floor(i / 2) : i;
      const w = desktop() ? (listW - 16) / 2 : listW, h = desktop() ? 116 : 66;
      const r = { x: listX + col * (w + 16), y: listY + 20 + row * (h + 12), w, h };
      const selected = store.data.equipped[ITEM_DEFS[item.key].slot] === item.uid;
      ctx.fillStyle = selected ? 'rgba(211,226,250,0.96)' : 'rgba(255,250,238,0.94)'; ctx.fillRect(r.x, r.y, r.w, r.h); jrect(r.x, r.y, r.w, r.h, selected ? INK : itemColor(item), selected ? 2.5 : 1.5);
      text(itemName(item), r.x + 12, r.y + 25, 14, itemColor(item), 'left', true, r.w - 24); text(itemDesc(item), r.x + 12, r.y + 46, 10, GRAY);
      hits.push({ rect: { x: r.x, y: r.y, w: r.w, h: desktop() ? 55 : 50 }, enabled: true, action: () => selected ? store.unequip(ITEM_DEFS[item.key].slot) : store.equip(item.uid) });
      const scrap = { x: r.x + r.w - 92, y: r.y + r.h - 39, w: 80, h: 29 };
      button(scrap, scrapUid === item.uid ? '确认拆解' : '拆解', () => {
        if (scrapUid === item.uid) { store.scrap(item.uid); scrapUid = null; } else scrapUid = item.uid;
      }, { color: RED, size: 10 });
    });
    if (!shown.length) text('仓库暂无装备 · 可直接用草稿装备出发', listX + listW / 2, listY + 70, 12, GRAY, 'center');
    if (pages > 1) {
      button({ x: listX, y: desktop() ? 566 : 584, w: 82, h: 30 }, '上一页', () => { page--; }, { enabled: page > 0, size: 10 });
      text((page + 1) + '/' + pages, listX + listW / 2, desktop() ? 586 : 604, 11, DARK, 'center');
      button({ x: listX + listW - 82, y: desktop() ? 566 : 584, w: 82, h: 30 }, '下一页', () => { page++; }, { enabled: page < pages - 1, size: 10 });
    }
    button({ x: desktop() ? 48 : 22, y: H - 58, w: 110, h: 38 }, '返回', () => window.__metaRuntime.goHome());
    button({ x: W - (desktop() ? 314 : 242), y: H - 64, w: desktop() ? 266 : 220, h: 46 }, '进入考场  →', () => { if (R.begin()) page = 0; }, { color: RED, size: 16 });
  }
  function drawSearch() {
    const s = R.state.search, p = modal('正在翻找草稿……', '战斗已暂停 · 搜索完成后选择带走物资', 520, 260);
    if (!s) return;
    const ratio = Math.max(0, Math.min(1, (Date.now() - s.started) / (s.end - s.started)));
    ctx.fillStyle = '#e7dfd0'; ctx.fillRect(p.x + 48, p.y + 116, p.w - 96, 18); jrect(p.x + 48, p.y + 116, p.w - 96, 18, INK, 1.5);
    if (ratio > 0) { ctx.save(); ctx.beginPath(); ctx.rect(p.x + 50, p.y + 118, (p.w - 100) * ratio, 14); ctx.clip(); scribbleFill(p.x + 50, p.y + 118, (p.w - 100) * ratio, 14, INK); ctx.restore(); }
    text(Math.floor(ratio * 100) + '%', W / 2, p.y + 164, 13, DARK, 'center');
    button({ x: W / 2 - 90, y: p.y + p.h - 52, w: 180, h: 34 }, '取消搜索', () => R.closeOverlay());
  }
  function drawLoot() {
    const id = R.state.loot && R.state.loot.current, items = id && R.state.loot[id] || [];
    const p = modal('搜索完成', items.length ? '普通背包 8 格 · 带不走会留在容器中' : '容器已空', 650, 450);
    items.slice(0, 4).forEach((item, i) => {
      const y = p.y + 102 + i * 54; ctx.fillStyle = 'rgba(255,250,238,0.96)'; ctx.fillRect(p.x + 30, y, p.w - 60, 44); jrect(p.x + 30, y, p.w - 60, 44, itemColor(item), 1.4);
      text(itemName(item), p.x + 44, y + 20, 14, itemColor(item), 'left', true); text(itemDesc(item), p.x + 44, y + 36, 10, GRAY);
    });
    button({ x: p.x + 30, y: p.y + p.h - 58, w: p.w / 2 - 42, h: 40 }, '全部带走', () => R.takeLoot(), { enabled: items.length > 0, color: RED });
    button({ x: p.x + p.w / 2 + 12, y: p.y + p.h - 58, w: p.w / 2 - 42, h: 40 }, '离开', () => R.closeOverlay());
  }
  function bagEntries() {
    const run = store.run; if (!run) return [];
    return run.bag.map(item => ({ item, zone: 'bag' })).concat(run.secure.map(item => ({ item, zone: 'secure' })), run.consumables.map(item => ({ item, zone: 'consumables' })));
  }
  function drawBag() {
    const run = store.run; if (!run) return;
    panel('背包与透明书皮', 'B / Esc 返回');
    text('普通 ' + run.bag.length + '/' + C.bagSize + ' · 保护 ' + run.secure.length + '/' + C.secureSize + ' · 消耗 ' + run.consumables.length + '/' + C.consumableSize, 24, 88, 12, DARK);
    text('保护格在死亡时直接入库；其他物资须成功撤离。', 24, 112, 11, GRAY);
    const entries = bagEntries(), per = desktop() ? 6 : 5, pages = Math.max(1, Math.ceil(entries.length / per)); page = Math.max(0, Math.min(page, pages - 1));
    const shown = entries.slice(page * per, page * per + per);
    shown.forEach((entry, i) => {
      const item = entry.item, col = desktop() ? i % 2 : 0, row = desktop() ? Math.floor(i / 2) : i;
      const w = desktop() ? (W - 112) / 2 : W - 48, h = desktop() ? 132 : 86;
      const r = { x: (desktop() ? 48 : 24) + col * (w + 16), y: 140 + row * (h + 14), w, h };
      ctx.fillStyle = entry.zone === 'secure' ? 'rgba(222,238,250,0.94)' : 'rgba(255,250,238,0.95)'; ctx.fillRect(r.x, r.y, r.w, r.h); jrect(r.x, r.y, r.w, r.h, itemColor(item), 1.6);
      text(itemName(item), r.x + 14, r.y + 28, 15, itemColor(item), 'left', true); text(itemDesc(item), r.x + 14, r.y + 51, 11, GRAY);
      text(entry.zone === 'secure' ? '透明书皮' : (entry.zone === 'consumables' ? '消耗品格' : '普通背包'), r.x + 14, r.y + h - 15, 10, entry.zone === 'secure' ? INK : GRAY);
      if (entry.zone === 'consumables') button({ x: r.x + r.w - 116, y: r.y + h - 48, w: 100, h: 34 }, '使用', () => {
        const result = store.useConsumable(run.runId, item.uid); if (result.ok) { player.hp = Math.min(player.maxhp, player.hp + player.maxhp * 0.4); toast('草稿绷带 · 回复 40% 生命'); }
      }, { color: '#2f8d68' });
      else if (entry.zone === 'bag') {
        button({ x: r.x + r.w - 224, y: r.y + h - 48, w: 100, h: 34 }, '保护', () => store.moveItem(run.runId, item.uid, 'bag', 'secure'), { enabled: run.secure.length < C.secureSize });
        if (item.kind === 'equipment') button({ x: r.x + r.w - 114, y: r.y + h - 48, w: 98, h: 34 }, '装备', () => { store.equipFromBag(run.runId, item.uid); R.syncEquipment(); }, { color: RED });
      } else button({ x: r.x + r.w - 116, y: r.y + h - 48, w: 100, h: 34 }, '取回', () => store.moveItem(run.runId, item.uid, 'secure', 'bag'), { enabled: run.bag.length < C.bagSize });
    });
    if (!shown.length) text('背包还是空的', W / 2, 310, 16, GRAY, 'center');
    if (pages > 1) {
      button({ x: 24, y: H - 114, w: 90, h: 32 }, '上一页', () => page--, { enabled: page > 0 }); text((page + 1) + '/' + pages, W / 2, H - 93, 12, DARK, 'center');
      button({ x: W - 114, y: H - 114, w: 90, h: 32 }, '下一页', () => page++, { enabled: page < pages - 1 });
    }
    button({ x: W / 2 - 100, y: H - 62, w: 200, h: 40 }, '返回考场', () => R.closeOverlay());
  }
  function drawMap() {
    panel('16 页拼接地图', desktop() ? 'M / Esc 返回 · 当前页激活，其余页休眠' : 'M / Esc 返回');
    const size = desktop() ? Math.min(610, H - 170) : W - 52;
    drawMiniMap((W - size) / 2, 102, size, desktop() ? size * 0.82 : 410, true);
    text('A1 出生／装订线撤离 · D4 撕页撤离 · C3 Boss／满分通道', W / 2, H - 92, 12, DARK, 'center');
    text('14:00 巡堂增强 · 20:00 收卷 · 25:00 未撤离判负', W / 2, H - 68, 11, RED, 'center');
    button({ x: W / 2 - 100, y: H - 52, w: 200, h: 36 }, '返回考场', () => R.closeOverlay());
  }
  function drawExtract() {
    const s = R.state.extract, p = modal('正在撤离', '装订线正在把这一页拉回现实', 520, 250); if (!s) return;
    const exit = C.exits.find(e => e.id === s.id), ratio = Math.max(0, Math.min(1, (Date.now() - s.started) / (s.end - s.started)));
    text(exit ? exit.name : '撤离点', W / 2, p.y + 110, 18, '#2f8d68', 'center', true);
    jrect(p.x + 50, p.y + 140, p.w - 100, 15, '#2f8d68', 1.8);
    if (ratio > 0) { ctx.save(); ctx.beginPath(); ctx.rect(p.x + 52, p.y + 142, (p.w - 104) * ratio, 11); ctx.clip(); scribbleFill(p.x + 52, p.y + 142, (p.w - 104) * ratio, 11, '#2f8d68'); ctx.restore(); }
    button({ x: W / 2 - 90, y: p.y + p.h - 48, w: 180, h: 32 }, '取消撤离', () => R.closeOverlay());
  }
  function teacherLines(cx, y, width) {
    ctx.save(); ctx.strokeStyle = RED; ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx - width / 2, y + 3); ctx.bezierCurveTo(cx - width * 0.2, y + 1, cx + width * 0.15, y - 2, cx + width * 0.52, y - 4); ctx.stroke();
    ctx.globalAlpha = 0.72; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.moveTo(cx - width * 0.43, y + 11); ctx.bezierCurveTo(cx - width * 0.12, y + 8, cx + width * 0.18, y + 5, cx + width * 0.47, y + 2); ctx.stroke(); ctx.restore();
  }
  function drawSummary() {
    const s = store.data.lastSettlement; if (!s) { state = 'extractionLobby'; return; }
    panel('', '');
    const success = s.outcome === 'extracted';
    text(success ? '撤离成功' : (s.outcome === 'timeout' ? '收卷超时' : '本次撤离失败'), 42, 76, 27, RED, 'left', true);
    const score = Math.min(100, (success ? 45 : 10) + s.kills + s.stored.length * 6 + (s.recovered ? 12 : 0));
    text(score, W - 76, 79, 42, RED, 'center', true); teacherLines(W - 76, 91, 102);
    text(success ? '这份幻想带回来了，给你贴上优秀作业！' : '想法留下了，下次记得把物资带回现实！', 42, 116, 13, RED);
    jline(42, 142, W - 42, 142, RED, 1.2);
    text('击杀 ' + s.kills + ' · 墨点 +' + s.earnedInk + ' · 纸屑 +' + s.earnedPaper + (s.recovered ? ' · 残页已回收' : ''), 42, 174, 13, DARK);
    text(success ? '本局入库' : '保护格入库', 42, 216, 17, INK, 'left', true);
    const shown = s.stored.slice(0, desktop() ? 6 : 4);
    shown.forEach((item, i) => {
      const col = desktop() ? i % 2 : 0, row = desktop() ? Math.floor(i / 2) : i, w = desktop() ? (W - 108) / 2 : W - 84;
      const r = { x: 42 + col * (w + 24), y: 238 + row * 62, w, h: 50 };
      ctx.fillStyle = 'rgba(255,250,238,0.94)'; ctx.fillRect(r.x, r.y, r.w, r.h); jrect(r.x, r.y, r.w, r.h, itemColor(item), 1.4);
      text(itemName(item), r.x + 12, r.y + 23, 13, itemColor(item), 'left', true); text(itemDesc(item), r.x + 12, r.y + 40, 10, GRAY);
    });
    if (!shown.length) text(success ? '本局没有装备入库，资源已计入局外存档' : '透明书皮为空，未保留物资', W / 2, 270, 13, GRAY, 'center');
    if (s.residueLeft) text('草稿残页仍在考场 · 下局同种子可回收，回收后仍须撤离', W / 2, H - 142, 12, RED, 'center');
    button({ x: 42, y: H - 76, w: desktop() ? 210 : 130, h: 44 }, '返回手账', () => window.__metaRuntime.goHome());
    button({ x: W - (desktop() ? 280 : 212), y: H - 76, w: desktop() ? 238 : 170, h: 44 }, '再次出战', () => { state = 'extractionLobby'; page = 0; }, { color: RED });
  }
  function promptRect() {
    const w = Math.min(desktop() ? 520 : W - 36, 420);
    return { x: (W - w) / 2, y: desktop() ? H - 144 : H - 250, w, h: 38 };
  }
  function channelRect() {
    const w = Math.min(420, W - 40);
    return { x: (W - w) / 2, y: desktop() ? H - 154 : H - 260, w, h: 62 };
  }
  function drawChannel() {
    const channel = R.state.search || R.state.extract; if (!channel) return;
    const searching = !!R.state.search, ratio = Math.max(0, Math.min(1, (gameTime - channel.started) / (channel.end - channel.started)));
    const r = channelRect(), x = r.x, y = r.y, w = r.w;
    ctx.fillStyle = 'rgba(255,250,238,0.96)'; ctx.fillRect(x, y, w, 62); jrect(x, y, w, 62, searching ? INK : '#2f8d68', 1.8);
    text((searching ? '搜索中 · ' : '撤离中 · ') + Math.floor(ratio * 100) + '%', W / 2, y + 22, 13, searching ? INK : '#2f8d68', 'center', true);
    ctx.fillStyle = '#e7dfd0'; ctx.fillRect(x + 24, y + 36, w - 48, 10);
    ctx.fillStyle = searching ? INK : '#2f8d68'; ctx.fillRect(x + 24, y + 36, (w - 48) * ratio, 10);
    text('移动 / 受击打断 · 点击此框或按 F 取消', W / 2, y + 58, 9, GRAY, 'center');
    hits.push({ rect: r, enabled: true, action: () => R.interact() });
  }
  function drawHud() {
    if (!R.active()) return;
    const run = store.run, remain = Math.max(0, C.deadline - gameTime), min = Math.floor(remain / 60), sec = Math.floor(remain % 60);
    ctx.fillStyle = 'rgba(255,250,238,0.94)'; ctx.fillRect(10, 8, W - 20, desktop() ? 58 : 62); jrect(10, 8, W - 20, desktop() ? 58 : 62, INK, 1.4);
    text(R.currentPage + ' · ' + C.pages.find(p => p.id === R.currentPage).name, 24, 34, desktop() ? 18 : 15, INK, 'left', true);
    text(String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0'), W / 2, 36, desktop() ? 24 : 20, remain <= 300 ? RED : INK, 'center', true);
    text(remain <= 300 ? '收卷倒计时' : '撤离倒计时', W / 2, 55, 10, remain <= 300 ? RED : GRAY, 'center');
    text('背包 ' + run.bag.length + '/' + C.bagSize + ' · 书皮 ' + run.secure.length + '/' + C.secureSize, W - 24, 32, 12, DARK, 'right', true);
    text('击杀 ' + kills + ' · ' + (gameTime >= C.collectAt ? '收卷中' : (gameTime >= C.alertAt ? '巡堂增强' : '探索中')), W - 24, 53, 10, gameTime >= C.alertAt ? RED : GRAY, 'right');
    text('Lv.' + player.level, 24, 56, 11, DARK);
    if (R.state.prompt && !R.state.search && !R.state.extract) {
      const r = promptRect();
      ctx.fillStyle = 'rgba(255,250,238,0.95)'; ctx.fillRect(r.x, r.y, r.w, r.h); jrect(r.x, r.y, r.w, r.h, INK, 1.5);
      text(R.state.prompt, W / 2, r.y + 25, 12, INK, 'center', true, r.w - 16);
      hits.push({ rect: r, enabled: true, action: () => R.interact() });
    }
    drawChannel();
    const br = bagButtonRect(), mr = mapButtonRect();
    button(br, '背包 B', () => R.openBag(), { size: 11 }); button(mr, '地图 M', () => R.openMap(), { size: 11 });
    const current = C.pages.find(p => p.id === R.currentPage), links = [];
    if (current.col > 0) links.push('← ' + C.pages[current.index - 1].id);
    if (current.col < C.cols - 1) links.push('→ ' + C.pages[current.index + 1].id);
    if (current.row > 0) links.push('↑ ' + C.pages[current.index - C.cols].id);
    if (current.row < C.rows - 1) links.push('↓ ' + C.pages[current.index + C.cols].id);
    if (links.length) text('翻页 ' + links.join(' · '), W - 24, desktop() ? 204 : 158, 11, RED, 'right', true);
  }
  function bagButtonRect() { return desktop() ? { x: W - 282, y: 144, w: 124, h: 38 } : { x: W - 170, y: 100, w: 70, h: 32 }; }
  function mapButtonRect() { return desktop() ? { x: W - 142, y: 144, w: 124, h: 38 } : { x: W - 88, y: 100, w: 70, h: 32 }; }
  const baseDrawHUD = drawHUD;
  drawHUD = function() { if (R.active()) { drawHud(); baseDrawHUD({ extraction: true }); } else baseDrawHUD(); };
  const baseDrawBuildButton = drawBuildButton;
  drawBuildButton = function() { baseDrawBuildButton(); };
  const baseRender = render;
  render = function() {
    R.tickOverlay();
    if (state === 'metaHome' || state === 'play') hits = [];
    baseRender();
    if (uiStates.includes(state)) hits = [];
    if (state === 'metaHome') drawHomeEntry();
    if (state !== lastState) { page = 0; scrapUid = null; lastState = state; }
    if (state === 'extractionLobby') drawLobby();
    else if (state === 'extractionSearch') drawSearch();
    else if (state === 'extractionLoot') drawLoot();
    else if (state === 'extractionBag') drawBag();
    else if (state === 'extractionMap') drawMap();
    else if (state === 'extractionExtract') drawExtract();
    else if (state === 'extractionSummary') drawSummary();
  };
  function runHits(e) {
    const p = toLogical(e);
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].enabled && pointInRect(p, hits[i].rect)) { hits[i].action(); return true; }
    return false;
  }
  window.addEventListener('pointerdown', e => {
    if (e.target !== canvas) return;
    if (state === 'metaHome') {
      if (pointInRect(toLogical(e), homeEntryRect())) { e.preventDefault(); e.stopImmediatePropagation(); state = 'extractionLobby'; page = 0; }
      return;
    }
    if (uiStates.includes(state)) { e.preventDefault(); e.stopImmediatePropagation(); runHits(e); return; }
    if (state === 'play' && R.active()) {
      const p = toLogical(e), interactionRect = (R.state.search || R.state.extract) ? channelRect() : promptRect();
      if (pointInRect(p, bagButtonRect())) { e.preventDefault(); e.stopImmediatePropagation(); R.openBag(); }
      else if (pointInRect(p, mapButtonRect())) { e.preventDefault(); e.stopImmediatePropagation(); R.openMap(); }
      else if (R.state.prompt && pointInRect(p, interactionRect)) { e.preventDefault(); e.stopImmediatePropagation(); R.interact(); }
    }
  }, true);
  window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (state === 'play' && R.active() && !e.repeat && ['f', 'b', 'm'].includes(key)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (key === 'f') R.interact(); else if (key === 'b') R.openBag(); else R.openMap(); return;
    }
    if (uiStates.includes(state) && !e.repeat) {
      if (key === 'escape' || (key === 'b' && state === 'extractionBag') || (key === 'm' && state === 'extractionMap')) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (state === 'extractionLobby' || state === 'extractionSummary') window.__metaRuntime.goHome(); else R.closeOverlay();
      } else if (key === 'f' && state === 'extractionLoot') { e.preventDefault(); e.stopImmediatePropagation(); R.takeLoot(); }
    }
  }, true);
  window.ExtractionUI = { drawMiniMap, get hits() { return hits; }, homeEntryRect };
})();
