import { STEPS, RINGS, MOODS, generateGarden, validateGarden, toggleNote, countNotes, gardenName, encodeGarden, decodeGarden, randomFromSeed } from './garden.mjs';
import { GardenAudio, renderLoop } from './audio.mjs';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'orbit-garden-v1';
const radii = [59, 91, 123, 155];
const notes = [];
const beats = [];
let garden = generateGarden('moon', 72419);
let toastTimer;
let storageWarningShown = false;
let animation;
let currentEvent = null;
let starting = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function notify(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 5000);
}

function restore() {
  if (location.hash.startsWith('#garden=')) {
    try {
      garden = decodeGarden(location.hash.slice(8));
      notify('A little universe, shared with you.');
      return;
    } catch (error) {
      notify(`${error.message} Opening a fresh garden instead.`);
      console.warn('Invalid shared garden:', error);
      return;
    }
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) garden = validateGarden(JSON.parse(stored));
  } catch (error) {
    storageWarningShown = true;
    notify('Your saved garden could not be restored. Sharing still works.');
    console.warn('Garden restore failed:', error);
  }
}

function persist() {
  let saved = true;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(garden));
  } catch (error) {
    saved = false;
    notify('This browser cannot save your garden. Use Share to keep it.');
    if (!storageWarningShown) {
      storageWarningShown = true;
      console.warn('Garden save failed:', error);
    }
  }
  // A shared link is an import, not a second source of truth after editing.
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  return saved;
}

function svgElement(tag, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function point(step, radius) {
  const angle = step / STEPS * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

function buildUniverse() {
  const random = randomFromSeed(10101);
  for (let i = 0; i < 80; i++) {
    const x = random() * 370 - 185;
    const y = random() * 370 - 185;
    $('#stardust').append(svgElement('circle', { cx: x, cy: y, r: random() > 0.9 ? 0.9 : 0.4, class: 'dust' }));
  }
  for (let step = 0; step < STEPS; step++) {
    const inner = point(step, 172);
    const outer = point(step, step % 3 === 0 ? 179 : 175);
    $('#step-marks').append(svgElement('line', { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y, class: 'step-mark' }));
    if (step % 3 === 0) {
      const position = point(step, 187);
      const label = svgElement('text', { x: position.x, y: position.y + 2, 'text-anchor': 'middle', class: 'step-label' });
      label.textContent = String(step + 1).padStart(2, '0');
      $('#step-marks').append(label);
    }
    const beat = document.createElement('span');
    $('#beat-meter').append(beat);
    beats.push(beat);
    notes[step] = [];
    for (let ring = 0; ring < RINGS; ring++) {
      const position = point(step, radii[ring]);
      const group = svgElement('g', { class: 'note', role: 'button', tabindex: step === 0 && ring === 0 ? 0 : -1, transform: `translate(${position.x} ${position.y})`, 'data-step': step, 'data-ring': ring });
      group.append(svgElement('circle', { class: 'note-target', r: 15 }), svgElement('circle', { class: 'note-halo', r: 10 }), svgElement('circle', { class: 'note-dot', r: 3 }));
      group.addEventListener('click', () => editNote(step, ring));
      group.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          editNote(step, ring);
        } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          const nextStep = (step + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0) + STEPS) % STEPS;
          const nextRing = (ring + (event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0) + RINGS) % RINGS;
          focusNote(nextStep, nextRing);
        }
      });
      group.addEventListener('focus', () => {
        notes.flat().forEach(note => note.setAttribute('tabindex', note === group ? '0' : '-1'));
      });
      $('#notes').append(group);
      notes[step][ring] = group;
    }
  }
}

function focusNote(step, ring) {
  notes[step][ring].focus();
}

function editNote(step, ring) {
  garden = toggleNote(garden, step, ring);
  focusNote(step, ring);
  render();
  persist();
}

function render() {
  const mood = MOODS[garden.mood];
  for (let step = 0; step < STEPS; step++) {
    for (let ring = 0; ring < RINGS; ring++) {
      const active = Boolean(garden.pattern[step] & (1 << ring));
      const note = notes[step][ring];
      note.classList.toggle('active', active);
      note.setAttribute('aria-pressed', String(active));
      note.setAttribute('aria-label', `${mood.labels[ring]}, step ${step + 1}`);
      note.querySelector('.note-dot').setAttribute('r', active ? 4.5 : 3);
    }
  }
  $('.mood-options').querySelectorAll('button').forEach(button => {
    const active = button.dataset.mood === garden.mood;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#garden-name').textContent = gardenName(garden.seed);
  $('#garden-description').textContent = mood.description;
  $('#key-label').textContent = mood.key;
  $('#tempo').value = garden.tempo;
  $('#tempo-value').replaceChildren(document.createTextNode(`${garden.tempo} `), Object.assign(document.createElement('span'), { textContent: 'BPM' }));
  $('#note-count').textContent = `${countNotes(garden)} NOTES / ∞ POSSIBILITIES`;
  $('#garden-instruction').textContent = countNotes(garden) === 0 ? 'A blank sky. Tap a dot to begin.' : 'Tap the dots. Plant a note.';
}

const audio = new GardenAudio(() => garden, () => {
  setPlaybackUI(false);
  notify('Sound paused by your browser. Tap play when you are ready.');
});

function setPlaybackUI(playing) {
  document.body.classList.toggle('playing', playing);
  $('#play-button span').textContent = playing ? 'Pause a while' : 'Let it play';
  $('#play-button use').setAttribute('href', playing ? '#i-pause' : '#i-play');
  $('#play-button').setAttribute('aria-label', playing ? 'Pause garden' : 'Play garden');
  $('#universe-status').textContent = playing ? 'A LITTLE ALIVE' : 'WAITING TO BLOOM';
  $('#transport-title').textContent = playing ? 'Nothing else to do.' : 'Your moment is ready.';
  $('#transport-detail').textContent = playing ? 'Stay here as long as you like.' : 'Entirely yours. Endlessly looping.';
  cancelAnimationFrame(animation);
  if (playing) {
    currentEvent = null;
    animate();
  } else {
    currentEvent = null;
    beats.forEach(beat => beat.classList.remove('current'));
    notes.flat().forEach(note => note.classList.remove('sounding'));
  }
}

function animate() {
  const now = audio.context.currentTime;
  while (audio.events.length && audio.events[0].time <= now) {
    currentEvent = audio.events.shift();
    beats.forEach((beat, index) => beat.classList.toggle('current', index === currentEvent.step));
    notes.flat().forEach(note => note.classList.remove('sounding'));
    notes[currentEvent.step].forEach((note, ring) => {
      if (currentEvent.mask & (1 << ring)) note.classList.add('sounding');
    });
  }
  if (currentEvent && !reducedMotion.matches) {
    const progress = Math.min(1, Math.max(0, (now - currentEvent.time) / currentEvent.duration));
    $('#sweep').setAttribute('transform', `rotate(${(currentEvent.step + progress) * 360 / STEPS})`);
  }
  animation = requestAnimationFrame(animate);
}

async function togglePlayback() {
  if (starting) return;
  if (audio.running) {
    audio.stop();
    setPlaybackUI(false);
    return;
  }
  starting = true;
  $('#play-button').disabled = true;
  try {
    await audio.start();
    if (document.hidden) {
      audio.stop();
      return;
    }
    setPlaybackUI(true);
  } catch (error) {
    audio.stop();
    setPlaybackUI(false);
    notify(error.message);
    console.error('Playback failed:', error);
  } finally {
    starting = false;
    $('#play-button').disabled = false;
  }
}

function newGarden(mood = garden.mood, preserveTempo = false) {
  const tempo = garden.tempo;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  garden = generateGarden(mood, seed);
  if (preserveTempo) garden.tempo = tempo;
  render();
  return persist();
}

$('#play-button').addEventListener('click', togglePlayback);
$('#generate-button').addEventListener('click', () => {
  if (newGarden(garden.mood, true)) notify('A new constellation. A fresh little possibility.');
});
document.querySelectorAll('[data-mood]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.mood === garden.mood) return;
  newGarden(button.dataset.mood);
}));
$('#tempo').addEventListener('input', event => {
  garden = { ...garden, tempo: Number(event.target.value) };
  render();
  persist();
});
$('#volume').addEventListener('input', event => audio.setVolume(Number(event.target.value) / 100));
$('#theme-button').addEventListener('click', () => {
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
});
$('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
$('#close-help').addEventListener('click', () => $('#help-dialog').close());
$('#start-button').addEventListener('click', () => {
  $('#help-dialog').close();
  if (!audio.running) togglePlayback();
});
$('#share-button').addEventListener('click', () => {
  const url = new URL(location.href);
  url.hash = `garden=${encodeGarden(garden)}`;
  $('#share-url').value = url.href;
  $('#share-dialog').showModal();
});
$('#close-share').addEventListener('click', () => $('#share-dialog').close());
$('#copy-button').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#share-url').value);
    $('#share-dialog').close();
    notify('Link copied. Send someone a little escape.');
  } catch (error) {
    $('#share-url').select();
    notify('Clipboard unavailable. Select and copy the garden link above.');
    console.warn('Clipboard unavailable:', error);
  }
});
$('#export-button').addEventListener('click', async () => {
  if (!countNotes(garden)) {
    notify('Plant a note before exporting your loop.');
    return;
  }
  $('#export-button').disabled = true;
  $('#export-button').setAttribute('aria-label', 'Rendering your WAV loop');
  notify('Bottling your little universe...');
  try {
    const snapshot = validateGarden(garden);
    const blob = await renderLoop(snapshot);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orbit-${gardenName(snapshot.seed).replaceAll(' ', '-')}-${snapshot.tempo}bpm.wav`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Your seamless WAV loop is ready. Make something with it.');
  } catch (error) {
    notify(`Export failed. ${error.message}`);
    console.error('WAV export failed:', error);
  } finally {
    $('#export-button').disabled = false;
    $('#export-button').setAttribute('aria-label', 'Download your loop as WAV');
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && audio.running) {
    audio.stop();
    setPlaybackUI(false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    const dialog = document.querySelector('dialog[open]');
    if (dialog) {
      event.preventDefault();
      dialog.close();
    }
    return;
  }
  if (event.code !== 'Space' || event.repeat || document.querySelector('dialog[open]')
    || event.target.closest('button, input, a, [role="button"], [contenteditable]')) return;
  event.preventDefault();
  togglePlayback();
});
window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#garden=')) return;
  try {
    garden = decodeGarden(location.hash.slice(8));
    render();
    persist();
    notify('Shared garden opened.');
  } catch (error) {
    notify(error.message);
    console.warn('Shared garden failed:', error);
  }
});

restore();
buildUniverse();
render();
setPlaybackUI(false);
