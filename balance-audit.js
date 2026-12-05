/*
 * 真实运行时数值审计：不修改正式配置，不提供锁血、无限墨水或伤害倍率。
 * 用法：node balance-audit.js --mode=smoke|dps|runs|all --seed=20261130 --character=draft --tier=high
 */
const fs = require('fs');
const path = require('path');

const args = Object.fromEntries(process.argv.slice(2).map(v => {
  const m = v.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] === undefined ? true : m[2]] : [v, true];
}));
const MODE = String(args.mode || 'all');
const BASE_SEED = Number(args.seed || 20261130) >>> 0;
const DT = 1 / 30;

function makeRuntime(seed) {
  let randomState = seed >>> 0 || 1;
  Math.random = () => {
    randomState += 0x6D2B79F5;
    let t = randomState;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const fakeCtx = new Proxy({}, {
    get(t, k) {
      if (k === 'measureText') return txt => ({ width: String(txt).length * 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  const fakeCanvas = {
    getContext: () => fakeCtx, width: 0, height: 0, style: {}, dataset: {},
    addEventListener() {}, removeEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 667 })
  };
  const stored = Object.create(null);
  global.localStorage = {
    getItem: k => Object.prototype.hasOwnProperty.call(stored, k) ? stored[k] : null,
    setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; }, clear() { for (const k of Object.keys(stored)) delete stored[k]; }
  };
  global.NotebookStorage = global.localStorage;
  global.window = global;
  Object.assign(global, {
    addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1,
    innerWidth: 375, innerHeight: 667,
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    location: { search: '' },
    requestAnimationFrame() {}, cancelAnimationFrame() {}
  });
  global.document = {
    getElementById: () => fakeCanvas, createElement: () => fakeCanvas,
    body: { appendChild() {}, style: {} }, documentElement: { style: {} },
    addEventListener() {}, removeEventListener() {}, hidden: false
  };
  global.Image = class FakeImage { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } addEventListener() {} removeEventListener() {} };
  delete global.PointerEvent;

  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const files = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(f =>
    !['desktop-storage-runtime.js', 'desktop-runtime.js', 'settings-runtime.js', 'narrative-runtime.js'].includes(f));
  let src = files.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/'use strict';/g, '')).join('\n');
  // 四色候选数值仅替换模拟器源码，用于对比调整幅度，不写回正式运行时。
  const colorTunings = [
    ['colorBase', 'let damage = 32 * power * spec.damage', value => `let damage = ${value} * power * spec.damage`],
    ['colorSword', '0.20 + (lvl() >= 2 ? 0.05 : 0)', value => `${value} + (lvl() >= 2 ? ${args.colorLevelSword || 0.05} : 0)`],
    ['colorRecovery', 'player.absorbCd = spec.recovery * 1.15 * player.cdMul', value => `player.absorbCd = spec.recovery * ${value} * player.cdMul`],
    ['colorSurge', 'const direct = fourthDamage * 3 / power', value => `const direct = fourthDamage * ${value} / power`],
    ['colorCd', 'const refund = 1, fourColor = count === 4', value => `const refund = count === 4 ? ${value} : 1, fourColor = count === 4`]
  ];
  for (const [key, needle, replacement] of colorTunings) {
    if (!args[key]) continue;
    if (!src.includes(needle)) throw new Error('四色模拟参数找不到注入点：' + key);
    src = src.replace(needle, replacement(Number(args[key])));
  }
  eval(src + `
  ;globalThis.Audit = {
    resetGame, update, updateSkills, spawnEnemy, spawnBoss, hurtEnemy, killEnemy,
    get hurtPlayer() { return hurtPlayer; }, set hurtPlayer(fn) { hurtPlayer = fn; },
    applyOption, buildOptions, castAbsorb, toggleDive, startInkSurgeCharge, releaseInkSurgeCharge,
    skillCalc, supportUsable, playerOnOwnInk,
    get player() { return player; }, get enemies() { return enemies; }, get cards() { return cards; },
    get drops() { return drops; }, get ebullets() { return ebullets; }, get hazards() { return hazards; },
    get bullets() { return bullets; }, get minions() { return minions; }, get state() { return state; }, set state(v) { state = v; },
    get gameTime() { return gameTime; }, get kills() { return kills; }, get damageStats() { return damageStats; },
    get bossStageSpawned() { return bossStageSpawned; }, set bossStageSpawned(v) { bossStageSpawned = v; },
    get spawnAcc() { return spawnAcc; }, set spawnAcc(v) { spawnAcc = v; },
    get nextHordeT() { return nextHordeT; }, set nextHordeT(v) { nextHordeT = v; },
    get finalRewardsPending() { return finalRewardsPending; },
    get levelupPickAfter() { return levelupPickAfter; }, set levelupPickAfter(v) { levelupPickAfter = v; },
    get keys() { return keys; }, get joy() { return joy; }, get BATTLE() { return BATTLE; },
    get SKILL_DEFS() { return SKILL_DEFS; }, get SKILL_TAGS() { return SKILL_TAGS; }, get SUPPORTS() { return SUPPORTS; },
    get PASSIVES() { return PASSIVES; }, get BOSS_DEFS() { return BOSS_DEFS; },
    get ENEMY_DEFS() { return ENEMY_DEFS; }, get ENEMY_GROWTH() { return ENEMY_GROWTH; },
    get C() { return window.CharacterRuntime; }, get M() { return window.__metaRuntime; },
    get Idle() { return window.IdleRuntime; },
    get Loadout() { return window.LoadoutRuntime; }
  };`);
  // 可选实验倍率只作用于当前模拟运行时，不写回正式配置。
  const enemyHp = Number(args.enemyHp || 1), enemyDmg = Number(args.enemyDmg || 1);
  for (const def of Object.values(global.Audit.ENEMY_DEFS)) { def.hp *= enemyHp; def.dmg *= enemyDmg; }
  const bossHp = Number(args.bossHp || 1), bossDmg = Number(args.bossDmg || 1);
  for (const def of global.Audit.BOSS_DEFS) { def.hp *= bossHp; def.dmg *= bossDmg; }
  const early = global.Audit.ENEMY_GROWTH.stageBands[0];
  early.hp *= Number(args.earlyHp || 1); early.dmg *= Number(args.earlyDmg || 1);
  early.bossHp *= Number(args.earlyBossHp || 1); early.bossDmg *= Number(args.earlyBossDmg || 1);
  return global.Audit;
}

function freshRun(G, character = 'draft', characterLevel = 1) {
  G.M.resetAll();
  G.M.data.talents = { dmg: 0, hp: 0, ink: 0, speed: 0 };
  G.M.data.specs = { surge: 0, absorb: 0, dive: 0 };
  G.M.data.loadout = {}; G.M.data.inherited = null;
  G.C.selectCharacter(character);
  G.M.data.characters[character] = characterLevel;
  G.M.beginRun(false);
  G.player.dmgMul *= Number(args.playerDamage || 1);
  G.player.xpMul *= Number(args.xp || 1);
  const hpMul = Number(args.playerHp || 1); G.player.maxhp *= hpMul; G.player.hp *= hpMul;
  G.state = 'play'; G.levelupPickAfter = 0;
  G.player.goldT = 1;
  return G.player;
}

const SUPPORT_SCORE = {
  multi: 66, swift: 59, sheath: 57, rapid: 59, retick: 56,
  brutal: 53, heavyweight: 52, saturate: 51, sharpen: 53, projspd: 48,
  unleash: 48, focus: 45, wide: 42, sweep: 40, core: 47, pressboss: 40,
  firstblood: 38, combo: 40, scrit: 42, heavynib: 41,
  dot: 39, stain: 38, linger: 39, dur: 40, reburst: 45, followup: 44,
  pierce: 35, chain: 40, homing: 39, blast: 41, fatpipe: 34, longshot: 30,
  onkill: 37, oncrit: 37, onsurge: 35, ondive: 34, onabsorb: 34,
  soak: 36, counter: 28, leech: 31, shock: 30
};
function cardScore(G, c, tier) {
  const p = G.player, hpRatio = p.hp / p.maxhp;
  if (c.kind === 'heal') return hpRatio < 0.4 ? 1000 : hpRatio < 0.7 ? 500 : hpRatio < 0.9 ? 95 : -100;
  if (c.kind === 'active+') {
    const a = p.actives.find(v => v.id === c.skill), next = a ? a.lvl + 1 : 0;
    const evolution = next === 3 || next === 5 || (p.characterId === 'single' && next === 12);
    if (args.policy === 'focused') return 300 + next * 3;
    return (evolution ? 190 : 75) + next * 3;
  }
  if (c.kind === 'support' || c.kind === 'support+') {
    let score = SUPPORT_SCORE[c.sup] || 36;
    if (c.kind === 'support+') score += 9;
    if (c.acquire) score -= 55;
    if (p.characterId === 'idle' && ['onabsorb', 'ondive', 'onsurge'].includes(c.sup)) score = -100;
    if (p.characterId === 'colors' && c.sup === 'onabsorb') score += 20;
    if (tier === 'basic' && ['ondive', 'onabsorb'].includes(c.sup) && p.characterId !== 'colors') score -= 20;
    return score;
  }
  if (c.kind === 'active') {
    if (args.policy === 'focused') return p.actives.length < 4 ? 250 : -100;
    return (p.actives.length < 4 ? 68 : 5) - (c.acquire ? 60 : 0);
  }
  if (c.kind === 'passive') {
    if (c.form || c.skill) return args.policy === 'focused' ? 25 : 110;
    return { hpup: hpRatio < 0.55 ? 130 : 48, dmg: 63, haste: 65, crit: 54,
      magnet: p.level < 70 ? 58 : 28, spd: 43, inkpower: 55, inkarmor: 57,
      fountain: 52, inkmaster: 50 }[c.id] || 35;
  }
  if (c.kind === 'opaffix') {
    if (p.characterId === 'idle') return -100;
    const useful = ['surgedamage', 'fulldamage', 'fastcharge', 'surgewide', 'parryheal', 'parryshield',
      'longabsorb', 'fastabsorb', 'wideabsorb', 'reflectdamage', 'inks saver', 'freeentry', 'exitshield', 'fastdive'];
    return useful.includes(c.id) ? 46 : 20;
  }
  return 0;
}
function cardKey(c) { return [c.kind, c.id || c.skill || '', c.sup || ''].join(':'); }
function chooseCard(G, tier) {
  G.levelupPickAfter = 0;
  const available = G.cards.map((c, i) => ({ c, i }));
  const ranked = available.map(v => Object.assign(v, { score: cardScore(G, v.c, tier) })).sort((a, b) => b.score - a.score);
  const chosen = ranked[0];
  if (!chosen) throw new Error('三选一没有可选卡：' + G.cards.map(cardKey).join(', '));
  const before = G.state;
  G.applyOption(chosen.i);
  return { kind: chosen.c.kind, id: chosen.c.id || chosen.c.skill || null, sup: chosen.c.sup || null,
    name: chosen.c.name, score: Math.round(chosen.score), before, after: G.state };
}
function resolveModal(G, tier, run) {
  let guard = 0;
  while (G.state !== 'play' && G.state !== 'over' && G.state !== 'win' && guard++ < 40) {
    if (G.state === 'levelup') {
      run.offers = run.offers || {};
      for (const card of G.cards) run.offers[card.kind] = (run.offers[card.kind] || 0) + 1;
      const picked = chooseCard(G, tier); if (picked) run.picks.push(picked);
    } else if (G.state === 'equipment') {
      throw new Error('无存档装备基准局意外进入装备替换');
    } else {
      throw new Error('未处理的暂停状态：' + G.state);
    }
  }
  if (guard >= 40) throw new Error('三选一状态循环未结束');
}

function clearKeys(G) { for (const k of Object.keys(G.keys)) G.keys[k] = false; G.joy.active = false; G.joy.dx = G.joy.dy = 0; }
function setMove(G, x, y) {
  clearKeys(G); const len = Math.hypot(x, y); if (len < 0.001) return;
  x /= len; y /= len;
  if (x > 0.25) G.keys.d = true; else if (x < -0.25) G.keys.a = true;
  if (y > 0.25) G.keys.s = true; else if (y < -0.25) G.keys.w = true;
}
function nearest(G) {
  let best = null, bd = Infinity;
  for (const e of G.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - G.player.x, e.y - G.player.y); if (d < bd) { bd = d; best = e; } }
  return { e: best, d: bd };
}
function hazardDanger(h, p, extra = 0) {
  if (h.done) return false;
  if (h.kind === 'meteor') return Math.hypot(p.x - h.x, p.y - h.y) < h.r + 18 + extra;
  const d = Math.hypot(p.x - h.x, p.y - h.y);
  const da = Math.atan2(Math.sin(Math.atan2(p.y - h.y, p.x - h.x) - h.ang), Math.cos(Math.atan2(p.y - h.y, p.x - h.x) - h.ang));
  return d < h.range + extra && Math.abs(da) < h.arc / 2 + 0.08;
}
function driveBot(G, tier, run) {
  const p = G.player;
  if (G.finalRewardsPending) {
    const d = G.drops.find(v => v.bossSet);
    if (d) setMove(G, d.x - p.x, d.y - p.y); else clearKeys(G);
    return;
  }
  const near = nearest(G), e = near.e;
  let mx = 0, my = 0, danger = false;
  if (e) {
    const dx = p.x - e.x, dy = p.y - e.y, d = near.d || 1;
    if (d < 105) { mx += dx / d * 1.2; my += dy / d * 1.2; }
    else if (d > 245) { mx -= dx / d; my -= dy / d; }
    else { mx += -dy / d * 0.55; my += dx / d * 0.55; }
  }
  if (tier === 'high') {
    for (const h of G.hazards) {
      if (!hazardDanger(h, p, 20) || h.delay > 1.4) continue;
      danger = true;
      if (h.kind === 'meteor') {
        const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
        mx += dx / d * 4; my += dy / d * 4;
      } else {
        const a = h.ang + Math.PI / 2, side = Math.sin(Math.atan2(p.y - h.y, p.x - h.x) - h.ang) >= 0 ? 1 : -1;
        mx += Math.cos(a) * side * 4; my += Math.sin(a) * side * 4;
      }
    }
    for (const eb of G.ebullets) {
      const rx = p.x - eb.x, ry = p.y - eb.y, vv = eb.vx * eb.vx + eb.vy * eb.vy || 1;
      const t = -(rx * eb.vx + ry * eb.vy) / vv;
      if (t < 0 || t > 0.8) continue;
      const cx = eb.x + eb.vx * t, cy = eb.y + eb.vy * t;
      if (Math.hypot(p.x - cx, p.y - cy) > 34) continue;
      danger = true; const side = rx * eb.vy - ry * eb.vx > 0 ? 1 : -1, sp = Math.sqrt(vv);
      mx += -eb.vy / sp * side * 3; my += eb.vx / sp * side * 3;
    }
    for (const enemy of G.enemies) {
      if (enemy.dead) continue;
      const dx = p.x - enemy.x, dy = p.y - enemy.y, d = Math.hypot(dx, dy) || 1;
      if ((enemy.swingT > 0 || enemy.mode === 'aim') && d < enemy.r + 135) {
        danger = true; mx += dx / d * 3; my += dy / d * 3;
      }
    }
  }
  if (Math.abs(p.x) > 390) mx += -Math.sign(p.x) * 3;
  if (Math.abs(p.y) > 580) my += -Math.sign(p.y) * 3;

  const colors = p.characterId === 'colors';
  if (colors) {
    if (p.special >= 100) G.startInkSurgeCharge();
    const comboActive = G.C.state.colorComboUntil > G.gameTime;
    if (p.absorbCd <= 0 && e && near.d < 185 + e.r) G.castAbsorb();
    if (comboActive && !danger) { clearKeys(G); return; }
  } else if (tier === 'high' && p.characterId !== 'idle') {
    if (danger && p.diveCd <= 0 && p.ink > 12 && !p.diving) G.toggleDive();
    if (p.diving && (!danger || p.ink < 5)) G.toggleDive();
    if (!p.diving && p.characterId !== 'colors') {
      const bullet = G.ebullets.some(eb => Math.hypot(eb.x - p.x, eb.y - p.y) < p.absorbRadius + 20);
      const melee = e && near.d < p.absorbRadius + e.r + 15 && (e.swingT > 0 || e.boss);
      if (p.absorbCd <= 0 && (bullet || melee || (p.characterId === 'parry' && danger))) G.castAbsorb();
    }
  }
  if (p.characterId !== 'idle' && p.special >= 100 && !colors) {
    if (tier === 'high' && !p.surgeCharging) G.startInkSurgeCharge();
    else if (tier === 'basic' && !p.surgeCharging) { G.startInkSurgeCharge(); G.releaseInkSurgeCharge(); }
  }
  if (p.surgeCharging && tier === 'high' && p.surgeChargeT >= G.BATTLE.surge.chargeTime * p.cdMul - DT * 1.5) G.releaseInkSurgeCharge();
  setMove(G, mx, my);
}

function blankRun(character, seed, tier) {
  return { character, seed, tier, outcome: 'running', time: 0, level: 1, page: 1, kills: 0,
    hp: 0, maxhp: 0, damage: {}, bosses: [], picks: [], hitsTaken: 0, hpLost: 0,
    damageByKind: {}, lastHit: null, death: null, noInkTime: 0, maxEnemies: 0, stalled: false };
}
function simulateRun(character, seed, tier = 'high', maxTime = 3600, smokeOnly = false) {
  const G = makeRuntime(seed); freshRun(G, character);
  const run = blankRun(character, seed, tier);
  let activeBoss = null, lastProgressTime = 0;
  /* 只记录伤害，不改写伤害公式或生存结果。 */
  const originalHurt = G.hurtPlayer;
  G.hurtPlayer = function(dmg, kind, source) {
    const beforeHp = G.player.hp, beforeState = G.state;
    const result = originalHurt(dmg, kind, source);
    const lost = Math.max(0, beforeHp - G.player.hp);
    if (lost > 0 || (beforeState !== 'over' && G.state === 'over')) {
      run.hitsTaken++; run.hpLost += lost;
      const key = kind || 'unknown'; run.damageByKind[key] = (run.damageByKind[key] || 0) + lost;
      run.lastHit = { kind, source: source && (source.name || source.type) || 'unknown', damage: dmg, hpLost: lost, time: G.gameTime, page: Math.ceil(G.player.level / 10) };
      if (G.state === 'over') run.death = Object.assign({}, run.lastHit);
    }
    return result;
  };

  const limit = smokeOnly ? 60 : maxTime;
  while (G.gameTime < limit && G.state !== 'over' && G.state !== 'win') {
    resolveModal(G, tier, run);
    if (G.state !== 'play') break;
    driveBot(G, tier, run);
    const beforeKills = G.kills, beforeLevel = G.player.level;
    G.update(DT);
    if (G.player.ink <= 0.01) run.noInkTime += DT;
    run.maxEnemies = Math.max(run.maxEnemies, G.enemies.length);
    const boss = G.enemies.find(e => e.boss && !e.dead);
    if (boss && (!activeBoss || activeBoss.id !== boss.id)) {
      activeBoss = { id: boss.id, stage: boss.stage, name: boss.name, hp: boss.maxhp, start: G.gameTime,
        startLevel: G.player.level, startDamage: Object.values(G.damageStats).reduce((a, b) => a + b, 0) };
    }
    if (activeBoss && (!boss || boss.id !== activeBoss.id)) {
      activeBoss.ttk = G.gameTime - activeBoss.start;
      activeBoss.dps = activeBoss.hp / Math.max(DT, activeBoss.ttk);
      activeBoss.endLevel = G.player.level;
      run.bosses.push(activeBoss); activeBoss = null;
    }
    if (G.kills !== beforeKills || G.player.level !== beforeLevel) lastProgressTime = G.gameTime;
    if (!smokeOnly && G.gameTime - lastProgressTime > 240) { run.stalled = true; break; }
  }
  if (G.state === 'over') run.outcome = 'dead';
  else if (G.state === 'win') run.outcome = 'win';
  else if (run.stalled) run.outcome = 'stalled';
  else if (smokeOnly && G.gameTime >= 60) run.outcome = 'smoke-ok';
  else run.outcome = 'timeout';
  if (activeBoss) {
    activeBoss.elapsed = G.gameTime - activeBoss.start;
    activeBoss.remainingHp = bossHp(G, activeBoss.id);
    activeBoss.remainingRatio = activeBoss.remainingHp / activeBoss.hp;
    run.currentBoss = activeBoss;
  }
  run.time = G.gameTime; run.level = G.player.level; run.page = Math.min(20, Math.ceil(run.level / 10));
  run.kills = G.kills; run.hp = G.player.hp; run.maxhp = G.player.maxhp;
  run.damage = Object.fromEntries(Object.entries(G.damageStats).sort((a, b) => b[1] - a[1]));
  run.actives = G.player.actives.map(a => ({ id: a.id, lvl: a.lvl, supports: a.supports.map(s => ({ id: s.id, lvl: s.lvl })) }));
  run.taken = Object.assign({}, G.player.taken);
  run.passives = { dmgMul: G.player.dmgMul, cdMul: G.player.cdMul, crit: G.player.crit, speed: G.player.speed, xpMul: G.player.xpMul };
  run.noInkRatio = run.noInkTime / Math.max(DT, run.time);
  run.finalRewardsPending = G.finalRewardsPending;
  run.remainingEnemies = G.enemies.length;
  run.state = G.state;
  run.pickSummary = { count: run.picks.length };
  delete run.picks; // 结果保留选卡次数，避免大数组干扰汇总阅读。
  return run;
}
function bossHp(G, id) { const boss = G.enemies.find(e => e.boss && e.id === id); return boss ? boss.hp : 0; }

function simulateDps(skill, lvl, seed, seconds = 45, supports = [], targetCount = 1, bossStage = 1) {
  const G = makeRuntime(seed); freshRun(G, 'draft');
  G.M.run.mode = 'bossTest'; G.M.run.bossTestStage = bossStage;
  G.player.level = bossStage * 10; G.player.xp = 0; G.player.xpNext = 1e12;
  G.player.actives = [{ id: skill, lvl, supports: supports.map(id => ({ id, lvl: 1 })), t: 0, uc: 0 }];
  let boss = null;
  if (targetCount === 1) {
    G.spawnBoss(bossStage); boss = G.enemies[G.enemies.length - 1];
    boss.x = 110; boss.y = 0; boss.hp = boss.maxhp = 1e12; boss.stunT = 1e9;
  } else {
    G.bossStageSpawned = 99; G.spawnAcc = -1e12; G.nextHordeT = 1e12;
    for (let i = 0; i < targetCount; i++) {
      const a = i / targetCount * Math.PI * 2;
      G.spawnEnemy('stick', Math.cos(a) * 105, Math.sin(a) * 105);
      const e = G.enemies[G.enemies.length - 1];
      e.hp = e.maxhp = 1e9; e.stunT = 1e9; e.r = 12;
    }
  }
  G.player.hp = G.player.maxhp = 1e9; // 木桩仅隔离生存，不代表实战；伤害与耗墨完全保留。
  G.player.goldT = 0; G.state = 'play';
  let inkEmpty = 0;
  while (G.gameTime < seconds && G.state !== 'over') {
    clearKeys(G); G.update(DT);
    if (boss && !G.enemies.includes(boss)) throw new Error(skill + ' 木桩被错误移除');
    /* 木桩固定站位：僵直只停 AI，不隔离击退；回正避免把“被打出范围”误算成低 DPS。 */
    for (const e of G.enemies) {
      if (e === boss || targetCount > 1) {
        if (e === boss) { e.x = 110; e.y = 0; }
        else { const i = G.enemies.indexOf(e), a = i / targetCount * Math.PI * 2; e.x = Math.cos(a) * 105; e.y = Math.sin(a) * 105; }
        e.kbx = e.kby = 0;
      }
    }
    if (G.player.ink <= 0.01) inkEmpty += DT;
  }
  const damage = Object.values(G.damageStats).reduce((a, b) => a + b, 0);
  return { skill, name: G.SKILL_DEFS[skill].name, lvl, supports, targetCount, bossStage, seconds: G.gameTime,
    damage, dps: damage / G.gameTime, skillDamage: Object.assign({}, G.damageStats),
    bossBaseHp: G.BOSS_DEFS[bossStage - 1].hp * 3.3,
    noInkRatio: inkEmpty / G.gameTime, ink: G.player.ink };
}

function simulateCharacterDps(character, characterLevel, seed, seconds = 60, targetCount = 1) {
  const G = makeRuntime(seed); freshRun(G, character, characterLevel);
  G.player.level = 61; G.player.xp = 0; G.player.xpNext = 1e12;
  if (args.fourActives && character !== 'single') {
    G.player.actives = ['arc', 'cyclone', 'volcanic', 'icespear'].map(id => ({ id, lvl: 1, supports: [], t: 0, uc: 0 }));
  }
  G.player.actives.forEach(a => { a.t = 0; });
  G.bossStageSpawned = 99; G.spawnAcc = -1e12; G.nextHordeT = 1e12;
  let boss = null;
  if (targetCount === 1) {
    G.M.run.mode = 'bossTest'; G.M.run.bossTestStage = 1; G.spawnBoss(1);
    boss = G.enemies[G.enemies.length - 1];
    boss.x = 110; boss.y = 0; boss.hp = boss.maxhp = 1e12; boss.stunT = 1e9;
  } else {
    for (let i = 0; i < targetCount; i++) {
      const a = i / targetCount * Math.PI * 2;
      G.spawnEnemy('stick', Math.cos(a) * 105, Math.sin(a) * 105);
      const e = G.enemies[G.enemies.length - 1];
      e.hp = e.maxhp = 1e9; e.stunT = 1e9; e.r = 12;
    }
  }
  G.player.hp = G.player.maxhp = 1e9; // 只隔离生存；技能、职业操作、耗墨与冷却保持正式公式。
  G.player.goldT = 0; G.state = 'play';
  const run = blankRun(character, seed, 'high');
  let inkEmpty = 0;
  while (G.gameTime < seconds && G.state !== 'over') {
    driveBot(G, 'high', run);
    G.update(DT);
    for (const e of G.enemies) {
      if (e === boss) { e.x = 110; e.y = 0; }
      else {
        const i = G.enemies.indexOf(e), a = i / targetCount * Math.PI * 2;
        e.x = Math.cos(a) * 105; e.y = Math.sin(a) * 105;
      }
      e.kbx = e.kby = 0;
    }
    if (G.player.ink <= 0.01) inkEmpty += DT;
  }
  const damage = Object.values(G.damageStats).reduce((a, b) => a + b, 0);
  return { character, characterLevel, targetCount, seconds: G.gameTime, damage, dps: damage / G.gameTime,
    skillDamage: Object.assign({}, G.damageStats), noInkRatio: inkEmpty / G.gameTime, ink: G.player.ink,
    actives: G.player.actives.map(a => ({ id: a.id, lvl: a.lvl })) };
}

function roundNumbers(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : String(value);
  if (Array.isArray(value)) return value.map(roundNumbers);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, roundNumbers(v)]));
  return value;
}
function writeResults(results) {
  const file = path.resolve(__dirname, String(args.output || 'balance-audit-results.json'));
  fs.writeFileSync(file, JSON.stringify(roundNumbers(results), null, 2));
  return file;
}
function median(values) { const a = values.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; }
function summarizeRuns(runs) {
  return runs.map(r => ({ character: r.character, seed: r.seed, tier: r.tier, outcome: r.outcome,
    page: r.page, level: r.level, minutes: r.time / 60, kills: r.kills, hp: r.hp,
    bosses: r.bosses.length, finalBossTtk: r.bosses.find(b => b.stage === 20)?.ttk || null,
    noInkRatio: r.noInkRatio, death: r.death, topDamage: Object.entries(r.damage).slice(0, 4),
    actives: r.actives }));
}

function main() {
  const started = new Date().toISOString();
  const results = { meta: { started, baseSeed: BASE_SEED, dt: DT, mode: MODE,
    assumptions: '角色局外 Lv1；无天赋、无局外装备；正式战斗公式；固定随机种子。机器人数值不代表真人胜率。',
    variant: { playerDamage: Number(args.playerDamage || 1), playerHp: Number(args.playerHp || 1), xp: Number(args.xp || 1),
      enemyHp: Number(args.enemyHp || 1), enemyDmg: Number(args.enemyDmg || 1), bossHp: Number(args.bossHp || 1), bossDmg: Number(args.bossDmg || 1),
      earlyHp: Number(args.earlyHp || 1), earlyDmg: Number(args.earlyDmg || 1), earlyBossHp: Number(args.earlyBossHp || 1), earlyBossDmg: Number(args.earlyBossDmg || 1) },
    note: '木桩为隔离生存的 45 秒单体测试；完整局不使用锁血或增伤。' }, smoke: [], dps: [], buildDps: [], groupDps: [], characterDps: [], bossCurve: [], optionSim: [], runs: [] };
  if (MODE === 'options') {
    const samples = Number(args.samples || 2000);
    for (const scenario of ['one', 'four', 'fourFull']) {
      const G = makeRuntime(BASE_SEED + results.optionSim.length * 100003); freshRun(G, 'draft');
      const ids = scenario === 'one' ? ['cyclone'] : ['cyclone', 'ruler', 'tornado', 'inkrain'];
      G.player.actives = ids.map(id => {
        const supports = scenario === 'fourFull' ? Object.keys(G.SUPPORTS).filter(s => G.supportUsable(s, id)).slice(0, 4) : [];
        return { id, lvl: 1, supports: supports.map(id => ({ id, lvl: 1 })), t: 0.3, uc: 0 };
      });
      const counts = {}, roundsWithActivePlus = 0;
      const stat = { scenario, samples, counts, roundsWithActivePlus: 0, cardSlots: 0 };
      for (let i = 0; i < samples; i++) {
        G.state = 'levelup'; G.buildOptions();
        if (G.cards.some(c => c.kind === 'active+')) stat.roundsWithActivePlus++;
        for (const c of G.cards) { counts[c.kind] = (counts[c.kind] || 0) + 1; stat.cardSlots++; }
      }
      stat.activePlusRoundRate = stat.roundsWithActivePlus / samples;
      stat.activePlusCardRate = (counts['active+'] || 0) / stat.cardSlots;
      results.optionSim.push(stat);
      console.log(`[options] ${scenario}: 每轮至少一张主动升级 ${(stat.activePlusRoundRate*100).toFixed(1)}%，卡位占比 ${(stat.activePlusCardRate*100).toFixed(1)}%`, counts);
    }
  }
  if (MODE === 'smoke' || MODE === 'all') {
    for (const character of ['draft', 'colors']) {
      const r = simulateRun(character, BASE_SEED + results.smoke.length, 'high', 60, true);
      results.smoke.push(r);
      console.log(`[smoke] ${character}: ${r.outcome}, ${r.time.toFixed(1)}s, Lv${r.level}, kills=${r.kills}, bosses=${r.bosses.length}, damage=${Object.values(r.damage).reduce((a,b)=>a+b,0).toFixed(0)}`);
    }
  }
  if (MODE === 'dps' || MODE === 'all') {
    const probe = makeRuntime(BASE_SEED ^ 0xabcdef);
    const skills = Object.keys(probe.SKILL_DEFS);
    console.log(`[dps] ${skills.length} 个主动 × Lv1/Lv5`);
    for (const skill of skills) for (const lvl of [1, 5]) {
      const r = simulateDps(skill, lvl, BASE_SEED + lvl * 1000 + results.dps.length, Number(args.seconds || 45));
      results.dps.push(r);
      console.log(`[dps] ${skill} Lv${lvl}: ${r.dps.toFixed(1)} DPS, 缺墨 ${(r.noInkRatio*100).toFixed(1)}%`);
    }
    if (args.detail) {
      for (const skill of skills) {
        const supports = Object.keys(probe.SUPPORTS).filter(id => probe.supportUsable(id, skill)
          && !['onabsorb', 'ondive', 'onsurge', 'oncrit', 'onkill', 'counter', 'leech', 'shock'].includes(id))
          .sort((a, b) => (SUPPORT_SCORE[b] || 36) - (SUPPORT_SCORE[a] || 36)).slice(0, 4);
        const single = simulateDps(skill, 5, BASE_SEED + 77000 + results.buildDps.length, Number(args.seconds || 45), supports, 1);
        const group = simulateDps(skill, 5, BASE_SEED + 99000 + results.groupDps.length, Number(args.seconds || 45), supports, 8);
        results.buildDps.push(single); results.groupDps.push(group);
        console.log(`[build] ${skill} [${supports.join(',')}]: 单体 ${single.dps.toFixed(1)} / 8目标 ${group.dps.toFixed(1)}`);
      }
    }
  }
  if (MODE === 'characters') {
    const chars = args.character ? String(args.character).split(',') : ['draft', 'parry', 'dive', 'surge', 'summon', 'colors', 'single', 'idle'];
    for (const characterLevel of [1, 5]) for (const targetCount of [1, 8]) for (const character of chars) {
      const r = simulateCharacterDps(character, characterLevel, BASE_SEED + characterLevel * 1000 + targetCount * 97 + results.characterDps.length,
        Number(args.seconds || 60), targetCount);
      results.characterDps.push(r);
      console.log(`[character] Lv${characterLevel}/${character}/${targetCount}目标: ${r.dps.toFixed(1)} DPS, 缺墨 ${(r.noInkRatio * 100).toFixed(1)}%`);
    }
  }
  if (MODE === 'bosscurve') {
    const refs = [
      { skill: 'cyclone', supports: ['swift', 'rapid', 'sheath', 'brutal'] },
      { skill: 'doommark', supports: ['swift', 'rapid', 'brutal', 'heavyweight'] },
      { skill: 'shieldrush', supports: ['swift', 'rapid', 'brutal', 'heavyweight'] }
    ];
    for (const ref of refs) for (let stage = 1; stage <= 20; stage++) {
      const r = simulateDps(ref.skill, 5, BASE_SEED + stage * 131 + results.bossCurve.length, Number(args.seconds || 30), ref.supports, 1, stage);
      r.estimatedTtk = r.bossBaseHp / Math.max(0.001, r.dps);
      results.bossCurve.push(r);
      console.log(`[boss] ${ref.skill} / 第${stage}页: ${r.dps.toFixed(1)} DPS, 理论TTK ${r.estimatedTtk.toFixed(1)}s`);
    }
  }
  if (MODE === 'runs' || MODE === 'all') {
    const chars = args.character ? String(args.character).split(',') : ['draft', 'parry', 'dive', 'surge', 'summon', 'colors', 'single', 'idle'];
    const tiers = args.tier ? String(args.tier).split(',') : ['basic', 'high'];
    const seeds = args.seeds ? Number(args.seeds) : 2;
    for (const tier of tiers) for (const character of chars) for (let i = 0; i < seeds; i++) {
      const seed = BASE_SEED + i * 997 + chars.indexOf(character) * 37 + (tier === 'high' ? 5000 : 0);
      const r = simulateRun(character, seed, tier, Number(args.maxTime || 3600));
      results.runs.push(r);
      console.log(`[run] ${tier}/${character}/${seed}: ${r.outcome} 第${r.page}页 Lv${r.level} ${(r.time/60).toFixed(1)}分 Boss=${r.bosses.length} HP=${r.hp.toFixed(0)}`);
      writeResults(results);
    }
  }
  results.summary = { runs: summarizeRuns(results.runs.length ? results.runs : results.smoke),
    medianDps: Object.fromEntries([1, 5].map(lvl => [lvl, median(results.dps.filter(r => r.lvl === lvl).map(r => r.dps))])) };
  const file = writeResults(results);
  console.log('[done] ' + file);
}
try { main(); } catch (error) { console.error(error.stack); process.exitCode = 1; }
