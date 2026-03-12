// --- GAME ENGINE SETUP ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const hud = document.getElementById('hud');
const scoreDisplay = document.getElementById('scoreDisplay');
const energyFill = document.getElementById('energyFill');
const startMenu = document.getElementById('startMenu');
const gameOverMenu = document.getElementById('gameOverMenu');
const leaderboardMenu = document.getElementById('leaderboardMenu');
const finalScoreDisplay = document.getElementById('finalScoreDisplay');
const leaderboardBody = document.getElementById('leaderboardBody');
const playerNameInput = document.getElementById('playerNameInput');

// Buttons
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const saveScoreBtn = document.getElementById('saveScoreBtn');
const showLeaderboardBtn = document.getElementById('showLeaderboardBtn');
const backToMenuBtn = document.getElementById('backToMenuBtn');

// Images
const imgSpaceship = document.getElementById('img-spaceship');
const imgAsteroid = document.getElementById('img-asteroid');
const imgOrb = document.getElementById('img-orb');

// Resize canvas to match window
function resizeCanvas() {
    canvas.width = document.getElementById('game-container').clientWidth;
    canvas.height = document.getElementById('game-container').clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- AUDIO SYNTHESIS (Web Audio API) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'shoot' || type === 'collect') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.1);
        gainNode.gain.setValueAtTime(0.3, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
    } else if (type === 'explosion') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.exponentialRampToValueAtTime(10, now + 0.5);
        gainNode.gain.setValueAtTime(0.5, now);
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
        osc.start(now);
        osc.stop(now + 0.5);
    }
}

// Background Music 
let bgmOsc = null;
let bgmGain = null;
let bgmInterval = null;
const notes = [220, 261.63, 329.63, 261.63]; // A3, C4, E4, C4
let noteIndex = 0;

function startBGM() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    stopBGM();

    bgmInterval = setInterval(() => {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        const now = audioCtx.currentTime;
        osc.type = 'square';
        osc.frequency.setValueAtTime(notes[noteIndex] / 2, now); // Octave lower

        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

        osc.start(now);
        osc.stop(now + 0.2);

        noteIndex = (noteIndex + 1) % notes.length;
    }, 250); // 240 BPM eighth notes approx
}

function stopBGM() {
    if (bgmInterval) {
        clearInterval(bgmInterval);
        bgmInterval = null;
    }
}

// --- INPUT HANDLING ---
const keys = {
    w: false, a: false, s: false, d: false,
    ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false
};

window.addEventListener('keydown', (e) => {
    if (keys.hasOwnProperty(e.key)) {
        keys[e.key] = true;
    }
});
window.addEventListener('keyup', (e) => {
    if (keys.hasOwnProperty(e.key)) {
        keys[e.key] = false;
    }
});

// --- GAME CLASSES ---

class Spaceship {
    constructor() {
        this.width = 60;
        this.height = 60;
        this.x = canvas.width / 2;
        this.y = canvas.height / 2;
        this.baseSpeed = 5;
        this.vx = 0;
        this.vy = 0;
        this.friction = 0.9;
        this.radius = 25; // For collision
    }

    update() {
        // Input logic
        let accX = 0;
        let accY = 0;

        if (keys.w || keys.ArrowUp) accY = -1;
        if (keys.s || keys.ArrowDown) accY = 1;
        if (keys.a || keys.ArrowLeft) accX = -1;
        if (keys.d || keys.ArrowRight) accX = 1;

        // Normalize diagonal movement
        if (accX !== 0 && accY !== 0) {
            const length = Math.sqrt(accX * accX + accY * accY);
            accX /= length;
            accY /= length;
        }

        this.vx += accX * 1.5;
        this.vy += accY * 1.5;

        // Apply friction
        this.vx *= this.friction;
        this.vy *= this.friction;

        this.x += this.vx;
        this.y += this.vy;

        // Screen bounds
        if (this.x < 0) this.x = canvas.width;
        if (this.x > canvas.width) this.x = 0;
        if (this.y < 0) this.y = canvas.height;
        if (this.y > canvas.height) this.y = 0;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Calculate rotation based on velocity
        let angle = Math.atan2(this.vy, this.vx);
        if (Math.abs(this.vx) < 0.1 && Math.abs(this.vy) < 0.1) {
            angle = -Math.PI / 2; // Point up default
        }
        ctx.rotate(angle + Math.PI / 2); // Adjust since image might point up

        if (imgSpaceship.complete) {
            ctx.drawImage(imgSpaceship, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            // Fallback shape
            ctx.fillStyle = '#0ff';
            ctx.beginPath();
            ctx.moveTo(0, -this.height / 2);
            ctx.lineTo(this.width / 2, this.height / 2);
            ctx.lineTo(-this.width / 2, this.height / 2);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }
}

class Asteroid {
    constructor(speedMultiplier) {
        this.radius = Math.random() * 20 + 20; // 20 to 40
        this.width = this.radius * 2;
        this.height = this.radius * 2;

        // Spawn on edges
        if (Math.random() > 0.5) {
            this.x = Math.random() > 0.5 ? -this.width : canvas.width + this.width;
            this.y = Math.random() * canvas.height;
        } else {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() > 0.5 ? -this.height : canvas.height + this.height;
        }

        // Move towards center generally
        const angle = Math.atan2(canvas.height / 2 - this.y, canvas.width / 2 - this.x) + (Math.random() - 0.5);
        const speed = (Math.random() * 2 + 1) * speedMultiplier;

        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.1;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.rotation += this.rotSpeed;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        if (imgAsteroid.complete) {
            ctx.drawImage(imgAsteroid, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            ctx.fillStyle = '#888';
            ctx.beginPath();
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    isOffScreen() {
        return (this.x < -100 || this.x > canvas.width + 100 || this.y < -100 || this.y > canvas.height + 100);
    }
}

class Orb {
    constructor() {
        this.radius = 15;
        this.width = 30;
        this.height = 30;
        this.x = Math.random() * (canvas.width - 100) + 50;
        this.y = Math.random() * (canvas.height - 100) + 50;
        this.pulse = 0;
    }

    update() {
        this.pulse += 0.1;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        const scale = 1 + Math.sin(this.pulse) * 0.1;
        ctx.scale(scale, scale);

        if (imgOrb.complete) {
            ctx.drawImage(imgOrb, -this.width / 2, -this.height / 2, this.width, this.height);
        } else {
            ctx.fillStyle = '#0ff';
            ctx.beginPath();
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 10;
        this.vy = (Math.random() - 0.5) * 10;
        this.life = 1.0;
        this.decay = Math.random() * 0.05 + 0.02;
        this.color = color;
        this.size = Math.random() * 4 + 2;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
    }

    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

class Star {
    constructor() {
        this.reset();
        this.y = Math.random() * canvas.height; // initial spread
    }

    reset() {
        this.x = Math.random() * canvas.width;
        this.y = 0;
        this.size = Math.random() * 2 + 0.5;
        this.speed = this.size * 2;
        this.brightness = Math.random();
    }

    update(speedMultiplier) {
        this.y += this.speed * speedMultiplier;
        if (this.y > canvas.height) {
            this.reset();
        }
    }

    draw(ctx) {
        ctx.fillStyle = `rgba(255, 255, 255, ${this.brightness})`;
        ctx.fillRect(this.x, this.y, this.size, this.size);
    }
}

// --- GAME STATE & LOOP ---
let gameState = 'start'; // start, playing, gameover
let ship;
let asteroids = [];
let orbs = [];
let particles = [];
let stars = [];
let score = 0;
let energy = 100;
let difficultyMultiplier = 1;
let frames = 0;
let animationId;

// Init Stars
for (let i = 0; i < 150; i++) {
    stars.push(new Star());
}

function initGame() {
    ship = new Spaceship();
    asteroids = [];
    orbs = [];
    particles = [];
    score = 0;
    energy = 100;
    difficultyMultiplier = 1;
    frames = 0;

    // Spawn initial orb
    orbs.push(new Orb());

    scoreDisplay.innerText = score;
    updateEnergyUI();

    hud.classList.remove('hidden');
    startMenu.classList.add('hidden');
    gameOverMenu.classList.add('hidden');
    leaderboardMenu.classList.add('hidden');

    gameState = 'playing';
    startBGM();

    if (animationId) cancelAnimationFrame(animationId);
    gameLoop();
}

function gameOver() {
    gameState = 'gameover';
    stopBGM();
    playSound('explosion');

    // Create explosion particles at ship location
    for (let i = 0; i < 50; i++) {
        particles.push(new Particle(ship.x, ship.y, '#f00'));
        particles.push(new Particle(ship.x, ship.y, '#ff0'));
    }

    hud.classList.add('hidden');
    gameOverMenu.classList.remove('hidden');
    finalScoreDisplay.innerText = score;
    playerNameInput.value = '';
    saveScoreBtn.disabled = false;
    saveScoreBtn.innerText = 'SAVE';
}

function updateEnergyUI() {
    energyFill.style.width = `${energy}%`;
    if (energy < 30) {
        energyFill.style.background = '#f00';
        energyFill.style.boxShadow = '0 0 10px #f00';
    } else {
        energyFill.style.background = '#f0f';
        energyFill.style.boxShadow = '0 0 10px #f0f';
    }
}

function checkCollisions() {
    // Ship vs Asteroids
    for (const asteroid of asteroids) {
        const dx = ship.x - asteroid.x;
        const dy = ship.y - asteroid.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < ship.radius + asteroid.radius * 0.8) {
            // Collision!
            gameOver();
            return;
        }
    }

    // Ship vs Orbs
    for (let i = orbs.length - 1; i >= 0; i--) {
        const orb = orbs[i];
        const dx = ship.x - orb.x;
        const dy = ship.y - orb.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < ship.radius + orb.radius) {
            // Collected
            playSound('collect');
            score += 10 * Math.floor(difficultyMultiplier);
            energy = Math.min(100, energy + 15);
            scoreDisplay.innerText = score;
            updateEnergyUI();

            // Particles
            for (let p = 0; p < 15; p++) {
                particles.push(new Particle(orb.x, orb.y, '#0ff'));
            }

            orbs.splice(i, 1);

            // Spawn new orb
            setTimeout(() => {
                if (gameState === 'playing') orbs.push(new Orb());
            }, 500);
        }
    }
}

function gameLoop() {
    if (gameState !== 'playing') {
        // Just render background and particles if game over
        ctx.fillStyle = '#050510';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        stars.forEach(s => { s.update(0.2); s.draw(ctx); });

        particles.forEach((p, i) => {
            p.update();
            p.draw(ctx);
            if (p.life <= 0) particles.splice(i, 1);
        });

        if (gameState === 'gameover') {
            animationId = requestAnimationFrame(gameLoop);
        }
        return;
    }

    frames++;

    // Clear Canvas
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Update Difficulty & Energy Drain
    difficultyMultiplier += 0.0005;

    if (frames % 10 === 0) {
        energy -= 0.5 * difficultyMultiplier;
        updateEnergyUI();
        if (energy <= 0) {
            gameOver();
            return;
        }
    }

    // Spawn Asteroids
    const spawnRate = Math.max(20, 100 - (difficultyMultiplier * 10)); // Faster spawning over time
    if (frames % Math.floor(spawnRate) === 0) {
        asteroids.push(new Asteroid(difficultyMultiplier));
    }

    // Draw & Update entities
    stars.forEach(s => {
        s.update(difficultyMultiplier);
        s.draw(ctx);
    });

    orbs.forEach(o => {
        o.update();
        o.draw(ctx);
    });

    for (let i = asteroids.length - 1; i >= 0; i--) {
        const ast = asteroids[i];
        ast.update();
        ast.draw(ctx);
        if (ast.isOffScreen()) asteroids.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw(ctx);
        if (p.life <= 0) particles.splice(i, 1);
    }

    ship.update();
    ship.draw(ctx);

    checkCollisions();

    animationId = requestAnimationFrame(gameLoop);
}

// Initial draw for menu background
function drawMenuBg() {
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    stars.forEach(s => { s.update(0.5); s.draw(ctx); });
    if (gameState === 'start') {
        requestAnimationFrame(drawMenuBg);
    }
}
drawMenuBg();

// --- LEADERBOARD LOCALSTORAGE LOGIC ---

function getScores() {
    const scores = localStorage.getItem('spaceSurvivalScores');
    return scores ? JSON.parse(scores) : [];
}

function saveScore() {
    let name = playerNameInput.value.trim().toUpperCase();
    if (!name) name = 'UNK';
    if (name.length > 3) name = name.substring(0, 3);

    const scores = getScores();
    scores.push({ name, score });

    // Sort descending
    scores.sort((a, b) => b.score - a.score);

    // Keep top 10
    const top10 = scores.slice(0, 10);
    localStorage.setItem('spaceSurvivalScores', JSON.stringify(top10));

    saveScoreBtn.innerText = 'SAVED';
    saveScoreBtn.disabled = true;

    renderLeaderboard();
}

function renderLeaderboard() {
    const scores = getScores();
    leaderboardBody.innerHTML = '';

    if (scores.length === 0) {
        leaderboardBody.innerHTML = '<tr><td colspan="3" style="text-align:center">No records found.</td></tr>';
        return;
    }

    scores.forEach((s, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${index + 1}</td>
            <td>${s.name}</td>
            <td>${s.score}</td>
        `;
        leaderboardBody.appendChild(tr);
    });
}

// --- EVENT LISTENERS ---
startBtn.addEventListener('click', () => {
    // Initializing AudioContext must happen on user interaction
    if (audioCtx.state === 'suspended') audioCtx.resume();
    initGame();
});

restartBtn.addEventListener('click', initGame);

saveScoreBtn.addEventListener('click', saveScore);

showLeaderboardBtn.addEventListener('click', () => {
    gameOverMenu.classList.add('hidden');
    leaderboardMenu.classList.remove('hidden');
    renderLeaderboard();
});

backToMenuBtn.addEventListener('click', () => {
    leaderboardMenu.classList.add('hidden');
    gameOverMenu.classList.add('hidden');
    startMenu.classList.remove('hidden');
    gameState = 'start';
    drawMenuBg();
});
