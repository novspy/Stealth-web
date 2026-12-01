const RAD_PER_DEGREE = Math.PI / 180;
const SMOOTHING_MS = 65;
const LEAVE_CENTER_DEGREES = 8;
const RETURN_TO_CENTER_DEGREES = 4;
const STEERING_DEAD_ZONE_DEGREES = 2.5;
const FULL_STEERING_DEGREES = 18;
const FIRST_READING_TIMEOUT_MS = 2500;

function normalizeRotation(degrees) {
  const quarterTurns = Number.isFinite(degrees) ? Math.round(degrees / 90) : 0;
  return ((quarterTurns % 4 + 4) % 4) * 90;
}

export class MotionInput {
  #onStatus;
  #status = "idle";
  #attempt = 0;
  #startPromise = null;
  #resolveStart = null;
  #readingTimer = null;
  #effectiveAngle = null;
  #nativeAngle = null;
  #displayRotation = 0;
  #latestOrientation = null;
  #latestTilt = null;
  #latestPitch = null;
  #neutralTilt = 0;
  #neutralPitch = 0;
  #smoothedTilt = 0;
  #smoothedPitch = 0;
  #lastUpdate = 0;
  #lane = 1;
  #reversed = false;

  constructor({ onStatus = () => {} } = {}) {
    this.#onStatus = onStatus;
  }

  get status() {
    return this.#status;
  }

  // Calibrated sideways tilt in degrees. Positive values move toward the right.
  get tilt() {
    if (this.#status === "active") this.#syncScreenRotation();
    this.#updateAxes();
    return this.#reversed ? -this.#smoothedTilt : this.#smoothedTilt;
  }

  // Calibrated fore/aft tilt in degrees. Positive lifts the displayed top edge.
  get pitch() {
    if (this.#status === "active") this.#syncScreenRotation();
    this.#updateAxes();
    return this.#smoothedPitch;
  }

  get steering() {
    const tilt = this.tilt;
    const magnitude = Math.abs(tilt);
    if (magnitude <= STEERING_DEAD_ZONE_DEGREES) return 0;

    const travel = FULL_STEERING_DEGREES - STEERING_DEAD_ZONE_DEGREES;
    return Math.sign(tilt) * Math.min(1, (magnitude - STEERING_DEAD_ZONE_DEGREES) / travel);
  }

  get lane() {
    const tilt = this.tilt;

    if (tilt <= -LEAVE_CENTER_DEGREES || (this.#lane === 0 && tilt <= -RETURN_TO_CENTER_DEGREES)) {
      this.#lane = 0;
    } else if (tilt >= LEAVE_CENTER_DEGREES || (this.#lane === 2 && tilt >= RETURN_TO_CENTER_DEGREES)) {
      this.#lane = 2;
    } else {
      this.#lane = 1;
    }

    return this.#lane;
  }

  // Call directly from a user gesture so Safari can ask for permission.
  start() {
    if (this.#startPromise) return this.#startPromise;
    if (this.#status === "active") return Promise.resolve("active");
    if (!window.isSecureContext) return Promise.resolve(this.#setStatus("insecure"));

    const orientation = window.DeviceOrientationEvent;
    if (!orientation && !("ondeviceorientation" in window)) {
      return Promise.resolve(this.#setStatus("unavailable"));
    }

    const attempt = ++this.#attempt;
    const promise = new Promise((resolve) => { this.#resolveStart = resolve; });
    this.#startPromise = promise;

    if (typeof orientation?.requestPermission === "function") {
      this.#setStatus("requesting");
      this.#requestPermission(orientation, attempt);
    } else {
      this.#waitForReading();
    }

    return promise;
  }

  recalibrate() {
    if (this.#status === "active") this.#syncScreenRotation();
    if (this.#latestTilt === null || this.#latestOrientation === null) return false;

    this.#centerOnLatestReading();
    return true;
  }

  setReversed(reversed) {
    this.#reversed = Boolean(reversed);
  }

  // Match any clockwise CSS rotation applied to the game viewport.
  setDisplayRotation(degrees) {
    this.#displayRotation = normalizeRotation(degrees);
  }

  stop() {
    this.#attempt++;
    this.#effectiveAngle = null;
    this.#nativeAngle = null;
    this.#latestOrientation = null;
    this.#clearReading();
    this.#finish("idle");
  }

  async #requestPermission(orientation, attempt) {
    if (attempt !== this.#attempt) return;

    let permission;
    try {
      permission = await orientation.requestPermission();
    } catch {
      permission = "denied";
    }

    if (attempt !== this.#attempt) return;
    if (permission === "granted") {
      this.#waitForReading();
    } else {
      this.#finish("denied");
    }
  }

  #waitForReading() {
    window.addEventListener("deviceorientation", this.#readOrientation);
    this.#readingTimer = window.setTimeout(() => this.#finish("no-data"), FIRST_READING_TIMEOUT_MS);
    this.#setStatus("waiting");
  }

  #readOrientation = ({ beta, gamma }) => {
    const angle = this.#syncScreenRotation();
    const reading = { beta, gamma };
    if (!this.#applyOrientation(reading, angle)) return;

    this.#latestOrientation = reading;
    if (this.#status === "waiting") this.#finish("active");
  };

  #applyOrientation({ beta, gamma }, angle) {
    const landscape = angle === 90 || angle === 270;
    if (!Number.isFinite(landscape ? beta : gamma)) return false;

    this.#updateAxes();

    // Project the upward vertical onto device X and Y. A quarter turn changes
    // which device axis is screen-right versus screen-up.
    const betaAngle = Number.isFinite(beta) ? beta * RAD_PER_DEGREE : 0;
    const verticalX = Number.isFinite(gamma) ? -Math.sin(gamma * RAD_PER_DEGREE) * Math.cos(betaAngle) : 0;
    const verticalY = Math.sin(betaAngle);
    const firstReading = this.#latestTilt === null;
    const direction = angle >= 180 ? -1 : 1;
    this.#latestTilt = direction * Math.asin(landscape ? verticalY : -verticalX) / RAD_PER_DEGREE;

    if (Number.isFinite(landscape ? gamma : beta)) {
      const pitch = direction * Math.asin(landscape ? verticalX : verticalY) / RAD_PER_DEGREE;
      if (this.#latestPitch === null) this.#neutralPitch = pitch;
      this.#latestPitch = pitch;
    } else {
      this.#latestPitch = null;
      this.#smoothedPitch = 0;
    }

    if (firstReading) this.#centerOnLatestReading();
    return true;
  }

  #syncScreenRotation() {
    const modernAngle = window.screen?.orientation?.angle;
    const rawAngle = Number.isFinite(modernAngle) ? modernAngle : window.orientation;
    const nativeAngle = normalizeRotation(rawAngle);
    // A counterclockwise turn of the phone rotates the viewport clockwise
    // relative to the sensor axes, in the same direction as a positive CSS turn.
    const angle = (nativeAngle + this.#displayRotation) % 360;

    if (nativeAngle !== this.#nativeAngle) {
      this.#nativeAngle = nativeAngle;
      this.#latestOrientation = null;
    }

    if (angle !== this.#effectiveAngle) {
      this.#effectiveAngle = angle;
      this.#clearReading();
      // A CSS-only turn can reuse the last hardware reading even if the device
      // stays still and the browser sends no new event before play starts.
      if (this.#latestOrientation) this.#applyOrientation(this.#latestOrientation, angle);
    }

    return angle;
  }

  #centerOnLatestReading() {
    this.#neutralTilt = this.#latestTilt;
    this.#neutralPitch = this.#latestPitch ?? 0;
    this.#smoothedTilt = 0;
    this.#smoothedPitch = 0;
    this.#lastUpdate = performance.now();
    this.#lane = 1;
  }

  #clearReading() {
    this.#latestTilt = null;
    this.#latestPitch = null;
    this.#smoothedTilt = 0;
    this.#smoothedPitch = 0;
    this.#lane = 1;
  }

  #updateAxes() {
    if (this.#latestTilt === null) return;

    const now = performance.now();
    const weight = 1 - Math.exp(-(now - this.#lastUpdate) / SMOOTHING_MS);
    const relativeTilt = this.#latestTilt - this.#neutralTilt;
    this.#smoothedTilt += (relativeTilt - this.#smoothedTilt) * weight;
    if (this.#latestPitch !== null) {
      const relativePitch = this.#latestPitch - this.#neutralPitch;
      this.#smoothedPitch += (relativePitch - this.#smoothedPitch) * weight;
    }
    this.#lastUpdate = now;
  }

  #finish(status) {
    window.clearTimeout(this.#readingTimer);
    this.#readingTimer = null;
    if (status !== "active") window.removeEventListener("deviceorientation", this.#readOrientation);

    const resolve = this.#resolveStart;
    this.#resolveStart = null;
    this.#startPromise = null;
    resolve?.(status);
    this.#setStatus(status);
  }

  #setStatus(status) {
    if (status !== this.#status) {
      this.#status = status;
      this.#onStatus(status);
    }

    return status;
  }
}
