# ImmunoCore

An original, offline-capable Progressive Web App (PWA) idle tower defense game set inside a **dark-field microscope** (`#07111a`). Defend the central **Immune Core** from converging 360° waves of procedurally drawn, bioluminescent microorganisms using live ATP adaptations, permanent Genome Lab evolution, Adaptive Evolution Drafts, and endgame Mutagens—with **zero external runtime audio or image assets**.

---

## Gameplay & Features

### 360° Petri Arena & Pathogen Roster
Pathogens swim inward from all directions toward the central Immune Core while your rotating antibody emitter auto-targets within its pulsing Detection Perimeter (defaulting to *Closest*, with unlockable *Tough*, *Fast*, and *Boss* priorities via Research).

| Pathogen | Archetype | Key Behavior |
|---|---|---|
| **Bacillus** | Basic | Rod-shaped bacterium propelled by an undulating flagellum |
| **Virus** | Fast | Spiky, darting capsid with twitching filaments |
| **Armored Spore** | Tank | Slow, thick-walled spore with layered plates and pulsing vacuoles |
| **Toxin Amoeba** | Ranged | Undulating blob that halts at mid-range and lobs acid vesicles |
| **Mitotic Coccus** | Splitter | Splits into 2 fast daughters on death unless finished by Crit, T-Cell, Fever burn, or Mitosis purge |
| **Chaperone Biofilm** | Support | Projects a non-stacking 38% damage-reduction aura to nearby microbes |
| **Parasitic Phage** | Debuffer | Latches onto the Detection Perimeter to slow Secretion Rate (up to 45%) and drain Symbiotic Shield |
| **Superbug** | Boss (every 10 waves) | Immune to knockback & instant-kill T-Cells; triggers a telegraphed **Phase II** at 50% HP (`viralShed`, `carapaceHarden`, or Strain V `apexCombo`) and drops **Plasmids (`🧪`)** |

### Dual-Currency Economy & Progression
- **ATP (`⚡`) — Run Currency:** Earned per kill and per wave; spent live during a run on the Adaptation Deck (`x1`, `x5`, `x10`, `MAX`). Resets at run end.
- **DNA (`🧬`) — Permanent Currency:** Earned per kill, wave, boss, and Wave 25 caches; persists between runs in the **Genome Lab** to raise base stat levels, unlock **Trait Cards** (*Knockback*, *Antigen Spikes*, *Phagocytosis*, *Multishot*, *Chain-Bind*, *Orbiting T-Cells*, *Spontaneous Adaptation*), unlock **Core Phenotypes** (*Macrophage*, *Neutrophil*, *NK Cell*), buy **Bio-Research** (including *Accelerated Culture*, *Primed Cytoplasm*, *Cytoskeletal Flux*, *Helix Amplification*, *Adaptive Targeting* Lv. 1–2, *Membrane Reinforcement*, *Adaptive Autopilot*, *Autonomic Reflex*, *Incubator Synthesis*, and *Auto-Re-Inoculate*), and unlock **Immune Responses** (*Fever Pulse*, *Cytokine Storm*, *Adrenaline Surge*).
- **Plasmids (`🧪`) — Endgame Currency:** Earned from Superbug kills, first-time Wave 50 / 100 / 150 milestones, and passive Incubator Synthesis (once Mutagen Bay is unlocked); spent in the **Mutagen Bay**, on **Mutagen Overclocking**, and on **CRISPR Re-Sequencing**.

### Adaptive Evolution Drafts, Mutagens & Endgame
- **Adaptive Evolution Drafts:** Every 15 waves, a non-blocking 1-of-3 perk draft is queued (Pure boosts, Risk/Reward Trade-Offs, and Synergy Mutations such as *Pyrogenic Lysis*, *Cryo-Shatter*, *Chain Vampirism*, *Spike Feedback*, and *T-Cell Frenzy*). Optional auto-pick unlocks via *Adaptive Autopilot* Research.
- **Unlockable Immune Core Phenotypes:** Start as **Macrophage** (balanced generalist), or unlock **Neutrophil** (`220 🧬`, rapid fire + periodic chromatin NET snare zones) and **NK Cell** (`360 🧬`, heavy perforin bolts with +1 pierce & 50% DR/armor bypass), each with distinct procedural art.
- **Strains I–V & Biohazard Pressure:** Higher Strains unlock by reaching Wave 100 on the previous Strain, introducing signature culture environments, shifted pathogen waves, distinct fluid tinting, higher DNA multipliers, and a compact Wave `25 / 50 / 100 / 150` milestone track. Strain V adds optional **Biohazard Pressure** toggles (*Hypoxic Medium*, *Hyper-Mitosis*, *Dense Biofilm*, *Accelerated Surge*) for stacked risk/reward scaling.
- **Mutagen Bay & Overclocking:** Unlocks at Strain 1 Wave 100 (or Strain 2 Wave 50). Features 5 unlockable slots, rarity-weighted synthesis up to Lv. 5 (maxed Mutagens leave the pool), **12 build-defining Mutagens** (*Hyper-Proliferation*, *Cytotoxic Surge*, *Metabolic Overclock*, *Cryo-Viscosity*, *T-Cell Overdrive*, *Lysis Cascade*, *Symbiotic Shield*, *Cellular Mitosis*, *Phage Hijack*, *Phagocytic Overfill*, *Catalytic Pulse*, *Osmotic Adrenaline*), **Mutagen Overclocking** (Lv. 5+ up to `OC+20`), and decoupled **`Farm` / `Push` / `Boss`** preset Select vs. Load controls.
- **CRISPR Re-Sequencing:** Unlocked at Wave 50+ (or Mutagen Bay unlock). Refunds **100%** of DNA spent on Genome Lab base stats for `10 🧪` while keeping Traits, Research, Responses, Mutagens, Phenotypes, and Codex records (disabled during an active run).

### Combat Depth, Telemetry & Mobile QoL
- **Petri Dish Micro-Events:** Tap or T-Cell-slice drifting **Nutrient Blooms** for bonus ATP, DNA, or temporary `+30%` damage Overcharge; watch for telegraphed 60° **Breach Corridors** focusing surges along a directional arc.
- **Target Priority Matrix & Smart Autonomic Reflex:** *Adaptive Targeting* Lv. 2 unlocks a customizable top-3 **Target Priority Matrix** queue (e.g., `Phage → Biofilm → Closest`). *Autonomic Reflex* adds `cheapest` / `roundRobin` strategies and a flat ATP reserve floor.
- **Interactive Immune Responses:** Toggle `FEV` / `CYT` / `ADR` HUD chips between `Auto` and `Boss-Sync`, or tap a held-ready chip to fire manually.
- **Run Autopsy, Culture Log & Share Card:** Pause and Post-Run Summary track exact lethal *Cause of Breach*, `DNA/min`, `ATP/min`, `Plasmids/hr`, damage dealt/taken breakdowns, and a downloadable/shareable 540×960 PNG **Culture Certificate**. The Codex **History** tab stores a 25-run **Culture Log** with Strain filters, a `DNA/min` SVG sparkline, and a side-by-side comparator against your best `DNA/min`.
- **Live Specimen Codex, Immune Memory & Multiplier Inspector:** Animated mini-canvas previews for all 8 pathogens (shared `requestAnimationFrame` loop), **Immune Memory** Species Mastery Ranks I–V (`100 / 1K / 10K / 50K / 250K` kills) granting combat/economy bonuses, and full `Base × Genome × Research × Phenotype × Memory × Mutagen × Perks` stat breakdowns.
- **Offline Incubator & Auto-Re-Inoculate:** Returns after 5+ minutes offline grant capped passive DNA (and Plasmids after 30m+ once Mutagen Bay is unlocked) with clock-skew protection and *Incubator Synthesis* scaling. *Auto-Re-Inoculate* unlocks a cancelable 5-second post-run restart countdown.
- **Accessibility, Ergonomics & Audio:** Optional `DPS/HP` wave ratio pill, 3-second Boss arrival peripheral warning pulse, **High-Contrast Colorblind Mode** (`[data-colorblind="true"]` with Okabe-Ito shapes & markers), dismissible 3-step first-run orientation hints, desktop keyboard shortcuts (`Space`, `1/2/3`, `S`, `D`, `E`, `C`, `Escape`), procedural **Web Audio API** SFX + optional dark-field **Ambient Soundscape** (with lab/combat/boss/dimmed moods and volume slider), **Screen Wake Lock API** toggle, **OLED Microscope Dimmer**, and optional **Vibration API** haptics.
- **Offline Persistence & Updates:** Auto-saves to `localStorage` (`immunocore_save_v1`, Schema v4 with safe v1/v2/v3 migration and `pagehide`/`beforeunload` flushes), JSON copy/paste & `.json` file export/import, and prompt-mode service worker updates (`"Update Ready — Tap to Reload"` banner).

---

## Tech Stack

- **Build & Dev Server:** [Vite](https://vite.dev/) 8 (`^8.4.6`)
- **Language:** [TypeScript](https://www.typescriptlang.org/) 7 (`^7.1.2`, `strict: true`, `ES2022`)
- **Rendering & Styling:** HTML5 2D Canvas (procedural dark-field microscopy visuals & offscreen PNG certificates) + Vanilla CSS (zero framework overhead)
- **Offline PWA:** [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) 2 (`^2.0.0`, Workbox `generateSW`, `registerType: 'prompt'`, `injectRegister: false`)
- **Platform APIs:** Web Audio API, Screen Wake Lock API, Vibration API, Web Share API (download fallback), `localStorage`
- **Testing:** [Vitest](https://vitest.dev/) 5 (`^5.1.2`) + [`happy-dom`](https://github.com/capricorn86/happy-dom) (`^21.0.4`)

---

## Architecture & File Structure

ImmunoCore follows a layered acyclic dependency graph so game rules, math, and persistence stay decoupled from rendering and DOM code:

```text
src/data/*        Pure types, catalogs, and balance math (zero cross-imports outside types.ts)
    ↓
src/storage/*     Save Schema v4 migration, validation, localStorage, JSON export/import
src/engine/*      Zero-GC ObjectPool, stat breakdowns, and clamped-timestep Simulation
    ↓
src/render/*      Procedural 2D Canvas arena, microorganism renderers, PNG share card
src/audio/*       Procedural Web Audio API synth SFX & ambient soundscape engine
src/platform/*    Guarded browser wrappers (Wake Lock, Haptics, PWA updater)
src/ui/*          Vanilla DOM views, modals, onboarding, and overlays (callback-injected)
    ↓
src/main.ts       App orchestration, RAF loop, shortcuts, dimmer throttling, save & visibility hooks
```

### Engineering Highlights
- **Object Pooling:** Projectiles, pathogens, lysis particles, and floating text reuse pre-allocated pools in `src/engine/pool.ts` with swap-and-pop safety and deferred split/cascade/arc queues to prevent GC stutter and mid-step mutation bugs.
- **Clamped Timestep:** Simulation steps clamp `dt <= 0.05s` so high game speeds (`1x`–`6x`) and background frame drops never break collisions or knockback.
- **Prompt-Mode Service Worker:** `vite.config.ts` keeps `registerType: 'prompt'` with zero unconditional `skipWaiting()`/`clientsClaim()`, verified automatically against `dist/sw.js` by `tests/build/sw-precache.test.ts`.

### Directory Tree

```text
immunocore/
├── index.html                        # Root mount point (#app)
├── package.json                      # Scripts & devDependencies
├── package-lock.json
├── tsconfig.json                     # Production TypeScript config (src/)
├── tsconfig.test.json                # Test TypeScript config (src/, tests/, vitest.config.ts)
├── vite.config.ts                    # Vite + VitePWA manifest & Workbox config
├── vitest.config.ts                  # Standalone Vitest config (mocks virtual:pwa-register)
├── public/                           # Static PWA icon assets
│   ├── apple-touch-icon.png
│   ├── favicon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon-maskable-512.png
├── src/
│   ├── main.ts                       # App bootstrap, RAF loop, shortcuts, HUD/Lab/Modal orchestration
│   ├── vite-env.d.ts
│   ├── data/
│   │   ├── types.ts                  # Shared types, entities, telemetry, history, save schema interfaces
│   │   ├── format.ts                 # Tabular number, stat, duration, and percentage formatters
│   │   ├── upgrades.ts               # Stats, Traits, bulk-cost math, CRISPR refund helpers
│   │   ├── research.ts               # Bio-Research & Immune Response definitions
│   │   ├── strains.ts                # Strains I–V, Biohazard Pressures, pathogen & codex metadata
│   │   ├── mutagens.ts               # 12 Mutagens, overclocking, synthesis, presets, milestones
│   │   ├── perks.ts                  # Adaptive Evolution Draft catalog & modifier calculation
│   │   ├── memory.ts                 # Immune Memory species mastery ranks I–V & combat bonuses
│   │   ├── phenotypes.ts             # Unlockable Core Phenotype definitions & stat modifiers
│   │   └── incubator.ts              # Offline Incubator Synthesis yield & clock-skew guards
│   ├── storage/
│   │   └── save.ts                   # Save Schema v4 validation, v1/v2/v3 migration, JSON import/export
│   ├── engine/
│   │   ├── pool.ts                   # Generic zero-GC ObjectPool
│   │   ├── stats.ts                  # Effective stats & Multiplier Inspector breakdowns
│   │   └── simulation.ts             # Simulation loop, micro-events, waves, combat, telemetry, snapshots
│   ├── render/
│   │   ├── canvas.ts                 # Dark-field arena, fluid hue cache, boss warning, micro-events
│   │   ├── microbes.ts               # Phenotypes, colorblind markers, blooms, NET zones, drones, bosses
│   │   └── shareCard.ts              # Offscreen 540x960 PNG Culture Certificate renderer & share helper
│   ├── audio/
│   │   └── sfx.ts                    # Web Audio API synth SFX, Boss Sonar & ambient hydrophone bed
│   ├── platform/
│   │   ├── wakelock.ts               # Guarded Screen Wake Lock API controller
│   │   ├── haptics.ts                # Guarded Vibration API wrapper & frozen patterns
│   │   └── pwa.ts                    # Prompt-mode virtual:pwa-register wrapper
│   ├── ui/
│   │   ├── hud.ts                    # Top HUD, DPS/HP pill, Target Matrix button, boss bar, responses
│   │   ├── deck.ts                   # Adaptation Deck, pin buttons, Autonomic strategy/reserve controls
│   │   ├── lab.ts                    # Genome Lab, Phenotype strip, Strain 5 Pressure chips, Codex/CRISPR
│   │   ├── mutagens.ts               # Mutagen Bay slots, Overclocking, synthesis reveal, preset select/load
│   │   ├── draft.ts                  # Adaptive Evolution 1-of-3 Draft modal & perk chips
│   │   ├── autopsy.ts                # Shared Run Autopsy & telemetry HTML renderer
│   │   ├── dimmer.ts                 # OLED Microscope Dimmer overlay
│   │   ├── codex.ts                  # Specimen Codex (Immune Memory), Multipliers, Culture Log History
│   │   ├── onboarding.ts             # Dismissible 3-step first-run lab orientation hints
│   │   ├── modals.ts                 # Pause, Summary (Share/Auto-Retry), Settings, Incubation, Target Matrix, CRISPR, Toasts
│   │   └── pwaBanner.ts              # "Update Ready — Tap to Reload" banner
│   └── styles/
│       └── main.css                  # Dark-field & high-contrast colorblind 9:16 portrait design system
└── tests/
    ├── mocks/
    │   └── pwaRegister.ts            # Mock for virtual:pwa-register in Vitest
    ├── data/                         # Catalog, perk, strain, milestone, research, CRISPR, v4 tests
    ├── storage/                      # Baseline & v1/v2/v3→v4 save migration tests
    ├── engine/                       # Baseline, amoeba, mitosis, M3, v4 sim & stat breakdown tests
    ├── render/                       # Procedural microbe, canvas, share card & ambient audio tests
    ├── audio/                        # Synth SFX tests
    ├── platform/                     # Wake Lock, Haptics, PWA wrapper tests
    ├── ui/                           # happy-dom UI component & v4 contract tests
    ├── integration/                  # CRISPR, preset, PWA banner, color & timer guardrail tests
    └── build/
        └── sw-precache.test.ts       # dist/sw.js precache deduplication & prompt-mode checks
```

---

## Getting Started

### Prerequisites
- Node.js 20+ (developed with Node 22)
- npm

### Commands

```bash
# Install dependencies
npm install

# Start the Vite dev server
npm run dev

# Type-check source and tests
npm run typecheck
npm run typecheck:test

# Run unit, UI, and integration tests
npm test
npm run test:watch

# Build production bundle (with service worker) and preview locally
npm run build
npm run preview

# Verify generated dist/sw.js precache & prompt-mode contract
npm run test:build

# Run the complete CI pipeline (typecheck + tests + build + SW checks)
npm run test:all
```
