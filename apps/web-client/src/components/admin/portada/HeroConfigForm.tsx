/**
 * HeroConfigForm — Spec 017 (T-022)
 * Formulario de configuración global `HOME_HERO_CONFIG` con control de versión
 * optimista (OCC HTTP 409) y guarda por permiso `settings:manage`.
 */

import { type FormEvent, useEffect, useState } from 'react';
import { AdminAccessNotice } from '@/components/admin/AdminAccessNotice';
import { ConflictoVersionDialog } from '@/components/admin/ConflictoVersionDialog';
import {
  AdminButton,
  AdminFieldLabel,
  AdminInput,
  AdminSelect,
  AdminSurface,
} from '@/components/admin/ui';
import {
  extractVersionConflict,
  useAdminHomeHeroConfig,
  useUpdateAdminHomeHeroConfig,
  type VersionConflictDetails,
} from '@/hooks/useAdmin';
import type { HeroTransitionStyle, HomeHeroConfig } from '@/types/semanticField';

export interface HeroConfigFormProps {
  canManageSettings: boolean;
}

const DEFAULT_CONFIG: HomeHeroConfig = {
  autoRotateEnabled: true,
  intervalSeconds: 8,
  transitionDurationMs: 700,
  transitionStyle: 'crossfade',
  pauseOnHoverOrFocus: true,
  showIndicators: true,
  showCreditsChip: false,
};

export function HeroConfigForm({ canManageSettings }: HeroConfigFormProps) {
  const { data, isLoading, refetch } = useAdminHomeHeroConfig(canManageSettings);
  const updateConfig = useUpdateAdminHomeHeroConfig();

  const [draft, setDraft] = useState<HomeHeroConfig>(DEFAULT_CONFIG);
  const [version, setVersion] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [conflict, setConflict] = useState<VersionConflictDetails | null>(null);

  useEffect(() => {
    if (!data) return;
    setDraft(data.config);
    setVersion(data.version);
  }, [data]);

  const submitWithVersion = async (targetVersion: number) => {
    setFeedback(null);
    try {
      const updated = await updateConfig.mutateAsync({
        ...draft,
        version: targetVersion,
      });
      setDraft(updated.config);
      setVersion(updated.version);
      setConflict(null);
      setFeedback({
        type: 'success',
        message: 'Configuración del carrusel Hero actualizada correctamente.',
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setConflict(detected);
        return;
      }
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No fue posible guardar la configuración del carrusel Hero.',
      });
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManageSettings) return;
    await submitWithVersion(version);
  };

  if (isLoading && !data) {
    return (
      <AdminSurface className="p-6">
        <p className="text-sm text-[var(--admin-text-muted)]">
          Cargando configuración del carrusel Hero...
        </p>
      </AdminSurface>
    );
  }

  return (
    <AdminSurface className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--admin-text)]">
            Presentación y ritmo de transición
          </h2>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Solo aplica cuando hay 2 o más imágenes ratificadas y vigentes.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-300 bg-red-50 text-red-700'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {!canManageSettings ? (
        <div className="space-y-4">
          <AdminAccessNotice>
            Vista de solo lectura. La configuración de presentación y ritmo es administrada por el
            perfil de Administrador.
          </AdminAccessNotice>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] p-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--admin-text-muted)]">
                Intervalo entre imágenes
              </dt>
              <dd className="mt-1 font-medium text-[var(--admin-text)]">
                {draft.intervalSeconds} segundos
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--admin-text-muted)]">
                Duración de transición
              </dt>
              <dd className="mt-1 font-medium text-[var(--admin-text)]">
                {draft.transitionDurationMs} ms
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-[var(--admin-text-muted)]">
                Estilo de transición
              </dt>
              <dd className="mt-1 font-medium text-[var(--admin-text)]">
                {draft.transitionStyle === 'subtle-zoom'
                  ? 'Acercamiento suave con fundido'
                  : draft.transitionStyle === 'none'
                    ? 'Sin transición animada'
                    : 'Transición suave (fundido)'}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <AdminFieldLabel htmlFor="hero-cfg-interval">
                Intervalo de rotación (5–30 s)
              </AdminFieldLabel>
              <AdminInput
                id="hero-cfg-interval"
                type="number"
                min={5}
                max={30}
                value={draft.intervalSeconds}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    intervalSeconds: Math.max(5, Math.min(30, Number(e.target.value) || 5)),
                  }))
                }
              />
            </div>

            <div>
              <AdminFieldLabel htmlFor="hero-cfg-duration">
                Duración de transición (250–1200 ms)
              </AdminFieldLabel>
              <AdminInput
                id="hero-cfg-duration"
                type="number"
                min={250}
                max={1200}
                step={50}
                value={draft.transitionDurationMs}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    transitionDurationMs: Math.max(
                      250,
                      Math.min(1200, Number(e.target.value) || 250),
                    ),
                  }))
                }
              />
            </div>

            <div>
              <AdminFieldLabel htmlFor="hero-cfg-style">Estilo de transición</AdminFieldLabel>
              <AdminSelect
                id="hero-cfg-style"
                value={draft.transitionStyle}
                onChange={(e) => {
                  const value = e.target.value as HeroTransitionStyle;
                  const nextStyle: HeroTransitionStyle =
                    value === 'subtle-zoom' || value === 'none' ? value : 'crossfade';
                  setDraft((prev) => ({
                    ...prev,
                    transitionStyle: nextStyle,
                  }));
                }}
              >
                <option value="crossfade">Transición suave (fundido)</option>
                <option value="subtle-zoom">Acercamiento suave con fundido</option>
                <option value="none">Sin transición animada</option>
              </AdminSelect>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {(
              [
                {
                  key: 'autoRotateEnabled',
                  label: 'Activar rotación automática de imágenes',
                },
                {
                  key: 'pauseOnHoverOrFocus',
                  label: 'Pausar rotación al enfocar o situar cursor encima',
                },
                {
                  key: 'showIndicators',
                  label: 'Mostrar indicadores de posición cuando hay múltiples imágenes',
                },
                {
                  key: 'showCreditsChip',
                  label: 'Mostrar etiqueta discreta de autoría y créditos cuando exista',
                },
              ] as const
            ).map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-center gap-3 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--admin-text)] min-h-12 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={draft[toggle.key]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [toggle.key]: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-[var(--admin-border)] accent-[var(--admin-accent)]"
                />
                <span>{toggle.label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end">
            <AdminButton
              type="submit"
              variant="primary"
              size="lg"
              disabled={updateConfig.isPending}
            >
              {updateConfig.isPending ? 'Guardando...' : 'Guardar configuración'}
            </AdminButton>
          </div>
        </form>
      )}

      <ConflictoVersionDialog
        isOpen={Boolean(conflict)}
        entityLabel="la configuración del Hero"
        serverVersion={conflict?.serverVersion}
        serverData={conflict?.serverData}
        onCancel={() => setConflict(null)}
        onReloadServer={async () => {
          const refreshed = await refetch();
          if (refreshed.data) {
            setDraft(refreshed.data.config);
            setVersion(refreshed.data.version);
          }
          setConflict(null);
        }}
        onOverwrite={() => {
          if (!conflict) return;
          void submitWithVersion(conflict.serverVersion);
        }}
      />
    </AdminSurface>
  );
}
