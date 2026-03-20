'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Main Entry Point
// ─────────────────────────────────────────────────────────────

const LOADING_TIPS = [
  '아티팩트의 힘을 해방하라...',
  '강화에 실패하더라도 포기하지 마세요!',
  '보호석을 사용하면 파괴를 막을 수 있습니다.',
  '주식 시장을 활용해 루아를 불려보세요.',
  'PvP에서 랭킹 1위를 노려보세요!',
  '연속 출석 체크로 보너스 루아를 받으세요.',
  '전설의 등급에 도달하면 특별한 칭호가 부여됩니다.',
  '성공 주문서로 강화 확률을 높여보세요.',
  '루미노아와 함께 무한한 강화의 세계로!',
];

// ── Loading Screen ─────────────────────────────────────────────
function runLoadingScreen() {
  return new Promise(resolve => {
    const bar    = document.getElementById('loading-bar');
    const tipEl  = document.getElementById('loading-tip');
    let progress = 0;
    let tipIdx   = 0;

    const tipInterval = setInterval(() => {
      tipIdx = (tipIdx + 1) % LOADING_TIPS.length;
      tipEl.textContent = LOADING_TIPS[tipIdx];
    }, 900);

    const step = () => {
      progress += Math.random() * 18 + 5;
      if (progress >= 100) {
        progress = 100;
        bar.style.width = '100%';
        clearInterval(tipInterval);
        setTimeout(resolve, 500);
        return;
      }
      bar.style.width = progress + '%';
      setTimeout(step, 120 + Math.random() * 150);
    };
    step();
  });
}

// ── Transition helpers ────────────────────────────────────────
function showScreen(id) {
  document.getElementById(id).style.display = 'flex';
}
function hideScreen(id) {
  document.getElementById(id).style.display = 'none';
}

// ── PWA Service Worker ───────────────────────────────────────
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  });
}

// ── Achievement notification listener ─────────────────────────
function setupAchievementListener() {
  Core.on('achievement', (ach) => {
    setTimeout(() => {
      UI.notify(`🏅 업적 달성: ${ach.name}`, `+${fmtNum(ach.reward)} Lua | ${ach.desc}`, 'achievement');
      Audio.play('achievement');
    }, 500);
  });
}

// ── Setup Screen ───────────────────────────────────────────────
function setupSetupScreen() {
  const nicknameInput = document.getElementById('nickname-input');
  const startBtn      = document.getElementById('btn-start');

  const validateNick = () => {
    const val     = nicknameInput.value.trim();
    const valid   = val.length >= 2 && val.length <= 12;
    startBtn.disabled = !valid;
  };

  nicknameInput.addEventListener('input', validateNick);
  nicknameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') startBtn.click();
  });
  validateNick();

  startBtn.addEventListener('click', () => {
    const nick = nicknameInput.value.trim();
    if (nick.length < 2) return;
    Core.player.nickname  = nick;
    Core.state.setupDone  = true;
    Core.save();
    hideScreen('screen-setup');
    startGame();
    Audio.play('achievement');
  });
}

// ── Navigation & HUD bindings ──────────────────────────────────
function bindGlobalControls() {
  // Attendance
  document.getElementById('btn-attendance').addEventListener('click', () => {
    UI.showAttendance();
  });

  // Settings
  document.getElementById('btn-settings').addEventListener('click', () => {
    UI.showSettings();
  });

  // Modal close
  document.getElementById('modal-close').addEventListener('click', () => UI.closeModal());
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) UI.closeModal();
  });

  // Scroll opt change → update rate display
  ['opt-scroll','opt-protection','opt-safety'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => UI.refreshEnhance());
  });

  // Enhance button
  document.getElementById('btn-enhance').addEventListener('click', () => {
    Enhancement.runEnhancement();
  });

  // Shop buttons
  document.querySelectorAll('[data-shop]').forEach(btn => {
    btn.addEventListener('click', () => UI.handleShopBuy(btn.dataset.shop));
  });

  // Odd/Even
  document.querySelectorAll('.oe-choice').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.oe-choice').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      UI._oeSelected = btn.dataset.choice;
    });
  });
  document.getElementById('btn-play-oe').addEventListener('click', () => UI.playOddEven());

  // Ranking tabs
  document.querySelectorAll('.rank-tab').forEach(tab => {
    tab.addEventListener('click', () => UI.refreshRanking(tab.dataset.rank));
  });

  // Battle refresh
  document.getElementById('btn-refresh-match').addEventListener('click', () => {
    Battle.refreshOpponents();
    Audio.play('click');
  });

  // Battle flee
  document.getElementById('btn-flee').addEventListener('click', () => {
    if (confirm('전투를 포기하면 패배로 처리됩니다. 계속하시겠습니까?')) {
      Battle.flee();
    }
  });

  // Profile reset
  document.getElementById('btn-reset-confirm').addEventListener('click', () => {
    if (confirm('정말로 게임을 초기화하시겠습니까?\n모든 데이터가 삭제됩니다!')) {
      if (confirm('마지막 경고! 영구 삭제됩니다.')) {
        Core.reset();
        location.reload();
      }
    }
  });
}

// ── Start main game ────────────────────────────────────────────
function startGame() {
  document.getElementById('game-container').classList.remove('hidden');
  UI.initNavigation();
  UI.refreshHUD();
  UI.refreshEnhance();
  Market.start();

  // Auto-save every 60s
  setInterval(() => Core.save(), 60000);
}

// ── App Bootstrap ──────────────────────────────────────────────
async function main() {
  registerServiceWorker();

  // Init core state
  Core.init();
  setupAchievementListener();

  // Loading
  await runLoadingScreen();
  hideScreen('screen-loading');

  if (!Core.state.setupDone) {
    // First time — show setup
    showScreen('screen-setup');
    setupSetupScreen();
    bindGlobalControls();
  } else {
    // Already set up — go straight to game
    startGame();
    bindGlobalControls();
    // Welcome back notification
    setTimeout(() => {
      UI.notify(`⚡ ${Core.player.nickname}님 환영합니다!`,
        `현재 레벨: +${Core.player.itemLevel} ${getGrade(Core.player.itemLevel).name}`, 'info');
    }, 500);

    // Offer attendance if not done today
    const today = new Date().toDateString();
    if (Core.player.lastAttendance !== today) {
      setTimeout(() => {
        UI.notify('📅 출석 체크', '오늘 아직 출석하지 않았습니다!', 'info');
        document.getElementById('attendance-dot').classList.add('show');
      }, 1500);
    }
  }
}

// Start when DOM is ready
document.addEventListener('DOMContentLoaded', main);
