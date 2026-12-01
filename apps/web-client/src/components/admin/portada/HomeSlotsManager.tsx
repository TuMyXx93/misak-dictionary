/**
 * HomeSlotsManager — Spec 017 (T-022)
 * Administración de los 7 slots curatoriales de la portada pública (`home_slots`):
 * etiqueta, posición ordinal y campo semántico asignado, con control OCC 409.
 */

import { useEffect, useState } from 'react';
import { ConflictoVersionDialog } from '@/components/admin/ConflictoVersionDialog';
import {
  AdminBadge,
  AdminButton,
  AdminFieldLabel,
  AdminInput,
  AdminSelect,
  AdminSurface,
} from '@/components/admin/ui';
import {
  type AdminHomeSlotItem,
  extractVersionConflict,
  useAdminHomeSlots,
  useUpdateAdminHomeSlot,
  type VersionConflictDetails,
} from '@/hooks/useAdmin';

export interface HomeSlotsManagerProps {
  canManageSettings: boolean;
}

interface SlotDraft {
  etiqueta: string;
  posicion: number;
  campoSemanticoId: string;
}

export function HomeSlotsManager({ canManageSettings }: HomeSlotsManagerProps) {
  const { data, isLoading, refetch } = useAdminHomeSlots(true);
  const updateSlot = useUpdateAdminHomeSlot();

  const [drafts, setDrafts] = useState<Record<string, SlotDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [conflictState, setConflictState] = useState<{
    slot: AdminHomeSlotItem;
    draft: SlotDraft;
    conflict: VersionConflictDetails;
  } | null>(null);

  useEffect(() => {
    if (!data?.slots) return;
    const initial: Record<string, SlotDraft> = {};
    for (const slot of data.slots) {
      initial[slot.id] = {
        etiqueta: slot.etiqueta,
        posicion: slot.posicion,
        campoSemanticoId: slot.campoSemanticoId ?? '',
      };
    }
    setDrafts(initial);
  }, [data]);

  const slots = data?.slots ?? [];
  const campos = data?.campos ?? [];

  const handleSaveRow = async (
    slot: AdminHomeSlotItem,
    draft: SlotDraft,
    versionToUse = slot.version,
  ) => {
    setFeedback(null);
    setSavingId(slot.id);
    try {
      await updateSlot.mutateAsync({
        id: slot.id,
        etiqueta: draft.etiqueta.trim(),
        posicion: draft.posicion,
        campoSemanticoId: draft.campoSemanticoId ? draft.campoSemanticoId : null,
        version: versionToUse,
      });
      setConflictState(null);
      setFeedback({
        type: 'success',
        message: `Slot "${draft.etiqueta.trim()}" actualizado correctamente.`,
      });
    } catch (err) {
      const detected = extractVersionConflict(err);
      if (detected) {
        setConflictState({ slot, draft, conflict: detected });
        return;
      }
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No fue posible actualizar el slot.',
      });
    } finally {
      setSavingId(null);
    }
  };

  if (isLoading && !data) {
    return (
      <AdminSurface className="p-6">
        <p className="text-sm text-[var(--admin-text-muted)]">Cargando slots de portada...</p>
      </AdminSurface>
    );
  }

  return (
    <AdminSurface className="p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[var(--admin-text)]">
          Los 7 Campos Curatoriales de Portada
        </h2>
        <p className="text-xs text-[var(--admin-text-muted)]">
          Configura la etiqueta visible, orden y vínculo semántico de cada nodo del mapa en el Hero.
        </p>
      </div>

      {!canManageSettings && (
        <div
          role="note"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
        >
          Modo solo lectura: requieres el permiso <code className="font-mono">settings:manage</code>{' '}
          para editar los slots de portada.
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

      <div className="space-y-3">
        {slots.map((slot) => {
          const draft = drafts[slot.id] ?? {
            etiqueta: slot.etiqueta,
            posicion: slot.posicion,
            campoSemanticoId: slot.campoSemanticoId ?? '',
          };
          const isDirty =
            draft.etiqueta.trim() !== slot.etiqueta ||
            draft.posicion !== slot.posicion ||
            (draft.campoSemanticoId || '') !== (slot.campoSemanticoId ?? '');

          return (
            <div
              key={slot.id}
              className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-muted)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--admin-text)]">
                    {slot.clave}
                  </span>
                  <AdminBadge tone="neutral">v{slot.version}</AdminBadge>
                </div>
                {slot.campo && (
                  <span className="text-xs text-[var(--admin-text-muted)]">
                    Vinculado: <span lang="gum">{slot.campo.namtrikTermino}</span> (
                    {slot.campo.espanolTermino})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <AdminFieldLabel htmlFor={`slot-etiqueta-${slot.id}`}>
                    Etiqueta del slot
                  </AdminFieldLabel>
                  <AdminInput
                    id={`slot-etiqueta-${slot.id}`}
                    disabled={!canManageSettings}
                    value={draft.etiqueta}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [slot.id]: { ...draft, etiqueta: e.target.value },
                      }))
                    }
                  />
                </div>

                <div className="md:col-span-2">
                  <AdminFieldLabel htmlFor={`slot-posicion-${slot.id}`}>Posición</AdminFieldLabel>
                  <AdminInput
                    id={`slot-posicion-${slot.id}`}
                    type="number"
                    min={0}
                    disabled={!canManageSettings}
                    value={draft.posicion}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [slot.id]: {
                          ...draft,
                          posicion: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                  />
                </div>

                <div className="md:col-span-4">
                  <AdminFieldLabel htmlFor={`slot-campo-${slot.id}`}>
                    Campo semántico asignado
                  </AdminFieldLabel>
                  <AdminSelect
                    id={`slot-campo-${slot.id}`}
                    disabled={!canManageSettings}
                    value={draft.campoSemanticoId}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [slot.id]: { ...draft, campoSemanticoId: e.target.value },
                      }))
                    }
                  >
                    <option value="">Sin campo asignado</option>
                    {campos.map((campo) => (
                      <option key={campo.id} value={campo.id}>
                        {campo.namtrikTermino} — {campo.espanolTermino}
                      </option>
                    ))}
                  </AdminSelect>
                </div>

                <div className="md:col-span-2 flex justify-end">
                  <AdminButton
                    variant="primary"
                    size="lg"
                    disabled={
                      !canManageSettings ||
                      !isDirty ||
                      draft.etiqueta.trim().length === 0 ||
                      savingId === slot.id
                    }
                    onClick={() => void handleSaveRow(slot, draft)}
                  >
                    {savingId === slot.id ? 'Guardando...' : 'Guardar'}
                  </AdminButton>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConflictoVersionDialog
        isOpen={Boolean(conflictState)}
        entityLabel="este slot de portada"
        serverVersion={conflictState?.conflict.serverVersion}
        serverData={conflictState?.conflict.serverData}
        onCancel={() => setConflictState(null)}
        onReloadServer={async () => {
          await refetch();
          setConflictState(null);
        }}
        onOverwrite={() => {
          if (!conflictState) return;
          void handleSaveRow(
            conflictState.slot,
            conflictState.draft,
            conflictState.conflict.serverVersion,
          );
        }}
      />
    </AdminSurface>
  );
}
