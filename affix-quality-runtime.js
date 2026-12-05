/* 词条品质、Boss 金页与核心保底。固定品质不叠倍率，多品质只提升连续正向数值。 */
(() => {
  'use strict';

  const DATA = typeof AFFIX_QUALITY_DATA !== 'undefined' ? AFFIX_QUALITY_DATA : { entries: [], bosses: {} };
  const QUALITY = Object.freeze({
    green: { label: '普通', color: '#4b8c64', mul: 1, weight: 64 },
    blue: { label: '稀有', color: '#3578c7', mul: 1.35, weight: 25 },
    purple: { label: '珍稀', color: '#8b52b5', mul: 1.75, weight: 8 },
    gold: { label: '传说', color: '#c28a24', mul: 2.3, weight: 3 }
  });
  const QUALITY_IDS = Object.keys(QUALITY);
  const CORE_KINDS = new Set(['support', 'passive', 'opaffix']);
  const GENERIC_MULTIPASSIVES = STAT_AFFIX_IDS;
  const QUALITY_ORDER = ['green', 'blue', 'purple', 'gold'];
  const ENTRY_BY_KEY = new Map();
  for (const entry of DATA.entries) ENTRY_BY_KEY.set(entry.kind + ':' + entry.name, entry);

  const S = {
    coreMisses: 0,
    pityCount: 0,
    statMisses: 0,
    pendingStage: 0,
    rewards: [],
    lastReward: null
  };

  function kindOf(card) {
    if (!card) return '';
    if (card.kind === 'support' || card.kind === 'support+') return 'support';
    if (card.kind === 'passive') return 'passive';
    if (card.kind === 'opaffix') return 'operation';
    return '';
  }
  function rawName(card) {
    const kind = kindOf(card);
    if (kind === 'support') return SUPPORTS[card.sup] && SUPPORTS[card.sup].name || '';
    if (kind === 'passive') {
      const passive = PASSIVES.find(p => p.id === card.id);
      return passive && passive.name || '';
    }
    if (kind === 'operation') {
      const original = OPERATION_AFFIX_LIST.find(a => a.id === card.id && a.skill === card.skill)
        || OPERATION_AFFIX_LIST.find(a => a.id === card.id);
      return original && original.name || '';
    }
    return '';
  }
  function entryFor(card) {
    return ENTRY_BY_KEY.get(kindOf(card) + ':' + rawName(card)) || null;
  }
  function isCore(card) {
    const entry = entryFor(card);
    return !!(entry && entry.core);
  }
  function isActiveBound(card) {
    if (!card || card.kind === 'opaffix' || !player || !player.actives) return false;
    if (card.kind !== 'support' && card.kind !== 'support+' && card.kind !== 'passive') return false;
    return !!card.skill && player.actives.some(active => active.id === card.skill);
  }
  function validQuality(id) { return QUALITY[id] ? id : 'green'; }
  function existingSupport(card) {
    const active = card && card.skill && getActive(card.skill);
    return active && active.supports.find(sp => sp.id === card.sup) || null;
  }
  function rollQuality() {
    let roll = Math.random() * 100;
    for (const id of QUALITY_IDS) {
      roll -= QUALITY[id].weight;
      if (roll < 0) return id;
    }
    return 'green';
  }
  function qualityForSupport(sp) {
    const entry = entryFor({ kind: 'support', sup: sp && sp.id });
    if (!entry) return validQuality(sp && sp.quality);
    return entry.rule === 'multi' ? validQuality(sp.quality) : entry.rule;
  }
  function effectiveLevel(sp) {
    if (!sp) return 0;
    const entry = entryFor({ kind: 'support', sup: sp.id });
    if (!entry || entry.rule !== 'multi') return sp.lvl;
    return sp.lvl * QUALITY[qualityForSupport(sp)].mul;
  }
  function fmt(value) {
    const rounded = Math.round((Number(value) || 0) * 100) / 100;
    return String(rounded);
  }
  function cleanDescription(text) {
    return String(text || '').replace(/\d+\.\d+/g, value => fmt(Number(value)));
  }
  function supportDescription(id, rawLevel, quality) {
    const entry = entryFor({ kind: 'support', sup: id });
    const multiplier = entry && entry.rule === 'multi' ? QUALITY[validQuality(quality)].mul : 1;
    const level = rawLevel * multiplier;
    // 负向代价与触发间隔保持原等级，不能用品质放大。
    if (id === 'brutal') return '伤害 +' + fmt(25 * level) + '%，释放频率降低 ' + fmt(8 * rawLevel) + '%';
    if (id === 'areastorm') {
      return '每 ' + fmt(Math.max(0.45, 0.8 - 0.05 * (rawLevel - 1)))
        + ' 秒雷击范围内 1 敌，造成 ' + fmt(30 + 15 * (level - 1)) + '% 技能伤害';
    }
    return cleanDescription(supDesc(id, level));
  }
  function describeSupport(sp) {
    return supportDescription(sp.id, sp.lvl, qualityForSupport(sp));
  }
  function isStatAffix(card) {
    return !!(card && card.kind === 'passive' && GENERIC_MULTIPASSIVES.has(card.id) && !card.skill && !card.form && !card.shield);
  }
  function statValue(id, quality) {
    const values = STAT_AFFIX_VALUES[id];
    return values ? values[Math.max(0, QUALITY_ORDER.indexOf(validQuality(quality)))] : 0;
  }
  function statDescription(id, value) {
    const v = fmt(value);
    switch (id) {
      case 'dmg': return '全部伤害 +' + v + '%';
      case 'haste': return '全部技能释放频率 +' + v + '%，墨潮蓄力速度 +' + v + '%';
      case 'spd': return '移动速度 +' + v + '%';
      case 'hpup': return '最大生命 +' + v + ' 并回复 ' + v;
      case 'magnet': return '普通怪物击杀经验 +' + v + '%';
      case 'crit': return '暴击率 +' + v + '%';
      case 'absorbdmg': return '吸墨／弹反伤害 +' + v + '%';
      case 'surgedmg': return '墨潮伤害 +' + v + '%';
      case 'inkmax': return '墨水上限 +' + v + ' 并回复 ' + v;
      case 'range': return '全部主动与吸墨范围 +' + v + '%';
      default: return '';
    }
  }
  function statSummary(id) {
    const total = player && player.statAffixTotals && player.statAffixTotals[id] || 0;
    return total > 0 ? statDescription(id, total) : (PASSIVES.find(p => p.id === id) || {}).desc || '';
  }
  function passiveDescription(card, quality) {
    const passive = PASSIVES.find(p => p.id === card.id);
    if (!passive) return card.desc || '';
    const entry = entryFor(card);
    if (!entry || entry.rule !== 'multi') return passive.desc;
    if (isStatAffix(card)) return statDescription(card.id, statValue(card.id, quality));
    return passive.desc;
  }
  function descriptionForCard(card, quality) {
    if (card.kind === 'support') return supportDescription(card.sup, 1, quality);
    if (card.kind === 'support+') {
      const sp = existingSupport(card);
      const rawLevel = sp ? sp.lvl + 1 : (+String(card.name).match(/Lv(\d+)/)?.[1] || 2);
      return supportDescription(card.sup, rawLevel, quality);
    }
    if (card.kind === 'passive') return passiveDescription(card, quality);
    return card.desc || '';
  }
  function cardQuality(card, boss) {
    const entry = entryFor(card);
    if (!entry) return 'green';
    if (entry.rule !== 'multi') return entry.rule;
    if (boss) return 'gold';
    if (card.kind === 'support+') {
      const sp = existingSupport(card);
      if (sp) return qualityForSupport(sp);
    }
    return rollQuality();
  }
  function decorateCard(card, options) {
    const opts = options || {};
    const entry = entryFor(card);
    // 新主动与主动升级是行为类型，不是词条品质：统一深铅笔灰，不显示品质名称。
    const neutralActive = card.kind === 'active' || card.kind === 'active+';
    const quality = neutralActive ? null : validQuality(opts.quality || cardQuality(card, !!opts.boss));
    card.quality = quality;
    card.qualityColor = neutralActive ? '#3b3a38' : QUALITY[quality].color;
    card.qualityLabel = neutralActive ? '' : QUALITY[quality].label;
    card.qualityRule = entry ? entry.rule : 'none';
    card.core = opts.core === undefined ? isCore(card) : !!opts.core;
    if (opts.boss) card.bossReward = true;
    card.qualityDesc = neutralActive ? (card.desc || '') : descriptionForCard(card, quality);
    if (card.kind === 'support') card.desc = 'Lv1：' + card.qualityDesc;
    else card.desc = card.qualityDesc;
    return card;
  }

  function coreWeight(card, stage, mode) {
    const pool = DATA.bosses[String(stage)] || { main: [], related: [] };
    const name = rawName(card);
    let weight = pool.main.includes(name) ? 3 : (pool.related.includes(name) ? 1 : 0.15);
    const mainActive = player.actives[0];
    if (mainActive && card.skill === mainActive.id && card.kind !== 'opaffix') weight *= 1.5;
    if (mode === 'pity-later' && isActiveBound(card)) weight *= 3;
    return weight;
  }
  function chooseCore(pool, stage, mode) {
    let candidates = pool;
    if (mode === 'pity-first') {
      const bound = pool.filter(isActiveBound);
      // 当前主动核心已抽空时才回退完整池，且不加后续保底 ×3。
      if (bound.length) candidates = bound;
      else mode = 'natural';
    }
    const wrapped = candidates.map(card => ({ card, weight: coreWeight(card, stage, mode) }));
    const picked = weightedOptionPicks(wrapped, 1)[0];
    return picked && picked.card || null;
  }
  function bossNoncoreEligible(card) {
    const entry = entryFor(card);
    return !!(entry && !entry.core && entry.rule !== 'blue'
      && ['support', 'support+', 'passive', 'opaffix'].includes(card.kind));
  }
  function takeNoncore(remaining) {
    if (!remaining.length) return null;
    const wrapped = remaining.map(card => ({
      card,
      weight: window.OptionDirectorRuntime ? OptionDirectorRuntime.score(card) : (card.weight || 1)
    }));
    const picked = weightedOptionPicks(wrapped, 1)[0];
    if (!picked) return null;
    const index = remaining.indexOf(picked.card);
    if (index >= 0) remaining.splice(index, 1);
    return picked.card;
  }
  function buildBossOptions(stage) {
    const pool = buildOptionPool();
    const cores = pool.filter(card => CORE_KINDS.has(card.kind) && isCore(card));
    const natural = Math.random() < 0.05;
    const pity = !natural && S.coreMisses >= 2;
    let core = null, mode = 'none';
    if ((natural || pity) && cores.length) {
      mode = natural ? 'natural' : (S.pityCount === 0 ? 'pity-first' : 'pity-later');
      core = chooseCore(cores, stage, mode);
    }

    const picks = [];
    if (core) {
      const copy = Object.assign({}, core, { bossReward: true, bossStage: stage, core: true, rewardSource: mode });
      picks.push(decorateCard(copy, { boss: true, core: true }));
    }
    const noncore = pool.filter(bossNoncoreEligible);
    while (picks.length < 3) {
      const card = takeNoncore(noncore);
      if (!card) break;
      const copy = Object.assign({}, card, { bossReward: true, bossStage: stage, core: false, rewardSource: 'gold-page' });
      picks.push(decorateCard(copy, { boss: true, core: false }));
    }

    if (core) {
      S.coreMisses = 0;
      if (pity) S.pityCount++;
    } else if (cores.length) {
      // 保底时无可用核心不消耗资格；有可用核心但本轮未出现才累计未出现次数。
      S.coreMisses++;
    }
    S.lastReward = {
      stage, mode: core ? mode : 'none', core: core ? rawName(core) : null,
      coreMisses: S.coreMisses, pityCount: S.pityCount
    };
    S.rewards.push(S.lastReward);
    return picks;
  }
  function openBossReward(stage) {
    const picks = buildBossOptions(stage);
    if (!picks.length) return false;
    cards = picks;
    S.pendingStage = stage;
    state = 'levelup';
    levelupPickAfter = Date.now() + 500;
    layoutCards(cards.length);
    return true;
  }

  function applyGenericPassive(id, quality) {
    const amount = statValue(id, quality);
    player.statAffixTotals ||= {};
    const before = player.statAffixTotals[id] || 0, after = before + amount;
    player.statAffixTotals[id] = after;
    // 同名百分比先加法汇总，再通过前后倍率差应用到角色；其他系统仍保持原乘算关系。
    const scaleRatio = () => (100 + after) / (100 + before);
    if (id === 'dmg') player.dmgMul *= scaleRatio();
    else if (id === 'haste') player.cdMul *= (100 + before) / (100 + after);
    else if (id === 'spd') player.speed *= scaleRatio();
    else if (id === 'hpup') {
      player.bonusHp = (player.bonusHp || 0) + amount;
      player.maxhp += amount;
      player.hp = Math.min(player.maxhp, player.hp + amount);
    } else if (id === 'magnet') player.xpMul *= scaleRatio();
    else if (id === 'crit') player.crit += amount / 100;
    else if (id === 'absorbdmg') player.absorbDmgMul = 1 + after / 100;
    else if (id === 'surgedmg') player.surgeDmgMul = 1 + after / 100;
    else if (id === 'inkmax') {
      player.bonusInk = (player.bonusInk || 0) + amount;
      player.maxInk += amount;
      player.ink = Math.min(player.maxInk, player.ink + amount);
    } else if (id === 'range') player.radMul *= scaleRatio();
  }

  function allSupportsFull() {
    return !!(player.actives.length && player.actives.every((a, i) => a.supports.length >= supportCap(i)));
  }
  function ensureStatOption(picks) {
    if (state !== 'levelup' || !picks.length || picks.some(c => c.bossReward)) return picks;
    const result = picks.slice(), hasStat = result.some(isStatAffix);
    const required = buildStage() <= 3 || allSupportsFull() || S.statMisses >= 2;
    if (required && !hasStat) {
      const candidates = buildOptionPool().filter(isStatAffix);
      const wrapped = candidates.map(card => ({
        card, weight: window.OptionDirectorRuntime ? OptionDirectorRuntime.score(card) : (card.weight || 1)
      }));
      const picked = weightedOptionPicks(wrapped, 1)[0];
      // 扩容保底在上一轮导演之后执行；属性卡只能替换普通槽，绝不能吃掉新槽位奖励。
      let index = -1;
      for (let i = result.length - 1; i >= 0; i--) {
        if (!result[i].slotGuarantee && !result[i].core) { index = i; break; }
      }
      if (picked && index >= 0) result[index] = picked.card;
    }
    S.statMisses = result.some(isStatAffix) ? 0 : S.statMisses + 1;
    return result;
  }

  const baseBuildOptions = buildOptions;
  buildOptions = function() {
    const result = baseBuildOptions();
    cards = ensureStatOption(cards);
    cards.forEach(card => decorateCard(card, { boss: false }));
    layoutCards(cards.length);
    return result;
  };

  const baseApplyOption = applyOption;
  applyOption = function(i) {
    const card = cards[i];
    if (!card) return baseApplyOption(i);
    if (state === 'levelup' && Date.now() < levelupPickAfter) return false;
    const entry = entryFor(card);
    const passive = card.kind === 'passive' && PASSIVES.find(p => p.id === card.id);
    let originalFx = null;
    if (passive && entry && entry.rule === 'multi' && GENERIC_MULTIPASSIVES.has(card.id)) {
      originalFx = passive.fx;
      passive.fx = () => applyGenericPassive(card.id, card.quality);
    }
    let result;
    try { result = baseApplyOption(i); }
    finally { if (originalFx) passive.fx = originalFx; }
    if (result === false) return false;

    if (card.kind === 'support') {
      const active = getActive(card.skill);
      const sp = active && active.supports.find(support => support.id === card.sup);
      if (sp) sp.quality = card.quality;
    } else if (card.kind === 'support+' && card.bossReward && entry && entry.rule === 'multi') {
      const sp = existingSupport(card);
      if (sp) sp.quality = 'gold';
    }
    if (card.kind === 'passive' && entry) {
      player.passiveQualities ||= {};
      (player.passiveQualities[card.id] ||= []).push(card.quality);
    }
    if (card.kind === 'opaffix' && entry) {
      player.operationQualities ||= {};
      player.operationQualities[card.skill + ':' + card.id] = card.quality;
    }
    if (state === 'play' && !cards.some(c => c.bossReward)) S.pendingStage = 0;
    return result;
  };

  const baseSkipOption = skipOption;
  skipOption = function() {
    if (cards.some(card => card.bossReward)) return false;
    return baseSkipOption();
  };
  const baseRerollOptions = rerollOptions;
  rerollOptions = function() {
    if (cards.some(card => card.bossReward)) return false;
    return baseRerollOptions();
  };

  const baseKillEnemy = killEnemy;
  killEnemy = function(e) {
    const bossDeath = !!(e && e.boss && !e.dead);
    const result = baseKillEnemy(e);
    const run = window.__metaRuntime && window.__metaRuntime.run;
    if (bossDeath && (!run || run.mode !== 'bossTest') && state === 'play') openBossReward(e.stage || curStage);
    return result;
  };

  const baseResetGame = resetGame;
  resetGame = function() {
    const result = baseResetGame();
    S.coreMisses = 0; S.pityCount = 0; S.statMisses = 0; S.pendingStage = 0; S.rewards.length = 0; S.lastReward = null;
    if (state === 'start') {
      cards.forEach(card => decorateCard(card, { boss: false }));
      layoutCards(cards.length);
    }
    return result;
  };

  function validateCatalog() {
    const actual = [
      ...Object.entries(SUPPORTS).map(([id, def]) => ({ kind: 'support', id, name: def.name })),
      ...PASSIVES.map(def => ({ kind: 'passive', id: def.id, name: def.name })),
      ...OPERATION_AFFIX_LIST.map(def => ({ kind: 'operation', id: def.id, name: def.name }))
    ];
    const actualKeys = new Set(actual.map(item => item.kind + ':' + item.name));
    const missing = actual.filter(item => !ENTRY_BY_KEY.has(item.kind + ':' + item.name));
    const unknown = DATA.entries.filter(entry => !actualKeys.has(entry.kind + ':' + entry.name));
    const bossErrors = [];
    for (let stage = 1; stage <= 20; stage++) {
      const pool = DATA.bosses[String(stage)];
      if (!pool) { bossErrors.push('缺少 Boss ' + stage); continue; }
      for (const name of [...pool.main, ...pool.related]) {
        const matches = DATA.entries.filter(entry => entry.name === name && entry.core);
        if (!matches.length) bossErrors.push(stage + ':' + name);
      }
    }
    const counts = {
      support: actual.filter(item => item.kind === 'support').length,
      passive: actual.filter(item => item.kind === 'passive').length,
      operation: actual.filter(item => item.kind === 'operation').length
    };
    const coreCount = DATA.entries.filter(entry => entry.core).length;
    return {
      ok: counts.support === 71 && counts.passive === 93 && counts.operation === 63
        && actual.length === 227 && DATA.entries.length === 227 && coreCount === 44
        && !missing.length && !unknown.length && !bossErrors.length,
      counts, total: actual.length, coreCount, missing, unknown, bossErrors
    };
  }
  const validation = validateCatalog();
  if (!validation.ok && typeof console !== 'undefined') console.error('词条品质目录校验失败', validation);

  window.AffixQualityRuntime = {
    data: DATA, qualities: QUALITY, state: S, validation,
    entryFor, rawName, isCore, isActiveBound, effectiveLevel, qualityForSupport,
    isStatAffix, statValue, statDescription, statSummary, ensureStatOption,
    describeSupport, supportDescription, passiveDescription, decorateCard,
    rollQuality, chooseCore, coreWeight, buildBossOptions, openBossReward,
    validateCatalog
  };

  // 首次加载时 main.js 已生成起手卡，也统一补上品质边框。
  if (state === 'start') {
    cards.forEach(card => decorateCard(card, { boss: false }));
    layoutCards(cards.length);
  }
})();
