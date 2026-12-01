const DRAW_DISTANCE = 260;
const CAMERA_NEAR = 2.4;
const CHECKPOINT_INTERVAL = 121;
const CHECKPOINT_POSITIONS = [0, -4.7, 4.7, 0, 4.7, -4.7, 0, -4.7, 4.7];
const TAU = Math.PI * 2;

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const courseAt = (z) => 21 * Math.sin(z / 125) + 11 * Math.sin(z / 51);
const headingAt = (z) => 21 / 125 * Math.cos(z / 125) + 11 / 51 * Math.cos(z / 51);
const noise = (seed) => {
  const sample = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return sample - Math.floor(sample);
};

function polygon(context, points, color) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function ellipse(context, x, y, radiusX, radiusY, color) {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU);
  context.fillStyle = color;
  context.fill();
}

function gradient(context, x0, y0, x1, y1, stops) {
  const paint = context.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) paint.addColorStop(offset, color);
  return paint;
}

export class BoatRide {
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
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.scenery = new Image();
    this.scenery.onload = () => this.render();
    this.scenery.src = new URL('./boat-scenery.webp', import.meta.url).href;
    this.resize = this.resize.bind(this);
    this.tick = this.tick.bind(this);
    this.reset();
    this.resize();
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
  }

  reset() {
    this.elapsed = 0;
    this.distance = 0;
    this.velocity = 14;
    this.position = 0;
    this.lean = 0;
    this.pitch = 0;
    this.manualSteering = 0;
    this.previousFrame = undefined;
    this.lastChange = '';
    this.gateIndex = 0;
    this.obstacleIndex = 0;
    this.score = 0;
    this.checkpoints = 0;
    this.passes = 0;
    this.bumps = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.effect = null;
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
      speed: this.phase === 'idle' ? 0 : Math.round(this.velocity * 3.6),
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  publish() {
    const stats = this.snapshot();
    const key = `${stats.phase}/${stats.remaining}/${stats.score}/${stats.speed}/${stats.streak}/${stats.bumps}/${Math.floor(stats.distance / 5)}`;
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

  getTarget() {
    const steering = this.getSteering?.();
    if (Number.isFinite(steering)) return clamp(steering, -1, 1);
    const lane = this.getLane?.();
    return Number.isFinite(lane) ? clamp(lane, -1, 1) : this.manualSteering;
  }

  gateAt(index) {
    return {
      z: 57 + CHECKPOINT_INTERVAL * index,
      x: CHECKPOINT_POSITIONS[index % CHECKPOINT_POSITIONS.length],
    };
  }

  obstacleAt(index) {
    const z = 34 + index * 49;
    const positions = [4.2, -2.3, 0, 4.9, -4.8, 2.6, 0, -4.9, 4.1];
    const drift = Math.sin(this.elapsed * 0.83 + index * 1.73) * 0.58;
    const nearestGate = this.gateAt(Math.max(0, Math.round((z - 57) / CHECKPOINT_INTERVAL)));
    let x = positions[index % positions.length];
    if (Math.abs(nearestGate.z - z) < 18 && Math.abs(nearestGate.x - x) < 3.4) {
      x = nearestGate.x < 0 ? 4.8 : -4.8;
    }
    return { x: x + drift, z, index };
  }

  signal(kind, points = 0) {
    const current = this.effect;
    if (kind !== 'pass' || !current || this.elapsed - current.at > 0.39) {
      this.effect = { kind, points, at: this.elapsed };
    }
    this.onSound?.(kind === 'bump' ? 'splash' : kind, this.snapshot());
  }

  advance(delta) {
    const steering = this.getTarget();
    const goal = steering * 6.45;
    this.position += (goal - this.position) * (1 - Math.exp(-3.85 * delta));
    this.lean += (steering - this.lean) * (1 - Math.exp(-4.6 * delta));
    const targetSpeed = 22 + Math.min(4, this.elapsed * 0.14);
    this.velocity += (targetSpeed - this.velocity) * (1 - Math.exp(-0.72 * delta));
    this.distance += this.velocity * delta;

    const gate = this.gateAt(this.gateIndex);
    if (this.distance + 6.3 >= gate.z) {
      this.gateIndex += 1;
      if (Math.abs(gate.x - this.position) <= 2.50) {
        this.checkpoints += 1;
        this.streak += 1;
        this.bestStreak = Math.max(this.streak, this.bestStreak);
        const points = 30 + Math.min(20, (this.streak - 1) * 5);
        this.score += points;
        this.signal('checkpoint', points);
      } else {
        this.streak = 0;
      }
    }

    const obstacle = this.obstacleAt(this.obstacleIndex);
    if (this.distance + 6.3 >= obstacle.z) {
      this.obstacleIndex += 1;
      if (Math.abs(obstacle.x - this.position) <= 1.90) {
        this.bumps += 1;
        this.streak = 0;
        this.velocity = Math.min(this.velocity, 10.2);
        this.signal('bump');
      } else {
        this.passes += 1;
        this.score += 10;
        this.signal('pass', 10);
      }
    }
  }

  tick(timestamp) {
    if (this.phase !== 'running') return;
    const frameTime = this.previousFrame === undefined ? 0 : (timestamp - this.previousFrame) / 1000;
    this.previousFrame = timestamp;
    const delta = clamp(frameTime, 0, Math.min(0.1, this.duration - this.elapsed));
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
    const density = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(width * density));
    this.canvas.height = Math.max(1, Math.round(height * density));
    this.context.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.render();
  }

  project(depth, lateral = 0, elevation = 0) {
    const scale = this.focal / Math.max(depth, CAMERA_NEAR);
    const curve = courseAt(this.distance + depth) - this.originCourse - this.heading * depth;
    return {
      x: this.width * 0.5 + scale * (curve + lateral - this.position),
      y: this.horizon + (3.15 - elevation) * scale,
      scale,
    };
  }

  islandWidth(side, z) {
    return 31 + 10 * Math.sin(z / 88 + side * 2.3) + 6 * Math.sin(z / 41 - side);
  }

  drawHorizon() {
    const context = this.context;
    const { width, height, heading, horizon } = this;
    const sky = gradient(context, 0, 0, 0, horizon, [[0, '#5e9ec4'], [0.72, '#b9d9e2'], [1, '#e7e5c6']]);
    context.fillStyle = sky;
    context.fillRect(-width * 0.18, -height * 0.13, width * 1.36, height * 0.74);
    if (this.scenery.complete && this.scenery.naturalWidth > 0) {
      const drawWidth = width * 1.19;
      context.drawImage(this.scenery, (width - drawWidth) * 0.5 - heading * width * 0.16, -height * 0.07, drawWidth, height * 0.60);
      return;
    }
    const sunX = width * 0.76;
    const sunY = height * 0.11;
    const sun = context.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.21);
    sun.addColorStop(0.05, 'rgba(255,251,212,0.94)');
    sun.addColorStop(1, 'rgba(255,251,212,0)');
    ellipse(context, sunX, sunY, height * 0.21, height * 0.21, sun);
    for (let layer = 0; layer < 3; layer += 1) {
      const ridge = [[-0.2 * width, horizon + height * 0.03]];
      for (let index = 0; index <= 30; index += 1) {
        const factor = index / 24 - 0.15;
        const relief = 0.075 * Math.abs(Math.sin(factor * (7 + layer * 1.2) - heading)) + 0.076 * noise(index + layer * 62);
        ridge.push([width * factor, horizon - height * (relief * (1 - layer * 0.18) + 0.051 - layer * 0.027)]);
      }
      ridge.push([width * 1.2, horizon + height * 0.03]);
      polygon(context, ridge, ['#89adad', '#729b9c', '#608988'][layer]);
    }
  }

  drawWater() {
    const context = this.context;
    const { width, height, horizon } = this;
    const water = gradient(context, 0, horizon - height * 0.015, 0, height, [
      [0, 'rgba(43,107,125,0)'], [0.095, '#428196'], [0.51, '#216d82'], [1, '#125063'],
    ]);
    context.fillStyle = water;
    context.fillRect(-width * 0.18, horizon - height * 0.015, width * 1.36, height * 0.78);

    const reflection = context.createRadialGradient(width * 0.67, horizon + height * 0.04, 0, width * 0.64, horizon + height * 0.10, width * 0.51);
    reflection.addColorStop(0, 'rgba(171,232,208,0.24)');
    reflection.addColorStop(1, 'rgba(171,232,208,0)');
    context.fillStyle = reflection;
    context.fillRect(-width * 0.18, horizon + height * 0.010, width * 1.36, height * 0.73);

    const spacing = 3.4;
    const start = Math.ceil((this.distance + 2.8) / spacing);
    const end = Math.ceil((this.distance + DRAW_DISTANCE) / spacing);
    for (let row = end; row >= start; row -= 1) {
      const position = row * spacing;
      const baseDepth = position - this.distance;
      const columns = baseDepth < 48 ? 9 : 6;
      const span = baseDepth < 48 ? 43 : 88;
      for (let column = 0; column < columns; column += 1) {
        const seed = row * 19 + column * 7.3;
        const lateral = (column + noise(seed)) * (span / columns) - span / 2;
        const depth = baseDepth + 2.4 * noise(seed + 1);
        const point = this.project(depth, lateral + Math.sin(this.elapsed * 0.67 + seed) * 0.26);
        const stretch = (0.31 + 1.9 * noise(seed + 2)) * point.scale;
        if (point.x - stretch > width + 20 || point.x + stretch < -20 || point.y > height + 15) continue;
        const sparkle = 0.085 + noise(seed + 5) * 0.25;
        const green = Math.abs(lateral - 4) < 8 ? '191,240,220' : '156,218,228';
        polygon(context, [
          [point.x - stretch, point.y], [point.x + stretch * 0.38, point.y - Math.min(stretch * 0.08, 3)],
          [point.x + stretch, point.y], [point.x + stretch * 0.15, point.y + Math.min(stretch * 0.04, 1.4)],
        ], `rgba(${green},${sparkle * clamp(point.scale / 2.6, 0.15, 1)})`);
      }
    }
  }

  drawBank() {
    const context = this.context;
    for (const side of [-1, 1]) {
      const start = Math.floor((this.distance + 4.8) / 7);
      const end = Math.ceil((this.distance + DRAW_DISTANCE) / 7);
      let far;
      for (let row = end; row >= start; row -= 1) {
        const z = row * 7;
        const depth = Math.max(4.8, z - this.distance);
        const shore = this.islandWidth(side, z);
        const edge = this.project(depth, side * shore);
        const outer = this.project(depth, side * (shore + 59), 0.28 + 3.2 * noise(row * 0.12 + side));
        const bankTop = this.project(depth, side * (shore + 2.2), 0.41);
        if (far) {
          const soften = clamp((depth - 50) / 225, 0, 0.66);
          context.globalAlpha = 1 - soften;
          polygon(context, [[edge.x, edge.y], [far.edge.x, far.edge.y], [far.top.x, far.top.y], [bankTop.x, bankTop.y]], row % 3 === 0 ? '#a0a07c' : '#969979');
          polygon(context, [[bankTop.x, bankTop.y], [far.top.x, far.top.y], [far.outer.x, far.outer.y], [outer.x, outer.y]], row % 3 === 0 ? '#648367' : '#597d66');
          context.globalAlpha = 1;
          const treeHeight = (2.3 + 4.8 * noise(row * 9 + side)) * edge.scale;
          if (row % 2 === 0 && edge.x > -treeHeight && edge.x < this.width + treeHeight) {
            const x = bankTop.x + edge.scale * side * 1.45;
            const y = bankTop.y - edge.scale * 0.45;
            ellipse(context, x, y, treeHeight * 0.33, treeHeight * 0.095, 'rgba(30,67,55,0.31)');
            for (let tier = 2; tier >= 0; tier -= 1) {
              const spread = treeHeight * (0.13 + tier * 0.045);
              polygon(context, [[x, y - treeHeight * (0.92 - 0.18 * tier)], [x + spread, y - treeHeight * (0.38 - tier * 0.16)], [x - spread, y - treeHeight * (0.38 - tier * 0.16)]], ['#416d55', '#3d6751', '#355b48'][tier]);
            }
          }
        }
        far = { edge, top: bankTop, outer };
      }
    }
  }

  drawBuoy(object, depth, lit = false) {
    const context = this.context;
    const point = this.project(depth, object.x);
    if (point.x < -40 || point.x > this.width + 40) return;
    const size = point.scale;
    const bob = Math.sin(this.elapsed * 2.5 + object.z) * 0.13 * size;
    const x = point.x;
    const y = point.y - bob;
    const color = lit ? '#ccfcaf' : object.x < 0 ? '#e07168' : '#4fc4a5';
    const dark = lit ? '#527865' : object.x < 0 ? '#973e44' : '#277c73';
    ellipse(context, x, point.y + size * 0.1, size * 0.72, size * 0.21, 'rgba(188,242,234,0.23)');
    const body = gradient(context, x - size * 0.46, y, x + size * 0.46, y, [[0, dark], [0.39, color], [1, dark]]);
    polygon(context, [[x - size * 0.43, y], [x - size * 0.38, y - size * 0.31], [x - size * 0.25, y - size * 0.70], [x + size * 0.25, y - size * 0.70], [x + size * 0.38, y - size * 0.31], [x + size * 0.43, y]], body);
    ellipse(context, x, y - size * 0.73, size * 0.25, size * 0.095, color);
    context.fillStyle = 'rgba(244,255,238,0.68)';
    context.fillRect(x - size * 0.31, y - size * 0.38, size * 0.62, Math.max(0.6, size * 0.12));
    if (lit) {
      context.fillStyle = '#e7ffcf';
      context.fillRect(x - size * 0.042, y - size * 2.12, Math.max(1, size * 0.084), size * 1.38);
      ellipse(context, x, y - size * 2.12, Math.max(1.2, size * 0.15), Math.max(1.2, size * 0.15), '#f1ffca');
    }
  }

  drawGate(gate, depth) {
    const context = this.context;
    const left = this.project(depth, gate.x - 2.60);
    const right = this.project(depth, gate.x + 2.60);
    const scale = left.scale;
    const height = scale * 2.22;
    const y = left.y;
    const paint = gradient(context, 0, y - height, 0, y, [[0, 'rgba(188,255,171,0.37)'], [1, 'rgba(188,255,171,0.035)']]);
    polygon(context, [[left.x, y], [left.x, y - height], [right.x, y - height], [right.x, y]], paint);
    context.beginPath();
    context.moveTo(left.x, y - height);
    context.quadraticCurveTo((left.x + right.x) * 0.5, y - height * 1.10, right.x, y - height);
    context.strokeStyle = '#ddffb6';
    context.lineWidth = Math.max(1, 0.11 * scale);
    context.stroke();
    const center = (left.x + right.x) * 0.5;
    polygon(context, [[center - scale * 0.39, y - height * 0.87], [center, y - height * 0.74], [center + scale * 0.39, y - height * 0.87], [center, y - height * 0.64]], '#eefed6');
    this.drawBuoy({ x: gate.x - 2.60, z: gate.z }, depth, true);
    this.drawBuoy({ x: gate.x + 2.60, z: gate.z }, depth, true);
  }

  drawObstacle(obstacle, depth) {
    const context = this.context;
    const point = this.project(depth, obstacle.x);
    const unit = point.scale;
    const x = point.x;
    const y = point.y + Math.sin(this.elapsed * 3 + obstacle.index) * unit * 0.15;
    ellipse(context, x, point.y, unit * 1.79, unit * 0.47, 'rgba(11,57,71,0.39)');
    ellipse(context, x, point.y + unit * 0.14, unit * 1.68, unit * 0.25, 'rgba(179,238,228,0.27)');
    const barrier = gradient(context, 0, y - unit * 0.84, 0, y + unit * 0.24, [[0, '#ffdc9a'], [0.35, '#f3a65a'], [1, '#a95144']]);
    polygon(context, [[x - unit * 1.58, y - unit * 0.02], [x - unit * 1.37, y - unit * 0.56], [x + unit * 1.15, y - unit * 0.92], [x + unit * 1.57, y - unit * 0.57], [x + unit * 1.42, y - unit * 0.21], [x - unit * 1.24, y + unit * 0.21]], barrier);
    for (let band = 0; band < 3; band += 1) {
      const stripe = x + (band - 1) * unit * 0.81;
      polygon(context, [[stripe - 0.23 * unit, y - (0.57 + band * 0.11) * unit], [stripe + 0.04 * unit, y - (0.61 + band * 0.11) * unit], [stripe + 0.34 * unit, y - (0.05 + band * 0.10) * unit], [stripe + 0.10 * unit, y - (0.01 + band * 0.10) * unit]], '#fff5d0');
    }
    ellipse(context, x + unit * 1.21, y - unit * 0.56, unit * 0.15, unit * 0.20, '#ffe0a8');
  }

  drawCourse() {
    const objects = [];
    const first = Math.ceil((this.distance + 6.1) / 28);
    for (let index = first; index < first + 9; index += 1) {
      const z = index * 28;
      objects.push({ z, x: -9 - noise(index) * 2, kind: 'buoy' });
      objects.push({ z: z + 1.65, x: 9 + noise(index + 17) * 2, kind: 'buoy' });
    }
    for (let index = this.gateIndex; index < this.gateIndex + 3; index += 1) {
      objects.push({ ...this.gateAt(index), kind: 'gate' });
    }
    for (let index = this.obstacleIndex; index < this.obstacleIndex + 6; index += 1) {
      objects.push({ ...this.obstacleAt(index), kind: 'obstacle' });
    }
    objects.sort((a, b) => b.z - a.z);
    for (const object of objects) {
      const depth = object.z - this.distance;
      if (depth > DRAW_DISTANCE || depth < CAMERA_NEAR) continue;
      if (object.kind === 'buoy') this.drawBuoy(object, depth);
      if (object.kind === 'gate') this.drawGate(object, depth);
      if (object.kind === 'obstacle') this.drawObstacle(object, depth);
    }
  }

  drawWake(context) {
    const wakeColor = gradient(context, 0, 10, 0, 118, [[0, 'rgba(233,255,251,0.88)'], [0.47, 'rgba(171,238,233,0.38)'], [1, 'rgba(172,242,228,0.02)']]);
    const turn = this.lean * 27;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 26, 11);
      context.quadraticCurveTo(side * 38 + turn * 0.3, 50, side * 93 + turn, 118);
      context.quadraticCurveTo(side * 52 + turn, 103, side * 18, 21);
      context.fillStyle = wakeColor;
      context.fill();
    }
    const thrust = gradient(context, 0, 19, 0, 116, [[0, 'rgba(238,255,248,0.83)'], [1, 'rgba(119,229,218,0.03)']]);
    polygon(context, [[-13, 15], [14, 15], [32 + turn, 119], [-36 + turn, 119]], thrust);
    if (this.reducedMotion) return;
    for (let index = 0; index < 31; index += 1) {
      const progress = (noise(index * 3.7) + this.elapsed * (0.72 + 0.21 * noise(index))) % 1;
      const side = index % 2 === 0 ? 1 : -1;
      const y = 13 + progress * 90;
      const x = side * (19 + progress * 62) + turn * progress + (noise(index * 8.8) - 0.5) * (14 + progress * 29);
      ellipse(context, x, y, 0.5 + noise(index + 123) * 2.3 + progress * 3.2, 0.7 + progress * 0.8, `rgba(226,255,246,${0.57 * (1 - progress)})`);
    }
  }

  drawBoat() {
    const context = this.context;
    const { width, height } = this;
    const unit = Math.min(width / 748, height / 398);
    context.save();
    context.translate(width * 0.5, height * 0.80 + this.pitch);
    context.scale(unit, unit);
    context.rotate(this.lean * 0.135);
    if (this.phase !== 'idle') this.drawWake(context);
    ellipse(context, 0, 10, 59, 17, 'rgba(13,48,60,0.29)');
    const hull = gradient(context, -48, 0, 48, 0, [[0, '#688f92'], [0.20, '#cceddf'], [0.53, '#f5f2d9'], [0.67, '#e2ead8'], [1, '#6b979b']]);
    const sidewall = gradient(context, 0, -107, 0, 37, [[0, '#eafce5'], [0.55, '#279193'], [1, '#12485b']]);
    polygon(context, [[0, -129], [-24, -105], [-43, -73], [-51, -12], [-48, 21], [-38, 33], [38, 33], [48, 21], [51, -12], [43, -73], [24, -105]], sidewall);
    polygon(context, [[0, -126], [-22, -104], [-39, -68], [-44, -15], [-41, 19], [-33, 25], [33, 25], [41, 19], [44, -15], [39, -68], [22, -104]], hull);
    const trim = gradient(context, 0, -117, 0, -8, [[0, '#95d1c0'], [1, '#307989']]);
    polygon(context, [[0, -118], [18, -96], [30, -63], [30, -54], [0, -64], [-30, -54], [-30, -63], [-18, -96]], trim);
    polygon(context, [[0, -112], [6, -96], [9, -69], [0, -65], [-9, -69], [-6, -96]], '#b9e6ce');
    const decking = gradient(context, -32, -75, 32, 25, [[0, '#b28e69'], [0.46, '#d7b68a'], [1, '#9c7e5e']]);
    polygon(context, [[-29, -54], [-35, -32], [-35, 17], [35, 17], [35, -32], [29, -54], [0, -62]], decking);
    context.lineWidth = 0.85;
    context.strokeStyle = 'rgba(87,57,41,0.52)';
    for (let rail = -3; rail <= 3; rail += 1) {
      context.beginPath();
      context.moveTo(rail * 9.3, -51 + Math.abs(rail) * 1.4);
      context.lineTo(rail * 9.8, 17);
      context.stroke();
    }
    const glass = gradient(context, 0, -68, 0, -32, [[0, '#76bbc4'], [0.37, '#276373'], [1, '#163f51']]);
    polygon(context, [[-36, -45], [-28, -57], [0, -70], [28, -57], [36, -45], [0, -49]], '#bdd9cc');
    polygon(context, [[-32, -46], [-25, -55], [0, -66], [25, -55], [32, -46], [0, -49]], glass);
    polygon(context, [[-20, -55], [0, -63], [17, -57], [0, -58]], 'rgba(227,255,251,0.52)');
    const furniture = gradient(context, -29, -16, 29, 11, [[0, '#173f4b'], [0.52, '#417682'], [1, '#163a49']]);
    polygon(context, [[-24, -2], [-27, -12], [-18, -27], [-8, -27], [-3, -12], [-6, -2]], furniture);
    polygon(context, [[4, -2], [3, -12], [10, -25], [22, -25], [28, -11], [24, -2]], furniture);
    polygon(context, [[-31, 14], [-31, 4], [-23, -1], [23, -1], [31, 4], [31, 14]], furniture);
    for (const side of [-1, 1]) {
      const x = side * 40;
      ellipse(context, x, 14, 2.8, 2.7, side === 1 ? '#6be8b8' : '#ff9f85');
      polygon(context, [[x - 2, -27], [x + 2, -27], [x + 1.4, -15], [x - 2.5, -15]], '#eff3d7');
    }
    polygon(context, [[-14, 23], [-12, 37], [-8, 41], [8, 41], [12, 37], [14, 23]], '#183e4e');
    polygon(context, [[-12, 22], [-8, 19], [8, 19], [12, 22], [10, 27], [-10, 27]], '#466c73');
    context.restore();
  }

  drawEffect() {
    if (!this.effect) return;
    const age = this.elapsed - this.effect.at;
    if (age >= 0.72) return;
    const context = this.context;
    const label = this.effect.kind === 'bump' ? '×' : `+${this.effect.points}`;
    context.save();
    context.globalAlpha = 1 - age / 0.72;
    context.font = `800 ${Math.max(19, this.height * 0.071)}px system-ui`;
    context.textAlign = 'center';
    context.lineJoin = 'round';
    context.lineWidth = 3.7;
    context.strokeStyle = 'rgba(14,58,74,0.88)';
    context.fillStyle = this.effect.kind === 'bump' ? '#ffd1a5' : '#edffd5';
    const y = this.height * (0.47 - age * 0.12);
    context.strokeText(label, this.width * 0.5, y);
    context.fillText(label, this.width * 0.5, y);
    if (this.effect.kind === 'bump' && !this.reducedMotion) {
      const unit = Math.min(this.width / 748, this.height / 398);
      for (let index = 0; index < 18; index += 1) {
        const side = index % 2 === 0 ? -1 : 1;
        const spread = 28 + age * (96 + 81 * noise(index * 2.8));
        const x = this.width * 0.5 + side * spread * unit;
        const dropY = this.height * 0.72 + unit * ((noise(index) - 0.5) * 35 - 96 * age + 139 * age ** 2);
        ellipse(context, x, dropY, unit * (1.7 + noise(index + 74) * 2.4), unit * (1.1 + noise(index + 17)), '#d6fcf5');
      }
    }
    context.restore();
  }

  render() {
    if (!this.width || !this.height) return;
    const context = this.context;
    this.pitch = this.reducedMotion || this.phase === 'idle' ? 0 : Math.sin(this.elapsed * 4.3) * Math.min(2.25, this.height * 0.005);
    this.focal = Math.max(this.width * 0.30, this.height * 0.62);
    this.horizon = this.height * 0.33 + this.pitch * 0.32;
    this.originCourse = courseAt(this.distance);
    this.heading = headingAt(this.distance);
    context.save();
    context.translate(this.width * 0.5, this.height * 0.5);
    context.rotate(this.reducedMotion ? 0 : this.lean * 0.020);
    context.translate(-this.width * 0.5, -this.height * 0.5);
    this.drawHorizon();
    this.drawWater();
    this.drawBank();
    this.drawCourse();
    context.restore();
    this.drawBoat();
    this.drawEffect();
  }
}
