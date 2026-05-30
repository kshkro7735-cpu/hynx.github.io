/**
 * SK Hynix Stock Simulator - Game Logic and Render Engine
 * Fully Client-Side. No external dependencies.
 * Refocused on Investor / Trader decisions (Buy, Sell, Hold).
 */

// ==========================================
// 1. Web Audio API Sound Synthesizer
// ==========================================
class SoundSynthesizer {
    constructor() {
        this.ctx = null;
        this.enabled = false;
    }

    init() {
        if (!this.ctx) {
            try {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                this.enabled = true;
                this.showToast("사운드가 활성화되었습니다.", "info");
            } catch (e) {
                console.error("Web Audio API not supported", e);
            }
        }
    }

    toggle() {
        if (!this.ctx) {
            this.init();
            return this.enabled;
        }
        this.enabled = !this.enabled;
        this.showToast(this.enabled ? "사운드 ON" : "사운드 OFF", "info");
        return this.enabled;
    }

    playTone(freqStart, freqEnd, duration, type = 'sine', volume = 0.1) {
        if (!this.enabled || !this.ctx) return;
        
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
        }

        gainNode.gain.setValueAtTime(volume, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gainNode);
        gainNode.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + duration);
    }

    playClick() {
        this.playTone(600, 300, 0.08, 'sine', 0.08);
    }

    playBuy() {
        if (!this.enabled) return;
        this.init();
        this.playTone(523.25, 1046.50, 0.15, 'triangle', 0.12);
        setTimeout(() => {
            this.playTone(783.99, 1318.51, 0.25, 'sine', 0.1);
        }, 80);
    }

    playSell() {
        this.playTone(600, 150, 0.3, 'triangle', 0.1);
    }

    playPriceUp() {
        if (!this.enabled) return;
        this.playTone(440, 554.37, 0.1, 'sine', 0.08);
        setTimeout(() => this.playTone(554.37, 659.25, 0.1, 'sine', 0.08), 80);
        setTimeout(() => this.playTone(659.25, 880, 0.25, 'sine', 0.1), 160);
    }

    playPriceDown() {
        this.playTone(330, 220, 0.4, 'sine', 0.12);
    }

    playEnding() {
        if (!this.enabled) return;
        const tones = [523.25, 659.25, 783.99, 1046.50, 1318.51];
        tones.forEach((t, i) => {
            setTimeout(() => {
                this.playTone(t, t * 1.05, 0.4, 'triangle', 0.08);
            }, i * 150);
        });
    }

    playGameOver() {
        if (!this.enabled) return;
        this.playTone(293.66, 146.83, 0.6, 'sawtooth', 0.1);
        setTimeout(() => this.playTone(349.23, 174.61, 0.6, 'sawtooth', 0.08), 150);
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `<span>📢</span> ${message}`;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 2500);
    }
}

// ==========================================
// 2. Custom Canvas Chart Renderer
// ==========================================
class ChartRenderer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.data = [];
        this.decisions = [];
        this.hoverIndex = -1;

        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseleave', () => this.handleMouseLeave());
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.width = rect.width;
        this.height = rect.height;
        this.draw();
    }

    setData(data, decisions = []) {
        this.data = data;
        this.decisions = decisions;
        this.draw();
    }

    handleMouseMove(e) {
        if (this.data.length === 0) return;
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        
        const paddingLeft = 65;
        const paddingRight = 20;
        const usableWidth = this.width - paddingLeft - paddingRight;
        
        const stepX = usableWidth / (this.data.length - 1 || 1);
        let closestIdx = Math.round((mouseX - paddingLeft) / stepX);
        closestIdx = Math.max(0, Math.min(this.data.length - 1, closestIdx));

        if (closestIdx !== this.hoverIndex) {
            this.hoverIndex = closestIdx;
            this.draw();
            this.showTooltip(e.clientX, e.clientY, closestIdx);
        }
    }

    handleMouseLeave() {
        this.hoverIndex = -1;
        this.draw();
        const tooltip = document.getElementById('chart-tooltip');
        if (tooltip) tooltip.style.display = 'none';
    }

    showTooltip(clientX, clientY, index) {
        const tooltip = document.getElementById('chart-tooltip');
        if (!tooltip) return;

        const val = this.data[index];
        const isUp = index === 0 ? true : val >= this.data[index - 1];
        const colorClass = isUp ? 'trend-up' : 'trend-down';
        
        const decision = this.decisions.find(d => d.dataIndex === index);
        const decisionText = decision ? `<div style="color:var(--color-accent);margin-top:4px;font-weight:600;">⚡ ${decision.title}<br>↳ [${decision.choiceText}]</div>` : '';

        tooltip.style.display = 'block';
        tooltip.innerHTML = `
            <div class="chart-tooltip-date">Day ${index + 1}</div>
            <div class="chart-tooltip-price ${colorClass}">${val.toLocaleString()} 원</div>
            ${decisionText}
        `;
        
        const tooltipRect = tooltip.getBoundingClientRect();
        tooltip.style.left = `${clientX - tooltipRect.width / 2}px`;
        tooltip.style.top = `${clientY - tooltipRect.height - 15}px`;
    }

    draw() {
        this.ctx.clearRect(0, 0, this.width, this.height);
        if (this.data.length === 0) return;

        const paddingTop = 30;
        const paddingBottom = 30;
        const paddingLeft = 75;
        const paddingRight = 20;
        const usableWidth = this.width - paddingLeft - paddingRight;
        const usableHeight = this.height - paddingTop - paddingBottom;

        let minVal = Math.min(...this.data);
        let maxVal = Math.max(...this.data);
        const margin = (maxVal - minVal) * 0.15 || 100000;
        minVal = Math.max(0, minVal - margin);
        maxVal = maxVal + margin;

        const getX = (index) => paddingLeft + (index / (this.data.length - 1 || 1)) * usableWidth;
        const getY = (val) => paddingTop + usableHeight - ((val - minVal) / (maxVal - minVal)) * usableHeight;

        // 1. Draw Grid Lines & Y-Axis Labels
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        this.ctx.lineWidth = 1;
        this.ctx.fillStyle = '#64748b';
        this.ctx.font = '10px Outfit, sans-serif';
        this.ctx.textAlign = 'right';
        this.ctx.textBaseline = 'middle';

        const yTicks = 5;
        for (let i = 0; i < yTicks; i++) {
            const val = minVal + (i / (yTicks - 1)) * (maxVal - minVal);
            const y = getY(val);
            
            this.ctx.beginPath();
            this.ctx.moveTo(paddingLeft, y);
            this.ctx.lineTo(this.width - paddingRight, y);
            this.ctx.stroke();

            // Display in 만원 units if values are large
            const labelText = val >= 10000 ? `${(val / 10000).toFixed(0)}만` : Math.round(val).toLocaleString();
            this.ctx.fillText(labelText, paddingLeft - 10, y);
        }

        // 2. Draw Start Price Line
        const startPrice = this.data[0];
        const startY = getY(startPrice);
        this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        this.ctx.setLineDash([4, 4]);
        this.ctx.beginPath();
        this.ctx.moveTo(paddingLeft, startY);
        this.ctx.lineTo(this.width - paddingRight, startY);
        this.ctx.stroke();
        this.ctx.setLineDash([]);

        // 3. Draw Price Trend Path
        const pathColor = this.data[this.data.length - 1] >= startPrice ? '#ff4d4d' : '#3b82f6';
        const pathGlow = this.data[this.data.length - 1] >= startPrice ? 'rgba(255, 77, 77, 0.2)' : 'rgba(59, 130, 246, 0.2)';

        // Fill Gradient Under Curve
        const grad = this.ctx.createLinearGradient(0, paddingTop, 0, this.height - paddingBottom);
        grad.addColorStop(0, pathGlow);
        grad.addColorStop(1, 'rgba(9, 13, 22, 0.0)');
        
        this.ctx.fillStyle = grad;
        this.ctx.beginPath();
        this.ctx.moveTo(getX(0), getY(this.data[0]));
        for (let i = 1; i < this.data.length; i++) {
            this.ctx.lineTo(getX(i), getY(this.data[i]));
        }
        this.ctx.lineTo(getX(this.data.length - 1), this.height - paddingBottom);
        this.ctx.lineTo(getX(0), this.height - paddingBottom);
        this.ctx.closePath();
        this.ctx.fill();

        // Stroke line with glow
        this.ctx.shadowBlur = 8;
        this.ctx.shadowColor = pathColor;
        this.ctx.strokeStyle = pathColor;
        this.ctx.lineWidth = 2.5;
        this.ctx.beginPath();
        this.ctx.moveTo(getX(0), getY(this.data[0]));
        for (let i = 1; i < this.data.length; i++) {
            this.ctx.lineTo(getX(i), getY(this.data[i]));
        }
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;

        // 4. Draw Decision Point Markers
        this.decisions.forEach((dec) => {
            if (dec.dataIndex < this.data.length) {
                const x = getX(dec.dataIndex);
                const y = getY(this.data[dec.dataIndex]);
                
                this.ctx.fillStyle = '#10b981';
                this.ctx.strokeStyle = '#090d16';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.arc(x, y, 6, 0, 2 * Math.PI);
                this.ctx.fill();
                this.ctx.stroke();

                this.ctx.fillStyle = '#10b981';
                this.ctx.font = 'bold 9px Outfit, sans-serif';
                this.ctx.textAlign = 'center';
                this.ctx.fillText(`S${dec.id}`, x, y - 10);
            }
        });

        // 5. Draw Hover Cursor
        if (this.hoverIndex !== -1 && this.hoverIndex < this.data.length) {
            const x = getX(this.hoverIndex);
            const y = getY(this.data[this.hoverIndex]);

            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
            this.ctx.setLineDash([3, 3]);
            this.ctx.beginPath();
            this.ctx.moveTo(x, paddingTop);
            this.ctx.lineTo(x, this.height - paddingBottom);
            this.ctx.stroke();
            this.ctx.setLineDash([]);

            this.ctx.fillStyle = pathColor;
            this.ctx.strokeStyle = '#ffffff';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.arc(x, y, 6, 0, 2 * Math.PI);
            this.ctx.fill();
            this.ctx.stroke();
        }
    }
}

// ==========================================
// 3. Core Game Engine
// ==========================================
class GameEngine {
    constructor() {
        this.sound = new SoundSynthesizer();
        this.chart = new ChartRenderer('stock-canvas');

        // Game states
        this.currentScenarioIndex = 0;
        this.stockPrice = 2333000; // Today's SK Hynix Price (May 2026 level)
        this.seedCapital = 100000000; // 100 million KRW
        
        // Initial Position: 20 Shares + remaining cash = 100,000,000 KRW
        this.shares = 20;
        this.avgBuyPrice = 2333000;
        this.cash = this.seedCapital - (this.shares * this.avgBuyPrice); // 53,340,000 KRW

        this.stockHistory = [];
        this.decisionHistory = [];
        this.fgIndex = 50; // Fear & Greed Index (0 to 100)

        this.selectedOptionIndex = -1;
        this.buySlider = document.getElementById('buy-slider');
        this.sellSlider = document.getElementById('sell-slider');

        // Generate pre-game history ending at 2,333,000 KRW
        this.generatePreGameHistory();

        // Bind layout actions and load local saves
        this.bindEvents();
        this.loadGame();
        this.updateUI();
    }

    generatePreGameHistory() {
        let price = 2150000;
        this.stockHistory = [];
        const length = 20;
        
        // Create a walk that ends precisely at today's stock price
        for (let i = 0; i < length - 1; i++) {
            const progress = i / (length - 1);
            const trend = 2150000 + (2333000 - 2150000) * progress;
            const noise = (Math.random() - 0.48) * 45000;
            this.stockHistory.push(Math.round(trend + noise));
        }
        this.stockHistory.push(2333000);
        this.stockPrice = 2333000;
    }

    bindEvents() {
        const muteBtn = document.getElementById('btn-sound-toggle');
        if (muteBtn) {
            muteBtn.addEventListener('click', () => {
                const active = this.sound.toggle();
                const icon = muteBtn.querySelector('.sound-icon');
                if (icon) icon.textContent = active ? '🔊' : '🔇';
            });
        }

        const resetBtn = document.getElementById('btn-reset');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (confirm("정말로 게임을 초기화하고 처음부터 다시 시작하시겠습니까?")) {
                    this.resetGame();
                }
            });
        }

        // Trading Panel triggers
        const btnBuyMax = document.getElementById('btn-buy-max');
        const btnBuy50 = document.getElementById('btn-buy-50');
        const btnBuy25 = document.getElementById('btn-buy-25');
        const btnBuy10 = document.getElementById('btn-buy-10');

        const btnSellMax = document.getElementById('btn-sell-max');
        const btnSell50 = document.getElementById('btn-sell-50');
        const btnSell25 = document.getElementById('btn-sell-25');
        const btnSell10 = document.getElementById('btn-sell-10');

        const btnExecuteBuy = document.getElementById('btn-execute-buy');
        const btnExecuteSell = document.getElementById('btn-execute-sell');

        if (this.buySlider) {
            this.buySlider.addEventListener('input', (e) => {
                this.updateBuyPreview(parseFloat(e.target.value));
            });
        }
        if (btnBuyMax) btnBuyMax.addEventListener('click', () => this.setBuySliderPercent(100));
        if (btnBuy50) btnBuy50.addEventListener('click', () => this.setBuySliderPercent(50));
        if (btnBuy25) btnBuy25.addEventListener('click', () => this.setBuySliderPercent(25));
        if (btnBuy10) btnBuy10.addEventListener('click', () => this.setBuySliderPercent(10));
        if (btnExecuteBuy) {
            btnExecuteBuy.addEventListener('click', () => {
                this.sound.playClick();
                this.executeBuy();
            });
        }

        if (this.sellSlider) {
            this.sellSlider.addEventListener('input', (e) => {
                this.updateSellPreview(parseFloat(e.target.value));
            });
        }
        if (btnSellMax) btnSellMax.addEventListener('click', () => this.setSellSliderPercent(100));
        if (btnSell50) btnSell50.addEventListener('click', () => this.setSellSliderPercent(50));
        if (btnSell25) btnSell25.addEventListener('click', () => this.setSellSliderPercent(25));
        if (btnSell10) btnSell10.addEventListener('click', () => this.setSellSliderPercent(10));
        if (btnExecuteSell) {
            btnExecuteSell.addEventListener('click', () => {
                this.sound.playClick();
                this.executeSell();
            });
        }

        const btnCloseModal = document.getElementById('btn-close-modal');
        if (btnCloseModal) {
            btnCloseModal.addEventListener('click', () => {
                this.sound.playClick();
                document.getElementById('modal-overlay').classList.remove('active');
                
                if (this.currentScenarioIndex >= SCENARIOS.length) {
                    this.showEnding();
                } else {
                    this.renderScenario();
                    this.saveGame();
                }
            });
        }

        const btnEndingRestart = document.getElementById('btn-ending-restart');
        if (btnEndingRestart) {
            btnEndingRestart.addEventListener('click', () => {
                this.sound.playClick();
                document.getElementById('ending-overlay').classList.remove('active');
                this.resetGame();
            });
        }
    }

    setBuySliderPercent(pct) {
        this.sound.playClick();
        if (this.buySlider) {
            this.buySlider.value = pct;
            this.updateBuyPreview(pct);
        }
    }

    setSellSliderPercent(pct) {
        this.sound.playClick();
        if (this.sellSlider) {
            this.sellSlider.value = pct;
            this.updateSellPreview(pct);
        }
    }

    updateBuyPreview(percentage) {
        const cost = this.cash * (percentage / 100);
        const qty = Math.floor(cost / this.stockPrice);
        const totalCost = qty * this.stockPrice;

        document.getElementById('buy-pct-text').textContent = `${percentage}%`;
        document.getElementById('buy-qty-preview').textContent = `${qty.toLocaleString()} 주`;
        document.getElementById('buy-cost-preview').textContent = `${Math.round(totalCost).toLocaleString()} 원`;
        
        const btn = document.getElementById('btn-execute-buy');
        if (btn) btn.disabled = qty <= 0;
    }

    updateSellPreview(percentage) {
        const qty = Math.floor(this.shares * (percentage / 100));
        const totalEarnings = qty * this.stockPrice;

        document.getElementById('sell-pct-text').textContent = `${percentage}%`;
        document.getElementById('sell-qty-preview').textContent = `${qty.toLocaleString()} 주`;
        document.getElementById('sell-earnings-preview').textContent = `${Math.round(totalEarnings).toLocaleString()} 원`;
        
        const btn = document.getElementById('btn-execute-sell');
        if (btn) btn.disabled = qty <= 0;
    }

    executeBuy() {
        const percentage = parseFloat(this.buySlider.value);
        const targetCost = this.cash * (percentage / 100);
        const qty = Math.floor(targetCost / this.stockPrice);
        const actualCost = qty * this.stockPrice;

        if (qty <= 0 || actualCost > this.cash) {
            alert("매수할 수 있는 자금이 부족합니다.");
            return;
        }

        const prevTotalCost = this.shares * this.avgBuyPrice;
        const newTotalCost = prevTotalCost + actualCost;
        this.shares += qty;
        this.avgBuyPrice = this.shares > 0 ? Math.round(newTotalCost / this.shares) : 0;
        this.cash -= actualCost;

        this.sound.playBuy();
        this.sound.showToast(`[매수 완료] SK하이닉스 ${qty}주 매수`, "up");
        
        this.buySlider.value = 0;
        this.updateBuyPreview(0);
        this.updateUI();
        this.saveGame();
    }

    executeSell() {
        const percentage = parseFloat(this.sellSlider.value);
        const qty = Math.floor(this.shares * (percentage / 100));
        const actualEarnings = qty * this.stockPrice;

        if (qty <= 0 || qty > this.shares) {
            alert("매도할 수 있는 주식이 부족합니다.");
            return;
        }

        this.shares -= qty;
        if (this.shares === 0) {
            this.avgBuyPrice = 0;
        }
        this.cash += actualEarnings;

        this.sound.playSell();
        this.sound.showToast(`[매도 완료] SK하이닉스 ${qty}주 매도`, "down");

        this.sellSlider.value = 0;
        this.updateSellPreview(0);
        this.updateUI();
        this.saveGame();
    }

    makeChoice(optionIdx) {
        if (this.currentScenarioIndex >= SCENARIOS.length) return;
        this.sound.playClick();
        
        const scenario = SCENARIOS[this.currentScenarioIndex];
        const option = scenario.options[optionIdx];
        const choiceType = option.type; // "BUY", "SELL", or "HOLD"

        const previousPrice = this.stockPrice;
        const initialAsset = this.cash + (this.shares * previousPrice);

        // 1. Execute Investor Transaction prior to price movement
        let transactionText = "";
        let tradedQty = 0;
        let executionCost = 0;

        if (choiceType === "BUY") {
            const budget = this.cash * 0.5; // 50% cash allocation
            tradedQty = Math.floor(budget / previousPrice);
            executionCost = tradedQty * previousPrice;
            
            if (tradedQty > 0) {
                const prevCost = this.shares * this.avgBuyPrice;
                this.shares += tradedQty;
                this.avgBuyPrice = Math.round((prevCost + executionCost) / this.shares);
                this.cash -= executionCost;
                transactionText = `${previousPrice.toLocaleString()}원에 ${tradedQty}주 매수 완료 (예수금 50% 투입)`;
            } else {
                transactionText = "매수 자금 부족으로 주문 체결 불가 (관망 처리)";
            }
        } else if (choiceType === "SELL") {
            tradedQty = Math.floor(this.shares * 0.5); // 50% holding allocation
            executionCost = tradedQty * previousPrice;
            
            if (tradedQty > 0) {
                this.shares -= tradedQty;
                if (this.shares === 0) this.avgBuyPrice = 0;
                this.cash += executionCost;
                transactionText = `${previousPrice.toLocaleString()}원에 ${tradedQty}주 매도 완료 (보유 비중 50% 처분)`;
            } else {
                transactionText = "보유 주식수 부족으로 매도 체결 불가 (관망 처리)";
            }
        } else {
            transactionText = "포지션 유지 선택 (매매 체결 없음)";
        }

        // 2. Queue timeline mark
        const targetIndex = this.stockHistory.length + 9;
        this.decisionHistory.push({
            id: scenario.id,
            dataIndex: targetIndex,
            title: scenario.title,
            choiceText: option.actionText
        });

        // 3. Probabilistic Outcome Determination based on Fear & Greed Index
        const isBull = Math.random() < (this.fgIndex / 100);
        const impactRate = isBull ? scenario.bullImpact : scenario.bearImpact;
        const outcomeObj = isBull ? scenario.bullOutcome : scenario.bearOutcome;

        // Calculate target stock price
        const targetPrice = Math.round(previousPrice * (1 + impactRate));

        // Shift Fear & Greed Index based on result
        if (isBull) {
            this.fgIndex = Math.min(100, this.fgIndex + Math.floor(Math.random() * 8) + 8); // +8 to +15
        } else {
            this.fgIndex = Math.max(0, this.fgIndex - (Math.floor(Math.random() * 8) + 8)); // -8 to -15
        }

        // 4. Run price transition daily crawl animation
        this.animatePriceTransition(previousPrice, targetPrice, option, scenario, choiceType, transactionText, initialAsset, outcomeObj, impactRate);
    }

    animatePriceTransition(start, end, option, scenario, choiceType, transactionText, initialAsset, outcomeObj, impactRate) {
        const steps = 10;
        let step = 0;
        
        // Lock UI controls
        const buttons = document.querySelectorAll('.prop-option, .btn-action');
        buttons.forEach(b => b.disabled = true);

        const interval = setInterval(() => {
            step++;
            const progress = step / steps;
            const interpolation = start + (end - start) * progress;
            const noise = (Math.random() - 0.5) * ((end - start) * 0.05 + 5000);
            
            let dailyPrice = Math.round(interpolation + noise);
            if (step === steps) {
                dailyPrice = end;
            }
            
            this.stockHistory.push(dailyPrice);
            this.stockPrice = dailyPrice;
            
            this.chart.setData(this.stockHistory, this.decisionHistory);
            this.updateBasicStats();

            if (step >= steps) {
                clearInterval(interval);
                
                const up = end >= start;
                if (up) {
                    this.sound.playPriceUp();
                } else {
                    this.sound.playPriceDown();
                }

                this.currentScenarioIndex++;
                this.showNewsFlash(scenario, option, start, end, choiceType, transactionText, initialAsset, outcomeObj, impactRate);
                
                buttons.forEach(b => b.disabled = false);
            }
        }, 100);
    }

    showNewsFlash(scenario, option, startPrice, endPrice, choiceType, transactionText, initialAsset, outcomeObj, impactRate) {
        const pct = (impactRate * 100).toFixed(1);
        const sign = impactRate >= 0 ? '+' : '';
        const pctClass = impactRate >= 0 ? 'plus' : 'minus';

        // Read customized results database text
        const outcome = outcomeObj;
        const outcomeDesc = outcome.results[choiceType] || "시장 심리가 자산에 영향을 미쳤습니다.";

        document.getElementById('modal-news-tag').textContent = `속보: ${scenario.tag}`;
        document.getElementById('modal-headline').textContent = outcome.headline;
        
        // Calculate new asset status
        const finalAsset = this.cash + (this.shares * endPrice);
        const profitLoss = finalAsset - initialAsset;
        const profitLossPct = (profitLoss / initialAsset * 100).toFixed(2);
        const profitClass = profitLoss >= 0 ? 'plus' : 'minus';
        
        document.getElementById('modal-desc').innerHTML = `
            <div style="margin-bottom:12px; padding:10px; background:rgba(255,255,255,0.03); border-radius:8px; border-left:3px solid var(--color-accent);">
                <strong>나의 매매 행동:</strong> ${transactionText}
            </div>
            <div style="margin-bottom:12px; line-height: 1.5; color: var(--color-text-primary);">
                ${outcome.desc}
            </div>
            <div style="margin-bottom:14px; padding:10px; background:rgba(255,255,255,0.02); border-radius:8px; font-size:0.9rem; line-height: 1.4; color: var(--color-text-secondary);">
                <strong>결과 분석:</strong> ${outcomeDesc}
            </div>
            <div style="padding:10px; background:rgba(0,0,0,0.2); border-radius:8px; display:flex; justify-content:space-between; font-size:0.9rem;">
                <span style="color:var(--color-text-secondary);">선택 직후 내 계좌 변동:</span>
                <strong class="impact-value ${profitClass}">${profitLoss >= 0 ? '+' : ''}${Math.round(profitLoss).toLocaleString()}원 (${profitLoss >= 0 ? '+' : ''}${profitLossPct}%)</strong>
            </div>
        `;
        
        // Price change flash
        document.getElementById('impact-stock').className = `impact-value ${pctClass}`;
        document.getElementById('impact-stock').textContent = `${sign}${pct}%`;

        // Render Action Log
        this.addHistoryLog(scenario.date, option.actionText, outcome.headline, endPrice);

        // Active
        document.getElementById('modal-overlay').classList.add('active');
        this.updateUI();
    }

    addHistoryLog(date, actionLabel, headline, finalPrice) {
        const list = document.getElementById('history-log-list');
        if (!list) return;

        const item = document.createElement('div');
        item.className = 'history-item';
        
        const startPrice = this.stockHistory[this.stockHistory.length - 11] || finalPrice;
        const isUp = finalPrice >= startPrice;
        const colorClass = isUp ? 'trend-up' : 'trend-down';
        const sign = isUp ? '▲' : '▼';
        const pct = (((finalPrice - startPrice) / startPrice) * 100).toFixed(1);

        item.innerHTML = `
            <div class="history-item-left">
                <span class="history-item-date">${date} | 행동: [${actionLabel}]</span>
                <span class="history-item-choice" style="font-size:0.85rem; font-weight:600;">${headline}</span>
            </div>
            <div class="history-item-price ${colorClass}">
                ${finalPrice.toLocaleString()}원 (${sign}${pct}%)
            </div>
        `;
        
        list.insertBefore(item, list.firstChild);
    }

    updateBasicStats() {
        const prevClose = this.stockHistory[this.stockHistory.length - 2] || this.stockPrice;
        const diff = this.stockPrice - prevClose;
        const pct = (diff / prevClose * 100).toFixed(2);
        
        const priceEl = document.getElementById('current-price');
        const changeEl = document.getElementById('price-change');

        if (priceEl) {
            priceEl.textContent = `${this.stockPrice.toLocaleString()}`;
            priceEl.className = `price-value ${diff >= 0 ? 'trend-up' : 'trend-down'}`;
        }

        if (changeEl) {
            changeEl.innerHTML = `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toLocaleString()} (${diff >= 0 ? '+' : ''}${pct}%)`;
            changeEl.className = `price-change ${diff >= 0 ? 'trend-up' : 'trend-down'}`;
        }

        const highPrice = Math.max(...this.stockHistory);
        const lowPrice = Math.min(...this.stockHistory);
        
        document.getElementById('stat-high').textContent = `${highPrice.toLocaleString()} 원`;
        document.getElementById('stat-low').textContent = `${lowPrice.toLocaleString()} 원`;
        document.getElementById('stat-start').textContent = `${this.stockHistory[0].toLocaleString()} 원`;

        // Valuation updates
        const valuation = this.shares * this.stockPrice;
        const totalAsset = this.cash + valuation;
        const totalReturn = totalAsset - this.seedCapital;
        const returnPct = ((totalReturn / this.seedCapital) * 100).toFixed(2);

        document.getElementById('val-asset').textContent = `${Math.round(totalAsset).toLocaleString()} 원`;
        document.getElementById('val-cash').textContent = `${Math.round(this.cash).toLocaleString()} 원`;
        document.getElementById('val-qty').textContent = `${this.shares.toLocaleString()} 주`;
        document.getElementById('val-avg').textContent = `${this.avgBuyPrice.toLocaleString()} 원`;

        const returnEl = document.getElementById('val-return');
        if (returnEl) {
            const isGain = totalReturn >= 0;
            returnEl.textContent = `${isGain ? '+' : ''}${Math.round(totalReturn).toLocaleString()} 원 (수익률: ${isGain ? '+' : ''}${returnPct}%)`;
            returnEl.className = `portfolio-value ${isGain ? 'trend-up' : 'trend-down'}`;
        }
    }

    updateUI() {
        this.updateBasicStats();
        
        document.getElementById('badge-stage').textContent = `${Math.min(SCENARIOS.length, this.currentScenarioIndex + 1)} / ${SCENARIOS.length}`;
        const currentSc = SCENARIOS[Math.min(SCENARIOS.length - 1, this.currentScenarioIndex)];
        document.getElementById('badge-date').textContent = currentSc ? currentSc.date : "완료";

        // Update Fear & Greed Sentiment UI
        this.updateSentimentUI();

        this.renderScenario();

        this.updateBuyPreview(parseFloat(this.buySlider.value));
        this.updateSellPreview(parseFloat(this.sellSlider.value));

        this.chart.setData(this.stockHistory, this.decisionHistory);
    }



    updateSentimentUI() {
        const valueLabel = document.getElementById('fg-index-val');
        const fillBar = document.getElementById('fg-index-fill');
        if (!valueLabel || !fillBar) return;

        let label = "중립";
        let color = '#eab308'; // Yellow
        let textColor = 'var(--color-text-secondary)';

        if (this.fgIndex < 20) {
            label = "극단적 공포";
            color = '#ef4444'; // Red
            textColor = 'var(--color-down)';
        } else if (this.fgIndex < 45) {
            label = "공포";
            color = '#f97316'; // Orange
            textColor = 'var(--color-down)';
        } else if (this.fgIndex <= 55) {
            label = "중립";
            color = '#eab308'; // Yellow
            textColor = 'var(--color-text-secondary)';
        } else if (this.fgIndex <= 80) {
            label = "탐욕";
            color = '#10b981'; // Emerald
            textColor = 'var(--color-up)';
        } else {
            label = "극단적 탐욕";
            color = '#22c55e'; // Green
            textColor = 'var(--color-up)';
        }

        valueLabel.textContent = `${this.fgIndex} (${label})`;
        valueLabel.style.color = textColor;
        fillBar.style.width = `${this.fgIndex}%`;
        fillBar.style.backgroundColor = color;
    }

    renderScenario() {
        const sec = document.getElementById('scenario-active-section');
        const endContainer = document.getElementById('ending-trigger-container');
        
        if (this.currentScenarioIndex >= SCENARIOS.length) {
            sec.style.display = 'none';
            if (endContainer) {
                endContainer.innerHTML = `
                    <div class="card" style="border-color: var(--color-accent); text-align: center; background: rgba(16, 185, 129, 0.05);">
                        <h3 style="color: var(--color-accent); margin-bottom: 0.5rem; font-family: var(--font-display);">🏆 모의 투자 캠페인 완료!</h3>
                        <p style="font-size: 0.9rem; color: var(--color-text-secondary); margin-bottom: 1rem;">15개의 시장 시나리오 투자를 모두 마쳤습니다. 최종 성과 보고서를 확인해보세요.</p>
                        <button class="btn btn-action btn-buy" id="btn-show-final-ending" style="width: auto; padding: 0.75rem 2.5rem; margin: 0 auto; display: block;">최종 투자 성과 보고서 열기</button>
                    </div>
                `;
                document.getElementById('btn-show-final-ending').addEventListener('click', () => {
                    this.showEnding();
                });
            }
            return;
        }

        if (endContainer) endContainer.innerHTML = '';
        sec.style.display = 'flex';

        const sc = SCENARIOS[this.currentScenarioIndex];
        document.getElementById('scenario-tag').textContent = sc.tag;
        document.getElementById('scenario-title').textContent = sc.title;
        document.getElementById('scenario-desc').textContent = sc.desc;

        const list = document.getElementById('propositions-list');
        list.innerHTML = '';
        
        sc.options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.className = 'prop-option';
            
            let badgeColor = 'var(--color-text-muted)';
            if (opt.type === 'BUY') badgeColor = 'var(--color-up)';
            if (opt.type === 'SELL') badgeColor = 'var(--color-down)';
            if (opt.type === 'HOLD') badgeColor = 'var(--color-accent)';

            btn.innerHTML = `
                <div class="prop-header" style="color: ${badgeColor}; font-weight:700;">의사결정 - [${opt.type}]</div>
                <div class="prop-text" style="margin-top:2px;">${opt.text}</div>
            `;
            btn.addEventListener('click', () => {
                this.makeChoice(idx);
            });
            list.appendChild(btn);
        });
    }

    showEnding() {
        const valuation = this.shares * this.stockPrice;
        const totalAsset = this.cash + valuation;
        const totalReturn = totalAsset - this.seedCapital;
        const returnPct = ((totalReturn / this.seedCapital) * 100).toFixed(1);
        
        let rank = "동학개미 (일반 개인 투자자)";
        let emoji = "🐜";
        let desc = "반도체 사이클 흐름에 맞춰 평이한 포지션 조절을 보여주었습니다. 조금 더 적극적으로 뉴스를 예측하면 외인급 수익도 거둘 수 있습니다!";

        if (returnPct >= 120) {
            rank = "반도체 헤지펀드 거물 (워런 버핏급)";
            emoji = "👑";
            desc = "하이닉스 주가의 대호황과 폭락 징후를 신화적인 매칭률로 포착했습니다! 120% 이상의 무지막지한 수익을 거둔 월가의 핵심 리더급 트레이더이십니다.";
        } else if (returnPct >= 50) {
            rank = "여의도 전설의 슈퍼개미";
            emoji = "🐅";
            desc = "탁월한 리스크 감수 및 비중 조절 능력으로 50% 이상의 탄탄한 두 자릿수 수익을 올리셨습니다. 하이닉스 수급 주포의 실력을 인증하셨습니다.";
        } else if (returnPct >= 15) {
            rank = "현명한 가치 투자자";
            emoji = "☕";
            desc = "시장 공포에 휘둘리지 않고, 알맞은 시점에 털고 사서 15%~50%의 든든한 연환산 수익을 올렸습니다. 안정적인 우량 자산 투자자 모델입니다.";
        } else if (returnPct <= -45) {
            rank = "상투 잡은 흑우 안트 (반대매매 처분급)";
            emoji = "📉";
            desc = "호재 뉴스 고점에서 무리하게 추격 매수하고, 패닉 셀 직전에 홀딩하다가 결국 평가 자산의 절반에 가깝게 큰 조정을 받으셨습니다. 다시 수련이 필요합니다.";
        } else if (totalAsset < this.seedCapital) {
            rank = "물려있는 비자발적 장기 투자자";
            emoji = "🥶";
            desc = "금리 급등과 공급망 리스크 공포 국면에서 저점을 잡으려다 물려 원금 손실을 본 상태로 마감했습니다. 눈물의 강제 10년 거치를 권장합니다.";
        }

        if (returnPct >= 15) {
            this.sound.playEnding();
        } else {
            this.sound.playGameOver();
        }

        document.getElementById('ending-emoji').textContent = emoji;
        document.getElementById('ending-title').textContent = rank;
        document.getElementById('ending-desc').textContent = desc;
        document.getElementById('ending-asset').textContent = `${Math.round(totalAsset).toLocaleString()} 원`;
        
        const returnLabel = document.getElementById('ending-return');
        returnLabel.textContent = `${returnPct >= 0 ? '+' : ''}${returnPct}%`;
        returnLabel.className = returnPct >= 0 ? 'trend-up' : 'trend-down';

        document.getElementById('ending-overlay').classList.add('active');
        localStorage.removeItem('sk_hynix_sim_save');
    }

    resetGame() {
        this.currentScenarioIndex = 0;
        this.seedCapital = 100000000;
        this.shares = 20;
        this.avgBuyPrice = 2333000;
        this.cash = this.seedCapital - (this.shares * this.avgBuyPrice);
        
        this.decisionHistory = [];
        this.fgIndex = 50;

        const list = document.getElementById('history-log-list');
        if (list) list.innerHTML = '';

        this.generatePreGameHistory();
        
        document.getElementById('ending-overlay').classList.remove('active');
        document.getElementById('modal-overlay').classList.remove('active');

        this.sound.playClick();
        this.updateUI();
        this.saveGame();
    }

    saveGame() {
        const state = {
            currentScenarioIndex: this.currentScenarioIndex,
            stockPrice: this.stockPrice,
            cash: this.cash,
            shares: this.shares,
            avgBuyPrice: this.avgBuyPrice,
            stockHistory: this.stockHistory,
            decisionHistory: this.decisionHistory,
            fgIndex: this.fgIndex,
            historyLogHTML: document.getElementById('history-log-list') ? document.getElementById('history-log-list').innerHTML : ''
        };
        localStorage.setItem('sk_hynix_sim_save', JSON.stringify(state));
    }

    loadGame() {
        const raw = localStorage.getItem('sk_hynix_sim_save');
        if (!raw) return;
        try {
            const state = JSON.parse(raw);
            // Discard old 180,000 KRW scale saves or saves containing KPIs
            if (state.stockPrice < 500000 || state.kpis) {
                localStorage.removeItem('sk_hynix_sim_save');
                return;
            }
            this.currentScenarioIndex = state.currentScenarioIndex;
            this.stockPrice = state.stockPrice;
            this.cash = state.cash;
            this.shares = state.shares;
            this.avgBuyPrice = state.avgBuyPrice;
            this.stockHistory = state.stockHistory;
            this.decisionHistory = state.decisionHistory;
            this.fgIndex = state.fgIndex !== undefined ? state.fgIndex : 50;
            
            const list = document.getElementById('history-log-list');
            if (list && state.historyLogHTML) {
                list.innerHTML = state.historyLogHTML;
            }
        } catch (e) {
            console.error("Failed to load saved state", e);
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.game = new GameEngine();
});
