'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const work = path.join(__dirname, '.desktop-validation', 'enemy-variety');
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
require('./electron-main.js');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let win; const errors = [];
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return; } catch (_) {} await sleep(100); }
  throw new Error('Timeout: ' + label);
}
const evaluate = script => win.webContents.executeJavaScript(script, true);
async function shot(name) { await sleep(180); const image = await win.webContents.capturePage(); fs.writeFileSync(path.join(work, name + '.png'), image.toPNG()); }
async function freezeScene() {
  await evaluate(`resetGame();state='play';window.__enemyVarietyRealUpdate=window.__enemyVarietyRealUpdate||update;update=()=>{};
    enemies=[];ebullets=[];hazards=[];sparks=[];toasts=[];floats=[];drops=[];bullets=[];
    player.x=0;player.y=0;player.hp=player.maxhp=999999;player.xpNext=99999999;player.hurtT=0;player.goldT=0;
    camX=-VIEW_W/2;camY=-VIEW_H/2;spawnAcc=-99999;nextHordeT=99999;bossStageSpawned=99;true;`);
}
async function run() {
  await app.whenReady(); await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0]; win.show(); win.focus(); win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load'); win.setSize(1280, 800);
  await waitFor(() => evaluate(`W === 1280 && H === 720 && isDesktopLayout()`), 'desktop layout');

  await freezeScene();
  await evaluate(`{const spots=[[-125,0],[0,-125],[0,125],[-105,-80],[-105,80]];
    const p=spots.find(p=>TerrainRuntime.lineClear(p[0],p[1],0,0,9))||spots[0];
    spawnEnemy('spider',p[0],p[1]);const e=enemies[0];
    startSpecialMelee(e,Math.hypot(p[0],p[1]));updateSpecialMelee(e,0.2);true;}`);
  await shot('01-spider-windup');
  const spider = await evaluate(`enemies[0].specialPhase==='windup'&&enemies[0].specialDistance>0`);
  assert.equal(spider, true, 'spider windup/path');

  await freezeScene();
  await evaluate(`{spawnEnemy('crumple',-180,0);const e=enemies[0];startSpecialMelee(e,180);updateSpecialMelee(e,0.86);true;}`);
  await shot('02-crumple-charge');
  const charge = await evaluate(`enemies[0].specialPhase==='active'&&enemies[0].x>-180`);
  assert.equal(charge, true, 'crumple active movement');

  await freezeScene();
  await evaluate(`{spawnEnemy('sprayer',-180,-110);const s=enemies[0];s.shotCd=0;updateShooter(s,0.01);updateShooter(s,0.36);
    spawnEnemy('inksac',180,-100);const ink=enemies[1];ink.shotCd=0;updateShooter(ink,0.01);updateShooter(ink,0.95);
    spawnEnemy('pencilthrower',-230,130);fireEnemyShot(enemies[2],-Math.PI/4);
    spawnEnemy('forkpen',230,130);fireEnemyShot(enemies[3],-3*Math.PI/4);
    for(const b of ebullets){if(!b.lob){b.x+=b.vx*0.35;b.y+=b.vy*0.35;}else{
      const p=0.45;b.life=b.maxLife*(1-p);b.x=b.sx+(b.tx-b.sx)*p;b.y=b.sy+(b.ty-b.sy)*p;
    }}for(const h of hazards)if(h.kind==='inklob')h.delay=h.maxDelay*0.55;true;}`);
  await shot('03-projectiles-and-landing');
  const projectileState = await evaluate(`({kinds:ebullets.map(b=>b.kind),hazards:hazards.map(h=>h.kind),windup:enemies[0].shotWindup>0})`);
  assert.ok(projectileState.kinds.includes('pencil') && projectileState.kinds.includes('fork') && projectileState.kinds.includes('inkdrop'));
  assert.ok(projectileState.hazards.includes('inklob') && projectileState.windup);
  await evaluate(`updateHazards(0.56);for(const b of ebullets)if(b.lob){b.life=0;}ebullets=ebullets.filter(b=>b.life>0);true;`);
  await shot('04-ink-pools');
  assert.equal(await evaluate(`hazards.some(h=>h.kind==='inklob'&&h.done)`), true, 'ink pool landing');

  await freezeScene();
  await evaluate(`{const p=[[-95,0],[0,-110],[0,110],[-90,-75]].find(p=>TerrainRuntime.lineClear(p[0],p[1],0,0,16))||[-95,0];
    spawnEnemy('rage',p[0],p[1]);const e=enemies[0];startSpecialMelee(e,Math.hypot(p[0],p[1]));updateSpecialMelee(e,0.35);true;}`);
  await shot('05-rage-fan-windup');
  assert.equal(await evaluate(`enemies[0].specialPhase==='windup'&&enemies[0].specialT>0`), true, 'rage fan windup');
  await evaluate(`updateSpecialMelee(enemies[0],0.18);true;`);
  await shot('06-rage-fan-active');
  assert.equal(await evaluate(`enemies[0].specialPhase==='active'&&enemies[0].rageSwipe===0`), true, 'rage first active swipe');

  await freezeScene();
  await evaluate(`{const p=[[-250,0],[0,-220],[-210,-120]].find(p=>TerrainRuntime.lineClear(p[0],p[1],0,0,10))||[-250,0];
    spawnEnemy('plane',p[0],p[1]);const e=enemies[0];startSpecialMelee(e,Math.hypot(p[0],p[1]));updateSpecialMelee(e,0.68);true;}`);
  await shot('07-plane-dash');
  assert.equal(await evaluate(`enemies[0].specialPhase==='active'&&enemies[0].specialTravel>0&&Math.abs(Math.atan2(enemies[0].vy,enemies[0].vx)-enemies[0].specialA)<0.001`), true, 'plane dash and heading');

  await freezeScene();
  await evaluate(`{spawnEnemy('ink',-150,-80);const e=enemies[0];e.shotCd=0;updateShooter(e,0.01);updateShooter(e,0.4);true;}`);
  await shot('08-ink-ring-windup');
  assert.equal(await evaluate(`enemies[0].shotWindup>0&&ebullets.length===0`), true, 'ink ring windup');
  await evaluate(`updateShooter(enemies[0],0.45);for(const b of ebullets){b.x+=b.vx*0.8;b.y+=b.vy*0.8;b.life-=0.8;}true;`);
  await shot('09-ink-ring-orbs');
  assert.equal(await evaluate(`ebullets.length===5&&ebullets.every(b=>b.kind==='inkorb'&&b.reflectable)`), true, 'ink ring projectile visuals');

  await freezeScene();
  await evaluate(`{const types=['stick','doodle','spider','crumple','scissors','rage','ink','plane','sprayer','inksac','pencilthrower','forkpen'];
    BATTLE.spawning.baseMelee=60;BATTLE.spawning.rangedRatio=1;
    for(let i=0;i<72;i++){const a=i/72*Math.PI*2,d=110+(i%6)*42;spawnEnemy(types[i%types.length],Math.cos(a)*d,Math.sin(a)*d);}
    for(const e of enemies){e.swingCd=Math.random()*0.3;e.shotCd=Math.random()*0.3;e.hp=e.maxhp=999999;}
    player.hp=player.maxhp=99999999;player.xpNext=99999999;spawnAcc=-99999;nextHordeT=99999;bossStageSpawned=99;
    update=window.__enemyVarietyRealUpdate;true;}`);
  await sleep(1200);
  const metrics = await evaluate(`new Promise(resolve=>{const frames=[];let previous=0;
    function sample(now){if(previous)frames.push(now-previous);previous=now;if(frames.length<180)requestAnimationFrame(sample);else{
      const sorted=frames.slice().sort((a,b)=>a-b),avg=frames.reduce((a,b)=>a+b,0)/frames.length;
      resolve({avgMs:avg,p95Ms:sorted[Math.floor(sorted.length*0.95)],maxMs:Math.max(...frames),
        enemies:enemies.filter(e=>!e.dead).length,hazards:hazards.length,ebullets:ebullets.length,
        quality:renderQuality,frameMs:perfStats.frameMs});}}requestAnimationFrame(sample);})`);
  await shot('10-busy-combat');
  assert.ok(metrics.enemies >= 45, 'busy scene lost too many entities: ' + JSON.stringify(metrics));
  assert.ok(metrics.avgMs < 20, 'average frame below 50fps: ' + JSON.stringify(metrics));
  assert.ok(metrics.p95Ms < 28, 'p95 frame below 35fps: ' + JSON.stringify(metrics));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'ENEMY_VARIETY_DESKTOP_OK', metrics, consoleErrors: errors.length, screenshots: work }, null, 2));
  app.exit(0);
}
run().catch(error => { console.error(error && error.stack || error); console.error('Console errors:', errors); app.exit(1); });
