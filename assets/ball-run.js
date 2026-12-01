const LANES = [-1, 0, 1];
const DEFAULT_DURATION = 45;
const PICKUP_LINE = 0.69;
const TAU = Math.PI * 2;
const COLORS = {
  lime: { light: '#f8ffd1', mid: '#d6ff5f', shade: '#476818', glyph: '#2c4315', rgb: '214,255,95' },
  cyan: { light: '#d7fdff', mid: '#54ddfc', shade: '#125c78', glyph: '#064154', rgb: '84,221,252' },
};

function polygon(context, points, fill) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
}

function ellipse(context, x, y, radiusX, radiusY, fill) {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU);
  context.fillStyle = fill;
  context.fill();
}

function gradient(context, x, y, radius, stops) {
  const fill = context.createRadialGradient(x, y, 0, x, y, radius);
  for (const [position, color] of stops) fill.addColorStop(position, color);
  return fill;
}

function drawGlyph(canvas, x, y, radius, color) {
  if (color === 'lime') {
    polygon(canvas, [[x, y - radius * 0.45], [x + radius * 0.39, y], [x, y + radius * 0.45], [x - radius * 0.39, y]], COLORS[color].glyph);
  } else {
    polygon(canvas, [[x, y - radius * 0.46], [x + radius * 0.44, y + radius * 0.34], [x - radius * 0.44, y + radius * 0.34]], COLORS[color].glyph);
  }
}

function planBalls(duration) {
  const introductoryLanes = [0, -1, 0, 1, 0];
  const schedule = [];
  const gates = duration >= 17 ? [0.25, 0.52, 0.79].map((fraction) => duration * fraction) : [];
  let index = 0;
  let color = 'lime';
  let hitAt = Math.min(2.65, duration * 0.75);
  let lane = 0;
  while (hitAt + 0.21 < duration) {
    if (hitAt > gates[0] - 0.85) {
      const gateTime = gates.shift();
      color = color === 'lime' ? 'cyan' : 'lime';
      schedule.push({ kind: 'gate', color, hitAt: gateTime, travel: 2.8, state: 'pending' });
      hitAt = gateTime + 1.04;
      continue;
    }
    const difficulty = hitAt / duration;
    const firstLane = introductoryLanes[index];
    if (firstLane !== undefined) {
      lane = firstLane;
    } else {
      const candidates = LANES.filter((candidate) => Math.abs(candidate - lane) <= 1);
      lane = candidates[Math.floor(Math.random() * candidates.length)];
    }
    const kind = index % 7 === 2 ? 'coin' : index % 7 === 3 ? 'ring' : 'ball';
    const wrongLanes = LANES.filter((candidate) => candidate !== lane);
    const wrongLane = kind === 'ball' && index >= 5 && index % 3 !== 0
      ? wrongLanes[Math.floor(Math.random() * wrongLanes.length)]
      : undefined;
    const travel = 2.65 - difficulty * 0.62;
    schedule.push({ kind, lane, wrongLane, color, hitAt, travel, state: 'pending' });
    hitAt += 1.26 - difficulty * 0.39 + Math.random() * 0.18;
    index += 1;
  }
  return schedule;
}

export class BallRun {
  constructor(canvas, { duration = DEFAULT_DURATION, getLane, onUpdate, onFinish, onSound } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.backdrop = document.createElement('canvas');
    this.backdropContext = this.backdrop.getContext('2d');
    this.duration = duration;
    this.getLane = getLane;
    this.onUpdate = onUpdate;
    this.onFinish = onFinish;
    this.onSound = onSound;
    this.phase = 'idle';
    this.frame = 0;
    this.lastUpdateKey = '';
    this.reduceEffects = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tick = this.tick.bind(this);
    this.resize = this.resize.bind(this);
    this.reset();
    this.resize();
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvas);
  }

  reset() {
    this.elapsed = 0;
    this.previousFrame = undefined;
    this.targetLane = 0;
    this.position = 0;
    this.score = 0;
    this.collected = 0;
    this.coins = 0;
    this.rings = 0;
    this.wrongHits = 0;
    this.playerColor = 'lime';
    this.streak = 0;
    this.bestStreak = 0;
    this.effects = [];
    this.balls = [];
    this.totals = { ball: 0, coin: 0, ring: 0 };
  }

  start(duration = this.duration) {
    cancelAnimationFrame(this.frame);
    this.duration = Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_DURATION;
    this.reset();
    this.balls = planBalls(this.duration);
    for (const { kind } of this.balls) {
      if (kind !== 'gate') this.totals[kind] += 1;
    }
    this.phase = 'running';
    this.lastUpdateKey = '';
    this.render();
    this.publish();
    if (this.phase === 'running') this.frame = requestAnimationFrame(this.tick);
  }

  setLane(lane) {
    if (LANES.includes(lane)) this.targetLane = lane;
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
    this.resizeObserver.disconnect();
    this.phase = 'destroyed';
  }

  snapshot() {
    return {
      remaining: Math.max(0, Math.ceil(this.duration - this.elapsed)),
      score: this.score,
      collected: this.collected,
      coins: this.coins,
      rings: this.rings,
      wrongHits: this.wrongHits,
      playerColor: this.playerColor,
      streak: this.streak,
      bestStreak: this.bestStreak,
      phase: this.phase,
      totalBalls: this.totals.ball,
      totalCoins: this.totals.coin,
      totalRings: this.totals.ring,
    };
  }

  publish(stats = this.snapshot()) {
    const key = `${stats.phase},${stats.remaining},${stats.score},${stats.streak},${stats.playerColor},${stats.wrongHits}`;
    if (key !== this.lastUpdateKey) {
      this.lastUpdateKey = key;
      this.onUpdate?.(stats);
    }
  }

  tick(now) {
    if (this.phase !== 'running') return;
    const delta = this.previousFrame === undefined ? 0 : Math.min(0.1, (now - this.previousFrame) / 1000);
    this.previousFrame = now;
    this.elapsed = Math.min(this.duration, this.elapsed + delta);
    this.setLane(this.getLane?.());
    this.position += (this.targetLane - this.position) * (1 - Math.exp(-15 * delta));

    for (const ball of this.balls) {
      if (ball.state !== 'pending') continue;
      const age = this.elapsed - ball.hitAt;
      if (ball.kind === 'gate') {
        if (age >= 0) {
          this.playerColor = ball.color;
          this.effects.push({ lane: this.position, born: this.elapsed, switchColor: ball.color });
          ball.state = 'collected';
          this.onSound?.('gate');
        }
      } else if (age >= -0.045 && Math.abs(this.position - ball.lane) <= 0.41) {
        this.collect(ball);
      } else if (age >= -0.045 && ball.wrongLane !== undefined && Math.abs(this.position - ball.wrongLane) <= 0.41) {
        ball.state = 'wrong';
        this.wrongHits += 1;
        this.streak = 0;
        this.effects.push({ lane: ball.wrongLane, born: this.elapsed, wrong: true });
        this.onSound?.('wrong');
      } else if (age > 0.14) {
        ball.state = 'missed';
        this.streak = 0;
      }
    }

    this.effects = this.effects.filter(({ born }) => this.elapsed - born < 0.62);
    if (this.elapsed >= this.duration) {
      this.phase = 'finished';
      this.render();
      const stats = this.snapshot();
      this.publish(stats);
      this.onFinish?.(stats);
      return;
    }
    this.render();
    this.publish();
    if (this.phase === 'running') this.frame = requestAnimationFrame(this.tick);
  }

  collect(ball) {
    ball.state = 'collected';
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (ball.kind === 'ball') this.collected += 1;
    if (ball.kind === 'coin') this.coins += 1;
    if (ball.kind === 'ring') this.rings += 1;
    const basePoints = { ball: 10, coin: 5, ring: 25 }[ball.kind];
    const points = basePoints + Math.min(10, 2 * Math.floor((this.streak - 1) / 3));
    this.score += points;
    this.effects.push({ lane: ball.lane, born: this.elapsed, points });
    this.onSound?.(ball.kind);
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.width = bounds.width;
    this.height = bounds.height;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.max(1, Math.round(this.width * ratio));
    const pixelsHigh = Math.max(1, Math.round(this.height * ratio));
    this.canvas.width = this.backdrop.width = pixelsWide;
    this.canvas.height = this.backdrop.height = pixelsHigh;
    this.context.setTransform(pixelsWide / this.width, 0, 0, pixelsHigh / this.height, 0, 0);
    this.backdropContext.setTransform(pixelsWide / this.width, 0, 0, pixelsHigh / this.height, 0, 0);
    this.drawBackdrop();
    this.render();
  }

  widthAt(depth) {
    return this.width * (0.042 + 0.49 * depth);
  }

  yAt(depth) {
    return this.height * (0.235 + 0.73 * depth);
  }

  xAt(lane, depth) {
    return this.width / 2 + this.widthAt(depth) * lane * (2 / 3);
  }

  drawBackdrop() {
    const canvas = this.backdropContext;
    const { width, height } = this;
    const center = width / 2;
    const horizon = this.yAt(0);
    const ground = canvas.createLinearGradient(0, 0, 0, height);
    ground.addColorStop(0, '#0b0d13');
    ground.addColorStop(0.27, '#18182b');
    ground.addColorStop(0.62, '#10121a');
    ground.addColorStop(1, '#090c11');
    canvas.fillStyle = ground;
    canvas.fillRect(0, 0, width, height);
    canvas.fillStyle = gradient(canvas, center, horizon, width * 0.58, [
      [0, 'rgba(118,97,216,0.37)'],
      [0.27, 'rgba(91,65,181,0.20)'],
      [1, 'rgba(42,33,83,0)'],
    ]);
    canvas.fillRect(0, 0, width, height);

    const ringRadius = Math.min(width * 0.22, height * 0.16);
    for (const [scale, color] of [[1, '#655a9a'], [1.19, '#423661'], [1.41, '#292440']]) {
      canvas.beginPath();
      canvas.arc(center, horizon, ringRadius * scale, Math.PI, TAU);
      canvas.lineWidth = 1;
      canvas.strokeStyle = color;
      canvas.stroke();
    }

    for (let index = 1; index < 120; index += 1) {
      const x = ((index * 1019) % 997) / 997 * width;
      const y = ((index * 863) % 991) / 991 * horizon;
      canvas.fillStyle = index % 14 === 0 ? '#a496e1' : '#3c3b54';
      canvas.fillRect(x, y, index % 14 === 0 ? 2 : 1, 1);
    }

    for (const direction of [-1, 1]) {
      const point = (x, y) => [center + direction * x * width, this.yAt(y)];
      polygon(canvas, [point(0.04, 0), point(0.13, -0.03), point(0.21, 0.01), point(0.38, -0.045), point(0.53, 0.02), point(0.53, 0.20)], '#18182a');
      polygon(canvas, [point(0.045, 0.016), point(0.23, 0.034), point(0.44, 0.08), point(0.53, 0.085), point(0.53, 1.2)], '#10131e');
      polygon(canvas, [point(0.070, 0.022), point(0.25, 0.062), point(0.41, 0.105), point(0.53, 0.15), point(0.53, 0.168), point(0.38, 0.116)], '#26213c');
      const pylon = [point(0.38, 0.032), point(0.38, -0.17), point(0.41, -0.203), point(0.43, -0.192), point(0.43, 0.034)];
      polygon(canvas, pylon, '#151727');
      canvas.beginPath();
      canvas.moveTo(...pylon[1]);
      canvas.lineTo(...pylon[2]);
      canvas.lineTo(...pylon[3]);
      canvas.strokeStyle = '#4b3e6e';
      canvas.stroke();
      for (let light = 0; light < 3; light += 1) {
        const [x, y] = point(0.417, -0.145 + light * 0.018);
        canvas.fillStyle = '#6955a1';
        canvas.fillRect(x, y, 2, 2);
      }
    }
  }

  drawTrack() {
    const canvas = this.context;
    const center = this.width / 2;
    const edges = (depth) => [center - this.widthAt(depth), center + this.widthAt(depth)];
    const near = 1.06;
    const top = this.yAt(0);
    const bottom = this.yAt(near);
    const [farLeft, farRight] = edges(0);
    const [nearLeft, nearRight] = edges(near);
    const surface = canvas.createLinearGradient(0, top, 0, bottom);
    surface.addColorStop(0, '#2e2940');
    surface.addColorStop(0.34, '#1e2230');
    surface.addColorStop(1, '#15191f');
    polygon(canvas, [[farLeft, top], [farRight, top], [nearRight, bottom], [nearLeft, bottom]], surface);

    const speed = 0.67 + 0.17 * this.elapsed / this.duration;
    const shift = (this.elapsed * speed) % 1;
    for (let index = 0; index < 14; index += 1) {
      const depth = ((index + shift) / 13) ** 2;
      const end = Math.min(1.06, depth + 0.009 + depth * 0.045);
      const [left, right] = edges(depth);
      const [leftEnd, rightEnd] = edges(end);
      polygon(canvas, [[left, this.yAt(depth)], [right, this.yAt(depth)], [rightEnd, this.yAt(end)], [leftEnd, this.yAt(end)]], 'rgba(146,151,189,0.055)');
      if (index % 3 === 0) {
        for (const direction of [-1, 1]) {
          const edge = center + direction * this.widthAt(depth);
          const edgeEnd = center + direction * this.widthAt(end);
          polygon(canvas, [[edge, this.yAt(depth)], [edge + direction * (2 + 7 * depth), this.yAt(depth)], [edgeEnd + direction * (2 + 7 * end), this.yAt(end)], [edgeEnd, this.yAt(end)]], '#4b3b70');
        }
      }
    }

    for (const direction of [-1, 1]) {
      canvas.beginPath();
      canvas.moveTo(center + direction * this.widthAt(0), top);
      canvas.lineTo(center + direction * this.widthAt(near), bottom);
      canvas.lineWidth = 1.25;
      canvas.strokeStyle = '#7862ba';
      canvas.stroke();
      for (let index = 0; index < 13; index += 1) {
        const start = ((index + shift) / 12) ** 2;
        const end = Math.min(1.06, ((index + shift + 0.57) / 12) ** 2);
        if (end <= start) continue;
        const startWidth = 0.35 + 1.1 * start;
        const endWidth = 0.35 + 1.1 * end;
        const startX = this.xAt(direction * 0.5, start);
        const endX = this.xAt(direction * 0.5, end);
        polygon(canvas, [[startX - startWidth, this.yAt(start)], [startX + startWidth, this.yAt(start)], [endX + endWidth, this.yAt(end)], [endX - endWidth, this.yAt(end)]], 'rgba(185,187,218,0.34)');
      }
    }

    for (const lane of LANES) {
      const x = this.xAt(lane, PICKUP_LINE);
      const y = this.yAt(PICKUP_LINE);
      const markerWidth = this.widthAt(PICKUP_LINE) * 0.26;
      polygon(canvas, [[x - markerWidth, y], [x, y - 6], [x + markerWidth, y], [x, y + 6]], 'rgba(192,196,231,0.15)');
    }
  }

  drawOrb(lane, depth, color, missed = false) {
    const canvas = this.context;
    const paint = COLORS[color];
    const ground = this.yAt(depth);
    const x = this.xAt(lane, depth);
    const radius = Math.min(this.width, this.height * 0.86) * (0.008 + depth * 0.053);
    const y = ground - radius * 1.24;
    if (missed) canvas.globalAlpha = Math.max(0, 0.48 - (depth - PICKUP_LINE) * 1.15);
    ellipse(canvas, x, ground, radius * 1.2, radius * 0.32, 'rgba(0,0,0,0.55)');
    ellipse(canvas, x, y, radius * 2.25, radius * 2.25, gradient(canvas, x, y, radius * 2.25, [
      [0, `rgba(${paint.rgb},0.47)`], [1, `rgba(${paint.rgb},0)`],
    ]));
    ellipse(canvas, x, y, radius, radius, gradient(canvas, x - radius * 0.24, y - radius * 0.36, radius * 1.45, [
      [0, paint.light], [0.45, paint.mid], [1, paint.shade],
    ]));
    canvas.beginPath();
    canvas.arc(x, y, radius * 0.8, Math.PI * 1.04, Math.PI * 1.72);
    canvas.strokeStyle = 'rgba(255,255,231,0.7)';
    canvas.lineWidth = Math.max(0.7, radius * 0.09);
    canvas.stroke();
    drawGlyph(canvas, x, y, radius, color);
    canvas.globalAlpha = 1;
  }

  drawCoin(lane, depth) {
    const canvas = this.context;
    const x = this.xAt(lane, depth);
    const radius = Math.min(this.width, this.height * 0.86) * (0.007 + depth * 0.045);
    const y = this.yAt(depth) - radius * 1.48;
    const faceWidth = radius * (0.73 + 0.23 * Math.cos(5 * this.elapsed));
    ellipse(canvas, x, y, radius * 2.6, radius * 2.6, gradient(canvas, x, y, radius * 2.6, [
      [0, 'rgba(255,180,65,0.5)'], [1, 'rgba(255,180,65,0)'],
    ]));
    ellipse(canvas, x + radius * 0.15, y, faceWidth, radius, '#bc671e');
    ellipse(canvas, x, y, faceWidth, radius, '#ffcc61');
    canvas.beginPath();
    canvas.ellipse(x, y, faceWidth * 0.78, radius * 0.8, 0, 0, TAU);
    canvas.lineWidth = Math.max(0.7, radius * 0.1);
    canvas.strokeStyle = '#ffe8aa';
    canvas.stroke();
    canvas.fillStyle = '#af6720';
    canvas.fillRect(x - faceWidth * 0.15, y - radius * 0.44, faceWidth * 0.3, radius * 0.88);
  }

  drawRing(lane, depth) {
    const canvas = this.context;
    const x = this.xAt(lane, depth);
    const radius = Math.min(this.width, this.height * 0.86) * (0.016 + depth * 0.090);
    const ground = this.yAt(depth);
    const y = ground - radius * 0.77;
    ellipse(canvas, x, ground, radius * 1.27, radius * 0.29, 'rgba(179,135,255,0.21)');
    ellipse(canvas, x, y, radius * 1.7, radius * 1.7, gradient(canvas, x, y, radius * 1.7, [
      [0, 'rgba(177,129,255,0.07)'], [0.56, 'rgba(177,129,255,0.35)'], [1, 'rgba(177,129,255,0)'],
    ]));
    canvas.beginPath();
    canvas.ellipse(x, y, radius, radius * 0.9, 0, 0, TAU);
    canvas.lineWidth = Math.max(1.2, radius * 0.13);
    canvas.strokeStyle = '#bd94fb';
    canvas.stroke();
    canvas.beginPath();
    canvas.ellipse(x, y, radius, radius * 0.9, 0, Math.PI * 1.07, Math.PI * 1.68);
    canvas.lineWidth = Math.max(0.8, radius * 0.06);
    canvas.strokeStyle = '#f9e8ff';
    canvas.stroke();
  }

  drawGate(depth, color) {
    const canvas = this.context;
    const paint = COLORS[color];
    const left = this.width / 2 - this.widthAt(depth);
    const right = this.width / 2 + this.widthAt(depth);
    const bottom = this.yAt(depth);
    const tall = this.height * (0.036 + 0.18 * depth);
    const portal = canvas.createLinearGradient(0, bottom - tall, 0, bottom);
    portal.addColorStop(0, `rgba(${paint.rgb},0.16)`);
    portal.addColorStop(0.56, `rgba(${paint.rgb},0.06)`);
    portal.addColorStop(1, `rgba(${paint.rgb},0.33)`);
    canvas.fillStyle = portal;
    canvas.fillRect(left, bottom - tall, right - left, tall);
    canvas.strokeStyle = `rgba(${paint.rgb},0.77)`;
    canvas.lineWidth = Math.max(0.8, 3 * depth);
    canvas.strokeRect(left, bottom - tall, right - left, tall);
    for (const lane of LANES) {
      const x = this.xAt(lane, depth);
      const y = bottom - tall * 0.71;
      const radius = (right - left) * 0.026;
      ellipse(canvas, x, y, radius * 0.8, radius * 0.8, paint.mid);
      drawGlyph(canvas, x, y, radius, color);
    }
  }

  drawPlayer() {
    const canvas = this.context;
    const paint = COLORS[this.playerColor];
    const radius = Math.min(this.width, this.height * 0.86) * 0.061;
    const ground = this.yAt(PICKUP_LINE);
    const x = this.xAt(this.position, PICKUP_LINE);
    const y = ground - radius * 1.02;
    const trail = canvas.createLinearGradient(0, ground, 0, ground + radius * 4.8);
    trail.addColorStop(0, `rgba(${paint.rgb},0.32)`);
    trail.addColorStop(1, `rgba(${paint.rgb},0)`);
    polygon(canvas, [[x - radius * 0.42, ground], [x + radius * 0.42, ground], [x + radius * 1.18, ground + radius * 4.8], [x - radius * 1.18, ground + radius * 4.8]], trail);
    ellipse(canvas, x, ground, radius * 1.35, radius * 0.29, 'rgba(0,0,0,0.7)');
    ellipse(canvas, x, y, radius * 2.24, radius * 2.24, gradient(canvas, x, y, radius * 2.24, [
      [0, `rgba(${paint.rgb},0.60)`], [1, `rgba(${paint.rgb},0)`],
    ]));
    ellipse(canvas, x, y, radius, radius, gradient(canvas, x - radius * 0.22, y - radius * 0.31, radius * 1.42, [
      [0, paint.light], [0.52, paint.mid], [1, paint.shade],
    ]));
    canvas.beginPath();
    canvas.arc(x, y, radius * 0.91, 0, TAU);
    canvas.lineWidth = Math.max(1.1, radius * 0.068);
    canvas.strokeStyle = paint.light;
    canvas.stroke();
    canvas.beginPath();
    canvas.ellipse(x, y, radius * 0.91, radius * 0.30, this.position * 0.23 - 0.33, 0, TAU);
    canvas.strokeStyle = paint.shade;
    canvas.stroke();
    drawGlyph(canvas, x, y, radius, this.playerColor);
  }

  drawEffects() {
    const canvas = this.context;
    for (const { lane, born, points, wrong, switchColor } of this.effects) {
      const age = (this.elapsed - born) / 0.62;
      const x = this.xAt(lane, PICKUP_LINE);
      const y = this.yAt(PICKUP_LINE) - Math.min(this.width, this.height * 0.86) * 0.10;
      canvas.globalAlpha = 1 - age;
      const color = wrong ? '#ff939d' : switchColor ? COLORS[switchColor].mid : '#ffd77b';
      if (!this.reduceEffects) {
        for (let index = 0; index < 8; index += 1) {
          const direction = index / 8 * TAU + born;
          const distance = 9 + age * (28 + (index % 3) * 10);
          const particleX = x + Math.cos(direction) * distance;
          const particleY = y + Math.sin(direction) * distance;
          ellipse(canvas, particleX, particleY, 2.4 - age, 2.4 - age, color);
        }
      }
      if (!switchColor) {
        canvas.fillStyle = color;
        canvas.textAlign = 'center';
        canvas.font = '700 18px system-ui, sans-serif';
        canvas.fillText(wrong ? '×' : `+${points}`, x, y - 20 - age * 30);
      }
      canvas.globalAlpha = 1;
    }
  }

  render() {
    if (!this.width || !this.height) return;
    const canvas = this.context;
    canvas.drawImage(this.backdrop, 0, 0, this.width, this.height);
    this.drawTrack();
    if (this.phase === 'idle') {
      this.drawGate(0.1, 'cyan');
      this.drawRing(1, 0.25);
      this.drawOrb(1, 0.44, 'cyan');
      this.drawOrb(0, 0.44, 'lime');
      this.drawCoin(-1, 0.55);
    } else {
      for (let index = this.balls.length - 1; index >= 0; index -= 1) {
        const ball = this.balls[index];
        const traveled = 1 + (this.elapsed - ball.hitAt) / ball.travel;
        if (ball.state === 'collected' || ball.state === 'wrong' || traveled <= 0) continue;
        const depth = PICKUP_LINE * traveled ** 1.74;
        if (depth >= 1.11) continue;
        if (ball.kind === 'ring') this.drawRing(ball.lane, depth);
        if (ball.kind === 'coin') this.drawCoin(ball.lane, depth);
        if (ball.kind === 'gate') this.drawGate(depth, ball.color);
        if (ball.kind === 'ball') {
          this.drawOrb(ball.lane, depth, ball.color, ball.state === 'missed');
          if (ball.wrongLane !== undefined) {
            const opposite = ball.color === 'lime' ? 'cyan' : 'lime';
            this.drawOrb(ball.wrongLane, depth, opposite, ball.state === 'missed');
          }
        }
      }
    }
    this.drawPlayer();
    this.drawEffects();
  }
}
