import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_SRC_DIR = resolve(TEST_DIR, '..');

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Invariantes CORS/credenciales para streaming de medios R2 (R-007)', () => {
  const sourceFiles = collectSourceFiles(WEB_SRC_DIR);

  it('no existen fetch(..., { credentials: "include" }) dirigidos a rutas /stream', () => {
    const violations: string[] = [];
    const fetchWithCredentialsRegex =
      /fetch\s*\([^;{}]*\/stream[^;{}]*\{[^}]*credentials\s*:\s*['"]include['"]/gs;
    const streamAndCredentialsLineRegex = /\/stream.*credentials\s*:\s*['"]include['"]/g;

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      if (fetchWithCredentialsRegex.test(content) || streamAndCredentialsLineRegex.test(content)) {
        violations.push(filePath);
      }
    }

    expect(violations).toEqual([]);
  });

  it('no existe crossOrigin="use-credentials" asociado a rutas /stream en etiquetas multimedia', () => {
    const violations: string[] = [];
    const jsxCrossOriginStreamRegex =
      /<(img|audio|video|source)[^>]*(?:src=\{?[^}>]*stream[^}>]*crossOrigin\s*=\s*['"]use-credentials['"]|crossOrigin\s*=\s*['"]use-credentials['"][^>]*src=\{?[^}>]*stream)/gs;

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      if (jsxCrossOriginStreamRegex.test(content)) {
        violations.push(filePath);
      }
    }

    expect(violations).toEqual([]);
  });

  it('RevisionPage usa buildAdminMediaStreamUrl con { download: true } sin concatenar query manualmente', () => {
    const revisionPagePath = resolve(WEB_SRC_DIR, 'pages/admin/RevisionPage.tsx');
    const content = readFileSync(revisionPagePath, 'utf8');

    expect(content).toContain('buildAdminMediaStreamUrl(item.id, { download: true })');
    expect(content).not.toMatch(/streamUrl\}\?download=1/);
  });
});
