import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BASE_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://i.ytimg.com https://*.r2.cloudflarestorage.com; media-src 'self' blob: https://*.r2.cloudflarestorage.com; frame-src 'self' https://www.youtube-nocookie.com; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self';";

const NOINDEX_ROBOTS_TXT = [
  '# Entorno staging/evaluación no indexable (Spec 018 R-011)',
  'User-agent: *',
  'Disallow: /',
  '',
].join('\n');

/**
 * Resuelve la política de indexación desde `VITE_ROBOTS_POLICY` (`allow` | `noindex`).
 * @param {string | undefined} rawValue
 * @returns {'allow' | 'noindex'}
 */
export function resolveRobotsPolicy(rawValue = process.env.VITE_ROBOTS_POLICY) {
  const normalized = rawValue?.trim().toLowerCase();
  if (!normalized || normalized === 'allow') {
    return 'allow';
  }
  if (normalized === 'noindex') {
    return 'noindex';
  }
  throw new Error(
    `Valor inválido para VITE_ROBOTS_POLICY: "${rawValue}". Use "allow" o "noindex".`,
  );
}

/**
 * Genera el contenido de `dist/_headers` con sintaxis oficial de Cloudflare Pages,
 * paridad de seguridad/caché respecto a `nginx.conf` y `X-Robots-Tag` condicional.
 * @param {'allow' | 'noindex'} policy
 * @returns {string}
 */
export function buildHeadersContent(policy) {
  const globalHeaders = [
    `  Content-Security-Policy: ${BASE_CSP}`,
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: SAMEORIGIN',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
  ];

  if (policy === 'noindex') {
    globalHeaders.push('  X-Robots-Tag: noindex, nofollow, noarchive');
  }

  return [
    '/*',
    ...globalHeaders,
    '',
    '/sw.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '',
    '/registerSW.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '',
    '/manifest.webmanifest',
    '  Cache-Control: no-cache',
    '',
    '/brand/*',
    '  Cache-Control: public, max-age=2592000',
    '',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
}

/**
 * Resuelve el contenido de `dist/robots.txt` sin mutar `public/robots.txt`.
 * @param {'allow' | 'noindex'} policy
 * @param {string} productionRobotsContent
 * @returns {string}
 */
export function buildRobotsContent(policy, productionRobotsContent) {
  return policy === 'noindex' ? NOINDEX_ROBOTS_TXT : productionRobotsContent;
}

/**
 * Emite `dist/_headers` y `dist/robots.txt` tras el build de Vite.
 * @param {{ distDir?: string; publicDir?: string; policy?: 'allow' | 'noindex' }} [options]
 * @returns {{ policy: 'allow' | 'noindex'; headersPath: string; robotsPath: string }}
 */
export function generateEdgeFiles(options = {}) {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const webRoot = resolve(scriptDir, '..');
  const distDir = options.distDir ?? resolve(webRoot, 'dist');
  const publicDir = options.publicDir ?? resolve(webRoot, 'public');
  const policy = options.policy ?? resolveRobotsPolicy();

  const productionRobotsPath = resolve(publicDir, 'robots.txt');
  const productionRobotsContent = readFileSync(productionRobotsPath, 'utf8');

  mkdirSync(distDir, { recursive: true });

  const headersPath = resolve(distDir, '_headers');
  const robotsPath = resolve(distDir, 'robots.txt');

  writeFileSync(headersPath, buildHeadersContent(policy), 'utf8');
  writeFileSync(robotsPath, buildRobotsContent(policy, productionRobotsContent), 'utf8');

  return { policy, headersPath, robotsPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = generateEdgeFiles();
  console.log(`[edge-files] Generados _headers y robots.txt (policy=${result.policy})`);
}
