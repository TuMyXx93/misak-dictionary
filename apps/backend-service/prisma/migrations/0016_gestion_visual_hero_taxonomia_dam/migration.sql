-- Migration 0016: Gestión Visual del Hero, Portadas Taxonómicas y DAM Responsivo (Spec 017)

-- 1. Concurrencia optimista en system_settings y semilla inicial HOME_HERO_CONFIG
ALTER TABLE "system_settings"
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

INSERT INTO "system_settings" ("key", "value", "version", "updated_at")
VALUES (
  'HOME_HERO_CONFIG',
  '{"autoRotateEnabled": true, "intervalSeconds": 8, "transitionDurationMs": 700, "transitionStyle": "crossfade", "pauseOnHoverOrFocus": true, "showIndicators": true, "showCreditsChip": false}'::jsonb,
  1,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;

-- 2. Gobernanza, accesibilidad y concurrencia en medios_culturales
ALTER TABLE "medios_culturales"
  ADD COLUMN IF NOT EXISTS "alt_text" TEXT,
  ADD COLUMN IF NOT EXISTS "consentimiento_comunitario" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "consentimiento_verificado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "ultimo_editor_id" BIGINT,
  ADD COLUMN IF NOT EXISTS "ultimo_editor_at" TIMESTAMPTZ(3);

DO $$
BEGIN
  ALTER TABLE "medios_culturales"
    ADD CONSTRAINT "medios_culturales_ultimo_editor_id_fkey"
    FOREIGN KEY ("ultimo_editor_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "medios_culturales"
  DROP CONSTRAINT IF EXISTS "medios_culturales_forma_id_fkey";

DO $$
BEGIN
  ALTER TABLE "medios_culturales"
    ADD CONSTRAINT "medios_culturales_forma_id_fkey"
    FOREIGN KEY ("forma_id") REFERENCES "formas_namtrik"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

UPDATE "medios_culturales"
SET "filename" = REPLACE("filename", '\', '/')
WHERE "filename" LIKE '%\%';

-- 3. Tabla medios_variantes para derivados responsivos WebP
CREATE TABLE IF NOT EXISTS "medios_variantes" (
  "id" BIGSERIAL NOT NULL,
  "medio_id" BIGINT NOT NULL,
  "perfil" VARCHAR(32) NOT NULL,
  "formato" VARCHAR(16) NOT NULL,
  "object_key" TEXT NOT NULL,
  "mime_type" VARCHAR(64) NOT NULL,
  "ancho_px" INTEGER NOT NULL,
  "alto_px" INTEGER NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "hash_sha256" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "medios_variantes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "medios_variantes_medio_id_perfil_formato_key"
  ON "medios_variantes"("medio_id", "perfil", "formato");

CREATE INDEX IF NOT EXISTS "medios_variantes_medio_id_idx"
  ON "medios_variantes"("medio_id");

DO $$
BEGIN
  ALTER TABLE "medios_variantes"
    ADD CONSTRAINT "medios_variantes_medio_id_fkey"
    FOREIGN KEY ("medio_id") REFERENCES "medios_culturales"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 4. Tabla hero_slides para el carrusel administrable del Home
CREATE TABLE IF NOT EXISTS "hero_slides" (
  "id" BIGSERIAL NOT NULL,
  "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
  "medio_id" BIGINT NOT NULL,
  "orden" INTEGER NOT NULL DEFAULT 0,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "titulo_corto_namtrik" VARCHAR(120),
  "titulo_corto_espanol" VARCHAR(120),
  "alt_text_override" VARCHAR(300),
  "scrim_intensity" VARCHAR(16) NOT NULL DEFAULT 'medio',
  "focal_x" INTEGER NOT NULL DEFAULT 50,
  "focal_y" INTEGER NOT NULL DEFAULT 50,
  "mobile_focal_x" INTEGER NOT NULL DEFAULT 50,
  "mobile_focal_y" INTEGER NOT NULL DEFAULT 50,
  "vigente_desde" TIMESTAMPTZ(3),
  "vigente_hasta" TIMESTAMPTZ(3),
  "estado" VARCHAR(16) NOT NULL DEFAULT 'borrador',
  "version" INTEGER NOT NULL DEFAULT 1,
  "creado_por_id" BIGINT,
  "ultimo_editor_id" BIGINT,
  "ultimo_editor_at" TIMESTAMPTZ(3),
  "ratificado_por_id" BIGINT,
  "ratificado_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(3),

  CONSTRAINT "hero_slides_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hero_slides_scrim_intensity_check" CHECK ("scrim_intensity" IN ('suave', 'medio', 'alto')),
  CONSTRAINT "hero_slides_estado_check" CHECK ("estado" IN ('borrador', 'ratificado')),
  CONSTRAINT "hero_slides_focal_check" CHECK (
    "focal_x" BETWEEN 0 AND 100
    AND "focal_y" BETWEEN 0 AND 100
    AND "mobile_focal_x" BETWEEN 0 AND 100
    AND "mobile_focal_y" BETWEEN 0 AND 100
  ),
  CONSTRAINT "hero_slides_vigencia_check" CHECK (
    "vigente_hasta" IS NULL OR "vigente_desde" IS NULL OR "vigente_hasta" > "vigente_desde"
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS "hero_slides_uuid_key"
  ON "hero_slides"("uuid");

CREATE INDEX IF NOT EXISTS "hero_slides_estado_activo_orden_idx"
  ON "hero_slides"("estado", "activo", "orden");

CREATE INDEX IF NOT EXISTS "hero_slides_medio_id_idx"
  ON "hero_slides"("medio_id");

DO $$
BEGIN
  ALTER TABLE "hero_slides"
    ADD CONSTRAINT "hero_slides_medio_id_fkey"
    FOREIGN KEY ("medio_id") REFERENCES "medios_culturales"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "hero_slides"
    ADD CONSTRAINT "hero_slides_creado_por_id_fkey"
    FOREIGN KEY ("creado_por_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "hero_slides"
    ADD CONSTRAINT "hero_slides_ultimo_editor_id_fkey"
    FOREIGN KEY ("ultimo_editor_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "hero_slides"
    ADD CONSTRAINT "hero_slides_ratificado_por_id_fkey"
    FOREIGN KEY ("ratificado_por_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 5. Tabla taxonomia_medios (portadas únicas y galerías por nodo taxonómico)
CREATE TABLE IF NOT EXISTS "taxonomia_medios" (
  "id" BIGSERIAL NOT NULL,
  "uuid" UUID NOT NULL DEFAULT gen_random_uuid(),
  "medio_id" BIGINT NOT NULL,
  "campo_semantico_id" BIGINT,
  "subcampo_semantico_id" BIGINT,
  "microcampo_id" BIGINT,
  "rol" VARCHAR(16) NOT NULL DEFAULT 'galeria',
  "orden" INTEGER NOT NULL DEFAULT 0,
  "focal_x" INTEGER NOT NULL DEFAULT 50,
  "focal_y" INTEGER NOT NULL DEFAULT 50,
  "caption" VARCHAR(240),
  "version" INTEGER NOT NULL DEFAULT 1,
  "creado_por_id" BIGINT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(3),

  CONSTRAINT "taxonomia_medios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "taxonomia_medios_single_node_check" CHECK (num_nonnulls("campo_semantico_id", "subcampo_semantico_id", "microcampo_id") = 1),
  CONSTRAINT "taxonomia_medios_rol_check" CHECK ("rol" IN ('portada', 'galeria')),
  CONSTRAINT "taxonomia_medios_focal_check" CHECK ("focal_x" BETWEEN 0 AND 100 AND "focal_y" BETWEEN 0 AND 100)
);

ALTER TABLE "taxonomia_medios"
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS "taxonomia_medios_uuid_key"
  ON "taxonomia_medios"("uuid");

CREATE INDEX IF NOT EXISTS "taxonomia_medios_campo_semantico_id_rol_orden_idx"
  ON "taxonomia_medios"("campo_semantico_id", "rol", "orden");

CREATE INDEX IF NOT EXISTS "taxonomia_medios_subcampo_semantico_id_rol_orden_idx"
  ON "taxonomia_medios"("subcampo_semantico_id", "rol", "orden");

CREATE INDEX IF NOT EXISTS "taxonomia_medios_microcampo_id_rol_orden_idx"
  ON "taxonomia_medios"("microcampo_id", "rol", "orden");

CREATE INDEX IF NOT EXISTS "taxonomia_medios_medio_id_idx"
  ON "taxonomia_medios"("medio_id");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_campo_portada"
  ON "taxonomia_medios"("campo_semantico_id")
  WHERE "rol" = 'portada' AND "deleted_at" IS NULL AND "campo_semantico_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_subcampo_portada"
  ON "taxonomia_medios"("subcampo_semantico_id")
  WHERE "rol" = 'portada' AND "deleted_at" IS NULL AND "subcampo_semantico_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_microcampo_portada"
  ON "taxonomia_medios"("microcampo_id")
  WHERE "rol" = 'portada' AND "deleted_at" IS NULL AND "microcampo_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_medio_campo"
  ON "taxonomia_medios"("medio_id", "campo_semantico_id")
  WHERE "deleted_at" IS NULL AND "campo_semantico_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_medio_subcampo"
  ON "taxonomia_medios"("medio_id", "subcampo_semantico_id")
  WHERE "deleted_at" IS NULL AND "subcampo_semantico_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_taxonomia_medios_medio_microcampo"
  ON "taxonomia_medios"("medio_id", "microcampo_id")
  WHERE "deleted_at" IS NULL AND "microcampo_id" IS NOT NULL;

DO $$
BEGIN
  ALTER TABLE "taxonomia_medios"
    ADD CONSTRAINT "taxonomia_medios_medio_id_fkey"
    FOREIGN KEY ("medio_id") REFERENCES "medios_culturales"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "taxonomia_medios"
    ADD CONSTRAINT "taxonomia_medios_campo_semantico_id_fkey"
    FOREIGN KEY ("campo_semantico_id") REFERENCES "campos_semanticos"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "taxonomia_medios"
    ADD CONSTRAINT "taxonomia_medios_subcampo_semantico_id_fkey"
    FOREIGN KEY ("subcampo_semantico_id") REFERENCES "subcampos_semanticos"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "taxonomia_medios"
    ADD CONSTRAINT "taxonomia_medios_microcampo_id_fkey"
    FOREIGN KEY ("microcampo_id") REFERENCES "microcampos"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "taxonomia_medios"
    ADD CONSTRAINT "taxonomia_medios_creado_por_id_fkey"
    FOREIGN KEY ("creado_por_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 6. Backfill idempotente de vínculos taxonómicos legacy (priorizando el nodo más específico)
INSERT INTO "taxonomia_medios" (
  "medio_id",
  "campo_semantico_id",
  "subcampo_semantico_id",
  "microcampo_id",
  "rol",
  "orden",
  "creado_por_id"
)
SELECT
  m."id",
  CASE
    WHEN m."microcampo_id" IS NULL AND m."subcampo_semantico_id" IS NULL THEN m."campo_semantico_id"
    ELSE NULL
  END,
  CASE
    WHEN m."microcampo_id" IS NULL THEN m."subcampo_semantico_id"
    ELSE NULL
  END,
  m."microcampo_id",
  'galeria',
  0,
  m."subido_por_id"
FROM "medios_culturales" m
WHERE m."deleted_at" IS NULL
  AND (m."microcampo_id" IS NOT NULL OR m."subcampo_semantico_id" IS NOT NULL OR m."campo_semantico_id" IS NOT NULL)
ON CONFLICT DO NOTHING;
