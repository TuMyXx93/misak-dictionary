-- Spec 017 (T-038, R-023): Garantizar unicidad de medio_id activo en hero_slides sin duplicar imágenes en el Hero.

-- 1. Saneamiento defensivo: si existieran duplicados activos heredados para el mismo medio_id, conservar el de menor orden/id.
WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "medio_id" ORDER BY "orden" ASC, "id" ASC) AS rn
  FROM "hero_slides"
  WHERE "deleted_at" IS NULL
)
UPDATE "hero_slides" AS h
SET "deleted_at" = CURRENT_TIMESTAMP,
    "version" = h."version" + 1
FROM ranked AS r
WHERE h."id" = r."id"
  AND r.rn > 1;

-- 2. Índice único parcial por medio_id mientras el slide no esté en papelera lógica.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_hero_slides_medio_active"
  ON "hero_slides"("medio_id")
  WHERE "deleted_at" IS NULL;
