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

