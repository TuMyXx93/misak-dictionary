/**
 * Equivalencias Bilingües Tests (Spec 012 / ADR-0008)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  coincideSentidoLema,
  DEFAULT_EQUIVALENCIAS_TX_MAX_WAIT_MS,
  DEFAULT_EQUIVALENCIAS_TX_TIMEOUT_MS,
  extractEquivalenciasFromSentido,
  extractGlosaCabeza,
  getDefaultYamlPath,
  loadCuratedYamlManifest,
  syncEquivalenciasBilingues,
} from './equivalenciasBilingues.js';

describe('equivalenciasBilingues', () => {
  describe('extractGlosaCabeza', () => {
    it('extrae el lema primario antes de aclaraciones taxonómicas o puntuación', () => {
      expect(extractGlosaCabeza('Vaca (mamífero doméstico)')).toBe('Vaca');
      expect(extractGlosaCabeza('maíz, choclo; planta')).toBe('maíz');
      expect(extractGlosaCabeza('casa: lugar donde se habita')).toBe('casa');
      expect(extractGlosaCabeza(null)).toBe('');
      expect(extractGlosaCabeza('   ')).toBe('');
    });
  });

  describe('extractEquivalenciasFromSentido', () => {
    it('extrae núcleo nominal de glosas descriptivas como "Representación de la estrella"', () => {
      const sentido = {
        id: BigInt(745),
        codigo: 'C1.S3.E013',
        espanolGlosa: 'Representación de la estrella',
        formas: [{ lema: 'Kɵnchapik', orden: 1 }],
      };

      const equivalencias = extractEquivalenciasFromSentido(sentido);

      expect(equivalencias).toHaveLength(2);
      expect(
        equivalencias.some(
          (e) =>
            e.terminoEs === 'Representación de la estrella' && e.tipoRelacion === 'glosa_directa',
        ),
      ).toBe(true);
      expect(
        equivalencias.some(
          (e) => e.terminoEs === 'estrella' && e.tipoRelacion === 'nucleo_nominal',
        ),
      ).toBe(true);
    });

    it('extrae núcleo nominal de glosas con "Nuestro/a"', () => {
      const sentido = {
        id: BigInt(1034),
        codigo: 'C2.S4.E019',
        espanolGlosa: 'Nuestro mundo',
        formas: [{ lema: 'Kɵrɵishik', orden: 1 }],
      };

      const equivalencias = extractEquivalenciasFromSentido(sentido);

      expect(
        equivalencias.some((e) => e.terminoEs === 'mundo' && e.tipoRelacion === 'nucleo_nominal'),
      ).toBe(true);
    });

    it('asocia la raíz morfológica "maíz" a sentidos con lema Namtrik pura*', () => {
      const sentido = {
        id: BigInt(101),
        codigo: 'C3.S1.E005',
        espanolGlosa: 'Maíz amarillo tostado',
        formas: [{ lema: 'Puratɵ', orden: 1 }],
      };

      const equivalencias = extractEquivalenciasFromSentido(sentido);

      expect(
        equivalencias.some((e) => e.terminoEs === 'maíz' && e.tipoRelacion === 'raiz_morfologica'),
      ).toBe(true);
    });

    it('extrae sub-acepciones separadas por coma o punto y coma ignorando stopwords', () => {
      const sentido = {
        id: BigInt(202),
        codigo: 'C4.S2.E010',
        espanolGlosa: 'colibrí, picaflor; pájaro mosca',
        formas: [{ lema: 'Pichillim', orden: 1 }],
      };

      const equivalencias = extractEquivalenciasFromSentido(sentido);

      expect(
        equivalencias.some((e) => e.terminoEs === 'colibrí' && e.tipoRelacion === 'glosa_directa'),
      ).toBe(true);
      expect(
        equivalencias.some((e) => e.terminoEs === 'picaflor' && e.tipoRelacion === 'sub_acepcion'),
      ).toBe(true);
      expect(
        equivalencias.some(
          (e) => e.terminoEs === 'pájaro mosca' && e.tipoRelacion === 'sub_acepcion',
        ),
      ).toBe(true);
    });

    it('limpia marcado inline (**negrita**, _cursiva_) en extractGlosaCabeza y extractEquivalenciasFromSentido (Spec 022)', () => {
      expect(extractGlosaCabeza('_Colibrí_, _picaflor_ (**ave**)')).toBe('Colibrí');

      const equivalencias = extractEquivalenciasFromSentido({
        id: BigInt(303),
        codigo: 'C4.S2.E011',
        espanolGlosa: '_Colibrí_, **picaflor**',
        formas: [{ lema: 'Pichillim', orden: 1 }],
      });

      expect(equivalencias.some((e) => e.terminoEs === 'Colibrí')).toBe(true);
      expect(equivalencias.some((e) => e.terminoEs === 'picaflor')).toBe(true);
      expect(
        equivalencias.some((e) => e.terminoEs.includes('_') || e.terminoEs.includes('*')),
      ).toBe(false);
    });
  });

  describe('loadCuratedYamlManifest', () => {
    it('carga el manifiesto saneado sin colisión C6.S5.E028 y con códigos reales C1.S3.M2.E004 y C2.S2.E013 (Spec 019 R-009)', () => {
      const yamlPath = getDefaultYamlPath();
      const manifest = loadCuratedYamlManifest(yamlPath);

      expect(manifest.version).toBe('1.0.0');
      expect(manifest.equivalencias.length).toBeGreaterThan(0);
      expect(
        manifest.equivalencias.some(
          (e) => e.codigo === 'C1.S3.M2.E004' && e.terminoEs === 'estrella',
        ),
      ).toBe(true);
      expect(
        manifest.equivalencias.some((e) => e.codigo === 'C2.S2.E013' && e.terminoEs === 'flor'),
      ).toBe(true);
      expect(manifest.equivalencias.some((e) => e.codigo === 'C6.S5.E028')).toBe(false);
    });
  });

  describe('syncEquivalenciasBilingues — validación sentidoLema y batching transaccional (Spec 019 R-009)', () => {
    it('rechaza entradas curadas cuyo sentidoLema no coincide con el destino (evita colisión Piurmera vs Ú) y agrupa upserts por lotes', async () => {
      expect(coincideSentidoLema('Ú', [{ lema: 'Ú' }])).toBe(true);
      expect(coincideSentidoLema('Ú', [{ lema: 'Piurmera' }])).toBe(false);

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'misak-eq-'));
      const tmpYaml = path.join(tmpDir, 'equivalencias.yaml');
      fs.writeFileSync(
        tmpYaml,
        [
          'version: "1.0.0"',
          'equivalencias:',
          '  - codigo: "C6.S5.E028"',
          '    sentidoLema: "Ú"',
          '    terminoEs: "flor"',
          '    tipoRelacion: "glosa_directa"',
          '  - codigo: "C2.S2.E013"',
          '    sentidoLema: "Ú"',
          '    terminoEs: "pétalo"',
          '    tipoRelacion: "sinonimo_es"',
        ].join('\n'),
        'utf8',
      );

      try {
        const upsertMock = vi.fn().mockResolvedValue({});
        const txClient = {
          equivalenciaBilingue: {
            upsert: upsertMock,
          },
        };
        const txMock = vi.fn(
          async (cb: (client: typeof txClient) => Promise<unknown>, _opts?: unknown) =>
            cb(txClient),
        );
        const prismaMock = {
          sentidoLexico: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: 1n,
                codigo: 'C6.S5.E028',
                espanolGlosa: 'Cascadas, chorreras.',
                formas: [{ lema: 'Piurmera', orden: 1 }],
              },
              {
                id: 2n,
                codigo: 'C2.S2.E013',
                espanolGlosa: 'Flor',
                formas: [{ lema: 'Ú', orden: 1 }],
              },
            ]),
          },
          equivalenciaBilingue: {
            count: vi.fn().mockResolvedValue(4),
          },
          $transaction: txMock,
        } as unknown as PrismaClient;

        // batchSize=2 para verificar partición en múltiples lotes transaccionales con timeout WAN
        const res = await syncEquivalenciasBilingues(prismaMock, tmpYaml, 2);

        expect(res.curadasRechazadas).toHaveLength(1);
        expect(res.curadasRechazadas[0]).toMatchObject({
          codigo: 'C6.S5.E028',
          sentidoLema: 'Ú',
          lemasDestino: ['Piurmera'],
        });
        expect(res.lotesProcesados).toBe(2); // 4 equivalencias válidas en lotes de 2
        expect(txMock).toHaveBeenCalledTimes(2);
        expect(txMock).toHaveBeenCalledWith(expect.any(Function), {
          timeout: DEFAULT_EQUIVALENCIAS_TX_TIMEOUT_MS,
          maxWait: DEFAULT_EQUIVALENCIAS_TX_MAX_WAIT_MS,
        });
        expect(
          upsertMock.mock.calls.some(
            (call) =>
              (call[0] as { create: { sentidoId: bigint; terminoEs: string } }).create.sentidoId ===
                1n &&
              (call[0] as { create: { sentidoId: bigint; terminoEs: string } }).create.terminoEs ===
                'flor',
          ),
        ).toBe(false);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });
});
