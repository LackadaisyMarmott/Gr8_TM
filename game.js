/**
 * RAILMAZE: Express Logistics
 * Prototype Engine - Canvas 2D
 */
'use strict';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const ASSET_PATHS = {
  background: 'assets/BG_Trailmaze.png',
  ground: 'assets/tile/ground_empty.png',
  trackStraight: 'assets/tile/track_straight.png',
  trackCurve: 'assets/tile/track_curve.png',
  trackCross: 'assets/tile/track_cross.png',
  trackY: 'assets/tile/track_switch_y.png',
  start: 'assets/tile/tile_beacon_green.png',
  finish: 'assets/tile/finish_gate.png',
  station: 'assets/tile/tile_station.png',
  savePoint: 'assets/tile/tile_save_point.png',
  challenge: 'assets/tile/challenge_area_hazard.png',
  locomotive: 'assets/Loco/locomotive_right.png',
  wagon: 'assets/Loco/wagon_container_orange.png',
  burningWagon: 'assets/Loco/wagon_container_burning.png',
  containerIcon: 'assets/Other/icon_container.png',
  passengerIcon: 'assets/Other/icon_passenger.png',
  scoreIcon: 'assets/Other/icon_score_star.png',
  hudContainer: 'assets/UI/hud_counter_container_blank.png',
  hudPassenger: 'assets/UI/hud_counter_passenger_blank.png',
  hudScore: 'assets/UI/hud_score_panel_blank.png',
  slow0: 'assets/UI/hud_slow_button_e0.png',
  slow25: 'assets/UI/hud_slow_button_e25.png',
  slow50: 'assets/UI/hud_slow_button_e50.png',
  slow75: 'assets/UI/hud_slow_button_e75.png',
  slow100: 'assets/UI/hud_slow_button_e100.png',
  slowPressed: 'assets/UI/hud_slow_button_pressed.png',
  fogDark: 'assets/fx/fog/fog_dark_512.png',
  fogDense: 'assets/fx/fog/fog_dense_512.png',
  fogWisps: 'assets/fx/fog/fog_wisps_512.png',
  cardRobbery: 'assets/card/card_kena_begal.png',
  cardFire: 'assets/card/card_kebakaran_gerbong.png',
  cardMechanical: 'assets/card/card_kerusakan_mekanis.png',
  cardExtinguisher: 'assets/card/card_apar_portable.png',
  cardGuard: 'assets/card/card_anti_begal.png',
  cardRepair: 'assets/card/card_repairment_portable.png',
  cardPassengers: 'assets/card/card_lonjakan_penumpang.png',
  cardContainer: 'assets/card/card_ekstra_kontainer.png'
};

const assets = {};
for (const [name, path] of Object.entries(ASSET_PATHS)) {
  const image = new Image();
  image.onerror = () => console.warn(`RailMaze asset failed to load: ${path}`);
  image.src = path;
  assets[name] = image;
}

function drawAsset(name, x, y, width, height) {
  const image = assets[name];
  if (!image || !image.complete || !image.naturalWidth) return false;
  ctx.drawImage(image, x, y, width, height);
  return true;
}

let audioContext = null;

function playCheckpointBeep(kind) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioContext) audioContext = new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume();

    const frequency = { station: 660, save: 880, challenge: 520, finish: 1040 }[kind] || 660;
    const startAt = audioContext.currentTime;
    const notes = kind === 'finish' ? [frequency, frequency * 1.25, frequency * 1.5] : [frequency, frequency * 1.25];
    notes.forEach((note, index) => {
      const start = startAt + index * 0.12;
      const oscillator = audioContext.createOscillator();
      const volume = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(note, start);
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.12, start + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      oscillator.connect(volume);
      volume.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.1);
    });
  } catch (error) {
    console.warn('RailMaze checkpoint sound unavailable:', error);
  }
}

// ── Configuration & Grid ──
const COLS = 12, ROWS = 12, BASE_CELL = 56;
let CELL = BASE_CELL, CW = 700, CH = 750;
const HUD_T = 54, HUD_B = 84;
const TRAIN_SPD = 0.58, SLOW_F = 0.5, FAST_F = 2.0;
const WAGON_SPACING = 0.68;
const E_MAX = 100, E_DRAIN = 28, E_RECH = 14;
const FOG_R = 3;
const PREP_DELAY = 5;
const STATION_STOP = 1.5;
const MAP_SCORE_CAP = 5000;
const BASE_BAD_CARD_CHANCE = 3 / 8;
const MAX_BAD_CARD_CHANCE = 0.65;

// Cell Types: 0=Wall, 1=Path, 2=Track, 3=Start, 4=Finish, 5=Station, 6=SavePoint, 7=ChallengeArea
const W = 0, P = 1, T = 2, S = 3, F = 4, ST = 5, SP = 6, CA = 7;

// Directions: N=0, E=1, S=2, W=3
const _N = 0, _E = 1, _S = 2, _W = 3;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const OPP = [_S, _W, _N, _E];
const DIR_NAMES = ['UTARA (⬆️)', 'TIMUR (➡️)', 'SELATAN (⬇️)', 'BARAT (⬅️)'];
const DIR_ICONS = ['⬆️', '➡️', '⬇️', '⬅️'];

// Track Templates: Straight, Curves (Siku L), and Crossroad (+)
const TT = [
  { n: 'h', d: [_E, _W] },
  { n: 'v', d: [_N, _S] },
  { n: 'ne', d: [_N, _E] },
  { n: 'nw', d: [_N, _W] },
  { n: 'se', d: [_S, _E] },
  { n: 'sw', d: [_S, _W] },
  { n: 'cross', d: [_N, _E, _S, _W] },
  { n: 'y', d: [_E, _W, _S] }
];

const STATES = {
  MENU: 0,
  PREPARE: 1, // Preparation phase: Player plans & clicks START
  COUNT: 2,   // Countdown 3..2..1 before train moves
  PLAY: 3,    // Train is moving
  OVER: 4,    // Game Over
  WIN: 5,     // Victory
  PAUSE: 6,   // Paused
  HOWTO: 7    // How to play
};

// ── Game State Variables ──
let gs = STATES.MENU, prevGs = STATES.MENU;
let grid = [], tg = [], fog = [], revealed = new Set();
let savedMap = null;
let train = {}, deck = [], selectedDeckIdx = 0, selRot = 0;
let countdown = PREP_DELAY, lastT = 0, gTime = 0;
let energy = E_MAX, slowing = false, fastForward = false;
let score = 0, placed = 0;
let visitedCells = new Set();
const HIGH_SCORE_KEY = 'railmaze.highScore';
let highScore = loadHighScore();
let shields = { apar: false, begal: false, repair: false };
let fireOn = false, fireCnt = 0;
let particles = [], buttons = [];
let mouseX = 0, mouseY = 0, hoverCell = null;
let overReason = '', smokeT = 0;
let swapCooldown = 0;
let stationStopTimer = 0;
let statusMessage = '', statusMessageTimer = 0;

// ── Slow-Motion Bullet Time & Card Choice State ──
let slowMoActive = false;
let cardPicking = false;
let mysteryCards = [];
let chosenCardIdx = -1;
let chosenCardResult = null;
let chosenCardBlocked = null;

// ── Station Stop & Manual Direction Routing State ──
let stationChoosing = false;

function loadHighScore() {
  try {
    const stored = Number(localStorage.getItem(HIGH_SCORE_KEY));
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch (error) {
    return 0;
  }
}

function recordHighScore(value) {
  if (!Number.isFinite(value) || value <= highScore) return;
  highScore = value;
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
  } catch (error) {
    // Keep the best score for this session when storage is unavailable.
  }
}

function returnToMenu() {
  if (Number.isFinite(train.containers) && Number.isFinite(train.passengers)) calcScore();
  recordHighScore(score);
  score = 0;
  slowing = false;
  fastForward = false;
  stationChoosing = false;
  cardPicking = false;
  slowMoActive = false;
  train.stopped = false;
  gs = STATES.MENU;
}

// ── 8 Random Cards ──
const CARDS = [
  { name: 'Kena Begal', type: 'bad', emoji: '🏴‍☠️', asset: 'cardRobbery', desc: '-50% penumpang & -1 kontainer',
    fn() {
      if (shields.begal) { shields.begal = false; return 'Pengawal Anti-Begal melindungi muatan!'; }
      train.passengers = Math.floor(train.passengers / 2);
      train.containers -= 1;
      return null;
    }
  },
  { name: 'Kebakaran Gerbong', type: 'bad', emoji: '🔥', asset: 'cardFire', desc: 'Api menyala! -1 kontainer tiap 10 langkah',
    fn() {
      if (shields.apar) { shields.apar = false; return 'APAR Portable otomatis memadamkan api!'; }
      fireOn = true; fireCnt = 0;
      return null;
    }
  },
  { name: 'Kerusakan Mekanis', type: 'bad', emoji: '⚙️', asset: 'cardMechanical', desc: 'Roda anjlok! Langsung kehilangan 1 kontainer',
    fn() {
      if (shields.repair) { shields.repair = false; return 'Repairment Portable memperbaiki kerusakan!'; }
      train.containers -= 1;
      return null;
    }
  },
  { name: 'APAR Portable', type: 'good', emoji: '🧯', asset: 'cardExtinguisher', desc: 'Item pelindung: Tangkal kebakaran gerbong (1x)',
    fn() { shields.apar = true; return null; }
  },
  { name: 'Anti-Begal', type: 'good', emoji: '🛡️', asset: 'cardGuard', desc: 'Item pengawal: Cegah serangan komplotan begal (1x)',
    fn() { shields.begal = true; return null; }
  },
  { name: 'Repairment Portable', type: 'good', emoji: '🔧', asset: 'cardRepair', desc: 'Item teknisi: Tangkal 1x kerusakan mekanis',
    fn() { shields.repair = true; return null; }
  },
  { name: 'Lonjakan Penumpang', type: 'good', emoji: '👥', asset: 'cardPassengers', desc: '+10 Penumpang menaiki kereta secara mendadak',
    fn() { train.passengers += 10; return null; }
  },
  { name: 'Ekstra Kontainer', type: 'good', emoji: '📦', asset: 'cardContainer', desc: '+1 kontainer',
    fn() { train.containers += 1; return null; }
  }
];

// ── Authentic Labyrinth Generator with Internal Maze Walls ──
function generateRandomMap() {
  const g = [];
  for (let y = 0; y < ROWS; y++) {
    g[y] = [];
    for (let x = 0; x < COLS; x++) {
      g[y][x] = W;
    }
  }

  // Randomized Depth-First Search on odd grid nodes to create real labyrinth walls
  const visitedNodes = new Set();
  const stack = [{ x: 1, y: 1 }];
  visitedNodes.add('1,1');
  g[1][1] = P;

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const neighbors = [];
    const dirs = [
      { dx: 2, dy: 0 }, { dx: -2, dy: 0 },
      { dx: 0, dy: 2 }, { dx: 0, dy: -2 }
    ];

    for (const d of dirs) {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      if (nx >= 1 && nx <= 9 && ny >= 1 && ny <= 9 && !visitedNodes.has(`${nx},${ny}`)) {
        neighbors.push({ nx, ny, mx: cur.x + d.dx / 2, my: cur.y + d.dy / 2 });
      }
    }

    if (neighbors.length > 0) {
      const chosen = neighbors[Math.floor(Math.random() * neighbors.length)];
      g[chosen.my][chosen.mx] = P;
      g[chosen.ny][chosen.nx] = P;
      visitedNodes.add(`${chosen.nx},${chosen.ny}`);
      stack.push({ x: chosen.nx, y: chosen.ny });
    } else {
      stack.pop();
    }
  }

  // Connect Finish corridor at (10, 10)
  g[9][9] = P;
  g[9][10] = P;
  g[10][9] = P;
  g[10][10] = P;

  // Add 10-12 strategic loop pathways between walls (braided maze)
  for (let i = 0; i < 12; i++) {
    const rx = Math.floor(Math.random() * 8) + 2;
    const ry = Math.floor(Math.random() * 8) + 2;
    if (g[ry][rx] === W) {
      const hPaths = (g[ry][rx - 1] === P && g[ry][rx + 1] === P);
      const vPaths = (g[ry - 1][rx] === P && g[ry + 1][rx] === P);
      if (hPaths || vPaths) {
        g[ry][rx] = P;
      }
    }
  }

  // Ensure start runway corridor (1,1) -> (2,1) -> (3,1)
  g[1][1] = P;
  g[1][2] = P;
  g[1][3] = P;

  g[1][1] = S;
  g[10][10] = F;

  // Designate Special Beacon Nodes: 1-2 Stations, 1 Save Point, 1-2 Challenge Areas
  const pool = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (g[y][x] === P && !(x <= 3 && y === 1) && !(x >= 9 && y >= 9)) {
        pool.push({ x, y });
      }
    }
  }
  pool.sort(() => Math.random() - 0.5);

  if (pool.length) { const n = pool.pop(); g[n.y][n.x] = ST; }
  if (pool.length) { const n = pool.pop(); g[n.y][n.x] = ST; }
  if (pool.length) { const n = pool.pop(); g[n.y][n.x] = SP; }
  if (pool.length) { const n = pool.pop(); g[n.y][n.x] = CA; }
  if (pool.length) { const n = pool.pop(); g[n.y][n.x] = CA; }

  return g;
}

function getScoreProgress() {
  return Math.max(0, Math.min(1, score / MAP_SCORE_CAP));
}

function applyScoreMapProgression() {
  if (!grid.length) return;
  const progress = getScoreProgress();

  for (const [type, baseCount, maxCount] of [[ST, 2, 5], [CA, 2, 5]]) {
    const currentCount = grid.reduce((total, row) => total + row.filter(cell => cell === type).length, 0);
    const targetCount = Math.round(baseCount + (maxCount - baseCount) * progress);
    let remaining = targetCount - currentCount;
    if (remaining <= 0) continue;

    const candidates = [];
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (grid[y][x] !== P || tg[y]?.[x] || visitedCells.has(`${x},${y}`)) continue;
        candidates.push({ x, y });
      }
    }
    candidates.sort((a, b) => {
      const distanceA = Math.abs(a.x - train.x) + Math.abs(a.y - train.y);
      const distanceB = Math.abs(b.x - train.x) + Math.abs(b.y - train.y);
      return distanceB - distanceA;
    });

    while (remaining > 0 && candidates.length) {
      const { x, y } = candidates.shift();
      grid[y][x] = type;
      remaining--;
    }
  }
}

function drawRandomChallengeCard() {
  const badCards = CARDS.filter(card => card.type === 'bad');
  const goodCards = CARDS.filter(card => card.type === 'good');
  const badChance = BASE_BAD_CARD_CHANCE + (MAX_BAD_CARD_CHANCE - BASE_BAD_CARD_CHANCE) * getScoreProgress();
  const pool = Math.random() < badChance ? badCards : goodCards;
  return pool[Math.floor(Math.random() * pool.length)];
}

// ── Coordinate Helpers ──
function resize() {
  const mh = window.innerHeight - 32, mw = window.innerWidth - 32;
  const th = ROWS * BASE_CELL + HUD_T + HUD_B, tw = COLS * BASE_CELL + 160;
  const sc = Math.min(1, mh / th, mw / tw);
  CELL = Math.floor(BASE_CELL * sc);
  CW = Math.max(COLS * CELL + 160, 680);
  CH = Math.max(ROWS * CELL + HUD_T + HUD_B, 610);
  canvas.width = CW;
  canvas.height = CH;
}

function ox() { return (CW - COLS * CELL) / 2; }
function oy() { return HUD_T + Math.max(0, (CH - HUD_T - HUD_B - ROWS * CELL) / 2); }
function g2sx(gx) { return ox() + gx * CELL; }
function g2sy(gy) { return oy() + gy * CELL; }
function s2g(sx, sy) { return { gx: Math.floor((sx - ox()) / CELL), gy: Math.floor((sy - oy()) / CELL) }; }

// ── Smart / Adaptive Track Generator ──
// Analyzes the maze corridor ahead of the train and deck balance to ensure the player NEVER gets stuck!
function getAdaptiveTrack() {
  let needCurve = false;
  let needStraight = false;

  if (train && train.x !== undefined) {
    const nextX = train.x + DX[train.exitEdge];
    const nextY = train.y + DY[train.exitEdge];
    const entry = OPP[train.exitEdge];

    if (nextX >= 0 && nextX < COLS && nextY >= 0 && nextY < ROWS && grid[nextY] && grid[nextY][nextX] !== W) {
      const valid = getValidExits(nextX, nextY, entry);
      const straight = OPP[entry];
      const canStraight = valid.includes(straight);
      const canTurn = valid.some(d => d !== straight);

      if (!canStraight && canTurn) {
        needCurve = true; // MUST turn! Straight is blocked by wall
      } else if (canStraight && !canTurn) {
        needStraight = true; // MUST go straight! No side exits
      }
    }
  }

  const straightCount = deck.filter(c => c.d.length === 2 && c.d[0] === OPP[c.d[1]]).length;
  const curveCount = deck.filter(c => c.d.length === 2 && c.d[0] !== OPP[c.d[1]]).length;

  if (needCurve || (curveCount === 0 && Math.random() < 0.75)) {
    const curves = TT.filter(t => t.d.length === 2 && t.d[0] !== OPP[t.d[1]]);
    const t = curves[Math.floor(Math.random() * curves.length)];
    return { n: t.n, d: [...t.d] };
  }

  if (needStraight || (straightCount === 0 && Math.random() < 0.75)) {
    const straights = TT.filter(t => t.d.length === 2 && t.d[0] === OPP[t.d[1]]);
    const t = straights[Math.floor(Math.random() * straights.length)];
    return { n: t.n, d: [...t.d] };
  }

  // 15% chance of versatile cross track (+)
  if (Math.random() < 0.15) {
    const cross = TT.find(t => t.n === 'cross');
    return { n: cross.n, d: [...cross.d] };
  }

  if (Math.random() < 0.12) {
    const ySwitch = TT.find(t => t.n === 'y');
    return { n: ySwitch.n, d: [...ySwitch.d] };
  }

  // 60% curves (mazes twist frequently), 40% straights
  if (Math.random() < 0.60) {
    const curves = TT.filter(t => t.d.length === 2 && t.d[0] !== OPP[t.d[1]]);
    const t = curves[Math.floor(Math.random() * curves.length)];
    return { n: t.n, d: [...t.d] };
  } else {
    const straights = TT.filter(t => t.d.length === 2 && t.d[0] === OPP[t.d[1]]);
    const t = straights[Math.floor(Math.random() * straights.length)];
    return { n: t.n, d: [...t.d] };
  }
}

function rotD(d) {
  if (d.length === 4) return [...d]; // Cross stays cross
  return d.map(v => (v + 1) % 4);
}

function getRotD(piece, r) {
  if (!piece) return [_E, _W];
  let d = [...piece.d];
  for (let i = 0; i < r; i++) d = rotD(d);
  return d;
}

function getPlacementTrack(piece, gx, gy) {
  const nextX = train.x + DX[train.exitEdge];
  const nextY = train.y + DY[train.exitEdge];
  if (gx !== nextX || gy !== nextY) return getRotD(piece, selRot);

  const entryEdge = OPP[train.exitEdge];
  const validExits = getValidExits(gx, gy, entryEdge);
  for (let offset = 0; offset < 4; offset++) {
    const directions = getRotD(piece, (selRot + offset) % 4);
    if (directions.includes(entryEdge) && directions.some(dir => dir !== entryEdge && validExits.includes(dir))) {
      return directions;
    }
  }
  return getRotD(piece, selRot);
}

// ── Initialization ──
function initGrid() {
  savedMap = generateRandomMap();
  resetGridTracks();
  visitedCells = new Set(['1,1']);
}

function resetGridTracks() {
  grid = []; tg = []; fog = []; revealed = new Set();

  for (let y = 0; y < ROWS; y++) {
    grid[y] = []; tg[y] = []; fog[y] = [];
    for (let x = 0; x < COLS; x++) {
      grid[y][x] = savedMap[y][x];
      tg[y][x] = null;
      fog[y][x] = 1;
    }
  }

  // Pre-placed tracks at start runway (1,1) and (2,1)
  tg[1][1] = { d: [_E, _W] };
  tg[1][2] = { d: [_E, _W] };
  grid[1][2] = T;
}

function initTrain() {
  train = {
    x: 1, y: 1, px: 1.5, py: 1.5, angle: 0,
    entryEdge: _W, exitEdge: _E,
    prog: 0.5, nx: 2, ny: 1,
    containers: 0, passengers: 0, alive: true, stopped: false,
    moveCount: 0, pathHistory: [], distTravel: 10.0
  };
  const p = getCellPathPos(1, 1, _W, _E, train.prog);
  train.px = p.x; train.py = p.y; train.angle = p.angle;
  for (let i = 0; i < 60; i++) {
    train.pathHistory.push({ x: p.x - (i * 0.05), y: p.y, angle: 0, d: 10.0 - (i * 0.05) });
  }
}

function initDeck() {
  deck = [];
  // Ensure starting deck has both straight and curve pieces
  deck.push(TT.find(t => t.n === 'h'));
  deck.push(TT.find(t => t.n === 'se'));
  deck.push(getAdaptiveTrack());
  selectedDeckIdx = 0;
  selRot = 0;
}

function initGame() {
  resize();
  score = 0;
  placed = 0;
  initGrid();
  initTrain();
  initDeck();
  energy = E_MAX; slowing = false; fastForward = false;
  shields = { apar: false, begal: false, repair: false };
  fireOn = false; fireCnt = 0; particles = [];
  countdown = PREP_DELAY; gTime = 0;
  stationStopTimer = 0;
  statusMessage = ''; statusMessageTimer = 0;
  overReason = '';
  slowMoActive = false;
  cardPicking = false;
  stationChoosing = false;
  chosenCardIdx = -1;
  swapCooldown = 0;
  revealFog(train.x, train.y);
}

// ── Fog of War ──
function revealFog(cx, cy) {
  const rInt = Math.ceil(FOG_R);
  for (let dy = -rInt; dy <= rInt; dy++) {
    for (let dx = -rInt; dx <= rInt; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && Math.abs(dx) <= FOG_R && Math.abs(dy) <= FOG_R) {
        const key = nx + ',' + ny;
        if (!revealed.has(key)) {
          const distance = Math.hypot(dx, dy);
          fog[ny][nx] = Math.max(0, Math.min(1, (distance - (FOG_R - 1.2)) / 1.2));
          revealed.add(key);
        }
      }
    }
  }
}

function isBeacon(x, y) {
  const c = grid[y][x];
  return c === ST || c === SP || c === CA || c === F;
}

function isRevealed(x, y) {
  return fog[y][x] === 0 || revealed.has(x + ',' + y);
}

// ── Direction Validation & Routing Helpers ──
function getValidExits(x, y, entryEdge) {
  const valid = [];
  for (let d = 0; d < 4; d++) {
    if (d === entryEdge) continue;
    const nx = x + DX[d], ny = y + DY[d];
    if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && grid[ny][nx] !== W) {
      valid.push(d);
    }
  }
  return valid;
}

function setTrainExit(dir) {
  train.exitEdge = dir;
  tg[train.y][train.x] = { d: [train.entryEdge, dir] };
  spawnP(g2sx(train.x) + CELL / 2, g2sy(train.y) + CELL / 2, '#2ecc71', 10);
}

// Discard/Swap the selected deck card for a fresh adaptive piece
function swapDeckCard() {
  if (deck.length === 0 || swapCooldown > 0) return;
  const oldPiece = deck[selectedDeckIdx];
  const newPiece = getAdaptiveTrack();
  deck[selectedDeckIdx] = newPiece;
  selRot = 0;
  swapCooldown = 0.35;

  const sz = 54, gap = 10;
  const sx = CW - (3 * (sz + gap) + 30) + selectedDeckIdx * (sz + gap) + sz / 2;
  const sy = CH - HUD_B + 12 + sz / 2;
  spawnP(sx, sy, '#ffd54f', 12);
}

// ── Track Placement Logic with Deck Selection ──
function canPlace(gx, gy) {
  if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return false;
  if (!isRevealed(gx, gy)) return false;
  const c = grid[gy][gx];
  if ((c === P || c === ST || c === SP || c === CA) && !tg[gy][gx]) return true;
  return false;
}

function place(gx, gy) {
  if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return false;
  if (!isRevealed(gx, gy)) return false;

  // 1. If clicking an already placed track, ROTATE IT!
  if (tg[gy][gx] && !(gx === 1 && gy === 1) && !(gx === 2 && gy === 1)) {
    tg[gy][gx].d = rotD(tg[gy][gx].d);

    if (train.x === gx && train.y === gy) {
      const newExit = trackExit(gx, gy, train.entryEdge);
      if (newExit !== -1) {
        train.exitEdge = newExit;
      }
    }

    spawnP(g2sx(gx) + CELL / 2, g2sy(gy) + CELL / 2, '#ffa726', 8);
    return true;
  }

  // 2. Place selected card from deck
  if (canPlace(gx, gy) && deck.length && deck[selectedDeckIdx]) {
    const p = deck.splice(selectedDeckIdx, 1)[0];
    const d = getPlacementTrack(p, gx, gy);
    tg[gy][gx] = { d };
    if (grid[gy][gx] === P) grid[gy][gx] = T;

    // Draw smart adaptive track to replace it!
    deck.push(getAdaptiveTrack());

    if (selectedDeckIdx >= deck.length) selectedDeckIdx = deck.length - 1;
    selRot = 0;
    placed++;

    if (train.x === gx && train.y === gy) {
      const newExit = trackExit(gx, gy, train.entryEdge);
      if (newExit !== -1) train.exitEdge = newExit;
    }

    spawnP(g2sx(gx) + CELL / 2, g2sy(gy) + CELL / 2, '#64b5f6', 8);
    return true;
  }

  return false;
}

// ── Precise Track Geometry & Traversal (L-Curves, Straight & Cross) ──
function getCurveData(d) {
  const hasN = d.includes(_N), hasS = d.includes(_S);
  const hasE = d.includes(_E), hasW = d.includes(_W);
  if (hasN && hasE) return 'ne';
  if (hasN && hasW) return 'nw';
  if (hasS && hasE) return 'se';
  if (hasS && hasW) return 'sw';
  return null;
}

function getCurveArc(cType, entryEdge) {
  if (cType === 'ne') {
    if (entryEdge === _N) return { ox: 1.0, oy: 0.0, a1: Math.PI, a2: Math.PI / 2, exit: _E };
    if (entryEdge === _E) return { ox: 1.0, oy: 0.0, a1: Math.PI / 2, a2: Math.PI, exit: _N };
  } else if (cType === 'nw') {
    if (entryEdge === _N) return { ox: 0.0, oy: 0.0, a1: 0.0, a2: Math.PI / 2, exit: _W };
    if (entryEdge === _W) return { ox: 0.0, oy: 0.0, a1: Math.PI / 2, a2: 0.0, exit: _N };
  } else if (cType === 'se') {
    if (entryEdge === _S) return { ox: 1.0, oy: 1.0, a1: Math.PI, a2: 1.5 * Math.PI, exit: _E };
    if (entryEdge === _E) return { ox: 1.0, oy: 1.0, a1: 1.5 * Math.PI, a2: Math.PI, exit: _S };
  } else if (cType === 'sw') {
    if (entryEdge === _S) return { ox: 0.0, oy: 1.0, a1: 2.0 * Math.PI, a2: 1.5 * Math.PI, exit: _W };
    if (entryEdge === _W) return { ox: 0.0, oy: 1.0, a1: 1.5 * Math.PI, a2: 2.0 * Math.PI, exit: _S };
  }
  return null;
}

function getCellPathPos(gx, gy, entryEdge, exitEdge, prog) {
  const isStraight = (entryEdge === OPP[exitEdge]);

  if (isStraight) {
    let lx, ly, ang;
    if (entryEdge === _W && exitEdge === _E) {
      lx = prog; ly = 0.5; ang = 0;
    } else if (entryEdge === _E && exitEdge === _W) {
      lx = 1.0 - prog; ly = 0.5; ang = Math.PI;
    } else if (entryEdge === _N && exitEdge === _S) {
      lx = 0.5; ly = prog; ang = Math.PI / 2;
    } else {
      lx = 0.5; ly = 1.0 - prog; ang = -Math.PI / 2;
    }
    return { x: gx + lx, y: gy + ly, angle: ang };
  }

  const cType = getCurveData([entryEdge, exitEdge]);
  const arc = getCurveArc(cType, entryEdge);
  if (!arc) {
    return { x: gx + 0.5, y: gy + 0.5, angle: 0 };
  }

  const theta = arc.a1 + (arc.a2 - arc.a1) * prog;
  const lx = arc.ox + 0.5 * Math.cos(theta);
  const ly = arc.oy + 0.5 * Math.sin(theta);
  const ang = (arc.a2 > arc.a1) ? theta + Math.PI / 2 : theta - Math.PI / 2;

  return { x: gx + lx, y: gy + ly, angle: ang };
}

function trackExit(tx, ty, entryEdge) {
  const tk = tg[ty] && tg[ty][tx];
  if (!tk) return -1;

  if (tk.d.length >= 3) {
    const straight = OPP[entryEdge];
    const valid = getValidExits(tx, ty, entryEdge);
    if (tk.d.includes(straight) && valid.includes(straight)) return straight;
    return tk.d.find(dir => dir !== entryEdge && valid.includes(dir)) ?? -1;
  }

  if (tk.d[0] === entryEdge) return tk.d[1];
  if (tk.d[1] === entryEdge) return tk.d[0];
  return -1;
}

function pathPositionAtDistance(distance) {
  for (const point of train.pathHistory) {
    if (point.d <= distance) return point;
  }
  return train.pathHistory[train.pathHistory.length - 1] || null;
}

function collidesWithWagons(x, y) {
  const oldestPoint = train.pathHistory[train.pathHistory.length - 1];
  if (!oldestPoint) return false;

  for (let wagon = 1; wagon <= train.containers; wagon++) {
    const targetDistance = train.distTravel - wagon * WAGON_SPACING;
    if (targetDistance < oldestPoint.d) continue;
    const position = pathPositionAtDistance(targetDistance);
    if (position && Math.hypot(position.x - x, position.y - y) < 0.42) return true;
  }
  return false;
}

function ensureTrack(x, y, entryEdge) {
  const validExits = getValidExits(x, y, entryEdge);
  if (!validExits.length) return;

  const currentExit = trackExit(x, y, entryEdge);
  if (currentExit !== -1 && validExits.includes(currentExit)) {
    return;
  }

  const straight = OPP[entryEdge];
  const chosenExit = validExits.includes(straight) ? straight : validExits[0];
  tg[y][x] = { d: [entryEdge, chosenExit] };
}

// ── Train Mechanics ──
function updateTrain(dt) {
  if (!train.alive || train.stopped) return;
  const baseSpd = fastForward ? (TRAIN_SPD * FAST_F) : TRAIN_SPD;
  const spd = slowing ? (baseSpd * SLOW_F) : baseSpd;
  train.prog += spd * dt;

  const curPos = getCellPathPos(train.x, train.y, train.entryEdge, train.exitEdge, Math.min(train.prog, 1.0));
  const dx = curPos.x - train.px;
  const dy = curPos.y - train.py;
  train.distTravel = (train.distTravel || 10.0) + Math.hypot(dx, dy);
  train.px = curPos.x;
  train.py = curPos.y;
  train.angle = curPos.angle;

  train.pathHistory.unshift({ x: curPos.x, y: curPos.y, angle: curPos.angle, d: train.distTravel });
  if (train.pathHistory.length > 350) train.pathHistory.pop();

  if (train.prog >= 1.0) {
    train.prog = 0;

    const nextX = train.x + DX[train.exitEdge];
    const nextY = train.y + DY[train.exitEdge];
    const nextEntry = OPP[train.exitEdge];

    if (fireOn) {
      fireCnt++;
      if (fireCnt >= 10) {
        fireCnt = 0;
        train.containers -= 1;
        spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#ff3d00', 12);
        if (train.containers < 0) {
          crash('Jumlah kontainer berada di bawah nol!');
          return;
        }
      }
    }

    train.moveCount++;
    revealFog(nextX, nextY);

    if (nextX < 0 || nextX >= COLS || nextY < 0 || nextY >= ROWS) {
      crash('Kereta keluar dari batas labirin!');
      return;
    }

    const c = grid[nextY][nextX];
    if (c === W) {
      crash('Kereta menabrak dinding pembatas!');
      return;
    }
    if (c === F) {
      train.x = nextX; train.y = nextY;
      playCheckpointBeep('finish');
      gs = STATES.WIN;
      calcScore();
      recordHighScore(score);
      return;
    }

    if (c === ST || c === SP || c === CA) {
      ensureTrack(nextX, nextY, nextEntry);
    }

    if (c === P && !tg[nextY][nextX]) {
      crash('Tidak ada sambungan rel di depan!');
      return;
    }

    const nextExit = trackExit(nextX, nextY, nextEntry);
    if (nextExit === -1) {
      crash('Rel tidak tersambung ke arah datangnya kereta!');
      return;
    }

    const nextPosition = getCellPathPos(nextX, nextY, nextEntry, nextExit, 0);
    if (collidesWithWagons(nextPosition.x, nextPosition.y)) {
      crash('Lokomotif bertabrakan dengan rangkaian gerbong sendiri!');
      return;
    }

    train.x = nextX;
    train.y = nextY;
    visitedCells.add(`${nextX},${nextY}`);
    train.entryEdge = nextEntry;
    train.exitEdge = nextExit;

    if (c === ST) {
      playCheckpointBeep('station');
      train.stopped = true;
      stationChoosing = true;
      stationStopTimer = STATION_STOP;
      train.passengers += 5 + Math.floor(Math.random() * 6);
      train.containers += 1;
      spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#42a5f5', 16);
    }
    if (c === SP) {
      playCheckpointBeep('save');
      fireOn = false; fireCnt = 0;
      shields = { apar: false, begal: false, repair: false };
      statusMessage = 'Pos Simpan: semua status aktif dibersihkan';
      statusMessageTimer = 2.5;
      spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#2ecc71', 14);
    }
    if (c === CA) {
      playCheckpointBeep('challenge');
      triggerChallengeArea();
      return;
    }
  }
}

function crash(reason) {
  train.alive = false;
  overReason = reason;
  slowMoActive = false;
  cardPicking = false;
  stationChoosing = false;
  gs = STATES.OVER;
  spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#e74c3c', 25);
}

function calcScore() {
  score = (train.containers * 500) + (train.passengers * 100) + (deck.length * 50);
  applyScoreMapProgression();
}

// ── Bullet Time Slow-Motion & Interactive Card Choice ──
function triggerChallengeArea() {
  grid[train.y][train.x] = T;
  slowMoActive = true;
  cardPicking = true;
  chosenCardIdx = -1;
  chosenCardResult = null;
  chosenCardBlocked = null;

  ensureTrack(train.x, train.y, train.entryEdge);

  mysteryCards = [drawRandomChallengeCard()];
  pickMysteryCard(0);
}

function pickMysteryCard(idx) {
  if (chosenCardIdx !== -1) return;
  if (!mysteryCards[idx]) return;
  chosenCardIdx = idx;
  const card = mysteryCards[idx];
  chosenCardResult = card;
  chosenCardBlocked = card.fn();

  if (train.containers < 0) {
    crash('Jumlah kontainer berada di bawah nol!');
    return;
  }

  spawnP(CW / 2, CH / 2, card.type === 'good' ? '#2ecc71' : '#e74c3c', 20);
}

function resumeFromCard() {
  slowMoActive = false;
  cardPicking = false;
  chosenCardIdx = -1;
  spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#ffd54f', 15);
}

// ── Particles & Energy ──
function spawnP(x, y, col, n) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 110,
      vy: (Math.random() - 0.5) * 110 - 20,
      life: 0.5 + Math.random() * 0.5,
      col, sz: 2.5 + Math.random() * 3.5
    });
  }
}

function updateP(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 45 * dt;
    p.life -= dt;
    p.sz *= 0.97;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function smoke() {
  if (gs !== STATES.PLAY && gs !== STATES.COUNT) return;
  particles.push({
    x: g2sx(train.px) + CELL / 2 + (Math.random() - 0.5) * 6,
    y: g2sy(train.py) + CELL / 2 - 4,
    vx: (Math.random() - 0.5) * 15,
    vy: -25 - Math.random() * 20,
    life: 0.7 + Math.random() * 0.4,
    col: `rgba(200, 210, 225, ${0.35 + Math.random() * 0.3})`,
    sz: 3 + Math.random() * 4.5
  });
}

function updateEnergy(dt) {
  if (slowing && energy > 0) {
    energy = Math.max(0, energy - E_DRAIN * dt);
    if (energy <= 0) slowing = false;
  } else if (!slowing) {
    energy = Math.min(E_MAX, energy + E_RECH * dt);
  }
}

// ══════════════════════════════
// RENDER HELPERS
// ══════════════════════════════
function txt(t, x, y, sz, c, a) {
  ctx.fillStyle = c || '#fff';
  ctx.font = `${sz || 14}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = a || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y);
}

function txtB(t, x, y, sz, c, a) {
  ctx.fillStyle = c || '#fff';
  ctx.font = `bold ${sz || 14}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = a || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y);
}

// ── Track & Grid Graphics ──
function drawWall(x, y) {
  ctx.fillStyle = '#181e30';
  ctx.fillRect(x, y, CELL, CELL);
  ctx.strokeStyle = '#0f1320';
  ctx.lineWidth = 1.5;
  const s = CELL / 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.strokeRect(x + c * s, y + r * s, s, s);
    }
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
}

function drawPath(x, y) {
  if (drawAsset('ground', x, y, CELL, CELL)) return;
  ctx.fillStyle = '#262f47';
  ctx.fillRect(x, y, CELL, CELL);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
  ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
}

function drawTrack(x, y, tk, sz) {
  if (!tk) return;
  const size = sz || CELL;
  const cx = x + size / 2, cy = y + size / 2, d = tk.d;

  if (d.length === 3 && assets.trackY && assets.trackY.complete && assets.trackY.naturalWidth) {
    const base = [_E, _W, _S];
    const rotation = [0, 1, 2, 3].find(turn => {
      const rotated = getRotD({ d: base }, turn);
      return rotated.every(dir => d.includes(dir));
    });
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation || 0) * Math.PI / 2);
    drawAsset('trackY', -size / 2, -size / 2, size, size);
    ctx.restore();
    return;
  }

  // Crossroad Track (+)
  if (d.length === 4) {
    if (drawAsset('trackCross', x, y, size, size)) return;
    drawTrack(x, y, { d: [_E, _W] }, size);
    drawTrack(x, y, { d: [_N, _S] }, size);
    return;
  }

  const isStraight = (d[0] === OPP[d[1]]);
  if (isStraight && assets.trackStraight && assets.trackStraight.complete && assets.trackStraight.naturalWidth) {
    ctx.save();
    ctx.translate(cx, cy);
    if (d[0] === _N || d[0] === _S) ctx.rotate(Math.PI / 2);
    drawAsset('trackStraight', -size / 2, -size / 2, size, size);
    ctx.restore();
    return;
  }
  if (!isStraight && assets.trackCurve && assets.trackCurve.complete && assets.trackCurve.naturalWidth) {
    const curveRotation = { se: 0, sw: Math.PI / 2, nw: Math.PI, ne: -Math.PI / 2 }[getCurveData(d)];
    if (curveRotation !== undefined) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(curveRotation);
      drawAsset('trackCurve', -size / 2, -size / 2, size, size);
      ctx.restore();
      return;
    }
  }
  const ts = size / 5;

  if (isStraight) {
    const hz = (d[0] === _E || d[0] === _W);
    if (hz) {
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(x, cy - size * 0.28, size, size * 0.56);
      ctx.strokeStyle = '#3e2723';
      ctx.lineWidth = 3;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * ts, cy - size * 0.25);
        ctx.lineTo(x + i * ts, cy + size * 0.25);
        ctx.stroke();
      }
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x, cy - size * 0.14); ctx.lineTo(x + size, cy - size * 0.14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, cy + size * 0.14); ctx.lineTo(x + size, cy + size * 0.14); ctx.stroke();
    } else {
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(cx - size * 0.28, y, size * 0.56, size);
      ctx.strokeStyle = '#3e2723';
      ctx.lineWidth = 3;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - size * 0.25, y + i * ts);
        ctx.lineTo(cx + size * 0.25, y + i * ts);
        ctx.stroke();
      }
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx - size * 0.14, y); ctx.lineTo(cx - size * 0.14, y + size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + size * 0.14, y); ctx.lineTo(cx + size * 0.14, y + size); ctx.stroke();
    }
  } else {
    // Curved Siku L
    const cType = getCurveData(d);
    let ox_arc = 0, oy_arc = 0, a1 = 0, a2 = 0;

    if (cType === 'ne') {
      ox_arc = x + size; oy_arc = y;
      a1 = Math.PI / 2; a2 = Math.PI;
    } else if (cType === 'nw') {
      ox_arc = x; oy_arc = y;
      a1 = 0.0; a2 = Math.PI / 2;
    } else if (cType === 'se') {
      ox_arc = x + size; oy_arc = y + size;
      a1 = Math.PI; a2 = 1.5 * Math.PI;
    } else if (cType === 'sw') {
      ox_arc = x; oy_arc = y + size;
      a1 = 1.5 * Math.PI; a2 = 2.0 * Math.PI;
    }

    const R = size / 2;

    ctx.strokeStyle = '#4e342e';
    ctx.lineWidth = size * 0.54;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(ox_arc, oy_arc, R, a1, a2);
    ctx.stroke();

    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 3;
    for (let i = 1; i < 5; i++) {
      const ang = a1 + (a2 - a1) * (i / 5);
      const rInner = R - size * 0.24;
      const rOuter = R + size * 0.24;
      ctx.beginPath();
      ctx.moveTo(ox_arc + rInner * Math.cos(ang), oy_arc + rInner * Math.sin(ang));
      ctx.lineTo(ox_arc + rOuter * Math.cos(ang), oy_arc + rOuter * Math.sin(ang));
      ctx.stroke();
    }

    ctx.strokeStyle = '#cfd8dc';
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.arc(ox_arc, oy_arc, R - size * 0.14, a1, a2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ox_arc, oy_arc, R + size * 0.14, a1, a2);
    ctx.stroke();
  }
}

// ── Beacons & Nodes ──
function drawStart(x, y) {
  if (drawAsset('start', x, y, CELL, CELL)) return;
  ctx.fillStyle = 'rgba(46, 204, 113, 0.25)';
  ctx.fillRect(x, y, CELL, CELL);
  txt('🚩', x + CELL * 0.18, y + CELL * 0.5, CELL * 0.42);
}

function drawFinish(x, y) {
  if (drawAsset('finish', x, y, CELL, CELL)) return;
  const s = CELL / 4;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111726';
      ctx.fillRect(x + c * s, y + r * s, s, s);
    }
  }
  const gt = Date.now() / 1000;
  ctx.strokeStyle = `rgba(255, 183, 3, ${0.5 + 0.4 * Math.sin(gt * 3.5)})`;
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
}

function drawStation(x, y) {
  if (drawAsset('station', x, y, CELL, CELL)) return;
  ctx.fillStyle = 'rgba(33, 150, 243, 0.22)';
  ctx.fillRect(x, y, CELL, CELL);
  const gt = Date.now() / 1000, r = CELL * 0.38 + Math.sin(gt * 2.5) * 3;
  ctx.beginPath();
  ctx.arc(x + CELL / 2, y + CELL / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(33, 150, 243, ${0.18 + 0.12 * Math.sin(gt * 2.5)})`;
  ctx.fill();
  txt('🏢', x + CELL * 0.15, y + CELL * 0.5, CELL * 0.42);
}

function drawSave(x, y) {
  if (drawAsset('savePoint', x, y, CELL, CELL)) return;
  ctx.fillStyle = 'rgba(46, 204, 113, 0.22)';
  ctx.fillRect(x, y, CELL, CELL);
  const gt = Date.now() / 1000, r = CELL * 0.38 + Math.sin(gt * 3) * 3;
  ctx.beginPath();
  ctx.arc(x + CELL / 2, y + CELL / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(46, 204, 113, ${0.18 + 0.12 * Math.sin(gt * 3)})`;
  ctx.fill();
  txt('🛡️', x + CELL * 0.15, y + CELL * 0.5, CELL * 0.4);
}

function drawChallenge(x, y) {
  if (drawAsset('challenge', x, y, CELL, CELL)) return;
  ctx.fillStyle = 'rgba(156, 39, 176, 0.25)';
  ctx.fillRect(x, y, CELL, CELL);
  const gt = Date.now() / 1000, r = CELL * 0.38 + Math.sin(gt * 3.2) * 4;
  ctx.beginPath();
  ctx.arc(x + CELL / 2, y + CELL / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255, 193, 7, ${0.2 + 0.14 * Math.sin(gt * 3.2)})`;
  ctx.fill();
  txt('🎲', x + CELL * 0.15, y + CELL * 0.5, CELL * 0.4);
}

function drawFogLayer(x, y, opacity) {
  if (opacity <= 0) return;

  const boardX = ox(), boardY = oy(), boardW = COLS * CELL, boardH = ROWS * CELL;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, CELL, CELL);
  ctx.clip();
  ctx.fillStyle = `rgba(11, 13, 23, ${opacity * 0.92})`;
  ctx.fillRect(x, y, CELL, CELL);
  ctx.globalAlpha = opacity * 0.2;
  drawAsset('fogDark', boardX, boardY, boardW, boardH);
  ctx.globalAlpha = opacity * 0.18;
  drawAsset('fogDense', boardX, boardY, boardW, boardH);
  ctx.globalAlpha = opacity * 0.16;
  drawAsset('fogWisps', boardX, boardY, boardW, boardH);
  ctx.restore();
}

function beginMapClip() {
  const x = ox(), y = oy(), width = COLS * CELL, height = ROWS * CELL;
  const radius = Math.max(4, CELL * 0.22);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
  return { x, y, width, height, radius };
}

function drawGrid() {
  const mapBounds = beginMapClip();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const sx = g2sx(x), sy = g2sy(y), c = grid[y][x];
      const vis = isRevealed(x, y), bcn = isBeacon(x, y);

      if (vis || bcn) {
        if (c === W) {
          drawWall(sx, sy);
        } else {
          drawPath(sx, sy);
          if (c === S) drawStart(sx, sy);
          if (c === F) drawFinish(sx, sy);
          if (c === ST) drawStation(sx, sy);
          if (c === SP) drawSave(sx, sy);
          if (c === CA) drawChallenge(sx, sy);
          if (tg[y][x]) drawTrack(sx, sy, tg[y][x]);
        }
      }

      const fogAlpha = vis ? fog[y][x] : bcn ? 0.62 : 1;
      drawFogLayer(sx, sy, fogAlpha);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(sx, sy, CELL, CELL);
    }
  }

  // Draw interactive direction arrows on current train node when stopped / choosing
  if (train.alive && (stationChoosing || slowMoActive)) {
    const valid = getValidExits(train.x, train.y, train.entryEdge);
    for (const d of valid) {
      const arrowX = g2sx(train.x + DX[d]);
      const arrowY = g2sy(train.y + DY[d]);
      const isSelected = (train.exitEdge === d);

      ctx.save();
      ctx.fillStyle = isSelected ? 'rgba(46, 204, 113, 0.45)' : 'rgba(255, 183, 3, 0.3)';
      ctx.fillRect(arrowX + 2, arrowY + 2, CELL - 4, CELL - 4);
      ctx.strokeStyle = isSelected ? '#2ecc71' : '#ffb703';
      ctx.lineWidth = isSelected ? 3 : 1.5;
      ctx.strokeRect(arrowX + 2, arrowY + 2, CELL - 4, CELL - 4);
      txt(DIR_ICONS[d], arrowX + CELL / 2, arrowY + CELL / 2, 22, '#fff', 'center');
      ctx.restore();

      buttons.push({ x: arrowX, y: arrowY, w: CELL, h: CELL, id: `choose_dir_${d}` });
    }
  }

  // Hover Cell Indicator: previews selected piece from deck!
  if (hoverCell && (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    const { gx, gy } = hoverCell;
    if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
      const sx = g2sx(gx), sy = g2sy(gy);
      if (canPlace(gx, gy)) {
        ctx.strokeStyle = 'rgba(46, 204, 113, 0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
        if (deck.length && deck[selectedDeckIdx]) {
          ctx.globalAlpha = 0.55;
          drawTrack(sx, sy, { d: getRotD(deck[selectedDeckIdx], selRot) });
          ctx.globalAlpha = 1.0;
        }
      } else if (tg[gy][gx] && !(gx === 1 && gy === 1) && !(gx === 2 && gy === 1)) {
        ctx.strokeStyle = 'rgba(255, 183, 3, 0.8)';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
        txt('🔄', sx + CELL * 0.15, sy + CELL * 0.2, 12);
      } else {
        ctx.strokeStyle = 'rgba(231, 76, 60, 0.3)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
      }
    }
  }

  ctx.restore();
  ctx.strokeStyle = 'rgba(207, 216, 220, 0.55)';
  ctx.lineWidth = Math.max(1, CELL * 0.035);
  ctx.beginPath();
  ctx.roundRect(mapBounds.x, mapBounds.y, mapBounds.width, mapBounds.height, mapBounds.radius);
  ctx.stroke();
}

// ── Locomotive & Containers ──
function drawLoco() {
  if (gs === STATES.MENU || gs === STATES.HOWTO) return;

  beginMapClip();

  for (let w = 1; w <= train.containers; w++) {
    const targetD = (train.distTravel || 10.0) - w * WAGON_SPACING;
    const pos = pathPositionAtDistance(targetD) || { x: train.px - w * WAGON_SPACING, y: train.py, angle: 0 };
    const wx = g2sx(pos.x), wy = g2sy(pos.y);
    const sw = CELL * 0.82, sh = CELL * 0.65;

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(pos.angle || 0);

    const wagonAsset = fireOn ? 'burningWagon' : 'wagon';
    if (!drawAsset(wagonAsset, -sw / 2, -sh / 2, sw, sh)) {
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
      txt('📦', -sw * 0.35, 0, sw * 0.55);
    }

    ctx.restore();
  }

  const lx = g2sx(train.px), ly = g2sy(train.py);
  const lw = CELL * 1.04, lh = CELL * 0.76;

  ctx.save();
  ctx.translate(lx, ly);
  ctx.rotate(train.angle || 0);

  const beamGrad = ctx.createRadialGradient(lw / 2, 0, 2, lw / 2 + CELL * 0.8, 0, CELL * 0.8);
  beamGrad.addColorStop(0, 'rgba(255, 235, 59, 0.6)');
  beamGrad.addColorStop(1, 'rgba(255, 235, 59, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.arc(lw / 2 + CELL * 0.4, 0, CELL * 0.8, 0, Math.PI * 2);
  ctx.fill();

  if (!drawAsset('locomotive', -lw / 2, -lh / 2, lw, lh)) {
    ctx.fillStyle = '#b71c1c';
    ctx.fillRect(-lw / 2, -lh / 2, lw, lh);
    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(-lw / 2 + 2, -lh / 2 + 2, lw - 4, lh - 4);
    txt('🚂', -lw * 0.35, 0, lw * 0.65);
  }

  ctx.restore();
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.sz, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
}

// ── HUD Graphics ──
function btn(label, x, y, w, h, id, color) {
  ctx.fillStyle = color || 'rgba(38, 47, 71, 0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  txt(label, x + w / 2, y + h / 2, 14, '#fff', 'center');
  buttons.push({ x, y, w, h, id });
}

function drawHUD() {
  ctx.fillStyle = 'rgba(15, 19, 34, 0.9)';
  ctx.fillRect(0, 0, CW, HUD_T);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath(); ctx.moveTo(0, HUD_T); ctx.lineTo(CW, HUD_T); ctx.stroke();

  if (drawAsset('hudContainer', 6, 9, 88, 36)) {
    drawAsset('containerIcon', 10, 13, 26, 26);
    txtB(String(train.containers), 73, HUD_T / 2, 15, '#ffb703', 'center');
  } else {
    txt(`📦 ${train.containers}`, 16, HUD_T / 2, 16, '#ffb703');
  }
  if (drawAsset('hudPassenger', 98, 9, 88, 36)) {
    drawAsset('passengerIcon', 102, 13, 26, 26);
    txtB(String(train.passengers), 165, HUD_T / 2, 15, '#64b5f6', 'center');
  } else {
    txt(`👥 ${train.passengers}`, 94, HUD_T / 2, 16, '#64b5f6');
  }

  let sx = CW / 2 - 80;
  if (gs === STATES.PREPARE) {
    const gt = Date.now() / 1000;
    const pulse = 0.85 + 0.15 * Math.sin(gt * 4);
    btn('▶ JALANKAN KERETA', CW / 2 - 110, 8, 170, 36, 'start_train', `rgba(46, 125, 50, ${pulse})`);
    btn('🎲 ACAK MAP', CW / 2 + 68, 8, 100, 36, 'reroll_map', '#455a64');
  } else if (stationChoosing) {
    txtB(`🏢 STASIUN: PILIH ARAH (${stationStopTimer.toFixed(1)}s)`, CW / 2, HUD_T / 2, 16, '#4fc3f7', 'center');
  } else if (statusMessageTimer > 0) {
    txtB(statusMessage, CW / 2, HUD_T / 2, 13, '#81c784', 'center');
  } else if (gs === STATES.COUNT) {
    txtB(`Kereta melaju: ${Math.ceil(countdown)}s`, CW / 2, HUD_T / 2, 18, '#ff9800', 'center');
  } else if (slowMoActive) {
    const gt = Date.now() / 1000;
    const p = 0.8 + 0.2 * Math.sin(gt * 6);
    txtB('⏳ BULLET TIME: PILIH KARTU', CW / 2, HUD_T / 2, 17, `rgba(255, 183, 3, ${p})`, 'center');
  } else {
    if (fireOn) { txt('🔥', sx, HUD_T / 2, 18); sx += 26; }
    if (shields.apar) { txt('🧯', sx, HUD_T / 2, 16); sx += 24; }
    if (shields.begal) { txt('🛡️', sx, HUD_T / 2, 16); sx += 24; }
    if (shields.repair) { txt('🔧', sx, HUD_T / 2, 16); sx += 24; }
  }

  calcScore();
  if (drawAsset('hudScore', CW - 260, 9, 118, 36)) {
    drawAsset('scoreIcon', CW - 253, 14, 25, 25);
    txtB(String(score), CW - 151, HUD_T / 2, 15, '#ffca28', 'right');
  } else {
    txt(`Skor: ${score}`, CW - 185, HUD_T / 2, 16, '#ffca28', 'right');
  }
  if (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) {
    const fastCol = fastForward ? '#d84315' : 'rgba(38, 47, 71, 0.9)';
    btn(fastForward ? '⏩ 2X' : '▶ 1X', CW - 110, 11, 58, 32, 'toggle_fast', fastCol);
    btn('⏸️', CW - 44, 11, 32, 32, 'pause');
  }

  // Bottom Navigation Bar
  ctx.fillStyle = 'rgba(15, 19, 34, 0.9)';
  ctx.fillRect(0, CH - HUD_B, CW, HUD_B);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath(); ctx.moveTo(0, CH - HUD_B); ctx.lineTo(CW, CH - HUD_B); ctx.stroke();

  drawSlowBtn();
  const ffCol = fastForward ? '#d84315' : 'rgba(38, 47, 71, 0.85)';
  btn(fastForward ? '⏩ 2X AKTIF' : '▶ 1X NORMAL', 92, CH - HUD_B + 18, 98, 36, 'toggle_fast', ffCol);
  drawDeck();

  if (stationChoosing) {
    drawStationRoutingPanel();
  }
}

function drawStationRoutingPanel() {
  const panelH = 46;
  const py = CH - HUD_B - panelH - 6;
  ctx.fillStyle = 'rgba(15, 25, 45, 0.95)';
  ctx.fillRect(10, py, CW - 20, panelH);
  ctx.strokeStyle = '#29b6f6';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, py, CW - 20, panelH);

  txtB('🏢 PILIH ARAH KELUAR:', 24, py + panelH / 2, 13, '#4fc3f7');

  const valid = getValidExits(train.x, train.y, train.entryEdge);
  let btnX = 180;
  for (const d of valid) {
    const isSel = (train.exitEdge === d);
    const col = isSel ? '#2e7d32' : 'rgba(38, 47, 71, 0.85)';
    btn(`${DIR_ICONS[d]} ${DIR_NAMES[d].split(' ')[0]}`, btnX, py + 7, 95, 32, `choose_dir_${d}`, col);
    btnX += 105;
  }
  txt('Berangkat otomatis setelah jeda stasiun', CW - 22, py + panelH / 2, 11, '#90a4ae', 'right');
}

function drawSlowBtn() {
  const cx = 52, cy = CH - HUD_B / 2, r = 27;
  const energyAsset = slowing ? 'slowPressed' : energy > 80 ? 'slow100' : energy > 55 ? 'slow75' : energy > 30 ? 'slow50' : energy > 5 ? 'slow25' : 'slow0';
  if (drawAsset(energyAsset, cx - 30, cy - 30, 60, 60)) return;
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const pct = energy / E_MAX;
  ctx.strokeStyle = slowing ? '#e74c3c' : (pct > 0.3 ? '#2ecc71' : '#f39c12');
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
  ctx.stroke();

  ctx.fillStyle = slowing ? 'rgba(231, 76, 60, 0.25)' : 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.fill();

  txt(slowing ? '⏳' : '⚡', cx - 9, cy, 17);
  txt('SLOW', cx - 14, cy + r + 13, 9, '#8a99ad');
}

// ── Interactive Deck Selection with Recycle/Swap Feature ──
function drawDeck() {
  const sz = 54, gap = 10;
  const sx = CW - (3 * (sz + gap) + 30), y = CH - HUD_B + 12;

  // Deck Controls Info & Swap Button
  txt('Pilih Rel:', sx - 78, y + 12, 11, '#8a99ad');
  txt('[1, 2, 3]', sx - 78, y + 26, 11, '#64b5f6');

  // Swap / Recycle Card Button
  const canSwap = (swapCooldown <= 0);
  const swapCol = canSwap ? 'rgba(255, 183, 3, 0.25)' : 'rgba(60, 60, 75, 0.25)';
  btn('🔀 [X] Tukar', sx - 84, y + 36, 76, 26, 'deck_swap', swapCol);

  for (let i = 0; i < deck.length && i < 3; i++) {
    const bx = sx + i * (sz + gap);
    const isSelected = (i === selectedDeckIdx);

    ctx.save();
    if (isSelected) {
      ctx.shadowColor = '#ffb703';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#1e385c';
      ctx.strokeStyle = '#ffb703';
      ctx.lineWidth = 2.5;
    } else {
      ctx.fillStyle = '#1c2236';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1;
    }

    ctx.fillRect(bx, y, sz, sz);
    ctx.strokeRect(bx, y, sz, sz);

    // Draw track piece in card
    const d = isSelected ? getRotD(deck[i], selRot) : [...deck[i].d];
    drawTrack(bx + 3, y + 3, { d }, sz - 6);

    // Number hotkey badge
    ctx.fillStyle = isSelected ? '#ffb703' : 'rgba(255, 255, 255, 0.5)';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, bx + 4, y + 11);

    if (isSelected) {
      txtB(deck[i].d.length === 4 ? '[+] Silang' : deck[i].d.length === 3 ? '[Y] Wesel' : '[R] Putar', bx + sz / 2, y + sz - 7, 9, '#ffb703', 'center');
    }

    ctx.restore();
    buttons.push({ x: bx, y, w: sz, h: sz, id: `select_deck_${i}` });
  }
}

// ── Interactive Bullet-Time Card Choice Overlay ──
function drawCardChoiceOverlay() {
  const gt = Date.now() / 1000;
  const alpha = 0.75 + 0.05 * Math.sin(gt * 3);
  ctx.fillStyle = `rgba(10, 8, 22, ${alpha})`;
  ctx.fillRect(0, HUD_T, CW, CH - HUD_T - HUD_B);

  const card = mysteryCards[0];
  const cardW = 145, cardH = 195;
  const cardX = CW / 2 - cardW / 2, cardY = HUD_T + 75;
  txtB('KARTU TANTANGAN', CW / 2, HUD_T + 30, 19, '#ffb703', 'center');
  txt('Efek kartu telah diterapkan. Tentukan arah keluar:', CW / 2, HUD_T + 54, 13, '#b0bec5', 'center');
  if (!drawAsset(card.asset, cardX, cardY, cardW, cardH)) {
    ctx.fillStyle = card.type === 'good' ? '#1b4332' : '#49111c';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = card.type === 'good' ? '#2ecc71' : '#e74c3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(cardX, cardY, cardW, cardH);
    txt(card.emoji, CW / 2, cardY + cardH * 0.35, 38, '#fff', 'center');
    txtB(card.name, CW / 2, cardY + cardH * 0.58, 13, '#fff', 'center');
    txt(card.desc, CW / 2, cardY + cardH * 0.76, 11, '#d7e0e8', 'center');
  }
  ctx.strokeStyle = card.type === 'good' ? '#ffca28' : '#fff';
  ctx.lineWidth = 3;
  ctx.strokeRect(cardX + 2, cardY + 2, cardW - 4, cardH - 4);
  txtB(chosenCardBlocked || 'EFEK DITERAPKAN', CW / 2, cardY + cardH - 13, 9, '#ffca28', 'center');

  // Routing selector in Challenge Area
  const routeY = cardY + cardH + 15;
  txtB('🧭 PILIH ARAH KELUAR DARI AREA TANTANGAN:', CW / 2, routeY + 8, 13, '#ffca28', 'center');

  const valid = getValidExits(train.x, train.y, train.entryEdge);
  const btnTotalW = valid.length * 105;
  let startBx = CW / 2 - btnTotalW / 2;

  for (const d of valid) {
    const isSel = (train.exitEdge === d);
    const col = isSel ? '#2e7d32' : 'rgba(45, 55, 80, 0.9)';
    btn(`${DIR_ICONS[d]} ${DIR_NAMES[d].split(' ')[0]}`, startBx, routeY + 24, 95, 32, `choose_dir_${d}`, col);
    startBx += 105;
  }

  if (chosenCardIdx !== -1) {
    const btnW = 250, btnH = 38;
    btn('▶ LANJUTKAN PERJALANAN', CW / 2 - btnW / 2, routeY + 70, btnW, btnH, 'card_resume', '#2e7d32');
  }
}

// ── Overlay Menus ──
function drawMenu() {
  ctx.fillStyle = '#0b0d17';
  ctx.fillRect(0, 0, CW, CH);

  const background = assets.background;
  if (background && background.complete && background.naturalWidth) {
    const scale = Math.max(CW / background.naturalWidth, CH / background.naturalHeight);
    const width = background.naturalWidth * scale;
    const height = background.naturalHeight * scale;
    ctx.drawImage(background, (CW - width) / 2, (CH - height) / 2, width, height);
    ctx.fillStyle = 'rgba(7, 10, 20, 0.48)';
    ctx.fillRect(0, 0, CW, CH);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i < CW; i += 40) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, CH); ctx.stroke(); }
  for (let j = 0; j < CH; j += 40) { ctx.beginPath(); ctx.moveTo(0, j); ctx.lineTo(CW, j); ctx.stroke(); }

  txtB('🚂 RAILMAZE', CW / 2, CH * 0.22, 44, '#f0f3f8', 'center');
  txtB('EXPRESS LOGISTICS', CW / 2, CH * 0.30, 20, '#ffb703', 'center');
  txt('Dek rel adaptif dengan labirin, pemilihan kartu & navigasi dinamis!', CW / 2, CH * 0.39, 14, '#8a99ad', 'center');
  txtB(`SKOR TERTINGGI: ${highScore}`, CW / 2, CH * 0.45, 16, '#ffca28', 'center');

  const bw = 220, bh = 50, bx = CW / 2 - bw / 2;
  let by = CH * 0.50;
  btn('▶ MULAI PERMAINAN', bx, by, bw, bh, 'start', '#2e7d32');
  by = CH * 0.62;
  btn('❓ CARA BERMAIN', bx, by, bw, bh, 'howto', '#1565c0');

  txt('v1.5 • Adaptive Track Generation & Card Recycling', CW / 2, CH * 0.94, 11, '#546e7a', 'center');
}

function drawHowTo() {
  ctx.fillStyle = 'rgba(11, 13, 23, 0.97)';
  ctx.fillRect(0, 0, CW, CH);

  txtB('📖 CARA BERMAIN / HOW TO PLAY', CW / 2, 34, 22, '#ffb703', 'center');
  txt('RAILMAZE: EXPRESS LOGISTICS', CW / 2, 56, 12, '#64b5f6', 'center');

  const sections = [
    {
      title: '🎯 TUJUAN PERMAINAN (OBJECTIVE)',
      items: [
        '• Susun jalur rel dari Titik Awal (S) menuju Garis Akhir (F) melalui lorong labirin.',
        '• Singgahi Stasiun (ST) untuk mengangkut Penumpang (👥) dan raih skor setinggi mungkin.',
        '• Jaga seluruh Kontainer (📦) dari bahaya agar kereta tidak anjlok atau meledak.'
      ]
    },
    {
      title: '🧩 DEK REL, ROTASI & DAUR ULANG (TRACK DECK)',
      items: [
        '• Pilih Slot Rel 1, 2, atau 3 (tombol [1], [2], [3] atau klik kartu dek bawah).',
        '• Tekan [R] atau Klik Kanan untuk memutar arah keping rel terpilih.',
        '• Tekan [X] atau klik [🔀 Tukar] untuk mendaur ulang rel menjadi keping baru yang adaptif.',
        '• Klik Kiri petak lorong kosong di depan kereta untuk meletakkan rel.',
        '• Klik Kiri rel yang sudah terpasang di map untuk memutar sambungannya.'
      ]
    },
    {
      title: '⚡ KONTROL KECEPATAN (SPEED CONTROLS)',
      items: [
        '• Hitung mundur persiapan: 5 detik sebelum kereta mulai berjalan.',
        '• Tombol [F] / [⏩ 2X]: Mempercepat laju kereta 2 kali lipat saat rel sudah siap.',
        '• Tombol [Space] / [⏳ SLOW]: Memperlambat kereta menjadi 0,5x dengan energi cadangan.'
      ]
    },
    {
      title: '🏢 STASIUN & KARTU TANTANGAN (TRIGGERS & WESEL)',
      items: [
        '• Stasiun (ST): +1 kontainer, +5–10 penumpang; pilih arah. Kereta berangkat setelah 1,5 detik.',
        '• Pos Simpan (SP): Membersihkan semua status aktif, termasuk api dan perlindungan sekali pakai.',
        '• Area Tantangan (🎲): Ambil 1 kartu acak yang efeknya langsung diterapkan, lalu pilih arah keluar.'
      ]
    }
  ];

  let curY = 82;
  for (const sec of sections) {
    txtB(sec.title, 36, curY, 13, '#4fc3f7');
    curY += 20;
    for (const it of sec.items) {
      txt(it, 44, curY, 11, '#cfd8dc');
      curY += 18;
    }
    curY += 10;
  }

  const bw = 200, bh = 42, bx = CW / 2 - bw / 2, by = CH - 54;
  btn('✕ KEMBALI KE MENU', bx, by, bw, bh, 'back', '#c62828');
}

function drawOverScreen() {
  ctx.fillStyle = 'rgba(11, 13, 23, 0.88)';
  ctx.fillRect(0, 0, CW, CH);

  txtB('💥 GAME OVER', CW / 2, CH * 0.30, 38, '#e74c3c', 'center');
  txt(overReason, CW / 2, CH * 0.40, 16, '#ffcdd2', 'center');

  const bw = 180, bh = 48, bx = CW / 2 - bw / 2;
  btn('🔄 ULANGI (MAP INI)', bx, CH * 0.50, bw, bh, 'retry_same', '#37474f');
  btn('🎲 PETA ACAK BARU', bx, CH * 0.62, bw, bh, 'retry_new', '#2e7d32');
  btn('MENU UTAMA', bx, CH * 0.74, bw, bh, 'back', '#c62828');
}

function drawWinScreen() {
  ctx.fillStyle = 'rgba(11, 13, 23, 0.9)';
  ctx.fillRect(0, 0, CW, CH);

  txtB('🎉 LEVEL SELESAI!', CW / 2, CH * 0.20, 38, '#2ecc71', 'center');

  let stars = '★☆☆';
  if (score >= 1000) stars = '★★★';
  else if (score >= 500) stars = '★★☆';
  txt(stars, CW / 2, CH * 0.30, 40, '#ffca28', 'center');

  txt(`Total Skor: ${score}`, CW / 2, CH * 0.40, 22, '#fff', 'center');
  txt(`📦 Kontainer Tersisa: ${train.containers}`, CW / 2, CH * 0.48, 15, '#b0bec5', 'center');
  txt(`👥 Penumpang Selamat: ${train.passengers}`, CW / 2, CH * 0.53, 15, '#b0bec5', 'center');
  txt(`🛤️ Rel Terpasang: ${placed}`, CW / 2, CH * 0.58, 15, '#b0bec5', 'center');

  const bw = 190, bh = 48, bx = CW / 2 - bw / 2;
  btn('🎲 MAIN PETA BARU', bx, CH * 0.68, bw, bh, 'retry_new', '#2e7d32');
  btn('MENU UTAMA', bx, CH * 0.78, bw, 40, 'back', '#c62828');
}

function drawPauseScreen() {
  ctx.fillStyle = 'rgba(11, 13, 23, 0.85)';
  ctx.fillRect(0, 0, CW, CH);

  txtB('⏸️ PERMAINAN DIJEDA', CW / 2, CH * 0.32, 32, '#f0f3f8', 'center');
  const bw = 180, bh = 46, bx = CW / 2 - bw / 2;
  btn('LANJUTKAN', bx, CH * 0.44, bw, bh, 'resume', '#1565c0');
  btn('🎲 BUAT PETA BARU', bx, CH * 0.54, bw, bh, 'reroll_map', '#2e7d32');
  btn('MENU UTAMA', bx, CH * 0.64, bw, bh, 'back', '#c62828');
}

// ══════════════════════════════
// MAIN ENGINE LOOP
// ══════════════════════════════
function update(dt) {
  if (dt > 0.1) dt = 0.1;

  if (statusMessageTimer > 0) statusMessageTimer = Math.max(0, statusMessageTimer - dt);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (revealed.has(x + ',' + y) && fog[y][x] > 0) {
        fog[y][x] = Math.max(0, fog[y][x] - dt * 0.9);
      }
    }
  }

  if (swapCooldown > 0) {
    swapCooldown -= dt;
  }

  if (gs === STATES.COUNT) {
    countdown -= dt;
    if (countdown <= 0) {
      gs = STATES.PLAY;
    }
  }

  if (gs === STATES.PLAY) {
    if (stationChoosing) {
      stationStopTimer = Math.max(0, stationStopTimer - dt);
      if (stationStopTimer === 0) {
        train.stopped = false;
        stationChoosing = false;
      }
    }
    const effectiveDt = slowMoActive ? (dt * 0.15) : dt;
    updateTrain(effectiveDt);
    updateEnergy(effectiveDt);
    gTime += effectiveDt;
  }

  updateP(dt);

  smokeT += dt;
  if (smokeT > 0.08) {
    smokeT = 0;
    smoke();
  }
}

function render() {
  buttons = [];
  ctx.fillStyle = '#0f1322';
  ctx.fillRect(0, 0, CW, CH);

  switch (gs) {
    case STATES.MENU: drawMenu(); break;
    case STATES.HOWTO: drawHowTo(); break;
    case STATES.PREPARE:
    case STATES.COUNT:
    case STATES.PLAY:
      drawGrid(); drawLoco(); drawParticles(); drawHUD();
      if (cardPicking) {
        drawCardChoiceOverlay();
      }
      break;
    case STATES.OVER:
      drawGrid(); drawLoco(); drawParticles(); drawHUD(); drawOverScreen();
      break;
    case STATES.WIN:
      drawGrid(); drawLoco(); drawParticles(); drawHUD(); drawWinScreen();
      break;
    case STATES.PAUSE:
      drawGrid(); drawLoco(); drawHUD(); drawPauseScreen();
      break;
  }
}

function loop(ts) {
  const dt = lastT ? (ts - lastT) / 1000 : 0;
  lastT = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

// ── User Input & Controls ──
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouseX = (e.clientX - r.left) * (canvas.width / r.width);
  mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  hoverCell = s2g(mouseX, mouseY);
});

canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (canvas.width / r.width);
  const my = (e.clientY - r.top) * (canvas.height / r.height);

  for (const b of buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      handleBtn(b.id);
      return;
    }
  }

  if ((gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    const { gx, gy } = s2g(mx, my);
    place(gx, gy);
  }
});

canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  if ((gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    selRot = (selRot + 1) % 4;
  }
});

document.addEventListener('keydown', e => {
  // Deck selection hotkeys: 1, 2, 3
  if (e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1') {
    selectedDeckIdx = 0;
    selRot = 0;
  }
  if (e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2') {
    selectedDeckIdx = 1;
    selRot = 0;
  }
  if (e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3') {
    selectedDeckIdx = 2;
    selRot = 0;
  }

  // Key X: Swap / Recycle selected deck card for a fresh adaptive piece
  if (e.code === 'KeyX' && (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    swapDeckCard();
  }

  // Key F: Toggle 2x Speed
  if (e.code === 'KeyF' && (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE)) {
    fastForward = !fastForward;
  }

  if (e.code === 'KeyR' && (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    selRot = (selRot + 1) % 4;
  }
  if (e.code === 'Enter') {
    if (gs === STATES.PREPARE) handleBtn('start_train');
    if (cardPicking && chosenCardIdx !== -1) handleBtn('card_resume');
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (gs === STATES.PLAY && energy > 0 && !cardPicking && !stationChoosing) slowing = true;
    if (gs === STATES.PREPARE) handleBtn('start_train');
    if (cardPicking && chosenCardIdx !== -1) handleBtn('card_resume');
  }
  if (e.code === 'Escape') {
    if (gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) { prevGs = gs; gs = STATES.PAUSE; }
    else if (gs === STATES.PAUSE) gs = prevGs;
  }
  if (e.code === 'KeyM' && gs !== STATES.MENU) {
    returnToMenu();
  }
});

document.addEventListener('keyup', e => {
  if (e.code === 'Space') slowing = false;
});

function handleBtn(id) {
  if (id === 'toggle_fast') {
    fastForward = !fastForward;
    return;
  }

  if (id === 'deck_swap') {
    swapDeckCard();
    return;
  }

  if (id.startsWith('select_deck_')) {
    const idx = parseInt(id.replace('select_deck_', ''), 10);
    if (selectedDeckIdx === idx) {
      selRot = (selRot + 1) % 4;
    } else {
      selectedDeckIdx = idx;
      selRot = 0;
    }
    return;
  }

  if (id.startsWith('choose_dir_')) {
    const dir = parseInt(id.replace('choose_dir_', ''), 10);
    setTrainExit(dir);
    return;
  }

  if (id.startsWith('pick_card_')) {
    const idx = parseInt(id.replace('pick_card_', ''), 10);
    pickMysteryCard(idx);
    return;
  }

  switch (id) {
    case 'start':
    case 'retry_new':
      initGame();
      gs = STATES.PREPARE;
      break;
    case 'retry_same':
      resetGridTracks();
      initTrain();
      initDeck();
      score = 0; placed = 0; energy = E_MAX; slowing = false; fastForward = false;
      shields = { apar: false, begal: false, repair: false };
      fireOn = false; fireCnt = 0; particles = [];
      countdown = PREP_DELAY; gTime = 0;
      slowMoActive = false; cardPicking = false; stationChoosing = false; chosenCardIdx = -1;
      stationStopTimer = 0; statusMessage = ''; statusMessageTimer = 0;
      overReason = '';
      swapCooldown = 0;
      revealFog(train.x, train.y);
      gs = STATES.PREPARE;
      break;
    case 'reroll_map':
      initGame();
      gs = STATES.PREPARE;
      break;
    case 'start_train':
      countdown = PREP_DELAY;
      gs = STATES.COUNT;
      break;
    case 'station_depart':
      train.stopped = false;
      stationChoosing = false;
      stationStopTimer = 0;
      spawnP(g2sx(train.px) + CELL / 2, g2sy(train.py) + CELL / 2, '#42a5f5', 12);
      break;
    case 'card_resume':
      resumeFromCard();
      break;
    case 'howto':
      gs = STATES.HOWTO;
      break;
    case 'back':
      returnToMenu();
      break;
    case 'resume':
      gs = prevGs;
      break;
    case 'pause':
      prevGs = gs;
      gs = STATES.PAUSE;
      break;
  }
}

// Mobile Touch Controls
canvas.addEventListener('touchstart', e => {
  const r = canvas.getBoundingClientRect();
  const tx = (e.touches[0].clientX - r.left) * (canvas.width / r.width);
  const ty = (e.touches[0].clientY - r.top) * (canvas.height / r.height);

  if (Math.sqrt((tx - 52) ** 2 + (ty - (CH - HUD_B / 2)) ** 2) < 35 && gs === STATES.PLAY && !cardPicking && !stationChoosing) {
    slowing = true;
    e.preventDefault();
    return;
  }

  for (const b of buttons) {
    if (tx >= b.x && tx <= b.x + b.w && ty >= b.y && ty <= b.y + b.h) {
      handleBtn(b.id);
      e.preventDefault();
      return;
    }
  }

  if ((gs === STATES.PLAY || gs === STATES.COUNT || gs === STATES.PREPARE) && !cardPicking) {
    const { gx, gy } = s2g(tx, ty);
    place(gx, gy);
  }
}, { passive: false });

canvas.addEventListener('touchend', () => { slowing = false; });
window.addEventListener('resize', resize);

// ── Launch Engine ──
initGame();
gs = STATES.MENU;
requestAnimationFrame(loop);
