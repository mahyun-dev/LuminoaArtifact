'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  UI Manager
// ─────────────────────────────────────────────────────────────

// ── Helpers ───────────────────────────────────────────────────
function fmtNum(n) {
  if (n === undefined || n === null) return '0';
  return Math.floor(n).toLocaleString('ko-KR');
}

function fmtCompact(n) {
  if (n >= 1e9)  return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6)  return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4)  return (n / 1e4).toFixed(1) + '만';
  return fmtNum(n);
}

// ── Screen Manager ─────────────────────────────────────────────
class UIManager {
  constructor() {
    this._currentScreen = 'enhance';
    this._notifTimeout  = null;
    this._adUsedToday   = 0;
    this._lastAdDate    = null;
    this._oeSelected    = null;
  }

  // ── Init ────────────────────────────────────────────────────
  initNavigation() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const screen = btn.dataset.screen;
        this.switchScreen(screen);
      });
    });
  }

  switchScreen(name) {
    document.querySelectorAll('.game-screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    const screen = document.getElementById(`screen-${name}`);
    const navBtn = document.querySelector(`[data-screen="${name}"]`);
    if (screen) screen.classList.add('active');
    if (navBtn) navBtn.classList.add('active');
    this._currentScreen = name;

    // Lazy-render screens
    switch (name) {
      case 'enhance': this.refreshEnhance();     break;
      case 'battle':  Battle.showMatchmaking();  break;
      case 'stock':   Market.renderStockList();  break;
      case 'shop':    this.refreshShop();        break;
      case 'rank':    this.refreshRanking('level'); break;
      case 'profile': this.refreshProfile();     break;
    }

    Audio.play('click');
  }

  // ── HUD ─────────────────────────────────────────────────────
  refreshHUD() {
    const p = Core.player;
    document.getElementById('hud-nickname').textContent   = p.nickname || '모험가';
    document.getElementById('hud-title').textContent      = p.title || '';
    document.getElementById('hud-lua-amount').textContent = fmtCompact(p.lua);

    // Attendance dot
    const today = new Date().toDateString();
    const dot   = document.getElementById('attendance-dot');
    dot.classList.toggle('show', p.lastAttendance !== today);
  }

  // ── Enhancement Screen ───────────────────────────────────────
  refreshEnhance() {
    const p      = Core.player;
    const level  = p.itemLevel;
    const grade  = getGrade(level);
    const cost   = getEnhanceCost(level);
    const useScroll = document.getElementById('opt-scroll')?.checked || false;
    const rate   = getSuccessRate(level, useScroll ? 20 : 0);
    const pen    = getFailPenalty(level);

    // Orb visual
    const orb    = document.getElementById('orb-core');
    const cont   = document.getElementById('orb-container');
    const orbLvl = document.getElementById('orb-level');
    orbLvl.textContent = `+${level}`;

    // Grade class
    const gradeClasses = ['orb-normal','orb-common','orb-rare','orb-epic','orb-legend','orb-myth'];
    gradeClasses.forEach(c => cont.classList.remove(c));
    cont.classList.add(`orb-${grade.name.toLowerCase()}`);
    orb.style.borderColor = grade.borderColor;
    orb.style.boxShadow   = `0 0 40px ${grade.glow}60, inset 0 0 20px rgba(0,0,0,0.5)`;

    // Grade badge
    const badge = document.getElementById('grade-badge');
    badge.style.color       = grade.color;
    badge.style.borderColor = grade.borderColor + '80';
    badge.textContent       = `${['⚪','💠','💙','💜','⭐','🔴'][GRADE_CONFIG.indexOf(grade)]} ${grade.name}`;

    // Artifact name
    document.getElementById('artifact-name').textContent = ARTIFACT_NAMES[grade.name] || '루미노아';
    document.getElementById('artifact-name').style.color = grade.color;

    // Info cells
    document.getElementById('info-rate').textContent    = `${rate.toFixed(1)}%`;
    document.getElementById('info-rate').style.color    = rate > 60 ? 'var(--green)' : rate > 20 ? 'var(--accent)' : 'var(--red)';
    document.getElementById('rate-bar').style.width     = `${rate}%`;
    document.getElementById('info-cost').textContent    = `${fmtNum(cost)} Lua`;
    document.getElementById('info-cost').style.color    = p.lua >= cost ? 'var(--accent)' : 'var(--red)';

    const penLabels = { keep: '없음', down: '-1 레벨 하락', break: '🔥 파괴 (초기화)' };
    const penColors = { keep: 'var(--text-sm)', down: 'var(--accent)', break: 'var(--red)' };
    document.getElementById('info-penalty').textContent = penLabels[pen];
    document.getElementById('info-penalty').style.color = penColors[pen];

    document.getElementById('info-stats').textContent =
      `${fmtNum(p.totalEnhAttempts)} / ${fmtNum(p.totalEnhSuccess)}`;

    // Option counts
    document.getElementById('opt-shield-count').textContent = `보유: ${p.protectionStones}개 · +11~+20 파괴 방지`;
    document.getElementById('opt-scroll-count').textContent = `보유: ${p.successScrolls}개 · 성공률 +20%`;
    document.getElementById('opt-safety-count').textContent = `보유: ${p.safetyScrolls}개 · +11~+15 하락 방지`;

    // Disable irrelevant toggles
    const optProt = document.getElementById('opt-protection');
    const optSafe = document.getElementById('opt-safety');
    if (pen !== 'break') { optProt.disabled = true; optProt.checked = false; }
    else optProt.disabled = false;
    if (pen !== 'down')  { optSafe.disabled = true; optSafe.checked = false; }
    else optSafe.disabled = false;

    // Button state
    const canAfford = p.lua >= cost;
    document.getElementById('btn-enhance').disabled = !canAfford;
    if (!canAfford) {
      document.getElementById('btn-enhance').textContent = '⚡ 루아가 부족합니다';
    } else {
      document.getElementById('btn-enhance').textContent = `⚡ 강화 시작  (${fmtNum(cost)} Lua)`;
    }
  }

  // ── Shop ─────────────────────────────────────────────────────
  refreshShop() {
    const p = Core.player;
    document.getElementById('inv-protection').textContent    = `보유: ${p.protectionStones}개`;
    document.getElementById('inv-success').textContent       = `보유: ${p.successScrolls}개`;
    document.getElementById('inv-safety').textContent        = `보유: ${p.safetyScrolls}개`;
    document.getElementById('inv-protection-10').textContent = `보유: ${p.protectionStones}개`;

    // Ad cooldown
    const today = new Date().toDateString();
    if (this._lastAdDate !== today) { this._adUsedToday = 0; this._lastAdDate = today; }
    const remaining = 3 - this._adUsedToday;
    document.getElementById('ad-cooldown').textContent = `오늘 ${remaining}회 남음`;
  }

  // ── Profile ──────────────────────────────────────────────────
  refreshProfile() {
    const p = Core.player;
    document.getElementById('profile-name').textContent    = p.nickname;
    document.getElementById('profile-title').textContent   = p.title || '';
    document.getElementById('profile-rating').textContent  = `레이팅: ${p.pvp.rating}`;
    document.getElementById('profile-streak').textContent  = `출석 연속: ${p.attendanceStreak}일`;

    document.getElementById('ps-max-level').textContent   = `+${p.maxLevel}`;
    document.getElementById('ps-pvp-wins').textContent    = p.pvp.wins;
    document.getElementById('ps-total-enh').textContent   = p.totalEnhAttempts;
    document.getElementById('ps-total-lua').textContent   = fmtCompact(p.totalLuaEarned);

    const sr = p.totalEnhAttempts > 0
      ? ((p.totalEnhSuccess / p.totalEnhAttempts) * 100).toFixed(1) + '%'
      : '-';
    document.getElementById('ps-success-rate').textContent = sr;
    document.getElementById('ps-achievements').textContent = p.achievements.length;

    // Inventory
    document.getElementById('inv-qty-protection').textContent = p.protectionStones;
    document.getElementById('inv-qty-success').textContent    = p.successScrolls;
    document.getElementById('inv-qty-safety').textContent     = p.safetyScrolls;

    // Avatar
    const grade = getGrade(p.itemLevel);
    const idx   = GRADE_CONFIG.indexOf(grade);
    document.getElementById('profile-avatar').textContent =
      ['🤍','💠','💙','💜','⭐','🔴'][idx];

    // Achievements
    this._renderAchievements();
  }

  _renderAchievements() {
    const grid = document.getElementById('achievement-grid');
    const p    = Core.player;
    grid.innerHTML = ACHIEVEMENTS.map(a => {
      const done = p.achievements.includes(a.id);
      return `
        <div class="ach-item ${done ? '' : 'locked'}">
          <div class="ach-icon">${done ? '🏅' : '🔒'}</div>
          <div class="ach-info">
            <div class="ach-name">${a.name}</div>
            <div class="ach-desc">${a.desc}</div>
            <div class="ach-reward">+${fmtNum(a.reward)} Lua</div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ── Ranking ──────────────────────────────────────────────────
  refreshRanking(tab = 'level') {
    // Highlight tab
    document.querySelectorAll('.rank-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.rank === tab);
    });

    const p   = Core.player;
    const list = document.getElementById('rank-list');

    // Build combined list (player + NPCs)
    const entries = [
      { name: p.nickname, level: p.itemLevel, pvpWins: p.pvp.wins, lua: p.lua, isMe: true, rating: p.pvp.rating },
      ...NPC_POOL.map(n => ({ name: n.name, level: n.level, pvpWins: n.pvpWins, lua: n.pvpWins * 12000 + n.level * 5000, isMe: false, rating: n.rating })),
    ];

    let sorted;
    switch (tab) {
      case 'pvp':  sorted = [...entries].sort((a, b) => b.pvpWins - a.pvpWins); break;
      case 'rich': sorted = [...entries].sort((a, b) => b.lua - a.lua);          break;
      default:     sorted = [...entries].sort((a, b) => b.level - a.level);     break;
    }

    const rankEmojis = ['🥇','🥈','🥉'];
    const gradeAvatars = ['⚪','💠','💙','💜','⭐','🔴'];

    list.innerHTML = sorted.slice(0, 15).map((e, i) => {
      const grade      = getGrade(e.level);
      const gradeIdx   = GRADE_CONFIG.indexOf(grade);
      const avatar     = gradeAvatars[gradeIdx];
      const rankNum    = i < 3 ? rankEmojis[i] : `#${i + 1}`;
      let value;
      switch (tab) {
        case 'pvp':  value = `${e.pvpWins}승 / ${e.rating}R`;     break;
        case 'rich': value = fmtCompact(e.lua) + ' Lua';            break;
        default:     value = `+${e.level} ${grade.name}`;           break;
      }

      return `
        <div class="rank-item ${e.isMe ? 'is-me' : ''}">
          <div class="rank-num rank-${i + 1}">${rankNum}</div>
          <div class="rank-avatar">${avatar}</div>
          <div class="rank-info">
            <div class="rank-name">${e.name}${e.isMe ? ' (나)' : ''}</div>
            <div class="rank-sub">+${e.level} | ${grade.name}</div>
          </div>
          <div class="rank-value">${value}</div>
        </div>
      `;
    }).join('');
  }

  // ── Notifications ─────────────────────────────────────────────
  notify(title, body = '', type = 'info') {
    const container = document.getElementById('notif-container');
    const el = document.createElement('div');
    el.className = `notif notif-${type}`;
    el.innerHTML = `<div class="notif-title">${title}</div>${body ? `<div class="notif-body">${body}</div>` : ''}`;
    container.prepend(el);
    setTimeout(() => el.remove(), 3100);
  }

  // ── Modal ─────────────────────────────────────────────────────
  showModal(title, bodyHTML, centerMode = false) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML    = bodyHTML;
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.remove('hidden');
    overlay.classList.toggle('center-mode', centerMode);
  }

  closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  }

  // ── Attendance modal ──────────────────────────────────────────
  showAttendance() {
    const result = Core.doAttendance();
    if (!result.ok) {
      this.notify('출석 체크', result.msg, 'info');
      return;
    }
    const body = `
      <div style="text-align:center;padding:20px">
        <div style="font-size:3rem;margin-bottom:12px">📅</div>
        <div style="font-size:1.4rem;font-weight:800;color:var(--accent);margin-bottom:8px">
          출석 체크 완료!
        </div>
        <div style="font-size:2rem;font-weight:900;color:var(--legend)">+${fmtNum(result.reward)} Lua</div>
        <div style="font-size:0.85rem;color:var(--text-sm);margin-top:8px">
          연속 출석: ${result.streak}일 🔥
        </div>
        <div style="font-size:0.75rem;color:var(--text-sm);margin-top:4px">
          연속 출석 보너스: +${Math.min(5000, (result.streak - 1) * 500)} Lua 포함
        </div>
        <button class="btn btn-primary btn-w100" style="margin-top:20px" onclick="UI.closeModal();UI.refreshHUD()">확인</button>
      </div>
    `;
    this.showModal('일일 출석 체크', body, true);
    Audio.play('coin');
    Particles.emit(window.innerWidth / 2, window.innerHeight / 2, 'levelup');
    this.refreshHUD();
  }

  // ── Settings modal ────────────────────────────────────────────
  showSettings() {
    const s    = Core.state.settings;
    const body = `
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="option-row">
          <div class="option-label">🔊 사운드</div>
          <label class="toggle-switch">
            <input type="checkbox" id="setting-sound" ${s.sound ? 'checked' : ''}>
            <div class="toggle-track"></div>
            <div class="toggle-thumb"></div>
          </label>
        </div>
        <div class="option-row">
          <div class="option-label">✨ 이펙트</div>
          <label class="toggle-switch">
            <input type="checkbox" id="setting-effects" ${s.effects ? 'checked' : ''}>
            <div class="toggle-track"></div>
            <div class="toggle-thumb"></div>
          </label>
        </div>
        <div class="divider"></div>
        <div style="text-align:center;font-size:0.75rem;color:var(--text-sm)">
          루미노아 아티팩트 v2.0<br>Luminoa Dev
        </div>
      </div>
    `;
    this.showModal('⚙️ 설정', body);

    document.getElementById('setting-sound').addEventListener('change', e => {
      s.sound = e.target.checked;
      Audio.setEnabled(s.sound);
      Core.save();
    });
    document.getElementById('setting-effects').addEventListener('change', e => {
      s.effects = e.target.checked;
      Core.save();
    });
  }

  // ── Shop handler ──────────────────────────────────────────────
  handleShopBuy(type) {
    const p = Core.player;
    const purchases = {
      protection:  { price: 5000,  item: 'protectionStones', qty: 1,  name: '보호석' },
      successScroll:{ price: 8000, item: 'successScrolls',   qty: 1,  name: '성공 주문서' },
      safetyScroll: { price: 3000, item: 'safetyScrolls',    qty: 1,  name: '안전 주문서' },
      protection10: { price: 45000,item: 'protectionStones', qty: 10, name: '보호석 10개' },
    };

    if (type === 'adLua') {
      const today = new Date().toDateString();
      if (this._lastAdDate !== today) { this._adUsedToday = 0; this._lastAdDate = today; }
      if (this._adUsedToday >= 3) { this.notify('광고 한도', '오늘은 더 이상 시청할 수 없습니다', 'error'); return; }
      this._adUsedToday++;
      p.lua += 50000;
      p.totalLuaEarned += 50000;
      this.notify('광고 보상', '+50,000 Lua 획득!', 'success');
      Audio.play('coin');
      this.refreshShop(); this.refreshHUD(); Core.save();
      return;
    }

    if (type === 'bundle') {
      if (p.lua < 25000) { this.notify('루아 부족', '25,000 Lua 필요', 'error'); return; }
      p.lua -= 25000;
      p.protectionStones += 5;
      p.successScrolls   += 3;
      p.safetyScrolls    += 3;
      this.notify('번들 구매 완료', '보호석 5개, 성공 3개, 안전 3개!', 'success');
      Audio.play('buy');
      this.refreshShop(); this.refreshHUD(); Core.save();
      return;
    }

    const item = purchases[type];
    if (!item) return;
    if (p.lua < item.price) { this.notify('루아 부족', `${fmtNum(item.price)} Lua 필요`, 'error'); Audio.play('error'); return; }
    p.lua      -= item.price;
    p[item.item] += item.qty;
    this.notify('구매 완료', `${item.name} 획득!`, 'success');
    Audio.play('buy');
    this.refreshShop();
    this.refreshHUD();
    Core.save();
    Core.checkAchievements();
  }

  // ── Odd/Even minigame ─────────────────────────────────────────
  playOddEven() {
    if (!this._oeSelected) { this.notify('선택 필요', '홀 또는 짝을 먼저 선택하세요', 'error'); return; }
    const bet    = parseInt(document.getElementById('oe-bet').value) || 0;
    const result = Core.playOddEven(this._oeSelected, bet);
    if (!result.ok) { this.notify('베팅 오류', result.msg, 'error'); return; }

    const display = document.getElementById('oe-result');
    display.classList.remove('hidden');

    const guessLabels = { odd: '홀', even: '짝' };
    if (result.win) {
      display.textContent = `🎉 주사위: ${result.roll} (${guessLabels[result.result]}) — 승리! +${fmtNum(bet)} Lua`;
      display.style.color = 'var(--green)';
      Audio.play('coin');
      Particles.emit(window.innerWidth / 2, window.innerHeight * 0.6, 'success');
    } else {
      display.textContent = `😢 주사위: ${result.roll} (${guessLabels[result.result]}) — 패배! -${fmtNum(bet)} Lua`;
      display.style.color = 'var(--red)';
      Audio.play('enhance_fail');
    }

    this.refreshHUD();
    setTimeout(() => display.classList.add('hidden'), 3000);
  }
}

const UI = new UIManager();
