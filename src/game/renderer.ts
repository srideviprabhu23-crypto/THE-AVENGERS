import { ENEMIES, HEROES, INFINITY_STONES, INFINITY_STONE_LIST } from './data';
import { getCharacterSprite, getHeroCustomHead, getHeroCustomPortrait, getHeroPortraitFocus } from './sprites';
import type {
  AmbientMote,
  AssistEntity,
  EnemyEntity,
  EnemyId,
  FloatingText,
  GroundMark,
  HeroId,
  Particle,
  PickupOrb,
  PlayerEntity,
  ProjectileEntity,
  StageDef,
  TelegraphZone,
} from './types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function shadeHex(hex: string, pct: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(255 * pct)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(255 * pct)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(255 * pct)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Draws a sculpted, tapered, shaded anatomical limb segment (upper/lower arm or thigh/calf)
 * with soft directional lighting instead of flat cartoon tube strokes.
 */
function drawSculptedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  baseColor: string,
  highlightBias = 0.22,
  shadowBias = -0.32
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const grad = ctx.createLinearGradient(
    (x1 + x2) * 0.5 - nx * w1,
    (y1 + y2) * 0.5 - ny * w1,
    (x1 + x2) * 0.5 + nx * w1,
    (y1 + y2) * 0.5 + ny * w1
  );
  grad.addColorStop(0, shadeHex(baseColor, shadowBias));
  grad.addColorStop(0.55, baseColor);
  grad.addColorStop(0.88, shadeHex(baseColor, highlightBias));
  grad.addColorStop(1, shadeHex(baseColor, shadowBias * 0.5));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1 + nx * (w1 * 0.5), y1 + ny * (w1 * 0.5));
  ctx.lineTo(x2 + nx * (w2 * 0.5), y2 + ny * (w2 * 0.5));
  ctx.arc(x2, y2, w2 * 0.5, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(x1 - nx * (w1 * 0.5), y1 - ny * (w1 * 0.5));
  ctx.arc(x1, y1, w1 * 0.5, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(7, 10, 18, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a sculpted muscular/armored torso with broad shoulders, tapered waist,
 * realistic directional shading, and subtle rim light.
 */
function drawSculptedTorso(
  ctx: CanvasRenderingContext2D,
  shoulderY: number,
  hipY: number,
  shoulderW: number,
  waistW: number,
  hipW: number,
  baseColor: string
): void {
  const grad = ctx.createLinearGradient(-shoulderW * 0.55, shoulderY, shoulderW * 0.55, hipY);
  grad.addColorStop(0, shadeHex(baseColor, -0.35));
  grad.addColorStop(0.38, baseColor);
  grad.addColorStop(0.75, shadeHex(baseColor, 0.18));
  grad.addColorStop(1, shadeHex(baseColor, -0.22));

  ctx.beginPath();
  ctx.moveTo(-shoulderW * 0.5, shoulderY + 3);
  ctx.quadraticCurveTo(0, shoulderY - 5, shoulderW * 0.5, shoulderY + 3);
  ctx.quadraticCurveTo(shoulderW * 0.48, (shoulderY + hipY) * 0.45, waistW * 0.5, hipY - 8);
  ctx.lineTo(hipW * 0.5, hipY);
  ctx.quadraticCurveTo(0, hipY + 5, -hipW * 0.5, hipY);
  ctx.lineTo(-waistW * 0.5, hipY - 8);
  ctx.quadraticCurveTo(-shoulderW * 0.48, (shoulderY + hipY) * 0.45, -shoulderW * 0.5, shoulderY + 3);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(7, 10, 18, 0.48)';
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Soft warm rim highlight along leading chest edge
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(shoulderW * 0.44, shoulderY + 6);
  ctx.quadraticCurveTo(shoulderW * 0.42, (shoulderY + hipY) * 0.45, waistW * 0.44, hipY - 9);
  ctx.stroke();
}

/**
 * Draws a natural, realistically shaded flowing fabric cape with pleat folds.
 */
function drawRealisticCape(
  ctx: CanvasRenderingContext2D,
  color: string,
  trimColor: string,
  shoulderY: number,
  length: number,
  animTime: number,
  moving: boolean
): void {
  const wave1 = Math.sin(animTime * (moving ? 9.5 : 3.2)) * (moving ? 14 : 4.5);
  const wave2 = Math.cos(animTime * (moving ? 7.5 : 2.6)) * (moving ? 8 : 2.5);
  const wind = moving ? -20 : -7;

  const grad = ctx.createLinearGradient(-28, shoulderY, 10, shoulderY + length);
  grad.addColorStop(0, shadeHex(color, 0.14));
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, shadeHex(color, -0.38));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-11, shoulderY);
  ctx.bezierCurveTo(-24 + wind * 0.6, shoulderY + length * 0.3, -32 + wave1 + wind, shoulderY + length * 0.72, -30 + wave1 + wind, shoulderY + length);
  ctx.quadraticCurveTo(-14 + wave2 + wind * 0.5, shoulderY + length - 4, -2 + wave2 * 0.6 + wind * 0.25, shoulderY + length - 2);
  ctx.bezierCurveTo(6, shoulderY + length * 0.55, 8, shoulderY + length * 0.22, 10, shoulderY + 2);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(7,10,18,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Fabric fold shadows
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, shoulderY + 6);
  ctx.quadraticCurveTo(-18 + wind * 0.5, shoulderY + length * 0.45, -20 + wave1 * 0.7 + wind * 0.8, shoulderY + length - 5);
  ctx.stroke();
  ctx.strokeStyle = trimColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, shoulderY + 4);
  ctx.quadraticCurveTo(-24 + wind * 0.65, shoulderY + length * 0.48, -28 + wave1 + wind, shoulderY + length - 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws an athletic realistic head with sculpted jaw, neck, cheekbones, and natural lighting.
 */
function drawRealisticHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  baseColor: string
): void {
  // Neck first
  drawSculptedLimb(ctx, x - 1, y + ry * 0.7, x - 1, y + ry * 1.45, rx * 0.95, rx * 1.15, baseColor, 0.1, -0.35);

  const grad = ctx.createRadialGradient(x + rx * 0.35, y - ry * 0.3, 1.5, x, y, ry * 1.25);
  grad.addColorStop(0, shadeHex(baseColor, 0.25));
  grad.addColorStop(0.55, baseColor);
  grad.addColorStop(1, shadeHex(baseColor, -0.36));

  ctx.save();
  ctx.beginPath();
  // Slightly sculpted cranium + defined jawline
  ctx.moveTo(x - rx * 0.92, y - ry * 0.1);
  ctx.quadraticCurveTo(x - rx * 0.95, y - ry * 1.05, x + rx * 0.05, y - ry * 1.05);
  ctx.quadraticCurveTo(x + rx * 0.95, y - ry * 0.95, x + rx * 0.96, y - ry * 0.05);
  ctx.quadraticCurveTo(x + rx * 0.92, y + ry * 0.72, x + rx * 0.22, y + ry * 1.02);
  ctx.quadraticCurveTo(x - rx * 0.6, y + ry * 0.9, x - rx * 0.92, y - ry * 0.1);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(7,10,18,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a dynamic translucent slash/motion arc during melee attacks for crisp AAA combat feel.
 */
function drawSlashArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  comboStep: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.68;
  ctx.strokeStyle = color;
  ctx.lineWidth = comboStep === 2 ? 7 : 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (comboStep === 1) {
    ctx.arc(0, 0, radius, -Math.PI * 0.55, Math.PI * 0.45);
  } else {
    ctx.arc(0, 0, radius * 1.12, -Math.PI * 0.7, Math.PI * 0.35);
  }
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.02, -Math.PI * 0.45, Math.PI * 0.32);
  ctx.stroke();
  ctx.restore();
}

function drawCutoutSpriteActor(
  ctx: CanvasRenderingContext2D,
  spriteKey: HeroId | EnemyId,
  targetHeight: number,
  animTime: number,
  state: 'idle' | 'run' | 'jump' | 'attack' | 'special' | 'ultimate' | 'dash' | 'hurt' | 'enter' | 'chase' | 'windup' | 'recover' | 'dead',
  hitFlash: number,
  energyColor: string
): boolean {
  const sprite = getCharacterSprite(spriteKey);
  if (!sprite) return false;

  const isMoving = state === 'run' || state === 'chase' || state === 'enter';
  const isAttack = state === 'attack' || state === 'special' || state === 'ultimate';
  const isWindup = state === 'windup';
  const isDash = state === 'dash';
  const isHurt = state === 'hurt';

  const breath = 1 + Math.sin(animTime * 3.4) * 0.018;
  const runBob = isMoving ? Math.abs(Math.sin(animTime * 13)) * 5 : 0;
  const lean = isHurt ? -0.18 : isDash ? 0.25 : isAttack ? 0.14 : isWindup ? -0.12 : isMoving ? 0.08 : 0;
  const lungeX = isAttack ? 9 : isDash ? 6 : isHurt ? -6 : 0;
  const stretchX = isAttack ? 1.07 : isHurt ? 0.94 : 1 / Math.sqrt(breath);
  const stretchY = isAttack ? 0.96 : breath;

  const drawH = targetHeight;
  const drawW = drawH * sprite.aspect;

  ctx.save();
  ctx.translate(lungeX, -runBob);
  ctx.rotate(lean);
  ctx.scale(stretchX, stretchY);

  // Subtle ambient energy aura behind casting / attacking fighter
  if (isAttack) {
    const aura = ctx.createRadialGradient(drawW * 0.12, -drawH * 0.55, 6, drawW * 0.12, -drawH * 0.55, drawH * 0.52);
    aura.addColorStop(0, `${energyColor}66`);
    aura.addColorStop(1, `${energyColor}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(drawW * 0.12, -drawH * 0.55, drawH * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.scale(sprite.nativeFacing, 1);
  ctx.drawImage(sprite.canvas, -drawW * 0.5, -drawH, drawW, drawH);

  // Localized white hit-flash shimmer
  if (hitFlash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.45, hitFlash * 0.45);
    ctx.drawImage(sprite.canvas, -drawW * 0.5, -drawH, drawW, drawH);
    ctx.restore();
  }
  ctx.restore();

  // Dynamic attack energy smear arc
  if (isAttack) {
    drawSlashArc(ctx, drawW * 0.25, -drawH * 0.56, drawH * 0.34, energyColor, 2);
  }

  // Windup danger cue
  if (isWindup) {
    ctx.strokeStyle = 'rgba(239,68,68,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(drawW * 0.1, -drawH * 0.85, 11 + Math.sin(animTime * 28) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  return true;
}

function drawHeroBody(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  animTime: number,
  state: PlayerEntity['state'],
  comboStep: number,
  hitFlash: number
): void {
  const def = HEROES[heroId];

  // Use crisp transparent full-body sprite artwork when available (12 Avengers!)
  const heroSpriteHeight =
    heroId === 'hulk'
      ? 122
      : heroId === 'thor' || heroId === 'war_machine'
      ? 126
      : 124;
  if (drawCutoutSpriteActor(ctx, heroId, heroSpriteHeight, animTime, state, hitFlash, def.energyColor)) {
    return;
  }

  const isMoving = state === 'run';
  const isAttacking = state === 'attack' || state === 'special' || state === 'ultimate';
  const isAir = state === 'jump';
  const isHurt = state === 'hurt';

  const cycle = isMoving ? animTime * 13 : animTime * 2.8;
  const stride = isMoving ? Math.sin(cycle) : 0;
  const bob = isMoving ? Math.abs(Math.sin(cycle)) * 3.5 : Math.sin(animTime * 3.0) * 1.4;
  const lean = isHurt ? -0.18 : state === 'dash' ? 0.28 : isAttacking ? 0.16 : isMoving ? 0.09 : 0.02;

  // True adult athletic 8-head proportions (realistic heroic silhouette!)
  const isBig = heroId === 'hulk';
  const shoulderY = isBig ? -74 : -72;
  const hipY = isBig ? -38 : -42;
  const shoulderW = isBig ? 42 : 29;
  const waistW = isBig ? 30 : 20;
  const hipW = isBig ? 28 : 22;
  const thighLen = isBig ? 19 : 21;
  const calfLen = isBig ? 19 : 21;
  const headRx = isBig ? 9.5 : 7.8;
  const headRy = isBig ? 11.2 : 9.4;

  ctx.save();
  ctx.translate(0, -bob);
  ctx.rotate(lean);

  // Realistic capes behind body
  if (heroId === 'thor') drawRealisticCape(ctx, '#881337', '#DC2626', shoulderY + 3, 62, animTime, isMoving || isAir);
  if (heroId === 'doctor_strange') drawRealisticCape(ctx, '#991B1B', '#F59E0B', shoulderY + 2, 66, animTime, isMoving || isAir);
  if (heroId === 'scarlet_witch') drawRealisticCape(ctx, '#6B1313', '#F43F5E', shoulderY + 6, 56, animTime, isMoving || isAir);

  // Articulated Legs (thigh + knee + calf + boot)
  const legColor =
    heroId === 'hulk'
      ? '#166534'
      : heroId === 'spider_man'
      ? '#1E3A8A'
      : heroId === 'captain_marvel'
      ? '#1E3A8A'
      : heroId === 'black_widow' || heroId === 'hawkeye' || heroId === 'black_panther'
      ? '#111827'
      : def.primaryColor;

  const bootColor =
    heroId === 'captain_america'
      ? '#5C1E1E'
      : heroId === 'iron_man'
      ? '#991B1B'
      : heroId === 'hulk'
      ? '#166534'
      : heroId === 'captain_marvel'
      ? '#881337'
      : heroId === 'spider_man'
      ? '#B91C1C'
      : '#1E293B';

  const drawLeg = (hipX: number, phaseAngle: number) => {
    const swing = isAir ? 0.45 : phaseAngle * 0.58;
    const kneeBend = isAir ? 0.65 : Math.max(0.08, -Math.sin(phaseAngle) * 0.45 + 0.14);
    const kneeX = hipX + Math.sin(swing) * thighLen;
    const kneeY = hipY + Math.cos(swing) * thighLen;
    const footX = kneeX + Math.sin(swing - kneeBend) * calfLen;
    const footY = kneeY + Math.cos(swing - kneeBend) * calfLen;

    drawSculptedLimb(ctx, hipX, hipY, kneeX, kneeY, isBig ? 14 : 10, isBig ? 12 : 8.5, legColor);
    drawSculptedLimb(ctx, kneeX, kneeY, footX, footY, isBig ? 11.5 : 8.2, isBig ? 9.5 : 6.8, bootColor);

    // Sculpted boot foot
    ctx.save();
    ctx.fillStyle = shadeHex(bootColor, -0.15);
    ctx.beginPath();
    ctx.ellipse(footX + 3.5, footY + 0.5, isBig ? 8 : 6.5, isBig ? 4.2 : 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,18,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    if (def.canFly && (isAir || state === 'dash' || state === 'special')) {
      const fLen = 14 + Math.sin(animTime * 42) * 5;
      const g = ctx.createLinearGradient(footX, footY, footX, footY + fLen);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.45, def.energyColor);
      g.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(footX - 3.5, footY + 2);
      ctx.lineTo(footX, footY + fLen);
      ctx.lineTo(footX + 3.5, footY + 2);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Back leg first
  drawLeg(-5, -stride);

  // Back arm
  const backElbowX = -shoulderW * 0.42 - (isAttacking ? 8 : stride * 5);
  const backElbowY = shoulderY + 18;
  const backHandX = backElbowX + (isAttacking ? -4 : stride * 7);
  const backHandY = backElbowY + 13;
  drawSculptedLimb(ctx, -shoulderW * 0.38, shoulderY + 4, backElbowX, backElbowY, isBig ? 13 : 8.5, isBig ? 11 : 7, def.primaryColor);
  drawSculptedLimb(ctx, backElbowX, backElbowY, backHandX, backHandY, isBig ? 11 : 7, isBig ? 9.5 : 5.8, heroId === 'hulk' ? '#15803D' : def.secondaryColor);

  // Front leg
  drawLeg(5, stride);

  // Sculpted Torso
  drawSculptedTorso(ctx, shoulderY, hipY, shoulderW, waistW, hipW, heroId === 'hulk' ? '#15803D' : def.primaryColor);

  // Character-specific realistic armor plating & insignia
  if (heroId === 'iron_man') {
    const goldG = ctx.createLinearGradient(-10, shoulderY + 4, 10, hipY);
    goldG.addColorStop(0, '#F59E0B');
    goldG.addColorStop(0.5, '#D97706');
    goldG.addColorStop(1, '#78350F');
    ctx.fillStyle = goldG;
    // Sculpted Mark 85 chest & ab gold ribs
    ctx.beginPath();
    ctx.moveTo(-11, shoulderY + 6);
    ctx.lineTo(11, shoulderY + 6);
    ctx.lineTo(7, hipY - 10);
    ctx.lineTo(-7, hipY - 10);
    ctx.closePath();
    ctx.fill();
    // Side titanium panels
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(-10, shoulderY + 14, 20, 4);
    // Glowing Arc Reactor with ambient chest light
    const glow = ctx.createRadialGradient(2, shoulderY + 12, 1, 2, shoulderY + 12, 12);
    glow.addColorStop(0, '#FFFFFF');
    glow.addColorStop(0.35, '#7DD3FC');
    glow.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(2, shoulderY + 12, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.moveTo(2, shoulderY + 8);
    ctx.lineTo(6.5, shoulderY + 15);
    ctx.lineTo(-2.5, shoulderY + 15);
    ctx.closePath();
    ctx.fill();
  } else if (heroId === 'captain_america') {
    // Tactical scales + stripes + harness
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(-10, hipY - 14, 20, 4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-10, hipY - 10, 20, 4);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-11, hipY - 5, 22, 5); // Leather belt
    // Shoulder strap
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-9, shoulderY + 2);
    ctx.lineTo(8, hipY - 6);
    ctx.stroke();
    // Silver star
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(2, shoulderY + 10, 3.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (heroId === 'thor') {
    // Riveted Asgardian chest discs
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    for (const dx of [-5.5, 6.5]) {
      for (const dy of [8, 17]) {
        ctx.beginPath();
        ctx.arc(dx, shoulderY + dy, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-12, hipY - 6, 24, 5);
  } else if (heroId === 'hulk') {
    // Muscular chest shadow definition & ripped shorts
    ctx.strokeStyle = 'rgba(5,46,22,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13, shoulderY + 16);
    ctx.quadraticCurveTo(0, shoulderY + 22, 13, shoulderY + 16);
    ctx.moveTo(0, shoulderY + 8);
    ctx.lineTo(0, shoulderY + 28);
    ctx.stroke();
    ctx.fillStyle = '#4C1D95';
    ctx.beginPath();
    ctx.moveTo(-15, hipY - 8);
    ctx.lineTo(15, hipY - 8);
    ctx.lineTo(17, hipY + 7);
    ctx.lineTo(8, hipY + 4);
    ctx.lineTo(0, hipY + 9);
    ctx.lineTo(-9, hipY + 5);
    ctx.lineTo(-16, hipY + 8);
    ctx.closePath();
    ctx.fill();
  } else if (heroId === 'black_panther') {
    // Silver claw necklace & vibranium kinetic seams
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(1, shoulderY + 3, 9.5, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // Necklace teeth spikes
    ctx.fillStyle = '#F8FAFC';
    for (let i = -3; i <= 3; i++) {
      const ang = Math.PI * 0.5 + i * 0.28;
      const nx = 1 + Math.cos(ang) * 9.5;
      const ny = shoulderY + 3 + Math.sin(ang) * 9.5;
      ctx.beginPath();
      ctx.moveTo(nx - 1.3, ny);
      ctx.lineTo(nx + Math.cos(ang) * 3.8, ny + Math.sin(ang) * 3.8);
      ctx.lineTo(nx + 1.3, ny);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(192,132,252,0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-7, shoulderY + 11);
    ctx.lineTo(8, shoulderY + 15);
    ctx.moveTo(-5, shoulderY + 20);
    ctx.lineTo(6, shoulderY + 23);
    ctx.stroke();
  } else if (heroId === 'spider_man') {
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(-13, shoulderY + 12, 6.5, 17);
    ctx.fillRect(6.5, shoulderY + 12, 6.5, 17);
    // Crisp dark spider emblem on chest + subtle web pattern
    ctx.strokeStyle = 'rgba(9,13,22,0.45)';
    ctx.lineWidth = 0.8;
    for (const dy of [6, 12, 18, 24]) {
      ctx.beginPath();
      ctx.moveTo(-7, shoulderY + dy);
      ctx.lineTo(7, shoulderY + dy);
      ctx.stroke();
    }
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.ellipse(1.5, shoulderY + 13, 2.2, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 1.1;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(1.5, shoulderY + 11);
      ctx.lineTo(1.5 + s * 5, shoulderY + 7);
      ctx.moveTo(1.5, shoulderY + 14);
      ctx.lineTo(1.5 + s * 5.5, shoulderY + 17);
      ctx.stroke();
    }
  } else if (heroId === 'captain_marvel') {
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(2, shoulderY + 6);
    ctx.lineTo(4.5, shoulderY + 11);
    ctx.lineTo(10, shoulderY + 11);
    ctx.lineTo(5.5, shoulderY + 14.5);
    ctx.lineTo(7, shoulderY + 20);
    ctx.lineTo(2, shoulderY + 16.5);
    ctx.lineTo(-3, shoulderY + 20);
    ctx.lineTo(-1.5, shoulderY + 14.5);
    ctx.lineTo(-6, shoulderY + 11);
    ctx.lineTo(-0.5, shoulderY + 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(-11, hipY - 5, 22, 4.5);
  } else if (heroId === 'doctor_strange') {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, shoulderY + 10, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(2, shoulderY + 10, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-11, hipY - 6, 22, 5);
  } else if (heroId === 'scarlet_witch') {
    ctx.fillStyle = '#991B1B';
    drawRoundedRect(ctx, -8, shoulderY + 4, 16, 20, 3);
    ctx.fill();
    ctx.fillStyle = '#450A0A';
    ctx.fillRect(-10, hipY - 5, 20, 4);
  } else if (heroId === 'ant_man') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, shoulderY + 10, 20, 10);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-3, shoulderY + 13, 6, 4);
  } else if (heroId === 'black_widow') {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-10, hipY - 5, 20, 4.5);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-5, shoulderY + 9, 2.5, 6);
    ctx.fillRect(4, shoulderY + 9, 2.5, 6);
  } else if (heroId === 'hawkeye') {
    ctx.strokeStyle = '#7E22CE';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, shoulderY + 4);
    ctx.lineTo(10, hipY - 4);
    ctx.stroke();
  }

  // Head with realistic sculpted artwork cutout when available!
  const headY = shoulderY - headRy - 3;
  const customHead = getHeroCustomHead(heroId);
  if (customHead) {
    // Muscular shaded neck connecting torso cleanly to painted head
    const neckColor =
      heroId === 'hulk'
        ? '#166534'
        : heroId === 'iron_man'
        ? '#991B1B'
        : heroId === 'black_panther'
        ? '#111827'
        : heroId === 'spider_man'
        ? '#B91C1C'
        : '#1E3A8A';
    drawSculptedLimb(ctx, 0, shoulderY + 2, 1, headY + headRy * 0.65, headRx * 1.35, headRx * 1.1, neckColor);

    const drawH = isBig ? 28 : 25;
    const drawW = drawH * customHead.aspect;
    ctx.save();
    // Subtle dark rim halo so masked head locks naturally into lighting
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 4;
    ctx.drawImage(customHead.canvas, 1 - drawW * 0.5, headY - drawH * 0.56, drawW, drawH);
    ctx.restore();
  } else {
    const headColor =
      heroId === 'hulk'
        ? '#166534'
        : heroId === 'iron_man'
        ? '#991B1B'
        : heroId === 'captain_america'
        ? '#1E3A8A'
        : heroId === 'black_panther'
        ? '#111827'
        : heroId === 'spider_man'
        ? '#B91C1C'
        : heroId === 'ant_man'
        ? '#475569'
        : '#E2B48D';

    drawRealisticHead(ctx, 1, headY, headRx, headRy, headColor);

    // Subtle realistic facial features / masks / hair
    if (heroId === 'iron_man') {
      ctx.fillStyle = '#D97706';
      drawRoundedRect(ctx, -1, headY - 6, 8.8, 12.5, 3);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(2, headY - 2.5, 5, 2);
    } else if (heroId === 'captain_america') {
      ctx.fillStyle = '#E2B48D';
      ctx.beginPath();
      ctx.arc(3.5, headY + 3.2, 4.8, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(3.2, headY - 2.5, 2.4, 1.8);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 7px sans-serif';
      ctx.fillText('A', 0.8, headY - 4);
    } else if (heroId === 'thor') {
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.arc(-1, headY - 3, headRx + 1, Math.PI * 0.85, Math.PI * 2.1);
      ctx.fill();
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.arc(2.5, headY + 5, 5.2, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = isAttacking ? '#7DD3FC' : '#1E293B';
      ctx.fillRect(3.5, headY - 2, 3.2, 1.8);
    } else if (heroId === 'hulk') {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, headY - 4, headRx * 1.05, Math.PI, Math.PI * 2.1);
      ctx.fill();
      ctx.fillStyle = '#090D16';
      ctx.fillRect(3, headY - 2.5, 4, 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(3.5, headY + 4, 4.2, 2);
    } else if (heroId === 'black_panther') {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(-4, headY - 7);
      ctx.lineTo(-1, headY - 14);
      ctx.lineTo(1.5, headY - 8);
      ctx.moveTo(2.5, headY - 8);
      ctx.lineTo(5, headY - 14);
      ctx.lineTo(7, headY - 7);
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(3, headY - 2, 4, 1.8);
    } else if (heroId === 'spider_man') {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(4.5, headY - 1.5, 3.8, 2.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (heroId === 'ant_man') {
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(0, headY - 6, 8, 5);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(3.2, headY - 3, 4.5, 2.5);
    } else if (heroId === 'black_widow') {
      ctx.fillStyle = '#9A3412';
      ctx.beginPath();
      ctx.arc(-1.5, headY - 1, headRx + 1.8, Math.PI * 0.45, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(3.8, headY - 2, 2.6, 1.6);
    } else if (heroId === 'scarlet_witch') {
      ctx.fillStyle = '#7C2D12';
      ctx.beginPath();
      ctx.arc(-2, headY, headRx + 2.2, Math.PI * 0.42, Math.PI * 2.02);
      ctx.fill();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, headY - 7);
      ctx.lineTo(4.5, headY - 13);
      ctx.lineTo(8, headY - 7);
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(3.8, headY - 2, 2.6, 1.6);
    } else if (heroId === 'doctor_strange') {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(-1, headY - 2.5, headRx + 1, Math.PI * 0.85, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-5, headY - 1.5, 3, 3.5);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(3, headY + 4.5, 4.5, 3.5);
    } else if (heroId === 'captain_marvel') {
      ctx.fillStyle = '#EAB308';
      ctx.beginPath();
      ctx.arc(-1, headY - 2, headRx + 1.2, Math.PI * 0.72, Math.PI * 2.02);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(3.6, headY - 2, 2.8, 1.7);
    } else if (heroId === 'hawkeye') {
      ctx.fillStyle = '#451A03';
      ctx.beginPath();
      ctx.arc(-1, headY - 3, headRx + 0.8, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(3.8, headY - 2, 2.8, 1.7);
    }
  }

  // Front articulated arm + realistic weapon
  const reach = isAttacking ? (comboStep === 2 ? 26 : 19) : 0;
  const fx = shoulderW * 0.34 + reach * 0.55;
  const fy = shoulderY + (isAttacking ? 12 : 19);
  const hx = shoulderW * 0.38 + reach;
  const hy = shoulderY + (isAttacking ? 8 : 29 + stride * 3);

  drawSculptedLimb(ctx, shoulderW * 0.3, shoulderY + 4, fx, fy, isBig ? 13 : 9, isBig ? 11 : 7.5, def.primaryColor);
  drawSculptedLimb(ctx, fx, fy, hx, hy, isBig ? 11 : 7.5, isBig ? 10 : 6.2, heroId === 'hulk' ? '#15803D' : def.secondaryColor);

  // Iconic Weapons with Realistic Lighting
  if (heroId === 'captain_america') {
    ctx.save();
    ctx.translate(hx + 3, hy);
    const sg = ctx.createRadialGradient(-3, -4, 1, 0, 0, 16);
    sg.addColorStop(0, '#FFFFFF');
    sg.addColorStop(0.28, '#EF4444');
    sg.addColorStop(0.56, '#E2E8F0');
    sg.addColorStop(0.76, '#B91C1C');
    sg.addColorStop(1, '#1E3A8A');
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  } else if (heroId === 'thor') {
    ctx.save();
    ctx.translate(hx + 2, hy);
    ctx.rotate(isAttacking ? 0.72 : -0.35);
    ctx.strokeStyle = '#5C3A21';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -28);
    ctx.stroke();
    const bg = ctx.createLinearGradient(-8, -28, 14, -14);
    bg.addColorStop(0, '#F1F5F9');
    bg.addColorStop(1, '#475569');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-7, -23);
    ctx.lineTo(13, -29);
    ctx.lineTo(15, -14);
    ctx.lineTo(-7, -17);
    ctx.closePath();
    ctx.fill();
    if (isAttacking) {
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(4, -22, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (heroId === 'hawkeye') {
    ctx.save();
    ctx.translate(hx + 3, hy - 2);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(-6, 0, 17, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226,232,240,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2, -16);
    ctx.lineTo(-2, 16);
    ctx.stroke();
    ctx.restore();
  } else if (heroId === 'doctor_strange') {
    ctx.save();
    ctx.translate(hx + 6, hy - 2);
    ctx.rotate(animTime * 3.8);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, isAttacking ? 16 : 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  } else if (heroId === 'scarlet_witch') {
    const cg = ctx.createRadialGradient(hx + 3, hy, 1, hx + 3, hy, isAttacking ? 18 : 11);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.4, '#F43F5E');
    cg.addColorStop(1, 'rgba(244,63,94,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(hx + 3, hy, isAttacking ? 18 : 11, 0, Math.PI * 2);
    ctx.fill();
  } else if (heroId === 'iron_man' || heroId === 'captain_marvel') {
    if (isAttacking) {
      const eg = ctx.createRadialGradient(hx + 4, hy, 1, hx + 4, hy, 16);
      eg.addColorStop(0, '#FFFFFF');
      eg.addColorStop(0.5, def.energyColor);
      eg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(hx + 4, hy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (heroId === 'black_widow') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy + 2);
    ctx.lineTo(hx + 15, hy - 8);
    ctx.stroke();
  } else if (heroId === 'black_panther') {
    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 1.6;
    for (const dy of [-2.5, 0, 2.5]) {
      ctx.beginPath();
      ctx.moveTo(hx + 1, hy + dy);
      ctx.lineTo(hx + 9, hy + dy + 1);
      ctx.stroke();
    }
  }

  // Dynamic melee slash smear
  if (isAttacking) {
    drawSlashArc(ctx, hx + 6, shoulderY + 14, isBig ? 36 : 28, def.energyColor, comboStep);
  }

  if (hitFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.45, hitFlash * 0.5)})`;
    ctx.beginPath();
    ctx.ellipse(0, -48, isBig ? 34 : 22, isBig ? 50 : 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawEnemyBody(
  ctx: CanvasRenderingContext2D,
  enemyId: EnemyId,
  animTime: number,
  state: EnemyEntity['state'],
  phase: number,
  hitFlash: number
): void {
  const def = ENEMIES[enemyId];

  // Use photorealistic transparent-cutout AAA sprite for Chitauri & Outrider!
  const spriteH = enemyId === 'outrider' ? 92 : 106;
  if (drawCutoutSpriteActor(ctx, enemyId, spriteH, animTime, state, hitFlash, def.energyColor)) {
    return;
  }

  const isMoving = state === 'chase' || state === 'enter';
  const isWindup = state === 'windup';
  const isAttacking = state === 'attack';
  const stride = isMoving ? Math.sin(animTime * 10.5) : 0;
  const bob = isMoving ? Math.abs(Math.sin(animTime * 10.5)) * 3.2 : Math.sin(animTime * 2.8) * 1.3;

  const isTitan = enemyId === 'thanos' || enemyId === 'cull_obsidian';
  const isHeavy = isTitan || enemyId === 'sakaaran';
  const shoulderY = isTitan ? -78 : -70;
  const hipY = isTitan ? -38 : -40;
  const shoulderW = isTitan ? 44 : isHeavy ? 34 : 28;
  const waistW = isTitan ? 32 : 20;
  const hipW = isTitan ? 30 : 22;
  const thighLen = 20;
  const calfLen = 20;
  const headRx = isTitan ? 9.8 : 7.8;
  const headRy = isTitan ? 11.4 : 9.4;

  ctx.save();
  ctx.translate(0, -bob);
  if (isWindup) ctx.rotate(-0.14);
  else if (isAttacking) ctx.rotate(0.2);
  else if (state === 'hurt') ctx.rotate(-0.16);

  if (enemyId === 'loki') drawRealisticCape(ctx, '#064E3B', '#EAB308', shoulderY + 2, 64, animTime, isMoving);
  if (enemyId === 'ebony_maw') drawRealisticCape(ctx, '#1E293B', '#78350F', shoulderY + 2, 62, animTime, isMoving);

  const legColor = enemyId === 'thanos' ? '#92400E' : def.primaryColor;
  const drawLeg = (hipX: number, ang: number) => {
    const sw = ang * 0.5;
    const kneeX = hipX + Math.sin(sw) * thighLen;
    const kneeY = hipY + Math.cos(sw) * thighLen;
    const footX = kneeX + Math.sin(sw - 0.14) * calfLen;
    const footY = kneeY + Math.cos(sw - 0.14) * calfLen;
    drawSculptedLimb(ctx, hipX, hipY, kneeX, kneeY, isTitan ? 15 : 10, isTitan ? 13 : 8.5, legColor);
    drawSculptedLimb(ctx, kneeX, kneeY, footX, footY, isTitan ? 12 : 8.2, isTitan ? 10 : 7, shadeHex(legColor, -0.18));
    ctx.fillStyle = shadeHex(legColor, -0.35);
    ctx.beginPath();
    ctx.ellipse(footX + 4, footY + 1, isTitan ? 8.5 : 6.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawLeg(-6, -stride);
  drawLeg(6, stride);

  // Back arm
  drawSculptedLimb(ctx, -shoulderW * 0.4, shoulderY + 5, -shoulderW * 0.48, shoulderY + 24, isTitan ? 14 : 9, isTitan ? 11.5 : 7, enemyId === 'thanos' ? '#7E22CE' : def.primaryColor);
  drawSculptedLimb(ctx, -shoulderW * 0.48, shoulderY + 24, -shoulderW * 0.42, shoulderY + 38, isTitan ? 12 : 7.5, isTitan ? 10 : 6, enemyId === 'thanos' ? '#D97706' : def.secondaryColor);

  // Sculpted armored torso
  drawSculptedTorso(ctx, shoulderY, hipY, shoulderW, waistW, hipW, enemyId === 'thanos' ? '#B45309' : def.primaryColor);

  if (enemyId === 'thanos') {
    // Burnished gold titan shoulder pauldrons & breastplate ridges
    const goldG = ctx.createLinearGradient(-22, shoulderY - 4, 22, shoulderY + 20);
    goldG.addColorStop(0, '#78350F');
    goldG.addColorStop(0.5, '#F59E0B');
    goldG.addColorStop(1, '#92400E');
    ctx.fillStyle = goldG;
    ctx.beginPath();
    ctx.ellipse(-shoulderW * 0.48, shoulderY + 4, 11, 8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(shoulderW * 0.48, shoulderY + 4, 11, 8, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-4, shoulderY + 7, 8, 22);
    ctx.fillStyle = '#451A03';
    ctx.fillRect(-hipW * 0.52, hipY - 7, hipW * 1.04, 7);
  } else if (enemyId === 'loki') {
    ctx.fillStyle = '#CA8A04';
    ctx.fillRect(-3.5, shoulderY + 5, 7, 24);
  } else if (enemyId === 'cull_obsidian') {
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, shoulderY + 8);
    ctx.lineTo(12, hipY - 4);
    ctx.stroke();
  }

  // Sculpted head
  const headY = shoulderY - headRy - 3;
  const skinColor =
    enemyId === 'thanos'
      ? '#7E22CE'
      : enemyId === 'loki'
      ? '#DEC0A1'
      : enemyId === 'ebony_maw'
      ? '#CBD5E1'
      : enemyId === 'corvus_glaive'
      ? '#86EFAC'
      : enemyId === 'proxima_midnight'
      ? '#94A3B8'
      : def.primaryColor;
  drawRealisticHead(ctx, 1, headY, headRx, headRy, skinColor);

  if (enemyId === 'thanos') {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(1, headY - 2, headRx + 0.8, Math.PI * 0.88, Math.PI * 2.1);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(3.2, headY - 2, 4, 2);
    ctx.strokeStyle = 'rgba(46,16,101,0.7)';
    ctx.lineWidth = 1.2;
    for (const dx of [1.5, 4, 6.5]) {
      ctx.beginPath();
      ctx.moveTo(dx, headY + 5);
      ctx.lineTo(dx, headY + 10.5);
      ctx.stroke();
    }
  } else if (enemyId === 'loki') {
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-3, headY - 8);
    ctx.quadraticCurveTo(-11, headY - 27, -1, headY - 27);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, headY - 8);
    ctx.quadraticCurveTo(15, headY - 27, 6, headY - 27);
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(3.5, headY - 2, 3, 1.8);
  } else if (enemyId === 'proxima_midnight') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-3, headY - 8);
    ctx.lineTo(-9, headY - 20);
    ctx.lineTo(2, headY - 10);
    ctx.moveTo(3, headY - 10);
    ctx.lineTo(12, headY - 20);
    ctx.lineTo(7, headY - 7);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(3.2, headY - 2, 4, 1.8);
  } else if (enemyId === 'corvus_glaive') {
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(-1, headY - 1, headRx + 2.5, Math.PI * 0.65, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(3.5, headY - 2, 3.8, 1.8);
  } else {
    ctx.fillStyle = def.accentColor;
    ctx.fillRect(3.2, headY - 2, 4, 1.8);
  }

  // Front arm & weapon
  const punch = isAttacking ? 24 : isWindup ? -12 : 0;
  const fx = shoulderW * 0.36 + punch * 0.6;
  const fy = shoulderY + (isWindup ? 4 : 18);
  const hx = shoulderW * 0.42 + punch;
  const hy = shoulderY + (isWindup ? -6 : 26);

  drawSculptedLimb(ctx, shoulderW * 0.34, shoulderY + 5, fx, fy, isTitan ? 14.5 : 9, isTitan ? 12 : 7.5, enemyId === 'thanos' ? '#7E22CE' : def.primaryColor);
  drawSculptedLimb(ctx, fx, fy, hx, hy, isTitan ? 12.5 : 7.5, isTitan ? 11 : 6.2, enemyId === 'thanos' ? '#D97706' : def.secondaryColor);

  if (enemyId === 'thanos') {
    if (phase >= 2) {
      // Gleaming Infinity Gauntlet with radial cosmic light!
      const glow = ctx.createRadialGradient(hx + 3, hy, 2, hx + 3, hy, 28);
      glow.addColorStop(0, 'rgba(250,204,21,0.9)');
      glow.addColorStop(0.5, 'rgba(192,132,252,0.45)');
      glow.addColorStop(1, 'rgba(192,132,252,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx + 3, hy, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#EAB308';
      drawRoundedRect(ctx, hx - 5, hy - 7, 15, 14, 3);
      ctx.fill();
      INFINITY_STONE_LIST.forEach((sid, idx) => {
        ctx.fillStyle = INFINITY_STONES[sid].color;
        ctx.beginPath();
        ctx.arc(hx - 1 + (idx % 3) * 4, hy - 2.5 + Math.floor(idx / 3) * 5, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // Giant metallic double-edged sword
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(isAttacking ? 0.95 : isWindup ? -0.9 : -0.2);
      const bladeG = ctx.createLinearGradient(-4, 0, 4, 0);
      bladeG.addColorStop(0, '#64748B');
      bladeG.addColorStop(0.5, '#F8FAFC');
      bladeG.addColorStop(1, '#475569');
      ctx.fillStyle = bladeG;
      ctx.fillRect(-3.5, -48, 7, 96);
      ctx.fillStyle = '#B45309';
      ctx.fillRect(-5, -6, 10, 12);
      ctx.restore();
    }
  } else if (enemyId === 'loki') {
    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 18);
    ctx.lineTo(hx + 5, hy - 26);
    ctx.stroke();
    const sg = ctx.createRadialGradient(hx + 6, hy - 27, 1, hx + 6, hy - 27, 10);
    sg.addColorStop(0, '#FFFFFF');
    sg.addColorStop(0.45, '#38BDF8');
    sg.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(hx + 6, hy - 27, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemyId === 'corvus_glaive') {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy + 18);
    ctx.lineTo(hx + 12, hy - 28);
    ctx.stroke();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy - 18);
    ctx.lineTo(hx + 22, hy - 34);
    ctx.stroke();
  } else if (enemyId === 'proxima_midnight') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy + 12);
    ctx.lineTo(hx + 24, hy - 22);
    ctx.stroke();
  } else if (enemyId === 'cull_obsidian') {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 12);
    ctx.lineTo(hx + 10, hy - 28);
    ctx.stroke();
    ctx.fillStyle = '#EA580C';
    drawRoundedRect(ctx, hx + 2, hy - 38, 17, 15, 3);
    ctx.fill();
  } else if (enemyId === 'sakaaran') {
    ctx.strokeStyle = '#FB923C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 10);
    ctx.lineTo(hx + 8, hy - 22);
    ctx.stroke();
  }

  if (isAttacking) {
    drawSlashArc(ctx, hx + 8, shoulderY + 14, isTitan ? 44 : 28, def.energyColor, 2);
  }

  if (isWindup) {
    ctx.strokeStyle = 'rgba(239,68,68,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, shoulderY - 26, 10 + Math.sin(animTime * 28) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (hitFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.45, hitFlash * 0.5)})`;
    ctx.beginPath();
    ctx.ellipse(0, -48, isTitan ? 38 : 22, isTitan ? 52 : 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export function drawHeroPortrait(ctx: CanvasRenderingContext2D, heroId: HeroId, size: number): void {
  const def = HEROES[heroId];
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.35, 2, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, `${def.accentColor}48`);
  grad.addColorStop(0.55, `${def.primaryColor}88`);
  grad.addColorStop(1, '#090D16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 1. User-attached comic-realistic portrait (Iron Man, Cap, Spider-Man, Black Panther, Hulk)
  const customPortrait = getHeroCustomPortrait(heroId);
  if (customPortrait) {
    ctx.drawImage(customPortrait, 0, 0, size, size);
    return;
  }

  // 2. Full-body extracted transparent Avengers sprite portrait (Thor, SW, BW, Hawkeye, CM, Vision, Ant-Man, War Machine)
  const sprite = getCharacterSprite(heroId);
  if (sprite) {
    const srcW = sprite.width;
    const srcH = Math.round(sprite.height * getHeroPortraitFocus(heroId));
    const scale = Math.max(size / srcW, size / srcH) * 1.04;
    const dw = srcW * scale;
    const dh = srcH * scale;
    ctx.drawImage(sprite.canvas, 0, 0, srcW, srcH, (size - dw) * 0.5, 2, dw, dh);
    return;
  }

  ctx.save();
  ctx.translate(size * 0.48, size * 1.48);
  const s = (size / 66) * (heroId === 'hulk' ? 0.88 : 1.0);
  ctx.scale(s, s);
  drawHeroBody(ctx, heroId, 0.35, 'idle', 0, 0);
  ctx.restore();
}

export function drawEnemyPortrait(ctx: CanvasRenderingContext2D, enemyId: EnemyId, size: number): void {
  const def = ENEMIES[enemyId];
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.35, 2, size * 0.5, size * 0.5, size * 0.75);
  grad.addColorStop(0, `${def.energyColor}48`);
  grad.addColorStop(0.6, `${def.primaryColor}99`);
  grad.addColorStop(1, '#090D16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const sprite = getCharacterSprite(enemyId);
  if (sprite) {
    const srcW = sprite.width;
    const srcH = Math.round(sprite.height * 0.62);
    const scale = Math.max(size / srcW, size / srcH) * 1.05;
    const dw = srcW * scale;
    const dh = srcH * scale;
    ctx.drawImage(sprite.canvas, 0, 0, srcW, srcH, (size - dw) * 0.5, 2, dw, dh);
    return;
  }

  ctx.save();
  ctx.translate(size * 0.5, size * 1.52);
  const s = (size / 68) * (enemyId === 'thanos' || enemyId === 'cull_obsidian' ? 0.86 : 1.0);
  ctx.scale(s, s);
  drawEnemyBody(ctx, enemyId, 0.4, 'recover', enemyId === 'thanos' ? 2 : 1, 0);
  ctx.restore();
}

export interface RenderSceneInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  stage: StageDef;
  bgImage: HTMLImageElement | null;
  time: number;
  shakeX: number;
  shakeY: number;
  flashAlpha: number;
  flashColor: string;
  player: PlayerEntity;
  assists: AssistEntity[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  telegraphs: TelegraphZone[];
  particles: Particle[];
  pickups: PickupOrb[];
  floatingTexts: FloatingText[];
  groundMarks: GroundMark[];
  ambientMotes: AmbientMote[];
}

export function renderGameScene(input: RenderSceneInput): void {
  const {
    ctx,
    width,
    height,
    stage,
    bgImage,
    time,
    shakeX,
    shakeY,
    flashAlpha,
    flashColor,
    player,
    assists,
    enemies,
    projectiles,
    telegraphs,
    particles,
    pickups,
    floatingTexts,
    groundMarks,
    ambientMotes,
  } = input;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Background image (cover aspect) or rich procedural fallback
  if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    const imgRatio = bgImage.naturalWidth / bgImage.naturalHeight;
    const viewRatio = width / height;
    let dw = width;
    let dh = height;
    let dx = 0;
    let dy = 0;
    if (viewRatio > imgRatio) {
      dh = width / imgRatio;
      dy = (height - dh) * 0.55;
    } else {
      dw = height * imgRatio;
      dx = (width - dw) * 0.5;
    }
    ctx.drawImage(bgImage, dx - 6, dy - 6, dw + 12, dh + 12);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0F172A');
    bgGrad.addColorStop(0.66, '#1E293B');
    bgGrad.addColorStop(1, '#090D16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.fillStyle = stage.tintColor;
  ctx.fillRect(0, 0, width, height);

  const groundTop = height * (stage.groundMinY - 0.04);
  const groundShade = ctx.createLinearGradient(0, groundTop, 0, height);
  groundShade.addColorStop(0, 'rgba(9, 13, 22, 0.08)');
  groundShade.addColorStop(1, 'rgba(9, 13, 22, 0.34)');
  ctx.fillStyle = groundShade;
  ctx.fillRect(0, groundTop, width, height - groundTop);

  // 2. Ground marks
  for (const m of groundMarks) {
    const a = Math.max(0, m.life / m.maxLife);
    ctx.save();
    ctx.globalAlpha = a * 0.72;
    ctx.translate(m.x, m.y);
    ctx.scale(1, 0.34);
    if (m.kind === 'scorch') {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (m.kind === 'portal') {
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * m.radius, Math.sin(ang) * m.radius);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Boss attack telegraph zones
  for (const tz of telegraphs) {
    const pct = 1 - Math.max(0, tz.timer / tz.maxTimer);
    ctx.save();
    ctx.translate(tz.x, tz.y);
    ctx.beginPath();
    ctx.ellipse(0, 0, tz.radiusX, tz.radiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = `${tz.color}28`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = tz.color;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, tz.radiusX * pct, tz.radiusY * pct, 0, 0, Math.PI * 2);
    ctx.fillStyle = `${tz.color}44`;
    ctx.fill();
    ctx.restore();
  }

  // 4. Pickups
  for (const orb of pickups) {
    const bob = Math.sin(time * 5 + orb.bobPhase) * 5;
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const oy = -14 - orb.z + bob;
    const color = orb.kind === 'health' ? '#34D399' : '#38BDF8';
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(0, oy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(0, oy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#090D16';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(orb.kind === 'health' ? '+' : '⚡', 0, oy + 0.5);
    ctx.restore();
  }

  // 5. Afterimage dash ghosts for player
  for (const g of player.ghosts) {
    const def = HEROES[player.heroId];
    ctx.save();
    ctx.globalAlpha = g.alpha * 0.38;
    ctx.translate(g.x, g.y - g.z);
    ctx.scale(g.facing * def.scale, def.scale);
    drawHeroBody(ctx, player.heroId, player.animTime, 'dash', 0, 0);
    ctx.restore();
  }

  // 6. Depth-sorted actors (player, assists, enemies)
  type DrawItem = { y: number; draw: () => void };
  const drawList: DrawItem[] = [];

  for (const e of enemies) {
    if (e.state === 'dead') continue;
    drawList.push({
      y: e.y,
      draw: () => {
        const def = ENEMIES[e.enemyId];
        // Soft natural contact shadow
        ctx.save();
        ctx.translate(e.x, e.y);
        const shadowScale = Math.max(0.45, 1 - e.z / 260);
        const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * def.scale * shadowScale);
        sg.addColorStop(0, 'rgba(0,0,0,0.58)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.scale(1, 0.32);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, 28 * def.scale * shadowScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(e.x, e.y - e.z);
        ctx.scale(e.facing * def.scale, def.scale);
        drawEnemyBody(ctx, e.enemyId, e.animTime, e.state, e.phase, e.hitFlash);
        ctx.restore();

        if (!def.isBoss && e.hp < e.maxHp) {
          const bw = 44;
          const bh = 4.5;
          const bx = e.x - bw / 2;
          const by = e.y - e.z - 108 * def.scale;
          ctx.fillStyle = 'rgba(9, 13, 22, 0.8)';
          ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
        }
      },
    });
  }

  for (const a of assists) {
    drawList.push({
      y: a.y,
      draw: () => {
        const def = HEROES[a.heroId];
        ctx.save();
        ctx.translate(a.x, a.y);
        const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24 * def.scale);
        sg.addColorStop(0, 'rgba(0,0,0,0.5)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.scale(1, 0.32);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, 24 * def.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(a.x, a.y - a.z);
        ctx.scale(a.facing * def.scale, def.scale);
        drawHeroBody(ctx, a.heroId, a.animTime, 'special', 1, 0);
        ctx.restore();
      },
    });
  }

  drawList.push({
    y: player.y,
    draw: () => {
      const def = HEROES[player.heroId];
      const giantBoost = player.giantTimer > 0 ? 1 + Math.min(1.55, player.giantTimer * 1.2) : 1;
      const totalScale = def.scale * giantBoost;
      const shadowScale = Math.max(0.4, 1 - player.z / 300);

      // Layered realistic contact shadow + subtle ground anchor ring
      ctx.save();
      ctx.translate(player.x, player.y);
      const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * totalScale * shadowScale);
      sg.addColorStop(0, 'rgba(0,0,0,0.62)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.scale(1, 0.32);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, 28 * totalScale * shadowScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.strokeStyle = def.accentColor;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 29 * totalScale * shadowScale, 9.5 * totalScale * shadowScale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      if (player.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0 && player.state !== 'dash') {
        ctx.globalAlpha = 0.68;
      }
      ctx.translate(player.x, player.y - player.z);
      ctx.scale(player.facing * totalScale, totalScale);
      drawHeroBody(ctx, player.heroId, player.animTime, player.state, player.comboStep, player.hitFlash);
      ctx.restore();
    },
  });

  drawList.sort((a, b) => a.y - b.y);
  for (const item of drawList) item.draw();

  // 7. Projectiles
  for (const p of projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y - p.z);
    if (p.kind === 'shield') {
      ctx.rotate(p.spin);
      const sg = ctx.createRadialGradient(-3, -3, 1, 0, 0, 15);
      sg.addColorStop(0, '#FFFFFF');
      sg.addColorStop(0.28, '#EF4444');
      sg.addColorStop(0.56, '#E2E8F0');
      sg.addColorStop(0.76, '#B91C1C');
      sg.addColorStop(1, '#1E3A8A');
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fillStyle = sg;
      ctx.fill();
    } else if (p.kind === 'axe') {
      ctx.rotate(p.spin);
      ctx.strokeStyle = '#5C3A21';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, -18);
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-6, -18, 22, 12);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(4, -12, 18, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'beam' || p.kind === 'photon' || p.kind === 'scepter') {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.rotate(ang);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.36;
      drawRoundedRect(ctx, -30, -p.radius * 0.9, 60, p.radius * 1.8, 10);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, -22, -p.radius * 0.36, 44, p.radius * 0.72, 6);
      ctx.fill();
    } else if (p.kind === 'arrow' || p.kind === 'dart') {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.rotate(ang);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(8, -5);
      ctx.lineTo(8, 5);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'web') {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
    } else if (p.kind === 'boulder' || p.kind === 'rubble' || p.kind === 'meteor') {
      ctx.rotate(p.spin);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-p.radius * 0.7, -p.radius * 0.4);
      ctx.lineTo(0, -p.radius * 0.85);
      ctx.lineTo(p.radius * 0.78, -p.radius * 0.25);
      ctx.lineTo(p.radius * 0.55, p.radius * 0.75);
      ctx.lineTo(-p.radius * 0.55, p.radius * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const og = ctx.createRadialGradient(0, 0, 2, 0, 0, p.radius * 1.2);
      og.addColorStop(0, '#FFFFFF');
      og.addColorStop(0.45, p.secondaryColor);
      og.addColorStop(1, `${p.color}00`);
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 8. Particles
  for (const pt of particles) {
    const a = Math.max(0, (pt.life / pt.maxLife) * pt.alpha);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pt.x, pt.y - pt.z);
    if (pt.kind === 'ring') {
      const grow = 1 - pt.life / pt.maxLife;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.5, 6 * (1 - grow));
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size * (0.4 + grow * 1.9), pt.size * (0.4 + grow * 1.9) * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'bolt') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -pt.size);
      ctx.lineTo(14, -pt.size * 0.6);
      ctx.lineTo(-10, -pt.size * 0.3);
      ctx.lineTo(8, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 9. Ambient motes
  for (const m of ambientMotes) {
    ctx.save();
    ctx.globalAlpha = m.alpha * (0.6 + Math.sin(time * 2.5 + m.phase) * 0.4);
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 10. Floating damage & callouts
  for (const ft of floatingTexts) {
    const a = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `700 ${ft.size}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, ft.x, ft.y - ft.z);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y - ft.z);
    ctx.restore();
  }

  // 11. Screen flash
  if (flashAlpha > 0.01) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = Math.min(0.55, flashAlpha);
    ctx.fillRect(-10, -10, width + 20, height + 20);
  }

  ctx.restore();
}
