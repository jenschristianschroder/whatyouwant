export const STEPS = 12;
export const RINGS = 4;
export const MOODS = Object.freeze({
  moon: { name: 'Moonrise', description: 'Warm keys, wide skies, nowhere to be.', key: 'C MAJOR SEVENTH', notes: [60, 64, 67, 71], labels: ['C4', 'E4', 'G4', 'B4'], tempo: 72, decay: 2.8, tone: 'sine', density: 0.22 },
  rain: { name: 'Soft rain', description: 'Little droplets. Beautiful coincidences.', key: 'D MINOR SEVENTH', notes: [62, 65, 69, 72], labels: ['D4', 'F4', 'A4', 'C5'], tempo: 92, decay: 1.5, tone: 'sine', density: 0.3 },
  sun: { name: 'Daybreak', description: 'Open windows. A new beginning.', key: 'F MAJOR SEVENTH', notes: [65, 69, 72, 76], labels: ['F4', 'A4', 'C5', 'E5'], tempo: 84, decay: 2, tone: 'triangle', density: 0.25 },
});

export function randomFromSeed(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let n = Math.imul(value ^ (value >>> 15), 1 | value);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateGarden(mood, seed) {
  if (!Object.hasOwn(MOODS, mood)) throw new Error('Unknown garden mood.');
  const random = randomFromSeed(seed);
  const pattern = Array.from({ length: STEPS }, () => {
    let mask = 0;
    for (let ring = 0; ring < RINGS; ring++) {
      if (random() < MOODS[mood].density) mask |= 1 << ring;
    }
    return mask;
  });
  pattern[0] |= 1;
  pattern[6] |= 4;
  return { version: 1, mood, seed: seed >>> 0, tempo: MOODS[mood].tempo, pattern };
}

export function validateGarden(value) {
  if (!value || value.version !== 1 || !Object.hasOwn(MOODS, value.mood)
    || !Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff
    || !Number.isInteger(value.tempo) || value.tempo < 48 || value.tempo > 120
    || !Array.isArray(value.pattern) || value.pattern.length !== STEPS
    || !value.pattern.every(mask => Number.isInteger(mask) && mask >= 0 && mask < (1 << RINGS))) {
    throw new Error('This garden could not be opened. Its pattern is invalid or from an unsupported version.');
  }
  return { version: 1, mood: value.mood, seed: value.seed, tempo: value.tempo, pattern: [...value.pattern] };
}

export function encodeGarden(garden) {
  return btoa(JSON.stringify(validateGarden(garden))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeGarden(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 1024 || !/^[\w-]+$/.test(encoded)) {
    throw new Error('This garden link is incomplete or invalid.');
  }
  return validateGarden(JSON.parse(atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))));
}

export function toggleNote(garden, step, ring) {
  if (!Number.isInteger(step) || step < 0 || step >= STEPS || !Number.isInteger(ring) || ring < 0 || ring >= RINGS) {
    throw new RangeError('That note is outside the garden.');
  }
  return { ...garden, pattern: garden.pattern.map((mask, index) => index === step ? mask ^ (1 << ring) : mask) };
}

export function countNotes(garden) {
  return garden.pattern.reduce((total, mask) => total + Array.from({ length: RINGS }, (_, ring) => (mask >> ring) & 1).reduce((a, b) => a + b, 0), 0);
}

export function gardenName(seed) {
  const first = ['Velvet', 'Paper', 'Quiet', 'Distant', 'Honey', 'Silver', 'Little', 'Wandering'];
  const last = ['moon', 'tides', 'satellite', 'morning', 'daydream', 'echo', 'meadow', 'light'];
  const random = randomFromSeed(seed);
  return `${first[Math.floor(random() * first.length)]} ${last[Math.floor(random() * last.length)]}`;
}

export function encodeWav(channels, sampleRate) {
  if (!Array.isArray(channels) || channels.length < 1 || channels.length > 2
    || !Number.isInteger(sampleRate) || sampleRate <= 0
    || !channels.every(channel => channel instanceof Float32Array && channel.length === channels[0].length)) {
    throw new Error('Cannot export invalid audio data.');
  }
  const frames = channels[0].length;
  const buffer = new ArrayBuffer(44 + frames * channels.length * 2);
  const view = new DataView(buffer);
  const text = (offset, value) => [...value].forEach((character, i) => view.setUint8(offset + i, character.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true);
  text(8, 'WAVE'); text(12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, frames * channels.length * 2, true);
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame]));
      view.setInt16(offset, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return buffer;
}
