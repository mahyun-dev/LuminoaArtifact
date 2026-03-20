'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Enhancement System
// ─────────────────────────────────────────────────────────────

const ARTIFACT_NAMES = {
  Normal: '빛의 파편',
  Common: '빛의 조각',
  Rare:   '루미노아 결정',
  Epic:   '루미노아 코어',
  Legend: '루미노아의 심장',
  Myth:   '루미노아 오리진',
};

const GRADE_AVATARS = [
  '🤍','💠','💙','💜','⭐','🔴'
];

class EnhancementSystem {
  constructor() {
    this._busy = false;
    this._log  = [];
  }

  // ── Main enhance action ──────────────────────────────────────
  async runEnhancement() {
    if (this._busy) return;
    const p = Core.player;

    // Consume cost
    const cost = getEnhanceCost(p.itemLevel);
    if (p.lua < cost) {
      UI.notify('루아가 부족합니다!', `필요: ${fmtNum(cost)} Lua`, 'error');
      Audio.play('error');
      return;
    }

    // Read toggle options
    const useProtection = document.getElementById('opt-protection').checked;
    const useScroll     = document.getElementById('opt-scroll').checked;
    const useSafety     = document.getElementById('opt-safety').checked;

    // Validate items
    if (useProtection && p.protectionStones < 1) {
      UI.notify('보호석이 없습니다', '상점에서 구매하세요', 'error'); return;
    }
    if (useScroll && p.successScrolls < 1) {
      UI.notify('성공 주문서가 없습니다', '상점에서 구매하세요', 'error'); return;
    }
    if (useSafety && p.safetyScrolls < 1) {
      UI.notify('안전 주문서가 없습니다', '상점에서 구매하세요', 'error'); return;
    }

    this._busy = true;
    document.getElementById('btn-enhance').disabled = true;

    // Deduct cost
    p.lua -= cost;
    p.totalEnhAttempts++;

    // Consume items
    if (useScroll)  p.successScrolls--;
    if (useSafety)  p.safetyScrolls--;

    // Calculate success rate
    const bonus   = useScroll ? 20 : 0;
    const rate    = getSuccessRate(p.itemLevel, bonus);
    const roll    = Math.random() * 100;
    const success = roll <= rate;

    // Animate orb
    Audio.play('enhance_start');
    await this._animateEnhance();

    const prevLevel = p.itemLevel;
    const penalty   = getFailPenalty(p.itemLevel);

    if (success) {
      p.itemLevel++;
      p.totalEnhSuccess++;
      p.consecutiveFails = 0;
      if (p.itemLevel > p.maxLevel) p.maxLevel = p.itemLevel;

      // Title at legend
      if (p.itemLevel >= 21 && !p.title) {
        p.title = '루미노아의 주인';
      }

      this._addLog('success', prevLevel, p.itemLevel);
      await this._showResult('success', prevLevel, p.itemLevel);
      Audio.play('enhance_success');
      Particles.emit(
        window.innerWidth / 2,
        window.innerHeight * 0.4,
        p.itemLevel >= 21 ? 'victory' : 'success'
      );
      if (p.itemLevel >= 21) Audio.play('legend');
    } else {
      p.consecutiveFails++;
      // Pity: every 5 consecutive fails at same level, give one free success
      const pityGift = p.consecutiveFails >= 5 && p.itemLevel >= 16;

      if (pityGift) {
        // Silent rescue
        p.itemLevel++;
        p.totalEnhSuccess++;
        p.consecutiveFails = 0;
        if (p.itemLevel > p.maxLevel) p.maxLevel = p.itemLevel;
        this._addLog('pity', prevLevel, p.itemLevel);
        await this._showResult('success', prevLevel, p.itemLevel, true);
        Audio.play('enhance_success');
        Particles.emit(window.innerWidth / 2, window.innerHeight * 0.4, 'success');
      } else if (penalty === 'break' && !useProtection) {
        // Destruction
        p.itemLevel = 0;
        if (p.title === '루미노아의 주인') p.title = null;
        this._addLog('break', prevLevel, 0);
        await this._showResult('break', prevLevel, 0);
        Audio.play('enhance_break');
        Particles.flash('#ff0000', 0.5, 600);
        Particles.emit(window.innerWidth / 2, window.innerHeight * 0.5, 'break');
      } else if (penalty === 'break' && useProtection) {
        // Protected — item kept
        p.protectionStones--;
        this._addLog('protect', prevLevel, prevLevel);
        await this._showResult('protect', prevLevel, prevLevel);
        Audio.play('enhance_fail');
        Particles.emit(window.innerWidth / 2, window.innerHeight * 0.4, 'fail');
      } else if (penalty === 'down' && !useSafety) {
        p.itemLevel = Math.max(0, p.itemLevel - 1);
        this._addLog('fail', prevLevel, p.itemLevel);
        await this._showResult('fail', prevLevel, p.itemLevel);
        Audio.play('enhance_fail');
        Particles.emit(window.innerWidth / 2, window.innerHeight * 0.4, 'fail');
      } else {
        // Keep (penalty = 'keep' or safety used)
        if (useSafety && penalty === 'down') p.safetyScrolls--; // already decremented above; just message
        this._addLog('fail_keep', prevLevel, prevLevel);
        await this._showResult('fail', prevLevel, prevLevel);
        Audio.play('enhance_fail');
        Particles.emit(window.innerWidth / 2, window.innerHeight * 0.4, 'fail');
      }
    }

    Core.save();
    Core.checkAchievements();
    UI.refreshEnhance();
    UI.refreshHUD();

    this._busy = false;
    document.getElementById('btn-enhance').disabled = false;
  }

  // ── Orb pulsing animation ────────────────────────────────────
  _animateEnhance() {
    return new Promise(resolve => {
      const orb = document.getElementById('orb-core');
      orb.style.transition = 'transform 0.15s, box-shadow 0.15s';

      let count = 0;
      const tick = () => {
        count++;
        const scale = count % 2 === 0 ? 'scale(1.2)' : 'scale(1.0)';
        orb.style.transform = scale;
        if (count < 6) setTimeout(tick, 120);
        else {
          orb.style.transform = '';
          setTimeout(resolve, 100);
        }
      };
      tick();
    });
  }

  // ── Show result overlay ──────────────────────────────────────
  _showResult(type, from, to, pity = false) {
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'enhance-result-overlay';

      const fromGrade = getGrade(from).name;
      const toGrade   = getGrade(to).name;
      const gradeUp   = (toGrade !== fromGrade) && type === 'success';

      let emoji, title, desc, cls;
      switch (type) {
        case 'success':
          emoji = pity ? '🌟' : (gradeUp ? '🎉' : '✨');
          title = pity ? '연속 실패 구제!' : (gradeUp ? `등급 상승! ${toGrade}!` : `강화 성공!`);
          desc  = `+${from} → +${to} | ${getGrade(to).name}`;
          cls   = 'result-success';
          if (gradeUp) desc += ` 🎊 ${fromGrade} → ${toGrade}`;
          break;
        case 'protect':
          emoji = '🛡️';
          title = '보호석 발동!';
          desc  = `아이템이 보호되었습니다. (유지 +${from})`;
          cls   = 'result-fail';
          break;
        case 'break':
          emoji = '💥';
          title = '아이템 파괴!';
          desc  = `+${from} → +0 (초기화) 루미노아가 어둠에 잠겼습니다...`;
          cls   = 'result-break';
          break;
        default: // fail
          emoji = '❌';
          title = from === to ? '강화 실패 (유지)' : `강화 실패`;
          desc  = from === to ? `+${from} 유지` : `+${from} → +${to}`;
          cls   = 'result-fail';
      }

      overlay.innerHTML = `
        <div class="enhance-result-box">
          <div class="result-emoji">${emoji}</div>
          <div class="result-title ${cls}">${title}</div>
          <div class="result-desc">${desc}</div>
          <button class="btn btn-primary btn-w100" id="result-close-btn">확인</button>
        </div>
      `;

      document.body.appendChild(overlay);
      overlay.querySelector('#result-close-btn').addEventListener('click', () => {
        overlay.remove();
        resolve();
      });

      // Auto-close after 2s for minor results
      if (type !== 'break' && type !== 'success' || to <= 10) {
        setTimeout(() => { overlay.remove(); resolve(); }, 1800);
      }
    });
  }

  // ── Log ─────────────────────────────────────────────────────
  _addLog(type, from, to) {
    const now    = new Date();
    const timeStr = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const entry  = { type, from, to, time: timeStr };
    this._log.unshift(entry);
    if (this._log.length > 20) this._log.pop();
    this._renderLog();
  }

  _renderLog() {
    const container = document.getElementById('enhance-log');
    if (!container) return;
    if (this._log.length === 0) {
      container.innerHTML = `<div style="color:var(--text-sm);text-align:center;font-size:0.78rem;padding:8px">기록이 없습니다</div>`;
      return;
    }
    container.innerHTML = this._log.map(e => {
      let cls = 'log-success', label = '';
      switch (e.type) {
        case 'success': cls = 'log-success'; label = `✅ +${e.from} → +${e.to} 성공`; break;
        case 'fail':    cls = 'log-fail';    label = `❌ +${e.from} → +${e.to} 실패`; break;
        case 'fail_keep': cls = 'log-fail';  label = `❌ +${e.from} 유지 (실패)`; break;
        case 'protect': cls = 'log-fail';    label = `🛡️ +${e.from} 보호석 발동`; break;
        case 'break':   cls = 'log-break';   label = `💥 +${e.from} 파괴!`; break;
        case 'pity':    cls = 'log-success'; label = `🌟 +${e.from} → +${e.to} 구제 성공!`; break;
      }
      return `<div class="log-item"><span class="${cls}">${label}</span><span class="log-time">${e.time}</span></div>`;
    }).join('');
  }
}

const Enhancement = new EnhancementSystem();
