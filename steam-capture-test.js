'use strict';

// 使用真实游戏 Canvas 生成 Steam 截图；隔离存档，不修改正式进度。
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const work = path.join(__dirname, '.steam-capture');
const output = path.join(__dirname, 'steam-store', 'screenshots');
fs.rmSync(work, { recursive: true, force: true });
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
process.env.NOTEBOOK_USER_DATA_DIR = path.join(work, 'user-data');
require('./electron-main.js');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let win;

async function evaluate(script) { return win.webContents.executeJavaScript(script, true); }
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await fn()) return; } catch (_) {}
    await sleep(100);
  }
  throw new Error('Timeout: ' + label);
}
async function freeze() {
  await evaluate('window.__steamUpdate = window.__steamUpdate || update; update = () => {}; render(); true');
}
async function unfreeze() {
  await evaluate('if (window.__steamUpdate) update = window.__steamUpdate; true');
}
async function capture(name) {
  await freeze();
  const data = await evaluate(`canvas.toDataURL('image/jpeg', 0.91)`);
  const file = path.join(output, name + '.jpg');
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  console.log('CAPTURED', name);
  await unfreeze();
}
async function startCharacter(id, bossStage = 0) {
  await unfreeze();
  await evaluate(`(() => {
    __metaRuntime.goHome();
    CharacterRuntime.selectCharacter(${JSON.stringify(id)});
    if (${bossStage} > 0) __metaRuntime.beginBossTest(${bossStage});
    else __metaRuntime.beginRun(false);
    if (state !== 'play' || typeof player === 'undefined' || !player) throw new Error('角色开战失败：${id} / ' + state);
    player.maxhp = player.hp = 99999;
    player.xpNext = 999999;
    gameTime = 180; nextHordeT = 9999; spawnAcc = -9999;
    enemies = ${bossStage} > 0 ? enemies.filter(e => e.boss) : []; ebullets = []; hazards = []; toasts = [];
    return state;
  })()`);
  await waitFor(() => evaluate(`state === 'play' && !!player`), 'play ' + id);
}
async function stageEnemies(count = 16, radius = 260) {
  await evaluate(`(() => {
    const types = ['stick', 'doodle', 'spider', 'plane', 'rage', 'sprayer', 'crumple', 'scissors'];
    for (let i = 0; i < ${count}; i++) {
      const a = i / ${count} * Math.PI * 2;
      const r = ${radius} * (0.58 + (i % 4) * 0.16);
      spawnEnemy(types[i % types.length], player.x + Math.cos(a) * r, player.y + Math.sin(a) * r);
    }
    for (const e of enemies) {
      e.hp = e.maxhp = 12000; e.sp = 0; e.hitCd = 9999; e.inkCd = 9999;
    }
    player.level = 16; kills = 86; toasts = [];
    return enemies.length;
  })()`);
}

async function run() {
  await app.whenReady();
  await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0];
  await waitFor(() => !win.webContents.isLoading(), 'load');
  await waitFor(() => evaluate(`state === 'metaHome'`), 'home');
  console.log('STAGE home');
  await evaluate(`window.addEventListener('error', e => console.error('RENDERER_STACK', e.error && e.error.stack || e.message)); true`);
  win.setContentSize(1920, 1080);
  await sleep(500);
  console.log('STAGE resized');

  // 1. 多主动综合战斗。
  await startCharacter('draft');
  console.log('STAGE draft started');
  await stageEnemies(22, 285);
  console.log('STAGE enemies staged');
  await evaluate(`(() => {
    player.actives = [
      { id: 'chainclip', lvl: 5, supports: [{ id: 'multi', lvl: 2 }, { id: 'swift', lvl: 2 }], t: 0, uc: 0 },
      { id: 'icespear', lvl: 5, supports: [{ id: 'multi', lvl: 2 }, { id: 'pierce', lvl: 2 }], t: 0, uc: 0 },
      { id: 'inkrain', lvl: 5, supports: [{ id: 'wide', lvl: 2 }, { id: 'dur', lvl: 2 }], t: 0, uc: 0 },
      { id: 'volcanic', lvl: 5, supports: [{ id: 'brutal', lvl: 2 }, { id: 'blast', lvl: 2 }], t: 0, uc: 0 }
    ];
    for (let i = 0; i < 75; i++) update(1 / 60);
    toasts = [];
  })()`);
  await capture('01-notebook-combat');

  // 2. 四色猎人第四段环斩，四把背剑真实消耗。
  await startCharacter('colors');
  await stageEnemies(14, 220);
  await evaluate(`(() => {
    player.actives[0].supports = [{ id: 'multi', lvl: 2 }, { id: 'wide', lvl: 2 }];
    CharacterRuntime.state.colorBackSwords = { phys: 1, fire: 1, ice: 1, thunder: 1 };
    CharacterRuntime.state.colorNext = 4;
    CharacterRuntime.castColorSlash();
    for (let i = 0; i < 5; i++) update(1 / 60);
    toasts = []; floats = floats.filter(f => /^\d/.test(f.txt));
  })()`);
  await capture('02-four-color-finisher');

  // 3. 四色十段墨潮，角度穿插。
  await evaluate(`(() => {
    floats = [];
    CharacterRuntime.state.colorPalette = { phys: true, fire: true, ice: true, thunder: true };
    CharacterRuntime.state.colorSurgeBase = 640;
    player.special = 100;
    CharacterRuntime.castColorSurge();
    for (let i = 0; i < 22; i++) update(1 / 60);
    toasts = []; floats = floats.filter(f => /^\d/.test(f.txt) || f.txt.includes('十段墨潮'));
  })()`);
  await capture('03-ten-hit-ink-surge');

  // 4. 六只独立成长纸偶与牵线／代笔形态。
  await startCharacter('summon');
  await stageEnemies(10, 280);
  await evaluate(`(() => {
    for (let i = 0; i < 6; i++) {
      const e = enemies[i];
      e.elite = true; e.characterKillSkill = i % 2 ? 'chainclip' : 'icespear';
      hurtEnemy(e, 999999, 0, 0, 0, 0, 0, 0, '#000', false, e.characterKillSkill);
    }
    const papers = minions.filter(m => m.characterPaper);
    const growth = [0, 4, 12, 24, 40, 12];
    papers.forEach((m, i) => {
      CharacterRuntime.addPaperXp(m, growth[i]);
      const a = i / papers.length * Math.PI * 2;
      m.x = player.x + Math.cos(a) * 125; m.y = player.y + Math.sin(a) * 125;
      m.atkCd = 999;
    });
    for (const e of enemies) if (!e.dead) { e.hp = e.maxhp = 20000; e.sp = 0; }
    update(0); CharacterRuntime.castPaper(papers[3]); update(0.04);
    player.level = 18; kills = 124; toasts = []; floats = [];
  })()`);
  await capture('04-paper-companions');

  // 5. 真实 Boss AI、预警和主动技能同时运行。
  await startCharacter('surge', 4);
  await evaluate(`(() => {
    player.maxhp = player.hp = 99999; player.xpNext = 999999;
    player.actives = [
      { id: 'cola', lvl: 5, supports: [{ id: 'multi', lvl: 2 }, { id: 'blast', lvl: 2 }], t: 0, uc: 0 },
      { id: 'chainclip', lvl: 5, supports: [{ id: 'swift', lvl: 2 }], t: 0, uc: 0 },
      { id: 'inkrain', lvl: 5, supports: [{ id: 'wide', lvl: 2 }], t: 0, uc: 0 }
    ];
    const boss = enemies.find(e => e.boss);
    boss.x = player.x + 235; boss.y = player.y - 25; boss.hp = boss.maxhp = 999999;
    for (let i = 0; i < 132; i++) update(1 / 60);
    toasts = []; floats = floats.filter(f => /^\d/.test(f.txt));
  })()`);
  await capture('05-dragon-boss-fight');

  // 6. 四主动、每主动四辅助的实际构筑界面。
  await startCharacter('draft');
  await evaluate(`(() => {
    player.actives = [
      { id: 'chainclip', lvl: 5, supports: [{ id: 'multi', lvl: 3 }, { id: 'swift', lvl: 2 }, { id: 'brutal', lvl: 2 }, { id: 'chain', lvl: 1 }], t: 1, uc: 0 },
      { id: 'icespear', lvl: 4, supports: [{ id: 'multi', lvl: 2 }, { id: 'pierce', lvl: 2 }, { id: 'homing', lvl: 1 }, { id: 'dot', lvl: 2 }], t: 1, uc: 0 },
      { id: 'inkrain', lvl: 4, supports: [{ id: 'wide', lvl: 2 }, { id: 'dur', lvl: 2 }, { id: 'saturate', lvl: 1 }, { id: 'retick', lvl: 1 }], t: 1, uc: 0 },
      { id: 'volcanic', lvl: 3, supports: [{ id: 'brutal', lvl: 2 }, { id: 'blast', lvl: 2 }, { id: 'wide', lvl: 1 }, { id: 'dur', lvl: 1 }], t: 1, uc: 0 }
    ];
    player.passiveCounts = { dmg: 4, speed: 3, cd: 2, hp: 2 };
    window.__buildView.open();
  })()`);
  await capture('06-active-support-build');

  const files = fs.readdirSync(output).filter(name => name.endsWith('.jpg'));
  console.log(JSON.stringify({ result: 'STEAM_CAPTURE_OK', count: files.length, output }, null, 2));
  app.exit(0);
}

run().catch(error => { console.error(error && error.stack || error); app.exit(1); });
