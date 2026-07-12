/* =============================================
   TypeFlow — Main Application JavaScript
   ============================================= */

// ===== STATE =====
let currentUser = null;
let practiceSettings = { time: 300, backspace: true, showErrors: true };
let practiceState = {
  text: [], typed: [], timer: null, timeLeft: 0,
  startTime: null, wpmHistory: [], charErrors: {}, active: false
};
let soundEnabled = true;

// ===== AUDIO =====
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
function getAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}
function playClick() {
  if (!soundEnabled) return;
  try {
    const ctx = getAudio(), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.frequency.value = 800; osc.type = 'sine';
    g.gain.setValueAtTime(0.06, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.start(); osc.stop(ctx.currentTime + 0.06);
  } catch(e){}
}
function playError() {
  if (!soundEnabled) return;
  try {
    const ctx = getAudio(), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.frequency.value = 220; osc.type = 'sawtooth';
    g.gain.setValueAtTime(0.07, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.start(); osc.stop(ctx.currentTime + 0.1);
  } catch(e){}
}
function playSuccess() {
  if (!soundEnabled) return;
  try {
    const ctx = getAudio();
    [523,659,784].forEach((f, i) => {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.connect(g); g.connect(ctx.destination);
      osc.frequency.value = f; osc.type = 'sine';
      const t = ctx.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.start(t); osc.stop(t + 0.25);
    });
  } catch(e){}
}

// ===== PARTICLES =====
function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  resize();
  window.addEventListener('resize', resize);
  for (let i = 0; i < 50; i++) {
    particles.push({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      r: Math.random() * 2 + 0.5, vx: (Math.random()-0.5)*0.4,
      vy: (Math.random()-0.5)*0.4, a: Math.random()*0.5+0.1
    });
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
      ctx.fillStyle = isDark ? `rgba(255,122,0,${p.a})` : `rgba(255,122,0,${p.a*0.5})`;
      ctx.fill();
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;
    });
    requestAnimationFrame(draw);
  }
  draw();
}

// ===== PAGE ROUTING =====
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0,0);
  if (id === 'page-dashboard') refreshDashboard();
  if (id === 'page-lessons') refreshLessonsAvatar();
}

function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

// ===== THEME & SOUND =====
function toggleDark() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
  document.getElementById('theme-btn').textContent = isDark ? '🌙' : '☀️';
  saveToStorage('theme', isDark ? 'light' : 'dark');
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  document.querySelectorAll('#sound-btn,#sound-btn2').forEach(b => b.textContent = soundEnabled ? '🔊' : '🔇');
  saveToStorage('sound', soundEnabled);
}

// ===== AUTH =====
function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  const tabs = document.querySelectorAll('.auth-tab');
  tabs[tab === 'login' ? 0 : 1].classList.add('active');
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('signup-form').classList.toggle('hidden', tab !== 'signup');
}

function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pw = document.getElementById('login-password').value;
  const err = document.getElementById('login-error');
  if (!email || !pw) { showError(err, 'Please fill in all fields.'); return; }
  const users = JSON.parse(localStorage.getItem('tf_users') || '[]');
  const user = users.find(u => u.email === email && u.password === btoa(pw));
  if (!user) { showError(err, 'Invalid email or password.'); return; }
  loginUser(user);
}

function handleSignup() {
  const username = document.getElementById('signup-username').value.trim();
  const email = document.getElementById('signup-email').value.trim();
  const pw = document.getElementById('signup-password').value;
  const confirm = document.getElementById('signup-confirm').value;
  const err = document.getElementById('signup-error');
  if (!username || !email || !pw) { showError(err, 'Please fill in all fields.'); return; }
  if (pw.length < 6) { showError(err, 'Password must be at least 6 characters.'); return; }
  if (pw !== confirm) { showError(err, 'Passwords do not match.'); return; }
  if (!email.includes('@')) { showError(err, 'Please enter a valid email.'); return; }
  const users = JSON.parse(localStorage.getItem('tf_users') || '[]');
  if (users.find(u => u.email === email)) { showError(err, 'An account with this email already exists.'); return; }
  const user = { id: Date.now().toString(), username, email, password: btoa(pw), createdAt: Date.now() };
  users.push(user);
  localStorage.setItem('tf_users', JSON.stringify(users));
  loginUser(user);
}

function socialLoginUI(provider) {
  // UI-only demo — creates a guest account
  const user = {
    id: 'social_' + Date.now(),
    username: provider + ' User',
    email: provider.toLowerCase() + '@example.com',
    password: '',
    createdAt: Date.now()
  };
  showToast(`Signed in with ${provider} (demo mode)`);
  loginUser(user);
}

function loginUser(user) {
  currentUser = user;
  saveToStorage('tf_current_user', JSON.stringify(user));
  initUserData(user.id);
  showPage('page-dashboard');
  showToast(`Welcome back, ${user.username}! 👋`);
}

function handleLogout() {
  currentUser = null;
  localStorage.removeItem('tf_current_user');
  showPage('page-landing');
  showToast('Logged out successfully');
  toggleAvatarMenu(true);
}

function showForgot() {
  showToast('Password reset: check your email (demo mode)');
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// ===== USER DATA =====
function getUserKey(suffix) { return `tf_data_${currentUser?.id}_${suffix}`; }

function initUserData(userId) {
  if (!localStorage.getItem(`tf_data_${userId}_sessions`)) {
    localStorage.setItem(`tf_data_${userId}_sessions`, JSON.stringify([]));
    localStorage.setItem(`tf_data_${userId}_streak`, JSON.stringify({ count: 0, lastDate: null }));
    localStorage.setItem(`tf_data_${userId}_achievements`, JSON.stringify([]));
  }
}

function getSessions() { return JSON.parse(localStorage.getItem(getUserKey('sessions')) || '[]'); }
function saveSessions(s) { localStorage.setItem(getUserKey('sessions'), JSON.stringify(s)); }
function getStreak() { return JSON.parse(localStorage.getItem(getUserKey('streak')) || '{"count":0,"lastDate":null}'); }
function saveStreak(s) { localStorage.setItem(getUserKey('streak'), JSON.stringify(s)); }
function getAchievements() { return JSON.parse(localStorage.getItem(getUserKey('achievements')) || '[]'); }
function saveAchievements(a) { localStorage.setItem(getUserKey('achievements'), JSON.stringify(a)); }

function updateStreak() {
  const streak = getStreak();
  const today = new Date().toDateString();
  if (streak.lastDate === today) return streak.count;
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  if (streak.lastDate === yesterday) {
    streak.count++;
  } else {
    streak.count = 1;
  }
  streak.lastDate = today;
  saveStreak(streak);
  return streak.count;
}

// ===== ACHIEVEMENTS =====
const ACHIEVEMENTS_DEF = [
  { id:'first_session', icon:'🌟', name:'First Steps', desc:'Complete your first session', color:'#f1c40f' },
  { id:'wpm_30', icon:'🚀', name:'Speed Beginner', desc:'Reach 30 WPM', color:'#3498db' },
  { id:'wpm_50', icon:'⚡', name:'Quick Fingers', desc:'Reach 50 WPM', color:'#9b59b6' },
  { id:'wpm_70', icon:'🔥', name:'Speed Demon', desc:'Reach 70 WPM', color:'#e74c3c' },
  { id:'acc_95', icon:'🎯', name:'Sharpshooter', desc:'Achieve 95%+ accuracy', color:'#2ecc71' },
  { id:'acc_100', icon:'💎', name:'Perfect Run', desc:'Achieve 100% accuracy', color:'#1abc9c' },
  { id:'streak_3', icon:'🔥', name:'On Fire', desc:'3-day streak', color:'#e67e22' },
  { id:'streak_7', icon:'📅', name:'Week Warrior', desc:'7-day streak', color:'#e91e63' },
  { id:'sessions_5', icon:'🏅', name:'Dedicated', desc:'Complete 5 sessions', color:'#f39c12' },
  { id:'sessions_10', icon:'🏆', name:'Champion', desc:'Complete 10 sessions', color:'#ff7a00' },
];

function checkAchievements(result) {
  const unlocked = getAchievements();
  const sessions = getSessions();
  const newlyUnlocked = [];
  function check(id, condition) {
    if (condition && !unlocked.includes(id)) {
      unlocked.push(id); newlyUnlocked.push(id);
    }
  }
  check('first_session', sessions.length >= 1);
  check('wpm_30', result.wpm >= 30);
  check('wpm_50', result.wpm >= 50);
  check('wpm_70', result.wpm >= 70);
  check('acc_95', result.accuracy >= 95);
  check('acc_100', result.accuracy === 100);
  check('streak_3', getStreak().count >= 3);
  check('streak_7', getStreak().count >= 7);
  check('sessions_5', sessions.length >= 5);
  check('sessions_10', sessions.length >= 10);
  saveAchievements(unlocked);
  if (newlyUnlocked.length) {
    const def = ACHIEVEMENTS_DEF.find(a => a.id === newlyUnlocked[0]);
    if (def) showAchievementPopup(def);
  }
}

function showAchievementPopup(def) {
  const popup = document.getElementById('achievement-popup');
  document.getElementById('ach-icon').textContent = def.icon;
  document.getElementById('ach-name').textContent = def.name;
  popup.classList.remove('hidden');
  playSuccess();
  setTimeout(() => popup.classList.add('hidden'), 4000);
}

// ===== DASHBOARD =====
function refreshDashboard() {
  if (!currentUser) return;

  // Update avatar
  const initial = (currentUser.username || 'U')[0].toUpperCase();
  document.getElementById('user-avatar').textContent = initial;
  document.getElementById('lessons-avatar').textContent = initial;

  // Dropdown user name
  document.getElementById('dropdown-username').textContent = currentUser.username || 'Account';

  // Greeting
  const h = new Date().getHours();
  const greet = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  document.getElementById('time-greeting').textContent = greet;
  document.getElementById('welcome-name').textContent = currentUser.username || 'Typist';

  const sessions = getSessions();
  const streak = getStreak();

  // Stats
  if (sessions.length) {
    const lastSession = sessions[sessions.length - 1];
    const bestWpm = Math.max(...sessions.map(s => s.wpm));
    const avgWpm = Math.round(sessions.reduce((a,s) => a+s.wpm, 0) / sessions.length);
    const avgAcc = Math.round(sessions.reduce((a,s) => a+s.accuracy, 0) / sessions.length);
    const totalTime = sessions.reduce((a,s) => a+s.timeUsed, 0);

    document.getElementById('stat-wpm').textContent = lastSession.wpm;
    document.getElementById('stat-wpm-sub').textContent = `Last session`;
    document.getElementById('wpm-bar').style.width = Math.min(lastSession.wpm / 100 * 100, 100) + '%';

    document.getElementById('stat-acc').textContent = lastSession.accuracy + '%';
    document.getElementById('stat-acc-sub').textContent = `Last session`;
    document.getElementById('acc-bar').style.width = lastSession.accuracy + '%';

    document.getElementById('stat-best').textContent = bestWpm;
    document.getElementById('stat-sessions').textContent = sessions.length;
    document.getElementById('stat-time').textContent = formatTime(totalTime);
  }

  document.getElementById('stat-streak').textContent = streak.count;
  document.getElementById('streak-sub').textContent = streak.count === 1 ? 'day' : 'days';

  // Recent sessions
  const recentEl = document.getElementById('recent-sessions');
  if (sessions.length) {
    recentEl.innerHTML = '';
    [...sessions].reverse().slice(0, 5).forEach(s => {
      const item = document.createElement('div');
      item.className = 'session-item';
      item.innerHTML = `
        <span class="session-wpm">${s.wpm} WPM</span>
        <span class="session-details">${s.accuracy}% accuracy · ${s.correctChars} correct</span>
        <span class="session-details">${new Date(s.date).toLocaleDateString()}</span>
        <span class="session-grade">${s.grade}</span>
      `;
      recentEl.appendChild(item);
    });
  }

  // Achievements
  renderAchievements();

  // Chart
  renderProgressChart(sessions);

  // Apply saved theme
  const savedTheme = loadFromStorage('theme');
  if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
}

function refreshLessonsAvatar() {
  if (currentUser) {
    document.getElementById('lessons-avatar').textContent = (currentUser.username || 'U')[0].toUpperCase();
  }
}

function renderAchievements() {
  const unlocked = getAchievements();
  const grid = document.getElementById('achievements-grid');
  grid.innerHTML = '';
  ACHIEVEMENTS_DEF.forEach(a => {
    const isUnlocked = unlocked.includes(a.id);
    const badge = document.createElement('div');
    badge.className = 'ach-badge' + (isUnlocked ? '' : ' locked');
    badge.style.borderColor = isUnlocked ? a.color : 'var(--border)';
    badge.style.background = isUnlocked ? a.color + '18' : '';
    badge.title = a.desc;
    badge.innerHTML = `<span class="ach-badge-icon">${a.icon}</span><span class="ach-badge-name">${a.name}</span>`;
    grid.appendChild(badge);
  });
}

function renderProgressChart(sessions) {
  const canvas = document.getElementById('progressChart');
  const emptyEl = document.getElementById('chart-empty');
  if (!sessions.length) { emptyEl.classList.remove('hidden'); return; }
  emptyEl.classList.add('hidden');

  const ctx = canvas.getContext('2d');
  const data = sessions.slice(-10).map(s => s.wpm);
  const labels = sessions.slice(-10).map((_, i) => `#${i+1}`);

  canvas.width = canvas.offsetWidth || 400;
  canvas.height = 160;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const maxV = Math.max(...data, 10);
  const padding = { top:20, right:20, bottom:30, left:40 };
  const w = canvas.width - padding.left - padding.right;
  const h = canvas.height - padding.top - padding.bottom;

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const textColor = isDark ? '#a0a8c0' : '#8a93a8';

  // Grid lines
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
  ctx.lineWidth = 1;
  [0.25,0.5,0.75,1].forEach(r => {
    const y = padding.top + h * (1 - r);
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(padding.left+w, y); ctx.stroke();
    ctx.fillStyle = textColor; ctx.font = '10px Inter'; ctx.textAlign = 'right';
    ctx.fillText(Math.round(maxV*r), padding.left - 6, y + 4);
  });

  if (data.length < 2) { return; }

  // Line
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#ff7a00'); grad.addColorStop(1, '#ffbb44');
  ctx.strokeStyle = grad; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = padding.left + (i / (data.length-1)) * w;
    const y = padding.top + h * (1 - v/maxV);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Fill
  const areaGrad = ctx.createLinearGradient(0, padding.top, 0, padding.top+h);
  areaGrad.addColorStop(0, 'rgba(255,122,0,0.2)'); areaGrad.addColorStop(1, 'rgba(255,122,0,0)');
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = padding.left + (i / (data.length-1)) * w;
    const y = padding.top + h * (1 - v/maxV);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.lineTo(padding.left + w, padding.top + h);
  ctx.lineTo(padding.left, padding.top + h);
  ctx.closePath(); ctx.fillStyle = areaGrad; ctx.fill();

  // Dots
  data.forEach((v, i) => {
    const x = padding.left + (i / (data.length-1)) * w;
    const y = padding.top + h * (1 - v/maxV);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI*2);
    ctx.fillStyle = '#ff7a00'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI*2); ctx.fill();
  });

  // X labels
  ctx.fillStyle = textColor; ctx.font = '10px Inter'; ctx.textAlign = 'center';
  labels.forEach((l, i) => {
    const x = padding.left + (i / (labels.length-1)) * w;
    ctx.fillText(l, x, canvas.height - 6);
  });
}

// ===== LESSON FLOW =====
function openLessonSettings(lessonNum) {
  document.getElementById('modal-settings').classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function startPractice() {
  const time = parseInt(document.getElementById('practice-time').value);
  const backspace = document.getElementById('allow-backspace').checked;
  const showErrors = document.getElementById('show-errors').checked;
  practiceSettings = { time, backspace, showErrors };
  closeModal('modal-settings');
  initPractice();
  showPage('page-practice');
}

// ===== PRACTICE TEXT GENERATION =====
const LESSON1_WORDS = [
  'asdf','fdsa','jkl;',';lkj','asd','dsa','jkl','lkj',
  'ask','sad','all','fall','dad','lad','add','flask',
  'las','lass','dada','fads','alfs','dalf','djinn','jabs',
  'flak','slaf','disk','alas','shall','falls','asks','lads',
  'alfa','adjs','djinn','falls','dads','flak','lash','sash',
  'jabs','jall','fads','flag','gals','afar','dial','lids',
  'lass','alls','dads','jabs','flags','asks','disk','lash',
  'flask','slab','flash','slash','class','glass','all','fads',
  'adds','lass','disk','alls','flags','dash','lads','jabs',
  'sdk','fjs','djf','alk','sdf','jkl','asd','fkl',
  'ask','lads','fall','dads','flask','all','sad','fads',
  'lass','disk','flash','slab','glass','slash','class','dash'
];

function generatePracticeText(numWords = 60) {
  const words = [];
  for (let i = 0; i < numWords; i++) {
    words.push(LESSON1_WORDS[Math.floor(Math.random() * LESSON1_WORDS.length)]);
  }
  return words.join(' ');
}

// ===== KEYBOARD LAYOUT =====
const KB_LAYOUT = [
  ['q','w','e','r','t','y','u','i','o','p'],
  ['a','s','d','f','g','h','j','k','l',';'],
  ['z','x','c','v','b','n','m'],
  [' ']
];
const HOME_KEYS = new Set(['a','s','d','f','j','k','l',';']);
const LESSON1_KEYS = new Set(['a','s','d','f','j','k','l',';']);

function buildKeyboard() {
  const container = document.getElementById('keyboard-visual');
  container.innerHTML = '';
  KB_LAYOUT.forEach(row => {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';
    row.forEach(k => {
      const keyEl = document.createElement('div');
      keyEl.className = 'kb-key' + (HOME_KEYS.has(k) ? ' home' : '') + (k === ' ' ? ' space-bar' : '');
      keyEl.textContent = k === ' ' ? 'SPACE' : k.toUpperCase();
      keyEl.id = 'kb-' + (k === ' ' ? 'space' : k);
      if (!LESSON1_KEYS.has(k) && k !== ' ') keyEl.style.opacity = '0.4';
      rowEl.appendChild(keyEl);
    });
    container.appendChild(rowEl);
  });
}

function highlightKey(char) {
  const id = 'kb-' + (char === ' ' ? 'space' : char.toLowerCase());
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('pressed');
  setTimeout(() => el.classList.remove('pressed'), 150);
}

// ===== PRACTICE INIT =====
function initPractice() {
  const text = generatePracticeText();
  practiceState = {
    text: text.split(''),
    typed: [],
    timer: null,
    timeLeft: practiceSettings.time,
    startTime: null,
    wpmHistory: [],
    charErrors: {},
    active: false
  };

  renderTypingText();
  buildKeyboard();
  updateTimerDisplay();
  updateLiveStats();
  document.getElementById('practice-progress').style.width = '0%';

  const input = document.getElementById('typing-input');
  input.value = '';
  input.focus();
  input.addEventListener('keydown', onKeyDown);
  input.addEventListener('input', onInput);

  // Click anywhere to focus
  document.getElementById('typing-text-container')?.addEventListener('click', () => input.focus());
}

function renderTypingText() {
  const container = document.getElementById('typing-text');
  container.innerHTML = '';
  practiceState.text.forEach((char, i) => {
    const span = document.createElement('span');
    span.className = 'char';
    span.textContent = char === ' ' ? '\u00a0' : char;
    span.id = 'char-' + i;
    if (i === 0) span.classList.add('current');
    else span.classList.add('untyped');
    container.appendChild(span);
  });
}

function updateTypingDisplay() {
  const typed = practiceState.typed;
  const text = practiceState.text;
  practiceState.text.forEach((char, i) => {
    const span = document.getElementById('char-' + i);
    if (!span) return;
    span.className = 'char';
    if (i < typed.length) {
      if (practiceSettings.showErrors) {
        span.classList.add(typed[i] === char ? 'correct' : 'wrong');
      } else {
        span.classList.add(typed[i] === char ? 'correct' : 'correct');
      }
    } else if (i === typed.length) {
      span.classList.add('current');
      span.scrollIntoView({ block: 'nearest' });
    } else {
      span.classList.add('untyped');
    }
  });

  // Progress bar
  const pct = (typed.length / text.length) * 100;
  document.getElementById('practice-progress').style.width = pct + '%';
}

function onKeyDown(e) {
  if (e.key === 'Backspace' && !practiceSettings.backspace) {
    e.preventDefault(); return;
  }
  if (e.key === 'Backspace') return; // let input handle it

  if (!practiceState.active && e.key.length === 1) {
    practiceState.active = true;
    practiceState.startTime = Date.now();
    startTimer();
  }
}

function onInput(e) {
  const input = document.getElementById('typing-input');
  const val = input.value;
  const text = practiceState.text;

  if (!practiceState.active && val.length > 0) {
    practiceState.active = true;
    practiceState.startTime = Date.now();
    startTimer();
  }

  // Track typed chars
  const newTyped = val.split('');
  // Track errors per char
  newTyped.forEach((ch, i) => {
    if (i < text.length && ch !== text[i]) {
      const key = text[i];
      practiceState.charErrors[key] = (practiceState.charErrors[key] || 0) + 1;
    }
  });

  practiceState.typed = newTyped;

  // Sound feedback
  if (val.length > practiceState.typed.length - 1 || val.length === 0) {
    const lastIdx = val.length - 1;
    if (lastIdx >= 0 && lastIdx < text.length) {
      val[lastIdx] === text[lastIdx] ? playClick() : playError();
    }
  }

  // Highlight key
  if (val.length > 0) {
    highlightKey(val[val.length - 1]);
  }

  updateTypingDisplay();
  updateLiveStats();

  // Auto-submit if text complete
  if (newTyped.length >= text.length) {
    setTimeout(submitPractice, 300);
  }

  // Limit input length
  if (val.length >= text.length) {
    input.value = val.substring(0, text.length);
    practiceState.typed = input.value.split('');
  }
}

// ===== TIMER =====
function startTimer() {
  practiceState.timer = setInterval(() => {
    practiceState.timeLeft--;
    updateTimerDisplay();
    // Track WPM history every 5 seconds
    if (practiceState.timeLeft % 5 === 0) {
      practiceState.wpmHistory.push(calcWPM());
    }
    if (practiceState.timeLeft <= 0) {
      clearInterval(practiceState.timer);
      submitPractice();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const m = Math.floor(practiceState.timeLeft / 60);
  const s = practiceState.timeLeft % 60;
  document.getElementById('timer-text').textContent = `${m}:${s.toString().padStart(2,'0')}`;
}

function calcWPM() {
  if (!practiceState.startTime) return 0;
  const elapsed = (Date.now() - practiceState.startTime) / 60000;
  if (elapsed < 0.01) return 0;
  const correct = practiceState.typed.filter((c, i) => c === practiceState.text[i]).length;
  return Math.round(correct / 5 / elapsed);
}

function calcRawWPM() {
  if (!practiceState.startTime) return 0;
  const elapsed = (Date.now() - practiceState.startTime) / 60000;
  if (elapsed < 0.01) return 0;
  return Math.round(practiceState.typed.length / 5 / elapsed);
}

function calcAccuracy() {
  const typed = practiceState.typed;
  if (!typed.length) return 100;
  const correct = typed.filter((c, i) => c === practiceState.text[i]).length;
  return Math.round((correct / typed.length) * 100);
}

function updateLiveStats() {
  document.getElementById('live-wpm').textContent = calcWPM();
  document.getElementById('live-acc').textContent = calcAccuracy() + '%';
  const errors = practiceState.typed.filter((c,i) => c !== practiceState.text[i]).length;
  document.getElementById('live-errors').textContent = errors;
}

function restartPractice() {
  clearInterval(practiceState.timer);
  document.getElementById('typing-input').removeEventListener('keydown', onKeyDown);
  document.getElementById('typing-input').removeEventListener('input', onInput);
  initPractice();
}

// ===== SUBMIT =====
function submitPractice() {
  clearInterval(practiceState.timer);
  if (!currentUser) { showPage('page-auth'); return; }

  const wpm = calcWPM();
  const rawWpm = calcRawWPM();
  const accuracy = calcAccuracy();
  const typed = practiceState.typed;
  const text = practiceState.text;
  const correct = typed.filter((c,i) => c === text[i]).length;
  const incorrect = typed.length - correct;
  const timeUsed = practiceSettings.time - practiceState.timeLeft;
  const completionPct = Math.round((typed.length / text.length) * 100);
  const sessions = getSessions();
  const bestWpm = sessions.length ? Math.max(...sessions.map(s => s.wpm), wpm) : wpm;
  const allWpms = [...sessions.map(s => s.wpm), wpm];
  const avgWpm = Math.round(allWpms.reduce((a,b) => a+b, 0) / allWpms.length);
  const score = Math.round((wpm * 0.6) + (accuracy * 0.4));
  const grade = calcGrade(wpm, accuracy);

  const result = {
    wpm, rawWpm, accuracy, correct, incorrect,
    total: typed.length, timeUsed, completionPct,
    bestWpm, avgWpm, score, grade,
    charErrors: { ...practiceState.charErrors },
    wpmHistory: [...practiceState.wpmHistory, wpm],
    date: Date.now()
  };

  // Save session
  sessions.push({ wpm, rawWpm, accuracy, correctChars: correct, incorrectChars: incorrect, total: typed.length, timeUsed, grade, score, date: Date.now() });
  saveSessions(sessions);

  // Update streak
  updateStreak();

  // Check achievements
  checkAchievements(result);

  // Show results
  showResults(result);
}

function calcGrade(wpm, accuracy) {
  if (wpm >= 60 && accuracy >= 95) return 'A+';
  if (wpm >= 50 && accuracy >= 90) return 'A';
  if (wpm >= 40 && accuracy >= 85) return 'B+';
  if (wpm >= 30 && accuracy >= 80) return 'B';
  if (wpm >= 20 && accuracy >= 70) return 'C';
  return 'D';
}

// ===== RESULTS =====
function showResults(result) {
  showPage('page-results');

  const gradeEl = document.getElementById('result-grade');
  gradeEl.textContent = result.grade;

  // Title based on grade
  const titles = { 'A+':'Outstanding! 🎉', 'A':'Excellent! 🚀', 'B+':'Great Work! ⚡', 'B':'Good Job! 👍', 'C':'Keep Practicing! 💪', 'D':'Room to Grow! 🌱' };
  document.getElementById('result-title').textContent = titles[result.grade] || 'Session Complete!';
  document.getElementById('result-subtitle').textContent = `${result.wpm} WPM · ${result.accuracy}% accuracy`;

  document.getElementById('res-wpm').textContent = result.wpm;
  document.getElementById('res-acc').textContent = result.accuracy + '%';
  document.getElementById('res-raw').textContent = result.rawWpm;
  document.getElementById('res-correct').textContent = result.correct;
  document.getElementById('res-incorrect').textContent = result.incorrect;
  document.getElementById('res-total').textContent = result.total;
  document.getElementById('res-time').textContent = formatTime(result.timeUsed);
  document.getElementById('res-best').textContent = result.bestWpm;
  document.getElementById('res-avg').textContent = result.avgWpm;
  document.getElementById('res-score').textContent = result.score;

  renderWpmChart(result.wpmHistory);
  renderWeakKeys(result.charErrors);
  renderHeatmap(result.charErrors);
  renderTips(result);
  playSuccess();
}

function renderWpmChart(history) {
  const canvas = document.getElementById('wpmChart');
  if (!canvas || history.length < 2) return;
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.offsetWidth || 300;
  canvas.height = 160;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const maxV = Math.max(...history, 10);
  const pad = { t:20, r:20, b:30, l:40 };
  const w = canvas.width - pad.l - pad.r;
  const h = canvas.height - pad.t - pad.b;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const textColor = isDark ? '#a0a8c0' : '#8a93a8';

  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
  [0.25,0.5,0.75,1].forEach(r => {
    const y = pad.t + h*(1-r);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l+w, y); ctx.stroke();
    ctx.fillStyle = textColor; ctx.font='10px Inter'; ctx.textAlign='right';
    ctx.fillText(Math.round(maxV*r), pad.l-6, y+4);
  });

  const grad = ctx.createLinearGradient(0,0,w,0);
  grad.addColorStop(0,'#ff7a00'); grad.addColorStop(1,'#ffbb44');
  ctx.strokeStyle = grad; ctx.lineWidth = 2.5; ctx.lineJoin='round';
  ctx.beginPath();
  history.forEach((v,i) => {
    const x = pad.l + (i/(history.length-1))*w;
    const y = pad.t + h*(1-v/maxV);
    i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
  });
  ctx.stroke();

  history.forEach((v,i) => {
    const x = pad.l + (i/(history.length-1))*w;
    const y = pad.t + h*(1-v/maxV);
    ctx.beginPath(); ctx.arc(x,y,4,0,Math.PI*2);
    ctx.fillStyle='#ff7a00'; ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,2,0,Math.PI*2); ctx.fill();
  });
}

function renderWeakKeys(charErrors) {
  const container = document.getElementById('weak-keys');
  container.innerHTML = '';
  const sorted = Object.entries(charErrors).sort((a,b) => b[1]-a[1]);
  if (!sorted.length) {
    container.innerHTML = '<p style="color:var(--text3);font-size:14px">No errors! Perfect accuracy.</p>';
    return;
  }
  sorted.slice(0, 8).forEach(([char, count]) => {
    const level = count >= 5 ? 'high' : count >= 2 ? 'mid' : 'low';
    const el = document.createElement('div');
    el.className = `weak-key ${level}`;
    el.innerHTML = `<span class="weak-key-char">${char === ' ' ? '⎵' : char}</span><span class="weak-key-err">${count} err</span>`;
    container.appendChild(el);
  });
}

function renderHeatmap(charErrors) {
  const container = document.getElementById('heatmap-container');
  container.innerHTML = '';
  const maxErr = Math.max(...Object.values(charErrors), 1);
  KB_LAYOUT.forEach(row => {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';
    row.forEach(k => {
      const keyEl = document.createElement('div');
      keyEl.className = 'hm-key';
      keyEl.textContent = k === ' ' ? '⎵' : k.toUpperCase();
      const errs = charErrors[k] || 0;
      const intensity = errs / maxErr;
      if (intensity > 0) {
        const r = Math.round(255 * intensity);
        const g = Math.round(122 * (1-intensity));
        keyEl.style.background = `rgba(${r},${g},0,${intensity * 0.8 + 0.2})`;
        keyEl.style.color = intensity > 0.5 ? '#fff' : 'var(--text)';
      }
      if (k === ' ') keyEl.style.minWidth = '80px';
      rowEl.appendChild(keyEl);
    });
    container.appendChild(rowEl);
  });
}

function renderTips(result) {
  const container = document.getElementById('improvement-tips');
  const tips = [];
  if (result.wpm < 30) tips.push({ emoji:'🐢', text:'Focus on accuracy first. Speed follows naturally once your fingers know where to go.' });
  if (result.accuracy < 80) tips.push({ emoji:'🎯', text:'Slow down! Accurate slow typing builds better muscle memory than fast inaccurate typing.' });
  if (result.wpm >= 40 && result.accuracy >= 90) tips.push({ emoji:'🚀', text:"You're building momentum! Try increasing difficulty by reducing practice time." });
  const topError = Object.entries(result.charErrors || {}).sort((a,b)=>b[1]-a[1])[0];
  if (topError) tips.push({ emoji:'🔑', text:`Your most-missed key is "${topError[0] === ' ' ? 'SPACE' : topError[0].toUpperCase()}". Practice words that use it repeatedly.` });
  tips.push({ emoji:'⏰', text:'Daily practice of even 5 minutes beats a weekly 2-hour session. Consistency is the key.' });
  if (result.wpm > result.avgWpm) tips.push({ emoji:'📈', text:`Nice — your WPM (${result.wpm}) is above your average (${result.avgWpm}). Keep this pace!` });
  container.innerHTML = '';
  tips.slice(0,4).forEach(t => {
    const el = document.createElement('div');
    el.className = 'tip-row';
    el.innerHTML = `<span class="tip-emoji">${t.emoji}</span><span>${t.text}</span>`;
    container.appendChild(el);
  });
}

function retryLesson() {
  startPractice();
}

// ===== UTILITIES =====
function formatTime(secs) {
  if (secs < 60) return secs + 's';
  const m = Math.floor(secs / 60), s = secs % 60;
  return m + 'm ' + (s ? s + 's' : '');
}

function showToast(msg, duration = 3000) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), duration);
}

function saveToStorage(key, val) { localStorage.setItem('tf_' + key, val); }
function loadFromStorage(key) { return localStorage.getItem('tf_' + key); }

function toggleAvatarMenu(forceClose = false) {
  const menu = document.getElementById('avatar-dropdown');
  if (forceClose || !menu.classList.contains('hidden')) {
    menu.classList.add('hidden');
  } else {
    menu.classList.remove('hidden');
    document.addEventListener('click', function close(e) {
      if (!e.target.closest('.avatar-menu')) {
        menu.classList.add('hidden');
        document.removeEventListener('click', close);
      }
    }, { once: true });
  }
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  initParticles();

  // Restore theme
  const savedTheme = loadFromStorage('theme');
  if (savedTheme) {
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.getElementById('theme-btn').textContent = savedTheme === 'dark' ? '☀️' : '🌙';
  }

  // Restore sound
  const savedSound = loadFromStorage('sound');
  if (savedSound === 'false') {
    soundEnabled = false;
    document.querySelectorAll('#sound-btn,#sound-btn2').forEach(b => b.textContent = '🔇');
  }

  // Check saved login
  const savedUser = loadFromStorage('tf_current_user');
  if (savedUser) {
    try {
      currentUser = JSON.parse(savedUser);
      initUserData(currentUser.id);
      showPage('page-dashboard');
    } catch(e) {
      showPage('page-landing');
    }
  } else {
    showPage('page-landing');
  }

  // Animate demo keyboard
  const demoKeys = document.querySelectorAll('.mini-key.active-key');
  let ki = 0;
  setInterval(() => {
    demoKeys.forEach(k => k.classList.remove('active-key'));
    if (demoKeys[ki % demoKeys.length]) {
      demoKeys[ki % demoKeys.length].classList.add('active-key');
    }
    ki++;
  }, 800);

  // Fix typing area click
  document.addEventListener('click', (e) => {
    const area = document.getElementById('typing-text');
    if (area && (e.target === area || area.contains(e.target))) {
      document.getElementById('typing-input')?.focus();
    }
  });

  // Greeting update
  setInterval(() => {
    const h = new Date().getHours();
    const greet = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    const el = document.getElementById('time-greeting');
    if (el) el.textContent = greet;
  }, 60000);

  // re-render chart on tab visibility
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && currentUser) refreshDashboard();
  });
});
