'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Battle System (PvP)
// ─────────────────────────────────────────────────────────────

const ENEMY_AVATARS = ['👹','🐉','💀','🧟','👺','🤖','👿','🦹'];
const PLAYER_AVATARS = ['🧙','⚔️','🛡️','🏹','🪄','⚡','🔮','🌟'];

function pickAvatar(level, pool) {
  return pool[Math.floor(level / 4) % pool.length];
}

class BattleSystem {
  constructor() {
    this._state = null;
    this._busy  = false;
  }

  // ── Show matchmaking screen ──────────────────────────────────
  showMatchmaking() {
    document.getElementById('battle-matchmaking').classList.remove('hidden');
    document.getElementById('battle-active').classList.add('hidden');
    this.refreshOpponents();
    this._refreshPlayerStats();
    this._refreshPvPRecord();
  }

  _refreshPlayerStats() {
    const p     = Core.player;
    const stats = calcBattleStats(p.itemLevel);
    document.getElementById('ps-hp').textContent  = stats.maxHp;
    document.getElementById('ps-atk').textContent = stats.atk;
    document.getElementById('ps-def').textContent = stats.def;
    document.getElementById('ps-spd').textContent = stats.spd;
  }

  _refreshPvPRecord() {
    const pvp = Core.player.pvp;
    document.getElementById('pvp-wins').textContent   = pvp.wins;
    document.getElementById('pvp-losses').textContent = pvp.losses;
    document.getElementById('pvp-rating').textContent = pvp.rating;
  }

  refreshOpponents() {
    const p    = Core.player;
    const list = document.getElementById('opponent-list');
    const npcs = getMatchableNPCs(p.itemLevel);

    if (!npcs.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">😶</div>현재 대결 가능한 상대가 없습니다.<br>강화를 더 진행하세요!</div>`;
      return;
    }

    list.innerHTML = npcs.map(npc => {
      const reward    = this._calcReward(p.itemLevel, npc.level);
      const ratingDiff = npc.rating - p.pvp.rating;
      const diff      = ratingDiff > 100 ? 'hard' : ratingDiff < -100 ? 'easy' : 'normal';
      const diffLabel = { hard: '🔴 강적', normal: '🟡 호각', easy: '🟢 약적' }[diff];
      const npcGrade  = getGrade(npc.level).name;
      const avatar    = pickAvatar(npc.level, ENEMY_AVATARS);

      return `
        <div class="opponent-card opp-diff-${diff}" data-npc-id="${npc.id}">
          <div class="opp-avatar">${avatar}</div>
          <div class="opp-info">
            <div class="opp-name">${npc.name}</div>
            <div class="opp-desc">${npc.desc}</div>
            <div class="opp-meta">
              <span class="opp-badge">+${npc.level} ${npcGrade}</span>
              <span class="opp-badge">${npc.pvpWins}승</span>
              <span class="opp-badge">${diffLabel}</span>
            </div>
          </div>
          <div class="opp-reward">+${fmtNum(reward)}<br><span style="font-size:0.7rem;color:var(--text-sm)">Lua</span></div>
        </div>
      `;
    }).join('');

    // Bind clicks
    list.querySelectorAll('.opponent-card').forEach(card => {
      card.addEventListener('click', () => {
        const npc = NPC_POOL.find(n => n.id === card.dataset.npcId);
        if (npc) this.startBattle(npc);
      });
    });
  }

  _calcReward(playerLevel, npcLevel) {
    const base = 1500;
    const diff = npcLevel - playerLevel;
    return Math.max(300, base + diff * 400);
  }

  // ── Start a battle ───────────────────────────────────────────
  startBattle(npc) {
    if (this._busy) return;
    const p      = Core.player;
    const pStats = calcBattleStats(p.itemLevel);
    const eStats = calcBattleStats(npc.level);

    // Initiative: player goes first if SPD >= enemy
    const playerFirst = pStats.spd >= eStats.spd;

    this._state = {
      player: {
        name:    p.nickname,
        level:   p.itemLevel,
        grade:   getGrade(p.itemLevel).name,
        avatar:  pickAvatar(p.itemLevel, PLAYER_AVATARS),
        skills:  getSkills(p.itemLevel),
        ...pStats,
        hp: pStats.maxHp,
        shield: false,
        cooldowns: {},
      },
      enemy: {
        name:    npc.name,
        level:   npc.level,
        grade:   getGrade(npc.level).name,
        avatar:  pickAvatar(npc.level, ENEMY_AVATARS),
        skills:  getSkills(npc.level),
        ...eStats,
        hp: eStats.maxHp,
        shield: false,
        cooldowns: {},
      },
      npc,
      reward:    this._calcReward(p.itemLevel, npc.level),
      turn:      playerFirst ? 'player' : 'enemy',
      log:       [],
      ended:     false,
    };

    this._renderBattleUI();
    document.getElementById('battle-matchmaking').classList.add('hidden');
    document.getElementById('battle-active').classList.remove('hidden');

    this._addLog('system', `⚔️ ${p.nickname} VS ${npc.name} 전투 시작!`);
    if (!playerFirst) {
      this._addLog('system', `${npc.name}의 속도가 더 빠릅니다. 적이 선공!`);
      setTimeout(() => this._enemyTurn(), 800);
    } else {
      this._setTurnIndicator('player');
      this._renderSkills();
    }
  }

  // ── Render battle UI ─────────────────────────────────────────
  _renderBattleUI() {
    const s = this._state;
    const $ = id => document.getElementById(id);

    $('ba-player-avatar').textContent = s.player.avatar;
    $('ba-player-name').textContent   = s.player.name;
    $('ba-player-level').textContent  = `+${s.player.level} ${s.player.grade}`;
    $('ba-enemy-avatar').textContent  = s.enemy.avatar;
    $('ba-enemy-name').textContent    = s.enemy.name;
    $('ba-enemy-level').textContent   = `+${s.enemy.level} ${s.enemy.grade}`;

    this._updateHPBars();
    $('battle-log').innerHTML = '';
  }

  _updateHPBars() {
    const s  = this._state;
    const pp = (s.player.hp / s.player.maxHp) * 100;
    const ep = (s.enemy.hp  / s.enemy.maxHp)  * 100;

    document.getElementById('ba-player-hp').style.width      = Math.max(0, pp) + '%';
    document.getElementById('ba-player-hp-text').textContent = `${Math.max(0, s.player.hp)}/${s.player.maxHp}`;
    document.getElementById('ba-enemy-hp').style.width       = Math.max(0, ep) + '%';
    document.getElementById('ba-enemy-hp-text').textContent  = `${Math.max(0, s.enemy.hp)}/${s.enemy.maxHp}`;
  }

  _setTurnIndicator(who) {
    const el  = document.getElementById('turn-indicator');
    if (who === 'player') {
      el.textContent  = '🟢 내 턴 — 스킬을 선택하세요';
      el.className    = 'turn-indicator turn-player';
    } else {
      el.textContent  = '🔴 상대 턴...';
      el.className    = 'turn-indicator turn-enemy';
    }
  }

  // ── Render skill buttons ─────────────────────────────────────
  _renderSkills() {
    const s       = this._state;
    const grid    = document.getElementById('skills-grid');
    const isMe    = s.turn === 'player' && !s.ended;

    grid.innerHTML = s.player.skills.map(skill => {
      const cd = s.player.cooldowns[skill.id] || 0;
      const onCd = cd > 0;
      return `
        <button
          class="skill-btn ${onCd ? 'on-cooldown' : ''}"
          data-skill="${skill.id}"
          ${(!isMe || onCd) ? 'disabled' : ''}
        >
          <span class="skill-icon">${skill.icon}</span>
          <span class="skill-name">${skill.name}</span>
          <span class="skill-cd">${onCd ? `쿨다운: ${cd}턴` : skill.desc}</span>
        </button>
      `;
    }).join('');

    if (!isMe) return;

    grid.querySelectorAll('.skill-btn:not(:disabled)').forEach(btn => {
      btn.addEventListener('click', () => {
        const skillId = btn.dataset.skill;
        const skill   = s.player.skills.find(sk => sk.id === skillId);
        if (skill) this._playerTurn(skill);
      });
    });
  }

  // ── Player turn ──────────────────────────────────────────────
  _playerTurn(skill) {
    if (this._busy || this._state.ended || this._state.turn !== 'player') return;
    this._busy = true;
    this._disableSkills();

    const s = this._state;

    // Apply cooldown
    if (skill.cd > 0) s.player.cooldowns[skill.id] = skill.cd;

    // Tick down player cooldowns
    for (const k of Object.keys(s.player.cooldowns)) {
      s.player.cooldowns[k]--;
      if (s.player.cooldowns[k] <= 0) delete s.player.cooldowns[k];
    }

    // Resolve skill
    if (skill.effect === 'shield') {
      s.player.shield = true;
      this._addLog('player', `🛡️ ${s.player.name}이 방어막을 전개했습니다!`);
      Audio.play('enhance_start');
    } else if (skill.effect === 'drain') {
      const drain = Math.floor(s.enemy.hp * 0.20);
      s.enemy.hp  -= drain;
      s.player.hp  = Math.min(s.player.maxHp, s.player.hp + drain);
      this._addLog('player', `💉 ${s.player.name}이 ${drain} 생명력을 흡수했습니다!`);
      Audio.play('battle_hit');
      Particles.emit(window.innerWidth * 0.3, window.innerHeight * 0.45, 'heal');
    } else {
      const dmg = this._calcDamage(s.player, s.enemy, skill);
      const crit = Math.random() < 0.15;
      const finalDmg = crit ? Math.floor(dmg * 1.5) : dmg;

      if (s.enemy.shield) {
        const reduced = Math.floor(finalDmg * 0.3);
        s.enemy.hp   -= reduced;
        s.enemy.shield = false;
        this._addLog(crit ? 'crit' : 'player',
          `${skill.icon} ${s.player.name}의 ${skill.name} → ${reduced} 피해 (방어막 발동)${crit?' 💥 크리티컬!':''}`);
      } else {
        s.enemy.hp -= finalDmg;
        this._addLog(crit ? 'crit' : 'player',
          `${skill.icon} ${s.player.name}의 ${skill.name} → ${finalDmg} 피해${crit?' 💥 크리티컬!':''}`);
        Audio.play(crit ? 'battle_crit' : 'battle_hit');
        Particles.emit(window.innerWidth * 0.72, window.innerHeight * 0.45, 'hit');
      }
    }

    this._updateHPBars();

    setTimeout(() => {
      if (s.enemy.hp <= 0) {
        this._endBattle(true);
      } else {
        s.turn = 'enemy';
        this._setTurnIndicator('enemy');
        this._renderSkills();
        setTimeout(() => this._enemyTurn(), 900);
      }
      this._busy = false;
    }, 400);
  }

  // ── Enemy AI turn ─────────────────────────────────────────────
  _enemyTurn() {
    if (this._state.ended) return;
    this._busy = true;

    const s   = this._state;
    const e   = s.enemy;
    const p   = s.player;
    const hpPct = e.hp / e.maxHp;

    // AI skill selection: strategic
    const available = e.skills.filter(sk => !(e.cooldowns[sk.id] > 0));
    let chosen;
    if (p.hp / p.maxHp < 0.3 && available.find(sk => sk.mult >= 4.0)) {
      // Go for the kill
      chosen = available.find(sk => sk.mult === Math.max(...available.map(s2 => s2.mult)));
    } else if (hpPct < 0.35 && available.find(sk => sk.effect === 'shield')) {
      chosen = available.find(sk => sk.effect === 'shield');
    } else if (available.find(sk => sk.effect === 'drain') && hpPct < 0.5) {
      chosen = available.find(sk => sk.effect === 'drain');
    } else {
      // Weighted random: prefer stronger skills
      const weights = available.map(sk => sk.mult > 0 ? sk.mult * 10 : 3);
      const total   = weights.reduce((a, b) => a + b, 0);
      let rand = Math.random() * total;
      for (let i = 0; i < available.length; i++) {
        rand -= weights[i];
        if (rand <= 0) { chosen = available[i]; break; }
      }
      if (!chosen) chosen = available[0];
    }

    // Apply cooldown
    if (chosen.cd > 0) e.cooldowns[chosen.id] = chosen.cd;
    for (const k of Object.keys(e.cooldowns)) {
      e.cooldowns[k]--;
      if (e.cooldowns[k] <= 0) delete e.cooldowns[k];
    }

    // Resolve
    if (chosen.effect === 'shield') {
      e.shield = true;
      this._addLog('enemy', `🛡️ ${e.name}이 방어막을 전개했습니다!`);
    } else if (chosen.effect === 'drain') {
      const drain = Math.floor(p.hp * 0.20);
      p.hp    -= drain;
      e.hp     = Math.min(e.maxHp, e.hp + drain);
      this._addLog('enemy', `💉 ${e.name}이 ${drain} 생명력을 흡수했습니다!`);
      Particles.emit(window.innerWidth * 0.72, window.innerHeight * 0.45, 'heal');
    } else {
      const dmg  = this._calcDamage(e, p, chosen);
      const crit = Math.random() < 0.12;
      const finalDmg = crit ? Math.floor(dmg * 1.5) : dmg;

      if (p.shield) {
        const reduced = Math.floor(finalDmg * 0.3);
        p.hp    -= reduced;
        p.shield = false;
        this._addLog(crit ? 'crit' : 'enemy',
          `${chosen.icon} ${e.name}의 ${chosen.name} → ${reduced} 피해 (방어막 발동)${crit?' 💥 크리티컬!':''}`);
      } else {
        p.hp -= finalDmg;
        this._addLog(crit ? 'crit' : 'enemy',
          `${chosen.icon} ${e.name}의 ${chosen.name} → ${finalDmg} 피해${crit?' 💥 크리티컬!':''}`);
        Audio.play(crit ? 'battle_crit' : 'battle_hit');
        Particles.emit(window.innerWidth * 0.3, window.innerHeight * 0.45, 'hit');
        Particles.flash('#ff000055', 0.25, 300);
      }
    }

    this._updateHPBars();

    setTimeout(() => {
      if (p.hp <= 0) {
        this._endBattle(false);
      } else {
        s.turn = 'player';
        this._setTurnIndicator('player');
        this._renderSkills();
      }
      this._busy = false;
    }, 400);
  }

  // ── Damage formula ────────────────────────────────────────────
  _calcDamage(attacker, defender, skill) {
    if (skill.mult === 0) return 0;
    const effDef = defender.def * (1 - skill.ignoreDef);
    const raw    = attacker.atk * skill.mult - effDef;
    const variance = 0.85 + Math.random() * 0.3;
    return Math.max(1, Math.floor(raw * variance));
  }

  // ── Battle log ────────────────────────────────────────────────
  _addLog(type, msg) {
    const box  = document.getElementById('battle-log');
    const item = document.createElement('div');
    item.className = 'battle-log-item ' +
      { player: 'blog-player', enemy: 'blog-enemy', system: 'blog-system', crit: 'blog-crit' }[type];
    item.textContent = msg;
    box.prepend(item);
    if (box.children.length > 20) box.lastChild.remove();
  }

  _disableSkills() {
    document.querySelectorAll('.skill-btn').forEach(b => b.disabled = true);
  }

  // ── Flee ──────────────────────────────────────────────────────
  flee() {
    if (!this._state || this._state.ended) return;
    this._endBattle(false, true);
  }

  // ── End battle ────────────────────────────────────────────────
  _endBattle(win, fled = false) {
    this._state.ended = true;
    this._disableSkills();
    document.getElementById('btn-flee').disabled = true;

    const s  = this._state;
    const p  = Core.player;

    if (win) {
      p.pvp.wins++;
      p.pvp.rating = Math.min(9999, p.pvp.rating + Math.floor(20 + Math.random() * 15));
      p.lua += s.reward;
      p.totalLuaEarned += s.reward;
      Audio.play('battle_victory');
      Particles.emit(window.innerWidth / 2, window.innerHeight / 2, 'victory');
    } else {
      p.pvp.losses++;
      p.pvp.rating = Math.max(100, p.pvp.rating - Math.floor(10 + Math.random() * 10));
      Audio.play('battle_defeat');
    }

    Core.save();
    Core.checkAchievements();
    UI.refreshHUD();

    setTimeout(() => this._showBattleResult(win, fled, s.reward), 600);
  }

  // ── Result modal ──────────────────────────────────────────────
  _showBattleResult(win, fled, reward) {
    const s = this._state;
    const body = document.createElement('div');
    body.className = 'battle-result';
    body.innerHTML = `
      <div class="battle-result-box">
        <div class="br-trophy">${win ? '🏆' : (fled ? '🏃' : '💀')}</div>
        <div class="br-title ${win ? 'br-victory' : 'br-defeat'}">
          ${win ? '승리!' : (fled ? '전투 포기' : '패배...')}
        </div>
        ${win ? `<div class="br-reward">+${fmtNum(reward)} 💎 Lua 획득!</div>` : `<div class="br-reward" style="color:var(--text-sm)">보상 없음</div>`}
        <div class="br-stats">
          <div class="br-stat">
            <div class="br-stat-label">승리</div>
            <div class="br-stat-value" style="color:var(--green)">${Core.player.pvp.wins}</div>
          </div>
          <div class="br-stat">
            <div class="br-stat-label">패배</div>
            <div class="br-stat-value" style="color:var(--red)">${Core.player.pvp.losses}</div>
          </div>
          <div class="br-stat">
            <div class="br-stat-label">레이팅</div>
            <div class="br-stat-value" style="color:var(--accent)">${Core.player.pvp.rating}</div>
          </div>
          <div class="br-stat">
            <div class="br-stat-label">보유 루아</div>
            <div class="br-stat-value" style="color:var(--accent)">${fmtNum(Core.player.lua)}</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button class="btn btn-primary" id="br-rematch">다시 대결</button>
          <button class="btn btn-ghost"   id="br-lobby">로비로</button>
        </div>
      </div>
    `;
    document.body.appendChild(body);

    body.querySelector('#br-lobby').addEventListener('click', () => {
      body.remove();
      this.showMatchmaking();
    });
    body.querySelector('#br-rematch').addEventListener('click', () => {
      body.remove();
      this.startBattle(s.npc);
    });
  }
}

const Battle = new BattleSystem();
