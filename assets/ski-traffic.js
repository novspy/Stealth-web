const TAU = Math.PI * 2;
const TRAIL_STEP = 1.6;
const TRAIL_LENGTH = 9;

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

function smoothstep(value) {
  const amount = clamp(value, 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function mix(start, end, amount) {
  return start + (end - start) * amount;
}

function initialIdentities(random) {
  const identities = [];
  for (const equipment of ["snowboard", "skis"]) {
    for (const gender of ["female", "male"]) {
      for (let index = 0; index < 4; index++) {
        const adult = index < 3;
        identities.push({ equipment, gender, adult, expert: adult && equipment === "skis" && index < 2 });
      }
    }
  }
  for (let index = identities.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [identities[index], identities[swap]] = [identities[swap], identities[index]];
  }
  return identities;
}

function naturalX(route, z, halfWidth) {
  const room = halfWidth - 1.1;
  const offset = route.lane * Math.min(room, route.reach);
  const turn = route.carve * Math.min(room, 11.5) * Math.sin((z + route.offset) * TAU / route.wavelength);
  return offset + turn;
}

function featureRoutes(route, features, courseAt) {
  return features.map((feature) => {
    const halfWidth = courseAt(feature.z).halfWidth;
    const inner = halfWidth - 1.1;
    const clearance = feature.width * 0.5 + (feature.kind === "tree" ? 0.94 : 0.83);
    const left = feature.x - clearance;
    const right = feature.x + clearance;
    const preferLeft = naturalX(route, feature.z, halfWidth) < feature.x;
    const useLeft = left >= -inner && (preferLeft || right > inner);
    const core = feature.length * 0.5 + 1.65;

    return {
      z: feature.z,
      approach: core + (feature.kind === "roller" ? 23 : 19),
      core,
      lateral: useLeft ? left : right,
      useLeft,
    };
  });
}

function pathAt(route, z, course) {
  const natural = naturalX(route, z, course.halfWidth);
  const inner = course.halfWidth - 1.1;
  let totalWeight = 1;
  let adjustment = 0;
  for (const feature of route.features) {
    const distance = feature.z - z;
    if (distance > route.maximumApproach) break;
    if (Math.abs(distance) >= feature.approach) continue;
    const edge = feature.useLeft ? Math.min(natural, feature.lateral) : Math.max(natural, feature.lateral);
    if (Math.abs(distance) <= feature.core) return clamp(edge, -inner, inner);
    const ramp = (feature.approach - Math.abs(distance)) / (feature.approach - feature.core);
    const blend = smoothstep(ramp);
    const weight = blend / Math.max(1e-8, 1 - blend);
    adjustment += (edge - natural) * weight;
    totalWeight += weight;
  }

  return clamp(natural + adjustment / totalWeight, -inner, inner);
}

export class SkiTraffic {
  constructor({ courseAt, features, totalDistance, random = Math.random }) {
    this.courseAt = courseAt;
    this.features = features;
    this.totalDistance = totalDistance;
    this.random = random;
    this.riders = [];
    this.identities = [];
    this.nextId = 0;
    this.elapsed = 0;
    this.releaseAt = 1.25;
    this.releases = 0;

    for (let z = 17; z < totalDistance - 19; z += 16 + random() * 10) this.spawn(z);
  }

  nextIdentity(preference) {
    if (!this.identities.length) this.identities = initialIdentities(this.random);
    if (preference === undefined) return this.identities.shift();
    const preferred = ({ expert }) => expert === (preference === "expert");
    if (!this.identities.some(preferred)) this.identities.push(...initialIdentities(this.random));
    return this.identities.splice(this.identities.findIndex(preferred), 1)[0];
  }

  spawn(z, preference) {
    const random = this.random;
    const identity = this.nextIdentity(preference);
    const lane = (random() < 0.5 ? -1 : 1) * ((identity.expert ? 0.36 : 0.24) + 0.29 * random());
    const route = {
      lane,
      reach: random() < 0.24 ? 19 : 12.6,
      wavelength: identity.expert ? 53 + random() * 15 : 67 + random() * 27,
      carve: identity.expert ? 0.19 + random() * 0.09 : 0.09 + random() * 0.10,
      offset: random() * 105,
    };
    route.features = featureRoutes(route, this.features, this.courseAt);
    route.maximumApproach = Math.max(0, ...route.features.map(({ approach }) => approach));
    const speed = identity.expert ? 26.4 + random() * 5.8 : identity.adult ? 13 + random() * 9 : 9 + random() * 6;
    const rider = {
      ...identity,
      id: this.nextId++,
      variant: Math.floor(random() * 8),
      stance: identity.equipment === "skis" ? "forward" : random() < 0.54 ? "right" : "left",
      z,
      x: 0,
      lean: 0,
      heading: 0,
      opacity: 0,
      cruise: speed,
      speed: z < 12 ? speed * 0.74 : speed,
      route,
      trail: [],
      trailZ: Math.max(0, Math.ceil(z / TRAIL_STEP) * TRAIL_STEP - (TRAIL_LENGTH - 1) * TRAIL_STEP),
    };
    this.place(rider, 0);
    this.riders.push(rider);
  }

  course(z) {
    return this.courseAt(clamp(z, 0, this.totalDistance));
  }

  path(route, z) {
    const course = this.course(z);
    const x = pathAt(route, z, course);
    return { x, worldX: course.center + x };
  }

  sample(route, z) {
    const past = this.path(route, z - 0.55);
    const future = this.path(route, z + 0.55);
    return { z, x: this.path(route, z).x, heading: Math.atan2(future.worldX - past.worldX, 1.1) };
  }

  place(rider, delta) {
    const { route, z } = rider;
    const past = this.path(route, z - 1.1);
    const current = this.path(route, z);
    const future = this.path(route, z + 1.1);
    rider.x = current.x;
    rider.heading = Math.atan2(future.worldX - past.worldX, 2.2);
    const curvature = (past.worldX + future.worldX - current.worldX * 2) / (1.1 * 1.1);
    const balance = clamp(curvature * rider.speed * rider.speed / (rider.expert ? 21 : 26), -0.94, 0.94);
    rider.lean = delta > 0 ? mix(rider.lean, balance, 1 - Math.exp(-5 * delta)) : balance;
    rider.opacity = smoothstep(z / 10) * smoothstep((this.totalDistance - z) / 18);

    if (rider.expert) {
      while (rider.trailZ <= z) {
        rider.trail.push(this.sample(route, rider.trailZ));
        if (rider.trail.length > TRAIL_LENGTH) rider.trail.shift();
        rider.trailZ += TRAIL_STEP;
      }
    }
  }

  advance(delta, playerZ) {
    if (!delta) return;
    this.elapsed += delta;

    for (let index = this.riders.length - 1; index >= 0; index--) {
      const rider = this.riders[index];
      const region = this.course(rider.z).region;
      const reduction = region === "trees" ? 0.89 : region === "park" ? 0.92 : 1;
      const runout = smoothstep((this.totalDistance - rider.z) / 85);
      const target = mix(6.2, rider.cruise * reduction, runout);
      rider.speed = mix(rider.speed, target, 1 - Math.exp(-1.35 * delta));
      rider.z += rider.speed * delta;
      if (rider.z >= this.totalDistance) {
        this.riders.splice(index, 1);
        continue;
      }
      this.place(rider, delta);
    }

    if (this.elapsed < this.releaseAt) return;
    // Enter beyond the drawn course, where faster guests can approach from
    // behind and slower groups can come into view further down the piste.
    const ahead = this.releases % 2 === 1 && playerZ + 318 < this.totalDistance;
    const z = ahead ? playerZ + 287 + this.random() * 17 : Math.max(0, playerZ - 37 - this.random() * 10);
    if (this.riders.some((rider) => Math.abs(rider.z - z) < 7)) {
      this.releaseAt = this.elapsed + 0.55;
      return;
    }
    this.spawn(z, ahead ? "casual" : "expert");
    this.releases++;
    this.releaseAt = this.elapsed + 2.7 + this.random() * 1.85;
  }
}
