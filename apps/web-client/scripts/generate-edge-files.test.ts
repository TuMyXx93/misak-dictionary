import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildHeadersContent,
  buildRobotsContent,
  generateEdgeFiles,
  resolveRobotsPolicy,
} from './generate-edge-files.mjs';

const PRODUCTION_ROBOTS = [
  'User-agent: *',
  'Disallow: /admin',
  'Disallow: /auth/',
  'Allow: /',
  '',
].join('\n');

describe('generate-edge-files (Spec 018 T-017 / R-011)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it('resolveRobotsPolicy usa allow por defecto y rechaza valores inválidos', () => {
    expect(resolveRobotsPolicy(undefined)).toBe('allow');
    expect(resolveRobotsPolicy('')).toBe('allow');
    expect(resolveRobotsPolicy('ALLOW')).toBe('allow');
    expect(resolveRobotsPolicy(' noindex ')).toBe('noindex');
    expect(() => resolveRobotsPolicy('deny-all')).toThrow(/VITE_ROBOTS_POLICY/i);
  });

  it('buildHeadersContent genera sintaxis oficial Cloudflare Pages con CSP R2, reglas PWA y X-Robots-Tag condicional', () => {
    const allowHeaders = buildHeadersContent('allow');
    expect(allowHeaders).toContain('/*\n  Content-Security-Policy:');
    expect(allowHeaders).toContain('https://*.r2.cloudflarestorage.com');
    expect(allowHeaders).toContain('/sw.js\n  Cache-Control: no-cache, no-store, must-revalidate');
    expect(allowHeaders).toContain(
      '/assets/*\n  Cache-Control: public, max-age=31536000, immutable',
    );
    expect(allowHeaders).not.toContain('X-Robots-Tag');

    const noindexHeaders = buildHeadersContent('noindex');
    expect(noindexHeaders).toContain('  X-Robots-Tag: noindex, nofollow, noarchive');
  });

  it('generateEdgeFiles emite dist/_headers y dist/robots.txt sin alterar public/robots.txt', () => {
    const workDir = mkdtempSync(join(tmpdir(), 'misak-edge-files-'));
    tempDirs.push(workDir);
    const publicDir = join(workDir, 'public');
    const distDir = join(workDir, 'dist');
    mkdirSync(publicDir, { recursive: true });
    writeFileSync(join(publicDir, 'robots.txt'), PRODUCTION_ROBOTS, 'utf8');

    const noindexResult = generateEdgeFiles({
      distDir,
      publicDir,
      policy: 'noindex',
    });
    expect(noindexResult.policy).toBe('noindex');
    expect(readFileSync(noindexResult.headersPath, 'utf8')).toContain(
      'X-Robots-Tag: noindex, nofollow, noarchive',
    );
    expect(readFileSync(noindexResult.robotsPath, 'utf8')).toContain('Disallow: /');
    expect(readFileSync(join(publicDir, 'robots.txt'), 'utf8')).toBe(PRODUCTION_ROBOTS);

    const allowResult = generateEdgeFiles({
      distDir,
      publicDir,
      policy: 'allow',
    });
    expect(allowResult.policy).toBe('allow');
    expect(readFileSync(allowResult.headersPath, 'utf8')).not.toContain('X-Robots-Tag');
    expect(readFileSync(allowResult.robotsPath, 'utf8')).toBe(PRODUCTION_ROBOTS);
    expect(buildRobotsContent('allow', PRODUCTION_ROBOTS)).toBe(PRODUCTION_ROBOTS);
  });
});
