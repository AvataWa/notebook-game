'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const work = path.join(__dirname, '.desktop-validation', 'levelup-layout');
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
async function shot(name) { await sleep(250); const image = await win.webContents.capturePage(); fs.writeFileSync(path.join(work, name + '.png'), image.toPNG()); }
async function assertTextFits() {
  const overflows = await evaluate(`window.__cardTextOverflow.splice(0)`);
  assert.deepEqual(overflows, []);
}
async function run() {
  await app.whenReady(); await waitFor(() => BrowserWindow.getAllWindows().length > 0, 'main window');
  win = BrowserWindow.getAllWindows()[0]; win.show(); win.focus(); win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  await waitFor(() => !win.webContents.isLoading(), 'initial load'); win.setSize(1280, 800);
  await waitFor(() => evaluate(`W === 1280 && H === 720 && isDesktopLayout()`), 'desktop layout');
  await evaluate(`window.__cardTextOverflow=[];window.__originalFillText=ctx.fillText.bind(ctx);ctx.fillText=function(value,x,y,maxWidth){
    if(state==='start'||state==='levelup'){
      const text=String(value),r=cardRects.find(r=>y>=r.y-35&&y<=r.y+r.h+10&&x>=r.x-5&&x<=r.x+r.w+5);
      if(r){const width=ctx.measureText(text).width,align=ctx.textAlign;
        const left=align==='center'?x-width/2:(align==='right'||align==='end'?x-width:x),right=left+width;
        if(left<r.x+7||right>r.x+r.w-7)window.__cardTextOverflow.push({kind:'bounds',text,width,left,right,card:r});
        if(maxWidth!==undefined&&width>maxWidth+1)window.__cardTextOverflow.push({kind:'compressed',text,width,maxWidth});
      }
    }
    return maxWidth===undefined?window.__originalFillText(value,x,y):window.__originalFillText(value,x,y,maxWidth);
  };true;`);
  await evaluate(`resetGame();state='start';layoutCards(cards.length);`); await shot('01-start-three-cards'); await assertTextFits();
  let rects = await evaluate(`cardRects.map(r=>({x:r.x,y:r.y,w:r.w,h:r.h}))`);
  assert.equal(rects.length, 3);
  for (const r of rects) {
    assert.ok(r.x >= 26 && r.x + r.w <= 1280 - 26, 'card horizontal panel overflow');
    assert.ok(r.y >= 96 && r.y + r.h <= 596, 'card vertical panel overflow');
  }
  await evaluate(`state='levelup';{
    const long='这是一段用于验证横屏三选一布局的超长描述，包含多个效果、数值、触发条件与补充说明，必须在卡片内部完整换行，不能横向压缩或超出边框。';
    cards=[0,1,2].map(i=>({kind:'support',sup:'brutal',id:'cyclone',name:i===0?'超长辅助涂鸦名称 Lv10 → 分叉纸飞机':'辅助词条 Lv'+(i+2)+' → 连笔蜡笔',
      desc:long,qualityDesc:long,core:i===0,acquire:true,tagColor:'#6c3483'}));
    layoutCards(3);cards.forEach(c=>c.detailLines=[long]);levelupPickAfter=0;
  }`);
  await shot('02-long-description'); await assertTextFits();
  rects = await evaluate(`cardRects.map(r=>({x:r.x,y:r.y,w:r.w,h:r.h}))`);
  for (const r of rects) assert.ok(r.y + r.h <= 596, 'long card vertical panel overflow');
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: '1', code: 'Digit1', windowsVirtualKeyCode: 49 });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: '1', code: 'Digit1', windowsVirtualKeyCode: 49 });
  await waitFor(() => evaluate(`state==='play'`), 'choose card');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'LEVELUP_LAYOUT_OK', checks: ['three-card-panel-bounds', 'rendered-text-width', 'long-description', 'real-selection'], consoleErrors: errors.length, screenshots: work }, null, 2));
  app.exit(0);
}
run().catch(error => { console.error(error && error.stack || error); console.error('Console errors:', errors); app.exit(1); });
