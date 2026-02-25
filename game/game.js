// --- Audio Context ---
let audioCtx;
let engineOsc;
let engineGain;
let audioInit = false;

function initAudio() {
    if (audioInit) return;
    audioInit = true;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Engine sound
    engineOsc = audioCtx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.setValueAtTime(50, audioCtx.currentTime);

    // Filter to make it muddy
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, audioCtx.currentTime);

    engineGain = audioCtx.createGain();
    engineGain.gain.setValueAtTime(0.1, audioCtx.currentTime);

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audioCtx.destination);

    engineOsc.start();
}

document.getElementById('start-screen').addEventListener('click', () => {
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('ui').style.display = 'block';
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
});

function updateEngineSound(currentSpeed) {
    if (!audioInit || !engineOsc) return;
    const baseFreq = 40;
    // Map speed to frequency (engine revs)
    let freq = baseFreq + Math.abs(currentSpeed) * 1.5;
    engineOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
}

// --- Sensor Data Handling ---
let currentTiltX = 0;
let currentTiltY = 0;
let currentTiltZ = -1.0; // Z axis: gravity (~-1.0 when flat)

const statusEl = document.getElementById('status');
const tiltEl = document.getElementById('tilt');
const scoreEl = document.getElementById('score');
const speedEl = document.getElementById('speed');
const livesEl = document.getElementById('lives');
const gameOverEl = document.getElementById('game-over');
const finalScoreEl = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');

function connect() {
    const ws = new WebSocket('ws://localhost:8765');

    ws.onopen = () => {
        statusEl.innerText = "SENSORS CONNECTED";
        statusEl.style.color = "#55ff55";
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        currentTiltX = data.x;
        currentTiltY = data.y;
        currentTiltZ = data.z;
        tiltEl.innerText = `TILT: X: ${currentTiltX.toFixed(2)} | Y: ${currentTiltY.toFixed(2)} | Z: ${currentTiltZ.toFixed(2)}`;
    };

    ws.onclose = () => {
        statusEl.innerText = "DISCONNECTED. RETRYING...";
        statusEl.style.color = "#ff5555";
        setTimeout(connect, 2000);
    };

    ws.onerror = (err) => {
        console.error('WebSocket Error: ', err);
    };
}

connect();

// --- Three.js Setup (Wasteland Canyon Style) ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd2a679); // Desert sand
scene.fog = new THREE.FogExp2(0xd2a679, 0.015); // Thick dust in distance

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
// Dynamic camera position will be updated in animate loop
camera.position.set(0, 5, 20);
camera.lookAt(0, 2, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Lights
const ambientLight = new THREE.AmbientLight(0xffddaa, 0.5); // Warm ambient
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffdd88, 1.5); // Harsh desert sun
dirLight.position.set(-50, 60, -20);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 200;
dirLight.shadow.camera.left = -60;
dirLight.shadow.camera.right = 60;
dirLight.shadow.camera.top = 60;
dirLight.shadow.camera.bottom = -60;
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0x88bbff, 0.3); // Sky reflection fill
fillLight.position.set(50, 20, 50);
scene.add(fillLight);

// Materials
const sandMat = new THREE.MeshLambertMaterial({ color: 0xc29669 });
const rockMat = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
const rustyMat = new THREE.MeshLambertMaterial({ color: 0x8b3a00 }); // Rusty car
const darkMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
const scrapMat = new THREE.MeshLambertMaterial({ color: 0x555555 }); // Metal scraps/spikes

const roadWidth = 60; // Wider canyon

// Creating scrolling desert terrain with Canyon Walls
const terrainChunks = [];
const chunkLen = 100;

function createCanyonChunk() {
    const chunkGroup = new THREE.Group();

    // 1. Central Road (flat with very subtle texture)
    const roadGeo = new THREE.PlaneGeometry(roadWidth, chunkLen, 10, 10);
    const posAttribute = roadGeo.attributes.position;
    for (let i = 0; i < posAttribute.count; i++) {
        // Very subtle bumps only — just for visual texture, not enough to float
        const x = posAttribute.getX(i);
        const y = posAttribute.getY(i);
        let zBump = Math.cos(y * 0.15) * 0.08 + Math.sin(x * 0.25) * 0.05;
        posAttribute.setZ(i, zBump);
    }
    roadGeo.computeVertexNormals();

    const road = new THREE.Mesh(roadGeo, sandMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    chunkGroup.add(road);

    // 2. Canyon Walls (Left and Right)
    const wallHeight = 25;
    const wallThickness = 20;

    // Left Wall
    const leftWallGeo = new THREE.BoxGeometry(wallThickness, wallHeight, chunkLen, 4, 4, 4);
    // Rough up the wall
    const lwPos = leftWallGeo.attributes.position;
    for (let i = 0; i < lwPos.count; i++) {
        lwPos.setX(i, lwPos.getX(i) + (Math.random() - 0.5) * 3);
        lwPos.setZ(i, lwPos.getZ(i) + (Math.random() - 0.5) * 3);
    }
    leftWallGeo.computeVertexNormals();
    const lWall = new THREE.Mesh(leftWallGeo, rockMat);
    lWall.position.set(-roadWidth / 2 - wallThickness / 2, wallHeight / 2 - 2, 0);
    lWall.castShadow = true;
    lWall.receiveShadow = true;
    chunkGroup.add(lWall);

    // Right Wall
    const rightWallGeo = new THREE.BoxGeometry(wallThickness, wallHeight, chunkLen, 4, 4, 4);
    const rwPos = rightWallGeo.attributes.position;
    for (let i = 0; i < rwPos.count; i++) {
        rwPos.setX(i, rwPos.getX(i) + (Math.random() - 0.5) * 3);
        rwPos.setZ(i, rwPos.getZ(i) + (Math.random() - 0.5) * 3);
    }
    rightWallGeo.computeVertexNormals();
    const rWall = new THREE.Mesh(rightWallGeo, rockMat);
    rWall.position.set(roadWidth / 2 + wallThickness / 2, wallHeight / 2 - 2, 0);
    rWall.castShadow = true;
    rWall.receiveShadow = true;
    chunkGroup.add(rWall);

    // Random Debris on road
    for (let j = 0; j < 8; j++) {
        const type = Math.random();
        let debris;
        if (type > 0.5) {
            debris = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.random() * 1.5 + 0.5), rockMat);
        } else {
            // Rusty scrap
            debris = new THREE.Mesh(new THREE.BoxGeometry(Math.random() * 2 + 1, 0.5, Math.random() * 2 + 1), scrapMat);
            debris.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        }
        debris.position.set((Math.random() - 0.5) * (roadWidth - 10), 0.5, (Math.random() - 0.5) * chunkLen);
        debris.castShadow = true;
        chunkGroup.add(debris);
    }

    return chunkGroup;
}

for (let i = 0; i < 4; i++) {
    const chunk = createCanyonChunk();
    chunk.position.z = -i * chunkLen + chunkLen / 2;
    scene.add(chunk);
    terrainChunks.push(chunk);
}

// Player Vehicle (Rusty Wasteland Buggy)
const playerGroup = new THREE.Group();
playerGroup.position.y = 0.0;
scene.add(playerGroup);

// Buggy Body
const bodyGeo = new THREE.BoxGeometry(2.5, 1.2, 5);
const playerBody = new THREE.Mesh(bodyGeo, rustyMat);
playerBody.castShadow = true;
playerBody.position.y = 1.0;
playerGroup.add(playerBody);

// Buggy Spikes/Details
const spikeGeo = new THREE.ConeGeometry(0.2, 1, 4);
for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(spikeGeo, scrapMat);
    s.position.set(-1.3 + i * 1.3, 1.5, 2.5);
    s.rotation.x = Math.PI / 2;
    s.castShadow = true;
    playerGroup.add(s);
}

// Tires
const tireGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.6, 16);
function createTire(px, pz) {
    const tire = new THREE.Mesh(tireGeo, darkMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(px, 0.8, pz);
    tire.castShadow = true;
    playerGroup.add(tire);
    return tire;
}
const tires = [
    createTire(-1.5, 1.8), createTire(1.5, 1.8),
    createTire(-1.5, -1.8), createTire(1.5, -1.8)
];

// Exhaust (Particle effect simpler placeholder)
// We will just scale a mesh
const exhaustGeo = new THREE.SphereGeometry(0.4, 8, 8);
const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.5 });
const exhaust = new THREE.Mesh(exhaustGeo, exhaustMat);
exhaust.position.set(-1.0, 1.2, -2.8);
playerGroup.add(exhaust);

// Competitors (Other AI cars)
const competitors = [];

function createCompetitorCar() {
    const carGroup = new THREE.Group();
    const cMat = new THREE.MeshLambertMaterial({ color: Math.random() > 0.5 ? 0x222222 : 0x551111 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 5.5), cMat);
    body.position.y = 1.2;
    body.castShadow = true;
    carGroup.add(body);

    // Add wheels
    const w1 = new THREE.Mesh(tireGeo, darkMat); w1.rotation.z = Math.PI / 2; w1.position.set(-1.6, 0.8, 1.8); carGroup.add(w1);
    const w2 = new THREE.Mesh(tireGeo, darkMat); w2.rotation.z = Math.PI / 2; w2.position.set(1.6, 0.8, 1.8); carGroup.add(w2);
    const w3 = new THREE.Mesh(tireGeo, darkMat); w3.rotation.z = Math.PI / 2; w3.position.set(-1.6, 0.8, -1.8); carGroup.add(w3);
    const w4 = new THREE.Mesh(tireGeo, darkMat); w4.rotation.z = Math.PI / 2; w4.position.set(1.6, 0.8, -1.8); carGroup.add(w4);

    // Custom data
    carGroup.userData = {
        speedBase: 40 + Math.random() * 30, // Their speed (some are fast, some slow)
        laneWidth: (Math.random() - 0.5) * (roadWidth - 8),
        wobblePhase: Math.random() * Math.PI * 2
    };
    return carGroup;
}

function spawnCompetitor() {
    const comp = createCompetitorCar();
    comp.position.x = comp.userData.laneWidth;
    comp.position.y = 0;
    comp.position.z = -250; // spawn far ahead
    scene.add(comp);
    competitors.push(comp);
}

// Initial competitors — spawn far ahead so no instant collision
for (let i = 0; i < 3; i++) {
    spawnCompetitor();
    competitors[competitors.length - 1].position.z = -300 - Math.random() * 200;
}

// Game State
const MAX_LIVES = 5;
let lives = MAX_LIVES;
let score = 0;
let distance = 0;
let speed = 30; // Start with idle speed so you're always moving
let isGameOver = false;
let compSpawnTimer = 3; // Delay first competitor spawn
let invincibleTimer = 1.0; // 1 second of invincibility at start (down from 3s)
let hitFlashTimer = 0; // Visual feedback on hit
let jumpVelocity = 0; // Vertical velocity for jump
let isJumping = false;
let jumpCooldown = 0; // Prevent spamming jump
const JUMP_THRESHOLD = -0.6; // Z must exceed this to trigger jump (less negative = lifted)
const GRAVITY = 25; // How fast you fall back down
const JUMP_FORCE = 10; // Initial upward velocity

function updateLivesUI() {
    livesEl.innerText = '❤️'.repeat(lives) + '🖤'.repeat(MAX_LIVES - lives);
}
updateLivesUI();

const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    if (isGameOver) {
        playerGroup.rotation.y += 0.02;
        playerGroup.position.z -= speed * 0.01;
        if (engineGain && engineGain.gain.value > 0) engineGain.gain.value *= 0.9;
        renderer.render(scene, camera);
        return;
    }

    const delta = clock.getDelta();
    // Use an absolute time for sine waves
    const time = clock.getElapsedTime();

    // -- Controls & Logic --

    // 1. Steering (Left/Right mapping from currentTiltX)
    const steerSensitivity = 40.0;
    let steerVelocity = currentTiltX * steerSensitivity;
    playerGroup.position.x += steerVelocity * delta;

    // Road boundaries (kept inside canyon walls)
    const bound = roadWidth / 2 - 3.0;
    if (playerGroup.position.x > bound) playerGroup.position.x = bound;
    if (playerGroup.position.x < -bound) playerGroup.position.x = -bound;

    // Visual leaning of buggy
    const maxLean = Math.PI / 8;
    let targetRotationZ = currentTiltX * 0.5;
    if (targetRotationZ > maxLean) targetRotationZ = maxLean;
    if (targetRotationZ < -maxLean) targetRotationZ = -maxLean;
    playerGroup.rotation.z += (targetRotationZ - playerGroup.rotation.z) * 10 * delta;

    // 2. Acceleration / Braking (Forward/Backward mapping from currentTiltY)
    // Backward tilt = negative Y = brake. Forward tilt = positive Y = accelerate.
    let throttle = currentTiltY * 2.5;
    if (Math.abs(throttle) < 0.1) throttle = 0; // Deadzone

    let targetSpeed = speed;
    const idleSpeed = 30; // Cruise speed when not touching throttle
    const brakeMinSpeed = 5; // Brakes can slow you down to this
    if (throttle > 0) {
        targetSpeed += throttle * 60 * delta; // Accelerate
    } else if (throttle < 0) {
        targetSpeed += throttle * 150 * delta; // Brake HARD
    } else {
        // Coast toward idle speed
        if (speed > idleSpeed) {
            targetSpeed -= 15 * delta;
        } else if (speed < idleSpeed) {
            targetSpeed += 20 * delta; // Slowly return to idle
        }
    }

    // Limit speed
    const maxSpeed = 180;
    if (targetSpeed > maxSpeed) targetSpeed = maxSpeed;
    // Allow braking to slow you way down, but never fully stop
    if (throttle < 0) {
        if (targetSpeed < brakeMinSpeed) targetSpeed = brakeMinSpeed;
    } else {
        if (targetSpeed < idleSpeed) targetSpeed = Math.min(idleSpeed, targetSpeed + 20 * delta);
    }

    speed += (targetSpeed - speed) * 4 * delta;

    // Keep car firmly on ground — only tiny visual bob (unless jumping)
    let bump = Math.sin(distance * 0.3) * 0.03 * (speed / maxSpeed);

    // 3. JUMP (Z-axis: lift MacBook up to jump)
    if (jumpCooldown > 0) jumpCooldown -= delta;
    if (!isJumping && jumpCooldown <= 0 && currentTiltZ > JUMP_THRESHOLD) {
        // Z went above threshold = MacBook was lifted!
        isJumping = true;
        jumpVelocity = JUMP_FORCE;
        jumpCooldown = 0.8; // Cooldown before next jump
    }

    if (isJumping) {
        jumpVelocity -= GRAVITY * delta;
        playerGroup.position.y += jumpVelocity * delta;

        // Landed
        if (playerGroup.position.y <= 0.0) {
            playerGroup.position.y = 0.0 + bump;
            isJumping = false;
            jumpVelocity = 0;
        }
    } else {
        playerGroup.position.y = 0.0 + bump;
    }

    // Exhaust animation
    let exhaustScale = 1.0 + Math.random() * (speed / maxSpeed);
    exhaust.scale.set(exhaustScale, exhaustScale, exhaustScale);
    exhaust.material.opacity = 0.2 + (throttle > 0 ? 0.4 : 0.0);

    // Camera: locked behind the car, always looking forward
    camera.position.x = playerGroup.position.x * 0.3; // Slight follow on X for gentle feel
    camera.position.y = 4.0;
    camera.position.z = playerGroup.position.z + 14;
    camera.lookAt(playerGroup.position.x, 1.0, playerGroup.position.z - 20);

    distance += speed * delta;
    score = Math.floor(distance / 10);
    scoreEl.innerText = `SCORE: ${score}`;
    speedEl.innerText = `SPEED: ${Math.floor(speed)} km/h`;

    // Update Engine audio
    updateEngineSound(speed);

    // Tire rotation
    tires.forEach(t => t.rotation.x -= (speed * delta * 0.5));

    // Animate Terrain Chunks
    for (let chunk of terrainChunks) {
        chunk.position.z += speed * delta;

        // Loop terrain continuously
        if (chunk.position.z > chunkLen * 1.5) {
            chunk.position.z -= chunkLen * 4;
            // Optional: Reseed debris/rocks within this chunk here
        }
    }

    // Spawning competitors
    compSpawnTimer -= delta;
    if (compSpawnTimer <= 0) {
        spawnCompetitor();
        compSpawnTimer = 0.5 + Math.random() * 2.0;
    }

    // Update invincibility timer
    if (invincibleTimer > 0) invincibleTimer -= delta;

    // Move competitors and check collisions
    // Use simple distance-based collision for tighter, fairer detection
    const playerX = playerGroup.position.x;
    const playerZ = playerGroup.position.z;
    const playerHalfW = 1.25; // Adjusted to match 2.5 width
    const playerHalfL = 2.5;  // Adjusted to match 5 long

    for (let i = competitors.length - 1; i >= 0; i--) {
        let comp = competitors[i];

        // Relative speed logic (they drive along Z relative to you)
        let relativeSpeed = speed - comp.userData.speedBase;
        comp.position.z += relativeSpeed * delta;

        // Add some lateral wobble so they aren't static
        comp.position.x = comp.userData.laneWidth + Math.sin(time * 2 + comp.userData.wobblePhase) * 2;

        // Animate their wheels
        comp.children.slice(1).forEach(w => w.rotation.x -= (comp.userData.speedBase * delta * 0.5));

        // Distance-based collision (AABB overlap using actual positions)
        const compX = comp.position.x;
        const compZ = comp.position.z;
        const compHalfW = 1.4;  // Adjusted to match 2.8 wide
        const compHalfL = 2.75; // Adjusted to match 5.5 long

        const overlapX = Math.abs(playerX - compX) < (playerHalfW + compHalfW);
        const overlapZ = Math.abs(playerZ - compZ) < (playerHalfL + compHalfL);

        // -- Visual Feedback Loop --
        if (hitFlashTimer > 0) {
            hitFlashTimer -= delta;
            // Flash red when hit
            playerBody.material.color.set(Math.floor(time * 20) % 2 === 0 ? 0xff0000 : 0x8b3a00);
        } else if (invincibleTimer > 0) {
            // Blink when invincible
            playerGroup.visible = Math.floor(time * 15) % 2 === 0;
            playerBody.material.color.set(0x8b3a00);
        } else {
            playerGroup.visible = true;
            playerBody.material.color.set(0x8b3a00);
        }

        // Only collide if invincibility has worn off AND not jumping over them
        if (invincibleTimer <= 0 && !isJumping && overlapX && overlapZ) {
            loseLife(comp);
        }

        // Remove if passed far behind the camera
        if (comp.position.z > 30) {
            scene.remove(comp);
            competitors.splice(i, 1);
        }
    }

    renderer.render(scene, camera);
}

function loseLife(hitComp) {
    lives--;
    updateLivesUI();
    hitFlashTimer = 1.0; // 1 sec flash
    invincibleTimer = 2.0; // 2 sec invincibility after hit

    // Push the competitor away so you don't multi-hit
    if (hitComp) {
        hitComp.position.z += 20;
    }

    if (lives <= 0) {
        gameOver();
    }
}

function gameOver() {
    isGameOver = true;
    statusEl.innerText = "WASTED";
    statusEl.style.color = "#ff0000";
    finalScoreEl.innerText = `SCORE: ${score}`;
    gameOverEl.style.display = 'flex';
}

function restartGame() {
    // Remove all competitor meshes from scene
    for (let comp of competitors) {
        scene.remove(comp);
    }
    competitors.length = 0;

    // Reset player
    playerGroup.position.set(0, 0.0, 0);
    playerGroup.rotation.set(0, 0, 0);

    // Reset state
    lives = MAX_LIVES;
    score = 0;
    distance = 0;
    speed = 30;
    isGameOver = false;
    compSpawnTimer = 3;
    invincibleTimer = 3.0;
    hitFlashTimer = 0;
    jumpVelocity = 0;
    isJumping = false;
    jumpCooldown = 0;

    // Reset UI
    updateLivesUI();
    scoreEl.innerText = 'SCORE: 0';
    speedEl.innerText = 'SPEED: 30 km/h';
    statusEl.innerText = 'SENSORS CONNECTED';
    statusEl.style.color = '#55ff55';
    gameOverEl.style.display = 'none';

    // Reset terrain
    for (let i = 0; i < terrainChunks.length; i++) {
        terrainChunks[i].position.z = -i * chunkLen + chunkLen / 2;
    }

    // Spawn fresh competitors far away
    for (let i = 0; i < 3; i++) {
        spawnCompetitor();
        competitors[competitors.length - 1].position.z = -300 - Math.random() * 200;
    }

    // Reset clock so delta isn't huge
    clock.getDelta();
}

restartBtn.addEventListener('click', restartGame);

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
