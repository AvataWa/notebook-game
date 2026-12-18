'use strict';

const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.desktop-dive-echo-test');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(screenshots, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
process.env.NOTEBOOK_LEGACY_USER_DATA_DIR = path.join(work, 'no-legacy-save');
require('./electron-main.js');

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
  await sleep(250);
  const image = await win.webContents.capturePage();
  fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG());
}
async function startDive() {
  await evaluate(`(() => {
    NarrativeRuntime.state.progress.openingSeen = true;
    GrowthNarrativeRuntime.growth.openingSeen = true;
    GrowthNarrativeRuntime.growth.openingRevision = 3;
    NarrativeRuntime.save();
    CharacterRuntime.requestRun();
    CharacterRuntime.selectCharacter('dive');
    CharacterRuntime.confirmSelection();
    if (state === 'growthOpening') GrowthNarrativeRuntime.finishOpening();
    if (state === 'narrativeIntro') NarrativeRuntime.finishIntro();
    if (state === 'levelup') state = 'play';
    for (const key of Object.keys(TutorialRuntime.progress.common)) TutorialRuntime.progress.common[key] = true;
    TutorialRuntime.progress.roles.dive = { start: true, dive: true };
    enemies.length = 0; ebullets.length = 0; bullets.length = 0;
    resetInkField(); player.xpNext = 999999; player.actives.forEach(a => { a.t = 999; });
    player.ink = player.maxInk = 999; player.diveCd = 0;
    render(); return state;
  })()`);
  await waitFor(() => evaluate(`state === 'play' && player.characterId === 'dive'`), '墨底游开局');
}
async function recordAndPrecise() {
  const recorded = await evaluate(`(() => {
    if (!player.diving) toggleDive();
    player.actives[0].t = 0; updateSkills(0.01); render();
    return { diving: player.diving, cost: diveInkCost(), status: CharacterRuntime.diveStatus(), record: floats.some(f => f.txt === '残影记录 ×1') };
  })()`);
  assert.ok(recorded.diving && recorded.cost === 24 && recorded.status.count === 1 && recorded.status.mul === 0.6 && recorded.record, '真实残影记录、专属耗墨或反馈失败');
  return recorded;
}
async function triggerPrecise() {
  const result = await evaluate(`(() => {
    if ((player.preciseDiveWindowT || 0) < 0.2) {
      if (player.diving) exitDive();
      CharacterRuntime.state.echoes.length = 0; player.diveCd = 0; toggleDive();
      player.actives[0].t = 0; updateSkills(0.01);
    }
    player.ink = 40; player.maxInk = 100;
    DiveCounterRuntime.advance(0.2);
    const triggered = DiveCounterRuntime.proximity(player.x + 64, player.y);
    render();
    return { triggered, ink: player.ink, status: CharacterRuntime.diveStatus(),
      feedback: floats.some(f => f.txt === '精准残印 · 残影 +1 · 100%'),
      feedbackCount: floats.filter(f => f.diveEchoFeedback && f.t > 0).length };
  })()`);
  assert.ok(result.triggered && result.ink === 52 && result.status.count === 2 && result.status.mul === 1 && result.status.precise && result.feedback && result.feedbackCount === 1, '真实精准残印、赠送残影、回墨、倍率反馈或连续跳字去重失败');
  return result;
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load');
  await waitFor(() => evaluate(`state === 'metaHome'`), 'home');
  win.setMinimumSize(375, 667);
  win.setSize(500, 900);
  await waitFor(() => evaluate(`W === 375 && H === 667 && !isDesktopLayout()`), 'portrait layout');

  await startDive();
  await recordAndPrecise();
  await shot('01-mobile-recorded');
  await triggerPrecise();
  await shot('02-mobile-precise');
  const exited = await evaluate(`(() => { exitDive(); update(0.41); render(); return {
    mul: CharacterRuntime.state.echoGhosts[0] && CharacterRuntime.state.echoGhosts[0].mul,
    precise: CharacterRuntime.state.divePrecise,
    replay: floats.some(f => f.txt === '残影重演 ×2 · 100%'),
    ghost: CharacterRuntime.state.echoGhosts.length,
    body: !!(CharacterRuntime.state.echoGhosts[0] && CharacterRuntime.state.echoGhosts[0].body)
  }; })()`);
  assert.ok(exited.mul === 1 && !exited.precise && exited.replay && exited.ghost === 2 && exited.body, '真实退出后的残影倍率、角色轮廓、复位或重演反馈失败');
  await shot('04-mobile-replay');

  win.setSize(1280, 800);
  await waitFor(() => evaluate(`isDesktopLayout()`), 'desktop layout');
  await startDive();
  await recordAndPrecise();
  await triggerPrecise();
  await shot('03-desktop-precise');

  await startDive();
  const accumulated = await evaluate(`(() => {
    if (!player.diving) toggleDive();
    const ox = player.x, oy = player.y;
    [-90, 0, 90].forEach((offset, i) => {
      player.x = ox + offset; player.y = oy + (i - 1) * 24;
      player.actives[0].t = 0; updateSkills(0.01);
    });
    render();
    return { count: CharacterRuntime.state.diveLog.length,
      bodies: CharacterRuntime.state.diveLog.every(entry => entry.body && entry.body.characterId === 'dive') };
  })()`);
  assert.ok(accumulated.count === 3 && accumulated.bodies, '多位置积累的角色残影失败');
  await shot('05-desktop-accumulated');
  const replayed = await evaluate(`(() => { exitDive(); update(0.41); render(); return {
    ghosts: CharacterRuntime.state.echoGhosts.length,
    separated: new Set(CharacterRuntime.state.echoGhosts.map(entry => entry.x)).size
  }; })()`);
  assert.ok(replayed.ghosts === 3 && replayed.separated === 3, '多位置残影没有分别重演');
  await shot('06-desktop-replay');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'DIVE_ECHO_DESKTOP_OK',
    checks: ['mobile-character-afterimage-and-hud', 'mobile-precise-feedback', 'exit-replay-character-afterimage', 'desktop-precise-layout', 'desktop-accumulated-afterimages', 'desktop-separated-replay'],
    consoleErrors: errors.length,
    screenshots
  }, null, 2));
  app.exit(0);
}

run().catch(async error => {
  console.error(error && error.stack || error);
  console.error('Console errors:', errors);
  try {
    if (win && !win.isDestroyed()) {
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(screenshots, 'failure.png'), image.toPNG());
    }
  } catch (_) {}
  app.exit(1);
});
