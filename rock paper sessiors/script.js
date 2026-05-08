/**
 * RPS ARENA — script.js
 * Full-featured Rock Paper Scissors game with AI modes,
 * achievements, statistics, and particle effects.
 */

// ─────────────────────────────────────────────────────────────
// PARTICLE BACKGROUND
// ─────────────────────────────────────────────────────────────
const canvas  = document.getElementById('particleCanvas');
const ctx     = canvas.getContext('2d');
let particles = [];

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

class Particle {
  constructor() { this.reset(true); }

  reset(initial = false) {
    this.x    = Math.random() * canvas.width;
    this.y    = initial ? Math.random() * canvas.height : canvas.height + 10;
    this.r    = Math.random() * 1.5 + 0.3;
    this.spd  = Math.random() * 0.4 + 0.1;
    this.opac = Math.random() * 0.6 + 0.1;
    this.hue  = Math.random() < 0.6 ? 190 : (Math.random() < 0.5 ? 270 : 320);
    this.drift = (Math.random() - 0.5) * 0.2;
  }

  update() {
    this.y    -= this.spd;
    this.x    += this.drift;
    this.opac -= 0.0005;
    if (this.y < -10 || this.opac <= 0) this.reset();
  }

  draw() {
    ctx.save();
    ctx.globalAlpha = this.opac;
    ctx.fillStyle   = `hsl(${this.hue}, 100%, 70%)`;
    ctx.shadowColor = `hsl(${this.hue}, 100%, 70%)`;
    ctx.shadowBlur  = 6;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Create 120 particles
for (let i = 0; i < 120; i++) particles.push(new Particle());

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach(p => { p.update(); p.draw(); });
  requestAnimationFrame(animateParticles);
}
animateParticles();

// Occasional burst particles
function spawnBurst(count = 20) {
  for (let i = 0; i < count; i++) {
    const p = new Particle();
    p.x    = Math.random() * canvas.width;
    p.y    = Math.random() * canvas.height * 0.8;
    p.opac = 0.9;
    p.r    = Math.random() * 2 + 0.5;
    p.spd  = Math.random() * 1.5 + 0.5;
    particles.push(p);
  }
  // Remove extras after burst
  setTimeout(() => { particles = particles.slice(0, 120); }, 3000);
}

// ─────────────────────────────────────────────────────────────
// AUDIO — tiny Web Audio synth
// ─────────────────────────────────────────────────────────────
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(freq, type, duration, vol = 0.15) {
  try {
    const ac  = getAudioCtx();
    const osc = ac.createOscillator();
    const gn  = ac.createGain();
    osc.connect(gn);
    gn.connect(ac.destination);
    osc.type      = type;
    osc.frequency.value = freq;
    gn.gain.setValueAtTime(vol, ac.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.start();
    osc.stop(ac.currentTime + duration);
  } catch (e) { /* audio blocked */ }
}

function sfxClick()  { playTone(880, 'sine', 0.08, 0.1); }
function sfxWin()    {
  playTone(523, 'sine',   0.1);
  setTimeout(() => playTone(659, 'sine', 0.1), 100);
  setTimeout(() => playTone(784, 'sine', 0.2), 200);
}
function sfxLose()   { playTone(220, 'sawtooth', 0.3, 0.1); }
function sfxDraw()   { playTone(440, 'triangle', 0.2, 0.08); }
function sfxAchieve(){ playTone(1047, 'sine', 0.12); setTimeout(() => playTone(1319,'sine',0.12),120); }
function sfxReveal() { playTone(300, 'square', 0.05, 0.05); }

// ─────────────────────────────────────────────────────────────
// GAME STATE
// ─────────────────────────────────────────────────────────────
const MOVES   = ['rock', 'paper', 'scissors'];
const EMOJI   = { rock: '🪨', paper: '📄', scissors: '✂️' };
const BEATS   = { rock: 'scissors', paper: 'rock', scissors: 'paper' }; // key beats value
const LOSES_TO = { rock: 'paper', paper: 'scissors', scissors: 'rock' };

let state = {};

function defaultState() {
  return {
    mode:       'classic',   // classic | best3 | best5
    difficulty: 'easy',      // easy | medium | hard
    playerScore: 0,
    cpuScore:    0,
    draws:       0,
    round:       1,
    playerStreak: 0,
    cpuStreak:   0,
    maxPlayerStreak: 0,
    totalRounds: 0,
    moveCounts:  { rock: 0, paper: 0, scissors: 0 },
    history:     [],          // [{round, player, cpu, result}]
    achievements: {},         // { badgeId: true }
    cpuHistory:  [],          // for hard AI
    matchOver:   false,
    wasDown3:    false,       // for comeback badge
    roundsWithoutLoss: 0,     // for undefeated badge
    totalWins:   0,
  };
}

function initState() {
  const saved = loadStorage();
  state = saved || defaultState();
}

// ─────────────────────────────────────────────────────────────
// LOCAL STORAGE
// ─────────────────────────────────────────────────────────────
function saveStorage() {
  try { localStorage.setItem('rpsArenaState', JSON.stringify(state)); } catch(e){}
}
function loadStorage() {
  try {
    const raw = localStorage.getItem('rpsArenaState');
    return raw ? JSON.parse(raw) : null;
  } catch(e) { return null; }
}
function clearStorage() {
  try { localStorage.removeItem('rpsArenaState'); } catch(e){}
}

// ─────────────────────────────────────────────────────────────
// CPU AI
// ─────────────────────────────────────────────────────────────
function getCpuMove() {
  const diff = state.difficulty;

  if (diff === 'easy') {
    // Pure random
    return MOVES[Math.floor(Math.random() * 3)];
  }

  if (diff === 'medium') {
    // 60% random, 40% counter player's most-used move
    if (Math.random() < 0.6) return MOVES[Math.floor(Math.random() * 3)];
    const fave = getFavoriteMove();
    return fave ? LOSES_TO[fave] : MOVES[Math.floor(Math.random() * 3)];
  }

  if (diff === 'hard') {
    // Try to predict player's next move based on patterns; counter it
    const history = state.cpuHistory;
    if (history.length < 3) return MOVES[Math.floor(Math.random() * 3)];

    // Count frequency of player moves in recent history
    const recent = history.slice(-10);
    const counts = { rock: 0, paper: 0, scissors: 0 };
    recent.forEach(m => counts[m]++);

    // Predict most likely move
    const predicted = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);

    // Small chance to not cheat, keep it fair
    if (Math.random() < 0.25) return MOVES[Math.floor(Math.random() * 3)];

    // Return the move that beats the predicted
    return LOSES_TO[predicted];
  }

  return MOVES[Math.floor(Math.random() * 3)];
}

function getFavoriteMove() {
  const mc = state.moveCounts;
  const max = Math.max(mc.rock, mc.paper, mc.scissors);
  if (max === 0) return null;
  return Object.keys(mc).find(k => mc[k] === max);
}

// ─────────────────────────────────────────────────────────────
// GAME LOGIC
// ─────────────────────────────────────────────────────────────
function getResult(player, cpu) {
  if (player === cpu)         return 'draw';
  if (BEATS[player] === cpu)  return 'win';
  return 'lose';
}

function getTargetScore() {
  if (state.mode === 'best3') return 2;
  if (state.mode === 'best5') return 3;
  return Infinity;
}

function playRound(playerChoice) {
  if (state.matchOver) return;

  sfxClick();

  // Disable buttons during animation
  setWeaponsDisabled(true);

  // Record move
  state.moveCounts[playerChoice]++;
  state.cpuHistory.push(playerChoice);
  state.totalRounds++;

  // Show player choice immediately
  showChoice('player', playerChoice);
  highlightWeapon(playerChoice);

  // CPU "thinking" animation
  showCpuThinking();

  setTimeout(() => {
    const cpuChoice = getCpuMove();
    const result    = getResult(playerChoice, cpuChoice);

    showChoice('cpu', cpuChoice);
    processResult(playerChoice, cpuChoice, result);
  }, 900); // thinking delay
}

function processResult(player, cpu, result) {
  // Update scores & streaks
  if (result === 'win') {
    state.playerScore++;
    state.totalWins++;
    state.playerStreak++;
    state.cpuStreak = 0;
    state.roundsWithoutLoss++;
    if (state.playerStreak > state.maxPlayerStreak)
      state.maxPlayerStreak = state.playerStreak;
    // Track if player was down 3+
    if (state.cpuScore - state.playerScore >= 3) state.wasDown3 = true;
  } else if (result === 'lose') {
    state.cpuScore++;
    state.cpuStreak++;
    state.playerStreak = 0;
    state.roundsWithoutLoss = 0;
  } else {
    state.draws++;
    // Streaks reset on draw for "undefeated"
  }

  // Record history
  state.history.unshift({ round: state.round, player, cpu, result });
  if (state.history.length > 50) state.history.pop();

  state.round++;

  // Update UI
  updateScoreboard();
  showResult(result, player, cpu);
  addHistoryItem({ round: state.round - 1, player, cpu, result });
  updateStats();

  // Screen flash
  document.body.classList.remove('win-flash','lose-flash');
  void document.body.offsetWidth;
  if      (result === 'win')  { document.body.classList.add('win-flash');  sfxWin();  spawnBurst(15); }
  else if (result === 'lose') { document.body.classList.add('lose-flash'); sfxLose(); }
  else                        { sfxDraw(); }

  // Check achievements
  checkAchievements();

  // Check match over
  const target = getTargetScore();
  if (state.playerScore >= target || state.cpuScore >= target) {
    state.matchOver = true;
    setTimeout(() => showModal(), 1200);
  } else {
    setTimeout(() => setWeaponsDisabled(false), 600);
  }

  saveStorage();
}

// ─────────────────────────────────────────────────────────────
// UI UPDATES
// ─────────────────────────────────────────────────────────────
function showChoice(side, choice) {
  const display = document.getElementById(`${side}Display`);
  const icon    = display.querySelector('.choice-icon');

  display.classList.remove('active');
  void display.offsetWidth;
  display.classList.add('active');

  icon.classList.remove('idle-icon', 'choice-reveal');
  void icon.offsetWidth;
  icon.textContent = EMOJI[choice];
  icon.classList.add('choice-reveal');

  sfxReveal();
}

function showCpuThinking() {
  const display = document.getElementById('cpuDisplay');
  const icon    = display.querySelector('.choice-icon');
  icon.textContent = '';
  icon.classList.add('idle-icon');

  // Animate dots
  const dots = ['⬛','⬜','⬛','⬜'];
  let i = 0;
  const interval = setInterval(() => {
    icon.textContent = dots[i % dots.length] + ' ' + dots[(i+1) % dots.length];
    i++;
  }, 180);
  setTimeout(() => clearInterval(interval), 850);
}

function showResult(result, player, cpu) {
  const badge = document.getElementById('resultBadge');
  const text  = document.getElementById('resultText');

  badge.classList.remove('win','lose','draw','result-pop');
  void badge.offsetWidth;

  const labels = {
    win:  '✦ YOU WIN ✦',
    lose: '✦ CPU WINS ✦',
    draw: '✦ DRAW ✦'
  };

  text.textContent = labels[result];
  badge.classList.add(result, 'result-pop');
}

function updateScoreboard() {
  // Animate score values
  animateValue('playerScore', state.playerScore);
  animateValue('cpuScore',    state.cpuScore);
  document.getElementById('drawCount').textContent = state.draws;
  document.getElementById('playerStreak').textContent = `STREAK: ${state.playerStreak}`;
  document.getElementById('cpuStreak').textContent    = `STREAK: ${state.cpuStreak}`;
  document.getElementById('roundInfo').textContent    = `ROUND ${state.round}`;
}

function animateValue(id, val) {
  const el = document.getElementById(id);
  const s  = String(val).padStart(2, '0');
  el.textContent = s;
  el.classList.remove('score-bounce');
  void el.offsetWidth;
  el.classList.add('score-bounce');
}

function highlightWeapon(choice) {
  document.querySelectorAll('.weapon-btn').forEach(btn => {
    btn.classList.remove('selected');
    if (btn.dataset.choice === choice) btn.classList.add('selected');
  });
}

function setWeaponsDisabled(disabled) {
  document.querySelectorAll('.weapon-btn').forEach(btn => {
    btn.disabled = disabled;
    if (!disabled) btn.classList.remove('selected');
  });
}

function addHistoryItem({ round, player, cpu, result }) {
  const list = document.getElementById('historyList');
  const empty = list.querySelector('.history-empty');
  if (empty) empty.remove();

  const item = document.createElement('div');
  item.className = 'history-item';
  const labels = { win: 'WIN', lose: 'LOSS', draw: 'DRAW' };
  item.innerHTML = `
    <span class="h-round">#${round}</span>
    <span class="h-player">${EMOJI[player]}</span>
    <span class="h-vs">vs</span>
    <span class="h-cpu">${EMOJI[cpu]}</span>
    <span class="h-result ${result}">${labels[result]}</span>
  `;
  list.insertBefore(item, list.firstChild);

  // Keep max 20 items visible
  while (list.children.length > 20) list.removeChild(list.lastChild);
}

function updateStats() {
  const total   = state.totalRounds;
  const winPct  = total > 0 ? Math.round((state.totalWins / total) * 100) : 0;
  const fave    = getFavoriteMove();
  const faveStr = fave ? fave.toUpperCase() + ' ' + EMOJI[fave] : '—';

  document.getElementById('statWinPct').textContent   = `${winPct}%`;
  document.getElementById('statTotal').textContent    = total;
  document.getElementById('statFave').textContent     = faveStr;
  document.getElementById('statMaxStreak').textContent = state.maxPlayerStreak;
  document.getElementById('winBar').style.width        = `${winPct}%`;
}

function updateModeBanner() {
  const texts = {
    classic: '∞ ROUNDS — PLAY UNTIL YOU STOP',
    best3:   'BEST OF 3 — FIRST TO 2 WINS',
    best5:   'BEST OF 5 — FIRST TO 3 WINS',
  };
  document.getElementById('modeBannerText').textContent = texts[state.mode];
}

// ─────────────────────────────────────────────────────────────
// ACHIEVEMENTS
// ─────────────────────────────────────────────────────────────
const ACHIEVEMENT_DEFS = [
  {
    id:     'badge-streak5',
    icon:   '🔥',
    title:  'HOT STREAK',
    check:  s => s.playerStreak >= 5,
  },
  {
    id:     'badge-undefeated',
    icon:   '🛡️',
    title:  'UNDEFEATED',
    check:  s => s.roundsWithoutLoss >= 5,
  },
  {
    id:     'badge-champion',
    icon:   '👑',
    title:  'CHAMPION',
    check:  s => s.totalWins >= 10,
  },
  {
    id:     'badge-obsessed',
    icon:   '⚡',
    title:  'OBSESSED',
    check:  s => s.totalRounds >= 20,
  },
  {
    id:     'badge-comeback',
    icon:   '🔄',
    title:  'COMEBACK',
    check:  s => s.wasDown3 && s.playerScore > s.cpuScore,
  },
];

function checkAchievements() {
  ACHIEVEMENT_DEFS.forEach(def => {
    if (!state.achievements[def.id] && def.check(state)) {
      state.achievements[def.id] = true;
      unlockAchievement(def);
    }
  });
}

function unlockAchievement(def) {
  const badge = document.getElementById(def.id);
  if (badge) {
    badge.classList.remove('locked');
    badge.classList.add('unlocked');
  }
  showAchievementToast(def.icon, def.title);
  sfxAchieve();
}

function showAchievementToast(icon, name) {
  const toast = document.getElementById('achievementToast');
  document.getElementById('toastIcon').textContent = icon;
  document.getElementById('toastName').textContent = name;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3500);
}

function restoreAchievements() {
  ACHIEVEMENT_DEFS.forEach(def => {
    if (state.achievements[def.id]) {
      const badge = document.getElementById(def.id);
      if (badge) {
        badge.classList.remove('locked');
        badge.classList.add('unlocked');
      }
    }
  });
}

// ─────────────────────────────────────────────────────────────
// MODAL
// ─────────────────────────────────────────────────────────────
function showModal() {
  const overlay = document.getElementById('modalOverlay');
  const title   = document.getElementById('modalTitle');
  const sub     = document.getElementById('modalSub');
  const badge   = document.getElementById('modalBadge');

  const playerWon = state.playerScore > state.cpuScore;
  const isDraw    = state.playerScore === state.cpuScore;

  if (isDraw) {
    title.textContent = 'DRAW!';
    sub.textContent   = 'The match ended in a tie!';
    badge.textContent = '🤝';
  } else if (playerWon) {
    title.textContent = 'VICTORY!';
    sub.textContent   = 'You conquered the CPU!';
    badge.textContent = '🏆';
    spawnBurst(40);
    sfxWin();
  } else {
    title.textContent = 'DEFEAT!';
    sub.textContent   = 'The CPU outmatched you.';
    badge.textContent = '💀';
    sfxLose();
  }

  document.getElementById('modalPlayerScore').textContent = state.playerScore;
  document.getElementById('modalCpuScore').textContent    = state.cpuScore;

  overlay.classList.add('show');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
}

// ─────────────────────────────────────────────────────────────
// RESET
// ─────────────────────────────────────────────────────────────
function resetGame(keepMode = true) {
  const savedMode = state.mode;
  const savedDiff = state.difficulty;
  const savedAch  = { ...state.achievements };
  const savedTotals = {
    totalRounds: state.totalRounds,
    totalWins:   state.totalWins,
    moveCounts:  { ...state.moveCounts },
    history:     [...state.history],
    maxPlayerStreak: state.maxPlayerStreak,
  };

  state = defaultState();
  if (keepMode) {
    state.mode       = savedMode;
    state.difficulty = savedDiff;
  }
  // Persist achievements & lifetime stats across resets
  state.achievements = savedAch;
  Object.assign(state, savedTotals);

  closeModal();
  updateScoreboard();
  updateModeBanner();
  updateStats();
  setWeaponsDisabled(false);
  renderHistoryFromState();

  // Reset displays
  resetDisplay('playerDisplay');
  resetDisplay('cpuDisplay');
  document.getElementById('resultBadge').className = 'result-badge';
  document.getElementById('resultText').textContent = 'CHOOSE';
  document.querySelectorAll('.weapon-btn').forEach(b => b.classList.remove('selected'));

  saveStorage();
}

function resetDisplay(id) {
  const display = document.getElementById(id);
  display.classList.remove('active');
  const icon = display.querySelector('.choice-icon');
  icon.textContent = '?';
  icon.className   = 'choice-icon idle-icon';
}

function renderHistoryFromState() {
  const list = document.getElementById('historyList');
  list.innerHTML = '';
  if (!state.history.length) {
    list.innerHTML = '<div class="history-empty">No matches yet. Make your move!</div>';
    return;
  }
  state.history.forEach(item => addHistoryItem(item));
}

function fullReset() {
  if (!confirm('Reset ALL data including achievements and history?')) return;
  clearStorage();
  state = defaultState();
  resetGame(false);
  // Lock all badges
  document.querySelectorAll('.badge').forEach(b => {
    b.classList.add('locked');
    b.classList.remove('unlocked');
  });
}

// ─────────────────────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────────────────────
document.querySelectorAll('.weapon-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!btn.disabled) playRound(btn.dataset.choice);
  });
});

document.querySelectorAll('.mode-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    state.mode = tab.dataset.mode;
    resetGame();
    sfxClick();
  });
});

document.querySelectorAll('.diff-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.diff-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    state.difficulty = tab.dataset.diff;
    sfxClick();
  });
});

document.getElementById('resetBtn').addEventListener('click', () => {
  sfxClick();
  resetGame();
});

document.getElementById('clearHistory').addEventListener('click', () => {
  state.history = [];
  renderHistoryFromState();
  saveStorage();
  sfxClick();
});

document.getElementById('toggleStats').addEventListener('click', () => {
  const stats = document.querySelector('.stats-section');
  stats.style.display = stats.style.display === 'none' ? '' : 'none';
  sfxClick();
});

document.getElementById('modalReplay').addEventListener('click', () => {
  sfxClick();
  resetGame();
});

document.getElementById('modalMenu').addEventListener('click', () => {
  sfxClick();
  resetGame();
});

// Long press reset button for full reset
let resetTimer;
document.getElementById('resetBtn').addEventListener('mousedown', () => {
  resetTimer = setTimeout(() => fullReset(), 1500);
});
document.getElementById('resetBtn').addEventListener('mouseup',   () => clearTimeout(resetTimer));
document.getElementById('resetBtn').addEventListener('mouseleave',() => clearTimeout(resetTimer));

// ─────────────────────────────────────────────────────────────
// KEYBOARD SHORTCUTS
// ─────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const btns = document.querySelectorAll('.weapon-btn');
  const map  = { '1': 'rock', '2': 'paper', '3': 'scissors', r: 'rock', p: 'paper', s: 'scissors' };
  const choice = map[e.key.toLowerCase()];
  if (choice && !btns[0].disabled) playRound(choice);
});

// ─────────────────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────────────────
function init() {
  initState();

  // Restore UI from saved state
  document.querySelectorAll('.mode-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.mode === state.mode);
  });
  document.querySelectorAll('.diff-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.diff === state.difficulty);
  });

  updateScoreboard();
  updateModeBanner();
  updateStats();
  restoreAchievements();
  renderHistoryFromState();

  // Animate in sections with stagger
  const sections = document.querySelectorAll('.mode-section, .scoreboard, .arena, .weapons, .achievements-bar, .stats-section, .history-section, .controls');
  sections.forEach((el, i) => {
    el.style.opacity   = '0';
    el.style.transform = 'translateY(20px)';
    setTimeout(() => {
      el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
      el.style.opacity    = '1';
      el.style.transform  = 'translateY(0)';
    }, i * 80 + 100);
  });
}

init();

// ─────────────────────────────────────────────────────────────
// EASTER EGG — Konami Code
// ─────────────────────────────────────────────────────────────
let konami = [];
const KONAMI = [38,38,40,40,37,39,37,39,66,65];
document.addEventListener('keydown', e => {
  konami.push(e.keyCode);
  konami = konami.slice(-10);
  if (konami.join(',') === KONAMI.join(',')) {
    spawnBurst(80);
    showAchievementToast('🎮', 'KONAMI CODE!');
    sfxAchieve();
  }
});
