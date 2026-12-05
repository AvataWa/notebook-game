/* ============================================================
   怪物数值配置（改这里即可，不需要修改战斗逻辑）
   name  = 图鉴名称
   hp    = 基础生命（实际生命会随时间和关卡成长）
   dmg   = 基础攻击（实际攻击会随时间和关卡成长）
   sp    = 移动速度
   r     = 身体半径 / 碰撞体积
   xp    = 基础经验
   after = 开局多少秒后加入刷怪池
   elite = 是否为精英怪（精英有独立刷出概率和更高装备掉落率）
   ============================================================ */

/* 怪物成长配置
   hpBase        = 所有普通怪/精英怪的基础生命倍率
   dmgBase       = 所有普通怪、精英与 Boss 的基础攻击倍率，0.7 = 降低 30%
   hpPerMinute   = 每分钟增加的生命比例，0.38 = +38%
   hpPerStage    = 每个关卡增加的生命比例，0.24 = +24%
   hpPerWave     = 每一波增加的生命比例，0.01 = +1%（默认 0，不影响原难度）
   dmgPerMinute  = 每分钟增加的攻击比例，0.15 = +15%
   dmgPerStage   = 每个关卡增加的攻击比例，0.12 = +12%
   dmgPerWave    = 每一波增加的攻击比例，0.01 = +1%（默认 0，不影响原难度）
   时间、关卡、波数三种成长分别计算后相乘；第 1 波不会获得波数加成。
   stageBands    = 分关强度修正；hp/dmg 用于普通怪与精英，bossHp/bossDmg 用于 Boss。 */
const ENEMY_GROWTH = {
  hpBase: 1.2,
  hpMul: 1.3,             // 怪物数量减半后，普通怪与精英生命整体提高 30%
  bossHpMul: 1.3,         // 第 2 关起 Boss 生命整体提高 30%
  firstBossHpMul: 1,      // 第 1 关 Boss 不增加生命
  dmgBase: 0.7,           // 普通怪、精英与 Boss 的攻击统一降低 30%
  hpPerMinute: 0.38,
  hpPerStage: 0.24,
  hpPerWave: 0.03,
  dmgPerMinute: 0.15,
  dmgPerStage: 0.12,
  dmgPerWave: 0,
  stageBands: [
    // 首关没有装备：优先降低裸装期压力，Boss 也避免无装备硬磨。
    { min: 1,  max: 1,  hp: 0.78, dmg: 0.75, bossHp: 0.90, bossDmg: 0.80 },
    { min: 2,  max: 2,  hp: 0.90, dmg: 0.85, bossHp: 0.95, bossDmg: 0.90 },
    { min: 3,  max: 5,  hp: 1.00, dmg: 1.00, bossHp: 1.00, bossDmg: 1.00 },
    { min: 6,  max: 10, hp: 1.05, dmg: 1.05, bossHp: 1.00, bossDmg: 1.00 },
    { min: 11, max: 15, hp: 1.10, dmg: 1.10, bossHp: 1.05, bossDmg: 1.10 },
    { min: 16, max: 20, hp: 1.15, dmg: 1.15, bossHp: 1.10, bossDmg: 1.15 },
    { min: 21, max: 25, hp: 1.20, dmg: 1.20, bossHp: 1.15, bossDmg: 1.20 }
  ]
};

const ENEMY_DEFS = {
  // 普通小怪
  stick:    { name: '火柴人',     hp: 50,  dmg: 14, sp: 55,  r: 12, xp: 1, after: 0 },
  doodle:   { name: '小人潮',     hp: 30,  dmg: 10, sp: 72,  r: 9,  xp: 0.5, after: 0, swarm: true },
  spider:   { name: '墨线蜘蛛',   hp: 30,  dmg: 9,  sp: 105, r: 9,  xp: 1, after: 35 },
  crumple:  { name: '皱纸团',     hp: 100,  dmg: 16, sp: 44,  r: 14, xp: 2, after: 55 },
  scissors: { name: '剪刀怪',     hp: 50,  dmg: 18, sp: 132, r: 11, xp: 2, after: 75 },
  rage:     { name: '暴躁涂鸦',   hp: 160,  dmg: 22, sp: 32,  r: 16, xp: 3, after: 90 },
  ink:      { name: '浓墨团',     hp: 220, dmg: 20, sp: 26,  r: 18, xp: 4, after: 115,
    attack: 'ring', shotWindup: 0.8, keepDist: 170, range: 360 },
  plane:    { name: '失控纸飞机', hp: 28,  dmg: 12, sp: 175, r: 10, xp: 1, after: 140 },
  leech:    { name: '吸墨软泥',   hp: 80,  dmg: 12, sp: 58, r: 13, xp: 3, after: 20 },
  sprayer:  { name: '喷墨涂鸦',   hp: 60,  dmg: 12, sp: 64, r: 12, xp: 3, after: 45,
    attack: 'lob', shotWindup: 0.75, keepDist: 235, range: 410 },
  inksac:   { name: '墨囊怪',     hp: 180,  dmg: 14, sp: 38, r: 17, xp: 5, after: 100,
    attack: 'lob', shotWindup: 0.9, keepDist: 265, range: 440 },

  // 远程怪：attack=shoot；shotCd 旧值不再参与结算，统一使用随关卡变化的随机出招间隔；shotWindup 瞄准前摇，keepDist 理想射程
  pencilthrower: { name: '铅笔投手', hp: 72, dmg: 16, sp: 62, r: 12, xp: 3, after: 45,
    attack: 'shoot', shotCd: 2.4, shotWindup: 0.4, bulletSpeed: 220, bulletCount: 1, keepDist: 240 },
  forkpen: { name: '分叉笔头', hp: 130, dmg: 18, sp: 56, r: 14, xp: 4, after: 100,
    attack: 'shoot', shotCd: 3, shotWindup: 0.5, bulletSpeed: 205, bulletCount: 3, spread: 0.22, keepDist: 265 },

  // 精英怪
  elitePencil: { name: '铅笔统领', hp: 460, dmg: 30, sp: 88, r: 20, xp: 8,  after: 100, elite: true },
  inkthief:  { name: '舔墨精英', hp: 630, dmg: 28, sp: 82, r: 19, xp: 9,  after: 120, elite: true },
  eliteCrossbow: { name: '橡皮弩手', hp: 820, dmg: 30, sp: 58, r: 21, xp: 10, after: 160, elite: true,
    attack: 'shoot', shotCd: 3.8, shotWindup: 0.6, bulletSpeed: 245, bulletCount: 1, burst: 3, burstGap: 0.18, keepDist: 280 },
  eliteEraser: { name: '橡皮霸主', hp: 1020, dmg: 36, sp: 24, r: 25, xp: 12, after: 170, elite: true },
  eliteEye:    { name: '红笔魔眼', hp: 680, dmg: 42, sp: 52, r: 22, xp: 10, after: 240, elite: true }
};
