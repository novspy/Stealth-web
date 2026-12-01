import { BOARD_HALF_LENGTH, BOARD_HALF_WIDTH, drawGroundedSnowboarder, drawSkiAvatar } from './ski-avatar.js';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const DRAW_DISTANCE = 268;
const TRAFFIC_DRAW_DISTANCE = 168;
const TRAFFIC_POSE_COLUMNS = 4;
// Per tile: visible top, visible bottom, and the binding center in the source image.
const trafficPoseBounds = {
  traffic: [
    [8, 501, 147, 426], [20, 498, 148, 431], [61, 491, 134, 435], [63, 488, 139, 432],
    [12, 501, 181, 428], [19, 495, 162, 425], [67, 489, 154, 432], [69, 489, 172, 433],
  ],
  'traffic-carve': [
    [4, 502, 112, 432], [12, 498, 118, 439], [58, 495, 118, 443], [63, 497, 117, 441],
    [16, 494, 183, 428], [30, 494, 177, 429], [61, 493, 178, 439], [73, 493, 185, 440],
  ],
};
const CHAIR_SPACING = 31;
const LIFT_LANES = [-2.20, 2.20];
const LIFT_CLEAR_RADIUS = 5.2;
const LIFT_MAST_OFFSET = 7.65;
export const LIFT_TOWER_FRACTIONS = [0.165, 0.33, 0.50, 0.67, 0.835];
const liftCameras = {
  full: { scale: 0.147, lateral: 1.78, drop: 0.16, horizon: 0.315 },
  half: { scale: 0.268, lateral: 0.92, drop: 0.65, horizon: 0.360 },
};
const skiCameras = {
  legs: { distance: 0.72, eye: 1.84 },
  half: { distance: 4.7, eye: 3.8 },
  full: { distance: 8.7, eye: 5.15 },
};
const snowboardCameras = {
  legs: { distance: 2.62, eye: 1.87 },
  half: { distance: 3.93, eye: 3.46 },
  full: { distance: 5.5, eye: 3.45 },
};
const clamp = (value, lower, upper) => Math.min(upper, Math.max(lower, value));
const lerp = (a, b, factor) => a + (b - a) * factor;
const ease = (value) => value * value * (3 - 2 * value);
const treeSpecies = {
  pine: { crown: 0.40, width: 1 },
  birch: { crown: 0.63, width: 1.13 },
  mugo: { crown: 0.71, width: 0.98 },
};

function noise(value) {
  const seed = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return seed - Math.floor(seed);
}

function polygon(context, points, fill) {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) context.lineTo(points[index].x, points[index].y);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
}

function shape(context, coordinates, fill) {
  polygon(context, coordinates.map(([x, y]) => ({ x, y })), fill);
}

function ellipse(context, x, y, radiusX, radiusY, fill) {
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU);
  context.fillStyle = fill;
  context.fill();
}

function line(context, points, color, width) {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) context.lineTo(points[index].x, points[index].y);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function gradient(context, x, y, x2, y2, stops) {
  const fill = context.createLinearGradient(x, y, x2, y2);
  for (const [position, color] of stops) fill.addColorStop(position, color);
  return fill;
}

function pineSprite(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 174;
  canvas.height = 284;
  const context = canvas.getContext('2d');
  const base = 274;
  const spine = 87;
  const trunk = gradient(context, spine - 6, 0, spine + 7, 0, [[0, '#6c685e'], [0.5, '#55584e'], [1, '#26393b']]);
  shape(context, [[spine - 8, base], [spine - 2, 34], [spine + 3, 25], [spine + 7, base]], trunk);
  for (let tier = 20; tier >= 0; tier -= 1) {
    const y = 12 + tier * 11.4;
    for (const side of [-1, 1]) {
      const seed = variant * 89 + tier * 3.2 + side;
      const spread = (11 + 2.72 * tier) * (0.72 + noise(seed) * 0.47);
      const curl = 2 + noise(seed + 31) * 12;
      const tip = spine + spread * side;
      const upper = y - 3 + noise(seed + 15) * 8;
      const lower = y + 21 + tier * 0.14;
      const points = [
        [spine - side * 3, upper], [spine + side * spread * 0.29, y + curl * 0.40],
        [spine + side * spread * 0.71, y + curl * 0.58], [tip, y + curl],
        [spine + side * spread * 0.81, y + curl + 4], [spine + side * spread * 0.97, y + curl + 7],
        [spine + side * spread * 0.53, lower - 2], [spine + side * spread * 0.38, lower + 2],
        [spine + side * spread * 0.07, lower], [spine - side * 4, lower - 7],
      ];
      const lightness = 22 + noise(seed + 24) * 10 + (side < 0 ? 7 : 0);
      shape(context, points, `hsl(${165 + noise(seed + 3) * 20}, ${21 + noise(seed + 7) * 17}%, ${lightness}%)`);
      if (noise(seed + 10) > 0.20) {
        const cap = side < 0 ? '#d3e1e1' : '#bacfd4';
        shape(context, [[spine - side * 2, upper], [spine + side * spread * 0.36, y + curl * 0.31],
          [spine + side * spread * 0.69, y + curl * 0.50], [tip - side * 2, y + curl],
          [spine + side * spread * 0.83, y + curl + 2.5], [spine + side * spread * 0.62, y + curl + 4.4],
          [spine + side * spread * 0.43, y + curl + 4.4], [spine + side * spread * 0.14, y + curl + 6],
        ], cap);
        shape(context, [[spine + side * 2, upper + 1], [spine + side * spread * 0.35, y + curl * 0.34],
          [spine + side * spread * 0.72, y + curl * 0.55], [spine + side * spread * 0.52, y + curl + 3.4],
          [spine + side * spread * 0.22, y + curl + 2],
        ], 'rgba(246,250,244,0.68)');
      }
      for (let needle = 0; needle < 5; needle += 1) {
        const position = noise(seed + needle * 17);
        const x = spine + spread * side * position;
        const tipY = y + curl * position + 8 + noise(seed - needle * 18) * 6;
        line(context, [{ x, y: tipY }, { x: x + side * (3 + position * 5), y: tipY + 5 }], 'rgba(13,54,53,0.24)', 0.75);
      }
    }
  }
  return canvas;
}

export class SkiRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.viewMode = 'legs';
    this.liftView = 'legs';
    this.state = undefined;
    this.terrainCache = new Map();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.pines = [0, 1, 2].map(pineSprite);
    this.pictures = Object.fromEntries([
      'summit', 'forest', 'snow', 'pine', 'birch', 'mugo', 'gear-board', 'gear-skis', 'queue-board', 'queue-skis',
      'rider-board', 'rider-skis', 'board-downhill', 'traffic', 'traffic-carve',
    ].map((name) => {
      const image = new Image();
      image.onload = () => this.paint();
      image.src = new URL(`./ski-${name}.webp`, import.meta.url).href;
      return [name, image];
    }));
    this.resize = this.resize.bind(this);
    this.resize();
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
  }

  resize(entries) {
    const box = entries?.[0]?.contentRect;
    this.width = box?.width ?? this.canvas.clientWidth;
    this.height = box?.height ?? this.canvas.clientHeight;
    if (!this.width || !this.height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(this.width * ratio));
    this.canvas.height = Math.max(1, Math.round(this.height * ratio));
    this.context.setTransform(this.canvas.width / this.width, 0, 0, this.canvas.height / this.height, 0, 0);
    this.paint();
  }

  render(state) {
    this.state = state;
    this.paint();
  }

  setView(view) {
    if (!Object.hasOwn(skiCameras, view) || this.viewMode === view) return;
    this.viewMode = view;
    this.paint();
  }

  setLiftView(view) {
    if ((view !== 'legs' && !Object.hasOwn(liftCameras, view)) || this.liftView === view) return;
    this.liftView = view;
    if (this.isLift) this.paint();
  }

  destroy() {
    this.observer.disconnect();
    for (const image of Object.values(this.pictures)) image.onload = null;
    this.state = undefined;
  }

  course(z) {
    const remembered = this.terrainCache.get(z);
    if (remembered) return remembered;
    const distance = clamp(z, 0, this.state.totalDistance);
    const course = this.state.courseAt(distance);
    const terrain = { ...course, height: course.height + (distance - z) * 0.10 };
    this.terrainCache.set(z, terrain);
    return terrain;
  }

  rollerHeight(z, lateral) {
    let height = 0;
    for (const roller of this.rollers) {
      const length = Math.max(2, roller.length);
      const width = Math.max(1, roller.width);
      const along = Math.abs(z - roller.z) * 2 / length;
      const across = Math.abs(lateral - roller.x) * 2 / width;
      if (along < 1 && across < 1) {
        const rise = Math.cos(along * Math.PI / 2) ** 2;
        const crown = Math.cos(across * Math.PI / 2) ** 0.67;
        height = Math.max(height, rise * crown * Math.min(1.18, roller.height * 0.92));
      }
    }
    return height;
  }

  liftRig() {
    const { courseAt, totalDistance } = this.state;
    if (this.liftGeometry?.courseAt === courseAt && this.liftGeometry.totalDistance === totalDistance) return this.liftGeometry;
    const slope = 0.047;
    let leftEdge = Infinity;
    const steps = Math.ceil(totalDistance / 21);
    for (let index = 0; index <= steps; index += 1) {
      const z = totalDistance * index / steps;
      const course = courseAt(z);
      leftEdge = Math.min(leftEdge, course.center - course.halfWidth - z * slope);
    }
    const supports = [-11.2, ...LIFT_TOWER_FRACTIONS.map((fraction) => fraction * totalDistance), totalDistance + 11.2]
      .map((z, index, all) => {
        const terminal = index === 0 || index === all.length - 1;
        const height = this.course(z).height + (terminal ? 5.68 : 13.4);
        return { z, height, terminal };
      });
    this.liftGeometry = { courseAt, totalDistance, x: leftEdge - 9.25, slope, supports };
    return this.liftGeometry;
  }

  liftX(z) {
    const { x, slope } = this.liftRig();
    return x + slope * z;
  }

  liftCorridorClear(z, localX, crownRadius = 0) {
    if (z < -20 || z > this.state.totalDistance + 20) return true;
    const worldX = this.course(z).center + localX;
    const offset = worldX - this.liftX(z);
    const halfWidth = offset < 0 ? LIFT_CLEAR_RADIUS : LIFT_MAST_OFFSET + 1.95;
    return Math.abs(offset) >= halfWidth + Math.max(0, crownRadius);
  }

  configureLiftCamera(focal) {
    const { z, elapsed } = this.state;
    const sway = this.reducedMotion ? 0 : Math.sin(elapsed * 1.34) * 0.036;
    const shot = liftCameras[this.liftView];
    if (shot) {
      this.camera = {
        z: z + focal / (this.height * shot.scale),
        x: this.liftX(z) + LIFT_LANES[0] + shot.lateral + sway,
        height: this.elevationForCable(z) - shot.drop,
        slope: this.liftRig().slope - 0.031,
        horizon: this.height * shot.horizon,
        focal,
      };
      return;
    }
    this.camera = {
      z: z - 0.43,
      x: this.liftX(z) + LIFT_LANES[0] + 0.34 + sway,
      height: this.elevationForCable(z) - 2.23,
      slope: this.liftRig().slope - 0.066,
      horizon: this.height * 0.358,
      focal,
    };
  }

  configureFinishCamera() {
    const finish = this.state.totalDistance;
    const z = finish - 3.60;
    this.camera = {
      z,
      x: this.course(finish).center - 0.85,
      height: this.course(z).height + 1.97,
      slope: 0,
      horizon: this.height * 0.34,
      focal: this.width * 0.31,
    };
  }

  configureCamera() {
    const frame = this.state;
    this.isLift = frame.phase === 'lift';
    this.direction = this.isLift ? -1 : 1;
    if (this.isLift) {
      this.configureLiftCamera(Math.max(this.width * 0.435, this.height * 0.92));
      return;
    }
    if (frame.phase === 'finished') {
      this.configureFinishCamera();
      return;
    }
    const snowboarding = frame.equipment === 'snowboard';
    const field = snowboarding ? Math.min(this.width * 0.31, this.height * 0.71) : this.width * 0.31;
    const focal = Math.max(field, this.height * 0.66);
    const profiles = snowboarding ? snowboardCameras : skiCameras;
    const profile = profiles[this.viewMode];
    const target = skiCameras.full;
    const pullback = this.airPullback();
    const visualZ = frame.z - lerp(profile.distance, target.distance, pullback);
    const eye = lerp(profile.eye, target.eye, pullback);
    const here = this.course(visualZ);
    const ahead = this.course(visualZ + 14);
    const sweep = frame.airborne && !this.reducedMotion ? Math.sin(frame.yaw * RAD) * 0.13 : 0;
    const pitch = this.reducedMotion ? 0 : clamp(frame.pitch, -14, 14) * 0.0014;
    const bob = this.reducedMotion || frame.speed < 2 ? 0 : Math.sin(frame.elapsed * 7.8) * 0.024;
    const snowRise = snowboarding && !frame.airborne ? this.rollerHeight(frame.z, frame.x) : 0;
    this.camera = {
      z: visualZ,
      x: here.center + frame.x + bob * 2,
      height: here.height + eye + snowRise * 0.95 + frame.height * 0.26 + bob,
      slope: clamp((ahead.center - here.center) / 14 - frame.x * 0.018 + sweep, -0.62, 0.62),
      horizon: this.height * (0.34 + pitch),
      focal,
    };
  }

  airPullback() {
    if (!this.state.airborne) return 0;
    if (this.reducedMotion) return 1;
    const progress = this.state.airProgress;
    return ease(clamp(Math.min(progress / 0.19, (1 - progress) / 0.16), 0, 1));
  }

  project(z, local = 0, elevation = 0, withRoller = false) {
    const course = this.course(z);
    const { camera, direction } = this;
    const depth = (z - camera.z) * direction;
    const offset = (course.center + local - camera.x) * direction;
    const scale = camera.focal / Math.max(1.7, depth);
    const height = course.height + elevation + (withRoller ? this.rollerHeight(z, local) : 0);
    return {
      x: this.width * 0.5 + (offset - camera.slope * depth) * scale,
      y: camera.horizon + (camera.height - height) * scale,
      scale,
      depth,
    };
  }

  projectBoardPoint(along, side, elevation = 0) {
    const { z, x, stance, lean } = this.state;
    const center = this.course(z).center;
    const tangent = this.course(z + 0.5).center - this.course(z - 0.5).center;
    const heading = Math.atan(tangent + lean * 0.46 + (stance === 'left' ? -0.12 : 0.12));
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const at = z + along * cos - side * sin;
    const worldX = center + x + along * sin + side * cos;
    return this.project(at, worldX - this.course(at).center, elevation, true);
  }

  drawSnowboardShadow() {
    const { context, state } = this;
    const heightAboveSnow = this.snowboardClearance();
    const drift = heightAboveSnow * 0.30;
    const start = this.projectBoardPoint(0.14 - drift * 0.18, -0.04 + drift * 0.35);
    const end = this.projectBoardPoint(-1.31 - drift * 0.65, 1.12 + drift);
    const dx = (end.x - start.x) * 0.5;
    const dy = (end.y - start.y) * 0.5;
    context.save();
    context.transform(dx, dy, -dy * 0.36, dx * 0.36, start.x + dx, start.y + dy);
    const penumbra = context.createRadialGradient(-0.36, 0, 0.04, 0, 0, 1.08);
    penumbra.addColorStop(0, `rgba(55,88,116,${0.30 / (1 + heightAboveSnow * 0.38)})`);
    penumbra.addColorStop(0.50, `rgba(72,112,147,${0.19 / (1 + heightAboveSnow * 0.47)})`);
    penumbra.addColorStop(1, 'rgba(72,112,147,0)');
    context.fillStyle = penumbra;
    context.fillRect(-1.08, -1.08, 2.16, 2.16);
    context.restore();
    if (!state.airborne && state.height === 0) {
      this.drawSnowboardContact(0);
      if (state.speed > 4 && Math.abs(state.lean) > 0.16) this.drawSnowboardEdgeTrack();
    }
  }

  snowboardClearance() {
    const { state } = this;
    const roller = state.airborne ? this.rollerHeight(state.z, state.x) : 0;
    return Math.max(0, state.height - roller);
  }

  drawSnowboardContact(elevation) {
    for (const [spread, opacity] of [[1.5, 0.15], [1.13, 0.26]]) {
      const footprint = [];
      for (let index = 0; index < 16; index += 1) {
        const angle = index * TAU / 16;
        footprint.push(this.projectBoardPoint(
          Math.cos(angle) * (BOARD_HALF_LENGTH + (spread - 1) * 0.09),
          Math.sin(angle) * BOARD_HALF_WIDTH * spread + 0.022, elevation));
      }
      polygon(this.context, footprint, `rgba(35,63,85,${opacity})`);
    }
  }

  drawSnowboardEdgeTrack() {
    const { context, state } = this;
    const edge = Math.sign(state.lean) * BOARD_HALF_WIDTH;
    const points = [this.projectBoardPoint(-0.62, edge, 0.014),
      this.projectBoardPoint(-0.98, edge, 0.014),
      this.projectBoardPoint(-1.36, edge - state.lean * 0.10, 0.014)];
    const [tip, , tail] = points;
    const stroke = gradient(context, tip.x, tip.y, tail.x, tail.y, [
      [0, 'rgba(87,126,153,0.39)'], [1, 'rgba(87,126,153,0)'],
    ]);
    line(context, points, stroke, clamp(tip.scale * 0.028, 0.8, 2.8));
  }

  drawPanorama() {
    const { context, width, height, camera } = this;
    const sky = gradient(context, 0, 0, 0, camera.horizon + height * 0.18, [
      [0, '#387ca8'], [0.62, '#a5cadc'], [1, '#dce3dd'],
    ]);
    context.fillStyle = sky;
    context.fillRect(-width * 0.3, -height * 0.2, width * 1.6, height * 0.88);
    const near = this.course(this.state.z);
    const forestBlend = this.isLift ? near.treeBlend : Number(near.region === 'trees');
    const { summit, forest } = this.pictures;
    const summitReady = summit.complete && summit.naturalWidth > 0;
    const forestReady = forest.complete && forest.naturalWidth > 0;
    const summitPicture = summitReady ? summit : null;
    const forestPicture = forestReady ? forest : null;
    const preferred = forestBlend === 1 ? forestPicture : summitPicture;
    const alternate = forestBlend === 1 ? summitPicture : forestPicture;
    const picture = preferred ?? (this.isLift ? alternate : null);
    if (picture) {
      const backgroundWidth = width * 1.24;
      const offset = (width - backgroundWidth) * 0.5 - width * camera.slope * 0.13;
      const top = -height * 0.057;
      const backgroundHeight = camera.horizon + height * (this.isLift ? 0.27 : 0.205);
      context.drawImage(picture, offset, top, backgroundWidth, backgroundHeight);
      if (picture === summitPicture && forestPicture && forestBlend > 0 && forestBlend < 1) {
        context.save();
        context.globalAlpha *= forestBlend;
        context.drawImage(forestPicture, offset, top, backgroundWidth, backgroundHeight);
        context.restore();
      }
    } else {
      for (let layer = 0; layer < 3; layer += 1) {
        const points = [[-width * 0.18, camera.horizon + height * 0.18]];
        for (let index = 0; index <= 29; index += 1) {
          const position = (index / 23 - 0.15) * width;
          const relief = 0.055 + noise(index + layer * 25) * (0.14 - layer * 0.031);
          const y = camera.horizon + height * (layer * 0.027 - relief);
          points.push([position, y]);
          if (layer === 0 && index % 3 === 0) {
            shape(context, [[position - width * 0.03, y + height * 0.08], [position, y], [position + width * 0.044, y + height * 0.092], [position, y + height * 0.042]], 'rgba(238,245,239,0.68)');
          }
        }
        points.push([width * 1.18, camera.horizon + height * 0.18]);
        shape(context, points, ['#a5bfd0', '#8ca9b8', '#a8bfca'][layer]);
      }
    }
  }

  renderSnowTexture(points, depth, row) {
    const snow = this.pictures.snow;
    if (!(snow.complete && snow.naturalWidth) || depth > 45 || this.isLift) return;
    const context = this.context;
    const [nearLeft, nearRight, farRight, farLeft] = points;
    const top = Math.min(farLeft.y, farRight.y);
    const bottom = Math.max(nearLeft.y, nearRight.y);
    if (bottom - top < 1.3 || bottom < 0 || top > this.height) return;
    const imageHeight = snow.naturalHeight / 8;
    const offset = ((row % 8 + 8) % 8) * imageHeight;
    const alpha = 0.055 * clamp(1 - depth / 49, 0, 1);
    const triangle = (a, b, c, flip) => {
      context.save();
      polygon(context, [a, b, c], 'transparent');
      context.clip();
      context.globalAlpha = alpha;
      context.transform(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y, a.x, a.y);
      if (flip) {
        context.translate(1, 1);
        context.scale(-1, -1);
      }
      context.drawImage(snow, 0, offset, snow.naturalWidth, imageHeight, 0, 0, 1, 1);
      context.restore();
    };
    triangle(farLeft, farRight, nearLeft, false);
    triangle(nearRight, nearLeft, farRight, true);
  }

  liftTerrainOffset(z, localX, course = this.course(z)) {
    const shoulder = clamp((Math.abs(localX) - course.halfWidth) / 7.0, 0, 1);
    if (shoulder === 0) return 0;
    const offset = course.center + localX - this.liftX(z);
    const bank = clamp((Math.abs(offset) - 3.3) / 9.2, 0, 1);
    const steps = shoulder * shoulder * (3 - 2 * shoulder);
    const roll = 0.83 * Math.sin(z * 0.041 + offset * 0.116)
      + 0.58 * Math.sin(z * 0.093 - offset * 0.209) + 0.24 * Math.cos(z * 0.155 + offset * 0.29);
    const rise = 1.58 * Math.sin(offset * 0.057 + Math.sin(z * 0.024) * 0.68) + roll;
    return steps * (rise * bank + 0.19 * Math.sin(z * 0.067));
  }

  liftGround(z, worldX, clearance = 0, course = this.course(z)) {
    const localX = worldX - course.center;
    const elevation = this.liftTerrainOffset(z, localX, course);
    return { ...this.project(z, localX, elevation + clearance), elevation };
  }

  drawLiftSurfaceDetail(row, column, size, variant = 0) {
    const { context } = this;
    if (row.depth > 110) return;
    const seed = row.index * 10.12 + column * 3.7 + variant * 140.7;
    if (noise(seed + 13) < 0.22) return;
    const z = row.z + noise(seed + 17) * 3.1;
    if (this.camera.z - z < 2.6) return;
    const worldX = (column + noise(seed)) * size;
    const course = this.course(z);
    if (Math.abs(worldX - course.center) < course.halfWidth + 0.63) return;
    const drift = 0.23 + noise(seed + 4) ** 2 * (variant ? 1.75 : 3.73);
    const first = this.liftGround(z, worldX - drift, 0.018, course);
    const center = this.liftGround(z - 0.13 * drift, worldX, 0.025);
    const end = this.liftGround(z + 0.10 + drift * 0.034, worldX + drift * 0.82, 0.025);
    const shade = this.liftGround(z + 0.22 + drift * 0.14 + noise(seed + 31) * 0.14, worldX + drift * 0.24, 0.016);
    if (Math.max(first.x, end.x) < -5 || Math.min(first.x, end.x) > this.width + 5 || first.y > this.height + 11) return;
    const strength = clamp((113 - row.depth) / 100, 0, 1) * (variant ? 0.56 : 1);
    const glint = gradient(context, first.x, first.y, end.x, end.y, [
      [0, 'rgba(120,160,184,0)'], [0.36, `rgba(116,155,180,${0.21 * strength})`], [1, 'rgba(120,160,184,0)'],
    ]);
    polygon(context, [first, center, end, shade], glint);
    line(context, [first, center, end], `rgba(247,252,249,${0.36 * strength})`, Math.min(1.23, Math.max(0.60, center.scale * 0.036)));
  }

  drawLiftTerrain() {
    const { context, width, height, camera } = this;
    const mistTop = camera.horizon - height * 0.15;
    const floor = gradient(context, 0, mistTop, 0, height, [
      [0, 'rgba(216,232,235,0)'], [0.16, 'rgba(221,235,241,0.43)'], [0.47, '#d8e8ee'], [1, '#e0ecf1'],
    ]);
    context.fillStyle = floor;
    context.fillRect(-width * 0.16, mistTop, width * 1.32, height + 10);

    const across = 6.6;
    const spacing = 4.0;
    const nearest = 1.74;
    const first = Math.floor((camera.z - DRAW_DISTANCE) / spacing);
    const end = Math.ceil((camera.z - nearest) / spacing);
    const makeRow = (z, index) => {
      const depth = camera.z - z;
      const center = camera.x - camera.slope * depth;
      const extent = 8 + (depth + spacing) * (width * 0.61) / camera.focal;
      const course = this.course(z);
      return {
        z, index, depth, course, columns: new Map(),
        first: Math.floor((center - extent) / across),
        last: Math.ceil((center + extent) / across),
        runLeft: this.project(z, -course.halfWidth),
        runRight: this.project(z, course.halfWidth),
      };
    };
    const color = (value) => `rgb(${value - 7},${value},${value + 7})`;
    const vertex = (row, column) => {
      if (!row.columns.has(column)) {
        const worldX = column * across;
        const detail = this.liftGround(row.z, worldX, 0, row.course);
        const localX = worldX - row.course.center;
        const slope = (this.liftTerrainOffset(row.z, localX + 1.4, row.course) - this.liftTerrainOffset(row.z, localX - 1.4, row.course)) / 2.8;
        const other = this.course(row.z + 1.35);
        const grade = (this.liftTerrainOffset(row.z + 1.35, worldX - other.center, other) - detail.elevation) / 1.35;
        const soft = 1.7 * Math.sin(column * 0.27 + row.z * 0.076) + 1.31 * Math.cos(row.z * 0.071 - column * 0.43);
        const shade = clamp(233.5 + slope * 25 - grade * 10 + soft - row.depth * 0.047, 210, 244);
        row.columns.set(column, { ...detail, shade });
      }
      return row.columns.get(column);
    };
    let previous;
    for (let index = first; index <= end + 1; index += 1) {
      const z = index > end ? camera.z - nearest : index * spacing;
      if (camera.z - z <= nearest && index <= end) continue;
      const row = makeRow(z, index);
      if (previous) {
        context.globalAlpha = clamp((DRAW_DISTANCE - row.depth) / 53, 0.025, 1);
        for (let column = Math.min(previous.first, row.first); column < Math.max(previous.last, row.last); column += 1) {
          const a = vertex(previous, column);
          const b = vertex(previous, column + 1);
          const c = vertex(row, column + 1);
          const d = vertex(row, column);
          const left = (a.shade + d.shade) * 0.5;
          const right = (b.shade + c.shade) * 0.5;
          const coat = row.depth < 105 && Math.abs(left - right) > 0.85
            ? gradient(context, (a.x + d.x) * 0.5, 0, (b.x + c.x) * 0.5, 0, [[0, color(left)], [1, color(right)]])
            : color((left + right) * 0.5);
          polygon(context, [a, b, c, d], coat);
        }
        const piste = [row.runLeft, row.runRight, previous.runRight, previous.runLeft];
        const runShade = clamp(241 - row.depth * 0.058, 221, 241);
        polygon(context, piste, `rgb(${runShade - 3},${runShade + 2},${runShade + 8})`);
        context.globalAlpha = 1;
        for (let column = row.first; column < row.last; column += 1) {
          this.drawLiftSurfaceDetail(row, column, across);
          if (row.depth < 68) this.drawLiftSurfaceDetail(row, column, across, 1);
          if (row.depth < 45) this.drawLiftSurfaceDetail(row, column, across, 2);
        }
      }
      previous = row;
    }
  }

  drawLiftGroundContact(z, worldX, width, length, shadowSize) {
    const { context } = this;
    const near = this.liftGround(z, worldX, 0.026);
    const start = this.liftGround(z + 0.10, worldX - width * 0.31, 0.036);
    const end = this.liftGround(z - length * 0.75, worldX + length, 0.036);
    const outer = this.liftGround(z - length * 0.74 - width * 0.65, worldX + length * 0.74, 0.036);
    const far = this.liftGround(z - width * 0.51, worldX + width * 0.39, 0.036);
    const shadow = gradient(context, near.x, near.y, end.x, end.y, [
      [0, 'rgba(74,112,137,0.36)'], [0.56, 'rgba(91,130,154,0.29)'], [1, 'rgba(91,130,154,0.04)'],
    ]);
    polygon(context, [start, near, end, outer, far], shadow);
    const radius = Math.max(2, near.scale * shadowSize);
    const contact = context.createRadialGradient(near.x, near.y, 0, near.x, near.y, radius);
    contact.addColorStop(0, 'rgba(56,90,111,0.43)');
    contact.addColorStop(0.57, 'rgba(72,111,137,0.20)');
    contact.addColorStop(1, 'rgba(113,149,170,0)');
    ellipse(context, near.x, near.y, radius, Math.max(0.8, radius * 0.32), contact);
  }

  drawSnow() {
    if (this.isLift) {
      this.drawLiftTerrain();
      return;
    }
    const { context, width, height, camera, direction } = this;
    const floor = gradient(context, 0, camera.horizon + height * 0.023, 0, camera.horizon + height * 0.16, [
      [0, 'rgba(214,231,237,0)'], [1, '#c7dbe6'],
    ]);
    context.fillStyle = floor;
    context.fillRect(-width * 0.22, camera.horizon + height * 0.02, width * 1.44, height);
    const spacing = this.isLift ? 4.1 : 2.8;
    const bound = Math.floor(camera.z / spacing);
    const far = Math.ceil(DRAW_DISTANCE / spacing);
    const nearest = 1.72;
    let last;
    for (let index = far; index >= -1; index -= 1) {
      const z = index < 0 ? camera.z + direction * nearest : (bound + index * direction) * spacing + direction * 1.2;
      const depth = (z - camera.z) * direction;
      if (index >= 0 && depth <= nearest) continue;
      const course = this.course(z);
      const edge = course.halfWidth;
      const row = Math.round(z / spacing);
      const crossSlope = Math.sin(z / 42) * 0.37;
      const left = this.project(z, -edge, 0, true);
      const right = this.project(z, edge, 0, true);
      const outerLeft = this.project(z, -edge - 25 - noise(row + 14) * 3, 0.70 + crossSlope);
      const outerRight = this.project(z, edge + 25 + noise(row + 361) * 3, 0.70 - crossSlope);
      if (last) {
        const shadeRow = Math.floor(z / 22);
        const shadow = lerp(noise(shadeRow), noise(shadeRow + 1), z / 22 - shadeRow) * 5;
        const shade = clamp(239 - depth * 0.13 - shadow, 204, 238);
        const bank = course.region === 'trees' ? 13 : 8;
        const track = `rgb(${shade - 7},${shade + 1},${Math.min(254, shade + 10)})`;
        polygon(context, [outerLeft, left, last.left, last.outerLeft], `rgb(${shade - 18 - bank},${shade - 7},${shade + 7})`);
        polygon(context, [right, outerRight, last.outerRight, last.right], `rgb(${shade - 17 - bank},${shade - 7},${shade + 7})`);
        const strip = [left, right, last.right, last.left];
        polygon(context, strip, track);
        this.renderSnowTexture(strip, depth, row);
        if (depth < 74) {
          const sideFalloff = course.region === 'trees' ? 1.7 : 2.3;
          for (const side of [-1, 1]) {
            const nearEdge = this.project(z, side * (edge - sideFalloff));
            const farEdge = this.project(last.z, side * (last.edge - sideFalloff));
            polygon(context, side < 0 ? [left, nearEdge, farEdge, last.left] : [nearEdge, right, last.right, farEdge], 'rgba(168,196,211,0.12)');
          }
        }
      }
      last = { left, right, outerLeft, outerRight, z, edge };
    }
  }

  drawCorduroy() {
    const { context, camera, direction } = this;
    const depths = this.isLift ? [16, 26, 45, 70, 103] : [1.72, 2.8, 5.1, 8.1, 13, 20, 31, 48, 76, 116];
    const lineSpacing = this.isLift ? 0.033 : 0.023;
    for (let index = -40; index <= 40; index += 1) {
      const fraction = index * lineSpacing;
      if (Math.abs(fraction) > 0.94) continue;
      const points = [];
      for (const depth of depths) {
        const z = camera.z + depth * direction;
        const course = this.course(z);
        const lateral = fraction * course.halfWidth;
        const point = this.project(z, lateral, 0.012, true);
        points.push(point);
      }
      line(context, points, index % 4 ? 'rgba(117,153,176,0.125)' : 'rgba(249,253,250,0.39)', index % 4 ? 0.72 : 0.92);
    }
  }

  drawRoller(roller) {
    const { context } = this;
    const swath = roller.width * 0.5;
    const length = roller.length * 0.5;
    const near = this.camera.z + 1.72;
    for (let row = 7; row >= -7; row -= 1) {
      const nextZ = roller.z + (row + 1) / 7 * length;
      if (nextZ <= near) break;
      const z = Math.max(near, roller.z + row / 7 * length);
      const left = this.project(z, roller.x - swath * 0.96, 0.01, true);
      const right = this.project(z, roller.x + swath * 0.96, 0.01, true);
      for (let column = -4; column < 4; column += 1) {
        const side = column / 4 * swath * 0.95;
        const end = (column + 1) / 4 * swath * 0.95;
        const a = this.project(z, roller.x + side, 0.025, true);
        const b = this.project(z, roller.x + end, 0.025, true);
        const c = this.project(nextZ, roller.x + end, 0.025, true);
        const d = this.project(nextZ, roller.x + side, 0.025, true);
        const ridge = Math.abs(column + 0.5) < 3;
        const tint = row < -2 ? 'rgba(236,248,251,0.63)' : row > 2 ? 'rgba(140,175,200,0.29)' : 'rgba(224,241,246,0.41)';
        polygon(context, [a, b, c, d], ridge ? tint : 'rgba(218,232,239,0.31)');
      }
      if (row === 0 && z === roller.z) line(context, [left, right], 'rgba(245,250,249,0.72)', Math.max(0.6, left.scale * 0.017));
    }
  }

  drawPine(object) {
    const { context, width, height } = this;
    const speciesRoll = noise(object.seed + 17.2);
    const species = speciesRoll < 0.49 ? 'pine' : speciesRoll < 0.77 ? 'birch' : 'mugo';
    const form = treeSpecies[species];
    if (!this.liftCorridorClear(object.z, object.x, object.height * form.crown)) return;
    const worldX = this.course(object.z).center + object.x;
    const base = this.isLift ? this.liftGround(object.z, worldX) : this.project(object.z, object.x);
    const tall = base.scale * object.height * (species === 'mugo' ? 0.58 : 1);
    const generated = this.pictures[species];
    const useGenerated = generated.complete && generated.naturalWidth && generated.naturalHeight;
    const sprite = useGenerated ? generated : this.pines[Math.floor(noise(object.seed + 7) * this.pines.length)];
    const ratio = useGenerated ? generated.naturalWidth / generated.naturalHeight : sprite.width / sprite.height;
    const wide = tall * ratio * form.width * (0.87 + noise(object.seed + 431) * 0.30);
    if (base.x < -wide || base.x > width + wide || base.y - tall > height + 12) return;
    if (this.isLift && tall > 5) {
      this.drawLiftGroundContact(object.z, worldX, object.height * 0.27, object.height * 0.41, object.height * 0.135);
    } else if (tall > 6) {
      const shadow = gradient(context, base.x - wide * 0.18, base.y, base.x + wide * 0.80, base.y + tall * 0.12, [
        [0, 'rgba(81,121,154,0.36)'], [1, 'rgba(87,130,156,0)'],
      ]);
      shape(context, [[base.x - wide * 0.18, base.y - 1.3], [base.x + wide * 0.17, base.y - 2], [base.x + wide * 0.88, base.y + tall * 0.12], [base.x + wide * 0.56, base.y + tall * 0.135], [base.x + wide * 0.25, base.y + tall * 0.107]], shadow);
    }
    context.globalAlpha = 1 - clamp((base.depth - 55) / 320, 0, 0.48);
    if (useGenerated && noise(object.seed + 2.73) > 0.54) {
      context.save();
      context.translate(base.x * 2, 0);
      context.scale(-1, 1);
      context.drawImage(sprite, base.x - wide / 2, base.y - tall, wide, tall + 1);
      context.restore();
    } else {
      context.drawImage(sprite, base.x - wide / 2, base.y - tall, wide, tall + 1);
    }
    context.globalAlpha = 1;
  }

  drawBox(object) {
    const { context } = this;
    const long = object.length / 2;
    const wide = Math.max(0.38, object.width) / 2;
    const high = Math.max(0.18, object.height);
    const z = object.z;
    const x = object.x;
    const face = (along, side, elevation) => this.project(z + along * long, x + side * wide, elevation);
    const nearLeft = face(-1, -1, high);
    const nearRight = face(-1, 1, high);
    const farLeft = face(1, -1, high);
    const farRight = face(1, 1, high);
    const floorLeft = face(-1, -1, 0);
    const floorRight = face(-1, 1, 0);
    polygon(context, [nearLeft, farLeft, face(1, -1, 0), floorLeft], '#53748a');
    polygon(context, [nearRight, farRight, face(1, 1, 0), floorRight], '#416277');
    polygon(context, [nearLeft, nearRight, floorRight, floorLeft], '#2d5067');
    const steel = gradient(context, nearLeft.x, nearLeft.y, nearRight.x + 3, nearRight.y - 1, [[0, '#b5c9d0'], [0.31, '#8faebb'], [0.71, '#dce6e8'], [1, '#a0b9c2']]);
    polygon(context, [nearLeft, farLeft, farRight, nearRight], steel);
    const trim = Math.max(0.7, nearLeft.scale * 0.044);
    line(context, [nearLeft, farLeft], '#f4f6ef', trim);
    line(context, [nearRight, farRight], '#dcebef', trim);
    line(context, [nearLeft, nearRight], '#d99457', Math.max(1, trim * 2.1));
    for (let tick = -1; tick <= 1; tick += 1) {
      const joint = face(tick * 0.43, -1, high * 0.98);
      const seam = face(tick * 0.43, 1, high * 0.98);
      line(context, [joint, seam], 'rgba(48,86,110,0.22)', Math.max(0.6, trim * 0.43));
    }
  }

  drawRail(object) {
    const { context } = this;
    const length = object.length / 2;
    const high = Math.max(0.34, object.height);
    const gauge = Math.max(0.09, Math.min(0.146, object.width * 0.2));
    const far = this.project(object.z + length, object.x, high * 1.08);
    const near = this.project(object.z - length, object.x, high * 0.93);
    for (const portion of [-0.74, 0.0, 0.75]) {
      const z = object.z + portion * length;
      const stand = this.project(z, object.x);
      const top = this.project(z, object.x, high);
      line(context, [stand, top], '#517182', Math.max(1, top.scale * 0.11));
      ellipse(context, stand.x + stand.scale * 0.14, stand.y, Math.max(0.8, stand.scale * 0.30), Math.max(0.4, stand.scale * 0.11), 'rgba(83,130,153,0.22)');
    }
    context.lineCap = 'round';
    line(context, [far, near], '#335c76', Math.max(1.5, near.scale * gauge * 1.76));
    line(context, [far, near], '#8eb3c3', Math.max(0.7, near.scale * gauge * 0.92));
    line(context, [{ x: far.x, y: far.y - 0.55 }, { x: near.x, y: near.y - 0.9 }], 'rgba(235,246,240,0.91)', Math.max(0.5, near.scale * gauge * 0.37));
    context.lineCap = 'butt';
  }

  elevationForCable(z) {
    const { supports } = this.liftRig();
    for (let index = 1; index < supports.length; index += 1) {
      const start = supports[index - 1];
      const end = supports[index];
      if (z <= end.z || index === supports.length - 1) {
        const length = end.z - start.z;
        const offset = clamp((z - start.z) / length, 0, 1);
        const sag = Math.min(1.85, length * 0.0105) * 4 * offset * (1 - offset);
        return lerp(start.height, end.height, offset) - sag;
      }
    }
    return supports.at(-1).height;
  }

  cablePoint(z, lane = 0, drop = 0) {
    const course = this.course(z);
    return this.project(z, this.liftX(z) - course.center + lane, this.elevationForCable(z) - course.height - drop);
  }

  drawCable() {
    const { camera, direction, context } = this;
    const { supports } = this.liftRig();
    const out = supports[0].z;
    const end = supports.at(-1).z;
    const depths = supports.map(({ z }) => (z - camera.z) * direction);
    for (let depth = DRAW_DISTANCE; depth > 3.3; depth -= 4.2) depths.push(depth);
    depths.push(3.3);
    depths.sort((a, b) => b - a);
    context.lineCap = 'round';
    for (const lane of LIFT_LANES) {
      let far;
      for (const depth of depths) {
        const z = camera.z + depth * direction;
        if (depth < 3.3 || depth > DRAW_DISTANCE || z < out - 0.01 || z > end + 0.01) continue;
        const near = this.cablePoint(z, lane);
        if (far) {
          const gauge = clamp(near.scale * 0.037, 0.68, 3.2);
          line(context, [far, near], '#38515e', gauge);
          line(context, [{ x: far.x, y: far.y - 0.31 }, { x: near.x, y: near.y - 0.31 }], 'rgba(200,219,222,0.63)', Math.max(0.45, gauge * 0.28));
        }
        far = near;
      }
    }
    context.lineCap = 'butt';
  }

  drawTower({ z, height }) {
    const { context } = this;
    const course = this.course(z);
    const cableX = this.liftX(z) - course.center;
    const x = cableX + LIFT_MAST_OFFSET;
    const mastX = course.center + x;
    const ground = (depth, lateral, clearance = 0) => {
      if (this.isLift) return this.liftGround(z + depth, mastX + lateral, clearance);
      return this.project(z + depth, mastX + lateral - this.course(z + depth).center, clearance);
    };
    const base = ground(0, 0, 0.40);
    const head = height - course.height - 0.57;
    const top = this.project(z, x, head);
    const scale = top.scale;
    if (base.x < -scale * 10 || base.x > this.width + scale * 10) return;
    if (this.isLift) this.drawLiftGroundContact(z, mastX, 1.7, 7.2, 1.25);
    const slab = [[-0.96, -0.70], [-0.96, 0.70], [0.96, 0.70], [0.96, -0.70]];
    const padTop = slab.map(([along, lateral]) => ground(along, lateral, 0.41));
    const padBottom = slab.map(([along, lateral]) => ground(along, lateral, 0.045));
    polygon(context, [padTop[0], padTop[1], padBottom[1], padBottom[0]], '#829aa9');
    polygon(context, [padTop[1], padTop[2], padBottom[2], padBottom[1]], '#7b909e');
    polygon(context, [padTop[2], padTop[3], padBottom[3], padBottom[2]], '#728897');
    polygon(context, [padTop[3], padTop[0], padBottom[0], padBottom[3]], '#687f8f');
    polygon(context, padTop, '#c9d5d9');
    line(context, [padTop[0], padTop[1], padTop[2]], '#e6eded', Math.max(0.60, scale * 0.027));
    for (const depth of [-0.24, 0.24]) {
      for (const lateral of [-0.37, 0.37]) {
        const fastener = ground(depth, lateral, 0.43);
        ellipse(context, fastener.x, fastener.y, Math.max(0.44, scale * 0.034), Math.max(0.36, scale * 0.018), '#69818d');
      }
    }
    const support = gradient(context, base.x - scale * 0.29, 0, base.x + scale * 0.29, 0, [[0, '#405967'], [0.39, '#a8b5b5'], [0.63, '#7e9299'], [1, '#3b5264']]);
    shape(context, [[base.x - scale * 0.30, base.y], [top.x - scale * 0.17, top.y], [top.x + scale * 0.16, top.y], [base.x + scale * 0.28, base.y]], support);
    const left = this.project(z, cableX - 2.87, head);
    const right = this.project(z, x + 0.56, head);
    const collar = this.project(z, x, head - 1.84);
    const brace = this.project(z, cableX - 2.70, head - 0.22);
    const midCross = this.project(z, cableX + 0.58, head - 0.12);
    line(context, [brace, collar, right], '#637b8b', Math.max(0.9, scale * 0.16));
    line(context, [midCross, collar], '#718a98', Math.max(0.9, scale * 0.115));
    line(context, [left, right], '#4a6474', Math.max(1.2, scale * 0.31));
    line(context, [{ x: left.x, y: left.y - scale * 0.085 }, { x: right.x, y: right.y - scale * 0.085 }], '#bbcbce', Math.max(0.65, scale * 0.081));
    for (const lane of LIFT_LANES) {
      const first = this.cablePoint(z - 1.04, lane, 0.28);
      const last = this.cablePoint(z + 1.04, lane, 0.28);
      line(context, [first, last], '#b1bfc3', Math.max(1.0, scale * 0.31));
      for (const offset of [-0.8, -0.26, 0.27, 0.82]) {
        const wheel = this.cablePoint(z + offset, lane, 0.175);
        ellipse(context, wheel.x, wheel.y, Math.max(0.70, wheel.scale * 0.155), Math.max(0.62, wheel.scale * 0.168), '#2e414a');
        ellipse(context, wheel.x, wheel.y, Math.max(0.40, wheel.scale * 0.073), Math.max(0.39, wheel.scale * 0.086), '#a9b8b9');
      }
    }
    if (scale > 2.3) {
      const ladder = (lane, elevation) => this.project(z - 0.33, x + lane, elevation);
      const bottom = 1.28 + (this.isLift ? this.liftTerrainOffset(z, x, course) : 0);
      for (const edge of [-0.22, 0.22]) line(context, [ladder(edge, bottom), ladder(edge, head - 0.88)], '#aebaba', Math.max(0.7, scale * 0.054));
      for (let rung = bottom + 0.04; rung <= head - 0.86; rung += 0.43) {
        line(context, [ladder(-0.22, rung), ladder(0.22, rung)], '#718994', Math.max(0.61, scale * 0.046));
      }
    }
    const padding = scale * 0.46;
    context.fillStyle = gradient(context, base.x - padding, 0, base.x + padding, 0, [[0, '#8e5939'], [0.47, '#c59258'], [1, '#9e6844']]);
    context.fillRect(base.x - padding, base.y - scale * 1.32, padding * 2, scale * 1.32);
    context.fillStyle = '#e3b779';
    context.fillRect(base.x - padding, base.y - scale * 0.18, padding * 2, scale * 0.12);
  }

  drawChair(chair) {
    const { context, width } = this;
    const coupled = this.cablePoint(chair.z, chair.lane);
    const scale = coupled.scale;
    if (coupled.x < -scale * 3 || coupled.x > width + scale * 3) return;
    context.save();
    context.translate(coupled.x, coupled.y);
    context.scale(scale, scale);
    const sway = this.reducedMotion ? 0 : Math.sin(this.state.elapsed * 0.61 + chair.seed * 0.98) * 0.014;
    context.rotate(sway);
    context.lineJoin = 'round';
    context.lineCap = 'round';
    const part = (coordinates, dark, light, width) => {
      const points = coordinates.map(([x, y]) => ({ x, y }));
      line(context, points, dark, width);
      if (scale > 3) line(context, points.map(({ x, y }) => ({ x: x - width * 0.16, y: y - width * 0.18 })), light, width * 0.31);
    };
    const facesCamera = this.direction === 1 ? chair.uphill : !chair.uphill;
    const seat = gradient(context, 0, 2.51, 0, 3.04, [[0, '#798f98'], [0.42, '#577180'], [1, '#283c4c']]);
    shape(context, [[-0.29, -0.074], [0.27, -0.074], [0.34, 0.038], [0.22, 0.14], [-0.28, 0.13]], '#4b6069');
    part([[0.17, 0.10], [0.10, 0.51], [0.04, 1.32], [0.03, 1.60]], '#4a5e69', '#cad1ca', 0.11);
    part([[-0.47, 1.68], [0, 1.48], [0.47, 1.68]], '#546c78', '#bac8c6', 0.085);
    part([[-1.12, 2.91], [-1.18, 2.28], [-1.10, 1.79], [-0.83, 1.66], [0.83, 1.66], [1.10, 1.79], [1.18, 2.28], [1.12, 2.91]], '#46616f', '#c0c8c0', 0.077);
    if (chair.local) {
      this.drawLiftPassenger(part, seat);
      context.restore();
      return;
    }
    shape(context, [[-1.00, 1.94], [1.00, 1.94], [0.95, 2.47], [-0.95, 2.47]], '#455e6b');
    for (let panel = -1; panel <= 1; panel += 1) {
      const center = panel * 0.63;
      shape(context, [[center - 0.290, 1.96], [center + 0.290, 1.96], [center + 0.275, 2.405], [center - 0.275, 2.405]], '#6f8790');
      part([[center - 0.272, 2.432], [center + 0.272, 2.432]], '#384d5b', '#9bafac', 0.043);
    }
    shape(context, [[-1.15, 2.78], [1.15, 2.78], [1.072, 3.01], [-1.072, 3.01]], seat);
    part([[-1.09, 2.965], [1.09, 2.965]], '#314e5b', '#a8b2b3', 0.066);
    part([[-0.91, 2.62], [-0.86, 3.32], [-0.71, 3.42], [0.71, 3.42], [0.86, 3.32], [0.91, 2.62]], '#465f6b', '#bdc8c1', 0.068);
    if (chair.riders) {
      const coats = ['#9b433c', '#286b85', '#c28753', '#386d66'];
      for (let index = 0; index < chair.riders; index += 1) {
        const x = chair.riders === 1 ? 0 : -0.54 + index * 1.08;
        const color = coats[Math.abs(Math.floor(chair.seed + index)) % coats.length];
        part([[x - 0.18, 2.22], [x - 0.29, 2.48], [x - 0.21, 2.56]], color, '#c0a18f', 0.134);
        part([[x + 0.18, 2.22], [x + 0.29, 2.48], [x + 0.21, 2.56]], color, '#c0a18f', 0.134);
        shape(context, [[x - 0.26, 2.17], [x - 0.13, 2.00], [x + 0.14, 2.00], [x + 0.26, 2.17], [x + 0.22, 2.73], [x - 0.22, 2.73]], color);
        part([[x - 0.16, 2.18], [x - 0.03, 2.23], [x + 0.16, 2.19]], 'rgba(247,230,204,0.57)', '#e6d5b9', 0.044);
        ellipse(context, x, 1.90, 0.142, 0.143, '#253c49');
        if (facesCamera) part([[x - 0.12, 1.92], [x + 0.115, 1.92]], '#85aebc', '#dce6d9', 0.057);
        for (const side of [-1, 1]) {
          part([[x + side * 0.11, 2.69], [x + side * 0.13, 2.94], [x + side * 0.15, 3.40]], '#293f50', '#658496', 0.143);
          ellipse(context, x + side * 0.15, 3.42, 0.095, 0.067, '#263745');
        }
        if ((chair.seed + index) % 3 === 0) {
          shape(context, [[x - 0.28, 3.48], [x - 0.23, 3.39], [x + 0.32, 3.55], [x + 0.35, 3.65], [x + 0.23, 3.69], [x - 0.19, 3.58]], '#a48166');
        } else {
          for (const side of [-1, 1]) part([[x + side * 0.15, 3.45], [x + side * 0.17 + 0.30, 3.62]], '#b1c5cb', '#edf1e6', 0.061);
        }
      }
      part([[-1.10, 2.30], [-0.95, 2.41], [0.95, 2.41], [1.10, 2.30]], '#859ba0', '#dee8dc', 0.072);
    }
    context.restore();
  }

  drawLiftPassenger(part, seat) {
    const { context, state } = this;
    const skis = state.equipment === 'skis';
    const image = this.pictures[skis ? 'rider-skis' : 'rider-board'];

    part([[-0.98, 2.50], [-0.86, 3.19], [-0.66, 3.31], [0.85, 3.31], [0.96, 3.16], [1.01, 2.49]],
      '#45616d', '#c4d3d1', 0.075);
    shape(context, [[-1.12, 2.78], [1.12, 2.78], [1.05, 2.98], [-1.03, 3.02]], seat);
    part([[-0.99, 2.97], [0.96, 2.94]], '#263e4b', '#abbdbd', 0.061);

    const pants = gradient(context, -0.35, 0, 0.32, 0, [[0, '#293545'], [0.49, '#536678'], [1, '#283745']]);
    for (const side of [-1, 1]) {
      const x = side * 0.16;
      shape(context, [[x - 0.12, 2.59], [x + 0.13, 2.58], [x + 0.14, 2.86], [x + 0.13, 3.31],
        [x - 0.05, 3.35], [x - 0.10, 3.00], [x - 0.12, 2.87]], pants);
      part([[x + 0.075, 3.01], [x + 0.09, 3.18], [x + 0.085, 3.26]], '#607080', '#798995', 0.018);
      ellipse(context, x + 0.07, 3.32, 0.106, 0.095, '#263744');
      part([[x + 0.018, 3.29], [x + 0.115, 3.29]], '#82959d', '#b8c8ca', 0.031);
    }
    const deck = gradient(context, -0.42, 3.52, 0.55, 3.29, [[0, '#294356'], [0.46, '#637885'], [1, '#2c4356']]);
    if (skis) {
      for (const x of [-0.11, 0.21]) {
        shape(context, [[x - 0.07, 3.51], [x - 0.035, 3.58], [x + 0.027, 3.59], [x + 0.083, 3.54],
          [x + 0.28, 3.30], [x + 0.288, 3.24], [x + 0.221, 3.236], [x + 0.17, 3.26]], deck);
        part([[x - 0.02, 3.541], [x + 0.19, 3.295]], '#96b8c8', '#e4eaea', 0.033);
      }
    } else {
      shape(context, [[-0.54, 3.38], [-0.43, 3.30], [-0.27, 3.31], [0.58, 3.39], [0.67, 3.45],
        [0.62, 3.53], [0.51, 3.55], [-0.42, 3.48], [-0.53, 3.44]], deck);
      line(context, [{ x: -0.47, y: 3.453 }, { x: 0.57, y: 3.54 }], '#d1a56c', 0.026);
    }

    if (image.complete && image.naturalWidth) {
      const top = skis ? 30 : 76;
      const height = skis ? 244 : 250;
      // A low backrest covers the waist where the upper-body source meets the seated legs.
      context.drawImage(image, 384, top, 384, height, -0.62, 1.57, 1.21, 1.13);
    } else {
      shape(context, [[-0.37, 2.76], [-0.33, 2.13], [-0.19, 1.92], [0.17, 1.92], [0.31, 2.13], [0.34, 2.75]],
        skis ? '#356b8e' : '#bd733b');
      ellipse(context, -0.012, 1.81, 0.178, 0.202, '#374754');
    }
    const back = gradient(context, 0, 2.52, 0, 2.82, [[0, '#a7b9bf'], [0.28, '#6e8790'], [1, '#3c5665']]);
    shape(context, [[-1.01, 2.34], [-0.66, 2.38], [-0.46, 2.56], [0.54, 2.56], [0.70, 2.36],
      [1.02, 2.32], [0.98, 2.78], [-0.98, 2.81]], back);
    part([[-0.97, 2.35], [-0.67, 2.39], [-0.45, 2.55], [0.54, 2.55], [0.70, 2.37], [0.98, 2.33]],
      '#607983', '#d4dedb', 0.053);
    for (const x of [-0.62, 0.64]) ellipse(context, x, 2.71, 0.048, 0.031, '#bac8c8');
    part([[-1.14, 2.22], [-0.92, 2.29]], '#617781', '#dce1d7', 0.083);
    part([[1.15, 2.22], [0.96, 2.28]], '#617781', '#dce1d7', 0.083);
  }

  drawLiftTerminal(station) {
    const { context } = this;
    const { z } = station;
    const centerHeight = this.course(z).height;
    const direction = z < 0 ? -1 : 1;
    const cross = (along, lateral, elevation) => {
      const at = z + along * direction;
      const course = this.course(at);
      return this.project(at, this.liftX(at) - course.center + lateral, elevation + centerHeight - course.height);
    };
    const front = -6.75;
    const rear = 6.3;
    const left = -4.35;
    const right = 4.35;
    const roof = 6.64;
    const platform = 1.34;
    const cableLevel = station.height - centerHeight;
    const hull = (a, b, side, lower, upper) => [cross(a, side, lower), cross(b, side, lower), cross(b, side, upper), cross(a, side, upper)];
    polygon(context, [cross(front - 0.6, left - 0.5, platform), cross(front - 0.6, right + 0.5, platform), cross(rear, right + 0.5, platform), cross(rear, left - 0.5, platform)], '#c3d4ce');
    polygon(context, [cross(front - 2.8, left - 0.54, 0.33), cross(front - 2.8, right + 0.54, 0.33), cross(front - 0.6, right + 0.5, platform), cross(front - 0.6, left - 0.5, platform)], '#d5e1d9');
    line(context, [cross(front - 0.92, left - 0.31, platform - 0.14), cross(front - 0.92, right + 0.31, platform - 0.14)], '#a08b68', Math.max(0.8, cross(front, 0, platform).scale * 0.042));
    polygon(context, hull(5.25, rear, left, 0.45, roof - 1.0), '#788f95');
    polygon(context, hull(5.25, rear, right, 0.45, roof - 1.0), '#516e80');
    const rearShade = gradient(context, 0, cross(rear, 0, roof).y, 0, cross(rear, 0, 0).y, [[0, '#839ca1'], [1, '#547183']]);
    polygon(context, [cross(rear, left, 0.46), cross(rear, right, 0.46), cross(rear, right, roof - 0.13), cross(rear, left, roof - 0.13)], rearShade);
    for (const side of [left, right]) {
      for (const along of [front, rear - 0.45]) {
        const portal = side + Math.sign(side) * 0.16;
        const other = side - Math.sign(side) * 0.19;
        polygon(context, [cross(along, portal, 0.26), cross(along, other, 0.26), cross(along, other, roof - 0.31), cross(along, portal, roof - 0.31)], '#486675');
        line(context, [cross(along, portal, 0.28), cross(along, portal, roof - 0.32)], '#a3b5b6', Math.max(0.8, cross(along, side, 0).scale * 0.072));
      }
    }
    for (const lane of LIFT_LANES) {
      const wheel = cross(2, lane, cableLevel - 0.28);
      ellipse(context, wheel.x, wheel.y, Math.max(1.25, wheel.scale * 0.80), Math.max(0.65, wheel.scale * 0.39), '#3b5867');
      ellipse(context, wheel.x, wheel.y, Math.max(0.70, wheel.scale * 0.51), Math.max(0.40, wheel.scale * 0.24), '#b1bdb8');
      line(context, [cross(front, lane, cableLevel - 0.15), cross(3, lane, cableLevel - 0.15)], '#91a7aa', Math.max(0.9, wheel.scale * 0.14));
    }
    const roofFront = cross(front, 0, roof);
    const fascia = gradient(context, 0, roofFront.y - roofFront.scale * 0.46, 0, roofFront.y + roofFront.scale * 0.92, [[0, '#c1d4d6'], [0.36, '#75909e'], [1, '#4c697a']]);
    polygon(context, [cross(front - 0.47, left - 0.28, roof - 0.71), cross(front - 0.47, right + 0.28, roof - 0.71), cross(front - 0.47, right + 0.28, roof), cross(front - 0.47, left - 0.28, roof)], fascia);
    const canopyAbove = this.isLift && this.camera.height < centerHeight + roof - 0.19;
    if (canopyAbove) {
      const ceiling = gradient(context, 0, roofFront.y, 0, cross(rear, 0, roof).y, [[0, '#4c6877'], [1, '#8199a4']]);
      polygon(context, [cross(front - 0.55, left - 0.32, roof - 0.14), cross(front - 0.55, right + 0.32, roof - 0.14), cross(rear + 0.53, right + 0.32, roof - 0.14), cross(rear + 0.53, left - 0.32, roof - 0.14)], ceiling);
      for (let rib = front + 0.8; rib < rear; rib += 2.5) {
        const from = cross(rib, left, roof - 0.37);
        const to = cross(rib, right, roof - 0.37);
        line(context, [from, to], '#4e6876', Math.max(1.0, from.scale * 0.12));
        line(context, [{ x: from.x, y: from.y - 0.51 }, { x: to.x, y: to.y - 0.51 }], '#a5b8bd', Math.max(0.58, from.scale * 0.036));
      }
      for (const side of [-1, 1]) {
        const from = cross(front + 0.38, side * 3.17, roof - 0.55);
        line(context, [from, cross(rear - 0.76, side * 3.17, roof - 0.55)], '#b3c8c7', Math.max(1, from.scale * 0.073));
      }
    } else {
      polygon(context, [cross(front - 0.55, left - 0.32, roof), cross(front - 0.55, 0, roof + 0.55), cross(rear + 0.53, 0, roof + 0.55), cross(rear + 0.53, left - 0.32, roof)], '#e6eff0');
      polygon(context, [cross(front - 0.55, 0, roof + 0.55), cross(front - 0.55, right + 0.32, roof), cross(rear + 0.53, right + 0.32, roof), cross(rear + 0.53, 0, roof + 0.55)], '#b6c9d2');
    }
    const marker = cross(front - 0.65, right - 0.56, roof - 0.37);
    ellipse(context, marker.x, marker.y, Math.max(0.6, marker.scale * 0.085), Math.max(0.6, marker.scale * 0.085), '#e2b367');
    for (const side of [left, right]) {
      const rail = [cross(front - 1.7, side, 1.72), cross(front + 2.9, side, platform + 0.72)];
      line(context, rail, '#64838a', Math.max(0.8, rail[0].scale * 0.062));
    }
  }

  queueX(z) {
    const end = this.state.totalDistance;
    const fraction = clamp((z - end - 5) / 34, 0, 1);
    const finishEdge = this.course(end).center - 15.2;
    return lerp(finishEdge, this.liftX(end + 22) + 1.1, fraction) - this.course(z).center;
  }

  drawQueueBarrier(fence) {
    const { context } = this;
    const { z, side } = fence;
    const advance = 3.5;
    const x = this.queueX(z) + side * 1.42;
    const nextX = this.queueX(z + advance) + side * 1.42;
    const ground = this.project(z, x, 0.045);
    const top = this.project(z, x, 1.11);
    const far = this.project(z + advance, nextX, 0.96);
    const near = this.project(z, x, 0.96);
    const middleZ = z + advance / 2;
    const middle = this.project(middleZ, this.queueX(middleZ) + side * 1.42, 0.73);
    const scale = ground.scale;
    if (fence.connect) {
      line(context, [near, middle, far], 'rgba(61,89,98,0.76)', Math.max(0.6, scale * 0.041));
      line(context, [this.project(z, x, 0.65), this.project(middleZ, this.queueX(middleZ) + side * 1.42, 0.51), this.project(z + advance, nextX, 0.65)], 'rgba(192,137,76,0.71)', Math.max(0.6, scale * 0.029));
    }
    ellipse(context, ground.x + 0.35 * scale, ground.y, Math.max(0.85, scale * 0.30), Math.max(0.45, scale * 0.09), 'rgba(75,112,136,0.24)');
    line(context, [ground, top], '#657e86', Math.max(1.05, scale * 0.11));
    line(context, [{ x: top.x - scale * 0.022, y: top.y }, { x: ground.x - scale * 0.022, y: ground.y }], '#9aadb0', Math.max(0.6, scale * 0.035));
    ellipse(context, top.x, top.y, Math.max(0.75, scale * 0.069), Math.max(0.56, scale * 0.049), '#d8a264');
  }

  drawQueueGuest(guest) {
    const { context } = this;
    const ground = this.project(guest.z, guest.x, 0.045);
    const scale = ground.scale * (0.94 + noise(guest.variant + 19) * 0.14);
    const gear = guest.equipment === 'skis';
    const sprite = this.pictures[gear ? 'queue-skis' : 'queue-board'];
    ellipse(context, ground.x + scale * 0.23, ground.y, Math.max(0.80, scale * 0.61), Math.max(0.49, scale * 0.16), 'rgba(66,100,122,0.21)');
    context.save();
    context.translate(ground.x, ground.y);
    if (guest.variant % 2 === 0) context.scale(-1, 1);
    if (sprite.complete && sprite.naturalWidth) {
      const height = scale * 1.96;
      const width = height * sprite.naturalWidth / sprite.naturalHeight;
      const shifts = [0, 0, 22, -13, 58, 44, -35, 74];
      if (guest.variant >= 2) context.filter = `hue-rotate(${shifts[guest.variant]}deg)`;
      context.drawImage(sprite, -width / 2, -height, width, height);
    } else {
      context.scale(scale, scale);
      const coat = ['#9b523f', '#326c83', '#466d63', '#c09360', '#516d86', '#755a74', '#8b7764', '#983f55'][guest.variant];
      if (gear) {
        for (const side of [-1, 1]) {
          const x = side * 0.14;
          shape(context, [[x - 0.04, 0.18], [x - 0.06, -0.31], [x - 0.01, -0.42], [x + 0.05, -0.37], [x + 0.07, 0.16]], '#617f89');
          line(context, [{ x: side * 0.31, y: -0.86 }, { x: side * 0.40, y: 0.04 }], '#415d69', 0.025);
        }
      } else {
        shape(context, [[0.28, 0.07], [0.29, -1.20], [0.35, -1.31], [0.51, -1.29], [0.54, -1.11], [0.45, 0.05]], '#7f9ea9');
        shape(context, [[0.29, -0.83], [0.53, -0.90], [0.52, -0.78], [0.29, -0.72]], '#dfbd8b');
      }
      shape(context, [[-0.20, -0.82], [0.20, -0.82], [0.18, -0.09], [0.01, -0.09], [0.01, -0.12], [-0.17, -0.12]], '#334c60');
      shape(context, [[-0.28, -1.45], [-0.17, -1.57], [0.18, -1.57], [0.28, -1.44], [0.24, -0.79], [-0.22, -0.79]], coat);
      shape(context, [[-0.16, -1.40], [0.15, -1.40], [0.13, -1.01], [-0.14, -1.01]], '#335565');
      ellipse(context, 0.007, -1.63, 0.17, 0.183, '#314a58');
      line(context, [{ x: -0.151, y: -1.63 }, { x: 0.15, y: -1.62 }], '#a8c5c9', 0.043);
      ellipse(context, -0.11, -0.08, 0.107, 0.063, '#233b4c');
      ellipse(context, 0.11, -0.08, 0.103, 0.063, '#233b4c');
    }
    context.restore();
  }

  drawLodge({ z }) {
    const { context } = this;
    const offset = this.course(z).halfWidth + 11;
    const corners = [
      this.project(z - 6, offset - 6), this.project(z - 6, offset + 6),
      this.project(z + 6, offset + 6), this.project(z + 6, offset - 6),
    ];
    const roof = [
      this.project(z - 6.7, offset - 6.8, 4.1), this.project(z - 6.7, offset + 6.8, 4.1),
      this.project(z + 6.7, offset + 6.8, 4.1), this.project(z + 6.7, offset - 6.8, 4.1),
    ];
    const ridgeNear = this.project(z - 6.7, offset, 7.0);
    const ridgeFar = this.project(z + 6.7, offset, 7.0);
    polygon(context, [corners[0], corners[1], roof[1], roof[0]], '#7d6757');
    polygon(context, [corners[1], corners[2], roof[2], roof[1]], '#574b46');
    polygon(context, [corners[3], corners[0], roof[0], roof[3]], '#917660');
    polygon(context, [roof[0], roof[1], ridgeNear], '#52433c');
    polygon(context, [ridgeNear, ridgeFar, roof[3], roof[0]], '#edf3ec');
    polygon(context, [ridgeNear, roof[1], roof[2], ridgeFar], '#b3c8d1');
    for (let index = -2; index <= 2; index += 1) {
      const x = offset + index * 2.15;
      const a = this.project(z - 6.08, x - 0.58, 1.25);
      const b = this.project(z - 6.08, x + 0.58, 2.53);
      context.fillStyle = '#3a484f';
      context.fillRect(Math.min(a.x, b.x), b.y, Math.abs(b.x - a.x), Math.max(1, a.y - b.y));
      context.fillStyle = '#e0bd80';
      context.fillRect(Math.min(a.x, b.x) + 1, b.y + 1, Math.max(0.9, Math.abs(b.x - a.x) - 2), Math.max(0.9, a.y - b.y - 2));
    }
    const chimneyBase = this.project(z + 0.94, offset - 1.9, 5.7);
    const chimneyTop = this.project(z + 0.94, offset - 1.9, 7.78);
    line(context, [chimneyBase, chimneyTop], '#686b68', Math.max(2, chimneyTop.scale * 0.63));
  }

  drawSlalomMarker({ x, z }) {
    const { context } = this;
    const ground = this.project(z, x);
    const top = this.project(z, x, 1.6);
    line(context, [ground, top], '#dc9456', Math.max(1, ground.scale * 0.055));
    const width = top.scale * 0.47;
    shape(context, [[top.x, top.y], [top.x + width, top.y + width * 0.23], [top.x, top.y + width * 0.61]], '#ecc77d');
  }

  projectTrafficPoint(rider, along, side, elevation = 0) {
    const sin = Math.sin(rider.heading);
    const cos = Math.cos(rider.heading);
    const z = rider.z + along * cos - side * sin;
    const x = this.course(rider.z).center + rider.x + along * sin + side * cos - this.course(z).center;
    return this.project(z, x, elevation, true);
  }

  drawTrafficTracks() {
    if (this.isLift || this.state.phase === 'finished') return;
    const { context } = this;
    context.save();
    context.lineCap = 'round';
    for (const rider of this.state.traffic ?? []) {
      const trail = rider.trail;
      if (!rider.expert || !trail?.length || rider.z < this.camera.z + 2 ||
          rider.z > this.camera.z + TRAFFIC_DRAW_DISTANCE) continue;
      context.globalAlpha = rider.opacity ?? 1;
      for (const side of [-0.14, 0.14]) {
        const points = trail.map((sample) => this.projectTrafficPoint(sample, 0, side, 0.021));
        points.push(this.projectTrafficPoint(rider, 0, side, 0.021));
        for (let index = 1; index < points.length; index += 1) {
          const from = points[index - 1];
          const to = points[index];
          if (from.depth < 2 || to.depth > 98) continue;
          const alpha = (index / (points.length - 1)) * (1 - to.depth / 116);
          line(context, [from, to], `rgba(61,101,129,${alpha * 0.5})`, clamp(to.scale * 0.041, 0.55, 2.8));
        }
      }
    }
    context.restore();
  }

  drawTrafficShadow(rider, base) {
    const { context } = this;
    const stature = rider.adult ? 1 : 0.73;
    const shadowEnd = this.project(rider.z - stature * 0.90, rider.x + stature * 0.78, 0.018, true);
    const dx = shadowEnd.x - base.x;
    const dy = shadowEnd.y - base.y;
    const shadow = gradient(context, base.x, base.y, shadowEnd.x, shadowEnd.y, [
      [0, 'rgba(42,73,99,0.32)'], [1, 'rgba(60,99,127,0.03)'],
    ]);
    context.beginPath();
    context.ellipse(base.x + dx * 0.38, base.y + dy * 0.38,
      Math.max(0.6, Math.hypot(dx, dy) * 0.62), Math.max(0.5, base.scale * stature * 0.16),
      Math.atan2(dy, dx), 0, TAU);
    context.fillStyle = shadow;
    context.fill();
    ellipse(context, base.x, base.y, Math.max(0.64, base.scale * stature * 0.24),
      Math.max(0.44, base.scale * 0.08), 'rgba(39,68,93,0.25)');
  }

  drawTrafficPowder(rider, base) {
    const edge = Math.abs(rider.lean);
    if (this.reducedMotion || !rider.expert || edge < 0.20 || base.depth > 62) return;
    const { context, state } = this;
    const spraySide = -Math.sign(rider.lean);
    for (let index = 0; index < 12; index += 1) {
      const seed = rider.variant * 23 + index * 6.4;
      const age = (state.elapsed * (2.3 + noise(seed + 11)) + noise(seed)) % 1;
      const reach = age * (0.55 + noise(seed + 19) * 0.78) * edge;
      const point = this.projectTrafficPoint(rider, -0.13 - age * 1.86,
        spraySide * (0.12 + reach), 0.026 + Math.sin(age * Math.PI) * edge * (0.20 + noise(seed + 5) * 0.39));
      const size = clamp(point.scale * (0.022 + 0.052 * noise(seed + 24)), 0.45, 3.1);
      const alpha = (1 - age) * edge * 0.80;
      ellipse(context, point.x, point.y, size, Math.max(0.38, size * 0.74), `rgba(250,254,255,${alpha})`);
    }
  }

  drawTrafficRider(rider) {
    const { context, width, height, pictures } = this;
    const opacity = rider.opacity ?? 1;
    if (opacity < 0.012) return;
    const base = this.project(rider.z, rider.x, 0.023, true);
    const scale = base.scale * (0.95 + noise(rider.variant * 29 + 3) * 0.10);
    const poseHeight = scale * (rider.adult ? 1.60 : 1.13);
    if (base.x < -poseHeight || base.x > width + poseHeight || base.y - poseHeight > height + 10) return;

    context.save();
    context.globalAlpha *= opacity;
    this.drawTrafficShadow(rider, base);
    this.drawTrafficPowder(rider, base);
    const carve = rider.expert && pictures['traffic-carve'].naturalWidth > 0;
    const atlas = carve ? 'traffic-carve' : 'traffic';
    const picture = pictures[atlas];
    if (!picture.complete || !picture.naturalWidth) {
      drawSkiAvatar(context, pictures,
        { equipment: rider.equipment, stance: rider.stance, airborne: false, yaw: 0, lean: rider.lean },
        { x: base.x, feet: base.y, height: poseHeight, showShadow: false }, this.reducedMotion);
      context.restore();
      return;
    }
    const cellWidth = picture.naturalWidth / TRAFFIC_POSE_COLUMNS;
    const cellHeight = picture.naturalHeight / 2;
    const column = (rider.adult ? 0 : 2) + (rider.gender === 'female' ? 1 : 0);
    const row = rider.equipment === 'skis' ? 0 : 1;
    const [top, bottom, bootX, bootY] = trafficPoseBounds[atlas][row * TRAFFIC_POSE_COLUMNS + column];
    const direction = Math.abs(rider.lean) > 0.08 ? rider.lean : rider.heading;
    const skiMirror = carve || Math.abs(rider.heading) > 0.17 ? direction < 0 : rider.variant % 2 === 0;
    const mirror = row === 0 ? skiMirror : rider.stance === 'left';
    const lean = carve ? (Math.abs(rider.lean) - 0.70) * (mirror ? -0.36 : 0.36) : rider.lean * 0.20;
    const multiplier = poseHeight / (bootY - top);
    context.translate(base.x, base.y);
    context.rotate(lean);
    if (mirror) context.scale(-1, 1);
    context.drawImage(picture, column * cellWidth, row * cellHeight + top, cellWidth, bottom - top,
      -bootX * multiplier, -poseHeight, cellWidth * multiplier, (bottom - top) * multiplier);
    context.restore();
  }

  drawObjects() {
    const { state, direction, camera } = this;
    const depth = (z) => (z - camera.z) * direction;
    const visible = (z) => depth(z) > 2.0 && depth(z) < DRAW_DISTANCE;
    const objects = state.features.filter((feature) => visible(feature.z) && feature.kind !== 'roller').map((feature) => ({ ...feature, seed: feature.z * 3.1 + feature.x }));
    if (!this.isLift && state.phase !== 'finished') {
      for (const rider of state.traffic ?? []) {
        if (visible(rider.z) && depth(rider.z) < TRAFFIC_DRAW_DISTANCE) objects.push({ ...rider, kind: 'traffic-rider' });
      }
    }
    const treeSpacing = 9.5;
    for (let index = Math.floor((camera.z - DRAW_DISTANCE) / treeSpacing); index <= Math.ceil((camera.z + DRAW_DISTANCE) / treeSpacing); index += 1) {
      const z = index * treeSpacing;
      if (!visible(z) || z < 0 || z > state.totalDistance + 10) continue;
      const course = this.course(z);
      for (const side of [-1, 1]) {
        const seed = index * 8.31 + side * 197;
        const density = course.region === 'trees' ? 0.55 : course.region === 'park' ? 0.33 : 0.12 + 0.28 * (z / state.totalDistance);
        if (noise(seed) < density) {
          const near = z + noise(seed + 19) * 4;
          const x = side * (course.halfWidth + 3.9 + noise(seed + 8) * 6.4);
          objects.push({ kind: 'tree', x, z: near, seed, height: 5.3 + noise(seed + 4) * 8.3 });
        }
        if (noise(seed + 12) < density * 0.32) {
          const x = side * (course.halfWidth + 15.5 + noise(seed + 43) * 9.8);
          objects.push({ kind: 'tree', x, z: z + 2.7, seed: seed + 22, height: 7.2 + noise(seed + 91) * 7.2 });
        }
        if (index % 4 === 0 && course.region !== 'trees') objects.push({ kind: 'marker', x: side * (course.halfWidth - 0.34), z });
      }
    }
    for (const support of this.liftRig().supports) {
      if (depth(support.z) > (support.terminal ? 6.8 : 3.3) && visible(support.z)) {
        objects.push({ ...support, kind: support.terminal ? 'terminal' : 'tower' });
      }
    }
    if (this.isLift) {
      const start = Math.floor((camera.z - DRAW_DISTANCE) / 8.8);
      const end = Math.ceil(camera.z / 8.8);
      for (let index = start; index <= end; index += 1) {
        for (const side of [-1, 1]) {
          const seed = index * 15.3 + side * 71.7;
          const z = index * 8.8 + noise(seed + 93) * 4.2;
          if (!visible(z) || z < 57 || z > state.totalDistance - 30) continue;
          const course = this.course(z);
          const density = course.region === 'trees' ? 0.67 : course.region === 'park' ? 0.40 : 0.19;
          if (noise(seed) >= density) continue;
          const worldX = this.liftX(z) + side * (10.5 + noise(seed + 15) * 12.8);
          const x = worldX - course.center;
          if (Math.abs(x) < course.halfWidth + 15.5) continue;
          objects.push({ kind: 'tree', x, z, seed, height: 5.3 + noise(seed + 4) * 7.1 });
        }
      }
    }
    const travel = this.isLift ? state.totalDistance - state.z : state.elapsed * 4.7;
    if (this.isLift && this.liftView !== 'legs') {
      objects.push({ kind: 'chair', z: state.z, lane: LIFT_LANES[0], seed: 0, uphill: true, local: true });
    }
    for (const lane of LIFT_LANES) {
      const uphill = lane < 0;
      const origin = this.isLift ? (uphill ? state.z - 24 : 19 + travel) : (uphill ? 10 - travel : 19 + travel);
      const cycle = Math.floor(origin / CHAIR_SPACING);
      const offset = origin - cycle * CHAIR_SPACING;
      for (let index = 0; index <= state.totalDistance / CHAIR_SPACING + 1; index += 1) {
        const z = index * CHAIR_SPACING + offset;
        if (z < 4.2 || z > state.totalDistance - 2.7 || !visible(z)) continue;
        if (this.isLift && (uphill ? state.z - z < CHAIR_SPACING * 0.65 : depth(z) < 2.16)) continue;
        const seat = index - cycle;
        const riders = uphill ? (seat % 3 === 0 ? 1 : 2) : (seat % 6 + 6) % 6 === 3 ? 1 : 0;
        objects.push({ kind: 'chair', z, lane, riders, seed: seat, uphill });
      }
    }
    const queue = state.queue ?? [];
    if (queue.length && !this.isLift) {
      for (let index = 0; index < 8; index += 1) {
        const z = state.totalDistance + 5.0 + index * 3.5;
        if (!visible(z)) continue;
        for (const side of [-1, 1]) objects.push({ kind: 'queue-barrier', z, side, connect: index < 7 });
      }
      queue.forEach((guest, index) => {
        const z = state.totalDistance + 6.6 + index * 2.12 + (noise(guest.variant + 74 * index) - 0.5) * 0.48;
        if (visible(z)) {
          const x = this.queueX(z) + (index % 3 - 1) * 0.37 + (noise(guest.variant + 12) - 0.5) * 0.22;
          objects.push({ ...guest, kind: 'queue-guest', z, x });
        }
      });
    }
    if (visible(state.totalDistance - 1)) objects.push({ kind: 'lodge', z: state.totalDistance - 1 });
    objects.sort((a, b) => depth(b.z) - depth(a.z));
    for (const object of objects) {
      if (object.kind === 'tree') this.drawPine(object);
      if (object.kind === 'box') this.drawBox(object);
      if (object.kind === 'rail') this.drawRail(object);
      if (object.kind === 'tower') this.drawTower(object);
      if (object.kind === 'chair') this.drawChair(object);
      if (object.kind === 'terminal') this.drawLiftTerminal(object);
      if (object.kind === 'queue-barrier') this.drawQueueBarrier(object);
      if (object.kind === 'queue-guest') this.drawQueueGuest(object);
      if (object.kind === 'traffic-rider') this.drawTrafficRider(object);
      if (object.kind === 'lodge') this.drawLodge(object);
      if (object.kind === 'marker') this.drawSlalomMarker(object);
    }
  }

  drawEquipment() {
    const { context, state, width, height } = this;
    const skis = state.equipment === 'skis';
    const picture = this.pictures[skis ? 'gear-skis' : 'gear-board'];
    if (!picture.complete || !picture.naturalWidth) return;
    if (!skis) {
      this.drawSnowboardEquipment(picture);
      return;
    }

    const turn = state.lean;
    const animated = !this.reducedMotion;
    const bob = animated ? Math.sin(state.elapsed * 7.8) * height * 0.007 : 0;
    const turnOffset = turn * width * 0.043;
    const scale = Math.min(width / 840, height / 390);
    const artW = 335 * scale;
    const artH = artW * picture.naturalHeight / picture.naturalWidth;
    if (animated && state.speed > 4 && Math.abs(turn) > 0.12) {
      context.save();
      context.translate(width * 0.5 + turnOffset, height * 0.85);
      context.scale(scale, scale);
      this.drawPowder(context, turn);
      context.restore();
    }
    context.save();
    context.translate(width * 0.5 + turnOffset, height * 1.01 + bob);
    // The first-person artwork is cropped at the lower edge. Keep that edge outside the viewport.
    context.drawImage(picture, -artW * 0.5, -artH, artW, artH);
    context.restore();
  }

  drawSnowboardEquipment(picture) {
    const { context, state, width, height } = this;
    const elevation = state.height + 0.016;
    const tip = this.projectBoardPoint(BOARD_HALF_LENGTH, 0, elevation);
    const rearBinding = this.projectBoardPoint(-BOARD_HALF_LENGTH * 0.26, 0, elevation);
    const tail = this.projectBoardPoint(-BOARD_HALF_LENGTH, 0, elevation);
    const left = this.projectBoardPoint(0, -BOARD_HALF_WIDTH, elevation);
    const right = this.projectBoardPoint(0, BOARD_HALF_WIDTH, elevation);
    const artWidth = Math.hypot(right.x - left.x, right.y - left.y) / 0.25;
    const span = state.stance === 'left' ? -artWidth : artWidth;

    // The texture shows the complete nose but the rider's trousers continue off its bottom edge.
    // Register the nose and rear binding to the snow, then stretch only the bottom of the cutout.
    const nose = { x: tip.x, y: tip.y, u: 0.735, v: 0.014 };
    const binding = {
      x: rearBinding.x,
      y: Math.max(tip.y + height * 0.035, Math.min(rearBinding.y, height * 0.926)),
      u: 0.515,
      v: 0.65,
    };
    const crop = { x: tail.x, y: Math.max(tail.y, binding.y + height * 0.10, height * 1.065), u: 0.397, v: 1 };
    if (!this.reducedMotion && state.height === 0 && state.speed > 4 && Math.abs(state.lean) > 0.12) {
      const scale = Math.min(width / 840, height / 390);
      context.save();
      context.translate(binding.x, binding.y);
      context.scale(scale, scale * 0.52);
      this.drawPowder(context, state.lean);
      context.restore();
    }

    const drawSection = (start, end, from, to) => {
      const d = (end.y - start.y) / (end.v - start.v);
      const c = (end.x - start.x - span * (end.u - start.u)) / (end.v - start.v);
      context.save();
      context.transform(span, 0, c, d, start.x - span * start.u - c * start.v, start.y - d * start.v);
      context.drawImage(picture, 0, from * picture.naturalHeight, picture.naturalWidth,
        (to - from) * picture.naturalHeight, 0, from, 1, to - from);
      context.restore();
    };
    const overlap = 1 / picture.naturalHeight;
    drawSection(nose, binding, 0, binding.v + overlap);
    drawSection(binding, crop, binding.v - overlap, 1);
  }

  drawRider() {
    const { context, state, width, height } = this;
    const close = this.viewMode === 'half' && !state.airborne;
    const unit = Math.min(height, width * 0.66);
    const size = unit * (close ? 0.71 : state.airborne ? 0.42 : 0.36);
    const underRider = this.project(state.z, state.x, 0, true);
    const atRider = this.project(state.z, state.x, state.height);
    const x = clamp(atRider.x, width * 0.30, width * 0.70);
    const feet = close ? height * 1.23 : clamp(atRider.y, height * 0.56, height * 0.90);
    const ground = clamp(underRider.y, feet, height * 0.96);
    drawSkiAvatar(context, this.pictures, state,
      { x, feet, ground, height: size, showShadow: !close && state.equipment === 'skis' }, this.reducedMotion);
  }

  drawSnowboarder() {
    const { context, state } = this;
    if (state.airborne) {
      this.drawRider();
      return;
    }
    if (state.height > 0) this.drawSnowboardContact(state.height);
    if (this.viewMode === 'legs') {
      this.drawEquipment();
      return;
    }
    const lift = state.height + 0.016;
    const nose = this.projectBoardPoint(BOARD_HALF_LENGTH, 0, lift);
    const tail = this.projectBoardPoint(-BOARD_HALF_LENGTH, 0, lift);
    const left = this.projectBoardPoint(0, -BOARD_HALF_WIDTH, lift);
    const right = this.projectBoardPoint(0, BOARD_HALF_WIDTH, lift);
    drawGroundedSnowboarder(context, this.pictures['board-downhill'], state.stance, nose, tail, left, right);
  }

  drawPowder(context, turn) {
    const side = -Math.sign(turn);
    const power = 7 + Math.abs(turn) * Math.min(23, this.state.speed);
    for (let index = 0; index < 16; index += 1) {
      const phase = (this.state.elapsed * (0.8 + noise(index) * 1.12) + noise(index * 2.9)) % 1;
      const x = side * (5 + phase * (power + 12 * noise(index * 11)));
      const y = 1 + phase * (21 + noise(index * 7) * 24);
      const size = 0.65 + phase * 2.3 + noise(index + 88);
      ellipse(context, x, y, size, size * 0.68, `rgba(244,252,250,${(1 - phase) * 0.71})`);
    }
  }

  drawLiftForeground() {
    const { context, width, height, state } = this;
    const unit = Math.min(width / 796, height / 378);
    context.save();
    context.translate(width * 0.50, height * 1.02);
    context.scale(unit, unit);
    context.rotate(this.reducedMotion ? 0 : Math.sin(state.elapsed * 1.2) * 0.008);
    const bar = gradient(context, 0, -38, 0, -16, [[0, '#95aeb9'], [0.28, '#dbe3df'], [0.47, '#a3b8bd'], [0.81, '#5b7483'], [1, '#415b6b']]);
    for (const side of [-1, 1]) {
      const x = side * 32;
      const pants = gradient(context, x - 10, 0, x + 9, 0, [[0, '#223b4b'], [0.54, '#4e6876'], [1, '#314b61']]);
      if (state.equipment === 'skis') {
        const blade = gradient(context, x - 4, 0, x + 5, 0, [[0, '#35596b'], [0.55, '#719aab'], [1, '#34596e']]);
        shape(context, [[x - 4.5, -7], [x - 3.2, -58], [x - 2.9, -69], [x - 0.9, -74], [x + 1.9, -73], [x + 3.4, -67], [x + 4.3, -7]], blade);
        shape(context, [[x - 3.1, -66], [x + 3.5, -69], [x + 3.7, -59], [x - 3.2, -55]], '#c5d8d2');
        line(context, [{ x: x - 2.2, y: -64 }, { x: x - 2.4, y: -43 }], 'rgba(210,231,226,0.53)', 0.72);
      }
      shape(context, [[x - 13, 20], [x - 12, -13], [x - 8, -37], [x + 8, -37], [x + 10, -14], [x + 14, 20]], pants);
      line(context, [{ x: x - 7, y: -23 }, { x: x - 10, y: 3 }], 'rgba(153,178,183,0.37)', 1.1);
      ellipse(context, x, -37.5, 8.7, 12.7, '#233d50');
      for (let buckle = 0; buckle < 3; buckle += 1) {
        const y = -43 + buckle * 3.5;
        line(context, [{ x: x - 5, y }, { x: x + 4.8, y: y + 0.95 }], '#758e99', 1.3);
      }
    }
    if (state.equipment !== 'skis') {
      const deck = gradient(context, -16, -54, 5, -20, [[0, '#91b8b8'], [0.46, '#5c8598'], [1, '#305365']]);
      shape(context, [[-50, -46], [-40, -55], [41, -38], [50, -33], [48, -20], [38, -16], [-45, -34]], deck);
      shape(context, [[-46, -45], [-39, -53], [-28, -51], [-35, -33], [-45, -36]], '#b56f58');
      line(context, [{ x: -42, y: -37 }, { x: 38, y: -19 }], 'rgba(213,234,225,0.66)', 1.2);
      for (const x of [-22, 22]) ellipse(context, x, -35 + x * 0.19, 7.8, 3.5, '#314a59');
    }
    context.lineCap = 'round';
    for (const side of [-1, 1]) {
      line(context, [{ x: side * 218, y: 14 }, { x: side * 188, y: -11 }, { x: side * 167, y: -26 }], '#476170', 7.9);
      line(context, [{ x: side * 215, y: 12 }, { x: side * 187, y: -13 }, { x: side * 167, y: -27 }], '#9bb1b8', 2.8);
    }
    const cross = [{ x: -181, y: -25 }, { x: -124, y: -28 }, { x: 124, y: -28 }, { x: 181, y: -25 }];
    line(context, cross, '#314c5c', 10.9);
    line(context, cross.map(({ x, y }) => ({ x, y: y - 1.45 })), bar, 7.8);
    line(context, [{ x: -49, y: -28 }, { x: 49, y: -28 }], '#5d747e', 13.0);
    line(context, [{ x: -48, y: -31.3 }, { x: 48, y: -31.3 }], 'rgba(185,204,206,0.62)', 1.35);
    context.restore();
  }

  drawEffect() {
    const effect = this.state.effect;
    if (!effect) return;
    const age = Math.max(0, this.state.elapsed - effect.at);
    if (age >= 0.80) return;
    const { context, width, height } = this;
    context.save();
    context.globalAlpha = 1 - age / 0.80;
    context.textAlign = 'center';
    context.font = `750 ${Math.max(16, height * 0.061)}px system-ui`;
    context.lineJoin = 'round';
    context.lineWidth = 3.5;
    context.strokeStyle = '#294b61';
    context.fillStyle = effect.kind === 'hit' ? '#ffd6b5' : '#effbe6';
    const label = effect.kind === 'hit' ? '×' : effect.points > 0 ? `+${effect.points}` : '✧';
    const y = height * (0.43 - age * 0.16);
    context.strokeText(label, width * 0.5, y);
    context.fillText(label, width * 0.5, y);
    context.restore();
  }

  paint() {
    if (!this.state || !this.width || !this.height) return;
    const { context, width, height, state } = this;
    this.terrainCache.clear();
    this.rollers = state.features.filter(({ kind, z }) => kind === 'roller' && Math.abs(z - state.z) < DRAW_DISTANCE);
    this.configureCamera();
    const ridingBoard = !this.isLift && state.phase !== 'finished' && state.equipment === 'snowboard';
    context.save();
    context.translate(width * 0.5, height * 0.5);
    context.rotate(this.reducedMotion || this.isLift ? 0 : state.lean * 0.017);
    context.translate(-width * 0.5, -height * 0.5);
    this.drawPanorama();
    this.drawSnow();
    this.drawCorduroy();
    for (const roller of this.rollers) {
      const depth = (roller.z - this.camera.z) * this.direction;
      if (!this.isLift && depth + roller.length * 0.5 > 1.72 && depth < 145) this.drawRoller(roller);
    }
    this.drawTrafficTracks();
    if (ridingBoard) this.drawSnowboardShadow();
    this.drawCable();
    this.drawObjects();
    if (ridingBoard) this.drawSnowboarder();
    context.restore();
    if (this.isLift) {
      if (this.liftView === 'legs') this.drawLiftForeground();
    }
    else if (!ridingBoard && state.phase !== 'finished') {
      if (state.airborne || this.viewMode !== 'legs') this.drawRider();
      else this.drawEquipment();
    }
    this.drawEffect();
  }
}
