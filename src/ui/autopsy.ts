import { formatInt, formatNumber } from '../data/format';
import { DAMAGE_SOURCES, PATHOGEN_CONFIGS, PATHOGEN_TYPES } from '../data/strains';
import type { CombatTelemetry, DamageSource, PathogenType } from '../data/types';

const SOURCE_META: Record<DamageSource, { label: string; color: string }> = {
  antibody: { label: 'Antibodies', color: '#38e8d6' },
  crit: { label: 'Critical Hits', color: '#f5c249' },
  chainBind: { label: 'Chain-Bind', color: '#6ee7ff' },
  lysisCascade: { label: 'Lysis Cascade', color: '#7ed957' },
  tCell: { label: 'Orbiting T-Cells', color: '#5ee6a8' },
  antigenSpikes: { label: 'Antigen Spikes', color: '#7df9e8' },
  immuneResponse: { label: 'Immune Responses', color: '#ff8a5c' },
};

const PATHOGEN_BAR_COLORS: Record<PathogenType, string> = {
  bacillus: '#4ad991',
  virus: '#ff6b7a',
  spore: '#f2994a',
  amoeba: '#a3f745',
  coccus: '#ffd973',
  biofilm: '#5cb8ff',
  phage: '#6ee7ff',
  superbug: '#ff4769',
};

function renderBarsList(
  entries: Array<{ label: string; value: number; color: string }>,
  emptyLabel: string,
): string {
  const nonZero = entries.filter((e) => Number.isFinite(e.value) && e.value > 0);
  if (nonZero.length === 0) {
    return `<div class="autopsy-empty">${emptyLabel}</div>`;
  }
  nonZero.sort((a, b) => b.value - a.value);
  const total = nonZero.reduce((sum, e) => sum + e.value, 0) || 1;
  return nonZero
    .map((e) => {
      const pct = Math.max(0, Math.min(100, (e.value / total) * 100));
      return `
        <div class="autopsy-bar-row">
          <div class="autopsy-bar-meta">
            <span class="autopsy-bar-label">${e.label}</span>
            <span class="autopsy-bar-val tabular">${formatInt(e.value)} (${pct.toFixed(1)}%)</span>
          </div>
          <div class="autopsy-bar-track">
            <div class="autopsy-bar-fill" style="width:${pct.toFixed(1)}%; background:${e.color}"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderAutopsyHtml(telemetry: CombatTelemetry): string {
  const breach = telemetry.causeOfBreach;
  const breachHiddenClass = breach ? '' : ' hidden';
  const breachText = breach
    ? `Breached by ${PATHOGEN_CONFIGS[breach.pathogenType].name} on Wave ${breach.wave} (${formatInt(breach.fatalDamage)} lethal DMG)`
    : '';

  const dealtEntries = DAMAGE_SOURCES.map((src) => ({
    label: SOURCE_META[src].label,
    value: telemetry.damageDealt[src] ?? 0,
    color: SOURCE_META[src].color,
  }));

  const takenEntries = PATHOGEN_TYPES.map((type) => ({
    label: PATHOGEN_CONFIGS[type].name,
    value: telemetry.damageTakenByPathogen[type] ?? 0,
    color: PATHOGEN_BAR_COLORS[type],
  }));

  return `
    <section class="autopsy-section" aria-label="Run autopsy and combat telemetry">
      <div class="lab-section-label">Run Autopsy &amp; Telemetry</div>
      <div class="autopsy-breach-banner${breachHiddenClass}">
        ${breachText}
      </div>
      <div class="efficiency-grid">
        <div class="stat-box">
          <span class="stat-box-label">DNA/min</span>
          <span class="stat-box-value dna tabular">${formatNumber(telemetry.dnaPerMin, 1)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">ATP/min</span>
          <span class="stat-box-value atp tabular">${formatNumber(telemetry.atpPerMin, 1)}</span>
        </div>
        <div class="stat-box">
          <span class="stat-box-label">Plasmids/hr</span>
          <span class="stat-box-value plasmid tabular">${formatNumber(telemetry.plasmidsPerHour, 1)}</span>
        </div>
      </div>
      <div class="autopsy-group">
        <div class="autopsy-subhead">Damage Dealt by Source</div>
        <div class="autopsy-dealt-list">${renderBarsList(dealtEntries, 'No combat damage recorded yet.')}</div>
      </div>
      <div class="autopsy-group">
        <div class="autopsy-subhead">Damage Taken by Pathogen</div>
        <div class="autopsy-taken-list">${renderBarsList(takenEntries, 'Membrane untouched.')}</div>
      </div>
    </section>
  `;
}
