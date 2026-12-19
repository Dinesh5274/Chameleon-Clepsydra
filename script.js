(() => {
    'use strict';

    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const $ = id => document.getElementById(id);

    const W = 960;
    const H = 600;

    const pigments = [
        { name: 'AMBER', color: '#e7ad55', glow: '#ffd18b' },
        { name: 'JADE', color: '#67c58a', glow: '#a5f2b8' },
        { name: 'CYAN', color: '#62c7ce', glow: '#a5f4f0' },
        { name: 'VIOLET', color: '#a78be0', glow: '#d5baff' }
    ];

    const stages = [
        {
            name: 'LEVEL 01 · GUIDED FLOW',
            desc: 'A calm section of the vine network. Learn to tune one vessel and release the gate at the matching level.',
            targets: [
                { node: 0, pig: 0, level: 65 }
            ],
            nodes: [
                { name: 'Vine A', x: 250, y: 275, level: 40, flow: 1.2, pig: 0 }
            ],
            sentry: false,
            eyes: false
        },
        {
            name: 'LEVEL 02 · SENTINEL NETWORK',
            desc: 'Three linked vessels. Sentries patrol the walkway and camouflage eyes sweep between stations. Keep adjustments measured, and move when an eye fixes on your node.',
            targets: [
                { node: 0, pig: 1, level: 58 },
                { node: 1, pig: 2, level: 76 },
                { node: 2, pig: 3, level: 44 }
            ],
            nodes: [
                { name: 'Vine A', x: 185, y: 270, level: 34, flow: 1.4, pig: 1 },
                { name: 'Vine B', x: 480, y: 245, level: 48, flow: 1.1, pig: 2 },
                { name: 'Vine C', x: 775, y: 275, level: 62, flow: 1.3, pig: 3 }
            ],
            sentry: true,
            eyes: true
        }
    ];

    let level = 0;
    let nodes = [];
    let targetIndex = 0;
    let selected = 0;
    let hoveredNode = -1;
    let noise = 0;
    let gameState = 'intro';
    let last = 0;
    let time = 0;
    let sentryX = 480;
    let eyeTimer = 0;
    let eyeNode = -1;
    let eyeAlert = 0;
    let eyeCooldown = 2.5;
    let score = 0;
    let sound = false;
    let audioCtx = null;
    let particles = [];
    const fireflies = Array.from({ length: 24 }, (_, idx) => ({
        x: (idx * 97 + 43) % W,
        y: 38 + ((idx * 61) % 345),
        r: 1.2 + (idx % 3) * 0.7,
        speed: 0.35 + (idx % 5) * 0.12,
        drift: 14 + (idx % 4) * 9,
        phase: idx * 1.13
    }));

    // ==========================================
    // STAGE RESET
    // ==========================================

    function resetStage(idx = 0) {
        level = Math.max(0, Math.min(stages.length - 1, idx));

        const st = stages[level];

        nodes = st.nodes.map(n => ({
            ...n,
            phase: Math.random() * 6
        }));

        targetIndex = 0;
        selected = 0;
        hoveredNode = -1;
        noise = 0;
        time = 0;
        sentryX = 480;
        eyeTimer = 0;
        eyeNode = -1;
        eyeAlert = 0;
        eyeCooldown = 3.5;
        score = 0;
        particles = [];
        gameState = 'playing';

        $('intro').style.display = 'none';
        $('end').style.display = 'none';

        $('levelTag').textContent = st.name;
        $('instruction').textContent = st.desc;

        $('fieldNotes').textContent =
            level === 0
                ? 'Keep the flow gentle. The level indicator changes continuously; the target band is shown beside the gate.'
                : 'Noise builds when you change settings. Let it settle before the sentry hears you. When a predator eye locks onto your station, switch nodes before its gaze completes.';

        updateHud();
        draw();
    }

    function showIntro() {
        level = 0;
        const st = stages[0];
        nodes = st.nodes.map(n => ({
            ...n,
            phase: Math.random() * 6
        }));
        targetIndex = 0;
        selected = 0;
        hoveredNode = -1;
        noise = 0;
        particles = [];
        gameState = 'intro';
        $('intro').style.display = 'flex';
        $('end').style.display = 'none';
        $('levelTag').textContent = st.name;
        updateHud();
        draw();
    }

    function currentTarget() {
        return stages[level].targets[targetIndex] || null;
    }

    // ==========================================
    // SOUND AND GAME CONTROLS
    // ==========================================

    function ensureAudioContext() {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        if (!audioCtx || audioCtx.state === 'closed') {
            audioCtx = new AudioCtor();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    }

    function playTone(freq, duration = 0.06, type = 'sine', volume = 0.025, delay = 0) {
        if (!sound) return;
        try {
            const ac = ensureAudioContext();
            if (!ac) return;

            const start = ac.currentTime + delay;
            const o = ac.createOscillator();
            const g = ac.createGain();

            o.type = type;
            o.frequency.setValueAtTime(freq, start);

            g.gain.setValueAtTime(0.0001, start);
            g.gain.linearRampToValueAtTime(volume, start + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

            o.connect(g);
            g.connect(ac.destination);

            o.start(start);
            o.stop(start + duration + 0.01);
        } catch (e) {
            // Audio is optional.
        }
    }

    function addNoise(amount) {
        noise = Math.min(100, noise + amount);

        if (amount > 0) {
            playTone(160 + amount * 18, 0.06, 'triangle', 0.025);
        }
    }

    function changeFlow(delta, noiseCost = 7) {
        if (gameState !== 'playing') return;

        const n = nodes[selected];

        n.flow = Math.max(
            -2.8,
            Math.min(3.5, n.flow + delta)
        );

        addNoise(noiseCost);
        updateHud();
    }

    function togglePause() {
        if (gameState === 'playing') {
            gameState = 'paused';
            $('fieldNotes').textContent = 'Simulation paused. Press P or Escape to resume.';
            updateHud();
            draw();
        } else if (gameState === 'paused') {
            gameState = 'playing';
            $('fieldNotes').textContent =
                level === 0
                    ? 'Keep the flow gentle. The level indicator changes continuously; the target band is shown beside the gate.'
                    : 'Noise builds when you change settings. Let it settle before the sentry hears you. When a predator eye locks onto your station, switch nodes before its gaze completes.';
            updateHud();
        }
    }

    function spawnBurst(x, y, color, count = 14) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const speed = 42 + Math.random() * 90;
            particles.push({
                kind: 'spark',
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 18,
                r: 2 + Math.random() * 2.5,
                color,
                life: 0.65 + Math.random() * 0.35,
                maxLife: 1.0
            });
        }
    }

    function spawnText(x, y, text, color = '#fff0c5') {
        particles.push({
            kind: 'text',
            x,
            y,
            vy: -30,
            text,
            color,
            life: 1.3,
            maxLife: 1.3
        });
    }

    function updateParticles(delta) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.life -= delta;
            if (pt.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            if (pt.kind === 'spark') {
                pt.x += pt.vx * delta;
                pt.y += pt.vy * delta;
                pt.vy += 90 * delta;
            } else {
                pt.y += (pt.vy || -26) * delta;
            }
        }
    }

    function drawParticles() {
        particles.forEach(pt => {
            const alpha = Math.max(0, Math.min(1, pt.life / (pt.maxLife || 1.3)));
            ctx.save();
            ctx.globalAlpha = alpha;
            if (pt.kind === 'spark') {
                ctx.fillStyle = pt.color || '#ffd18b';
                ctx.shadowColor = pt.color || '#ffd18b';
                ctx.shadowBlur = 8;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, pt.r || 2.5, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.font = '700 13px Inter,Arial';
                ctx.textAlign = 'center';
                ctx.fillStyle = pt.color || '#fff0c5';
                ctx.shadowColor = '#08120f';
                ctx.shadowBlur = 6;
                ctx.fillText(pt.text || '', pt.x, pt.y);
            }
            ctx.restore();
        });
    }

    function changePigment(delta) {
        if (gameState !== 'playing') return;

        const n = nodes[selected];
        n.pig = (n.pig + delta + 4) % 4;

        // Trigger a short animation when the pigment changes.
        n.pigmentPulse = 1;
        n.pigmentChangedAt = time;
        spawnBurst(n.x, n.y - 52, pigments[n.pig].glow, 8);

        addNoise(9);
        updateHud();
    }

    function chooseNode(i) {
        if (gameState !== 'playing' || !nodes[i]) return;

        selected = i;
        updateHud();
    }

    // ==========================================
    // GATE INTERACTION
    // ==========================================

    function openGate() {
        if (gameState !== 'playing') return;

        const n = nodes[selected];
        const t = currentTarget();

        if (!t) return;

        if (t.node !== selected) {
            addNoise(5);

            $('fieldNotes').textContent =
                'Wrong station. Follow the glowing vine connection to the required node.';

            return;
        }

        const pigmentOK = n.pig === t.pig;
        const levelOK = Math.abs(n.level - t.level) <= 5;

        if (pigmentOK && levelOK) {
            const stealthBonus = Math.round(Math.max(0, 100 - noise) * 5);
            score += 1000 + stealthBonus;

            playTone(523.25, 0.14, 'sine', 0.04, 0);
            playTone(659.25, 0.16, 'sine', 0.04, 0.07);
            playTone(783.99, 0.22, 'sine', 0.04, 0.14);

            spawnText(480, 165, `GATE ALIGNED +${1000 + stealthBonus}`, pigments[t.pig].glow);
            spawnBurst(480, 155, pigments[t.pig].glow, 22);
            spawnBurst(n.x, n.y, pigments[n.pig].color, 14);

            targetIndex++;

            if (targetIndex >= stages[level].targets.length) {
                finish(true);
                return;
            }

            $('fieldNotes').textContent =
                'Gate released. Follow the next chromatic vine to its vessel.';

            addNoise(3);

        } else {
            addNoise(18);
            playTone(145, 0.18, 'sawtooth', 0.03, 0);
            spawnText(n.x, n.y - 78, !pigmentOK ? 'WRONG PIGMENT' : 'OFF TARGET', '#ee8b72');
            spawnBurst(n.x, n.y - 45, '#ee8b72', 10);

            $('fieldNotes').textContent =
                !pigmentOK
                    ? 'Pigment mismatch. Shift the vessel to the gate colour.'
                    : 'Level mismatch. Adjust flow until the liquid sits inside the target band.';
        }

        updateHud();
        draw();
    }

    // ==========================================
    // GAME COMPLETION
    // ==========================================

    function finish(win) {
        gameState = win ? 'won' : 'lost';

        $('end').style.display = 'flex';

        if (win) {
            $('endEyebrow').textContent = 'Simulation cleared';

            $('endTitle').textContent =
                level === 0
                    ? 'Starter route mastered'
                    : 'Network synchronized';

            const elapsedSec = time.toFixed(1);

            $('endText').textContent =
                level === 0
                    ? `You matched the pigment and vessel level in ${elapsedSec}s (Score: ${score}). The deeper chromatic jungle is now open.`
                    : `All three clepsydra nodes released their gates in ${elapsedSec}s (Score: ${score}). You crossed the sentry route without being caught.`;

            $('endBtn').textContent =
                level === 0
                    ? 'ENTER LEVEL 02'
                    : 'PLAY AGAIN';

        } else {
            playTone(130, 0.35, 'sawtooth', 0.04, 0);
            playTone(98, 0.45, 'sawtooth', 0.035, 0.12);
            $('endEyebrow').textContent = 'Signal detected';
            $('endTitle').textContent = 'The sentry has awakened';

            $('endText').textContent =
                'Your adjustment noise crossed the sentry threshold. Restart and make smaller, more deliberate changes.';

            $('endBtn').textContent = 'RETRY LEVEL';
        }
    }

    // ==========================================
    // HUD
    // ==========================================

    function updateHud() {
        const n = nodes[selected];
        const t = currentTarget();

        $('nodeStat').textContent = n ? n.name : '—';

        $('levelStat').textContent =
            n ? Math.round(n.level) + '%' : '—';

        const targetEl = $('targetStat');
        if (t) {
            const p = pigments[t.pig];
            targetEl.innerHTML = `<span class="swatch" style="background:${p.color};box-shadow:0 0 8px ${p.glow}"></span>${p.name} · ${t.level}%`;
        } else {
            targetEl.textContent = 'COMPLETE';
        }

        $('noiseStat').textContent =
            Math.round(noise) + '%';

        $('noiseStat').style.color =
            noise > 65 ? '#ee8b72' : '#e9f0e8';

        $('gateBtn').disabled =
            gameState !== 'playing';
    }

    // ==========================================
    // BACKGROUND
    // ==========================================

    function drawBackground() {
        const g = ctx.createLinearGradient(0, 0, 0, H);

        g.addColorStop(0, '#10281d');
        g.addColorStop(0.52, '#0a1b15');
        g.addColorStop(1, '#08120f');

        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // Layered jungle foliage silhouettes.

        for (let layer = 0; layer < 3; layer++) {
            ctx.globalAlpha = 0.22 + layer * 0.12;

            for (let i = 0; i < 18; i++) {
                let x = (i * 79 + layer * 31) % W;
                let y = 35 + (i * 47 + layer * 53) % 430;
                let r = 35 + ((i * 17) % 42);

                ctx.fillStyle = [
                    '#1b4931',
                    '#245238',
                    '#326344'
                ][layer];

                ctx.beginPath();

                ctx.ellipse(
                    x,
                    y,
                    r * 0.72,
                    r,
                    Math.sin(i) * 0.4,
                    0,
                    Math.PI * 2
                );

                ctx.fill();
            }
        }

        ctx.globalAlpha = 1;

        // Hanging vines and luminous leaves.

        for (let i = 0; i < 15; i++) {
            let x = i * 71 + 12;

            ctx.strokeStyle = 'rgba(93,157,93,.45)';
            ctx.lineWidth = 2;

            ctx.beginPath();
            ctx.moveTo(x, 0);

            ctx.bezierCurveTo(
                x - 30, 110,
                x + 35, 150,
                x + Math.sin(i) * 40, 260
            );

            ctx.stroke();

            ctx.fillStyle = 'rgba(112,178,104,.5)';

            ctx.beginPath();

            ctx.ellipse(
                x + Math.sin(i) * 24,
                130 + (i % 4) * 25,
                8,
                19,
                0.7,
                0,
                Math.PI * 2
            );

            ctx.fill();
        }        // Central walkway.

        ctx.fillStyle = '#26352d';

        ctx.beginPath();
        ctx.moveTo(0, 390);
        ctx.lineTo(960, 390);
        ctx.lineTo(960, 520);
        ctx.lineTo(0, 520);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(180,194,160,.16)';
        ctx.lineWidth = 2;

        for (let i = 0; i < 12; i++) {
            ctx.beginPath();
            ctx.moveTo(i * 90, 390);
            ctx.lineTo(i * 90 - 20, 520);
            ctx.stroke();
        }

        ctx.fillStyle = '#35483a';
        ctx.fillRect(0, 385, 960, 8);

        // Distant mist.

        const mist = ctx.createLinearGradient(0, 270, 0, 430);

        mist.addColorStop(0, 'rgba(125,175,127,0)');
        mist.addColorStop(1, 'rgba(125,175,127,.12)');

        ctx.fillStyle = mist;
        ctx.fillRect(0, 250, 960, 190);

        // Ambient bioluminescent fireflies drifting through the canopy.

        fireflies.forEach(f => {
            const fx = (f.x + Math.sin(time * f.speed + f.phase) * f.drift + W) % W;
            const fy = f.y + Math.cos(time * (f.speed * 0.9) + f.phase) * 11;
            const blink = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.1 + f.phase * 2));

            ctx.save();
            ctx.globalAlpha = blink;
            ctx.fillStyle = '#c8f0a8';
            ctx.shadowColor = '#a8e890';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        });
    }

    // ==========================================
    // VESSEL NODES
    // ==========================================

    function drawNode(n, i) {
        const target = currentTarget();

        const isTarget = target && target.node === i;
        const sel = i === selected;
        const hovered = i === hoveredNode && gameState === 'playing';

        // Vine network cable.

        ctx.strokeStyle = sel ? '#b9d48a' : '#567b56';
        ctx.lineWidth = sel ? 5 : 3;

        ctx.beginPath();
        ctx.moveTo(n.x, 385);

        ctx.bezierCurveTo(
            n.x - 25, 340,
            n.x + 28, 330,
            n.x, 300
        );

        ctx.stroke();

        // Vessel housing.

        ctx.save();
        ctx.translate(n.x, n.y);

        // Selected vessel glow.

        if (sel) {
            const glowPulse = 0.75 + Math.sin(time * 3) * 0.12;

            const vesselGlow = ctx.createRadialGradient(
                0, 0, 18,
                0, 0, 78
            );

            vesselGlow.addColorStop(
                0,
                `rgba(190, 218, 151, ${0.16 * glowPulse})`
            );

            vesselGlow.addColorStop(
                0.55,
                `rgba(150, 195, 123, ${0.09 * glowPulse})`
            );

            vesselGlow.addColorStop(
                1,
                'rgba(150, 195, 123, 0)'
            );

            ctx.fillStyle = vesselGlow;
            ctx.beginPath();
            ctx.arc(0, 0, 78, 0, Math.PI * 2);
            ctx.fill();
        }

        // Vessel body.

        ctx.fillStyle = '#101b17';
        ctx.strokeStyle = sel ? '#d5c28d' : (hovered ? '#a9c89f' : '#789078');
        ctx.lineWidth = sel ? 3 : (hovered ? 2.5 : 2);

        ctx.beginPath();
        ctx.roundRect(-48, -62, 96, 128, 17);
        ctx.fill();
        ctx.stroke();

        // Active target corner pulse outline.

        if (isTarget) {
            const targetAlpha = 0.35 + Math.sin(time * 4) * 0.2;
            ctx.save();
            ctx.strokeStyle = pigments[target.pig].glow;
            ctx.globalAlpha = targetAlpha;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-53, -67, 106, 138, 21);
            ctx.stroke();
            ctx.restore();
        }

        // Glass vessel.

        ctx.fillStyle = 'rgba(180,210,183,.08)';
        ctx.strokeStyle = 'rgba(199,220,190,.42)';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.roundRect(-29, -43, 58, 88, 9);
        ctx.fill();
        ctx.stroke();

        const p = pigments[n.pig];
        const top = 34 - (n.level / 100) * 72;

        ctx.save();

        ctx.beginPath();
        ctx.roundRect(-27, -41, 54, 84, 7);
        ctx.clip();

        const liquid = ctx.createLinearGradient(0, top, 0, 44);

        liquid.addColorStop(0, p.glow);
        liquid.addColorStop(1, p.color);

        ctx.fillStyle = liquid;

        // Smooth animated liquid surface.

        const wavePhase = time * 2.4 + (n.phase || 0);
        const waveHeight = 1.8;
        const surfaceY = top + Math.sin(wavePhase) * 0.8;

        ctx.beginPath();
        ctx.moveTo(-27, surfaceY);

        for (let x = -27; x <= 27; x += 3) {
            const waveY = surfaceY +
                Math.sin((x / 54) * Math.PI * 2 + wavePhase) *
                waveHeight;

            ctx.lineTo(x, waveY);
        }

        ctx.lineTo(27, 44);
        ctx.lineTo(-27, 44);
        ctx.closePath();
        ctx.fill();

        // Moving liquid highlight.

        ctx.globalAlpha = 0.38;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.2;

        ctx.beginPath();

        for (let x = -26; x <= 26; x += 3) {
            const waveY = surfaceY +
                Math.sin((x / 54) * Math.PI * 2 + wavePhase) *
                waveHeight;

            if (x === -26) {
                ctx.moveTo(x, waveY);
            } else {
                ctx.lineTo(x, waveY);
            }
        }

        ctx.stroke();

        // Secondary ripple.

        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = p.glow;
        ctx.lineWidth = 1;

        ctx.beginPath();

        ctx.moveTo(
            -18,
            surfaceY + 10 + Math.sin(wavePhase * 0.8) * 1.5
        );

        ctx.quadraticCurveTo(
            0,
            surfaceY + 8 + Math.cos(wavePhase) * 1.5,
            18,
            surfaceY + 10 + Math.sin(wavePhase * 0.8 + 1) * 1.5
        );

        ctx.stroke();

        // Subtle rising liquid bubbles driven by flow direction and speed.

        if (n.level > 6) {
            const bubbleSpeed = 12 + Math.abs(n.flow) * 10;
            const liquidHeight = Math.max(8, 42 - surfaceY);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
            for (let b = 0; b < 5; b++) {
                const bx = Math.sin(b * 2.3 + (n.phase || 0) + time * 1.2) * 17;
                const progress = ((time * bubbleSpeed * 0.04 + b * 0.21 + (n.phase || 0)) % 1);
                const by = 42 - progress * liquidHeight;
                if (by > surfaceY + 3) {
                    ctx.beginPath();
                    ctx.arc(bx, by, 1.3 + (b % 2) * 0.9, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        ctx.restore();

        // Target band (±5% acceptance zone).

        const targetMatched =
            isTarget &&
            n.pig === target.pig &&
            Math.abs(n.level - target.level) <= 5;

        if (isTarget) {
            const targetY = 34 - (target.level / 100) * 72;
            const bandHalf = 5 * 0.72;

            ctx.fillStyle = targetMatched
                ? 'rgba(165, 242, 184, 0.28)'
                : 'rgba(255, 240, 181, 0.16)';
            ctx.fillRect(-31, targetY - bandHalf, 62, bandHalf * 2);

            ctx.strokeStyle = targetMatched ? '#a5f2b8' : '#fff0b5';
            ctx.setLineDash(targetMatched ? [] : [3, 3]);
            ctx.lineWidth = targetMatched ? 2.4 : 1.8;

            ctx.beginPath();
            ctx.moveTo(-36, targetY);
            ctx.lineTo(36, targetY);
            ctx.stroke();

            ctx.setLineDash([]);

            if (targetMatched) {
                ctx.fillStyle = '#a5f2b8';
                ctx.font = '700 9px Inter,Arial';
                ctx.textAlign = 'center';
                ctx.fillText('READY · SPACE', 0, -70);
            }
        }

        // ======================================
        // ANIMATED PIGMENT INDICATOR
        // ======================================

        const changeTime = n.pigmentChangedAt ?? -10;
        const elapsed = time - changeTime;

        const pulseProgress = Math.max(
            0,
            1 - elapsed / 0.65
        );

        const pulseRadius = 9 + (1 - pulseProgress) * 13;

        // Expanding glow ring when pigment changes.

        if (pulseProgress > 0) {
            ctx.save();

            ctx.globalAlpha = pulseProgress * 0.7;
            ctx.strokeStyle = p.glow;
            ctx.lineWidth = 2;
            ctx.shadowColor = p.glow;
            ctx.shadowBlur = 12;

            ctx.beginPath();
            ctx.arc(0, -52, pulseRadius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.restore();
        }

        // Pulsating pigment bead.

        const beadPulse = 1 + Math.sin(time * 4) * 0.08;

        ctx.save();
        ctx.translate(0, -52);
        ctx.scale(beadPulse, beadPulse);

        ctx.fillStyle = p.color;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = 12 + Math.sin(time * 4) * 4;

        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();

        // Glass-like highlight.

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.65)';

        ctx.beginPath();
        ctx.arc(-2, -2, 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Vessel labels.

        // Keycap index badge.
        ctx.fillStyle = sel ? 'rgba(213,194,141,0.22)' : 'rgba(18,32,26,0.9)';
        ctx.strokeStyle = sel ? '#d5c28d' : '#4a6452';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-38, 73, 16, 15, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = sel ? '#fff2cb' : '#9fb49f';
        ctx.font = '700 9px Inter,Arial';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), -30, 84);

        ctx.fillStyle = '#dce8d8';
        ctx.font = '600 11px Inter,Arial';
        ctx.textAlign = 'center';
        ctx.fillText(n.name.toUpperCase(), 6, 84);

        ctx.fillStyle = '#a9bba9';
        ctx.font = '10px Inter,Arial';
        ctx.fillText(Math.round(n.level) + '%', 0, 98);

        // Mini flow rate gauge and numeric readout.

        const flowNorm = Math.max(-1, Math.min(1, n.flow / 3.5));
        ctx.fillStyle = 'rgba(10, 20, 16, 0.8)';
        ctx.fillRect(-26, 105, 52, 5);
        ctx.fillStyle = n.flow >= 0 ? '#8ac7a2' : '#e09a72';
        if (flowNorm >= 0) {
            ctx.fillRect(0, 105, flowNorm * 26, 5);
        } else {
            ctx.fillRect(flowNorm * 26, 105, -flowNorm * 26, 5);
        }
        ctx.fillStyle = 'rgba(220,232,216,0.55)';
        ctx.fillRect(-0.5, 104, 1, 7);

        const flowLabel = (n.flow >= 0 ? '+' : '') + n.flow.toFixed(1) + ' flow';
        ctx.fillStyle = n.flow >= 0 ? '#a5d4b6' : '#e4a782';
        ctx.font = '9px Inter,Arial';
        ctx.fillText(flowLabel, 0, 121);

        // Selected vessel outline.

        if (sel) {
            ctx.strokeStyle = '#e4d4a5';
            ctx.lineWidth = 2;

            ctx.beginPath();
            ctx.arc(0, 0, 61, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }
        // ==========================================
    // GATE
    // ==========================================

    function drawGate() {
        const t = currentTarget();

        ctx.save();
        ctx.translate(480, 145);

        ctx.strokeStyle = '#6e8d69';
        ctx.lineWidth = 8;

        ctx.beginPath();
        ctx.moveTo(-105, 48);
        ctx.lineTo(-105, -35);

        ctx.quadraticCurveTo(0, -110, 105, -35);

        ctx.lineTo(105, 48);
        ctx.stroke();

        ctx.strokeStyle = '#b4c69a';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(-92, 40);
        ctx.lineTo(-92, -30);

        ctx.quadraticCurveTo(0, -94, 92, -30);

        ctx.lineTo(92, 40);
        ctx.stroke();

        ctx.fillStyle = '#101c15';
        ctx.fillRect(-70, -6, 140, 55);

        if (t) {
            ctx.fillStyle = pigments[t.pig].color;
            ctx.shadowColor = pigments[t.pig].glow;
            ctx.shadowBlur = 16;

            ctx.fillRect(-54, 12, 108, 8);

            ctx.shadowBlur = 0;

            ctx.fillStyle = '#e8e2c8';
            ctx.font = '600 11px Inter,Arial';
            ctx.textAlign = 'center';

            ctx.fillText(
                'GATE ' + (targetIndex + 1) + ' / ' + stages[level].targets.length,
                0,
                39
            );

            ctx.fillStyle = '#aebca8';
            ctx.font = '9px Inter,Arial';

            ctx.fillText(
                pigments[t.pig].name + ' · ' + t.level + '%',
                0,
                58
            );

        } else {
            ctx.fillStyle = '#a7d39c';
            ctx.textAlign = 'center';
            ctx.font = '600 12px Inter,Arial';
            ctx.fillText('NETWORK ALIGNED', 0, 35);
        }

        ctx.restore();
    }

    // ==========================================
    // CHAMELEON SKULL FLAMES
    // ==========================================

    function drawFlames() {
        const flicker = Math.sin(time * 13) * 3;
        const flicker2 = Math.cos(time * 9) * 2;

        ctx.save();

        ctx.shadowColor = '#ff4a13';
        ctx.shadowBlur = 22;

        const outerFlame = ctx.createLinearGradient(
            0, -70,
            0, -5
        );

        outerFlame.addColorStop(0, '#ffef9b');
        outerFlame.addColorStop(0.3, '#ff9b21');
        outerFlame.addColorStop(0.7, '#f0440d');
        outerFlame.addColorStop(1, '#9b1808');

        ctx.fillStyle = outerFlame;

        // Left flame.

        ctx.beginPath();
        ctx.moveTo(-17, -10);

        ctx.bezierCurveTo(
            -38, -25,
            -37, -50 - flicker,
            -25, -70 - flicker
        );

        ctx.bezierCurveTo(
            -25, -53,
            -12, -56,
            -13, -83 - flicker2
        );

        ctx.bezierCurveTo(
            2, -66,
            5, -48,
            -4, -27
        );

        ctx.closePath();
        ctx.fill();

        // Right flame.

        ctx.beginPath();
        ctx.moveTo(14, -10);

        ctx.bezierCurveTo(
            34, -27,
            37, -49,
            25, -73 - flicker2
        );

        ctx.bezierCurveTo(
            22, -53,
            9, -57,
            13, -86 - flicker
        );

        ctx.bezierCurveTo(
            -3, -64,
            -6, -45,
            4, -25
        );

        ctx.closePath();
        ctx.fill();

        // Central flame.

        ctx.beginPath();
        ctx.moveTo(-9, -35);

        ctx.bezierCurveTo(
            -15, -54,
            -5, -66 - flicker,
            0, -84 - flicker2
        );

        ctx.bezierCurveTo(
            8, -63,
            16, -54,
            9, -32
        );

        ctx.closePath();
        ctx.fill();

        // Smaller inner flames.

        ctx.shadowColor = '#fff3a0';
        ctx.shadowBlur = 15;

        ctx.fillStyle = '#ffd65b';

        ctx.beginPath();
        ctx.moveTo(-13, -24);
        ctx.quadraticCurveTo(-25, -44, -13, -60 - flicker);
        ctx.quadraticCurveTo(-8, -42, -5, -25);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(12, -24);
        ctx.quadraticCurveTo(25, -44, 13, -61 - flicker2);
        ctx.quadraticCurveTo(8, -42, 5, -25);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-4, -37);
        ctx.quadraticCurveTo(-7, -58, 1, -72 - flicker);
        ctx.quadraticCurveTo(8, -51, 4, -35);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    // ==========================================
    // CHAMELEON SKULL
    // ==========================================

    function drawChameleonSkull() {
        const jawMove = Math.sin(time * 4) * 1.2;

        ctx.save();

        // Flame glow behind the skull.

        ctx.shadowColor = '#ff4b12';
        ctx.shadowBlur = 25;

        ctx.fillStyle = 'rgba(255,95,15,.18)';

        ctx.beginPath();
        ctx.ellipse(0, -29, 25, 28, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;

        // Skull cranium.

        const skullGradient = ctx.createLinearGradient(
            -15, -55,
            15, -4
        );

        skullGradient.addColorStop(0, '#fff0c5');
        skullGradient.addColorStop(0.45, '#e0d3b3');
        skullGradient.addColorStop(1, '#968b77');

        ctx.fillStyle = skullGradient;
        ctx.strokeStyle = '#65594b';
        ctx.lineWidth = 1.5;

        ctx.beginPath();

        ctx.moveTo(-18, -37);

        ctx.quadraticCurveTo(-23, -59, -5, -60);
        ctx.quadraticCurveTo(18, -65, 21, -42);

        ctx.lineTo(19, -24);
        ctx.quadraticCurveTo(17, -12, 7, -10);

        ctx.lineTo(-7, -10);
        ctx.quadraticCurveTo(-19, -17, -18, -37);

        ctx.closePath();

        ctx.fill();
        ctx.stroke();

        // Extended chameleon snout.

        ctx.fillStyle = '#d5c6a4';

        ctx.beginPath();

        ctx.moveTo(-15, -34);

        ctx.quadraticCurveTo(-25, -31, -34, -24);
        ctx.quadraticCurveTo(-38, -19, -31, -15);

        ctx.lineTo(-12, -15);
        ctx.quadraticCurveTo(0, -18, 13, -23);

        ctx.lineTo(15, -36);
        ctx.closePath();

        ctx.fill();
        ctx.stroke();

        // Dark eye sockets.

        ctx.fillStyle = '#21140e';

        ctx.beginPath();
        ctx.ellipse(-10, -39, 7, 8, -0.2, 0, Math.PI * 2);
        ctx.ellipse(10, -39, 7, 8, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Glowing orange eyes.

        ctx.shadowColor = '#ff4b00';
        ctx.shadowBlur = 16;

        ctx.fillStyle = '#ff5b12';

        ctx.beginPath();
        ctx.ellipse(-10, -39, 4.2, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(10, -39, 4.2, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff2a0';

        ctx.beginPath();
        ctx.arc(-10, -39, 1.5, 0, Math.PI * 2);
        ctx.arc(10, -39, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;

        // Nose cavity.

        ctx.fillStyle = '#38271e';

        ctx.beginPath();
        ctx.moveTo(-3, -29);
        ctx.lineTo(0, -35);
        ctx.lineTo(4, -28);
        ctx.lineTo(1, -24);
        ctx.closePath();
        ctx.fill();

        // Nostril details.

        ctx.fillStyle = '#302018';

        ctx.beginPath();
        ctx.ellipse(-25, -22, 2, 1.5, 0, 0, Math.PI * 2);
        ctx.ellipse(-18, -21, 2, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Skeletal jaw.

        ctx.fillStyle = '#b7a98e';
        ctx.strokeStyle = '#665746';
        ctx.lineWidth = 1.2;

        ctx.beginPath();

        ctx.moveTo(-28, -15);

        ctx.quadraticCurveTo(-18, -8, -5, -11);
        ctx.quadraticCurveTo(10, -7, 25, -15);

        ctx.lineTo(22, -5 + jawMove);
        ctx.quadraticCurveTo(0, 2 + jawMove, -24, -5 + jawMove);

        ctx.closePath();

        ctx.fill();
        ctx.stroke();

        // Mouth cavity.

        ctx.fillStyle = '#28130e';

        ctx.beginPath();
        ctx.moveTo(-24, -15);
        ctx.quadraticCurveTo(0, -8, 24, -15);
        ctx.lineTo(21, -8 + jawMove);
        ctx.quadraticCurveTo(0, -3 + jawMove, -22, -8 + jawMove);
        ctx.closePath();
        ctx.fill();

        // Upper teeth.

        ctx.fillStyle = '#fff0d0';

        for (let i = 0; i < 7; i++) {
            const x = -20 + i * 6;

            ctx.beginPath();
            ctx.moveTo(x, -14);
            ctx.lineTo(x + 3, -14);
            ctx.lineTo(x + 1.5, -8);
            ctx.closePath();
            ctx.fill();
        }

        // Lower teeth.

        for (let i = 0; i < 6; i++) {
            const x = -17 + i * 6;

            ctx.beginPath();
            ctx.moveTo(x, -7 + jawMove);
            ctx.lineTo(x + 3, -7 + jawMove);
            ctx.lineTo(x + 1.5, -12 + jawMove);
            ctx.closePath();
            ctx.fill();
        }

        // Skull forehead details.

        ctx.strokeStyle = 'rgba(85,57,37,.7)';
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(-5, -53);
        ctx.lineTo(-2, -47);
        ctx.lineTo(-5, -43);

        ctx.moveTo(5, -53);
        ctx.lineTo(2, -47);
        ctx.lineTo(5, -43);

        ctx.stroke();

        ctx.restore();
    }
        // ==========================================
    // SENTRY CHARACTER
    // ==========================================

    function drawSentry() {
        const st = stages[level];

        if (!st.sentry) return;

        ctx.save();
        ctx.translate(sentryX, 366);

        // Shadow.

        ctx.fillStyle = 'rgba(0,0,0,.35)';

        ctx.beginPath();
        ctx.ellipse(0, 35, 30, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Body.

        ctx.fillStyle = '#101613';

        ctx.beginPath();
        ctx.ellipse(0, 0, 25, 32, 0, 0, Math.PI * 2);
        ctx.fill();

        // Body armor.

        ctx.fillStyle = '#34483a';

        ctx.beginPath();
        ctx.ellipse(0, 2, 17, 23, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shoulder details.

        ctx.strokeStyle = '#647b5d';
        ctx.lineWidth = 4;

        ctx.beginPath();

        ctx.moveTo(-13, 8);
        ctx.lineTo(-23, 31);

        ctx.moveTo(13, 8);
        ctx.lineTo(23, 31);

        ctx.stroke();

        // Animated flames and chameleon skull.

        drawFlames();
        drawChameleonSkull();

        // Burning aura.

        const alertActive = noise > 65;

        ctx.fillStyle =
            alertActive
                ? 'rgba(255,65,25,.28)'
                : noise > 40
                    ? 'rgba(255,115,45,.16)'
                    : 'rgba(255,150,65,.10)';

        ctx.beginPath();
        ctx.arc(0, -28, alertActive ? 68 + Math.sin(time * 9) * 6 : 55, 0, Math.PI * 2);
        ctx.fill();

        if (alertActive) {
            ctx.strokeStyle = 'rgba(255, 110, 65, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -28, 72 + Math.sin(time * 10) * 8, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    // ==========================================
    // PREDATOR EYES
    // ==========================================

    function drawEyes() {
        if (!stages[level].eyes) return;

        for (let i = 0; i < 3; i++) {
            const x = 170 + i * 310;
            const y = 92 + Math.sin(time * 1.7 + i * 2) * 14;

            const active = eyeNode === i;
            const targetNode = nodes[i];

            if (active && targetNode) {
                const beamAlpha = 0.08 + eyeAlert * 0.22;
                ctx.save();
                const beam = ctx.createLinearGradient(x, y, targetNode.x, targetNode.y);
                beam.addColorStop(0, `rgba(243, 208, 139, ${beamAlpha})`);
                beam.addColorStop(1, `rgba(238, 139, 114, ${beamAlpha * 0.35})`);
                ctx.fillStyle = beam;
                ctx.beginPath();
                ctx.moveTo(x - 10, y + 6);
                ctx.lineTo(x + 10, y + 6);
                ctx.lineTo(targetNode.x + 56, targetNode.y + 40);
                ctx.lineTo(targetNode.x - 56, targetNode.y + 40);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }

            ctx.save();
            ctx.translate(x, y);

            ctx.globalAlpha = active ? 0.95 : 0.42;

            ctx.fillStyle = active ? (eyeAlert > 0.65 ? '#ee8b72' : '#d5b87c') : '#8da77b';
            ctx.shadowColor = active ? (eyeAlert > 0.65 ? '#ff7a55' : '#f3d08b') : '#6b9b69';
            ctx.shadowBlur = active ? 22 : 8;

            ctx.beginPath();
            ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#172019';

            ctx.beginPath();
            ctx.arc(0, 0, 7, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#f2e7c4';

            ctx.beginPath();
            ctx.arc(2, -2, 2.5, 0, Math.PI * 2);
            ctx.fill();

            if (active && eyeAlert > 0) {
                ctx.shadowBlur = 0;
                ctx.strokeStyle = eyeAlert > 0.65 ? '#ff8b6b' : '#f3d7a4';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 0, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * eyeAlert);
                ctx.stroke();
            }

            ctx.restore();
        }

        if (eyeNode >= 0) {
            const onWatched = selected === eyeNode;
            ctx.fillStyle = onWatched ? 'rgba(238,139,114,.09)' : 'rgba(231,179,104,.06)';
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = onWatched ? '#ffad96' : '#f3d7a4';
            ctx.font = '600 12px Inter,Arial';
            ctx.textAlign = 'center';

            ctx.fillText(
                onWatched
                    ? 'PREDATOR GAZE LOCKED — SWITCH NODE!'
                    : 'PREDATOR GAZE ON ' + (nodes[eyeNode]?.name.toUpperCase() || 'NODE') + ' — STAY CLEAR',
                480,
                555
            );
        }
    }

    // ==========================================
    // MAIN DRAW FUNCTION
    // ==========================================

    function drawTargetVineLink() {
        const t = currentTarget();
        if (!t || !nodes[t.node]) return;

        const n = nodes[t.node];
        const p = pigments[t.pig];
        const pulse = 0.55 + Math.sin(time * 4.5) * 0.25;
        const cpX = (n.x + 480) * 0.5;
        const cpY = Math.min(n.y, 175) - 42;

        ctx.save();

        // Outer chromatic vine glow.
        ctx.strokeStyle = p.glow;
        ctx.globalAlpha = 0.24 * pulse;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(n.x, n.y - 60);
        ctx.quadraticCurveTo(cpX, cpY, 480, 175);
        ctx.stroke();

        // Animated energy dashes flowing toward the gate.
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 10]);
        ctx.lineDashOffset = -time * 48;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(n.x, n.y - 60);
        ctx.quadraticCurveTo(cpX, cpY, 480, 175);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.restore();
    }

    function draw() {
        drawBackground();
        drawTargetVineLink();
        drawGate();
        drawEyes();

        nodes.forEach(drawNode);

        drawSentry();
        drawParticles();

        // Floating flow arrows.

        nodes.forEach((n, i) => {
            ctx.fillStyle = pigments[n.pig].color;
            ctx.globalAlpha = 0.65;
            ctx.font = '18px Georgia';
            ctx.textAlign = 'center';

            ctx.fillText(
                n.flow >= 0 ? '↑' : '↓',
                n.x,
                n.y - 83
            );

            ctx.globalAlpha = 1;
        });

        // High-noise danger vignette.

        if (stages[level].sentry && noise > 65) {
            const dangerAlpha = ((noise - 65) / 35) * (0.28 + Math.sin(time * 8) * 0.08);
            const vig = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 580);
            vig.addColorStop(0, 'rgba(220, 75, 45, 0)');
            vig.addColorStop(1, `rgba(220, 75, 45, ${dangerAlpha})`);
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, W, H);
        }

        // HUD strip.

        ctx.fillStyle = 'rgba(5,13,10,.65)';
        ctx.fillRect(18, 18, 220, 34);

        ctx.fillStyle = '#dce6d5';
        ctx.font = '10px Inter,Arial';
        ctx.textAlign = 'left';

        ctx.fillText(
            'CHROMATIC VINE NETWORK',
            30,
            39
        );

        ctx.fillStyle = 'rgba(5,13,10,.65)';
        ctx.fillRect(720, 18, 220, 34);

        ctx.fillStyle = '#c9d7c6';
        ctx.textAlign = 'right';

        ctx.fillText(
            'GATES ' + targetIndex + '/' + stages[level].targets.length + ' · ' + score + ' PTS',
            925,
            39
        );

        // Noise meter.

        ctx.fillStyle = '#14221a';
        ctx.fillRect(24, 565, 180, 10);

        ctx.fillStyle =
            noise > 65 ? '#dc765e' : '#c2b17c';

        ctx.fillRect(
            24,
            565,
            180 * noise / 100,
            10
        );

        ctx.strokeStyle = '#71856d';
        ctx.strokeRect(24, 565, 180, 10);

        ctx.fillStyle = '#aebca8';
        ctx.textAlign = 'left';
        ctx.font = '9px Inter,Arial';

        ctx.fillText('NOISE', 24, 557);

        // Paused banner.

        if (gameState === 'paused') {
            ctx.fillStyle = 'rgba(6, 16, 13, 0.58)';
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#e8ddb9';
            ctx.font = '500 34px Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillText('PAUSED', W / 2, H / 2 - 8);
            ctx.fillStyle = '#b5c2b6';
            ctx.font = '13px Inter, Arial';
            ctx.fillText('Press P or Escape to resume', W / 2, H / 2 + 22);
        }
    }
        // ==========================================
    // GAME UPDATE LOOP
    // ==========================================

    let lastFrame = 0;

    function tick(timestamp) {
        const delta = Math.min(
            (timestamp - lastFrame) / 1000 || 0,
            0.05
        );

        lastFrame = timestamp;
        if (gameState !== 'paused') {
            time += delta;
        }

        if (gameState === 'playing') {
            // Gradually reduce noise (slower when nearing alert threshold).

            const decayRate = noise > 65 ? 1.6 : 2.8;
            noise = Math.max(0, noise - delta * decayRate);

            // Trigger sentry failure if noise reaches maximum.

            if (stages[level].sentry && noise >= 100) {
                finish(false);
                updateHud();
            } else {
                // Update sentry movement.

                if (stages[level].sentry) {
                    sentryX = 480 + Math.sin(time * 0.65) * 180;
                }

                // Update predator-eye gaze lock-on and evasion.

                if (stages[level].eyes && nodes.length > 0) {
                    if (eyeNode < 0) {
                        eyeCooldown -= delta * (noise > 55 ? 1.6 : 1);
                        if (eyeCooldown <= 0) {
                            eyeNode = Math.random() < 0.7
                                ? selected
                                : Math.floor(Math.random() * nodes.length);
                            eyeTimer = 0;
                            eyeAlert = 0;
                            playTone(280, 0.14, 'triangle', 0.02);
                        }
                    } else {
                        eyeTimer += delta;
                        const watchingSelected = selected === eyeNode;
                        const chargeRate = watchingSelected
                            ? (noise > 65 ? 0.5 : 0.34)
                            : 0.16;
                        eyeAlert = Math.min(1, eyeAlert + delta * chargeRate);

                        if (eyeAlert >= 1) {
                            const watched = nodes[eyeNode];
                            if (watchingSelected && watched) {
                                addNoise(22);
                                playTone(190, 0.24, 'sawtooth', 0.035);
                                spawnText(watched.x, watched.y - 84, 'SPOTTED! +22 NOISE', '#ff9b82');
                                spawnBurst(watched.x, watched.y - 20, '#ee8b72', 16);
                                $('fieldNotes').textContent =
                                    'A camouflage eye caught you lingering. Switch nodes before its ring completes.';
                            }
                            eyeNode = -1;
                            eyeAlert = 0;
                            eyeTimer = 0;
                            eyeCooldown = Math.max(2.2, 4.8 - noise * 0.025);
                        } else if (!watchingSelected && eyeTimer > 4.2) {
                            eyeNode = -1;
                            eyeAlert = 0;
                            eyeTimer = 0;
                            eyeCooldown = 3.2;
                        }
                    }
                }

                // Update vessel liquid levels based on flow rate.

                nodes.forEach(n => {
                    n.level += n.flow * delta * 6.5;

                    if (n.level >= 100) {
                        n.level = 100;
                        n.flow = -Math.abs(n.flow) * 0.65;
                    } else if (n.level <= 0) {
                        n.level = 0;
                        n.flow = Math.abs(n.flow) * 0.65;
                    }

                    if (n.pigmentPulse > 0) {
                        n.pigmentPulse = Math.max(
                            0,
                            n.pigmentPulse - delta * 1.8
                        );
                    }
                });

                updateParticles(delta);
                updateHud();
            }
        } else {
            updateParticles(delta);
        }

        draw();

        requestAnimationFrame(tick);
    }

    // ==========================================
    // MOUSE INPUT
    // ==========================================

    function getCanvasPoint(event) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (W / rect.width),
            y: (event.clientY - rect.top) * (H / rect.height)
        };
    }

    function findNodeAt(x, y) {
        return nodes.findIndex(n =>
            x >= n.x - 52 &&
            x <= n.x + 52 &&
            y >= n.y - 68 &&
            y <= n.y + 104
        );
    }

    canvas.addEventListener('click', event => {
        if (gameState !== 'playing') return;

        const pt = getCanvasPoint(event);
        const idx = findNodeAt(pt.x, pt.y);
        if (idx >= 0) {
            chooseNode(idx);
        }
    });

    canvas.addEventListener('mousemove', event => {
        if (gameState !== 'playing') {
            hoveredNode = -1;
            canvas.style.cursor = 'default';
            return;
        }
        const pt = getCanvasPoint(event);
        hoveredNode = findNodeAt(pt.x, pt.y);
        canvas.style.cursor = hoveredNode >= 0 ? 'pointer' : 'crosshair';
    });

    canvas.addEventListener('mouseleave', () => {
        hoveredNode = -1;
    });

    // ==========================================
    // KEYBOARD CONTROLS
    // ==========================================

    window.addEventListener('keydown', event => {
        const key = event.key.toLowerCase();

        if (gameState === 'intro') {
            if (key === 'enter' || key === ' ') {
                event.preventDefault();
                resetStage(0);
            }
            return;
        }

        if (gameState === 'won' || gameState === 'lost') {
            if (key === 'enter') {
                event.preventDefault();
                handleEndAction();
            } else if (key === 'r') {
                event.preventDefault();
                resetStage(level);
            }
            return;
        }

        if (gameState === 'paused') {
            if (key === 'p' || key === 'escape') {
                event.preventDefault();
                togglePause();
            } else if (key === 'r') {
                event.preventDefault();
                resetStage(level);
            }
            return;
        }

        if (gameState !== 'playing') return;

        switch (key) {
            case 'p':
            case 'escape':
                event.preventDefault();
                togglePause();
                break;

            case '1':
            case '2':
            case '3':
                event.preventDefault();
                chooseNode(Number(key) - 1);
                break;

            case 'arrowleft':
                event.preventDefault();
                chooseNode((selected - 1 + nodes.length) % nodes.length);
                break;

            case 'arrowright':
                event.preventDefault();
                chooseNode((selected + 1) % nodes.length);
                break;

            case 'w':
            case 'arrowup':
                event.preventDefault();
                changeFlow(event.shiftKey ? 0.1 : 0.4, event.shiftKey ? 3 : 7);
                break;

            case 's':
            case 'arrowdown':
                event.preventDefault();
                changeFlow(event.shiftKey ? -0.1 : -0.4, event.shiftKey ? 3 : 7);
                break;

            case 'q':
                event.preventDefault();
                changePigment(-1);
                break;

            case 'e':
                event.preventDefault();
                changePigment(1);
                break;

            case ' ':
                event.preventDefault();
                openGate();
                break;

            case 'r':
                event.preventDefault();
                resetStage(level);
                break;
        }
    });

    // ==========================================
    // BUTTON EVENTS
    // ==========================================

    function handleEndAction() {
        if (gameState === 'won') {
            resetStage(level < stages.length - 1 ? level + 1 : 0);
        } else {
            resetStage(level);
        }
    }

    function toggleSound() {
        sound = !sound;
        const soundBtn = $('soundBtn');
        if (soundBtn) {
            soundBtn.textContent = sound ? 'SOUND: ON' : 'SOUND: OFF';
        }
        if (sound) {
            playTone(440, 0.08, 'sine', 0.03);
        }
    }

    const startButton = $('startBtn');
    const endButton = $('endBtn');
    const flowDownButton = $('flowDown');
    const flowUpButton = $('flowUp');
    const pigmentPrevButton = $('pigmentPrev');
    const pigmentNextButton = $('pigmentNext');
    const gateButton = $('gateBtn');
    const restartButton = $('restartBtn');
    const soundButton = $('soundBtn');

    if (startButton) {
        startButton.addEventListener('click', () => resetStage(0));
    }

    if (endButton) {
        endButton.addEventListener('click', handleEndAction);
    }

    if (flowDownButton) {
        flowDownButton.addEventListener('click', () => changeFlow(-0.4));
    }

    if (flowUpButton) {
        flowUpButton.addEventListener('click', () => changeFlow(0.4));
    }

    if (pigmentPrevButton) {
        pigmentPrevButton.addEventListener('click', () => changePigment(-1));
    }

    if (pigmentNextButton) {
        pigmentNextButton.addEventListener('click', () => changePigment(1));
    }

    if (gateButton) {
        gateButton.addEventListener('click', openGate);
    }

    if (restartButton) {
        restartButton.addEventListener('click', () => resetStage(level));
    }

    if (soundButton) {
        soundButton.addEventListener('click', toggleSound);
    }

    // ==========================================
    // START GAME
    // ==========================================

    showIntro();

    requestAnimationFrame(tick);

})();