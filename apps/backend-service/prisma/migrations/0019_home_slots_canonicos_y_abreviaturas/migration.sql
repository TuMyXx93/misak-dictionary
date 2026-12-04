-- Migration 0019 (Spec 019 R-003, R-010):
-- 1. Retira los slots vacíos sobrantes (sro-wammera, namui-nu-isuik) de home_slots.
-- 2. Renombra claves legadas de home_slots hacia slugs canónicos 1:1 (tra-tul, kau-ushamera)
--    usando desplazamiento temporal de posicion (+100) y claves temporales (__tmp_slot_*)
--    dentro de la misma transacción para evitar colisiones UNIQUE y resistir reordenamientos
--    previos desde /admin/portada. Totalmente desacoplada de la existencia de C5/C6
--    (compatible con BD vacías de test:integration, Dev y Neon).
-- 3. Retira el constraint redundante legado campos_estado_check (mantiene campos_semanticos_estado_check).
-- 4. Incorpora de forma idempotente las 5 abreviaturas verificadas del corpus (Spec 019 D3).

-- 1) Retirar slots sin corpus sobrantes
DELETE FROM "home_slots"
WHERE "clave" IN ('sro-wammera', 'namui-nu-isuik');

-- 2) Desplazamiento temporal de posiciones (+100) y renombres sin colisión UNIQUE
UPDATE "home_slots"
SET "posicion" = "posicion" + 100;

UPDATE "home_slots"
SET "clave" = '__tmp_slot_c3__'
WHERE "clave" = 'kaumpu-ushamera'
  AND NOT EXISTS (SELECT 1 FROM "home_slots" WHERE "clave" = 'tra-tul');

UPDATE "home_slots"
SET "clave" = '__tmp_slot_c4__'
WHERE "clave" = 'tusrmera'
  AND NOT EXISTS (SELECT 1 FROM "home_slots" WHERE "clave" = 'kau-ushamera');

UPDATE "home_slots"
SET "etiqueta" = 'Ya',
    "posicion" = 1,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = 'ya';

UPDATE "home_slots"
SET "etiqueta" = 'Ya tul',
    "posicion" = 2,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = 'ya-tul';

UPDATE "home_slots"
SET "clave" = 'tra-tul',
    "etiqueta" = 'Tra tul',
    "posicion" = 3,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = '__tmp_slot_c3__';

UPDATE "home_slots"
SET "clave" = 'kau-ushamera',
    "etiqueta" = 'Kau ushamera',
    "posicion" = 4,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = '__tmp_slot_c4__';

UPDATE "home_slots"
SET "posicion" = 5,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = 'tusrmera';

UPDATE "home_slots"
SET "etiqueta" = 'Namui nu pirɵ',
    "posicion" = 6,
    "version" = "version" + 1,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "clave" = 'namui-nu-piro';

-- Limpieza defensiva de claves temporales/legadas residuales si ya existían destinos
DELETE FROM "home_slots"
WHERE "clave" IN ('__tmp_slot_c3__', '__tmp_slot_c4__', 'kaumpu-ushamera');

-- Restaurar cualquier slot adicional personalizado (N > 6) que haya quedado desplazado por +100
UPDATE "home_slots"
SET "posicion" = "posicion" - 100
WHERE "posicion" > 100;

-- 3) Retirar constraint legado redundante en campos_semanticos (0013 mantiene campos_semanticos_estado_check)
ALTER TABLE "campos_semanticos"
  DROP CONSTRAINT IF EXISTS "campos_estado_check";

-- 4) Alta idempotente de las 5 abreviaturas verificadas del corpus (sincronizadas con abreviaturas.yaml y seed.ts)
INSERT INTO "abreviaturas_gramaticales" (
  "codigo",
  "etiqueta_completa",
  "descripcion",
  "dimension",
  "orden",
  "activo",
  "updated_at"
)
VALUES
  ('loc. adv.', 'Locución adverbial', NULL, 'categoria', 42, true, CURRENT_TIMESTAMP),
  ('entom.', 'Entomología', NULL, 'categoria', 43, true, CURRENT_TIMESTAMP),
  ('polit.', 'Política', NULL, 'categoria', 44, true, CURRENT_TIMESTAMP),
  ('gén.', 'Género', NULL, 'categoria', 45, true, CURRENT_TIMESTAMP),
  ('s.c.', 'Sustantivo compuesto', NULL, 'categoria', 46, true, CURRENT_TIMESTAMP)
ON CONFLICT ("codigo") DO NOTHING;
