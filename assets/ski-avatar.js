const CELL_WIDTH = 384;
const CELL_HEIGHT = 512;
const COLUMNS = 4;
const ANGLE_STEP = 45;
const TAU = 2 * Math.PI;
export const BOARD_HALF_LENGTH = 0.79;
export const BOARD_HALF_WIDTH = 0.145;

// Each tile has its own head and equipment bounds so every pose meets the same snow line.
const poses = {
  snowboard: [[76, 449], [76, 455], [77, 456], [77, 453], [80, 449], [79, 453], [79, 456], [78, 451]],
  skis: [[31, 475], [31, 479], [41, 457], [36, 475], [31, 480], [31, 473], [36, 453], [33, 481]],
};

function drawPose(context, image, state, angle, x, feet, height, lean) {
  const direction = Math.round(angle / ANGLE_STEP);
  const index = (direction % 8 + 8) % 8;
  const [top, bottom] = poses[state.equipment][index];
  const sourceHeight = bottom - top;
  const width = height * CELL_WIDTH / sourceHeight;
  const sourceX = index % COLUMNS * CELL_WIDTH;
  const sourceY = Math.floor(index / COLUMNS) * CELL_HEIGHT + top;
  context.save();
  context.translate(x, feet);
  context.rotate(lean);
  context.drawImage(image, sourceX, sourceY, CELL_WIDTH, sourceHeight, -width / 2, -height, width, height);
  context.restore();
}

function drawSpinSpray(context, x, feet, height, state) {
  const angle = state.yaw * Math.PI / 180;
  const direction = Math.sign(state.yaw);
  const radius = height * (0.51 + state.trickAngle / 9600);
  const opacity = Math.sqrt(Math.max(0, Math.sin(Math.PI * state.airProgress)));
  context.save();
  context.translate(x, feet - height * (state.airKind === 'flat' ? 0.08 : 0.14));
  context.lineCap = 'round';
  for (let index = 0; index < 3; index += 1) {
    const phase = angle + index * 2.11;
    context.beginPath();
    context.ellipse(0, index * 2.2, radius * (0.82 + index * 0.13), height * 0.13, -direction * 0.13,
      phase, phase + 1.05 + index * 0.21);
    context.strokeStyle = `rgba(84,152,191,${opacity * (0.40 - index * 0.09)})`;
    context.lineWidth = Math.max(1, height * (0.032 - index * 0.006));
    context.stroke();
    context.strokeStyle = `rgba(238,252,255,${opacity * (0.87 - index * 0.16)})`;
    context.lineWidth = Math.max(0.7, height * (0.019 - index * 0.004));
    context.stroke();
  }
  for (let index = 0; index < 16; index += 1) {
    const phase = angle * 0.66 + index * 2.4;
    const reach = radius * (0.58 + (index % 7) * 0.115);
    const y = Math.sin(phase) * height * 0.16 + (index % 5 - 2) * height * 0.039;
    context.beginPath();
    context.arc(Math.cos(phase) * reach, y, Math.max(0.55, height * (0.007 + index % 4 * 0.003)), 0, TAU);
    context.fillStyle = `rgba(242,253,255,${opacity * (0.35 + index % 4 * 0.12)})`;
    context.fill();
  }
  context.restore();
}

function drawDownhillBoard(context, image, x, feet, height, lean, leftFootForward) {
  const width = height * image.naturalWidth / image.naturalHeight;
  context.save();
  context.translate(x, feet);
  context.rotate(lean);
  if (leftFootForward) context.scale(-1, 1);
  context.drawImage(image, -width / 2, -height, width, height);
  context.restore();
}

export function drawGroundedSnowboarder(context, image, stance, nose, tail, left, right) {
  if (!image.complete || !image.naturalWidth) return;
  // The original chase sprite was photographed from above. Match its two board tips to the
  // snow plane, while drawing the torso above the nose at its own upright scale.
  const mirrored = stance === 'left' ? -1 : 1;
  const noseU = 0.527;
  const noseV = 0.367;
  const tailU = 0.494;
  const tailV = 0.989;
  const artBoardWidth = 0.263;
  const acrossX = (right.x - left.x) * mirrored / artBoardWidth;
  const acrossY = (right.y - left.y) * mirrored / artBoardWidth;
  const downX = (tail.x - nose.x - acrossX * (tailU - noseU)) / (tailV - noseV);
  const downY = (tail.y - nose.y - acrossY * (tailU - noseU)) / (tailV - noseV);
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const seam = Math.round(noseV * height) / height;

  const drawBand = (from, to, alongX, alongY) => {
    context.save();
    context.transform(acrossX, acrossY, alongX, alongY,
      nose.x - acrossX * noseU - alongX * noseV, nose.y - acrossY * noseU - alongY * noseV);
    context.drawImage(image, 0, from * height, width, (to - from) * height, 0, from, 1, to - from);
    context.restore();
  };
  // The upper band's axes stay perpendicular with the same scale per source pixel.
  const aspect = height / width;
  drawBand(0, seam + 1 / height, -acrossY * mirrored * aspect, acrossX * mirrored * aspect);
  drawBand(seam, 1, downX, downY);
}

export function drawSkiAvatar(context, pictures, state, position, reducedMotion) {
  const { yaw, stance, equipment, airborne, trickAngle } = state;
  const oneBoard = equipment === 'snowboard';
  const leftFootForward = stance === 'left';
  const nearLanding = airborne && trickAngle > 0 && Math.abs(trickAngle - Math.abs(yaw)) < 22.5;
  const useDownhillBoard = oneBoard && (!airborne || Math.abs(yaw) < 22.5 || nearLanding);
  const image = pictures[useDownhillBoard ? 'board-downhill' : oneBoard ? 'rider-board' : 'rider-skis'];
  if (!image.complete || !image.naturalWidth) return;
  const { x, feet, ground, height, showShadow } = position;
  const baseAngle = oneBoard ? (leftFootForward ? 270 : 90) : (stance === 'fakie' ? 180 : 0);
  const lean = reducedMotion ? 0 : state.lean * 0.14 + Math.sin(yaw * Math.PI / 180) * 0.095;
  const showSpin = airborne && Math.abs(yaw) > 12 && !reducedMotion;

  if (showShadow) {
    const drop = Math.max(0, ground - feet);
    const shadow = context.createRadialGradient(x, ground, 0, x, ground, height * 0.42);
    shadow.addColorStop(0, `rgba(36,69,90,${0.27 / (1 + drop / 35)})`);
    shadow.addColorStop(1, 'rgba(36,69,90,0)');
    context.save();
    context.translate(x, ground);
    context.scale(1, 0.19);
    context.translate(-x, -ground);
    context.fillStyle = shadow;
    context.fillRect(x - height * 0.42, ground - height * 0.42, height * 0.84, height * 0.84);
    context.restore();
  }
  if (showSpin) drawSpinSpray(context, x, feet, height, state);
  if (useDownhillBoard) {
    const switchesLeadFoot = nearLanding && (trickAngle / 180) % 2 === 1;
    drawDownhillBoard(context, image, x, feet, height, lean, leftFootForward !== switchesLeadFoot);
  } else {
    drawPose(context, image, state, baseAngle + yaw, x, feet, height, lean);
  }
}
