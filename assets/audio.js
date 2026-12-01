const masterVolume = 0.36;
const silent = 0.0001;
const turn = Math.PI * 2;

const engines = {
  moto: {
    cyclesPerSecond: 42,
    pulses: [[0, 1], [0.39, 0.76]],
    harmonics: [0.10, 0.13, 0.085, 0.05, 0.035],
    resonance: 5.8,
    decay: 21,
    idleRate: 0.72,
    rateRange: 1.29,
    filter: 510,
    filterRange: 1150,
    bodyVolume: 0.17,
    bodyRange: 0.19,
    texture: 325,
    textureRange: 475,
    textureVolume: 0.07,
    launch: { length: 0.87, peakRate: 1.96, settleRate: 1.22, volume: 0.51 },
  },
  boat: {
    cyclesPerSecond: 53,
    pulses: [[0, 1], [1 / 3, 0.88], [2 / 3, 0.94]],
    harmonics: [0.045, 0.04, 0.16, 0.035, 0.05, 0.038],
    resonance: 7.2,
    decay: 25,
    idleRate: 0.71,
    rateRange: 0.89,
    filter: 680,
    filterRange: 1400,
    bodyVolume: 0.13,
    bodyRange: 0.17,
    texture: 880,
    textureRange: 1020,
    textureVolume: 0.16,
    launch: { length: 0.72, peakRate: 1.24, settleRate: 1.02, volume: 0.38 },
  },
};

const effects = {
  countdown: [{ frequency: 440, length: 0.12, wave: "triangle" }],
  start: [
    { frequency: 523, length: 0.12 },
    { frequency: 784, length: 0.21, delay: 0.085, wave: "triangle" },
  ],
  finish: [
    { frequency: 523, length: 0.17 },
    { frequency: 659, length: 0.18, delay: 0.095 },
    { frequency: 784, length: 0.19, delay: 0.19 },
    { frequency: 1047, length: 0.32, delay: 0.285 },
  ],
  ball: [{ frequency: 660, to: 880, length: 0.115, wave: "triangle", volume: 0.115 }],
  coin: [
    { frequency: 988, length: 0.075, volume: 0.13 },
    { frequency: 1319, length: 0.18, delay: 0.048, volume: 0.11 },
  ],
  ring: [
    { frequency: 587, to: 784, length: 0.22 },
    { frequency: 1175, length: 0.18, delay: 0.075, volume: 0.09 },
  ],
  gate: [
    { frequency: 325, to: 520, length: 0.18, wave: "triangle" },
    { frequency: 660, to: 880, length: 0.2, delay: 0.045, volume: 0.085 },
  ],
  wrong: [{ frequency: 250, to: 170, length: 0.17, wave: "triangle", volume: 0.15 }],
  checkpoint: [
    { frequency: 587, length: 0.14, wave: "triangle" },
    { frequency: 880, length: 0.2, delay: 0.07 },
  ],
  pass: [{ frequency: 300, to: 650, length: 0.12, volume: 0.14 }],
  bump: [
    { frequency: 185, to: 113, length: 0.19, wave: "triangle", volume: 0.18 },
    { frequency: 355, to: 205, length: 0.08, volume: 0.07 },
  ],
};

const skiSurfaces = {
  groomed: { snow: 1, pitch: 1, snowBand: 1850, hard: 0, hardBand: 1000 },
  forest: { snow: 1.2, pitch: 0.84, snowBand: 950, hard: 0, hardBand: 1000 },
  air: { snow: 0, pitch: 1, snowBand: 1850, hard: 0, hardBand: 1000 },
  box: { snow: 0.05, pitch: 1, snowBand: 1250, hard: 0.40, hardBand: 1050 },
  rail: { snow: 0, pitch: 1, snowBand: 1850, hard: 0.47, hardBand: 2650 },
};

const skiCues = {
  "ski-takeoff": [
    { material: "snow", from: 1700, to: 3400, level: 0.34, duration: 0.18 },
    { material: "wind", from: 550, to: 1350, level: 0.37, duration: 0.30, delay: 0.035, attack: 0.045 },
  ],
  "ski-land": [
    { material: "snow", from: 620, to: 230, level: 0.71, duration: 0.23 },
    { material: "snow", from: 2950, to: 960, level: 0.49, duration: 0.29, delay: 0.032 },
  ],
  "ski-grind": [
    { material: "metal", from: 2300, to: 1080, level: 0.40, duration: 0.27 },
  ],
  "ski-bump": [
    { material: "snow", from: 380, to: 140, level: 0.77, duration: 0.19 },
    { material: "metal", from: 880, to: 520, level: 0.31, duration: 0.14, delay: 0.024 },
  ],
  "lift-board": [
    { material: "lift", from: 245, to: 145, level: 0.42, duration: 0.32 },
    { material: "metal", from: 2550, to: 970, level: 0.33, duration: 0.16, delay: 0.075 },
    { material: "metal", from: 1700, to: 650, level: 0.28, duration: 0.20, delay: 0.17 },
  ],
  "lift-clack": [
    { material: "metal", from: 1700, to: 850, level: 0.33, duration: 0.12 },
    { material: "metal", from: 1150, to: 510, level: 0.28, duration: 0.19, delay: 0.06 },
  ],
  "lift-exit": [
    { material: "metal", from: 1950, to: 780, level: 0.31, duration: 0.17 },
    { material: "snow", from: 1070, to: 2400, level: 0.37, duration: 0.28, delay: 0.047 },
  ],
};

function playTone(context, output, now, tone) {
  const { frequency, to = frequency, length, delay = 0, wave = "sine", volume = 0.17 } = tone;
  const start = now + delay;
  const end = start + length;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (to !== frequency) oscillator.frequency.exponentialRampToValueAtTime(to, end);
  envelope.gain.setValueAtTime(silent, start);
  envelope.gain.linearRampToValueAtTime(volume, start + 0.011);
  envelope.gain.exponentialRampToValueAtTime(silent, end);
  oscillator.connect(envelope);
  envelope.connect(output);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(end + 0.005);
}

function buildEngineBuffer(context, profile) {
  // Assemble one loop from repeating cylinder pressure pulses and exhaust resonance.
  const cycles = 24;
  const period = Math.round(context.sampleRate / profile.cyclesPerSecond);
  const length = period * cycles;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);

  const wave = new Float32Array(period);
  for (let index = 0; index < period; index += 1) {
    const phase = index / period;
    let pressure = 0;
    for (const [offset, power] of profile.pulses) {
      const age = (phase - offset + 1) % 1;
      const attack = Math.min(1, age * 65);
      pressure += power * attack * Math.exp(-age * profile.decay) * Math.cos(turn * age * profile.resonance);
    }
    for (const [harmonic, level] of profile.harmonics.entries()) {
      pressure += level * Math.sin(turn * phase * (harmonic + 1));
    }
    wave[index] = pressure;
  }

  let mean = 0;
  for (let index = 0; index < length; index += 1) {
    const position = index / length;
    const flutter = 1 + 0.07 * Math.sin(turn * position * 3) + 0.025 * Math.sin(turn * position * 7);
    samples[index] = wave[index % period] * flutter;
    mean += samples[index];
  }

  mean /= length;
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample - mean));
  const scale = 0.94 / Math.max(0.1, peak);
  for (let index = 0; index < length; index += 1) samples[index] = (samples[index] - mean) * scale;
  return buffer;
}

function noiseGenerator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
}

function buildNoiseBuffer(context) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 1.4), context.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = noiseGenerator(8147);
  for (let index = 0; index < samples.length; index += 1) samples[index] = random();
  return buffer;
}

function buildSnowBuffer(context) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 2.6), rate);
  const grains = buffer.getChannelData(0);
  const random = noiseGenerator(1164);
  const length = grains.length;
  let powder = 0;
  for (let index = 0; index < length; index += 1) {
    const white = random();
    powder += 0.26 * (white - powder);
    grains[index] = 0.19 * white + 0.48 * powder;
  }

  // Overlapping, irregular grains mimic crystals crunching under a moving edge.
  for (let start = 0; start < length; start += Math.round(rate * (0.017 + random() * 0.009))) {
    const size = Math.round(rate * (0.029 + random() * 0.019));
    const force = 0.32 + random() * 0.18;
    const hardness = 0.2 + (1 + random()) * 0.22;
    let crystal = 0;
    for (let offset = 0; offset < size; offset += 1) {
      const white = random();
      crystal += hardness * (white - crystal);
      const envelope = Math.sin(Math.PI * offset / size);
      const sample = force * envelope * (0.40 * white + 0.65 * crystal);
      grains[(start + offset) % length] += sample;
    }
  }
  return buffer;
}

function buildWindBuffer(context) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 3.4), context.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = noiseGenerator(34098);
  let breeze = 0;
  let turbulence = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const white = random();
    breeze += 0.052 * (white - breeze);
    turbulence += 0.007 * (white - turbulence);
    const phase = turn * index / samples.length;
    const gust = 0.79 + 0.16 * Math.sin(phase * 2) + 0.09 * Math.sin(phase * 5 + 1.3);
    samples[index] = gust * (0.14 * white + 0.75 * breeze + 1.05 * turbulence);
  }
  return buffer;
}

function buildMetalBuffer(context) {
  const duration = 2;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = noiseGenerator(136801);
  let grit = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const position = index / samples.length;
    const white = random();
    grit += 0.24 * (white - grit);
    const contact = 0.67 + Math.sin(turn * position * 17) * 0.21 + Math.sin(turn * position * 35) * 0.11;
    const age = (position * 19 % 1) * duration / 19;
    const ring = Math.min(1, age * 1000) * Math.exp(-age * 72);
    const metal = Math.sin(turn * age * 742) * 0.21 + Math.sin(turn * age * 1871) * 0.14;
    samples[index] = (0.28 * white + 0.30 * grit) * contact + metal * ring;
  }
  return buffer;
}

function buildLiftBuffer(context) {
  const duration = 4;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const random = noiseGenerator(2924);
  let bearing = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const position = index / samples.length;
    const t = duration * position;
    const white = random();
    bearing += 0.15 * (white - bearing);
    const motor = 0.10 * Math.sin(turn * t * 51) + 0.18 * Math.sin(turn * t * 102) +
      0.12 * Math.sin(turn * t * 153) + 0.055 * Math.sin(turn * t * 204) + 0.045 * Math.sin(turn * t * 306);
    const age = ((position * 5 + 0.32) % 1) * duration / 5;
    const wheel = Math.min(1, age * 1800) * Math.exp(-age * 48);
    const clack = 0.28 * white + 0.26 * Math.sin(turn * age * 262) + 0.16 * Math.sin(turn * age * 781);
    const load = 0.85 + 0.13 * Math.sin(turn * position * 3);
    samples[index] = load * (motor + 0.25 * bearing) + wheel * clack;
  }
  return buffer;
}

const skiBufferBuilders = { snow: buildSnowBuffer, wind: buildWindBuffer, metal: buildMetalBuffer, lift: buildLiftBuffer };

function createLayer(context, output, buffer, filterType, cutoff) {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const level = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  filter.type = filterType;
  filter.frequency.value = cutoff;
  filter.Q.value = 0.62;
  level.gain.value = 0;
  source.connect(filter);
  filter.connect(level);
  level.connect(output);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    level.disconnect();
  };
  return { source, filter, level };
}

function fadeLayer(layer, now, fade) {
  if (fade) {
    const gain = layer.level.gain;
    if (typeof gain.cancelAndHoldAtTime === "function") {
      gain.cancelAndHoldAtTime(now);
    } else {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
    }
    gain.linearRampToValueAtTime(0, now + fade);
  } else {
    layer.level.disconnect();
  }
  layer.source.stop(now + fade);
}

export class GameAudio {
  constructor({ enabled = true } = {}) {
    this.enabled = Boolean(enabled);
    this.context = null;
    this.output = null;
    this.engine = null;
    this.launch = null;
    this.engineBuffers = new Map();
    this.noiseBuffer = null;
    this.ski = null;
    this.skiBuffers = new Map();
    this.skiVoices = new Set();
  }

  // Call from a user gesture to allow playback on mobile browsers.
  unlock() {
    if (!this.enabled) return Promise.resolve(false);
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof AudioContext !== "function") return Promise.resolve(false);

    try {
      if (!this.context) {
        const context = new AudioContext();
        const output = context.createGain();
        output.gain.value = masterVolume;
        output.connect(context.destination);
        this.context = context;
        this.output = output;
      }
      const context = this.context;
      if (context.state === "running") return Promise.resolve(true);
      return context.resume().then(() => this.enabled && context.state === "running", () => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stopEngine();
      this.stopSkiAudio();
    }
    if (this.output) {
      this.output.gain.setTargetAtTime(this.enabled ? masterVolume : 0, this.context.currentTime, 0.015);
    }
  }

  play(kind) {
    if (!this.enabled || this.context?.state !== "running") return;
    if (kind === "moto-rev") {
      this.playLaunch("moto");
      return;
    }
    if (kind === "boat-start") {
      this.playLaunch("boat");
      this.playSplash(0.12, 0.1);
      return;
    }
    if (kind === "splash") {
      this.playSplash(0, 0.25);
      return;
    }
    const skiCue = skiCues[kind];
    if (Array.isArray(skiCue)) {
      for (const texture of skiCue) this.playSkiTexture(texture);
      return;
    }

    const pattern = effects[kind];
    if (!Array.isArray(pattern)) return;

    const now = this.context.currentTime + 0.005;
    for (const tone of pattern) playTone(this.context, this.output, now, tone);
  }

  engineBuffer(name) {
    if (!this.engineBuffers.has(name)) {
      this.engineBuffers.set(name, buildEngineBuffer(this.context, engines[name]));
    }
    return this.engineBuffers.get(name);
  }

  noise() {
    if (!this.noiseBuffer) this.noiseBuffer = buildNoiseBuffer(this.context);
    return this.noiseBuffer;
  }

  playLaunch(name) {
    this.stopEngine();
    const profile = engines[name];
    const launch = profile.launch;
    const layer = createLayer(this.context, this.output, this.engineBuffer(name), "lowpass", profile.filter);
    const now = this.context.currentTime + 0.006;
    const crest = now + launch.length * 0.48;
    const end = now + launch.length;
    layer.source.playbackRate.setValueAtTime(profile.idleRate, now);
    layer.source.playbackRate.exponentialRampToValueAtTime(launch.peakRate, crest);
    layer.source.playbackRate.exponentialRampToValueAtTime(launch.settleRate, end);
    layer.filter.frequency.setValueAtTime(profile.filter, now);
    layer.filter.frequency.exponentialRampToValueAtTime(profile.filter + profile.filterRange, crest);
    layer.level.gain.setValueAtTime(silent, now);
    layer.level.gain.linearRampToValueAtTime(launch.volume * 0.62, now + 0.065);
    layer.level.gain.linearRampToValueAtTime(launch.volume, crest);
    layer.level.gain.exponentialRampToValueAtTime(silent, end);
    layer.source.start(now);
    layer.source.stop(end);
    this.launch = { name, layer, end };
  }

  playSplash(delay, volume) {
    const layer = createLayer(this.context, this.output, this.noise(), "bandpass", 1650);
    const now = this.context.currentTime + 0.005 + delay;
    const end = now + 0.38;
    layer.filter.frequency.setValueAtTime(1650, now);
    layer.filter.frequency.exponentialRampToValueAtTime(530, end);
    layer.level.gain.setValueAtTime(silent, now);
    layer.level.gain.linearRampToValueAtTime(volume, now + 0.024);
    layer.level.gain.exponentialRampToValueAtTime(volume * 0.35, now + 0.115);
    layer.level.gain.exponentialRampToValueAtTime(silent, end);
    layer.source.start(now);
    layer.source.stop(end);
  }

  setEngine(speed, vehicle = "moto") {
    if (!this.enabled || this.context?.state !== "running") {
      this.stopEngine();
      return;
    }
    if (!Number.isFinite(speed) || speed <= 0) {
      this.stopRide();
      return;
    }

    const velocity = Math.min(1, speed);
    const name = vehicle === "boat" ? "boat" : "moto";
    const profile = engines[name];
    const now = this.context.currentTime;
    if (this.launch?.name === name && now < this.launch.end) return;
    this.stopLaunch();
    if (this.engine?.name !== name) {
      this.stopRide();
      this.startEngine(name, now);
    }
    const engine = this.engine;
    if (Math.abs(velocity - engine.velocity) < 0.008) return;

    engine.velocity = velocity;
    engine.body.source.playbackRate.setTargetAtTime(profile.idleRate + velocity * profile.rateRange, now, 0.11);
    engine.body.filter.frequency.setTargetAtTime(profile.filter + velocity * profile.filterRange, now, 0.1);
    engine.body.level.gain.setTargetAtTime(profile.bodyVolume + velocity * profile.bodyRange, now, 0.10);
    engine.texture.filter.frequency.setTargetAtTime(profile.texture + velocity * profile.textureRange, now, 0.12);
    engine.texture.level.gain.setTargetAtTime(profile.textureVolume * velocity, now, 0.15);
  }

  startEngine(name, now) {
    const profile = engines[name];
    const body = createLayer(this.context, this.output, this.engineBuffer(name), "lowpass", profile.filter);
    const texture = createLayer(this.context, this.output, this.noise(), "bandpass", profile.texture);
    body.source.start(now);
    texture.source.start(now);
    this.engine = { name, body, texture, velocity: -1 };
  }

  stopRide() {
    const engine = this.engine;
    if (!engine) return;
    this.engine = null;

    const now = this.context.currentTime;
    const fade = this.context.state === "running" ? 0.095 : 0;
    fadeLayer(engine.body, now, fade);
    fadeLayer(engine.texture, now, fade);
  }

  stopLaunch() {
    const running = this.launch;
    if (!running) return;
    this.launch = null;

    const now = this.context.currentTime;
    if (now < running.end) {
      const fade = this.context.state === "running" ? Math.min(0.08, running.end - now) : 0;
      fadeLayer(running.layer, now, fade);
    }
  }

  stopEngine() {
    this.stopRide();
    this.stopLaunch();
  }

  skiBuffer(material) {
    if (!this.skiBuffers.has(material)) {
      this.skiBuffers.set(material, skiBufferBuilders[material](this.context));
    }
    return this.skiBuffers.get(material);
  }

  playSkiTexture({ material, from, to, level, duration, delay = 0, attack = 0.012 }) {
    const buffer = this.skiBuffer(material);
    const layer = createLayer(this.context, this.output, buffer, "bandpass", from);
    const now = this.context.currentTime + 0.005 + delay;
    const end = now + duration;
    layer.filter.frequency.setValueAtTime(from, now);
    layer.filter.frequency.exponentialRampToValueAtTime(to, end);
    layer.level.gain.setValueAtTime(silent, now);
    layer.level.gain.linearRampToValueAtTime(level, now + attack);
    layer.level.gain.exponentialRampToValueAtTime(silent, end);

    const voice = { layer, end };
    const cleanup = layer.source.onended;
    layer.source.onended = () => {
      cleanup();
      this.skiVoices.delete(voice);
    };
    this.skiVoices.add(voice);
    layer.source.start(now, Math.random() * buffer.duration);
    layer.source.stop(end);
  }

  startSkiLoops(phase, now) {
    const wind = createLayer(this.context, this.output, this.skiBuffer("wind"), "lowpass", 900);
    wind.source.start(now);
    if (phase === "lift") {
      const cable = createLayer(this.context, this.output, this.skiBuffer("lift"), "lowpass", 720);
      cable.source.start(now);
      cable.level.gain.setTargetAtTime(0.31, now, 0.18);
      wind.level.gain.setTargetAtTime(0.14, now, 0.21);
      return { phase, layers: [wind, cable] };
    }

    const snow = createLayer(this.context, this.output, this.skiBuffer("snow"), "bandpass", 1800);
    const metal = createLayer(this.context, this.output, this.skiBuffer("metal"), "bandpass", 1300);
    snow.source.start(now);
    metal.source.start(now);
    return { phase, wind, snow, metal, layers: [wind, snow, metal], speed: -1, edge: -1 };
  }

  setSkiAudio({ speed = 0, edge = 0, equipment = "skis", surface = "groomed", phase = "downhill" } = {}) {
    if (!this.enabled || this.context?.state !== "running" || (phase !== "downhill" && phase !== "lift")) {
      this.stopSkiAudio();
      return;
    }

    const now = this.context.currentTime;
    if (this.ski?.phase !== phase) {
      this.stopSkiLoops();
      this.ski = this.startSkiLoops(phase, now);
    }
    if (phase === "lift") return;

    const rig = this.ski;
    const velocity = Number.isFinite(speed) ? Math.max(0, Math.min(100, speed)) : 0;
    const edging = Number.isFinite(edge) ? Math.max(0, Math.min(1, edge)) : 0;
    if (Math.abs(rig.speed - velocity) < 0.5 && Math.abs(rig.edge - edging) < 0.025 &&
        rig.surface === surface && rig.equipment === equipment) return;

    Object.assign(rig, { speed: velocity, edge: edging, surface, equipment });
    const material = Object.hasOwn(skiSurfaces, surface) ? skiSurfaces[surface] : skiSurfaces.groomed;
    const board = equipment === "snowboard";
    const pace = Math.min(1, velocity / 78);
    const movement = Math.sqrt(pace);
    const pressure = edging * movement;
    const air = surface === "air";
    rig.wind.filter.frequency.setTargetAtTime(620 + pace * 1550, now, 0.17);
    rig.wind.level.gain.setTargetAtTime(0.065 + Math.pow(pace, 1.42) * (air ? 0.67 : 0.55), now, 0.11);
    rig.snow.source.playbackRate.setTargetAtTime(material.pitch * ((board ? 0.73 : 0.87) + 0.56 * pace), now, 0.13);
    rig.snow.filter.frequency.setTargetAtTime(material.snowBand * (board ? 0.84 : 1) + pace * 750 + pressure * 1380, now, 0.12);
    rig.snow.level.gain.setTargetAtTime(material.snow * (0.38 * movement + (board ? 0.54 : 0.43) * pressure), now, 0.08);
    rig.metal.source.playbackRate.setTargetAtTime(0.83 + pace * 0.41, now, 0.11);
    rig.metal.filter.frequency.setTargetAtTime(material.hardBand + pace * 670, now, 0.10);
    rig.metal.level.gain.setTargetAtTime(material.hard * (0.60 * movement + 0.29 * pressure), now, 0.055);
  }

  stopSkiLoops() {
    if (!this.ski) return;
    const now = this.context.currentTime;
    const fade = this.context.state === "running" ? 0.12 : 0;
    for (const layer of this.ski.layers) fadeLayer(layer, now, fade);
    this.ski = null;
  }

  stopSkiAudio() {
    this.stopSkiLoops();
    if (!this.skiVoices.size) return;
    const now = this.context.currentTime;
    const fade = this.context.state === "running" ? 0.075 : 0;
    for (const voice of this.skiVoices) {
      if (voice.end > now) fadeLayer(voice.layer, now, Math.min(fade, voice.end - now));
    }
    this.skiVoices.clear();
  }
}
