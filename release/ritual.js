const $ = selector => document.querySelector(selector);
const scene = $('#scene');
const rail = $('#rail');
const track = $('#track');
const theme = $('#theme');
const voiceThemeVolume = .22;
const lines = [
  '隐藏着黑暗力量的钥匙啊，',
  '在我面前显示真正的力量，',
  '跟你定下约定的小樱命令你，',
  '封印解除！'
];
let phase = 'welcome';
let chantMode = 'finger';
let selection = 0;
let spoken = 0;
let drag;
let ignoreClickUntil = 0;
let deckFrame;
let emphasizedCards = [];
const timers = new Set();
const status = message => { $('#status').textContent = message; };
const cardSrc = index => '素材/库洛牌/' + cards[index];
const cardButtons = cards.map((name, index) => {
  const button = document.createElement('button');
  button.className = 'card';
  button.type = 'button';
  button.setAttribute('aria-label', '第 ' + (index + 1) + ' 张库洛牌');
  button.style.left = 'calc(50% + var(--step) * ' + index + ')';
  const image = document.createElement('img');
  image.alt = '';
  image.draggable = false;
  const art = document.createElement('span');
  art.className = 'card-art';
  art.append(image);
  button.append(art);
  button.onclick = () => {
    if (performance.now() < ignoreClickUntil) return;
    if (index === selection) confirmCard();
    else move(index - selection);
  };
  return button;
});
track.append(...cardButtons);
for (let i = 0; i < 42; i++) {
  const star = document.createElement('i');
  const size = 1 + i % 3;
  star.style.cssText = 'left:' + (i * 61 % 100) + '%;top:' + (i * 37 % 100) + '%;width:' + size + 'px;height:' + size + 'px;animation-delay:-' + (i * .44) + 's';
  $('#stars').append(star);
}
function deckStep() {
  return parseFloat(getComputedStyle(cardButtons[1]).left) - parseFloat(getComputedStyle(cardButtons[0]).left);
}
function deckOffset() {
  const transform = getComputedStyle(track).transform;
  return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41;
}
function emphasizeDeck(position, step) {
  const center = Math.max(0, Math.min(cards.length - 1, -position / step));
  const nearby = [...new Set([Math.floor(center), Math.ceil(center)])];
  for (const index of emphasizedCards) {
    if (!nearby.includes(index)) cardButtons[index].style.removeProperty('--deck-emphasis');
  }
  for (const index of nearby) {
    const proximity = 1 - Math.abs(center - index);
    const emphasis = proximity * proximity * (3 - 2 * proximity);
    cardButtons[index].style.setProperty('--deck-emphasis', emphasis.toFixed(4));
  }
  emphasizedCards = nearby;
}
function trackDeckFocus(duration = 0) {
  cancelAnimationFrame(deckFrame);
  if (phase !== 'choose' || !rail.clientWidth) return;
  const step = deckStep();
  const end = performance.now() + duration;
  function update(now) {
    if (phase !== 'choose' || drag?.active) return;
    emphasizeDeck(deckOffset(), step);
    if (now < end) deckFrame = requestAnimationFrame(update);
  }
  deckFrame = requestAnimationFrame(update);
}
function renderDeck(duration = 0) {
  track.style.transform = 'translateX(calc(var(--step) * ' + -selection + '))';
  $('#count-current').textContent = selection + 1;
  $('#count-total').textContent = cards.length;
  $('#count').setAttribute('aria-label', '第 ' + (selection + 1) + ' 张，共 ' + cards.length + ' 张');
  cardButtons.forEach((button, index) => {
    const current = index === selection;
    button.setAttribute('aria-current', current);
    button.tabIndex = current ? 0 : -1;
    const image = button.querySelector('img');
    if (Math.abs(index - selection) <= 4 && !image.hasAttribute('src')) {
      image.src = cardSrc(index);
    }
  });
  trackDeckFocus(duration);
}
function move(delta, duration = 400) {
  if (phase !== 'choose') return false;
  track.style.setProperty('--deck-duration', duration + 'ms');
  const next = Math.max(0, Math.min(cards.length - 1, selection + delta));
  const changed = next !== selection;
  selection = next;
  renderDeck(duration + 80);
  return changed;
}
rail.ondragstart = event => event.preventDefault();
rail.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0) return;
  drag = {
    id: event.pointerId, startX: event.clientX, active: false,
    samples: [{ x: event.clientX, time: event.timeStamp }]
  };
};
rail.onpointermove = event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.startX;
  if (!drag.active) {
    if (Math.abs(dx) < 6) return;
    drag.origin = deckOffset();
    drag.step = deckStep();
    drag.active = true;
    rail.classList.add('dragging');
    rail.setPointerCapture(event.pointerId);
  }
  drag.samples.push({ x: event.clientX, time: event.timeStamp });
  drag.samples = drag.samples.filter(sample => event.timeStamp - sample.time <= 100);
  const edge = -(cards.length - 1) * drag.step;
  const desired = drag.origin + dx;
  const limit = Math.max(edge, Math.min(0, desired));
  drag.position = limit + (desired - limit) * .22;
  track.style.transform = 'translateX(' + drag.position + 'px)';
  emphasizeDeck(drag.position, drag.step);
};
function release(event) {
  if (drag?.id !== event.pointerId) return;
  const finished = drag;
  drag = undefined;
  if (!finished.active) return;
  ignoreClickUntil = performance.now() + 130;
  const cancelled = event.type !== 'pointerup';
  const sample = finished.samples.find(point => event.timeStamp - point.time <= 95);
  const velocity = !cancelled && sample
    ? (event.clientX - sample.x) / Math.max(16, event.timeStamp - sample.time) : 0;
  const { origin, position, step } = finished;
  const drift = Math.max(-step * 2.5, Math.min(step * 2.5, velocity * 195));
  let destination = Math.round(-(position + drift) / step);
  const nearestStart = Math.round(-origin / step);
  if (!cancelled && destination === nearestStart && Math.abs(position - origin) > step * .24) {
    destination += Math.sign(origin - position);
  }
  destination = Math.max(0, Math.min(cards.length - 1, destination));
  const distance = Math.abs(position + destination * step);
  const duration = Math.round(Math.min(680, 270 + distance / step * 150));
  rail.classList.remove('dragging');
  // Commit the dragged position before assigning the CSS transition target.
  track.getBoundingClientRect();
  move(destination - selection, duration);
}
rail.onpointerup = rail.onpointercancel = release;
rail.onlostpointercapture = event => {
  if (event.target === rail) release(event);
};
document.addEventListener('keydown', event => {
  if (phase !== 'choose') return;
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
});
function setPhase(next) {
  phase = next;
  document.body.dataset.phase = next;
  $('#flight').tabIndex = next === 'aim' ? 0 : -1;
  if (next === 'choose') trackDeckFocus();
  $('#entrance').hidden = !['welcome', 'mode'].includes(next);
  $('#welcome').hidden = next !== 'welcome';
  $('#mode-choice').hidden = next !== 'mode';
  if (next !== 'read') {
    clearSwipe();
    $('#swipe-area').hidden = true;
  }
  document.dispatchEvent(new CustomEvent('ritual-phase', { detail: next }));
}
const keyFilm = $('#key-film');
const keyFrame = $('#key-frame');
const keyContext = keyFrame.getContext('2d');
const keyIntro = new Image();
const keySway = new Image();
let keyFilmFrame;
let keyFilmTime = 0;
let keyFilmClock;
let keyFilmIndex = 0;
let keyFilmLoop = false;

function drawKeyFilm(now) {
  if (phase !== 'read') return;
  if (keyFilmClock !== undefined) keyFilmTime += Math.min(50, now - keyFilmClock);
  keyFilmClock = now;
  const current = Math.floor(keyFilmTime * .024);
  const loop = current >= 110 && keySway.naturalWidth > 0;
  const index = loop ? (current - 110) % 32 : Math.min(109, current);
  const strip = loop ? keySway : keyIntro;
  if (keyContext && strip.naturalWidth && (!keyFilm.classList.contains('playing') || keyFilmIndex !== index || keyFilmLoop !== loop)) {
    keyContext.clearRect(0, 0, 320, 240);
    keyContext.drawImage(strip, index % 10 * 320, Math.floor(index / 10) * 240, 320, 240, 0, 0, 320, 240);
    keyFilmIndex = index;
    keyFilmLoop = loop;
    keyFilm.classList.add('playing');
  }
  keyFilmFrame = requestAnimationFrame(drawKeyFilm);
}

function startKeyFilm() {
  keyFilmTime = 0;
  keyFilmClock = undefined;
  if (!keyIntro.src) keyIntro.src = '素材/key-intro.webp';
  if (!keySway.src) keySway.src = '素材/key-sway.webp';
  keyFilmFrame = requestAnimationFrame(drawKeyFilm);
}

const turnCanvas = $('#key-turn');
const turnContext = turnCanvas.getContext('2d');
const turnAtlas = new Image();
turnAtlas.src = '素材/key-turn-atlas.webp';
let turnFrame;

function playKeyTurn() {
  if (!turnAtlas.naturalWidth || !turnContext) return;
  const start = performance.now();
  const cell = turnCanvas.width;
  const framesPerRow = turnAtlas.naturalWidth / cell;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous = -1;
  $('#wand-magic').classList.add('sprite-loaded');
  turnCanvas.classList.remove('blue-frame');
  function draw(now) {
    if (phase !== 'key') return;
    const elapsed = Math.max(0, now - start);
    // Sixteen naturally lit poses lead into twenty blue-lit poses from the reference.
    const index = still ? 0 : elapsed < 800
      ? Math.floor(elapsed / 50)
      : 16 + Math.floor((elapsed - 800) * .024) % 20;
    if (index !== previous) {
      turnContext.clearRect(0, 0, cell, cell);
      turnContext.drawImage(turnAtlas, (index % framesPerRow) * cell, Math.floor(index / framesPerRow) * cell,
        cell, cell, 0, 0, cell, cell);
      turnCanvas.classList.toggle('blue-frame', index >= 16);
      previous = index;
    }
    if (!still) turnFrame = requestAnimationFrame(draw);
  }
  draw(start);
}
turnAtlas.addEventListener('load', () => {
  if (phase === 'key') playKeyTurn();
});
function positionWandAtKey() {
  const sourceIndex = keyFilmLoop
    ? (keyFilmIndex < 16 ? 108 - keyFilmIndex : 78 + keyFilmIndex)
    : keyFilmIndex;
  const point = keyFramePositions[sourceIndex] || keyFramePositions[105];
  const box = keyFrame.getBoundingClientRect();
  const stage = scene.getBoundingClientRect();
  const fitWidth = Math.min(box.width, box.height * 4 / 3);
  const fitHeight = fitWidth * 3 / 4;
  const wand = $('#wand-hover').getBoundingClientRect();
  const scale = Math.max(.38, Math.min(1.15, point[2] * fitWidth / (wand.width * .71)));
  const x = box.left + (box.width - fitWidth) / 2 + fitWidth * point[0] - wand.width * scale * .18;
  const y = box.top + (box.height - fitHeight) / 2 + fitHeight * point[1];
  const hasFilm = keyFilm.classList.contains('playing');
  scene.style.setProperty('--key-x', (hasFilm ? x - stage.left - stage.width * .5 : 0) + 'px');
  scene.style.setProperty('--key-y', (hasFilm ? y - stage.top - stage.height * .29 : 0) + 'px');
  scene.style.setProperty('--key-scale', hasFilm ? scale : .62);
}
document.addEventListener('ritual-phase', event => {
  cancelAnimationFrame(turnFrame);
  cancelAnimationFrame(keyFilmFrame);
  if (event.detail === 'key') playKeyTurn();
  if (event.detail === 'read') startKeyFilm();
  else keyFilm.classList.remove('playing');
});
function after(delay, action) {
  const id = setTimeout(() => {
    timers.delete(id);
    action();
  }, delay);
  timers.add(id);
}
function confirmCard() {
  if (phase !== 'choose') return;
  const front = $('#flight-front');
  front.src = cardSrc(selection);
  voiceCharMs = 135;
  theme.volume = chantMode === 'voice' ? voiceThemeVolume : 1;
  $('#switch-finger').hidden = chantMode !== 'voice';
  theme.currentTime = 0;
  theme.play().catch(() => {});
  setPhase('read');
  document.body.classList.add('circle');
  renderLines();
  if (chantMode === 'voice') startVoice();
  else showSwipe();
}
function renderLines() {
  voiceLetters = [];
  const textNodes = lines.slice(Math.max(0, spoken - 2), spoken + 1).map((line, index, shown) => {
    const text = document.createElement('p');
    if (index < shown.length - 1) text.className = 'said';
    const words = document.createElement('span');
    if (index === shown.length - 1 && chantMode === 'voice') {
      voiceLetters = Array.from(line, character => {
        const letter = document.createElement('span');
        letter.className = 'spell-letter';
        letter.textContent = character;
        return letter;
      });
      words.append(...voiceLetters);
    } else words.textContent = line;
    text.append(words);
    return text;
  });
  $('#lines').replaceChildren(...textNodes);
  if (chantMode === 'finger') prepareSwipe();
}
function advance() {
  if (phase !== 'read') return;
  spoken++;
  if (spoken < lines.length) {
    renderLines();
    if (voiceAnalysis) {
      resetVoiceLine(voiceAnalysis);
    }
  }
  else {
    stopVoice();
    theme.volume = 1;
    status('');
    positionWandAtKey();
    setPhase('key');
    after(3500, () => setPhase('grow'));
    after(4700, () => {
      setPhase('aim');
      status('点击卡牌施法');
    });
  }
}
const AudioEngine = window.AudioContext || window.webkitAudioContext;
let voiceInput;
let voiceContext;
let voiceAnalysis;
let voiceRequest = 0;
let voiceLetters = [];
let voiceCharMs = 135;

function enterDeck(mode) {
  if (phase !== 'mode') return;
  chantMode = mode;
  document.body.dataset.chant = mode;
  status('');
  setPhase('choose');
  cardButtons[selection].focus({ preventScroll: true });
}

$('#start').onclick = () => {
  $('#mode-status').textContent = '';
  setPhase('mode');
  $('#mode-voice').focus();
};
$('#mode-finger').onclick = () => enterDeck('finger');
$('#mode-voice').onclick = () => requestMicrophone('mode');

async function requestMicrophone(expectedPhase) {
  const choosing = expectedPhase === 'mode';
  const button = $(choosing ? '#mode-voice' : '#listen');
  const message = choosing ? $('#mode-status') : $('#status');
  if (!AudioEngine || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = '当前浏览器无法访问麦克风，可以用手指念咒。';
    return;
  }
  const request = ++voiceRequest;
  button.disabled = true;
  message.textContent = '请在浏览器弹窗中允许麦克风。';
  try {
    voiceContext ??= new AudioEngine();
    voiceContext.resume().catch(() => {});
    const microphone = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true }
    });
    if (request !== voiceRequest || phase !== expectedPhase || (!choosing && chantMode !== 'voice')) {
      microphone.getTracks().forEach(track => track.stop());
      return;
    }
    voiceInput = microphone;
    if (choosing) {
      microphone.getAudioTracks().forEach(track => { track.enabled = false; });
      enterDeck('voice');
    } else startVoice();
  } catch {
    if (request === voiceRequest) message.textContent = '麦克风未开启，可以重试或改用手指念咒。';
  } finally {
    button.disabled = false;
  }
}

function stopVoice() {
  voiceRequest++;
  if (voiceAnalysis) {
    clearInterval(voiceAnalysis.timer);
    voiceAnalysis.source.disconnect();
    voiceAnalysis.filter.disconnect();
    voiceAnalysis = undefined;
  }
  voiceInput?.getTracks().forEach(track => track.stop());
  voiceInput = undefined;
  dimVoiceLetters(0);
  $('#listen').textContent = '开启语音';
}

function showVoiceFailure(message) {
  stopVoice();
  status(message);
  $('#switch-finger').hidden = false;
}

function resetVoiceLine(detector) {
  detector.voiced = 0;
  detector.lastVoice = 0;
  detector.lastSample = 0;
}

function dimVoiceLetters(count) {
  voiceLetters.forEach((letter, index) => letter.classList.toggle('voice-dim', index < count));
}

function sampleVoice(detector) {
  if (voiceAnalysis !== detector) return;
  if (detector.track.readyState !== 'live') {
    showVoiceFailure('麦克风已断开，可以重试或改用手指念。');
    return;
  }
  detector.analyser.getFloatTimeDomainData(detector.samples);
  let sum = 0;
  for (const amplitude of detector.samples) sum += amplitude * amplitude;
  const level = Math.sqrt(sum / detector.samples.length);
  const now = performance.now();
  if (now < detector.readyAt) {
    detector.noise = Math.min(detector.noise, level);
    return;
  }

  const elapsed = detector.lastSample ? Math.min(64, now - detector.lastSample) : 0;
  detector.lastSample = now;
  const audible = level > Math.max(.0045, detector.noise * 2.8 + .0015);
  if (audible) {
    detector.voiced += elapsed;
    detector.lastVoice = now;
    const count = Math.floor(detector.voiced / voiceCharMs) + 1;
    dimVoiceLetters(Math.min(voiceLetters.length, count));
    return;
  }
  detector.noise += (level - detector.noise) * .035;
  if (!detector.lastVoice) return;
  const finalLine = spoken === lines.length - 1;
  const minimumSpeech = finalLine ? 260 : 440;
  const letters = lines[spoken].replace(/[，！]/g, '').length;
  const expectedSpeech = Math.max(minimumSpeech, letters * voiceCharMs * .68);
  // A shorter pause works once the voice has covered most of the line.
  const pause = detector.voiced >= expectedSpeech ? 320 : 480;
  if (now - detector.lastVoice < pause) return;
  if (detector.voiced >= minimumSpeech) {
    const pace = detector.voiced / letters;
    voiceCharMs = Math.max(80, Math.min(260, voiceCharMs * .55 + pace * .45));
    advance();
  } else {
    resetVoiceLine(detector);
    dimVoiceLetters(0);
  }
}

function startVoice() {
  if (phase !== 'read' || chantMode !== 'voice' || voiceAnalysis) return;
  const microphone = voiceInput?.getAudioTracks()[0];
  if (microphone?.readyState !== 'live') {
    showVoiceFailure('麦克风未开启，可以重试或改用手指念。');
    return;
  }
  microphone.enabled = true;
  voiceContext.resume().catch(() => {
    if (voiceAnalysis?.track === microphone) showVoiceFailure('网页无法开始监听，请点「开启语音」重试。');
  });
  const source = voiceContext.createMediaStreamSource(voiceInput);
  const filter = voiceContext.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 125;
  const analyser = voiceContext.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(filter).connect(analyser);
  const detector = {
    track: microphone, source, filter, analyser, samples: new Float32Array(analyser.fftSize),
    readyAt: performance.now() + 260, noise: .004
  };
  resetVoiceLine(detector);
  voiceAnalysis = detector;
  status('请念出屏幕上的咒语');
  $('#listen').textContent = '关闭语音';
  detector.timer = setInterval(() => sampleVoice(detector), 32);
}

$('#listen').hidden = !AudioEngine;
$('#listen').onclick = () => {
  if (voiceAnalysis) {
    stopVoice();
    status('');
  } else requestMicrophone('read');
};
$('#advance').onclick = advance;
$('#switch-finger').onclick = () => {
  stopVoice();
  chantMode = 'finger';
  document.body.dataset.chant = 'finger';
  renderLines();
  theme.volume = 1;
  $('#switch-finger').hidden = true;
  showSwipe();
};
function strike() {
  if (phase !== 'aim') return;
  const card = $('#flight').getBoundingClientRect();
  const pivot = $('#wand-pivot');
  const pivotBox = pivot.getBoundingClientRect();
  const markerPoint = selector => {
    const marker = $(selector);
    return new DOMPoint(marker.cx.baseVal.value, marker.cy.baseVal.value).matrixTransform(marker.getScreenCTM());
  };
  const base = markerPoint('#wand-base');
  const tip = markerPoint('#wand-tip');
  const tipX = tip.x - base.x;
  const tipY = tip.y - base.y;
  const length = Math.hypot(tipX, tipY);
  const reachX = Math.max(-length, Math.min(length, card.right - card.width * .14 - base.x));
  const reachY = -Math.sqrt(Math.max(0, length ** 2 - reachX ** 2));
  const angle = Math.atan2(reachY, reachX) - Math.atan2(tipY, tipX);
  pivot.style.transformOrigin = (base.x - pivotBox.left) + 'px ' + (base.y - pivotBox.top) + 'px';
  const rotor = $('#flight-rotor');
  const rotation = getComputedStyle(rotor).transform;
  setPhase('hit');
  pivot.animate([
    { transform: 'rotate(0deg)', easing: 'ease-out' },
    { transform: 'rotate(8deg)', offset: .34, easing: 'cubic-bezier(.48,0,.74,.32)' },
    { transform: 'rotate(' + angle + 'rad)' }
  ], { duration: 660, fill: 'forwards' });
  rotor.getAnimations().forEach(animation => animation.cancel());
  rotor.animate([{ transform: rotation }, { transform: 'rotateY(0deg)' }], { duration: 660 });
  status('');
  after(660, () => setPhase('done'));
}
$('#flight').onclick = strike;
$('#flight').onkeydown = event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  strike();
};
$('#mute').onclick = () => {
  theme.muted = !theme.muted;
  $('#mute').setAttribute('aria-pressed', theme.muted);
  $('#mute').textContent = theme.muted ? '恢复音乐' : '静音';
  if (!theme.muted && phase !== 'choose') theme.play().catch(() => {});
};
$('#reset').onclick = () => {
  timers.forEach(clearTimeout);
  timers.clear();
  stopVoice();
  theme.pause();
  theme.currentTime = 0;
  spoken = 0;
  $('#wand-pivot').getAnimations().forEach(animation => animation.cancel());
  document.body.classList.remove('circle');
  setPhase('mode');
  $('#mode-status').textContent = '';
  status('');
  renderDeck();
};
window.addEventListener('pagehide', stopVoice);

function applySavedCardCrop() {
  const defaults = { left: 3.2, right: 3.2 };
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem('clow-card-crop-v1'));
  } catch {
    // Use the default trim when browser storage is unavailable.
  }
  const crop = Object.fromEntries(Object.entries(defaults).map(([side, fallback]) => {
    const value = saved?.[side];
    return [side, Number.isFinite(value) ? Math.max(0, Math.min(value, 20)) : fallback];
  }));
  const visibleWidth = 100 - crop.left - crop.right;
  scene.style.setProperty('--crop-left', (-100 * crop.left / visibleWidth) + '%');
  scene.style.setProperty('--crop-width', (10000 / visibleWidth) + '%');
}
applySavedCardCrop();

const swipeArea = $('#swipe-area');
const ink = $('#swipe-ink');
const finger = $('#swipe-finger');
const brush = ink.getContext('2d');
let stroke;
let demoFrame;
let swipeFinishing = false;

function clearSwipe() {
  cancelAnimationFrame(demoFrame);
  finger.hidden = true;
  swipeFinishing = false;
  stroke = undefined;
  brush.clearRect(0, 0, ink.width, ink.height);
}

function paintInk(from, to) {
  const width = 1.2 + (to.pressure || .45) * 1.8;
  brush.save();
  for (const [shift, thickness, color, glow] of [
    [0, width, '#ffc6ef', 9],
    [0, width * .46, '#fff4bf', 3],
    [-2.7, .55, '#ffeaa5b0', 2]
  ]) {
    brush.beginPath();
    brush.strokeStyle = color;
    brush.shadowColor = color;
    brush.shadowBlur = glow;
    brush.lineCap = 'round';
    brush.lineWidth = thickness;
    brush.moveTo(from.x, from.y + shift + Math.sin(from.x * .045) * .9);
    brush.lineTo(to.x, to.y + shift + Math.sin(to.x * .045) * .9);
    brush.stroke();
  }
  brush.shadowBlur = 4;
  brush.fillStyle = '#ffe9b8';
  brush.shadowColor = '#ffb9e2';
  for (let x = Math.ceil(from.x / 23) * 23; x < to.x; x += 23) {
    const y = to.y + Math.sin(x * .18) * 6;
    brush.fillRect(x, y, 1.5, 1.5);
  }
  brush.restore();
}

function spellEdges() {
  const area = swipeArea.getBoundingClientRect();
  const words = $('#lines p:last-child span').getBoundingClientRect();
  const left = Math.max(0, words.left - area.left);
  const right = Math.min(area.width, words.right - area.left);
  return { left, right, width: right - left };
}

function prepareSwipe() {
  clearSwipe();
  if (swipeArea.hidden) return;
  const { width, height } = swipeArea.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 2);
  ink.width = Math.round(width * scale);
  ink.height = Math.round(height * scale);
  brush.setTransform(scale, 0, 0, scale, 0, 0);
  if (spoken !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const text = spellEdges();
  let start;
  let previous;
  function demonstrate(now) {
    start ??= now;
    const elapsed = (now - start) % 2750;
    const progress = Math.min(1, Math.max(0, (elapsed - 240) / 1250));
    const point = { x: text.left + text.width * progress, y: height * .62 + Math.sin(progress * 6) * 3, pressure: .53 };
    if (progress === 0) {
      brush.clearRect(0, 0, width, height);
      previous = undefined;
    } else if (previous) paintInk(previous, point);
    previous = point;
    finger.hidden = elapsed > 1980;
    finger.style.left = point.x + 'px';
    finger.style.top = point.y + 'px';
    demoFrame = requestAnimationFrame(demonstrate);
  }
  demoFrame = requestAnimationFrame(demonstrate);
}

function showSwipe() {
  swipeArea.hidden = false;
  status('');
  prepareSwipe();
}

function swipePoint(event) {
  const bounds = swipeArea.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top, pressure: event.pressure };
}

swipeArea.onpointerdown = event => {
  if (phase !== 'read' || !event.isPrimary || event.button !== 0 || swipeFinishing) return;
  clearSwipe();
  const point = swipePoint(event);
  stroke = { id: event.pointerId, start: point, previous: point };
  swipeArea.setPointerCapture(event.pointerId);
};
swipeArea.onpointermove = event => {
  if (stroke?.id !== event.pointerId) return;
  const point = swipePoint(event);
  paintInk(stroke.previous, point);
  stroke.previous = point;
};
swipeArea.onpointercancel = prepareSwipe;
swipeArea.onpointerup = event => {
  if (stroke?.id !== event.pointerId) return;
  const end = swipePoint(event);
  paintInk(stroke.previous, end);
  const text = spellEdges();
  const covered = Math.min(end.x, text.right) - Math.max(stroke.start.x, text.left);
  const edgeTolerance = Math.min(72, text.width * .27);
  const nearStart = stroke.start.x <= text.left + edgeTolerance;
  const nearEnd = end.x >= text.right - edgeTolerance;
  stroke = undefined;
  if (!nearStart || !nearEnd || covered < text.width * .53) {
    prepareSwipe();
    return;
  }
  swipeFinishing = true;
  const line = spoken;
  after(330, () => {
    if (spoken === line) advance();
  });
};
window.addEventListener('resize', () => {
  if (phase === 'choose') trackDeckFocus(700);
  if (phase === 'read' && chantMode === 'finger' && !swipeFinishing) prepareSwipe();
});

setPhase('welcome');
renderDeck();
