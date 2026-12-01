import { BallRun } from "./ball-run.js";
import { MotoRide } from "./moto-ride.js";
import { BoatRide } from "./boat-ride.js";
import { SkiResort } from "./ski-resort.js";
import { GameAudio } from "./audio.js";
import { MotionInput } from "./input.js";
import "./version.js";

const games = [
  {
    id: "ball-run",
    name: "光轨收球",
    category: "竖屏 · 三轨收集",
    orientation: "portrait",
    canvasLabel: "三条光轨",
    preview: "在三条光轨上追逐同色球，拿金币，穿圆环。",
    description: "左右倾斜训练板，带着自己的彩球在三条光轨之间移动。",
    artwork: "./assets/track-hero.webp",
    rules: [
      "撞击同色球，避开带有另一种标记的异色球。",
      "拾取金币、穿过圆环得分。穿过横门后，跟随自己的新颜色。",
    ],
    results: [
      ["collected", "同色球"], ["coins", "金币"], ["rings", "圆环"], ["bestStreak", "最高连击"],
    ],
    create: (canvas, options) => new BallRun(canvas, options),
  },
  {
    id: "moto-ride",
    name: "山野骑行",
    category: "横屏 · 摩托驾驶",
    orientation: "landscape",
    steering: true,
    centeredLabel: "车身居中",
    engine: { type: "moto", topSpeed: 110, launch: "moto-rev" },
    canvasLabel: "第一人称山间公路",
    preview: "沿山间公路骑行，穿过路标并避让车辆。",
    description: "横放手机，以第一人称骑过山谷、林地和弯道。左右倾斜训练板来转向。",
    artwork: "./assets/moto-cover.webp",
    rules: [
      "摩托自动前进。左右倾斜调整路线，身体回正时车身逐渐回到路中央。",
      "穿越发光路标、避让车辆可得分。轻微碰撞会减速，训练继续计时。",
    ],
    results: [
      ["distance", "骑行距离", (metres) => `${metres} 米`], ["checkpoints", "通过路标"],
      ["passes", "成功避让"], ["bumps", "碰撞次数"],
    ],
    create: (canvas, options) => new MotoRide(canvas, options),
  },
  {
    id: "boat-ride",
    name: "逐浪快艇",
    category: "横屏 · 湖面驾驶",
    orientation: "landscape",
    steering: true,
    centeredLabel: "船身居中",
    engine: { type: "boat", topSpeed: 95, launch: "boat-start" },
    canvasLabel: "湖面快艇航道",
    preview: "驾驶快艇穿过湖面航标，避开漂浮障碍。",
    description: "横放手机，跟随快艇驶过林间湖泊。左右倾斜训练板，在水面连续转向。",
    artwork: "./assets/boat-cover.webp",
    rules: [
      "快艇自动前进。左右倾斜改变航向，身体回正时船身逐渐回到航道中央。",
      "穿越发光航标、避开漂浮障碍可得分。碰撞会短暂减速，训练继续计时。",
    ],
    results: [
      ["distance", "航行距离", (metres) => `${metres} 米`], ["checkpoints", "通过航标"],
      ["passes", "成功避让"], ["bumps", "碰撞次数"],
    ],
    create: (canvas, options) => new BoatRide(canvas, options),
  },
  {
    id: "ski-resort",
    name: "雪岭滑雪场",
    category: "横屏 · 单板 / 双板",
    orientation: "landscape",
    steering: true,
    piste: true,
    centeredLabel: "居中滑行",
    canvasLabel: "雪岭滑雪道与上行缆车",
    preview: "从山顶滑过公园道和林间雪道，再搭缆车上山。",
    description: "选单板或双板，从雪岭山顶滑到山脚。左右倾斜训练板，控制转向与空中转体。",
    artwork: "./assets/ski-cover.webp",
    rules: [
      "压雪道之后是公园道和林间道。对准 Box 或圆柱杆可滑过道具，波浪凸起会带你起跳。",
      "波浪起跳前后向一侧倾斜，轻倾即可带出 180°，加大幅度或延长保持时间可做更大转体。",
      "在开阔雪面，前后抬压训练板或点「起跳转体」可以起跳，侧倾可加大转体角度。快速侧倾也可做平花。点「视角」切换全身、半身和小腿，转体时自动展示全身。",
      "到达山脚后可乘缆车观景，点「视角」切换全身、半身和距离最近，也可直达山顶继续滑行。",
    ],
    results: [
      ["distance", "滑行距离", (metres) => `${metres} 米`], ["elapsedSeconds", "滑行时间", formatTime],
      ["spins", "落地转体"], ["bestSpin", "最大转体", (degrees) => `${degrees}°`],
    ],
    create: (canvas, options) => new SkiResort(canvas, options),
  },
];

const get = (id) => document.getElementById(id);
const durations = [30, 45, 60];
const equipmentModes = { snowboard: "单板", skis: "双板" };
const skiViewNames = { full: "全身", half: "半身", legs: "小腿" };
const skiViews = Object.keys(skiViewNames);
const skiStances = { right: "右脚在前", left: "左脚在前", forward: "前向滑行", fakie: "倒滑" };
const skiRegions = { groomed: "机压道", park: "公园道", trees: "林间道" };
const laneNames = ["左侧轨道", "中间轨道", "右侧轨道"];
const colorLabels = {
  lime: { symbol: "◆", name: "绿色球" },
  cyan: { symbol: "▲", name: "蓝色球" },
};
const motionMessages = {
  requesting: "请在浏览器弹窗中允许动作与方向访问。",
  waiting: "正在读取传感器。请把训练板保持在中间位置。",
  denied: "浏览器拒绝了体感权限。可检查网站权限，或选择触屏 / 键盘。",
  insecure: "体感控制需要受信任的 HTTPS 地址。你仍可使用触屏 / 键盘。",
  unavailable: "这个浏览器未提供动作与方向数据。请尝试 Safari 或 Chrome，或选择触屏 / 键盘。",
  "no-data": "没有收到传感器数据。请检查浏览器的动作权限，或选择触屏 / 键盘。",
};

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const storedSettings = readStorage("stealth-motion-settings", {});
const storedRecords = readStorage("stealth-motion-records", {});
const records = typeof storedRecords === "object" && !Array.isArray(storedRecords) ? storedRecords : {};
const motion = new MotionInput({ onStatus: renderMotionStatus });
const audio = new GameAudio({ enabled: storedSettings.sound !== false });
const landscapeQuery = matchMedia("(orientation: landscape)");
const touchDevice = matchMedia("(any-pointer: coarse)");
const laneMeter = [...document.querySelectorAll(".lane-meter span")];
const tapButtons = [...document.querySelectorAll("[data-lane]")];
const soundButtons = [...document.querySelectorAll("[data-toggle-sound]")];
const setupModes = [...document.querySelectorAll("[data-mode]")];
const setupDurations = [...document.querySelectorAll("[data-duration]")];
const setupEquipment = [...document.querySelectorAll("[data-equipment]")];
const gameViews = { home: get("home-view"), setup: get("setup-view"), game: get("game-view") };
const overlays = {
  countdown: get("countdown-panel"),
  paused: get("pause-panel"),
  finished: get("result-panel"),
  summit: get("summit-panel"),
};

let view = "home";
let chosenGame = games[0];
let run;
let duration = durations.includes(storedSettings.duration) ? storedSettings.duration : 45;
let equipment = storedSettings.equipment === "skis" ? "skis" : "snowboard";
let skiView = skiViews.includes(storedSettings.skiView) ? storedSettings.skiView : "legs";
let liftView = skiViews.includes(storedSettings.liftView) ? storedSettings.liftView : "legs";
let reversed = storedSettings.reversed === true;
let landscapeRotation = storedSettings.landscapeRotation === -90 ? -90 : 90;
let landscapeLock;
let mode = touchDevice.matches ? "motion" : "touch";
let soundEnabled = storedSettings.sound !== false;
let engineSpeed = 0;
let skiStats;
let spinFeedbackTimer;
let manualLane = 0;
let displayedLane;
let phase = "idle";
let pausedPhase = "running";
let countdownTimer;
let meterFrame;
let wake;
let wakeTicket = 0;
let preparing = false;
let startTicket = 0;
let recordSaved = true;

function setView(next, focusId) {
  view = next;
  if (next !== "game") releaseLandscapeLock();
  syncGameRotation();
  document.body.dataset.view = next;
  for (const [name, section] of Object.entries(gameViews)) section.hidden = name !== next;
  get("site-header").hidden = next === "game";
  window.scrollTo(0, 0);
  if (focusId) get(focusId).focus({ preventScroll: true });
}

function closeRun() {
  ++startTicket;
  preparing = false;
  clearInterval(countdownTimer);
  run?.destroy();
  run = undefined;
  phase = "idle";
  engineSpeed = 0;
  skiStats = undefined;
  hideSpinFeedback();
  audio.stopEngine();
  audio.stopSkiAudio();
  releaseWake();
}

function showHome() {
  closeRun();
  motion.stop();
  cancelAnimationFrame(meterFrame);
  renderHomeRecord();
  setView("home", "home-title");
}

function openSetup(game) {
  closeRun();
  chosenGame = game;
  get("setup-title").textContent = game.name;
  get("setup-description").textContent = game.description;
  get("setup-art").style.setProperty("--setup-art", `url("${new URL(game.artwork, document.baseURI)}")`);
  get("setup-rules").replaceChildren(...game.rules.map((rule) => {
    const item = document.createElement("li");
    item.textContent = rule;
    return item;
  }));
  renderSettings();
  setView("setup", "setup-title");
  if (mode === "motion" && motion.status === "active") startMeter();
}

function renderCatalog() {
  for (const game of games) {
    const card = document.createElement("article");
    card.className = "game-card";
    card.dataset.game = game.id;
    const art = document.createElement("img");
    art.className = "card-art";
    art.src = game.artwork;
    art.alt = "";
    const tag = document.createElement("span");
    tag.className = "card-tag";
    tag.textContent = game.category;
    const content = document.createElement("div");
    content.className = "card-content";
    const title = document.createElement("h3");
    title.textContent = game.name;
    const description = document.createElement("p");
    description.textContent = game.preview;
    const select = document.createElement("button");
    select.type = "button";
    select.className = "primary-button";
    select.textContent = "选择游戏";
    select.setAttribute("aria-label", `选择${game.name}`);
    select.addEventListener("click", () => openSetup(game));
    content.append(title, description, select);
    card.append(art, tag, content);
    get("game-list").append(card);
  }
}

function getBest(game, slot) {
  const score = records[game.id]?.[slot];
  return Number.isSafeInteger(score) && score >= 0 ? score : undefined;
}

function recordLabel(game, slot) {
  return game.piste ? equipmentModes[slot] : `${slot} 秒`;
}

function renderHomeRecord() {
  const entries = games.flatMap((game) => {
    const slots = game.piste ? Object.keys(equipmentModes) : durations;
    return slots.map((slot) => ({ game, slot, score: getBest(game, slot) }));
  }).filter(({ score }) => score !== undefined);
  entries.sort((a, b) => b.score - a.score);
  const best = entries[0];
  get("home-best").textContent = best?.score ?? "—";
  get("home-best-label").textContent = best
    ? `${best.game.name} · ${recordLabel(best.game, best.slot)}${recordSaved ? "" : " · 本次打开有效"}`
    : "完成一场训练后自动记录";
}

function renderSettings() {
  for (const button of setupDurations) button.setAttribute("aria-pressed", Number(button.dataset.duration) === duration);
  for (const button of setupEquipment) button.setAttribute("aria-pressed", button.dataset.equipment === equipment);
  for (const button of setupModes) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  get("duration-field").hidden = Boolean(chosenGame.piste);
  get("equipment-field").hidden = !chosenGame.piste;
  get("motion-panel").hidden = mode !== "motion";
  get("touch-hint").hidden = mode !== "touch";
  get("touch-hint").textContent = chosenGame.piste
    ? "用左、中、右键控制方向，腾空时转向可带动转体。可点「起跳转体」，键盘用空格起跳、C 切换视角。"
    : "点击左、中、右控制键。键盘可用方向键或 A、S、D。";
  get("reverse").checked = reversed;
  renderOrientation();
  const slot = chosenGame.piste ? equipment : duration;
  const best = getBest(chosenGame, slot);
  const label = recordLabel(chosenGame, slot);
  get("setup-best").textContent = best === undefined ? `${label}纪录 · 暂无` : `${label}纪录 · ${best} 分`;
  renderMotionStatus(motion.status);
}

function renderMotionStatus(status) {
  const placement = chosenGame.orientation === "landscape" ? "横放" : "竖放";
  const indicator = chosenGame.steering ? "转向指示" : "轨道指示";
  const message = status === "idle" ? `将手机${placement}在训练板上，保持中间姿势，再启用体感。`
    : status === "active" ? `体感已就绪。试着向左右倾斜，观察${indicator}。`
    : motionMessages[status];
  get("motion-status").textContent = message;
  const waiting = status === "waiting" || status === "requesting";
  get("calibrate").disabled = waiting || preparing || needsPortrait();
  get("calibrate").textContent = status === "active" ? "校准中位" : waiting ? "正在启用体感" : "启用体感";
  if (status === "active" && view === "setup") startMeter();
  if (status !== "active") paintMeter(1);
}

function paintMeter(lane) {
  laneMeter.forEach((cell, index) => cell.classList.toggle("current", index === lane));
}

function startMeter() {
  cancelAnimationFrame(meterFrame);
  const update = () => {
    if (view !== "setup" || mode !== "motion" || motion.status !== "active") return;
    const choice = chosenGame.steering ? steeringDirection(motion.steering) + 1 : motion.lane;
    paintMeter(choice);
    meterFrame = requestAnimationFrame(update);
  };
  update();
}

function saveSettings() {
  writeStorage("stealth-motion-settings", { duration, equipment, skiView, liftView, reversed, landscapeRotation, sound: soundEnabled });
}

function needsPortrait() {
  return chosenGame.orientation === "portrait" && touchDevice.matches && landscapeQuery.matches;
}

const portraitMessage = "请将手机转回竖屏。如果屏幕没有跟随旋转，请检查系统的方向锁定。";

function syncGameRotation() {
  const virtual = view !== "home" && chosenGame.orientation === "landscape" &&
    touchDevice.matches && !landscapeQuery.matches;
  const rotatingGameView = virtual && view === "game";
  if (rotatingGameView) gameViews.game.dataset.displayRotation = landscapeRotation;
  else delete gameViews.game.dataset.displayRotation;
  motion.setDisplayRotation(virtual ? landscapeRotation : 0);
  get("flip-landscape").hidden = !rotatingGameView;
}

function exitGameFullscreen() {
  if (document.fullscreenElement === document.documentElement) {
    document.exitFullscreen().catch(() => {});
  }
}

function releaseLandscapeLock() {
  const request = landscapeLock;
  landscapeLock = undefined;
  if (!request) return;
  if (request.locking) {
    try { request.orientation.unlock(); } catch { }
  }
  if (request.ownsFullscreen) exitGameFullscreen();
}

// CSS handles the layout immediately while the browser tries native orientation lock.
async function requestLandscapeLock() {
  const orientation = window.screen.orientation;
  if (chosenGame.orientation !== "landscape" || !touchDevice.matches || landscapeLock ||
      typeof orientation?.lock !== "function" || typeof orientation.unlock !== "function") return;
  const request = { orientation, ownsFullscreen: false, locking: false };
  landscapeLock = request;
  try {
    if (!document.fullscreenElement && document.fullscreenEnabled &&
        typeof document.documentElement.requestFullscreen === "function") {
      await document.documentElement.requestFullscreen();
      request.ownsFullscreen = true;
    }
    if (landscapeLock !== request) {
      if (request.ownsFullscreen) {
        if (landscapeLock) landscapeLock.ownsFullscreen = true;
        else exitGameFullscreen();
      }
      return;
    }
    request.locking = true;
    await orientation.lock("landscape");
  } catch {
    if (landscapeLock === request) releaseLandscapeLock();
  }
}

function renderOrientation() {
  const wrong = needsPortrait();
  const hint = get("orientation-hint");
  hint.hidden = !wrong;
  hint.textContent = wrong ? portraitMessage : "";
  get("start-game").disabled = preparing || wrong;
  get("replay-game").disabled = wrong;
  get("resume-game").disabled = wrong;
}

function renderSound() {
  for (const button of soundButtons) {
    button.textContent = soundEnabled ? "音效开" : "音效关";
    button.setAttribute("aria-pressed", soundEnabled);
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  audio.setEnabled(soundEnabled);
  if (soundEnabled) {
    audio.unlock().then((ready) => {
      if (!ready || !soundEnabled) return;
      if (chosenGame.piste && (phase === "running" || phase === "lift")) syncSkiAudio();
      else if (phase === "running" && chosenGame.engine) audio.setEngine(engineSpeed, chosenGame.engine.type);
      else audio.play("countdown");
    });
  }
  saveSettings();
  renderSound();
}

function setMode(next) {
  mode = next;
  if (mode === "touch") {
    if (preparing) releaseLandscapeLock();
    ++startTicket;
    preparing = false;
    motion.stop();
    cancelAnimationFrame(meterFrame);
  }
  renderSettings();
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function paintHud(stats) {
  const skiing = Boolean(chosenGame.piste);
  const inLift = skiing && (phase === "lift" || (phase === "paused" && pausedPhase === "lift"));
  gameViews.game.toggleAttribute("data-lift-hud", inLift);
  if (skiing) paintSkiHud(stats, inLift);
  else {
    get("time-left").textContent = formatTime(stats.remaining);
    get("time-bar").style.transform = `scaleX(${stats.remaining / duration})`;
  }
  get("score").textContent = stats.score;
  get("game-metric").textContent = chosenGame.steering ? stats.speed ?? 0 : stats.streak;
  if (chosenGame.engine && phase === "running") {
    engineSpeed = Math.max(0, Math.min(1, (stats.speed ?? 0) / chosenGame.engine.topSpeed));
    audio.setEngine(engineSpeed, chosenGame.engine.type);
  }
  const label = colorLabels[stats.playerColor];
  const badge = get("game-color");
  badge.hidden = !label;
  if (label) {
    badge.dataset.color = stats.playerColor;
    get("color-symbol").textContent = label.symbol;
    get("color-label").textContent = `当前目标 ${label.name}`;
  }
}

function paintSkiHud(stats, inLift) {
  if (phase === "running") {
    const previousAngle = skiStats?.airborne ? skiStats.trickAngle : 0;
    const angle = stats.airborne ? stats.trickAngle : stats.lastSpin;
    const newSpin = stats.airborne || stats.spins > (skiStats?.spins ?? 0);
    if (newSpin && angle && angle !== previousAngle) showSpinFeedback(angle);
  }
  skiStats = stats;
  const remaining = stats.remainingDistance ?? 0;
  const ratio = inLift ? stats.liftProgress ?? 0 : remaining / (stats.totalDistance || 1);
  get("game-primary-label").textContent = inLift ? "上行缆车" : "剩余雪道";
  get("time-left").textContent = inLift ? `${Math.round(ratio * 100)}%` : `${Math.ceil(remaining)} 米`;
  get("time-bar").style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
  get("ski-zone").textContent = skiRegions[stats.region] ?? skiRegions.groomed;
  get("ski-hud").hidden = inLift;
  get("ski-stance").textContent = skiStances[stats.stance] ?? "";
  get("ski-stance").hidden = inLift;
  get("ski-trick-button").disabled = !stats.trickReady;
  syncSkiAudio();
}

function showSpinFeedback(angle) {
  const feedback = get("ski-trick");
  feedback.hidden = false;
  feedback.textContent = `${angle}°`;
  clearTimeout(spinFeedbackTimer);
  spinFeedbackTimer = setTimeout(hideSpinFeedback, 1000);
}

function hideSpinFeedback() {
  clearTimeout(spinFeedbackTimer);
  spinFeedbackTimer = undefined;
  const feedback = get("ski-trick");
  feedback.hidden = true;
  feedback.textContent = "";
}

function syncSkiAudio() {
  if (!skiStats || (phase !== "running" && phase !== "lift")) return;
  const { speed, edge, equipment, surface } = skiStats;
  audio.setSkiAudio({ speed, edge, equipment, surface, phase: phase === "lift" ? "lift" : "downhill" });
}

function paintLane(lane) {
  if (lane === displayedLane) return;
  displayedLane = lane;
  const labels = chosenGame.steering ? ["向左转", chosenGame.centeredLabel, "向右转"] : laneNames;
  get("game-lane-text").textContent = labels[lane + 1];
  for (const button of tapButtons) button.setAttribute("aria-pressed", Number(button.dataset.lane) === lane);
}

function readGameLane() {
  const lane = mode === "motion" ? motion.lane - 1 : manualLane;
  paintLane(lane);
  return lane;
}

function steeringDirection(steering) {
  return Math.abs(steering) < 0.13 ? 0 : Math.sign(steering);
}

function readGameSteering() {
  const steering = mode === "motion" ? motion.steering : manualLane;
  paintLane(steeringDirection(steering));
  return steering;
}

function setOverlay(next) {
  phase = next;
  if (next !== "running") {
    audio.stopEngine();
    hideSpinFeedback();
  }
  if (next !== "running" && next !== "lift") audio.stopSkiAudio();
  gameViews.game.dataset.phase = next;
  get("game-overlay").hidden = !overlays[next];
  for (const [state, panel] of Object.entries(overlays)) panel.hidden = next !== state;
  get("pause-game").disabled = next !== "running" && next !== "lift";
  for (const button of tapButtons) button.disabled = next !== "running";
  get("lift-controls").hidden = next !== "lift";
  const skiing = chosenGame.piste && next === "running";
  const canChangeSkiView = chosenGame.piste && (next === "running" || next === "lift");
  get("ski-view-button").hidden = !canChangeSkiView;
  if (canChangeSkiView) renderSkiViewLabel();
  get("ski-trick-controls").hidden = !skiing;
}

function renderSkiViewLabel() {
  const inLift = phase === "lift";
  const camera = inLift ? liftView : skiView;
  const label = inLift && camera === "legs" ? "距离最近" : skiViewNames[camera];
  const button = get("ski-view-button");
  button.textContent = `视角 · ${label}`;
  button.setAttribute("aria-label", `切换${inLift ? "缆车" : "滑雪"}视角，当前为${label}`);
}

function cycleSkiView() {
  if (!chosenGame.piste || (phase !== "running" && phase !== "lift")) return;
  const inLift = phase === "lift";
  const next = skiViews[(skiViews.indexOf(inLift ? liftView : skiView) + 1) % skiViews.length];
  if (inLift) {
    liftView = next;
    run.setLiftView(next);
  } else {
    skiView = next;
    run.setView(next);
  }
  renderSkiViewLabel();
  saveSettings();
}

function requestSkiTrick() {
  if (!chosenGame.piste || phase !== "running") return;
  run.requestTrick();
}

function syncGameMode() {
  const action = chosenGame.steering ? "转向" : "切换轨道";
  get("game-mode-text").textContent = mode === "motion" ? `倾斜训练板${action}` : `点按${action}`;
  get("tap-controls").hidden = mode !== "touch";
  get("tap-controls").setAttribute("aria-label", `触屏${action}`);
  const labels = chosenGame.steering ? ["左转", "居中", "右转"] : ["左轨", "中轨", "右轨"];
  tapButtons.forEach((button, index) => { button.textContent = labels[index]; });
}

function showCountdown(audioReady) {
  closeRun();
  cancelAnimationFrame(meterFrame);
  manualLane = 0;
  displayedLane = undefined;
  get("game-name").textContent = chosenGame.name;
  get("game-primary-label").textContent = chosenGame.piste ? "剩余雪道" : "剩余时间";
  const metricPanel = get("game-metric").parentElement;
  const scorePanel = get("score").parentElement;
  if (chosenGame.piste) scorePanel.before(metricPanel);
  else metricPanel.before(scorePanel);
  get("game-metric-label").textContent = chosenGame.piste ? "滑雪速度 · km/h" : chosenGame.steering ? "时速 · km/h" : "连击";
  get("ski-hud").hidden = !chosenGame.piste;
  gameViews.game.dataset.game = chosenGame.id;
  gameViews.game.dataset.layout = chosenGame.orientation;
  syncGameMode();
  paintLane(0);
  paintHud({ remaining: duration, score: 0, streak: 0 });
  setView("game");
  setOverlay("countdown");
  const canvas = get("game-canvas");
  canvas.setAttribute("aria-label", chosenGame.canvasLabel);
  try {
    run = chosenGame.create(canvas, {
      duration,
      equipment,
      motionTricks: mode === "motion",
      getLane: readGameLane,
      getSteering: readGameSteering,
      getPitch: mode === "motion" ? () => motion.pitch : undefined,
      onUpdate: paintHud,
      onFinish: showResult,
      onSound: (kind) => audio.play(kind),
      onLiftEnd: showSkiSummit,
    });
    if (chosenGame.piste) {
      run.setView(skiView);
      run.setLiftView(liftView);
      paintHud(run.snapshot());
    }
  } catch (error) {
    console.error(error);
    openSetup(chosenGame);
    get("setup-best").textContent = "浏览器无法加载赛道。请用 Safari 或 Chrome 打开。";
    return;
  }

  if (needsPortrait()) {
    pauseTraining(portraitMessage);
    return;
  }
  if (document.hidden) {
    pauseTraining("你已切出页面，计时已暂停。");
    return;
  }
  const endTime = performance.now() + 3000;
  const currentRun = run;
  let beat = 3;
  get("countdown-label").textContent = chosenGame.orientation === "landscape" ? "保持训练板居中" : "准备就位";
  get("countdown").textContent = "3";
  audioReady.then((ready) => {
    if (ready && run === currentRun && phase === "countdown" && beat === 3) audio.play("countdown");
  });
  get("cancel-countdown").focus({ preventScroll: true });
  requestWake();
  countdownTimer = setInterval(() => {
    const left = Math.ceil((endTime - performance.now()) / 1000);
    if (left <= 0) {
      clearInterval(countdownTimer);
      if (mode === "motion" && chosenGame.orientation === "landscape") motion.recalibrate();
      setOverlay("running");
      audio.play(chosenGame.engine?.launch ?? "start");
      run.start(duration);
      get("pause-game").focus({ preventScroll: true });
    } else if (left !== beat) {
      beat = left;
      get("countdown").textContent = left;
      audio.play("countdown");
    }
  }, 80);
}

async function prepareTraining() {
  if (preparing || needsPortrait()) return;
  const audioReady = audio.unlock();
  const attempt = ++startTicket;
  preparing = true;
  renderSettings();
  const motionReady = mode === "motion" ? motion.start() : null;
  requestLandscapeLock();
  if (motionReady) {
    const status = await motionReady;
    if (attempt !== startTicket) return;
    if (mode === "motion" && status !== "active") {
      preparing = false;
      releaseLandscapeLock();
      if (view !== "setup") openSetup(chosenGame);
      renderSettings();
      return;
    }
    motion.recalibrate();
  }
  showCountdown(audioReady);
}

function pauseTraining(reason = "准备好后继续训练。") {
  if (phase !== "running" && phase !== "countdown" && phase !== "lift") return;
  clearInterval(countdownTimer);
  pausedPhase = phase;
  get("pause-reason").textContent = reason;
  get("pause-title").textContent = phase === "lift" ? "缆车已暂停" : "训练已暂停";
  get("resume-game").textContent = phase === "lift" ? "继续乘缆车" : "继续训练";
  get("pause-calibrate").hidden = mode !== "motion" || phase === "lift";
  get("resume-game").disabled = needsPortrait();
  setOverlay("paused");
  run.pause();
  get("pause-title").focus({ preventScroll: true });
  releaseWake();
}

function resumeTraining() {
  if (phase !== "paused" || needsPortrait()) return;
  const audioReady = audio.unlock();
  if (run.phase === "idle") {
    if (mode === "motion") motion.recalibrate();
    showCountdown(audioReady);
    return;
  }
  setOverlay(pausedPhase);
  run.resume();
  audioReady.then((ready) => {
    if (!ready) return;
    if (chosenGame.piste) syncSkiAudio();
    else if (phase === "running" && chosenGame.engine) audio.setEngine(engineSpeed, chosenGame.engine.type);
  });
  requestWake();
  get("pause-game").focus({ preventScroll: true });
}

function showResult(stats) {
  setOverlay("finished");
  audio.play("finish");
  releaseWake();
  const slot = chosenGame.piste ? equipment : duration;
  const label = recordLabel(chosenGame, slot);
  const previous = getBest(chosenGame, slot);
  const isBest = previous === undefined || stats.score > previous;
  if (isBest) {
    const existing = records[chosenGame.id];
    records[chosenGame.id] = { ...existing, [slot]: stats.score };
    recordSaved = writeStorage("stealth-motion-records", records);
  }
  get("final-score").textContent = stats.score;
  get("result-best").textContent = isBest
    ? `${label}新纪录${recordSaved ? "" : " · 本次打开有效"}`
    : `${label}纪录 · ${previous} 分`;
  get("result-title").textContent = chosenGame.piste ? "已抵达山脚" : "训练完成";
  get("board-lift").hidden = !chosenGame.piste;
  get("replay-game").className = chosenGame.piste ? "text-button result-home" : "primary-button full";
  get("replay-game").textContent = chosenGame.piste ? "直达山顶再滑" : "再练一次";
  get("result-stats").replaceChildren(...chosenGame.results.map(([key, label, format]) => {
    const group = document.createElement("div");
    const name = document.createElement("dt");
    const value = document.createElement("dd");
    name.textContent = label;
    const metric = stats[key] ?? 0;
    value.textContent = format ? format(metric) : metric;
    group.append(name, value);
    return group;
  }));
  get("result-title").focus({ preventScroll: true });
}

function startSkiLift() {
  if (!chosenGame.piste || phase !== "finished") return;
  const audioReady = audio.unlock();
  setOverlay("lift");
  run.startLift();
  audioReady.then((ready) => { if (ready) syncSkiAudio(); });
  requestWake();
  get("pause-game").focus({ preventScroll: true });
}

function showSkiSummit() {
  setOverlay("summit");
  releaseWake();
  paintHud(run.snapshot());
  get("summit-title").focus({ preventScroll: true });
}

function skipSkiLift() {
  if (phase !== "lift") return;
  run.skipLift();
  prepareTraining();
}

async function requestWake() {
  const ticket = ++wakeTicket;
  if (wake || !navigator.wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (ticket !== wakeTicket) {
      await lock.release();
      return;
    }
    wake = lock;
    lock.addEventListener("release", () => { if (wake === lock) wake = undefined; }, { once: true });
  } catch {
    // The session can still run if the browser doesn't keep the screen awake.
  }
}

function releaseWake() {
  ++wakeTicket;
  wake?.release().catch(() => {});
  wake = undefined;
}

function showHelp(install) {
  get("help-title").textContent = install ? "添加到手机桌面" : "使用说明";
  get("guide-content").hidden = install;
  get("install-content").hidden = !install;
  get("help-dialog").showModal();
}

function bindControls() {
  get("home-link").addEventListener("click", showHome);
  get("setup-back").addEventListener("click", showHome);
  get("show-help").addEventListener("click", () => showHelp(false));
  get("show-install").addEventListener("click", () => showHelp(true));
  for (const button of soundButtons) button.addEventListener("click", toggleSound);
  for (const button of setupDurations) {
    button.addEventListener("click", () => {
      duration = Number(button.dataset.duration);
      saveSettings();
      renderSettings();
    });
  }
  for (const button of setupEquipment) {
    button.addEventListener("click", () => {
      equipment = button.dataset.equipment;
      saveSettings();
      renderSettings();
    });
  }
  for (const button of setupModes) button.addEventListener("click", () => setMode(button.dataset.mode));
  get("reverse").addEventListener("change", (event) => {
    reversed = event.target.checked;
    motion.setReversed(reversed);
    saveSettings();
  });
  get("calibrate").addEventListener("click", () => {
    if (motion.status === "active") {
      if (motion.recalibrate()) get("motion-status").textContent = "中位已校准。试着向左右倾斜。";
    } else {
      motion.start();
    }
  });
  get("start-game").addEventListener("click", prepareTraining);
  get("pause-game").addEventListener("click", () => pauseTraining());
  get("cancel-countdown").addEventListener("click", () => openSetup(chosenGame));
  get("leave-game").addEventListener("click", () => openSetup(chosenGame));
  get("resume-game").addEventListener("click", resumeTraining);
  get("pause-calibrate").addEventListener("click", () => {
    if (motion.recalibrate()) get("pause-reason").textContent = "中位已校准。";
  });
  get("flip-landscape").addEventListener("click", () => {
    landscapeRotation = -landscapeRotation;
    syncGameRotation();
    saveSettings();
  });
  get("replay-game").addEventListener("click", prepareTraining);
  get("result-home").addEventListener("click", showHome);
  get("board-lift").addEventListener("click", startSkiLift);
  get("skip-lift").addEventListener("click", skipSkiLift);
  get("ski-view-button").addEventListener("click", cycleSkiView);
  get("ski-trick-button").addEventListener("click", requestSkiTrick);
  get("start-from-summit").addEventListener("click", prepareTraining);
  get("summit-leave").addEventListener("click", () => openSetup(chosenGame));
  for (const button of tapButtons) {
    button.addEventListener("click", () => {
      if (phase === "running") manualLane = Number(button.dataset.lane);
    });
  }
  document.addEventListener("keydown", (event) => {
    if (view !== "game" || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "Escape") {
      pauseTraining();
      return;
    }
    const key = event.key.toLowerCase();
    const viewShortcut = key === "c" && (phase === "running" || phase === "lift");
    const trickShortcut = event.code === "Space" && phase === "running";
    if (chosenGame.piste && (viewShortcut || trickShortcut)) {
      event.preventDefault();
      if (!event.repeat) {
        if (trickShortcut) requestSkiTrick();
        else cycleSkiView();
      }
      return;
    }
    if (phase !== "running" || mode !== "touch") return;
    const delta = { arrowleft: -1, arrowright: 1 }[key];
    const direct = { a: -1, s: 0, d: 1, arrowdown: 0 }[key];
    if (typeof delta === "number") manualLane = Math.max(-1, Math.min(1, manualLane + delta));
    else if (typeof direct === "number") manualLane = direct;
    else return;
    event.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseTraining("你已切出页面，计时已暂停。");
  });
  const handleOrientation = () => {
    if (view === "home") return;
    syncGameRotation();
    renderOrientation();
    if (view === "setup") renderMotionStatus(motion.status);
    const reason = get("pause-reason");
    if (needsPortrait()) {
      pauseTraining(portraitMessage);
      if (phase === "paused") reason.textContent = portraitMessage;
    } else if (phase === "paused" && reason.textContent === portraitMessage) {
      reason.textContent = "准备好后继续训练。";
    }
  };
  landscapeQuery.addEventListener("change", handleOrientation);
  touchDevice.addEventListener("change", handleOrientation);
}

motion.setReversed(reversed);
get("app-version").textContent = `版本 ${globalThis.STEALTH_VERSION}`;
get("app-version").hidden = false;
renderCatalog();
renderHomeRecord();
renderSound();
bindControls();

function initializeOfflineStatus() {
  const status = get("offline-status");
  function show(state, text, detail) {
    status.dataset.state = state;
    if (status.textContent !== text) status.textContent = text;
    status.title = detail;
  }
  const showPending = () => show("pending", "正在缓存…", "请保持联网，等待游戏资源下载完成。");
  const showIncomplete = () => show("incomplete", "缓存未完成", "请联网刷新页面，完成离线缓存。");
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    show("online", "仅在线使用", "请用支持离线缓存的浏览器打开 HTTPS 游戏网址。");
    return;
  }

  const workers = navigator.serviceWorker;
  let registration;
  let requestId = 0;
  const statusWorker = () => registration?.waiting || workers.controller;
  function checkCache() {
    statusWorker()?.postMessage({ type: "check-offline-cache", requestId: ++requestId, repair: navigator.onLine });
  }
  workers.addEventListener("message", (event) => {
    const data = event.data;
    if (event.source !== statusWorker() || data?.type !== "offline-cache" || data.requestId !== requestId) return;
    if (data.state === "pending") {
      showPending();
    } else if (data.state !== "ready") {
      showIncomplete();
    } else if (data.version === globalThis.STEALTH_VERSION && event.source === workers.controller) {
      show("ready", "离线可用", "当前版本的四款游戏已缓存。");
    } else {
      show("update", `已缓存 ${data.version}`, "关闭游戏页面，再从同一个地址或主屏幕图标打开。");
    }
  });

  function watchInstall() {
    const worker = registration.installing;
    if (worker) {
      worker.onstatechange = () => {
        if (worker.state === "installed") checkCache();
        if (worker.state === "redundant" && !statusWorker()) showIncomplete();
      };
    } else if (!registration.active && !statusWorker()) {
      showIncomplete();
    }
  }

  async function registerOffline(reconnect = false) {
    if (!statusWorker()) showPending();
    checkCache();
    try {
      registration = await workers.register("./sw.js", { updateViaCache: "none" });
      registration.onupdatefound = watchInstall;
      watchInstall();
      checkCache();
      if (reconnect && registration.active && !registration.installing && !registration.waiting) {
        await registration.update();
      }
    } catch {
      if (!statusWorker()) showIncomplete();
    }
  }

  workers.addEventListener("controllerchange", checkCache);
  window.addEventListener("online", () => registerOffline(true));
  window.addEventListener("offline", checkCache);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkCache(); });
  registerOffline();
}

initializeOfflineStatus();
