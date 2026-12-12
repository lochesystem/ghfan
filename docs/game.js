'use strict';
const byId = id => document.getElementById(id);
const track = byId('track');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const songs = {
  crack: { title: 'The Crack in the Dark', length: '03:21', src: 'the-crack-in-the-dark.mp3', charts },
  cage: { title: 'The Cage', length: '03:25', src: 'the-cage.mp3', charts: cageCharts },
};
let songId = 'crack';
const orientation = window.matchMedia('(orientation: landscape) and (max-height: 550px)');

function selectSong() {
  const next = byId('song').value;
  const song = songs[next];
  const source = byId('mix').value === 'guitar' ? song.src.replace('.mp3', '-guitar.mp3') : song.src;
  if (track.getAttribute('src') !== source) track.src = source;
  songId = next;
  byId('song-title').textContent = song.title;
  byId('song-meta').textContent = 'SINGLEPLAYER • ' + song.length;
}
byId('song').addEventListener('change', selectSong);
const fullscreenButton = byId('fullscreen');
const fullscreenStatus = byId('fullscreen-status');
let fullscreenMessageTimer;

document.addEventListener('fullscreenchange', () => {
  const fullscreen = Boolean(document.fullscreenElement);
  fullscreenButton.textContent = fullscreen ? 'Sair da tela cheia' : 'Tela cheia';
  fullscreenButton.setAttribute('aria-pressed', String(fullscreen));
});
fullscreenButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else throw new Error('Fullscreen unavailable');
  } catch {
    fullscreenStatus.textContent = 'Este navegador não conseguiu abrir a tela cheia.';
    fullscreenStatus.hidden = false;
    clearTimeout(fullscreenMessageTimer);
    fullscreenMessageTimer = setTimeout(() => { fullscreenStatus.hidden = true; }, 3500);
  }
});

const colors = ['#64f5a7', '#fb6189', '#ffd750', '#60b9ff', '#ce8dff'];
const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'];
const defaultButtons = [6, 4, 5, 7, 0];
const padLabels = ['A','B','X','Y','LB','RB','LT','RT','Sel','Start','L3','R3','↑','↓','←','→'];
const windows = { easy: .17, normal: .135, hard: .105 };
const portraitTravel = 1.8;
const laneButtons = keys.map((key, lane) => {
  const button = document.createElement('button');
  button.textContent = key.at(-1);
  button.setAttribute('aria-label', `Faixa ${lane + 1}, tecla ${key.at(-1)}`);
  button.style.setProperty('--lane', colors[lane]);
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    hit(lane);
  });
  button.addEventListener('click', event => {
    if (event.detail === 0) hit(lane);
  });
  byId('pads').append(button);
  return button;
});
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem('ghfan-' + key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem('ghfan-' + key, JSON.stringify(value)); }
  catch { /* The current session still works without storage. */ }
}

byId('mix').value = load('mix', 'guitar') === 'original' ? 'original' : 'guitar';
byId('mix').addEventListener('change', () => {
  save('mix', byId('mix').value);
  selectSong();
});
selectSong();

let buttons = load('buttons', defaultButtons);
if (Array.isArray(buttons) && buttons.join(',') === '4,6,5,7,0') {
  buttons = defaultButtons;
  save('buttons', buttons);
}
let offset = load('offset', 0);
let state = 'menu';
let notes = [];
let cursor = 0;
let score = 0, combo = 0, bestCombo = 0, hits = 0;
let difficulty = 'normal';
let feedbackUntil = 0;
let remap = null;
let previousPad = [];
let activeGamepad = null;
const flashes = Array(5).fill(0);
const holdUntil = Array(5).fill(0);
const time = () => track.currentTime - offset / 1000;
const multiplier = () => Math.min(4, 1 + Math.floor(combo / 10));

function show(next, focus = true) {
  state = next;
  byId('overlay').hidden = next === 'playing';
  byId('hud').hidden = next !== 'playing' && next !== 'paused';
  byId('pause').hidden = next !== 'playing';
  for (const name of ['menu', 'options', 'paused', 'results']) byId(name).hidden = name !== next;
  if (next === 'playing') document.activeElement?.blur();
  if (focus && next !== 'playing') byId(next).querySelector('button')?.focus({ preventScroll: true });
}
function updateHud() {
  byId('score').textContent = score.toLocaleString('pt-BR');
  byId('combo').textContent = combo;
  byId('mult').textContent = multiplier() + '×';
}
function feedback(label) {
  byId('feedback').textContent = label;
  feedbackUntil = performance.now() + 340;
}
function hit(lane) {
  if (state !== 'playing') return;
  flashes[lane] = performance.now() + 180;
  holdUntil[lane] = performance.now() + 290;
  const now = time();
  const limit = windows[difficulty];
  expire(now);
  let closest = null;
  let delta = limit;
  for (let index = cursor; index < notes.length; index++) {
    const note = notes[index];
    if (note.at > now + limit) break;
    const distance = Math.abs(note.at - now);
    if (!note.done && note.lane === lane && distance <= delta) {
      closest = note;
      delta = distance;
    }
  }
  if (closest) {
    closest.done = true;
    combo++;
    hits++;
    bestCombo = Math.max(bestCombo, combo);
    score += (delta <= .045 ? 100 : 70) * multiplier();
    feedback(delta <= .045 ? 'PERFEITO' : 'ACERTOU');
  } else {
    combo = 0;
    feedback('ERROU');
  }
  updateHud();
}
function expire(now) {
  while (cursor < notes.length && (notes[cursor].done || notes[cursor].at < now - windows[difficulty])) {
    const note = notes[cursor++];
    if (!note.done && combo) {
      combo = 0;
      updateHud();
    }
  }
}
async function start() {
  if (state !== 'menu' && state !== 'results') return;
  const origin = state;
  difficulty = byId('difficulty').value;
  selectSong();
  const previousByLane = Array(5).fill(null);
  notes = songs[songId].charts[difficulty].map(([at, lane]) => {
    const previous = previousByLane[lane];
    const gap = previous ? at - previous.at : Infinity;
    if (previous) previous.neighborGap = Math.min(previous.neighborGap, gap);
    const note = { at, lane, done: false, neighborGap: gap };
    previousByLane[lane] = note;
    return note;
  });
  cursor = score = combo = bestCombo = hits = 0;
  flashes.fill(0);
  holdUntil.fill(0);
  track.currentTime = 0;
  byId('status').textContent = 'Toque ou aperte a faixa quando a nota chegar à linha.';
  updateHud();
  show('playing');
  try { await track.play(); }
  catch {
    if (state !== 'playing') return;
    show('menu');
    byId('status').textContent = origin === 'results' ? 'Não foi possível reiniciar o áudio. Tente de novo.' : 'Não foi possível tocar o áudio. Verifique a conexão e tente novamente.';
  }
}
function pause() {
  if (state !== 'playing') return;
  track.pause();
  show('paused');
}
async function resume() {
  if (state !== 'paused') return;
  show('playing');
  try { await track.play(); }
  catch { if (state === 'playing') show('paused'); }
}
function home() {
  track.pause();
  track.currentTime = 0;
  byId('progress').value = 0;
  show('menu');
}
track.addEventListener('ended', () => {
  if (state !== 'playing') return;
  const accuracy = Math.round(hits / notes.length * 100);
  const recordKey = songId === 'crack' ? 'best-' + difficulty : 'best-' + songId + '-' + difficulty;
  const best = Math.max(score, load(recordKey, 0));
  save(recordKey, best);
  byId('resultScore').textContent = score.toLocaleString('pt-BR') + ' pts';
  byId('resultStats').textContent = `${hits}/${notes.length} notas (${accuracy}%) · Maior combo: ${bestCombo} · Recorde: ${best.toLocaleString('pt-BR')}`;
  show('results');
});
track.addEventListener('error', () => {
  if (state === 'playing') show('menu');
  byId('status').textContent = 'O arquivo de áudio não carregou. Recarregue a página para tentar novamente.';
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
byId('start').onclick = byId('retry').onclick = start;
byId('pause').onclick = pause;
byId('resume').onclick = resume;
document.querySelectorAll('.home').forEach(button => { button.onclick = home; });
byId('settings').onclick = () => show('options');
byId('close').onclick = () => { remap = null; updateBinding(); show('menu'); };
byId('bind').onclick = () => {
  remap = [];
  byId('binding').textContent = 'Aperte no controle o botão para a faixa 1.';
};
byId('reset').onclick = () => {
  remap = null;
  buttons = defaultButtons;
  save('buttons', buttons);
  updateBinding();
};
function updateBinding() {
  const labels = {0:'A / ×', 1:'B / ○', 2:'X / □', 3:'Y / △', 4:'LB', 5:'RB', 6:'LT', 7:'RT', 8:'Select', 9:'Start'};
  byId('binding').textContent = buttons.map(button => labels[button] ?? `Botão ${button + 1}`).join(' · ');
}
byId('offset').value = offset;
byId('offsetText').value = offset + ' ms';
byId('offset').oninput = event => {
  offset = Number(event.target.value);
  byId('offsetText').value = offset + ' ms';
  save('offset', offset);
};
updateBinding();
document.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape') {
    if (state === 'playing') pause();
    else if (state === 'paused') resume();
    else if (state === 'options') byId('close').click();
    return;
  }
  const lane = keys.indexOf(event.code);
  if (lane >= 0 && state === 'playing') {
    event.preventDefault();
    hit(lane);
  }
});
function gamepadInput() {
  const pads = navigator.getGamepads?.() ?? [];
  const pad = [...pads].find(item => item?.id && item.index === activeGamepad) ??
    [...pads].find(item => item?.id && item.buttons.some(button => button.pressed));
  if (!pad) {
    if (activeGamepad !== null) byId('device').textContent = 'Teclado / toque';
    previousPad = [];
    activeGamepad = null;
    return;
  }
  if (activeGamepad !== pad.index) {
    activeGamepad = pad.index;
    byId('device').textContent = 'Controle conectado';
    previousPad = [];
  }
  const pressed = pad.buttons.map(button => button.pressed || button.value > .55);
  const edges = pressed.flatMap((down, i) => down && !previousPad[i] ? [i] : []);
  previousPad = pressed;
  if (remap && edges.length) {
    const button = edges.find(index => !remap.includes(index));
    if (button === undefined) return;
    remap.push(button);
    if (remap.length === 5) {
      buttons = remap;
      remap = null;
      save('buttons', buttons);
      updateBinding();
      byId('close').focus();
    } else {
      byId('binding').textContent = `Aperte outro botão para a faixa ${remap.length + 1}.`;
    }
    return;
  }
  if (state === 'playing') {
    if (edges.includes(9) && !buttons.includes(9)) { pause(); return; }
    for (const index of edges) {
      const lane = buttons.indexOf(index);
      if (lane >= 0) hit(lane);
    }
    return;
  }
  const controls = [...byId(state).querySelectorAll('button, select, input')];
  const index = controls.indexOf(document.activeElement);
  if (edges.includes(12) || edges.includes(13)) {
    controls[index < 0 ? 0 : (index + (edges.includes(13) ? 1 : controls.length - 1)) % controls.length]?.focus();
  }
  const active = document.activeElement;
  const step = edges.includes(14) ? -1 : edges.includes(15) ? 1 : 0;
  if (step && active instanceof HTMLSelectElement) {
    active.selectedIndex = Math.max(0, Math.min(active.length - 1, active.selectedIndex + step));
    active.dispatchEvent(new Event('change'));
  }
  if (step && active instanceof HTMLInputElement && active.type === 'range') {
    if (step > 0) active.stepUp(); else active.stepDown();
    active.dispatchEvent(new Event('input'));
  }
  if (edges.includes(1)) {
    if (state === 'paused') resume();
    else if (state === 'options') byId('close').click();
    else if (state === 'results') home();
  } else if ((edges.includes(0) && (index < 0 || active instanceof HTMLButtonElement)) || edges.includes(9)) {
    if (edges.includes(9) && state === 'paused') resume();
    else (document.activeElement instanceof HTMLButtonElement && controls.includes(document.activeElement)
      ? document.activeElement : byId(state).querySelector('button'))?.click();
  }
}
let width = 0, height = 0;
new ResizeObserver(() => {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  if (width && height) ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
}).observe(canvas);
function draw(now, frameTime) {
  if (!width || !height) return;
  const landscape = orientation.matches;
  const targetRadius = Math.min(width * .066, height * .075, 31);
  const railTop = Math.max(targetRadius * .55 + 3, height * .035);
  const hitLine = height * (landscape ? .74 : .81);
  const railLength = hitLine - railTop;
  if (railLength <= 0) return;
  const tailDepth = (height - 4 - railTop) / railLength;
  const travel = landscape ? Math.max(.7, Math.min(1.35, railLength / 280)) : portraitTravel;
  const x = (edge, depth) => width / 2 + (edge / 5 - .5) * width *
    (landscape ? .59 + .33 * Math.min(depth, 1) : .70 + .22 * Math.min(depth, 1));
  const y = depth => railTop + railLength * depth;
  ctx.clearRect(0, 0, width, height);
  for (let lane = 0; lane < 5; lane++) {
    ctx.beginPath();
    ctx.moveTo(x(lane, 0), y(0));
    ctx.lineTo(x(lane + 1, 0), y(0));
    ctx.lineTo(x(lane + 1, 1), hitLine);
    ctx.lineTo(x(lane + 1, tailDepth), y(tailDepth));
    ctx.lineTo(x(lane, tailDepth), y(tailDepth));
    ctx.lineTo(x(lane, 1), hitLine);
    ctx.closePath();
    const active = frameTime < holdUntil[lane];
    ctx.fillStyle = active ? colors[lane] + '52' : colors[lane] + '13';
    ctx.fill();
    ctx.strokeStyle = active ? colors[lane] : colors[lane] + '60';
    ctx.stroke();
    laneButtons[lane].classList.toggle('active', active);
  }
  for (let mark = 0; mark < 10; mark++) {
    const depth = ((mark / 10 + Math.max(0, now) / travel) % 1) ** 2;
    ctx.fillStyle = '#ddc9ff14';
    ctx.fillRect(x(0, depth), y(depth), x(5, depth) - x(0, depth), 1);
  }
  ctx.fillStyle = '#e5d3ff';
  ctx.fillRect(x(0, 1), y(1), x(5, 1) - x(0, 1), 2);
  for (let lane = 0; lane < 5; lane++) {
    const center = x(lane + .5, 1);
    const radius = targetRadius;
    ctx.beginPath();
    ctx.arc(center, y(1), radius, 0, Math.PI * 2);
    ctx.fillStyle = frameTime < flashes[lane] ? colors[lane] : '#110e18b8';
    ctx.fill();
    ctx.strokeStyle = colors[lane];
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = frameTime < flashes[lane] ? '#110e18' : '#fff';
    ctx.font = `bold ${Math.max(11, radius * .8)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(activeGamepad === null ? keys[lane].at(-1) :
      (padLabels[buttons[lane]] ?? String(buttons[lane] + 1)), center, y(1));
  }
  const showNotes = state === 'playing' || state === 'paused';
  for (let index = cursor; showNotes && index < notes.length; index++) {
    const note = notes[index];
    const distance = note.at - now;
    if (distance > travel) break;
    if (note.done) continue;
    const depth = 1 - distance / travel;
    if (depth > tailDepth) continue;
    const sizeDepth = Math.min(1, depth);
    const unit = x(1, depth) - x(0, depth);
    const center = x(note.lane + .5, depth);
    // Reserve a visible gap between the outlines of neighboring notes.
    const neighborDistance = note.neighborGap * railLength / travel;
    const radius = Math.min(
      unit * (.29 + .08 * sizeDepth),
      targetRadius * (.62 + .38 * sizeDepth),
      Math.max(.5, neighborDistance * .43 - 1),
    );
    const vertical = y(depth);
    const color = colors[note.lane];
    const face = ctx.createRadialGradient(center - radius * .3, vertical - radius * .35,
      radius * .08, center, vertical, radius);
    face.addColorStop(0, '#fff');
    face.addColorStop(.38, color);
    face.addColorStop(1, color + '98');
    ctx.beginPath();
    ctx.arc(center, vertical, radius, 0, Math.PI * 2);
    ctx.fillStyle = face;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#120e20';
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(center, vertical, radius * .73, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff8c';
    ctx.stroke();
  }
}
function frame(frameTime) {
  gamepadInput();
  const now = time();
  if (state === 'playing' && !track.paused) {
    expire(now);
    byId('progress').value = track.currentTime / (track.duration || 1);
  }
  if (feedbackUntil && (frameTime > feedbackUntil || state !== 'playing')) {
    byId('feedback').textContent = '';
    feedbackUntil = 0;
  }
  draw(now, frameTime);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
