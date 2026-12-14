import { MOODS, STEPS, RINGS, encodeWav } from './garden.mjs';

function createGraph(context, destination, volume = 0.65) {
  const input = context.createGain();
  const master = context.createGain();
  const compressor = context.createDynamicsCompressor();
  const delay = context.createDelay(1);
  const feedback = context.createGain();
  const wet = context.createGain();
  const filter = context.createBiquadFilter();
  input.gain.value = 0.8;
  master.gain.value = volume * 0.65;
  delay.delayTime.value = 0.375;
  feedback.gain.value = 0.28;
  wet.gain.value = 0.3;
  filter.type = 'lowpass';
  filter.frequency.value = 2600;
  input.connect(master);
  input.connect(delay);
  delay.connect(filter);
  filter.connect(feedback);
  feedback.connect(delay);
  filter.connect(wet);
  wet.connect(master);
  master.connect(compressor);
  compressor.connect(destination);
  return { input, master, disconnect: () => [input, master, compressor, delay, feedback, wet, filter].forEach(node => node.disconnect()) };
}

function playNote(context, destination, mood, ring, at, voices) {
  const profile = MOODS[mood];
  const frequency = 440 * 2 ** ((profile.notes[ring] - 69) / 12);
  const envelope = context.createGain();
  const panner = context.createStereoPanner();
  const fundamental = context.createOscillator();
  const overtone = context.createOscillator();
  const overtoneGain = context.createGain();
  const length = profile.decay;
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(0.19 - ring * 0.018, at + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.001, at + length);
  envelope.gain.linearRampToValueAtTime(0, at + length + 0.03);
  panner.pan.value = (ring - 1.5) * 0.28;
  fundamental.type = profile.tone;
  fundamental.frequency.value = frequency;
  overtone.type = 'sine';
  overtone.frequency.value = frequency * 2.002;
  overtoneGain.gain.value = 0.13;
  fundamental.connect(envelope);
  overtone.connect(overtoneGain);
  overtoneGain.connect(envelope);
  envelope.connect(panner);
  panner.connect(destination);
  for (const oscillator of [fundamental, overtone]) {
    voices?.add(oscillator);
    oscillator.start(at);
    oscillator.stop(at + length + 0.04);
  }
  fundamental.onended = () => {
    voices?.delete(fundamental);
    voices?.delete(overtone);
    fundamental.disconnect();
    overtone.disconnect();
    overtoneGain.disconnect();
    envelope.disconnect();
    panner.disconnect();
  };
}

export class GardenAudio {
  context = null;
  graph = null;
  timer = null;
  voices = new Set();
  events = [];
  step = 0;
  nextTime = 0;
  running = false;
  volume = 0.65;

  constructor(getGarden, onInterrupted) {
    this.getGarden = getGarden;
    this.onInterrupted = onInterrupted;
  }

  async start() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) throw new Error('This browser does not support Web Audio. Try a current Safari, Chrome, Edge, or Firefox.');
    this.context ??= new Audio({ latencyHint: 'interactive' });
    await this.context.resume();
    if (this.context.state !== 'running') throw new Error('Audio could not start. Tap play again to allow sound.');
    this.graph = createGraph(this.context, this.context.destination, this.volume);
    this.running = true;
    this.step = 0;
    this.events = [];
    this.nextTime = this.context.currentTime + 0.06;
    this.context.onstatechange = () => {
      if (this.running && this.context.state !== 'running') {
        this.stop();
        this.onInterrupted();
      }
    };
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 25);
  }

  schedule() {
    const now = this.context.currentTime;
    // Skip throttled time instead of bursting every missed note on resume.
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.03;
    while (this.nextTime < now + 0.12) {
      const garden = this.getGarden();
      const duration = 60 / garden.tempo / 2;
      for (let ring = 0; ring < RINGS; ring++) {
        if (garden.pattern[this.step] & (1 << ring)) playNote(this.context, this.graph.input, garden.mood, ring, this.nextTime, this.voices);
      }
      this.events.push({ step: this.step, time: this.nextTime, duration, mask: garden.pattern[this.step] });
      this.step = (this.step + 1) % STEPS;
      this.nextTime += duration;
    }
  }

  setVolume(value) {
    this.volume = value;
    if (this.graph) this.graph.master.gain.setTargetAtTime(value * 0.65, this.context.currentTime, 0.03);
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    this.timer = null;
    this.events = [];
    if (!this.graph) return;
    const graph = this.graph;
    const voices = [...this.voices];
    this.voices.clear();
    this.graph = null;
    graph.master.gain.cancelScheduledValues(this.context.currentTime);
    graph.master.gain.setTargetAtTime(0, this.context.currentTime, 0.012);
    setTimeout(() => {
      voices.forEach(voice => voice.stop());
      graph.disconnect();
    }, 80);
  }
}

export async function renderLoop(garden) {
  const OfflineAudio = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OfflineAudio) throw new Error('WAV export is not supported by this browser. You can still share your garden link.');
  const sampleRate = 44100;
  const stepDuration = 60 / garden.tempo / 2;
  const loopDuration = STEPS * stepDuration;
  // Warm up the delay and note tails, then take one complete steady-state loop.
  const warmupLoops = 3;
  const startFrame = Math.round(loopDuration * warmupLoops * sampleRate);
  const loopFrames = Math.round(loopDuration * sampleRate);
  const context = new OfflineAudio(2, startFrame + loopFrames, sampleRate);
  const graph = createGraph(context, context.destination);
  for (let iteration = 0; iteration <= warmupLoops; iteration++) {
    for (let step = 0; step < STEPS; step++) {
      for (let ring = 0; ring < RINGS; ring++) {
        if (garden.pattern[step] & (1 << ring)) {
          playNote(context, graph.input, garden.mood, ring, (iteration * STEPS + step) * stepDuration);
        }
      }
    }
  }
  const audio = await context.startRendering();
  const channels = [0, 1].map(channel => audio.getChannelData(channel).slice(startFrame, startFrame + loopFrames));
  graph.disconnect();
  return new Blob([encodeWav(channels, sampleRate)], { type: 'audio/wav' });
}
