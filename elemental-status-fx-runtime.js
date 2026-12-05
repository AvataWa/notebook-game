/* 四系属性异常：只读战斗状态绘制身体、层数与蓄能反馈，不改伤害和判定。 */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const burnFeedback = new Map(), iceCrystalCache = new Map();
  const state = { burnFeedback, iceCrystalCache };
  const clamp01 = n => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
  const phase = n => ((n % 1) + 1) % 1;

  function thunderRecord(kind, e, windowSeconds) {
    const runtime = window.AffixDedupRuntime;
    if (!runtime) return null;
    const records = runtime.state[kind];
    let latest = null;
    for (const skill in records) {
      const rec = records[skill];
      if (!rec || !rec.ids || !rec.ids.has(e.id) || gameTime - rec.t > windowSeconds) continue;
      if (!latest || rec.t > latest.t) latest = rec;
    }
    return latest;
  }

  function hasStatus(e) {
    if (!e || e.dead) return false;
    if ((e.dedupPressureT > 0 && e.dedupPressureN > 0) || (e.dedupBreakT > 0 && e.dedupBreakN > 0)) return true;
    if (e.elBurns && e.elBurns.some(b => b.t > 0)) return true;
    if (e.elFrostT > 0 && e.elFrostN > 0) return true;
    return !!(thunderRecord('thunderStreak', e, 0.8) || thunderRecord('thunderStatic', e, 1.2));
  }

  function statuses(e) {
    if (!hasStatus(e)) return [];
    const out = [];
    if (e.dedupPressureT > 0 && e.dedupPressureN > 0) out.push({
      id: 'pressure', label: '硬压', attr: 'phys', n: Math.min(3, e.dedupPressureN), max: 3, ratio: e.dedupPressureT / 3
    });
    if (e.dedupBreakT > 0 && e.dedupBreakN > 0) out.push({
      id: 'break', label: '破纸', attr: 'phys', n: Math.min(3, e.dedupBreakN), max: 3, ratio: e.dedupBreakT / 3
    });
    const burns = (e.elBurns || []).filter(b => b.t > 0);
    if (burns.length) out.push({
      id: 'burn', label: '燃烧', attr: 'fire', n: Math.min(3, burns.length), max: 3,
      ratio: Math.max(...burns.map(b => b.t)) / 3
    });
    if (e.elFrostT > 0 && e.elFrostN > 0) {
      const frozen = !e.boss && e.elFrostN >= 3 && e.stunT > 0;
      out.push({ id: frozen ? 'frozen' : 'frost', label: frozen ? '冻结' : '寒霜', attr: 'ice',
        n: Math.min(3, e.elFrostN), max: 3, ratio: frozen ? e.stunT / 0.5 : e.elFrostT / 2, frozen });
    }
    const streak = thunderRecord('thunderStreak', e, 0.8);
    if (streak) out.push({ id: 'streak', label: '过压', attr: 'thunder', n: Math.min(3, streak.ids.size), max: 3,
      ratio: 1 - (gameTime - streak.t) / 0.8 });
    const staticRec = thunderRecord('thunderStatic', e, 1.2);
    if (staticRec) out.push({ id: 'static', label: '静电', attr: 'thunder', n: Math.min(4, staticRec.ids.size), max: 4,
      ratio: 1 - (gameTime - staticRec.t) / 1.2 });
    return out;
  }

  function flame(x, y, size, t, seed) {
    const sway = Math.sin(t * 5 + seed) * size * 0.16;
    ctx.fillStyle = ATTR_COLOR.fire;
    ctx.beginPath(); ctx.moveTo(x, y + size * 0.55);
    ctx.bezierCurveTo(x - size * 0.7, y + size * 0.1, x - size * 0.2 + sway, y - size * 0.45, x + sway, y - size);
    ctx.bezierCurveTo(x + size * 0.05, y - size * 0.35, x + size * 0.75, y + size * 0.1, x, y + size * 0.55);
    ctx.fill();
    ctx.fillStyle = '#f2bd56'; ctx.globalAlpha *= 0.82;
    ctx.beginPath(); ctx.moveTo(x, y + size * 0.32);
    ctx.quadraticCurveTo(x - size * 0.2, y, x + sway * 0.4, y - size * 0.42);
    ctx.quadraticCurveTo(x + size * 0.3, y, x, y + size * 0.32); ctx.fill();
  }

  function bolt(x, y, size, direction = 1) {
    jline(x - size * 0.35 * direction, y - size, x + size * 0.1 * direction, y - size * 0.2, ATTR_COLOR.thunder, 1.8);
    jline(x + size * 0.1 * direction, y - size * 0.2, x - size * 0.18 * direction, y + size * 0.2, ATTR_COLOR.thunder, 1.8);
    jline(x - size * 0.18 * direction, y + size * 0.2, x + size * 0.42 * direction, y + size, ATTR_COLOR.thunder, 1.8);
  }

  function drawPhys(e, quality, t) {
    const r = e.r;
    setSeed(e.id + 5100);
    jline(e.x - r * 0.55, e.y - r * 0.5, e.x - r * 0.15, e.y - r * 0.12, ATTR_COLOR.phys, 1.8);
    jline(e.x - r * 0.15, e.y - r * 0.12, e.x - r * 0.35, e.y + r * 0.2, ATTR_COLOR.phys, 1.8);
    jline(e.x - r * 0.35, e.y + r * 0.2, e.x + r * 0.05, e.y + r * 0.56, ATTR_COLOR.phys, 1.8);
    if (quality >= 2) return;
    ctx.strokeStyle = ATTR_COLOR.phys; ctx.lineWidth = 2.2; ctx.globalAlpha *= 0.62;
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + t * 0.18;
      ctx.beginPath(); ctx.arc(e.x, e.y, r + 7 + i * 2, a, a + 0.55); ctx.stroke();
    }
    const count = quality === 1 ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const p = phase(t * 0.65 + i / count), a = i / count * TAU + 0.35, rr = r + 20 - p * 18;
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.6; ctx.fillStyle = ATTR_COLOR.phys;
      ctx.fillRect(e.x + Math.cos(a) * rr - 1.5, e.y + Math.sin(a) * rr - 1.5, 3, 3);
    }
  }

  function drawFire(e, quality, t) {
    const r = e.r, size = Math.max(6, Math.min(14, r * 0.32));
    ctx.globalAlpha *= 0.82;
    flame(e.x - r * 0.55, e.y + r * 0.28, size, t, 1);
    flame(e.x + r * 0.52, e.y + r * 0.34, size * 1.1, t, 2);
    if (quality >= 2) return;
    const count = quality === 1 ? 4 : 9;
    for (let i = 0; i < count; i++) {
      const p = phase(t * 0.42 + i / count), x = e.x + Math.sin(i * 4.1 + p * 3) * r * 0.75;
      const y = e.y + r * 0.65 - p * (r * 1.7 + 20);
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.7; ctx.fillStyle = i % 3 ? ATTR_COLOR.fire : '#f2bd56';
      ctx.beginPath(); ctx.arc(x, y, 1.2 + i % 2, 0, TAU); ctx.fill();
    }
  }

  function statusIceCrystal(x, y, size, angle, alpha, seed) {
    if (typeof document.createElement !== 'function') {
      drawIceCrystal(x, y, size, angle, alpha); return;
    }
    // 描线只按尺寸与三种手绘变体生成一次；位置和旋转仍由画布逐帧处理。
    const cachedSize = Math.max(2, Math.round(size * 2) / 2), variant = Math.abs(seed | 0) % 3;
    const key = cachedSize + ':' + variant;
    let sprite = iceCrystalCache.get(key);
    if (!sprite) {
      const scale = 2, pad = Math.ceil(cachedSize * 1.3 + 6);
      const layer = document.createElement('canvas'), layerCtx = layer.getContext && layer.getContext('2d');
      if (!layerCtx) { drawIceCrystal(x, y, size, angle, alpha); return; }
      layer.width = layer.height = pad * 2 * scale;
      layerCtx.setTransform(scale, 0, 0, scale, 0, 0);
      const mainCtx = ctx, mainSeed = _seed, mainBoil = boilT;
      try {
        ctx = layerCtx; boilT = 0; setSeed(6100 + variant * 97 + Math.round(cachedSize * 10));
        drawIceCrystal(pad, pad, cachedSize, 0, 1);
      } finally {
        ctx = mainCtx; _seed = mainSeed; boilT = mainBoil;
      }
      sprite = { canvas: layer, pad };
      if (iceCrystalCache.size >= 96) iceCrystalCache.clear();
      iceCrystalCache.set(key, sprite);
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha *= alpha;
    ctx.drawImage(sprite.canvas, -sprite.pad, -sprite.pad, sprite.pad * 2, sprite.pad * 2);
    ctx.restore();
  }

  function drawIce(e, quality, t, frozen) {
    const r = e.r, size = Math.max(5, Math.min(12, r * 0.28));
    setSeed(e.id + 5300);
    statusIceCrystal(e.x - r * 0.62, e.y - r * 0.48, size, -0.35, 0.88, e.id);
    statusIceCrystal(e.x + r * 0.58, e.y + r * 0.28, size * 0.85, 0.45, 0.88, e.id + 1);
    if (frozen) {
      ctx.globalAlpha *= 0.65; jcircle(e.x, e.y, r + 5, ICE_DARK, 2.5);
      statusIceCrystal(e.x, e.y, Math.min(r * 0.8, 28), t * 0.03, 0.32, e.id + 2);
    }
    if (quality >= 2) return;
    const count = quality === 1 ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU + t * 0.16;
      statusIceCrystal(e.x + Math.cos(a) * (r + 13), e.y + Math.sin(a) * (r + 10), 3.5 + i % 2, a, 0.62, e.id + i);
    }
  }

  function drawThunder(e, quality, t) {
    const r = e.r, size = Math.max(5, Math.min(11, r * 0.25));
    setSeed(e.id + 5400);
    bolt(e.x - r * 0.65, e.y - r * 0.35, size, 1);
    bolt(e.x + r * 0.62, e.y + r * 0.25, size * 0.9, -1);
    if (quality >= 2) return;
    ctx.globalAlpha *= 0.42 + Math.sin(t * 7) * 0.1;
    jcircle(e.x, e.y, r + 7, ATTR_COLOR.thunder, 1.6);
    const count = quality === 1 ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const a = t * 1.3 + i / count * TAU;
      ctx.globalAlpha = 0.72; ctx.fillStyle = '#b9b9ff';
      ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (r + 12), e.y + Math.sin(a) * (r + 9), 2, 0, TAU); ctx.fill();
    }
  }

  function drawBody(e) {
    const list = statuses(e);
    if (!list.length) return;
    const quality = typeof renderQuality === 'number' ? renderQuality : 0, t = gameTime + e.id * 0.137;
    ctx.save();
    const tinted = new Set();
    for (const s of list) {
      if (tinted.has(s.attr)) continue;
      tinted.add(s.attr); ctx.globalAlpha = s.frozen ? 0.15 : 0.075; ctx.fillStyle = ATTR_COLOR[s.attr];
      ctx.beginPath(); ctx.arc(e.x, e.y, Math.max(4, e.r * 0.82), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (list.some(s => s.attr === 'phys')) drawPhys(e, quality, t);
    if (list.some(s => s.attr === 'fire')) drawFire(e, quality, t);
    const ice = list.find(s => s.attr === 'ice'); if (ice) drawIce(e, quality, t, ice.frozen);
    if (list.some(s => s.attr === 'thunder')) drawThunder(e, quality, t);
    ctx.restore();
  }

  function layoutLines(list, maxWidth, fontSize) {
    ctx.save(); ctx.font = 'bold ' + fontSize + 'px ' + FONT;
    const lines = []; let line = [], width = 0;
    for (const s of list) {
      const textWidth = ctx.measureText(s.label + ' ' + s.n).width;
      const chipWidth = Math.ceil(textWidth + s.max * 6 + 12);
      if (line.length && width + 7 + chipWidth > maxWidth) { lines.push({ items: line, width }); line = []; width = 0; }
      line.push({ status: s, width: chipWidth, textWidth }); width += (width ? 7 : 0) + chipWidth;
    }
    if (line.length) lines.push({ items: line, width });
    ctx.restore(); return lines;
  }

  function drawLines(lines, centerX, firstBaseline, fontSize) {
    ctx.save(); ctx.font = 'bold ' + fontSize + 'px ' + FONT; ctx.textAlign = 'left';
    lines.forEach((line, row) => {
      let x = centerX - line.width / 2;
      const y = firstBaseline + row * (fontSize + 4);
      for (const chip of line.items) {
        const s = chip.status, color = ATTR_COLOR[s.attr];
        ctx.globalAlpha = 0.9; ctx.fillStyle = PAPER; ctx.fillRect(x - 3, y - fontSize - 2, chip.width, fontSize + 7);
        ctx.globalAlpha = 1; ctx.fillStyle = color; ctx.fillText(s.label + ' ' + s.n, x, y);
        const dotsX = x + chip.textWidth + 5;
        for (let i = 0; i < s.max; i++) {
          ctx.globalAlpha = i < s.n ? 1 : 0.2; ctx.beginPath(); ctx.arc(dotsX + i * 6, y - fontSize * 0.34, 2, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 0.55; ctx.fillRect(x, y + 2, Math.max(0, (chip.width - 7) * clamp01(s.ratio)), 1);
        x += chip.width + 7;
      }
    });
    ctx.restore();
  }

  function drawHud(e) {
    if (!e || e.boss || e.dead) return;
    const list = statuses(e); if (!list.length) return;
    const lines = layoutLines(list, 138, 9);
    drawLines(lines, e.x, e.y - e.r - 36 - (lines.length - 1) * 13, 9);
  }

  function bossHudExtra(e, desktop = false) {
    const list = statuses(e); if (!list.length) return 0;
    return layoutLines(list, desktop ? 480 : 224, desktop ? 11 : 9).length * (desktop ? 15 : 13);
  }

  function drawBossHud(e, desktop = false) {
    const list = statuses(e); if (!list.length) return;
    const bw = desktop ? 500 : 230, bx = (W - bw) / 2, by = desktop ? 80 : 50;
    const fontSize = desktop ? 11 : 9, lines = layoutLines(list, bw - 20, fontSize);
    drawLines(lines, W / 2, by + (desktop ? 27 : 22), fontSize);
  }

  function flushBurn(id, rec) {
    burnFeedback.delete(id);
    if (rec.amount > 0) addEnemyDamageFloat(rec.e, rec.amount, false, ATTR_COLOR.fire, true, 'fireburn');
  }

  function recordBurnDamage(e, dealt, dt = 0) {
    if (!e || !(dealt > 0)) return;
    let rec = burnFeedback.get(e.id);
    if (!rec) {
      if (burnFeedback.size >= 96) flushBurn(burnFeedback.keys().next().value, burnFeedback.values().next().value);
      rec = { e, amount: 0, elapsed: 0 }; burnFeedback.set(e.id, rec);
    }
    rec.amount += dealt; rec.elapsed += Math.max(0, dt || 0);
    if (rec.elapsed >= 0.55 || e.hp <= 0 || e.dead) flushBurn(e.id, rec);
  }

  const baseDrawHUD = drawHUD;
  drawHUD = function(options = {}) { baseDrawHUD(options); const boss = enemies.find(e => e.boss && !e.dead); if (boss) drawBossHud(boss, !!(window.DesktopRuntime && DesktopRuntime.active)); };
  const baseUpdate = update;
  update = function(dt) {
    const result = baseUpdate(dt);
    for (const [id, rec] of burnFeedback) {
      if (rec.e.dead || !(rec.e.elBurns || []).some(b => b.t > 0)) flushBurn(id, rec);
    }
    return result;
  };
  const baseResetGame = resetGame;
  resetGame = function() { baseResetGame(); burnFeedback.clear(); };

  window.__recordElementalBurnDamage = recordBurnDamage;
  window.ElementalStatusFxRuntime = { active: hasStatus, statuses, drawBody, drawHud, drawBossHud, bossHudExtra, recordBurnDamage, state };
})();
