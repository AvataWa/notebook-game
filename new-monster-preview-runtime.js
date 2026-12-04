/* 新怪实机外观预览：复用正式 drawEnemyFull，不进入刷怪池，不修改战斗数值。 */
(function () {
  'use strict';
  if (!new URLSearchParams(location.search).has('monsterPreview')) return;

  const roster = [
    ['capguard', '正面 120° 防守'], ['clipflea', '跳跃落地'],
    ['bubblefloat', '飞行 · 慢速墨泡'], ['leakpen', '延迟直线'],
    ['pulppriest', '治疗普通怪'], ['splitpaper', '死亡分裂'],
    ['rulersniper', '超远程狙击'], ['crevicehunter', '洞口转移'],
    ['elitestapler', '精英 · 双段钉线'], ['elitepigment', '精英 · 群体强化']
  ];
  const bodies = roster.map(([id], i) => {
    const d = CreatureDesigns.DEFS.find(item => item.id === id);
    const body = {
      id: 31000 + i, type: id, name: d.name, elite: d.group === 'elite',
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
  state = 'monsterPreview';
  enemies = [];
  const combatRender = render;
  let previewTime = 0;

  function text(value, x, y, size, color, align = 'center', weight = 'normal') {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.font = weight + ' ' + size + 'px ' + FONT; ctx.fillText(value, x, y);
  }

  function previewRender() {
    if (state !== 'monsterPreview') { combatRender(); return; }
    previewTime += 1 / 60;
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.42;
    for (let y = 24; y < H; y += 32) jline(0, y, W, y, LINE, 0.8);
    ctx.restore();
    jline(W > 600 ? 28 : 14, 66, W - (W > 600 ? 28 : 14), 66, RED, 1.2);
    text('新怪物 · 游戏实机外观', W / 2, W > 600 ? 26 : 22, W > 600 ? 24 : 17, DARK, 'center', 'bold');
    text('正式战斗同一渲染器　｜　尚未加入刷怪池', W / 2, W > 600 ? 52 : 47, W > 600 ? 12 : 10, '#70645e');

    const desktop = W > 600, cols = desktop ? 5 : 2, rows = desktop ? 2 : 5;
    const marginX = desktop ? 34 : 12, top = desktop ? 82 : 70, bottom = desktop ? 24 : 10;
    const cw = (W - marginX * 2) / cols, ch = (H - top - bottom) / rows;
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i], col = i % cols, row = Math.floor(i / cols);
      const x = marginX + col * cw, y = top + row * ch;
      const cx = x + cw / 2, cy = y + ch * (desktop ? 0.42 : 0.39);
      ctx.save(); ctx.globalAlpha = desktop ? 0.48 : 0.36; ctx.fillStyle = '#fffdf5';
      ctx.fillRect(x + 5, y + 5, cw - 10, ch - 10); ctx.restore();
      setSeed(32000 + i); jrect(x + 5, y + 5, cw - 10, ch - 10, '#c8bfae', 1);
      body.x = cx; body.y = cy;
      CreatureGameRuntime.updateEnemy(body, 1 / 60, 0, true);
      drawEnemyFull(body);
      const titleY = y + ch * (desktop ? 0.72 : 0.72);
      text(body.name, cx, titleY, desktop ? 17 : 12, body.elite ? '#75617f' : DARK, 'center', 'bold');
      text(roster[i][1], cx, titleY + (desktop ? 26 : 19), desktop ? 12 : 9, '#70645e');
      if (desktop) text('碰撞半径 R' + body.r + ' · 真实比例', cx, titleY + 48, 10, '#9a9184');
    }
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
  }
  render = previewRender;

  globalThis.NewMonsterPreviewRuntime = {
    roster, bodies,
    snapshot() {
      return bodies.map(body => ({
        type: body.type, r: body.r, mapped: CreatureGameRuntime.resolveEnemyId(body),
        renderer: CreatureGameRuntime.getDebugState(body), finite: Number.isFinite(body.x) && Number.isFinite(body.y)
      }));
    },
    get time() { return previewTime; }
  };
})();
