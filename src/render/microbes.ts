import { PATHOGEN_CONFIGS } from '../data/strains';
import type { PathogenEntity, PathogenType, ProjectileEntity } from '../data/types';
import { CORE_RADIUS } from '../engine/simulation';

const TIME_WRAP_PERIOD = Math.PI * 2000;

function sanitizeTime(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const wrapped = value % TIME_WRAP_PERIOD;
  return wrapped === 0 ? 0 : wrapped;
}

/**
 * Draw the pulsing bioluminescent Detection Perimeter (Range Ring).
 */
export function drawDetectionPerimeter(
  ctx: CanvasRenderingContext2D,
  range: number,
  time: number,
  cryoActive = false,
): void {
  const safeTime = sanitizeTime(time);
  const safeRange = Number.isFinite(range) && range > 0 ? range : 112;
  const pulse = 0.5 + 0.5 * Math.sin(safeTime * 2.1);

  ctx.save();
  // Faint inner detection field tint (cooler frost halo when Cryo-Viscosity is active)
  const grad = ctx.createRadialGradient(0, 0, CORE_RADIUS * 1.1, 0, 0, safeRange);
  if (cryoActive) {
    grad.addColorStop(0, 'rgba(92, 184, 255, 0.055)');
    grad.addColorStop(0.75, 'rgba(110, 215, 255, 0.04)');
    grad.addColorStop(1, `rgba(110, 215, 255, ${(0.09 + pulse * 0.04).toFixed(3)})`);
  } else {
    grad.addColorStop(0, 'rgba(56, 232, 214, 0.04)');
    grad.addColorStop(0.85, 'rgba(56, 232, 214, 0.015)');
    grad.addColorStop(1, `rgba(56, 232, 214, ${(0.055 + pulse * 0.03).toFixed(3)})`);
  }
  ctx.beginPath();
  ctx.arc(0, 0, safeRange, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Primary dashed perimeter
  ctx.beginPath();
  ctx.arc(0, 0, safeRange, 0, Math.PI * 2);
  ctx.setLineDash([7, 8]);
  ctx.lineDashOffset = -safeTime * 10;
  ctx.strokeStyle = cryoActive
    ? `rgba(128, 218, 255, ${(0.34 + pulse * 0.14).toFixed(3)})`
    : `rgba(94, 242, 226, ${(0.24 + pulse * 0.14).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Subtle concentric tick arc
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, safeRange + 3.5, safeTime * 0.3, safeTime * 0.3 + Math.PI * 0.32);
  ctx.strokeStyle = cryoActive ? 'rgba(158, 228, 255, 0.28)' : 'rgba(125, 249, 232, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, safeRange + 3.5, safeTime * 0.3 + Math.PI, safeTime * 0.3 + Math.PI * 1.32);
  ctx.stroke();

  if (cryoActive) {
    // Rotating crystalline tick marks along perimeter
    ctx.strokeStyle = `rgba(170, 235, 255, ${(0.28 + pulse * 0.16).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - safeTime * 0.14;
      const r0 = safeRange - 4.5;
      const r1 = safeRange + 4.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draw the regenerating Symbiotic Shield outer plasma barrier around the Immune Core.
 */
export function drawSymbioticShield(
  ctx: CanvasRenderingContext2D,
  time: number,
  shieldRatio: number,
  hitFlash: number,
): void {
  const safeTime = sanitizeTime(time);
  const safeRatio = Number.isFinite(shieldRatio) ? Math.max(0, Math.min(1, shieldRatio)) : 0;
  const safeFlash = Number.isFinite(hitFlash) ? Math.max(0, hitFlash) : 0;
  const pulse = 0.5 + 0.5 * Math.sin(safeTime * 3.4);
  const r = CORE_RADIUS + 8.5 + pulse * 1.4;
  const alpha = Math.max(0.25, Math.min(1, 0.38 + safeRatio * 0.42 + safeFlash * 0.35));

  ctx.save();
  const glow = ctx.createRadialGradient(0, 0, CORE_RADIUS + 2, 0, 0, r + 6);
  glow.addColorStop(0, 'rgba(94, 230, 168, 0)');
  glow.addColorStop(0.75, `rgba(94, 230, 168, ${(0.09 * alpha).toFixed(3)})`);
  glow.addColorStop(1, 'rgba(56, 232, 214, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle =
    safeFlash > 0.2
      ? `rgba(210, 255, 245, ${alpha.toFixed(2)})`
      : `rgba(94, 230, 168, ${(alpha * 0.78).toFixed(2)})`;
  ctx.lineWidth = safeFlash > 0.2 ? 2.6 : 1.9;
  ctx.stroke();

  // Rotating sheen arc
  ctx.beginPath();
  ctx.arc(0, 0, r, safeTime * 0.85, safeTime * 0.85 + Math.PI * 0.45);
  ctx.strokeStyle = `rgba(180, 255, 240, ${(0.55 * alpha).toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

/**
 * Draw the central Immune Core (macrophage / bio-nanite cell) with breathing membrane,
 * organelles, glowing nucleus, and rotating Y-shaped antibody emitter.
 */
export function drawImmuneCore(
  ctx: CanvasRenderingContext2D,
  time: number,
  aimAngle: number,
  recoil: number,
  hitFlash: number,
  options?: {
    hasSpikes?: boolean;
    adrenalineActive?: boolean;
    mitosisActive?: boolean;
  },
): void {
  const safeTime = sanitizeTime(time);
  const breathe = 1 + Math.sin(safeTime * 2.4) * 0.035;
  time = safeTime;
  const r = CORE_RADIUS * breathe;
  const golden = Boolean(options?.adrenalineActive || options?.mitosisActive);

  ctx.save();

  // Soft outer bioluminescent aura
  const auraColor = options?.mitosisActive
    ? 'rgba(245, 194, 73, 0.44)'
    : options?.adrenalineActive
      ? 'rgba(245, 194, 73, 0.28)'
      : hitFlash > 0.1
        ? `rgba(255, 93, 115, ${(0.25 + hitFlash * 0.25).toFixed(2)})`
        : 'rgba(56, 232, 214, 0.22)';
  const auraGrad = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * (options?.mitosisActive ? 2.7 : 2.2));
  auraGrad.addColorStop(0, auraColor);
  auraGrad.addColorStop(0.55, golden ? 'rgba(245, 194, 73, 0.11)' : 'rgba(56, 232, 214, 0.06)');
  auraGrad.addColorStop(1, 'rgba(56, 232, 214, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, r * (options?.mitosisActive ? 2.7 : 2.2), 0, Math.PI * 2);
  ctx.fillStyle = auraGrad;
  ctx.fill();

  // Organic undulating outer membrane
  ctx.beginPath();
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lobe =
      r +
      Math.sin(a * 5 + time * 1.9) * 1.3 +
      Math.cos(a * 3 - time * 1.4) * 0.9 +
      Math.sin(a * 8 + time * 2.6) * 0.45;
    const px = Math.cos(a) * lobe;
    const py = Math.sin(a) * lobe;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
  if (hitFlash > 0.15) {
    bodyGrad.addColorStop(0, '#5a2b3c');
    bodyGrad.addColorStop(0.75, '#2c1927');
    bodyGrad.addColorStop(1, '#582032');
  } else {
    bodyGrad.addColorStop(0, '#164d5e');
    bodyGrad.addColorStop(0.68, '#0c2b3a');
    bodyGrad.addColorStop(1, '#0d3f4d');
  }
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.lineWidth = options?.mitosisActive ? 2.8 : 2.1;
  ctx.strokeStyle =
    hitFlash > 0.15 ? '#ff8b9c' : golden ? '#f5c249' : '#5ef2e2';
  ctx.stroke();

  // Subtle double-membrane rim
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(125, 249, 232, 0.22)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Orbiting cytoplasmic organelles (lysosomes / mitochondria specks)
  const orgs = [
    { d: 0.56, speed: 0.45, offset: 0.2, rad: 2.8, col: 'rgba(125, 249, 232, 0.48)' },
    { d: 0.62, speed: -0.35, offset: 2.1, rad: 3.1, col: 'rgba(94, 230, 168, 0.42)' },
    { d: 0.52, speed: 0.6, offset: 4.0, rad: 2.1, col: 'rgba(245, 194, 73, 0.65)' },
    { d: 0.66, speed: -0.5, offset: 5.1, rad: 2.2, col: 'rgba(56, 232, 214, 0.40)' },
  ];
  for (const o of orgs) {
    const ang = time * o.speed + o.offset;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * r * o.d, Math.sin(ang) * r * o.d, o.rad, 0, Math.PI * 2);
    ctx.fillStyle = o.col;
    ctx.fill();
  }

  // Glowing central nucleus
  const nucR = r * 0.43;
  const nucGrad = ctx.createRadialGradient(-nucR * 0.3, -nucR * 0.3, nucR * 0.08, 0, 0, nucR);
  nucGrad.addColorStop(0, '#dcfffb');
  nucGrad.addColorStop(0.42, options?.adrenalineActive ? '#ffd973' : '#38e8d6');
  nucGrad.addColorStop(1, options?.adrenalineActive ? '#7d520c' : '#0f5c63');
  ctx.beginPath();
  ctx.arc(0, 0, nucR, 0, Math.PI * 2);
  ctx.fillStyle = nucGrad;
  ctx.fill();

  // Specular microscopy glint
  ctx.beginPath();
  ctx.arc(-nucR * 0.34, -nucR * 0.34, nucR * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.fill();

  // Rotating Y-shaped antibody emitter
  ctx.save();
  ctx.rotate(aimAngle);
  const kick = recoil * 3.8;
  const sx = r * 0.45 - kick;
  const tipX = r * 1.08 - kick;

  ctx.strokeStyle = options?.adrenalineActive ? '#ffe28a' : '#b8fff6';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(sx, 0);
  ctx.lineTo(tipX, 0);
  ctx.moveTo(tipX, 0);
  ctx.lineTo(tipX + 5.2, -4.4);
  ctx.moveTo(tipX, 0);
  ctx.lineTo(tipX + 5.2, 4.4);
  ctx.stroke();

  // Tip luminescence
  ctx.fillStyle = '#e8fffc';
  ctx.beginPath();
  ctx.arc(tipX + 5.2, -4.4, 1.4, 0, Math.PI * 2);
  ctx.arc(tipX + 5.2, 4.4, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Antigen Spikes membrane barbs when unlocked
  if (options?.hasSpikes) {
    const spikeCount = 12;
    ctx.strokeStyle = 'rgba(125, 249, 232, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * Math.PI * 2 + time * 0.12;
      const base = r * 1.01;
      const tip = r * 1.24 + Math.sin(time * 4 + i) * 1.0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * base, Math.sin(a) * base);
      ctx.lineTo(Math.cos(a) * tip, Math.sin(a) * tip);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draw Orbiting T-Cells (killer lymphocytes) with subtle orbit ring and luminous motion wakes.
 */
export function drawOrbitingTCells(
  ctx: CanvasRenderingContext2D,
  count: number,
  orbitRadius: number,
  baseAngle: number,
  time: number,
): void {
  if (!Number.isFinite(count) || count <= 0) return;
  const safeTime = sanitizeTime(time);
  const safeRadius = Number.isFinite(orbitRadius) && orbitRadius > 0 ? orbitRadius : 76;
  const safeBase = Number.isFinite(baseAngle) ? baseAngle : 0;

  ctx.save();
  // Faint orbit lane guide
  ctx.beginPath();
  ctx.arc(0, 0, safeRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(125, 249, 232, 0.11)';
  ctx.setLineDash([4, 10]);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < count; i++) {
    const ang = safeBase + (i * Math.PI * 2) / count;
    const x = Math.cos(ang) * safeRadius;
    const y = Math.sin(ang) * safeRadius;

    // Luminous trailing arc wake
    ctx.beginPath();
    ctx.arc(0, 0, safeRadius, ang - 0.34, ang);
    const wakeGrad = ctx.createLinearGradient(
      Math.cos(ang - 0.34) * safeRadius,
      Math.sin(ang - 0.34) * safeRadius,
      x,
      y,
    );
    wakeGrad.addColorStop(0, 'rgba(94, 242, 226, 0)');
    wakeGrad.addColorStop(1, 'rgba(125, 249, 232, 0.65)');
    ctx.strokeStyle = wakeGrad;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    // T-Cell body
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + Math.PI / 2);

    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
    glow.addColorStop(0, 'rgba(125, 249, 232, 0.55)');
    glow.addColorStop(1, 'rgba(56, 232, 214, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    // Sleek organic scythe-lymphocyte silhouette
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#144d5c';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#9efdf2';
    ctx.stroke();

    // Active cytotoxic spikes along leading edge
    const pulse = 0.7 + 0.3 * Math.sin(safeTime * 9 + i);
    ctx.fillStyle = `rgba(224, 255, 251, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(3.2, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draw a pathogen microorganism procedurally based on its archetype.
 */
export function drawPathogen(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.radius) || p.radius <= 0) {
    return;
  }

  const safeAngle = Number.isFinite(p.angle) ? p.angle : 0;
  const safePhase = sanitizeTime(p.phase);
  const safeHitFlash = Number.isFinite(p.hitFlash) ? p.hitFlash : 0;
  const safeAttackTimer = Number.isFinite(p.attackTimer) ? p.attackTimer : 0;
  const safeEntity: PathogenEntity =
    safeAngle === p.angle &&
    safePhase === p.phase &&
    safeHitFlash === p.hitFlash &&
    safeAttackTimer === p.attackTimer
      ? p
      : {
          ...p,
          angle: safeAngle,
          phase: safePhase,
          hitFlash: safeHitFlash,
          attackTimer: safeAttackTimer,
        };

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(safeAngle);

  switch (p.type) {
    case 'bacillus':
      drawBacillus(ctx, safeEntity);
      break;
    case 'virus':
      drawVirus(ctx, safeEntity);
      break;
    case 'spore':
      drawSpore(ctx, safeEntity);
      break;
    case 'amoeba':
      drawAmoeba(ctx, safeEntity);
      break;
    case 'coccus':
      drawCoccus(ctx, safeEntity);
      break;
    case 'biofilm':
      drawBiofilm(ctx, safeEntity);
      break;
    case 'phage':
      drawPhage(ctx, safeEntity);
      break;
    case 'superbug':
      drawSuperbug(ctx, safeEntity);
      break;
  }

  ctx.restore();

  // Compact HP bar for wounded non-boss multi-hit microbes (boss has top HUD bar)
  if (
    p.type !== 'superbug' &&
    Number.isFinite(p.hp) &&
    Number.isFinite(p.maxHp) &&
    p.maxHp > 0 &&
    p.hp < p.maxHp
  ) {
    const barW = Math.max(14, p.radius * 1.9);
    const barH = 2.6;
    const x = p.x - barW / 2;
    const y = p.y - p.radius - 6.5;
    const pct = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = 'rgba(4, 10, 16, 0.7)';
    ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = pct > 0.45 ? '#5ee6a8' : '#ff6b7a';
    ctx.fillRect(x, y, barW * pct, barH);
  }
}

function drawAmoeba(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const charge = Math.max(0, 1 - p.attackTimer / 2.6);

  // Soft toxic halo
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.65);
  halo.addColorStop(0, `rgba(163, 247, 69, ${(0.16 + charge * 0.22).toFixed(2)})`);
  halo.addColorStop(1, 'rgba(163, 247, 69, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // Shifting translucent 10-lobe pseudopod membrane
  ctx.beginPath();
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lobe =
      r *
      (0.95 +
        0.18 * Math.sin(a * 5 + p.phase * 0.8) +
        0.11 * Math.cos(a * 3 - p.phase * 0.6));
    const px = Math.cos(a) * lobe;
    const py = Math.sin(a) * lobe;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const body = ctx.createRadialGradient(-2, -2, 1, 0, 0, r * 1.2);
  if (flash) {
    body.addColorStop(0, '#ffffff');
    body.addColorStop(1, '#d8ff99');
  } else {
    body.addColorStop(0, 'rgba(84, 152, 42, 0.85)');
    body.addColorStop(0.75, 'rgba(32, 68, 22, 0.78)');
    body.addColorStop(1, 'rgba(126, 214, 52, 0.82)');
  }
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = flash ? '#ffffff' : '#a3f745';
  ctx.stroke();

  // Pulsing acid vesicle nucleus growing as shot charges
  if (!flash) {
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.28 + charge * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = charge > 0.75 ? '#e4ffb0' : '#a3f745';
    ctx.fill();

    // Small cytoplasmic bubbles
    ctx.fillStyle = 'rgba(218, 255, 148, 0.42)';
    ctx.beginPath();
    ctx.arc(-r * 0.36, r * 0.25, 2.0, 0, Math.PI * 2);
    ctx.arc(r * 0.32, -r * 0.3, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSuperbug(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const pulse = 0.5 + 0.5 * Math.sin(p.phase * 1.2);
  const telegraphTimer =
    typeof p.bossTelegraphTimer === 'number' && Number.isFinite(p.bossTelegraphTimer)
      ? Math.max(0, p.bossTelegraphTimer)
      : 0;
  const armorTimer =
    typeof p.bossArmorTimer === 'number' && Number.isFinite(p.bossArmorTimer)
      ? Math.max(0, p.bossArmorTimer)
      : 0;
  const phaseTriggered = Boolean(p.bossPhaseTriggered);
  const phaseKind = p.bossPhaseKind ?? 'none';
  const phaseAccent =
    phaseKind === 'viralShed'
      ? '#ff8a5c'
      : phaseKind === 'carapaceHarden'
        ? '#f5c249'
        : '#ff4769';

  // Ominous dark-field aura (amplified with Phase II energy accent)
  const haloRadius = r * (phaseTriggered || telegraphTimer > 0 || armorTimer > 0 ? 2.38 : 2.1);
  const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, haloRadius);
  if (phaseKind === 'carapaceHarden' && (armorTimer > 0 || telegraphTimer > 0)) {
    halo.addColorStop(0, `rgba(245, 194, 73, ${(0.3 + pulse * 0.14).toFixed(2)})`);
    halo.addColorStop(0.55, 'rgba(143, 29, 59, 0.18)');
    halo.addColorStop(1, 'rgba(245, 194, 73, 0)');
  } else if (phaseKind === 'viralShed' && telegraphTimer > 0) {
    halo.addColorStop(0, `rgba(255, 138, 92, ${(0.32 + pulse * 0.16).toFixed(2)})`);
    halo.addColorStop(0.55, 'rgba(143, 29, 59, 0.18)');
    halo.addColorStop(1, 'rgba(255, 138, 92, 0)');
  } else {
    halo.addColorStop(0, `rgba(255, 71, 105, ${(0.28 + pulse * 0.14).toFixed(2)})`);
    halo.addColorStop(0.6, 'rgba(143, 29, 59, 0.16)');
    halo.addColorStop(1, 'rgba(143, 29, 59, 0)');
  }
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // Writhing cilia ring
  const ciliaCount = 24;
  ctx.strokeStyle = flash ? '#ffffff' : 'rgba(255, 120, 142, 0.68)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < ciliaCount; i++) {
    const a = (i / ciliaCount) * Math.PI * 2;
    const wave = Math.sin(p.phase * 2.2 + i * 1.7) * 0.2;
    const inner = r * 0.96;
    const outer = r * (1.28 + 0.08 * Math.sin(p.phase + i));
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a + wave) * outer, Math.sin(a + wave) * outer);
    ctx.stroke();
  }

  // Massive armored body contour
  ctx.beginPath();
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble = r * (1 + 0.06 * Math.sin(a * 6 + p.phase) + 0.04 * Math.cos(a * 4 - p.phase * 0.7));
    const px = Math.cos(a) * wobble;
    const py = Math.sin(a) * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const body = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.15);
  if (flash) {
    body.addColorStop(0, '#ffffff');
    body.addColorStop(1, '#ff99aa');
  } else {
    body.addColorStop(0, '#7c1a38');
    body.addColorStop(0.65, '#3b0e20');
    body.addColorStop(1, '#9e2447');
  }
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = flash ? '#ffffff' : '#ff4769';
  ctx.stroke();

  if (phaseTriggered && !flash) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.07, 0, Math.PI * 2);
    ctx.strokeStyle = phaseAccent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Rotating armored outer nodes
  const nodes = 5;
  for (let i = 0; i < nodes; i++) {
    const a = (i / nodes) * Math.PI * 2 + p.phase * 0.25;
    const nx = Math.cos(a) * r * 0.94;
    const ny = Math.sin(a) * r * 0.94;
    ctx.beginPath();
    ctx.arc(nx, ny, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : '#2a0916';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = phaseKind === 'carapaceHarden' && armorTimer > 0 ? '#f5c249' : '#ff96a8';
    ctx.stroke();
  }

  // Multi-nucleated glowing core (3 nuclei)
  if (!flash) {
    const nucs = [
      { x: -r * 0.28, y: -r * 0.22, rad: r * 0.23 },
      { x: r * 0.30, y: -r * 0.16, rad: r * 0.19 },
      { x: 0, y: r * 0.26, rad: r * 0.21 },
    ];
    for (const n of nucs) {
      const ng = ctx.createRadialGradient(n.x - 1, n.y - 1, 1, n.x, n.y, n.rad);
      ng.addColorStop(0, telegraphTimer > 0 ? '#fff4d2' : '#ffe0e6');
      ng.addColorStop(0.5, telegraphTimer > 0 ? phaseAccent : '#ff4769');
      ng.addColorStop(1, '#610c24');
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.rad * (0.94 + pulse * 0.08), 0, Math.PI * 2);
      ctx.fillStyle = ng;
      ctx.fill();
    }
  }

  // Phase II 1.2s Telegraph Warning Rings
  if (telegraphTimer > 0) {
    const telegraphPct = Math.max(0, Math.min(1, telegraphTimer / 1.2));
    const strobe = 0.5 + 0.5 * Math.sin(p.phase * 4.5);

    ctx.beginPath();
    ctx.arc(0, 0, r * (1.42 + (1 - telegraphPct) * 0.58), 0, Math.PI * 2);
    ctx.strokeStyle = phaseAccent;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.36, 0, Math.PI * 2);
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -p.phase * 4;
    ctx.strokeStyle = `rgba(255, 240, 196, ${(0.45 + strobe * 0.45).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Carapace Harden / Apex Combo Segmented Armor Shield Arcs
  if (armorTimer > 0) {
    const armorAlpha = Math.min(1, armorTimer / 0.5);
    const baseSpin = p.phase * 0.35;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const start = baseSpin + (i * Math.PI) / 2;
      const end = start + Math.PI * 0.34;
      const mid = (start + end) / 2;

      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, start, end);
      ctx.strokeStyle = `rgba(245, 194, 73, ${(0.32 * armorAlpha).toFixed(2)})`;
      ctx.lineWidth = 6.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, start, end);
      ctx.strokeStyle = `rgba(255, 224, 130, ${((0.72 + pulse * 0.22) * armorAlpha).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // Outward chitin ridge tick
      ctx.beginPath();
      ctx.moveTo(Math.cos(mid) * (r * 1.32), Math.sin(mid) * (r * 1.32));
      ctx.lineTo(Math.cos(mid) * (r * 1.32 + 4), Math.sin(mid) * (r * 1.32 + 4));
      ctx.stroke();
    }

    if (phaseKind === 'apexCombo') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 110, 92, ${(0.55 * armorAlpha).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

function drawBacillus(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;

  // Undulating whip-like flagellum tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, 0);
  const segs = 10;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const tx = -r * 0.9 - t * 15;
    const ty = Math.sin(p.phase - t * 5.2) * (1.2 + t * 3.8);
    ctx.lineTo(tx, ty);
  }
  ctx.strokeStyle = flash ? 'rgba(255,255,255,0.85)' : 'rgba(184, 233, 134, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Rod-shaped bacterium capsule
  const halfLen = r * 0.62;
  const halfW = r * 0.62;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(
      -halfLen - halfW * 0.65,
      -halfW,
      (halfLen + halfW * 0.65) * 2,
      halfW * 2,
      halfW,
    );
  } else {
    ctx.ellipse(0, 0, halfLen + halfW * 0.65, halfW, 0, 0, Math.PI * 2);
  }

  const grad = ctx.createRadialGradient(-2, -2, 1, 0, 0, r * 1.15);
  if (flash) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#d8f7b8');
  } else {
    grad.addColorStop(0, '#3a6b28');
    grad.addColorStop(0.75, '#1f3e1c');
    grad.addColorStop(1, '#588f3b');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = flash ? '#ffffff' : '#b8e986';
  ctx.stroke();

  // Faint internal nucleoid droplets
  if (!flash) {
    ctx.fillStyle = 'rgba(218, 250, 170, 0.45)';
    ctx.beginPath();
    ctx.arc(-2.6, 0, 1.8, 0, Math.PI * 2);
    ctx.arc(3.0, 0.3, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVirus(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const spikes = 7;

  // Twitching capsid spike filaments
  ctx.strokeStyle = flash ? '#ffffff' : '#ffab76';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  for (let i = 0; i < spikes; i++) {
    const baseAng = (i / spikes) * Math.PI * 2;
    const twitch = Math.sin(p.phase * 1.4 + i * 2.3) * 0.16;
    const a = baseAng + twitch;
    const inner = r * 0.72;
    const outer = r * 1.52;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(Math.cos(a) * outer, Math.sin(a) * outer, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = flash ? '#ffffff' : '#ffd0a6';
    ctx.fill();
  }

  // Faceted hexagonal capsid body
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.sin(p.phase * 0.3) * 0.08;
    const px = Math.cos(a) * r * 0.92;
    const py = Math.sin(a) * r * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = flash ? '#ffffff' : '#5e231c';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = flash ? '#ffffff' : '#ff785a';
  ctx.stroke();

  // Hot inner genome core
  if (!flash) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = '#ff9c6e';
    ctx.fill();
  }
}

function drawSpore(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const pulse = 0.5 + 0.5 * Math.sin(p.phase * 0.45);

  // Outer thick-walled layered spore plates
  const plates = 8;
  ctx.beginPath();
  for (let i = 0; i <= plates * 4; i++) {
    const a = (i / (plates * 4)) * Math.PI * 2;
    const ridge = Math.abs(Math.sin(a * (plates / 2)));
    const rad = r * (0.94 + ridge * 0.14);
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.12);
  if (flash) {
    grad.addColorStop(0, '#fffdf5');
    grad.addColorStop(1, '#ecd69b');
  } else {
    grad.addColorStop(0, '#59482c');
    grad.addColorStop(0.7, '#2f2518');
    grad.addColorStop(1, '#6f5932');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = flash ? '#ffffff' : '#d9b46c';
  ctx.stroke();

  // Inner armored ring
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = flash ? 'rgba(255,255,255,0.6)' : 'rgba(217, 180, 108, 0.46)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Pulsing dark vacuoles
  if (!flash) {
    const vacs = [
      { x: -r * 0.28, y: -r * 0.18, rad: r * (0.18 + pulse * 0.04) },
      { x: r * 0.26, y: r * 0.16, rad: r * (0.21 - pulse * 0.03) },
      { x: r * 0.04, y: -r * 0.34, rad: r * 0.11 },
    ];
    for (const v of vacs) {
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.rad, 0, Math.PI * 2);
      ctx.fillStyle = '#18120c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 192, 120, 0.35)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
  }
}

function drawCoccus(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const pulse = 0.5 + 0.5 * Math.sin(p.phase * 1.4);

  if (p.isDaughter) {
    // Compact nimble single-cell daughter with fission wake
    const wake = ctx.createLinearGradient(-r * 1.75, 0, -r * 0.7, 0);
    wake.addColorStop(0, 'rgba(255, 224, 122, 0)');
    wake.addColorStop(1, 'rgba(255, 242, 184, 0.65)');
    ctx.strokeStyle = wake;
    ctx.lineWidth = r * 0.52;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 1.75, 0);
    ctx.lineTo(-r * 0.85, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.06, r * 0.88, 0, 0, Math.PI * 2);
    const dGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.05);
    if (flash) {
      dGrad.addColorStop(0, '#ffffff');
      dGrad.addColorStop(1, '#ffe8a3');
    } else {
      dGrad.addColorStop(0, '#a6751e');
      dGrad.addColorStop(0.65, '#4e340a');
      dGrad.addColorStop(1, '#e6b33d');
    }
    ctx.fillStyle = dGrad;
    ctx.fill();
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = flash ? '#ffffff' : '#fff2b8';
    ctx.stroke();

    if (!flash) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe48a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.24, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 240, 0.7)';
      ctx.fill();
    }
    return;
  }

  // Parent Mitotic Diplococcus
  const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.55);
  halo.addColorStop(0, 'rgba(245, 194, 73, 0.22)');
  halo.addColorStop(1, 'rgba(245, 194, 73, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  const pinch = r * (0.44 + 0.08 * Math.sin(p.phase * 1.35));
  const lobeR = r * 0.64;

  // Cytoplasmic cleavage bridge
  ctx.beginPath();
  ctx.ellipse(0, 0, pinch * 1.05, lobeR * 0.56, 0, 0, Math.PI * 2);
  ctx.fillStyle = flash ? '#ffffff' : '#5e3f10';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = flash ? '#ffffff' : '#f5c249';
  ctx.stroke();

  // Twin spherical dividing lobes
  for (const sign of [-1, 1]) {
    const lx = sign * pinch;
    const lGrad = ctx.createRadialGradient(lx - lobeR * 0.25, -lobeR * 0.25, lobeR * 0.1, lx, 0, lobeR);
    if (flash) {
      lGrad.addColorStop(0, '#ffffff');
      lGrad.addColorStop(1, '#ffe8a3');
    } else {
      lGrad.addColorStop(0, '#7c5616');
      lGrad.addColorStop(0.68, '#3e2908');
      lGrad.addColorStop(1, '#b58022');
    }
    ctx.beginPath();
    ctx.arc(lx, 0, lobeR, 0, Math.PI * 2);
    ctx.fillStyle = lGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = flash ? '#ffffff' : '#f5c249';
    ctx.stroke();

    if (!flash) {
      ctx.beginPath();
      ctx.arc(sign * pinch * 1.02, 0, lobeR * 0.33, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe48a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx - lobeR * 0.22, -lobeR * 0.26, lobeR * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 252, 232, 0.55)';
      ctx.fill();
    }
  }

  // Dividing septum shimmer
  if (!flash) {
    ctx.beginPath();
    ctx.moveTo(0, -lobeR * 0.46);
    ctx.lineTo(0, lobeR * 0.46);
    ctx.strokeStyle = `rgba(255, 240, 178, ${(0.55 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawBiofilm(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;

  // Soft seafoam halo
  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.58);
  halo.addColorStop(0, 'rgba(94, 230, 168, 0.20)');
  halo.addColorStop(1, 'rgba(56, 232, 214, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.58, 0, Math.PI * 2);
  ctx.fill();

  // Undulating protective mucopolysaccharide gel matrix
  ctx.beginPath();
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rad =
      r *
      (1.05 +
        0.08 * Math.sin(a * 4 + p.phase * 0.65) +
        0.05 * Math.cos(a * 3 - p.phase * 0.45));
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const gel = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.18);
  if (flash) {
    gel.addColorStop(0, '#ffffff');
    gel.addColorStop(1, '#c4ffe3');
  } else {
    gel.addColorStop(0, 'rgba(26, 92, 74, 0.80)');
    gel.addColorStop(0.7, 'rgba(11, 46, 38, 0.84)');
    gel.addColorStop(1, 'rgba(74, 196, 148, 0.72)');
  }
  ctx.fillStyle = gel;
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = flash ? '#ffffff' : '#5ee6a8';
  ctx.stroke();

  if (!flash) {
    // Inner refraction highlight arc
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, -2.35, -0.85);
    ctx.strokeStyle = 'rgba(196, 255, 230, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 5 suspended colonial sub-microbes joined by polymer filaments
    const basePts = [
      { ox: -0.34, oy: -0.22, rad: 0.24 },
      { ox: 0.32, oy: -0.18, rad: 0.2 },
      { ox: 0.0, oy: 0.04, rad: 0.26 },
      { ox: -0.28, oy: 0.3, rad: 0.19 },
      { ox: 0.3, oy: 0.28, rad: 0.21 },
    ];
    const pts = basePts.map((b, idx) => ({
      x: (b.ox + Math.sin(p.phase * 0.9 + idx * 1.4) * 0.05) * r,
      y: (b.oy + Math.cos(p.phase * 0.8 + idx * 1.7) * 0.05) * r,
      rad: b.rad * r,
    }));

    ctx.strokeStyle = 'rgba(125, 249, 194, 0.30)';
    ctx.lineWidth = 0.9;
    const links: ReadonlyArray<[number, number]> = [
      [0, 2],
      [1, 2],
      [3, 2],
      [4, 2],
      [0, 1],
    ];
    for (const [a, b] of links) {
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    }

    for (const s of pts) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.rad, 0, Math.PI * 2);
      ctx.fillStyle = '#0e3c32';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#7df9c2';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(s.x - s.rad * 0.2, s.y - s.rad * 0.2, Math.max(0.8, s.rad * 0.32), 0, Math.PI * 2);
      ctx.fillStyle = '#d4ffec';
      ctx.fill();
    }
  }
}

function drawPhage(ctx: CanvasRenderingContext2D, p: PathogenEntity): void {
  const r = p.radius;
  const flash = p.hitFlash > 0.25;
  const latched = Boolean(p.latched);
  const pulse = 0.5 + 0.5 * Math.sin(p.phase * (latched ? 2.6 : 1.4));
  const headX = -r * 0.46;
  const headR = r * 0.62;
  const collarX = r * 0.08;
  const baseX = collarX + (latched ? r * 0.46 : r * 0.64);

  // Soft ice-cyan capsid halo
  const halo = ctx.createRadialGradient(headX, 0, headR * 0.2, headX, 0, r * 1.32);
  halo.addColorStop(0, `rgba(110, 231, 255, ${(latched ? 0.34 : 0.18).toFixed(2)})`);
  halo.addColorStop(1, 'rgba(110, 231, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(headX, 0, r * 1.32, 0, Math.PI * 2);
  ctx.fill();

  // Articulated tail fibers (4: 2 upper, 2 lower, baseplate faces +x toward core/perimeter)
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = flash ? '#ffffff' : latched ? '#9ff0ff' : '#6ee7ff';
  const fiberSpecs = [
    { side: -1, spread: 0.92, offset: 0 },
    { side: -1, spread: 0.54, offset: 1.2 },
    { side: 1, spread: 0.92, offset: 0.4 },
    { side: 1, spread: 0.54, offset: 1.6 },
  ];
  for (const f of fiberSpecs) {
    const flex = latched ? 0 : Math.sin(p.phase * 1.6 + f.offset) * 0.16 * r;
    const kneeX = baseX + (latched ? r * 0.14 : r * 0.22);
    const kneeY = f.side * r * (latched ? f.spread * 0.85 : f.spread * 0.66) + flex * 0.5;
    const footX = baseX + (latched ? r * 0.42 : r * 0.38);
    const footY = f.side * r * (latched ? f.spread * 1.04 : f.spread * 0.8) + flex;

    ctx.beginPath();
    ctx.moveTo(baseX, f.side * r * 0.16);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    if (latched && !flash) {
      ctx.fillStyle = '#d9f9ff';
      ctx.beginPath();
      ctx.arc(footX, footY, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Contractile tail sheath + cross-striations + baseplate
  const sheathH = latched ? r * 0.3 : r * 0.22;
  ctx.fillStyle = flash ? '#ffffff' : '#184f66';
  ctx.strokeStyle = flash ? '#ffffff' : '#6ee7ff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(collarX, -sheathH / 2, baseX - collarX, sheathH, 2);
  } else {
    ctx.moveTo(collarX, -sheathH / 2);
    ctx.lineTo(baseX, -sheathH / 2);
    ctx.lineTo(baseX, sheathH / 2);
    ctx.lineTo(collarX, sheathH / 2);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  if (!flash) {
    ctx.strokeStyle = 'rgba(196, 246, 255, 0.58)';
    ctx.lineWidth = 0.9;
    for (let s = 1; s <= 4; s++) {
      const sx = collarX + ((baseX - collarX) * s) / 5;
      ctx.beginPath();
      ctx.moveTo(sx, -sheathH * 0.45);
      ctx.lineTo(sx, sheathH * 0.45);
      ctx.stroke();
    }
  }

  // Baseplate crossbar
  ctx.beginPath();
  ctx.moveTo(baseX, -r * 0.28);
  ctx.lineTo(baseX, r * 0.28);
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = flash ? '#ffffff' : '#9ff0ff';
  ctx.stroke();

  // Pulsing injection core needle while latched
  if (latched && !flash) {
    const tipX = baseX + r * 0.34;
    ctx.beginPath();
    ctx.moveTo(baseX, 0);
    ctx.lineTo(tipX, 0);
    ctx.strokeStyle = '#e0fcff';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tipX, 0, 1.8 + pulse * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ccf6ff';
    ctx.fill();
  }

  // Faceted icosahedral capsid head
  const verts: Array<[number, number]> = [];
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const vx = headX + Math.cos(a) * headR;
    const vy = Math.sin(a) * headR;
    verts.push([vx, vy]);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();

  const hGrad = ctx.createRadialGradient(headX - headR * 0.25, -headR * 0.25, 1, headX, 0, headR);
  if (flash) {
    hGrad.addColorStop(0, '#ffffff');
    hGrad.addColorStop(1, '#c4f6ff');
  } else {
    hGrad.addColorStop(0, '#1d637d');
    hGrad.addColorStop(0.68, '#0c2c3d');
    hGrad.addColorStop(1, '#2d89a8');
  }
  ctx.fillStyle = hGrad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = flash ? '#ffffff' : '#6ee7ff';
  ctx.stroke();

  if (!flash) {
    ctx.strokeStyle = 'rgba(166, 242, 255, 0.42)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < 6; i += 2) {
      ctx.beginPath();
      ctx.moveTo(headX, 0);
      ctx.lineTo(verts[i][0], verts[i][1]);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(headX, 0, headR * (0.28 + pulse * 0.1), 0, Math.PI * 2);
    ctx.fillStyle = '#c4f6ff';
    ctx.fill();
  }
}

/**
 * Draw an animated Specimen Codex preview of any pathogen centered inside a box.
 */
export function drawPathogenPreview(
  ctx: CanvasRenderingContext2D,
  type: PathogenType,
  time: number,
  cx: number,
  cy: number,
  boxSize: number,
): void {
  const cfg = PATHOGEN_CONFIGS[type] ?? PATHOGEN_CONFIGS.bacillus;
  const safeTime = sanitizeTime(time);
  const safeCx = Number.isFinite(cx) ? cx : 0;
  const safeCy = Number.isFinite(cy) ? cy : 0;
  const safeBox = Number.isFinite(boxSize) && boxSize > 0 ? Math.min(boxSize, 4096) : 48;
  const targetRadius = safeBox * 0.26;
  const scale = Math.max(0.45, Math.min(2.0, targetRadius / Math.max(1, cfg.radius)));

  const previewEntity: PathogenEntity = {
    id: 0,
    type,
    x: type === 'bacillus' ? 3.5 : 0,
    y: 0,
    vx: 0,
    vy: 0,
    knockVx: 0,
    knockVy: 0,
    radius: cfg.radius,
    hp: 100,
    maxHp: 100,
    damage: 1,
    speed: cfg.speed,
    atpReward: 1,
    dnaReward: 1,
    angle: Math.sin(safeTime * 0.7) * 0.12,
    phase: safeTime * (type === 'virus' ? 10 : type === 'superbug' ? 3.5 : 6),
    attackTimer: cfg.attackCooldown * (0.5 + 0.5 * Math.sin(safeTime * 1.4)),
    hitFlash: 0,
    burnTimer: 0,
    burnDps: 0,
    slowTimer: 0,
    tCellCooldown: 0,
    isDaughter: false,
    auraDr: 0,
    latched: false,
    bossPhaseTriggered: false,
    bossTelegraphTimer: 0,
    bossArmorTimer: 0,
    bossPhaseKind: 'none',
  };

  ctx.save();
  ctx.translate(safeCx, safeCy);
  ctx.scale(scale, scale);

  if (type === 'biofilm') {
    ctx.beginPath();
    ctx.arc(0, 0, cfg.radius * 1.48, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -safeTime * 8;
    ctx.strokeStyle = 'rgba(94, 230, 168, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawPathogen(ctx, previewEntity);
  ctx.restore();
}

/**
 * Draw friendly antibody bolts and enemy acid vesicles.
 */
export function drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity): void {
  if (!pr || !Number.isFinite(pr.x) || !Number.isFinite(pr.y) || !Number.isFinite(pr.radius) || pr.radius <= 0) {
    return;
  }

  ctx.save();
  ctx.translate(pr.x, pr.y);

  if (pr.fromEnemy) {
    // Acid vesicle
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, pr.radius * 1.9);
    g.addColorStop(0, '#dcff9e');
    g.addColorStop(0.5, '#a3f745');
    g.addColorStop(1, 'rgba(163, 247, 69, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e7ffbe';
    ctx.beginPath();
    ctx.arc(0, 0, pr.radius * 0.65, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const angle = Number.isFinite(pr.vx) && Number.isFinite(pr.vy) ? Math.atan2(pr.vy, pr.vx) : 0;
    ctx.rotate(angle);

    // Motion glow trail
    const trailLen = pr.isCrit ? 15 : 10;
    const trailGrad = ctx.createLinearGradient(-trailLen, 0, pr.radius, 0);
    if (pr.isCrit) {
      trailGrad.addColorStop(0, 'rgba(245, 194, 73, 0)');
      trailGrad.addColorStop(1, 'rgba(255, 226, 138, 0.85)');
    } else {
      trailGrad.addColorStop(0, 'rgba(56, 232, 214, 0)');
      trailGrad.addColorStop(1, 'rgba(125, 249, 232, 0.78)');
    }
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = pr.isCrit ? 3.2 : 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-trailLen, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    // Glowing antibody head
    ctx.fillStyle = pr.isCrit ? '#fff2be' : '#d6fff9';
    ctx.beginPath();
    ctx.arc(0, 0, pr.isCrit ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
