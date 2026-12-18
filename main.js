'use strict';
/* ============================================================
   《坏了！我穿进作业本了！》 M2 原型 v12
   关卡制：A-B（关卡-波数）· 10 种作业本底纹 · 每关一个 Boss
   升级=波数+1，每 10 波换一关，涂掉第 10 关 Boss 即胜利
   18 个落笔 × 12 种辅助（辅助按技能过滤有效组合）· 技能/辅助 1-5 级 · 装备系统
   破绽标记易伤 · 冰冻减速 · 回力镖往返 · 墨滴撞纸边反弹 · 刀阵/墨云/烙印/新星
   ============================================================ */

let W = 375, H = 667;
let ZOOM = 0.8;
let VIEW_W = W / ZOOM, VIEW_H = H / ZOOM;
function isDesktopLayout() {
  // 桌面网页与 Windows 成品使用 PC 横屏；手机浏览器和小游戏使用竖屏触控。
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth > 600 && !coarse;
}
// 地图 = 一本 16 开笔记本（184×260mm，高:宽 = 1.413），铺在写实木纹桌面上
const WORLD_W = 950, WORLD_H = 1342;
const WORLD_L = -WORLD_W / 2, WORLD_R = WORLD_W / 2, WORLD_T = -WORLD_H / 2, WORLD_B = WORLD_H / 2;
function clampW(v, m) { return Math.max(WORLD_L + m, Math.min(WORLD_R - m, v)); }
function clampH(v, m) { return Math.max(WORLD_T + m, Math.min(WORLD_B - m, v)); }
const INK = '#1a2b8f', ALLY = '#6b6b6b', PICKUP = '#7a9e01';
const DARK = '#101010', RED = '#c0392b', PURPLE = '#6c3483', WARN_YELLOW = '#f2c94c', DIVE_BLUE = '#286d9b';
const ENEMY_AIM = '#e56b3f'; // 狙击预警使用橘红色，与红色实际伤害区域区分
const ARC = '#4d9fff';
const FLASH = '#b9b9ae';
const PAPER = '#f5f1e6', LINE = '#c3d6ec', GRAY = '#9a9a9a';
const FONT = '"Comic Sans MS","Segoe Print","Yuanti SC",cursive';
/* 写实木纹桌面衬托纸面的手绘涂鸦。 */
const IMG = {};
if (typeof Image !== 'undefined') {
  const im = new Image(); im.src = 'assets/desk.jpg'; IMG.desk = im;
}
function imgReady(im) { return !!im && im.complete && im.naturalWidth > 0; }
const MAX_ACTIVES = 4, MAX_SUPPORTS = 4, MAX_LVL = 5;
function buildStage() { return Math.max(1, curStage || (typeof curSt === 'function' ? curSt() : 1)); }
function activeCap(stage = buildStage()) {
  if (window.CharacterRuntime) return CharacterRuntime.activeCap(stage);
  const rule = BATTLE_CONFIG.progression.slotProgression;
  return rule.activeStages.filter(unlockStage => unlockStage <= stage).length;
}
function supportCap(activeIndex = 0, stage = buildStage()) {
  if (window.CharacterRuntime) return CharacterRuntime.supportCap(activeIndex, stage);
  const rule = BATTLE_CONFIG.progression.slotProgression;
  const index = Math.max(0, Math.min(MAX_ACTIVES - 1, Math.floor(activeIndex) || 0));
  return rule.supportBase[index] + rule.supportUnlocks[index].filter(s => s <= stage).length;
}
function activeLevelCap() { return window.CharacterRuntime ? CharacterRuntime.levelCap() : MAX_LVL; }
// 浏览器统一读取 battle-config.js；兜底仅用于未加载配置脚本的旧无头测试
const BATTLE = typeof BATTLE_CONFIG !== 'undefined' ? BATTLE_CONFIG : {
  player: { radius: 12, hp: 100, baseDamageMul: 1.30, speed: 168, maxInk: 100, hitInvuln: 0.65 },
  progression: { earlyXpStages: 5, earlyXpMul: 1.15 },
  feedback: { squash: 0.22, knockback: 150, levelupDelay: 0.5 },
  melee: { total: 0.55, active: 0.2, triggerExtra: 32 },
  specialAttacks: {
    spider: { trigger: 140, windup: 0.38, active: 0.34, recover: 0.38, speed: 400, distance: 145 },
    crumple: { trigger: 250, windup: 0.65, active: 1.30, recover: 0.75, speed: 350, distance: 440, distanceScale: 2 },
    rage: { trigger: 120, windup: 0.50, range: 96, arc: 1.70, swipes: 3, active: 0.16, gap: 0.12, recover: 0.45 },
    plane: { trigger: 340, windup: 0.55, active: 0.58, recover: 0.55, speed: 520, distance: 300 },
    inkRing: { count: 5, speed: 82, radius: 9, life: 3.6, maxOrbs: 36 },
    inkLob: { flight: 0.55, radius: 44, poolDuration: 2.4, maxPools: 12 }
  },
  enemyAttack: { earlyMin: 2.5, earlyMax: 3, lateMin: 1.5, lateMax: 2, maxStage: 10,
    tokens: [{ stage: 1, normal: 4, heavy: 1 }, { stage: 4, normal: 5, heavy: 1 }, { stage: 7, normal: 6, heavy: 1 }, { stage: 13, normal: 7, heavy: 2 }] },
  spawning: { baseMelee: 10, perTier: 5, stagesPerTier: 3, rangedRatio: 0.4, spawnRateMul: 0.5, hordeSizeMul: 0.5, inkLobRangedShare: 0.2 },
  ink: {
    ownSpeed: 1.12, hostileSpeed: 0.58, enemyOwnSpeed: 1.12, enemyFriendlySpeed: 0.82,
    regenBase: 0.35, regenOwnBonus: 2.5,
    trailFreshCharge: 0.003, trailCoverCharge: 0.005, trailChargePerSecond: 6,
    captureCellDivisor: 180, captureSingleCap: 2, captureInkPerSecond: 2
  },
  dive: { ownCost: 12, otherCost: 36, speed: 1.55, offOwnSpeed: 0.2 },
  absorb: { duration: 0.35, ownDuration: 0.4, cooldown: 1.2, successCooldown: 0.5, radius: 65, ownRadius: 100, maxGain: 12, bulletInk: 3, meleeInk: 8, charge: 20, hitStop: 0.3, slowScale: 0.15, meleeRadius: 120, meleeDamage: 27.5 },
  surge: { radius: 168, chargeTime: 1.2, minScale: 0.6, maxScale: 1.2, damage: 55, visual: 0.35 },
  skills: { closeRadius: 125, colaRadius: 150, vortexCap: 6, vortexPerCast: 2, vortexDuration: 5, projectileSize: 1.2, ballistaBulletSpeed: 620 },
  traits: { inkArmorReduction: 0.2, inkDamageMul: 1.2, parryChargeMul: 1.5, absorbInkMul: 1.5, surgeRetain: 20 }
};
const SQUASH_T = BATTLE.feedback.squash, KNOCK_V = BATTLE.feedback.knockback;

const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d');
// 攻击绘制分组只负责组织层级，不改变各技能原有的颜色、宽度或透明度。
function drawPlayerAttackEffects(draw) { draw(); }
let viewScale = 1, renderQuality = 0;
const perfStats = { frameMs: 16.7, dpr: 1, cacheHits: 0, quality: 0 };
function renderDprCap() {
  const mobile = window.innerWidth <= 600 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  return (mobile ? [1.5, 1.25, 1] : [2, 1.5, 1])[renderQuality];
}
function resize() {
  const desktop = isDesktopLayout();
  W = desktop ? 1280 : 375; H = desktop ? 720 : 667;
  ZOOM = desktop ? 1.3 : 0.8;
  VIEW_W = W / ZOOM; VIEW_H = H / ZOOM;
  const dpr = Math.min(window.devicePixelRatio || 1, renderDprCap());
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  viewScale = s * dpr; perfStats.dpr = dpr;
  canvas.width = Math.round(W * viewScale);
  canvas.height = Math.round(H * viewScale);
  canvas.style.width = (W * s) + 'px';
  canvas.style.height = (H * s) + 'px';
}
function setRenderQuality(level) {
  const next = Math.max(0, Math.min(2, level));
  if (next === renderQuality) return;
  renderQuality = next; perfStats.quality = next; resize();
}
window.addEventListener('resize', resize);
resize();

/* ---------- 手抖涂鸦渲染器 ---------- */
let _seed = 1, boilT = 0;
function srand() { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; }
function setSeed(n) { _seed = ((n * 2654435761) ^ (boilT * 40503)) >>> 0; _seed %= 2147483646; if (_seed <= 0) _seed = 12345; }

function jline(x1, y1, x2, y2, color, lw) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const seg = Math.max(2, Math.min(14, Math.floor(len / 9)));
  ctx.strokeStyle = color; ctx.lineWidth = lw || 2; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    let x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
    if (i > 0 && i < seg) { x += (srand() - 0.5) * 2.6; y += (srand() - 0.5) * 2.6; }
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
}
function jcircle(x, y, r, color, lw) {
  const seg = Math.max(8, Math.min(24, Math.floor(r * 1.2)));
  ctx.strokeStyle = color; ctx.lineWidth = lw || 2; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, rr = r + (srand() - 0.5) * 2.4;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.stroke();
}
function jrect(x, y, w, h, color, lw) {
  jline(x, y, x + w, y, color, lw); jline(x + w, y, x + w, y + h, color, lw);
  jline(x + w, y + h, x, y + h, color, lw); jline(x, y + h, x, y, color, lw);
}
// 冰系统一符号：六向手绘冰晶 + 分叉 + 浅蓝高光，不再只靠换颜色区分。
function drawIceCrystal(x, y, r, angle = 0, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const oldAlpha = ctx.globalAlpha;
  ctx.globalAlpha = oldAlpha * alpha;
  for (let i = 0; i < 6; i++) {
    const a = angle + i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
    const ex = x + c * r, ey = y + s * r;
    jline(x, y, ex, ey, ICE_DARK, Math.max(1.2, r * 0.11));
    jline(x + c * r * 0.18, y + s * r * 0.18, ex, ey, ICE_LIGHT, Math.max(0.8, r * 0.055));
    for (const side of [-1, 1]) {
      const ba = a + Math.PI + side * Math.PI / 4;
      jline(x + c * r * 0.62, y + s * r * 0.62,
        x + c * r * 0.62 + Math.cos(ba) * r * 0.3,
        y + s * r * 0.62 + Math.sin(ba) * r * 0.3, ATTR_COLOR.ice, Math.max(1, r * 0.07));
    }
  }
  jcircle(x, y, Math.max(2, r * 0.2), ICE_LIGHT, Math.max(1, r * 0.07));
  ctx.globalAlpha = oldAlpha;
}
// 冰锥使用两端收尖的手绘梭形，不再用规则三角和冰晶尾迹。
function drawIceSpindle(x, y, angle, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.lineJoin = 'round';
  ctx.beginPath();
  let first = true;
  for (const side of [-1, 1]) for (let i = 0; i <= 8; i++) {
    const t = side === -1 ? i / 8 : 1 - i / 8;
    let px = -13 + 28 * t, py = side * Math.sin(t * Math.PI) * 5.4;
    if (i > 0 && i < 8) { px += (srand() - 0.5) * 0.7; py += (srand() - 0.5) * 0.7; }
    if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.38; ctx.fillStyle = ICE_LIGHT; ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = ICE_DARK; ctx.lineWidth = 2.2; ctx.stroke();
  jline(-8, 0, 10, 0, color || ATTR_COLOR.ice, 1.2);
  jline(-5, -2.1, 4, -2.5, ICE_LIGHT, 1.1);
  jline(-19, 0, -14, 0, color || ATTR_COLOR.ice, 1.4);
  ctx.restore();
}
function scribbleFill(x, y, w, h, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 1.3; ctx.beginPath();
  for (let yy = y + 2; yy < y + h - 1; yy += 3.2) {
    ctx.moveTo(x + 1, yy);
    ctx.lineTo(x + w - 1, yy + (srand() - 0.5) * 2);
  }
  ctx.stroke();
}
function drawStick(x, y, size, walk, color) {
  jcircle(x, y - size * 0.62, size * 0.28, color, 2);
  const neckY = y - size * 0.34, hipY = y + size * 0.1;
  jline(x, neckY, x, hipY, color, 2);
  const sw = Math.sin(walk) * size * 0.28;
  jline(x, hipY, x - sw, y + size * 0.5, color, 2);
  jline(x, hipY, x + sw, y + size * 0.5, color, 2);
  jline(x, neckY + size * 0.15, x - size * 0.3 + sw * 0.5, neckY + size * 0.42, color, 2);
  jline(x, neckY + size * 0.15, x + size * 0.3 - sw * 0.5, neckY + size * 0.42, color, 2);
}

/* ---------- Build 定义 ---------- */
const SKILL_DEFS = {
  cyclone:  { name: '连笔蜡笔',   desc: '在怪物身上画短直线；同线多怪叠2层，满3层刮蜡' },
  volcanic: { name: '火山压痕',   desc: '重击纸面，裂缝朝最近的怪物连续喷发' },
  tornado:  { name: '分叉纸飞机', desc: '纸飞机命中后向四周分裂' },
  chainclip:{ name: '链条回形针', desc: '连锁弹跳；无新目标时以 45% 伤害续击原目标' },
  arc:      { name: '电弧荧光笔', desc: '闪电在敌群间自动连锁' },
  spark:    { name: '慢速墨滴',   desc: '前两颗瞄准敌人；反弹后增伤 50% 并弱追踪' },
  ballista: { name: '图钉炮台',   desc: '自动射击；集火同一目标时逐发加速' },
  boomerang:{ name: '回力橡皮擦', desc: '返程伤害 +35%；接回后返还本落笔 35% 当前冷却' },
  vortex:   { name: '涂改带撕页', desc: '封住怪物所在区域，短暂延迟后整片撕起' },
  candle:   { name: '蜡烛头',     desc: '持续灼烧周围敌人，单圈伤害提升' },
  icespear: { name: '冰锥图钉',   desc: '自动射向最近敌人；对减速目标伤害 +25%' },
  inkrain:  { name: '毒墨雨',     desc: '召唤数片毒墨云，持续淋伤下方敌人' },
  ruler:    { name: '裂地直尺',   desc: '直尺劈落，地刺成排刺出并余震' },
  chalk:    { name: '流星粉笔头', desc: '0.45 秒快速落下，末段修正落点并砸出大坑' },
  pinburst: { name: '蜂群大头钉', desc: '扇形射出一把大头钉，钉尖爆裂' },
  brand:    { name: '橡皮筋烙印', desc: '持续电击并连锁；每跳伤害 +8%，最多 +40%' },
  cola:     { name: '冰可乐新星', desc: '冻慢周围敌人；命中已减速目标追加碎冰' }
};
const SKILL_EVOLUTIONS = {
  cyclone:  { 3: '质变：追加一条 60% 伤害的短直涂抹', 5: '觉醒：三重短直涂抹，释放频率提升 28%' },
  volcanic: { 3: '质变：裂缝向左右分支', 5: '觉醒：延长火山带，末端大范围喷发' },
  tornado:  { 3: '质变：纸飞机额外分裂一代', 5: '觉醒：大飞机编队，连续分裂' },
  arc:      { 3: '质变：主电弧额外分叉', 5: '觉醒：连锁落点留下持续雷网' },
  chainclip:{ 3: '质变：新目标积蓄电荷，回跳消耗电荷且不耗连锁', 5: '觉醒：命中三个不同目标后首末闭链爆发' },
  ballista: { 3: '质变：集火三层后图钉穿透 +1', 5: '觉醒：目标死亡保留集火并补射两枚图钉' },
  inkrain:  { 3: '质变：重叠毒云合并，扩大范围并叠加每跳伤害', 5: '觉醒：毒云消失后留下持续毒潭' },
  cola:     { 3: '质变：新星后留下减速冰面', 5: '觉醒：冻结怪群并引发连环碎冰' }
};
function activeUpgradeDesc(id, lvl) {
  let desc = (SKILL_EVOLUTIONS[id] && SKILL_EVOLUTIONS[id][lvl]) || '伤害 +15%，释放频率提升 4%';
  if ((SKILL_TAGS[id] || []).includes('proj') && (lvl === 2 || lvl === 4)) desc += '，弹数 +1';
  if (id === 'candle' || id === 'cola') desc += '，范围 +8%';
  return desc;
}
/* 技能标签：proj=子弹 area=范围 strike=打击（辅助按标签过滤，双标签可吃两系） */
const SKILL_TAGS = {
  cyclone: ['strike', 'area'], volcanic: ['area', 'strike'], tornado: ['proj'], chainclip: ['proj'],
  arc: ['area'], spark: ['proj'], ballista: ['proj'], boomerang: ['proj'],
  vortex: ['strike', 'area'], candle: ['area'], icespear: ['proj'], inkrain: ['area'],
  ruler: ['area', 'strike'], chalk: ['area'], pinburst: ['proj'],
  brand: ['area'], cola: ['area']
};
/* 技能属性：物理=打击/武器，火=爆炸/持续区域，冰=控制/贯穿/回旋，雷=连锁/分裂/追踪/印记 */
const SKILL_ATTR = {
  cyclone: 'phys', ballista: 'phys', vortex: 'phys', ruler: 'phys',
  volcanic: 'fire', candle: 'fire', chalk: 'fire', inkrain: 'fire', pinburst: 'fire',
  tornado: 'thunder', spark: 'ice', boomerang: 'ice', icespear: 'ice', cola: 'ice',
  chainclip: 'thunder', arc: 'thunder', brand: 'thunder'
};
const ATTR_COLOR = { phys: '#554361', fire: '#D99A36', ice: '#3f9fca', thunder: '#5b5bd6' };
const PHYS_TRAIL = '#4a3958';
const ICE_LIGHT = '#c9f2ff', ICE_DARK = '#286d9b';
const ATTR_NAME = { phys: '物理', fire: '火', ice: '冰', thunder: '雷' };
const TAG_NAME = { proj: '子弹', area: '范围', strike: '打击' };
function skillTagText(id) { return (SKILL_TAGS[id] || []).map(t => TAG_NAME[t] || t).join(' / ') || '无标签'; }
function supportTagText(id) { const tag = SUPPORTS[id] && SUPPORTS[id].tag; return tag === 'all' ? '通用' : (TAG_NAME[tag] || tag || '通用'); }
const CARD_TYPE_NAMES = { newActive: '新落笔', newSupport: '新辅助', upgrade: '升级', general: '通用', heal: '恢复' };
const CARD_TYPE_COLORS = { newActive: INK, newSupport: PURPLE, upgrade: '#d77b24', general: ALLY, heal: '#2f9e68' };
function cardTypeKind(c) {
  if (!c) return '';
  if (c.kind === 'start' || c.kind === 'active') return 'newActive';
  if (c.kind === 'support') return 'newSupport';
  if (c.kind === 'active+' || c.kind === 'support+' || c.kind === 'opaffix' || (c.kind === 'passive' && c.tag === '[形态]')) return 'upgrade';
  if (c.kind === 'passive') return 'general';
  if (c.kind === 'heal') return 'heal';
  return '';
}
function cardTypeLabel(c) {
  const kind = cardTypeKind(c);
  if (!kind) return '';
  if (kind === 'general' && STAT_AFFIX_IDS.has(c.id)) return '属性';
  return (c.core ? '核心 · ' : '') + CARD_TYPE_NAMES[kind];
}
function cardTypeColor(c) {
  return CARD_TYPE_COLORS[cardTypeKind(c)] || (c && c.tagColor) || INK;
}
function cardRoleLabel(c) {
  if (!c) return '';
  if (c.kind === 'start' || c.kind === 'active' || c.kind === 'active+') return '落笔 · ' + skillTagText(c.id || c.skill);
  if (c.kind === 'support' || c.kind === 'support+') return '辅助 · ' + supportTagText(c.sup);
  if (c.kind === 'passive') return STAT_AFFIX_IDS.has(c.id) ? '通用 · 即时生效'
    : (c.tag === '[形态]' ? '形态 · 专属' : (c.tag === '[护盾]' ? '被动 · 护盾' : '被动 · 通用'));
  if (c.kind === 'opaffix') return String(c.tag || '操作').replace(/[\[\]]/g, '') + ' · 通用';
  if (c.kind === 'heal') return '恢复 · 生命';
  return '';
}
function drawTagChip(value, x, y, color = INK, size = 10, maxWidth = 999) {
  const text = String(value || ''); if (!text) return null;
  ctx.font = size + 'px ' + FONT;
  const padX = 3, padY = 2;
  const h = size + padY * 2, w = Math.min(maxWidth, ctx.measureText(text).width + padX * 2);
  ctx.save(); ctx.globalAlpha = 0.1; ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.48; jrect(x, y, w, h, color, 1); ctx.restore();
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(text, x + padX, y + size + padY, w - padX * 2);
  return { x, y, w, h };
}
function drawCardTypeBadge(c, r, size = 13) {
  const text = String(c && c.typeLabel || ''); if (!text) return null;
  const color = c.qualityColor || c.tagColor || INK, h = size + 8;
  ctx.save(); ctx.font = 'bold ' + size + 'px ' + FONT;
  const w = Math.min(r.w - 24, ctx.measureText(text).width + 22);
  const x = r.x + (r.w - w) / 2, y = r.y - h / 2;
  ctx.fillStyle = 'rgba(255,250,238,0.99)'; ctx.fillRect(x, y, w, h);
  jrect(x, y, w, h, color, 1.5);
  ctx.fillStyle = color; ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h / 2 + size * 0.35, w - 12);
  ctx.restore();
  return { x, y, w, h };
}
function attrOf(aid) { return ATTR_COLOR[SKILL_ATTR[aid]] || INK; }
function trailColorOf(aid) { return SKILL_ATTR[aid] === 'phys' ? PHYS_TRAIL : attrOf(aid); }

const SUPPORTS = {
  // tag: all=全部 / proj=子弹 / area=范围 / strike=打击；skills=额外白名单（可选）
  brutal:  { name: '用力描粗', tag: 'all' },
  swift:   { name: '连笔速写', tag: 'all' },
  unleash: { name: '蓄力重描', tag: 'all' },
  focus:   { name: '破绽标记', tag: 'all' },
  dot:     { name: '洇墨',     tag: 'all' },
  // 子弹·数值
  sharpen: { name: '削尖笔尖', tag: 'proj' },
  projspd: { name: '快干墨',   tag: 'proj' },
  heavynib:{ name: '重墨弹头', tag: 'proj' },
  longshot:{ name: '长距墨水', tag: 'proj' },
  fatpipe: { name: '粗管笔',   tag: 'proj' },
  // 子弹·表现
  multi:   { name: '多重描线', tag: 'proj' },
  pierce:  { name: '穿透描边', tag: 'proj' },
  chain:   { name: '连环引线', tag: 'proj' },
  homing:  { name: '追踪笔迹', tag: 'proj' },
  blast:   { name: '爆裂笔尖', tag: 'proj' },
  // 范围（10 个：5 数值 + 5 表现）
  wide:    { name: '浓墨重彩', tag: 'area' },
  saturate:{ name: '重色涂满', tag: 'area' },
  soak:    { name: '纸面浸透', tag: 'area' },
  sheath:  { name: '收笔回锋', tag: 'area' },
  pressboss:{ name: '压纸重涂', tag: 'area' },
  core:    { name: '圆心浓墨', tag: 'area', skills: ['volcanic', 'ruler', 'candle', 'inkrain', 'chalk', 'cola', 'cyclone'] },
  retick:  { name: '反复涂抹', tag: 'area', skills: ['candle', 'inkrain', 'brand'] },
  linger:  { name: '余墨',     tag: 'area', skills: ['inkrain', 'brand'] },
  reburst: { name: '二次晕染', tag: 'area', skills: ['volcanic', 'ruler', 'chalk', 'inkrain', 'cola', 'brand'] },
  stain:   { name: '墨渍残留', tag: 'area' },
  // 打击·数值
  heavyweight:{ name: '落笔千钧', tag: 'strike' },
  firstblood:{ name: '重描落笔', tag: 'strike' },
  combo:   { name: '连笔渐重', tag: 'strike' },
  scrit:   { name: '寸劲',     tag: 'strike' },
  counter: { name: '反震纸背', tag: 'strike' },
  // 打击·表现
  rapid:   { name: '疾笔',     tag: 'strike' },
  sweep:   { name: '大开大合', tag: 'strike', skills: ['cyclone', 'vortex', 'volcanic', 'ruler'] },
  followup:{ name: '追加一笔', tag: 'strike' },
  leech:   { name: '回锋',     tag: 'strike' },
  shock:   { name: '震荡纸面', tag: 'strike' },
  dur:     { name: '持久墨水', tag: 'strike', skills: ['vortex'] },
  // 连携：由操作、暴击或击杀额外施放所镶嵌的落笔
  onabsorb:{ name: '吸墨连携', tag: 'all' },
  ondive:  { name: '潜墨连携', tag: 'all' },
  onsurge: { name: '墨潮连携', tag: 'all' },
  oncrit:  { name: '暴击连携', tag: 'all' },
  onkill:  { name: '收割连携', tag: 'all' }
};
function supportUsable(sid, aid) {
  const sp = SUPPORTS[sid];
  if (!sp) return false;
  if (sp.skills && !sp.skills.includes(aid)) return false;
  return sp.tag === 'all' || (SKILL_TAGS[aid] || []).includes(sp.tag);
}
function supDesc(id, l) {           // 辅助在 l 级时的效果描述
  switch (id) {
    case 'brutal':  return '伤害 +' + 25 * l + '%，释放频率降低 ' + 8 * l + '%';
    case 'swift':   return '释放频率提升 ' + 13 * l + '%';
    case 'unleash': return '每第 3 次施放效果 x' + (1 + l);
    case 'focus':   return '命中使怪物受伤加深 +' + 15 * l + '%，持续 2 秒';
    case 'dot':     return '命中附加 ' + 18 * l + '%/秒 洇墨伤害，持续 3 秒';
    case 'sharpen': return '子弹伤害 +' + 20 * l + '%';
    case 'projspd': return '投射物速度 +' + 30 * l + '%，伤害 +' + 10 * l + '%';
    case 'heavynib':return '子弹暴击率 +' + 10 * l + '%';
    case 'longshot':return '射程/存活时间 +' + 30 * l + '%';
    case 'fatpipe': return '子弹命中半径 +' + 25 * l + '%';
    case 'multi':   return '弹道/数量 +' + l + '，伤害 -' + 8 * l + '%';
    case 'pierce':  return '穿透 +' + l + '，伤害 -' + 5 * l + '%';
    case 'chain':   return '连锁/分裂/弹射 +' + l;
    case 'homing':  return '子弹追踪敌人，转向速度 +' + l + ' 档';
    case 'blast':   return '命中爆出墨花，溅射 ' + 30 * l + '% 伤害';
    case 'wide':    return '范围/半径 +' + 22 * l + '%';
    case 'saturate':return '范围伤害 +' + 20 * l + '%';
    case 'soak':    return '范围内怪物受伤加深 +' + 8 * l + '%';
    case 'sheath':  return '范围落笔释放频率提升 ' + 10 * l + '%';
    case 'pressboss':return '范围落笔对 Boss 伤害 +' + 15 * l + '%';
    case 'core':    return '区域中心一半半径内伤害 +' + 30 * l + '%';
    case 'retick':  return '范围伤害频率提升 ' + 18 * l + '%';
    case 'linger':  return '范围持续时间 +' + 35 * l + '%';
    case 'reburst': return '范围结束后原地再爆发 ' + (50 + 25 * l) + '% 伤害';
    case 'stain':   return '怪物离开范围仍受余伤，持续 ' + (1 + 0.5 * l) + ' 秒';
    case 'heavyweight':return '打击伤害 +' + 22 * l + '%';
    case 'firstblood':return '对满血怪物伤害 +' + 40 * l + '%';
    case 'combo':   return '连续命中同一目标伤害递增 +' + 6 * l + '%，最多 5 层，2 秒未命中清零';
    case 'scrit':   return '打击暴击率 +' + 10 * l + '%';
    case 'counter': return '受击后 2 秒内打击伤害 +' + 30 * l + '%';
    case 'rapid':   return '打击落笔释放频率提升 ' + 15 * l + '%';
    case 'sweep':   return '打击范围 +' + 20 * l + '%';
    case 'followup':return '命中 0.4 秒后追加 ' + 40 * l + '% 伤害';
    case 'leech':   return '打击命中回复 ' + (0.3 * l).toFixed(1) + '% 最大生命，每秒最多 3 次';
    case 'shock':   return '小怪击退 +' + 50 * l + '%，并僵直 ' + (0.2 * l).toFixed(1) + ' 秒（Boss 免疫僵直）';
    case 'dur':     return '持续/召唤时间 +' + 40 * l + '%';
    case 'onabsorb':return '吸墨时额外施放本落笔，触发伤害为 ' + (100 + 15 * (l - 1)) + '%';
    case 'ondive':  return '进入潜墨时额外施放本落笔，触发伤害为 ' + (100 + 15 * (l - 1)) + '%';
    case 'onsurge': return '释放墨潮时额外施放本落笔，触发伤害为 ' + (100 + 15 * (l - 1)) + '%';
    case 'oncrit':  return '暴击时额外施放本落笔，触发间隔 ' + (1 - 0.1 * (l - 1)).toFixed(1) + ' 秒';
    case 'onkill':  return '怪物死亡时额外施放本落笔，触发间隔 ' + (1 - 0.1 * (l - 1)).toFixed(1) + ' 秒';
  }
  return '';
}
// 通用属性词条：四档使用清晰整数；同名按加法累计，品质只影响本次获取。
const STAT_AFFIX_VALUES = Object.freeze({
  dmg: [10, 14, 18, 23], haste: [6, 8, 11, 14], spd: [6, 8, 11, 14],
  hpup: [20, 27, 35, 46], magnet: [15, 20, 26, 35], crit: [10, 14, 18, 23],
  absorbdmg: [20, 27, 35, 46], surgedmg: [15, 20, 26, 35],
  inkmax: [15, 20, 26, 35], range: [6, 8, 11, 14]
});
const STAT_AFFIX_IDS = new Set(Object.keys(STAT_AFFIX_VALUES));
const PASSIVES = [
  { id: 'dmg', name: '笔力', desc: '全部伤害 +10%', fx: () => player.dmgMul *= 1.1 },
  { id: 'haste', name: '速写', desc: '全部落笔释放频率 +6%，墨潮蓄力速度 +6%', fx: () => player.cdMul /= 1.06 },
  { id: 'spd', name: '碎步', desc: '移动速度 +6%', fx: () => player.speed *= 1.06 },
  { id: 'hpup', name: '厚纸', desc: '最大生命 +20 并回复 20', fx: () => { player.bonusHp += 20; player.maxhp += 20; player.hp = Math.min(player.maxhp, player.hp + 20); } },
  { id: 'magnet', name: '灵感', desc: '普通怪物击杀经验 +15%', fx: () => player.xpMul *= 1.15 },
  { id: 'crit', name: '重墨', desc: '暴击率 +10%', fx: () => player.crit += 0.1 },
  { id: 'absorbdmg', name: '吸墨强化', desc: '吸墨／弹反伤害 +20%', fx: () => player.absorbDmgMul *= 1.2 },
  { id: 'surgedmg', name: '墨潮强化', desc: '墨潮伤害 +15%', fx: () => player.surgeDmgMul *= 1.15 },
  { id: 'inkmax', name: '大墨囊', desc: '墨水上限 +15 并回复 15', fx: () => { player.bonusInk += 15; player.maxInk += 15; player.ink = Math.min(player.maxInk, player.ink + 15); } },
  { id: 'range', name: '粗笔芯', desc: '全部落笔与吸墨范围 +6%', fx: () => player.radMul *= 1.06 },
  { id: 'inkmaster', name: '泼墨', desc: '全部落笔与弹反范围 +15%；弹反后 2 秒内下一落笔伤害 +15%', once: true, fx: () => { player.taken.inkmaster = true; player.radMul *= 1.15; } },
  { id: 'fountain', name: '笔芯连供', desc: '全部落笔释放频率提升 12%，墨潮蓄力时间 -12%，但全部伤害 -8%', once: true, fx: () => { player.taken.fountain = true; player.cdMul *= 0.88; player.dmgMul *= 0.92; } },
  { id: 'inkarmor', name: '墨层护膜', desc: '站在己方墨迹上，受到伤害 -20%', once: true, fx: () => player.taken.inkarmor = true },
  { id: 'inkpower', name: '领地笔意', desc: '站在己方墨迹上，全部伤害 +20%', once: true, fx: () => player.taken.inkpower = true }
];
const OPERATION_AFFIX_LIST = typeof OPERATION_AFFIXES !== 'undefined' ? OPERATION_AFFIXES : [];
function hasAffix(skill, id) { return !!(player && ((player.affixes && player.affixes[skill] && player.affixes[skill][id]) || (player.taken && player.taken[id]))); }

/* ---------- 装备与品质 ---------- */
const SLOTS = ['head', 'body', 'hands', 'feet', 'acc'];
const SLOT_NAME = { head: '头部', body: '上身', hands: '手部', feet: '脚部', acc: '饰品' };
const RARITY_LIST = typeof RARITIES !== 'undefined' ? RARITIES : [
  { id: 'common', name: '普通', color: '#858585', weight: 64, mul: 1 },
  { id: 'rare', name: '稀有', color: '#3578c7', weight: 25, mul: 1.35 },
  { id: 'legendary', name: '传说', color: '#8b52b5', weight: 8, mul: 1.75 },
  { id: 'epic', name: '史诗', color: '#d77b24', weight: 3, mul: 2.3 }
];
const ITEM_DEFS = typeof EQUIPMENT_ITEM_DEFS !== 'undefined' ? EQUIPMENT_ITEM_DEFS : {
  crown: { slot: 'head', name: '涂鸦王冠', atk: 8, hp: 30, fx: '升级时四选一' },
  cap4: { slot: 'head', name: '四色笔帽', atk: 6, hp: 0, fx: '每个落笔使伤害 +8%' },
  cloak: { slot: 'body', name: '勇者披风', atk: 0, hp: 50, fx: '生命低于 30% 时伤害 +40%' },
  stapler: { slot: 'body', name: '订书机甲', atk: 0, hp: 70, fx: '受击无敌时间 +0.2 秒' },
  glove: { slot: 'hands', name: '红笔指套', atk: 5, hp: 0, fx: '暴击率 +15%，暴击伤害 x2.5' },
  compass: { slot: 'hands', name: '圆规护腕', atk: 5, hp: 0, fx: '每条辅助使对应落笔范围 +5%' },
  shoes: { slot: 'feet', name: '弹簧拖鞋', atk: 0, hp: 20, fx: '移速 +12%，受击后移速再 +30%' },
  tape: { slot: 'feet', name: '修正带鞋', atk: 0, hp: 25, fx: '每 30 秒最多抵挡一次致命伤害' },
  pendant: { slot: 'acc', name: '墨胆吊坠', atk: 4, hp: 20, fx: '墨水上限 +25，基础回墨 +0.5/秒' },
  bookmark: { slot: 'acc', name: '灵感书签', atk: 3, hp: 15, fx: '每 3 次升级，随机提升 1 个未满级已装备辅助' }
};
const ITEM_KEYS = typeof EQUIPMENT_ITEM_KEYS !== 'undefined' ? EQUIPMENT_ITEM_KEYS : Object.keys(ITEM_DEFS);
function equipped(key) { return SLOTS.map(s => player.equip[s]).find(eq => eq && eq.key === key) || null; }
function rarityIndex(eq) { return Math.max(0, Math.min(RARITY_LIST.length - 1, eq && eq.rarity || 0)); }
function equipmentRule() {
  return BATTLE.equipment || { pickupRadius: 40, maxLevel: 10, levelBaseStep: 0.1, rarityXp: [1, 2, 3, 5], duplicateXp: 1, replaceInputLock: 0.5 };
}
function createEquipmentGrowth() {
  const growth = {};
  for (const slot of SLOTS) growth[slot] = { level: 0, xp: 0 };
  return growth;
}
function equipmentTrack(slot, growth) {
  const source = growth || (player && player.equipGrowth);
  return source && source[slot] || { level: 0, xp: 0 };
}
function equipmentLevel(slot, growth) {
  return Math.max(0, Math.min(equipmentRule().maxLevel, Math.floor(Number(equipmentTrack(slot, growth).level) || 0)));
}
function equipmentXpNeed(level) { return 2 + Math.max(0, Math.min(equipmentRule().maxLevel, level)); }
function equipmentLevelText(eq, growth) {
  const def = eq && ITEM_DEFS[eq.key];
  return 'Lv.' + (def ? equipmentLevel(def.slot, growth) : 0);
}
function equipmentProgressText(eq, growth) {
  const def = eq && ITEM_DEFS[eq.key];
  if (!def) return '';
  const level = equipmentLevel(def.slot, growth), track = equipmentTrack(def.slot, growth);
  return 'Lv.' + level + (level >= equipmentRule().maxLevel ? ' · MAX' : ' · ' + (track.xp || 0) + '/' + equipmentXpNeed(level));
}
function equipmentBaseStats(eq, growth) {
  const def = eq && ITEM_DEFS[eq.key];
  if (!def) return { atk: 0, hp: 0 };
  const mul = RARITY_LIST[rarityIndex(eq)].mul * (1 + equipmentLevel(def.slot, growth) * equipmentRule().levelBaseStep);
  return { atk: Math.round(def.atk * mul), hp: Math.round(def.hp * mul) };
}
function grantEquipmentExperience(growth, slot, amount) {
  if (!growth || !SLOTS.includes(slot)) return { levels: 0, overflow: 0, level: 0, xp: 0 };
  const track = growth[slot] || (growth[slot] = { level: 0, xp: 0 });
  let level = equipmentLevel(slot, growth), xp = Math.max(0, Math.floor(Number(track.xp) || 0)) + Math.max(0, Math.floor(Number(amount) || 0));
  let levels = 0;
  while (level < equipmentRule().maxLevel && xp >= equipmentXpNeed(level)) {
    xp -= equipmentXpNeed(level); level++; levels++;
  }
  const overflow = level >= equipmentRule().maxLevel ? xp : 0;
  track.level = level; track.xp = level >= equipmentRule().maxLevel ? 0 : xp;
  return { levels, overflow, level, xp: track.xp };
}
function itemValues(key, rarity = 0, roll = 100) {
  const def = ITEM_DEFS[key], out = {};
  if (def && def.v) for (const k in def.v) {
    const value = def.v[k][rarity];
    out[k] = def.bossSet ? value * Math.max(50, Math.min(100, Number(roll) || 100)) / 100 : value;
  }
  return out;
}
function itemV(key, prop, legacy = 0) {
  const eq = equipped(key); if (!eq) return 0;
  const def = ITEM_DEFS[key];
  return def.v && def.v[prop] ? itemValues(key, rarityIndex(eq), eq.roll)[prop] : legacy;
}
function itemDescription(key, rarity = 0, roll = 100) {
  const def = ITEM_DEFS[key];
  return def.text ? def.text(itemValues(key, rarity, roll)) : (def.fx || '');
}
function rollRarity() {
  let roll = Math.random() * RARITY_LIST.reduce((s, r) => s + r.weight, 0);
  for (let i = 0; i < RARITY_LIST.length; i++) { roll -= RARITY_LIST[i].weight; if (roll < 0) return i; }
  return 0;
}
function equipmentDropRarity() {
  const tiers = equipmentRule().rarityByStage || [{ minStage: 1, weights: [72, 28, 0, 0] }], stage = player ? curSt() : 1;
  let weights = tiers[0].weights;
  for (const tier of tiers) if (stage >= tier.minStage) weights = tier.weights;
  let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < weights.length; i++) { roll -= weights[i]; if (roll < 0) return i; }
  return 0;
}
function makeEquipmentDrop(x, y) {
  // 普通随机池始终排除 Boss 套装；品质随当前页数提升，Boss 专属奖励仍由套装系统接管。
  const pool = ITEM_KEYS.filter(key => !ITEM_DEFS[key].bossSet);
  const rarity = equipmentDropRarity();
  return { x, y, item: pool[Math.floor(Math.random() * pool.length)], rarity, bob: Math.random() * 6 };
}

/* ---------- 游戏状态 ---------- */
let state, gameTime, kills, camX, camY, shakeT, cycAng, crumpleT, hitStopT, levelupDelayT, finalRewardsPending;
let levelupPickAfter = 0;   // 三选一出现后的 0.5 秒输入锁，避免升级瞬间误触
const skipOptionRect = { x: 137, y: 552, w: 100, h: 38 };
let equipmentPickAfter = 0; // 装备替换弹窗同样使用独立的真实时间输入锁
let player, enemies, bullets, ebullets, drops, floats, lightnings, erupts, minions, totems, sparks, toasts, cards, cardRects, cardDetailRects, hazards, blades, clouds, brands, novas, followups, fields, erases;
let spawnAcc, nextId, bossStageSpawned, curStage, nextHordeT, hordeIndex, killChain, killChainT, enemyTrailT;
let gestureDraw, pendingGesture, redrawOutlines, gestureNoticeT, drawMode, drawModeT;
let inkSurgePainting;
const HOSTILE_INK = '#9a8872'; // 浅暖灰褐，与灰深紫物理技能保持明度和色相差
/* ---------- 固定墨迹场：网格既负责显示也负责判定，不保存历史墨团对象 ---------- */
const INK_CELL = 2, INK_GW = Math.ceil(WORLD_W / INK_CELL), INK_GH = Math.ceil(WORLD_H / INK_CELL);
const INK_COUNT = INK_GW * INK_GH;
const inkOwner = new Uint8Array(INK_COUNT);       // 0 空白 / 1 己方 / 2 敌方
const inkAmount = new Uint8Array(INK_COUNT);      // 仅表示是否存在：0 无 / 1 有，不再积累浓度
const inkPulse = new Uint8Array(INK_COUNT);       // 仅技能墨团产生伤害，移动与弹道路径不脉冲
// 限时灰墨用写入序号识别归属，到期时不会擦掉之后覆盖上去的新墨迹。
const inkStamp = new Uint32Array(INK_COUNT);
let inkWriteSerial = 0, temporaryInkPatches = [];
let inkPaintedCount = 0, inkFriendlyColor = INK, inkFriendlyRgb = [26, 43, 143];
const inkHostileRgb = [154, 136, 114];
function makeInkLayer() {
  if (typeof document.createElement !== 'function') return { canvas: null, ctx: null, image: null, dirty: false };
  const layer = document.createElement('canvas'); layer.width = INK_GW; layer.height = INK_GH;
  const c = layer.getContext('2d');
  return { canvas: layer, ctx: c, image: c ? c.createImageData(INK_GW, INK_GH) : null, dirty: false };
}
const friendlyInkLayer = makeInkLayer(), hostileInkLayer = makeInkLayer();
function inkRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : [26, 43, 143];
}
function putInkRegion(layer, x0, y0, x1, y1) {
  if (!layer.ctx || !layer.image) return;
  // 只累计脏矩形，实际提交合并到渲染前；网格和 ImageData 仍在涂写时即时更新。
  const left = Math.max(0, Math.floor(Math.min(x0, x1)));
  const top = Math.max(0, Math.floor(Math.min(y0, y1)));
  const right = Math.min(INK_GW - 1, Math.ceil(Math.max(x0, x1)));
  const bottom = Math.min(INK_GH - 1, Math.ceil(Math.max(y0, y1)));
  if (![left, top, right, bottom].every(Number.isFinite) || right < left || bottom < top) return;
  if (layer.dirty) {
    layer.dirtyLeft = Math.min(layer.dirtyLeft, left); layer.dirtyTop = Math.min(layer.dirtyTop, top);
    layer.dirtyRight = Math.max(layer.dirtyRight, right); layer.dirtyBottom = Math.max(layer.dirtyBottom, bottom);
  } else {
    layer.dirty = true; layer.dirtyLeft = left; layer.dirtyTop = top;
    layer.dirtyRight = right; layer.dirtyBottom = bottom;
  }
}
function flushInkLayer(layer) {
  if (!layer.dirty || !layer.ctx || !layer.image) return;
  layer.ctx.putImageData(layer.image, 0, 0, layer.dirtyLeft, layer.dirtyTop,
    layer.dirtyRight - layer.dirtyLeft + 1, layer.dirtyBottom - layer.dirtyTop + 1);
  layer.dirty = false;
}
function flushInkRegions() {
  flushInkLayer(friendlyInkLayer); flushInkLayer(hostileInkLayer);
}
function syncInkPixel(i) {
  const p = i * 4, owner = inkOwner[i];
  if (friendlyInkLayer.image) {
    const d = friendlyInkLayer.image.data;
    if (owner === 1) { d[p] = inkFriendlyRgb[0]; d[p + 1] = inkFriendlyRgb[1]; d[p + 2] = inkFriendlyRgb[2]; d[p + 3] = 255; }
    else d[p + 3] = 0;
  }
  if (hostileInkLayer.image) {
    const d = hostileInkLayer.image.data;
    if (owner === 2) {
      // 固定稀疏噪点：明暗颗粒中混入纸白点，不闪动、不影响碰撞与覆盖判定
      const hash = (Math.imul(i, 1664525) + 1013904223) >>> 0;
      const paperFleck = hash % 29 === 0;
      const grain = paperFleck ? 0 : (hash % 11 === 0 ? -46 : (hash % 17 === 0 ? 32 : 0));
      const r = paperFleck ? 245 : inkHostileRgb[0] + grain;
      const g = paperFleck ? 241 : inkHostileRgb[1] + grain;
      const b = paperFleck ? 230 : inkHostileRgb[2] + grain;
      d[p] = Math.max(0, Math.min(255, r)); d[p + 1] = Math.max(0, Math.min(255, g));
      d[p + 2] = Math.max(0, Math.min(255, b)); d[p + 3] = 255;
    } else d[p + 3] = 0;
  }
}
function resetInkField() {
  inkOwner.fill(0); inkAmount.fill(0); inkPulse.fill(0); inkStamp.fill(0); inkPaintedCount = 0;
  inkWriteSerial = 0; temporaryInkPatches = [];
  updateInkStains.dotT = 0; updateInkStains.poolT = 0;
  if (friendlyInkLayer.image) friendlyInkLayer.image.data.fill(0);
  if (hostileInkLayer.image) hostileInkLayer.image.data.fill(0);
  if (friendlyInkLayer.ctx) friendlyInkLayer.ctx.putImageData(friendlyInkLayer.image, 0, 0);
  if (hostileInkLayer.ctx) hostileInkLayer.ctx.putImageData(hostileInkLayer.image, 0, 0);
}
function refundInk(amount, x, y, label, crit) {
  const gained = Math.min(Math.max(0, player.maxInk - player.ink), Math.max(0, amount));
  if (gained <= 0) return 0;
  player.ink += gained;
  return gained;
}
function addPlayerInkFloat(amount, color) {
  if (!(amount > 0)) return;
  const key = 'player-ink', now = gameTime;
  let merged = null;
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    if (f.mergeKey === key && f.mergeUntil >= now) { merged = f; break; }
  }
  if (merged) {
    merged.mergeAmount += amount;
    merged.txt = '墨 +' + (Math.round(merged.mergeAmount * 10) / 10);
    merged.t = 0.6; merged.mergeUntil = now + 0.4;
    merged.x = player.x; merged.y = player.y - 62;
    return;
  }
  floats.push({ x: player.x, y: player.y - 62, txt: '墨 +' + (Math.round(amount * 10) / 10),
    t: 0.6, color: color || inkFriendlyColor, weak: true,
    mergeKey: key, mergeAmount: amount, mergeUntil: now + 0.4 });
}
function addPlayerHealFloat(amount) {
  if (!(amount > 0)) return;
  const key = 'player-heal', now = gameTime;
  let merged = null;
  for (let i = floats.length - 1; i >= 0; i--) {
    if (floats[i].mergeKey === key && floats[i].mergeUntil >= now) { merged = floats[i]; break; }
  }
  if (merged) {
    merged.mergeAmount += amount;
    merged.txt = '+' + (Math.round(merged.mergeAmount * 10) / 10);
    merged.t = 0.6; merged.mergeUntil = now + 0.4;
    merged.x = player.x; merged.y = player.y - 82;
    return;
  }
  floats.push({ x: player.x, y: player.y - 82, txt: '+' + (Math.round(amount * 10) / 10),
    t: 0.6, color: '#2f9e68', weak: true, mergeKey: key, mergeAmount: amount, mergeUntil: now + 0.4 });
}
function addPaperShieldFloat(amount) {
  if (!(amount > 0)) return;
  const key = 'paper-gain', now = gameTime;
  let merged = null;
  for (let i = floats.length - 1; i >= 0; i--) {
    if (floats[i].mergeKey === key && floats[i].mergeUntil >= now) { merged = floats[i]; break; }
  }
  if (merged) {
    merged.mergeAmount += amount;
    merged.txt = '纸甲 +' + Math.round(merged.mergeAmount);
    merged.t = 0.55; merged.mergeUntil = now + 0.4;
    merged.x = player.x; merged.y = player.y - 102;
    return;
  }
  floats.push({ x: player.x, y: player.y - 102, txt: '纸甲 +' + Math.round(amount),
    t: 0.55, color: ARC, weak: true, mergeKey: key, mergeAmount: amount, mergeUntil: now + 0.4 });
}
function regenInkResourceBudgets(dt) {
  const rule = BATTLE.ink;
  player.trailChargeBudget = Math.min(rule.trailChargePerSecond,
    (player.trailChargeBudget || 0) + rule.trailChargePerSecond * dt);
  player.captureInkBudget = Math.min(rule.captureInkPerSecond,
    (player.captureInkBudget || 0) + rule.captureInkPerSecond * dt);
}
function inkGridBounds(x1, y1, x2, y2, r) {
  return {
    x0: Math.max(0, Math.floor((Math.min(x1, x2) - r - WORLD_L) / INK_CELL)),
    y0: Math.max(0, Math.floor((Math.min(y1, y2) - r - WORLD_T) / INK_CELL)),
    x1: Math.min(INK_GW - 1, Math.floor((Math.max(x1, x2) + r - WORLD_L) / INK_CELL)),
    y1: Math.min(INK_GH - 1, Math.floor((Math.max(y1, y2) + r - WORLD_T) / INK_CELL))
  };
}
function paintInkSegment(x1, y1, x2, y2, r, amount, col, hostile, trail, sourceId, pathCharge = false, contains = null) {
  if (amount <= 0 || r <= 0) return 0;
  inkWriteSerial = (inkWriteSerial + 1) >>> 0;
  if (!inkWriteSerial) { inkStamp.fill(0); inkWriteSerial = 1; }
  const b = inkGridBounds(x1, y1, x2, y2, r), dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy, r2 = r * r, nextOwner = hostile ? 2 : 1;
  let cells = 0, fresh = 0, covered = 0;
  const minX = Math.min(x1, x2) - r - 30, maxX = Math.max(x1, x2) + r + 30;
  const minY = Math.min(y1, y2) - r - 30, maxY = Math.max(y1, y2) + r + 30;
  const contested = [];
  if (!hostile) {
    const wanted = player && player.actives.length ? trailColorOf(player.actives[0].id) : INK;
    if (wanted !== inkFriendlyColor) recolorFriendlyInk(wanted);
    // 先记录确实站在灰墨上的怪物，避免重复涂彩墨也触发夺地
    if (enemies) for (const e of enemies) {
      if (e.dead || e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
      if (inkCircleHas(e.x, e.y, e.r * 0.35, true)) contested.push(e);
    }
  }
  for (let gy = b.y0; gy <= b.y1; gy++) {
    const wy = WORLD_T + (gy + 0.5) * INK_CELL;
    for (let gx = b.x0; gx <= b.x1; gx++) {
      const wx = WORLD_L + (gx + 0.5) * INK_CELL;
      let t = len2 > 1e-8 ? ((wx - x1) * dx + (wy - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ddx = wx - (x1 + dx * t), ddy = wy - (y1 + dy * t);
      if (ddx * ddx + ddy * ddy > r2 || (contains && !contains(wx, wy))) continue;
      cells++;
      const i = gy * INK_GW + gx, previous = inkOwner[i];
      if (previous === 0) { inkPaintedCount++; fresh++; }
      else if (previous !== nextOwner) covered++;
      // 不累计浓度：后画的无条件覆盖先画的；敌方墨迹不会因断线或来源死亡易主。
      inkOwner[i] = nextOwner; inkAmount[i] = 1; inkPulse[i] = trail ? 0 : 1; inkStamp[i] = inkWriteSerial;
      syncInkPixel(i);
    }
  }
  putInkRegion(friendlyInkLayer, b.x0, b.y0, b.x1, b.y1);
  putInkRegion(hostileInkLayer, b.x0, b.y0, b.x1, b.y1);
  if (!hostile && !trail && !inkSurgePainting && covered > 0) {
    const rule = BATTLE.ink;
    const requested = Math.min(rule.captureSingleCap, covered / rule.captureCellDivisor);
    const allowed = Math.min(requested, player.captureInkBudget || 0);
    const gained = refundInk(allowed, (x1 + x2) / 2, (y1 + y2) / 2 - 18, '夺地');
    player.captureInkBudget = Math.max(0, player.captureInkBudget - gained);
  }
  if (covered) for (const e of contested) {
    if (e.dead || gameTime < (e.groundStealCd || 0) || !inkCircleHas(e.x, e.y, e.r * 0.35, false)) continue;
    const stun = e.boss ? 0.12 : (e.elite ? 0.25 : 0.4);
    e.stunT = Math.max(e.stunT || 0, stun);
    e.groundStealCd = gameTime + (e.boss ? 2 : 1.2);
  }
  const coveredRatio = cells ? covered / cells : 0;
  if (!hostile && cells) {
    const charge = pathCharge
      ? fresh * BATTLE.ink.trailFreshCharge + covered * BATTLE.ink.trailCoverCharge
      : amount * fresh / cells * 1.2 + coveredRatio * 2;
    if (pathCharge) chargeTrail(charge);
    else chargeTurf(charge);
  }
  return coveredRatio;
}
function inkCircleHas(x, y, r, hostile) {
  const wanted = hostile ? 2 : 1, b = inkGridBounds(x, y, x, y, r), rr = (r + INK_CELL * 0.5) ** 2;
  for (let gy = b.y0; gy <= b.y1; gy++) for (let gx = b.x0; gx <= b.x1; gx++) {
    const wx = WORLD_L + (gx + 0.5) * INK_CELL - x, wy = WORLD_T + (gy + 0.5) * INK_CELL - y;
    const i = gy * INK_GW + gx;
    if (wx * wx + wy * wy <= rr && inkOwner[i] === wanted && inkAmount[i] > 0) return true;
  }
  return false;
}
function inkPulseAt(x, y, r) {
  const b = inkGridBounds(x, y, x, y, r), rr = (r + INK_CELL * 0.5) ** 2;
  let strongest = 0;
  for (let gy = b.y0; gy <= b.y1; gy++) for (let gx = b.x0; gx <= b.x1; gx++) {
    const wx = WORLD_L + (gx + 0.5) * INK_CELL - x, wy = WORLD_T + (gy + 0.5) * INK_CELL - y;
    const i = gy * INK_GW + gx;
    if (wx * wx + wy * wy <= rr && inkOwner[i] === 1) strongest = Math.max(strongest, inkPulse[i]);
  }
  return strongest;
}
function inkCellAt(x, y) {
  const gx = Math.max(0, Math.min(INK_GW - 1, Math.floor((x - WORLD_L) / INK_CELL)));
  const gy = Math.max(0, Math.min(INK_GH - 1, Math.floor((y - WORLD_T) / INK_CELL)));
  const i = gy * INK_GW + gx;
  return { owner: inkOwner[i], amount: inkAmount[i], pulse: inkPulse[i], orphan: false, cutIn: 0, gx, gy };
}
function consumeInkDisk(x, y, r) {
  const b = inkGridBounds(x, y, x, y, r), r2 = r * r;
  let cells = 0;
  for (let gy = b.y0; gy <= b.y1; gy++) for (let gx = b.x0; gx <= b.x1; gx++) {
    const wx = WORLD_L + (gx + 0.5) * INK_CELL - x, wy = WORLD_T + (gy + 0.5) * INK_CELL - y;
    const i = gy * INK_GW + gx;
    if (wx * wx + wy * wy > r2 || !inkOwner[i]) continue;
    cells++; inkOwner[i] = 0; inkAmount[i] = 0; inkPulse[i] = 0; inkPaintedCount--;
    syncInkPixel(i);
  }
  putInkRegion(friendlyInkLayer, b.x0, b.y0, b.x1, b.y1);
  putInkRegion(hostileInkLayer, b.x0, b.y0, b.x1, b.y1);
  // 吸取收益只看实际覆盖面积，不看浓度
  return Math.min(12, cells / 40);
}
function nearestInkCell(x, y, maxDist, accept) {
  if (!inkPaintedCount) return null;
  const step = INK_CELL * 2;
  for (let radius = 0; radius <= maxDist; radius += step) {
    const b = inkGridBounds(x - radius, y - radius, x + radius, y + radius, 0);
    for (let gy = b.y0; gy <= b.y1; gy += 2) for (let gx = b.x0; gx <= b.x1; gx += 2) {
      const wx = WORLD_L + (gx + 0.5) * INK_CELL, wy = WORLD_T + (gy + 0.5) * INK_CELL;
      const d = Math.hypot(wx - x, wy - y);
      if (Math.abs(d - radius) > step * 1.5 || !inkOwner[gy * INK_GW + gx]) continue;
      if (accept && !accept(wx, wy)) continue;
      return { x: wx, y: wy, d };
    }
  }
  return null;
}
function recolorFriendlyInk(col) {
  if (col === inkFriendlyColor) return;
  inkFriendlyColor = col; inkFriendlyRgb = inkRgb(col);
  for (let i = 0; i < INK_COUNT; i++) if (inkOwner[i] === 1) syncInkPixel(i);
  if (friendlyInkLayer.ctx) friendlyInkLayer.ctx.putImageData(friendlyInkLayer.image, 0, 0);
}
function inkStats() {
  let friendly = 0, hostile = 0;
  for (let i = 0; i < INK_COUNT; i++) { if (inkOwner[i] === 1) friendly++; else if (inkOwner[i] === 2) hostile++; }
  return { friendly, hostile, capacity: INK_COUNT, cellSize: INK_CELL };
}
const gestureCooldowns = { cross: 0, redraw: 0, v: 0, zig: 0, circle: 0 };
const ABSORB_RULE = BATTLE.absorb;
// 左手在识别区按下后生成浮动摇杆，右手拇指操作技能；按钮扩大并错层排列，减少误触
const JOY_HOME = { x: 72, y: H - 174, r: 52 };
function syncJoystickHome() {
  if (joy.active || isDesktopLayout()) return;
  JOY_HOME.x = player && player.characterId === 'idle' ? W / 2 : 72;
}
const CONTROL_COLORS = { absorb: '#c85a50', surge: '#d5a12d', dive: '#6f8f3e' };
// 三个圆形按钮共用外接框；视觉半径与实际圆形触控半径一致。
const absorbRect = { x: W - 97, y: H - 166, w: 92, h: 92 };
const specialRect = { x: W - 182, y: H - 175, w: 82, h: 82 };
const diveRect = { x: W - 83, y: H - 235, w: 64, h: 64 };
const buildRect = { x: W / 2 - 42, y: H - 62, w: 84, h: 36 };
const keys = {};
const joy = { active: false, id: -1, bx: JOY_HOME.x, by: JOY_HOME.y, dx: 0, dy: 0 };

let pendingEquipment = null, diveDecoys = [], absorbShatters = [];
function terrainOn() { return typeof TerrainRuntime !== 'undefined' && TerrainRuntime.active(); }
function resetTerrain() {
  if (typeof TerrainRuntime === 'undefined') return;
  TerrainRuntime.configure({
    world: { left: WORLD_L, top: WORLD_T, right: WORLD_R, bottom: WORLD_B, width: WORLD_W, height: WORLD_H },
    stage: 1,
    ownInk: (x, y, r) => inkCircleHas(x, y, r, false)
  });
}
function terrainSafe(entity, reference) {
  if (!terrainOn()) return;
  const safe = TerrainRuntime.findSafe(entity.x, entity.y, entity.r, reference || null);
  if (safe) { entity.x = safe.x; entity.y = safe.y; }
}
function ensureCoreDropReachable(dr) {
  if (!dr || dr.kind !== 'material' || !['cores', 'characterToken'].includes(dr.material)) return false;
  if (!terrainOn()) { dr.x = clampW(dr.x, 12); dr.y = clampH(dr.y, 12); return false; }
  const radius = player.r || 12;
  const reachable = TerrainRuntime.canOccupy(dr.x, dr.y, radius) &&
    TerrainRuntime.findPath(player.x, player.y, dr.x, dr.y, radius).length > 0;
  if (reachable) return false;
  // 优先保留原落点附近的位置，但候选点必须有通往玩家的完整路径。
  const safe = TerrainRuntime.findSafe(dr.x, dr.y, radius, player) ||
    TerrainRuntime.findSafe(player.x, player.y, radius, null);
  if (!safe) return false;
  dr.x = safe.x; dr.y = safe.y;
  return true;
}
function spawnCharacterTokenDrop(enemy) {
  const m = typeof window !== 'undefined' && window.__metaRuntime;
  if (!enemy || !enemy.boss || !m || !m.run || m.run.mode === 'bossTest') return false;
  drops.push({ kind: 'material', material: 'characterToken', amount: 1,
    x: enemy.x, y: enemy.y + 66, bob: 2.55, dropT: 0 });
  ensureCoreDropReachable(drops[drops.length - 1]);
  return true;
}
function collectCharacterToken(dr) {
  const m = typeof window !== 'undefined' && window.__metaRuntime;
  if (!dr || dr.got || dr.kind !== 'material' || dr.material !== 'characterToken' || !m) return false;
  const amount = Math.max(1, Math.floor(dr.amount || 1));
  dr.got = true;
  m.data.characterTokens = Math.min(999999, (m.data.characterTokens || 0) + amount);
  drops = drops.filter(x => x !== dr);
  m.save();
  floats.push({ x: dr.x, y: dr.y - 18, txt: '角色墨章 +' + amount, t: 1.1, color: PURPLE });
  toast('角色墨章 +' + amount + ' · 已收入角色手账');
  return true;
}
function resetGame() {
  state = 'start'; gameTime = 0; kills = 0; shakeT = 0; cycAng = 0; crumpleT = 0; hitStopT = 0; levelupDelayT = -1; finalRewardsPending = false;
  levelupPickAfter = 0; equipmentPickAfter = 0; damageStats = Object.create(null);
  joy.active = false; joy.id = -1; joy.dx = 0; joy.dy = 0;
  camX = 0; camY = 0; spawnAcc = 0; nextId = 1; pendingEquipment = null; diveDecoys = []; absorbShatters = [];
  bossStageSpawned = 0; curStage = 0; nextHordeT = 12; hordeIndex = 0; killChain = 0; killChainT = 0; enemyTrailT = 0.1;
  gestureDraw = null; pendingGesture = null; redrawOutlines = []; gestureNoticeT = 0; drawMode = false; drawModeT = 0;
  resetInkField(); inkSurgePainting = false;
  for (const k in gestureCooldowns) gestureCooldowns[k] = 0;
  enemies = []; bullets = []; ebullets = []; drops = []; floats = []; lightnings = [];
  erupts = []; minions = []; totems = []; sparks = []; toasts = []; cards = []; cardRects = []; cardDetailRects = []; hazards = [];
  blades = []; clouds = []; brands = []; novas = []; followups = []; fields = []; erases = [];
  player = {
    x: 0, y: 0, r: BATTLE.player.radius, hp: BATTLE.player.hp, maxhp: BATTLE.player.hp, speed: BATTLE.player.speed, faceA: 0,
    trailX: 0, trailY: 0, diving: false, special: 0, specialAnnounced: false,
    surgeCharging: false, surgeChargeT: 0, surgePointerId: null, surgeGrowth: 0, surgePower: 0,
    lastSeenX: 0, lastSeenY: 0, grayTick: 0, noInkT: 0, turf: 0,
    trailChargeBudget: BATTLE.ink.trailChargePerSecond,
    captureInkBudget: BATTLE.ink.captureInkPerSecond,
    absorbT: 0, absorbDuration: ABSORB_RULE.duration, absorbRadius: ABSORB_RULE.radius, absorbCd: 0, absorbGain: 0, absorbHeal: 0, absorbInkUsed: false,
    absorbParryCount: 0, absorbParryId: 0,
    diveT: 0, diveCd: 0, diveSpent: 0, diveFreeT: 0, diveEntryT: 0, diveDecoyT: 0, diveWashT: 0, diveBurstT: 0, diveShieldCd: 0, diveChargeAcc: 0,
    diveStartCdT: 0, diveWashProcT: 0, diveDashDamageT: 0, diveEchoDist: 0, diveEchoStacks: 0, bulletInkProcT: 0,
    exitShieldT: 0, parryShieldT: 0, itemAmbushT: 0, itemSurgeT: 0, itemParryT: 0, itemArmorCd: 0,
    itemInkCd: 0, itemInkCdT: 0, itemBurstN: 0, itemBurstT: 0, itemRerolls: 0, moveT: 0, stillT: 0,
    level: 1, xp: 0, xpNext: xpForNextLevel(1), xpMul: 1, ink: BATTLE.player.maxInk, maxInk: BATTLE.player.maxInk, bonusHp: 0, bonusInk: 0,
    dmgMul: BATTLE.player.baseDamageMul, cdMul: 1, radMul: 1, crit: 0, condDmg: 1, absorbDmgMul: 1, surgeDmgMul: 1,
    eqAtk: 0, eqCrit: 0, eqSpd: 1, eqDr: 0, eqRad: 1,
    hurtBoostT: 0, lastRevive: -999, leechT: 0, leechN: 0,
    walk: 0, hurtT: 0, goldT: 0, taken: {}, affixes: { dive: {}, surge: {}, absorb: {} },
    equip: { head: null, body: null, hands: null, feet: null, acc: null },
    equipGrowth: createEquipmentGrowth(),
    actives: []
  };
  resetTerrain();
  terrainSafe(player);
  player.trailX = player.lastSeenX = player.x; player.trailY = player.lastSeenY = player.y;
  if (typeof CreatureGameRuntime !== 'undefined') CreatureGameRuntime.attachPlayer(player);
  buildStartCards();
  const dbg = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('skill') : null;
  if (dbg && SKILL_DEFS[dbg]) { player.actives.push({ id: dbg, lvl: 1, supports: [], t: 0.3, uc: 0 }); state = 'play'; }
}
function hasItem(id) { return !!equipped(id); }
function getActive(id) { return player.actives.find(a => a.id === id); }
function recomputeEquip() {
  player.eqAtk = 0; player.eqCrit = 0; player.eqSpd = 1; player.eqDr = 0; player.eqRad = 1;
  let hpBonus = 0;
  const oldMaxInk = player.maxInk || BATTLE.player.maxInk;
  for (const s of SLOTS) {
    const eq = player.equip[s]; if (!eq) continue;
    const stats = equipmentBaseStats(eq);
    player.eqAtk += stats.atk; hpBonus += stats.hp;
  }
  player.eqCrit += itemV('glove', 'crit', 15) / 100;
  const feet = player.equip.feet;
  if (feet) player.eqSpd *= 1 + itemV(feet.key, 'speed') / 100;
  const hpRatio = player.maxhp > 0 ? player.hp / player.maxhp : 1;
  player.maxhp = BATTLE.player.hp + (player.metaHpBonus || 0) + hpBonus + player.bonusHp;
  player.hp = Math.max(1, Math.round(player.maxhp * hpRatio));
  player.maxInk = BATTLE.player.maxInk + (player.metaInkBonus || 0) + (player.bonusInk || 0);
  player.ink = Math.min(player.maxInk, player.ink + Math.max(0, player.maxInk - oldMaxInk));
}
function affixLevel(sp) {
  return window.AffixQualityRuntime ? window.AffixQualityRuntime.effectiveLevel(sp) : sp.lvl;
}
function skillCalc(a) {
  // 落笔等级：每级伤害 +15%、冷却 -4%；自身光环/新星每级范围 +8%；子弹技能 Lv2、Lv4 各增加 1 弹数
  const isStrike = (SKILL_TAGS[a.id] || []).includes('strike');
  const isProjectile = (SKILL_TAGS[a.id] || []).includes('proj');
  const selfArea = a.id === 'candle' || a.id === 'cola';
  let dmg = 1 + 0.15 * (a.lvl - 1), cd = 1 - 0.04 * (a.lvl - 1);
  let count = isProjectile ? Math.floor(a.lvl / 2) : 0, rad = selfArea ? 1 + 0.08 * (a.lvl - 1) : 1, pierce = 0, chain = 0, dot = 0, proj = 1, areaT = 1, unleash = 0, vuln = 0;
  let bdmg = 0, bcrit = 0, brad = 0, lifeMul = 0, homing = 0, blast = 0;
  let admg = 0, soak = 0, bossMul = 0, core = 0, retick = 0, lingerT = 0, reburst = 0, stain = 0;
  let sdmg = 0, firstblood = 0, combo = 0, scrit = 0, counter = 0;
  let rapid = 0, sweep = 0, followup = 0, leech = 0, shock = 0;
  for (const sp of a.supports) {
    const s = sp.id, l = affixLevel(sp);
    if (s === 'multi') { count += l; dmg *= Math.pow(0.92, l); }
    else if (s === 'brutal') { dmg *= 1 + 0.25 * l; cd *= 1 + 0.08 * sp.lvl; }
    else if (s === 'swift') cd *= 1 - 0.13 * l;
    else if (s === 'wide') rad *= 1 + 0.22 * l;
    else if (s === 'pierce') { pierce += l; dmg *= 1 - 0.05 * l; }
    else if (s === 'chain') chain += l;
    else if (s === 'unleash') unleash = l;
    else if (s === 'focus') vuln += 0.15 * l;
    else if (s === 'dot') dot += 0.18 * l;
    else if (s === 'projspd') { proj *= 1 + 0.3 * l; dmg *= 1 + 0.1 * l; }
    else if (s === 'dur') areaT *= 1 + 0.4 * l;
    else if (s === 'sharpen') bdmg += 0.2 * l;
    else if (s === 'heavynib') bcrit += 0.1 * l;
    else if (s === 'longshot') lifeMul += 0.3 * l;
    else if (s === 'fatpipe') brad += 0.25 * l;
    else if (s === 'homing') homing += 1.5 * l;
    else if (s === 'blast') blast += 0.3 * l;
    else if (s === 'saturate') admg += 0.2 * l;
    else if (s === 'soak') soak += 0.08 * l;
    else if (s === 'sheath') cd *= 1 - 0.1 * l;
    else if (s === 'pressboss') bossMul += 0.15 * l;
    else if (s === 'core') core += 0.3 * l;
    else if (s === 'retick') retick += 0.18 * l;
    else if (s === 'linger') lingerT += 0.35 * l;
    else if (s === 'reburst') reburst += 0.25 * l;
    else if (s === 'stain') stain += 0.5 * l;
    else if (s === 'heavyweight') sdmg += 0.22 * l;
    else if (s === 'firstblood') firstblood += 0.4 * l;
    else if (s === 'combo') combo += 0.06 * l;
    else if (s === 'scrit') scrit += 0.1 * l;
    else if (s === 'counter') counter += 0.3 * l;
    else if (s === 'rapid') rapid += 0.15 * l;
    else if (s === 'sweep') sweep += 0.2 * l;
    else if (s === 'followup') followup += 0.4 * l;
    else if (s === 'leech') leech += 0.003 * l;
    else if (s === 'shock') shock += 0.5 * l;
  }
  if (isStrike && rapid) cd /= 1 + rapid;
  const supportCount = a.supports.length;
  const compassRadius = Math.min(itemV('compass', 'cap', 20), itemV('compass', 'radius', 4) * supportCount) / 100;
  const compassDamage = Math.min(itemV('compass', 'dmgCap'), itemV('compass', 'dmg') * supportCount) / 100;
  const totalSupports = player.actives.reduce((n, sk) => n + sk.supports.length, 0);
  const coreCd = Math.min(itemV('multicore', 'cap'), Math.floor(totalSupports / 4) * itemV('multicore', 'cd')) / 100;
  return {
    dmg: dmg * player.dmgMul * (1 + player.eqAtk / 100) * player.condDmg * (1 + compassDamage) * (player.itemAmbushT > 0 ? 1.45 : 1) * (player.itemParryT > 0 && player.taken.inkmaster ? 1.15 : 1),
    cd: cd * player.cdMul * Math.max(0.35, 1 - coreCd),
    count, rad: rad * player.radMul * player.eqRad * (1 + compassRadius),
    pierce, chain, dot, proj, areaT, unleash, vuln,
    bdmg, bcrit, brad, lifeMul, homing: homing ? 2 + homing : 0, blast,
    admg, soak, bossMul, core, retick, lingerT, reburst, stain,
    strike: isStrike, sdmg, firstblood, combo, scrit, counter, rapid, sweep, followup, leech, shock,
    col: attrOf(a.id)
  };
}
function toast(txt) { toasts.push({ txt, t: 2.8 }); if (toasts.length > 3) toasts.shift(); }

/* ---------- 敌人（基础生命/攻击在 enemy-config.js 中配置） ---------- */
/* ---------- 关卡定义：21 页作业本，每页十波 ---------- */
const STAGE_NAMES = ['横线练习本', '数学方格本', '田字格本', '英语本', '米字格本', '作文本', '五线谱本', '点阵本', '坐标纸', '草稿纸',
  '纸缝荒原', '墨壳山脊', '缚根花圃', '钉角车道', '百荚温室', '盲根沼泽', '折光羽林', '百眼石阵', '断线刀谱', '混生终页', '胶带浮洲'];
const STAGE_PAPER = ['#f5f1e6', '#eaf2e6', '#f7efdc', '#ecf1f8', '#f6eeda', '#fdf4e8', '#f0eee8', '#efeff4', '#eaf2f6', '#eee2cc',
  '#f2e9d8', '#e7ecdf', '#edf2df', '#f2e5d9', '#e9edda', '#e1eeea', '#e4f0f5', '#eee7f3', '#e6edef', '#f1e3eb', '#e9f1ed'];
const BOSS_DEFS = [
  { name: '乱线魔王',       arch: 'charger', hp: 4200,  r: 51, dmg: 30, sp: 64 },
  { name: '涂改巨灵',       arch: 'blob',    hp: 6400,  r: 40, dmg: 32, sp: 36 },
  { name: '红笔判官',       arch: 'charger', hp: 10200,  r: 30, dmg: 36, sp: 90 },
  { name: '空想巨龙',       arch: 'caster',  hp: 14000,  r: 62, dmg: 38, sp: 40 },
  { name: '涂鸦骑士团长',   arch: 'charger', hp: 18800,  r: 38, dmg: 42, sp: 72 },
  { name: '墨水元素',       arch: 'blob',    hp: 24500,  r: 46, dmg: 44, sp: 42 },
  { name: '折纸龙王',       arch: 'caster',  hp: 30500, r: 58, dmg: 48, sp: 50 },
  { name: '暴走橡皮',       arch: 'charger', hp: 36500, r: 42, dmg: 52, sp: 84 },
  { name: '万墨之渊',       arch: 'blob',    hp: 42500, r: 54, dmg: 55, sp: 36 },
  { name: '笔记本之主',     arch: 'caster',  hp: 54000, r: 70, dmg: 60, sp: 46 },
  // 正式主线第 11—20 页：六足与混生 Boss 沿用各自独立战斗行为。
  { name: '荒原六足狸',     arch: 'charger', hp: 79520,  r: 58, dmg: 125, sp: 88, page: 19, hexapod: 'feral' },
  { name: '墨壳山龟',       arch: 'blob',    hp: 95800,  r: 72, dmg: 130, sp: 34, page: 20, hexapod: 'turtle' },
  { name: '缚根捕笼花',     arch: 'caster',  hp: 100200,  r: 64, dmg: 136, sp: 38, page: 21, hexapod: 'flower' },
  { name: '钉角六足犀',     arch: 'charger', hp: 117700,  r: 68, dmg: 142, sp: 70, page: 22, hexapod: 'rhino' },
  { name: '百荚育母树',     arch: 'blob',    hp: 129500, r: 76, dmg: 149, sp: 30, page: 23, hexapod: 'tree' },
  { name: '盲根泽兽',       arch: 'charger', hp: 132700, r: 61, dmg: 156, sp: 76, page: 24, hexapod: 'blind' },
  { name: '折光羽蛇',       arch: 'caster',  hp: 147500, r: 57, dmg: 164, sp: 62, page: 25, hexapod: 'feather' },
  { name: '百眼图腾兽',     arch: 'caster',  hp: 164100, r: 70, dmg: 172, sp: 28, page: 26, hexapod: 'totem' },
  { name: '断线螳王',       arch: 'charger', hp: 182700, r: 63, dmg: 181, sp: 82, page: 27, hexapod: 'mantis' },
  { name: '终页·混生母体',  arch: 'blob',    hp: 213500, r: 82, dmg: 190, sp: 58, page: 28, hexapod: 'mother' },
  { name: '透明胶鳐',       arch: 'charger', hp: 235000, r: 64, dmg: 196, sp: 68, page: 29, creatureId: 'bossTapeRay' }
];
function curSt() { return Math.min(BOSS_DEFS.length, Math.ceil(player.level / 10)); }
function enemyStageBalance(stage) {
  const bands = ENEMY_GROWTH.stageBands || [];
  return bands.find(b => stage >= b.min && stage <= b.max) ||
    { hp: 1, dmg: 1, bossHp: 1, bossDmg: 1 };
}
function scaledEnemyStats(d0) {
  const g = ENEMY_GROWTH, minutes = gameTime / 60, stage = curSt(), wave = Math.max(1, player.level);
  const band = enemyStageBalance(stage);
  return {
    hp: d0.hp * g.hpBase * (g.hpMul || 1) * band.hp
      * (1 + minutes * g.hpPerMinute)
      * (1 + (stage - 1) * g.hpPerStage)
      * (1 + (wave - 1) * g.hpPerWave),
    dmg: Math.round(d0.dmg * g.dmgBase * band.dmg
      * (1 + minutes * g.dmgPerMinute)
      * (1 + (stage - 1) * g.dmgPerStage)
      * (1 + (wave - 1) * g.dmgPerWave))
  };
}
function isShooter(e) { return isRangedEnemyType(e.type); }
function enemySwingRange(e) { return e.r + (e.elite ? 63 : 50); }
function enemyAttackDelay() {
  const rule = BATTLE.enemyAttack;
  const progress = Math.max(0, Math.min(1, (curSt() - 1) / (rule.maxStage - 1)));
  const min = rule.earlyMin + (rule.lateMin - rule.earlyMin) * progress;
  const max = rule.earlyMax + (rule.lateMax - rule.earlyMax) * progress;
  return (min + Math.random() * (max - min)) * (player.metaEnemyAttackMul || 1);
}
function enemyAttackLimits(stage = curSt()) {
  const tiers = BATTLE.enemyAttack.tokens;
  let limits = tiers[0];
  for (const tier of tiers) if (stage >= tier.stage) limits = tier;
  return limits;
}
function enemyAttackCounts() {
  const counts = { normal: 0, heavy: 0 };
  for (const e of enemies) {
    if (e.dead || e.boss || e.shade) continue;
    const meleeActive = e.swingT > 0 || e.specialT > 0, shotActive = e.shotWindup > 0 || e.burstLeft > 0;
    if (!meleeActive && !shotActive) continue;
    const heavy = (meleeActive && e.swingUnparryable) || (shotActive && e.heavyBurst);
    counts[heavy ? 'heavy' : 'normal']++;
  }
  return counts;
}
function canEnemyAttack(heavy = false) {
  const kind = heavy ? 'heavy' : 'normal';
  return enemyAttackCounts()[kind] < enemyAttackLimits()[kind];
}
function initEnemyCombat(e, d0) {
  e.swingCd = enemyAttackDelay(); e.swingT = 0; e.swingHit = false; e.swingDamage = false; e.swingA = 0;
  e.shotCd = enemyAttackDelay(); e.shotWindup = 0; e.burstLeft = 0; e.burstT = 0;
  e.attackCount = 0; e.shotCount = 0; e.swingUnparryable = false; e.heavyBurst = false;
  e.aimA = 0; e.faceA = 0;
  e.specialKind = ''; e.specialPhase = ''; e.specialT = 0; e.specialElapsed = 0;
  e.lobTargetX = 0; e.lobTargetY = 0;
  if (d0.attack === 'shoot' || d0.attack === 'lob' || d0.attack === 'ring') e.swingCd = 999999;
}
function fireEnemyShot(e, aimA, unparryable = false) {
  const d0 = ENEMY_DEFS[e.type], count = d0.bulletCount || 1, spread = d0.spread || 0;
  for (let i = 0; i < count; i++) {
    const a = aimA + (i - (count - 1) / 2) * spread;
    ebullets.push({ x: e.x + Math.cos(a) * (e.r + 5), y: e.y + Math.sin(a) * (e.r + 5),
      vx: Math.cos(a) * d0.bulletSpeed, vy: Math.sin(a) * d0.bulletSpeed,
      dmg: Math.max(1, Math.round(e.dmg * 0.65)), life: 3.2, sourceId: e.id,
      reflectable: !unparryable,
      kind: unparryable ? 'heavy' : e.type === 'pencilthrower' ? 'pencil' : e.type === 'forkpen' ? 'fork' : undefined });
  }
  sparks.push({ x: e.x, y: e.y, t: 0.16, color: unparryable ? DARK : RED });
}
function inkLobPoint(x, y) {
  let px = clampW(x, 8), py = clampH(y, 8);
  if (terrainOn() && !TerrainRuntime.canOccupy(px, py, 4)) {
    const safe = TerrainRuntime.findSafe(px, py, 4, null, true);
    if (safe) { px = safe.x; py = safe.y; }
  }
  return { x: px, y: py };
}
function fireInkLob(e) {
  const cfg = BATTLE.specialAttacks.inkLob;
  let active = 0;
  for (const hz of hazards) if (hz.kind === 'inklob') active++;
  if (active >= cfg.maxPools) return false;
  const x = e.lobTargetX, y = e.lobTargetY, flight = cfg.flight;
  hazards.push({ kind: 'inklob', x, y, r: cfg.radius, delay: flight, maxDelay: flight, dmg: e.dmg,
    t: cfg.poolDuration, done: false, sourceId: e.id, poolDuration: cfg.poolDuration, unparryable: true });
  // 墨团只是与落点预警同步的飞行表现；伤害统一由落点在落地帧结算。
  ebullets.push({ kind: 'inkdrop', lob: true, visualOnly: true, x: e.x, y: e.y,
    sx: e.x, sy: e.y, tx: x, ty: y, vx: (x - e.x) / flight, vy: (y - e.y) / flight,
    dmg: e.dmg, life: flight, maxLife: flight, sourceId: e.id, reflectable: false });
  sparks.push({ x: e.x, y: e.y, t: 0.16, color: HOSTILE_INK });
  return true;
}
function fireInkRing(e) {
  const cfg = BATTLE.specialAttacks.inkRing;
  let active = 0;
  for (const eb of ebullets) if (eb.kind === 'inkorb' && eb.life > 0) active++;
  // 每次保留完整五向图案；余量不足时暂不添弹，绝不突破全场预算。
  if (active + cfg.count > cfg.maxOrbs) return false;
  for (let i = 0; i < cfg.count; i++) {
    const a = e.aimA + i * Math.PI * 2 / cfg.count;
    ebullets.push({ kind: 'inkorb', x: e.x + Math.cos(a) * (e.r + cfg.radius + 3),
      y: e.y + Math.sin(a) * (e.r + cfg.radius + 3),
      vx: Math.cos(a) * cfg.speed, vy: Math.sin(a) * cfg.speed,
      dmg: e.dmg, life: cfg.life, sourceId: e.id, reflectable: true,
      hitRadius: player.r + cfg.radius, collisionRadius: cfg.radius, orbRadius: cfg.radius });
  }
  sparks.push({ x: e.x, y: e.y, t: 0.2, color: HOSTILE_INK });
  return true;
}
function updateShooter(e, dt) {
  const d0 = ENEMY_DEFS[e.type];
  const hidden = player.diving && Math.hypot(player.x - e.x, player.y - e.y) > 85;
  const tx = hidden ? player.lastSeenX : player.x, ty = hidden ? player.lastSeenY : player.y;
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  e.faceA = Math.atan2(dy, dx);
  let move = 0;
  if (d < d0.keepDist - 35) move = -1;
  else if (d > d0.keepDist + 55) move = 1;
  const moveScale = e.shotWindup > 0 ? 0.3 : 1;
  if (move && terrainOn()) TerrainRuntime.navigate(e, tx, ty, e.sp * move * moveScale, dt);
  else {
    e.x += dx / d * e.sp * move * moveScale * dt;
    e.y += dy / d * e.sp * move * moveScale * dt;
  }
  e.walk += dt * (move ? 8 : 3);
  if (d0.attack === 'ring') {
    if (e.shotWindup > 0) {
      e.shotWindup -= dt;
      if (e.shotWindup <= 0) { e.shotCd = enemyAttackDelay(); fireInkRing(e); }
    } else {
      e.shotCd -= dt;
      if (e.shotCd <= 0 && d < d0.range && canEnemyAttack()) {
        e.shotCount++; e.heavyBurst = false;
        e.aimA = Math.atan2(dy, dx); e.shotWindup = d0.shotWindup;
      }
    }
    return;
  }
  if (d0.attack === 'lob') {
    if (e.shotWindup > 0) {
      e.shotWindup -= dt;
      if (e.shotWindup <= 0) { e.shotCd = enemyAttackDelay(); fireInkLob(e); }
    } else {
      e.shotCd -= dt;
      if (e.shotCd <= 0 && d < (d0.range || 420) && canEnemyAttack()) {
        const target = inkLobPoint(tx, ty);
        e.lobTargetX = target.x; e.lobTargetY = target.y;
        e.aimA = Math.atan2(target.y - e.y, target.x - e.x);
        e.shotCount++; e.shotWindup = d0.shotWindup;
      }
    }
    return;
  }
  if (e.burstLeft > 0) {
    e.burstT -= dt;
    if (e.burstT <= 0) {
      fireEnemyShot(e, Math.atan2(ty - e.y, tx - e.x), e.heavyBurst && e.burstLeft === d0.burst);
      e.burstLeft--; e.burstT = d0.burstGap || 0.18;
    }
  } else if (e.shotWindup > 0) {
    e.shotWindup -= dt;
    if (e.shotWindup <= 0) {
      e.shotCd = enemyAttackDelay();
      if (d0.burst) { e.burstLeft = d0.burst; e.burstT = 0; }
      else fireEnemyShot(e, e.aimA, e.heavyBurst);
    }
  } else {
    e.shotCd -= dt;
    if (e.shotCd <= 0 && d < 540) {
      const heavy = e.type === 'eliteCrossbow' && (e.shotCount + 1) % 3 === 0;
      if (!canEnemyAttack(heavy)) return;
      e.shotCount++; e.heavyBurst = heavy;
      e.aimA = Math.atan2(dy, dx); e.shotWindup = d0.shotWindup;
    }
  }
}
function isSpecialMelee(e) {
  return e.type === 'spider' || e.type === 'crumple' || e.type === 'rage' || e.type === 'plane';
}
function specialAttackTotal(type) {
  const cfg = BATTLE.specialAttacks[type];
  return type === 'rage'
    ? cfg.windup + cfg.swipes * cfg.active + (cfg.swipes - 1) * cfg.gap + cfg.recover
    : cfg.windup + cfg.active + cfg.recover;
}
function startSpecialMelee(e, d) {
  const cfg = BATTLE.specialAttacks[e.type];
  e.specialKind = e.type; e.specialElapsed = 0; e.specialPhase = 'windup';
  e.specialT = specialAttackTotal(e.type);
  e.specialA = Math.atan2(player.y - e.y, player.x - e.x);
  e.specialDx = Math.cos(e.specialA); e.specialDy = Math.sin(e.specialA);
  e.specialStartX = e.x; e.specialStartY = e.y;
  e.specialTravel = 0; e.specialWallHit = false; e.swingDamage = false; e.rageSwipe = -1;
  if (e.type === 'rage') {
    // 三连扇形原地出招，方向、范围和角度从前摇起全部锁定。
    e.specialDistance = 0; e.specialEndX = e.x; e.specialEndY = e.y; e.specialEndsAtWall = false;
  } else {
    const targetDistance = Math.max(48, d + e.r + player.r + 12);
    e.specialDistance = Math.min(cfg.distance, targetDistance * (cfg.distanceScale || 1));
    const wantedDistance = e.specialDistance; e.specialEndsAtWall = false;
    e.specialEndX = clampW(e.x + e.specialDx * e.specialDistance, e.r);
    e.specialEndY = clampH(e.y + e.specialDy * e.specialDistance, e.r);
    if (Math.hypot(e.specialEndX - e.x, e.specialEndY - e.y) < wantedDistance - 0.01) e.specialEndsAtWall = true;
    if (terrainOn()) {
      const steps = Math.max(1, Math.ceil(e.specialDistance / 6));
      let last = 0;
      for (let i = 1; i <= steps; i++) {
        const travel = e.specialDistance * i / steps;
        const x = e.specialStartX + e.specialDx * travel, y = e.specialStartY + e.specialDy * travel;
        if (!TerrainRuntime.canOccupy(x, y, e.r)) { e.specialEndsAtWall = true; break; }
        last = travel; e.specialEndX = x; e.specialEndY = y;
      }
      e.specialDistance = last;
    } else e.specialDistance = Math.hypot(e.specialEndX - e.x, e.specialEndY - e.y);
    if (e.type === 'plane') { e.vx = e.specialDx; e.vy = e.specialDy; }
  }
  e.swingCd = enemyAttackDelay(); e.attackCount++; e.faceA = e.specialA;
}
function specialSweepHit(e, oldX, oldY) {
  const dx = e.x - oldX, dy = e.y - oldY, len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((player.x - oldX) * dx + (player.y - oldY) * dy) / len2)) : 0;
  return Math.hypot(player.x - (oldX + dx * t), player.y - (oldY + dy * t)) < e.r + player.r;
}
function rageSectorHit(e) {
  const cfg = BATTLE.specialAttacks.rage, dx = player.x - e.x, dy = player.y - e.y;
  const d = Math.hypot(dx, dy);
  let da = Math.atan2(dy, dx) - e.specialA;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  // 与画面严格一致：只判角色中心，不用角色半径把扇区向外扩。
  return d < cfg.range && Math.abs(da) < cfg.arc / 2;
}
function updateRageCombo(e, dt, cfg) {
  const total = specialAttackTotal('rage'), previous = e.specialElapsed;
  const elapsed = Math.min(total, previous + dt), activeSpan = cfg.swipes * cfg.active + (cfg.swipes - 1) * cfg.gap;
  e.specialElapsed = elapsed; e.specialT = Math.max(0, total - elapsed);
  // 即使单帧跨过多次挥击，也逐段检查；整套动作只结算一次伤害。
  for (let i = 0; i < cfg.swipes; i++) {
    const start = cfg.windup + i * (cfg.active + cfg.gap), end = start + cfg.active;
    if (elapsed <= start || previous >= end) continue;
    e.specialPhase = 'active'; e.rageSwipe = i;
    if (typeof DiveCounterRuntime !== 'undefined') DiveCounterRuntime.proximity(e.x, e.y, cfg.range);
    if (reflectMeleeSwing(e)) return;
    if (!e.swingDamage && rageSectorHit(e)) {
      e.swingDamage = true;
      addHostileInk(e.x, e.y, 3, Math.max(18, e.r * 0.8), e.id);
      hurtPlayer(e.dmg, 'enemy', e);
    }
  }
  if (e.specialT <= 0) { e.specialPhase = ''; e.specialKind = ''; return; }
  if (elapsed < cfg.windup) { e.specialPhase = 'windup'; e.rageSwipe = -1; }
  else if (elapsed < cfg.windup + activeSpan) {
    const local = elapsed - cfg.windup, index = Math.min(cfg.swipes - 1, Math.floor(local / (cfg.active + cfg.gap)));
    e.rageSwipe = index; e.specialPhase = local - index * (cfg.active + cfg.gap) < cfg.active ? 'active' : 'gap';
  } else { e.specialPhase = 'recover'; e.rageSwipe = cfg.swipes - 1; }
}
function updateSpecialMelee(e, dt) {
  const cfg = BATTLE.specialAttacks[e.type];
  if (e.specialT <= 0) {
    e.swingCd -= dt;
    const d = Math.hypot(player.x - e.x, player.y - e.y);
    if (e.swingCd <= 0 && d < cfg.trigger && canEnemyAttack()) startSpecialMelee(e, d);
    return;
  }
  if (e.type === 'rage') { updateRageCombo(e, dt, cfg); return; }
  const total = cfg.windup + cfg.active + cfg.recover;
  const previous = e.specialElapsed;
  let elapsed = Math.min(total, previous + dt);
  const activeBefore = Math.max(0, Math.min(previous, cfg.windup + cfg.active) - cfg.windup);
  const activeAfter = Math.max(0, Math.min(elapsed, cfg.windup + cfg.active) - cfg.windup);
  const activeDt = Math.max(0, activeAfter - activeBefore);
  e.specialElapsed = elapsed; e.specialT = Math.max(0, total - elapsed);
  e.specialPhase = elapsed < cfg.windup ? 'windup' : elapsed < cfg.windup + cfg.active ? 'active' : 'recover';
  if (activeDt > 0) {
    const oldX = e.x, oldY = e.y;
    const travel = Math.min(cfg.speed * activeDt, Math.max(0, e.specialDistance - e.specialTravel));
    const nx = e.x + e.specialDx * travel, ny = e.y + e.specialDy * travel;
    const blocked = terrainOn() && !TerrainRuntime.canOccupy(nx, ny, e.r);
    if (!blocked) {
      e.x = clampW(nx, e.r); e.y = clampH(ny, e.r);
      e.specialTravel += Math.hypot(e.x - oldX, e.y - oldY);
      e.walk += activeDt * (e.type === 'spider' ? 24 : 14);
      if (typeof DiveCounterRuntime !== 'undefined') DiveCounterRuntime.proximity(e.x, e.y, e.r + player.r);
      const parried = reflectMeleeSwing(e);
      if (!parried && !e.swingDamage && specialSweepHit(e, oldX, oldY)) {
        e.swingDamage = true;
        addHostileInk(e.x, e.y, 3, Math.max(18, e.r * 0.8), e.id);
        hurtPlayer(e.dmg, 'enemy', e);
      }
    }
    if (blocked || e.specialTravel >= e.specialDistance - 0.01) {
      if (blocked || e.specialEndsAtWall) {
        e.specialWallHit = true;
        sparks.push({ x: e.x + e.specialDx * e.r, y: e.y + e.specialDy * e.r, t: 0.2, color: DARK });
        addHostileInk(e.x, e.y, 3, Math.max(18, e.r), e.id);
      }
      // 到达路径终点或撞墙后立即进入硬直，不再沿墙滑行造成预警外命中。
      e.specialElapsed = cfg.windup + cfg.active;
      e.specialT = cfg.recover; e.specialPhase = 'recover';
    }
  }
  if (e.specialT <= 0) { e.specialPhase = ''; e.specialKind = ''; }
}
function crossSwingHit(e, target, pad = 0) {
  const range = enemySwingRange(e), dx = target.x - e.x, dy = target.y - e.y;
  for (const side of [-1, 1]) {
    const a = e.swingA + side * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    const along = dx * ca + dy * sa, across = Math.abs(-dx * sa + dy * ca);
    if (Math.abs(along) < range && across < 14 + pad) return true;
  }
  return false;
}
function updateMeleeSwing(e, dt) {
  const range = enemySwingRange(e);
  const d = Math.hypot(player.x - e.x, player.y - e.y);
  e.swingCd -= dt;
  if (e.swingT > 0) {
    e.swingT = Math.max(0, e.swingT - dt);
    if (e.swingT > 0 && e.swingT <= BATTLE.melee.active) {
      if (!e.swingHit) {
        e.swingHit = true;
        addHostileInk(e.x, e.y, 3, Math.max(18, e.r * 0.8), e.id);
      }
      // 墨底游与四色使用各自的攻击接近判定；潜墨不弹反，也不取消敌方挥击。
      if (typeof DiveCounterRuntime !== 'undefined') DiveCounterRuntime.proximity(e.x, e.y, range);
      // 命中圈持续期间逐帧检测，后按吸墨也能弹反；每次挥击仍只伤害一次
      const parried = reflectMeleeSwing(e);
      // 固定红区只判角色中心，避免红圈外再出现一圈隐形伤害；实体冲撞仍计体积。
      const hit = e.swingUnparryable ? crossSwingHit(e, player) : d < range;
      if (!parried && !e.swingDamage && hit) {
        e.swingDamage = true;
        if (e.swingUnparryable && player.absorbT > 0) unparryableFeedback(player.x, player.y);
        hurtPlayer(e.dmg, 'enemy', e);
      }
    }
  } else if (e.swingCd <= 0 && d < range + player.r + BATTLE.melee.triggerExtra) {
    const heavy = e.type === 'scissors' && (e.attackCount + 1) % 3 === 0;
    if (!canEnemyAttack(heavy)) return;
    e.swingCd = enemyAttackDelay(); e.swingT = BATTLE.melee.total; e.swingHit = false; e.swingDamage = false;
    e.attackCount++; e.swingUnparryable = heavy;
    e.swingUnparryNoticed = false;
    e.swingA = Math.atan2(player.y - e.y, player.x - e.x);
  }
}
function isRangedEnemyType(type) {
  return !!(ENEMY_DEFS[type] && ['shoot', 'lob', 'ring'].includes(ENEMY_DEFS[type].attack));
}
function meleeEnemyCap() {
  const rule = BATTLE.spawning;
  return rule.baseMelee + Math.floor((curSt() - 1) / rule.stagesPerTier) * rule.perTier;
}
function rangedEnemyCap() {
  return Math.floor(meleeEnemyCap() * BATTLE.spawning.rangedRatio);
}
function normalEnemyCap(kind) {
  if (kind === 'melee') return meleeEnemyCap();
  if (kind === 'ranged') return rangedEnemyCap();
  return meleeEnemyCap() + rangedEnemyCap();
}
function normalEnemyCount(kind) {
  let count = 0;
  for (const e of enemies) {
    if (e.boss || e.dead) continue;
    if (!kind || (isRangedEnemyType(e.type) ? 'ranged' : 'melee') === kind) count++;
  }
  return count;
}
function canSpawnEnemyType(type) {
  const kind = isRangedEnemyType(type) ? 'ranged' : 'melee';
  return normalEnemyCount(kind) < normalEnemyCap(kind);
}
function pickNormalEnemyType(pool) {
  // 保留近战/远程原有的数量权重，只在远程内部重分配：喷墨类合计 20%，其余合计 80%。
  const ranged = pool.filter(k => isRangedEnemyType(k));
  const lob = ranged.filter(k => ENEMY_DEFS[k].attack === 'lob');
  if (!ranged.length || !lob.length || lob.length === ranged.length) return pool[Math.floor(Math.random() * pool.length)];
  const otherCount = ranged.length - lob.length, share = BATTLE.spawning.inkLobRangedShare;
  let roll = Math.random() * pool.length;
  for (const type of pool) {
    let weight = 1;
    if (isRangedEnemyType(type)) weight = ranged.length * (ENEMY_DEFS[type].attack === 'lob' ? share / lob.length : (1 - share) / otherCount);
    roll -= weight;
    if (roll < 0) return type;
  }
  return pool[pool.length - 1];
}
function spawnEnemy(typeOverride, x, y) {
  const t = gameTime;
  // 已满类别直接退出随机池，避免远程满员后刷怪空转或反向挤占近战名额。
  const normalPool = Object.keys(ENEMY_DEFS).filter(k => !ENEMY_DEFS[k].elite && t >= ENEMY_DEFS[k].after && canSpawnEnemyType(k));
  const elitePool = Object.keys(ENEMY_DEFS).filter(k => ENEMY_DEFS[k].elite && t + (player.metaEliteEarly || 0) >= ENEMY_DEFS[k].after && canSpawnEnemyType(k));
  let type = typeOverride || (normalPool.length ? pickNormalEnemyType(normalPool) : 'stick');
  // 精英约 4.5% 概率替换本次普通刷怪；编队指定怪物时不随机替换
  if (!typeOverride && elitePool.length && Math.random() < 0.045) type = elitePool[Math.floor(Math.random() * elitePool.length)];
  if (!canSpawnEnemyType(type)) return;
  const a = Math.random() * Math.PI * 2, d = 430 + Math.random() * 120;
  const d0 = ENEMY_DEFS[type], grown = scaledEnemyStats(d0);
  const st = curSt();
  const e = {
    id: nextId++, type, name: d0.name, elite: !!d0.elite, swarm: !!d0.swarm,
    x: clampW(x === undefined ? player.x + Math.cos(a) * d : x, 20),
    y: clampH(y === undefined ? player.y + Math.sin(a) * d : y, 20),
    r: d0.r, hp: grown.hp, sp: d0.sp, dmg: grown.dmg, xp: d0.xp + st,
    walk: Math.random() * 6, hitCd: 0, flash: 0, squash: 0, dotT: 0, dotDps: 0,
    vx: 0, vy: 0, kbx: 0, kby: 0
  };
  e.maxhp = e.hp; e.baseMaxHp = e.maxhp; e.baseR = e.r; e.baseDmg = e.dmg; e.ink = 0;
  terrainSafe(e, player);
  initEnemyCombat(e, d0);
  e.inkCd = 1 + Math.random() * 1.5;
  e.trailX = e.x; e.trailY = e.y;
  if (type === 'plane') {
    const aa = Math.atan2(player.y - e.y, player.x - e.x);
    e.vx = Math.cos(aa); e.vy = Math.sin(aa);
  }
  enemies.push(e);
}
function spawnHorde() {
  const form = hordeIndex++ % 3, late = gameTime >= 90;
  const baseCount = gameTime < 30 ? 10 : (late ? 28 : 16);
  const n = Math.max(1, Math.round(baseCount * (BATTLE.spawning.hordeSizeMul ?? 1)));
  const a = Math.random() * Math.PI * 2, fx = Math.cos(a), fy = Math.sin(a), px = -fy, py = fx;
  let type = 'doodle', label = '涂鸦人潮涌过来了！';
  if (form === 1 && gameTime >= 35) { type = 'spider'; label = '墨线蜘蛛从四周围拢！'; }
  if (form === 2 && gameTime >= 140) { type = 'plane'; label = '纸飞机编队冲进纸面！'; }
  for (let i = 0; i < n; i++) {
    let x, y;
    if (form === 1) {   // 包围圈
      const aa = i / n * Math.PI * 2 + a, d = 290 + (i % 3) * 24;
      x = player.x + Math.cos(aa) * d; y = player.y + Math.sin(aa) * d;
    } else if (form === 2) {   // V 字编队
      const row = Math.floor(i / 2) + 1, side = i % 2 ? 1 : -1;
      x = player.x + fx * (430 + row * 22) + px * side * row * 24;
      y = player.y + fy * (430 + row * 22) + py * side * row * 24;
    } else {   // 多排人潮
      const row = Math.floor(i / 5), col = i % 5;
      x = player.x + fx * (430 + row * 30) + px * (col - 2) * 28;
      y = player.y + fy * (430 + row * 30) + py * (col - 2) * 28;
    }
    spawnEnemy(type, x, y);
  }
  if (hordeIndex % 4 === 0 && gameTime >= 100) {
    const elites = Object.keys(ENEMY_DEFS).filter(k => ENEMY_DEFS[k].elite && gameTime + (player.metaEliteEarly || 0) >= ENEMY_DEFS[k].after);
    if (elites.length) spawnEnemy(elites[Math.floor(Math.random() * elites.length)], player.x + fx * 400, player.y + fy * 400);
  }
  toast(label);
}
/* ---------- Boss（三种原型：charger 冲刺 / caster 龙息陨石 / blob 弹幕召唤） ---------- */
function spawnBoss(st) {
  // Boss 登场直接撤走所有小怪与敌方弹幕，不触发击杀、经验或掉落结算。
  enemies = enemies.filter(e => e.boss && !e.dead);
  ebullets = []; hazards = [];
  const def = BOSS_DEFS[st - 1], band = enemyStageBalance(st);
  const densityHpMul = st === 1 ? (ENEMY_GROWTH.firstBossHpMul ?? 1) : (ENEMY_GROWTH.bossHpMul ?? 1);
  const a = Math.random() * Math.PI * 2;
  const e = {
    id: nextId++, type: def.creatureId || 'boss', boss: true, arch: def.arch, stage: st, hexapod: def.hexapod || null,
    name: def.name, r: def.r,
    hp: def.hp * 1.1 * (typeof BOSS_HP_MUL !== 'undefined' ? BOSS_HP_MUL : 1) * band.bossHp * densityHpMul,
    sp: def.sp, dmg: Math.round(def.dmg * ENEMY_GROWTH.dmgBase * band.bossDmg + 1e-6), xp: 20 + st * 6,
    x: clampW(player.x + Math.cos(a) * 400, def.r + 20), y: clampH(player.y + Math.sin(a) * 400, def.r + 20),
    walk: 0, hitCd: 0, flash: 0, squash: 0, dotT: 0, dotDps: 0,
    vx: 0, vy: 0, kbx: 0, kby: 0,
    mode: 'chase', modeT: 2.5, chargeDx: 0, chargeDy: 0, summonT: 5,
    breathCd: 3.5, meteorCd: 2, ringCd: 2, sumCd: 4, phase: 1
  };
  e.maxhp = e.hp; e.baseMaxHp = e.maxhp; e.baseR = e.r; e.baseDmg = e.dmg; e.ink = 0;
  terrainSafe(e, player);
  if (e.stage === 1 && typeof BossHuntRuntime !== 'undefined') BossHuntRuntime.init(e);
  else if (e.stage === 2 && typeof BossTapeRuntime !== 'undefined') BossTapeRuntime.init(e);
  else if (typeof BossStandardRuntime !== 'undefined') BossStandardRuntime.init(e);
  enemies.push(e);
  crumpleT = 0.7; shakeT = 0.5;
  toast('纸面被揉皱了…… ' + def.name + ' 爬了出来！');
}
function summonMob(type, x, y) {
  if (!canSpawnEnemyType(type)) return null;
  const d0 = ENEMY_DEFS[type], grown = scaledEnemyStats(d0);
  const e = {
    id: nextId++, type, name: d0.name, elite: !!d0.elite, x, y,
    r: d0.r, hp: grown.hp, sp: d0.sp, dmg: grown.dmg, xp: d0.xp + curSt(),
    walk: Math.random() * 6, hitCd: 0, flash: 0, squash: 0, dotT: 0, dotDps: 0, vx: 0, vy: 0, kbx: 0, kby: 0
  };
  e.maxhp = e.hp; e.baseMaxHp = e.maxhp; e.baseR = e.r; e.baseDmg = e.dmg; e.ink = 0;
  terrainSafe(e, player);
  initEnemyCombat(e, d0);
  enemies.push(e);
  return e;
}
function spawnInkShade(skillId) {
  const a = Math.random() * Math.PI * 2;
  const e = summonMob('rage', clampW(player.x + Math.cos(a) * 170, 20), clampH(player.y + Math.sin(a) * 170, 20));
  if (!e) return false;
  e.shade = true; e.shadeSkill = skillId; e.name = '墨债·' + SKILL_DEFS[skillId].name;
  e.sp = 92; e.shadeCd = 1.1; e.xp = 5;
  e.hp = e.maxhp = e.maxhp * 1.35; e.baseMaxHp = e.maxhp;
  toast('墨债成形：' + SKILL_DEFS[skillId].name + ' 被复制了！');
  return true;
}
function updateInkShade(e, dt) {
  const pa = Math.atan2(player.y - e.y, player.x - e.x);
  if (terrainOn()) TerrainRuntime.navigate(e, player.x, player.y, e.sp, dt);
  else { e.x += Math.cos(pa) * e.sp * dt; e.y += Math.sin(pa) * e.sp * dt; }
  e.walk += dt * 10;
  e.shadeCd -= dt;
  if (e.shadeCd > 0) return;
  e.shadeCd = 2.6;
  const tags = SKILL_TAGS[e.shadeSkill] || ['strike'];
  if (tags.includes('proj')) {
    for (let i = -1; i <= 1; i++) ebullets.push({ x: e.x, y: e.y, vx: Math.cos(pa + i * 0.22) * 185,
      vy: Math.sin(pa + i * 0.22) * 185, dmg: Math.round(e.dmg * 0.65), life: 3.2, sourceId: e.id });
  } else if (tags.includes('area')) {
    hazards.push({ kind: 'meteor', x: player.x, y: player.y, r: 52, delay: 0.75,
      dmg: Math.round(e.dmg * 0.8), t: 0.35, done: false });
  } else {
    hazards.push({ kind: 'meteor', x: e.x, y: e.y, r: 68, delay: 0.5,
      dmg: Math.round(e.dmg * 0.9), t: 0.35, done: false });
  }
}
function controlledBossRuntime(e) {
  if (!e.huntBoss) return null;
  if (e.bossAI === 'tape') return typeof BossTapeRuntime !== 'undefined' ? BossTapeRuntime : null;
  if (e.bossAI === 'standard') return typeof BossStandardRuntime !== 'undefined' ? BossStandardRuntime : null;
  return typeof BossHuntRuntime !== 'undefined' ? BossHuntRuntime : null;
}
function updateBoss(e, dt) {
  const controlled = controlledBossRuntime(e);
  if (controlled) { controlled.update(e, dt); return; }
  const pa = Math.atan2(player.y - e.y, player.x - e.x);
  if (e.phase === 1 && e.hp < e.maxhp * (player.metaBossPhaseAt || 0.5)) {
    e.phase = 2; e.sp *= 1.35; crumpleT = 0.7; shakeT = 0.5;
    toast(e.name + ' 暴走了！线条开始崩坏！');
  }
  const rate = (e.phase === 2 ? 0.6 : 1) * (player.metaEnemyAttackMul || 1);
  e.walk += dt * 5;
  if (e.arch === 'charger') {
    e.modeT -= dt; e.summonT -= dt;
    if (e.mode === 'chase') {
      e.x += Math.cos(pa) * e.sp * dt; e.y += Math.sin(pa) * e.sp * dt;
      if (e.modeT <= 0) { e.mode = 'aim'; e.modeT = 0.55; }
    } else if (e.mode === 'aim') {
      e.chargeDx = Math.cos(pa); e.chargeDy = Math.sin(pa);
      if (e.modeT <= 0) { e.mode = 'charge'; e.modeT = 0.7; shakeT = Math.max(shakeT, 0.15); }
    } else if (e.mode === 'charge') {
      const chargeSp = e.elSpBeforeFrost || e.sp;   // 冲锋属于攻击，不使用冰冻后的移动速度
      e.x += e.chargeDx * chargeSp * 6 * dt; e.y += e.chargeDy * chargeSp * 6 * dt;
      if (e.modeT <= 0) { e.mode = 'chase'; e.modeT = (3 + Math.random() * 1.5) * rate; }
    }
    const summonType = e.stage >= 5 ? 'rage' : 'stick';
    if (e.summonT <= 0 && canSpawnEnemyType(summonType)) {
      e.summonT = 7 * rate;
      for (let i = 0; i < 4; i++) {
        const aa = i / 4 * Math.PI * 2 + Math.random();
        summonMob(summonType, e.x + Math.cos(aa) * (e.r + 26), e.y + Math.sin(aa) * (e.r + 26));
      }
    }
  } else if (e.arch === 'caster') {
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    const want = 200;
    const mv = dist > want + 30 ? e.sp : (dist < want - 40 ? -e.sp * 0.7 : 0);
    e.x += Math.cos(pa) * mv * dt; e.y += Math.sin(pa) * mv * dt;
    e.x += Math.cos(pa + Math.PI / 2) * 32 * dt; e.y += Math.sin(pa + Math.PI / 2) * 32 * dt;
    e.breathCd -= dt; e.meteorCd -= dt;
    if (e.breathCd <= 0) {
      e.breathCd = 6.5 * rate;
      hazards.push({ kind: 'cone', x: e.x, y: e.y, ang: pa, arc: 0.75, range: 300, delay: 0.9, dmg: Math.round(e.dmg * 0.9), t: 0.6, done: false, sourceId: e.id });
    }
    if (e.meteorCd <= 0) {
      e.meteorCd = (e.phase === 2 ? 2.2 : 3.2);
      const n = (e.phase === 2 ? 7 : 5) + Math.floor(e.stage / 3);
      for (let i = 0; i < n; i++) {
        hazards.push({
          kind: 'meteor', x: player.x + (Math.random() - 0.5) * 340, y: player.y + (Math.random() - 0.5) * 340,
          r: 46, delay: 0.85 + Math.random() * 0.4, dmg: Math.round(e.dmg * 0.7), t: 0.35, done: false, sourceId: e.id
        });
      }
    }
  } else {  // blob：慢速逼近 + 环形墨弹 + 召唤蜘蛛
    e.x += Math.cos(pa) * e.sp * dt; e.y += Math.sin(pa) * e.sp * dt;
    e.ringCd -= dt; e.sumCd -= dt;
    if (e.ringCd <= 0) {
      e.ringCd = 3.4 * rate;
      const n = 8 + e.stage;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + e.walk;
        ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 135, vy: Math.sin(a) * 135, dmg: Math.round(e.dmg * 0.55), life: 3.2, sourceId: e.id });
      }
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2 + e.walk;
        addHostileInk(e.x + Math.cos(a) * (e.r + 42), e.y + Math.sin(a) * (e.r + 42), 12 + e.stage, 32, e.id);
      }
    }
    if (e.sumCd <= 0 && canSpawnEnemyType('spider')) {
      e.sumCd = 6 * rate;
      for (let i = 0; i < 3; i++) summonMob('spider', e.x + (Math.random() - 0.5) * 80, e.y + (Math.random() - 0.5) * 80);
    }
  }
}
function xpForNextLevel(level) {
  // 页内逐级增加、翻页提高经验预算：保留前期节奏，降低后期三选一频率。
  const page = Math.floor((level - 1) / 10), local = (level - 1) % 10;
  return 26 + local * 9 + page * 30;
}
function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; kills++;
  killChain++; killChainT = 1.25;
  if (killChain === 10 || killChain === 25 || killChain === 50 || killChain === 100) toast(killChain + ' 连擦！');
  if (killChain % 10 === 0) shakeT = Math.max(shakeT, 0.09);
  if (e.boss) {
    // Boss 只补足当前一级，不再额外散落经验珠，也不把超额经验滚到下一级
    player.xp = player.xpNext;
  } else {
    const earlyXpMul = curSt() <= BATTLE.progression.earlyXpStages ? BATTLE.progression.earlyXpMul : 1;
    let xpGain = e.xp * player.xpMul * earlyXpMul;
    player.xp += xpGain;
  }
  // 击杀爆开己方墨迹：输出会转化为下一片可潜行、补墨的领地
  const deathCol = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
  addInkStain(e.x, e.y, e.boss ? 12 : 3, e.boss ? 55 : 23, deathCol, false, true);
  if (e.type === 'inksac') addHostileInk(e.x, e.y, 35, 55, e.id);
  // 截墨已移除：既有墨迹和存活敌弹的后续轨迹仍归敌方；上面的死亡爆墨是独立的新笔触。
  if (e.ink > 0) {   // 养肥后击杀：返还大部分墨量，并产生一次墨爆
    const amount = e.ink; e.ink = 0;
    const gained = refundInk(amount * 0.7);
    addPlayerInkFloat(gained, PURPLE);
    erupts.push({ x: e.x, y: e.y, delay: 0.05, dmg: 12 + amount * 2.2, r: 45 + amount * 0.8,
      c: { col: PURPLE }, done: false, t: 0 });
  }
  if (e.boss) {
    shakeT = 0.5;
    const bossTest = typeof window !== 'undefined' && window.__metaRuntime && window.__metaRuntime.run && window.__metaRuntime.run.mode === 'bossTest';
    // 正式 Boss 必掉 1 枚角色墨章；仍须靠近拾取，练习与搜打撤提前返回也不会漏掉规则。
    if (!bossTest) spawnCharacterTokenDrop(e);
    if (window.ExtractionRuntime && ExtractionRuntime.active()) { ExtractionRuntime.onBossKilled(e); return; }
    // 局内不再投放装备；Boss 仅由套装系统投放永久制作材料。
    if (!bossTest && typeof BossSetRuntime !== 'undefined') BossSetRuntime.spawnBossRewards(e);
    if (bossTest) { crumpleT = 0.8; state = 'win'; }
    else if (e.stage >= BOSS_DEFS.length) { finalRewardsPending = true; toast('新篇章完成 · 拾取地面战利品后完成本局'); }
    else toast(e.name + ' 被涂掉了！第 ' + e.stage + ' 页通过！');
    return;
  }
  erases.push({ x: e.x, y: e.y, r: e.r, t: 0.28, seed: e.id });
  if (erases.length > 140) erases.shift();
}
let damageStats = Object.create(null);
const DAMAGE_SOURCE_NAMES = Object.freeze({
  surge: '墨潮', absorb: '吸墨／弹反', dive: '潜墨',
  colorSlash: '采墨斩', colorSword: '背剑副击', surgeThunder: '墨潮·雷链',
  ink: '落笔墨迹', other: '其他'
});
function damageSourceName(id) {
  return (SKILL_DEFS[id] && SKILL_DEFS[id].name) || DAMAGE_SOURCE_NAMES[id] || id;
}
function damageSourceColor(id) {
  if (id === 'other' || id === 'ink') return GRAY;
  if (id === 'colorSword') return PURPLE;
  if (id === 'surgeThunder') return ATTR_COLOR.thunder;
  return attrOf(id);
}
function recordSkillDamage(skillId, amount) {
  if (!(amount > 0)) return;
  const id = skillId || 'other';
  damageStats[id] = (damageStats[id] || 0) + amount;
}
function addEnemyDamageFloat(e, dmg, crit, hitCol, weakFloat, skillId) {
  const color = hitCol || INK;
  if (!weakFloat) {
    floats.push({ x: e.x + (Math.random() - 0.5) * 40, y: e.y - e.r - 8 - Math.random() * 18,
      txt: Math.round(dmg) + (crit ? '!' : ''), t: 0.7, color, crit, weak: false });
    return;
  }
  const key = 'dot:' + e.id + ':' + (skillId || 'other'), now = gameTime;
  let merged = null;
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    if (f.mergeKey === key && f.mergeUntil >= now) { merged = f; break; }
  }
  if (merged) {
    merged.mergeAmount += dmg;
    merged.crit = merged.crit || !!crit;
    merged.txt = Math.round(merged.mergeAmount) + (merged.crit ? '!' : '');
    merged.t = 0.45; merged.mergeUntil = now + 0.3;
    merged.x = e.x; merged.y = e.y - e.r - 8;
    return;
  }
  floats.push({ x: e.x, y: e.y - e.r - 8, txt: Math.round(dmg) + (crit ? '!' : ''),
    t: 0.45, color, crit, weak: true, mergeKey: key, mergeAmount: dmg, mergeUntil: now + 0.3 });
}
function hurtEnemy(e, dmg, dotDps, sx, sy, vuln, critAdd, bossMul, hitCol, weakFloat, skillId) {
  if (e.dead) return;
  if (skillId === 'absorb') dmg *= player.absorbDmgMul || 1;
  else if (skillId === 'surge') dmg *= player.surgeDmgMul || 1;
  if (player.taken.inkpower && playerOnOwnInk()) dmg *= BATTLE.traits.inkDamageMul;
  if (e.vulnT > 0) dmg *= 1 + e.vuln;   // 破绽标记：受伤加深
  if (e.areaVulnT > 0) dmg *= 1 + e.areaVuln;   // 纸面浸透：区域易伤
  if (e.boss && bossMul) dmg *= 1 + bossMul;    // 压纸重涂：对 Boss 加伤
  if (e.hexapod === 'turtle') {
    const ax = sx === undefined ? player.x : sx, ay = sy === undefined ? player.y : sy;
    const aa = Math.atan2(ay - e.y, ax - e.x), front = Math.abs(Math.atan2(Math.sin(aa - (e.faceA || 0)), Math.cos(aa - (e.faceA || 0)))) < Math.PI / 2;
    if (front) dmg *= e.phase === 1 ? 0.55 : 0.8; // 背甲正面减伤，二阶段开裂后减弱
  }
  if (e.huntBoss && (e.huntMode === 'fatigue' || e.huntMode === 'down')) dmg *= 1.2;
  if (vuln) { e.vuln = vuln; e.vulnT = 2; }
  let crit = false;
  const critChance = player.crit + player.eqCrit + (critAdd || 0);
  const critMul = hasItem('glove') ? 2.5 : 2;
  if (critChance > 0 && Math.random() < critChance) { dmg *= critMul; crit = true; }
  const chargePoise = e.boss && typeof BossStandardRuntime !== 'undefined' && BossStandardRuntime.isCharge(e, true);
  recordSkillDamage(skillId, Math.min(Math.max(0, e.hp), dmg));
  e.hp -= dmg; e.flash = 0.12; e.squash = chargePoise ? 0 : SQUASH_T;
  const kx = e.x - (sx === undefined ? player.x : sx);
  const ky = e.y - (sy === undefined ? player.y : sy);
  const kd = Math.hypot(kx, ky) || 1;
  const kbMul = e.boss ? 0.1 : (e.elite ? 0.35 : 1);
  if (chargePoise) { e.kbx = 0; e.kby = 0; }
  else if (!(e.parryKbT > 0)) {
    e.kbx = kx / kd * KNOCK_V * kbMul; e.kby = ky / kd * KNOCK_V * kbMul;
  }
  if (dotDps) { e.dotDps = Math.max(e.dotDps, dotDps); e.dotT = 3; e.dotSkill = skillId || 'other'; }
  sparks.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r, t: 0.18, color: hitCol || INK });
  addEnemyDamageFloat(e, dmg, crit, hitCol, weakFloat, skillId);
  const controlled = controlledBossRuntime(e);
  if (controlled && e.hp > 0 && controlled.onDamage) controlled.onDamage(e, sx, sy, dmg);
  if (e.hp <= 0) killEnemy(e);
}
// 范围/打击统一命中结算；双标签技能可同时获得两系辅助，纯范围技能不吃打击加成
function areaHit(e, dmg, c, sx, sy, zoneR, dist) {
  if (!c || e.dead) return;
  const rawDmg = dmg;
  dmg *= 1 + (c.admg || 0);
  if (c.core && zoneR && dist !== undefined && dist < zoneR * 0.5) dmg *= 1 + c.core;
  if (c.strike) {
    dmg *= 1 + (c.sdmg || 0);
    if (c.firstblood && e.maxhp && e.hp >= e.maxhp) dmg *= 1 + c.firstblood;
    if (c.counter && player.hurtBoostT > 0) dmg *= 1 + c.counter;
    if (c.combo) {
      e.comboN = e.comboT > 0 ? Math.min(5, (e.comboN || 0) + 1) : 1;
      e.comboT = 2;
      dmg *= 1 + c.combo * Math.max(0, e.comboN - 1);
    }
  }
  if (c.soak) { e.areaVuln = c.soak; e.areaVulnT = 0.6; }
  if (c.stain) { e.stainDps = dmg * 0.6; e.stainT = 1 + c.stain; e.stainSkill = c.hadesSkill || 'other'; }
  if (c.strike && c.followup) {
    followups.push({ e, t: 0.4, dmg: rawDmg * c.followup, c: Object.assign({}, c, { followup: 0 }), sx, sy });
  }
  hurtEnemy(e, dmg, dmg * (c.dot || 0), sx, sy, c.vuln, c.strike ? c.scrit : 0, c.bossMul, c.col, false, c.hadesSkill, c.paperSource, c.paperProxy, c.colorCastId);
  if (c.strike && c.shock && !e.dead) {
    e.kbx *= 1 + c.shock; e.kby *= 1 + c.shock;
    if (!e.boss) e.stunT = Math.max(e.stunT || 0, c.shock * 0.4);   // 0.2 秒/级
  }
  if (c.strike && c.leech && player.leechN < 3) {
    const heal = player.maxhp * c.leech;
    player.leechN++;
    const before = player.hp;
    player.hp = Math.min(player.maxhp, player.hp + heal);
    addPlayerHealFloat(player.hp - before);
  }
}
function isInkEater(e) { return e.type === 'leech' || e.type === 'inkthief'; }
function updateInkEater(e, dt) {
  if (e.ink >= 60 || !inkPaintedCount) return false;
  const terrain = terrainOn();
  const usableTarget = (x, y) => {
    const rejected = e.inkReject && gameTime < e.inkReject.until
      && Math.abs(e.inkReject.x - x) < 1 && Math.abs(e.inkReject.y - y) < 1;
    // 洞口和未涂墨的翘起区域不能成为吸墨怪的移动终点。
    return !rejected && (!terrain || TerrainRuntime.canOccupy(x, y, e.r));
  };
  let target = e.inkTarget;
  if (target && inkCellAt(target.x, target.y).owner && usableTarget(target.x, target.y))
    target.d = Math.hypot(target.x - e.x, target.y - e.y);
  else { target = nearestInkCell(e.x, e.y, 500, usableTarget); e.inkTarget = target; }
  // 没有能吃到的墨迹时交还 AI 控制权，本帧直接转为追逐玩家。
  if (!target) return false;
  const d = target.d || 1;
  const slowFactor = e.colorSlowT > 0 ? 0.4 : (e.slowT > 0 ? 0.5 : 1);
  let navigation = null;
  if (terrain) navigation = TerrainRuntime.navigate(e, target.x, target.y, e.sp * slowFactor, dt);
  else {
    e.x += (target.x - e.x) / d * e.sp * slowFactor * dt;
    e.y += (target.y - e.y) / d * e.sp * slowFactor * dt;
  }
  if (navigation && navigation.stuck > 0.7) {
    // 大体型被窄道隔开时暂时放弃该墨迹，避免反复选择同一点而原地卡死。
    e.inkReject = { x: target.x, y: target.y, until: gameTime + 3 };
    e.inkTarget = null;
    return false;
  }
  e.walk += dt * 8;
  if (d < e.r + 12) {
    const amount = Math.min(consumeInkDisk(target.x, target.y, Math.max(12, e.r)), 60 - e.ink);
    e.inkTarget = null;
    e.ink += amount;
    e.maxhp += amount * 4; e.hp += amount * 4; e.dmg += amount * 0.12;
    e.r = Math.min(e.baseR + 10, e.baseR + e.ink * 0.12);
    floats.push({ x: e.x, y: e.y - e.r - 8, txt: '吸墨+' + Math.round(amount), t: 0.8, color: PURPLE, weak: true });
    sparks.push({ x: e.x, y: e.y, t: 0.18, color: PURPLE });
  }
  return true;
}
function drainEnemyInk(e, amount) {
  const drained = Math.min(e.ink || 0, amount);
  if (drained <= 0) return 0;
  e.ink -= drained;
  e.maxhp = Math.max(e.baseMaxHp, e.maxhp - drained * 4); e.hp = Math.min(e.hp, e.maxhp);
  e.dmg = Math.max(e.baseDmg, e.dmg - drained * 0.12);
  e.r = Math.max(e.baseR, e.baseR + e.ink * 0.12);
  return drained;
}
function enemyInkFactor(e) {
  if (inkCircleHas(e.x, e.y, e.r * 0.35, true)) return BATTLE.ink.enemyOwnSpeed;
  if (inkCircleHas(e.x, e.y, e.r * 0.35, false)) return BATTLE.ink.enemyFriendlySpeed;
  return 1;
}
function diveInkCost() {
  const own = playerOnOwnInk();
  let reduction = hasAffix('dive', 'inksaver') ? 0.18 : 0;
  if (!own && hasAffix('dive', 'grayboat')) reduction += 0.25;
  if (hasAffix('dive', 'longbreath')) reduction += Math.min(0.3, Math.floor(player.diveT) * 0.05);
  if (player.hp < player.maxhp * 0.35 && hasAffix('dive', 'lowhpdive')) reduction += 0.25;
  if (player.surgeCharging && hasAffix('surge', 'divesurge')) reduction += 0.35;
  const baseCost = player.characterId === 'dive' ? (own ? 12 : 24) : (own ? BATTLE.dive.ownCost : BATTLE.dive.otherCost);
  return baseCost * Math.max(0.5, 1 - reduction);
}
function convertGrayDisk(x, y, radius) {
  const b = inkGridBounds(x, y, x, y, radius), rr = radius * radius;
  let converted = 0;
  for (let gy = b.y0; gy <= b.y1; gy++) for (let gx = b.x0; gx <= b.x1; gx++) {
    const wx = WORLD_L + (gx + 0.5) * INK_CELL - x, wy = WORLD_T + (gy + 0.5) * INK_CELL - y;
    if (wx * wx + wy * wy > rr) continue;
    const i = gy * INK_GW + gx; if (inkOwner[i] !== 2) continue;
    inkOwner[i] = 1; inkAmount[i] = 1; inkPulse[i] = 0; syncInkPixel(i); converted++;
  }
  if (converted) {
    putInkRegion(friendlyInkLayer, b.x0, b.y0, b.x1, b.y1);
    putInkRegion(hostileInkLayer, b.x0, b.y0, b.x1, b.y1);
  }
  return converted;
}
function enterDive() {
  player.diving = true; player.diveT = 0; player.diveSpent = 0; player.diveEntryT = 0.6;
  player.diveEchoDist = 0; player.diveEchoStacks = 0;
  player.lastSeenX = player.x; player.lastSeenY = player.y;
  if (hasAffix('dive', 'divepaint') && gameTime >= player.diveStartCdT) {
    player.diveStartCdT = gameTime + 2;
    for (const a of player.actives) a.t = Math.max(0, a.t - 0.35);
  }
  if (hasAffix('dive', 'freeentry') && gameTime >= player.diveFreeT) { player.diveFreeT = gameTime + 4; player.diveEntryFreeT = 0.45; }
  else player.diveEntryFreeT = 0;
  if (hasAffix('dive', 'decoy') && gameTime >= player.diveDecoyT) {
    player.diveDecoyT = gameTime + 4; diveDecoys.push({ x: player.x, y: player.y, t: 1.5 });
  }
  if (hasAffix('dive', 'entrywash') && gameTime >= player.diveWashT) {
    player.diveWashT = gameTime + 2;
    const covered = convertGrayDisk(player.x, player.y, 65 * player.radMul);
    chargeTurf(5); if (covered) chargeTurf(10);
    novas.push({ x: player.x, y: player.y, t: 0.25, max: 65 * player.radMul, col: inkFriendlyColor });
  }
  toast('潜墨：无敌位移 · 当前耗墨 ' + diveInkCost().toFixed(1) + '/秒');
}
function exitDive() {
  if (!player.diving) return;
  const ox = player.x, oy = player.y;
  player.diving = false;
  player.diveCd = (BATTLE.dive.cooldown || 1) * player.cdMul * (hasAffix('dive', 'fastdive') ? 0.5 : 1);
  if (hasAffix('dive', 'inkrefund')) refundInk(Math.min(12, player.diveSpent * 0.2), player.x, player.y - 28, '余墨');
  if (hasAffix('dive', 'exitburst') && gameTime >= player.diveBurstT) {
    player.diveBurstT = gameTime + 1.5;
    const burstRadius = 75 * player.radMul;
    novas.push({ x: player.x, y: player.y, t: 0.25, max: burstRadius, col: inkFriendlyColor });
    for (const e of enemies) {
      if (e.dead || Math.hypot(e.x - player.x, e.y - player.y) >= burstRadius + e.r) continue;
      hurtEnemy(e, 30 * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaDiveMul || 1), 0, player.x, player.y, 0, 0, 0, inkFriendlyColor, false, 'dive');
      if (!e.dead) { e.kbx *= 2.5; e.kby *= 2.5; e.stunT = Math.max(e.stunT || 0, e.boss ? 0.1 : 0.3); }
    }
  }
  if (hasAffix('dive', 'widetrail') && player.diveEchoStacks > 0) {
    const stacks = Math.min(4, player.diveEchoStacks), echoRadius = 90 * player.radMul;
    novas.push({ x: ox, y: oy, t: 0.3, max: echoRadius, col: inkFriendlyColor });
    floats.push({ x: ox, y: oy - 34, txt: '墨路回响 ×' + stacks, t: 0.7, color: inkFriendlyColor, crit: stacks === 4, weak: true });
    for (const e of enemies) if (!e.dead && Math.hypot(e.x - ox, e.y - oy) < echoRadius + e.r)
      hurtEnemy(e, 20 * stacks * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaDiveMul || 1), 0, ox, oy, 0, 0, 0, inkFriendlyColor, false, 'dive');
  }
  player.diveEchoDist = 0; player.diveEchoStacks = 0;
  if (hasAffix('dive', 'ambush')) player.itemAmbushT = 2;
  if (hasAffix('dive', 'exitshield') && gameTime >= player.diveShieldCd) {
    player.diveShieldCd = gameTime + 3; player.exitShieldT = 1;
  }
  if (hasAffix('dive', 'exitdash')) {
    player.x = clampW(player.x + Math.cos(player.faceA) * 55, 14);
    player.y = clampH(player.y + Math.sin(player.faceA) * 55, 14);
    addInkStroke(ox, oy, player.x, player.y, inkFriendlyColor, false);
    if (gameTime >= player.diveDashDamageT) {
      player.diveDashDamageT = gameTime + 1;
      const dx = player.x - ox, dy = player.y - oy, len2 = dx * dx + dy * dy || 1;
      for (const e of enemies) {
        if (e.dead) continue;
        const t = Math.max(0, Math.min(1, ((e.x - ox) * dx + (e.y - oy) * dy) / len2));
        if (Math.hypot(e.x - (ox + dx * t), e.y - (oy + dy * t)) >= e.r + 18) continue;
        hurtEnemy(e, 45 * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaDiveMul || 1), 0, ox, oy, 0, 0, 0, inkFriendlyColor, false, 'dive');
        if (!e.dead) { e.kbx *= 2; e.kby *= 2; }
      }
    }
  }
  // 墨迹可能在潜墨途中消退：退出时若仍在翘起纸内，移到最近的安全纸面。
  if (terrainOn()) TerrainRuntime.ensureSurface(player);
}
function toggleDive() {
  if (state !== 'play') return false;
  if (player.diving) { exitDive(); return true; }
  if (player.diveCd > 0) { toast('潜墨冷却 ' + player.diveCd.toFixed(1) + ' 秒'); return false; }
  if (player.ink <= 0) { toast('墨水不足，无法潜墨'); return false; }
  enterDive(); return true;
}
function chargeTurf(amount) {
  if (inkSurgePainting || amount <= 0 || player.special >= 100) return;
  player.special = Math.min(100, player.special + amount);
  player.turf += amount;
  if (player.special >= 100 && !player.specialAnnounced) {
    player.specialAnnounced = true;
    toast('墨潮已满！长按「墨潮」蓄力，松开释放');
  }
}
function chargeTrail(amount) {
  if (amount <= 0 || inkSurgePainting) return 0;
  const allowed = Math.min(amount, player.trailChargeBudget || 0);
  if (allowed <= 0) return 0;
  const before = player.special;
  chargeTurf(allowed);
  const applied = Math.max(0, player.special - before);
  player.trailChargeBudget = Math.max(0, player.trailChargeBudget - applied);
  return applied;
}
function surgeChargeTime() { return BATTLE.surge.chargeTime * player.cdMul * (hasAffix('surge', 'fastcharge') ? 0.75 : 1); }
function inkSurgeChargeRatio() {
  return Math.min(1, Math.max(0, player.surgeChargeT / surgeChargeTime()));
}
function inkSurgeChargeRadius() {
  const s = BATTLE.surge;
  let radius = s.radius * (s.minScale + (s.maxScale - s.minScale) * inkSurgeChargeRatio());
  if (hasAffix('surge', 'surgewide')) radius *= 1.18;
  radius *= 1 + player.surgeGrowth * 0.08;
  if (player.diving && hasAffix('surge', 'divesurge')) radius *= 0.9;
  return radius;
}
function startInkSurgeCharge(pointerId = null) {
  if (state !== 'play') return false;
  if (player.special < 100) { toast('墨潮还未充满，涂新区域或覆盖灰墨'); return false; }
  if (player.surgeCharging) return player.surgePointerId === pointerId;
  player.surgeCharging = true; player.surgeChargeT = 0; player.surgePointerId = pointerId;
  return true;
}
function updateInkSurgeCharge(dt) {
  if (player.surgeCharging) {
    const speed = player.diving && hasAffix('dive', 'divefastcharge') ? 1.35 : 1;
    player.surgeChargeT = Math.min(surgeChargeTime(), player.surgeChargeT + dt * speed);
  }
}
function cancelInkSurgeCharge(pointerId = null) {
  if (!player.surgeCharging || player.surgePointerId !== pointerId) return false;
  player.surgeCharging = false; player.surgeChargeT = 0; player.surgePointerId = null;
  return true;
}
function releaseInkSurgeCharge(pointerId = null) {
  if (!player.surgeCharging || player.surgePointerId !== pointerId) return false;
  const radius = inkSurgeChargeRadius(), full = inkSurgeChargeRatio() >= 0.999;
  player.surgeCharging = false; player.surgeChargeT = 0; player.surgePointerId = null;
  return castInkSurge(radius, full);
}
function castInkSurge(radius = BATTLE.surge.radius, full = false) {
  if (state !== 'play') return false;
  if (player.special < 100) { toast('墨潮还未充满，涂新区域或覆盖灰墨'); return false; }
  radius *= player.radMul;
  // 从伤害结算开始就封锁涂地充能，墨潮击杀产生的死亡墨团也不能反哺下一发墨潮
  inkSurgePainting = true;
  player.special = 0; player.specialAnnounced = false;
  player.surgeCharging = false; player.surgeChargeT = 0; player.surgePointerId = null;
  const col = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
  let damage = BATTLE.surge.damage * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaSurgeMul || 1);
  if (hasAffix('surge', 'surgedamage')) damage *= 1.3;
  if (full && hasAffix('surge', 'fulldamage')) damage *= 1.55;
  if (full && hasAffix('surge', 'inkburst') && player.ink >= 25) { player.ink -= 25; damage *= 1.8; }
  const surgePower = Math.min(5, player.surgePower || 0);
  if (surgePower > 0) {
    damage *= 1 + surgePower * 0.15;
    floats.push({ x: player.x, y: player.y - 52, txt: '凝墨墨潮 ×' + surgePower, t: 0.9, color: col, crit: true });
  }
  novas.push({ x: player.x, y: player.y, t: BATTLE.surge.visual, max: radius, col, outerDamage: hasAffix('surge', 'outerdamage') });
  shakeT = Math.max(shakeT, 0.42);
  for (const e of enemies) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (e.dead || d >= radius + e.r) continue;
    let hitDamage = damage;
    if (hasAffix('surge', 'outerdamage') && d >= radius * 0.7) hitDamage *= 1.5;
    if (hasAffix('surge', 'surgeseed')) { e.surgeSeedT = 0.2; e.surgeSeedDamage = damage * 0.35; }
    hurtEnemy(e, hitDamage, 0, player.x, player.y, 0, 0, 0, col, false, 'surge');
    if (!e.dead) {
      e.surgeSeedT = 0;
      const kb = hasAffix('surge', 'surgeknock') ? 3.52 : 2.2;
      e.kbx *= kb; e.kby *= kb;
      if (e.boss && hasAffix('surge', 'surgeknock')) { e.x += (e.x - player.x) / (d || 1) * 8; e.y += (e.y - player.y) / (d || 1) * 8; }
      if (full && hasAffix('surge', 'fullstun')) e.stunT = Math.max(e.stunT || 0, e.boss ? 0.15 : 0.6);
      if (hasAffix('surge', 'surgeslow')) e.surgeSlowT = 3;
      if (hasAffix('surge', 'silence') && (isShooter(e) || e.boss)) e.sealT = Math.max(e.sealT || 0, e.boss ? 0.6 : 2);
    }
  }
  if (hasAffix('surge', 'clearbullets')) {
    for (const eb of ebullets) if (Math.hypot(eb.x - player.x, eb.y - player.y) < radius) eb.life = 0;
  }
  if (hasAffix('surge', 'surgeprojectiles')) {
    for (let i = 0; i < 8; i++) fireBullet(player.x, player.y, i / 8 * Math.PI * 2, 260, damage * 0.45, 'surge', { life: 1.2, col });
  }
  inkSurgePainting = true;
  if (hasAffix('surge', 'washink')) {
    const covered = convertGrayDisk(player.x, player.y, radius);
    if (covered) refundInk(Math.min(15, covered / 80), player.x, player.y - 30, '洗地');
    let longest = null;
    for (const a of player.actives) if (!longest || a.t > longest.t) longest = a;
    if (longest) longest.t = Math.max(0, longest.t - 1);
  }
  addInkStain(player.x, player.y, 28, radius, col, false, false);
  if (full && hasAffix('surge', 'outerink')) {
    const ringR = radius + 22.5;
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, b = (i + 1) / 48 * Math.PI * 2;
      paintInkSegment(player.x + Math.cos(a) * ringR, player.y + Math.sin(a) * ringR,
        player.x + Math.cos(b) * ringR, player.y + Math.sin(b) * ringR, 22.5, 4, col, false, false, 0);
    }
    erupts.push({ x: player.x, y: player.y, delay: 0.25, dmg: damage * 0.5, r: radius + 45,
      ringInner: radius, c: { col, hadesSkill: 'surge' }, done: false, t: 0, warn: true });
  }
  inkSurgePainting = false;
  if (hasAffix('surge', 'surgeecho')) chargeTurf(BATTLE.traits.surgeRetain);
  player.surgeGrowth = 0;
  player.surgePower = 0;
  if (player.diving && !hasAffix('dive', 'divecast')) exitDive();
  return true;
}
function castMeleeInkSurge() {
  const col = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
  const radius = ABSORB_RULE.meleeRadius * player.radMul * (hasAffix('absorb', 'meleeradius') ? 1.3 : 1);
  const damage = ABSORB_RULE.meleeDamage * player.dmgMul * (1 + player.eqAtk / 100) * (hasAffix('absorb', 'meleedamage') ? 1.45 : 1) * (player.metaAbsorbMul || 1);
  novas.push({ x: player.x, y: player.y, t: BATTLE.surge.visual, max: radius, col });
  for (const e of enemies) {
    if (e.dead || Math.hypot(e.x - player.x, e.y - player.y) >= radius + e.r) continue;
    hurtEnemy(e, damage, 0, player.x, player.y, 0, 0, 0, col, false, 'absorb');
    if (!e.dead) {
      const kb = hasAffix('absorb', 'meleeradius') ? 4.5 : 3.6;
      e.kbx *= kb; e.kby *= kb; e.parryKbT = 0.25;
    }
  }
  inkSurgePainting = true;
  addInkStain(player.x, player.y, 14, radius, col, false, false);
  inkSurgePainting = false;
}
function showParryFloat() {
  player.lastParryAt = gameTime;
  if (player.characterId === 'parry') return;
  const id = player.absorbParryId || 0, key = 'parry:' + id;
  let merged = null;
  for (let i = floats.length - 1; i >= 0; i--) {
    if (floats[i].mergeKey === key) { merged = floats[i]; break; }
  }
  if (merged) {
    merged.count++;
    merged.txt = '弹反 ×' + merged.count;
    merged.t = 0.7;
    merged.x = player.x; merged.y = player.y - 45;
    return;
  }
  floats.push({ x: player.x, y: player.y - 45, txt: '弹反！', t: 0.7,
    color: inkFriendlyColor, crit: true, mergeKey: key, count: 1 });
}
function castAbsorb() {
  if (state !== 'play' || player.absorbCd > 0) return false;
  const onOwnInk = playerOnOwnInk();
  player.absorbDuration = (onOwnInk ? ABSORB_RULE.ownDuration : ABSORB_RULE.duration) + (hasAffix('absorb', 'longabsorb') ? 0.08 : 0);
  player.absorbRadius = ((onOwnInk ? ABSORB_RULE.ownRadius : ABSORB_RULE.radius) + (hasAffix('absorb', 'wideabsorb') ? 20 : 0)) * player.radMul;
  player.absorbT = player.absorbDuration;
  player.absorbCd = Math.max(0.45, ABSORB_RULE.cooldown * player.cdMul * (hasAffix('absorb', 'fastabsorb') ? 0.8 : 1));
  player.absorbGain = 0; player.absorbHeal = 0; player.absorbInkUsed = false;
  player.absorbParryCount = 0; player.absorbParryId = (player.absorbParryId || 0) + 1;
  if (player.diving) exitDive();
  sparks.push({ x: player.x, y: player.y, t: 0.2, color: inkFriendlyColor });
  return true;
}
function rewardAbsorb(amount) {
  if (player.absorbInkUsed) return 0;
  amount *= hasAffix('absorb', 'parrywell') ? BATTLE.traits.absorbInkMul : 1;
  const cap = hasAffix('absorb', 'gaincap') ? 20 : ABSORB_RULE.maxGain;
  const allowed = Math.min(amount, Math.max(0, cap - player.absorbGain));
  if (allowed <= 0) return 0;
  const gained = refundInk(allowed, player.x, player.y - 32, '吸墨');
  if (gained > 0) player.absorbInkUsed = true;
  player.absorbGain += gained;
  return gained;
}
function parryHitStop() {
  // 同一次吸墨内每次成功弹反，时停时长减半：0.3 → 0.15 → 0.075……
  const duration = ABSORB_RULE.hitStop * Math.pow(0.5, player.absorbParryCount || 0);
  player.absorbParryCount = (player.absorbParryCount || 0) + 1;
  return duration;
}
function chargeParry() {
  let amount = ABSORB_RULE.charge * (hasAffix('absorb', 'parrycharge') ? BATTLE.traits.parryChargeMul : 1);
  if (hasAffix('absorb', 'perfect') && player.absorbDuration - player.absorbT <= 0.12) amount *= 2;
  chargeTurf(amount);
  if (hasAffix('absorb', 'parrycooldown')) chargeTurf(4);
  player.absorbCd = ABSORB_RULE.successCooldown * player.cdMul;
  if (hasAffix('absorb', 'parryshield')) player.parryShieldT = 1;
  if (hasAffix('absorb', 'parryheal') && player.absorbHeal < 6) {
    player.absorbHeal += 2; player.hp = Math.min(player.maxhp, player.hp + 2);
  }
  if (hasAffix('absorb', 'surgegrowth')) player.surgeGrowth = Math.min(5, player.surgeGrowth + 1);
  if (hasAffix('absorb', 'surgepower')) player.surgePower = Math.min(5, (player.surgePower || 0) + 1);
  if (hasAffix('surge', 'chargeparry') && player.surgeCharging) player.surgeChargeT = Math.min(surgeChargeTime(), player.surgeChargeT + surgeChargeTime() * 0.25);
}
function reflectEnemyBullet(eb) {
  if (player.absorbT <= 0 || eb.reflectable === false || eb.life <= 0) return false;
  hitStopT = Math.max(hitStopT, parryHitStop());
  eb.life = 0;
  const source = enemies.find(e => e.id === eb.sourceId && !e.dead);
  // 弹反普通射击会打断来源怪当前这一整段攻击，尤其取消重弩尚未射出的连发。
  // 不可弹反的重击在前面的守卫处已经返回，不会误清重击状态；Boss 保持原有行为。
  if (source && !source.boss) {
    const interruptedWindup = source.shotWindup > 0;
    source.shotWindup = 0; source.burstLeft = 0; source.burstT = 0; source.heavyBurst = false;
    if (interruptedWindup && source.shotCd <= 0) source.shotCd = enemyAttackDelay();
    source.stunT = Math.max(source.stunT || 0, source.elite ? 0.2 : 0.5);
  }
  const target = source || nearestEnemy(eb.x, eb.y, 480);
  const a = target ? Math.atan2(target.y - eb.y, target.x - eb.x) : Math.atan2(-eb.vy, -eb.vx);
  const speed = Math.max(160, Math.hypot(eb.vx, eb.vy) * 1.25);
  let damage = eb.dmg * 1.5 * (hasAffix('absorb', 'reflectdamage') ? 1.45 : 1) * (player.metaAbsorbMul || 1);
  const split = hasAffix('absorb', 'reflectsplit');
  if (split) damage *= 0.55;
  const count = split ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const shotA = a + (i - (count - 1) / 2) * 0.22;
    fireBullet(eb.x, eb.y, shotA, speed, damage, 'reflect', {
      hits: 1 + (hasAffix('absorb', 'reflectpierce') ? 2 : 0), life: 2, col: inkFriendlyColor,
      reflected: true, homing: hasAffix('absorb', 'reflecthoming') ? 7 : 0, inkWide: hasAffix('absorb', 'reflecttrail') ? 1.8 : 1
    });
    if (hasAffix('absorb', 'reflecttrail')) for (let j = 0; j < 3; j++) {
      const distance = speed * (0.28 + j * 0.28);
      erupts.push({ x: eb.x + Math.cos(shotA) * distance, y: eb.y + Math.sin(shotA) * distance,
        delay: 0.25 + j * 0.08, dmg: damage * 0.2, r: 35,
        c: { col: inkFriendlyColor, hadesSkill: 'absorb' }, done: false, t: 0 });
    }
  }
  addInkStain(eb.x, eb.y, 4, 28, inkFriendlyColor, false, true);
  if (hasAffix('absorb', 'bulletink')) {
    addInkStain(player.x, player.y, 8, 55, inkFriendlyColor, false, false);
    if (gameTime >= player.bulletInkProcT) {
      player.bulletInkProcT = gameTime + 0.8;
      const radius = 100 * player.radMul;
      novas.push({ x: player.x, y: player.y, t: 0.28, max: radius, col: inkFriendlyColor });
      for (const e of enemies) if (!e.dead && Math.hypot(e.x - player.x, e.y - player.y) < radius + e.r)
        hurtEnemy(e, 30 * player.dmgMul * (1 + player.eqAtk / 100) * (player.metaAbsorbMul || 1), 0, player.x, player.y, 0, 0, 0, inkFriendlyColor, false, 'absorb');
    }
  }
  rewardAbsorb(ABSORB_RULE.bulletInk);
  chargeParry();
  showParryFloat();
  sparks.push({ x: eb.x, y: eb.y, t: 0.22, color: inkFriendlyColor });
  return true;
}
function specialAttackRange(e) {
  return e.type === 'rage' ? BATTLE.specialAttacks.rage.range : e.r + player.r;
}
function reflectMeleeSwing(e) {
  // 已实际命中的挥击不能补报弹反；未造成伤害、仅双圈相交时仍可后按弹反
  if (player.absorbT <= 0 || e.dead || e.swingDamage) return false;
  const special = e.specialPhase === 'active' && isSpecialMelee(e);
  const range = special ? specialAttackRange(e) : enemySwingRange(e);
  const d = Math.hypot(player.x - e.x, player.y - e.y);
  if (e.swingUnparryable) {
    if (!e.swingUnparryNoticed && d < range + player.absorbRadius) {
      e.swingUnparryNoticed = true; unparryableFeedback(player.x, player.y);
    }
    return false;
  }
  if (d >= range + player.absorbRadius) return false;
  hitStopT = Math.max(hitStopT, parryHitStop());
  hurtEnemy(e, e.dmg * 1.5 * (player.metaAbsorbMul || 1), 0, player.x, player.y, 0, 0, 0, inkFriendlyColor, false, 'absorb');
  if (!e.dead) {
    e.stunT = Math.max(e.stunT || 0, e.elite ? 0.2 : 0.5);
    e.swingT = 0;
  }
  if (special) { e.specialT = 0; e.specialPhase = ''; e.specialKind = ''; }
  rewardAbsorb(ABSORB_RULE.meleeInk);
  chargeParry();
  showParryFloat();
  sparks.push({ x: e.x, y: e.y, t: 0.24, color: inkFriendlyColor });
  castMeleeInkSurge();
  shakeT = Math.max(shakeT, 0.1);
  return true;
}
function hazardTouchesCircle(hz, x, y, radius) {
  const d = Math.hypot(x - hz.x, y - hz.y);
  if (hz.kind === 'meteor' || hz.kind === 'inklob') return d < hz.r + radius;
  let da = Math.atan2(y - hz.y, x - hz.x) - hz.ang;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const angularPad = d > 0 ? Math.asin(Math.min(1, radius / d)) : Math.PI;
  return d < hz.range + radius && Math.abs(da) < hz.arc / 2 + angularPad;
}
function reflectHazard(hz) {
  if (player.absorbT <= 0 || hz.done) return false;
  // 普通怪喷墨只是不能被弹反，不属于破招攻击；保留吸墨窗口，落地仍正常结算。
  if (hz.unparryable) return false;
  const source = enemies.find(e => e.id === hz.sourceId && !e.dead);
  if (!source || !source.boss) return false;
  hz.done = true; hz.t = 0;
  hitStopT = Math.max(hitStopT, parryHitStop());
  hurtEnemy(source, hz.dmg * 1.5 * (player.metaAbsorbMul || 1), 0, player.x, player.y, 0, 0, 0, inkFriendlyColor, false, 'absorb');
  rewardAbsorb(ABSORB_RULE.meleeInk);
  chargeParry();
  showParryFloat();
  castMeleeInkSurge();
  return true;
}
function updatePlayerInk(dt) {
  const own = playerOnOwnInk(), hostile = playerOnHostileInk();
  if (player.diving) {
    player.ink = Math.max(0, player.ink - diveInkCost() * dt);
    if (player.ink <= 0) { player.diving = false; toast('墨水耗尽，退出潜墨'); }
  } else {
    player.lastSeenX = player.x; player.lastSeenY = player.y;
    let regen = BATTLE.ink.regenBase;
    if (own) regen += BATTLE.ink.regenOwnBonus;
    if (hostile) regen = 0;
    player.ink = Math.min(player.maxInk, player.ink + regen * dt);
  }
  return { own, hostile };
}
function updateInkStains(dt) {
  const dotT = (updateInkStains.dotT || 0) - dt, poolT = (updateInkStains.poolT || 0) - dt;
  const dot = dotT <= 0, pool = poolT <= 0;
  updateInkStains.dotT = dot ? 0.55 : dotT;
  updateInkStains.poolT = pool ? 1.35 : poolT;
  if (!dot && !pool) return;
  for (const e of enemies) {
    if (e.dead || !inkPulseAt(e.x, e.y, e.r + (pool ? 24 : 0))) continue;
    // 技能墨迹只有“有 / 无”，不再按浓度分档；移动与弹道路径仍不伤人
    if (dot) hurtEnemy(e, 2, 0, e.x, e.y, 0, 0, 0, inkFriendlyColor, true, 'ink');
    if (pool) {
      hurtEnemy(e, 3, 0, e.x, e.y, 0, 0, 0, inkFriendlyColor, true, 'ink');
      sparks.push({ x: e.x, y: e.y, t: 0.18, color: inkFriendlyColor });
    }
  }
}
function unparryableFeedback(x, y) {
  if (gameTime < (player.unparryBreakT || 0)) return;
  player.unparryBreakT = gameTime + 0.3;
  player.absorbT = 0;
  floats.push({ x, y: y - 48, txt: '弹反破碎！', t: 0.7, color: DARK, crit: true });
  novas.push({ x, y, t: 0.2, max: 35, col: DARK });
  sparks.push({ x, y, t: 0.24, color: WARN_YELLOW });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    absorbShatters.push({ x, y, a, speed: 75 + (i % 3) * 22, t: 0.48, maxT: 0.48, len: 7 + (i % 2) * 3 });
  }
}
function drawUnparryableMark(x, y, size = 9) {
  jline(x - size, y - size, x + size, y + size, WARN_YELLOW, 5);
  jline(x + size, y - size, x - size, y + size, WARN_YELLOW, 5);
  jline(x - size, y - size, x + size, y + size, DARK, 2.8);
  jline(x + size, y - size, x - size, y + size, DARK, 2.8);
}
function drawUnparryableCircleArea(x, y, r, active) {
  ctx.save(); ctx.globalAlpha = active ? 0.72 : 0.58;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  for (let d = -r * 2; d <= r * 2; d += 28) {
    jline(x - r, y + d - r, x + r, y + d + r, DARK, 1.45);
    jline(x - r, y + d + r, x + r, y + d - r, DARK, 1.45);
  }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = active ? 0.96 : 0.82;
  jcircle(x, y, r + 6, WARN_YELLOW, 3.2); jcircle(x, y, r + 2, DARK, 1.6); ctx.restore();
}
function drawUnparryableSegmentArea(start, end, width, active) {
  const a = Math.atan2(end.y - start.y, end.x - start.x), len = Math.hypot(end.x - start.x, end.y - start.y);
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(a); ctx.globalAlpha = active ? 0.7 : 0.58;
  ctx.beginPath(); ctx.rect(0, -width, len, width * 2); ctx.clip();
  for (let d = -width * 2; d < len + width * 2; d += 28) {
    jline(d, -width, d + width * 2, width, DARK, 1.45);
    jline(d, width, d + width * 2, -width, DARK, 1.45);
  }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = active ? 0.96 : 0.82;
  const nx = -Math.sin(a), ny = Math.cos(a);
  for (const side of [-1, 1]) {
    jline(start.x + nx * (width + 5) * side, start.y + ny * (width + 5) * side,
      end.x + nx * (width + 5) * side, end.y + ny * (width + 5) * side, WARN_YELLOW, 3.1);
    jline(start.x + nx * (width + 2) * side, start.y + ny * (width + 2) * side,
      end.x + nx * (width + 2) * side, end.y + ny * (width + 2) * side, DARK, 1.6);
  }
  ctx.restore();
}
function drawDiveOnlyLabel(e) {
  const x = e.x, y = e.y - e.r - 42;
  ctx.save(); ctx.globalAlpha = 0.98; ctx.fillStyle = PAPER; ctx.fillRect(x - 50, y - 14, 100, 24);
  jrect(x - 50, y - 14, 100, 24, WARN_YELLOW, 3.2); jrect(x - 50, y - 14, 100, 24, DARK, 1.2);
  ctx.strokeStyle = WARN_YELLOW; ctx.lineWidth = 2.2;
  for (const arc of [[0.15, 1.75], [2.05, 3.5], [3.9, 5.7]]) {
    ctx.beginPath(); ctx.arc(x - 36, y - 2, 7, arc[0], arc[1]); ctx.stroke();
  }
  ctx.fillStyle = DARK; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT; ctx.fillText('潜墨规避', x + 10, y + 3);
  ctx.restore();
}
function hurtPlayer(dmg, kind, source) {
  // 潜墨、弹反慢放、选词金色保护与受击保护均免疫伤害；红闪只表示真实受击
  if (player.diving || hitStopT > 0 || player.goldT > 0 || player.hurtT > 0) return;
  const inkDr = player.taken.inkarmor && playerOnOwnInk() ? BATTLE.traits.inkArmorReduction : 0;
  dmg = Math.round(dmg * (1 - player.eqDr) * (1 - inkDr));
  player.diving = false;
  // 挂机者护盾在减伤后承接伤害；完全吸收也进入受击保护，溢出部分再走生命与免死。
  if (window.IdleRuntime && player.characterId === 'idle') {
    dmg = IdleRuntime.absorbDamage(dmg);
    if (dmg <= 0) {
      player.hurtT = BATTLE.player.hitInvuln; shakeT = Math.max(shakeT, 0.06);
      return;
    }
  }
  if (player.hp - dmg <= 0 && !player.metaNoRevive && hasItem('tape') && gameTime - player.lastRevive > 30) {
    player.lastRevive = gameTime;
    player.hp = 1; player.hurtT = BATTLE.player.hitInvuln; shakeT = 0.3;
    toast('修正带挡下了致命一击！');
    return;
  }
  player.hp -= dmg; player.hurtT = BATTLE.player.hitInvuln; player.hurtBoostT = 2; shakeT = 0.18;
  floats.push({ x: player.x, y: player.y - 26, txt: '-' + dmg, t: 0.8, color: RED });
  if (player.hp <= 0) {
    player.hp = 0;
    if (window.ExtractionRuntime && ExtractionRuntime.active()) ExtractionRuntime.playerDied('阵亡');
    else state = 'over';
  }
}

/* ---------- 落笔施放 ---------- */
function nearestEnemy(x, y, maxD, exclude) {
  let best = null, bd = maxD * maxD;
  for (const e of enemies) {
    if (e.dead || e === exclude) continue;
    const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d2 < bd) { bd = d2; best = e; }
  }
  return best;
}
function fireBullet(x, y, ang, spd, dmg, kind, extra) {
  bullets.push(Object.assign({
    x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    dmg, dot: 0, kind: kind || 'nib', hits: 1, chainLeft: 0, life: 1.4, split: false, extra: 0, proj: 1,
    // 普通穿透子弹记录本颗子弹已命中的目标；回力标与回形针使用各自的重复命中规则。
    hitTargetIds: [],
    hadesSkill: kind === 'surge' ? 'surge' : (kind === 'reflect' ? 'absorb' : undefined),
    size: BATTLE.skills.projectileSize, inkX: x, inkY: y
  }, extra || {}));
}
// 子弹类技能的统一辅助参数包（伤害倍率在施放处另乘 1+c.bdmg）
function projOpts(c, life) {
  return {
    dot: c.dot, proj: c.proj, rad: c.rad * (1 + c.brad), vuln: c.vuln,
    life: life * (1 + c.lifeMul), critAdd: c.bcrit, homing: c.homing,
    blast: c.blast, chainN: c.chain, col: c.col, hadesSkill: c.hadesSkill,
    paperSource: c.paperSource, paperProxy: c.paperProxy, colorCastId: c.colorCastId
  };
}
// 连笔蜡笔：短直线独立落在主目标身上；同线多怪只是碰撞收益，不追踪、不拐弯。
function triggerCycloneScrape(e, bl, damageScale = 1) {
  if (e.dead) return;
  e.waxStacks = 0;
  e.waxScrapes = (e.waxScrapes || 0) + 1;
  sparks.push({ kind: 'wax', x: e.x, y: e.y, r: Math.max(16, e.r), t: 0.38, maxT: 0.38, color: e.waxColor, seed: e.id });
  areaHit(e, 18 * bl.c.dmg * damageScale, bl.c, bl.x, bl.y, bl.length * 0.5, Math.hypot(e.x - bl.x, e.y - bl.y));
}
function applyCycloneWax(e, bl, combo) {
  if (e.dead) return;
  e.waxStacks = (e.waxStacks || 0) + (combo ? 2 : 1);
  e.waxColor = bl.c.col || INK;
  if (e.waxStacks >= 3) triggerCycloneScrape(e, bl);
}
function resolveCycloneStroke(bl) {
  if (bl.resolved) return;
  bl.resolved = true;
  const hits = [];
  for (const e of enemies) {
    if (e.dead) continue;
    const distance = pointSegDist(e, bl.points[0], bl.points[1]);
    if (distance < e.r + bl.width) hits.push(e);
  }
  bl.hitIds = hits.map(e => e.id);
  bl.comboCount = hits.length;
  const combo = hits.length >= 2;
  for (const e of hits) areaHit(e, bl.damage, bl.c, bl.x, bl.y, bl.length * 0.5, Math.hypot(e.x - bl.x, e.y - bl.y));
  for (const e of hits) applyCycloneWax(e, bl, combo);
  if (combo) floats.push({ x: bl.x, y: bl.y - 24, txt: '连笔 ×' + hits.length + '  厚涂 +2', t: 0.65, color: bl.c.col || INK, weak: true });
  addSkillInkLine(bl.points[0].x, bl.points[0].y, bl.points[1].x, bl.points[1].y, bl.width, bl.c, 1);
}
function spawnCycloneStroke(c, angle, damageScale = 1, delay = 0, focus = null, options = null) {
  if (!focus || focus.dead) return null;
  const variant = options && options.variant || 0;
  const length = (focus.r * 2 + 42) * c.rad * (1 + (c.sweep || 0)) * (c.lineLength || 1);
  const width = 8 * c.rad * (1 + (c.sweep || 0));
  const strokeAngle = options && Number.isFinite(options.angle) ? options.angle :
    ((focus.id * 53 + Math.floor(gameTime * 10) * 29 + variant * 67) % 180) * Math.PI / 180;
  const cs = Math.cos(strokeAngle), sn = Math.sin(strokeAngle);
  const points = options && options.points ? options.points : [
    { x: focus.x - cs * length * 0.5, y: focus.y - sn * length * 0.5 },
    { x: focus.x + cs * length * 0.5, y: focus.y + sn * length * 0.5 }
  ];
  const bl = { kind: 'scribble', x: (points[0].x + points[1].x) * 0.5, y: (points[0].y + points[1].y) * 0.5,
    angle: strokeAngle, points, length, width, hitIds: [], comboCount: 0,
    t: 0.32 + delay, maxT: 0.32, delay, damage: 11 * c.dmg * damageScale, c, resolved: false };
  blades.push(bl);
  const strokes = blades.filter(b => b.kind === 'scribble');
  while (strokes.length > 24) { const old = strokes.shift(), index = blades.indexOf(old); if (index >= 0) blades.splice(index, 1); }
  if (delay <= 0) resolveCycloneStroke(bl);
  return bl;
}
function drawCycloneWax(e) {
  if (!e.waxStacks) return;
  const r = Math.max(5, e.r), color = e.waxColor || INK;
  setSeed(7650 + e.id * 17);
  ctx.globalAlpha = 0.72;
  jline(e.x - r * 0.58, e.y - r * 0.2, e.x + r * 0.58, e.y + r * 0.12, color, 2.2);
  if (e.waxStacks > 1) {
    jline(e.x - r * 0.48, e.y + r * 0.38, e.x + r * 0.42, e.y - r * 0.42, color, 2.1);
    jline(e.x - r * 0.5, e.y + r * 0.08, e.x + r * 0.5, e.y + r * 0.34, color, 1.4);
  }
  ctx.globalAlpha = 1;
}
function tapeContains(bl, e) {
  const dx = e.x - bl.x, dy = e.y - bl.y, cs = Math.cos(bl.ang), sn = Math.sin(bl.ang);
  const lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs;
  return Math.abs(lx) <= bl.length * 0.5 + e.r && Math.abs(ly) <= bl.width * 0.5 + e.r;
}
function resolveVortexTape(bl, damageScale = 1) {
  addSkillInkTape(bl, 0.35);
  for (const e of enemies) {
    if (e.dead || !tapeContains(bl, e)) continue;
    e.slowT = Math.max(e.slowT || 0, 1.2);
    areaHit(e, bl.damage * damageScale, bl.c, bl.x, bl.y, bl.length * 0.5, Math.hypot(e.x - bl.x, e.y - bl.y));
  }
}
function spawnVortexTape(c, target, damageScale = 1, angleOffset = 0) {
  const hasTarget = target && Number.isFinite(target.x) && Number.isFinite(target.y);
  const x = hasTarget ? target.x : player.x + Math.cos(player.faceA) * 85;
  const y = hasTarget ? target.y : player.y + Math.sin(player.faceA) * 85;
  const angle = (hasTarget ? Math.atan2(y - player.y, x - player.x) : player.faceA) + angleOffset;
  const length = 150 * c.rad * (1 + (c.sweep || 0)), width = 32 * c.rad * (1 + (c.sweep || 0));
  const bl = { kind: 'tape', x, y, ang: angle, length, width, t: BATTLE.skills.vortexDuration * c.areaT,
    maxT: BATTLE.skills.vortexDuration * c.areaT, arm: 0.35, tearT: 0, tick: 0.7,
    damage: 10 * c.dmg * damageScale, c, torn: false };
  blades.push(bl);
  const tapes = blades.filter(b => b.kind === 'tape'), cap = BATTLE.skills.vortexCap + c.count;
  while (tapes.length > cap) { const old = tapes.shift(), index = blades.indexOf(old); if (index >= 0) blades.splice(index, 1); }
  return bl;
}
function fireSkill(a, c) {
  const px = player.x, py = player.y;
  if (a.id === 'cyclone') {
    const target = nearestEnemy(px, py, 420 * c.rad);
    if (!target) return;
    const angle = Math.atan2(target.y - py, target.x - px);
    const strokes = a.lvl >= 5 ? 3 : (a.lvl >= 3 ? 2 : 1);
    for (let i = 0; i < strokes; i++) spawnCycloneStroke(c, angle, i ? 0.6 : 1, i * 0.06, target, { variant: i });
  } else if (a.id === 'volcanic') {
    const tgt = nearestEnemy(px, py, 520 * c.rad);   // 朝最近的怪物方向喷发
    const va = tgt ? Math.atan2(tgt.y - py, tgt.x - px) : player.faceA;
    const dirs = a.lvl >= 3 ? [va - 0.36, va, va + 0.36] : [va];
    const len = (a.lvl >= 5 ? 7 : 3) + c.count;
    for (let di = 0; di < dirs.length; di++) {
      const aa = dirs[di];
      for (let k = 0; k < len; k++) {
        erupts.push({
          x: px + Math.cos(aa) * (60 + k * 66), y: py + Math.sin(aa) * (60 + k * 66),
          delay: k * (a.lvl >= 5 ? 0.14 : 0.22) + di * 0.04,
          dmg: 26 * c.dmg * (di === 1 || dirs.length === 1 ? 1 : 0.72),
          r: 52 * c.rad * (1 + c.sweep), c, done: false, t: 0
        });
      }
      if (a.lvl >= 5) erupts.push({
        x: px + Math.cos(aa) * (60 + len * 66), y: py + Math.sin(aa) * (60 + len * 66),
        delay: len * 0.14 + 0.12, dmg: 38 * c.dmg, r: 92 * c.rad * (1 + c.sweep), c, done: false, t: 0
      });
    }
  } else if (a.id === 'tornado') {
    const t0 = nearestEnemy(px, py, 430);
    if (!t0) return;
    const base = Math.atan2(t0.y - py, t0.x - px), n = 1 + c.count + (a.lvl >= 5 ? 2 : 0);
    for (let i = 0; i < n; i++) {
      fireBullet(px, py - 10, base + (i - (n - 1) / 2) * 0.18, 380 * c.proj, 15 * c.dmg * (1 + c.bdmg) * (a.lvl >= 5 ? 1.2 : 1), 'torn',
        Object.assign(projOpts(c, 1.3), { hits: 1 + c.pierce, extra: c.chain + (a.lvl >= 5 ? 2 : 0),
          gen: a.lvl >= 5 ? 2 : (a.lvl >= 3 ? 1 : 0), big: a.lvl >= 5,
          rad: c.rad * (1 + c.brad) * (a.lvl >= 5 ? 1.35 : 1) }));
    }
  } else if (a.id === 'chainclip') {
    const t0 = nearestEnemy(px, py, 430);
    if (!t0) return;
    const base = Math.atan2(t0.y - py, t0.x - px), n = 1 + c.count;
    for (let i = 0; i < n; i++) {
      fireBullet(px, py - 10, base + (i - (n - 1) / 2) * 0.2, 400 * c.proj, 13 * c.dmg * (1 + c.bdmg), 'chain',
        Object.assign(projOpts(c, 1.5), { hits: 1, chainLeft: 2 + c.chain }));
    }
  } else if (a.id === 'arc') {
    const first = nearestEnemy(px, py, 330 * c.rad);
    if (!first) return;
    const shootArc = (start, startX, startY, jumps, baseDmg, delayBase) => {
      let cur = start, sx = startX, sy = startY, dmg = baseDmg;
      const hitSet = [];
      for (let j = 0; j <= jumps && cur; j++) {
        lightnings.push({ x1: sx, y1: sy, x2: cur.x, y2: cur.y, t: 0.25, delay: delayBase + j * 0.09, prog: 0, tgt: cur, dmg, c });
        if (a.lvl >= 5) fields.push({ kind: 'thunder', x: cur.x, y: cur.y, r: 52 * c.rad, t: 2.2, tick: 0.18 + j * 0.04, dmg: 7 * c.dmg, c });
        hitSet.push(cur); sx = cur.x; sy = cur.y; dmg *= 0.85;
        let nxt = null, bd = 150 * c.rad * (150 * c.rad);
        for (const e of enemies) {
          if (e.dead || hitSet.includes(e)) continue;
          const d2 = (e.x - sx) ** 2 + (e.y - sy) ** 2;
          if (d2 < bd) { bd = d2; nxt = e; }
        }
        cur = nxt;
      }
    };
    shootArc(first, px, py - 10, 3 + c.chain, 22 * c.dmg, 0.03);
    if (a.lvl >= 3) {
      const fork = nearestEnemy(first.x, first.y, 190 * c.rad, first);
      if (fork) shootArc(fork, first.x, first.y, 2 + c.chain, 15 * c.dmg, 0.18);
    }
    sparks.push({ x: px, y: py - 10, t: 0.18, color: c.col });  // 笔尖端口亮一下
  } else if (a.id === 'spark') {
    // 两颗提供基础瞄准保障，其余保持环形；反弹后强化并弱追踪
    const n = 5 + 2 * c.count, off = Math.random() * Math.PI * 2;
    const aimed = nearestEnemy(px, py, 520);
    const aimA = aimed ? Math.atan2(aimed.y - py, aimed.x - px) : off;
    for (let i = 0; i < n; i++) {
      const angle = i < 2 && aimed ? aimA + (i ? 0.12 : -0.12) : off + i / n * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
      fireBullet(px, py, angle, 160 * c.proj, 12 * c.dmg * (1 + c.bdmg), 'ink',
        Object.assign(projOpts(c, 2.6), { hits: 2 + c.pierce, bounce: 2, reboundMul: 1.5 }));
    }
  } else if (a.id === 'ballista') {
    const cap = 2 + c.count;
    if (totems.length < cap) {
      totems.push({
        x: px + (Math.random() - 0.5) * 30, y: py + 18,
        t: 8 * c.areaT, fireCd: 0.4, dmg: 12 * c.dmg * (1 + c.bdmg), dot: c.dot,
        pierce: c.pierce, proj: c.proj, rad: c.rad, vuln: c.vuln, shots: 1 + c.count, ex: projOpts(c, 1.2),
        sameId: 0, ramp: 0
      });
    }
  } else if (a.id === 'boomerang') {   // 回力橡皮擦：返程增伤，接住可缩短当前冷却
    const t0 = nearestEnemy(px, py, 460);
    const base = t0 ? Math.atan2(t0.y - py, t0.x - px) : player.faceA, n = 1 + c.count;
    for (let i = 0; i < n; i++) {
      fireBullet(px, py, base + (i - (n - 1) / 2) * 0.35, 330 * c.proj, 18 * c.dmg * (1 + c.bdmg), 'boom',
        Object.assign(projOpts(c, 2.4), { hits: 999, traveled: 0, returning: false }));
    }
  } else if (a.id === 'vortex') {      // 涂改带撕页：封住目标位置，0.35 秒后撕起并留下持续伤害区
    const first = nearestEnemy(px, py, 430 * c.rad);
    for (let i = 0; i < BATTLE.skills.vortexPerCast; i++) {
      let target = i === 0 ? first : nearestEnemy(px, py, 430 * c.rad, first);
      if (!target && first) {
        const angle = Math.atan2(first.y - py, first.x - px), side = i ? 1 : -1;
        target = { x: first.x - Math.sin(angle) * 52 * side, y: first.y + Math.cos(angle) * 52 * side };
      }
      if (!target) {
        const side = i ? 1 : -1;
        target = { x: px + Math.cos(player.faceA) * 85 - Math.sin(player.faceA) * 42 * side,
          y: py + Math.sin(player.faceA) * 85 + Math.cos(player.faceA) * 42 * side };
      }
      spawnVortexTape(c, target);
    }
  } else if (a.id === 'candle') {      // 0.4 秒一次：约 17.5 秒伤、2.5 墨/秒，避免拖垮墨水循环
    const rad = BATTLE.skills.closeRadius * c.rad;
    for (const e of enemies) {
      const d = Math.hypot(e.x - px, e.y - py);
      if (!e.dead && d < rad + e.r) areaHit(e, 7 * c.dmg, c, px, py, rad, d);
    }
  } else if (a.id === 'icespear') {    // 统一锁定射程内最近敌人；攻击已减速目标增伤
    const best = nearestEnemy(px, py, 620);
    if (!best) return;
    const base = Math.atan2(best.y - py, best.x - px), n = 1 + c.count;
    for (let i = 0; i < n; i++) {
      fireBullet(px, py - 10, base + (i - (n - 1) / 2) * 0.14, 460 * c.proj, 30 * c.dmg * (1 + c.bdmg), 'ice',
        Object.assign(projOpts(c, 1.5), { hits: 3 + c.pierce, slow: 2, slowBonus: 1.25 }));
    }
  } else if (a.id === 'inkrain') {     // 毒墨雨：数片毒墨云落向敌群，持续淋伤
    const n = 3 + c.count;
    for (let i = 0; i < n; i++) {
      const t0 = nearestEnemy(px + (Math.random() - 0.5) * 300, py + (Math.random() - 0.5) * 300, 300);
      clouds.push({
        x: clampW(t0 ? t0.x : px + (Math.random() - 0.5) * 250, 40),
        y: clampH(t0 ? t0.y : py + (Math.random() - 0.5) * 250, 40),
        t: 2.5 * (1 + c.lingerT), tick: 0.1, dmg: 8 * c.dmg, r: 55 * c.rad, c
      });
    }
  } else if (a.id === 'ruler') {       // 裂地直尺：一排地刺 + 0.5 秒后余震
    const t0 = nearestEnemy(px, py, 520);
    const va = t0 ? Math.atan2(t0.y - py, t0.x - px) : player.faceA, n = 5 + c.count;
    for (let k = 0; k < n; k++) {
      erupts.push({ x: px + Math.cos(va) * (40 + k * 44), y: py + Math.sin(va) * (40 + k * 44),
        delay: k * 0.07, dmg: 22 * c.dmg, r: 26 * c.rad * (1 + c.sweep), c, done: false, t: 0 });
      erupts.push({ x: px + Math.cos(va) * (40 + k * 44), y: py + Math.sin(va) * (40 + k * 44),
        delay: 0.55 + k * 0.07, dmg: 22 * c.dmg * 0.6, r: 26 * c.rad * (1 + c.sweep), c, done: false, t: 0 });
    }
  } else if (a.id === 'chalk') {       // 流星粉笔头：更快落下，并在最后 0.1 秒修正一次落点
    const n = 1 + c.count;
    for (let i = 0; i < n; i++) {
      const t1 = nearestEnemy(px + (Math.random() - 0.5) * 200, py + (Math.random() - 0.5) * 200, 550);
      erupts.push({
        x: t1 ? t1.x : px + Math.cos(player.faceA) * 150,
        y: t1 ? t1.y : py + Math.sin(player.faceA) * 150,
        delay: 0.45, dmg: 45 * c.dmg, r: 70 * c.rad, c, done: false, t: 0, warn: true,
        aimTarget: t1 || null, aimLocked: false
      });
    }
  } else if (a.id === 'pinburst') {    // 蜂群大头钉：锥形散射，钉尖小爆裂
    const t0 = nearestEnemy(px, py, 420);
    if (!t0) return;
    const base = Math.atan2(t0.y - py, t0.x - px), n = 3 + c.count;
    for (let i = 0; i < n; i++) {
      fireBullet(px, py - 8, base + (i - (n - 1) / 2) * 0.16, 430 * c.proj, 12 * c.dmg * (1 + c.bdmg), 'pin',
        Object.assign(projOpts(c, 0.9), { hits: 1 + c.pierce, aoe: 8 * c.dmg * (1 + c.bdmg), aoeR: 40 * c.rad }));
    }
  } else if (a.id === 'brand') {       // 橡皮筋烙印：同一烙印连续电击逐步增伤，转移不丢层数
    const t0 = nearestEnemy(px, py, 350 * c.rad);
    if (!t0) return;
    brands.push({ tgt: t0, t: 4 * (1 + c.lingerT), tick: 0, dmg: 9 * c.dmg, chain: 1 + c.chain, c, pulse: 0 });
  } else if (a.id === 'cola') {        // 冰可乐新星：冻慢身边一圈，命中已减速目标会碎冰
    const rad = BATTLE.skills.colaRadius * c.rad;
    novas.push({ x: px, y: py, t: 0.35, max: rad, col: c.col, c });
    if (a.lvl >= 3) fields.push({ kind: 'ice', x: px, y: py, r: rad * 0.9, t: 2.8, tick: 0.2, dmg: 4 * c.dmg, c });
    let shatters = 0;
    for (const e of enemies) {
      const d = Math.hypot(e.x - px, e.y - py);
      if (!e.dead && d < rad + e.r) {
        colaHit(e, 20 * c.dmg, c, a, px, py, rad, d);
        if (a.lvl >= 5 && !e.dead && shatters++ < 18) erupts.push({
          x: e.x, y: e.y, delay: 0.55 + shatters * 0.025, dmg: 16 * c.dmg, r: 48 * c.rad,
          c: Object.assign({}, c, { reburst: 0, followup: 0 }), done: false, t: 0
        });
      }
    }
    if (c.reburst) {   // 二次晕染：新星后再爆发一次
      erupts.push({ x: px, y: py, delay: 0.5, dmg: 20 * c.dmg * (0.5 + c.reburst), r: rad,
        c: Object.assign({}, c, { reburst: 0, followup: 0 }), done: false, t: 0 });
    }
  }
}
function colaHit(e, damage, c, a, sx, sy, radius, distance) {
  const wasSlowed = e.slowT > 0;
  e.slowT = Math.max(e.slowT || 0, a.lvl >= 5 ? 2.5 : 1.5);
  if (a.lvl >= 5 && !e.boss) e.stunT = Math.max(e.stunT || 0, 0.75);
  areaHit(e, damage, c, sx, sy, radius, distance);
  if (wasSlowed && !e.dead && gameTime >= (e.colaShatterCd || 0)) {
    e.colaShatterCd = gameTime + 1;
    const shatterC = Object.assign({}, c, { followup: 0, reburst: 0 });
    areaHit(e, 8 * c.dmg, shatterC, e.x, e.y);
    novas.push({ x: e.x, y: e.y, t: 0.35, max: 42 * c.rad, col: ICE_LIGHT, c: shatterC });
  }
}
const INK_COST = {
  cyclone: 1, volcanic: 4, tornado: 2, chainclip: 2, arc: 4, spark: 3, ballista: 5,
  boomerang: 3, vortex: 2, candle: 1, icespear: 2, inkrain: 5, ruler: 4, chalk: 4,
  pinburst: 3, brand: 4, cola: 4
};
function addInkStain(x, y, amount, r, col, hostile, trail, prevTrail, sourceId, pathCharge = false) {
  const px = prevTrail && Number.isFinite(prevTrail.x) ? prevTrail.x : x;
  const py = prevTrail && Number.isFinite(prevTrail.y) ? prevTrail.y : y;
  return paintInkSegment(px, py, x, y, r * (trail ? 0.78 : 1), amount, col, !!hostile, !!trail, sourceId || 0, pathCharge);
}
function addHostileInk(x, y, amount, r, sourceId) {
  return addInkStain(x, y, amount, r, HOSTILE_INK, true, false, null, sourceId || 0);
}
function addTemporaryHostileInk(x, y, duration, r, sourceId) {
  const result = addHostileInk(x, y, 1, r, sourceId), stamp = inkWriteSerial;
  const bounds = inkGridBounds(x, y, x, y, r), cells = [];
  for (let gy = bounds.y0; gy <= bounds.y1; gy++) for (let gx = bounds.x0; gx <= bounds.x1; gx++) {
    const i = gy * INK_GW + gx;
    if (inkOwner[i] === 2 && inkStamp[i] === stamp) cells.push(i);
  }
  temporaryInkPatches.push({ cells, stamp, bounds, t: duration });
  return result;
}
function updateTemporaryInkPatches(dt) {
  for (let p = temporaryInkPatches.length - 1; p >= 0; p--) {
    const patch = temporaryInkPatches[p]; patch.t -= dt;
    if (patch.t > 0) continue;
    for (const i of patch.cells) {
      if (inkOwner[i] !== 2 || inkStamp[i] !== patch.stamp) continue;
      inkOwner[i] = 0; inkAmount[i] = 0; inkPulse[i] = 0; inkPaintedCount = Math.max(0, inkPaintedCount - 1);
      syncInkPixel(i);
    }
    const b = patch.bounds;
    putInkRegion(friendlyInkLayer, b.x0, b.y0, b.x1, b.y1);
    putInkRegion(hostileInkLayer, b.x0, b.y0, b.x1, b.y1);
    temporaryInkPatches.splice(p, 1);
  }
}
// 攻击路径提供领地与潜墨空间，不直接返还墨水
function addAttackPath(x, y, col, hostile, prevTrail, sourceId) {
  return addInkStain(x, y, hostile ? 0.8 : 0.55, hostile ? 11 : 9,
    col || (hostile ? HOSTILE_INK : INK), hostile, true, prevTrail || null, sourceId || 0, true);
}
function addInkStroke(x1, y1, x2, y2, col, hostile, sourceId) {
  return paintInkSegment(x1, y1, x2, y2, (hostile ? 11 : 9) * 0.78,
    hostile ? 0.8 : 0.55, col || (hostile ? HOSTILE_INK : INK), !!hostile, true, sourceId || 0, true);
}
// 技能墨迹直接读取真实判定形状；所有形状仍落在同一墨迹网格上。
function addSkillInkDisk(x, y, r, c, amount = 1, contains = null) {
  const col = typeof c === 'string' ? c : (c && c.col);
  return paintInkSegment(x, y, x, y, r, amount, col || INK, false, false, 0, false, contains);
}
function addSkillInkLine(x1, y1, x2, y2, r, c, amount = 1, contains = null) {
  const col = typeof c === 'string' ? c : (c && c.col);
  return paintInkSegment(x1, y1, x2, y2, r, amount, col || INK, false, false, 0, false, contains);
}
function addSkillInkTape(bl, amount = 1) {
  const cs = Math.cos(bl.ang), sn = Math.sin(bl.ang), halfL = bl.length * 0.5, halfW = bl.width * 0.5;
  return addSkillInkLine(bl.x - cs * halfL, bl.y - sn * halfL, bl.x + cs * halfL, bl.y + sn * halfL,
    halfW, bl.c, amount, (x, y) => {
      const dx = x - bl.x, dy = y - bl.y;
      return Math.abs(dx * cs + dy * sn) <= halfL && Math.abs(-dx * sn + dy * cs) <= halfW;
    });
}
function addSkillInkRing(x, y, outer, inner, c, amount = 1) {
  return addSkillInkDisk(x, y, outer, c, amount, (px, py) => Math.hypot(px - x, py - y) >= inner);
}
function addSkillInkSector(x, y, r, angle, halfArc, c, amount = 1) {
  return addSkillInkDisk(x, y, r, c, amount, (px, py) => {
    const da = Math.atan2(Math.sin(Math.atan2(py - y, px - x) - angle), Math.cos(Math.atan2(py - y, px - x) - angle));
    return Math.abs(da) <= halfArc;
  });
}
function addPlayerTrail(x, y, col, prevTrail) {
  return addInkStain(x, y, 1.2, 14, col, false, true, prevTrail || null, 0, true);
}
// 累计移动距离达到 spacing 后，再铺设“上次落笔→当前位置”的完整线段。
// 短距离不推进上次落笔点，避免静止与逐帧微小移动造成重复涂写，同时保证长线段中间不断墨。
function addLinkedTrail(owner, x, y, col, hostile, r, amount, spacing, xKey, yKey, refKey, keepTipCovered = false) {
  let px = owner[xKey], py = owner[yKey];
  if (!Number.isFinite(px) || !Number.isFinite(py)) { px = x; py = y; }
  if (!owner[refKey]) owner[refKey] = { x, y };
  else { owner[refKey].x = x; owner[refKey].y = y; }
  const minDistance = Math.max(1, spacing || 1);
  const tipNeedsInk = keepTipCovered && !inkCircleHas(x, y, r * 0.35, hostile);
  if (Math.hypot(x - px, y - py) < minDistance && !tipNeedsInk) return 0;
  const covered = paintInkSegment(px, py, x, y, r * 0.78, amount, col, !!hostile, true,
    hostile ? (owner.sourceId || owner.id || 0) : 0, true);
  owner[xKey] = x; owner[yKey] = y;
  return covered;
}
function playerOnOwnInk() {
  return inkCircleHas(player.x, player.y, player.r * 0.35, false);
}
function playerOnHostileInk() {
  return inkCircleHas(player.x, player.y, player.r * 0.35, true);
}
function updateEnemyTrails() {
  for (const e of enemies) {
    if (!e || e.dead || Math.hypot(e.x - player.x, e.y - player.y) > 600) continue;
    addLinkedTrail(e, e.x, e.y, HOSTILE_INK, true, e.boss ? 18 : 12, e.boss ? 3 : 1.5,
      e.boss ? 14 : 12, 'trailX', 'trailY', 'trailS');
  }
}
function spendSkillInk(a, cost) {
  if (player.ink < cost) return false;
  player.ink -= cost;
  return true;
}
function addSkillStain(a, c, amount) {
  if (a.id === 'candle') {
    if (!player.taken.form_candle) addSkillInkDisk(player.x, player.y, BATTLE.skills.closeRadius * c.rad, c, amount);
    return;
  }
  if (a.id === 'cola') {
    addSkillInkDisk(player.x, player.y, BATTLE.skills.colaRadius * c.rad, c, amount);
    return;
  }
  if (a.id === 'brand') {
    const t = nearestEnemy(player.x, player.y, 350 * c.rad);
    if (t) addSkillInkDisk(t.x, t.y, 10 * c.rad, c, amount);
    return;
  }
  // 其余基础落笔由真实弹体、笔痕、落点或持续区域在结算时落墨，不再额外画通用小圆。
  if (Object.prototype.hasOwnProperty.call(INK_COST, a.id)) return;
  const t = nearestEnemy(player.x, player.y, 380);
  addInkStain(t ? t.x : player.x, t ? t.y : player.y, amount, 18 + amount * 2.2, c.col);
}
function updateSkills(dt) {
  cycAng += dt * 6;
  if (player.diving && !(window.CharacterRuntime && CharacterRuntime.allowDiveCasting())) return;
  for (const a of player.actives) {
    a.t -= dt;
    if (a.t > 0) continue;
    const cost = INK_COST[a.id] || 2;
    if (!spendSkillInk(a, cost)) {
      a.t = 0.2;
      if (player.noInkT <= 0) { toast('墨水不足'); player.noInkT = 2.2; }
      continue;
    }
    const c = skillCalc(a);
    const baseCd = BATTLE.activeCooldowns[a.id];
    a.t = baseCd * c.cd;
    if (a.id === 'cyclone' && a.lvl >= 5) a.t *= 0.72;
    if (a.id === 'candle') a.t /= 1 + (c.retick || 0);   // 反复涂抹：灼烧更频繁
    a.uc = (a.uc || 0) + 1;
    const reps = (c.unleash > 0 && a.uc % 3 === 0) ? 1 + c.unleash : 1;
    for (let r = 0; r < reps; r++) { fireSkill(a, c); addSkillStain(a, c, cost / reps); }
    if (window.CharacterRuntime) CharacterRuntime.afterCast(a, c);
  }
}

/* ---------- 选卡（起手 / 升级共用） ---------- */
function wrapCardDescription(text, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of String(text || '')) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    if (line && ctx.measureText(line + ch).width > maxWidth) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}
function layoutCards(n) {
  const compact = n === 4, compactMobile = compact && !isDesktopLayout();
  const baseH = compact ? (compactMobile ? 84 : 86) : 94;
  const gap = compact ? (compactMobile ? 15 : 18) : 20;
  const cardW = compact ? 230 : 280, textW = cardW - 32;
  ctx.save();
  const heights = cards.map(c => {
    ctx.font = (compact ? '11px ' : '12px ') + FONT;
    const level = c.kind === 'support' ? 1 : (+String(c.name).match(/Lv(\d+)/)?.[1] || 1);
    const short = c.qualityDesc || ((c.kind === 'support' || c.kind === 'support+') && window.UICopy
      ? window.UICopy.supportShort(c.sup, level)
      : String(c.desc || '').replace(/^Lv1：/, ''));
    c.shortDesc = short;
    c.typeLabel = cardTypeLabel(c);
    c.roleLabel = cardRoleLabel(c);
    if (c.typeLabel) c.tagColor = cardTypeColor(c);
    c.descLines = wrapCardDescription(short, textW).slice(0, 2);
    let detail = '';
    if (c.kind === 'active+') detail = SKILL_DEFS[c.skill].desc;
    else if (c.kind === 'support' || c.kind === 'support+') {
      if (['onabsorb', 'ondive', 'onsurge', 'oncrit', 'onkill'].includes(c.sup)) {
        detail = '额外施放 · 不耗墨 · 不刷新自动冷却';
      } else {
        const full = c.qualityDesc || supDesc(c.sup, level);
        if (full !== short) detail = full;
      }
    }
    ctx.font = (compact ? '9px ' : '10px ') + FONT;
    c.detailLines = wrapCardDescription(detail, textW).slice(0, compact ? 1 : 2);
    return baseH + (c.typeLabel ? (compact ? 12 : 12) : 0) + c.detailLines.length * (compact ? 11 : 12);
  });
  ctx.restore();
  const total = heights.reduce((sum, h) => sum + h, 0) + (n - 1) * gap;
  // 四选一长卡片使用完整操作区预算：卡片 → 放弃/刷新 → 养成，各自保留 12px 间距。
  const actionReserve = compactMobile ? 62 : 69;
  const bottomLimit = buildRect.y - (state === 'levelup' ? actionReserve : 12);
  const topLimit = compactMobile ? 66 : 74;
  const y0 = Math.max(topLimit, Math.min(130 + (430 - total) / 2, bottomLimit - total));
  let y = y0;
  cardRects = cards.map((c, i) => {
    const h = heights[i], rect = { x: n === 4 ? (W - cardW) / 2 : 47, y, w: cardW, h };
    y += h + gap;
    return rect;
  });
  cardDetailRects = [];
}
function buildStartCards() {
  const ids = Object.keys(SKILL_DEFS);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  cards = ids.slice(0, 3).map(id => ({ kind: 'start', id, tag: '[起手]', tagColor: INK, name: SKILL_DEFS[id].name, desc: SKILL_DEFS[id].desc }));
  layoutCards(3);
}
function weightedOptionPicks(pool, count) {
  const remaining = pool.slice(), picks = [];
  while (remaining.length && picks.length < count) {
    const total = remaining.reduce((sum, c) => sum + (c.weight || 1), 0);
    let roll = Math.random() * total, index = remaining.length - 1;
    for (let i = 0; i < remaining.length; i++) {
      roll -= remaining[i].weight || 1;
      if (roll < 0) { index = i; break; }
    }
    picks.push(remaining.splice(index, 1)[0]);
  }
  return picks;
}
function buildOptionPool() {
  const pool = [];
  const activeFull = player.actives.length >= activeCap();
  const supportOwned = id => player.actives.some(a => a.supports.some(sp => sp && sp.id === id));
  // 只提供能立即装备的新技能；满栏后自然转向升级、被动与操作词条。
  if (!activeFull) for (const id of Object.keys(SKILL_DEFS)) {
    if (getActive(id)) continue;
    pool.push({ kind: 'active', id, tag: '[落笔]', tagColor: INK,
      name: SKILL_DEFS[id].name, desc: SKILL_DEFS[id].desc });
  }
  for (const [activeIndex, a] of player.actives.entries()) {
    // 落笔升级（数值）
    if (a.lvl < activeLevelCap()) pool.push({
      kind: 'active+', skill: a.id, tag: (a.lvl + 1 === 3 || a.lvl + 1 === 5) && SKILL_EVOLUTIONS[a.id] ? '[形态进化]' : '[强化]', tagColor: INK,
      name: SKILL_DEFS[a.id].name + ' Lv' + (a.lvl + 1), desc: activeUpgradeDesc(a.id, a.lvl + 1)
    });
    // 已有辅助升级（效果档位）
    for (const sp of a.supports) {
      if (sp.lvl < MAX_LVL) pool.push({
        kind: 'support+', skill: a.id, sup: sp.id, tag: '[辅助↑]', tagColor: PURPLE,
        name: (window.CharacterRuntime ? CharacterRuntime.supportName(sp.id) : SUPPORTS[sp.id].name) + ' Lv' + (sp.lvl + 1) + ' → ' + SKILL_DEFS[a.id].name,
        desc: supDesc(sp.id, sp.lvl + 1)
      });
    }
    const supportFull = a.supports.length >= supportCap(activeIndex);
    if (!supportFull) for (const s of Object.keys(SUPPORTS)) {
      if (!supportUsable(s, a.id) || supportOwned(s)) continue;
      pool.push({
        kind: 'support', skill: a.id, sup: s, tag: '[辅助]', tagColor: PURPLE,
        name: (window.CharacterRuntime ? CharacterRuntime.supportName(s) : SUPPORTS[s].name) + ' → ' + SKILL_DEFS[a.id].name, desc: 'Lv1：' + supDesc(s, 1)
      });
    }
  }
  for (const p of PASSIVES) {
    if (p.once && player.taken[p.id]) continue;
    if (p.available && !p.available()) continue;
    pool.push({ kind: 'passive', id: p.id, skill: p.skill, form: !!p.form, shield: !!p.shield,
      tag: p.form ? '[形态]' : (p.shield ? '[护盾]' : '[被动]'),
      tagColor: p.form ? (ATTR_COLOR[SKILL_ATTR[p.skill]] || INK) : (p.shield ? ARC : DARK), name: p.name, desc: p.desc });
  }
  const opNames = { dive: '潜墨', surge: '墨潮', absorb: player.characterId === 'colors' ? '彩墨' : '吸墨' };
  const opColors = { dive: INK, surge: ARC, absorb: PURPLE };
  for (const original of OPERATION_AFFIX_LIST) {
    const a = window.CharacterRuntime ? CharacterRuntime.operationAffix(original) : original;
    if (!a || player.characterId === 'idle' || hasAffix(a.skill, a.id)) continue;
    pool.push({ kind: 'opaffix', id: a.id, skill: a.skill, tag: '[' + opNames[a.skill] + '辅助]', tagColor: opColors[a.skill], name: a.name, desc: a.desc });
  }
  return pool;
}
function buildOptions() {
  const pool = buildOptionPool();
  const nPick = hasItem('crown') || (window.CharacterRuntime && CharacterRuntime.extraChoice()) ? 4 : 3;
  let picks;
  if (window.OptionDirectorRuntime) {
    picks = window.OptionDirectorRuntime.pick(pool, nPick);
  } else {
    picks = weightedOptionPicks(pool, nPick);
    const hasHeal = picks.length > 0 && Math.random() < 0.3;
    if (hasHeal) picks[Math.floor(Math.random() * picks.length)] = { kind: 'heal', tag: '[恢复]', tagColor: '#2f9e68', name: '恢复生命', desc: '立即恢复 30% 最大生命值' };
    if (!hasHeal && !picks.some(c => c.kind === 'passive')) {
      const idx = pool.findIndex(c => c.kind === 'passive');
      if (idx >= 0) picks[picks.length - 1] = pool[idx];
    }
  }
  if (window.SlotProgressionRuntime) picks = SlotProgressionRuntime.applyGuarantee(pool, picks);
  cards = picks;
  layoutCards(cards.length);
}
function rerollOptions() {
  if (state !== 'levelup' || Date.now() < levelupPickAfter || player.itemRerolls <= 0) return false;
  player.itemRerolls--; buildOptions(); return true;
}
function closeOptionSelection(starting) {
  cards = []; cardRects = []; cardDetailRects = []; state = 'play'; levelupPickAfter = 0;
  if (!starting) player.goldT = Math.max(player.goldT, 1);
}
function applyOption(i) {
  if (state === 'levelup' && Date.now() < levelupPickAfter) return false;
  const c = cards[i]; if (!c) return;
  const starting = c.kind === 'start';
  if ((c.kind === 'active' || c.kind === 'start') && player.actives.length < activeCap()) player.actives.push({ id: c.id, lvl: 1, supports: [], t: 0.3, uc: 0 });
  else if (c.kind === 'active+') { const a = getActive(c.skill); if (a && a.lvl < activeLevelCap()) a.lvl++; }
  else if (c.kind === 'support') { const a = getActive(c.skill); if (a && a.supports.length < supportCap(player.actives.indexOf(a))) a.supports.push({ id: c.sup, lvl: 1 }); }
  else if (c.kind === 'support+') {
    const a = getActive(c.skill);
    const sp = a && a.supports.find(s => s.id === c.sup);
    if (sp && sp.lvl < MAX_LVL) sp.lvl++;
  }
  else if (c.kind === 'passive') PASSIVES.find(p => p.id === c.id).fx();
  else if (c.kind === 'opaffix') player.affixes[c.skill][c.id] = true;
  else if (c.kind === 'heal') {
    const healed = Math.min(player.maxhp * 0.3, Math.max(0, player.maxhp - player.hp));
    player.hp = Math.min(player.maxhp, player.hp + player.maxhp * 0.3);
    floats.push({ x: player.x, y: player.y - 28, txt: healed > 0 ? '+' + Math.round(healed) : '生命已满', t: 0.7, color: c.tagColor });
  }
  closeOptionSelection(starting);
  if (starting) toast('潜墨可无敌位移但持续耗墨；涂新区域攒满墨潮');
}
function skipOption() {
  // 只允许放弃升级奖励；开局起手技能不可跳过。
  if (state !== 'levelup' || Date.now() < levelupPickAfter) return false;
  closeOptionSelection(false);
  return true;
}

/* ---------- 纸面手势：不接管自动战斗，只让玩家亲手改写战局 ---------- */
function screenToWorld(p) { return { x: camX + p.x / ZOOM, y: camY + p.y / ZOOM }; }
function pointSegDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
function strokeLen(ps) { let n = 0; for (let i = 1; i < ps.length; i++) n += Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y); return n; }
function simplifyStroke(ps, tol) {
  if (ps.length <= 2) return ps.slice();
  let maxD = 0, idx = 0;
  for (let i = 1; i < ps.length - 1; i++) {
    const d = pointSegDist(ps[i], ps[0], ps[ps.length - 1]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD <= tol) return [ps[0], ps[ps.length - 1]];
  const left = simplifyStroke(ps.slice(0, idx + 1), tol), right = simplifyStroke(ps.slice(idx), tol);
  return left.slice(0, -1).concat(right);
}
function recognizeStroke(ps) {
  if (!ps || ps.length < 2) return { kind: 'none' };
  const len = strokeLen(ps); if (len < 20) return { kind: 'none' };
  const sp = simplifyStroke(ps, 7), first = ps[0], last = ps[ps.length - 1];
  let cx = 0, cy = 0;
  for (const p of ps) { cx += p.x; cy += p.y; }
  cx /= ps.length; cy /= ps.length;
  const close = Math.hypot(last.x - first.x, last.y - first.y);
  if (ps.length >= 8 && len > 70 && close < Math.max(30, len * 0.18)) {
    let turn = 0, mean = 0;
    const rs = [];
    for (const p of ps) { const r = Math.hypot(p.x - cx, p.y - cy); rs.push(r); mean += r; }
    mean /= rs.length;
    let variance = 0;
    for (const r of rs) variance += (r - mean) ** 2;
    for (let i = 2; i < ps.length; i++) {
      const a1 = Math.atan2(ps[i - 1].y - ps[i - 2].y, ps[i - 1].x - ps[i - 2].x);
      const a2 = Math.atan2(ps[i].y - ps[i - 1].y, ps[i].x - ps[i - 1].x);
      let da = a2 - a1;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      turn += da;
    }
    if (mean > 16 && Math.abs(turn) > 4.2 && Math.sqrt(variance / rs.length) / mean < 0.38)
      return { kind: 'circle', x: cx, y: cy, r: mean };
  }
  if (sp.length === 3) {
    const a = sp[0], b = sp[1], c = sp[2];
    const ab = Math.hypot(a.x - b.x, a.y - b.y), bc = Math.hypot(b.x - c.x, b.y - c.y);
    const chord = Math.hypot(c.x - a.x, c.y - a.y), height = pointSegDist(b, a, c);
    const u = Math.atan2(a.y - b.y, a.x - b.x), v = Math.atan2(c.y - b.y, c.x - b.x);
    let da = Math.abs(u - v); if (da > Math.PI) da = Math.PI * 2 - da;
    if (ab > 22 && bc > 22 && chord > 30 && height > 20 && da > 0.35 && da < 2.35 && len < (ab + bc) * 1.35)
      return { kind: 'v', a, b, c };
  }
  if (sp.length >= 4 && sp.length <= 8 && len > 55) {
    let turns = 0, prevSign = 0;
    for (let i = 2; i < sp.length; i++) {
      const a1 = Math.atan2(sp[i - 1].y - sp[i - 2].y, sp[i - 1].x - sp[i - 2].x);
      const a2 = Math.atan2(sp[i].y - sp[i - 1].y, sp[i].x - sp[i - 1].x);
      let da = a2 - a1;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const sign = Math.abs(da) > 0.55 ? Math.sign(da) : 0;
      if (sign && prevSign && sign !== prevSign) turns++;
      if (sign) prevSign = sign;
    }
    if (turns >= 1) return { kind: 'zig', points: sp };   // Z 形三段折线即可触发，更多折返同样有效
  }
  if (sp.length === 2 && len >= 20) return { kind: 'line', a: sp[0], b: sp[1] };
  return { kind: 'none' };
}
function segmentCross(a, b, c, d) {
  const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  if (Math.abs(den) < 0.001) return null;
  const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
  const u = -((a.x - b.x) * (a.y - c.y) - (a.y - b.y) * (a.x - c.x)) / den;
  if (t < 0.08 || t > 0.92 || u < 0.08 || u > 0.92) return null;
  const ang = Math.abs(Math.sin(Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(d.y - c.y, d.x - c.x)));
  if (ang < 0.55) return null;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}
function gestureMessage(txt) { if (gestureNoticeT <= 0) { toast(txt); gestureNoticeT = 1.25; } }
function spendInk(kind, cost, cd) {
  if (gestureCooldowns[kind] > 0) return false;
  if (player.ink < cost) { gestureMessage('墨水不够，潜入己方墨迹补墨'); return false; }
  player.ink -= cost; gestureCooldowns[kind] = cd; return true;
}
function gestureCalc(id) {
  const a = getActive(id) || { id, lvl: 1, supports: [] };
  return { a, c: skillCalc(a) };
}
function castCross(g1, g2, hitScreen) {
  const a = screenToWorld(g1.a), b = screenToWorld(g1.b), c = screenToWorld(g2.a), d = screenToWorld(g2.b);
  const center = screenToWorld(hitScreen);
  const shot = ebullets.filter(eb => eb.life > 0 && Math.min(pointSegDist(eb, a, b), pointSegDist(eb, c, d)) < 26);
  const targets = enemies.filter(e => !e.dead && !e.boss &&
    Math.min(pointSegDist(e, a, b), pointSegDist(e, c, d)) < e.r + 17 &&
    e.hp / e.maxhp <= (e.elite ? 0.25 : 0.55))
    .sort((e1, e2) => Math.hypot(e1.x - center.x, e1.y - center.y) - Math.hypot(e2.x - center.x, e2.y - center.y)).slice(0, 5);
  if (!shot.length && !targets.length) { gestureMessage('画叉可擦弹，或擦除残血小怪'); return; }
  const elite = targets.some(e => e.elite), cost = elite ? 60 : (targets.length ? 40 : 25);
  if (!spendInk('cross', cost, 2.2)) return;
  for (const eb of shot) { eb.life = 0; sparks.push({ x: eb.x, y: eb.y, t: 0.18, color: INK }); }
  for (const e of targets) {
    if (!e.elite) {
      redrawOutlines.push({ x: e.x, y: e.y, r: e.r, type: e.type, t: 8, seed: e.id, dead: false });
      if (redrawOutlines.length > 12) redrawOutlines.shift();
    }
    killEnemy(e); sparks.push({ x: e.x, y: e.y, t: 0.18, color: INK });
  }
  shakeT = Math.max(shakeT, 0.16);
  toast(targets.length ? '画叉擦除！在淡影上画圈可重画' : '敌方弹幕被擦掉了！');
}
function castCircle(g) {
  const center = screenToWorld(g), wr = g.r / ZOOM;
  const ghost = redrawOutlines.filter(o => !o.dead && Math.hypot(o.x - center.x, o.y - center.y) < wr + o.r)
    .sort((a, b) => Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y))[0];
  if (ghost) {
    if (minions.filter(m => m.redrawn).length >= 3) { gestureMessage('重画友军最多同时存在 3 个'); return; }
    if (!spendInk('redraw', 45, 2.5)) return;
    ghost.dead = true;
    const c = { col: INK, rapid: 0, sweep: 0 };
    minions.push({ x: ghost.x, y: ghost.y, t: 20, atkCd: 0, dmg: 24 * player.dmgMul * (1 + player.eqAtk / 100),
      dot: 0, walk: 0, rad: 1.3, vuln: 0, c, redrawn: true });
    sparks.push({ x: ghost.x, y: ghost.y, t: 0.18, color: INK });
    floats.push({ x: ghost.x, y: ghost.y - 24, txt: '重画！', t: 0.9, color: INK, weak: true });
    toast('敌人被重画成了友军！');
    return;
  }
  if (!spendInk('circle', 55, 4)) return;
  const gc = gestureCalc(getActive('candle') ? 'candle' : (getActive('cola') ? 'cola' : 'candle')), c = gc.c;
  const radius = Math.max(50, Math.min(115, wr)) * c.rad;
  fields.push({ kind: 'scribble', x: center.x, y: center.y, r: radius, t: 4.5 * (1 + c.lingerT), tick: 0, dmg: 18 * c.dmg, c });
  novas.push({ x: center.x, y: center.y, t: 0.35, max: radius, col: c.col });
}
function castV(g) {
  if (!spendInk('v', 45, 3)) return;
  const origin = screenToWorld(g.b), end1 = screenToWorld(g.a), end2 = screenToWorld(g.c);
  const base = Math.atan2(origin.y - (end1.y + end2.y) / 2, origin.x - (end1.x + end2.x) / 2);
  const gc = gestureCalc('tornado'), a = gc.a, c = gc.c, n = 2 + c.count + (a.lvl >= 5 ? 2 : 0);
  for (let i = 0; i < n; i++) {
    fireBullet(origin.x, origin.y, base + (i - (n - 1) / 2) * 0.18, 420 * c.proj,
      34 * c.dmg * (1 + c.bdmg) * (a.lvl >= 5 ? 1.2 : 1), 'torn',
      Object.assign(projOpts(c, 1.5), { hits: 1 + c.pierce, extra: 1 + c.chain + (a.lvl >= 5 ? 2 : 0),
        gen: a.lvl >= 5 ? 3 : (a.lvl >= 3 ? 2 : 1), big: true }));
  }
}
function castZig(g) {
  const ps = g.points.map(screenToWorld), last = ps[ps.length - 1];
  const first = nearestEnemy(last.x, last.y, 260);
  if (!first) { gestureMessage('折线末端要靠近怪物，才能接上电弧'); return; }
  if (!spendInk('zig', 50, 3.5)) return;
  const gc = gestureCalc('arc'), a = gc.a, c = gc.c;
  let cur = first, sx = ps[0].x, sy = ps[0].y, dmg = 44 * c.dmg;
  const hitSet = [];
  for (let j = 0; j <= 5 + c.chain + (a.lvl >= 3 ? 1 : 0) && cur; j++) {
    lightnings.push({ x1: sx, y1: sy, x2: cur.x, y2: cur.y, t: 0.32, delay: j * 0.08, prog: 0, tgt: cur, dmg, c });
    if (a.lvl >= 5) fields.push({ kind: 'thunder', x: cur.x, y: cur.y, r: 52 * c.rad, t: 2.2, tick: 0.18 + j * 0.04, dmg: 7 * c.dmg, c });
    hitSet.push(cur); sx = cur.x; sy = cur.y; dmg *= 0.85;
    let nxt = null, bd = (180 * c.rad) ** 2;
    for (const e of enemies) {
      if (e.dead || hitSet.includes(e)) continue;
      const d2 = (e.x - sx) ** 2 + (e.y - sy) ** 2;
      if (d2 < bd) { bd = d2; nxt = e; }
    }
    cur = nxt;
  }
}
function finishGesture(ps) {
  if (state !== 'play' || !ps || ps.length < 2) return;
  const g = recognizeStroke(ps);
  if (g.kind === 'line') {
    if (pendingGesture && gameTime - pendingGesture.t <= 0.48) {
      const previous = pendingGesture.g;
      const hit = segmentCross(previous.a, previous.b, g.a, g.b);
      if (hit) { pendingGesture = null; castCross(previous, g, hit); setDrawMode(false); return; }
    }
    pendingGesture = { g, t: gameTime }; drawModeT = 0.75; return;   // 给第二笔叉留一个短窗口
  }
  pendingGesture = null;
  if (g.kind === 'circle') castCircle(g);
  else if (g.kind === 'v') castV(g);
  else if (g.kind === 'zig') castZig(g);
  setDrawMode(false);   // 每次只画一个手势，随后立即回到单手移动
}

/* ---------- 输入 ---------- */
// 结束页不能裸 resetGame：正常失败先结算，Boss 结束页交给已有的三个按钮。
// 否则新 player 没有 characterId／初始落笔，绘制却会从存档回退出战外观。
function handleEndInput() {
  const runtime = window.__metaRuntime;
  if (!runtime) { resetGame(); return true; } // 独立战斗测试环境兜底
  const run = runtime.run;
  if (state === 'over' && run && run.mode !== 'bossTest' && !run.settled) return runtime.confirmDefeat();
  return false;
}
window.addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (isDesktopLayout() && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(e.key.toLowerCase())) e.preventDefault();
  if ((state === 'levelup' || state === 'start') && ['1', '2', '3', '4'].includes(e.key)) applyOption(+e.key - 1);
  if ((state === 'over' || state === 'win') && (e.key === ' ' || e.key === 'Enter')) {
    if (handleEndInput()) { e.preventDefault(); e.stopImmediatePropagation(); }
    return;
  }
  if (!e.repeat && state === 'play' && e.key === ' ') { e.preventDefault(); toggleDive(); }
  if (!e.repeat && state === 'play' && e.key.toLowerCase() === 'q') { e.preventDefault(); startInkSurgeCharge(); }
  if (!e.repeat && state === 'play' && e.key.toLowerCase() === 'e') castAbsorb();
});
window.addEventListener('keyup', e => {
  const key = e.key.toLowerCase(); keys[key] = false;
  if (key === 'q') releaseInkSurgeCharge();
});
window.addEventListener('blur', () => {
  if (player.surgeCharging) cancelInkSurgeCharge(player.surgePointerId);
});

function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / (r.width / W), y: (e.clientY - r.top) / (r.height / H) };
}
function pointInRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
function pointInControlCircle(p, r) {
  const radius = Math.min(r.w, r.h) / 2;
  return Math.hypot(p.x - (r.x + r.w / 2), p.y - (r.y + r.h / 2)) <= radius;
}
// 手机浏览器：阻止长按全选/系统菜单及双指缩放，但不拦截 Pointer Events 的多指输入
for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange', 'gestureend']) {
  canvas.addEventListener(type, e => e.preventDefault());
}
canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  const p = toLogical(e);
  if (state === 'levelup' || state === 'start') {
    if (state === 'levelup' && pointInRect(p, skipOptionRect)) { skipOption(); return; }
    for (let i = 0; i < cardRects.length; i++) {
      const r = cardRects[i];
      if (pointInRect(p, r)) { applyOption(i); return; }
    }
    return;
  }
  if (state === 'over' || state === 'win') {
    if (handleEndInput()) e.stopImmediatePropagation();
    return;
  }
  if (state !== 'play') return;
  // 普通角色的技能按钮优先且使用独立触点；手机圆钮仅响应圆内，桌面保留矩形按钮。
  if (player.characterId !== 'idle') {
    const hitControl = isDesktopLayout() ? pointInRect : pointInControlCircle;
    if (hitControl(p, absorbRect)) { castAbsorb(); return; }
    if (hitControl(p, specialRect)) {
      if (startInkSurgeCharge(e.pointerId) && canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (hitControl(p, diveRect)) { toggleDive(); return; }
  }
  if (joy.active || pointInRect(p, buildRect)) return;
  const idleLowerHalf = player.characterId === 'idle' && p.y >= H / 2;
  const normalJoystickArea = Math.hypot(p.x - JOY_HOME.x, p.y - JOY_HOME.y) <= JOY_HOME.r + 26;
  if (!isDesktopLayout() && (idleLowerHalf || normalJoystickArea)) {
    // 触点即摇杆中心；挂机者可在整个下半屏启动，养成按钮仍独立响应。
    joy.active = true; joy.id = e.pointerId; joy.bx = p.x; joy.by = p.y; joy.dx = 0; joy.dy = 0;
  }
});
canvas.addEventListener('pointermove', e => {
  if (!joy.active || e.pointerId !== joy.id) return;
  const p = toLogical(e);
  let dx = p.x - joy.bx, dy = p.y - joy.by;
  const len = Math.hypot(dx, dy), max = JOY_HOME.r;
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  joy.dx = dx / max; joy.dy = dy / max;
});
function endPointer(e) {
  if (e.type === 'pointercancel') cancelInkSurgeCharge(e.pointerId);
  else releaseInkSurgeCharge(e.pointerId);
  if (joy.active && e.pointerId === joy.id) { joy.active = false; joy.dx = 0; joy.dy = 0; }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

function updateHazards(dt) {
  for (const hz of hazards) {
    if (!hz.done) {
      hz.delay -= dt;
      if (hz.delay <= 0) {
        if (typeof DiveCounterRuntime !== 'undefined' && hazardTouchesCircle(hz, player.x, player.y, DiveCounterRuntime.radius())) {
          DiveCounterRuntime.trigger();
        }
        if (player.absorbT > 0 && hazardTouchesCircle(hz, player.x, player.y, player.absorbRadius) && reflectHazard(hz)) continue;
        hz.done = true; shakeT = Math.max(shakeT, 0.12);
        let hit = false;
        if (hz.kind === 'meteor' || hz.kind === 'inklob') {
          // 新喷墨落点严格使用所画半径；旧 Boss 陨石保留原有 8 像素判定余量。
          hit = Math.hypot(player.x - hz.x, player.y - hz.y) < hz.r + (hz.kind === 'meteor' ? 8 : 0);
          sparks.push({ x: hz.x, y: hz.y, t: 0.18 });
          if (hz.kind === 'inklob') addTemporaryHostileInk(hz.x, hz.y, hz.poolDuration, hz.r, hz.sourceId);
        } else {
          const d = Math.hypot(player.x - hz.x, player.y - hz.y);
          let da = Math.atan2(player.y - hz.y, player.x - hz.x) - hz.ang;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          hit = d < hz.range && Math.abs(da) < hz.arc / 2;
        }
        if (hit) {
          hurtPlayer(hz.dmg, 'hazard', enemies.find(e => e.id === hz.sourceId));
          if (state === 'over') return false;
        }
      }
    } else hz.t -= dt;
  }
  hazards = hazards.filter(h => !h.done || h.t > 0);
  return true;
}

/* ---------- 主更新 ---------- */
function update(dt) {
  const extraction = !!(window.ExtractionRuntime && ExtractionRuntime.active());
  if (!extraction && finalRewardsPending && !drops.some(dr => dr.bossSet || dr.material === 'characterToken')) { finalRewardsPending = false; crumpleT = 0.8; state = 'win'; return; }
  gameTime += dt;
  updateTemporaryInkPatches(dt);
  regenInkResourceBudgets(dt);
  crumpleT = Math.max(0, crumpleT - dt);
  player.noInkT = Math.max(0, player.noInkT - dt);
  const st = curSt();
  if (!extraction && st !== curStage) {   // 翻页：每关使用局内种子派生的新地形，整局重开才换基础种子
    curStage = st; crumpleT = Math.max(crumpleT, 0.45);
    if (typeof TerrainRuntime !== 'undefined') {
      TerrainRuntime.setStage(st);
      if (!TerrainRuntime.canOccupy(player.x, player.y, player.r, { diving: player.diving })) TerrainRuntime.ensureSurface(player);
      for (const e of enemies) {
        e.__terrainNav = null;
        TerrainRuntime.ensureSurface(e);
      }
    }
    toast('翻到第 ' + st + ' 页 · ' + STAGE_NAMES[st - 1]);
    if (window.SlotProgressionRuntime && SlotProgressionRuntime.onStage(st)) return;
  }
  if (!extraction && player.level % 10 === 0 && bossStageSpawned < st) { bossStageSpawned = st; spawnBoss(st); }

  player.condDmg = 1;
  if (hasItem('cap4')) player.condDmg *= 1 + 0.08 * player.actives.length;
  player.absorbT = Math.max(0, player.absorbT - dt);
  player.absorbCd = Math.max(0, player.absorbCd - dt);
  updateInkSurgeCharge(dt);
  const ground = updatePlayerInk(dt);
  if (state === 'over') return;

  let mx = 0, my = 0;
  if (keys['w'] || keys['arrowup']) my -= 1;
  if (keys['s'] || keys['arrowdown']) my += 1;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  if (joy.active) { mx = joy.dx; my = joy.dy; }
  if (window.CharacterRuntime) {
    const colorMove = CharacterRuntime.colorMovement(mx, my);
    mx = colorMove.x; my = colorMove.y;
  }
  const ml = Math.hypot(mx, my);
  // 摇杆只决定方向；只要拖动就保持最大移动速度
  if (ml > 0) { mx /= ml; my /= ml; }
  player.hurtBoostT = Math.max(0, player.hurtBoostT - dt);
  player.leechT += dt;
  if (player.leechT >= 1) { player.leechT %= 1; player.leechN = 0; }
  // 潜墨看移动方向身前 28 像素：向外探索减速并铺墨，朝己方墨迹回游立即恢复
  const lookAhead = BATTLE.dive.lookAhead || 28;
  const diveOffInkPath = player.diving && ml > 0.1 && !inkCircleHas(
    player.x + mx * lookAhead, player.y + my * lookAhead, 4, false);
  const routeBoost = player.diving ? BATTLE.dive.speed : (ground.own ? BATTLE.ink.ownSpeed : 1);
  const hostileSlow = ground.hostile ? BATTLE.ink.hostileSpeed : 1;
  const diveOffInkSlow = diveOffInkPath ? (hasAffix('dive', 'grayboat') ? 0.6 : BATTLE.dive.offOwnSpeed) : 1;
  const spdNow = player.speed * player.eqSpd * routeBoost * hostileSlow * diveOffInkSlow * (hasItem('shoes') && player.hurtBoostT > 0 ? 1.3 : 1);
  if (terrainOn()) {
    if (!TerrainRuntime.canOccupy(player.x, player.y, player.r, { diving: player.diving })) TerrainRuntime.ensureSurface(player);
    TerrainRuntime.move(player, mx * spdNow * dt, my * spdNow * dt, { diving: player.diving });
  } else {
    player.x += mx * spdNow * dt;
    player.y += my * spdNow * dt;
    player.x = clampW(player.x, 14); player.y = clampH(player.y, 14);
  }
  if (extraction) ExtractionRuntime.afterPlayerMove();
  if (typeof CreatureGameRuntime !== 'undefined') CreatureGameRuntime.updatePlayer(player, dt);
  if (ml > 0.1) {
    player.walk += dt * 10; player.faceA = Math.atan2(my, mx);
    if (!player.diving || diveOffInkPath) {
      const trailCol = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
      addLinkedTrail(player, player.x, player.y, trailCol, false,
        14, 1.2, 12, 'trailX', 'trailY', 'trailS', player.diving);
    }
  }
  player.hurtT = Math.max(0, player.hurtT - dt);
  player.goldT = Math.max(0, player.goldT - dt);
  shakeT = Math.max(0, shakeT - dt);

  const bossAlive = finalRewardsPending || enemies.some(e => e.boss && !e.dead);
  if (!bossAlive || extraction) {   // 普通闯关 Boss 在场停刷；搜打撤始终只使用据点守军。
    if (!extraction) {
      const interval = Math.max(0.18, 1.1 - gameTime * 0.0015);
      const density = (gameTime < 30 ? 2 : (gameTime < 90 ? 3 : 4)) * (BATTLE.spawning.spawnRateMul ?? 1);
      spawnAcc += dt * density;
      while (spawnAcc > interval) { spawnAcc -= interval; spawnEnemy(); }
      if (gameTime >= nextHordeT) {
        spawnHorde();
        nextHordeT = gameTime + (gameTime < 90 ? 15 : 20);
      }
    }
    if (levelupDelayT < 0 && player.xp >= player.xpNext) levelupDelayT = BATTLE.feedback.levelupDelay;
  }
  // 经验满后先留出 0.5 秒看清战斗结果；墨潮蓄力期间暂停倒计时，松手或取消后再升级。
  if (levelupDelayT >= 0) {
    if (!player.surgeCharging) levelupDelayT -= dt;
    if (levelupDelayT <= 0 && !player.surgeCharging) {
      levelupDelayT = -1;
      player.xp -= player.xpNext; player.level++;
      player.xpNext = xpForNextLevel(player.level);
      state = 'levelup'; buildOptions(); levelupPickAfter = Date.now() + 500;
      return;
    }
  }

  updateSkills(dt);

  const kbDecay = Math.exp(-dt * 12);
  for (const e of enemies) {
    if (e.dead) continue;
    e.hitCd = Math.max(0, e.hitCd - dt);
    e.flash = Math.max(0, e.flash - dt);
    e.squash = Math.max(0, e.squash - dt);
    e.vulnT = Math.max(0, (e.vulnT || 0) - dt);
    e.slowT = Math.max(0, (e.slowT || 0) - dt);
    e.spinSlowT = Math.max(0, (e.spinSlowT || 0) - dt);
    e.boomCd = Math.max(0, (e.boomCd || 0) - dt);
    e.vorCd = Math.max(0, (e.vorCd || 0) - dt);
    e.areaVulnT = Math.max(0, (e.areaVulnT || 0) - dt);
    e.stunT = Math.max(0, (e.stunT || 0) - dt);
    e.impactFreezeT = Math.max(0, (e.impactFreezeT || 0) - dt);
    e.parryKbT = Math.max(0, (e.parryKbT || 0) - dt);
    e.comboT = Math.max(0, (e.comboT || 0) - dt);
    if (e.comboT <= 0) e.comboN = 0;
    if (e.stainT > 0) {   // 墨渍残留：离开范围后仍受余伤
      const dealt = Math.min(Math.max(0, e.hp), e.stainDps * dt);
      recordSkillDamage(e.stainSkill, dealt);
      e.stainT -= dt; e.hp -= dealt;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.type === 'sprayer') {
      e.inkCd -= dt;
      if (e.inkCd <= 0) { e.inkCd = 2.8; addHostileInk(e.x, e.y, 8, 27, e.id); }
    }
    const inkFactor = enemyInkFactor(e);
    const spinFactor = e.spinSlowT > 0 ? 0.8 : 1;
    const sf = (e.colorSlowT > 0 ? 0.4 : (e.slowT > 0 ? 0.5 : 1)) * spinFactor * inkFactor;   // 冰潮强减速 60%，普通冰霜减速 50%
    if (e.dotT > 0) {
      const dealt = Math.min(Math.max(0, e.hp), e.dotDps * dt);
      recordSkillDamage(e.dotSkill, dealt);
      e.dotT -= dt; e.hp -= dealt;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (terrainOn() && !TerrainRuntime.canOccupy(e.x, e.y, e.r)) TerrainRuntime.ensureSurface(e);
    const terrainPrevX = e.x, terrainPrevY = e.y;
    const terrainDt = dt * (e.colorSlowT > 0 ? 0.4 : (e.slowT > 0 ? 0.55 : 1)) * spinFactor * inkFactor;
    if (e.stunT <= 0 && !(e.impactFreezeT > 0)) {   // 重击局部顿帧：只停当前怪物，不冻结整场战斗
      if (e.shade) updateInkShade(e, dt * sf);
      else if (e.boss) updateBoss(e, dt * spinFactor * inkFactor);   // 冰冻只拖慢 Boss 走位，不延长前摇、连段、收招或攻击冷却
      else if (isShooter(e)) updateShooter(e, dt * sf);
      else if (isInkEater(e) && updateInkEater(e, dt * inkFactor * spinFactor)) { /* 吸墨怪优先抢墨 */ }
      else if (e.type === 'plane' && e.specialT <= 0) {
        if (terrainOn()) {
          const moved = TerrainRuntime.navigate(e, player.x, player.y, e.sp * sf, dt);
          const md = Math.hypot(e.x - terrainPrevX, e.y - terrainPrevY) || 1;
          e.vx = (e.x - terrainPrevX) / md; e.vy = (e.y - terrainPrevY) / md;
        } else { e.x += e.vx * e.sp * sf * dt; e.y += e.vy * e.sp * sf * dt; }
      } else if (e.specialT <= 0) {
        const hidden = player.diving && Math.hypot(player.x - e.x, player.y - e.y) > 85;
        const tx = hidden ? player.lastSeenX : player.x, ty = hidden ? player.lastSeenY : player.y;
        if (terrainOn()) TerrainRuntime.navigate(e, tx, ty, e.sp * sf, dt);
        else {
          const a = Math.atan2(ty - e.y, tx - e.x);
          e.x += Math.cos(a) * e.sp * sf * dt; e.y += Math.sin(a) * e.sp * sf * dt;
        }
        e.walk += dt * (e.type === 'spider' ? 14 : 8);
      }
    }
    const lockedCharge = e.boss && (e.mode === 'charge' || (e.huntMode === 'active' &&
      (e.attack === 'charge' || (typeof BossStandardRuntime !== 'undefined' && BossStandardRuntime.isCharge(e)))));
    if (e.boss && terrainOn()) TerrainRuntime.recover(e, terrainPrevX, terrainPrevY, player, terrainDt, !lockedCharge);
    else if (terrainOn()) TerrainRuntime.move(e, e.kbx * dt, e.kby * dt);
    else { e.x += e.kbx * dt; e.y += e.kby * dt; }
    e.x = clampW(e.x, e.r); e.y = clampH(e.y, e.r);
    e.kbx *= kbDecay; e.kby *= kbDecay;
    // 在实际 AI、减速、击退和边界约束全部结算后驱动多足动作
    const d = Math.hypot(player.x - e.x, player.y - e.y);
    const onscreen = e.x >= camX - 70 && e.x <= camX + VIEW_W + 70 && e.y >= camY - 70 && e.y <= camY + VIEW_H + 70;
    if (e.type === 'spider') ProceduralLocomotion.updateSpiderLocomotionLOD(e, dt, d, onscreen);
    else if (e.hexapod && typeof HexapodRuntime !== 'undefined') HexapodRuntime.update(e, dt);
    else if (typeof CreatureGameRuntime !== 'undefined') CreatureGameRuntime.updateEnemy(e, dt, d, onscreen);
    if (e.stunT <= 0 && !(e.impactFreezeT > 0) && !e.boss && !e.shade && !isShooter(e)) {
      if (isSpecialMelee(e)) updateSpecialMelee(e, dt);
      else updateMeleeSwing(e, dt);
      if (state === 'over') return;
    } else if (e.stunT <= 0 && !(e.impactFreezeT > 0) && !e.huntBoss && (e.boss || e.shade) && d < e.r + 10 && e.hitCd <= 0) {
      if (player.absorbT > 0 && reflectMeleeSwing(e)) continue;
      e.hitCd = 0.9;
      addHostileInk(e.x, e.y, 3, 18, e.id);
      hurtPlayer(e.dmg, 'enemy', e);
      if (state === 'over') return;
    }
  }
  updateEnemyTrails(dt);
  updateInkStains(dt);

  for (const b of bullets) {
    if (b.homing) {   // 追踪笔迹：限速度转向最近敌人
      const ht = nearestEnemy(b.x, b.y, 520);
      if (ht) {
        const cur = Math.atan2(b.vy, b.vx);
        let da = Math.atan2(ht.y - b.y, ht.x - b.x) - cur;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const turn = Math.max(-b.homing * dt, Math.min(b.homing * dt, da));
        const sp0 = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(cur + turn) * sp0; b.vy = Math.sin(cur + turn) * sp0;
      }
    }
    const terrainBulletX = b.x, terrainBulletY = b.y;
    const spd = Math.hypot(b.vx, b.vy) || 1;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.kind === 'boom') {   // 回力橡皮擦：飞出 260 后旋回；返程增伤，接回缩短当前冷却
      b.traveled = (b.traveled || 0) + spd * dt;
      if (b.traveled > 260) {
        b.returning = true;
        const bt = b.chainN > 0 ? nearestEnemy(b.x, b.y, 400) : null;
        const ra = bt ? Math.atan2(bt.y - b.y, bt.x - b.x) : Math.atan2(player.y - b.y, player.x - b.x);
        b.vx = Math.cos(ra) * spd; b.vy = Math.sin(ra) * spd;
        if (!bt && Math.hypot(player.x - b.x, player.y - b.y) < 22) {
          b.life = 0;
          const active = getActive('boomerang');
          if (active) active.t *= 0.65;
          novas.push({ x: player.x, y: player.y, t: 0.35, max: 30, col: b.col });
          continue;
        }
      }
    }
    if (b.kind === 'ink' && b.bounce > 0) {   // 墨滴撞纸边反弹：反弹后增伤并弱追踪
      let bounced = false;
      if (b.x < WORLD_L + 6 || b.x > WORLD_R - 6) { b.vx = -b.vx; b.bounce--; b.x = clampW(b.x, 6); bounced = true; }
      if (b.y < WORLD_T + 6 || b.y > WORLD_B - 6) { b.vy = -b.vy; b.bounce--; b.y = clampH(b.y, 6); bounced = true; }
      if (bounced) { b.rebounded = true; b.homing = Math.max(b.homing || 0, 2.4); }
    }
    if (terrainOn() && b.life > 0) {
      const terrainHit = TerrainRuntime.projectileHit(terrainBulletX, terrainBulletY, b.x, b.y, 3 * (b.rad || 1) * (b.size || 1));
      if (terrainHit) {
        b.x = terrainHit.x; b.y = terrainHit.y; b.life = 0;
        sparks.push({ x: b.x, y: b.y, t: 0.16, color: b.col || INK });
      }
    }
    if (b.col) {
      const inkRadius = 6 * (b.rad || 1) * (b.size || 1) / 0.78;
      addLinkedTrail(b, b.x, b.y, b.col, false, inkRadius, 0.55, 16, 'inkX', 'inkY', 'inkS');
    }
    if (b.life <= 0) continue;
    if (b.arm > 0) { b.arm -= dt; continue; }   // 分裂后先飞离原目标，避免同帧连续引爆
    for (const e of enemies) {
      if (e.dead) continue;
      if (b.kind === 'boom' && e.boomCd > 0) continue;   // 往返多次命中：0.4s 免疫
      const trackHit = b.kind !== 'boom' && b.kind !== 'chain';
      if (trackHit && b.hitTargetIds && b.hitTargetIds.includes(e.id)) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 6 * (b.rad || 1) * (b.size || 1)) {
        if (trackHit) {
          if (!b.hitTargetIds) b.hitTargetIds = [];
          b.hitTargetIds.push(e.id);
        }
        if (b.kind === 'torn' && !b.split) {
          b.split = true; b.life = 0;
          hurtEnemy(e, b.dmg, b.dmg * b.dot, b.x, b.y, b.vuln, b.critAdd, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
          const nextGen = b.gen || 0, n = (nextGen > 0 ? 3 : 4) + b.extra;
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
            fireBullet(b.x, b.y, ang, 300 * b.proj, b.dmg * 0.6, nextGen > 0 ? 'torn' : 'nib',
              { hits: 1, dot: b.dot, rad: b.rad, vuln: b.vuln, life: 0.8, critAdd: b.critAdd, col: b.col,
                hadesSkill: b.hadesSkill, paperSource: b.paperSource, paperProxy: b.paperProxy, colorCastId: b.colorCastId,
                hitTargetIds: b.hitTargetIds.slice(),
                gen: nextGen - 1, extra: Math.max(0, (b.extra || 0) - 1), arm: nextGen > 0 ? 0.12 : 0 });
          }
          break;
        }
        if (b.kind === 'chain' && b.chainLeft > 0) {
          if (window.EvolutionRuntime) window.EvolutionRuntime.beforeChainHit(b, e);
          const rawDmg = b.dmg;
          hurtEnemy(e, rawDmg, rawDmg * b.dot, b.x, b.y, b.vuln, b.critAdd, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
          b.chainLeft--;
          if (window.EvolutionRuntime) window.EvolutionRuntime.afterChainHit(b, e);
          const nxt = nearestEnemy(b.x, b.y, 170, e);
          if (nxt) {
            b.dmg *= 0.7;
            const a = Math.atan2(nxt.y - b.y, nxt.x - b.x), s = Math.hypot(b.vx, b.vy);
            b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s;
            lightnings.push({ x1: b.x, y1: b.y, x2: nxt.x, y2: nxt.y, t: 0.12, col: b.col });
          } else {
            b.life = 0;
            const repeatC = Object.assign({}, b.c, { col: b.col, hadesSkill: 'chainclip', followup: 0, reburst: 0,
              paperSource: b.paperSource, paperProxy: b.paperProxy, colorCastId: b.colorCastId });
            for (let k = 0; k < b.chainLeft; k++) lightnings.push({
              x1: e.x, y1: e.y, x2: e.x, y2: e.y, t: 0.12, delay: 0.15 * (k + 1), prog: 0,
              tgt: e, dmg: rawDmg * 0.45, c: repeatC, col: b.col, chainRepeat: true
            });
          }
          break;
        }
        if (b.kind === 'boom') {
          e.boomCd = 0.4;
          const damage = b.dmg * (b.returning ? 1.35 : 1);
          hurtEnemy(e, damage, damage * b.dot, b.x, b.y, b.vuln, b.critAdd, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
          if (b.chainN > 0) b.chainN--;
          continue;
        }
        const damage = b.dmg * (e.slowT > 0 ? (b.slowBonus || 1) : 1) * (b.rebounded ? (b.reboundMul || 1) : 1);
        hurtEnemy(e, damage, damage * b.dot, b.x, b.y, b.vuln, b.critAdd, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
        if (b.slow) e.slowT = Math.max(e.slowT || 0, b.slow);
        if (b.blast) {   // 爆裂笔尖：命中溅射墨花
          addSkillInkDisk(b.x, b.y, 60, b.col, 0.25);
          for (const e2 of enemies) {
            if (!e2.dead && e2 !== e && Math.hypot(e2.x - b.x, e2.y - b.y) < 60 + e2.r)
              hurtEnemy(e2, b.dmg * b.blast, 0, b.x, b.y, undefined, 0, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
          }
          sparks.push({ x: b.x, y: b.y, t: 0.18, color: b.col });
        }
        if (b.kind === 'pin' && b.aoe) {   // 大头钉命中小爆裂
          addSkillInkDisk(b.x, b.y, b.aoeR, b.col, 0.25);
          for (const e2 of enemies) {
            if (!e2.dead && e2 !== e && Math.hypot(e2.x - b.x, e2.y - b.y) < b.aoeR + e2.r)
              hurtEnemy(e2, b.aoe, 0, b.x, b.y, b.vuln, 0, 0, b.col, false, b.hadesSkill, b.paperSource, b.paperProxy, b.colorCastId);
          }
          sparks.push({ x: b.x, y: b.y, t: 0.18, color: b.col });
          if (b.chainN > 0) {   // 爆裂后仍可弹射
            b.chainN--;
            const nxt = nearestEnemy(b.x, b.y, 170, e);
            if (nxt) {
              const a = Math.atan2(nxt.y - b.y, nxt.x - b.x), s = Math.hypot(b.vx, b.vy);
              b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s;
              b.dmg *= 0.8;
              break;
            }
          }
          b.life = 0; break;
        }
        if (b.chainN > 0) {   // 连环引线：普通子弹命中后弹射
          b.chainN--;
          const nxt = nearestEnemy(b.x, b.y, 170, e);
          if (nxt) {
            const a = Math.atan2(nxt.y - b.y, nxt.x - b.x), s = Math.hypot(b.vx, b.vy);
            b.vx = Math.cos(a) * s; b.vy = Math.sin(a) * s;
            b.dmg *= 0.8;
            lightnings.push({ x1: b.x, y1: b.y, x2: nxt.x, y2: nxt.y, t: 0.12, col: b.col });
            break;
          }
        }
        if (--b.hits <= 0) { b.life = 0; break; }
      }
    }
  }
  bullets = bullets.filter(b => b.life > 0);

  for (const er of erupts) {
    if (!er.done) {
      er.delay -= dt;
      if (er.aimTarget && !er.aimLocked && er.delay <= 0.1) {
        er.aimLocked = true;
        if (!er.aimTarget.dead) { er.x = er.aimTarget.x; er.y = er.aimTarget.y; }
      }
      if (er.delay <= 0) {
        er.done = true; er.t = 0.3;
        if (er.ringInner === undefined) addSkillInkDisk(er.x, er.y, er.r, er.c, 0.35);
        else addSkillInkRing(er.x, er.y, er.r, er.ringInner, er.c, 0.35);
        for (const e of enemies) {
          const d = Math.hypot(e.x - er.x, e.y - er.y);
          if (!e.dead && d < er.r + e.r && (er.ringInner === undefined || d >= er.ringInner - e.r))
            areaHit(e, er.dmg, er.c, er.x, er.y, er.r, d);
        }
      }
    } else {
      er.t -= dt;
      if (er.t <= 0 && er.c && er.c.reburst && !er.reburstDone) {   // 二次晕染：原地再爆发
        er.reburstDone = true;
        erupts.push({ x: er.x, y: er.y, delay: 0.25, dmg: er.dmg * (0.5 + er.c.reburst), r: er.r,
          c: Object.assign({}, er.c, { reburst: 0 }), done: false, t: 0 });
      }
    }
  }
  erupts = erupts.filter(er => !er.done || er.t > 0);

  // Boss 与小怪危险区共用结算；死亡时保留原有立即退出整帧的行为。
  if (updateHazards(dt) === false) return;

  // 敌方墨弹（blob 系 Boss）
  for (const eb of ebullets) {
    if (eb.inkX === undefined) { eb.inkX = eb.x; eb.inkY = eb.y; }
    if (eb.lob) {
      // 抛物墨团不参与途中碰撞；落点 hazard 与它共用同一段飞行时间。
      eb.life -= dt;
      const p = Math.max(0, Math.min(1, 1 - eb.life / eb.maxLife));
      eb.x = eb.sx + (eb.tx - eb.sx) * p; eb.y = eb.sy + (eb.ty - eb.sy) * p;
      continue;
    }
    const terrainBulletX = eb.x, terrainBulletY = eb.y;
    const customBossProjectile = typeof BossStandardRuntime !== 'undefined' && BossStandardRuntime.updateProjectile(eb, dt);
    if (!customBossProjectile) { eb.x += eb.vx * dt; eb.y += eb.vy * dt; }
    eb.life -= dt;
    if (terrainOn() && eb.life > 0) {
      const terrainHit = TerrainRuntime.projectileHit(terrainBulletX, terrainBulletY, eb.x, eb.y, eb.collisionRadius ?? 3);
      if (terrainHit) {
        eb.x = terrainHit.x; eb.y = terrainHit.y; eb.life = 0;
        sparks.push({ x: eb.x, y: eb.y, t: 0.16, color: eb.reflectable === false ? DARK : RED });
      }
    }
    const trailCol = eb.reflectable === false ? DARK : HOSTILE_INK;
    addLinkedTrail(eb, eb.x, eb.y, trailCol, true, 11, 0.8, 16, 'inkX', 'inkY', 'inkS');
    const playerDist = Math.hypot(player.x - eb.x, player.y - eb.y);
    if (eb.life > 0 && typeof DiveCounterRuntime !== 'undefined') DiveCounterRuntime.proximity(eb.x, eb.y);
    if (eb.life > 0 && eb.reflectable === false && player.absorbT > 0 && playerDist < player.absorbRadius && !eb.unparryNoticed) {
      eb.unparryNoticed = true; unparryableFeedback(player.x, player.y);
    }
    if (eb.life > 0 && player.absorbT > 0 && playerDist < player.absorbRadius && reflectEnemyBullet(eb)) continue;
    if (eb.life > 0 && playerDist < (eb.hitRadius ?? 16)) {
      eb.life = 0;
      // 胶泡只有真正命中玩家才留下限时灰墨；被弹反或撞上地形都不留。
      if (eb.hitInk) addTemporaryHostileInk(eb.x, eb.y, eb.hitInk.duration, eb.hitInk.radius, eb.sourceId);
      hurtPlayer(eb.dmg, 'bullet', enemies.find(e => e.id === eb.sourceId));
      if (state === 'over') return;
    }
  }
  ebullets = ebullets.filter(b => b.life > 0);

  for (const m of minions) {
    m.t -= dt; m.atkCd = Math.max(0, m.atkCd - dt); m.walk += dt * (m.king ? 15 : 10);
    const t0 = nearestEnemy(m.x, m.y, 9999);
    if (m.characterPaper && window.CharacterRuntime) {
      // 纸偶师纸蝶使用环绕索敌；目标死亡或随关卡切换离场后立即重选。
      let target = m.paperTarget;
      if (!target || target.dead || !enemies.includes(target)) { target = nearestEnemy(m.x, m.y, 9999); m.paperTarget = target; }
      if (target) {
        m.orbitA = (m.orbitA || 0) + dt * 1.7;
        const orbitR = m.orbitR || 60;
        let goalX = target.x + Math.cos(m.orbitA) * orbitR, goalY = target.y + Math.sin(m.orbitA) * orbitR;
        /* 纸偶只追逐屏幕内的环绕点；已经离屏时加速飞回，而不是瞬移。 */
        const pad = 26, left = camX + pad, right = camX + VIEW_W - pad;
        const top = camY + pad, bottom = camY + VIEW_H - pad;
        const paperReturning = m.x < left || m.x > right || m.y < top || m.y > bottom;
        goalX = Math.max(left, Math.min(right, goalX));
        goalY = Math.max(top, Math.min(bottom, goalY));
        const dx = goalX - m.x, dy = goalY - m.y, goalDist = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.5) m.paperFacing = dx < 0 ? -1 : 1;
        if (goalDist > 0.5) {
          const speed = paperReturning ? 360 : 230;
          const step = Math.min(goalDist, speed * dt);
          m.x += dx / goalDist * step; m.y += dy / goalDist * step;
        }
        const dist = Math.hypot(target.x - m.x, target.y - m.y);
        if (dist <= 190 && m.atkCd <= 0 && CharacterRuntime.castPaper(m, target)) {
          m.atkCd = CharacterRuntime.paperAttackInterval();
        }
      }
      continue;
    }
    if (t0) {
      const a = Math.atan2(t0.y - m.y, t0.x - m.x), dist = Math.hypot(t0.x - m.x, t0.y - m.y);
      if (m.ranged && dist < 285) {
        if (m.atkCd <= 0) {
          m.atkCd = 0.9 / (1 + (m.c.rapid || 0));
          fireBullet(m.x, m.y - 8, a, 340, m.dmg, 'nib', { hits: 1, dot: m.dot, rad: m.rad, vuln: m.vuln, col: m.c.col });
        }
      } else {
        if (!m.ranged || dist > 175) {
          const sp = m.king ? 310 : 230;
          m.x += Math.cos(a) * sp * dt; m.y += Math.sin(a) * sp * dt;
        }
        if (dist < t0.r + 16 * (m.rad || 1) * (1 + (m.c.sweep || 0)) && m.atkCd <= 0) {
          m.atkCd = (m.king ? 0.42 : 0.6) / (1 + (m.c.rapid || 0));
          areaHit(t0, m.dmg, m.c, m.x, m.y);
        }
      }
    }
  }
  minions = minions.filter(m => m.t > 0);

  for (const tt of totems) {
    tt.t -= dt; tt.fireCd -= dt;
    if (tt.fireCd <= 0) {
      const t0 = nearestEnemy(tt.x, tt.y, 380 * (tt.rad || 1));
      if (t0) {
        if (tt.sameId === t0.id) tt.ramp = Math.min(5, (tt.ramp || 0) + 1);
        else { tt.sameId = t0.id; tt.ramp = 0; }
        tt.fireCd = Math.max(0.65, 0.9 - tt.ramp * 0.05);   // 集火同一目标时逐发射击加速
        const base = Math.atan2(t0.y - tt.y, t0.x - tt.x), n = tt.shots || 1;
        for (let i = 0; i < n; i++) {
          fireBullet(tt.x, tt.y - 14, base + (i - (n - 1) / 2) * 0.13,
            BATTLE.skills.ballistaBulletSpeed * tt.proj, tt.dmg, 'nib', Object.assign({ hits: 1 + tt.pierce }, tt.ex));
        }
      } else { tt.fireCd = 0.2; tt.sameId = 0; tt.ramp = 0; }
    }
  }
  totems = totems.filter(tt => tt.t > 0);

  // 连笔与涂改带都固定在世界坐标：笔痕一次结算，涂改带先封区再撕起并持续伤害。
  for (const bl of blades) {
    bl.t -= dt;
    if (bl.kind === 'scribble') {
      if (bl.delay > 0) {
        bl.delay -= dt;
        if (bl.delay <= 0) resolveCycloneStroke(bl);
      } else if (!bl.resolved) resolveCycloneStroke(bl);
      continue;
    }
    bl.arm -= dt; bl.tick -= dt; bl.tearT = Math.max(0, bl.tearT - dt);
    if (!bl.torn && bl.arm <= 0) {
      bl.torn = true; bl.tearT = 0.28;
      resolveVortexTape(bl);
      sparks.push({ x: bl.x, y: bl.y, t: 0.24, color: bl.c.col });
    } else if (bl.torn && bl.tick <= 0) {
      bl.tick = 0.7 / (1 + (bl.c.retick || 0));
      resolveVortexTape(bl, 0.35);
    }
  }
  blades = blades.filter(b => b.t > 0);

  // 追加一笔：延迟结算，目标已死亡则取消；副本关闭 followup 避免无限递归
  for (const f of followups) {
    f.t -= dt;
    if (f.t <= 0 && !f.e.dead) {
      areaHit(f.e, f.dmg, f.c, f.sx, f.sy);
      sparks.push({ x: f.e.x, y: f.e.y, t: 0.18, color: f.c.col });
    }
  }
  followups = followups.filter(f => f.t > 0);

  // 毒墨云：持续淋伤下方敌人（反复涂抹加快 tick，余墨延长，结束可二次晕染）
  for (const cl of clouds) {
    cl.t -= dt; cl.tick -= dt;
    if (cl.tick <= 0) {
      cl.tick = 0.3 / (1 + (cl.c.retick || 0));
      addSkillInkDisk(cl.x, cl.y, cl.r, cl.c, 0.3);
      for (const e of enemies) {
        const d = Math.hypot(e.x - cl.x, e.y - cl.y);
        if (!e.dead && d < cl.r + e.r) areaHit(e, cl.dmg, cl.c, cl.x, cl.y, cl.r, d);
      }
    }
    if (cl.t <= 0 && cl.c.reburst && !cl.reburstDone) {
      cl.reburstDone = true;
      erupts.push({ x: cl.x, y: cl.y, delay: 0.1, dmg: cl.dmg * 4 * (0.5 + cl.c.reburst), r: cl.r,
        c: Object.assign({}, cl.c, { reburst: 0 }), done: false, t: 0 });
    }
  }
  clouds = clouds.filter(c => c.t > 0);

  // 觉醒区域：电弧雷网 / 可乐冰面；冰面后续跳伤同样能触发碎冰
  for (const f of fields) {
    f.t -= dt; f.tick -= dt;
    if (f.tick <= 0) {
      f.tick = f.kind === 'ice' ? 0.4 : 0.32;
      addSkillInkDisk(f.x, f.y, f.r, f.c, 0.3);
      for (const e of enemies) {
        const d = Math.hypot(e.x - f.x, e.y - f.y);
        if (!e.dead && d < f.r + e.r) {
          if (f.kind === 'ice') colaHit(e, f.dmg, f.c, getActive('cola') || { lvl: 3 }, f.x, f.y, f.r, d);
          else areaHit(e, f.dmg, f.c, f.x, f.y, f.r, d);
        }
      }
    }
  }
  fields = fields.filter(f => f.t > 0);
  if (fields.length > 60) fields.splice(0, fields.length - 60);

  // 橡皮筋烙印：周期电击并连锁，目标死亡则跳向附近敌人并保留增伤层数
  for (const br of brands) {
    br.t -= dt; br.tick -= dt;
    if (br.tgt.dead) {
      const nxt = nearestEnemy(br.tgt.x, br.tgt.y, 200);
      if (nxt) br.tgt = nxt; else { br.t = 0; }
    }
    if (br.t <= 0) {
      if (br.c.reburst && !br.reburstDone) {   // 二次晕染：烙印结束爆一下
        br.reburstDone = true;
        erupts.push({ x: br.tgt.x, y: br.tgt.y, delay: 0.1, dmg: br.dmg * 3 * (0.5 + br.c.reburst), r: 70,
          c: Object.assign({}, br.c, { reburst: 0 }), done: false, t: 0 });
      }
      continue;
    }
    if (br.tick <= 0) {
      br.tick = 0.7 / (1 + (br.c.retick || 0));
      const t0 = br.tgt, pulseMul = 1 + Math.min(5, br.pulse || 0) * 0.08;
      br.pulse = Math.min(5, (br.pulse || 0) + 1);
      areaHit(t0, br.dmg * pulseMul, br.c, t0.x, t0.y);
      let sx = t0.x, sy = t0.y;
      const hitSet = [t0];
      for (let j = 0; j < br.chain; j++) {
        let nxt = null, bd = 150 * 150;
        for (const e of enemies) {
          if (e.dead || hitSet.includes(e)) continue;
          const d2 = (e.x - sx) ** 2 + (e.y - sy) ** 2;
          if (d2 < bd) { bd = d2; nxt = e; }
        }
        if (!nxt) break;
        lightnings.push({ x1: sx, y1: sy, x2: nxt.x, y2: nxt.y, t: 0.12, delay: 0, col: br.c.col, c: br.c, inkTarget: nxt });
        areaHit(nxt, br.dmg * 0.7 * pulseMul, br.c, sx, sy);
        hitSet.push(nxt); sx = nxt.x; sy = nxt.y;
      }
    }
  }
  brands = brands.filter(b => b.t > 0);

  // 冰可乐新星扩散圈；精准潜墨保留最后一帧，由反击模块完成最外圈结算
  for (const nv of novas) nv.t -= dt;
  novas = novas.filter(n => n.t > 0 || (n.preciseDive && !n.done));
  for (const s of absorbShatters) {
    s.t -= dt;
    s.x += Math.cos(s.a) * s.speed * dt;
    s.y += Math.sin(s.a) * s.speed * dt;
  }
  absorbShatters = absorbShatters.filter(s => s.t > 0);

  for (const l of lightnings) {
    if (l.delay > 0) { l.delay -= dt; continue; }
    if (l.prog !== undefined && l.prog < 1) {
      l.prog = Math.min(1, l.prog + dt / 0.07);   // 电弧头飞行
      if (l.prog >= 1) {
        if (!l.inked) {
          l.inked = true;
          const inkTarget = l.tgt || l.inkTarget;
          if (inkTarget && l.c) addSkillInkDisk(inkTarget.x, inkTarget.y, 10 * (l.c.rad || 1), l.c, 0.3);
          else addSkillInkLine(l.x1, l.y1, l.x2, l.y2, 7, l.col || (l.c && l.c.col), 0.3);
        }
        if (l.colorOnly) {
          // 四色雷潮的连线只负责表现；伤害已在释放时结算，不能再用 0 伤害触发一次命中。
        } else if (l.tgt && !l.tgt.dead) {
          if (l.c) areaHit(l.tgt, l.dmg, l.c, l.x1, l.y1);
          else hurtEnemy(l.tgt, l.dmg, l.dmg * (l.dot || 0), l.x1, l.y1, l.vuln, 0, 0, l.col);
        }
      }
    } else {
      if (!l.inked) {
        l.inked = true;
        const inkTarget = l.tgt || l.inkTarget;
        if (inkTarget && l.c) addSkillInkDisk(inkTarget.x, inkTarget.y, 10 * (l.c.rad || 1), l.c, 0.3);
        else addSkillInkLine(l.x1, l.y1, l.x2, l.y2, 7, l.col || (l.c && l.c.col), 0.3);
      }
      l.t -= dt;
    }
  }
  lightnings = lightnings.filter(l => l.t > 0);
  for (const s of sparks) s.t -= dt;
  sparks = sparks.filter(s => s.t > 0);

  for (const dr of drops) {
    dr.bob += dt * 4;
    dr.dropT = (dr.dropT || 0) + dt;
    if (!window.__buildRuntime && Math.hypot(player.x - dr.x, player.y - dr.y) < 20) {
      if (dr.material === 'characterToken') { collectCharacterToken(dr); continue; }
      dr.got = true;
      const it = ITEM_DEFS[dr.item];
      const cur = player.equip[it.slot];
      if (cur && cur.key === dr.item) {   // 重复获得 → 强化，最高 Lv10
        if (cur.lvl < 10) { cur.lvl++; toast('【' + it.name + '】强化到 Lv' + cur.lvl + '！属性 +' + 20 * (cur.lvl - 1) + '%'); }
        else { toast('【' + it.name + '】已是 Lv10，转化为 10 点经验'); player.xp += 10; }
      } else {
        player.equip[it.slot] = { key: dr.item, lvl: 1 };
        toast('获得【' + it.name + '】' + it.fx);
      }
      recomputeEquip();
    }
  }
  drops = drops.filter(dr => !dr.got);

  enemies = enemies.filter(e => !e.dead);

  for (const er of erases) er.t -= dt;
  erases = erases.filter(er => er.t > 0);
  killChainT -= dt;
  if (killChainT <= 0) killChain = 0;
  for (const f of floats) { f.t -= dt; f.y -= 30 * dt; }
  floats = floats.filter(f => f.t > 0);
  if (floats.length > 100) floats.splice(0, floats.length - 100);
  for (const ts of toasts) ts.t -= dt;
  toasts = toasts.filter(ts => ts.t > 0);

  if (extraction) ExtractionRuntime.update(dt);

  // 镜头不钳制在纸张范围内：即使角色贴边，也始终位于屏幕正中央
  camX = player.x - VIEW_W / 2;
  camY = player.y - VIEW_H / 2;
}

/* ---------- 渲染 ---------- */
function drawPaper(st) {
  const x0 = camX - 80, y0 = camY - 80, x1 = camX + VIEW_W + 80, y1 = camY + VIEW_H + 80;
  // 桌面（纸外区域）：照片级木纹平铺，加载失败时退回纯色
  if (imgReady(IMG.desk)) {
    const ts = 620;
    for (let tx = Math.floor(x0 / ts) * ts; tx < x1; tx += ts)
      for (let ty = Math.floor(y0 / ts) * ts; ty < y1; ty += ts)
        ctx.drawImage(IMG.desk, tx, ty, ts, ts);
  } else {
    ctx.fillStyle = '#a58c70'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = Math.floor(y0 / 90) * 90; y < y1; y += 90) ctx.fillRect(x0, y, x1 - x0, 1);
  }
  // 保留木纹质感，但整体提亮，避免桌面上的 HUD 被深色背景吃掉
  ctx.fillStyle = 'rgba(255,244,224,0.38)';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // 刻字先落在木桌上，后续纸面自然遮挡；抠洞缓存使用同一世界坐标复绘。
  if (window.DeskEngravingRuntime) DeskEngravingRuntime.draw(ctx);
  // 纸张投影与纸面使用相同的洞口轮廓；无地形时保留原来的矩形投影。
  if (terrainOn() && TerrainRuntime.drawPaperShadow) TerrainRuntime.drawPaperShadow(ctx);
  else { ctx.fillStyle = 'rgba(40,30,20,0.28)'; ctx.fillRect(WORLD_L + 9, WORLD_T + 11, WORLD_W, WORLD_H); }
  ctx.fillStyle = STAGE_PAPER[st - 1]; ctx.fillRect(WORLD_L, WORLD_T, WORLD_W, WORLD_H);
  ctx.save();
  ctx.beginPath(); ctx.rect(WORLD_L, WORLD_T, WORLD_W, WORLD_H); ctx.clip();
  // 纸质噪点 + 纸纤维（静止，不随沸腾抖动）
  const _bt = boilT; boilT = 0;
  for (let gx = Math.floor(x0 / 120) * 120; gx < x1; gx += 120)
    for (let gy = Math.floor(y0 / 120) * 120; gy < y1; gy += 120) {
      setSeed(gx * 7 + gy * 13);
      ctx.fillStyle = 'rgba(120,110,88,0.12)';
      for (let i = 0; i < 4; i++) ctx.fillRect(gx + srand() * 120, gy + srand() * 120, 1.6, 1.6);
      if (srand() < 0.4) {  // 纸纤维短丝
        const fx = gx + srand() * 120, fy = gy + srand() * 120, fa = srand() * Math.PI;
        jline(fx, fy, fx + Math.cos(fa) * 9, fy + Math.sin(fa) * 9, 'rgba(140,130,105,0.18)', 0.8);
      }
    }
  boilT = _bt;
  ctx.lineWidth = 1;
  const hlines = (gap, off, color) => {
    ctx.strokeStyle = color || LINE; ctx.beginPath();
    for (let y = Math.floor(y0 / gap) * gap + off; y < y1; y += gap) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
  };
  const vlines = (gap, off, color) => {
    ctx.strokeStyle = color || LINE; ctx.beginPath();
    for (let x = Math.floor(x0 / gap) * gap + off; x < x1; x += gap) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
    ctx.stroke();
  };
  if (st === 1) {          // 横线练习本 + 红边
    hlines(32, 0);
    ctx.strokeStyle = 'rgba(192,57,43,.5)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let wx = Math.floor(x0 / 600) * 600; wx < x1 + 600; wx += 600) { ctx.moveTo(wx + 48, y0); ctx.lineTo(wx + 48, y1); }
    ctx.stroke();
  } else if (st === 2) {   // 数学方格本
    hlines(32, 0); vlines(32, 0);
  } else if (st === 3) {   // 田字格
    hlines(64, 0); vlines(64, 0);
    ctx.setLineDash([4, 4]); hlines(64, 32); vlines(64, 32); ctx.setLineDash([]);
  } else if (st === 4) {   // 英语本（四线三格）
    for (let y = Math.floor(y0 / 64) * 64; y < y1; y += 64) {
      ctx.strokeStyle = LINE; ctx.beginPath();
      ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      ctx.setLineDash([3, 3]); ctx.beginPath();
      for (const o of [16, 32, 48]) { ctx.moveTo(x0, y + o); ctx.lineTo(x1, y + o); }
      ctx.stroke(); ctx.setLineDash([]);
    }
  } else if (st === 5) {   // 米字格
    hlines(64, 0); vlines(64, 0);
    ctx.setLineDash([4, 4]); hlines(64, 32); vlines(64, 32);
    ctx.strokeStyle = LINE; ctx.beginPath();
    for (let x = Math.floor(x0 / 64) * 64; x < x1; x += 64)
      for (let y = Math.floor(y0 / 64) * 64; y < y1; y += 64) {
        ctx.moveTo(x, y); ctx.lineTo(x + 64, y + 64);
        ctx.moveTo(x + 64, y); ctx.lineTo(x, y + 64);
      }
    ctx.stroke(); ctx.setLineDash([]);
  } else if (st === 6) {   // 作文本（小方格）
    hlines(36, 0); vlines(36, 0);
  } else if (st === 7) {   // 五线谱本
    ctx.strokeStyle = '#a8b6c8'; ctx.beginPath();
    for (let y = Math.floor(y0 / 72) * 72; y < y1; y += 72)
      for (let o = 0; o < 5; o++) { ctx.moveTo(x0, y + o * 8); ctx.lineTo(x1, y + o * 8); }
    ctx.stroke();
  } else if (st === 8) {   // 点阵本
    ctx.fillStyle = LINE;
    for (let x = Math.floor(x0 / 24) * 24; x < x1; x += 24)
      for (let y = Math.floor(y0 / 24) * 24; y < y1; y += 24) ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (st === 9) {   // 坐标纸（细格+粗格）
    hlines(16, 0, '#dce8f6'); vlines(16, 0, '#dce8f6');
    hlines(80, 0); vlines(80, 0);
  } else {                 // 草稿纸：散落的大涂鸦圈
    setSeed(999);
    for (let wx = Math.floor(x0 / 500) * 500; wx < x1 + 500; wx += 500)
      for (let wy = Math.floor(y0 / 500) * 500; wy < y1 + 500; wy += 500) {
        setSeed(wx * 13 + wy);
        jcircle(wx + 150 + srand() * 200, wy + 150 + srand() * 200, 30 + srand() * 40, '#ddd5c0', 1.5);
      }
  }
  if (terrainOn()) TerrainRuntime.drawBase(ctx, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  ctx.restore();
  // 纸张仅保留裁切边与投影，不再绘制金属装订环、穿孔或压痕。
}

function drawBoss(e, c) {
  const x = e.x, y = e.y, r = e.r, w = e.walk;
  const swing = Math.sin(w) * r * 0.16;
  const blob = (bx, by, bw, bh, lw) => {   // 不规则豆子形轮廓
    const n = 16;
    ctx.strokeStyle = c; ctx.lineWidth = lw || 3; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2;
      const wob = 1 + (srand() - 0.5) * 0.18;
      const px = bx + Math.cos(a) * bw * 0.5 * wob, py = by + Math.sin(a) * bh * 0.5 * wob;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
  };
  const feet = (ly, len) => {   // L 形小短腿
    const L = len || 0.26;
    for (const sgn of [-1, 1]) {
      const fx = x + sgn * r * 0.3 + (sgn < 0 ? -swing : swing);
      jline(x + sgn * r * 0.3, y + ly, fx, y + ly + r * L, c, 2.5);
      jline(fx, y + ly + r * L, fx + sgn * r * 0.2, y + ly + r * L, c, 2.5);
    }
  };
  const arms = (ay, spread) => {
    jline(x - r * spread, y + ay, x - r * (spread + 0.32), y + ay + r * 0.2 + swing * 1.2, c, 2.5);
    jline(x + r * spread, y + ay, x + r * (spread + 0.32), y + ay + r * 0.2 - swing * 1.2, c, 2.5);
  };
  const eye = (ex, ey, er, inv) => {   // 大眼（inv=黑底白睛，用于填充系Boss）
    ctx.fillStyle = inv ? '#fdfcf7' : '#fdfcf7';
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, 7); ctx.fill();
    jcircle(ex, ey, er, inv ? '#fdfcf7' : c, 2);
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(ex, ey, er * 0.38, 0, 7); ctx.fill();
  };
  const mouth = (my, mw, mh) => {  // 大张嘴 + 上下锯齿牙
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + my, mw, mh, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const tx = x - mw + (i + 0.5) * mw / 2;
      jline(tx - mw * 0.16, y + my - mh + 1, tx, y + my - mh * 0.3, '#fdfcf7', 1.8);
      jline(tx, y + my - mh * 0.3, tx + mw * 0.16, y + my - mh + 1, '#fdfcf7', 1.8);
      jline(tx - mw * 0.16, y + my + mh - 1, tx, y + my + mh * 0.3, '#fdfcf7', 1.5);
      jline(tx, y + my + mh * 0.3, tx + mw * 0.16, y + my + mh - 1, '#fdfcf7', 1.5);
    }
  };

  if (e.stage === 1) {          // 乱线魔王：炸毛豆子（头顶乱线）
    blob(x, y, r * 1.5, r * 1.6, 3);
    for (let i = 0; i < 8; i++) {  // 炸毛
      const a = -Math.PI * 0.85 + i / 8 * Math.PI * 0.7;
      jline(x + Math.cos(a + Math.PI / 2) * r * 0.55, y - r * 0.55 + Math.sin(a) * r * 0.2,
            x + Math.cos(a + Math.PI / 2) * r * 0.95 + (srand() - 0.5) * 8, y - r * 1.05 + (srand() - 0.5) * 6, c, 2);
    }
    eye(x, y - r * 0.18, r * 0.34);
    mouth(r * 0.38, r * 0.42, r * 0.24);
    arms(r * 0.08, 0.72);
    feet(r * 0.72);
  } else if (e.stage === 2) {   // 涂改巨灵：又宽又扁 + 下挂滴液
    blob(x, y, r * 2.3, r * 1.0, 3);
    for (const [ox, oy] of [[-0.6, -0.55], [0, -0.72], [0.6, -0.55]]) {
      jline(x + ox * r, y - r * 0.18, x + ox * r, y + oy * r, c, 2);
      eye(x + ox * r, y + oy * r, r * 0.15);
    }
    mouth(r * 0.15, r * 0.6, r * 0.16);
    for (let i = 0; i < 6; i++) {  // 挂着一排滴液腿
      const tx = x - r * 0.75 + i * r * 0.3;
      const dy = y + r * 0.42 + Math.abs(Math.sin(w + i)) * 8;
      jline(tx, y + r * 0.4, tx, dy, c, 2);
      jcircle(tx, dy + 4, 3, c, 2);
    }
  } else if (e.stage === 3) {   // 红笔判官：高瘦长条 + 红笔当剑
    blob(x, y, r * 1.0, r * 2.1, 3);
    eye(x, y - r * 0.55, r * 0.26);
    jline(x - r * 0.3, y + r * 0.05, x + r * 0.3, y + r * 0.05, c, 3);  // 抿嘴
    jline(x + r * 0.55, y + r * 0.1, x + r * 1.1, y - r * 0.7, RED, 4);  // 红笔
    jline(x + r * 1.1, y - r * 0.7, x + r * 1.2, y - r * 0.85, RED, 2);
    arms(r * 0.05, 0.5);
    feet(r * 0.95, 0.34);
  } else if (e.stage === 4) {   // 空想巨龙：横行长条身 + 大三角翼
    const dir = Math.sign(player.x - x) || 1;
    const flap = Math.sin(w * 2.2) * r * 0.14;
    // 尾（身后波浪线）
    jline(x - dir * r * 0.8, y, x - dir * r * 1.3, y - r * 0.2 + flap, c, 2.5);
    jline(x - dir * r * 1.3, y - r * 0.2 + flap, x - dir * r * 1.7, y + r * 0.1 - flap, c, 2.5);
    // 大翅膀（头顶两只大三角）
    for (const sgn of [0.35, 1]) {
      jline(x - dir * r * sgn, y - r * 0.35, x - dir * r * sgn + dir * r * 0.2, y - r * 1.5 - flap, c, 3);
      jline(x - dir * r * sgn + dir * r * 0.2, y - r * 1.5 - flap, x - dir * r * sgn + dir * r * 0.9, y - r * 0.5, c, 3);
    }
    blob(x, y, r * 2.1, r * 1.1, 3);           // 横长身体
    blob(x + dir * r * 1.0, y - r * 0.25, r * 0.95, r * 0.85, 3);  // 前伸大头
    eye(x + dir * r * 1.05, y - r * 0.35, r * 0.16);
    jline(x + dir * r * 1.3, y - r * 0.05, x + dir * r * 1.55, y + r * 0.05, c, 2.5);  // 吻
    jline(x + dir * r * 0.85, y - r * 0.6, x + dir * r * 0.75, y - r * 0.9, c, 2.5);   // 角
    feet(r * 0.42);
  } else if (e.stage === 5) {   // 涂鸦骑士团长：举盾持剑头盔
    blob(x, y, r * 1.6, r * 1.6, 3);
    ctx.beginPath(); ctx.strokeStyle = c; ctx.lineWidth = 3.5;
    ctx.arc(x, y - r * 0.08, r * 0.72, Math.PI * 1.05, Math.PI * -0.05); ctx.stroke();
    jline(x - r * 0.15, y - r * 0.85, x + r * 0.15, y - r * 0.85, c, 2.5);  // 十字盔缨
    jline(x, y - r * 0.95, x, y - r * 0.75, c, 2.5);
    jrect(x - r * 0.55, y + r * 0.05, r * 0.6, r * 0.75, c, 2.5);   // 盾牌（左前）
    jline(x - r * 0.25, y + r * 0.05, x - r * 0.25, y + r * 0.8, c, 1.5);
    jline(x + r * 0.75, y, x + r * 1.3, y - r * 0.75, c, 3);        // 剑（右举）
    jline(x + r * 1.15, y - r * 0.5, x + r * 1.42, y - r * 0.62, c, 2);
    eye(x - r * 0.18, y + r * 0.02, r * 0.14);
    eye(x + r * 0.3, y + r * 0.02, r * 0.14);
    feet(r * 0.74);
  } else if (e.stage === 6) {   // 墨水元素：水滴形悬浮（无腿）
    blob(x, y, r * 1.25, r * 1.7, 3);
    jline(x - r * 0.3, y - r * 0.75, x, y - r * 1.15, c, 3);   // 尖头顶
    jline(x + r * 0.3, y - r * 0.75, x, y - r * 1.15, c, 3);
    eye(x - r * 0.2, y - r * 0.35, r * 0.17);
    eye(x + r * 0.22, y - r * 0.1, r * 0.15);
    eye(x - r * 0.05, y + r * 0.15, r * 0.2);
    for (let i = 0; i < 3; i++)   // 悬浮滴墨
      jcircle(x - r * 0.4 + i * r * 0.4, y + r * 1.05 + Math.sin(w * 1.5 + i * 2) * 6, 4, c, 2);
    arms(r * 0.1, 0.62);
  } else if (e.stage === 7) {   // 折纸龙王：全直线折纸（没有曲线）
    const dir = Math.sign(player.x - x) || 1;
    const T = (x1, y1, x2, y2, x3, y3) => { jline(x1, y1, x2, y2, c, 2.5); jline(x2, y2, x3, y3, c, 2.5); jline(x3, y3, x1, y1, c, 2.5); };
    T(x - r * 0.7, y - r * 0.5, x + r * 0.7, y - r * 0.5, x, y + r * 0.8);          // 菱形身下半
    T(x - r * 0.7, y - r * 0.5, x + r * 0.7, y - r * 0.5, x, y - r * 1.3);          // 上半
    jline(x, y - r * 1.3, x, y + r * 0.8, c, 1.8);                                   // 折痕
    T(x + dir * r * 0.7, y - r * 0.75, x + dir * r * 1.45, y - r * 0.55, x + dir * r * 0.9, y - r * 0.15);  // 三角头
    eye(x + dir * r * 0.98, y - r * 0.52, r * 0.13);
    T(x - dir * r * 0.7, y - r * 0.55, x - dir * r * 1.5, y - r * 1.1 + Math.sin(w * 2) * 8, x - dir * r * 0.5, y - r * 0.1);  // 折纸翼
    jline(x - dir * r * 0.2, y + r * 0.75, x - dir * r * 0.9, y + r * 1.0, c, 2.5);  // 折纸尾
    jline(x - dir * r * 0.9, y + r * 1.0, x - dir * r * 0.6, y + r * 1.2, c, 2.5);
    feet(r * 0.78);
  } else if (e.stage === 8) {   // 暴走橡皮：又低又宽方墩
    blob(x, y, r * 2.1, r * 1.15, 3.5);
    jline(x - r * 0.95, y - r * 0.1, x + r * 0.95, y - r * 0.1, c, 2);   // 包装带
    jline(x - r * 0.95, y + r * 0.08, x + r * 0.95, y + r * 0.08, c, 2);
    jline(x - r * 0.5, y - r * 0.45, x - r * 0.18, y - r * 0.28, RED, 3.5);
    jline(x + r * 0.5, y - r * 0.45, x + r * 0.18, y - r * 0.28, RED, 3.5);
    eye(x - r * 0.32, y + r * 0.02, r * 0.16);
    eye(x + r * 0.32, y + r * 0.02, r * 0.16);
    mouth(r * 0.34, r * 0.42, r * 0.1);
    arms(r * 0.05, 1.0);
    feet(r * 0.5);
  } else if (e.stage === 9) {   // 万墨之渊：涂黑实心团（唯一填充系）
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, 7); ctx.clip();
    scribbleFill(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, c);
    ctx.restore();
    blob(x, y, r * 1.9, r * 1.8, 3);
    eye(x - r * 0.32, y - r * 0.35, r * 0.18);
    eye(x + r * 0.3, y - r * 0.2, r * 0.14);
    eye(x - r * 0.05, y + r * 0.12, r * 0.21);
    eye(x + r * 0.42, y + r * 0.28, r * 0.12);
    for (let i = 0; i < 6; i++) {  // 触手腿
      const a = Math.PI * 0.1 + i / 6 * Math.PI * 0.8;
      const bx = x + Math.cos(a) * r * 0.8, by = y + Math.sin(a) * r * 0.78;
      jline(bx, by, bx + Math.cos(a) * r * 0.4 + Math.sin(w + i) * 7, by + Math.sin(a) * r * 0.4 + 8, c, 2.5);
    }
  } else {                      // 笔记本之主：披风王冠巨口（最大只）
    jline(x - r * 0.7, y - r * 0.3, x - r * 1.3, y + r * 0.9, c, 3);   // 披风
    jline(x + r * 0.7, y - r * 0.3, x + r * 1.3, y + r * 0.9, c, 3);
    jline(x - r * 1.3, y + r * 0.9, x + r * 1.3, y + r * 0.9, c, 2.5);
    blob(x, y, r * 1.8, r * 1.7, 3.5);
    for (let i = 0; i < 3; i++) {  // 铅笔王冠
      const cx = x - r * 0.42 + i * r * 0.42;
      jline(cx, y - r * 0.72, cx, y - r * 1.12, c, 3);
      jline(cx, y - r * 1.12, cx + 3.5, y - r * 1.0, c, 2);
      jline(cx, y - r * 1.12, cx - 3.5, y - r * 1.0, c, 2);
    }
    eye(x - r * 0.34, y - r * 0.3, r * 0.19);
    eye(x + r * 0.34, y - r * 0.3, r * 0.19);
    eye(x, y - r * 0.02, r * 0.26);
    mouth(r * 0.5, r * 0.55, r * 0.28);
    arms(r * 0.02, 0.88);
    feet(r * 0.78);
  }
  if (e.arch === 'charger' && e.mode === 'aim') {  // 冲刺预警：红色虚线
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(e.modeT * 30);
    for (let d = 20; d < 280; d += 26)
      jline(e.x + e.chargeDx * d, e.y + e.chargeDy * d, e.x + e.chargeDx * (d + 14), e.y + e.chargeDy * (d + 14), RED, 2.5);
    ctx.globalAlpha = 1;
  }
  if (e.phase === 2) {  // 暴走：红笔描边
    setSeed(e.id + 77);
    jcircle(x, y, r + 7, RED, 1.5);
  }
}
function drawEnemyHorns(x, y, size, c) {
  // 敌方人形怪统一的双角剪影，和玩家的圆润头部明确区分
  const headY = y - size * 0.62;
  jline(x - size * 0.19, headY - size * 0.18, x - size * 0.36, headY - size * 0.52, c, 2);
  jline(x - size * 0.36, headY - size * 0.52, x - size * 0.04, headY - size * 0.28, c, 2);
  jline(x + size * 0.19, headY - size * 0.18, x + size * 0.36, headY - size * 0.52, c, 2);
  jline(x + size * 0.36, headY - size * 0.52, x + size * 0.04, headY - size * 0.28, c, 2);
}
function drawEnemyFull(e) {
  setSeed(e.id);
  // 预警使用世界坐标，必须在身体受击缩放之前绘制，避免判定提示跟着抖动。
  const controlled = controlledBossRuntime(e);
  if (controlled) controlled.drawTelegraph(e);
  const c = e.flash > 0 ? FLASH : DARK;
  const p = 1 - e.squash / SQUASH_T;
  const k = Math.pow(Math.max(0, 1 - p), 0.6);
  ctx.save();
  if (k > 0.01) {
    ctx.translate(e.x + (srand() - 0.5) * 3 * k, e.y + (srand() - 0.5) * 2.5 * k);
    if (e.impactT > 0 && Number.isFinite(e.impactAngle)) {
      // 沿来招方向压短、垂直方向撑开；预警在上方已画完，不会跟随身体变形。
      ctx.rotate(e.impactAngle);
      ctx.scale(1 - 0.25 * k, 1 + 0.28 * k);
      ctx.rotate(-e.impactAngle);
    } else ctx.scale(1 + 0.5 * k, 1 - 0.42 * k);
    ctx.translate(-e.x, -e.y);
  }
  // 飞扑只抬高 Boss 身体，地面预警与真实落点保持不动。
  if (e.huntBoss) ctx.translate(0, -(e.pounceHeight || 0));
  if (e.pod && typeof HexapodRuntime !== 'undefined') {
    HexapodRuntime.drawPod(ctx, e, c, { line: jline, circle: jcircle });
  } else if (e.hexapod && typeof HexapodRuntime !== 'undefined') {
    HexapodRuntime.draw(ctx, e, c, { line: jline, circle: jcircle });
  } else if (typeof CreatureGameRuntime !== 'undefined' && CreatureGameRuntime.drawEnemyBody(ctx, e, c)) {
    // 新程序化身体只替换外观；下方射击、精英、墨债与 DOT 公共层保持不变
  } else if (e.type === 'stick' || e.type === 'doodle') {
    const size = e.type === 'stick' ? 26 : 19;
    drawStick(e.x, e.y, size, e.walk, c);
    drawEnemyHorns(e.x, e.y, size, c);
  } else if (e.type === 'spider') {
    // 程序化多足打样：世界坐标落脚点 + 交替四足步态 + 双段 IK
    const rig = ProceduralLocomotion.ensureSpiderRig(e);
    const poses = rig.getPose(e);
    for (const pose of poses) {
      if (pose.leg.lift > 0.1) {
        ctx.save(); ctx.globalAlpha = 0.13 * (1 - pose.leg.lift / 3);
        jcircle(pose.groundX, pose.groundY, 1.5, c, 1); ctx.restore();
      }
      jline(pose.hip.x, pose.hip.y, pose.knee.x, pose.knee.y, c, 1.7);
      jline(pose.knee.x, pose.knee.y, pose.foot.x, pose.foot.y, c, 1.45);
      if (pose.leg.state === 'planted') jcircle(pose.foot.x, pose.foot.y, 0.75, c, 1);
    }
    const bob = poses.reduce((sum, pose) => sum + pose.leg.lift, 0) * 0.08;
    ctx.save();
    ctx.translate(e.x, e.y - bob); ctx.rotate(rig.angle);
    jcircle(0, e.r * 0.3, e.r * 0.68, c, 2.2);
    jcircle(0, -e.r * 0.55, e.r * 0.46, c, 2);
    jcircle(-e.r * 0.18, -e.r * 0.62, 1.5, c, 1.2);
    jcircle(e.r * 0.18, -e.r * 0.62, 1.5, c, 1.2);
    jline(-3, -e.r * 0.25, -1.5, 1, c, 1.2);
    jline(3, -e.r * 0.25, 1.5, 1, c, 1.2);
    ctx.restore();
  } else if (e.type === 'crumple') {
    // 被揉皱后活过来的作业纸：撕折轮廓、怒目、锯齿嘴和纸团短腿
    for (let i = 0; i < 9; i++) {
      const a0 = i / 9 * Math.PI * 2, a1 = (i + 1) / 9 * Math.PI * 2;
      const r0 = e.r * (0.82 + srand() * 0.3), r1 = e.r * (0.82 + srand() * 0.3);
      jline(e.x + Math.cos(a0) * r0, e.y + Math.sin(a0) * r0,
            e.x + Math.cos(a1) * r1, e.y + Math.sin(a1) * r1, c, 2);
    }
    jline(e.x - e.r * 0.7, e.y - 3, e.x - e.r * 0.3, e.y + 4, c, 1.1);
    jline(e.x - 3, e.y - e.r * 0.75, e.x + 4, e.y - e.r * 0.35, c, 1.1);
    jline(e.x + e.r * 0.4, e.y - e.r * 0.6, e.x + e.r * 0.7, e.y - 2, c, 1.1);
    jline(e.x - 9, e.y - 6, e.x - 3, e.y - 3, c, 2);
    jline(e.x + 9, e.y - 6, e.x + 3, e.y - 3, c, 2);
    jcircle(e.x - 5, e.y - 1, 1.8, c, 1.4);
    jcircle(e.x + 5, e.y - 1, 1.8, c, 1.4);
    jline(e.x - 7, e.y + 6, e.x - 3, e.y + 3, c, 1.8);
    jline(e.x - 3, e.y + 3, e.x + 1, e.y + 7, c, 1.8);
    jline(e.x + 1, e.y + 7, e.x + 6, e.y + 4, c, 1.8);
    jline(e.x - 6, e.y + e.r * 0.85, e.x - 8, e.y + e.r * 1.25, c, 2);
    jline(e.x + 6, e.y + e.r * 0.85, e.x + 9, e.y + e.r * 1.2, c, 2);
  } else if (e.type === 'scissors') {
    // 大张口的剪刀：两个独立指环、明显转轴、两片带内侧线的尖刃
    const wobble = Math.sin(e.walk) * 1.5;
    jcircle(e.x - 8, e.y + 10, 5, c, 2.3);
    jcircle(e.x + 7, e.y + 10, 5, c, 2.3);
    jline(e.x - 5, e.y + 6, e.x - 1, e.y + 1, c, 2.5);
    jline(e.x + 4, e.y + 6, e.x + 1, e.y + 1, c, 2.5);
    jline(e.x - 1, e.y + 1, e.x - 13 - wobble, e.y - 15, c, 2.8);
    jline(e.x + 1, e.y + 1, e.x + 14 + wobble, e.y - 14, c, 2.8);
    jline(e.x - 13 - wobble, e.y - 15, e.x - 5, e.y - 3, c, 1.5);
    jline(e.x + 14 + wobble, e.y - 14, e.x + 5, e.y - 3, c, 1.5);
    jline(e.x - 5, e.y - 3, e.x - 2, e.y - 7, c, 1.2);
    jline(e.x + 5, e.y - 3, e.x + 2, e.y - 7, c, 1.2);
    jcircle(e.x, e.y + 1, 2.7, RED, 1.8);
    jcircle(e.x, e.y + 1, 0.8, c, 1.2);
  } else if (e.type === 'ink') {
    // 有脸的浓墨怪物：留白怒目和嘴，外沿伸出墨滴状触手
    jcircle(e.x, e.y, e.r, c, 3.5);
    ctx.save(); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.86, 0, 7); ctx.clip();
    scribbleFill(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2, c); ctx.restore();
    jline(e.x - e.r * 0.8, e.y + 3, e.x - e.r * 1.2, e.y + 8, c, 3);
    jline(e.x + e.r * 0.8, e.y + 2, e.x + e.r * 1.15, e.y + 9, c, 3);
    jcircle(e.x - e.r * 1.18, e.y + 10, 2.8, c, 1.5);
    jcircle(e.x + e.r * 1.13, e.y + 11, 2.3, c, 1.5);
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.moveTo(e.x - 12, e.y - 7); ctx.lineTo(e.x - 3, e.y - 4); ctx.lineTo(e.x - 5, e.y + 2); ctx.lineTo(e.x - 11, e.y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(e.x + 12, e.y - 7); ctx.lineTo(e.x + 3, e.y - 4); ctx.lineTo(e.x + 5, e.y + 2); ctx.lineTo(e.x + 11, e.y); ctx.closePath(); ctx.fill();
    jcircle(e.x - 7, e.y - 2, 1.4, c, 1.2); jcircle(e.x + 7, e.y - 2, 1.4, c, 1.2);
    jline(e.x - 8, e.y + 7, e.x - 3, e.y + 4, PAPER, 2.2);
    jline(e.x - 3, e.y + 4, e.x + 2, e.y + 8, PAPER, 2.2);
    jline(e.x + 2, e.y + 8, e.x + 8, e.y + 5, PAPER, 2.2);
    jline(e.x - 3, e.y + e.r * 0.85, e.x - 4, e.y + e.r * 1.3, c, 2.5);
  } else if (e.type === 'sprayer') {   // 喷墨涂鸦：背负脏墨囊与滴墨喷嘴
    drawStick(e.x, e.y, 24, e.walk, c);
    drawEnemyHorns(e.x, e.y, 24, c);
    jcircle(e.x + e.r * 0.75, e.y - 2, 6, HOSTILE_INK, 2.2);
    jline(e.x + e.r * 0.75, e.y + 4, e.x + e.r * 1.15, e.y + 11, HOSTILE_INK, 2);
    jcircle(e.x + e.r * 1.15, e.y + 13, 2.2, HOSTILE_INK, 1.5);
  } else if (e.type === 'inksac') {
    // 扎口的大墨袋：窄颈、结绳、鼓胀袋腹，以及袋中晃动的墨水
    const r = e.r;
    jline(e.x - 5, e.y - r * 1.15, e.x - 7, e.y - r * 0.65, c, 2.5);
    jline(e.x + 5, e.y - r * 1.15, e.x + 7, e.y - r * 0.65, c, 2.5);
    jline(e.x - 5, e.y - r * 1.15, e.x + 5, e.y - r * 1.15, c, 2);
    jline(e.x - 7, e.y - r * 0.72, e.x + 7, e.y - r * 0.72, HOSTILE_INK, 3);
    jline(e.x - 5, e.y - r * 1.15, e.x - 11, e.y - r * 1.35, c, 2);
    jline(e.x + 5, e.y - r * 1.15, e.x + 11, e.y - r * 1.32, c, 2);
    jline(e.x - 7, e.y - r * 0.65, e.x - r * 0.9, e.y - r * 0.15, c, 2.8);
    jline(e.x - r * 0.9, e.y - r * 0.15, e.x - r, e.y + r * 0.55, c, 2.8);
    jline(e.x - r, e.y + r * 0.55, e.x - r * 0.45, e.y + r, c, 2.8);
    jline(e.x - r * 0.45, e.y + r, e.x + r * 0.45, e.y + r, c, 2.8);
    jline(e.x + r * 0.45, e.y + r, e.x + r, e.y + r * 0.55, c, 2.8);
    jline(e.x + r, e.y + r * 0.55, e.x + r * 0.9, e.y - r * 0.15, c, 2.8);
    jline(e.x + r * 0.9, e.y - r * 0.15, e.x + 7, e.y - r * 0.65, c, 2.8);
    ctx.save(); ctx.globalAlpha = 0.45; scribbleFill(e.x - r * 0.8, e.y + r * 0.25, r * 1.6, r * 0.65, HOSTILE_INK); ctx.restore();
    jline(e.x - r * 0.75, e.y + r * 0.3, e.x, e.y + r * 0.2, HOSTILE_INK, 1.5);
    jline(e.x, e.y + r * 0.2, e.x + r * 0.75, e.y + r * 0.3, HOSTILE_INK, 1.5);
    jcircle(e.x - 5, e.y - 4, 2.2, c, 1.5); jcircle(e.x + 5, e.y - 4, 2.2, c, 1.5);
    jline(e.x - 4, e.y + 4, e.x + 4, e.y + 4, c, 1.8);
    jline(e.x + r * 0.85, e.y + r * 0.45, e.x + r * 1.2, e.y + r * 0.8, HOSTILE_INK, 2);
    jcircle(e.x + r * 1.22, e.y + r * 0.9, 2.5, HOSTILE_INK, 1.5);
  } else if (e.type === 'leech' || e.type === 'inkthief') {   // 吸墨怪：空肚软泥，吃墨后身体逐渐变厚
    jcircle(e.x, e.y, e.r, c, e.type === 'inkthief' ? 3.5 : 2.5);
    jcircle(e.x - e.r * 0.35, e.y - e.r * 0.15, 2.2, c, 1.5);
    jcircle(e.x + e.r * 0.35, e.y - e.r * 0.15, 2.2, c, 1.5);
    jline(e.x - e.r * 0.45, e.y + e.r * 0.35, e.x + e.r * 0.45, e.y + e.r * 0.35, PURPLE, 2.5);
    if (e.ink > 0) {
      ctx.save(); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.78, 0, 7); ctx.clip();
      ctx.globalAlpha = Math.min(0.75, 0.2 + e.ink / 80); scribbleFill(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2, PURPLE); ctx.restore();
    }
  } else if (e.type === 'rage') {
    jcircle(e.x, e.y, e.r, c, 2.5);
    jline(e.x - e.r * 0.55, e.y - e.r * 0.45, e.x - e.r * 0.12, e.y - e.r * 0.12, c, 2);
    jline(e.x + e.r * 0.55, e.y - e.r * 0.45, e.x + e.r * 0.12, e.y - e.r * 0.12, c, 2);
    jline(e.x - e.r * 0.4, e.y + e.r * 0.5, e.x + e.r * 0.4, e.y + e.r * 0.5, c, 2);
  } else if (e.type === 'plane') {
    const a = Math.atan2(e.vy, e.vx), c1 = Math.cos(a), s1 = Math.sin(a);
    const tx = e.x + c1 * 16, ty = e.y + s1 * 16;
    const lx = e.x - c1 * 8 - s1 * 10, ly = e.y - s1 * 8 + c1 * 10;
    const rx = e.x - c1 * 8 + s1 * 10, ry = e.y - s1 * 8 - c1 * 10;
    const mx = e.x - c1 * 8, my = e.y - s1 * 8;
    jline(tx, ty, lx, ly, c, 2); jline(tx, ty, rx, ry, c, 2); jline(lx, ly, rx, ry, c, 2);
    jline(tx, ty, mx, my, c, 1.5);
    jline(mx, my, e.x - c1 * 3 - s1 * 3, e.y - s1 * 3 + c1 * 3, c, 1.2);
    jline(mx, my, e.x - c1 * 3 + s1 * 3, e.y - s1 * 3 - c1 * 3, c, 1.2);
  } else if (e.type === 'pencilthrower' || e.type === 'forkpen' || e.type === 'eliteCrossbow') {
    const size = e.elite ? 31 : 25;
    drawStick(e.x, e.y, size, e.walk, c);
    drawEnemyHorns(e.x, e.y, size, c);
    const a = e.faceA || 0, ca = Math.cos(a), sa = Math.sin(a);
    const wx = e.x + ca * (e.r + 7), wy = e.y + sa * (e.r + 7);
    if (e.type === 'forkpen') {
      jline(wx - ca * 8 - sa * 5, wy - sa * 8 + ca * 5, wx + ca * 10 + sa * 5, wy + sa * 10 - ca * 5, c, 2.2);
      jline(wx - ca * 8 + sa * 5, wy - sa * 8 - ca * 5, wx + ca * 10 - sa * 5, wy + sa * 10 + ca * 5, c, 2.2);
    } else if (e.type === 'eliteCrossbow') {
      jline(wx - sa * 11, wy + ca * 11, wx + ca * 9, wy + sa * 9, c, 2.8);
      jline(wx + ca * 9, wy + sa * 9, wx + sa * 11, wy - ca * 11, c, 2.8);
      jline(wx - sa * 11, wy + ca * 11, wx + sa * 11, wy - ca * 11, RED, 1.5);
    } else {
      jline(wx - ca * 11, wy - sa * 11, wx + ca * 13, wy + sa * 13, c, 3);
      jline(wx + ca * 13, wy + sa * 13, wx + ca * 9 - sa * 3, wy + sa * 9 + ca * 3, RED, 1.8);
    }
  } else if (e.type === 'elitePencil') {
    // 铅笔统领：橡皮笔帽、金属箍、六棱笔杆、木质削尖和石墨尖
    const r = e.r;
    jrect(e.x - r * 0.48, e.y - r * 1.05, r * 0.96, r * 0.35, RED, 2.4);
    jline(e.x - r * 0.52, e.y - r * 0.7, e.x + r * 0.52, e.y - r * 0.7, c, 2.5);
    jline(e.x - r * 0.52, e.y - r * 0.52, e.x + r * 0.52, e.y - r * 0.52, c, 1.6);
    jline(e.x - r * 0.48, e.y - r * 0.52, e.x - r * 0.48, e.y + r * 0.48, c, 2.8);
    jline(e.x + r * 0.48, e.y - r * 0.52, e.x + r * 0.48, e.y + r * 0.48, c, 2.8);
    jline(e.x, e.y - r * 0.52, e.x, e.y + r * 0.48, c, 1.3);
    jline(e.x - r * 0.48, e.y + r * 0.48, e.x, e.y + r * 1.25, c, 2.8);
    jline(e.x + r * 0.48, e.y + r * 0.48, e.x, e.y + r * 1.25, c, 2.8);
    jline(e.x - r * 0.48, e.y + r * 0.48, e.x - r * 0.16, e.y + r * 0.72, c, 1.4);
    jline(e.x + r * 0.48, e.y + r * 0.48, e.x + r * 0.16, e.y + r * 0.72, c, 1.4);
    jline(e.x - r * 0.16, e.y + r * 0.72, e.x, e.y + r * 1.25, c, 2.2);
    jline(e.x + r * 0.16, e.y + r * 0.72, e.x, e.y + r * 1.25, c, 2.2);
    jcircle(e.x - r * 0.2, e.y - r * 0.1, 1.8, c, 1.4);
    jcircle(e.x + r * 0.2, e.y - r * 0.1, 1.8, c, 1.4);
    jline(e.x - r * 0.18, e.y + r * 0.2, e.x + r * 0.18, e.y + r * 0.2, c, 1.8);
    jline(e.x - r * 0.5, e.y - r * 1.08, e.x - r * 0.3, e.y - r * 1.45, RED, 2);
    jline(e.x - r * 0.3, e.y - r * 1.45, e.x, e.y - r * 1.15, RED, 2);
    jline(e.x, e.y - r * 1.15, e.x + r * 0.3, e.y - r * 1.45, RED, 2);
    jline(e.x + r * 0.3, e.y - r * 1.45, e.x + r * 0.5, e.y - r * 1.08, RED, 2);
  } else if (e.type === 'eliteEraser') {   // 精英：宽厚橡皮霸主
    const r = e.r;
    jrect(e.x - r * 0.85, e.y - r * 0.65, r * 1.7, r * 1.3, c, 3.5);
    jline(e.x - r * 0.85, e.y - r * 0.1, e.x + r * 0.85, e.y - r * 0.1, c, 2);
    jline(e.x - r * 0.35, e.y - r * 0.65, e.x - r * 0.05, e.y + r * 0.65, c, 2);
    jcircle(e.x - r * 0.38, e.y + r * 0.25, 2.5, c, 1.5);
    jcircle(e.x + r * 0.38, e.y + r * 0.25, 2.5, c, 1.5);
    jline(e.x - r * 0.2, e.y + r * 0.48, e.x + r * 0.2, e.y + r * 0.48, c, 2);
  } else if (e.type === 'eliteEye') {   // 精英：红笔魔眼
    const r = e.r;
    jline(e.x - r, e.y, e.x - r * 0.45, e.y - r * 0.62, c, 3);
    jline(e.x - r * 0.45, e.y - r * 0.62, e.x + r * 0.45, e.y - r * 0.62, c, 3);
    jline(e.x + r * 0.45, e.y - r * 0.62, e.x + r, e.y, c, 3);
    jline(e.x - r, e.y, e.x - r * 0.45, e.y + r * 0.62, c, 3);
    jline(e.x - r * 0.45, e.y + r * 0.62, e.x + r * 0.45, e.y + r * 0.62, c, 3);
    jline(e.x + r * 0.45, e.y + r * 0.62, e.x + r, e.y, c, 3);
    jcircle(e.x, e.y, r * 0.38, RED, 3);
    jcircle(e.x, e.y, r * 0.12, c, 2);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      jline(e.x + Math.cos(a) * r * 1.05, e.y + Math.sin(a) * r * 0.75,
            e.x + Math.cos(a) * r * 1.28, e.y + Math.sin(a) * r * 0.95, RED, 1.8);
    }
  } else if (e.boss) drawBoss(e, c);
  if (controlled) controlled.drawAttachments(e, c);
  if (!e._skipStatusFx && window.ElementalStatusFxRuntime) ElementalStatusFxRuntime.drawBody(e);
  if (isShooter(e) && ENEMY_DEFS[e.type].attack === 'shoot' && e.shotWindup > 0) {
    const d0 = ENEMY_DEFS[e.type], charge = 1 - e.shotWindup / d0.shotWindup, aimCol = e.heavyBurst ? DARK : ENEMY_AIM;
    ctx.globalAlpha = 0.2 + charge * 0.65;
    setSeed(e.id + 120);
    jline(e.x, e.y, e.x + Math.cos(e.aimA) * 210, e.y + Math.sin(e.aimA) * 210, aimCol, 1.2 + charge);
    jcircle(e.x + Math.cos(e.aimA) * (e.r + 9), e.y + Math.sin(e.aimA) * (e.r + 9), 3 + charge * 3, aimCol, 1.8);
    if (e.heavyBurst) {
      const mx = e.x + Math.cos(e.aimA) * 150, my = e.y + Math.sin(e.aimA) * 150;
      jline(e.x, e.y, mx, my, WARN_YELLOW, 3 + charge);
      jline(e.x, e.y, mx, my, DARK, 1.4 + charge * 0.6);
      drawUnparryableMark(mx, my, 7 + charge * 2);
    }
    ctx.globalAlpha = 1;
  }
  if (e.elite && e.type !== 'eliteCrossbow') {   // 弩手保留干净的人形与弩轮廓
    setSeed(e.id + 90);
    jcircle(e.x, e.y, e.r + 5, c, 1.4);
  }
  if (e.shade) {
    setSeed(e.id + 29000); jcircle(e.x, e.y, e.r + 6, PURPLE, 2.2);
    ctx.fillStyle = PURPLE; ctx.textAlign = 'center'; ctx.font = 'bold 11px ' + FONT;
    ctx.fillText('债', e.x, e.y - e.r - 11);
  }
  if (e.ink > 0) {
    ctx.fillStyle = PURPLE; ctx.textAlign = 'center'; ctx.font = 'bold 10px ' + FONT;
    ctx.fillText(Math.round(e.ink) + '墨', e.x, e.y + e.r + 15);
  }
  if (e.dotT > 0) {
    setSeed(e.id + 31);
    const ey = e.y - e.r - 8;
    jline(e.x - 6, ey, e.x - 2, ey - 3, RED, 1.5);
    jline(e.x - 2, ey - 3, e.x + 2, ey, RED, 1.5);
    jline(e.x + 2, ey, e.x + 6, ey - 3, RED, 1.5);
  }
  ctx.restore();
  if (!e._skipStatusFx && window.ElementalStatusFxRuntime) ElementalStatusFxRuntime.drawHud(e);
  // 攻击圈不参与怪物受击压扁，始终与固定圆形判定一致，并保持在异常表现上层；缓存本体不烘入动态预警。
  if (!e._skipStatusFx) drawMeleeTelegraph(e);
}

/* 普通怪缓存：只简化远处绘制，攻击圈仍每帧按真实判定单独绘制 */
const ENEMY_SPRITE_SIZE = 112, enemySpriteCache = new Map();
function shouldUseEnemySprite(e) {
  if (typeof document.createElement !== 'function' || (!renderQuality && enemies.length <= 70)) return false;
  // 多足与飞行角色使用实时世界坐标运动，不能降级成共享的静态摆动帧
  if (e.type === 'spider' || (typeof CreatureGameRuntime !== 'undefined' && CreatureGameRuntime.requiresLiveBody(e)) ||
      e.boss || e.elite || e.shade || e.flash > 0 || e.squash > 0 || e.ink > 0 || e.dotT > 0 || e.shotWindup > 0 || e.specialT > 0) return false;
  return (e.x - player.x) ** 2 + (e.y - player.y) ** 2 > 180 * 180;
}
function getEnemySprite(e) {
  const frame = ((Math.floor(e.walk / (Math.PI / 2)) % 4) + 4) % 4;
  const key = e.type + ':' + frame;
  if (enemySpriteCache.has(key)) return enemySpriteCache.get(key);
  const layer = document.createElement('canvas'), scale = 2;
  layer.width = layer.height = ENEMY_SPRITE_SIZE * scale;
  const layerCtx = layer.getContext('2d');
  if (!layerCtx) return null;
  layerCtx.setTransform(scale, 0, 0, scale, 0, 0);
  let stableId = 0; for (let i = 0; i < e.type.length; i++) stableId = (stableId * 31 + e.type.charCodeAt(i)) | 0;
  const fake = Object.assign({}, e, {
    id: stableId, x: ENEMY_SPRITE_SIZE / 2, y: ENEMY_SPRITE_SIZE / 2, walk: frame * Math.PI / 2,
    flash: 0, squash: 0, elite: false, shade: false, ink: 0, dotT: 0, shotWindup: 0, swingT: 0,
    _skipStatusFx: true
  });
  const mainCtx = ctx, mainBoil = boilT, mainSeed = _seed;
  try {
    ctx = layerCtx; boilT = 0; drawEnemyFull(fake);
  } finally {
    ctx = mainCtx; boilT = mainBoil; _seed = mainSeed;
  }
  enemySpriteCache.set(key, layer);
  return layer;
}

/* 远处蜘蛛：8 个朝向 × 4 个动作帧共享缓存；近处完整 IK 不受影响 */
const spiderFarSpriteCache = new Map();
function drawSpiderFarBody(e, c) {
  for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
    const side = sideIndex === 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const hipX = side * (3.2 + (i === 1 || i === 2 ? 0.8 : 0)), hipY = -5 + i * 3.7;
      const step = Math.sin(e.walk + i * 1.7 + sideIndex * Math.PI) * 1.5;
      const footX = side * (13.5 + (i === 1 || i === 2 ? 3.5 : 0)), footY = -15 + i * 10 + step;
      const kneeX = (hipX + footX) * 0.5 + side * 2, kneeY = (hipY + footY) * 0.5 - 1.5;
      jline(e.x + hipX, e.y + hipY, e.x + kneeX, e.y + kneeY, c, 1.5);
      jline(e.x + kneeX, e.y + kneeY, e.x + footX, e.y + footY, c, 1.25);
    }
  }
  ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.farAngle || 0);
  jcircle(0, e.r * 0.3, e.r * 0.68, c, 2.2);
  jcircle(0, -e.r * 0.55, e.r * 0.46, c, 2);
  jcircle(-e.r * 0.18, -e.r * 0.62, 1.5, c, 1.2);
  jcircle(e.r * 0.18, -e.r * 0.62, 1.5, c, 1.2);
  ctx.restore();
}
function getSpiderFarSprite(e) {
  const rig = ProceduralLocomotion.ensureSpiderRig(e);
  const sector = ((Math.round(rig.angle / (Math.PI / 4)) % 8) + 8) % 8;
  const frame = ((Math.floor(e.walk / (Math.PI / 2)) % 4) + 4) % 4;
  const key = sector + ':' + frame;
  if (spiderFarSpriteCache.has(key)) return spiderFarSpriteCache.get(key);
  const layer = document.createElement('canvas'), scale = 2;
  layer.width = layer.height = ENEMY_SPRITE_SIZE * scale;
  const layerCtx = layer.getContext('2d');
  if (!layerCtx) return null;
  layerCtx.setTransform(scale, 0, 0, scale, 0, 0);
  layerCtx.translate(ENEMY_SPRITE_SIZE / 2, ENEMY_SPRITE_SIZE / 2);
  const mainCtx = ctx, mainBoil = boilT, mainSeed = _seed;
  try {
    ctx = layerCtx; boilT = 0; setSeed(7000 + sector * 11 + frame);
    drawSpiderFarBody({ x: 0, y: 0, r: e.r, walk: frame * Math.PI / 2, farAngle: sector * Math.PI / 4 }, DARK);
  } finally {
    ctx = mainCtx; boilT = mainBoil; _seed = mainSeed;
  }
  spiderFarSpriteCache.set(key, layer);
  return layer;
}
function drawEnemy(e) {
  if (e.type === 'spider' && e.locomotionLod >= 2 && !e.flash && !e.squash && !e.shade && !e.ink && !e.dotT && !e.shotWindup && !e.specialT) {
    const sprite = getSpiderFarSprite(e);
    if (sprite) {
      ctx.drawImage(sprite, e.x - ENEMY_SPRITE_SIZE / 2, e.y - ENEMY_SPRITE_SIZE / 2, ENEMY_SPRITE_SIZE, ENEMY_SPRITE_SIZE);
      perfStats.cacheHits++;
      if (window.ElementalStatusFxRuntime) {
        ElementalStatusFxRuntime.drawBody(e); ElementalStatusFxRuntime.drawHud(e);
      }
      drawMeleeTelegraph(e); return;
    }
  }
  if (shouldUseEnemySprite(e)) {
    const sprite = getEnemySprite(e);
    if (sprite) {
      ctx.drawImage(sprite, e.x - ENEMY_SPRITE_SIZE / 2, e.y - ENEMY_SPRITE_SIZE / 2, ENEMY_SPRITE_SIZE, ENEMY_SPRITE_SIZE);
      perfStats.cacheHits++;
      if (window.ElementalStatusFxRuntime) {
        ElementalStatusFxRuntime.drawBody(e); ElementalStatusFxRuntime.drawHud(e);
      }
      drawMeleeTelegraph(e); return;
    }
  }
  drawEnemyFull(e);
}

function drawRageTelegraph(e, cfg, active) {
  const charge = Math.max(0, Math.min(1, e.specialElapsed / cfg.windup));
  const start = e.specialA - cfg.arc / 2, end = e.specialA + cfg.arc / 2;
  ctx.save(); setSeed(e.id + 175);
  ctx.globalAlpha = active ? 0.15 : 0.045 + charge * 0.055; ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, cfg.range, start, end); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = active ? 0.95 : 0.45 + charge * 0.35;
  jline(e.x, e.y, e.x + Math.cos(start) * cfg.range, e.y + Math.sin(start) * cfg.range, RED, active ? 2.8 : 1.7);
  jline(e.x, e.y, e.x + Math.cos(end) * cfg.range, e.y + Math.sin(end) * cfg.range, RED, active ? 2.8 : 1.7);
  for (let i = 0; i < 14; i++) {
    const a0 = start + (end - start) * i / 14, a1 = start + (end - start) * (i + 1) / 14;
    jline(e.x + Math.cos(a0) * cfg.range, e.y + Math.sin(a0) * cfg.range,
      e.x + Math.cos(a1) * cfg.range, e.y + Math.sin(a1) * cfg.range, RED, active ? 2.8 : 1.6);
  }
  // 三道短促笔痕只表达连击节奏，均位于真实扇区内部。
  for (let i = 0; i < cfg.swipes; i++) {
    const a = e.specialA + (i - 1) * cfg.arc * 0.22, r = cfg.range * 0.67;
    ctx.globalAlpha = e.rageSwipe === i && active ? 0.95 : 0.28 + charge * 0.35;
    jline(e.x + Math.cos(a) * (r - 10), e.y + Math.sin(a) * (r - 10),
      e.x + Math.cos(a) * (r + 10), e.y + Math.sin(a) * (r + 10), RED, e.rageSwipe === i && active ? 3 : 1.5);
  }
  ctx.restore();
}
function drawSpecialMeleeTelegraph(e) {
  if (e.specialPhase === 'recover' || e.specialT <= 0) return;
  const cfg = BATTLE.specialAttacks[e.type], active = e.specialPhase === 'active';
  if (e.type === 'rage') { drawRageTelegraph(e, cfg, active); return; }
  const dx = e.specialDx, dy = e.specialDy, nx = -dy, ny = dx;
  const half = e.r + player.r, sx = e.specialStartX, sy = e.specialStartY;
  // 前摇显示完整路径；冲撞时只加亮身体已经到达的位置，不让攻击视觉上抢先。
  const ex = active ? e.x + dx * (e.r + 6) : e.specialEndX, ey = active ? e.y + dy * (e.r + 6) : e.specialEndY;
  ctx.save();
  ctx.globalAlpha = active ? 0.13 : 0.055; ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(sx + nx * half, sy + ny * half); ctx.lineTo(ex + nx * half, ey + ny * half);
  ctx.lineTo(ex - nx * half, ey - ny * half); ctx.lineTo(sx - nx * half, sy - ny * half); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = active ? 0.9 : 0.72;
  jline(sx + nx * half, sy + ny * half, ex + nx * half, ey + ny * half, RED, active ? 2.8 : 1.8);
  jline(sx - nx * half, sy - ny * half, ex - nx * half, ey - ny * half, RED, active ? 2.8 : 1.8);
  jline(ex + nx * half, ey + ny * half, ex - nx * half, ey - ny * half, RED, active ? 2.4 : 1.5);
  if (!active) {
    const charge = Math.max(0, Math.min(1, e.specialElapsed / cfg.windup));
    const px = sx + (ex - sx) * charge, py = sy + (ey - sy) * charge;
    ctx.globalAlpha = 0.35 + charge * 0.6;
    jline(px + nx * half, py + ny * half, px - nx * half, py - ny * half, RED, 1.5 + charge * 1.5);
    jcircle(sx, sy, e.r + 4 + charge * 3, RED, 1.5);
  }
  ctx.restore();
}
function drawInkLobAim(e) {
  const d0 = ENEMY_DEFS[e.type], cfg = BATTLE.specialAttacks.inkLob;
  const charge = Math.max(0, Math.min(1, 1 - e.shotWindup / d0.shotWindup));
  ctx.save();
  // 前摇期间落点已经固定；发射后由同半径 hazard 接着显示，不会瞬移追人。
  ctx.globalAlpha = 0.22 + charge * 0.55;
  for (let i = 1; i <= 5; i++) {
    const p = i / 6, x = e.x + (e.lobTargetX - e.x) * p, y = e.y + (e.lobTargetY - e.y) * p - Math.sin(p * Math.PI) * 28;
    jcircle(x, y, 1.5 + p, HOSTILE_INK, 1.1);
  }
  ctx.globalAlpha = 0.35 + charge * 0.55;
  jcircle(e.lobTargetX, e.lobTargetY, cfg.radius, DARK, 1.8 + charge);
  jcircle(e.lobTargetX, e.lobTargetY, cfg.radius * charge, WARN_YELLOW, 1.4);
  drawUnparryableMark(e.lobTargetX, e.lobTargetY, 8);
  ctx.restore();
}
function drawInkRingAim(e) {
  const d0 = ENEMY_DEFS[e.type], cfg = BATTLE.specialAttacks.inkRing;
  const charge = Math.max(0, Math.min(1, 1 - e.shotWindup / d0.shotWindup));
  ctx.save(); setSeed(e.id + 185);
  for (let i = 0; i < cfg.count; i++) {
    const a = e.aimA + i * Math.PI * 2 / cfg.count, ca = Math.cos(a), sa = Math.sin(a);
    const x = e.x + ca * (e.r + cfg.radius + 3), y = e.y + sa * (e.r + cfg.radius + 3);
    ctx.globalAlpha = 0.28 + charge * 0.62;
    jline(e.x + ca * (e.r + 2), e.y + sa * (e.r + 2), x + ca * 14, y + sa * 14, RED, 1.2 + charge);
    jcircle(x, y, cfg.radius * (0.55 + charge * 0.45), RED, 1.2 + charge * 0.8);
  }
  ctx.globalAlpha = 0.35 + charge * 0.55;
  jcircle(e.x, e.y, e.r + 5 + charge * 4, HOSTILE_INK, 1.8);
  ctx.restore();
}
function drawMeleeTelegraph(e) {
  if (e.boss || e.shade) return;
  if (e.specialT > 0) { drawSpecialMeleeTelegraph(e); return; }
  if (isShooter(e)) {
    const attack = ENEMY_DEFS[e.type].attack;
    if (attack === 'lob' && e.shotWindup > 0) drawInkLobAim(e);
    else if (attack === 'ring' && e.shotWindup > 0) drawInkRingAim(e);
    return;
  }
  if (e.swingT <= 0) return;
  const active = e.swingT <= BATTLE.melee.active, range = enemySwingRange(e), col = e.swingUnparryable ? DARK : RED;
  setSeed(e.id + 160);
  if (!active) {
    // 外圈始终是真实判定范围；内圈从怪物脚下扩张，两圈重合时结算
    const charge = Math.max(0, Math.min(1, (BATTLE.melee.total - e.swingT) / (BATTLE.melee.total - BATTLE.melee.active)));
    const chargeR = e.r + (range - e.r) * charge;
    ctx.globalAlpha = 0.035 + charge * 0.055; ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(e.x, e.y, range, 0, Math.PI * 2); ctx.fill();
    // 未进入打击判定时外圈保持低透明度；内圈仍清晰显示收缩时机
    ctx.globalAlpha = 0.22 + charge * 0.16;
    jcircle(e.x, e.y, range, col, 1.8);
    ctx.globalAlpha = 0.25 + charge * 0.65;
    jcircle(e.x, e.y, chargeR, col, 1.5 + charge * 1.3);
    if (charge > 0.45) {
      const warningY = e.y - e.r - 22;
      ctx.globalAlpha = Math.min(1, 0.65 + charge * 0.35);
      ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(e.x, warningY, 8, 0, Math.PI * 2); ctx.fill();
      jcircle(e.x, warningY, 8, col, 1.8);
      jline(e.x, warningY - 4, e.x, warningY + 1.5, col, 2.2);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, warningY + 4.5, 1.2, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // 两圈已经重合：固定命中圈保留配置的持续时间，随后淡出
    const swingP = Math.max(0, Math.min(1, 1 - e.swingT / BATTLE.melee.active));
    ctx.globalAlpha = 0.16 * (1 - swingP * 0.55); ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(e.x, e.y, range, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1 - swingP * 0.4;
    jcircle(e.x, e.y, range, col, 3.4 - swingP * 0.8);
  }
  if (e.swingUnparryable) {
    for (const side of [-1, 1]) {
      const a = e.swingA + side * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
      jline(e.x - ca * range, e.y - sa * range, e.x + ca * range, e.y + sa * range, WARN_YELLOW, active ? 8 : 5);
      jline(e.x - ca * range, e.y - sa * range, e.x + ca * range, e.y + sa * range, DARK, active ? 4.5 : 2.8);
    }
    drawUnparryableMark(e.x, e.y, 9);
  }
  ctx.globalAlpha = 1;
}

function renderInkTerritory() {
  const friendlyCol = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
  recolorFriendlyInk(friendlyCol);
  flushInkRegions();
  ctx.save(); ctx.imageSmoothingEnabled = true;
  if (hostileInkLayer.canvas) { ctx.globalAlpha = 0.27; ctx.drawImage(hostileInkLayer.canvas, WORLD_L, WORLD_T, WORLD_W, WORLD_H); }
  if (friendlyInkLayer.canvas) { ctx.globalAlpha = 0.23; ctx.drawImage(friendlyInkLayer.canvas, WORLD_L, WORLD_T, WORLD_W, WORLD_H); }
  ctx.restore();
}
function floatPopScale(f) {
  if (!f.maxT) f.maxT = f.t;
  const age = f.maxT - f.t, growT = 3 / 60, holdT = 0.12, shrinkT = 0.18;
  const base = 1.65, peak = 2.3;
  if (age < growT) return base + (peak - base) * (age / growT);
  if (age < growT + holdT) return peak; // 峰值停留，让高伤害数字真正可读
  const pop = Math.max(0, 1 - (age - growT - holdT) / shrinkT);
  return base + (peak - base) * pop * pop;
}
function floatIsFlashing(f) {
  if (!f.maxT) f.maxT = f.t;
  return f.maxT - f.t < 0.16;
}
function drawCoreDamageZone(x, y, radius, c, showLabel = true) {
  if (!c || !c.core || !radius) return;
  const innerR = radius * 0.5, col = c.col || INK;
  ctx.save();
  ctx.fillStyle = col; ctx.globalAlpha = 0.07;
  ctx.beginPath(); ctx.arc(x, y, innerR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = col; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.arc(x, y, innerR, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  if (showLabel) {
    ctx.globalAlpha = 0.95; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.font = 'bold 9px ' + FONT;
    ctx.shadowColor = PAPER; ctx.shadowBlur = 3;
    ctx.fillText('圆心增伤 +' + Math.round(c.core * 100) + '%', x, y + innerR + 12);
  }
  ctx.restore();
}
function drawOuterSurgeDamageZone(x, y, radius, alpha = 1) {
  if (!radius) return;
  const innerR = radius * 0.7;
  ctx.save();
  ctx.fillStyle = INK; ctx.globalAlpha = 0.055 * alpha;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.arc(x, y, innerR, 0, Math.PI * 2, true); ctx.fill('evenodd');
  ctx.strokeStyle = INK; ctx.globalAlpha = 0.75 * alpha; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(x, y, innerR, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.globalAlpha = 0.95 * alpha; ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.font = 'bold 10px ' + FONT;
  ctx.shadowColor = PAPER; ctx.shadowBlur = 3;
  ctx.fillText('外圈增伤 +50%', x, y + innerR + 14);
  ctx.restore();
}
function drawSmallControl(id, r, label, color, active, disabled, state = '', dots = false) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, radius = Math.min(r.w, r.h) / 2;
  const lineColor = disabled ? GRAY : color, press = active ? 1 : 0;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,238,0.90)'; ctx.fill();
  if (active) {
    ctx.beginPath(); ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = 0.14; ctx.fill(); ctx.globalAlpha = 1;
  }
  setSeed(id === 'absorb' ? 16801 : 16802);
  jcircle(cx, cy, radius, lineColor, active ? 2.6 : 1.8);
  if (disabled) {
    ctx.beginPath(); ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(38,58,89,0.10)'; ctx.lineWidth = 1;
    for (let x = r.x - r.h; x < r.x + r.w; x += 12) {
      ctx.beginPath(); ctx.moveTo(x, r.y + r.h); ctx.lineTo(x + r.h, r.y); ctx.stroke();
    }
  }
  ctx.restore();
  const iconSize = radius >= 40 ? 30 : 23;
  if (window.SkillIconRuntime) SkillIconRuntime.draw(id, 'control', cx - iconSize / 2, cy - 27 + press, iconSize, { bare: true, disabled, color });
  ctx.fillStyle = lineColor; ctx.textAlign = 'center'; ctx.font = 'bold ' + (radius >= 40 ? 13 : 11) + 'px ' + FONT;
  ctx.fillText(label, cx, cy + (dots ? 15 : 21) + press, radius * 1.6);
  if (state) {
    ctx.textAlign = 'right'; ctx.font = '8px ' + FONT;
    ctx.fillText(state, cx + radius * 0.58, cy - radius * 0.53, 25);
  }
  return r;
}
function drawSurgeControl(colors, paletteCount) {
  const r = specialRect, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const radius = Math.min(r.w, r.h) / 2, progressRadius = radius - 4.5;
  const ready = player.special >= 100, active = player.surgeCharging;
  const color = CONTROL_COLORS.surge, ratio = active ? inkSurgeChargeRatio() : Math.max(0, Math.min(1, player.special / 100));
  const press = active ? 1 : 0;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,238,0.90)'; ctx.fill();
  if (active || ready) {
    ctx.beginPath(); ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = active ? 0.16 : 0.08; ctx.fill(); ctx.globalAlpha = 1;
  }
  setSeed(16810); jcircle(cx, cy, radius, color, active ? 2.8 : 1.8);
  if (ratio > 0) {
    ctx.beginPath(); ctx.arc(cx, cy, progressRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.strokeStyle = color; ctx.globalAlpha = ready || active ? 1 : 0.58;
    ctx.lineWidth = active ? 3 : 2.2; ctx.lineCap = 'round'; ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (window.SkillIconRuntime) {
    ctx.globalAlpha = ready || active ? 1 : 0.48;
    SkillIconRuntime.draw('surge', 'control', cx - 13, cy - 28 + press, 26, { bare: true, color });
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT;
  ctx.fillText('墨潮', cx, cy + 14 + press);
  const state = active ? Math.round(ratio * 100) + '%' : (!ready ? Math.floor(player.special) + '%' : (colors ? paletteCount + ' 色' : ''));
  if (state) { ctx.font = '8px ' + FONT; ctx.fillText(state, cx, cy + 28 + press); }
  if (active && ratio >= 1) {
    setSeed(16811);
    for (const a of [-Math.PI / 4, Math.PI / 4, Math.PI * .75, Math.PI * 1.25]) {
      jline(cx + Math.cos(a) * (radius + 3), cy + Math.sin(a) * (radius + 3), cx + Math.cos(a) * (radius + 8), cy + Math.sin(a) * (radius + 8), color, 1.5);
    }
  }
  ctx.restore();
}
function drawPlayerResources() {
  const hpRatio = Math.max(0, Math.min(1, player.hp / player.maxhp));
  const inkRatio = Math.max(0, Math.min(1, player.ink / player.maxInk));
  const centerY = player.y + 4;
  ctx.save();
  ctx.globalAlpha = 0.95; ctx.lineCap = 'round';
  function resourceArc(radius, color, width, ratio = 1) {
    const start = Math.PI / 6, span = Math.PI * 2 / 3;
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.arc(player.x, centerY, radius, start, start + span * ratio); ctx.stroke();
  }
  resourceArc(28, 'rgba(245,241,230,0.82)', 2.8);
  resourceArc(23, 'rgba(245,241,230,0.82)', 2.6);
  if (hpRatio > 0) resourceArc(28, RED, 1.6, hpRatio);
  if (inkRatio > 0) resourceArc(23, INK, 1.4, inkRatio);
  if (window.IdleRuntime) IdleRuntime.drawResources(resourceArc, player.x, centerY);
  ctx.restore();
}
function bossMaterialName(dr) {
  if (dr.material === 'cores') return '领主墨核';
  if (dr.bossSet === 'scribble') return '乱线残角';
  const set = typeof BOSS_SET_COLLECTION !== 'undefined' && BOSS_SET_COLLECTION.byId[dr.bossSet];
  return (set && set.special) || '领主素材';
}
function drawBossMaterialDrop(dr, bobY) {
  const gold = '#d5a12d', pale = '#ffe7a0', darkGold = '#6f4817';
  const age = Math.max(0, dr.dropT || 0), reveal = Math.min(1, age / 0.35);
  const pulse = 0.5 + 0.5 * Math.sin(dr.bob * 1.35), beamH = 112 * reveal;
  ctx.save();
  setSeed(19000 + Math.floor(dr.x * 3 + dr.y * 7));
  // 暗金式竖直光柱：多层半透明笔触，不使用会盖住战场的实心色块。
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = gold;
  ctx.globalAlpha = 0.09 + pulse * 0.025; ctx.fillRect(dr.x - 20, dr.y - beamH, 40, beamH + 8);
  ctx.globalAlpha = 0.15 + pulse * 0.035; ctx.fillRect(dr.x - 10, dr.y - beamH, 20, beamH + 6);
  ctx.globalAlpha = 0.34; ctx.fillRect(dr.x - 2, dr.y - beamH, 4, beamH + 4);
  ctx.globalCompositeOperation = 'source-over';
  // 落地金环与一次性扩散环，明确材料的地面位置。
  ctx.globalAlpha = 0.82; ctx.strokeStyle = gold; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(dr.x, dr.y + 5, 23 + pulse * 3, 9 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.34; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(dr.x, dr.y + 5, 17, 6, 0, 0, Math.PI * 2); ctx.stroke();
  const burst = Math.max(0, 1 - age / 0.7);
  if (burst > 0) {
    ctx.globalAlpha = burst * 0.85; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(dr.x, dr.y + 5, 24 + (1 - burst) * 58, 9 + (1 - burst) * 20, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, r0 = 18 + (1 - burst) * 18, r1 = r0 + 15 * burst;
      jline(dr.x + Math.cos(a) * r0, dr.y + Math.sin(a) * r0 * 0.45,
        dr.x + Math.cos(a) * r1, dr.y + Math.sin(a) * r1 * 0.45, pale, 1.6);
    }
  }
  // 沿光柱上升的少量闪点，保持手绘纸面质感。
  for (let i = 0; i < 4; i++) {
    const phase = dr.bob * 0.22 + i * 1.7, sy = dr.y - 15 - ((phase * 24) % 78);
    const sx = dr.x + Math.sin(phase * 2.1) * (10 + i * 2);
    ctx.globalAlpha = 0.42 + 0.35 * Math.sin(phase) ** 2;
    jline(sx - 3, sy, sx + 3, sy, pale, 1.2); jline(sx, sy - 3, sx, sy + 3, pale, 1.2);
  }
  // 中央材料图标：墨核用菱形，特殊材料用交叉笔尖符号。
  ctx.globalAlpha = 1; ctx.fillStyle = darkGold; ctx.beginPath();
  ctx.moveTo(dr.x, bobY - 15); ctx.lineTo(dr.x + 13, bobY); ctx.lineTo(dr.x, bobY + 15); ctx.lineTo(dr.x - 13, bobY); ctx.closePath(); ctx.fill();
  jline(dr.x, bobY - 15, dr.x + 13, bobY, pale, 2); jline(dr.x + 13, bobY, dr.x, bobY + 15, gold, 2);
  jline(dr.x, bobY + 15, dr.x - 13, bobY, pale, 2); jline(dr.x - 13, bobY, dr.x, bobY - 15, gold, 2);
  if (dr.material === 'cores') { jcircle(dr.x, bobY, 5, pale, 1.8); jcircle(dr.x, bobY, 2, gold, 1.2); }
  else { jline(dr.x - 5, bobY + 5, dr.x + 5, bobY - 5, pale, 2.2); jline(dr.x - 5, bobY - 5, dr.x + 5, bobY + 5, gold, 1.6); }
  // 两种材料错层显示名称，避免 Boss 双掉落时文字互相覆盖。
  const label = bossMaterialName(dr) + ' ×' + Math.max(1, Math.floor(dr.amount || 1));
  ctx.font = 'bold 13px ' + FONT;
  const textWidth = ctx.measureText(label).width || 80, bw = Math.max(82, textWidth + 18);
  const ly = dr.y - (dr.material === 'horns' ? 102 : 76);
  ctx.globalAlpha = 0.94; ctx.fillStyle = '#fff6dc'; ctx.fillRect(dr.x - bw / 2, ly - 14, bw, 23);
  ctx.globalAlpha = 1; jrect(dr.x - bw / 2, ly - 14, bw, 23, darkGold, 1.6);
  ctx.fillStyle = darkGold; ctx.textAlign = 'center'; ctx.fillText(label, dr.x, ly + 2, bw - 10);
  ctx.restore();
}
function drawCharacterTokenDrop(dr, bobY) {
  const color = '#7250a5', pale = '#eadcff', dark = '#3d285d';
  const age = Math.max(0, dr.dropT || 0), reveal = Math.min(1, age / 0.3);
  const pulse = 0.5 + 0.5 * Math.sin(dr.bob * 1.4), beamH = 68 * reveal;
  ctx.save();
  ctx.globalAlpha = 0.1 + pulse * 0.025; ctx.fillStyle = color;
  ctx.fillRect(dr.x - 13, dr.y - beamH, 26, beamH + 5);
  ctx.globalAlpha = 0.82; ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(dr.x, dr.y + 5, 20 + pulse * 2, 7 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
  // 一张带批改印章的小纸片，和 Boss 制作材料的暗金菱形明确区分。
  ctx.globalAlpha = 1; ctx.translate(dr.x, bobY); ctx.rotate(-0.08);
  ctx.fillStyle = '#fff8e9'; ctx.fillRect(-12, -15, 24, 30); jrect(-12, -15, 24, 30, dark, 1.8);
  jline(-7, -9, 7, -9, color, 1.2); jline(-7, -5, 4, -5, GRAY, 1);
  jcircle(0, 5, 7, color, 1.8); jline(-4, 5, -1, 8, color, 1.8); jline(-1, 8, 5, 1, color, 1.8);
  ctx.rotate(0.08); ctx.translate(-dr.x, -bobY);
  const label = '角色墨章 ×' + Math.max(1, Math.floor(dr.amount || 1));
  ctx.font = 'bold 13px ' + FONT;
  const bw = Math.max(94, (ctx.measureText(label).width || 80) + 18), ly = dr.y - 32;
  ctx.globalAlpha = 0.96; ctx.fillStyle = '#fff8e9'; ctx.fillRect(dr.x - bw / 2, ly - 14, bw, 23);
  ctx.globalAlpha = 1; jrect(dr.x - bw / 2, ly - 14, bw, 23, color, 1.6);
  ctx.fillStyle = dark; ctx.textAlign = 'center'; ctx.fillText(label, dr.x, ly + 2, bw - 10);
  ctx.restore();
}
function render() {
  ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.save();
  const feelCam = globalThis.CombatFeelRuntime ? CombatFeelRuntime.cameraOffset() : { x: 0, y: 0, shake: 0, zoom: 1 };
  const motionScale = globalThis.SettingsRuntime ? SettingsRuntime.motionScale() : 0.55;
  if (motionScale > 0) {
    const shakeSize = (5 + feelCam.shake) * motionScale;
    if (shakeT > 0 || feelCam.shake > 0) ctx.translate((Math.random() - 0.5) * shakeSize, (Math.random() - 0.5) * shakeSize);
    ctx.translate(feelCam.x * motionScale, feelCam.y * motionScale);
  }
  if (motionScale > 0 && feelCam.zoom !== 1) {
    ctx.translate(W / 2, H / 2); ctx.scale(feelCam.zoom, feelCam.zoom); ctx.translate(-W / 2, -H / 2);
  }
  // camX/camY 已经是缩放后视野的世界左上角，直接平移即可让玩家保持屏幕居中
  ctx.scale(ZOOM, ZOOM);
  ctx.translate(-camX, -camY);

  drawPaper(curStage || 1);
  if (window.ExtractionRuntime && ExtractionRuntime.active()) ExtractionRuntime.drawWorld();
  renderInkTerritory();
  // 抠洞必须露出桌面；翘起只复描浅边，保留已经涂在纸面上的己方墨迹。
  if (terrainOn()) TerrainRuntime.drawForeground(ctx, { x: camX - 60, y: camY - 60, w: VIEW_W + 120, h: VIEW_H + 120 });

  let eruptionCoreLabeled = false;
  drawPlayerAttackEffects(() => {
  for (const er of erupts) {
    setSeed(3000 + Math.floor(er.x));
    const ec = er.c && er.c.col ? er.c.col : INK;
    if (er.c && er.c.core) {
      drawCoreDamageZone(er.x, er.y, er.r, er.c, !eruptionCoreLabeled);
      eruptionCoreLabeled = true;
    }
    if (!er.done && er.warn) {   // 落点与溢墨外圈预警
      ctx.globalAlpha = 0.4 + 0.3 * Math.sin(er.delay * 20);
      if (er.ringInner !== undefined) {
        jcircle(er.x, er.y, er.r, ec, 2.2); jcircle(er.x, er.y, er.ringInner, ec, 1.6);
      } else {
        jcircle(er.x, er.y, er.r * (0.5 + er.delay), ec, 1.8);
        jline(er.x - 8, er.y, er.x + 8, er.y, ec, 1.5);
        jline(er.x, er.y - 8, er.x, er.y + 8, ec, 1.8);
      }
      ctx.globalAlpha = 1;
    }
    if (er.done) {   // 火山压痕无预警，直接喷发
      ctx.globalAlpha = er.t / 0.3;
      jcircle(er.x, er.y, er.r * (1.3 - er.t), ec, 2.5);
      if (er.ringInner !== undefined) jcircle(er.x, er.y, er.ringInner, ec, 2.2);
      else for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        jline(er.x, er.y, er.x + Math.cos(a) * er.r, er.y + Math.sin(a) * er.r, ec, 1.5);
      }
      if (er.c && SKILL_ATTR[er.c.hadesSkill] === 'ice') {
        drawIceCrystal(er.x, er.y, er.r * 0.82, er.x * 0.01, 0.95);
        for (let i = 0; i < 3; i++) {
          const a = i * Math.PI * 2 / 3 + er.y * 0.01;
          drawIceCrystal(er.x + Math.cos(a) * er.r * 0.58, er.y + Math.sin(a) * er.r * 0.58,
            er.r * 0.28, a, 0.85);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  });
  // Boss 危险区渲染：预警(红叉/红线) → 爆发
  for (const hz of hazards) {
    setSeed(2000 + Math.floor(hz.x * 3 + hz.y));
    if (hz.kind === 'inklob') {
      if (!hz.done) {
        const charge = Math.max(0, Math.min(1, 1 - hz.delay / hz.maxDelay));
        const col = hz.unparryable ? DARK : RED, accent = hz.unparryable ? WARN_YELLOW : HOSTILE_INK;
        ctx.globalAlpha = 0.06 + charge * 0.08; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.65 + charge * 0.3;
        jcircle(hz.x, hz.y, hz.r, col, 1.8 + charge);
        jcircle(hz.x, hz.y, hz.r * (0.25 + charge * 0.75), accent, 1.5);
        jline(hz.x - 6, hz.y, hz.x + 6, hz.y, col, 1.5);
        jline(hz.x, hz.y - 6, hz.x, hz.y + 6, accent, 1.5);
        if (hz.unparryable) drawUnparryableMark(hz.x, hz.y, 8);
      } else {
        const fade = Math.max(0, Math.min(1, hz.t / hz.poolDuration));
        ctx.globalAlpha = 0.05 + fade * 0.08; ctx.fillStyle = HOSTILE_INK;
        ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.25 + fade * 0.45;
        jcircle(hz.x, hz.y, hz.r, HOSTILE_INK, 2);
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          jline(hz.x + Math.cos(a) * hz.r * 0.55, hz.y + Math.sin(a) * hz.r * 0.55,
            hz.x + Math.cos(a) * hz.r * 0.9, hz.y + Math.sin(a) * hz.r * 0.9, HOSTILE_INK, 1.2);
        }
      }
      ctx.globalAlpha = 1;
    } else if (hz.kind === 'meteor') {
      if (!hz.done) {
        ctx.globalAlpha = 0.45 + 0.35 * Math.sin(hz.delay * 25);
        jline(hz.x - 10, hz.y - 10, hz.x + 10, hz.y + 10, RED, 2.5);
        jline(hz.x + 10, hz.y - 10, hz.x - 10, hz.y + 10, RED, 2.5);
        jcircle(hz.x, hz.y, hz.r * 0.62, RED, 1.2);
      } else {
        ctx.globalAlpha = hz.t / 0.35;
        jcircle(hz.x, hz.y, hz.r * (1.25 - hz.t), RED, 2.5);
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          jline(hz.x, hz.y, hz.x + Math.cos(a) * hz.r * 0.9, hz.y + Math.sin(a) * hz.r * 0.9, RED, 1.5);
        }
      }
      ctx.globalAlpha = 1;
    } else {
      const a0 = hz.ang - hz.arc / 2, a1 = hz.ang + hz.arc / 2;
      if (!hz.done) {
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(hz.delay * 22);
        jline(hz.x, hz.y, hz.x + Math.cos(a0) * hz.range, hz.y + Math.sin(a0) * hz.range, RED, 2);
        jline(hz.x, hz.y, hz.x + Math.cos(a1) * hz.range, hz.y + Math.sin(a1) * hz.range, RED, 2);
        jline(hz.x, hz.y, hz.x + Math.cos(hz.ang) * hz.range, hz.y + Math.sin(hz.ang) * hz.range, RED, 1.2);
      } else {
        ctx.globalAlpha = hz.t / 0.6 * 0.9;
        for (let i = 0; i <= 8; i++) {
          const a = a0 + (a1 - a0) * i / 8;
          const rr = hz.range * (0.55 + srand() * 0.45);
          jline(hz.x + Math.cos(a) * 20, hz.y + Math.sin(a) * 20, hz.x + Math.cos(a) * rr, hz.y + Math.sin(a) * rr, RED, 2);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  for (const dr of drops) {
    const bobY = dr.y + Math.sin(dr.bob) * 3;
    setSeed(7000 + Math.floor(dr.x));
    if (dr.kind === 'material' && dr.material === 'characterToken') drawCharacterTokenDrop(dr, bobY);
    else if (dr.kind === 'material' && dr.bossSet) drawBossMaterialDrop(dr, bobY);
    else {
      jrect(dr.x - 8, bobY - 8, 16, 16, PICKUP, 2);
      jline(dr.x - 4, bobY, dr.x + 4, bobY, PICKUP, 2);
    }
  }
  // 被擦掉的小怪：纸色粗笔擦除 + 少量纸屑，活怪随后绘制避免被遮住
  for (const er of erases) {
    setSeed(er.seed + 12000); ctx.globalAlpha = Math.min(1, er.t / 0.18);
    const pc = STAGE_PAPER[(curStage || 1) - 1];
    jline(er.x - er.r, er.y - er.r * 0.5, er.x + er.r, er.y + er.r * 0.35, pc, 7);
    jline(er.x - er.r * 0.8, er.y + er.r * 0.55, er.x + er.r * 0.7, er.y - er.r * 0.45, pc, 5);
    for (let i = 0; i < 3; i++) jline(er.x + (srand() - 0.5) * er.r * 2, er.y + (srand() - 0.5) * er.r * 2,
      er.x + (srand() - 0.5) * er.r * 3, er.y + er.r + srand() * 6, GRAY, 1);
    ctx.globalAlpha = 1;
  }
  // 攻击电弧保留原始粗实线、宽度、透明度与消退节奏。
  drawPlayerAttackEffects(() => {
  for (const l of lightnings) {
    if (l.delay > 0) continue;
    const p = l.prog === undefined ? 1 : l.prog;
    const hx = l.x1 + (l.x2 - l.x1) * p, hy = l.y1 + (l.y2 - l.y1) * p;
    const lc = l.col || (l.c && l.c.col) || ARC;
    ctx.globalAlpha = Math.min(1, l.t / 0.12);
    setSeed(9500);
    if (l.paperLaser) {
      jline(l.x1, l.y1, hx, hy, lc, 5.5);
      jline(l.x1, l.y1, hx, hy, PAPER, 2.2);
      jline(l.x1, l.y1, hx, hy, lc, 1);
      jcircle(l.x2, l.y2, 7, lc, 1.8);
      jcircle(l.x2, l.y2, 3, ALLY, 1.2);
    } else {
      jline(l.x1, l.y1, hx, hy, lc, 3);
      jline(l.x1, l.y1, hx, hy, lc, 1);
    }
    if (p < 1) {
      jcircle(hx, hy, 5.5, lc, 2);
      jcircle(hx, hy, 2.5, lc, 2.5);
    }
    ctx.globalAlpha = 1;
  }
  });
  for (const e of enemies) {
    if (e.x < camX - 70 || e.x > camX + VIEW_W + 70 || e.y < camY - 70 || e.y > camY + VIEW_H + 70) continue;
    drawEnemy(e);
    drawCycloneWax(e);
  }
  /* 常驻关系线保持低对比；供墨时只强化移动色点及其短尾迹。 */
  for (const m of minions) {
    if (!m.characterPaper) continue;
    const col = (m.c && m.c.col) || ALLY;
    if ((m.paperLvl || 1) >= 2) {
      const proxy = (m.paperProxyT || 0) > 0;
      ctx.globalAlpha = proxy ? 0.1 : 0.09;
      jline(player.x, player.y - 5, m.x, m.y, col, 0.8);
      if (proxy) {
        const k = 1 - Math.min(1, m.paperProxyT / 0.45);
        const dx = m.x - player.x, dy = m.y - player.y + 5, dist = Math.hypot(dx, dy) || 1;
        const tail = Math.max(0, k - Math.min(28, dist) / dist);
        const hx = player.x + dx * k, hy = player.y - 5 + dy * k;
        ctx.globalAlpha = 0.58;
        jline(player.x + dx * tail, player.y - 5 + dy * tail, hx, hy, col, 1.5);
        jcircle(hx, hy, 2.6, col, 1.4);
      }
    }
    if (m.paperLinkLead && m.paperLink) {
      setSeed(9600 + Math.floor(m.walk * 10)); ctx.globalAlpha = 0.15;
      jline(m.x, m.y, m.paperLink.x, m.paperLink.y, col, 1);
      jcircle(m.paperLink.x, m.paperLink.y, 2.2, col, 1);
    }
    if (m.paperSyncLead) {
      const group = minions.filter(p => p.characterPaper && p.paperSyncGroup === m.paperSyncGroup);
      if (group.length === 3) {
        ctx.globalAlpha = 0.1;
        jline(group[0].x, group[0].y, group[1].x, group[1].y, col, 0.8);
        jline(group[1].x, group[1].y, group[2].x, group[2].y, col, 0.8);
        jline(group[2].x, group[2].y, group[0].x, group[0].y, col, 0.8);
      }
    }
  }
  ctx.globalAlpha = 1;
  for (const m of minions) {
    setSeed(m.walk * 1000 | 0);
    if (m.characterPaper) {
      /* 纸偶始终小型：一级毛虫，之后每级增加一对翅膀；同调不改体型。 */
      const scale = 1.08, flap = 0.62 + 0.38 * Math.abs(Math.sin(m.walk * 1.35));
      const col = (m.c && m.c.col) || ALLY, bodyCol = ALLY;
      const alpha = 1, wingCount = m.paperWings || 0;
      ctx.save(); ctx.translate(m.x, m.y + Math.sin(m.walk * 0.55) * 1.5); ctx.scale(scale * (m.paperFacing || 1), scale);
      if (wingCount === 0) {
        /* 毛虫用连续体节和两根触角辨认，尺寸与后续纸蝶相近。 */
        for (let i = 0; i < 5; i++) {
          const x = (i - 2) * 4.2, y = Math.sin(m.walk * 0.8 + i * 0.8) * 1.5;
          ctx.globalAlpha = 0.34; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, i === 4 ? 3.6 : 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1; jcircle(x, y, i === 4 ? 3.6 : 3.2, col, 1.4);
        }
        jline(10, -2, 13, -7, col, 1); jline(8, -3, 8, -8, col, 1);
        jcircle(13, -7, 0.9, col, 1); jcircle(8, -8, 0.9, col, 1);
      } else {
        const pairs = Math.max(1, wingCount / 2);
        const shapes = [
          { span: 16 * flap, tipY: -14, backY: -2, rootY: 1 },
          { span: 12 * flap, tipY: 5, backY: 13, rootY: 4 },
          { span: 13 * flap, tipY: -4, backY: 5, rootY: 3 }
        ];
        const order = pairs === 1 ? [0] : (pairs === 2 ? [0, 1] : [0, 2, 1]);
        for (const side of [-1, 1]) for (const index of order) {
          const w = shapes[index], rootX = side * 2, tipX = side * w.span;
          ctx.globalAlpha = 0.34 * alpha; ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(rootX, w.rootY); ctx.quadraticCurveTo(tipX, w.tipY - 4, side * (w.span + 3), w.tipY);
          ctx.quadraticCurveTo(side * (w.span + 1), w.backY + 5, rootX, w.rootY + 4); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = alpha;
          jline(rootX, w.rootY, tipX, w.tipY, col, 1.6);
          jline(tipX, w.tipY, side * (w.span + 3), w.tipY + 3, col, 1.6);
          jline(side * (w.span + 3), w.tipY + 3, side * (w.span - 1), w.backY, col, 1.6);
          jline(side * (w.span - 1), w.backY, rootX, w.rootY + 4, col, 1.6);
          jline(side * 5, w.rootY, side * (w.span - 2), w.tipY + 5, col, 0.8);
        }
        ctx.globalAlpha = alpha;
        jline(0, -5, 0, 9, bodyCol, 2.6); jcircle(0, -7, 2.5, bodyCol, 1.8);
        jline(-1, -9, -5, -14, bodyCol, 1.1); jline(1, -9, 5, -14, bodyCol, 1.1);
        jcircle(-5, -14, 1, bodyCol, 1); jcircle(5, -14, 1, bodyCol, 1);
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.78; ctx.fillStyle = col; ctx.font = 'bold 9px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText('Lv.' + (m.paperLvl || 1), m.x, m.y - 23);
      ctx.restore();
      if ((m.paperProxyT || 0) > 0 && m.paperProxySkill) {
        const icons = window.SkillIconRuntime;
        if (icons) icons.draw(m.paperProxySkill, 'active', m.x - 9, m.y - 49, 18, { showLevel: false });
        else {
          ctx.save(); ctx.globalAlpha = Math.min(1, m.paperProxyT * 4); ctx.fillStyle = col;
          ctx.font = 'bold 10px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('代', m.x, m.y - 35); ctx.restore();
        }
      }
    } else {
      drawStick(m.x, m.y, m.king ? 32 : 18, m.walk, ALLY);
      if (m.king) {
        jline(m.x - 9, m.y - 25, m.x - 6, m.y - 34, ALLY, 2.5);
        jline(m.x - 6, m.y - 34, m.x, m.y - 27, ALLY, 2.5);
        jline(m.x, m.y - 27, m.x + 6, m.y - 34, ALLY, 2.5);
        jline(m.x + 6, m.y - 34, m.x + 9, m.y - 25, ALLY, 2.5);
      } else if (m.ranged) jcircle(m.x + 9, m.y - 3, 4, ALLY, 1.5);
    }
  }
  for (const tt of totems) {
    setSeed(7000 + Math.floor(tt.x));
    jcircle(tt.x, tt.y - 10, 7, ALLY, 2.5);
    jline(tt.x, tt.y - 4, tt.x, tt.y + 8, DARK, 2.5);
    scribbleFill(tt.x - 5, tt.y - 13, 10, 6, ALLY);
  }
  drawPlayerAttackEffects(() => {
  // 毒墨云：涂鸦云团 + 雨线
  let cloudCoreLabeled = false;
  for (const cl of clouds) {
    setSeed(7300 + Math.floor(cl.x));
    const cc = cl.c.col || INK;
    if (cl.c.core) {
      drawCoreDamageZone(cl.x, cl.y, cl.r, cl.c, !cloudCoreLabeled);
      cloudCoreLabeled = true;
    }
    ctx.globalAlpha = Math.min(0.85, cl.t);
    jcircle(cl.x - cl.r * 0.4, cl.y - cl.r * 0.7, cl.r * 0.32, cc, 2);
    jcircle(cl.x + cl.r * 0.1, cl.y - cl.r * 0.85, cl.r * 0.4, cc, 2);
    jcircle(cl.x + cl.r * 0.5, cl.y - cl.r * 0.65, cl.r * 0.28, cc, 2);
    scribbleFill(cl.x - cl.r * 0.6, cl.y - cl.r * 0.95, cl.r * 1.2, cl.r * 0.5, cc);
    for (let i = 0; i < 4; i++) {
      const rx = cl.x - cl.r * 0.5 + i * cl.r * 0.33 + (srand() - 0.5) * 6;
      jline(rx, cl.y - cl.r * 0.3, rx - 3, cl.y + cl.r * 0.35 + srand() * 8, cc, 1.3);
    }
    ctx.globalAlpha = 1;
  }
  // 持续领域保留真实范围；雷电只在触发瞬间显影，避免后期圆环与放射线堆成线网。
  let fieldCoreLabeled = false;
  const thunderFieldCount = fields.reduce((n, f) => n + (f.kind === 'thunder' ? 1 : 0), 0);
  for (const f of fields) {
    setSeed(7350 + Math.floor(f.x)); const fc = f.kind === 'ice' ? ATTR_COLOR.ice : (f.c.col || ARC);
    if (f.c.core) {
      drawCoreDamageZone(f.x, f.y, f.r, f.c, !fieldCoreLabeled);
      fieldCoreLabeled = true;
    }
    if (f.kind === 'thunder') {
      const flash = Math.max(0, Math.min(1, (f.t - 2.08) / 0.12));
      const density = thunderFieldCount > 16 ? 0.55 : (thunderFieldCount > 8 ? 0.78 : 1);
      ctx.globalAlpha = (0.17 * density + flash * 0.31) * Math.min(1, f.t * 2);
      jcircle(f.x, f.y, f.r, fc, 1.35 + flash * 0.65);
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.38;
        jcircle(f.x, f.y, f.r * 0.72, fc, 1);
      }
      const arcs = thunderFieldCount > 8 ? 2 : 3;
      ctx.globalAlpha = (0.16 * density + flash * 0.24) * Math.min(1, f.t * 2);
      for (let i = 0; i < arcs; i++) {
        const a = i / arcs * Math.PI * 2 + 0.35;
        jline(f.x + Math.cos(a) * f.r * 0.72, f.y + Math.sin(a) * f.r * 0.72,
          f.x + Math.cos(a + 0.16) * f.r * 0.9, f.y + Math.sin(a + 0.16) * f.r * 0.9, fc, 1.1);
      }
    } else {
      ctx.globalAlpha = Math.min(0.58, f.t * 0.5);
      jcircle(f.x, f.y, f.r, fc, f.kind === 'ice' ? 2.8 : 2.2);
      jcircle(f.x, f.y, f.r * 0.72, fc, 1.1);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        jline(f.x + Math.cos(a) * f.r * 0.25, f.y + Math.sin(a) * f.r * 0.25,
          f.x + Math.cos(a + 0.35) * f.r * 0.9, f.y + Math.sin(a + 0.35) * f.r * 0.9, fc, 1.1);
        if (f.kind === 'ice') drawIceCrystal(f.x + Math.cos(a) * f.r * 0.68, f.y + Math.sin(a) * f.r * 0.68,
          Math.min(22, f.r * 0.16), a + boilT * 0.02, 0.95);
      }
      if (f.kind === 'ice') drawIceCrystal(f.x, f.y, Math.min(48, f.r * 0.38), boilT * 0.015, 0.85);
    }
    ctx.globalAlpha = 1;
  }
  // 连笔保持短促显影；涂改带的填充一次合成，重叠不再反复叠白。
  const traceTapePath = bl => {
    const cs = Math.cos(bl.ang), sn = Math.sin(bl.ang), nx = -sn, ny = cs;
    const point = (u, v) => ({ x: bl.x + cs * u + nx * v, y: bl.y + sn * u + ny * v });
    const lift = bl.torn ? (1 - bl.tearT / 0.28) * 13 : 0;
    const p1 = point(-bl.length / 2, -bl.width / 2), p2 = point(bl.length / 2, -bl.width / 2 - lift);
    const p3 = point(bl.length / 2 - 7, bl.width / 2 - lift), p4 = point(-bl.length / 2, bl.width / 2);
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath();
  };
  ctx.save(); ctx.fillStyle = '#fffdf5'; ctx.globalAlpha = 0.14; ctx.beginPath();
  for (const bl of blades) if (bl.kind === 'tape') traceTapePath(bl);
  ctx.fill(); ctx.restore();
  for (const bl of blades) {
    if (bl.kind === 'scribble') {
      if (bl.delay > 0) continue;
      setSeed(7600 + Math.floor(bl.x * 0.13 + bl.y * 0.17 + bl.angle * 20));
      const fade = Math.min(0.9, bl.t / bl.maxT * 1.45);
      const progress = Math.min(1, Math.max(0.08, (bl.maxT - bl.t) / 0.11));
      const visible = Math.max(2, Math.min(bl.points.length, Math.ceil(bl.points.length * progress)));
      const color = bl.c.col || INK;
      for (let i = 1; i < visible; i++) {
        const a = bl.points[i - 1], b = bl.points[i];
        ctx.globalAlpha = fade * 0.09;
        jline(a.x, a.y, b.x, b.y, color, bl.width * 0.72);
        ctx.globalAlpha = fade * 0.76;
        jline(a.x, a.y, b.x, b.y, color, Math.max(2.4, bl.width * 0.3));
        if (i % 3 === 0) {
          ctx.globalAlpha = fade * 0.18;
          jline(a.x + 2, a.y - 1, b.x + 1, b.y - 2, color, 1);
        }
      }
      const tip = bl.points[visible - 1];
      ctx.globalAlpha = fade;
      jcircle(tip.x, tip.y, 2.2, color, 1.3);
    } else {
      setSeed(7700 + Math.floor(bl.x * 0.2 + bl.y * 0.2));
      const cs = Math.cos(bl.ang), sn = Math.sin(bl.ang), nx = -sn, ny = cs;
      const point = (u, v) => ({ x: bl.x + cs * u + nx * v, y: bl.y + sn * u + ny * v });
      const lift = bl.torn ? (1 - bl.tearT / 0.28) * 13 : 0;
      const p1 = point(-bl.length / 2, -bl.width / 2), p2 = point(bl.length / 2, -bl.width / 2 - lift);
      const p3 = point(bl.length / 2 - 7, bl.width / 2 - lift), p4 = point(-bl.length / 2, bl.width / 2);
      if (bl.torn && bl.tearT > 0.16) {
        ctx.globalAlpha = (bl.tearT - 0.16) / 0.12 * 0.32;
        ctx.fillStyle = '#fffdf5'; ctx.beginPath(); traceTapePath(bl); ctx.fill();
      }
      const bc0 = bl.c.col || INK;
      ctx.globalAlpha = Math.min(bl.torn ? 0.48 : 0.64, bl.t * 1.2);
      jline(p1.x, p1.y, p2.x, p2.y, bc0, 1.45); jline(p4.x, p4.y, p3.x, p3.y, bc0, 1.45);
      jline(p1.x, p1.y, p4.x, p4.y, bc0, 1.1);
      const c1 = point(-bl.length * 0.42, 0), c2 = point(bl.length * 0.38, -lift);
      ctx.globalAlpha *= bl.torn ? 0.45 : 0.72;
      jline(c1.x, c1.y, c2.x, c2.y, bc0, bl.torn ? 1.1 : 1.3);
      ctx.globalAlpha = Math.min(bl.torn ? 0.42 : 0.58, bl.t * 1.2);
      for (let k = 0; k < 3; k++) {
        const v = -bl.width / 2 + k * bl.width / 2 - lift;
        const a = point(bl.length / 2 - (k % 2 ? 7 : 0), v), b = point(bl.length / 2 + 7, v + bl.width / 8);
        jline(a.x, a.y, b.x, b.y, bc0, 1.15);
      }
    }
    ctx.globalAlpha = 1;
  }
  // 橡皮筋烙印：目标身上的拉伸橡皮筋圈
  for (const br of brands) {
    setSeed(7900 + br.tgt.id);
    ctx.globalAlpha = Math.min(1, br.t);
    jcircle(br.tgt.x, br.tgt.y, br.tgt.r + 5 + Math.sin(br.t * 10) * 2, br.c.col || PURPLE, 2.5);
    ctx.globalAlpha = 1;
  }
  // 冰可乐新星：扩散泡泡圈 + 六向冰晶；其它新星保持原有笔迹。
  for (const nv of novas) {
    const k = 1 - nv.t / 0.35;
    if (nv.c && nv.c.core) drawCoreDamageZone(nv.x, nv.y, nv.max, nv.c);
    if (nv.outerDamage) drawOuterSurgeDamageZone(nv.x, nv.y, nv.max, Math.max(0, nv.t / BATTLE.surge.visual));
    setSeed(7950);
    ctx.globalAlpha = 1 - k;
    const radius = nv.preciseDive ? 24 + (nv.max - 24) * k : nv.max * (0.3 + 0.7 * k);
    jcircle(nv.x, nv.y, radius, nv.col || ARC, nv.preciseDive ? 4 : 3);
    jcircle(nv.x, nv.y, nv.preciseDive ? Math.max(0, radius - 9) : nv.max * (0.2 + 0.6 * k), nv.col || INK, 1.5);
    if (nv.c && SKILL_ATTR[nv.c.hadesSkill || 'cola'] === 'ice') {
      drawIceCrystal(nv.x, nv.y, Math.max(16, radius * 0.45), k * 0.8, 0.95);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + k * 0.35;
        drawIceCrystal(nv.x + Math.cos(a) * radius * 0.78, nv.y + Math.sin(a) * radius * 0.78,
          Math.max(7, Math.min(18, nv.max * 0.12)), a, 0.9);
      }
    }
    ctx.globalAlpha = 1;
  }
  // 不可弹反攻击击碎吸墨圆环：蓝色手绘线段径向飞散并淡出
  for (const s of absorbShatters) {
    const a = s.a + s.t * 4, c = Math.cos(a), sn = Math.sin(a), half = s.len * 0.5;
    ctx.globalAlpha = Math.max(0, s.t / s.maxT);
    jline(s.x - c * half, s.y - sn * half, s.x + c * half, s.y + sn * half, inkFriendlyColor, 2.8);
    jline(s.x - c * half - sn * 2, s.y - sn * half + c * 2, s.x + c * half - sn * 2, s.y + sn * half + c * 2, inkFriendlyColor, 1.1);
  }
  ctx.globalAlpha = 1;
  for (const b of bullets) {
    ctx.save();
    ctx.translate(b.x, b.y); ctx.scale(b.size || 1, b.size || 1); ctx.translate(-b.x, -b.y);
    setSeed(6000 + (b.kind === 'ink' ? 7 : 0));
    const a = Math.atan2(b.vy, b.vx);
    const bc = b.col || INK;   // 属性色：物理灰/火橙/冰浅蓝/雷蓝紫
    if (b.kind === 'torn') {
      const c1 = Math.cos(a), s1 = Math.sin(a), sz = b.big ? 1.6 : 1;
      jline(b.x + c1 * 8 * sz, b.y + s1 * 8 * sz, b.x - c1 * 5 * sz - s1 * 6 * sz, b.y - s1 * 5 * sz + c1 * 6 * sz, bc, b.big ? 2.8 : 1.8);
      jline(b.x + c1 * 8 * sz, b.y + s1 * 8 * sz, b.x - c1 * 5 * sz + s1 * 6 * sz, b.y - s1 * 5 * sz - c1 * 6 * sz, bc, b.big ? 2.8 : 1.8);
    } else if (b.kind === 'chain') {
      jrect(b.x - 3, b.y - 5, 6, 10, bc, 1.8);
    } else if (b.kind === 'ink') {
      jcircle(b.x, b.y, 4, bc, 2);
    } else if (b.kind === 'boom') {   // 回旋的橡皮擦：小方块 + 包装带
      const c1 = Math.cos(a), s1 = Math.sin(a);
      jline(b.x - c1 * 6 - s1 * 4, b.y - s1 * 6 + c1 * 4, b.x + c1 * 6 - s1 * 4, b.y + s1 * 6 + c1 * 4, bc, 2.5);
      jline(b.x + c1 * 6 - s1 * 4, b.y + s1 * 6 + c1 * 4, b.x + c1 * 6 + s1 * 4, b.y + s1 * 6 - c1 * 4, bc, 2.5);
      jline(b.x + c1 * 6 + s1 * 4, b.y + s1 * 6 - c1 * 4, b.x - c1 * 6 + s1 * 4, b.y - s1 * 6 - c1 * 4, bc, 2.5);
      jline(b.x - c1 * 6 + s1 * 4, b.y - s1 * 6 - c1 * 4, b.x - c1 * 6 - s1 * 4, b.y - s1 * 6 + c1 * 4, bc, 2.5);
      jline(b.x - s1 * 4, b.y + c1 * 4, b.x + s1 * 4, b.y - c1 * 4, bc, 1.2);
    } else if (b.kind === 'ice') {   // 冰锥：带手抖轮廓的梭形笔迹
      drawIceSpindle(b.x, b.y, a, bc);
    } else if (b.kind === 'pin') {   // 大头钉：圆头 + 针尖
      jcircle(b.x - Math.cos(a) * 4, b.y - Math.sin(a) * 4, 2.8, bc, 2);
      jline(b.x - Math.cos(a) * 3, b.y - Math.sin(a) * 3, b.x + Math.cos(a) * 7, b.y + Math.sin(a) * 7, bc, 1.8);
    } else {
      jline(b.x, b.y, b.x - Math.cos(a) * 10, b.y - Math.sin(a) * 10, bc, 3);
    }
    if (b.kind === 'ink' || b.kind === 'boom') drawIceCrystal(b.x, b.y, b.kind === 'boom' ? 12 : 8, a, 0.78);
    ctx.restore();
  }
  });
  for (const eb of ebullets) {  // 敌方墨弹：普通红笔点；尾棘使用有飞行方向的笔尖
    setSeed(6500 + Math.floor(eb.x + eb.y));
    if (eb.kind === 'pencil' || eb.kind === 'fork') {
      const a = Math.atan2(eb.vy, eb.vx), ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
      const length = eb.kind === 'pencil' ? 12 : 8;
      jline(eb.x - ca * length, eb.y - sa * length, eb.x + ca * 7, eb.y + sa * 7, RED, eb.kind === 'pencil' ? 3.4 : 3);
      jline(eb.x + ca * 7, eb.y + sa * 7, eb.x + ca * 12, eb.y + sa * 12, DARK, 2.2);
      if (eb.kind === 'fork') {
        jline(eb.x + ca * 2, eb.y + sa * 2, eb.x + ca * 9 + nx * 5, eb.y + sa * 9 + ny * 5, RED, 2.4);
        jline(eb.x + ca * 2, eb.y + sa * 2, eb.x + ca * 9 - nx * 5, eb.y + sa * 9 - ny * 5, RED, 2.4);
      } else {
        jline(eb.x - ca * 15, eb.y - sa * 15, eb.x - ca * 8, eb.y - sa * 8, ENEMY_AIM, 1.6);
      }
    } else if (eb.kind === 'inkorb') {
      const r = eb.orbRadius || 9, a = Math.atan2(eb.vy, eb.vx), ca = Math.cos(a), sa = Math.sin(a);
      // 环形敌弹以红色为主体：粗红外框、淡红填色与红色尾迹共用原判定半径。
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.34 - i * 0.055;
        jcircle(eb.x - ca * (r + i * 7), eb.y - sa * (r + i * 7), Math.max(1.5, r * 0.42 - i * 0.5), RED, 1.8);
      }
      ctx.globalAlpha = 0.38; ctx.fillStyle = RED;
      ctx.beginPath(); ctx.arc(eb.x, eb.y, r - 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; jcircle(eb.x, eb.y, r, RED, 3.2);
      ctx.globalAlpha = 0.9; jcircle(eb.x, eb.y, r - 3.5, RED, 1.8);
      ctx.globalAlpha = 1; jcircle(eb.x, eb.y, 1.8, DARK, 1.2);
    } else if (eb.kind === 'inkdrop') {
      const p = Math.max(0, Math.min(1, 1 - eb.life / eb.maxLife));
      const drawY = eb.y - Math.sin(p * Math.PI) * 42, r = 9;
      // 不可弹反喷墨从起飞到落地都使用黑黄警示，不再依赖落地圈才说明危险类型。
      for (let i = 1; i <= 3; i++) {
        const tp = Math.max(0, p - i * 0.07), tx = eb.sx + (eb.tx - eb.sx) * tp;
        const ty = eb.sy + (eb.ty - eb.sy) * tp - Math.sin(tp * Math.PI) * 42;
        ctx.globalAlpha = 0.58 - i * 0.1; ctx.fillStyle = DARK;
        ctx.beginPath(); ctx.arc(tx, ty, 4.5 - i * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = WARN_YELLOW;
        ctx.beginPath(); ctx.arc(tx, ty, 2.5 - i * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.96; ctx.fillStyle = WARN_YELLOW;
      ctx.beginPath(); ctx.arc(eb.x, drawY, r, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(eb.x, drawY, r - 1, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = 0.96;
      for (let i = -1; i <= 1; i++) jline(eb.x - 12, drawY + i * 7 + 8, eb.x + 12, drawY + i * 7 - 8, DARK, 3.4);
      ctx.restore(); ctx.globalAlpha = 1;
      jcircle(eb.x, drawY, r, DARK, 3.2);
      jcircle(eb.x, drawY, r - 3.5, WARN_YELLOW, 1.2);
    } else if (eb.kind === 'quill') {
      const a = Math.atan2(eb.vy, eb.vx), ca = Math.cos(a), sa = Math.sin(a);
      const nx = -sa, ny = ca;
      jline(eb.x - ca * 10, eb.y - sa * 10, eb.x + ca * 11, eb.y + sa * 11, RED, 3.4);
      jline(eb.x + ca * 11, eb.y + sa * 11, eb.x + ca * 5 + nx * 4, eb.y + sa * 5 + ny * 4, RED, 2.6);
      jline(eb.x + ca * 11, eb.y + sa * 11, eb.x + ca * 5 - nx * 4, eb.y + sa * 5 - ny * 4, RED, 2.6);
      for (const side of [-1, 1]) {
        jline(eb.x - ca * 6 + nx * side * 4, eb.y - sa * 6 + ny * side * 4,
          eb.x - ca * 1, eb.y - sa * 1, RED, 2.3);
      }
    } else if (eb.kind === 'tape') {
      const a = Math.atan2(eb.vy, eb.vx), ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
      for (const side of [-1, 1]) {
        jline(eb.x - ca * 12 + nx * side * 5, eb.y - sa * 12 + ny * side * 5,
          eb.x + ca * 12 + nx * side * 5, eb.y + sa * 12 + ny * side * 5, RED, 2.8);
      }
      jline(eb.x - ca * 12, eb.y - sa * 12, eb.x + ca * 12, eb.y + sa * 12, ENEMY_AIM, 3);
      jline(eb.x + ca * 12 - nx * 5, eb.y + sa * 12 - ny * 5,
        eb.x + ca * 12 + nx * 5, eb.y + sa * 12 + ny * 5, RED, 2.8);
    } else if (eb.kind === 'heavy') {
      const a = Math.atan2(eb.vy, eb.vx), ca = Math.cos(a), sa = Math.sin(a);
      jline(eb.x - ca * 12, eb.y - sa * 12, eb.x + ca * 9, eb.y + sa * 9, WARN_YELLOW, 7);
      jline(eb.x - ca * 12, eb.y - sa * 12, eb.x + ca * 9, eb.y + sa * 9, DARK, 4);
      drawUnparryableMark(eb.x, eb.y, 4);
    } else {
      ctx.globalAlpha = 0.32; ctx.fillStyle = RED;
      ctx.beginPath(); ctx.arc(eb.x, eb.y, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      jcircle(eb.x, eb.y, 5.4, RED, 2.8);
      jcircle(eb.x, eb.y, 2.1, DARK, 1.2);
    }
  }
  // 扩展攻击与命中爆点先于角色本体绘制；常驻自身效果仍在角色绘制层中。
  if (window.__drawWorldExtras) drawPlayerAttackEffects(window.__drawWorldExtras);
  drawPlayerAttackEffects(() => {
  for (const s of sparks) {
    const k = 1 - s.t / (s.maxT || 0.18), sc = s.color || DARK;
    ctx.globalAlpha = Math.max(0, 1 - k);
    setSeed(4000 + Math.floor(s.x * 3) + (s.seed || 0));
    if (s.kind === 'wax') {
      const r = s.r || 16;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.25, d = r * (0.55 + k * 0.95), size = 3 + k * 3;
        jrect(s.x + Math.cos(a) * d - size * 0.5, s.y + Math.sin(a) * d - size * 0.5, size, size, sc, 1.5);
      }
      for (let i = 0; i < 4; i++) {
        const start = i / 4 * Math.PI * 2 + 0.15;
        for (let j = 1; j < 5; j++) {
          const a0 = start + (j - 1) / 5 * 0.72, a1 = start + j / 5 * 0.72, rr = r * (0.88 + k * 0.18);
          jline(s.x + Math.cos(a0) * rr, s.y + Math.sin(a0) * rr, s.x + Math.cos(a1) * rr, s.y + Math.sin(a1) * rr, sc, 2.8);
        }
      }
      ctx.globalAlpha = 1;
      continue;
    }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3;
      const r0 = 3 + k * 4, r1 = 6 + k * 12;
      jline(s.x + Math.cos(a) * r0, s.y + Math.sin(a) * r0,
            s.x + Math.cos(a) * r1, s.y + Math.sin(a) * r1, sc, 1.6);
    }
    jcircle(s.x, s.y, 2 + k * 3, sc, 1.2);
    ctx.globalAlpha = 1;
  }
  });
  drawPlayerAttackEffects(() => {
  setSeed(1);
  const candle = getActive('candle');
  if (candle && !player.diving) {   // 蜡烛头：灼烧光环 + 头顶火苗
    const cc = skillCalc(candle), rad = BATTLE.skills.closeRadius * cc.rad;
    if (cc.core) drawCoreDamageZone(player.x, player.y, rad, cc);
    setSeed(8900);
    ctx.globalAlpha = 0.25;
    jcircle(player.x, player.y, rad, cc.col, 1.2);
    ctx.globalAlpha = 1;
    const fx = player.x, fy = player.y - 34;
    setSeed(8910);
    jline(fx - 3, fy + 8, fx - 3, fy + 2, INK, 2);   // 蜡烛梗
    jline(fx + 3, fy + 8, fx + 3, fy + 2, INK, 2);
    jline(fx - 3, fy + 8, fx + 3, fy + 8, INK, 2);
    const fl = Math.sin(boilT * 2.3) * 1.5;
    jline(fx - 3, fy + 1, fx + fl, fy - 7, cc.col, 2);  // 火苗
    jline(fx + 3, fy + 1, fx + fl, fy - 7, cc.col, 2);
  }
  if (player.absorbT > 0) {
    const ak = 1 - player.absorbT / player.absorbDuration;
    setSeed(8915); ctx.globalAlpha = 0.45 + player.absorbT;
    jcircle(player.x, player.y, player.absorbRadius * (1 - ak * 0.35), inkFriendlyColor, 2.5);
    jcircle(player.x, player.y, player.absorbRadius * (0.72 - ak * 0.2), inkFriendlyColor, 1.2);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + ak * 2;
      jline(player.x + Math.cos(a) * 43, player.y + Math.sin(a) * 43,
        player.x + Math.cos(a) * 27, player.y + Math.sin(a) * 27, inkFriendlyColor, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  if (player.surgeCharging) {
    const cr = inkSurgeChargeRatio(), radius = inkSurgeChargeRadius();
    const col = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
    if (hasAffix('surge', 'outerdamage')) drawOuterSurgeDamageZone(player.x, player.y, radius);
    setSeed(8918); ctx.globalAlpha = 0.35 + cr * 0.35;
    jcircle(player.x, player.y, radius, col, 2 + cr * 1.5);
    jcircle(player.x, player.y, 20 + cr * 9, col, 1.5);
    ctx.globalAlpha = 0.9; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT;
    ctx.fillText(cr >= 1 ? '蓄力 100% · 松开' : '蓄力 ' + Math.round(cr * 100) + '%', player.x, player.y - radius - 10);
    ctx.globalAlpha = 1;
  }
  });
  const goldenGuard = hitStopT > 0 || player.goldT > 0, guardGold = '#d8a64b';
  // 所有真实无敌状态共用选词后的黄圈；角色本体仍保留潜墨形态与受击红闪。
  const invulnGuard = goldenGuard || player.diving || player.hurtT > 0 || (player.colorDiveInvulnT || 0) > 0 || (player.colorSurgeInvulnT || 0) > 0;
  if (goldenGuard || player.hurtT <= 0 || Math.floor(player.hurtT * 20) % 2 === 0) {
    if (player.diving) {
      const col = player.actives.length ? trailColorOf(player.actives[0].id) : INK;
      setSeed(8920);
      if (typeof CreatureGameRuntime !== 'undefined') CreatureGameRuntime.drawDivingPlayer(ctx, player, col);
      else {
        ctx.save(); ctx.translate(player.x, player.y + 9); ctx.scale(1.28, 0.36); ctx.globalAlpha = 0.58;
        drawStick(0, 0, 30, player.walk, col); ctx.restore();
        ctx.globalAlpha = 0.8;
        jcircle(player.x, player.y + 8, 19 + Math.sin(player.walk) * 2, col, 1.8);
        jline(player.x - 25, player.y + 14, player.x - 10, player.y + 14, col, 1.4);
        jline(player.x + 10, player.y + 14, player.x + 25, player.y + 14, col, 1.4);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.save();
      if (goldenGuard) { ctx.shadowColor = guardGold; ctx.shadowBlur = 10; }
      const playerColor = !goldenGuard && player.hurtT > 0 ? RED : INK;
      if (typeof CreatureGameRuntime !== 'undefined') CreatureGameRuntime.drawPlayer(ctx, player, playerColor);
      else drawStick(player.x, player.y, 30, player.walk, playerColor);
      ctx.restore();
    }
  }
  // 入潜后的真实时间精准窗口：圆环收缩完毕即判定结束，不再依赖世界慢放计时。
  if (player.diving && !player.preciseDiveUsed && (player.preciseDiveWindowT || 0) > 0) {
    const windowLength = typeof DiveCounterRuntime !== 'undefined' ? DiveCounterRuntime.windowLength() : 0.18;
    const progress = 1 - player.preciseDiveWindowT / windowLength;
    ctx.save(); ctx.globalAlpha = 0.55 + progress * 0.35; setSeed(8921);
    jcircle(player.x, player.y, 54 - progress * 26, inkFriendlyColor, 2.2);
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT;
    ctx.fillText('精准窗口', player.x, player.y - 59);
    ctx.restore();
  }
  if (invulnGuard) {
    ctx.save(); ctx.globalAlpha = 0.74 + Math.sin(boilT * 10) * 0.16;
    ctx.shadowColor = guardGold; ctx.shadowBlur = 9; setSeed(8922);
    jcircle(player.x, player.y - 3, 22, guardGold, 1.8);
    ctx.restore();
  }
  drawPlayerResources();
  ctx.textAlign = 'center';
  for (const f of floats) {
    const scale = f.weak || f.compact ? 1 : floatPopScale(f), flashing = !f.weak && !f.compact && floatIsFlashing(f);
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.t * 2) * (f.weak ? 0.58 : 1);
    ctx.fillStyle = flashing ? '#ffffff' : f.color;
    ctx.shadowColor = flashing ? (f.color || INK) : (f.compact ? PAPER : 'transparent');
    ctx.shadowBlur = flashing ? 5 : (f.compact ? 3 : 0);
    // 普通跳字放大到 2.3 倍并停留；持续伤害仍用低透小字，不放大、不闪白
    ctx.translate(f.x, f.y); ctx.scale(scale, scale);
    ctx.font = f.weak ? '10px ' + FONT : (f.compact ? 'bold 13px ' + FONT : ((f.crit ? '900 18px ' : 'bold 13px ') + FONT));
    ctx.fillText(f.txt, 0, 0);
    ctx.restore();
  }
  // 可拾取物独立保持清晰，不能越过 HUD。
  if (window.__drawPickupExtras) { ctx.save(); window.__drawPickupExtras(); ctx.restore(); }
  ctx.globalAlpha = 1;
  ctx.restore();

  // 纸面揉皱特效（Boss 出场/变身）
  if (crumpleT > 0) {
    setSeed(31337);
    ctx.globalAlpha = crumpleT / 0.7 * 0.55;
    for (let i = 0; i < 9; i++) {
      const y = i / 9 * H + (srand() - 0.5) * 30;
      jline(0, y, W * 0.5, y + (srand() - 0.5) * 130, GRAY, 1.5);
      jline(W * 0.5, y + (srand() - 0.5) * 130, W, y + (srand() - 0.5) * 60, GRAY, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  drawHUD();
  if (state === 'start') drawCards('穿越了！选择你的起手涂鸦');
  if (state === 'levelup') {
    const bossCard = cards.find(card => card.bossReward);
    drawCards(bossCard ? 'Boss 金页 · 第 ' + bossCard.bossStage + ' 页' : '升级！选一张涂鸦卡');
  }
  if (state === 'over') drawEnd(false);
  if (state === 'win') drawEnd(true);
  if (state === 'play' || state === 'levelup' || state === 'start') drawBuildButton();
}

function drawBuildButton() {
  setSeed(47);
  ctx.fillStyle = 'rgba(255,250,238,0.94)'; ctx.fillRect(buildRect.x, buildRect.y, buildRect.w, buildRect.h);
  jrect(buildRect.x, buildRect.y, buildRect.w, buildRect.h, INK, 1.8);
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.font = 'bold 13px ' + FONT;
  ctx.fillText('养成', buildRect.x + buildRect.w / 2, buildRect.y + buildRect.h / 2 + 5);
}
function drawHUD(options = {}) {
  setSeed(42);
  const boss = enemies.find(e => e.boss && !e.dead);
  const bossStatusExtra = boss && window.ElementalStatusFxRuntime ? ElementalStatusFxRuntime.bossHudExtra(boss, false) : 0;
  const skillTop = (boss && boss.huntBoss ? 88 : (boss ? 70 : 58)) + bossStatusExtra + (options.extraction ? (boss ? 118 : 76) : 0);
  const skillRow = window.SkillIconRuntime ? 24 : 15;
  const equipTop = skillTop + 12 + player.actives.length * skillRow + 6;
  const top = 8;
  // 搜打撤使用自己的顶部计时条，但保留原技能列表与墨技能按钮。
  if (!options.extraction) {
    ctx.fillStyle = 'rgba(255,250,238,0.88)';
    ctx.fillRect(7, 4, W - 14, 45);
    const t = Math.floor(gameTime);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    const wv = ((player.level - 1) % 10) + 1;
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = 'bold 20px ' + FONT;
    ctx.fillText(curStage + '-' + wv, W / 2, 22);
    ctx.font = '11px ' + FONT; ctx.fillStyle = '#686868';
    ctx.fillText(mm + ':' + ss, W / 2, 37);
    setSeed(45);
    jrect(14, top + 17, 150, 6, PICKUP, 1.5);
    const xr = Math.max(0, Math.min(1, player.xp / player.xpNext));
    if (xr > 0) { setSeed(46); ctx.save(); ctx.beginPath(); ctx.rect(15, top + 18, 148 * xr, 4); ctx.clip(); scribbleFill(15, top + 18, 148 * xr, 4, PICKUP); ctx.restore(); }
    ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = 'bold 12px ' + FONT;
    ctx.fillText('Lv.' + player.level, 16, top + 38);
    ctx.textAlign = 'right'; ctx.font = 'bold 13px ' + FONT;
    ctx.fillText('击杀 ' + kills, W - 16, top + 11);
  }
  if (killChain >= 5) {
    ctx.fillStyle = killChain >= 25 ? RED : INK; ctx.font = '900 14px ' + FONT;
    ctx.fillText(killChain + ' 连擦', W - 16, top + 30);
  }
  if (boss) {
    const bw = 230, bx = (W - bw) / 2, by = options.extraction ? 142 : 50;
    setSeed(88);
    jrect(bx, by, bw, 12, RED, 2);
    const br = Math.max(0, boss.hp / boss.maxhp);
    if (br > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(bx + 1, by + 1, (bw - 2) * br, 10); ctx.clip();
      setSeed(89); scribbleFill(bx + 1, by + 1, (bw - 2) * br, 10, RED);
      ctx.restore();
    }
    ctx.fillStyle = RED; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT;
    ctx.fillText(boss.name + (boss.phase === 2 ? '·暴走' : ''), W / 2, by - 4);
    const controlled = controlledBossRuntime(boss);
    if (controlled) controlled.drawHUD(boss, bx, by + bossStatusExtra, bw);
  }
  ctx.save();
  ctx.shadowColor = 'rgba(255,250,238,0.96)'; ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
  ctx.textAlign = 'left'; ctx.font = 'bold 11px ' + FONT;
  player.actives.forEach((a, i) => {
    const hasIcon = !!window.SkillIconRuntime;
    const nameTxt = SKILL_DEFS[a.id].name + (hasIcon ? '' : ' Lv' + a.lvl);
    const y = skillTop + 12 + i * skillRow;
    if (hasIcon) SkillIconRuntime.draw(a.id, 'active', 12, y - 15, 20, { level: a.lvl, state: a.supports.length + '/' + supportCap(i) });
    const nameX = hasIcon ? 38 : 16;
    ctx.fillStyle = INK; ctx.fillText(nameTxt, nameX, y);
    ctx.fillStyle = PURPLE;
    ctx.fillText('辅 ' + a.supports.length + '/' + supportCap(i), nameX + ctx.measureText(nameTxt).width + 8, y);
  });
  const equipCount = SLOTS.filter(s => player.equip[s]).length;
  ctx.fillStyle = equipCount ? INK : GRAY; ctx.font = 'bold 10px ' + FONT;
  ctx.fillText('装备 ' + equipCount + '/' + SLOTS.length, 16, equipTop + 12);
  ctx.restore();
  ctx.textAlign = 'center';
  const extractionChannel = options.extraction && window.ExtractionRuntime && (ExtractionRuntime.state.search || ExtractionRuntime.state.extract);
  toasts.forEach((ts, i) => {
    if (extractionChannel) return;
    ctx.globalAlpha = Math.min(1, ts.t);
    ctx.fillStyle = DARK; ctx.font = 'bold 13px ' + FONT;
    ctx.fillText(ts.txt, W / 2, H - 278 - i * 20);
    ctx.globalAlpha = 1;
  });
  setSeed(16800);
  if (player.characterId !== 'idle') {
    const colors = player.characterId === 'colors';
    const paletteCount = colors && window.CharacterRuntime ? Object.keys(CharacterRuntime.state.colorPalette).length : 0;
    const absorbReady = player.absorbCd <= 0;
    const absorbBadge = drawSmallControl('absorb', absorbRect, colors ? '彩墨斩' : '吸墨', CONTROL_COLORS.absorb,
      player.absorbT > 0, !absorbReady, absorbReady ? '' : player.absorbCd.toFixed(1), colors);
    if (colors && window.CharacterRuntime) {
      const cs = CharacterRuntime.state, precise = cs.colorPreciseUntil > 0 && gameTime <= cs.colorPreciseUntil;
      const next = precise ? 4 : (cs.colorDiveUntil > 0 && gameTime <= cs.colorDiveUntil ? 2 : cs.colorNext);
      for (let i = 0; i < 4; i++) {
        const x = absorbBadge.x + absorbBadge.w / 2 + (i - 1.5) * 9, y = absorbBadge.y + absorbBadge.h - 4, active = i + 1 === next;
        ctx.fillStyle = active ? (precise ? WARN_YELLOW : PURPLE) : 'rgba(255,250,238,0)';
        ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
        jcircle(x, y, 2.5, active ? (precise ? WARN_YELLOW : PURPLE) : GRAY, 1);
      }
    }
    drawSurgeControl(colors, paletteCount);
    const canDive = player.ink > 0 && player.diveCd <= 0;
    const diveState = player.diveCd > 0 ? player.diveCd.toFixed(1) : (player.diving ? diveInkCost() + '/s' : '');
    drawSmallControl('dive', diveRect, '潜墨', CONTROL_COLORS.dive, player.diving, !canDive && !player.diving, diveState);
    if (player.characterId === 'dive' && player.diving && window.CharacterRuntime) {
      const status = CharacterRuntime.diveStatus(), cx = diveRect.x + diveRect.w / 2, cy = diveRect.y - 11;
      const color = status.precise ? DIVE_BLUE : CONTROL_COLORS.dive;
      ctx.save(); ctx.fillStyle = 'rgba(255,250,238,0.94)'; ctx.fillRect(cx - 49, cy - 10, 98, 20);
      jrect(cx - 49, cy - 10, 98, 20, color, status.precise ? 1.8 : 1.1);
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 10px ' + FONT;
      ctx.fillText('残影 ' + status.count + ' · ' + Math.round(status.mul * 100) + '%', cx, cy + 4);
      ctx.restore();
    }
  }
  // 静止时显示默认摇杆位置，按下后移至实际触点，明确移动与技能分区
  const jx = joy.active ? joy.bx : JOY_HOME.x, jy = joy.active ? joy.by : JOY_HOME.y;
  ctx.globalAlpha = joy.active ? 0.48 : 0.24;
  setSeed(99); jcircle(jx, jy, JOY_HOME.r, DARK, 2);
  jcircle(jx + joy.dx * JOY_HOME.r, jy + joy.dy * JOY_HOME.r, 20, INK, 3);
  if (!joy.active) {
    ctx.fillStyle = DARK; ctx.font = 'bold 11px ' + FONT;
    ctx.fillText('移动', jx, jy + 4);
  }
  ctx.globalAlpha = 1;
}

function drawSkipOptionButton() {
  if (state !== 'levelup' || cards.some(card => card.bossReward)) return;
  const desktop = !!(window.DesktopRuntime && DesktopRuntime.active);
  const rerollVisible = hasItem('rerollnote') || (window.CharacterRuntime && CharacterRuntime.hasRerolls());
  const gap = desktop ? 20 : 10;
  skipOptionRect.w = rerollVisible ? (desktop ? 100 : 65) : (desktop ? 110 : 92);
  skipOptionRect.h = 38;
  skipOptionRect.x = rerollVisible
    ? (W - skipOptionRect.w - gap - 131) / 2
    : (W - skipOptionRect.w) / 2;
  const lastCard = cardRects[cardRects.length - 1];
  const actionTopLimit = desktop ? H - 45 : buildRect.y - skipOptionRect.h - 12;
  skipOptionRect.y = Math.min(actionTopLimit, (lastCard ? lastCard.y + lastCard.h : 532) + 12);
  const locked = Date.now() < levelupPickAfter, color = locked ? GRAY : DARK;
  ctx.fillStyle = 'rgba(255,250,238,0.94)'; ctx.fillRect(skipOptionRect.x, skipOptionRect.y, skipOptionRect.w, skipOptionRect.h);
  jrect(skipOptionRect.x, skipOptionRect.y, skipOptionRect.w, skipOptionRect.h, color, 1.8);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.font = 'bold 12px ' + FONT;
  ctx.fillText('放弃本次', skipOptionRect.x + skipOptionRect.w / 2, skipOptionRect.y + 24);
}
function drawCards(title) {
  ctx.fillStyle = 'rgba(245,241,230,0.78)';
  ctx.fillRect(0, 0, W, H);
  setSeed(777);
  const titleY = cardRects.length ? Math.min(100, cardRects[0].y - 22) : 100;
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.font = 'bold 22px ' + FONT;
  ctx.fillText(title, W / 2, titleY);
  const inputLocked = state === 'levelup' && Date.now() < levelupPickAfter;
  const compact = cards.length === 4;
  cards.forEach((cd, i) => {
    const r = cardRects[i];
    setSeed(1000 + i);
    ctx.fillStyle = 'rgba(255,250,238,0.94)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    jrect(r.x, r.y, r.w, r.h, cd.qualityColor || cd.tagColor || INK, compact ? 2.5 : 3);
    const iconMeta = window.SkillIconRuntime && SkillIconRuntime.cardMeta(cd), iconSize = compact ? 42 : 46;
    if (iconMeta) SkillIconRuntime.drawCard(cd, r.x + 12, r.y + 11, iconSize);
    const titleX = r.x + 16 + (iconMeta ? iconSize + 8 : 0);
    const titleW = r.w - 32 - (iconMeta ? iconSize + 8 : 0);
    ctx.textAlign = 'left';
    ctx.fillStyle = cd.qualityColor || cd.tagColor || INK;
    ctx.font = 'bold ' + (compact ? 14 : 15) + 'px ' + FONT;
    ctx.fillText(cd.name, titleX, r.y + (compact ? 32 : 31), titleW);
    const tagOffset = cd.roleLabel ? 12 : 0;
    if (cd.roleLabel) drawTagChip(cd.roleLabel, titleX, r.y + (compact ? 40 : 38), cd.tagColor, compact ? 9 : 10, titleW);
    ctx.fillStyle = DARK; ctx.font = (compact ? '11px ' : '12px ') + FONT;
    const lines = cd.descLines || wrapCardDescription(cd.shortDesc || cd.desc, r.w - 32).slice(0, 2);
    const descriptionY = r.y + (compact ? 59 : 68) + tagOffset;
    lines.forEach((line, row) => ctx.fillText(line, r.x + 16, descriptionY + row * 12));
    ctx.fillStyle = GRAY; ctx.font = (compact ? '9px ' : '10px ') + FONT;
    const detailY = descriptionY + lines.length * 12;
    (cd.detailLines || []).forEach((line, row) => ctx.fillText(line, r.x + 16, detailY + row * 10));
    ctx.textAlign = 'left';
    ctx.fillText(inputLocked ? '0.5 秒后可选择' : '点按选择', r.x + 16, r.y + r.h - 5);
    if (cd.qualityLabel) {
      ctx.textAlign = 'right'; ctx.fillStyle = cd.qualityColor;
      ctx.font = 'bold ' + (compact ? 10 : 11) + 'px ' + FONT;
      ctx.fillText(cd.qualityLabel, r.x + r.w - 14, r.y + r.h - 5);
    }
    drawCardTypeBadge(cd, r, compact ? 12 : 13);
  });
  drawSkipOptionButton();
}

function drawEnd(win) {
  ctx.fillStyle = 'rgba(245,241,230,0.94)';
  ctx.fillRect(0, 0, W, H);
  setSeed(win ? 555 : 666);
  const metaRun = window.__metaRuntime && window.__metaRuntime.run;
  const awaitsSettlement = !win && metaRun && metaRun.mode !== 'bossTest' && !metaRun.settled;
  ctx.textAlign = 'center'; ctx.fillStyle = win ? INK : RED;
  ctx.font = 'bold 30px ' + FONT;
  ctx.fillText(win ? '你在笔记本里活下来了！' : (awaitsSettlement ? '战斗失败' : '你被画叉了……'), W / 2, 240);
  if (!win) { jline(W / 2 - 60, 190, W / 2 + 60, 290, RED, 5); jline(W / 2 + 60, 190, W / 2 - 60, 290, RED, 5); }
  ctx.fillStyle = DARK; ctx.font = '16px ' + FONT;
  const t = Math.floor(gameTime);
  const prog = win ? '通关 10 页' : '倒在 ' + curStage + '-' + (((player.level - 1) % 10) + 1);
  ctx.fillText(prog + ' · 存活 ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + ' · 击杀 ' + kills + ' · Lv.' + player.level, W / 2, 320);
  ctx.fillStyle = GRAY; ctx.font = '14px ' + FONT;
  ctx.fillText(awaitsSettlement ? '点击屏幕查看战斗结算' : (metaRun && metaRun.mode === 'bossTest' ? '选择再次挑战、其他 Boss 或返回手账' : '点按任意处重开一局'), W / 2, 400);
}

/* ---------- 主循环与自动画质：只降低渲染成本，逻辑始终逐帧更新 ---------- */
let last = 0, qualityBadT = 0, qualityGoodT = 0, renderFrame = 0;
function updateAdaptiveQuality(rawDt) {
  const ms = Math.min(100, rawDt * 1000);
  perfStats.frameMs += (ms - perfStats.frameMs) * 0.08;
  if (state !== 'play') return;
  // 墨迹、弹幕与技能同样可能造成高负载，降档只依据真实帧耗时，不再要求怪物数量。
  if (perfStats.frameMs > 24) qualityBadT += rawDt;
  else qualityBadT = Math.max(0, qualityBadT - rawDt * 2);
  if (qualityBadT >= 1.2 && renderQuality < 2) {
    setRenderQuality(renderQuality + 1); qualityBadT = 0; qualityGoodT = 0;
  }
  // 怪物仍然很多时不自动升档，避免低画质与卡顿之间反复跳变
  if (perfStats.frameMs < 18 && enemies.length < 35) qualityGoodT += rawDt;
  else qualityGoodT = 0;
  if (qualityGoodT >= 6 && renderQuality > 0) {
    setRenderQuality(renderQuality - 1); qualityGoodT = 0; qualityBadT = 0;
  }
}
function shouldSkipRender() {
  // 低画质稳定隔帧渲染；严重卡顿时也生效，逻辑更新仍保持逐帧执行。
  return state === 'play' && renderQuality === 2 && renderFrame % 2 === 1;
}
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = (now - last) / 1000 || 0.016;
  const dt = Math.min(0.05, rawDt);
  last = now;
  boilT = Math.floor(now / ([120, 200, 300][renderQuality]));
  if (state === 'play') {
    // 精准潜墨窗口与成功缓速使用真实帧时间；与弹反慢放叠加时取更强倍率。
    let timeScale = typeof DiveCounterRuntime !== 'undefined' ? DiveCounterRuntime.advance(dt) : 1;
    if (hitStopT > 0) {
      hitStopT = Math.max(0, hitStopT - dt);
      timeScale = Math.min(timeScale, ABSORB_RULE.slowScale);
    }
    update(dt * timeScale);
  } else if (state === 'narrativeIntro' && globalThis.NarrativeRuntime) {
    NarrativeRuntime.tick(dt);
  } else if (state === 'slotUnlock' && globalThis.SlotProgressionRuntime) {
    SlotProgressionRuntime.tick(dt);
  }
  updateAdaptiveQuality(rawDt); renderFrame++;
  if (!shouldSkipRender()) render();
}
globalThis.doodleBridge = window.doodleBridge = { line: jline, circle: jcircle, rect: jrect };
resetGame();
requestAnimationFrame(loop);
