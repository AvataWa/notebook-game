/* 逐关槽位扩展：集中计算容量、翻页强提示，以及扩容后的首轮三选一保底。 */
(() => {
  'use strict';
  const S = { guarantees: [], notice: null, badge: null, shownStages: new Set() };
  const rule = () => BATTLE.progression.slotProgression;

  function capacities(stage = 1, characterId = '') {
    const r = rule(), page = Math.max(1, Math.floor(Number(stage) || 1));
    if (characterId === 'single') return {
      active: 1,
      supports: [r.singleSupportBase + r.singleSupportUnlocks.filter(s => s <= page).length]
    };
    return {
      active: r.activeStages.filter(s => s <= page).length,
      supports: r.supportBase.map((base, i) => base + r.supportUnlocks[i].filter(s => s <= page).length)
    };
  }

  function unlockAt(stage, characterId = '') {
    const page = Math.max(1, Math.floor(Number(stage) || 1));
    if (page <= 1) return null;
    const before = capacities(page - 1, characterId), after = capacities(page, characterId);
    if (after.active > before.active) return {
      stage: page, type: 'active', activeIndex: after.active - 1, before: before.active, after: after.active
    };
    for (let i = 0; i < after.supports.length; i++) {
      if (after.supports[i] > before.supports[i]) return {
        stage: page, type: 'support', activeIndex: i, before: before.supports[i], after: after.supports[i]
      };
    }
    return null;
  }

  function activeFor(unlock) {
    return player && player.actives && player.actives[unlock.activeIndex] || null;
  }

  function onStage(stage) {
    const unlock = unlockAt(stage, player && player.characterId);
    if (!unlock || S.shownStages.has(unlock.stage)) return false;
    S.shownStages.add(unlock.stage);
    S.guarantees.push(Object.assign({}, unlock));
    S.notice = Object.assign({}, unlock, { shownAt: Date.now(), inputUntil: Date.now() + rule().noticeInputLock * 1000 });
    state = 'slotUnlock';
    joy.active = false; joy.dx = 0; joy.dy = 0;
    for (const key of Object.keys(keys)) keys[key] = false;
    if (player.surgeCharging) cancelInkSurgeCharge(player.surgePointerId);
    if (globalThis.CombatFeelRuntime) CombatFeelRuntime.sound('parry');
    return true;
  }

  function matches(card, unlock) {
    if (!card) return false;
    if (unlock.type === 'active') return card.kind === 'active' && player.actives.length < activeCap();
    const active = activeFor(unlock);
    return !!active && card.kind === 'support' && card.skill === active.id && active.supports.length < supportCap(unlock.activeIndex);
  }

  function applyGuarantee(pool, picks) {
    const result = picks.slice();
    for (let i = 0; i < S.guarantees.length; i++) {
      const unlock = S.guarantees[i], candidates = pool.filter(card => matches(card, unlock));
      if (!candidates.length) continue;
      const existing = result.find(card => matches(card, unlock));
      const chosen = existing || weightedOptionPicks(candidates, 1)[0];
      if (!chosen) continue;
      chosen.slotGuarantee = true;
      if (!existing) {
        if (result.length) result[result.length - 1] = chosen;
        else result.push(chosen);
      }
      S.guarantees.splice(i, 1);
      break;
    }
    return result;
  }

  function dismiss() {
    if (state !== 'slotUnlock' || !S.notice || Date.now() < S.notice.inputUntil) return false;
    S.badge = { type: S.notice.type, activeIndex: S.notice.activeIndex, stage: S.notice.stage };
    S.notice = null; state = 'play'; player.goldT = Math.max(player.goldT, 0.5);
    return true;
  }
  function acknowledge() { S.badge = null; }
  function tick() { /* 输入锁使用真实时间；暂停期间战斗计时不推进。 */ }

  function block(e) {
    if (state !== 'slotUnlock') return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  window.addEventListener('keydown', e => {
    if (state !== 'slotUnlock') return;
    block(e);
    if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) dismiss();
  }, true);
  window.addEventListener('keyup', block, true);
  window.addEventListener('pointerdown', e => {
    if (state !== 'slotUnlock') return;
    block(e); dismiss();
  }, { capture: true, passive: false });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, block, { capture: true, passive: false });

  function text(value, x, y, size, color = DARK, align = 'left', bold = false, maxWidth) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT;
    ctx.fillText(String(value), x, y, maxWidth);
  }
  function drawSlots(unlock, y, wide, accent) {
    const single = player.characterId === 'single';
    const count = unlock.type === 'active' ? MAX_ACTIVES : (single ? 8 : MAX_SUPPORTS);
    const opened = unlock.type === 'active' ? unlock.after : capacities(unlock.stage, player.characterId).supports[unlock.activeIndex];
    const size = wide ? (count === 8 ? 34 : 40) : (count === 8 ? 26 : 34);
    const gap = wide ? 8 : 6, total = count * size + (count - 1) * gap;
    for (let i = 0; i < count; i++) {
      const x = -total / 2 + i * (size + gap), fresh = i === (unlock.type === 'active' ? unlock.activeIndex : opened - 1);
      ctx.fillStyle = i < opened ? (fresh ? 'rgba(205,222,248,0.72)' : 'rgba(255,250,238,0.96)') : 'rgba(154,154,154,0.09)';
      ctx.fillRect(x, y, size, size);
      jrect(x, y, size, size, fresh ? accent : (i < opened ? INK : GRAY), fresh ? 2.4 : 1.3);
      text(i < opened ? (fresh ? '+1' : String(i + 1)) : '×', x + size / 2, y + size / 2 + (fresh ? 6 : 4), fresh ? 17 : 12,
        fresh ? accent : (i < opened ? INK : GRAY), 'center', fresh);
    }
  }
  function drawNotice() {
    const n = S.notice; if (!n) return;
    ctx.fillStyle = 'rgba(32,30,29,0.66)'; ctx.fillRect(0, 0, W, H);
    const wide = W > 600, w = wide ? 480 : W - 42, h = wide ? 316 : 322;
    const accent = n.type === 'active' ? INK : PURPLE;
    const age = Math.max(0, (Date.now() - n.shownAt) / 1000), pop = Math.min(1, age / 0.18);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(0.94 + pop * 0.06, 0.94 + pop * 0.06);
    ctx.globalAlpha = Math.min(1, pop * 1.5);
    setSeed(7400 + n.stage);
    ctx.fillStyle = PAPER; ctx.fillRect(-w / 2, -h / 2, w, h); jrect(-w / 2, -h / 2, w, h, INK, 2.1);
    text('构筑扩展', 0, -h / 2 + 34, wide ? 21 : 19, INK, 'center', true);
    text('第 ' + n.stage + ' 页 · 新槽位', 0, -h / 2 + 56, 11, GRAY, 'center');

    const cardW = wide ? 360 : w - 48, cardH = wide ? 208 : 214, cardX = -cardW / 2, cardY = -h / 2 + 76;
    ctx.fillStyle = 'rgba(255,250,238,0.97)'; ctx.fillRect(cardX, cardY, cardW, cardH);
    jrect(cardX, cardY, cardW, cardH, accent, 2.2);
    const chipW = 86, chipH = 24;
    ctx.fillStyle = PAPER; ctx.fillRect(-chipW / 2, cardY - chipH / 2, chipW, chipH);
    jrect(-chipW / 2, cardY - chipH / 2, chipW, chipH, accent, 1.3);
    text(n.type === 'active' ? '新主动' : '新辅助', 0, cardY + 5, 11, accent, 'center', true);

    const active = activeFor(n), activeName = active && SKILL_DEFS[active.id] ? ' · ' + SKILL_DEFS[active.id].name : '';
    const title = n.type === 'active' ? ['一号', '二号', '三号', '四号'][n.activeIndex] + '主动槽解锁'
      : ['一号位', '二号位', '三号位', '四号位'][n.activeIndex] + activeName;
    text(title, 0, cardY + 43, wide ? 19 : 16, INK, 'center', true, cardW - 30);
    text((n.type === 'active' ? '主动槽  ' : '辅助槽  ') + n.before + '  →  ' + n.after,
      0, cardY + 76, wide ? 23 : 20, accent, 'center', true);
    drawSlots(n, cardY + 91, wide, accent);
    text(n.type === 'active' ? '下次三选一必含可直接装备的新主动' : '下次三选一优先补上这个栏位的辅助',
      0, cardY + cardH - 22, wide ? 11 : 9, DARK, 'center', false, cardW - 24);
    const locked = Date.now() < n.inputUntil;
    text(locked ? '正在标注新槽位…' : '收下扩展 · 点击 / 空格', 0, h / 2 - 15, 12, locked ? GRAY : accent, 'center', true);
    ctx.restore();
  }
  function drawBadge() {
    if (!S.badge || !['play', 'levelup'].includes(state)) return;
    const r = buildRect, w = 66, h = 22, x = r.x + r.w / 2 - w / 2, y = r.y - 28;
    ctx.fillStyle = 'rgba(255,250,238,0.97)'; ctx.fillRect(x, y, w, h); jrect(x, y, w, h, PURPLE, 1.7);
    text('新槽位', x + w / 2, y + 15, 11, PURPLE, 'center', true);
  }

  const baseResetGame = resetGame;
  resetGame = function() {
    S.guarantees = []; S.notice = null; S.badge = null; S.shownStages.clear();
    return baseResetGame();
  };
  const baseRender = render;
  render = function() {
    const result = baseRender();
    if (state === 'slotUnlock') drawNotice(); else drawBadge();
    return result;
  };

  window.SlotProgressionRuntime = {
    capacities, unlockAt, onStage, applyGuarantee, dismiss, acknowledge, tick,
    get notice() { return S.notice ? Object.assign({}, S.notice) : null; },
    get guarantees() { return S.guarantees.map(g => Object.assign({}, g)); },
    get badge() { return S.badge ? Object.assign({}, S.badge) : null; }
  };
})();
