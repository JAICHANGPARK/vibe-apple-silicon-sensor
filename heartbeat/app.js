/**
 * BCG Heart Rate Monitor — Frontend Application
 *
 * Connects to heartbeat_server.py via WebSocket,
 * renders real-time BCG waveform, BPM display, and history.
 */

(() => {
    'use strict';

    // ─── Configuration ───────────────────────────────────────────
    const WS_URL = 'ws://localhost:8765';
    const RECONNECT_DELAY = 2000;

    // ─── DOM References ──────────────────────────────────────────
    const $ = id => document.getElementById(id);

    const dom = {
        connectionStatus: $('connectionStatus'),
        statusText: dom => dom.connectionStatus.querySelector('.status-text'),
        bpmCard: $('bpmCard'),
        bpmNumber: $('bpmNumber'),
        heartIcon: $('heartIcon'),
        heartRing: $('heartRing'),
        confidenceFill: $('confidenceFill'),
        confidenceValue: $('confidenceValue'),
        bcgCanvas: $('bcgCanvas'),
        rawCanvas: $('rawCanvas'),
        historyCanvas: $('historyCanvas'),
        sampleCount: $('sampleCount'),
        rawMagnitude: $('rawMagnitude'),
        bpmAvg: $('bpmAvg'),
        historyCount: $('historyCount'),
        instructionsSection: $('instructionsSection'),
    };

    // ─── Canvas contexts ─────────────────────────────────────────
    function setupCanvas(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        return { ctx, w: rect.width, h: rect.height };
    }

    let bcgCtx, rawCtx, histCtx;

    function initCanvases() {
        bcgCtx = setupCanvas(dom.bcgCanvas);
        rawCtx = setupCanvas(dom.rawCanvas);
        histCtx = setupCanvas(dom.historyCanvas);
    }

    // ─── State ───────────────────────────────────────────────────
    let ws = null;
    let lastState = null;
    let heartbeatPhase = 0;
    let lastBeatTime = 0;
    let beatInterval = 0;
    let animFrame = null;

    // ─── WebSocket ───────────────────────────────────────────────
    function connect() {
        ws = new WebSocket(WS_URL);

        ws.onopen = () => {
            setConnectionStatus('connected', '연결됨');
        };

        ws.onmessage = (event) => {
            try {
                lastState = JSON.parse(event.data);
                updateUI(lastState);
            } catch (e) {
                console.warn('Parse error:', e);
            }
        };

        ws.onclose = () => {
            setConnectionStatus('error', '연결 끊김');
            setTimeout(connect, RECONNECT_DELAY);
        };

        ws.onerror = () => {
            setConnectionStatus('error', '연결 실패');
        };
    }

    function setConnectionStatus(state, text) {
        dom.connectionStatus.className = 'connection-status ' + state;
        dom.connectionStatus.querySelector('.status-text').textContent = text;
    }

    // ─── UI Update ───────────────────────────────────────────────
    function updateUI(state) {
        // BPM
        const hasBpm = state.bpm !== null && state.confidence > 0.15;

        if (hasBpm) {
            dom.bpmNumber.textContent = Math.round(state.bpm);
            dom.bpmNumber.classList.add('active');
            dom.bpmCard.classList.add('active');

            // Trigger heartbeat animation at BPM rate
            const now = performance.now();
            const expectedInterval = 60000 / state.bpm;
            if (now - lastBeatTime > expectedInterval * 0.8) {
                triggerHeartbeat();
                lastBeatTime = now;
                beatInterval = expectedInterval;
            }

            // Hide instructions when we start getting data
            dom.instructionsSection.style.opacity = '0.3';
        } else {
            dom.bpmNumber.textContent = '--';
            dom.bpmNumber.classList.remove('active');
            dom.bpmCard.classList.remove('active');
        }

        // Confidence
        const confPct = Math.round(state.confidence * 100);
        dom.confidenceFill.style.width = confPct + '%';
        dom.confidenceValue.textContent = confPct + '%';

        // Stats
        dom.sampleCount.textContent = state.sample_count.toLocaleString();
        dom.rawMagnitude.textContent = state.raw_magnitude.toFixed(4) + ' g';

        // BPM history
        if (state.bpm_history && state.bpm_history.length > 0) {
            const avg = state.bpm_history.reduce((a, b) => a + b, 0) / state.bpm_history.length;
            dom.bpmAvg.textContent = Math.round(avg) + ' BPM';
            dom.historyCount.textContent = state.bpm_history.length + '개 기록';
        }

        // Draw charts
        drawBCGWaveform(state.bcg_waveform);
        drawRawWaveform(state.raw_waveform);
        drawHistory(state.bpm_history);
    }

    function triggerHeartbeat() {
        // Heart icon animation
        dom.heartIcon.classList.remove('beat');
        void dom.heartIcon.offsetWidth; // force reflow
        dom.heartIcon.classList.add('beat');

        // Ring pulse
        dom.heartRing.classList.remove('active');
        void dom.heartRing.offsetWidth;
        dom.heartRing.classList.add('active');
    }

    // ─── Chart Drawing ───────────────────────────────────────────
    function drawBCGWaveform(data) {
        if (!data || data.length === 0 || !bcgCtx) return;
        const { ctx, w, h } = bcgCtx;

        ctx.clearRect(0, 0, w, h);

        // Grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let y = 0; y < h; y += h / 4) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Zero line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        // Find data range
        const maxAbs = Math.max(0.00001, ...data.map(Math.abs));
        const scale = (h / 2 - 10) / maxAbs;

        // Gradient fill
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, 'rgba(255, 45, 85, 0.15)');
        gradient.addColorStop(0.5, 'rgba(255, 45, 85, 0.02)');
        gradient.addColorStop(1, 'rgba(255, 45, 85, 0.15)');

        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        for (let i = 0; i < data.length; i++) {
            const x = (i / (data.length - 1)) * w;
            const y = h / 2 - data[i] * scale;
            ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h / 2);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        // Line
        const lineGrad = ctx.createLinearGradient(0, 0, w, 0);
        lineGrad.addColorStop(0, 'rgba(255, 45, 85, 0.3)');
        lineGrad.addColorStop(0.3, 'rgba(255, 45, 85, 0.8)');
        lineGrad.addColorStop(1, '#ff2d55');

        ctx.beginPath();
        for (let i = 0; i < data.length; i++) {
            const x = (i / (data.length - 1)) * w;
            const y = h / 2 - data[i] * scale;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Glow effect on the line
        ctx.strokeStyle = 'rgba(255, 45, 85, 0.15)';
        ctx.lineWidth = 6;
        ctx.stroke();
    }

    function drawRawWaveform(data) {
        if (!data || data.length === 0 || !rawCtx) return;
        const { ctx, w, h } = rawCtx;

        ctx.clearRect(0, 0, w, h);

        // Grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let y = 0; y < h; y += h / 3) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        const maxVal = Math.max(0.00001, ...data);

        // Fill
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, 'rgba(90, 200, 250, 0.01)');
        gradient.addColorStop(1, 'rgba(90, 200, 250, 0.12)');

        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < data.length; i++) {
            const x = (i / (data.length - 1)) * w;
            const y = h - (data[i] / maxVal) * (h - 10);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        // Line
        const lineGrad = ctx.createLinearGradient(0, 0, w, 0);
        lineGrad.addColorStop(0, 'rgba(90, 200, 250, 0.3)');
        lineGrad.addColorStop(0.5, 'rgba(90, 200, 250, 0.8)');
        lineGrad.addColorStop(1, '#5ac8fa');

        ctx.beginPath();
        for (let i = 0; i < data.length; i++) {
            const x = (i / (data.length - 1)) * w;
            const y = h - (data[i] / maxVal) * (h - 10);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Glow
        ctx.strokeStyle = 'rgba(90, 200, 250, 0.1)';
        ctx.lineWidth = 4;
        ctx.stroke();
    }

    function drawHistory(bpmHistory) {
        if (!bpmHistory || bpmHistory.length === 0 || !histCtx) return;
        const { ctx, w, h } = histCtx;

        ctx.clearRect(0, 0, w, h);

        const data = bpmHistory;
        const minBpm = Math.min(...data) - 5;
        const maxBpm = Math.max(...data) + 5;
        const range = maxBpm - minBpm || 1;

        // BPM range labels
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(Math.round(maxBpm), 2, 12);
        ctx.fillText(Math.round(minBpm), 2, h - 4);

        const offsetX = 30;
        const plotW = w - offsetX - 10;

        // Grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let y = 0; y < h; y += h / 3) {
            ctx.beginPath();
            ctx.moveTo(offsetX, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Fill under curve
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, 'rgba(52, 199, 89, 0.15)');
        gradient.addColorStop(1, 'rgba(52, 199, 89, 0.01)');

        ctx.beginPath();
        ctx.moveTo(offsetX, h);
        for (let i = 0; i < data.length; i++) {
            const x = offsetX + (i / Math.max(1, data.length - 1)) * plotW;
            const y = h - ((data[i] - minBpm) / range) * (h - 16) - 8;
            ctx.lineTo(x, y);
        }
        ctx.lineTo(offsetX + plotW, h);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        // Line
        ctx.beginPath();
        for (let i = 0; i < data.length; i++) {
            const x = offsetX + (i / Math.max(1, data.length - 1)) * plotW;
            const y = h - ((data[i] - minBpm) / range) * (h - 16) - 8;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#34c759';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dots for last 5 points
        const dotStart = Math.max(0, data.length - 5);
        for (let i = dotStart; i < data.length; i++) {
            const x = offsetX + (i / Math.max(1, data.length - 1)) * plotW;
            const y = h - ((data[i] - minBpm) / range) * (h - 16) - 8;
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, Math.PI * 2);
            ctx.fillStyle = '#34c759';
            ctx.fill();
        }

        // Latest BPM label
        if (data.length > 0) {
            const lastVal = data[data.length - 1];
            const lastX = offsetX + plotW;
            const lastY = h - ((lastVal - minBpm) / range) * (h - 16) - 8;
            ctx.fillStyle = '#34c759';
            ctx.font = 'bold 11px Inter, sans-serif';
            ctx.fillText(lastVal + '', lastX - 24, lastY - 8);
        }
    }

    // ─── Resize Handler ──────────────────────────────────────────
    function onResize() {
        initCanvases();
        if (lastState) {
            drawBCGWaveform(lastState.bcg_waveform);
            drawRawWaveform(lastState.raw_waveform);
            drawHistory(lastState.bpm_history);
        }
    }

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(onResize, 150);
    });

    // ─── Init ────────────────────────────────────────────────────
    function init() {
        initCanvases();
        connect();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
