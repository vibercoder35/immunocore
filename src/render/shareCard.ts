import { MUTAGEN_MAP } from '../data/mutagens';
import { PERK_MAP } from '../data/perks';
import { CORE_PHENOTYPE_MAP } from '../data/phenotypes';
import type { PerkId, RunSummary } from '../data/types';

export interface ShareCardOptions {
  strainName?: string;
  highestWave?: number;
}

function fmtCompact(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v < 1000) return `${Math.round(v)}`;
  if (v < 1e6) return `${(v / 1000).toFixed(1)}K`;
  if (v < 1e9) return `${(v / 1e6).toFixed(2)}M`;
  return `${(v / 1e9).toFixed(2)}B`;
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Render a 540x960 dark-field Culture Certificate PNG canvas for a completed run.
 * Safe no-op when canvas 2D context is unavailable (e.g. happy-dom).
 */
export function renderCultureCertificateCanvas(
  summary: RunSummary,
  opts: ShareCardOptions = {},
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 960;

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return canvas;

  const w = canvas.width;
  const h = canvas.height;
  const strainId = Number.isFinite(summary.strainId) ? summary.strainId : 1;
  const strainLabel = opts.strainName ? `Strain ${strainId} · ${opts.strainName}` : `Strain ${strainId}`;
  const pheno = CORE_PHENOTYPE_MAP[summary.phenotype ?? 'macrophage'];
  const dnaPerMin = summary.telemetry?.dnaPerMin ?? 0;

  // Deep dark-field gradient (zero purple)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.28, 30, w * 0.5, h * 0.5, h * 0.72);
  bg.addColorStop(0, '#0f2d3e');
  bg.addColorStop(0.55, '#07111a');
  bg.addColorStop(1, '#040a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle concentric slide rings
  ctx.strokeStyle = 'rgba(56, 232, 214, 0.08)';
  ctx.lineWidth = 1.5;
  for (const r of [110, 175, 240, 310]) {
    ctx.beginPath();
    ctx.arc(w / 2, 245, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer specimen frame
  drawRoundRect(ctx, 24, 24, w - 48, h - 48, 22);
  ctx.strokeStyle = 'rgba(94, 242, 226, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5ef2e2';
  ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('DARK-FIELD CULTURE CERTIFICATE', w / 2, 74);

  ctx.fillStyle = '#eef7fa';
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('IMMUNOCORE', w / 2, 120);

  ctx.fillStyle = '#9bb8c7';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText(strainLabel, w / 2, 152);

  // Central specimen emblem
  const emblemGrad = ctx.createRadialGradient(w / 2, 245, 10, w / 2, 245, 68);
  emblemGrad.addColorStop(0, pheno.accentHex);
  emblemGrad.addColorStop(0.55, 'rgba(12, 43, 58, 0.9)');
  emblemGrad.addColorStop(1, 'rgba(56, 232, 214, 0)');
  ctx.fillStyle = emblemGrad;
  ctx.beginPath();
  ctx.arc(w / 2, 245, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pheno.accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, 245, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#eef7fa';
  ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`W${Math.max(1, Math.floor(summary.waveReached || 1))}`, w / 2, 255);

  ctx.fillStyle = pheno.accentHex;
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  const pressureTag =
    (summary.pressureModifiers?.length ?? 0) > 0
      ? ` · ${summary.pressureModifiers!.length} Pressure`
      : '';
  ctx.fillText(`${pheno.name} Core${pressureTag}`, w / 2, 318);

  if (summary.isNewRecord) {
    drawRoundRect(ctx, w / 2 - 74, 334, 148, 28, 14);
    ctx.fillStyle = 'rgba(245, 194, 73, 0.18)';
    ctx.fill();
    ctx.strokeStyle = '#f5c249';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#f5c249';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('NEW RECORD WAVE', w / 2, 353);
  }

  // Primary stat grid (2x3)
  const cells: Array<{ label: string; value: string; color: string }> = [
    { label: 'WAVE REACHED', value: `${Math.max(1, Math.floor(summary.waveReached || 1))}`, color: '#eef7fa' },
    { label: 'BEST WAVE', value: `${Math.max(summary.waveReached || 1, opts.highestWave ?? 0)}`, color: '#5ef2e2' },
    { label: 'DNA YIELD', value: fmtCompact(summary.totalDnaEarned), color: '#5ee6a8' },
    { label: 'DNA / MIN', value: `${dnaPerMin.toFixed(1)}`, color: '#6ee7ff' },
    { label: 'PLASMIDS', value: fmtCompact(summary.totalPlasmidsEarned), color: '#f5c249' },
    { label: 'KILLS / TIME', value: `${fmtCompact(summary.kills)} · ${fmtDuration(summary.duration)}`, color: '#eef7fa' },
  ];

  const gridTop = 388;
  const cellW = 224;
  const cellH = 74;
  const gap = 16;
  const startX = (w - (cellW * 2 + gap)) / 2;

  ctx.textAlign = 'left';
  for (let i = 0; i < cells.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = startX + col * (cellW + gap);
    const y = gridTop + row * (cellH + 12);
    drawRoundRect(ctx, x, y, cellW, cellH, 12);
    ctx.fillStyle = 'rgba(13, 35, 48, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 242, 226, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#8aa9bc';
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(cells[i].label, x + 14, y + 25);

    ctx.fillStyle = cells[i].color;
    ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(cells[i].value, x + 14, y + 54);
  }

  // Equipped Mutagens section
  const mutTop = 660;
  ctx.fillStyle = '#8aa9bc';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('EQUIPPED MUTAGENS', startX, mutTop);

  const mutagens = summary.equippedMutagens ?? [];
  if (mutagens.length === 0) {
    ctx.fillStyle = '#607d8f';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('None equipped', startX, mutTop + 26);
  } else {
    let my = mutTop + 24;
    for (const m of mutagens.slice(0, 5)) {
      const def = MUTAGEN_MAP[m.id];
      const oc = m.overclock && m.overclock > 0 ? ` OC+${m.overclock}` : '';
      ctx.fillStyle = '#eef7fa';
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText(`• ${def ? def.name : m.id} (Lv.${m.level}${oc})`, startX + 4, my);
      my += 22;
    }
  }

  // Adaptive Perks section
  const perkTop = 804;
  ctx.fillStyle = '#8aa9bc';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ADAPTIVE PERKS', startX, perkTop);

  const perkEntries = Object.entries(summary.activePerks ?? {}) as Array<[PerkId, number]>;
  if (perkEntries.length === 0) {
    ctx.fillStyle = '#607d8f';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('None drafted', startX, perkTop + 26);
  } else {
    const label = perkEntries
      .slice(0, 6)
      .map(([id, n]) => `${PERK_MAP[id]?.name ?? id} ×${n}`)
      .join(' · ');
    ctx.fillStyle = '#c8e4ef';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.slice(0, 66), startX + 4, perkTop + 26);
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#607d8f';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Verified Offline Specimen · ${new Date().toISOString().slice(0, 10)}`, w / 2, h - 48);

  return canvas;
}

/**
 * Share the rendered Culture Certificate via Web Share API when available,
 * falling back to downloading a PNG file.
 */
export async function shareOrDownloadCertificate(
  canvas: HTMLCanvasElement,
  filename: string,
): Promise<'shared' | 'downloaded' | 'unsupported'> {
  const safeName = filename.endsWith('.png') ? filename : `${filename}.png`;

  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof canvas.toBlob === 'function'
    ) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && typeof File !== 'undefined') {
        const file = new File([blob], safeName, { type: 'image/png' });
        const canShare =
          typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
        if (canShare) {
          await navigator.share({
            title: 'ImmunoCore Culture Certificate',
            files: [file],
          });
          return 'shared';
        }
      }
    }
  } catch {
    // Fall through to download fallback
  }

  try {
    if (typeof canvas.toDataURL === 'function' && typeof document !== 'undefined') {
      const url = canvas.toDataURL('image/png');
      if (url && url.startsWith('data:image/')) {
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return 'downloaded';
      }
    }
  } catch {
    return 'unsupported';
  }
  return 'unsupported';
}
