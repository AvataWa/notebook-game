'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const work = path.join(__dirname, '.desktop-validation', 'extraction-flow');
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
  await sleep(160);
}
async function key(value, hold = 40) {
  const code = value.toUpperCase().charCodeAt(0);
  const info = value === 'Escape' ? { keyCode: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }
    : { keyCode: value.toUpperCase(), code: 'Key' + value.toUpperCase(), windowsVirtualKeyCode: code };
  win.webContents.sendInputEvent(Object.assign({ type: 'keyDown' }, info)); await sleep(hold);
  win.webContents.sendInputEvent(Object.assign({ type: 'keyUp' }, info)); await sleep(160);
}
async function run() {
  await app.whenReady(); await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0]; win.show(); win.focus(); win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load'); win.setSize(1280, 800);
  await waitFor(() => evaluate(`W === 1280 && H === 720 && isDesktopLayout()`), 'desktop layout');
  await evaluate(`NotebookStorage.removeItem(EXTRACTION_CONFIG.storageKey); location.reload()`);
  await waitFor(() => evaluate(`state === 'metaHome' && typeof ExtractionRuntime !== 'undefined'`), 'cold start');
  await sleep(350);
  await clickLogical(611, 566); await stateIs('extractionLobby'); await shot('01-lobby-desktop');
  await clickLogical(1099, 659); await stateIs('play');
  const started = await evaluate(`({enemies:enemies.length,terrain:terrainOn(),free:ExtractionRuntime.store.run.equipment.filter(x=>x.free).length,counts:TerrainRuntime.counts()})`);
  assert.equal(started.enemies, 8); assert.equal(started.terrain, true); assert.equal(started.free, 2);
  assert.ok(started.counts.curl > 0 && started.counts.hole > 0); assert.equal(started.counts.wax + started.counts.fragile, 0);
  assert.ok(await evaluate(`EXTRACTION_CONFIG.containers.concat(EXTRACTION_CONFIG.exits).filter(x=>x.page==='A1').every(x=>{const p=ExtractionRuntime.state.points[x.id]||x;return TerrainRuntime.findPath(player.x,player.y,p.x,p.y,player.r).length>0;})`));
  await shot('01b-play-desktop-hud');
  const absorb = await evaluate(`({x:absorbRect.x+absorbRect.w/2,y:absorbRect.y+absorbRect.h/2})`);
  await clickLogical(absorb.x, absorb.y); assert.ok(await evaluate(`player.absorbT>0 || player.absorbCd>0`));
  const build = await evaluate(`({x:buildRect.x+buildRect.w/2,y:buildRect.y+buildRect.h/2})`);
  await clickLogical(build.x, build.y); await stateIs('build'); await key('Escape'); await stateIs('play');
  await evaluate(`enemies.slice().forEach(killEnemy); enemies=enemies.filter(e=>!e.dead);player.xp=0;levelupDelayT=-1;state='play'; var c=EXTRACTION_CONFIG.containers.find(x=>x.id==='a1-cache'),p=ExtractionRuntime.state.points[c.id]||c;player.x=p.x;player.y=p.y;`);
  await key('f'); assert.equal(await evaluate(`state`), 'play'); assert.ok(await evaluate(`!!ExtractionRuntime.state.search`));
  await key('d', 260); await sleep(120); assert.equal(await evaluate(`ExtractionRuntime.state.search`), null);
  await evaluate(`var c=EXTRACTION_CONFIG.containers.find(x=>x.id==='a1-cache'),p=ExtractionRuntime.state.points[c.id]||c;player.x=p.x;player.y=p.y;`);
  await key('f'); assert.ok(await evaluate(`!!ExtractionRuntime.state.search`));
  await evaluate(`player.goldT=0;player.hurtT=0;hurtPlayer(1);ExtractionRuntime.update(0.016);`);
  assert.equal(await evaluate(`ExtractionRuntime.state.search`), null);
  await evaluate(`var c=EXTRACTION_CONFIG.containers.find(x=>x.id==='a1-cache'),p=ExtractionRuntime.state.points[c.id]||c;player.x=p.x;player.y=p.y;player.hp=player.maxhp;`);
  await key('f'); await shot('02a-search-channel'); await stateIs('extractionLoot'); await shot('02-search-loot');
  await key('f'); await stateIs('play');
  assert.ok(await evaluate(`ExtractionRuntime.store.run.bag.length > 0`));
  await evaluate(`window.__expectedStored = ExtractionRuntime.store.run.bag.filter(x => x.kind === 'equipment' && !x.free).length`);
  await key('b'); await stateIs('extractionBag'); await shot('03-bag-desktop'); await key('b'); await stateIs('play');
  await key('m'); await stateIs('extractionMap'); await shot('04-map-desktop'); await key('m'); await stateIs('play');
  await evaluate(`var e=EXTRACTION_CONFIG.exits.find(x=>x.id==='binding-exit'),p=ExtractionRuntime.state.points[e.id]||e;player.x=p.x;player.y=p.y;`);
  await key('f'); assert.equal(await evaluate(`state`), 'play'); assert.ok(await evaluate(`!!ExtractionRuntime.state.extract`)); await stateIs('extractionSummary'); await shot('05-extracted-summary');
  const extracted = await evaluate(`({warehouse:ExtractionRuntime.store.data.warehouse.length,outcome:ExtractionRuntime.store.data.lastSettlement.outcome,runId:ExtractionRuntime.store.data.lastSettlement.runId})`);
  assert.equal(extracted.outcome, 'extracted'); assert.equal(extracted.warehouse, await evaluate(`window.__expectedStored`));
  assert.equal(await evaluate(`ExtractionRuntime.store.extract(${JSON.stringify(extracted.runId)}).ok`), false);
  await evaluate(`ExtractionRuntime.begin(222)`); await stateIs('play');
  await evaluate(`for(let y=WORLD_T+30;y<WORLD_B-30;y+=20){if(TerrainRuntime.canOccupy(WORLD_R-14,y,player.r)){player.x=WORLD_R-14;player.y=y;break;}}`);
  await key('d'); assert.equal(await evaluate(`ExtractionRuntime.currentPage`), 'A2'); await shot('04b-page-crossing-dark');
  await evaluate(`ExtractionRuntime.store.addLoot(ExtractionRuntime.store.run.runId,[{kind:'equipment',key:'glove',rarity:2,roll:90,qty:1}]); player.hp=1; player.hurtT=0; player.goldT=0; player.diving=false; hurtPlayer(99999);`);
  await stateIs('extractionSummary'); await shot('06-death-summary');
  const death = await evaluate(`({seed:ExtractionRuntime.store.data.residue.seed,page:ExtractionRuntime.store.data.residue.page,items:ExtractionRuntime.store.data.residue.items.map(x=>x.key)})`);
  assert.equal(death.seed, 222); assert.equal(death.page, 'A2'); assert.ok(death.items.includes('glove'));
  await evaluate(`ExtractionRuntime.begin(999); ExtractionRuntime.debug.activatePage('A2',{x:0,y:0}); const r=ExtractionRuntime.store.run.residue;player.x=r.x;player.y=r.y;`);
  assert.equal(await evaluate(`ExtractionRuntime.store.run.seed`), 222);
  await key('f');
  assert.ok(await evaluate(`ExtractionRuntime.store.run.bag.some(x=>x.key==='glove')`));
  assert.ok(await evaluate(`ExtractionRuntime.store.data.residue === null`));
  await evaluate(`ExtractionRuntime.debug.activatePage('A1',{x:-330,y:480}); var e=EXTRACTION_CONFIG.exits.find(x=>x.id==='binding-exit'),p=ExtractionRuntime.state.points[e.id]||e;player.x=p.x;player.y=p.y;
    window.__glovesBeforeRecovery=ExtractionRuntime.store.data.warehouse.filter(x=>x.key==='glove').length;`);
  await key('f'); assert.ok(await evaluate(`!!ExtractionRuntime.state.extract`)); await stateIs('extractionSummary');
  const recovered = await evaluate(`({warehouse:ExtractionRuntime.store.data.warehouse.map(x=>x.key),residue:ExtractionRuntime.store.data.residue,before:window.__glovesBeforeRecovery})`);
  assert.ok(recovered.warehouse.includes('glove')); assert.equal(recovered.warehouse.filter(x=>x==='glove').length, recovered.before + 1); assert.equal(recovered.residue, null);
  await evaluate(`ExtractionRuntime.begin(333); ExtractionRuntime.debug.activatePage('C3',{x:0,y:360});`);
  const pageChecks = await evaluate(`(()=>{const out=[];for(const page of EXTRACTION_CONFIG.pages){ExtractionRuntime.debug.activatePage(page.id,{x:0,y:0});const targets=EXTRACTION_CONFIG.containers.concat(EXTRACTION_CONFIG.exits).filter(x=>x.page===page.id);const reachable=targets.every(x=>{const p=ExtractionRuntime.state.points[x.id]||x;return TerrainRuntime.findPath(player.x,player.y,p.x,p.y,player.r).length>0;});const counts=TerrainRuntime.counts();out.push({id:page.id,enemies:enemies.length,reachable,counts});}ExtractionRuntime.debug.activatePage('C3',{x:0,y:360});return out;})()`);
  assert.equal(pageChecks.length, 16);
  for (const page of pageChecks) {
    assert.ok(page.reachable, page.id + ' critical path'); assert.ok(page.enemies >= 7 && page.enemies <= 16, page.id + ' density');
    assert.ok(page.counts.curl > 0 && page.counts.hole > 0, page.id + ' terrain'); assert.equal(page.counts.wax + page.counts.fragile, 0);
  }
  assert.ok(await evaluate(`enemies.some(e=>e.boss) && enemies.some(e=>!e.boss)`));
  assert.ok(await evaluate(`ExtractionRuntime.debug.makeLoot(EXTRACTION_CONFIG.containers.find(c=>c.id==='c3-vault')).some(x=>x.kind==='equipment'&&x.rarity>=2)`));
  await evaluate(`var boss=enemies.find(e=>e.boss); killEnemy(boss); enemies=enemies.filter(e=>!e.dead);player.xp=0;levelupDelayT=-1;state='play';`);
  assert.equal(await evaluate(`ExtractionRuntime.store.run.world.bossKilled`), true);
  await evaluate(`var ex=EXTRACTION_CONFIG.exits.find(e=>e.id==='boss-exit'),p=ExtractionRuntime.state.points[ex.id]||ex;player.x=p.x;player.y=p.y;`);
  assert.ok((await evaluate(`ExtractionRuntime.state.prompt`)).includes('F 满分通道') || await evaluate(`ExtractionRuntime.debug.interactionPrompt()`).then(x=>x.includes('F 满分通道')));
  await evaluate(`gameTime=EXTRACTION_CONFIG.patrolAt;ExtractionRuntime.update(0.016);window.__patrols=ExtractionRuntime.state.patrols;gameTime=EXTRACTION_CONFIG.alertAt; ExtractionRuntime.update(0.016); const a=enemies.length; gameTime=EXTRACTION_CONFIG.collectAt; ExtractionRuntime.update(0.016); window.__finiteCounts=[a,enemies.length];`);
  assert.equal(await evaluate(`window.__patrols`), 1);
  const finite = await evaluate(`window.__finiteCounts`); assert.ok(finite[0] > 0 && finite[1] > finite[0] && finite[1] < 30);
  await evaluate(`window.__metaRuntime.goHome()`);
  await stateIs('metaHome'); win.setMinimumSize(375, 667); win.setSize(500, 900); await waitFor(() => evaluate(`W===375 && H===667 && !isDesktopLayout()`), 'portrait layout');
  await shot('07-home-mobile'); await clickLogical(187, 495); await stateIs('extractionLobby'); await shot('08-lobby-mobile');
  await evaluate(`ExtractionRuntime.begin(444)`); await stateIs('play'); await shot('09-play-mobile');
  const mobileAbsorb = await evaluate(`({x:absorbRect.x+absorbRect.w/2,y:absorbRect.y+absorbRect.h/2})`);
  await clickLogical(mobileAbsorb.x, mobileAbsorb.y); assert.ok(await evaluate(`player.absorbT>0 || player.absorbCd>0`));
  await key('m'); await stateIs('extractionMap'); await shot('10-map-mobile'); await key('m'); await stateIs('play');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result:'EXTRACTION_FLOW_OK', checks:['cold-start','desktop-real-input','terrain-walls-holes','terrain-critical-paths','ink-controls','build-button','search-move-hit-interrupt','search-loot','bag-map','combat-extract','extract-idempotent','reachable-page-crossing','death-recovery','all-16-pages-terrain-path-density','boss-exit','gold-container-floor','early-patrol','finite-reinforcements','mobile-layout','mobile-ink-controls'], consoleErrors:errors.length, screenshots }, null, 2));
  app.exit(0);
}
run().catch(async error => {
  console.error(error && error.stack || error); console.error('Console errors:', errors);
  try { if (win && !win.isDestroyed()) { console.error('Failure state:', await evaluate(`({state,page:ExtractionRuntime.currentPage})`)); await shot('failure'); } } catch (_) {}
  app.exit(1);
});
