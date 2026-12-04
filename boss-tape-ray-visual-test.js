'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const output = path.join(__dirname, 'preview-assets', 'tape-ray');
fs.mkdirSync(output, { recursive: true });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
let win;

async function waitFor(fn, label, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try { if (await fn()) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error('Timeout: ' + label);
}
async function evaluate(script) { return win.webContents.executeJavaScript(script, true); }
async function shot(name) {
  await evaluate('render()');
  await sleep(100);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(output, name + '.png'), image.toPNG());
}
async function fresh(phase = 1) {
  await evaluate(`(() => {
    window.__metaRuntime.beginBossTest(21);
    state = 'bossVisual';
    player.hp = player.maxhp = 999999;
    player.hurtT = 0; player.goldT = 0; player.crit = 0; player.eqCrit = 0;
    player.xpNext = 999999;
    enemies = enemies.filter(e => e.type === 'bossTapeRay');
    const e = enemies[0];
    e.x = player.x - 190; e.y = player.y; e.faceA = 0;
    e.kbx = e.kby = 0; e.phase = ${phase}; e.huntMode = 'chase'; e.huntT = 99;
    camX = player.x - VIEW_W / 2; camY = player.y - VIEW_H / 2;
    return { name: e.name, type: e.type, stage: e.stage, bossAI: e.bossAI };
  })()`);
}

async function run() {
  await app.whenReady();
  win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, show: true,
    backgroundColor: '#f5f1e6', autoHideMenuBar: true,
    webPreferences: { contextIsolation: false, nodeIntegration: false, sandbox: false }
  });
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  await win.loadFile(path.join(__dirname, 'index.html'), { search: 'v=20261204-tape-ray-visual-v1' });
  await waitFor(() => evaluate(`!!window.__metaRuntime && !!globalThis.BossStandardRuntime`), 'game runtime');

  const entry = await evaluate(`(() => {
    window.__metaRuntime.beginBossTest(21);
    const e = enemies[enemies.length - 1];
    const result = { state, name: e.name, type: e.type, stage: e.stage, bossAI: e.bossAI,
      moves: Object.keys(BossStandardRuntime.PROFILES[21].moves) };
    state = 'bossVisual'; render(); return result;
  })()`);
  assert.equal(entry.state, 'play');
  assert.equal(entry.name, '透明胶鳐');
  assert.equal(entry.type, 'bossTapeRay');
  assert.equal(entry.stage, 21);
  assert.equal(entry.bossAI, 'standard');
  assert.deepEqual(entry.moves, ['raySweep', 'rayCharge', 'rayBubbles', 'rayPressure', 'rayBackslash']);
  await shot('00-formal-entry');

  for (const kind of ['raySweep', 'rayCharge', 'rayBubbles', 'rayPressure', 'rayBackslash']) {
    await fresh(kind === 'rayBackslash' ? 2 : 1);
    const started = await evaluate(`(() => {
      const e = enemies[0];
      if (${JSON.stringify(kind)} === 'rayBackslash') {
        e.x = player.x + 170; e.y = player.y; e.faceA = 0;
      }
      const ok = BossStandardRuntime.startAttack(e, ${JSON.stringify(kind)}, ${kind === 'rayBackslash'});
      e.huntT = e.windupDuration * 0.55;
      BossStandardRuntime.update(e, 0.001);
      state = 'bossVisual'; render();
      return { ok, mode: e.huntMode, attack: e.attack, finite: Number.isFinite(e.faceA) };
    })()`);
    assert.ok(started.ok && started.mode === 'windup' && started.attack === kind && started.finite, kind + ' windup');
    await shot(kind + '-01-windup');

    const active = await evaluate(`(() => {
      const e = enemies[0]; e.huntT = 0; BossStandardRuntime.update(e, 0.001);
      e.huntT = Math.max(0.001, e.activeDuration * 0.55);
      BossStandardRuntime.update(e, 0.001);
      state = 'bossVisual'; render();
      return { mode: e.huntMode, bullets: ebullets.filter(b => b.sourceId === e.id && b.life > 0).length,
        resolved: !!e.attackResolved, parried: !!e.attackParried };
    })()`);
    assert.ok(active.mode === 'active' && !active.parried, kind + ' active');
    if (kind === 'rayBubbles') assert.equal(active.bullets, 3);
    if (kind === 'rayPressure') assert.equal(active.resolved, true);
    await shot(kind + '-02-active');
  }

  await fresh(2);
  const combo = await evaluate(`(() => {
    const e = enemies[0];
    BossStandardRuntime.startAttack(e, 'rayCharge');
    const queued = e.ai.combo.slice();
    e.huntT = 0; BossStandardRuntime.update(e, 0.001);
    const chargeFace = e.faceA;
    e.huntT = 0; BossStandardRuntime.update(e, 0.001);
    const waited = e.huntMode;
    e.huntT = 0; BossStandardRuntime.update(e, 0.001);
    state = 'bossVisual'; render();
    return { queued, waited, attack: e.attack, mode: e.huntMode,
      delta: Math.abs(BossAI.norm(e.faceA - chargeFace)) };
  })()`);
  assert.deepEqual(combo.queued, ['rayBackslash']);
  assert.equal(combo.waited, 'comboWait');
  assert.equal(combo.attack, 'rayBackslash');
  assert.equal(combo.mode, 'windup');
  assert.ok(Math.abs(combo.delta - Math.PI) < 0.001);
  await shot('phase2-backslash-combo');

  await fresh(1);
  const parry = await evaluate(`(() => {
    const e = enemies[0]; e.x = player.x - 75; e.y = player.y; e.faceA = 0;
    state = 'play'; castAbsorb(); state = 'bossVisual';
    const hp = player.hp, bossHp = e.hp;
    BossStandardRuntime.startAttack(e, 'rayCharge');
    e.huntMode = 'active'; e.huntT = e.activeDuration * 0.8;
    BossStandardRuntime.update(e, 0.001);
    const first = { hp: player.hp, bossHp: e.hp, special: player.special,
      mode: e.huntMode, parried: e.attackParried, combo: e.ai.combo.length,
      floats: floats.filter(f => f.mergeKey === 'parry:' + player.absorbParryId).map(f => f.count) };
    for (let i = 0; i < 60; i++) BossStandardRuntime.update(e, 0.001);
    const after = { hp: player.hp, bossHp: e.hp, special: player.special,
      floats: floats.filter(f => f.mergeKey === 'parry:' + player.absorbParryId).map(f => f.count) };
    state = 'bossVisual'; render();
    return { originalHp: hp, originalBossHp: bossHp, first, after };
  })()`);
  assert.equal(parry.first.parried, true);
  assert.equal(parry.first.mode, 'recover');
  assert.equal(parry.first.combo, 0);
  assert.equal(parry.first.hp, parry.originalHp);
  assert.ok(parry.first.bossHp < parry.originalBossHp);
  assert.deepEqual(parry.first.floats, [1]);
  assert.deepEqual(parry.after, { hp: parry.first.hp, bossHp: parry.first.bossHp,
    special: parry.first.special, floats: [1] });
  await shot('charge-parry-once');

  await fresh(2);
  const fatigue = await evaluate(`(() => {
    const e = enemies[0]; e.ai.moveCount = 4; e.attack = 'raySweep';
    e.huntMode = 'recover'; e.huntT = 0; BossStandardRuntime.update(e, 0.001);
    state = 'bossVisual'; render();
    return { mode: e.huntMode, time: e.huntT };
  })()`);
  assert.equal(fatigue.mode, 'fatigue');
  assert.ok(Math.abs(fatigue.time - 2.6) < 0.001);
  await shot('five-moves-fatigue');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'BOSS_TAPE_RAY_VISUAL_OK', formalEntry: entry,
    screenshots: fs.readdirSync(output).filter(f => f.endsWith('.png')).length,
    phase2Combo: combo, parry, fatigue, consoleErrors: errors.length, output
  }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  try {
    if (win && !win.isDestroyed()) {
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(output, 'failure.png'), image.toPNG());
    }
  } catch (_) {}
  app.exit(1);
});
