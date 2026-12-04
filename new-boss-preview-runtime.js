/* 第 21—25 关新 Boss 实机外观预览：只复用正式绘制，不接入战斗行为或刷怪池。 */
(function () {
  'use strict';
  if (!new URLSearchParams(location.search).has('bossPreview')) return;

  const roster = [
    ['bossTapeRay', '滑翔 / 胶泡 / 风压'],
    ['bossCompass', '针扎 / 旋切 / 易轨'],
    ['bossBookmarkGecko', '洞口潜行 / 尾扫'],
    ['bossPenSwordsman', '横竖撇折 / 收笔'],
    ['bossBottleWhale', '鲸吞 / 喷泡 / 撞击']
  ];
  const bodies = roster.map(([id], i) => {
    const d = CreatureDesigns.DEFS.find(item => item.id === id);
    const body = {
      id: 41000 + i, type: id, name: d.name, boss: true, elite: false, stage: 21 + i,
      arch: 'preview', mode: 'chase', modeT: 0, phase: 1,
      x: 0, y: 0, r: d.r, hp: 100, maxhp: 100, sp: d.speed, dmg: 0, xp: 0,
      walk: i * 0.73, hitCd: 0, flash: 0, squash: 0, dotT: 0, dotDps: 0,
      vx: 0, vy: 0, kbx: 0, kby: 0, ink: 0, shade: false,
      swingT: 0, shotWindup: 0, faceA: 0,
      locomotionAngle: d.legs ? Math.PI / 2 : 0
    };
    CreatureGameRuntime.attachEnemy(body);
    CreatureGameRuntime.updateEnemy(body, 0, 0, true);
    return body;
  });

  resetGame();
  state = 'bossPreview';
  enemies = [];
  const combatRender = render;

  function text(value, x, y, size, color, weight = 'normal') {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = weight + ' ' + size + 'px ' + FONT; ctx.fillText(value, x, y);
  }

  function previewRender() {
    if (state !== 'bossPreview') { combatRender(); return; }
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.42;
    for (let y = 24; y < H; y += 32) jline(0, y, W, y, LINE, 0.8);
    ctx.restore();
    const desktop = W > 600;
    jline(desktop ? 28 : 14, 66, W - (desktop ? 28 : 14), 66, RED, 1.2);
    text('新 Boss · 游戏实机外观', W / 2, desktop ? 26 : 22, desktop ? 24 : 17, DARK, 'bold');
    text('真实碰撞半径　｜　正式渲染器　｜　尚未加入关卡', W / 2, desktop ? 52 : 47, desktop ? 12 : 9, '#70645e');

    const cols = desktop ? 5 : 2, rows = desktop ? 1 : 3;
    const marginX = desktop ? 24 : 12, top = desktop ? 82 : 70, bottom = desktop ? 24 : 10;
    const cw = (W - marginX * 2) / cols, ch = (H - top - bottom) / rows;
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i], col = i % cols, row = Math.floor(i / cols);
      const x = marginX + col * cw, y = top + row * ch;
      const cx = x + cw / 2, cy = y + ch * (desktop ? 0.39 : 0.33);
      ctx.save(); ctx.globalAlpha = desktop ? 0.48 : 0.36; ctx.fillStyle = '#fffdf5';
      ctx.fillRect(x + 5, y + 5, cw - 10, ch - 10); ctx.restore();
      setSeed(42000 + i); jrect(x + 5, y + 5, cw - 10, ch - 10, '#c8bfae', 1);
      body.x = cx; body.y = cy;
      // 图鉴重排不是战斗位移；同步坐标缓存并固定正面，避免 resize 触发急转。
      body.creatureLastX = cx; body.creatureLastY = cy;
      CreatureGameRuntime.updateEnemy(body, 1 / 60, 0, true);
      if (body.creatureRig) { body.creatureRig.angle = Math.PI / 2; body.creatureRig.syncAngleCache(); }
      drawEnemyFull(body);
      const titleY = y + ch * (desktop ? 0.77 : 0.82);
      text((i + 21) + ' · ' + body.name, cx, titleY, desktop ? 17 : 12, DARK, 'bold');
      text(roster[i][1], cx, titleY + (desktop ? 26 : 18), desktop ? 11 : 9, '#70645e');
      if (desktop) text('R' + body.r + ' · 真实比例', cx, titleY + 47, 10, '#9a9184');
    }
    if (!desktop) {
      const x = marginX + cw, y = top + 2 * ch;
      setSeed(42999); jrect(x + 5, y + 5, cw - 10, ch - 10, '#c8bfae', 1);
      text('第 21—25 关', x + cw / 2, y + ch * 0.4, 14, DARK, 'bold');
      text('每关 1 只 · 每只 5 招', x + cw / 2, y + ch * 0.53, 10, '#70645e');
      text('本次仅确认外观', x + cw / 2, y + ch * 0.65, 9, '#9a9184');
    }
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
  }
  render = previewRender;

  globalThis.NewBossPreviewRuntime = {
    roster, bodies,
    snapshot() {
      return bodies.map(body => ({
        type: body.type, r: body.r, mapped: CreatureGameRuntime.resolveEnemyId(body),
        renderer: CreatureGameRuntime.getDebugState(body), finite: Number.isFinite(body.x) && Number.isFinite(body.y)
      }));
    }
  };
})();
