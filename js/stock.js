'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Stock Market System
// ─────────────────────────────────────────────────────────────

class StockMarket {
  constructor() {
    this._updateInterval = null;
    this._chartCanvases  = {};
  }

  start() {
    this._tickPrices(); // immediate first tick
    this._updateInterval = setInterval(() => this._tickPrices(), 30000);
  }

  stop() {
    if (this._updateInterval) clearInterval(this._updateInterval);
  }

  // ── Price simulation: geometric Brownian motion ───────────────
  _tickPrices() {
    const stocks = Core.stocks;
    for (const stock of stocks) {
      const drift      = stock.trend;
      const sigma      = stock.volatility;
      const dt         = 1;
      const Z          = this._randNorm();
      const change     = Math.exp((drift - 0.5 * sigma * sigma) * dt + sigma * Math.sqrt(dt) * Z);
      const newPrice   = Math.max(10, Math.round(stock.price * change));

      // Mean-reversion pull toward basePrice (prevents infinite drift)
      const pull       = (stock.basePrice - newPrice) * 0.005;
      stock.price      = Math.max(10, Math.round(newPrice + pull));

      // Record history (keep last 50 ticks)
      const hist = Core.stockHistory[stock.id] ??= [];
      hist.push(stock.price);
      if (hist.length > 50) hist.shift();
    }

    Core.save();
    if (document.getElementById('screen-stock').classList.contains('active')) {
      this.renderStockList();
    }
  }

  // Box-Muller normal distribution
  _randNorm() {
    let u, v;
    do { u = Math.random(); } while (u === 0);
    v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // ── Render stock list ─────────────────────────────────────────
  renderStockList() {
    const container = document.getElementById('stock-list');
    const stocks    = Core.stocks;
    const portfolio = Core.portfolio;

    container.innerHTML = stocks.map(stock => {
      const hist   = Core.stockHistory[stock.id] || [];
      const prev   = hist.length >= 2 ? hist[hist.length - 2] : stock.price;
      const change = stock.price - prev;
      const pct    = prev > 0 ? ((change / prev) * 100).toFixed(2) : '0.00';
      const up     = change >= 0;
      const held   = portfolio[stock.id] || 0;

      return `
        <div class="stock-item" data-stock-id="${stock.id}">
          <div class="stock-item-top">
            <div>
              <div class="stock-symbol">${stock.symbol}</div>
              <div class="stock-name">${stock.name}${held > 0 ? ` <span style="color:var(--accent);font-size:0.68rem">(${held}주 보유)</span>` : ''}</div>
            </div>
            <div style="text-align:right">
              <div class="stock-price">${fmtNum(stock.price)}</div>
              <div class="stock-change ${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(change)} (${up ? '+' : ''}${pct}%)</div>
            </div>
          </div>
          <canvas class="chart-canvas stock-mini-chart" id="chart-${stock.id}" height="40"></canvas>
        </div>
      `;
    }).join('');

    // Draw mini charts
    stocks.forEach(stock => {
      const canvas = document.getElementById(`chart-${stock.id}`);
      if (canvas) this._drawMiniChart(canvas, Core.stockHistory[stock.id] || []);
    });

    // Bind click → trade modal
    container.querySelectorAll('.stock-item').forEach(item => {
      item.addEventListener('click', () => {
        const id    = parseInt(item.dataset.stockId);
        const stock = stocks.find(s => s.id === id);
        if (stock) this.showTradeModal(stock);
      });
    });

    // Portfolio summary
    this._updatePortfolioHeader();
  }

  // ── Mini sparkline chart ───────────────────────────────────────
  _drawMiniChart(canvas, history) {
    if (history.length < 2) return;
    const ctx    = canvas.getContext('2d');
    const w      = canvas.offsetWidth || canvas.parentElement.offsetWidth;
    const h      = 40;
    canvas.width  = w;
    canvas.height = h;

    const min  = Math.min(...history);
    const max  = Math.max(...history);
    const rng  = max - min || 1;
    const last = history[history.length - 1];
    const prev = history[0];
    const up   = last >= prev;

    const toX = i  => (i / (history.length - 1)) * w;
    const toY = v  => h - ((v - min) / rng) * (h - 6) - 3;

    ctx.clearRect(0, 0, w, h);

    // Fill
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, up ? 'rgba(34,197,94,0.3)'   : 'rgba(239,68,68,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.beginPath();
    ctx.moveTo(toX(0), h);
    history.forEach((v, i) => ctx.lineTo(toX(i), toY(v)));
    ctx.lineTo(toX(history.length - 1), h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.strokeStyle = up ? '#22c55e' : '#ef4444';
    ctx.lineWidth   = 1.5;
    history.forEach((v, i) => {
      if (i === 0) ctx.moveTo(toX(i), toY(v));
      else ctx.lineTo(toX(i), toY(v));
    });
    ctx.stroke();
  }

  // ── Portfolio header ──────────────────────────────────────────
  _updatePortfolioHeader() {
    const stocks    = Core.stocks;
    const portfolio = Core.portfolio;
    let totalValue = 0;
    let totalCost  = 0;

    for (const [idStr, qty] of Object.entries(portfolio)) {
      if (qty <= 0) continue;
      const id    = parseInt(idStr);
      const stock = stocks.find(s => s.id === id);
      if (!stock) continue;
      totalValue += stock.price * qty;
      // Estimate cost as base price (simplified)
      totalCost  += stock.basePrice * qty;
    }

    const pnl = totalValue - totalCost;
    document.getElementById('portfolio-value').textContent = `${fmtNum(totalValue)} Lua`;

    const pnlEl = document.getElementById('portfolio-pnl');
    if (totalCost === 0) {
      pnlEl.textContent = '—';
      pnlEl.className   = 'portfolio-pnl';
    } else {
      const pnlPct = ((pnl / totalCost) * 100).toFixed(2);
      pnlEl.textContent = `${pnl >= 0 ? '+' : ''}${fmtNum(pnl)} (${pnl >= 0 ? '+' : ''}${pnlPct}%)`;
      pnlEl.className   = `portfolio-pnl ${pnl >= 0 ? 'pnl-pos' : 'pnl-neg'}`;
    }
  }

  // ── Trade modal ───────────────────────────────────────────────
  showTradeModal(stock) {
    const hist    = Core.stockHistory[stock.id] || [];
    const prev    = hist.length >= 2 ? hist[hist.length - 2] : stock.price;
    const change  = stock.price - prev;
    const pct     = prev > 0 ? ((change / prev) * 100).toFixed(2) : '0.00';
    const up      = change >= 0;
    const held    = Core.portfolio[stock.id] || 0;
    const maxBuy  = Math.floor(Core.player.lua / stock.price);

    const body = `
      <div class="stock-detail-info">
        <div class="sd-cell"><div class="sd-label">현재가</div><div class="sd-value">${fmtNum(stock.price)} Lua</div></div>
        <div class="sd-cell"><div class="sd-label">등락</div><div class="sd-value ${up ? 'pnl-pos' : 'pnl-neg'}">${up?'▲':'▼'} ${Math.abs(pct)}%</div></div>
        <div class="sd-cell"><div class="sd-label">보유 주식</div><div class="sd-value">${held}주</div></div>
        <div class="sd-cell"><div class="sd-label">최대 구매</div><div class="sd-value">${maxBuy}주</div></div>
      </div>
      <canvas id="modal-chart" class="chart-canvas" style="height:80px"></canvas>
      <div class="trade-input-row" style="margin-top:16px">
        <input type="number" class="qty-input" id="trade-qty" min="1" max="${Math.max(maxBuy, held)}" value="1" placeholder="수량">
      </div>
      <div id="trade-total" style="text-align:center;font-size:0.85rem;color:var(--text-sm);margin-bottom:12px">
        총 금액: ${fmtNum(stock.price)} Lua
      </div>
      <div class="trade-btn-row">
        <button class="btn btn-primary" id="btn-buy" ${maxBuy < 1 ? 'disabled' : ''}>매수 (Buy)</button>
        <button class="btn btn-danger"  id="btn-sell" ${held < 1 ? 'disabled' : ''}>매도 (Sell)</button>
      </div>
    `;

    UI.showModal(`${stock.name} (${stock.symbol})`, body);

    // Draw chart in modal
    const mChart = document.getElementById('modal-chart');
    if (mChart && hist.length > 1) {
      mChart.width  = mChart.offsetWidth || 300;
      mChart.height = 80;
      this._drawMiniChart(mChart, hist);
    }

    // Update total on qty change
    const qtyInput = document.getElementById('trade-qty');
    qtyInput.addEventListener('input', () => {
      const qty = parseInt(qtyInput.value) || 1;
      document.getElementById('trade-total').textContent = `총 금액: ${fmtNum(qty * stock.price)} Lua`;
    });

    document.getElementById('btn-buy').addEventListener('click', () => {
      this.executeTrade('buy', stock, parseInt(qtyInput.value) || 1);
    });
    document.getElementById('btn-sell').addEventListener('click', () => {
      this.executeTrade('sell', stock, parseInt(qtyInput.value) || 1);
    });
  }

  // ── Execute trade ─────────────────────────────────────────────
  executeTrade(action, stock, qty) {
    if (qty < 1 || isNaN(qty)) {
      UI.notify('수량 오류', '1 이상의 수량을 입력하세요', 'error'); return;
    }

    const p    = Core.player;
    const port = Core.portfolio;

    if (action === 'buy') {
      const total = stock.price * qty;
      if (p.lua < total) { UI.notify('루아 부족', `${fmtNum(total)} Lua 필요`, 'error'); return; }
      p.lua       -= total;
      port[stock.id] = (port[stock.id] || 0) + qty;
      Audio.play('stock_buy');
      UI.notify('매수 완료', `${stock.symbol} ${qty}주 구매 (-${fmtNum(total)} Lua)`, 'success');
    } else {
      const held = port[stock.id] || 0;
      if (held < qty) { UI.notify('보유 부족', `${held}주만 보유 중`, 'error'); return; }
      const total   = stock.price * qty;
      p.lua        += total;
      p.totalLuaEarned += total;
      port[stock.id] -= qty;
      if (port[stock.id] <= 0) delete port[stock.id];
      Audio.play('stock_sell');
      UI.notify('매도 완료', `${stock.symbol} ${qty}주 판매 (+${fmtNum(total)} Lua)`, 'success');
    }

    Core.save();
    Core.checkAchievements();
    UI.closeModal();
    UI.refreshHUD();
    this.renderStockList();
  }
}

const Market = new StockMarket();
