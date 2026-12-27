import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

export interface PrecacheEntry {
  url: string;
  revision: string | null;
}

const DIST_DIR = path.resolve(fileURLToPath(new URL('../../dist', import.meta.url)));
const SW_PATH = path.join(DIST_DIR, 'sw.js');

const MANDATORY_OFFLINE_ASSETS = [
  'index.html',
  'manifest.webmanifest',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
] as const;

export function extractPrecacheManifest(swSource: string): PrecacheEntry[] {
  const callMatches = [...swSource.matchAll(/\bprecacheAndRoute\s*\(\s*\[/g)];
  if (callMatches.length !== 1) {
    throw new Error(
      `Expected exactly 1 precacheAndRoute([...]) call in dist/sw.js, found ${callMatches.length}`,
    );
  }
  const match = callMatches[0];
  const start = (match.index ?? 0) + match[0].length - 1;

  // String-aware bracket balancer to isolate ONLY the first argument array
  let depth = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let end = -1;
  for (let i = start; i < swSource.length; i++) {
    const ch = swSource[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) {
    throw new Error('Unterminated precacheAndRoute([...]) array in dist/sw.js');
  }

  const rawArray = swSource.slice(start, end + 1);

  // Convert JS array literal (unquoted keys / single quotes) to strict JSON without eval
  let json = '';
  let i = 0;
  while (i < rawArray.length) {
    const ch = rawArray[i];
    if (ch === '"' || ch === "'") {
      const q = ch;
      let str = '"';
      i++;
      while (i < rawArray.length && rawArray[i] !== q) {
        if (rawArray[i] === '\\') {
          const next = rawArray[i + 1] ?? '';
          if (next === "'") {
            str += "'";
          } else {
            str += `\\${next}`;
          }
          i += 2;
          continue;
        }
        str += rawArray[i] === '"' ? '\\"' : rawArray[i];
        i++;
      }
      str += '"';
      i++;
      json += str;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i;
      while (j < rawArray.length && /[A-Za-z0-9_$]/.test(rawArray[j])) j++;
      const ident = rawArray.slice(i, j);
      let k = j;
      while (k < rawArray.length && /\s/.test(rawArray[k])) k++;
      json += rawArray[k] === ':' ? `"${ident}"` : ident;
      i = j;
      continue;
    }
    if (ch === ',') {
      let k = i + 1;
      while (k < rawArray.length && /\s/.test(rawArray[k])) k++;
      if (rawArray[k] === ']' || rawArray[k] === '}') {
        i++;
        continue;
      }
    }
    json += ch;
    i++;
  }

  const parsed: unknown = JSON.parse(json);
  if (!Array.isArray(parsed)) {
    throw new Error('Parsed precache manifest is not an array');
  }

  return parsed.map((entry: unknown): PrecacheEntry => {
    if (typeof entry === 'string') {
      return { url: entry, revision: null };
    }
    if (
      entry !== null &&
      typeof entry === 'object' &&
      'url' in entry &&
      typeof (entry as { url: unknown }).url === 'string'
    ) {
      const rev = (entry as { revision?: unknown }).revision;
      if (rev !== undefined && rev !== null && typeof rev !== 'string') {
        throw new Error(`Invalid revision in precache entry: ${JSON.stringify(entry)}`);
      }
      return { url: (entry as { url: string }).url, revision: rev ?? null };
    }
    throw new Error(`Unexpected precache entry: ${JSON.stringify(entry)}`);
  });
}

export function isContainedDistFile(url: string, distDir: string = DIST_DIR): boolean {
  if (!url || path.isAbsolute(url)) {
    return false;
  }
  const resolvedDistDir = path.resolve(distDir);
  const distPrefix = `${resolvedDistDir}${path.sep}`;
  const resolved = path.resolve(resolvedDistDir, url);
  if (!resolved.startsWith(distPrefix)) {
    return false;
  }
  return fs.existsSync(resolved) && fs.statSync(resolved).isFile();
}

describe('dist/sw.js PWA precache manifest', () => {
  it('exists on disk and contains a non-empty precache manifest', () => {
    expect(fs.existsSync(SW_PATH)).toBe(true);
    const swSource = fs.readFileSync(SW_PATH, 'utf8');
    const entries = extractPrecacheManifest(swSource);
    expect(entries.length).toBeGreaterThan(0);
  });

  it('contains zero duplicate precache URLs', () => {
    const swSource = fs.readFileSync(SW_PATH, 'utf8');
    const entries = extractPrecacheManifest(swSource);
    const urls = entries.map((e) => e.url);
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const url of urls) {
      if (seen.has(url)) {
        duplicates.push(url);
      } else {
        seen.add(url);
      }
    }
    expect(duplicates).toEqual([]);
    expect(urls.length).toBe(seen.size);
  });

  it('precaches all mandatory static offline assets plus bundled JS and CSS', () => {
    const swSource = fs.readFileSync(SW_PATH, 'utf8');
    const entries = extractPrecacheManifest(swSource);
    const urls = entries.map((e) => e.url);
    const urlSet = new Set(urls);

    for (const asset of MANDATORY_OFFLINE_ASSETS) {
      expect(urlSet.has(asset)).toBe(true);
    }

    expect(urls.some((u) => /^assets\/.+\.js$/.test(u))).toBe(true);
    expect(urls.some((u) => /^assets\/.+\.css$/.test(u))).toBe(true);
  });

  it('references only files that exist on disk under dist/', () => {
    const swSource = fs.readFileSync(SW_PATH, 'utf8');
    const entries = extractPrecacheManifest(swSource);
    const invalid = entries
      .map((e) => e.url)
      .filter((url) => !isContainedDistFile(url, DIST_DIR));
    expect(invalid).toEqual([]);
  });

  it('uses prompt-mode SKIP_WAITING message listener with no unconditional skipWaiting or clientsClaim', () => {
    const swSource = fs.readFileSync(SW_PATH, 'utf8');
    expect(swSource).toMatch(/SKIP_WAITING/);
    expect(swSource).toMatch(/addEventListener\(\s*["']message["']/);
    expect(swSource).not.toMatch(/clientsClaim\s*\(/);
    // Ensure skipWaiting() only appears inside the message listener, never standalone at top level
    const skipMatches = [...swSource.matchAll(/self\.skipWaiting\s*\(/g)];
    expect(skipMatches.length).toBeGreaterThanOrEqual(1);
    for (const m of skipMatches) {
      const before = swSource.slice(Math.max(0, (m.index ?? 0) - 160), m.index ?? 0);
      expect(before).toMatch(/SKIP_WAITING/);
    }
  });
});

describe('extractPrecacheManifest & dist containment guards', () => {
  it('preserves ,] and ,} inside string literals while stripping real trailing commas', () => {
    expect(
      extractPrecacheManifest('e.precacheAndRoute([{url:"assets/a,]b,}c.js",revision:null,}])'),
    ).toEqual([{ url: 'assets/a,]b,}c.js', revision: null }]);

    expect(
      extractPrecacheManifest(
        "e.precacheAndRoute([{url:'assets/x ,] y ,} z.css',revision:'abc',}, ])",
      ),
    ).toEqual([{ url: 'assets/x ,] y ,} z.css', revision: 'abc' }]);
  });

  it('rejects parent traversal, absolute paths, directories, and missing files under dist/', () => {
    expect(isContainedDistFile('index.html', DIST_DIR)).toBe(true);
    expect(isContainedDistFile('../package.json', DIST_DIR)).toBe(false);
    expect(isContainedDistFile('/etc/hosts', DIST_DIR)).toBe(false);
    expect(isContainedDistFile(path.join(DIST_DIR, 'index.html'), DIST_DIR)).toBe(false);
    expect(isContainedDistFile('.', DIST_DIR)).toBe(false);
    expect(isContainedDistFile('assets', DIST_DIR)).toBe(false);
    expect(isContainedDistFile('missing-file.js', DIST_DIR)).toBe(false);
  });
});
