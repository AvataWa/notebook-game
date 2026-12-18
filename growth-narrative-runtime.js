/* 成长主线：手绘五格开场、失败分级、短纸签、完整记忆与双端记忆手账。 */
(() => {
  'use strict';
  const N = globalThis.NarrativeRuntime, COPY = globalThis.GROWTH_NARRATIVE_COPY;
  if (!N || !COPY || !globalThis.CharacterRuntime) return;
  const S = N.state, memories = COPY.MEMORIES;
  const saved = S.progress.growth && typeof S.progress.growth === 'object' ? S.progress.growth : {};
  const growth = S.progress.growth = {
    count: Math.max(0, Math.min(memories.length, Math.floor(+saved.count || 0))),
    variants: saved.variants && typeof saved.variants === 'object' ? saved.variants : {},
    lastPaper: typeof saved.lastPaper === 'string' ? saved.lastPaper.slice(0, 240) : '',
    openingSeen: saved.openingSeen === true,
    openingRevision: Math.max(0, Math.floor(+saved.openingRevision || 0))
  };
  let opening = null, playback = null, pending = null, journalIndex = growth.count;
  let startFirstBosses = [];
  const desktop = () => typeof isDesktopLayout === 'function' && isDesktopLayout();
  const narrativeEnabled = () => !globalThis.SettingsRuntime || SettingsRuntime.narrativeEnabled;
  const save = () => { if (typeof N.save === 'function') N.save(); };
  const memory = id => memories[Math.max(0, Math.min(memories.length - 1, id - 1))];
  const openingImages = typeof Image === 'undefined' ? [] : COPY.OPENING.map((_, index) => {
    const image = new Image();
    image.decoding = 'async';
    image.src = 'assets/opening-comic-' + (index + 1) + '.png?v=20261219-opening-comic-v2';
    return image;
  });
  const openingAssetsReady = () => openingImages.length === COPY.OPENING.length && openingImages.every(image => image.complete && image.naturalWidth > 0);

  function text(value, x, y, size = 14, color = DARK, align = 'left', bold = false) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT;
    ctx.fillText(String(value), x, y);
  }
  function wrap(value, width, size) {
    ctx.font = size + 'px ' + FONT;
    const result = [];
    for (const paragraph of String(value || '').split('\n')) {
      let line = '';
      for (const ch of paragraph) {
        if (line && ctx.measureText(line + ch).width > width) { result.push(line); line = ch; }
        else line += ch;
      }
      if (line || !paragraph) result.push(line);
    }
    return result;
  }
  function paragraph(value, x, y, width, size = 14, lineHeight = 23, color = DARK, maxLines = 20) {
    const rows = wrap(value, width, size).slice(0, maxLines);
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.font = size + 'px ' + FONT;
    rows.forEach((row, i) => ctx.fillText(row, x, y + i * lineHeight));
    return y + rows.length * lineHeight;
  }
  function button(rect, label, enabled = true, color = INK) {
    ctx.fillStyle = enabled ? 'rgba(255,250,238,0.96)' : 'rgba(220,215,203,0.55)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h); jrect(rect.x, rect.y, rect.w, rect.h, enabled ? color : GRAY, 1.8);
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 5, desktop() ? 14 : 12, enabled ? color : GRAY, 'center', true);
  }
  function pageBase(title, subtitle) {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(90,150,200,0.16)'; ctx.lineWidth = 1;
    for (let y = 82; y < H; y += desktop() ? 30 : 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    text(title, desktop() ? 48 : 24, desktop() ? 55 : 48, desktop() ? 27 : 22, INK, 'left', true);
    if (subtitle) text(subtitle, W - (desktop() ? 48 : 24), desktop() ? 53 : 47, desktop() ? 13 : 10, GRAY, 'right');
  }
  function panelRect() {
    return desktop() ? { x: 148, y: 82, w: W - 296, h: H - 158 } : { x: 20, y: 82, w: W - 40, h: H - 166 };
  }
  function actionRects() {
    return desktop() ? {
      skip: { x: W - 144, y: 20, w: 96, h: 36 },
      next: { x: W - 250, y: H - 62, w: 202, h: 40 }
    } : {
      skip: { x: W - 92, y: 18, w: 68, h: 32 },
      next: { x: 96, y: H - 66, w: W - 192, h: 38 }
    };
  }

  /* 使用已确认的非专业学生涂鸦五格；字幕仍由 Canvas 排版，保证手机端可读。 */
  function drawOpeningArt(index, r) {
    const image = openingImages[index];
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    ctx.fillStyle = '#faf7ee'; ctx.fillRect(r.x, r.y, r.w, r.h);
    if (image && image.complete && image.naturalWidth > 0) {
      const scale = Math.min(r.w / image.naturalWidth, r.h / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      ctx.drawImage(image, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
    }
    ctx.restore(); jrect(r.x, r.y, r.w, r.h, INK, 1.6);
  }

  function drawOpening() {
    const entry = COPY.OPENING[opening.index], p = panelRect(), a = actionRects(), count = COPY.OPENING.length;
    pageBase('坏了！我穿进作业本了！', '五格开场 · ' + (opening.index + 1) + ' / ' + count);
    const art = { x: p.x + 18, y: p.y + 16, w: p.w - 36, h: p.h * (desktop() ? 0.63 : 0.57) };
    drawOpeningArt(opening.index, art);
    let y = art.y + art.h + (desktop() ? 39 : 32);
    text(entry.title, p.x + 22, y, desktop() ? 19 : 16, INK, 'left', true); y += desktop() ? 30 : 25;
    if (entry.speaker) { text(entry.speaker + '：', p.x + 22, y, desktop() ? 14 : 12, PURPLE, 'left', true); y += 22; }
    for (const line of entry.lines) {
      y = paragraph(line, p.x + 22, y, p.w - 44, desktop() ? 16 : 13, desktop() ? 25 : 20, DARK, 2) + 2;
    }
    if (entry.footer) text(entry.footer, p.x + 22, p.y + p.h - 18, desktop() ? 12 : 10, GRAY);
    for (let i = 0; i < count; i++) jcircle(W / 2 + (i - (count - 1) / 2) * 20, H - 80, i === opening.index ? 4 : 2.5, i === opening.index ? RED : GRAY, 1.2);
    button(a.skip, '跳过', true, GRAY); button(a.next, opening.index === count - 1 ? '开始第 27 次逃离' : '下一格');
  }

  function attachRunStart() {
    if (S.currentRun) S.currentRun.growthFirstBosses = startFirstBosses.slice();
  }
  const baseConfirm = CharacterRuntime.confirmSelection;
  CharacterRuntime.confirmSelection = function() {
    const m = globalThis.__metaRuntime;
    startFirstBosses = m && Array.isArray(m.data.firstBosses) ? m.data.firstBosses.slice() : [];
    if (growth.openingRevision < 3 && narrativeEnabled()) {
      CharacterRuntime.selectCharacter(CharacterRuntime.viewId);
      opening = { index: 0 }; growth.openingSeen = true; growth.openingRevision = 3; S.progress.openingSeen = true; save(); state = 'growthOpening'; return true;
    }
    const result = baseConfirm(); attachRunStart(); return result;
  };
  function finishOpening() {
    if (!opening) return false;
    opening = null; S.suppressIntroOnce = true;
    const result = baseConfirm(); attachRunStart(); return result;
  }
  function advanceOpening() {
    if (!opening) return false;
    if (opening.index >= COPY.OPENING.length - 1) return finishOpening();
    opening.index++; return true;
  }

  /* 记录失败但不改变旧结算文案；成长内容只在判卷完成后分级展示。 */
  const baseSettlementText = N.settlementText;
  N.settlementText = function(win) {
    const result = baseSettlementText(win), current = S.currentRun;
    if (!win && current && current.mode === 'normal' && !current.growthProcessed && growth.count < memories.length) {
      current.growthProcessed = true;
      const id = growth.count + 1, entry = memory(id), last = S.progress.lastRun;
      const before = Array.isArray(current.growthFirstBosses) ? current.growthFirstBosses : [];
      const m = globalThis.__metaRuntime, after = m && Array.isArray(m.data.firstBosses) ? m.data.firstBosses : before;
      const newBoss = after.some(stage => !before.includes(stage));
      const variant = (last && last.record) || newBoss ? 'full' : 'short';
      growth.count = id; growth.variants[id] = variant; growth.lastPaper = variant === 'full' ? entry.next : entry.short;
      pending = { id, variant }; save();
    }
    return result;
  };
  const baseHomeText = N.homeText;
  N.homeText = function() { return growth.lastPaper || baseHomeText(); };

  function afterSettlement() {
    if (!pending) return false;
    const current = pending; pending = null;
    if (current.variant === 'full' && narrativeEnabled()) {
      playback = { id: current.id, index: 0 }; state = 'growthMemory'; return true;
    }
    return false;
  }
  function finishPlayback() {
    if (!playback) return false;
    playback = null; state = 'metaHome'; return true;
  }
  function advancePlayback() {
    if (!playback) return false;
    if (playback.index >= memory(playback.id).full.length - 1) return finishPlayback();
    playback.index++; return true;
  }

  function drawMemoryGlyph(id, cx, cy, scale) {
    const s = scale, kind = (id - 1) % 4;
    if (kind === 0) {
      jcircle(cx, cy, 44 * s, INK, 2.4); jline(cx, cy, cx, cy - 30 * s, INK, 2.5); jline(cx, cy, cx + 24 * s, cy + 13 * s, RED, 2.2);
      for (let i = 0; i < id; i += Math.max(1, Math.floor(id / 8))) jline(cx - 55 * s + i * 3 * s, cy + 61 * s, cx - 51 * s + i * 3 * s, cy + 49 * s, GRAY, 1);
    } else if (kind === 1) {
      jrect(cx - 60 * s, cy - 52 * s, 120 * s, 105 * s, INK, 2.2);
      for (let y = cy - 30 * s; y < cy + 40 * s; y += 20 * s) jline(cx - 48 * s, y, cx + 46 * s, y, LINE, 1.2);
      jline(cx - 42 * s, cy + 28 * s, cx + 44 * s, cy - 36 * s, RED, 3);
    } else if (kind === 2) {
      jrect(cx - 43 * s, cy - 62 * s, 86 * s, 124 * s, INK, 3); jcircle(cx + 23 * s, cy, 5 * s, RED, 2);
      jline(cx - 80 * s, cy + 62 * s, cx - 16 * s, cy + 22 * s, GRAY, 2); jline(cx + 76 * s, cy + 62 * s, cx + 16 * s, cy + 22 * s, GRAY, 2);
    } else {
      drawStick(cx - 22 * s, cy + 35 * s, 53 * s, 0, INK); jline(cx - 4 * s, cy + 4 * s, cx + 69 * s, cy - 57 * s, PURPLE, 5);
      jline(cx + 69 * s, cy - 57 * s, cx + 81 * s, cy - 72 * s, INK, 2);
    }
  }
  function drawPlayback() {
    const entry = memory(playback.id), p = panelRect(), a = actionRects();
    pageBase('新纪录 · 找回一段记忆', '第 ' + String(playback.id).padStart(2, '0') + ' 夜 · ' + (playback.index + 1) + ' / ' + entry.full.length);
    const artH = desktop() ? 190 : 138;
    ctx.fillStyle = 'rgba(255,250,238,0.74)'; ctx.fillRect(p.x, p.y, p.w, artH); jrect(p.x, p.y, p.w, artH, LINE, 1.4);
    drawMemoryGlyph(playback.id + playback.index, p.x + (desktop() ? 130 : p.w / 2), p.y + artH / 2, desktop() ? 1 : 0.72);
    if (desktop()) {
      text('第 ' + String(playback.id).padStart(2, '0') + ' 夜', p.x + 250, p.y + 70, 16, GRAY);
      text(entry.title, p.x + 250, p.y + 116, 28, INK, 'left', true);
    }
    let y = p.y + artH + (desktop() ? 46 : 32);
    if (!desktop()) { text(entry.title, p.x + 18, y, 17, INK, 'left', true); y += 31; }
    paragraph(entry.full[playback.index], p.x + (desktop() ? 38 : 18), y, p.w - (desktop() ? 76 : 36), desktop() ? 17 : 14, desktop() ? 29 : 24, DARK, desktop() ? 7 : 9);
    if (playback.index === entry.full.length - 1) paragraph(entry.next, p.x + (desktop() ? 38 : 18), p.y + p.h - 35, p.w - (desktop() ? 76 : 36), desktop() ? 13 : 11, 20, PURPLE, 2);
    button(a.skip, '跳过', true, GRAY); button(a.next, playback.index === entry.full.length - 1 ? '收下这段记忆' : '下一格');
  }

  function journalRects() {
    return desktop() ? {
      back: { x: 48, y: H - 72, w: 120, h: 40 },
      prev: { x: W / 2 - 180, y: H - 72, w: 110, h: 40 },
      next: { x: W / 2 + 70, y: H - 72, w: 110, h: 40 }
    } : {
      back: { x: 24, y: H - 61, w: 84, h: 36 },
      prev: { x: 126, y: H - 61, w: 92, h: 36 },
      next: { x: 236, y: H - 61, w: 115, h: 36 }
    };
  }
  function openJournal() {
    if (state !== 'metaHome') return false;
    journalIndex = growth.count; state = 'growthJournal'; return true;
  }
  function closeJournal() { if (state === 'growthJournal') state = 'metaHome'; }
  function turnJournal(direction) {
    if (!growth.count) return;
    journalIndex = Math.max(1, Math.min(growth.count, journalIndex + direction));
  }
  function drawJournal() {
    pageBase('记忆手账', '已找回 ' + growth.count + ' / ' + memories.length);
    const r = journalRects();
    if (!growth.count) {
      const p = panelRect(); text('这里还没有被找回的记忆。', W / 2, p.y + 160, desktop() ? 21 : 16, GRAY, 'center', true);
      paragraph('失败时会留下一个新细节；突破新进度时，会展开完整记忆。无论是否观看，文本都会保存在这里。', p.x + 20, p.y + 205, p.w - 40, desktop() ? 15 : 13, 24, DARK, 4);
      button(r.back, '返回'); return;
    }
    const entry = memory(journalIndex), p = desktop() ? { x: 90, y: 95, w: W - 180, h: H - 190 } : { x: 20, y: 82, w: W - 40, h: H - 164 };
    ctx.fillStyle = 'rgba(255,250,238,0.9)'; ctx.fillRect(p.x, p.y, p.w, p.h); jrect(p.x, p.y, p.w, p.h, INK, 1.8);
    text('第 ' + String(journalIndex).padStart(2, '0') + ' 夜', p.x + 24, p.y + 36, desktop() ? 14 : 11, GRAY);
    text(entry.title, p.x + 24, p.y + (desktop() ? 78 : 72), desktop() ? 26 : 19, INK, 'left', true);
    text(growth.variants[journalIndex] === 'full' ? '新纪录完整版' : '纸签短版 · 完整记忆已收录', p.x + 24, p.y + (desktop() ? 108 : 101), desktop() ? 13 : 10, PURPLE);
    const shortY = p.y + (desktop() ? 142 : 132);
    ctx.fillStyle = 'rgba(210,225,255,0.24)'; ctx.fillRect(p.x + 20, shortY - 23, p.w - 40, desktop() ? 76 : 86); jrect(p.x + 20, shortY - 23, p.w - 40, desktop() ? 76 : 86, LINE, 1.1);
    paragraph(entry.short, p.x + 34, shortY, p.w - 68, desktop() ? 14 : 12, desktop() ? 23 : 20, DARK, 3);
    const fullY = shortY + (desktop() ? 105 : 115);
    text('完整记忆', p.x + 24, fullY, desktop() ? 15 : 12, INK, 'left', true);
    let y = fullY + (desktop() ? 31 : 26);
    for (const part of entry.full) {
      y = paragraph(part, p.x + 24, y, p.w - 48, desktop() ? 15 : 12, desktop() ? 26 : 20, DARK, desktop() ? 5 : 6) + (desktop() ? 12 : 8);
    }
    button(r.back, '返回'); button(r.prev, '← 上一夜', journalIndex > 1); button(r.next, '下一夜 →', journalIndex < growth.count);
    text(journalIndex + ' / ' + growth.count, W / 2, H - (desktop() ? 104 : 91), desktop() ? 12 : 10, GRAY, 'center');
  }

  const baseRender = render;
  render = function() {
    const result = baseRender();
    if (state === 'growthOpening' && opening) drawOpening();
    else if (state === 'growthMemory' && playback) drawPlayback();
    else if (state === 'growthJournal') drawJournal();
    return result;
  };
  canvas.addEventListener('pointerdown', e => {
    if (!['growthOpening', 'growthMemory', 'growthJournal'].includes(state)) return;
    e.preventDefault(); e.stopImmediatePropagation(); const p = toLogical(e);
    if (state === 'growthOpening') {
      const r = actionRects(); if (pointInRect(p, r.skip)) finishOpening(); else advanceOpening(); return;
    }
    if (state === 'growthMemory') {
      const r = actionRects(); if (pointInRect(p, r.skip)) finishPlayback(); else advancePlayback(); return;
    }
    const r = journalRects();
    if (pointInRect(p, r.back)) closeJournal();
    else if (pointInRect(p, r.prev)) turnJournal(-1);
    else if (pointInRect(p, r.next)) turnJournal(1);
  }, true);
  window.addEventListener('keydown', e => {
    if (!['growthOpening', 'growthMemory', 'growthJournal'].includes(state) || e.defaultPrevented) return;
    if (state === 'growthJournal') {
      if (e.key === 'Escape') closeJournal();
      else if (e.key === 'ArrowLeft') turnJournal(-1);
      else if (e.key === 'ArrowRight') turnJournal(1);
      else return;
    } else {
      if (e.key === 'Escape') { if (state === 'growthOpening') finishOpening(); else finishPlayback(); }
      else if (e.key === 'Enter' || e.key === ' ') { if (state === 'growthOpening') advanceOpening(); else advancePlayback(); }
      else return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  globalThis.GrowthNarrativeRuntime = {
    attachRunStart, openingAssetsReady,
    afterSettlement, openJournal, closeJournal, finishOpening, advanceOpening, finishPlayback, advancePlayback, turnJournal,
    get growth() { return growth; },
    snapshot() {
      return { count: growth.count, variants: Object.assign({}, growth.variants), lastPaper: growth.lastPaper,
        openingIndex: opening ? opening.index : null, playbackId: playback ? playback.id : null,
        playbackIndex: playback ? playback.index : null, journalIndex, pending: pending ? Object.assign({}, pending) : null };
    },
    _rects: () => ({ opening: actionRects(), journal: journalRects() })
  };
})();
