export interface TaxonomyOriginNodeRaw {
  id: bigint | number | string;
  namtrikTermino?: string | null;
  espanolTermino: string;
}

export interface TaxonomyMediaOriginRaw {
  rol: string;
  campoSemantico?: TaxonomyOriginNodeRaw | null;
  subcampoSemantico?: TaxonomyOriginNodeRaw | null;
  microcampo?: TaxonomyOriginNodeRaw | null;
}

export interface TaxonomyOriginSummary {
  nivel: 'campo' | 'subcampo' | 'microcampo';
  nodoId: string;
  nombreNamtrik: string | null;
  nombreEspanol: string;
  rol: 'portada' | 'galeria';
}

/**
 * Normaliza los vínculos activos de `taxonomia_medios` en un resumen serializable
 * indicando nivel taxonómico, nombre del nodo y rol (`portada` | `galeria`).
 */
export function extractTaxonomyOrigins(
  links?: ReadonlyArray<TaxonomyMediaOriginRaw> | null,
): TaxonomyOriginSummary[] {
  if (!Array.isArray(links) || links.length === 0) {
    return [];
  }

  const origins: TaxonomyOriginSummary[] = [];
  for (const link of links) {
    const rol: 'portada' | 'galeria' = link.rol === 'portada' ? 'portada' : 'galeria';
    if (link.microcampo) {
      origins.push({
        nivel: 'microcampo',
        nodoId: link.microcampo.id.toString(),
        nombreNamtrik: link.microcampo.namtrikTermino ?? null,
        nombreEspanol: link.microcampo.espanolTermino,
        rol,
      });
    } else if (link.subcampoSemantico) {
      origins.push({
        nivel: 'subcampo',
        nodoId: link.subcampoSemantico.id.toString(),
        nombreNamtrik: link.subcampoSemantico.namtrikTermino ?? null,
        nombreEspanol: link.subcampoSemantico.espanolTermino,
        rol,
      });
    } else if (link.campoSemantico) {
      origins.push({
        nivel: 'campo',
        nodoId: link.campoSemantico.id.toString(),
        nombreNamtrik: link.campoSemantico.namtrikTermino ?? null,
        nombreEspanol: link.campoSemantico.espanolTermino,
        rol,
      });
    }
  }

  return origins;
}
