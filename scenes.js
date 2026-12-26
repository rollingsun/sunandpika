const stage = document.querySelector('main');
const next = document.querySelector('.next');
const sky = document.querySelector('.night');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Stagger each drawing and let its rhythm drift slightly from its neighbors.
const drawings = '.flower, .leaf, .speaker img, .speaker svg, .flock path, .rays, .lehenga, .suit, .love, .shoes, .scooter';
for (const drawing of stage.querySelectorAll(drawings)) {
  drawing.style.setProperty('--pose', (220 + Math.random() * 60) + 'ms');
  drawing.style.setProperty('--offset', (-Math.random() * 1000) + 'ms');
}
stage.querySelector('.flock').style.setProperty('--offset', (-Math.random() * 1000) + 'ms');

for (let i = 0; i < 125; i++) {
  const star = document.createElement('i');
  star.className = 'star';
  star.style.left = Math.random() * 100 + '%';
  star.style.top = Math.random() * 74 + '%';
  star.style.width = 1 + Math.random() * 2 + 'px';
  star.style.animationDelay = -Math.random() * 5 + 's';
  sky.append(star);
}

// Each gesture selects one destination. CSS finishes the motion independently.
let scene = 0;
let lockedUntil = 0;
function goTo(target) {
  if (performance.now() < lockedUntil || target < 0 || target > 2 || target === scene) return;
  scene = target;
  stage.dataset.scene = String(scene);
  showPalette();
  updateNight();
  next.classList.toggle('over-city', scene !== 0);
  next.classList.toggle('return', scene === 2);
  next.setAttribute('aria-label', ['Go to sunset', 'Go to night sky', 'Back to invitation'][scene]);
  lockedUntil = performance.now() + (reduced.matches ? 0 : 1800);
}
next.addEventListener('click', () => goTo((scene + 1) % 3));

// Ignore trailing wheel inertia until there has been a quiet interval.
let lastWheel = -Infinity;
let distance = 0;
let consumed = false;
window.addEventListener('wheel', event => {
  if (event.target.closest(".palette") || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const now = performance.now();
  if (now - lastWheel > 230) {
    distance = 0;
    consumed = false;
  }
  lastWheel = now;
  if (consumed) return;
  distance += event.deltaY * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : innerHeight);
  if (Math.abs(distance) >= 32) {
    consumed = true;
    goTo(scene + Math.sign(distance));
  }
}, { passive: true });

let start;
stage.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
stage.addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const dy = start.clientY - end.clientY;
  if (Math.abs(dy) > Math.max(40, Math.abs(start.clientX - end.clientX))) {
    goTo(scene + Math.sign(dy));
  }
  start = null;
});
window.addEventListener('keydown', event => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target.closest('.palette')) return;
  const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
  if (direction) {
    event.preventDefault();
    goTo(scene + direction);
  }
});

// Draw in CSS pixels. Only run the particle loop while night is visible.
const canvas = document.querySelector('#fireworks');
const ctx = canvas.getContext('2d');
let nightFrame;
let began;
let width, height, unit;
const bursts = [
  [0, .66, .37, .16, '#ffda95'],
  [1.15, .39, .55, .12, '#ffb7b2'],
  [2.3, .84, .53, .105, '#abe1ff'],
  [4.9, .19, .51, .135, '#b6dfff'],
  [5.7, .53, .29, .14, '#ffe6ae'],
  [6.6, .73, .58, .10, '#ffc4c7']
].map(([delay, x, y, radius, color]) => ({
  delay, x, y, radius, color,
  sparks: Array.from({length: 42}, (_, i) => {
    const angle = (i + Math.random() * .65) * Math.PI / 21;
    const speed = .55 + Math.random() * .48;
    return {dx: speed * Math.cos(angle), dy: speed * Math.sin(angle), life: 1.25 + Math.random() * .95};
  })
}));

function resizeNight() {
  width = stage.clientWidth;
  height = stage.clientHeight;
  unit = Math.min(width, height);
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.lineCap = 'round';
}

function streak(x, y, endX, endY, color, alpha, weight) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

function firework(burst, age) {
  const {x, y, radius, color, sparks} = burst;
  const cx = x * width, cy = y * height, r = radius * unit;
  if (age < 0) return;
  if (age < 1) {
    const h = cy + (.94 * height - cy) * (1 - age) ** 1.6;
    const drift = cx + Math.sin(age * 8) * (1 - age) * 9;
    streak(drift, h + 16, drift, h, color, .85, 1.5);
    return;
  }
  const t = age - 1;
  if (t > 2.2) return;
  const distance = 1 - Math.exp(-2.6 * t);
  const tail = Math.max(0, distance - .19 * Math.exp(-t));
  for (const {dx, dy, life} of sparks) {
    if (t >= life) continue;
    const px = cx + dx * r * distance;
    const py = cy + r * (dy * distance + .15 * t * t);
    const alpha = Math.min(1, (life - t) * 1.25);
    streak(cx + dx * r * tail, cy + r * (dy * tail + .15 * Math.max(0, t - .09) ** 2),
           px, py, color, alpha * .75, 1.4);
    streak(px, py, px + .2, py, '#fff4d3', alpha, 2.5);
  }
}

function meteor(t, x, y, direction) {
  if (t < 0 || t > 1) return;
  const dx = direction * (width * .45 + 90);
  const dy = height * .32;
  const px = x * width + dx * t, py = y * height + dy * t;
  const tail = ctx.createLinearGradient(px - dx * .24, py - dy * .24, px, py);
  tail.addColorStop(0, '#cdeaff00');
  tail.addColorStop(1, '#fffbe6');
  const alpha = Math.min(1, t * 6);
  streak(px - dx * .24, py - dy * .24, px, py, tail, alpha, 1.6);
  streak(px, py, px + .2, py, '#fffcdf', alpha, 3.5);
}

function paintNight(now) {
  ctx.clearRect(0, 0, width, height);
  const seconds = (now - began) / 1000;
  if (seconds >= 0) {
    for (const burst of bursts) firework(burst, seconds % 10.5 - burst.delay);
    meteor((seconds % 10.5 - 1.6) / 1.3, .42, .03, -1);
    meteor((seconds % 10.5 - 4.1) / 1.15, .62, .08, 1);
    meteor((seconds % 10.5 - 8.5) / 1.4, .38, .19, -1);
  }
  nightFrame = requestAnimationFrame(paintNight);
}

function updateNight() {
  cancelAnimationFrame(nightFrame);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (scene !== 2 || reduced.matches || document.hidden) return;
  resizeNight();
  began = performance.now() + 800;
  nightFrame = requestAnimationFrame(paintNight);
}
window.addEventListener('resize', () => { if (scene === 2) resizeNight(); });
document.addEventListener('visibilitychange', updateNight);
reduced.addEventListener('change', updateNight);

// Typography is shared. Each sky keeps its own contrast and color preferences.
const palette = document.querySelector('.palette');
const font = palette.querySelector('select');
const colors = [...palette.querySelectorAll('input[type=color]')];
const themes = [
  { name: 'Day', keys: ['ink', 'tint'], defaults: ['#446898', '#ffffff'] },
  { name: 'Sunset', keys: ['sunset-text', 'sunset-sky'], defaults: ['#fff9e9', '#16345d'] },
  { name: 'Night', keys: ['night-text', 'night-sky'], defaults: ['#fff9e9', '#091638'] }
];
function readPreference(key) {
  try { return localStorage.getItem('invite.' + key); } catch { return null; }
}
function setPreference(key, value) {
  const style = document.documentElement.style;
  if (value) style.setProperty('--' + key, value);
  else style.removeProperty('--' + key);
  try {
    if (value) localStorage.setItem('invite.' + key, value);
    else localStorage.removeItem('invite.' + key);
  } catch { /* Keep the live preview when storage is disabled. */ }
}
function showPalette() {
  const theme = themes[scene];
  palette.querySelector('legend').textContent = theme.name;
  colors.forEach((input, i) => {
    input.value = document.documentElement.style.getPropertyValue('--' + theme.keys[i]) || theme.defaults[i];
  });
}
const savedFont = readPreference('script');
if ([...font.options].some(option => option.value === savedFont)) font.value = savedFont;
setPreference('script', font.value);
font.addEventListener('change', () => setPreference('script', font.value));
for (const { keys } of themes) {
  for (const key of keys) {
    const value = readPreference(key);
    if (/^#[0-9a-f]{6}$/i.test(value)) setPreference(key, value);
  }
}
colors.forEach((input, i) => {
  input.addEventListener('input', () => setPreference(themes[scene].keys[i], input.value));
});
palette.querySelector('button').addEventListener('click', () => {
  for (const key of themes[scene].keys) setPreference(key, null);
  showPalette();
});
showPalette();
