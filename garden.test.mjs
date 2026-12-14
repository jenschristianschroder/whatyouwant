import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGarden, validateGarden, encodeGarden, decodeGarden, toggleNote, countNotes, encodeWav, MOODS } from './garden.mjs';

test('all moods grow reproducible playable patterns, including seed boundaries', () => {
  for (const mood of Object.keys(MOODS)) {
    for (const seed of [0, 1, 72419, 0xffffffff]) {
      const garden = generateGarden(mood, seed);
      assert.deepEqual(garden, generateGarden(mood, seed));
      assert.deepEqual(validateGarden(garden), garden);
      assert.ok(countNotes(garden) >= 2);
    }
  }
  assert.notDeepEqual(generateGarden('moon', 10).pattern, generateGarden('moon', 11).pattern);
});

test('share links losslessly preserve edits, empty patterns and tempo boundaries', () => {
  for (const tempo of [48, 120]) {
    const garden = { ...generateGarden('sun', 42), tempo, pattern: Array(12).fill(0) };
    garden.pattern[11] = 15;
    assert.deepEqual(decodeGarden(encodeGarden(garden)), garden);
    assert.match(encodeGarden(garden), /^[\w-]+$/);
  }
});

test('untrusted links reject invalid masks, moods, lengths, tempo, seed and versions', () => {
  const garden = generateGarden('moon', 1);
  for (const change of [{ version: 2 }, { mood: '__proto__' }, { mood: 'toString' }, { tempo: 47 }, { tempo: 121 }, { tempo: 72.5 }, { seed: -1 }, { seed: 2 ** 32 }, { pattern: [1] }, { pattern: Array(12).fill(16) }, { pattern: Array(12).fill(-1) }, { pattern: Array(12).fill('1') }]) {
    assert.throws(() => decodeGarden(btoa(JSON.stringify({ ...garden, ...change }))));
  }
  for (const malformed of ['', '!', 'x'.repeat(1025), btoa('null'), btoa('{}')]) assert.throws(() => decodeGarden(malformed));
});

test('editing toggles just the selected note, without mutating the old garden', () => {
  const original = generateGarden('rain', 99);
  const before = structuredClone(original);
  const edited = toggleNote(original, 11, 3);
  assert.deepEqual(original, before);
  assert.equal(edited.pattern[11], original.pattern[11] ^ 8);
  assert.deepEqual(toggleNote(edited, 11, 3), original);
  assert.deepEqual(edited.pattern.slice(0, 11), original.pattern.slice(0, 11));
  for (const [step, ring] of [[-1, 0], [12, 0], [0, 4], [0, -1], [1.5, 0]]) assert.throws(() => toggleNote(original, step, ring), RangeError);
});

test('WAV export produces interleaved stereo PCM, a correct header and clipped samples', () => {
  const data = encodeWav([new Float32Array([0, 1, -2]), new Float32Array([0.5, -1, 2])], 44100);
  const view = new DataView(data);
  assert.equal(new TextDecoder().decode(data.slice(0, 4)), 'RIFF');
  assert.equal(new TextDecoder().decode(data.slice(8, 12)), 'WAVE');
  assert.equal(view.getUint32(4, true), data.byteLength - 8);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint32(40, true), 12);
  assert.deepEqual(Array.from({ length: 6 }, (_, index) => view.getInt16(44 + index * 2, true)), [0, 16384, 32767, -32768, -32768, 32767]);
  assert.throws(() => encodeWav([new Float32Array(1), new Float32Array(2)], 44100));
});
