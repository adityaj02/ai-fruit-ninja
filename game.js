/**
 * ============================
 * CONFIG / PERFORMANCE TUNING
 * ============================
 */
// ✅ USER'S STABLE CURSOR SETTINGS
const SMOOTHING = 0.75; // High responsiveness
const FILTER = 0.6;     // Low jitter

const MAX_PARTICLES = 200;      // Limit for FPS
const MAX_TRAIL = 14;           
const SNAP_SPEED_THRESHOLD = 20;
const MAX_VELOCITY = 60;

/**
 * ============================
 * SOUND + HAPTICS
 * ============================
 */
const sounds = {
    slice: new Audio("assets/slice.mp3"),
    bomb: new Audio("assets/bomb.mp3"),
    gameOver: new Audio("assets/gameover.mp3")
};

Object.values(sounds).forEach(s => {
    s.preload = "auto";
    s.volume = 0.6;
});

// Background music
const bgm = new Audio("assets/bgm.mp3");
bgm.loop = true;
bgm.volume = 0.3;
bgm.preload = "auto";

function playSound(sound) {
    if (!sound) return;
    sound.currentTime = 0;
    sound.play().catch(() => {});
}

function triggerHaptics(duration = 40) {
    if (navigator.vibrate) navigator.vibrate(duration);
}

/**
 * ============================
 * GAME OBJECTS
 * ============================
 */
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 5 + 2;
        this.speedX = Math.random() * 10 - 5;
        this.speedY = Math.random() * 10 - 5;
        this.color = color;
        this.life = 1.0;
        this.decay = Math.random() * 0.05 + 0.03;
    }
    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life -= this.decay;
    }
    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

class SlicedFruit {
    constructor(x, y, emoji, side, rotation) {
        this.x = x;
        this.y = y;
        this.vx = side * (3 + Math.random() * 3);
        this.vy = -3 - Math.random() * 3;
        this.rotation = rotation;
        this.rotationSpeed = side * (0.1 + Math.random() * 0.1);
        this.emoji = emoji;
        this.side = side;
        this.gravity = 0.25;
        this.life = 1;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotationSpeed;
        this.life -= 0.015;
    }
    draw(ctx) {
        if (this.life <= 0) return;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.globalAlpha = this.life;
        ctx.beginPath();
        this.side === -1 ? ctx.rect(-60, -60, 60, 120) : ctx.rect(0, -60, 60, 120);
        ctx.clip();
        ctx.font = "60px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.emoji, 0, 0);
        ctx.restore();
    }
}

class Fruit {
    constructor(w, h) {
        this.type = this.getRandomType();
        this.x = (Math.random() * 0.8 + 0.1) * w;
        this.y = h + 100;
        
        // --- PHYSICS TUNING (Higher Arc, Safe) ---
        // Gravity increases slightly with difficulty later, but starts reasonable
        const difficulty = Math.min(score / 250, 1);
        this.gravity = 0.13 + difficulty * 0.05;

        // ✅ FIX 1: Higher Apex (60% to 78% of screen height)
        // This ensures fruit goes high enough to be fun but stays visible
        const apexRatio = 0.60 + difficulty * 0.18; // Maxes out around 78% up
        const targetHeight = h * apexRatio;
        
        // Calculate exact velocity needed to reach that height
        this.vy = -Math.sqrt(2 * this.gravity * targetHeight);

        // Horizontal Movement
        const sideForce = ((w / 2 - this.x) / (w / 2));
        this.vx = sideForce * (1.2 + difficulty * 0.8) + (Math.random() - 0.5) * (1.2 + difficulty * 0.6);

        this.rotation = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;
        this.size = 60;
        this.sliced = false;
        this.removed = false;
    }

    getRandomType() {
        const safeFruits = [
            { emoji: '🍎', color: '#ff4757' },
            { emoji: '🍌', color: '#ffd32a' },
            { emoji: '🍉', color: '#2ecc71' },
            { emoji: '🍊', color: '#ffa502' },
            { emoji: '🥥', color: '#f1f2f6' }
        ];
        const bombs = [
            { emoji: '💣', color: '#000', isBomb: true }
        ];

        // No bombs in the beginning
        if (score < 50) {
            return safeFruits[Math.floor(Math.random() * safeFruits.length)];
        }

        // 15% Bomb chance later
        return Math.random() < 0.15
            ? bombs[0]
            : safeFruits[Math.floor(Math.random() * safeFruits.length)];
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotationSpeed;
        
        // ✅ SAFETY: Prevent fruit from going way off-screen top
        if (this.y < 70) {
            this.y = 70;
            this.vy = Math.max(this.vy, 0); // Stop rising
        }

        if (this.y > window.innerHeight + 150) this.removed = true;
    }
    draw(ctx) {
        if (this.sliced) return;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.font = `${this.size}px Arial`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.type.emoji, 0, 0);
        ctx.restore();
    }
}

/**
 * ============================
 * ENGINE
 * ============================
 */
const videoElement = document.querySelector('.input_video');
const canvasElement = document.querySelector('.output_canvas');
const canvasCtx = canvasElement.getContext('2d');

// UI Elements
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const startBtn = document.getElementById('start-btn');
const loadingText = document.getElementById('loading-text');
const startScreen = document.getElementById('start-screen');
const flashOverlay = document.getElementById('flash-overlay');

// Game State
let fruits = [], slicedFruits = [], particles = [];
let score = 0, lives = 5, isGameRunning = false;
let handX = -100, handY = -100;
let targetHandX = -100, targetHandY = -100;
let lastTargetX = 0, lastTargetY = 0;
let trail = [];
let handSpeed = 0;

function resizeCanvas() {
    canvasElement.width = window.innerWidth;
    canvasElement.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function startGame() {
    // 🔓 Unlock audio
    Object.values(sounds).forEach(s => {
        s.play().then(() => { s.pause(); s.currentTime = 0; }).catch(() => {});
    });
    bgm.play().catch(() => {});

    score = 0;
    lives = 5;
    fruits = [];
    slicedFruits = [];
    particles = [];
    trail = [];
    isGameRunning = true;

    startScreen.style.display = 'none';
    scoreEl.innerText = score;
    livesEl.innerText = lives;

    // Safe Start (Delay first fruit)
    setTimeout(() => {
        fruits.push(new Fruit(canvasElement.width, canvasElement.height));
    }, 1500); 

    gameLoop();
}

// Spawning Logic
let lastSpawnTime = 0;
let spawnInterval = 800; 

// ✅ DIFFICULTY: VERY SLOW START -> GRADUAL SPEED UP
function handleSpawning(delta) {
    lastSpawnTime += delta;

    let maxFruits;
    let baseInterval;

    if (score < 20) {
        // Phase 1: Adaptation (Single fruit, very slow)
        maxFruits = 1;
        baseInterval = 1400; // Tweaked for flow
    } else if (score < 60) {
        // Phase 2: Gentle (2 fruits, slow)
        maxFruits = 2;
        baseInterval = 1600;
    } else if (score < 150) {
        // Phase 3: Normal
        maxFruits = 3;
        baseInterval = 1200;
    } else if (score < 250) {
        // Phase 4: Fast
        maxFruits = 4;
        baseInterval = 900;
    } else {
        // Phase 5: Arcade Limit
        maxFruits = 5;
        baseInterval = 750;
    }

    // Gentle adjustment
    spawnInterval = Math.max(baseInterval - score * 0.9, 520);

    if (lastSpawnTime >= spawnInterval && fruits.length < maxFruits) {
        fruits.push(new Fruit(canvasElement.width, canvasElement.height));

        // Rare double spawn only late game
        if (score > 100 && Math.random() < 0.15 && fruits.length < maxFruits) {
            fruits.push(new Fruit(canvasElement.width, canvasElement.height));
        }

        lastSpawnTime = 0;
    }
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 10 && particles.length < MAX_PARTICLES; i++)
        particles.push(new Particle(x, y, color));
}

function createBombExplosion(x, y) {
    if(flashOverlay) {
        flashOverlay.style.opacity = '0.9';
        setTimeout(() => flashOverlay.style.opacity = '0', 100);
    }
    document.body.classList.add('shake-active');
    setTimeout(() => document.body.classList.remove('shake-active'), 500);

    playSound(sounds.bomb);
    triggerHaptics(120);

    bgm.volume = 0.15;
    setTimeout(() => bgm.volume = 0.3, 500);

    const colors = ['#FF4500', '#FF0000', '#FFA500', '#333', '#000'];
    for (let i = 0; i < 40 && particles.length < MAX_PARTICLES; i++) {
        const p = new Particle(x, y, colors[Math.floor(Math.random() * colors.length)]);
        p.speedX *= 3;
        p.speedY *= 3;
        p.size *= 1.5;
        particles.push(p);
    }
}

function gameOver() {
    isGameRunning = false;
    bgm.pause();
    bgm.currentTime = 0;

    playSound(sounds.gameOver);
    triggerHaptics(200);

    startScreen.style.display = 'flex';
    startScreen.querySelector('h1').innerText = 'Game Over!';
    startScreen.querySelector('p').innerText = `Final Score: ${score}`;
    startBtn.innerText = 'Try Again';
}

/**
 * ============================
 * GAME LOOP
 * ============================
 */
let lastTime = performance.now();

function gameLoop(now = performance.now()) {
    if (!isGameRunning) return;
    
    const delta = now - lastTime;
    lastTime = now;

    // Logic updates
    handleSpawning(delta);

    // --- ✅ STABLE MOTION (User's Preference) ---
    const prevHandX = handX;
    const prevHandY = handY;

    // Smoothly interpolate towards the target
    handX += (targetHandX - handX) * SMOOTHING;
    handY += (targetHandY - handY) * SMOOTHING;

    // Calculate speed for effects & hit forgiveness
    handSpeed = Math.hypot(handX - prevHandX, handY - prevHandY); 

    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    // Update Trail
    trail.push({ x: handX, y: handY });
    if (trail.length > MAX_TRAIL) trail.shift();

    // --- TRAIL RENDERING ---
    if (trail.length > 1) {
        const g = canvasCtx.createLinearGradient(
            trail[0].x, trail[0].y,
            trail[trail.length - 1].x, trail[trail.length - 1].y
        );
        g.addColorStop(0, "rgba(0,255,255,0)");    // Fade out
        g.addColorStop(0.5, "rgba(0,255,255,0.8)"); // Body
        g.addColorStop(1, "#ffffff");               // Tip

        canvasCtx.strokeStyle = g;
        canvasCtx.lineCap = "round";
        canvasCtx.lineJoin = "round";
        canvasCtx.shadowBlur = 0; // Performance: No shadow on trail

        canvasCtx.beginPath();
        for (let i = 0; i < trail.length - 1; i++) {
            // Visual Hack: Boost width based on speed
            const trailWidth = (i / trail.length) * (10 + Math.min(30, handSpeed) * 0.7);
            canvasCtx.lineWidth = trailWidth;
            
            canvasCtx.beginPath();
            canvasCtx.moveTo(trail[i].x, trail[i].y);
            canvasCtx.lineTo(trail[i + 1].x, trail[i + 1].y);
            canvasCtx.stroke();
        }
    }

    // --- NEON BLADE SNAP ---
    if (handSpeed > 15) {
        canvasCtx.shadowBlur = 45;
        canvasCtx.shadowColor = "#00ffff";
    }

    // --- Neon Tip Visual ---
    if (handSpeed > SNAP_SPEED_THRESHOLD) {
        canvasCtx.beginPath();
        canvasCtx.arc(handX, handY, 22 + handSpeed * 0.4, 0, Math.PI * 2);

        const glow = canvasCtx.createRadialGradient(
            handX, handY, 0,
            handX, handY, 30
        );
        glow.addColorStop(0, "rgba(255,255,255,0.9)");
        glow.addColorStop(0.4, "rgba(0,255,255,0.8)");
        glow.addColorStop(1, "rgba(0,255,255,0)");

        canvasCtx.fillStyle = glow;
        canvasCtx.fill();
    }
    canvasCtx.shadowBlur = 0; // Reset after snap

    // --- FRUIT LOGIC ---
    for (let i = fruits.length - 1; i >= 0; i--) {
        const fruit = fruits[i];
        fruit.update();
        fruit.draw(canvasCtx);

        const dx = handX - fruit.x;
        const dy = handY - fruit.y;
        
        // ✅ FIX 2: FAIR BOMB LOGIC
        let hitRadius;
        if (fruit.type.isBomb) {
            // Bombs have a SMALLER, FIXED hit radius
            // They ignore speed forgiveness, so you don't hit them by accident
            hitRadius = fruit.size * 0.75; 
        } else {
            // Fruits get huge hitboxes when you move fast
            const forgiveness = 1.0 + (handSpeed * 0.05); 
            hitRadius = fruit.size * forgiveness;
        }

        if (!fruit.sliced && dx * dx + dy * dy < hitRadius * hitRadius) {
            fruit.sliced = true;

            if (fruit.type.isBomb) {
                createBombExplosion(fruit.x, fruit.y);
                lives--;
            } else {
                slicedFruits.push(new SlicedFruit(fruit.x, fruit.y, fruit.type.emoji, -1, fruit.rotation));
                slicedFruits.push(new SlicedFruit(fruit.x, fruit.y, fruit.type.emoji, 1, fruit.rotation));
                createExplosion(fruit.x, fruit.y, fruit.type.color);
                playSound(sounds.slice);
                triggerHaptics(40);
                score += 10;
            }
            scoreEl.innerText = score;
            livesEl.innerText = lives;
        }

        if (fruit.removed && !fruit.sliced && !fruit.type.isBomb) {
            lives--;
            livesEl.innerText = lives;
            fruit.sliced = true; 
        }

        if (fruit.removed || fruit.sliced) fruits.splice(i, 1);
    }

    // --- RENDER PARTICLES & SLICES ---
    slicedFruits = slicedFruits.filter(f => (f.update(), f.draw(canvasCtx), f.life > 0));
    particles = particles.filter(p => (p.update(), p.draw(canvasCtx), p.life > 0));

    // Cursor
    canvasCtx.beginPath();
    canvasCtx.arc(handX, handY, 16, 0, Math.PI * 2);
    canvasCtx.fillStyle = "#fff";
    canvasCtx.shadowBlur = 22;
    canvasCtx.shadowColor = "cyan";
    canvasCtx.fill();
    canvasCtx.shadowBlur = 0;

    if (lives <= 0) return gameOver();
    requestAnimationFrame(gameLoop);
}

/**
 * ============================
 * MEDIAPIPE HAND TRACKING
 * ============================
 */
function onResults(results) {
    if (results.multiHandLandmarks?.length) {
        const tip = results.multiHandLandmarks[0][8];
        const rawX = tip.x * canvasElement.width;
        const rawY = tip.y * canvasElement.height;

        // ✅ STABLE TRACKING (From your preferred code)
        // Simple low-pass filter to remove jitter
        targetHandX = lastTargetX + (rawX - lastTargetX) * FILTER;
        targetHandY = lastTargetY + (rawY - lastTargetY) * FILTER;

        lastTargetX = targetHandX;
        lastTargetY = targetHandY;

        if (handX === -100) {
            handX = targetHandX;
            handY = targetHandY;
        }
    }
}

const hands = new Hands({
    locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}`
});

// Max FPS Config
hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 0,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

hands.onResults(onResults);

// Low Res for FPS
const camera = new Camera(videoElement, {
    onFrame: async () => await hands.send({ image: videoElement }),
    width: 480,
    height: 360
});

camera.start().then(() => {
    loadingText.style.display = 'none';
    startBtn.style.display = 'block';
});

startBtn.addEventListener('click', startGame);