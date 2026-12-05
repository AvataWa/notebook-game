'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const work = path.join(__dirname, '.desktop-validation', 'extraction-controls');
const screenshots = path.join(work, 'screenshots');
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(screenshots, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
require('./electron-main.js');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = []; let win;
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return; } catch (_) {} await sleep(100); }
  throw new Error('Timeout: ' + label);
}
const evaluate = script => win.webContents.executeJavaScript(script, true);
const stateIs = expected => waitFor(() => evaluate(`state === ${JSON.stringify(expected)}`), 'state ' + expected);
async function shot(name) { await sleep(220); const image = await win.webContents.capturePage(); fs.writeFileSync(path.join(screenshots, name + '.png'), image.toPNG()); }
async function clickLogical(x, y) {
  const point = await evaluate(`(() => { const r=canvas.getBoundingClientRect(); return {x:r.left+${x}*r.width/W,y:r.top+${y}*r.height/H}; })()`);
  for (const type of ['mouseDown', 'mouseUp']) { win.webContents.sendInputEvent({ type, x: Math.round(point.x), y: Math.round(point.y), button: 'left', clickCount: 1 }); await sleep(50); }
  await sleep(180);
}
async function key(value) {
  const code = value.toUpperCase().charCodeAt(0);
  const info = { keyCode: value.toUpperCase(), code: 'Key' + value.toUpperCase(), windowsVirtualKeyCode: code };
  win.webContents.sendInputEvent(Object.assign({ type: 'keyDown' }, info)); await sleep(40);
  win.webContents.sendInputEvent(Object.assign({ type: 'keyUp' }, info)); await sleep(180);
}
async function run() {
  await app.whenReady(); await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0]; win.show(); win.focus(); win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load'); win.setSize(1280, 800);
  await waitFor(() => evaluate(`W === 1280 && H === 720 && isDesktopLayout()`), 'desktop layout');
  await evaluate(`NotebookStorage.removeItem(EXTRACTION_CONFIG.storageKey); location.reload()`);
  await waitFor(() => evaluate(`state === 'metaHome' && typeof ExtractionRuntime !== 'undefined'`), 'cold start'); await sleep(350);
  await clickLogical(611, 566); await stateIs('extractionLobby');
  await clickLogical(1099, 679); await stateIs('play');
  await evaluate(`ExtractionRuntime.store.addLoot(ExtractionRuntime.store.run.runId, [
    {kind:'equipment',key:'glove',rarity:2,roll:90,qty:1},
    {kind:'material',key:'paper',name:'纸屑',value:8,qty:1}
  ]); player.hp=player.maxhp*0.5;`);
  await key('b'); await stateIs('extractionBag'); await shot('01-bag-desktop');
  await clickLogical(458, 241);
  assert.ok(await evaluate(`ExtractionRuntime.store.run.secure.some(x=>x.key==='glove')`));
  await clickLogical(1166, 241);
  assert.ok(await evaluate(`ExtractionRuntime.store.run.bag.some(x=>x.key==='glove') && ExtractionRuntime.store.run.secure.length===0`));
  await clickLogical(1167, 241);
  assert.ok(await evaluate(`player.equip.hands && player.equip.hands.key==='glove' && ExtractionRuntime.store.run.equipment.some(x=>x.key==='glove')`));
  await clickLogical(1166, 241);
  assert.ok(await evaluate(`Math.abs(player.hp-player.maxhp*0.9)<0.01 && ExtractionRuntime.store.run.consumables.length===0`));
  await clickLogical(458, 241);
  assert.ok(await evaluate(`ExtractionRuntime.store.run.secure.some(x=>x.key==='paper')`));
  await key('b'); await stateIs('play');
  await evaluate(`enemies.slice().forEach(killEnemy);enemies=enemies.filter(e=>!e.dead);player.xp=0;levelupDelayT=-1;state='play';const ex=EXTRACTION_CONFIG.exits.find(e=>e.id==='binding-exit'),p=ExtractionRuntime.state.points[ex.id]||ex;player.x=p.x;player.y=p.y;`);
  await key('f'); assert.equal(await evaluate(`state`), 'play'); assert.ok(await evaluate(`!!ExtractionRuntime.state.extract`)); await stateIs('extractionSummary');
  assert.equal(await evaluate(`ExtractionRuntime.store.data.warehouse.filter(x=>x.key==='glove').length`), 1);
  await clickLogical(1119, 666); await stateIs('extractionLobby'); await shot('02-warehouse-equipped');
  await clickLogical(600, 180);
  assert.equal(await evaluate(`ExtractionRuntime.store.data.equipped.hands`), undefined);
  await clickLogical(600, 180);
  assert.ok(await evaluate(`!!ExtractionRuntime.store.data.equipped.hands`));
  const beforeScrap = await evaluate(`({count:ExtractionRuntime.store.data.warehouse.length,paper:window.__metaRuntime.data.paper})`);
  await clickLogical(816, 253);
  assert.equal(await evaluate(`ExtractionRuntime.store.data.warehouse.length`), beforeScrap.count);
  await shot('03-scrap-confirmation');
  await clickLogical(816, 253);
  const afterScrap = await evaluate(`({count:ExtractionRuntime.store.data.warehouse.length,paper:window.__metaRuntime.data.paper,equipped:ExtractionRuntime.store.data.equipped.hands})`);
  assert.equal(afterScrap.count, beforeScrap.count - 1); assert.ok(afterScrap.paper > beforeScrap.paper); assert.equal(afterScrap.equipped, undefined);
  await clickLogical(1099, 679); await stateIs('play');
  await evaluate(`ExtractionRuntime.store.addLoot(ExtractionRuntime.store.run.runId, [
    {kind:'equipment',key:'glove',rarity:1,roll:80,qty:1},
    {kind:'material',key:'paper',name:'纸屑',value:4,qty:1}
  ]);`);
  await key('b'); await stateIs('extractionBag');
  win.setMinimumSize(375, 667); win.setSize(500, 900); await waitFor(() => evaluate(`W===375 && H===667 && !isDesktopLayout()`), 'portrait layout');
  await shot('04-bag-mobile');
  await clickLogical(177, 195);
  assert.ok(await evaluate(`ExtractionRuntime.store.run.secure.some(x=>x.key==='glove')`));
  await clickLogical(285, 295);
  assert.ok(await evaluate(`ExtractionRuntime.store.run.bag.some(x=>x.key==='glove')`));
  await clickLogical(286, 295);
  assert.ok(await evaluate(`player.equip.hands && player.equip.hands.key==='glove'`));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result:'EXTRACTION_CONTROLS_OK', checks:['desktop-protect-retrieve','desktop-equip','desktop-bandage','warehouse-equip-unequip','scrap-two-step','mobile-protect-retrieve-equip'], consoleErrors:errors.length, screenshots }, null, 2));
  app.exit(0);
}
run().catch(async error => {
  console.error(error && error.stack || error); console.error('Console errors:', errors);
  try { if (win && !win.isDestroyed()) { console.error('Failure state:', await evaluate(`({state,page:ExtractionRuntime.currentPage,bag:ExtractionRuntime.store.run&&ExtractionRuntime.store.run.bag,secure:ExtractionRuntime.store.run&&ExtractionRuntime.store.run.secure})`)); await shot('failure'); } } catch (_) {}
  app.exit(1);
});
