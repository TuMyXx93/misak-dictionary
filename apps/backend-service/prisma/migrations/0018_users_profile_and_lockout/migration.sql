-- ================================================================
-- 0018_users_profile_and_lockout — Paridad schema.prisma <-> migrations
-- Cierra el desfase histórico de columnas de perfil y bloqueo en `users`
-- para permitir despliegue limpio con `prisma migrate deploy` sobre PostgreSQL 18
-- (Testcontainers y Neon). Idempotente (`IF NOT EXISTS`) para BD locales existentes.
-- ================================================================

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "nombres" TEXT,
  ADD COLUMN IF NOT EXISTS "apellidos" TEXT,
  ADD COLUMN IF NOT EXISTS "tipo_identificacion" TEXT NOT NULL DEFAULT 'CC',
  ADD COLUMN IF NOT EXISTS "numero_identificacion" TEXT,
  ADD COLUMN IF NOT EXISTS "telefono_contacto" TEXT,
  ADD COLUMN IF NOT EXISTS "direccion_residencia" TEXT,
  ADD COLUMN IF NOT EXISTS "barrio" TEXT,
  ADD COLUMN IF NOT EXISTS "departamento" TEXT,
  ADD COLUMN IF NOT EXISTS "ciudad_municipio" TEXT,
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMPTZ(3);

CREATE INDEX IF NOT EXISTS "users_numero_identificacion_idx"
  ON "users"("numero_identificacion");

CREATE INDEX IF NOT EXISTS "users_locked_until_idx"
  ON "users"("locked_until");
