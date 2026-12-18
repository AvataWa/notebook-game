/* 精准潜墨：普通角色保持真实命中的短窗口；墨底游与四色笔记使用各自的接近判定。 */
(() => {
  'use strict';
  const WINDOW = 0.18, DIVE_WINDOW = 0.3, DURATION = 0.35, BASE_RADIUS = 24, MAX_RADIUS = 150;
  const DIVE_RADIUS = 65, DIVE_OWN_RADIUS = 100;
  const SLOW_DURATION = 0.2, SLOW_SCALE = 0.3;

  function colorRule() {
    if (!player || player.characterId !== 'colors') return null;
    const own = playerOnOwnInk();
    return {
      window: own ? ABSORB_RULE.ownDuration : ABSORB_RULE.duration,
      radius: (own ? ABSORB_RULE.ownRadius : ABSORB_RULE.radius) * player.radMul
    };
  }
  function diveRule() {
    if (!player || player.characterId !== 'dive') return null;
    const own = playerOnOwnInk();
    return { window: DIVE_WINDOW, radius: (own ? DIVE_OWN_RADIUS : DIVE_RADIUS) * player.radMul };
  }
  function currentRule() { return colorRule() || diveRule(); }
  function windowLength() { const rule = currentRule(); return rule ? rule.window : WINDOW; }
  function radius() { const rule = currentRule(); return rule ? rule.radius : 0; }

  const baseEnterDive = enterDive;
  enterDive = function () {
    const result = baseEnterDive();
    const rule = currentRule();
    player.preciseDiveUsed = false;
    player.preciseDiveWindowT = rule ? rule.window : WINDOW;
    return result;
  };

  function advance(realDt) {
    if (player.diving && !player.preciseDiveUsed)
      player.preciseDiveWindowT = Math.max(0, (player.preciseDiveWindowT || 0) - realDt);
    if ((player.preciseDiveSlowT || 0) > 0) {
      player.preciseDiveSlowT = Math.max(0, player.preciseDiveSlowT - realDt);
      return SLOW_SCALE;
    }
    return 1;
  }

  function trigger() {
    if (!player.diving || player.preciseDiveUsed || (player.preciseDiveWindowT || 0) <= 0) return false;
    player.preciseDiveUsed = true;
    player.preciseDiveWindowT = 0;
    player.preciseDiveSuccessT = gameTime; // 四色笔记据此开启第四段的精准派生窗口。
    player.preciseDiveSlowT = Math.max(player.preciseDiveSlowT || 0, SLOW_DURATION);
    const damage = ABSORB_RULE.meleeDamage * 0.8 * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaDiveMul || 1);
    const feedback = player.characterId === 'dive' && globalThis.CharacterRuntime && CharacterRuntime.onPreciseDive
      ? CharacterRuntime.onPreciseDive() : null;
    const color = feedback ? DIVE_BLUE : INK;
    novas.push({ x: player.x, y: player.y, t: DURATION, max: MAX_RADIUS * player.radMul,
      col: color, preciseDive: true, hit: new Set(), damage });
    const text = feedback && feedback.text ? feedback.text : '精准潜墨！';
    let textFloat = null;
    if (feedback) for (let i = floats.length - 1; i >= 0; i--) if (floats[i].diveEchoFeedback) { textFloat = floats[i]; break; }
    if (textFloat) Object.assign(textFloat, { x: player.x, y: player.y - 64, txt: text, t: 0.95, color, crit: false, compact: true });
    else floats.push({ x: player.x, y: player.y - (feedback ? 64 : 44), txt: text,
      t: feedback ? 0.95 : 0.75, color, crit: true, compact: !!feedback, diveEchoFeedback: !!feedback });
    sparks.push({ x: player.x, y: player.y, t: 0.28, color });
    shakeT = Math.max(shakeT, 0.12);
    return true;
  }

  function proximity(x, y, range = 0) {
    const r = radius();
    if (!r || !player.diving || player.preciseDiveUsed || (player.preciseDiveWindowT || 0) <= 0) return false;
    if (Math.hypot(player.x - x, player.y - y) >= range + r) return false;
    return trigger();
  }

  const baseHurtPlayer = hurtPlayer;
  hurtPlayer = function (dmg, kind, source) {
    // 未被接近判定提前捕获的攻击，仍在真实命中时触发，兼容不可弹反招式与接触伤害。
    if (player.diving) { trigger(); return; }
    return baseHurtPlayer(dmg, kind, source);
  };

  const baseUpdate = update;
  update = function (dt) {
    const result = baseUpdate(dt);
    for (const nv of novas) {
      if (!nv.preciseDive || nv.done) continue;
      const k = Math.max(0, Math.min(1, 1 - nv.t / DURATION));
      const radius = BASE_RADIUS + (nv.max - BASE_RADIUS) * k;
      for (const e of enemies) {
        if (e.dead || nv.hit.has(e.id) || Math.hypot(e.x - nv.x, e.y - nv.y) >= radius + e.r) continue;
        nv.hit.add(e.id);
        hurtEnemy(e, nv.damage, 0, nv.x, nv.y, 0, 0, 0, INK, false, 'dive');
        if (!e.dead && !e.boss) {
          const d = Math.hypot(e.x - nv.x, e.y - nv.y) || 1;
          e.kbx += (e.x - nv.x) / d * 55; e.kby += (e.y - nv.y) / d * 55;
        }
      }
      if (nv.t <= 0) { nv.done = true; nv.t = 0; }
    }
    return result;
  };

  globalThis.DiveCounterRuntime = { WINDOW, DIVE_WINDOW, DIVE_RADIUS, DIVE_OWN_RADIUS, DURATION, BASE_RADIUS, MAX_RADIUS,
    SLOW_DURATION, SLOW_SCALE, advance, trigger, proximity, radius, windowLength };
})();
