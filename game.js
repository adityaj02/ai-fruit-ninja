/**
 * ============================
 * CONFIG / PERFORMANCE TUNING
 * ============================
 */
const SMOOTHING = 0.75;
const FILTER = 0.6;
const MAX_PARTICLES = 300;
const MAX_TRAIL = 8;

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
        this.decay = Math.random() * 0.05 + 0.02;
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
        this.gravity = 0.25;
        this.vy = -Math.sqrt(2 * this.gravity * (h * (0.6 + Math.random() * 0.25)));
        this.vx = ((w / 2 - this.x) / (w / 2)) * 3 + (Math.random() - 0.5) * 3;
        this.rotation = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;
        this.size = 60;
        this.sliced = false;
        this.removed = false;
    }
    getRandomType() {
        const types = [
            { emoji: '🍎', color: '#ff4757' },
            { emoji: '🍌', color: '#ffd32a' },
            { emoji: '🍉', color: '#2ecc71' },
            { emoji: '🍊', color: '#ffa502' },
            { emoji: '🥥', color: '#f1f2f6' },
            { emoji: '💣', color: '#000', isBomb: true }
        ];
        return types[Math.floor(Math.random() * types.length)];
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotationSpeed;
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

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const startBtn = document.getElementById('start-btn');
const loadingText = document.getElementById('loading-text');
const startScreen = document.getElementById('start-screen');
const flashOverlay = document.getElementById('flash-overlay');

let fruits = [], slicedFruits = [], particles = [];
let score = 0, lives = 5, isGameRunning = false;
let handX = -100, handY = -100;
let targetHandX = -100, targetHandY = -100;
let lastTargetX = 0, lastTargetY = 0;
let trail = [];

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

    gameLoop();
    spawnFruitLoop();
}

function spawnFruitLoop() {
    if (!isGameRunning) return;
    if (Math.random() < 0.12 + score * 0.001) {
        fruits.push(new Fruit(canvasElement.width, canvasElement.height));
        if (Math.random() < 0.15)
            fruits.push(new Fruit(canvasElement.width, canvasElement.height));
    }
    setTimeout(spawnFruitLoop, 500);
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 10 && particles.length < MAX_PARTICLES; i++)
        particles.push(new Particle(x, y, color));
}

function createBombExplosion(x, y) {
    flashOverlay.style.opacity = '0.9';
    setTimeout(() => flashOverlay.style.opacity = '0', 100);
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
function gameLoop() {
    if (!isGameRunning) return;

    handX += (targetHandX - handX) * SMOOTHING;
    handY += (targetHandY - handY) * SMOOTHING;

    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    trail.push({ x: handX, y: handY });
    if (trail.length > MAX_TRAIL) trail.shift();

    canvasCtx.shadowBlur = 12;
    canvasCtx.shadowColor = 'cyan';
    canvasCtx.lineCap = 'round';
    for (let i = 0; i < trail.length - 1; i++) {
        canvasCtx.beginPath();
        canvasCtx.moveTo(trail[i].x, trail[i].y);
        canvasCtx.lineTo(trail[i + 1].x, trail[i + 1].y);
        canvasCtx.lineWidth = (i / trail.length) * 8;
        canvasCtx.strokeStyle = `rgba(0,255,255,${i / trail.length})`;
        canvasCtx.stroke();
    }
    canvasCtx.shadowBlur = 0;

    for (let i = fruits.length - 1; i >= 0; i--) {
        const fruit = fruits[i];
        fruit.update();
        fruit.draw(canvasCtx);

        const dx = handX - fruit.x;
        const dy = handY - fruit.y;
        const hitRadius = fruit.size * 1.1;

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

    slicedFruits = slicedFruits.filter(f => (f.update(), f.draw(canvasCtx), f.life > 0));
    particles = particles.filter(p => (p.update(), p.draw(canvasCtx), p.life > 0));

    // Cursor (1.75x)
    canvasCtx.beginPath();
    canvasCtx.arc(handX, handY, 10.5, 0, Math.PI * 2);
    canvasCtx.fillStyle = "#fff";
    canvasCtx.shadowBlur = 12;
    canvasCtx.shadowColor = "cyan";
    canvasCtx.fill();
    canvasCtx.shadowBlur = 0;

    if (lives <= 0) return gameOver();
    requestAnimationFrame(gameLoop);
}

/**
 * ============================
 * MEDIAPIPE
 * ============================
 */
function onResults(results) {
    if (results.multiHandLandmarks?.length) {
        const tip = results.multiHandLandmarks[0][8];
        const rawX = tip.x * canvasElement.width;
        const rawY = tip.y * canvasElement.height;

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

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 0,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

hands.onResults(onResults);

const camera = new Camera(videoElement, {
    onFrame: async () => await hands.send({ image: videoElement }),
    width: 640,
    height: 480
});

camera.start().then(() => {
    loadingText.style.display = 'none';
    startBtn.style.display = 'block';
});
