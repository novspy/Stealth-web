import { LIFT_TOWER_FRACTIONS, SkiRenderer } from "./ski-render.js";
import { SkiTraffic } from "./ski-traffic.js";

const PARK_START = 138;
const TREES_START = 565;
const RUNOUT_START = 910;
const COURSE_END = 1000;
const COURSE_WIDTH_SCALE = 1.85;
const LIFT_DURATION = 38;
const LIFT_TOWERS = [...LIFT_TOWER_FRACTIONS].reverse().map((fraction) => 1 - fraction);
const SPIN_LEVELS = [
  { strength: 0.17, seconds: 0.075 },
  { strength: 0.32, seconds: 0.24 },
  { strength: 0.51, seconds: 0.46 },
  { strength: 0.70, seconds: 0.70 },
];
const SPIN_LEAD_SECONDS = 0.25;
const FLAT_NEUTRAL = 0.10;
const FLAT_REARM_SECONDS = 0.19;
const FLAT_EDGE = 0.43;
const FLAT_EDGE_SECONDS = 0.30;
const FLAT_HOLD_SECONDS = 0.13;
const FLAT_COOLDOWN_SECONDS = 2.25;
const PITCH_JUMP_DEGREES = 12;
const PITCH_JUMP_HOLD_SECONDS = 0.07;
const PITCH_NEUTRAL_DEGREES = 4;
const PITCH_REARM_SECONDS = 0.16;

const profiles = {
  snowboard: { start: 11.5, cruise: 20.5, response: 3.4, edgeDrag: 2.8, float: 1.82, jumpHeight: 2.65, hop: 0.90, hopHeight: 0.67, grindMargin: 0.75 },
  skis: { start: 12.5, cruise: 23.2, response: 4.7, edgeDrag: 1.55, float: 1.59, jumpHeight: 2.25, hop: 0.82, hopHeight: 0.56, grindMargin: 0.52 },
};

const park = [
  { kind: "roller", z: 157, x: 0, length: 15, width: 10.4, height: 1.24 },
  { kind: "box", z: 213, x: 0, length: 17, width: 2.65, height: 0.46 },
  { kind: "rail", z: 256, x: -4.15, length: 19, width: 0.45, height: 0.69 },
  { kind: "roller", z: 285, x: -2.55, length: 16, width: 10.2, height: 1.48 },
  { kind: "rail", z: 345, x: 3.2, length: 20, width: 0.43, height: 0.72 },
  { kind: "box", z: 374, x: 3.2, length: 17, width: 2.65, height: 0.49 },
  { kind: "roller", z: 401, x: 0, length: 18, width: 11.2, height: 1.7 },
  { kind: "box", z: 455, x: -3.6, length: 19, width: 2.65, height: 0.49 },
  { kind: "rail", z: 487, x: -3.6, length: 18, width: 0.46, height: 0.71 },
  { kind: "roller", z: 526, x: 0, length: 20, width: 11.4, height: 1.62 },
];

const trees = [
  [584, -3.9], [622, 3.7], [659, -3.4], [700, 4.2], [741, -3.8],
  [781, 3.7], [820, -3.6], [851, 4.0], [882, -3.3],
].map(([z, x], index) => ({ kind: "tree", z, x, length: 2.2, width: 1.65 + 0.12 * (index % 3), height: 5.7 + 0.62 * (index % 4) }));

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const mix = (left, right, fraction) => left + (right - left) * fraction;

function smoothstep(value) {
  const fraction = clamp(value, 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
}

export function courseAt(z) {
  const region = z < PARK_START || z >= RUNOUT_START ? "groomed" : z < TREES_START ? "park" : "trees";
  const runout = smoothstep((z - (RUNOUT_START - 22)) / 44);
  const parkBlend = smoothstep((z - (PARK_START - 16)) / 32) * (1 - runout);
  const treeBlend = smoothstep((z - (TREES_START - 22)) / 44) * (1 - runout);
  const lowerGradient = Math.max(0, z - 820);
  return {
    region,
    treeBlend,
    center: 12 * Math.sin(z / 83) + 4.4 * Math.sin(z / 34) + 3.2 * Math.sin(z / 18) * treeBlend,
    height: -0.105 * z - 0.000034 * z * z + 0.64 * Math.sin(z / 23) + 0.00048 * lowerGradient * lowerGradient,
    halfWidth: (12.6 - 1.25 * parkBlend - 3.25 * treeBlend) * COURSE_WIDTH_SCALE,
  };
}

function triggerAt(feature) {
  if (feature.kind === "roller") return feature.z + feature.length * 0.12;
  if (feature.kind === "tree") return feature.z - 0.7;
  return feature.z - feature.length * 0.5;
}

function emptySpinHold() {
  return SPIN_LEVELS.map(() => 0);
}

function countSpinHold(held, strength, delta) {
  for (let index = 0; index < SPIN_LEVELS.length && strength >= SPIN_LEVELS[index].strength; index++) {
    held[index] += delta;
  }
}

function createLiftQueue() {
  const count = 3 + Math.floor(Math.random() * 6);
  const queue = Array.from({ length: count }, () => ({
    equipment: Math.random() < 0.5 ? "snowboard" : "skis",
    variant: Math.floor(Math.random() * 8),
  }));

  const firstEquipment = queue[0].equipment;
  if (queue.every((skier) => skier.equipment === firstEquipment)) {
    queue[Math.floor(Math.random() * count)].equipment = firstEquipment === "skis" ? "snowboard" : "skis";
  }
  return queue;
}

export class SkiResort {
  constructor(canvas, { equipment, getSteering, getPitch, motionTricks = true, onUpdate, onFinish, onSound, onLiftEnd } = {}) {
    this.equipment = equipment === "skis" ? "skis" : "snowboard";
    this.profile = profiles[this.equipment];
    this.renderer = new SkiRenderer(canvas);
    this.getSteering = getSteering;
    this.getPitch = getPitch;
    this.motionTricks = motionTricks;
    this.onUpdate = onUpdate;
    this.onFinish = onFinish;
    this.onSound = onSound;
    this.onLiftEnd = onLiftEnd;
    this.phase = "idle";
    this.queue = [];
    this.tick = this.tick.bind(this);
    this.reset();
    this.render();
  }

  reset() {
    this.elapsed = 0;
    this.distance = 0;
    this.velocity = this.profile.start;
    this.position = 0;
    this.height = 0;
    this.lean = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.stance = this.equipment === "snowboard" ? "right" : "forward";
    this.score = 0;
    this.grinds = 0;
    this.jumps = 0;
    this.spins = 0;
    this.lastSpin = 0;
    this.lastSpinDirection = 0;
    this.bestSpin = 0;
    this.avoids = 0;
    this.bumps = 0;
    this.peakSpeed = 0;
    this.liftProgress = 0;
    this.liftTower = 0;
    this.pausedPhase = null;
    this.grind = null;
    this.air = null;
    this.traffic = null;
    this.nextFlatAt = 0;
    this.resetTrickInput();
    this.armedRoller = null;
    this.effect = null;
    this.nextFeature = 0;
    this.features = [...park, ...trees].map((feature, id) => ({ ...feature, id, state: "ready" }));
    this.previousFrame = undefined;
    this.lastChange = "";
  }

  resetTrickInput() {
    this.steering = 0;
    this.spinLead = null;
    this.pitchArmed = false;
    this.pitchNeutralTime = 0;
    this.pitchHoldTime = 0;
    this.flatNeutralTime = 0;
    this.flatGesture = null;
  }

  isLift() {
    return this.phase === "lift" || (this.phase === "paused" && this.pausedPhase === "lift");
  }

  snapshot() {
    const region = courseAt(this.distance).region;
    const surface = this.air ? "air" : this.grind?.kind ?? (region === "trees" ? "forest" : "groomed");
    const downhill = this.phase === "running" || (this.phase === "paused" && !this.isLift());
    const distance = Math.floor(this.distance);
    return {
      phase: this.phase,
      region,
      equipment: this.equipment,
      stance: this.stance,
      distance,
      remainingDistance: COURSE_END - distance,
      totalDistance: COURSE_END,
      elapsedSeconds: Math.floor(this.elapsed),
      speed: downhill ? Math.round(this.velocity * 3.6) : 0,
      peakSpeed: this.peakSpeed,
      score: this.score,
      grinds: this.grinds,
      jumps: this.jumps,
      spins: this.spins,
      lastSpin: this.lastSpin,
      lastSpinDirection: this.lastSpinDirection,
      bestSpin: this.bestSpin,
      trickAngle: (this.air?.turns ?? 0) * 180,
      trickReady: this.phase === "running" && this.canRequestTrick(),
      airborne: this.air !== null,
      airProgress: this.air ? Math.round(this.air.age / this.air.duration * 100) / 100 : 0,
      airKind: this.air?.kind ?? null,
      avoids: this.avoids,
      bumps: this.bumps,
      edge: Math.round(Math.abs(this.lean) * 100) / 100,
      surface,
      liftProgress: this.liftProgress,
    };
  }

  publish() {
    const stats = this.snapshot();
    const key = Object.values(stats).join("/");
    if (key !== this.lastChange) {
      this.lastChange = key;
      this.onUpdate?.(stats);
    }
    return stats;
  }

  start() {
    if (this.phase !== "idle") return;
    this.reset();
    this.queue = createLiftQueue();
    this.traffic = new SkiTraffic({ courseAt, features: this.features, totalDistance: COURSE_END });
    this.phase = "running";
    this.drawAndSchedule();
  }

  pause() {
    if (this.phase !== "running" && this.phase !== "lift") return;
    cancelAnimationFrame(this.frame);
    this.pausedPhase = this.phase;
    this.phase = "paused";
    this.resetTrickInput();
    this.previousFrame = undefined;
    this.publish();
  }

  resume() {
    if (this.phase !== "paused") return;
    this.phase = this.pausedPhase;
    this.pausedPhase = null;
    this.previousFrame = undefined;
    this.drawAndSchedule();
  }

  destroy() {
    if (this.phase === "destroyed") return;
    cancelAnimationFrame(this.frame);
    this.phase = "destroyed";
    this.renderer.destroy();
  }

  setView(view) {
    this.renderer.setView(view);
  }

  setLiftView(view) {
    this.renderer.setLiftView(view);
  }

  startLift() {
    if (this.phase !== "finished") return;
    this.phase = "lift";
    this.previousFrame = undefined;
    this.liftProgress = 0;
    this.liftTower = 0;
    this.lean = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.height = 0;
    this.effect = null;
    this.onSound?.("lift-board", this.snapshot());
    this.drawAndSchedule();
  }

  skipLift() {
    if (this.isLift()) this.finishLift();
  }

  finishLift() {
    cancelAnimationFrame(this.frame);
    this.phase = "idle";
    this.reset();
    this.render();
    const stats = this.publish();
    this.onLiftEnd?.(stats);
    this.onSound?.("lift-exit", stats);
  }

  drawAndSchedule() {
    this.render();
    this.publish();
    if (this.phase === "running" || this.phase === "lift") {
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  render() {
    const lift = this.isLift();
    this.renderer.render({
      phase: lift ? "lift" : this.phase,
      x: lift ? 0 : this.position,
      z: lift ? COURSE_END * (1 - this.liftProgress) : this.distance,
      height: this.height,
      airborne: this.air !== null,
      airProgress: this.air ? this.air.age / this.air.duration : 0,
      airKind: this.air?.kind ?? null,
      trickAngle: (this.air?.turns ?? 0) * 180,
      lean: this.lean,
      yaw: this.yaw,
      pitch: this.pitch,
      equipment: this.equipment,
      stance: this.stance,
      speed: lift ? COURSE_END / LIFT_DURATION : this.velocity,
      elapsed: lift ? this.liftProgress * LIFT_DURATION : this.elapsed,
      totalDistance: COURSE_END,
      liftProgress: this.liftProgress,
      courseAt,
      features: this.features,
      traffic: lift ? [] : this.traffic?.riders ?? [],
      queue: this.queue,
      effect: this.effect,
    });
  }

  signal(kind, sound, points = 0) {
    this.effect = { kind, points, at: this.elapsed };
    if (sound) this.onSound?.(sound, this.snapshot());
  }

  beginJump({ kind, duration, lift = 0, peak, direction = 0, held = emptySpinHold(), turns = 0 }) {
    this.air = {
      kind,
      age: 0,
      duration,
      lift,
      peak,
      direction,
      held,
      turns,
    };
    this.commitSpinTurns();
    this.height = lift;
    this.pitch = kind === "roller" ? 12 : 8;
    this.signal("jump", "ski-takeoff");
  }

  commitSpinTurns() {
    const air = this.air;
    const limit = air.kind === "flat" ? 2 : SPIN_LEVELS.length;
    while (air.turns < limit && air.held[air.turns] >= SPIN_LEVELS[air.turns].seconds) air.turns++;
  }

  beginRollerJump(feature) {
    const lead = this.spinLead && this.elapsed - this.spinLead.started <= SPIN_LEAD_SECONDS ? this.spinLead : null;
    this.beginJump({
      kind: "roller",
      duration: this.profile.float + (feature.height - 1.24) * 0.12,
      lift: feature.height,
      peak: this.profile.jumpHeight,
      direction: lead?.direction,
      held: lead?.held.slice(),
    });
  }

  canFlatTrick() {
    if (this.air || this.grind || this.elapsed < this.nextFlatAt) return false;
    const hopReach = this.velocity * this.profile.hop;
    const landing = this.distance + hopReach;
    const crossesTrees = this.distance < RUNOUT_START && landing >= TREES_START;
    if (crossesTrees || landing >= COURSE_END - 14) return false;

    const next = this.features[this.nextFeature];
    const approaching = next && next.kind !== "tree" && triggerAt(next) - this.distance < hopReach + 7;
    return !approaching || Math.abs(next.x - this.position) > next.width * 0.5 + 2;
  }

  beginFlatTrick(direction) {
    this.nextFlatAt = this.elapsed + FLAT_COOLDOWN_SECONDS;
    this.flatGesture = null;
    this.flatNeutralTime = 0;
    this.beginJump({ kind: "flat", duration: this.profile.hop, peak: this.profile.hopHeight, direction, turns: 1 });
  }

  requestTrick() {
    if (this.phase !== "running" || !this.canRequestTrick()) return false;
    const direction = Math.abs(this.steering) >= SPIN_LEVELS[0].strength ? Math.sign(this.steering) : 1;
    if (this.air) {
      this.air.direction = direction;
      this.air.held = emptySpinHold();
      this.air.turns = 1;
    } else {
      this.beginFlatTrick(direction);
    }
    return true;
  }

  canRequestTrick() {
    if (this.air) return !this.air.turns && this.air.age < this.air.duration * 0.77;
    return this.canFlatTrick();
  }

  trackPitchTrick(delta) {
    const degrees = Math.abs(this.getPitch());
    if (!Number.isFinite(degrees)) {
      this.pitchArmed = false;
      this.pitchNeutralTime = 0;
      this.pitchHoldTime = 0;
      return;
    }
    if (degrees <= PITCH_NEUTRAL_DEGREES) {
      this.pitchNeutralTime += delta;
      this.pitchHoldTime = 0;
      if (this.pitchNeutralTime >= PITCH_REARM_SECONDS) this.pitchArmed = true;
      return;
    }
    this.pitchNeutralTime = 0;
    this.pitchHoldTime = this.pitchArmed && degrees >= PITCH_JUMP_DEGREES ? this.pitchHoldTime + delta : 0;
    if (this.pitchHoldTime >= PITCH_JUMP_HOLD_SECONDS) {
      // Consume the gesture even when a course feature or cooldown blocks the trick.
      this.pitchArmed = false;
      this.pitchHoldTime = 0;
      this.requestTrick();
    }
  }

  trackSpinLead(delta, steering, strength) {
    const direction = Math.sign(steering);
    if (strength < SPIN_LEVELS[0].strength) return;
    if (!this.spinLead || Math.abs(this.steering) < SPIN_LEVELS[0].strength || Math.sign(this.steering) !== direction) {
      this.spinLead = { started: this.elapsed, direction, held: emptySpinHold() };
    }
    if (this.elapsed - this.spinLead.started <= SPIN_LEAD_SECONDS) countSpinHold(this.spinLead.held, strength, delta);
  }

  trackFlatGesture(delta, steering, strength) {
    if (strength <= FLAT_NEUTRAL) {
      this.flatNeutralTime += delta;
      this.flatGesture = null;
      return;
    }

    if (this.flatNeutralTime >= FLAT_REARM_SECONDS) this.flatGesture = { started: this.elapsed, direction: 0, held: 0 };
    this.flatNeutralTime = 0;
    const gesture = this.flatGesture;
    if (!gesture) return;
    const direction = Math.sign(steering);
    if (gesture.direction && (strength < FLAT_EDGE || direction !== gesture.direction)) {
      this.flatGesture = null;
      return;
    }
    if (!gesture.direction && this.elapsed - gesture.started > FLAT_EDGE_SECONDS) {
      this.flatGesture = null;
      return;
    }
    if (strength < FLAT_EDGE) return;

    gesture.direction = direction;
    gesture.held += delta;
    if (gesture.held >= FLAT_HOLD_SECONDS) {
      this.flatGesture = null;
      if (this.canFlatTrick()) this.beginFlatTrick(direction);
    }
  }

  advanceJump(delta, steering) {
    const air = this.air;
    const spinTime = Math.min(delta, Math.max(0, air.duration * 0.82 - air.age));
    air.age = Math.min(air.age + delta, air.duration);

    const strength = Math.abs(steering);
    if (strength >= SPIN_LEVELS[0].strength && spinTime > 0) {
      const direction = Math.sign(steering);
      if (!air.turns && air.direction !== direction) {
        air.direction = direction;
        air.held = emptySpinHold();
      }
      if (air.direction === direction) {
        countSpinHold(air.held, strength, spinTime);
        this.commitSpinTurns();
      }
    }

    const progress = air.age / air.duration;
    this.height = air.lift * (1 - progress) + air.peak * 4 * progress * (1 - progress);
    const pitch = air.kind === "roller" ? 13 : 8;
    this.pitch = mix(pitch, -pitch, progress);
    const yaw = air.turns * 180 * air.direction;
    const secondsLeft = air.duration - air.age;
    const settle = delta > 0 ? delta / (delta + secondsLeft) : 0;
    this.yaw = mix(this.yaw, yaw, Math.max(1 - Math.exp(-10 * delta), settle));
    if (progress === 1) this.landJump();
  }

  landJump() {
    const { turns, direction } = this.air;
    this.air = null;
    this.height = 0;
    this.pitch = 0;
    this.yaw = 0;
    this.jumps++;
    const spin = turns * 180;
    this.lastSpin = spin;
    this.lastSpinDirection = spin ? direction : 0;
    this.bestSpin = Math.max(this.bestSpin, spin);
    if (spin) this.spins++;
    if (turns % 2) {
      const opposite = { right: "left", left: "right", forward: "fakie", fakie: "forward" };
      this.stance = opposite[this.stance];
    }
    const points = 10 + 15 * turns;
    this.score += points;
    this.signal("land", "ski-land", points);
  }

  finishGrind() {
    const points = this.grind.kind === "rail" ? 35 : 25;
    this.grind = null;
    this.height = 0;
    this.score += points;
    this.grinds++;
    this.signal("grind", null, points);
  }

  meetFeature(feature) {
    const offset = Math.abs(feature.x - this.position);
    feature.state = "passed";
    if (feature.kind === "tree") {
      if (this.height < 1.5 && offset < feature.width * 0.5 + 0.48) {
        feature.state = "hit";
        this.bumps++;
        this.velocity = Math.min(this.velocity, this.profile.start * 0.83);
        this.signal("hit", "ski-bump");
      } else {
        this.avoids++;
        this.score += 4;
      }
      return;
    }

    if (this.air || this.grind) return;
    if (feature.kind === "roller") {
      const armed = this.armedRoller === feature;
      this.armedRoller = null;
      if (armed || offset <= feature.width * 0.5 + 0.72) {
        feature.state = "hit";
        this.beginRollerJump(feature);
      }
      return;
    }

    if (offset <= feature.width * 0.5 + this.profile.grindMargin) {
      feature.state = "hit";
      this.grind = feature;
      this.height = feature.height;
      this.signal("grind", "ski-grind");
    }
  }

  advanceDownhill(delta) {
    const input = this.getSteering?.();
    const steering = Number.isFinite(input) ? clamp(input, -1, 1) : 0;
    const strength = Math.abs(steering);
    const wasOnSnow = !this.air && !this.grind;
    this.trackSpinLead(delta, steering, strength);
    this.steering = steering;
    const surface = courseAt(this.distance);
    const target = this.grind ? this.grind.x + 0.18 * steering : steering * (surface.halfWidth - 0.95);
    const response = this.grind ? 11 : this.profile.response * (this.air ? 0.49 : 1);
    this.position = mix(this.position, target, 1 - Math.exp(-response * delta));
    this.lean = mix(this.lean, steering, 1 - Math.exp(-5 * delta));

    const speed = this.profile.cruise - this.profile.edgeDrag * Math.abs(steering)
      - (surface.region === "trees" ? 1.15 : 0) - (this.grind ? 1.2 : 0);
    this.velocity = mix(this.velocity, speed, 1 - Math.exp(-1.14 * delta));
    this.peakSpeed = Math.max(this.peakSpeed, Math.round(this.velocity * 3.6));
    this.distance = Math.min(COURSE_END, this.distance + this.velocity * delta);

    if (this.air) this.advanceJump(delta, steering);
    if (this.grind && this.distance >= this.grind.z + this.grind.length * 0.5) this.finishGrind();
    const next = this.features[this.nextFeature];
    if (next?.kind === "roller" && !this.air && !this.grind &&
        this.distance >= next.z - next.length * 0.5 && Math.abs(next.x - this.position) <= next.width * 0.5) {
      this.armedRoller = next;
    }
    while (this.nextFeature < this.features.length && this.distance >= triggerAt(this.features[this.nextFeature])) {
      this.meetFeature(this.features[this.nextFeature]);
      this.nextFeature++;
    }
    if (this.getPitch) this.trackPitchTrick(delta);
    if (this.motionTricks && wasOnSnow && !this.air && !this.grind) {
      this.trackFlatGesture(delta, steering, strength);
    } else {
      this.flatNeutralTime = 0;
      this.flatGesture = null;
    }
  }

  advanceLift(delta) {
    this.liftProgress = Math.min(1, this.liftProgress + delta / LIFT_DURATION);
    if (this.liftProgress >= LIFT_TOWERS[this.liftTower]) {
      this.liftTower++;
      this.onSound?.("lift-clack", this.snapshot());
    }
  }

  tick(timestamp) {
    if (this.phase !== "running" && this.phase !== "lift") return;
    const seconds = this.previousFrame === undefined ? 0 : (timestamp - this.previousFrame) / 1000;
    const delta = clamp(seconds, 0, 0.1);
    this.previousFrame = timestamp;

    if (this.phase === "lift") {
      this.advanceLift(delta);
      if (this.liftProgress === 1) {
        this.finishLift();
        return;
      }
    } else {
      this.elapsed += delta;
      this.advanceDownhill(delta);
      this.traffic.advance(delta, this.distance);
      if (this.distance === COURSE_END) {
        this.phase = "finished";
        this.render();
        const stats = this.publish();
        this.onFinish?.(stats);
        return;
      }
    }

    this.drawAndSchedule();
  }
}
