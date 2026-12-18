/* 极简教学：通用只学一次，角色差异首次补充；不暂停、不改数值、不生成专用怪物。 */
(() => {
  'use strict';
  const STORAGE_KEY = 'notebook-tutorial-v1';
  const COMMON_ORDER = ['auto', 'ownInk', 'absorb', 'dive', 'surge'];
  const COMMON_COPY = {
    auto: { title: '自动落笔', text: '角色会自动落笔，你只管移动。' },
    ownInk: { title: '自己的墨迹', text: '站在自己的墨迹上，伤害更高。' },
    absorb: { title: '吸墨 · 弹反', text: '怪物发出的红色攻击可吸墨弹反，黑黄攻击不能接。' },
    dive: { title: '潜墨', text: '潜墨能躲伤害；在自己的墨迹上更快。' },
    surge: { title: '墨潮', text: '长按墨潮蓄力，松开放出强力一击。' },
    option: { title: '落笔强化', text: '落笔可以升级，选一张强化它。' },
    lowInk: { title: '墨水提醒', text: '墨水不足。' }
  };
  const RICH_RULES = [
    ['黑黄攻击', '#9a6a00'], ['红色攻击', RED], ['不能弹反', RED], ['不能接', RED],
    ['墨水不足', RED], ['伤害更高', RED], ['强力一击', RED], ['爆发', RED],
    ['免费重随', PURPLE], ['精准弹反', PURPLE], ['精准潜墨', PURPLE], ['不减伤', PURPLE], ['连续显影', PURPLE], ['自动轮转', PURPLE],
    ['彩墨斩', PURPLE], ['背剑', PURPLE], ['残影', PURPLE], ['纸偶', PURPLE], ['羽化', PURPLE],
    ['升级', PURPLE], ['强化', PURPLE], ['移动', PURPLE], ['更快', PURPLE], ['躲伤害', PURPLE],
    ['长按', PURPLE], ['松开', PURPLE], ['点击释放', PURPLE],
    ['自动落笔', INK], ['立即落笔', INK], ['吸墨弹反', INK], ['自己的墨迹', INK],
    ['落笔', INK], ['弹反', INK], ['潜墨', INK], ['墨潮', INK]
  ].sort((a, b) => b[0].length - a[0].length);
  const ROLE_COPY = {
    draft: {
      option: '你可以免费重随，找到更合适的强化。'
    },
    parry: {
      parry: '吸墨弹反成功，立即落笔一次；精准弹反会多落笔一次。'
    },
    dive: {
      dive: '己方墨迹耗墨 12／秒，其他区域 24／秒；精准潜墨立即获得残影，退潜后统一重演。'
    },
    surge: {
      surge: '墨潮会连续显影，并带动落笔一起爆发。'
    },
    summon: {
      start: '纸偶会自动攻击，羽化后能替你落笔。'
    },
    colors: {
      start: '你不能弹反，用彩墨斩迎战。',
      palette: '落笔命中积累背剑，彩墨斩会消耗背剑。'
    },
    single: {
      option: '你只有一个落笔，所有辅助都用来强化它。'
    },
    idle: {
      start: '落笔会自动轮转，你只需移动和选择强化。'
    }
  };

  function blankProgress() {
    const common = {};
    for (const id of Object.keys(COMMON_COPY)) common[id] = false;
    return { version: 1, common, roles: {} };
  }
  function storageGet() {
    try {
      if (globalThis.NotebookStorage) return NotebookStorage.getItem(STORAGE_KEY);
      return typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    } catch (_) { return null; }
  }
  function storageSet(value) {
    try {
      if (globalThis.NotebookStorage) NotebookStorage.setItem(STORAGE_KEY, value);
      else if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, value);
    } catch (_) { /* 存储不可用时仍保留本次页面进度。 */ }
  }
  function load() {
    const clean = blankProgress();
    try {
      const saved = JSON.parse(storageGet() || 'null');
      if (!saved || typeof saved !== 'object') return clean;
      for (const id of Object.keys(clean.common)) clean.common[id] = saved.common && saved.common[id] === true;
      if (saved.roles && typeof saved.roles === 'object') {
        for (const [id, entries] of Object.entries(saved.roles)) {
          if (!ROLE_COPY[id] || !entries || typeof entries !== 'object') continue;
          clean.roles[id] = {};
          for (const key of Object.keys(ROLE_COPY[id])) clean.roles[id][key] = entries[key] === true;
        }
      }
    } catch (_) { /* 损坏或旧版记录回退为新教学。 */ }
    return clean;
  }

  let progress = load(), run = null, notice = null;
  const noticeQueue = [];
  const save = () => storageSet(JSON.stringify(progress));
  const characterId = () => typeof player !== 'undefined' && player ? (player.characterId || 'draft') : 'draft';
  const roleEntries = id => progress.roles[id] || (progress.roles[id] = {});
  const roleName = id => {
    const def = globalThis.CharacterRuntime && CharacterRuntime.defs.find(item => item.id === id);
    return def ? def.name : '角色';
  };
  function excluded(id, character = characterId()) {
    if (character === 'idle') return ['absorb', 'dive', 'surge'].includes(id);
    if (character === 'colors') return id === 'absorb';
    return false;
  }
  function runToken() { return globalThis.__metaRuntime && __metaRuntime.run ? __metaRuntime.run : player; }

  function queueNotice(value) {
    if (notice) noticeQueue.push(value);
    else notice = Object.assign({ t: 0 }, value);
  }
  function removeNotices(predicate) {
    for (let i = noticeQueue.length - 1; i >= 0; i--) {
      if (predicate(noticeQueue[i])) noticeQueue.splice(i, 1);
    }
    if (notice && predicate(notice)) {
      notice = noticeQueue.shift() || null;
      if (notice) notice.t = 0;
    }
  }
  function markRole(key, character = characterId(), show = true) {
    if (!ROLE_COPY[character] || !ROLE_COPY[character][key]) return false;
    const entries = roleEntries(character);
    if (entries[key]) return false;
    entries[key] = true; save();
    if (show) queueNotice({ scope: 'role', id: key, character, title: roleName(character), text: ROLE_COPY[character][key], duration: 4.2 });
    return true;
  }
  function ensureSession() {
    if (typeof player === 'undefined' || !player || !['play', 'levelup'].includes(state)) return null;
    const token = runToken(), character = characterId();
    if (run && run.token === token && run.character === character) return run;
    run = {
      token, character, x: player.x, y: player.y, moved: 0, cast: false,
      ownInkTipT: 0, ownInkActionT: 0
    };
    notice = null; noticeQueue.length = 0;
    if (ROLE_COPY[character] && ROLE_COPY[character].start) markRole('start', character);
    return run;
  }
  function completeCommon(id) {
    if (!COMMON_COPY[id] || excluded(id) || progress.common[id]) return false;
    progress.common[id] = true; save();
    removeNotices(item => item.scope === 'common' && item.id === id);
    return true;
  }
  function commonStep() {
    for (const id of COMMON_ORDER) if (!progress.common[id] && !excluded(id)) return id;
    return null;
  }
  function optionRoleKey(character = characterId()) {
    return ROLE_COPY[character] && ROLE_COPY[character].option ? 'option' : null;
  }
  function optionTip() {
    const commonPending = !progress.common.option;
    const character = characterId(), key = optionRoleKey(character);
    const rolePending = key && !roleEntries(character)[key];
    if (!commonPending && !rolePending) return null;
    let text = commonPending ? COMMON_COPY.option.text : '';
    if (rolePending) text += (text ? '\n' : '') + ROLE_COPY[character][key];
    return { scope: 'common', id: 'option', title: COMMON_COPY.option.title, text, roleKey: rolePending ? key : null, character };
  }
  function currentTip() {
    if (!['play', 'levelup'].includes(state)) return null;
    if (state === 'levelup') {
      const option = optionTip();
      if (option) return option;
    }
    if (notice) {
      const step = commonStep();
      if (!(notice.scope === 'role' && notice.id === 'start' && step === 'auto' && state === 'play')) return notice;
    }
    if (state === 'play') {
      const id = commonStep();
      if (id) return Object.assign({ scope: 'common', id }, COMMON_COPY[id], id === 'surge' && characterId() === 'colors'
        ? { text: '墨潮充满后点击释放，十段墨潮会跟随你。' } : null);
    }
    return null;
  }

  const baseUpdateSkills = updateSkills;
  updateSkills = function(dt) {
    const session = ensureSession();
    const before = player.actives.reduce((sum, a) => sum + (a.uc || 0), 0);
    const result = baseUpdateSkills(dt);
    const after = player.actives.reduce((sum, a) => sum + (a.uc || 0), 0);
    if (after > before && session) session.cast = true;
    return result;
  };
  const baseUpdate = update;
  update = function(dt) {
    const session = ensureSession();
    const visibleTip = currentTip();
    if (session) {
      session.moved += Math.hypot(player.x - session.x, player.y - session.y);
      session.x = player.x; session.y = player.y;
      if (visibleTip && visibleTip.id === 'ownInk') session.ownInkTipT += dt;
    }
    if (notice && visibleTip === notice) {
      notice.t += dt;
      if (notice.t >= notice.duration) {
        notice = noticeQueue.shift() || null;
        if (notice) notice.t = 0;
      }
    }
    const result = baseUpdate(dt);
    if (!session) return result;
    if (session.cast && session.moved >= 30) completeCommon('auto');
    if (visibleTip && visibleTip.id === 'ownInk' && playerOnOwnInk()) session.ownInkActionT += dt;
    else session.ownInkActionT = 0;
    if (session.ownInkTipT >= 2.8 && session.ownInkActionT >= 0.2) completeCommon('ownInk');
    if (characterId() === 'colors' && CharacterRuntime.state.colorPalette && Object.keys(CharacterRuntime.state.colorPalette).length) markRole('palette', 'colors');
    if (player.ink <= 8 && !progress.common.lowInk && characterId() !== 'idle') {
      completeCommon('lowInk');
      queueNotice({ scope: 'common', id: 'lowInk', title: COMMON_COPY.lowInk.title, text: COMMON_COPY.lowInk.text, duration: 4 });
    }
    return result;
  };
  const baseChargeParry = chargeParry;
  chargeParry = function(...args) {
    ensureSession();
    const result = baseChargeParry(...args);
    completeCommon('absorb');
    if (characterId() === 'parry') markRole('parry', 'parry');
    return result;
  };
  const baseEnterDive = enterDive;
  enterDive = function(...args) {
    ensureSession();
    const result = baseEnterDive(...args);
    if (player.diving) {
      completeCommon('dive');
      if (characterId() === 'dive') markRole('dive', 'dive');
    }
    return result;
  };
  const baseCastInkSurge = castInkSurge;
  castInkSurge = function(...args) {
    ensureSession();
    const result = baseCastInkSurge(...args);
    if (result) {
      completeCommon('surge');
      if (characterId() === 'surge') markRole('surge', 'surge');
    }
    return result;
  };
  const baseApplyOption = applyOption;
  applyOption = function(...args) {
    ensureSession();
    const wasLevelup = state === 'levelup', character = characterId();
    const locked = wasLevelup && Date.now() < levelupPickAfter, chosen = wasLevelup && cards[args[0]];
    const result = baseApplyOption(...args);
    if (wasLevelup && !locked && chosen) {
      completeCommon('option');
      if (optionRoleKey(character)) markRole('option', character, false);
    }
    return result;
  };

  function richSegments(value) {
    const segments = [];
    let plain = '', index = 0;
    while (index < value.length) {
      const rule = RICH_RULES.find(([word]) => value.startsWith(word, index));
      if (!rule) { plain += value[index++]; continue; }
      if (plain) { segments.push({ text: plain, color: DARK, bold: false }); plain = ''; }
      segments.push({ text: rule[0], color: rule[1], bold: true });
      index += rule[0].length;
    }
    if (plain) segments.push({ text: plain, color: DARK, bold: false });
    return segments;
  }
  function wrapRichText(value, width, size) {
    const rows = [];
    for (const paragraph of String(value || '').split('\n')) {
      let row = [], rowWidth = 0;
      for (const segment of richSegments(paragraph)) {
        ctx.font = (segment.bold ? 'bold ' : '') + size + 'px ' + FONT;
        for (const ch of segment.text) {
          const charWidth = ctx.measureText(ch).width;
          if (row.length && rowWidth + charWidth > width) { rows.push(row); row = []; rowWidth = 0; }
          const previous = row[row.length - 1];
          if (previous && previous.color === segment.color && previous.bold === segment.bold) previous.text += ch;
          else row.push({ text: ch, color: segment.color, bold: segment.bold });
          rowWidth += charWidth;
        }
      }
      if (row.length) rows.push(row);
    }
    return rows.slice(0, 3);
  }
  function tipLayout(tip = currentTip()) {
    if (!tip) return null;
    const desktop = typeof isDesktopLayout === 'function' && isDesktopLayout();
    const option = tip.id === 'option';
    const w = desktop ? (option ? 350 : 540) : W - 40;
    const h = desktop ? (option ? 94 : 78) : (option ? 88 : 82);
    const panel = desktop
      ? (option ? { x: 48, y: 108, w, h } : { x: (W - w) / 2, y: H - 154, w, h })
      : (option ? { x: 20, y: 4, w, h } : { x: 20, y: 112, w, h });
    return {
      panel,
      skip: { x: panel.x + panel.w - (desktop ? 70 : 62), y: panel.y + 10, w: desktop ? 56 : 50, h: 23 }
    };
  }
  function drawTip(tip) {
    const l = tipLayout(tip); if (!l) return;
    const r = l.panel, desktop = typeof isDesktopLayout === 'function' && isDesktopLayout();
    ctx.save(); setSeed(9200 + tip.id.length);
    ctx.fillStyle = 'rgba(255,250,238,0.96)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    jrect(r.x, r.y, r.w, r.h, INK, 1.7);
    jline(r.x + 18, r.y - 2, r.x + 74, r.y + 2, 'rgba(26,43,143,0.28)', 5);
    ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = 'bold ' + (desktop ? 14 : 12) + 'px ' + FONT;
    ctx.fillText(tip.title, r.x + 16, r.y + 24);
    ctx.fillStyle = 'rgba(255,250,238,0.96)'; ctx.fillRect(l.skip.x, l.skip.y, l.skip.w, l.skip.h);
    jrect(l.skip.x, l.skip.y, l.skip.w, l.skip.h, GRAY, 1.2);
    ctx.fillStyle = GRAY; ctx.textAlign = 'center'; ctx.font = '10px ' + FONT;
    ctx.fillText('跳过', l.skip.x + l.skip.w / 2, l.skip.y + 16);
    const size = desktop ? 15 : 13, rows = wrapRichText(tip.text, r.w - 32, size);
    ctx.textAlign = 'left';
    rows.forEach((row, i) => {
      let x = r.x + 16;
      for (const segment of row) {
        ctx.fillStyle = segment.color; ctx.font = (segment.bold ? 'bold ' : '') + size + 'px ' + FONT;
        ctx.fillText(segment.text, x, r.y + 49 + i * (desktop ? 21 : 18));
        x += ctx.measureText(segment.text).width;
      }
    });
    ctx.restore();
  }

  const baseRender = render;
  render = function() {
    const result = baseRender();
    if (['play', 'levelup'].includes(state)) {
      ensureSession();
      const tip = currentTip(); if (tip) drawTip(tip);
    }
    return result;
  };
  canvas.addEventListener('pointerdown', e => {
    if (!['play', 'levelup'].includes(state)) return;
    const tip = currentTip(), l = tipLayout(tip);
    if (!tip || !l) return;
    const p = toLogical(e);
    if (!pointInRect(p, l.skip)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (tip.scope === 'role') {
      const entries = roleEntries(tip.character);
      for (const key of Object.keys(ROLE_COPY[tip.character] || {})) entries[key] = true;
      removeNotices(item => item.scope === 'role' && item.character === tip.character);
      save();
    } else {
      for (const id of Object.keys(progress.common)) progress.common[id] = true;
      removeNotices(item => item.scope === 'common');
      save();
    }
  }, true);

  function resetAll() {
    progress = blankProgress(); run = null; notice = null; noticeQueue.length = 0; save();
    if (['play', 'levelup'].includes(state)) ensureSession();
    return true;
  }
  globalThis.TutorialRuntime = {
    resetAll, currentTip,
    get storageKey() { return STORAGE_KEY; },
    get progress() { return progress; },
    snapshot() {
      const tip = currentTip();
      return {
        common: Object.assign({}, progress.common), roles: JSON.parse(JSON.stringify(progress.roles)),
        character: characterId(), excluded: ['absorb', 'dive', 'surge'].filter(id => excluded(id)),
        current: tip ? { scope: tip.scope, id: tip.id, title: tip.title, text: tip.text } : null,
        moved: run ? run.moved : 0, cast: !!(run && run.cast), queued: noticeQueue.length
      };
    },
    _rects: () => tipLayout()
  };
})();
