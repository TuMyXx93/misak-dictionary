/**
 * HeroConfigForm — Spec 017 (T-022)
 * Formulario de configuración global `HOME_HERO_CONFIG` con control de versión
 * optimista (OCC HTTP 409) y guarda por permiso `settings:manage`.
 */

import { type FormEvent, useEffect, useState } from 'react';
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
            Comportamiento y Transiciones del Carrusel
          </h2>
          <p className="text-xs text-[var(--admin-text-muted)]">
            Versión actual v{version} · Solo aplica cuando hay 2 o más diapositivas ratificadas y
            vigentes.
          </p>
        </div>
      </div>

      {!canManageSettings && (
        <div
          role="note"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
        >
          Modo solo lectura: requieres el permiso <code className="font-mono">settings:manage</code>{' '}
          para modificar esta configuración.
        </div>
      )}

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
              disabled={!canManageSettings}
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
              disabled={!canManageSettings}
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
              disabled={!canManageSettings}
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
              <option value="crossfade">Crossfade suave</option>
              <option value="subtle-zoom">Zoom sutil + crossfade</option>
              <option value="none">Sin transición animada</option>
            </AdminSelect>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {(
            [
              {
                key: 'autoRotateEnabled',
                label: 'Activar rotación automática de diapositivas',
              },
              {
                key: 'pauseOnHoverOrFocus',
                label: 'Pausar rotación al enfocar o situar cursor encima',
              },
              {
                key: 'showIndicators',
                label: 'Mostrar indicadores de posición cuando hay múltiples slides',
              },
              {
                key: 'showCreditsChip',
                label: 'Mostrar chip discreto de crédito/autoría cuando exista',
              },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-center gap-3 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--admin-text)] min-h-12 cursor-pointer"
            >
              <input
                type="checkbox"
                disabled={!canManageSettings}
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
            disabled={!canManageSettings || updateConfig.isPending}
          >
            {updateConfig.isPending ? 'Guardando...' : 'Guardar configuración'}
          </AdminButton>
        </div>
      </form>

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
