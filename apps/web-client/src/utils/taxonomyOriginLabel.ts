import type { AdminTaxonomyOriginSummary } from '@/hooks/useAdmin';

const NIVEL_LABEL: Record<AdminTaxonomyOriginSummary['nivel'], string> = {
  campo: 'Campo',
  subcampo: 'Subcampo',
  microcampo: 'Microcampo',
};

export function formatTaxonomyOriginLabel(origin: AdminTaxonomyOriginSummary): string {
  const nombre = origin.nombreNamtrik || origin.nombreEspanol;
  const rolLabel = origin.rol === 'portada' ? 'portada' : 'galería';
  return `${NIVEL_LABEL[origin.nivel]}: ${nombre} · ${rolLabel}`;
}
