'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Core Data & State Management
// ─────────────────────────────────────────────────────────────

const GRADE_CONFIG = [
  { name: 'Normal', minLevel: 0,  maxLevel: 0,   color: '#aaaaaa', glow: '#444466', borderColor: '#555577' },
  { name: 'Common', minLevel: 1,  maxLevel: 10,  color: '#e0e0e0', glow: '#6666aa', borderColor: '#8888cc' },
  { name: 'Rare',   minLevel: 11, maxLevel: 15,  color: '#4fc3f7', glow: '#1565c0', borderColor: '#4fc3f7' },
  { name: 'Epic',   minLevel: 16, maxLevel: 20,  color: '#ce93d8', glow: '#6a1b9a', borderColor: '#ab47bc' },
  { name: 'Legend', minLevel: 21, maxLevel: 30,  color: '#ffd700', glow: '#e65100', borderColor: '#ffa000' },
  { name: 'Myth',   minLevel: 31, maxLevel: 999, color: '#ff5252', glow: '#b71c1c', borderColor: '#ff1744' },
];

const SUCCESS_RATES = {
  0: 100, 1: 100, 2: 100, 3: 99, 4: 97, 5: 95,
  6: 90, 7: 85, 8: 78, 9: 70, 10: 60,
  11: 50, 12: 40, 13: 30, 14: 20, 15: 15,
  16: 12, 17: 9, 18: 6, 19: 4, 20: 2,
  21: 1.5, 22: 1.2, 23: 1.0, 24: 0.8, 25: 0.5,
  26: 0.4, 27: 0.3, 28: 0.25, 29: 0.2, 30: 0.15,
};

const ENHANCE_COSTS = [
  100, 200, 300, 500, 800, 1200, 1800, 2600, 3600, 5000,
  7500, 10000, 14000, 19000, 25000, 33000,
  45000, 60000, 80000, 105000, 140000,
  180000, 240000, 320000, 430000, 580000,
  750000, 1000000, 1350000, 1800000, 2400000,
];

function getSuccessRate(level, bonus = 0) {
  const base = SUCCESS_RATES[level] !== undefined
    ? SUCCESS_RATES[level]
    : Math.max(0.1, 0.15 - (level - 30) * 0.01);
  return Math.min(99.9, base + bonus);
}

function getEnhanceCost(level) {
  return ENHANCE_COSTS[level] ?? Math.floor(2400000 * Math.pow(1.3, level - 30));
}

function getGrade(level) {
  for (const g of GRADE_CONFIG) {
    if (level >= g.minLevel && level <= g.maxLevel) return g;
  }
  return GRADE_CONFIG[GRADE_CONFIG.length - 1];
}

function getFailPenalty(level) {
  if (level <= 10) return 'keep';
  if (level <= 15) return 'down';
  return 'break';
}

function calcBattleStats(level) {
  return {
    maxHp: 500 + level * 100,
    atk:   50  + level * 20,
    def:   20  + level * 8,
    spd:   10  + level * 3,
  };
}

function getSkills(level) {
  const grade = getGrade(level).name;
  const skills = [
    { id: 'basic',      name: '기본 공격',    desc: '1.0배 피해',              mult: 1.0, ignoreDef: 0,   cd: 0, effect: null,    icon: '⚔️' },
  ];
  if (['Rare','Epic','Legend','Myth'].includes(grade)) {
    skills.push(
      { id: 'power',    name: '강타',         desc: '1.8배 강력한 공격',        mult: 1.8, ignoreDef: 0,   cd: 2, effect: null,    icon: '💥' }
    );
  }
  if (['Epic','Legend','Myth'].includes(grade)) {
    skills.push(
      { id: 'shield',   name: '방어막',       desc: '다음 피격 70% 감소',       mult: 0,   ignoreDef: 0,   cd: 3, effect: 'shield',icon: '🛡️' },
      { id: 'blast',    name: '원소 폭발',    desc: '2.5배, 방어 50% 무시',     mult: 2.5, ignoreDef: 0.5, cd: 3, effect: null,    icon: '🌀' }
    );
  }
  if (['Legend','Myth'].includes(grade)) {
    skills.push(
      { id: 'ultimate', name: '전설의 일격',  desc: '4.0배, 방어 완전 무시',    mult: 4.0, ignoreDef: 1.0, cd: 5, effect: null,    icon: '⚡' },
      { id: 'drain',    name: '생명력 흡수',  desc: '상대 HP 20% 흡수',         mult: 0,   ignoreDef: 0,   cd: 4, effect: 'drain',  icon: '💉' }
    );
  }
  if (grade === 'Myth') {
    skills.push(
      { id: 'apocalypse', name: '아포칼립스', desc: '6.0배, 방어 완전 무시',   mult: 6.0, ignoreDef: 1.0, cd: 7, effect: null,    icon: '☄️' }
    );
  }
  return skills;
}

// ─── NPC 풀 ───────────────────────────────────────────────────
const NPC_POOL = [
  { id: 'n01', name: '초보자 낙관이',      level:  2, rating: 1030, desc: '이제 막 시작한 모험가',       pvpWins: 3  },
  { id: 'n02', name: '어둠의 기사 카엘',   level:  7, rating: 1180, desc: '강화에 집착하는 검사',         pvpWins: 24 },
  { id: 'n03', name: '별빛 마법사 아리아', level: 10, rating: 1270, desc: '마법으로 강화를 보조한다',      pvpWins: 45 },
  { id: 'n04', name: '천둥 전사 볼칸',     level: 13, rating: 1410, desc: '힘으로 모든 것을 부순다',      pvpWins: 78 },
  { id: 'n05', name: '루미노아 수호자',    level: 17, rating: 1590, desc: '아티팩트의 성배를 지키는 자',  pvpWins: 134},
  { id: 'n06', name: '흑마법사 다크로드',  level: 21, rating: 1820, desc: '어둠의 힘을 구현한 자',        pvpWins: 203},
  { id: 'n07', name: '전설 라우렐',        level: 25, rating: 2050, desc: '루미노아가 인정한 지배자',      pvpWins: 387},
  { id: 'n08', name: '신화의 소환사',      level: 32, rating: 2400, desc: '신화의 경지에 오른 자',         pvpWins: 611},
];

function getMatchableNPCs(playerLevel) {
  const range = Math.max(8, Math.floor(playerLevel * 0.6) + 5);
  return NPC_POOL
    .filter(n => Math.abs(n.level - playerLevel) <= range)
    .sort(() => Math.random() - 0.5)
    .slice(0, 4);
}

// ─── 주식 초기값 ──────────────────────────────────────────────
const INITIAL_STOCKS = [
  { id: 1, name: '루미코프',      symbol: 'LMC', price: 1000, basePrice: 1000, volatility: 0.04, trend: 0.001 },
  { id: 2, name: '아티팩트거래소',symbol: 'ATX', price: 2500, basePrice: 2500, volatility: 0.07, trend: 0.002 },
  { id: 3, name: '루아뱅크',      symbol: 'LBK', price:  500, basePrice:  500, volatility: 0.02, trend: 0     },
  { id: 4, name: '마법공학연구소',symbol: 'MGR', price: 5000, basePrice: 5000, volatility: 0.10, trend:-0.001 },
  { id: 5, name: '빛의정제소',    symbol: 'LPR', price: 1500, basePrice: 1500, volatility: 0.06, trend: 0.0015},
  { id: 6, name: '루미노아광산',  symbol: 'LMA', price:  800, basePrice:  800, volatility: 0.08, trend: 0     },
];

// ─── 업적 정의 ────────────────────────────────────────────────
const ACHIEVEMENTS = [
  { id: 'first_enhance',  name: '첫 강화',        desc: '아티팩트를 처음 강화했습니다',         reward: 1000,   cond: p => p.totalEnhAttempts >= 1 },
  { id: 'reach_rare',     name: '레어 달성',       desc: '+11에 도달했습니다',                   reward: 5000,   cond: p => p.maxLevel >= 11 },
  { id: 'reach_epic',     name: '에픽 달성',       desc: '+16에 도달했습니다',                   reward: 20000,  cond: p => p.maxLevel >= 16 },
  { id: 'reach_legend',   name: '전설의 시작',     desc: '+21에 도달했습니다',                   reward: 100000, cond: p => p.maxLevel >= 21 },
  { id: 'reach_myth',     name: '신화의 경지',     desc: '+31에 도달했습니다',                   reward: 500000, cond: p => p.maxLevel >= 31 },
  { id: 'pvp10',          name: '전투 경험자',     desc: 'PvP 10승 달성',                       reward: 10000,  cond: p => p.pvp.wins >= 10 },
  { id: 'pvp50',          name: '전쟁의 신',       desc: 'PvP 50승 달성',                       reward: 50000,  cond: p => p.pvp.wins >= 50 },
  { id: 'pvp100',         name: '무패 전사',       desc: 'PvP 100승 달성',                      reward: 200000, cond: p => p.pvp.wins >= 100},
  { id: 'enh100',         name: '집착하는 자',     desc: '강화 100회 시도',                      reward: 5000,   cond: p => p.totalEnhAttempts >= 100 },
  { id: 'enh500',         name: '강화의 신봉자',   desc: '강화 500회 시도',                      reward: 30000,  cond: p => p.totalEnhAttempts >= 500 },
  { id: 'millionaire',    name: '루아 백만장자',   desc: '루아 잔액 1,000,000 달성',             reward: 50000,  cond: p => p.lua >= 1000000 },
  { id: 'streak_5',       name: '출석 5일 연속',   desc: '5일 연속 출석 체크',                   reward: 8000,   cond: p => p.attendanceStreak >= 5 },
  { id: 'streak_30',      name: '한 달 개근',      desc: '30일 연속 출석 체크',                  reward: 100000, cond: p => p.attendanceStreak >= 30 },
];

// ─── 기본 상태 생성 ───────────────────────────────────────────
function createDefaultState() {
  return {
    version: 4,
    setupDone: false,
    player: {
      id: 'player_' + Date.now(),
      nickname: '',
      lua: 50000,
      itemLevel: 0,
      exp: 0,
      title: null,
      pvp: { wins: 0, losses: 0, rating: 1000 },
      lastAttendance: null,
      attendanceStreak: 0,
      protectionStones: 5,
      successScrolls: 3,
      safetyScrolls: 2,
      achievements: [],
      totalEnhAttempts: 0,
      totalEnhSuccess: 0,
      consecutiveFails: 0,
      maxLevel: 0,
      totalLuaEarned: 50000,
    },
    stocks: JSON.parse(JSON.stringify(INITIAL_STOCKS)),
    portfolio: {},       // { stockId: quantity }
    stockHistory: {},    // { stockId: [prices...] }
    battleHistory: [],
    settings: { sound: true, effects: true },
  };
}

// ─── GameCore 클래스 ─────────────────────────────────────────
class GameCore {
  constructor() {
    this.state = null;
    this._listeners = {};
  }

  init() {
    this._load();
    if (!this.state) this.state = createDefaultState();
    for (const stock of this.state.stocks) {
      if (!this.state.stockHistory[stock.id]) {
        this.state.stockHistory[stock.id] = Array.from({ length: 30 }, () => stock.price);
      }
    }
  }

  _load() {
    try {
      const raw = localStorage.getItem('luminoa_v4');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version >= 4) {
          this.state = parsed;
          return;
        }
      }
    } catch (_) {}
    this.state = null;
  }

  save() {
    try { localStorage.setItem('luminoa_v4', JSON.stringify(this.state)); } catch (_) {}
  }

  reset() {
    localStorage.removeItem('luminoa_v4');
    this.state = createDefaultState();
  }

  on(event, cb) {
    (this._listeners[event] ??= []).push(cb);
  }

  emit(event, data) {
    (this._listeners[event] ?? []).forEach(cb => cb(data));
  }

  get player()       { return this.state.player; }
  get stocks()       { return this.state.stocks; }
  get portfolio()    { return this.state.portfolio; }
  get stockHistory() { return this.state.stockHistory; }

  checkAchievements() {
    const p = this.player;
    const unlocked = [];
    for (const def of ACHIEVEMENTS) {
      if (!p.achievements.includes(def.id) && def.cond(p)) {
        p.achievements.push(def.id);
        p.lua += def.reward;
        p.totalLuaEarned += def.reward;
        unlocked.push(def);
      }
    }
    if (unlocked.length) {
      this.save();
      unlocked.forEach(a => this.emit('achievement', a));
    }
  }

  // 출석 체크
  doAttendance() {
    const p = this.player;
    const now = new Date();
    const today = now.toDateString();
    if (p.lastAttendance === today) return { ok: false, msg: '오늘 이미 출석했습니다.' };

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yester = yesterday.toDateString();

    if (p.lastAttendance === yester) {
      p.attendanceStreak++;
    } else {
      p.attendanceStreak = 1;
    }

    const base = 2000;
    const bonus = Math.min(5000, (p.attendanceStreak - 1) * 500);
    const reward = base + bonus;
    p.lua += reward;
    p.totalLuaEarned += reward;
    p.lastAttendance = today;
    this.save();
    this.checkAchievements();
    return { ok: true, reward, streak: p.attendanceStreak };
  }

  // 홀짝 미니게임
  playOddEven(guess, betAmount) {
    const p = this.player;
    if (betAmount < 100) return { ok: false, msg: '최소 베팅: 100 Lua' };
    if (betAmount > p.lua) return { ok: false, msg: 'Lua가 부족합니다.' };
    if (betAmount > 1000000) return { ok: false, msg: '최대 베팅: 1,000,000 Lua' };

    const roll = Math.floor(Math.random() * 100) + 1;
    const result = roll % 2 === 0 ? 'even' : 'odd';
    const win = (guess === result);
    if (win) {
      p.lua += betAmount;
      p.totalLuaEarned += betAmount;
    } else {
      p.lua -= betAmount;
    }
    this.save();
    this.checkAchievements();
    return { ok: true, win, roll, result, betAmount };
  }
}

const Core = new GameCore();
