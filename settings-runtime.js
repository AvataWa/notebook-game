/* 统一设置：声音、音量、震屏、叙事与桌面全屏；主界面与战斗均可打开。 */
(() => {
  'use strict';
  const STORAGE_KEY = 'notebook-shake';
  const NARRATIVE_KEY = 'notebook-narrative';
  const MOTION_SCALE = 0.55;
  const desktop = globalThis.NotebookDesktop;
  let shakeEnabled = true, narrativeEnabled = true, returnState = null;
  let fullscreen = false, storageInfo = null;
  function storageGet(key) {
    if (globalThis.NotebookStorage) return NotebookStorage.getItem(key);
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  }
  function storageSet(key, value) {
    if (globalThis.NotebookStorage) NotebookStorage.setItem(key, value);
    else if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  }
  try {
    shakeEnabled = storageGet(STORAGE_KEY) !== '0';
    narrativeEnabled = storageGet(NARRATIVE_KEY) !== '0';
  } catch (_) { /* 默认开启 */ }

  function entryRect() { return { x: W - 42, y: 58, w: 30, h: 30 }; }
  function rowIds(wide) {
    return wide
      ? ['sound', 'volume', 'shake', 'narrative', 'tutorial', ...(desktop ? ['fullscreen'] : [])]
      : ['sound', 'shake', 'narrative', 'tutorial'];
  }
  function layout() {
    const wide = W >= 700, ids = rowIds(wide);
    const w = wide ? (desktop ? 520 : 460) : Math.min(327, W - 48);
    const h = wide ? 162 + ids.length * 70 : 526;
    const x = (W - w) / 2, y = (H - h) / 2;
    const result = {
      wide, ids, panel: { x, y, w, h },
      close: { x: x + 36, y: y + h - 58, w: w - 72, h: 42 }
    };
    ids.forEach((id, index) => {
      result[id] = wide
        ? { x: x + 22, y: y + 86 + index * 70, w: w - 44, h: 58 }
        : { x: x + 22, y: y + 92 + index * 80, w: w - 44, h: 66 };
    });
    return result;
  }
  function toggleShake() {
    shakeEnabled = !shakeEnabled;
    try { storageSet(STORAGE_KEY, shakeEnabled ? '1' : '0'); } catch (_) {}
    if (!shakeEnabled) {
      shakeT = 0;
      if (globalThis.CombatFeelRuntime) CombatFeelRuntime.cameraKicks.length = 0;
    }
    return shakeEnabled;
  }
  function toggleNarrative() {
    narrativeEnabled = !narrativeEnabled;
    try { storageSet(NARRATIVE_KEY, narrativeEnabled ? '1' : '0'); } catch (_) {}
    if (!narrativeEnabled && globalThis.NarrativeRuntime) NarrativeRuntime.clear();
    return narrativeEnabled;
  }
  async function refreshDesktopInfo() {
    if (!desktop) return;
    try {
      storageInfo = await desktop.getInfo();
      fullscreen = !!storageInfo.fullscreen;
    } catch (_) {}
  }
  function toggleFullscreen() {
    if (!desktop) return Promise.resolve(false);
    return desktop.toggleFullscreen().then(value => { fullscreen = !!value; return fullscreen; }).catch(() => fullscreen);
  }
  function open() {
    if (state === 'settings' || !['play', 'metaHome', 'desktopPause'].includes(state)) return false;
    returnState = state;
    if (state === 'play') {
      if (player.surgeCharging) cancelInkSurgeCharge(player.surgePointerId);
      joy.active = false; joy.dx = 0; joy.dy = 0;
      for (const key of Object.keys(keys)) keys[key] = false;
    }
    state = 'settings';
    refreshDesktopInfo();
    return true;
  }
  function close() {
    if (state !== 'settings') return false;
    state = returnState || 'play'; returnState = null;
    return true;
  }
  function text(value, x, y, size, color = DARK, align = 'left', bold = false) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT;
    ctx.fillText(String(value), x, y);
  }
  function drawEntry() {
    const r = entryRect();
    ctx.save(); setSeed(488); ctx.globalAlpha = 0.78;
    jcircle(r.x + r.w / 2, r.y + r.h / 2, 12, INK, 1.5);
    text('设', r.x + r.w / 2, r.y + 19, 10, INK, 'center', true);
    ctx.restore();
  }
  function drawRow(rect, title, description, enabled, value) {
    ctx.fillStyle = enabled ? 'rgba(205,222,248,0.38)' : 'rgba(245,241,230,0.82)';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h); jrect(rect.x, rect.y, rect.w, rect.h, enabled ? INK : GRAY, 1.4);
    text(title, rect.x + 15, rect.y + 25, 16, enabled ? INK : DARK, 'left', true);
    text(description, rect.x + 15, rect.y + 46, 10, GRAY);
    const switchRect = { x: rect.x + rect.w - 82, y: rect.y + 12, w: 66, h: 34 };
    ctx.fillStyle = enabled ? INK : '#d7d2c8'; ctx.fillRect(switchRect.x, switchRect.y, switchRect.w, switchRect.h);
    jrect(switchRect.x, switchRect.y, switchRect.w, switchRect.h, enabled ? INK : GRAY, 1.4);
    text(value || (enabled ? '开启' : '关闭'), switchRect.x + switchRect.w / 2, switchRect.y + 22, 12, enabled ? PAPER : GRAY, 'center', true);
  }
  function drawPanel() {
    const l = layout(), p = l.panel;
    ctx.save();
    ctx.fillStyle = 'rgba(25,23,22,0.74)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PAPER; ctx.fillRect(p.x, p.y, p.w, p.h); jrect(p.x, p.y, p.w, p.h, INK, 2.4);
    text('设置', W / 2, p.y + 43, 25, INK, 'center', true);
    text(l.wide ? '所有选择自动保存 · F11 切换全屏' : '选择会自动保存', W / 2, p.y + 68, 11, GRAY, 'center');
    for (const id of l.ids) {
      if (id === 'sound') drawRow(l[id], '声音', '命中、落笔与运墨音效 · M 快速静音', !CombatFeelRuntime.muted);
      else if (id === 'volume') {
        const volume = CombatFeelRuntime.volume;
        drawRow(l[id], '主音量', '点击调整 · 25% 一档', volume > 0, volume + '%');
      } else if (id === 'shake') drawRow(l[id], '震屏', '镜头晃动、冲击位移与缩放回弹', shakeEnabled);
      else if (id === 'narrative') drawRow(l[id], '叙事提示', '选角开场与胜负结算短句', narrativeEnabled);
      else if (id === 'tutorial') drawRow(l[id], '新手教学', '通用一次 · 每个角色首次补充', true, '重看');
      else if (id === 'fullscreen') drawRow(l[id], '全屏模式', '窗口位置与尺寸会自动记忆', fullscreen);
    }
    const saveText = desktop
      ? (storageInfo && storageInfo.recovered ? '已从备份恢复存档 · 进度保存在系统用户目录' : '桌面安全存档 · 自动写入并保留最近备份')
      : '当前为浏览器存档 · 清理浏览器数据会删除进度';
    text(saveText, W / 2, l.close.y - 16, 10, storageInfo && storageInfo.recovered ? PURPLE : GRAY, 'center');
    ctx.fillStyle = 'rgba(255,250,238,0.96)'; ctx.fillRect(l.close.x, l.close.y, l.close.w, l.close.h);
    jrect(l.close.x, l.close.y, l.close.w, l.close.h, INK, 1.8);
    text('返回', W / 2 - 18, l.close.y + 27, 14, INK, 'center', true);
    text('Esc', W / 2 + 24, l.close.y + 27, 11, GRAY, 'center', false);
    ctx.restore();
  }

  const baseRender = render;
  render = function() {
    let result;
    if (state === 'settings' && returnState) {
      const panelState = state;
      state = returnState;
      try { result = baseRender(); } finally { state = panelState; }
    } else result = baseRender();
    if (state === 'settings') drawPanel();
    else if (state === 'metaHome' || (state === 'play' && !globalThis.CombatFeelRuntime)) drawEntry();
    return result;
  };

  canvas.addEventListener('pointerdown', e => {
    const p = toLogical(e);
    if (state === 'settings') {
      e.preventDefault(); e.stopImmediatePropagation();
      const l = layout();
      if (pointInRect(p, l.sound)) CombatFeelRuntime.toggleMute();
      else if (l.volume && pointInRect(p, l.volume)) CombatFeelRuntime.cycleVolume();
      else if (pointInRect(p, l.shake)) toggleShake();
      else if (pointInRect(p, l.narrative)) toggleNarrative();
      else if (pointInRect(p, l.tutorial) && globalThis.TutorialRuntime) TutorialRuntime.resetAll();
      else if (l.fullscreen && pointInRect(p, l.fullscreen)) toggleFullscreen();
      else if (pointInRect(p, l.close)) close();
      return;
    }
    if ((state === 'play' || state === 'metaHome') && pointInRect(p, entryRect())) {
      e.preventDefault(); e.stopImmediatePropagation(); open();
    }
  }, true);
  window.addEventListener('keydown', e => {
    if (state === 'settings' && e.key === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); close();
    }
  }, true);
  if (desktop) desktop.onFullscreenChanged(value => { fullscreen = value; });

  globalThis.SettingsRuntime = {
    open, close, toggleShake, toggleNarrative, toggleFullscreen, layout,
    motionScale: () => shakeEnabled ? MOTION_SCALE : 0,
    get shakeEnabled() { return shakeEnabled; },
    get narrativeEnabled() { return narrativeEnabled; },
    get fullscreen() { return fullscreen; },
    get isOpen() { return state === 'settings'; },
    get entryRect() { return entryRect(); },
    get storageKey() { return STORAGE_KEY; },
    get narrativeStorageKey() { return NARRATIVE_KEY; }
  };
})();
