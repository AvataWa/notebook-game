/* 精准潜墨：普通角色保持真实命中的短窗口；四色笔记复用吸墨的时间与接近半径。 */
(() => {
  'use strict';
  const WINDOW = 0.18, DURATION = 0.35, BASE_RADIUS = 24, MAX_RADIUS = 150;
  const SLOW_DURATION = 0.2, SLOW_SCALE = 0.3;

  function colorRule() {
    if (!player || player.characterId !== 'colors') return null;
    const own = playerOnOwnInk();
    return {
      window: own ? ABSORB_RULE.ownDuration : ABSORB_RULE.duration,
      radius: (own ? ABSORB_RULE.ownRadius : ABSORB_RULE.radius) * player.radMul
    };
  }
  function radius() { const rule = colorRule(); return rule ? rule.radius : 0; }

  const baseEnterDive = enterDive;
  enterDive = function () {
    const result = baseEnterDive();
    const rule = colorRule();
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
    novas.push({ x: player.x, y: player.y, t: DURATION, max: MAX_RADIUS * player.radMul,
      col: INK, preciseDive: true, hit: new Set(), damage });
    floats.push({ x: player.x, y: player.y - 44, txt: '精准潜墨！', t: 0.75, color: INK, crit: true });
    sparks.push({ x: player.x, y: player.y, t: 0.28, color: INK });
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

  globalThis.DiveCounterRuntime = { WINDOW, DURATION, BASE_RADIUS, MAX_RADIUS, SLOW_DURATION, SLOW_SCALE, advance, trigger, proximity, radius };
})();
