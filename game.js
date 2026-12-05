const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE = 40;
const levelData = [
  { name: 'The Lost Forest', difficulty: 'VERY EASY · NO TIME LIMIT', theme: 'forest', cols: 24, rows: 15, seconds: 0, lives: 0, fragments: 0, speed: 1, obstacleCount: 19, objective: 'Wander through the forest to complete your map.' },
  { name: 'The Mysterious Valley', difficulty: 'EASY · 2:30 MINUTES', theme: 'valley', cols: 24, rows: 15, seconds: 150, lives: 4, fragments: 2, speed: 1.35, obstacleCount: 23, objective: 'Find the map fragments and chart the valley before time runs out.' },
  { name: 'The Dark Caves', difficulty: 'MEDIUM · 2:20 MINUTES', theme: 'caves', cols: 24, rows: 15, seconds: 140, lives: 3, fragments: 3, speed: 1.65, obstacleCount: 31, objective: 'Navigate the cave passages, collect every fragment, and mind the shadows.' },
  { name: 'The Frozen Kingdom', difficulty: 'HARD · 1:55 MINUTES', theme: 'frozen', cols: 24, rows: 15, seconds: 115, lives: 3, fragments: 3, speed: 1.8, obstacleCount: 29, objective: 'Keep moving on the ice, evade the patrols, and chart every frozen zone.' },
  { name: 'The Final Frontier', difficulty: 'VERY HARD · 2:00 MINUTES', theme: 'frontier', cols: 24, rows: 15, seconds: 120, lives: 3, fragments: 4, speed: 2.1, obstacleCount: 34, objective: 'Combine everything you have learned to chart the final frontier.' }
];

const palettes = {
  forest: { ground: '#526b42', light: '#607a4d', dark: '#354d35', water: '#345d61', obstacle: '#26392b', accent: '#a5be74', fog: '#202e26' },
  valley: { ground: '#85744a', light: '#a08a58', dark: '#665b3c', water: '#3e6970', obstacle: '#47412f', accent: '#d3bd71', fog: '#302d26' },
  caves: { ground: '#534f5c', light: '#69616d', dark: '#3b3a47', water: '#345864', obstacle: '#292b34', accent: '#ae9bd2', fog: '#24242e' },
  frozen: { ground: '#7795a0', light: '#95b2b4', dark: '#5d7885', water: '#4d788f', obstacle: '#455d6c', accent: '#d8e6d9', fog: '#293941' },
  frontier: { ground: '#89704e', light: '#a38859', dark: '#66583f', water: '#3d6870', obstacle: '#40392d', accent: '#d2a873', fog: '#302b25' }
};

const ui = {
  overlay: document.getElementById('gameOverlay'),
  progressValue: document.getElementById('progressValue'),
  progressFill: document.getElementById('progressFill'),
  progressCaption: document.getElementById('progressCaption'),
  fragmentValue: document.getElementById('fragmentValue'),
  fragmentSlots: document.getElementById('fragmentSlots'),
  fragmentHint: document.getElementById('fragmentHint'),
  scoreValue: document.getElementById('scoreValue'),
  livesValue: document.getElementById('livesValue'),
  timeValue: document.getElementById('timeValue'),
  levelIndex: document.getElementById('levelIndex'),
  levelName: document.getElementById('levelName'),
  levelDifficulty: document.getElementById('levelDifficulty'),
  objectiveText: document.getElementById('objectiveText'),
  levelList: document.getElementById('levelList'),
  toast: document.getElementById('toast'),
  overlayIcon: document.getElementById('overlayIcon'),
  overlayEyebrow: document.getElementById('overlayEyebrow'),
  overlayTitle: document.getElementById('overlayTitle'),
  overlayText: document.getElementById('overlayText'),
  overlayActions: document.getElementById('overlayActions')
};

let currentLevel = 0;
let unlockedLevel = 0;
let score = 0;
let gameState = 'menu';
let map = [];
let player = { x: 2, y: 2 };
let collected = 0;
let lives = 0;
let timeLeft = 0;
let discoveredCount = 0;
let totalWalkable = 0;
let lastTick = 0;
let animationFrame = 0;
let lastMoveAt = 0;
let toastTimeout = 0;
let soundEnabled = true;
const keys = new Set();
const completedLevels = new Set();

function hash(x, y, seed) {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function createMap(index) {
  const data = levelData[index];
  const seed = index + 7;
  const cells = [];
  for (let y = 0; y < data.rows; y += 1) {
    const row = [];
    for (let x = 0; x < data.cols; x += 1) {
      const edge = x === 0 || y === 0 || x === data.cols - 1 || y === data.rows - 1;
      const cell = { type: edge ? 'wall' : 'ground', seen: false, fragment: false, hazard: false, gate: false, slick: false };
      if (!edge) {
        const noise = hash(x, y, seed);
        const creek = (y === 5 || y === 6) && x > 5 && x < 18 && (index === 1 || index === 4);
        const caveWall = index === 2 && ((x === 7 && y > 2 && y < 12 && y !== 7) || (x === 16 && y > 2 && y < 12 && y !== 9));
        if (creek) cell.type = (x === 11 || x === 12) ? 'ground' : 'water';
        else if (caveWall) cell.type = 'wall';
        else if (noise > .89 && !(x < 5 && y < 5)) cell.type = 'rock';
        else if (noise < .035 && !(x < 5 && y < 5)) cell.type = 'water';
        if (index === 3 && cell.type === 'ground' && (y === 7 || (x > 8 && x < 15 && y === 11))) cell.slick = true;
      }
      row.push(cell);
    }
    cells.push(row);
  }

  const safeSpots = [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }];
  const fragments = [];
  const possible = [
    { x: 5, y: 3 }, { x: 19, y: 3 }, { x: 6, y: 11 }, { x: 18, y: 11 }
  ];
  for (let i = 0; i < data.fragments; i += 1) {
    const point = possible[i];
    fragments.push({ x: point.x, y: point.y, found: false });
  }

  for (let y = 1; y < data.rows - 1; y += 1) {
    for (let x = 1; x < data.cols - 1; x += 1) {
      const cell = cells[y][x];
      if (safeSpots.some(point => point.x === x && point.y === y)) cell.type = 'ground';
      if (fragments.some(point => point.x === x && point.y === y)) cell.type = 'ground';
    }
  }

  const obstacles = [];
  let attempts = 0;
  while (obstacles.length < data.obstacleCount && attempts < data.obstacleCount * 12) {
    attempts += 1;
    const x = 3 + Math.floor(hash(attempts, index + 1, seed * 3) * (data.cols - 6));
    const y = 2 + Math.floor(hash(index + 11, attempts, seed * 5) * (data.rows - 4));
    const cell = cells[y][x];
    if (cell.type !== 'ground' || safeSpots.some(point => point.x === x && point.y === y) ||
      fragments.some(point => point.x === x && point.y === y) ||
      Math.abs(x - 2) + Math.abs(y - 2) < 4) continue;
    cell.hazard = true;
    obstacles.push({ x, y, phase: hash(x, y, seed) * Math.PI * 2, range: 1 + Math.floor(hash(y, x, seed + 2) * 2), axis: hash(x, y, seed + 4) > .5 ? 'x' : 'y' });
  }

  return { cells, fragments, obstacles, cols: data.cols, rows: data.rows, start: { x: 2, y: 2 } };
}

function startLevel(index) {
  currentLevel = index;
  const data = levelData[index];
  map = createMap(index);
  player = { ...map.start };
  collected = 0;
  lives = data.lives;
  timeLeft = data.seconds;
  lastTick = performance.now();
  lastMoveAt = 0;
  discoveredCount = 0;
  totalWalkable = 0;
  for (const row of map.cells) {
    for (const cell of row) {
      if (cell.type !== 'wall' && cell.type !== 'rock' && cell.type !== 'water') totalWalkable += 1;
    }
  }
  revealAroundPlayer();
  gameState = 'playing';
  ui.overlay.classList.add('hidden');
  updateHeadings();
  updateHud();
  if (animationFrame) cancelAnimationFrame(animationFrame);
  animationFrame = requestAnimationFrame(gameLoop);
}

function updateHeadings() {
  const data = levelData[currentLevel];
  ui.levelIndex.textContent = String(currentLevel + 1).padStart(2, '0');
  ui.levelName.textContent = data.name;
  ui.levelDifficulty.textContent = data.difficulty;
  ui.objectiveText.textContent = data.objective;
  renderLevelList();
}

function renderLevelList() {
  ui.levelList.textContent = '';
  levelData.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `level-choice${index === currentLevel ? ' active' : ''}`;
    button.disabled = index > unlockedLevel;
    button.setAttribute('aria-label', `${index > unlockedLevel ? 'Locked: ' : 'Select '}${level.name}`);
    const number = document.createElement('span');
    number.className = 'choice-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('span');
    title.className = 'choice-title';
    title.textContent = level.name.replace('The ', '');
    const state = document.createElement('span');
    state.className = 'choice-state';
    state.textContent = completedLevels.has(index) ? '✦' : index > unlockedLevel ? '⌑' : '›';
    button.append(number, title, state);
    button.addEventListener('click', () => {
      if (index <= unlockedLevel) {
        if (index === currentLevel && gameState === 'playing') return;
        startLevel(index);
      }
    });
    ui.levelList.append(button);
  });
}

function revealAroundPlayer() {
  for (let y = Math.max(0, player.y - 2); y <= Math.min(map.rows - 1, player.y + 2); y += 1) {
    for (let x = Math.max(0, player.x - 2); x <= Math.min(map.cols - 1, player.x + 2); x += 1) {
      if (Math.abs(x - player.x) + Math.abs(y - player.y) > 3) continue;
      const cell = map.cells[y][x];
      if (!cell.seen) {
        cell.seen = true;
        if (cell.type !== 'wall' && cell.type !== 'rock' && cell.type !== 'water') {
          discoveredCount += 1;
          score += 10;
        }
      }
    }
  }
}

function updateHud() {
  const percent = totalWalkable === 0 ? 0 : Math.min(100, Math.floor(discoveredCount / totalWalkable * 100));
  ui.progressValue.textContent = `${percent}%`;
  ui.progressFill.style.width = `${percent}%`;
  ui.progressCaption.textContent = percent === 100 ? 'Every reachable place is on your map.' : `${discoveredCount.toLocaleString()} of ${totalWalkable.toLocaleString()} places charted`;
  const requiredFragments = levelData[currentLevel].fragments;
  ui.fragmentValue.textContent = `${collected} / ${requiredFragments}`;
  ui.scoreValue.textContent = String(score).padStart(5, '0');
  ui.livesValue.textContent = levelData[currentLevel].lives === 0 ? '∞' : String(lives);
  ui.timeValue.textContent = levelData[currentLevel].seconds === 0 ? '—' : formatTime(timeLeft);
  ui.fragmentSlots.textContent = '';
  if (requiredFragments === 0) {
    const note = document.createElement('span');
    note.className = 'empty-fragments';
    note.textContent = 'No fragments needed here';
    ui.fragmentSlots.append(note);
    ui.fragmentHint.textContent = 'Keep exploring to fill in the unknown.';
  } else {
    for (let i = 0; i < requiredFragments; i += 1) {
      const chip = document.createElement('span');
      chip.className = `fragment-chip${i < collected ? ' found' : ''}`;
      chip.textContent = i < collected ? '✦' : '◇';
      chip.setAttribute('aria-label', i < collected ? `Fragment ${i + 1} collected` : `Fragment ${i + 1} not collected`);
      ui.fragmentSlots.append(chip);
    }
    ui.fragmentHint.textContent = collected === requiredFragments ? 'All fragments recovered. The map is yours.' : 'Find glowing fragments scattered across the land.';
  }
}

function formatTime(seconds) {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

function movePlayer(dx, dy) {
  if (gameState !== 'playing') return;
  const nextX = player.x + dx;
  const nextY = player.y + dy;
  if (nextX < 1 || nextY < 1 || nextX >= map.cols - 1 || nextY >= map.rows - 1) return;
  const cell = map.cells[nextY][nextX];
  if (cell.type === 'wall' || cell.type === 'rock' || cell.type === 'water') {
    if (soundEnabled) playTone(150, .045, 'square', .018);
    return;
  }

  player.x = nextX;
  player.y = nextY;
  revealAroundPlayer();
  checkFragment();
  checkHazard();
  if (gameState !== 'playing') return;
  if (cell.slick) {
    const slideX = player.x + dx;
    const slideY = player.y + dy;
    if (slideX > 0 && slideY > 0 && slideX < map.cols - 1 && slideY < map.rows - 1) {
      const landing = map.cells[slideY][slideX];
      if (landing.type !== 'wall' && landing.type !== 'rock' && landing.type !== 'water') {
        player.x = slideX;
        player.y = slideY;
        revealAroundPlayer();
        checkFragment();
        checkHazard();
        showToast('Slippery path! You slid one extra step.');
      }
    }
  }
  updateHud();
  if (discoveredCount >= totalWalkable && collected >= levelData[currentLevel].fragments) finishLevel();
}

function checkFragment() {
  const fragment = map.fragments.find(item => !item.found && item.x === player.x && item.y === player.y);
  if (!fragment) return;
  collectFragment(fragment);
}

function collectFragment(fragment) {
  fragment.found = true;
  collected += 1;
  score += 250;
  showToast('Map fragment recovered  +250');
  if (soundEnabled) playTone(660, .12, 'sine', .035);
}

function checkHazard() {
  const hazard = map.obstacles.find(item => {
    const position = getObstaclePosition(item, performance.now() / 1000);
    return Math.round(position.x) === player.x && Math.round(position.y) === player.y;
  });
  if (!hazard || levelData[currentLevel].lives === 0) return;
  lives -= 1;
  player = { ...map.start };
  revealAroundPlayer();
  showToast(`A patrol caught you. ${lives} ${lives === 1 ? 'life' : 'lives'} left.`);
  if (soundEnabled) playTone(105, .17, 'sawtooth', .035);
  if (lives <= 0) showEndOverlay('out');
}

function getObstaclePosition(obstacle, seconds) {
  const wave = Math.sin(seconds * levelData[currentLevel].speed + obstacle.phase) * obstacle.range;
  return obstacle.axis === 'x'
    ? { x: obstacle.x + wave, y: obstacle.y }
    : { x: obstacle.x, y: obstacle.y + wave };
}

function finishLevel() {
  if (gameState !== 'playing') return;
  gameState = 'complete';
  const stars = calculateStars();
  const timeBonus = levelData[currentLevel].seconds ? Math.floor(timeLeft) * 2 : 0;
  score += timeBonus;
  completedLevels.add(currentLevel);
  unlockedLevel = Math.max(unlockedLevel, Math.min(levelData.length - 1, currentLevel + 1));
  updateHud();
  renderLevelList();
  const finalLevel = currentLevel === levelData.length - 1;
  showOverlay({
    icon: finalLevel ? '✧' : '✦',
    eyebrow: finalLevel ? 'THE ATLAS IS COMPLETE' : 'EXPEDITION COMPLETE',
    title: finalLevel ? 'A world, fully known.' : 'You found your way.',
    text: `${levelData[currentLevel].name} is fully charted. ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ·  ${timeBonus ? `+${timeBonus} time bonus points.` : 'A perfect first map.'}`,
    primary: finalLevel ? 'Celebrate your victory' : 'Continue to next expedition',
    secondary: 'Explore this map again',
    onPrimary: finalLevel ? showGrandVictory : () => startLevel(currentLevel + 1),
    onSecondary: () => startLevel(currentLevel)
  });
  if (soundEnabled) playTone(740, .25, 'sine', .04);
}

function calculateStars() {
  const data = levelData[currentLevel];
  if (!data.seconds) return 3;
  const timeRatio = timeLeft / data.seconds;
  if (timeRatio > .5 && lives >= Math.max(1, data.lives - 1)) return 3;
  if (timeRatio > .2 && lives >= 1) return 2;
  return 1;
}

function showGrandVictory() {
  showOverlay({
    icon: '✧',
    eyebrow: 'G0636 · CARTOGRAPHER EXTRAORDINAIRE',
    title: 'The unknown is yours.',
    text: `All five expeditions are complete. You charted the world and earned ${String(score).padStart(5, '0')} points. This is only the beginning of every great adventure.`,
    primary: 'Explore the final frontier again',
    secondary: 'Return to the forest',
    onPrimary: () => startLevel(4),
    onSecondary: () => startLevel(0)
  });
}

function showEndOverlay(kind) {
  if (gameState === 'out' || gameState === 'timeout') return;
  gameState = kind === 'out' ? 'out' : 'timeout';
  const outOfTime = kind === 'timeout';
  showOverlay({
    icon: outOfTime ? '◷' : '♡',
    eyebrow: outOfTime ? 'TIME HAS RUN OUT' : 'EXPEDITION ENDED',
    title: outOfTime ? 'The trail went cold.' : 'The shadows closed in.',
    text: outOfTime ? 'The map is still waiting. Take a breath and try this expedition again.' : 'You used your last life. Every step you took is still part of the journey.',
    primary: 'Try again',
    secondary: 'Return to the forest',
    onPrimary: () => startLevel(currentLevel),
    onSecondary: () => startLevel(0)
  });
}

function showOverlay(options) {
  ui.overlayIcon.textContent = options.icon;
  ui.overlayEyebrow.textContent = options.eyebrow;
  ui.overlayTitle.textContent = options.title;
  ui.overlayText.textContent = options.text;
  ui.overlayActions.textContent = '';
  const primary = document.createElement('button');
  primary.type = 'button';
  primary.className = 'primary-button';
  primary.innerHTML = `${escapeText(options.primary)} <span>→</span>`;
  primary.addEventListener('click', options.onPrimary);
  ui.overlayActions.append(primary);
  if (options.secondary) {
    const secondary = document.createElement('button');
    secondary.type = 'button';
    secondary.className = 'secondary-button';
    secondary.textContent = options.secondary;
    secondary.addEventListener('click', options.onSecondary);
    ui.overlayActions.append(secondary);
  }
  ui.overlay.classList.remove('hidden');
}

function escapeText(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML;
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    showOverlay({
      icon: 'Ⅱ',
      eyebrow: 'A MOMENT TO REST',
      title: 'Expedition paused.',
      text: 'Your map and progress are safe. Pick up where you left off when you are ready.',
      primary: 'Resume exploring',
      secondary: 'Restart expedition',
      onPrimary: resumeGame,
      onSecondary: () => startLevel(currentLevel)
    });
  } else if (gameState === 'paused') {
    resumeGame();
  }
}

function resumeGame() {
  if (gameState !== 'paused') return;
  gameState = 'playing';
  lastTick = performance.now();
  ui.overlay.classList.add('hidden');
  animationFrame = requestAnimationFrame(gameLoop);
}

function showToast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => ui.toast.classList.remove('visible'), 1800);
}

function playTone(frequency, duration, type, volume) {
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
    oscillator.onended = () => audio.close();
  } catch (error) {
    console.warn('Sound effects are unavailable in this browser.', error);
  }
}

function gameLoop(now) {
  if (gameState !== 'playing') return;
  const elapsed = Math.min(.1, (now - lastTick) / 1000);
  lastTick = now;
  if (levelData[currentLevel].seconds > 0) {
    timeLeft -= elapsed;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      showEndOverlay('timeout');
      drawGame(now);
      return;
    }
    if (Math.floor(timeLeft) !== Math.floor(timeLeft + elapsed)) updateHud();
  }
  const moveDelay = keys.has('shift') ? 85 : 130;
  if (now - lastMoveAt > moveDelay) {
    let dx = 0;
    let dy = 0;
    if (keys.has('arrowup') || keys.has('w')) dy = -1;
    else if (keys.has('arrowdown') || keys.has('s')) dy = 1;
    else if (keys.has('arrowleft') || keys.has('a')) dx = -1;
    else if (keys.has('arrowright') || keys.has('d')) dx = 1;
    if (dx || dy) {
      movePlayer(dx, dy);
      lastMoveAt = now;
    }
  }
  drawGame(now);
  if (gameState === 'playing') animationFrame = requestAnimationFrame(gameLoop);
}

function drawGame(now = 0) {
  const palette = palettes[levelData[currentLevel].theme];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111a14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const mapWidth = map.cols * TILE;
  const mapHeight = map.rows * TILE;
  const offsetX = Math.floor((canvas.width - mapWidth) / 2);
  const offsetY = Math.floor((canvas.height - mapHeight) / 2);

  for (let y = 0; y < map.rows; y += 1) {
    for (let x = 0; x < map.cols; x += 1) {
      const cell = map.cells[y][x];
      const px = offsetX + x * TILE;
      const py = offsetY + y * TILE;
      if (!cell.seen) {
        ctx.fillStyle = palette.fog;
        ctx.fillRect(px, py, TILE, TILE);
        if (hash(x, y, 80) > .72) {
          ctx.fillStyle = 'rgba(177,190,166,.055)';
          ctx.fillRect(px + TILE * .23, py + TILE * .28, 2, 2);
        }
        continue;
      }
      if (cell.type === 'wall') {
        ctx.fillStyle = palette.obstacle;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(5,12,8,.28)';
        ctx.fillRect(px, py + TILE - 5, TILE, 5);
        continue;
      }
      if (cell.type === 'water') {
        ctx.fillStyle = palette.water;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(207,227,207,.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 7, py + 13 + Math.sin(now / 400 + x) * 2);
        ctx.quadraticCurveTo(px + 18, py + 9 + Math.cos(now / 500 + y) * 2, px + 31, py + 14);
        ctx.stroke();
        continue;
      }
      const variation = hash(x, y, currentLevel + 30);
      ctx.fillStyle = variation > .75 ? palette.light : variation < .18 ? palette.dark : palette.ground;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(16,25,17,.12)';
      ctx.strokeRect(px + .5, py + .5, TILE - 1, TILE - 1);
      drawTerrainDetail(px, py, x, y, variation, palette);
      if (cell.slick) {
        ctx.fillStyle = 'rgba(210,240,245,.17)';
        ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = 'rgba(235,250,250,.34)';
        ctx.beginPath();
        ctx.moveTo(px + 8, py + 14);
        ctx.lineTo(px + 18, py + 19);
        ctx.lineTo(px + 29, py + 12);
        ctx.stroke();
      }
      if (cell.type === 'rock') drawRock(px, py, palette);
    }
  }

  map.obstacles.forEach(obstacle => {
    const position = getObstaclePosition(obstacle, now / 1000);
    const x = offsetX + position.x * TILE;
    const y = offsetY + position.y * TILE;
    const cell = map.cells[obstacle.y][obstacle.x];
    if (!cell.seen && !(Math.abs(position.x - player.x) < 3 && Math.abs(position.y - player.y) < 3)) return;
    drawObstacle(x, y, palette);
  });

  map.fragments.forEach(fragment => {
    if (fragment.found || !map.cells[fragment.y][fragment.x].seen) return;
    const px = offsetX + fragment.x * TILE + TILE / 2;
    const py = offsetY + fragment.y * TILE + TILE / 2;
    const bob = Math.sin(now / 230 + fragment.x) * 2;
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.rotate(Math.PI / 4);
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = 17;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.fillRect(-3, -3, 5, 5);
    ctx.restore();
  });

  drawPlayer(offsetX, offsetY, now, palette);
}

function drawTerrainDetail(px, py, x, y, variation, palette) {
  const theme = levelData[currentLevel].theme;
  const rnd = hash(x + 40, y + 20, currentLevel + 1);
  if (theme === 'forest' || theme === 'frontier') {
    if (rnd > .76) {
      ctx.fillStyle = theme === 'forest' ? 'rgba(32,59,37,.58)' : 'rgba(93,64,43,.52)';
      ctx.beginPath();
      ctx.arc(px + TILE * (.2 + rnd * .4), py + TILE * (.28 + variation * .35), 3 + rnd * 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (rnd < .1) {
      ctx.fillStyle = 'rgba(224,211,148,.58)';
      ctx.fillRect(px + 13, py + 12, 3, 3);
    }
  } else if (theme === 'valley' && rnd > .77) {
    ctx.fillStyle = 'rgba(214,192,128,.34)';
    ctx.beginPath();
    ctx.arc(px + 15, py + 21, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === 'caves' && rnd > .68) {
    ctx.fillStyle = 'rgba(180,164,203,.35)';
    ctx.fillRect(px + 10, py + 10, 2, 8);
    ctx.fillRect(px + 21, py + 18, 2, 5);
  } else if (theme === 'frozen' && rnd > .65) {
    ctx.strokeStyle = 'rgba(230,246,241,.3)';
    ctx.beginPath();
    ctx.moveTo(px + 9, py + 13);
    ctx.lineTo(px + 16, py + 18);
    ctx.lineTo(px + 23, py + 10);
    ctx.stroke();
  }
}

function drawRock(px, py, palette) {
  ctx.fillStyle = palette.obstacle;
  ctx.beginPath();
  ctx.moveTo(px + 7, py + 29);
  ctx.lineTo(px + 10, py + 15);
  ctx.lineTo(px + 19, py + 8);
  ctx.lineTo(px + 29, py + 14);
  ctx.lineTo(px + 34, py + 29);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.11)';
  ctx.beginPath();
  ctx.moveTo(px + 11, py + 17);
  ctx.lineTo(px + 19, py + 10);
  ctx.lineTo(px + 21, py + 18);
  ctx.closePath();
  ctx.fill();
}

function drawObstacle(x, y, palette) {
  const theme = levelData[currentLevel].theme;
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  ctx.save();
  ctx.shadowColor = theme === 'caves' ? '#c1a8e8' : theme === 'frozen' ? '#d9f6fc' : '#f1c97b';
  ctx.shadowBlur = 11;
  ctx.fillStyle = theme === 'caves' ? '#c9b8e4' : theme === 'frozen' ? '#d9eff0' : '#f0d184';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(20,25,20,.75)';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(offsetX, offsetY, now, palette) {
  const cx = offsetX + player.x * TILE + TILE / 2;
  const cy = offsetY + player.y * TILE + TILE / 2 + Math.sin(now / 160) * 1.2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#e8d9ad';
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#536b4b';
  ctx.beginPath();
  ctx.arc(cx, cy - 1, 7, Math.PI, Math.PI * 2);
  ctx.lineTo(cx + 7, cy + 1);
  ctx.lineTo(cx - 7, cy + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#24372c';
  ctx.beginPath();
  ctx.arc(cx + 2, cy, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function interact() {
  if (gameState !== 'playing') return;
  const nearby = map.fragments.find(item => !item.found && Math.abs(item.x - player.x) + Math.abs(item.y - player.y) <= 1);
  if (nearby) {
    collectFragment(nearby);
    updateHud();
    if (discoveredCount >= totalWalkable && collected >= levelData[currentLevel].fragments) finishLevel();
  } else {
    showToast('Nothing nearby to interact with.');
  }
}

document.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'p' && !event.repeat) {
    togglePause();
    return;
  }
  if (key === 'r' && !event.repeat) {
    startLevel(currentLevel);
    return;
  }
  if (key === ' ' && !event.repeat) {
    interact();
    return;
  }
  keys.add(key);
});
document.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

document.getElementById('pauseButton').addEventListener('click', togglePause);
document.getElementById('restartButton').addEventListener('click', () => startLevel(currentLevel));
document.getElementById('journalRestart').addEventListener('click', () => startLevel(currentLevel));
document.getElementById('soundButton').addEventListener('click', event => {
  soundEnabled = !soundEnabled;
  event.currentTarget.classList.toggle('is-muted', !soundEnabled);
  event.currentTarget.setAttribute('aria-label', soundEnabled ? 'Mute sound effects' : 'Enable sound effects');
  event.currentTarget.textContent = soundEnabled ? '♫' : '♪';
});
document.getElementById('overlayPrimary').addEventListener('click', () => startLevel(0));
canvas.addEventListener('click', event => {
  const bounds = canvas.getBoundingClientRect();
  const localX = (event.clientX - bounds.left) * canvas.width / bounds.width;
  const localY = (event.clientY - bounds.top) * canvas.height / bounds.height;
  const mapX = Math.floor((localX - (canvas.width - map.cols * TILE) / 2) / TILE);
  const mapY = Math.floor((localY - (canvas.height - map.rows * TILE) / 2) / TILE);
  if (gameState === 'playing' && Math.abs(mapX - player.x) + Math.abs(mapY - player.y) === 1) {
    movePlayer(Math.sign(mapX - player.x), Math.sign(mapY - player.y));
  }
});

map = createMap(0);
for (const row of map.cells) {
  for (const cell of row) {
    if (cell.type !== 'wall' && cell.type !== 'rock' && cell.type !== 'water') totalWalkable += 1;
  }
}
updateHeadings();
updateHud();
drawGame();
