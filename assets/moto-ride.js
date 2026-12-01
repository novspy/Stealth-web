const ROAD_HALF_WIDTH = 4.5;
const CAMERA_NEAR = 1.2;
const DRAW_DISTANCE = 245;
const CHECKPOINT_SPACING = 117;
const PALETTE = ['#bb4438', '#e4c685', '#315a8f', '#c2cfce'];
const GATE_SIDES = [0, -1, 1, 0, 1, -1, 0, -1, 1];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const turnAt = (z) => 70 * Math.sin(z / 144) + 19 * Math.sin(z / 49) + 9 * Math.sin(z / 32);
const headingAt = (z) => 70 / 144 * Math.cos(z / 144) + 19 / 49 * Math.cos(z / 49) + 9 / 32 * Math.cos(z / 32);
const groundAt = (z) => 1.9 * Math.sin(z / 60) + 1.1 * Math.sin(z / 33);
const noise = (seed) => {
  const mixed = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return mixed - Math.floor(mixed);
};

function path(context, points) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
  context.closePath();
}

function polygon(context, points, fill) {
  path(context, points);
  context.fillStyle = fill;
  context.fill();
}

function ellipse(context, x, y, width, height, fill) {
  context.beginPath();
  context.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
}

function paintGradient(context, x, y, endX, endY, stops) {
  const gradient = context.createLinearGradient(x, y, endX, endY);
  for (const [offset, value] of stops) gradient.addColorStop(offset, value);
  return gradient;
}

function stroke(context, points, color, width) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function makeTree(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 166;
  const context = canvas.getContext('2d');
  const bark = paintGradient(context, 61, 0, 82, 0, [[0, '#67513b'], [0.38, '#866b48'], [1, '#423b30']]);
  const kind = variant % 4;
  polygon(context, [[65, 163], [69, 59], [77, 52], [79, 162]], bark);
  if (kind === 3) {
    const pine = paintGradient(context, 31, 0, 110, 0, [[0, '#526d3f'], [0.5, '#356042'], [1, '#1e4840']]);
    for (let tier = 4; tier >= 0; tier -= 1) {
      const top = 14 + tier * 19;
      const spread = 18 + tier * 10;
      polygon(context, [[72, top], [72 + spread, top + 49], [79, top + 43], [73, top + 49], [65, top + 44], [72 - spread, top + 53]], pine);
      polygon(context, [[72, top + 2], [66, top + 37], [72 - spread, top + 53]], 'rgba(178,184,105,0.22)');
    }
  } else {
    stroke(context, [[75, 130], [45, 75], [32, 54]], '#5b4d35', 4);
    stroke(context, [[74, 116], [109, 67]], '#5b4d35', 5);
    for (let index = 0; index < 52; index += 1) {
      const seed = variant * 249 + index * 4;
      const x = 19 + noise(seed) * 106;
      const y = 16 + noise(seed + 1) * (kind === 2 ? 104 : 78);
      const outside = ((x - 72) / 56) ** 2 + ((y - 57) / 51) ** 2;
      if (outside > 1.24) continue;
      const radius = 9 + noise(seed + 2) * 11;
      const lightness = (122 - y) / 16 + (144 - x) / 22 + noise(seed + 3) * 10;
      ellipse(context, x, y, radius, radius * 0.74, `hsl(${variant < 2 ? 105 : 89}, 31%, ${23 + lightness}%)`);
      ellipse(context, x - radius * 0.25, y - radius * 0.28, radius * 0.63, radius * 0.32, 'rgba(221,228,137,0.09)');
    }
  }
  return canvas;
}

export class MotoRide {
  constructor(canvas, { duration = 45, getSteering, getLane, onUpdate, onFinish, onSound } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.duration = duration;
    this.getSteering = getSteering;
    this.getLane = getLane;
    this.onUpdate = onUpdate;
    this.onFinish = onFinish;
    this.onSound = onSound;
    this.phase = 'idle';
    this.treeSprites = Array.from({ length: 4 }, (_, index) => makeTree(index));
    this.scenery = new Image();
    this.scenery.onload = () => this.render();
    this.scenery.src = new URL('./moto-scenery.webp', import.meta.url).href;
    this.reduceEffects = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tick = this.tick.bind(this);
    this.resize = this.resize.bind(this);
    this.reset();
    this.resize();
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
  }

  reset() {
    this.elapsed = 0;
    this.distance = 0;
    this.velocity = 18;
    this.manualSteering = 0;
    this.position = 0;
    this.lean = 0;
    this.score = 0;
    this.checkpoints = 0;
    this.passes = 0;
    this.bumps = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.gateIndex = 0;
    this.nextCarAt = 46;
    this.carIndex = 0;
    this.lastChange = '';
    this.previousFrame = undefined;
    this.effect = null;
    this.traffic = [
      { z: 34, x: 2.3, speed: 12.3, paint: PALETTE[0], passed: false },
      { z: 102, x: -2.3, speed: 15.2, paint: PALETTE[3], passed: false },
    ];
  }

  snapshot() {
    return {
      phase: this.phase,
      remaining: Math.max(0, Math.ceil(this.duration - this.elapsed)),
      score: this.score,
      checkpoints: this.checkpoints,
      passes: this.passes,
      bumps: this.bumps,
      distance: Math.round(this.distance),
      speed: Math.round(this.velocity * 3.6),
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  publish() {
    const stats = this.snapshot();
    const key = `${stats.phase},${stats.remaining},${stats.score},${stats.speed},${stats.streak},${stats.bumps},${Math.floor(stats.distance / 5)}`;
    if (key !== this.lastChange) {
      this.lastChange = key;
      this.onUpdate?.(stats);
    }
    return stats;
  }

  start(duration = this.duration) {
    cancelAnimationFrame(this.frame);
    this.duration = Number.isFinite(duration) && duration > 0 ? duration : 45;
    this.reset();
    this.phase = 'running';
    this.render();
    this.publish();
    if (this.phase === 'running') this.frame = requestAnimationFrame(this.tick);
  }

  pause() {
    if (this.phase !== 'running') return;
    cancelAnimationFrame(this.frame);
    this.phase = 'paused';
    this.previousFrame = undefined;
    this.publish();
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = 'running';
    this.previousFrame = undefined;
    this.publish();
    if (this.phase === 'running') this.frame = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.scenery.onload = null;
    this.phase = 'destroyed';
  }

  setSteering(steering) {
    if (Number.isFinite(steering)) this.manualSteering = clamp(steering, -1, 1);
  }

  setLane(lane) {
    this.setSteering(lane);
  }

  gate(index) {
    return { z: 54 + index * CHECKPOINT_SPACING, x: GATE_SIDES[index % GATE_SIDES.length] * 2.45 };
  }

  readSteering() {
    const analog = this.getSteering?.();
    if (Number.isFinite(analog)) return clamp(analog, -1, 1);
    const lane = this.getLane?.();
    return Number.isFinite(lane) ? clamp(lane, -1, 1) : this.manualSteering;
  }

  addCar() {
    const index = this.carIndex++;
    const speed = 12.2 + noise(index + 414) * 3;
    const z = this.distance + 34 + noise(index + 40) * 16;
    const projectedPass = this.distance + (z - this.distance) * 24 / (24 - speed);
    const gateIndex = Math.max(this.gateIndex, Math.round((projectedPass - 54) / CHECKPOINT_SPACING));
    const nearbyGate = this.gate(gateIndex);
    const side = Math.abs(nearbyGate.z - projectedPass) < 26 && nearbyGate.x !== 0
      ? -Math.sign(nearbyGate.x)
      : noise(index * 19 + 701) > 0.5 ? 1 : -1;
    if (!this.traffic.some((car) => Math.sign(car.x) === side && Math.abs(car.z - z) < 14)) {
      this.traffic.push({ z, x: side * 2.3, speed, paint: PALETTE[index % PALETTE.length], passed: false });
    }
    this.nextCarAt += 58 + 32 * noise(index + 26);
  }

  signal(kind, points = 0) {
    if (kind !== 'pass' || !this.effect || this.elapsed - this.effect.at > 0.44) {
      this.effect = { kind, points, at: this.elapsed };
    }
    this.onSound?.(kind, this.snapshot());
  }

  advance(delta) {
    const steering = this.readSteering();
    this.position += (steering * 3.68 - this.position) * (1 - Math.exp(-4.7 * delta));
    this.lean += (steering - this.lean) * (1 - Math.exp(-5.6 * delta));
    const shoulder = Math.abs(this.position) > 3.45;
    const cruise = 22.8 + Math.min(3.7, this.elapsed * 0.11);
    const target = shoulder ? 19.4 : cruise;
    this.velocity += (target - this.velocity) * (1 - Math.exp(-0.66 * delta));
    this.distance += this.velocity * delta;
    if (this.distance >= this.nextCarAt) this.addCar();

    const gate = this.gate(this.gateIndex);
    if (this.distance + 4.6 >= gate.z) {
      this.gateIndex += 1;
      if (Math.abs(this.position - gate.x) <= 1.45) {
        this.checkpoints += 1;
        this.streak += 1;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        const points = 30 + Math.min(20, (this.streak - 1) * 5);
        this.score += points;
        this.signal('checkpoint', points);
      } else {
        this.streak = 0;
      }
    }

    for (const car of this.traffic) {
      car.z += car.speed * delta;
      if (car.passed || this.distance + 4.3 < car.z) continue;
      car.passed = true;
      if (Math.abs(this.position - car.x) <= 1.18) {
        this.bumps += 1;
        this.streak = 0;
        this.velocity = Math.min(this.velocity, 13.5);
        this.signal('bump');
      } else {
        this.passes += 1;
        this.score += 10;
        this.signal('pass', 10);
      }
    }
    this.traffic = this.traffic.filter((car) => car.z > this.distance - 3);
  }

  tick(timestamp) {
    if (this.phase !== 'running') return;
    const rawDelta = this.previousFrame === undefined ? 0 : Math.max(0, (timestamp - this.previousFrame) / 1000);
    this.previousFrame = timestamp;
    const delta = Math.min(0.1, rawDelta, this.duration - this.elapsed);
    this.elapsed += delta;
    this.advance(delta);
    if (this.elapsed >= this.duration) this.phase = 'finished';
    this.render();
    const stats = this.publish();
    if (this.phase === 'finished') this.onFinish?.(stats);
    if (this.phase === 'running') this.frame = requestAnimationFrame(this.tick);
  }

  resize(entries) {
    // CSS rotation changes the on-screen bounds, not the canvas drawing axes.
    const content = entries?.[0]?.contentRect;
    const width = content?.width ?? this.canvas.clientWidth;
    const height = content?.height ?? this.canvas.clientHeight;
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.context.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.render();
  }

  project(depth, x = 0, heightAboveGround = 0) {
    const distance = this.distance;
    const scale = this.focal / depth;
    const roadOffset = turnAt(distance + depth) - this.originTurn - this.heading * depth;
    const elevation = this.originHeight - groundAt(distance + depth);
    return {
      x: this.width * 0.5 + (roadOffset + x - this.position) * scale,
      y: this.horizon + (2.3 + elevation - heightAboveGround) * scale,
      scale,
    };
  }

  drawSky() {
    const c = this.context;
    const { width: w, height: h } = this;
    const skyHeight = this.horizon + h * 0.16;
    if (this.scenery.complete && this.scenery.naturalWidth) {
      const drawWidth = w * 1.24;
      const drawHeight = h * 0.533;
      const left = (w - drawWidth) * 0.5 - this.heading * w * 0.046;
      c.drawImage(this.scenery, left, -h * 0.047, drawWidth, drawHeight);
    } else {
      c.fillStyle = paintGradient(c, 0, 0, 0, skyHeight, [[0, '#4484a4'], [0.68, '#b0d3d5'], [1, '#e8e6c3']]);
      c.fillRect(-w * 0.3, -h * 0.1, w * 1.6, skyHeight + h * 0.1);
      const sun = c.createRadialGradient(w * 0.19, h * 0.15, 2, w * 0.19, h * 0.15, h * 0.23);
      sun.addColorStop(0, 'rgba(255,247,201,0.95)');
      sun.addColorStop(1, 'rgba(255,238,179,0)');
      ellipse(c, w * 0.19, h * 0.15, h * 0.24, h * 0.24, sun);
      for (let layer = 0; layer < 4; layer += 1) {
        const points = [[-w * 0.25, skyHeight + h * 0.05]];
        for (let index = 0; index <= 25; index += 1) {
          const x = (-0.25 + index * 0.06) * w;
          const peak = Math.sin(x / w * (7 + layer * 2) + layer * 2 - this.heading) * 0.034;
          const texture = noise(index + layer * 63) * 0.063;
          points.push([x, skyHeight - (0.15 + peak + texture - layer * 0.032) * h]);
        }
        points.push([w * 1.24, skyHeight + h * 0.05]);
        polygon(c, points, ['#9cb7af', '#83a699', '#719381', '#6e8764'][layer]);
      }
    }
  }

  drawRoad() {
    const c = this.context;
    const terrain = this.project(DRAW_DISTANCE + 40);
    const floorShade = paintGradient(c, 0, terrain.y - 3, 0, this.height, [[0, 'rgba(128,152,74,0)'], [0.075, '#82964f'], [0.42, '#738747'], [1, '#536738']]);
    c.fillStyle = floorShade;
    c.fillRect(-this.width * 0.25, terrain.y - 3, this.width * 1.5, this.height * 1.5);
    const nearZ = Math.max(0, Math.ceil((this.distance + CAMERA_NEAR) / 2.6 - 1) * 2.6);
    const farZ = Math.ceil((this.distance + DRAW_DISTANCE) / 2.6) * 2.6;
    let far = this.project(farZ + 2.6 - this.distance);
    for (let z = farZ; z >= nearZ; z -= 2.6) {
      const depth = Math.max(CAMERA_NEAR, z - this.distance);
      const near = this.project(depth);
      const blink = Math.round(z / 2.6) % 4 < 2;
      const widthAt = (point, at) => point.x + point.scale * at;
      const strip = (left, right, fill) => polygon(c, [
        [widthAt(near, left), near.y], [widthAt(near, right), near.y],
        [widthAt(far, right), far.y - 0.8], [widthAt(far, left), far.y - 0.8],
      ], fill);
      const haze = clamp((depth - 32) / 245, 0, 1);
      if (near.y >= far.y - 0.4) {
        c.fillStyle = blink ? 'rgba(217,225,129,0.048)' : 'rgba(54,76,33,0.046)';
        c.fillRect(-this.width * 0.22, far.y - 0.7, this.width * 1.44, near.y - far.y + 1.4);
        strip(-6.3, 6.3, blink ? '#8e9460' : '#7e8956');
        strip(-4.92, 4.92, '#a69e77');
        strip(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, blink ? '#4b5351' : '#4e5552');
        strip(-4.27, -4.20, '#ddd7b6');
        strip(4.20, 4.27, '#ddd7b6');
        if (blink) strip(-0.057, 0.057, '#f1d582');
        if (haze > 0.02) strip(-6.3, 6.3, `rgba(176,193,156,${haze * 0.53})`);
      }
      far = near;
    }
  }

  drawTree(side, z, variant, scaleFactor) {
    const c = this.context;
    const depth = z - this.distance;
    const xOffset = side * (6.4 + noise(z + side * 300) * 10);
    const point = this.project(depth, xOffset);
    const tall = point.scale * scaleFactor;
    const wide = tall * 144 / 166;
    if (point.x < -wide || point.x > this.width + wide || point.y - tall > this.height) return;
    c.globalAlpha = 1 - clamp((depth - 55) / 340, 0, 0.48);
    ellipse(c, point.x + wide * 0.21, point.y, wide * 0.45, wide * 0.105, 'rgba(27,43,25,0.32)');
    c.drawImage(this.treeSprites[variant], point.x - wide * 0.5, point.y - tall, wide, tall);
    c.globalAlpha = 1;
  }

  drawGrass(depth, side, index) {
    const c = this.context;
    const tuft = this.project(depth, side * (5.1 + noise(index * 2.4 + side) * 7));
    const size = tuft.scale * (0.26 + noise(index * 9.1) * 0.68);
    if (tuft.x < -size || tuft.x > this.width + size || tuft.y > this.height + size) return;
    const { x, y } = tuft;
    polygon(c, [[x - size * 0.8, y], [x - size * 0.61, y - size * 0.58], [x - size * 0.36, y - size * 0.14], [x - size * 0.17, y - size * 0.73], [x, y - size * 0.12], [x + size * 0.35, y - size * 0.69], [x + size * 0.3, y - size * 0.24], [x + size * 0.65, y - size * 0.45], [x + size * 0.56, y]], 'rgba(68,94,37,0.48)');
  }

  drawPost(depth, side) {
    const c = this.context;
    const point = this.project(depth, side * 5.65);
    const unit = point.scale;
    c.fillStyle = '#ddd7bc';
    c.fillRect(point.x - unit * 0.07, point.y - unit * 0.72, Math.max(1, unit * 0.14), unit * 0.72);
    c.fillStyle = side < 0 ? '#9f4e38' : '#dfb467';
    c.fillRect(point.x - unit * 0.05, point.y - unit * 0.63, Math.max(1, unit * 0.1), unit * 0.13);
  }

  drawCar(car, depth) {
    const c = this.context;
    const point = this.project(depth, car.x);
    const px = point.scale;
    const x = point.x;
    const y = point.y;
    ellipse(c, x, y - px * 0.035, px * 1.16, px * 0.32, 'rgba(21,24,20,0.55)');
    c.save();
    c.translate(x, y);
    c.scale(px, px);
    polygon(c, [[-1.03, -0.68], [-0.83, -0.96], [-0.62, -1.52], [0.60, -1.52], [0.82, -0.96], [1.03, -0.67], [0.98, -0.23], [-0.98, -0.23]], car.paint);
    polygon(c, [[-0.69, -0.98], [-0.54, -1.42], [0.54, -1.42], [0.71, -0.98]], '#243d42');
    polygon(c, [[-0.58, -1.31], [0.51, -1.42], [0.57, -1.30], [-0.65, -1.11]], 'rgba(222,239,221,0.34)');
    polygon(c, [[-0.99, -0.69], [0.98, -0.69], [0.98, -0.27], [-0.96, -0.27]], 'rgba(31,17,17,0.17)');
    for (const side of [-1, 1]) {
      c.fillStyle = '#252928';
      c.fillRect(side * 0.76 - 0.15, -0.31, 0.30, 0.28);
      c.fillStyle = '#d45b41';
      c.fillRect(side * 0.74 - 0.21, -0.68, 0.42, 0.15);
      c.fillStyle = '#ff9a68';
      c.fillRect(side * 0.74 - 0.14, -0.65, 0.28, 0.043);
    }
    c.fillStyle = '#e8dec1';
    c.fillRect(-0.20, -0.58, 0.40, 0.12);
    c.fillStyle = '#2c3434';
    c.fillRect(-0.98, -0.32, 1.96, 0.11);
    c.restore();
  }

  drawGate(gate, depth) {
    const c = this.context;
    const point = this.project(depth, gate.x);
    const size = point.scale;
    const x = point.x;
    const y = point.y;
    const width = size * 1.44;
    const height = size * 2.3;
    const top = y - height;
    const outline = [[x - width, y], [x - width, top + height * 0.18], [x - width * 0.7, top], [x + width * 0.7, top], [x + width, top + height * 0.18], [x + width, y]];
    const glow = paintGradient(c, x, top, x, y, [[0, 'rgba(238,255,172,0.40)'], [1, 'rgba(238,255,172,0.035)']]);
    polygon(c, outline, glow);
    c.lineJoin = 'round';
    stroke(c, outline, 'rgba(43,73,42,0.72)', Math.max(1, size * 0.21));
    stroke(c, outline, '#e1fc92', Math.max(1, size * 0.10));
    ellipse(c, x, y, width * 0.98, size * 0.20, 'rgba(220,244,141,0.20)');
    for (const side of [-1, 1]) {
      const lamp = x + side * width;
      c.fillStyle = '#e8ffce';
      c.fillRect(lamp - size * 0.07, y - size * 0.35, size * 0.14, size * 0.22);
    }
    polygon(c, [[x - size * 0.32, top + height * 0.15], [x, top + height * 0.27], [x + size * 0.32, top + height * 0.15], [x, top + height * 0.33]], '#f6ffcf');
  }

  drawRoadside() {
    const scene = [];
    for (let z = Math.ceil((this.distance + 3) / 5.5) * 5.5; z < this.distance + 125; z += 5.5) {
      const index = Math.round(z / 5.5);
      scene.push({ z, side: -1, kind: 'grass', index }, { z: z + 1.7, side: 1, kind: 'grass', index: index + 71 });
    }
    for (let z = Math.ceil((this.distance + 4) / 9) * 9; z < this.distance + DRAW_DISTANCE; z += 9) {
      const index = Math.round(z / 9);
      if (index % 3 === 0) scene.push({ z, kind: 'post' });
      if (index % 4 !== 1) scene.push({ z, side: -1, kind: 'tree', index });
      if (index % 5 !== 0) scene.push({ z: z + 3.4, side: 1, kind: 'tree', index: index + 208 });
    }
    for (const car of this.traffic) {
      if (!car.passed && car.z - this.distance > CAMERA_NEAR) scene.push({ ...car, kind: 'car' });
    }
    for (let index = this.gateIndex; index < this.gateIndex + 3; index += 1) {
      const gate = this.gate(index);
      if (gate.z - this.distance < DRAW_DISTANCE) scene.push({ ...gate, kind: 'gate' });
    }
    scene.sort((a, b) => b.z - a.z);
    for (const object of scene) {
      const depth = object.z - this.distance;
      if (object.kind === 'car') this.drawCar(object, depth);
      if (object.kind === 'gate') this.drawGate(object, depth);
      if (object.kind === 'post') {
        this.drawPost(depth, -1);
        this.drawPost(depth, 1);
      }
      if (object.kind === 'grass') this.drawGrass(depth, object.side, object.index);
      if (object.kind === 'tree') this.drawTree(object.side, object.z, object.index % 4, 4.5 + noise(object.index) * 6);
    }
  }

  drawCockpit() {
    const c = this.context;
    const { width, height } = this;
    const size = Math.min(width / 722, height / 400);
    c.save();
    c.translate(width * 0.5, height * 0.96);
    c.scale(size, size);
    const bump = this.effect?.kind === 'bump' ? Math.max(0, 1 - (this.elapsed - this.effect.at) * 4) : 0;
    const shake = this.reduceEffects ? 0 : Math.sin(this.elapsed * 60) * bump * 0.026;
    c.rotate(this.lean * 0.092 + shake);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const alloy = paintGradient(c, 0, -89, 0, 28, [[0, '#697470'], [0.23, '#222e30'], [0.41, '#a49d7f'], [0.46, '#555d56'], [0.65, '#252d29'], [1, '#1b2020']]);
    const plastic = paintGradient(c, 0, -76, 0, 75, [[0, '#404b49'], [0.26, '#182525'], [0.82, '#0f1719'], [1, '#2a3028']]);
    const tank = [[-132, 111], [-106, 45], [-72, 17], [-43, 10], [43, 10], [72, 17], [106, 45], [132, 111]];
    polygon(c, tank, paintGradient(c, 0, 0, 0, 111, [[0, '#677571'], [0.15, '#303e3c'], [0.58, '#1b2729'], [1, '#11191a']]));
    stroke(c, [[-100, 45], [-67, 19], [-28, 15], [28, 15], [67, 19], [100, 45]], '#87917b', 2.5);

    for (const side of [-1, 1]) {
      const pair = (points) => points.map(([x, y]) => [side * x, y]);
      stroke(c, pair([[23, 22], [107, 8], [152, -21], [237, -27]]), '#0c1516', 23);
      stroke(c, pair([[23, 20], [106, 6], [152, -23], [237, -29]]), alloy, 14);
      stroke(c, pair([[147, -16], [183, -20], [213, -18], [268, -12]]), '#0c1012', 26);
      stroke(c, pair([[185, -24], [218, -23], [267, -17]]), '#414744', 17);
      for (let index = 0; index < 8; index += 1) {
        const x = 201 + index * 8.8;
        stroke(c, pair([[x, -30 + index * 0.72], [x - 2, -17 + index * 0.72]]), '#161d1c', 2.9);
      }
      stroke(c, pair([[158, -40], [208, -53], [265, -47]]), '#22282a', 7);
      stroke(c, pair([[158, -42], [208, -55], [265, -49]]), '#b5b6a3', 2);
      stroke(c, pair([[166, -36], [201, -87], [228, -105]]), '#182526', 8);
      stroke(c, pair([[167, -38], [199, -88], [225, -105]]), '#929785', 2.1);
      const mirror = pair([[197, -114], [206, -135], [250, -146], [286, -135], [289, -113], [270, -96], [223, -92]]);
      polygon(c, mirror, '#121b1c');
      const glass = pair([[205, -113], [212, -129], [251, -139], [279, -130], [282, -115], [267, -101], [224, -97]]);
      polygon(c, glass, paintGradient(c, 0, -141, 0, -96, [[0, '#83a9ad'], [0.49, '#b4ccbf'], [0.53, '#778b68'], [1, '#546750']]));
      c.save();
      path(c, glass);
      c.clip();
      polygon(c, pair([[212, -99], [262, -122], [271, -123], [263, -96]]), '#777d68');
      stroke(c, pair([[216, -101], [265, -121]]), '#cec899', 1.2);
      c.restore();

      const control = pair([[151, -45], [186, -44], [198, -32], [196, -12], [163, -8], [150, -21]]);
      polygon(c, control, plastic);
      polygon(c, pair([[168, -36], [180, -36], [180, -29], [168, -29]]), side === 1 ? '#ae4c41' : '#b0a994');
      ellipse(c, side * 153, -22, 2.8, 2.8, '#818b80');
    }

    const cluster = [[-88, 15], [-80, -33], [-65, -48], [-40, -52], [40, -52], [65, -48], [80, -33], [88, 15], [68, 30], [-68, 30]];
    polygon(c, cluster, plastic);
    stroke(c, [[-76, 4], [-69, -34], [-52, -45], [52, -45], [69, -34], [76, 4]], '#848d77', 2);
    const dial = [[-56, 10], [-51, -35], [50, -35], [56, 10], [47, 17], [-47, 17]];
    polygon(c, dial, '#10191a');
    const speed = this.phase === 'idle' ? 0 : this.velocity;
    c.textAlign = 'center';
    c.fillStyle = '#e6f6c2';
    c.font = '700 30px system-ui';
    c.fillText(String(Math.round(speed * 3.6)), -10, 3);
    c.fillStyle = '#b5c6ac';
    c.font = '600 8px system-ui';
    c.fillText('km/h', 29, 3);
    for (let segment = 0; segment < 12; segment += 1) {
      c.fillStyle = segment * 2.4 < speed ? (segment >= 9 ? '#e7b36a' : '#bbd584') : '#263c35';
      c.fillRect(-38 + segment * 6.4, -25, 4.8, 2.6);
    }
    c.restore();
  }

  drawEffect() {
    if (!this.effect) return;
    const age = this.elapsed - this.effect.at;
    if (age > 0.72) return;
    const c = this.context;
    const { width, height } = this;
    c.save();
    c.globalAlpha = 1 - age / 0.72;
    c.font = `800 ${Math.max(18, height * 0.062)}px system-ui`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = 3.3;
    c.strokeStyle = 'rgba(16,28,23,0.78)';
    c.fillStyle = this.effect.kind === 'bump' ? '#ffbb9a' : '#efffbb';
    const text = this.effect.kind === 'bump' ? '×' : `+${this.effect.points}`;
    const y = height * (0.50 - age * 0.13);
    c.strokeText(text, width * 0.5, y);
    c.fillText(text, width * 0.5, y);
    c.restore();
  }

  render() {
    if (!this.width || !this.height) return;
    const c = this.context;
    this.focal = Math.max(this.width * 0.29, this.height * 0.51);
    this.horizon = this.height * 0.37;
    this.originTurn = turnAt(this.distance);
    this.originHeight = groundAt(this.distance);
    this.heading = headingAt(this.distance);
    c.save();
    c.translate(this.width * 0.5, this.height * 0.5);
    c.rotate(this.reduceEffects ? 0 : this.lean * 0.027);
    c.translate(-this.width * 0.5, -this.height * 0.5);
    this.drawSky();
    this.drawRoad();
    this.drawRoadside();
    c.restore();
    this.drawCockpit();
    this.drawEffect();
  }
}
