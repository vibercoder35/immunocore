import type { Simulation } from '../engine/simulation';
import { BIOFILM_AURA_RADIUS } from '../data/strains';
import { CORE_RADIUS } from '../engine/simulation';
import {
  drawBreachCorridor,
  drawDetectionPerimeter,
  drawHijackedDrone,
  drawImmuneCore,
  drawNetZone,
  drawNutrientBloom,
  drawOrbitingTCells,
  drawPathogen,
  drawProjectile,
  drawSymbioticShield,
} from './microbes';

interface BokehDot {
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
}

const TIME_WRAP_PERIOD = Math.PI * 2000;

function parseHexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return [56, 232, 214];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

/**
 * Mix strain tint RGB into strictly achromatic neutral charcoal [k, k, k].
 * Adding an equal constant preserves exact HSV hue (prevents Strain 5 crimson drifting purple).
 */
function mixNeutralHex(neutralGray: number, rgb: [number, number, number], t: number): string {
  const r = neutralGray * (1 - t) + rgb[0] * t;
  const g = neutralGray * (1 - t) + rgb[1] * t;
  const b = neutralGray * (1 - t) + rgb[2] * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export class ArenaRenderer {
  public colorblindMode = false;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bokehBack: BokehDot[] = [];
  private readonly bokehFront: BokehDot[] = [];
  private readonly observer: ResizeObserver | null = null;
  private width = 360;
  private height = 380;
  private dpr = 1;
  private worldScale = 1;
  private ambientTime = 0;

  // Cached background fluid gradient keyed on (strainId, tintHex, width, height)
  private cachedBgGrad: CanvasGradient | null = null;
  private cachedBgStrainId = -1;
  private cachedBgTintHex = '';
  private cachedBgWidth = -1;
  private cachedBgHeight = -1;
  private cachedRingStroke = 'rgba(152, 182, 199, 0.045)';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.initBokeh();

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(this.canvas.parentElement ?? this.canvas);
    }
  }

  public dispose(): void {
    this.observer?.disconnect();
  }

  public getWorldRadiusBounds(): number {
    const halfW = this.width / 2 / this.worldScale;
    const halfH = this.height / 2 / this.worldScale;
    return Math.hypot(halfW, halfH) + 22;
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || this.worldScale <= 0) {
      return null;
    }
    const rect =
      typeof this.canvas.getBoundingClientRect === 'function'
        ? this.canvas.getBoundingClientRect()
        : { left: 0, top: 0, width: this.width, height: this.height };
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const cx = this.width / 2;
    const cy = this.height * 0.52;
    return {
      x: (localX - cx) / this.worldScale,
      y: (localY - cy) / this.worldScale,
    };
  }

  private initBokeh(): void {
    const palette = ['#38e8d6', '#7df9e8', '#5ee6a8', '#8aa9bc', '#b8e986'];
    for (let i = 0; i < 28; i++) {
      this.bokehBack.push({
        nx: Math.random(),
        ny: Math.random(),
        vx: (Math.random() - 0.5) * 0.012,
        vy: (Math.random() - 0.5) * 0.012,
        radius: 6 + Math.random() * 14,
        alpha: 0.025 + Math.random() * 0.04,
        color: palette[i % palette.length],
      });
    }
    for (let i = 0; i < 16; i++) {
      this.bokehFront.push({
        nx: Math.random(),
        ny: Math.random(),
        vx: (Math.random() - 0.5) * 0.02,
        vy: (Math.random() - 0.5) * 0.02,
        radius: 2 + Math.random() * 4.5,
        alpha: 0.045 + Math.random() * 0.055,
        color: palette[(i + 2) % palette.length],
      });
    }
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent || typeof parent.getBoundingClientRect !== 'function') return;
    const rect = parent.getBoundingClientRect();
    if (
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return;
    }
    const rawDpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
    const nextDpr = Math.min(Math.max(1, rawDpr), 2);
    if (rect.width === this.width && rect.height === this.height && nextDpr === this.dpr) {
      return;
    }

    this.width = rect.width;
    this.height = rect.height;
    this.dpr = nextDpr;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
    }
    this.worldScale = Math.min(this.width, this.height) / 365;
    this.cachedBgGrad = null;
  }

  private ensureBackgroundCache(strainId: number, tintHex: string): void {
    if (
      this.cachedBgGrad &&
      this.cachedBgStrainId === strainId &&
      this.cachedBgTintHex === tintHex &&
      this.cachedBgWidth === this.width &&
      this.cachedBgHeight === this.height
    ) {
      return;
    }

    const cx = this.width / 2;
    const cy = this.height * 0.52;
    const bgGrad = this.ctx.createRadialGradient(
      cx,
      cy,
      this.width * 0.05,
      cx,
      cy,
      Math.max(this.width, this.height) * 0.72,
    );

    if (strainId === 1) {
      bgGrad.addColorStop(0, '#0c2030');
      bgGrad.addColorStop(0.55, '#07111a');
      bgGrad.addColorStop(1, '#040a10');
      this.cachedRingStroke = 'rgba(152, 182, 199, 0.045)';
    } else {
      const rgb = parseHexRgb(tintHex);
      bgGrad.addColorStop(0, mixNeutralHex(15, rgb, 0.14));
      bgGrad.addColorStop(0.55, mixNeutralHex(9, rgb, 0.065));
      bgGrad.addColorStop(1, mixNeutralHex(5, rgb, 0.025));
      this.cachedRingStroke = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.07)`;
    }

    this.cachedBgGrad = bgGrad;
    this.cachedBgStrainId = strainId;
    this.cachedBgTintHex = tintHex;
    this.cachedBgWidth = this.width;
    this.cachedBgHeight = this.height;
  }

  public render(sim: Simulation, dt: number): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0;
    this.ambientTime = (this.ambientTime + safeDt) % TIME_WRAP_PERIOD;
    const ctx = this.ctx;

    const strainId = Number.isFinite(sim.strain?.id) ? sim.strain.id : 1;
    const tintHex = typeof sim.strain?.tintHex === 'string' ? sim.strain.tintHex : '#38e8d6';
    const detRange =
      Number.isFinite(sim.stats?.detectionRange) && sim.stats.detectionRange > 0
        ? sim.stats.detectionRange
        : 112;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Cached deep dark-field fluid background with strain environmental tint
    const cx = this.width / 2;
    const cy = this.height * 0.52;
    this.ensureBackgroundCache(strainId, tintHex);
    ctx.fillStyle = this.cachedBgGrad!;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Faint drifting out-of-focus background micro-particles
    this.drawBokehLayer(ctx, this.bokehBack, safeDt);

    // Faint concentric optical slide rings for subtle depth
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = this.cachedRingStroke;
    ctx.lineWidth = 1;
    for (const r of [90, 155, 220]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * this.worldScale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Transform into centered world space (with subtle hit shake)
    const shakeX = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 1.1 : 0;
    const shakeY = sim.screenShake > 0.1 ? (Math.random() - 0.5) * sim.screenShake * 1.1 : 0;

    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);
    ctx.scale(this.worldScale, this.worldScale);

    // Breach Corridor telegraphed surge arc (under detection perimeter)
    if (sim.breachCorridor?.active) {
      drawBreachCorridor(
        ctx,
        sim.breachCorridor,
        detRange,
        sim.spawnRadius,
        this.ambientTime,
        this.colorblindMode,
      );
    }

    // Detection perimeter range ring (with Cryo-Viscosity frost halo if active)
    drawDetectionPerimeter(
      ctx,
      detRange,
      this.ambientTime,
      (sim.stats?.mutagens?.cryoSlowFactor ?? 0) > 0,
    );

    // Pulse rings (wave advance / boss spawn / responses / Lysis Cascade / Mitosis)
    for (let i = 0; i < sim.pulseRings.length; i++) {
      const ring = sim.pulseRings[i];
      const alpha = Math.max(0, ring.life / Math.max(0.001, ring.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha * 0.72;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(0, ring.radius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Chain-Bind / Cytokine / Spike Feedback lightning beams (luminous double-stroke)
    for (let i = 0; i < sim.beams.length; i++) {
      const b = sim.beams[i];
      const alpha = Math.max(0, b.life / Math.max(0.001, b.maxLife));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.8;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, b.width * 0.72);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Neutrophil NET snare zones (under pathogens)
    if (Array.isArray(sim.netZones)) {
      for (let i = 0; i < sim.netZones.length; i++) {
        drawNetZone(ctx, sim.netZones[i], this.ambientTime);
      }
    }

    // Orbiting T-Cells (base trait + T-Cell Overdrive Mutagen)
    if (sim.stats.orbitingTCells > 0) {
      drawOrbitingTCells(
        ctx,
        sim.stats.orbitingTCells,
        sim.getTCellOrbitRadius(),
        sim.tCellAngle,
        this.ambientTime,
      );
    }

    // Lysis / spark / heal particles
    for (let i = 0; i < sim.particles.active.length; i++) {
      const pt = sim.particles.active[i];
      const alpha = Math.max(0, pt.life / Math.max(0.001, pt.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha * (pt.kind === 'lysis' ? 0.88 : 0.95);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0, pt.radius * (0.4 + alpha * 0.6)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pre-pass strictly BEFORE pathogen bodies: Biofilm DR auras & latched Phage tether beams
    this.drawBiofilmAurasPass(ctx, sim);
    this.drawPhageTethersPass(ctx, sim, detRange);

    // Pathogens
    for (let i = 0; i < sim.pathogens.active.length; i++) {
      drawPathogen(ctx, sim.pathogens.active[i], this.colorblindMode);
    }

    // Nutrient Blooms (pulsing tap/slice orbs above pathogens)
    if (Array.isArray(sim.blooms)) {
      for (let i = 0; i < sim.blooms.length; i++) {
        drawNutrientBloom(ctx, sim.blooms[i], this.ambientTime, this.colorblindMode);
      }
    }

    // Projectiles (antibodies & acid vesicles)
    for (let i = 0; i < sim.projectiles.active.length; i++) {
      drawProjectile(ctx, sim.projectiles.active[i]);
    }

    // Bacteriophage Hijack homing drones
    if (Array.isArray(sim.hijackedDrones)) {
      for (let i = 0; i < sim.hijackedDrones.length; i++) {
        drawHijackedDrone(ctx, sim.hijackedDrones[i], this.ambientTime);
      }
    }

    // Symbiotic Shield outer plasma barrier (while shield HP > 0)
    if (sim.shield > 0 && sim.maxShield > 0) {
      drawSymbioticShield(
        ctx,
        this.ambientTime,
        Math.max(0, Math.min(1, sim.shield / sim.maxShield)),
        sim.shieldHitFlash,
      );
    }

    // Central Immune Core
    drawImmuneCore(ctx, this.ambientTime, sim.coreAngle, sim.coreRecoil, sim.coreHitFlash, {
      hasSpikes: Boolean(sim.unlockedTraits.antigenSpikes && sim.stats.antigenSpikes > 0),
      adrenalineActive: sim.adrenalineTimer > 0,
      mitosisActive: sim.mitosisInvulnTimer > 0,
      phenotype: sim.phenotype,
      colorblind: this.colorblindMode,
    });

    // Floating damage / crit numbers
    if (sim.showFloatingNumbers) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < sim.floatingTexts.active.length; i++) {
        const ft = sim.floatingTexts.active[i];
        const alpha = Math.max(0, Math.min(1, (ft.life / Math.max(0.001, ft.maxLife)) * 1.4));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `${ft.isCrit ? '800' : '700'} ${Math.round((ft.isCrit ? 12 : 9.5) * ft.scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.fillStyle = 'rgba(4, 10, 16, 0.78)';
        ctx.fillText(ft.text, ft.x + 0.7, ft.y + 0.8);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    ctx.restore();

    // 4. Foreground subtle drift dust
    this.drawBokehLayer(ctx, this.bokehFront, safeDt);

    // 4b. 3s Boss Arrival peripheral warning pulse
    const bossCd = typeof sim.getBossIncomingCountdown === 'function' ? sim.getBossIncomingCountdown() : 0;
    if (bossCd > 0) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.ambientTime * 10);
      const wAlpha = (0.14 + warnPulse * 0.16).toFixed(3);
      const wGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(this.width, this.height) * 0.34,
        cx,
        cy,
        Math.max(this.width, this.height) * 0.62,
      );
      wGrad.addColorStop(0, 'rgba(255, 71, 105, 0)');
      wGrad.addColorStop(
        1,
        this.colorblindMode ? `rgba(213, 94, 0, ${wAlpha})` : `rgba(255, 71, 105, ${wAlpha})`,
      );
      ctx.fillStyle = wGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 5. Cellular Mitosis brief full-screen golden radial flash
    if (sim.mitosisFlash > 0.01) {
      const mAlpha = Math.min(1, sim.mitosisFlash) * 0.42;
      const flashGrad = ctx.createRadialGradient(
        cx,
        cy,
        12,
        cx,
        cy,
        Math.max(this.width, this.height) * 0.78,
      );
      flashGrad.addColorStop(0, `rgba(245, 194, 73, ${(mAlpha * 1.15).toFixed(3)})`);
      flashGrad.addColorStop(0.55, `rgba(94, 242, 226, ${(mAlpha * 0.42).toFixed(3)})`);
      flashGrad.addColorStop(1, 'rgba(245, 194, 73, 0)');
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  private drawBiofilmAurasPass(ctx: CanvasRenderingContext2D, sim: Simulation): void {
    const list = sim.pathogens.active;
    const len = list.length;
    const pulse = 0.5 + 0.5 * Math.sin(this.ambientTime * 2.8);
    const auraR =
      typeof sim.getBiofilmAuraRadius === 'function' ? sim.getBiofilmAuraRadius() : BIOFILM_AURA_RADIUS;

    // Loop A: Biofilm projected DR fields (bottom-most aura layer)
    for (let i = 0; i < len; i++) {
      const p = list[i];
      if (!p || p.type !== 'biofilm') continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;

      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, auraR);
      grad.addColorStop(0, 'rgba(94, 230, 168, 0.015)');
      grad.addColorStop(0.7, 'rgba(94, 230, 168, 0.075)');
      grad.addColorStop(1, 'rgba(94, 230, 168, 0.13)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -this.ambientTime * 12;
      ctx.strokeStyle = `rgba(94, 230, 168, ${(0.34 + pulse * 0.14).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(125, 249, 194, 0.11)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Loop B: Shielded microbe aura highlights
    for (let i = 0; i < len; i++) {
      const p = list[i];
      if (!p || !Number.isFinite(p.auraDr) || (p.auraDr as number) <= 0) continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.radius) || p.radius <= 0) {
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 3.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(94, 230, 168, 0.14)';
      ctx.fill();
      ctx.strokeStyle = `rgba(125, 249, 194, ${(0.52 + pulse * 0.18).toFixed(3)})`;
      ctx.lineWidth = 1.35;
      ctx.stroke();

      ctx.beginPath();
      const spin = this.ambientTime * 1.4 + i * 0.7;
      ctx.arc(p.x, p.y, p.radius + 4.3, spin, spin + Math.PI * 0.55);
      ctx.strokeStyle = 'rgba(210, 255, 238, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  private drawPhageTethersPass(ctx: CanvasRenderingContext2D, sim: Simulation, detRange: number): void {
    const list = sim.pathogens.active;
    const len = list.length;
    const pulse = 0.5 + 0.5 * Math.sin(this.ambientTime * 5.2);
    const coreEdgeR = sim.shield > 0 && sim.maxShield > 0 ? CORE_RADIUS + 9 : CORE_RADIUS + 1;

    for (let i = 0; i < len; i++) {
      const p = list[i];
      if (!p || p.type !== 'phage' || !p.latched) continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const dist = Math.hypot(p.x, p.y);
      if (!Number.isFinite(dist) || dist <= 0.001) continue;

      const ux = p.x / dist;
      const uy = p.y / dist;
      const radAng = Math.atan2(p.y, p.x);

      // Perimeter docking clamp arc
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, detRange, radAng - 0.12, radAng + 0.12);
      ctx.strokeStyle = `rgba(110, 231, 255, ${(0.58 + pulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (Math.abs(dist - detRange) > 2) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(ux * detRange, uy * detRange);
        ctx.strokeStyle = 'rgba(110, 231, 255, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Pulsing siphon tether beam inward to Core / Symbiotic Shield edge
      if (dist > coreEdgeR + 1) {
        const tx = ux * coreEdgeR;
        const ty = uy * coreEdgeR;

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = `rgba(110, 231, 255, ${(0.2 + pulse * 0.12).toFixed(3)})`;
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
        ctx.setLineDash([5, 6]);
        ctx.lineDashOffset = this.ambientTime * 38;
        ctx.strokeStyle = `rgba(185, 248, 255, ${(0.62 + pulse * 0.24).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([]);

        // Two travelling cyan siphon energy beads
        ctx.fillStyle = '#d6fbff';
        for (let k = 0; k < 2; k++) {
          const t = (this.ambientTime * 0.85 + k * 0.5) % 1;
          const bx = tx + (p.x - tx) * t;
          const by = ty + (p.y - ty) * t;
          ctx.beginPath();
          ctx.arc(bx, by, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Contact drain glow node
        ctx.fillStyle = 'rgba(110, 231, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.6 + pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawBokehLayer(ctx: CanvasRenderingContext2D, dots: BokehDot[], dt: number): void {
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      d.nx += d.vx * dt;
      d.ny += d.vy * dt;
      if (d.nx < -0.05) d.nx = 1.05;
      if (d.nx > 1.05) d.nx = -0.05;
      if (d.ny < -0.05) d.ny = 1.05;
      if (d.ny > 1.05) d.ny = -0.05;

      ctx.save();
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.nx * this.width, d.ny * this.height, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
