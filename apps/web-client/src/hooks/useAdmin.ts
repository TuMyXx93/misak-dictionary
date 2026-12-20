/**
 * useAdmin
 * Spec 006 (R-006..R-019, R-025..R-027) — Hooks de React Query para todas las
 * operaciones administrativas y de gobierno con invalidación de caché reactiva.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ABREVIATURAS_OFICIALES,
  refreshDynamicAbreviaturasCatalog,
  setDynamicAbreviaturasCatalog,
} from '@/constants/abreviaturas';
import { AdminApiError, adminHttp } from '@/services/adminHttp';
import { useAuthStore } from '@/stores/authStore';
import type { HeroScrimIntensity, HomeHeroConfig } from '@/types/semanticField';

export interface AdminSentidosParams {
  nodo?: string;
  estado?: 'borrador' | 'ratificado';
  tipo?: 'estandar' | 'dialogico' | string;
  categoriaGramatical?: string;
  conNombreCientifico?: string;
  q?: string;
  search?: string;
  cursor?: string;
  limit?: number;
}

export interface AdminAbreviaturaItem {
  id: string;
  codigo: string;
  etiquetaCompleta: string;
  orden: number;
  activo: boolean;
  usosCount?: number;
  canDelete?: boolean;
}

export interface AdminSentidoItem {
  id: string;
  codigo: string;
  version: number;
  tipo: 'estandar' | 'dialogico' | string;
  estado: 'borrador' | 'ratificado';
  espanolGlosa?: string;
  espanolExplicacion?: string | null;
  namtrikContexto?: string | null;
  nombreCientifico?: string | null;
  observacionEditorial?: string | null;
  mediosCount?: number;
  respuestaNamtrik?: string | null;
  respuestaNamtrikContexto?: string | null;
  respuestaEspanolGlosa?: string | null;
  respuestaEspanolExplicacion?: string | null;
  createdAt?: string;
  updatedAt: string;
  // Campos de conveniencia para la UI del panel
  lema?: string;
  glosa?: string;
  categoriaGramatical?: string | null;
  nodo?: {
    codigo: string;
    titulo: string;
  } | null;
  formas?: Array<{
    id?: string;
    orden?: number;
    lema: string;
    acepcionHomonima?: number | null;
    categoriaGramatical?: string | null;
    variante?: string | null;
    esNeologismo?: boolean;
    rasgosGramaticales?: string[];
    etiquetaOriginal?: string | null;
  }>;
  dialogo?: {
    respuestaNamtrik: string | null;
    respuestaNamtrikContexto: string | null;
    respuestaEspanolGlosa: string | null;
    respuestaEspanolExplicacion: string | null;
  } | null;
  ubicacion?: {
    nivel: 'campo' | 'subcampo' | 'microcampo';
    id: string;
    codigo: string;
    etiqueta: string;
  } | null;
}

export interface AdminSentidosResponse {
  items: AdminSentidoItem[];
  nextCursor?: string | null;
  total?: number;
}

export interface ProgresoNodo {
  codigo: string;
  titulo?: string;
  termino?: string;
  padreCodigo?: string | null;
  tipo?: 'campo' | 'subcampo' | 'microcampo' | string;
  nivel?: 'campo' | 'subcampo' | 'microcampo';
  namtrik?: string;
  espanol?: string;
  total: number;
  ratificados: number;
  borradores: number;
  porcentaje: number;
}

export interface ProgresoRatificacionResponse {
  global: {
    total: number;
    ratificados: number;
    borradores: number;
    porcentaje: number;
  };
  nodos: ProgresoNodo[];
}

export interface PapeleraItem {
  id: string;
  codigo: string;
  tipo?: string;
  nivel?: 'campo' | 'subcampo' | 'microcampo' | 'sentido' | 'medio';
  lema?: string;
  glosa?: string;
  etiqueta?: string;
  namtrik?: string | null;
  espanol?: string;
  deletedAt: string;
  eliminadoAt?: string;
  deletedBy?: string;
  diasEliminado?: number;
  puedePurgar?: boolean;
}

export interface AdminUserItem {
  id: string;
  username: string;
  email: string;
  fullName?: string;
  nombres?: string | null;
  apellidos?: string | null;
  tipoIdentificacion?: string | null;
  numeroIdentificacion?: string | null;
  telefonoContacto?: string | null;
  direccionResidencia?: string | null;
  barrio?: string | null;
  departamento?: string | null;
  ciudadMunicipio?: string | null;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
  updatedAt?: string;
  roles: string[];
  permissions?: string[];
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity?: string;
  entityType?: string;
  entityId: string | null;
  actorUserId?: string | null;
  actorUsername?: string | null;
  userId?: string | null;
  oldData?: unknown;
  newData?: unknown;
  details?: Record<string, unknown>;
  createdAt: string;
}

// ========== 1. Sentidos & CRUD ==========

export function useAdminSentidos(
  params: AdminSentidosParams = {},
  options?: { enabled?: boolean },
) {
  const queryParams = new URLSearchParams();
  if (params.nodo) queryParams.set('nodo', params.nodo);
  if (params.estado) queryParams.set('estado', params.estado);
  if (params.tipo) queryParams.set('tipo', params.tipo);
  if (params.categoriaGramatical)
    queryParams.set('categoriaGramatical', params.categoriaGramatical);
  if (params.conNombreCientifico)
    queryParams.set('conNombreCientifico', params.conNombreCientifico);
  const searchVal = params.search ?? params.q;
  if (searchVal) queryParams.set('q', searchVal);
  if (params.cursor) queryParams.set('cursor', params.cursor);
  if (params.limit) queryParams.set('limit', String(params.limit));

  const qs = queryParams.toString();
  const path = `/api/admin/dictionary/sentidos${qs ? `?${qs}` : ''}`;

  return useQuery({
    queryKey: ['admin', 'sentidos', params],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      const res = await adminHttp<AdminSentidosResponse>(path);
      // Mapear lema y glosa si vienen en formas o espanolGlosa
      const items = res.items.map((it) => ({
        ...it,
        lema: it.lema ?? it.formas?.[0]?.lema ?? '',
        glosa: it.glosa ?? it.espanolGlosa ?? '',
        categoriaGramatical: it.categoriaGramatical ?? it.formas?.[0]?.categoriaGramatical ?? null,
      }));
      return { ...res, items };
    },
  });
}

export function useAdminSentido(id?: string) {
  return useQuery({
    queryKey: ['admin', 'sentidos', id],
    queryFn: async () => {
      const it = await adminHttp<AdminSentidoItem>(`/api/admin/dictionary/sentidos/${id}`);
      return {
        ...it,
        lema: it.lema ?? it.formas?.[0]?.lema ?? '',
        glosa: it.glosa ?? it.espanolGlosa ?? '',
        categoriaGramatical: it.categoriaGramatical ?? it.formas?.[0]?.categoriaGramatical ?? null,
        nodo:
          it.nodo ??
          (it.ubicacion ? { codigo: it.ubicacion.codigo, titulo: it.ubicacion.etiqueta } : null),
      };
    },
    enabled: Boolean(id),
  });
}

export function useCreateSentido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) => {
      const record = body as Record<string, unknown>;
      let payload = record;
      if ('lema' in record && !('formas' in record)) {
        payload = {
          codigo: record.codigo,
          ubicacion: record.ubicacion ?? {
            nivel: 'microcampo',
            id: record.nodoCodigo ?? 'default',
          },
          tipo: record.tipo === 'dialogico' ? 'dialogico' : 'estandar',
          formas: [
            {
              lema: record.lema,
              categoriaGramatical: record.categoriaGramatical ?? 's.',
            },
          ],
          espanolGlosa: record.glosa ?? record.espanolGlosa,
          nombreCientifico: record.nombreCientifico,
          namtrikContexto: record.namtrikContexto,
          espanolExplicacion: record.espanolExplicacion,
          observacionEditorial: record.observacionEditorial,
        };
      }
      return adminHttp<AdminSentidoItem>('/api/admin/dictionary/sentidos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateSentido(defaultId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      version,
      ...body
    }: {
      id?: string;
      version: number;
      [key: string]: unknown;
    }) => {
      const targetId = id ?? defaultId;
      let payload: Record<string, unknown> = { version, ...body };
      if ('lema' in body && !('formas' in body)) {
        payload = {
          version,
          tipo: body.tipo === 'dialogico' ? 'dialogico' : 'estandar',
          formas: [
            {
              lema: body.lema,
              categoriaGramatical: body.categoriaGramatical ?? null,
            },
          ],
          espanolGlosa: body.glosa ?? body.espanolGlosa,
          nombreCientifico: body.nombreCientifico,
          namtrikContexto: body.namtrikContexto,
          espanolExplicacion: body.espanolExplicacion,
          observacionEditorial: body.observacionEditorial,
        };
      }
      return adminHttp<AdminSentidoItem>(`/api/admin/dictionary/sentidos/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (_, variables) => {
      const targetId = variables.id ?? defaultId;
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      if (targetId) queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos', targetId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteSentido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: string | { id: string }) => {
      const id = typeof param === 'string' ? param : param.id;
      return adminHttp<void>(`/api/admin/dictionary/sentidos/${id}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

// ========== 1b. Catálogo de Abreviaturas Gramaticales (Spec 012 / R-012, R-017) ==========

const DEFAULT_ADMIN_ABREVIATURAS: AdminAbreviaturaItem[] = ABREVIATURAS_OFICIALES.map(
  (item, idx) => ({
    id: item.id ?? String(idx + 1),
    codigo: item.codigo,
    etiquetaCompleta: item.etiquetaCompleta,
    orden: item.orden ?? idx + 1,
    activo: true,
    usosCount: 0,
    canDelete: true,
  }),
);

export function useAdminAbreviaturas(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['admin', 'abreviaturas'],
    enabled: options?.enabled ?? true,
    placeholderData: DEFAULT_ADMIN_ABREVIATURAS,
    queryFn: async () => {
      const res = await adminHttp<AdminAbreviaturaItem[] | { data: AdminAbreviaturaItem[] }>(
        '/api/admin/dictionary/abreviaturas',
      );
      const list = Array.isArray(res) ? res : (res?.data ?? []);
      if (list.length > 0) {
        setDynamicAbreviaturasCatalog(list);
        return list;
      }
      return DEFAULT_ADMIN_ABREVIATURAS;
    },
  });
}

export function useCreateAbreviatura() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<AdminAbreviaturaItem>) =>
      adminHttp<AdminAbreviaturaItem>('/api/admin/dictionary/abreviaturas', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'abreviaturas'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
      void refreshDynamicAbreviaturasCatalog();
    },
  });
}

export function useUpdateAbreviatura() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Partial<AdminAbreviaturaItem>) =>
      adminHttp<AdminAbreviaturaItem>(`/api/admin/dictionary/abreviaturas/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'abreviaturas'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
      void refreshDynamicAbreviaturasCatalog();
    },
  });
}

export function useDeleteAbreviatura() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      adminHttp<{ message: string }>(`/api/admin/dictionary/abreviaturas/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'abreviaturas'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
      void refreshDynamicAbreviaturasCatalog();
    },
  });
}

// ========== 1c. Gestión de Taxonomía y Jerarquías (Spec 012 / R-012, R-014) ==========

export interface AdminTaxonomyPortada {
  vinculoId: string;
  medioId: string;
  uuid: string;
  altText: string;
  estado: string;
  focalX: number;
  focalY: number;
  thumbUrl: string;
}

export interface AdminTaxonomyNode {
  id: string;
  codigo: string;
  slug: string;
  namtrikTermino: string;
  espanolTermino: string;
  namtrikDescripcion?: string | null;
  espanolDescripcion?: string | null;
  imagen?: string | null;
  namtrikAudio?: string | null;
  espanolAudio?: string | null;
  posicion: number;
  nivel: 'campo' | 'subcampo' | 'microcampo' | 'subnivel';
  estado?: 'borrador' | 'ratificado' | string;
  version?: number;
  portada?: AdminTaxonomyPortada | null;
  totalTerminos: number;
  totalHijos: number;
  hijos?: AdminTaxonomyNode[];
}

export function useAdminTaxonomiaArbol() {
  return useQuery({
    queryKey: ['admin', 'taxonomia', 'arbol'],
    queryFn: async () => {
      const res = await adminHttp<AdminTaxonomyNode[] | { data: AdminTaxonomyNode[] }>(
        '/api/admin/dictionary/taxonomia/arbol',
      );
      return Array.isArray(res) ? res : (res?.data ?? []);
    },
  });
}

export function useCreateCampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) =>
      adminHttp('/api/admin/dictionary/taxonomia/campos', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateCampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      adminHttp(`/api/admin/dictionary/taxonomia/campos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteCampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      adminHttp<{ success: boolean; message: string }>(
        `/api/admin/dictionary/taxonomia/campos/${id}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useCreateSubcampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) =>
      adminHttp('/api/admin/dictionary/taxonomia/subcampos', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateSubcampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      adminHttp(`/api/admin/dictionary/taxonomia/subcampos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteSubcampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      adminHttp<{ success: boolean; message: string }>(
        `/api/admin/dictionary/taxonomia/subcampos/${id}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useCreateMicrocampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) =>
      adminHttp('/api/admin/dictionary/taxonomia/microcampos', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateMicrocampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      adminHttp(`/api/admin/dictionary/taxonomia/microcampos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useRatificarNodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      nivel,
      id,
      version,
    }: {
      nivel: 'campo' | 'subcampo' | 'microcampo' | 'subnivel';
      id: string;
      version: number;
    }) => {
      const apiNivel = nivel === 'subnivel' ? 'microcampo' : nivel;
      return adminHttp<{ success: boolean; data: unknown }>(
        `/api/admin/governance/nodos/${apiNivel}/${id}/ratificar`,
        {
          method: 'POST',
          body: JSON.stringify({ version }),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteMicrocampo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      adminHttp<{ success: boolean; message: string }>(
        `/api/admin/dictionary/taxonomia/microcampos/${id}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios', 'catalogo-taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

// ========== 2. Ratificación y Reversión ==========

export function useRatificarSentido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: { id: string; version: number }) =>
      adminHttp<AdminSentidoItem>(`/api/admin/dictionary/sentidos/${param.id}/ratificar`, {
        method: 'POST',
        body: JSON.stringify({ version: param.version }),
      }),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos', id] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
    onError: (err, { id }) => {
      if (err instanceof AdminApiError && err.statusCode === 409) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
        queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos', id] });
        queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      }
    },
  });
}

export function useRevertirSentido() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: { id: string; version: number; motivo: string }) =>
      adminHttp<AdminSentidoItem>(`/api/admin/dictionary/sentidos/${param.id}/revertir`, {
        method: 'POST',
        body: JSON.stringify({ version: param.version, motivo: param.motivo }),
      }),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos', id] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
    onError: (err, { id }) => {
      if (err instanceof AdminApiError && err.statusCode === 409) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
        queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos', id] });
        queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      }
    },
  });
}

export function useRatificarLote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (param: {
      nivel?: 'campo' | 'subcampo' | 'microcampo';
      id?: string;
      microcampoCodigo?: string;
      checklist?: {
        ortografia?: boolean;
        categorias?: boolean;
        glosas?: boolean;
        cientificos?: boolean;
      };
      snapshot?: Array<{ id: string; version: number }>;
    }) => {
      const nivel = param.nivel ?? 'microcampo';
      const targetId = param.id ?? param.microcampoCodigo ?? '';
      const res = await adminHttp<{ ratificados?: number; count?: number }>(
        `/api/admin/governance/ratificar-lote/${nivel}/${targetId}`,
        {
          method: 'POST',
          body: JSON.stringify({
            checklist: param.checklist ?? {
              ortografia: true,
              categorias: true,
              glosas: true,
              cientificos: true,
            },
            snapshot: param.snapshot ?? [],
          }),
        },
      );
      const count = res.count ?? res.ratificados ?? 0;
      return { count, ratificados: count };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
    onError: (err) => {
      if (err instanceof AdminApiError && err.statusCode === 409) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
        queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      }
    },
  });
}

// ========== 3. Progreso & Dashboard ==========

function calcularPorcentaje(
  ratificados: number,
  total: number,
  porcentajeExistente?: number,
): number {
  if (porcentajeExistente !== undefined) return porcentajeExistente;
  if (total <= 0) return 0;
  const raw = (ratificados / total) * 100;
  if (raw > 0 && raw < 1) return Math.round(raw * 100) / 100;
  if (raw > 99 && raw < 100) return Math.round(raw * 100) / 100;
  return Math.round(raw * 10) / 10;
}

export function useProgresoRatificacion() {
  return useQuery({
    queryKey: ['admin', 'progreso'],
    queryFn: async () => {
      const [progresoRes, globalRes] = await Promise.allSettled([
        adminHttp<
          | ProgresoRatificacionResponse
          | ProgresoNodo[]
          | { global?: unknown; nodos?: ProgresoNodo[] }
        >('/api/admin/governance/progreso'),
        adminHttp<{
          total?: number;
          totalSentidos?: number;
          ratificados: number;
          borradores: number;
          porcentaje: number;
        }>('/api/admin/governance/progreso/global'),
      ]);

      if (progresoRes.status === 'rejected') {
        throw progresoRes.reason;
      }

      const raw = progresoRes.value;
      const nodos = Array.isArray(raw)
        ? raw
        : 'nodos' in raw && Array.isArray(raw.nodos)
          ? raw.nodos
          : [];

      const normalizedNodos: ProgresoNodo[] = nodos.map((n) => {
        const total = n.total ?? 0;
        const ratificados = n.ratificados ?? 0;
        const borradores = n.borradores !== undefined ? n.borradores : total - ratificados;
        const porcentaje = calcularPorcentaje(ratificados, total, n.porcentaje);
        const nivelInferido: 'campo' | 'subcampo' | 'microcampo' =
          n.nivel ?? (n.tipo === 'subcampo' || n.tipo === 'microcampo' ? n.tipo : 'campo');

        return {
          ...n,
          titulo: n.titulo ?? n.termino ?? n.namtrik ?? n.espanol ?? n.codigo,
          tipo: n.tipo ?? n.nivel ?? 'campo',
          nivel: nivelInferido,
          total,
          ratificados,
          borradores,
          porcentaje,
        };
      });

      // Priorizar el endpoint /progreso/global (conteo exacto por sentidos distintos)
      if (globalRes.status === 'fulfilled' && globalRes.value) {
        const globalResumen = globalRes.value;
        const rawTotal = globalResumen.total ?? globalResumen.totalSentidos;
        if (typeof rawTotal === 'number') {
          const total = rawTotal;
          const ratificados = globalResumen.ratificados ?? 0;
          const borradores = globalResumen.borradores ?? Math.max(0, total - ratificados);
          const porcentaje = calcularPorcentaje(ratificados, total, globalResumen.porcentaje);

          return {
            global: { total, ratificados, borradores, porcentaje },
            nodos: normalizedNodos,
          };
        }
      }

      // Si el backend envió una sección global válida en /progreso, respetarla como respaldo
      const hasValidGlobal =
        raw &&
        'global' in raw &&
        typeof raw.global === 'object' &&
        raw.global !== null &&
        typeof (raw.global as { total?: unknown }).total === 'number';

      if (hasValidGlobal) {
        const g = (raw as ProgresoRatificacionResponse).global;
        const total = g.total ?? 0;
        const ratificados = g.ratificados ?? 0;
        const borradores = g.borradores !== undefined ? g.borradores : total - ratificados;
        const porcentaje = calcularPorcentaje(ratificados, total, g.porcentaje);

        return {
          global: { total, ratificados, borradores, porcentaje },
          nodos: normalizedNodos,
        };
      }

      // Si el backend envió la lista plana jerárquica de nodos, sumar solo los campos raíz
      // para evitar triplicar el conteo acumulativo de microcampos y subcampos.
      const rootCampos = normalizedNodos.filter(
        (n) => (n.tipo ?? n.nivel) === 'campo' || !n.padreCodigo,
      );
      const nodosParaGlobal = rootCampos.length > 0 ? rootCampos : normalizedNodos;

      const total = nodosParaGlobal.reduce((acc, n) => acc + n.total, 0);
      const ratificados = nodosParaGlobal.reduce((acc, n) => acc + n.ratificados, 0);
      const borradores = total - ratificados;
      const porcentaje = calcularPorcentaje(ratificados, total);

      return {
        global: { total, ratificados, borradores, porcentaje },
        nodos: normalizedNodos,
      };
    },
  });
}

// ========== 4. Papelera & Purga ==========

export function usePapelera() {
  return useQuery({
    queryKey: ['admin', 'papelera'],
    queryFn: async () => {
      const res = await adminHttp<PapeleraItem[] | { items: PapeleraItem[] }>(
        '/api/admin/papelera',
      );
      const rawItems = Array.isArray(res) ? res : (res?.items ?? []);
      const items = rawItems.map((it) => ({
        ...it,
        tipo: it.tipo ?? it.nivel ?? 'sentido',
        lema: it.lema ?? it.etiqueta ?? it.namtrik ?? it.espanol ?? '',
        glosa: it.glosa ?? it.espanol ?? '',
        deletedAt: it.deletedAt ?? it.eliminadoAt ?? new Date().toISOString(),
      }));
      return { items };
    },
  });
}

export function useRestaurarPapelera() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: { id: string; nivel?: string }) => {
      const nivel = param.nivel ?? 'sentido';
      return adminHttp<{ restored: boolean }>(
        `/api/admin/papelera/${nivel}/${param.id}/restaurar`,
        {
          method: 'POST',
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function usePurgarPapelera() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (param: { id: string; nivel?: string; codigo?: string }) => {
      const nivel = param.nivel ?? 'sentido';
      return adminHttp<void>(`/api/admin/papelera/${nivel}/${param.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ codigo: param.codigo }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

// ========== 5. Usuarios & Roles ==========

export function useAdminUsers() {
  return useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const res = await adminHttp<AdminUserItem[] | { items: AdminUserItem[] }>('/api/admin/users');
      const items = Array.isArray(res) ? res : res.items;
      return { items };
    },
  });
}

export interface CreateUserPayload {
  email: string;
  username: string;
  password: string;
  nombres?: string;
  apellidos?: string;
  tipoIdentificacion?: string;
  numeroIdentificacion?: string | null;
  telefonoContacto?: string | null;
  direccionResidencia?: string | null;
  barrio?: string | null;
  departamento?: string | null;
  ciudadMunicipio?: string | null;
  fullName?: string;
  roles: string[];
}

export interface UpdateUserPayload {
  email?: string;
  username?: string;
  nombres?: string;
  apellidos?: string;
  tipoIdentificacion?: string;
  numeroIdentificacion?: string | null;
  telefonoContacto?: string | null;
  direccionResidencia?: string | null;
  barrio?: string | null;
  departamento?: string | null;
  ciudadMunicipio?: string | null;
  fullName?: string;
  roles?: string[];
  isActive?: boolean;
}

export function useSuggestUsername(nombres: string, apellidos: string, enabled = true) {
  const queryParams = new URLSearchParams();
  if (nombres) queryParams.set('nombres', nombres);
  if (apellidos) queryParams.set('apellidos', apellidos);

  return useQuery({
    queryKey: ['admin', 'users', 'suggest-username', nombres, apellidos],
    queryFn: () =>
      adminHttp<{ username: string; available: boolean }>(
        `/api/admin/users/suggest-username?${queryParams.toString()}`,
      ),
    enabled: enabled && (Boolean(nombres.trim()) || Boolean(apellidos.trim())),
    staleTime: 5000,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateUserPayload) =>
      adminHttp<AdminUserItem>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: UpdateUserPayload }) =>
      adminHttp<AdminUserItem>(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useToggleUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      isActive,
      motivo,
    }: {
      userId: string;
      isActive: boolean;
      motivo?: string;
    }) =>
      adminHttp<AdminUserItem>(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive, motivo: motivo?.trim() || undefined }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useResetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, temporaryPassword }: { userId: string; temporaryPassword?: string }) =>
      adminHttp<{
        statusCode: number;
        message: string;
        temporaryPassword: string;
        mustChangePassword: boolean;
        user: AdminUserItem;
      }>(`/api/admin/users/${userId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ temporaryPassword }),
      }),
    onSuccess: (_data, variables) => {
      const currentUserId = useAuthStore.getState().user?.userId;
      if (currentUserId && String(variables.userId) === String(currentUserId)) {
        // Si el usuario en sesión restablece su propia clave temporal, no disparar refetch
        // inmediato en segundo plano para evitar un 403 (requirePasswordChanged) que cierre
        // el modal antes de que el usuario pueda ver y copiar la nueva clave temporal.
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUnlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      adminHttp<{ statusCode: number; message: string; user: AdminUserItem }>(
        `/api/admin/users/${userId}/unlock`,
        {
          method: 'POST',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateUserRoles() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roles }: { userId: string; roles: string[] }) =>
      adminHttp<AdminUserItem>(`/api/admin/users/${userId}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

// ========== 6. Auditoría & Ajustes ==========

export function useAdminAudit(
  params: { action?: string; userId?: string; cursor?: string; limit?: number } = {},
) {
  const queryParams = new URLSearchParams();
  if (params.action) queryParams.set('action', params.action);
  if (params.userId) queryParams.set('userId', params.userId);
  if (params.cursor) queryParams.set('cursor', params.cursor);
  if (params.limit) queryParams.set('limit', String(params.limit));

  const qs = queryParams.toString();
  return useQuery({
    queryKey: ['admin', 'audit', params],
    queryFn: () =>
      adminHttp<{ items: AuditLogItem[]; nextCursor?: string | null }>(
        `/api/admin/audit${qs ? `?${qs}` : ''}`,
      ),
  });
}

export interface SystemSettingsState {
  enabled: boolean;
  value: boolean;
  publicOnlyRatified: boolean;
  publicAccessEnabled: boolean;
}

export function useSystemSettings() {
  return useQuery<SystemSettingsState>({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const res = await adminHttp<{
        key?: string;
        value?: boolean;
        enabled?: boolean;
        publicOnlyRatified?: boolean;
        publicAccessEnabled?: boolean;
      }>('/api/admin/settings');
      const ratifiedVal =
        res.publicOnlyRatified !== undefined
          ? Boolean(res.publicOnlyRatified)
          : res.enabled !== undefined
            ? Boolean(res.enabled)
            : res.value !== undefined
              ? Boolean(res.value)
              : false;
      const publicAccessVal =
        res.publicAccessEnabled !== undefined ? Boolean(res.publicAccessEnabled) : true;
      return {
        enabled: ratifiedVal,
        publicOnlyRatified: ratifiedVal,
        value: ratifiedVal,
        publicAccessEnabled: publicAccessVal,
      };
    },
  });
}

export function useUpdateSystemSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      param:
        | boolean
        | {
            publicOnlyRatified?: boolean;
            publicAccessEnabled?: boolean;
            enabled?: boolean;
            value?: boolean;
          },
    ) => {
      const payload: {
        publicOnlyRatified?: boolean;
        publicAccessEnabled?: boolean;
      } = {};

      if (typeof param === 'boolean') {
        payload.publicOnlyRatified = param;
      } else {
        const ratifiedVal = param.publicOnlyRatified ?? param.enabled ?? param.value;
        if (ratifiedVal !== undefined) {
          payload.publicOnlyRatified = ratifiedVal;
        }
        if (param.publicAccessEnabled !== undefined) {
          payload.publicAccessEnabled = param.publicAccessEnabled;
        }
      }

      return adminHttp<{
        publicOnlyRatified: boolean;
        publicAccessEnabled: boolean;
      }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'status'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
    },
  });
}

export type AdminMediaTipo = 'audio' | 'imagen' | 'video';

export interface AdminTaxonomyOriginSummary {
  nivel: 'campo' | 'subcampo' | 'microcampo';
  nodoId: string;
  nombreNamtrik: string | null;
  nombreEspanol: string;
  rol: 'portada' | 'galeria';
}

export interface AdminMediaItem {
  id: string;
  uuid: string;
  sentidoId?: string | null;
  formaId?: string | null;
  campoSemanticoId?: string | null;
  subcampoSemanticoId?: string | null;
  microcampoId?: string | null;
  tipo: AdminMediaTipo;
  proposito: string;
  filename: string;
  originalName?: string;
  mimetype: string;
  streamUrl?: string;
  sizeBytes: string;
  hashSha256: string;
  duracionSegundos?: number | null;
  anchoPx?: number | null;
  altoPx?: number | null;
  posterUuid?: string | null;
  metadata?: Record<string, unknown> | null;
  estado: 'borrador' | 'ratificado';
  hablanteAutor?: string | null;
  varianteDialectal?: string | null;
  descripcionEspanol?: string | null;
  descripcionNamtrik?: string | null;
  altText?: string | null;
  licenciaComunitaria: string;
  consentimientoComunitario?: boolean | null;
  consentimientoVerificado?: boolean;
  version?: number;
  usos?: {
    heroSlides: number;
    taxonomiaPortadas: number;
    taxonomiaGalerias: number;
  };
  taxonomiaUsos?: AdminTaxonomyOriginSummary[];
  heroSlideId?: string | null;
  variantes?: Array<{
    proposito: string;
    mime: string;
    anchoPx: number | null;
    altoPx: number | null;
    sizeBytes: string;
  }>;
  subidoPorId?: string | null;
  ratificadoPorId?: string | null;
  ratificadoAt?: string | null;
  createdAt: string;
  updatedAt: string;
  sentido?: {
    id: string;
    codigo: string;
    espanolGlosa: string;
    estado?: 'borrador' | 'ratificado' | string;
    tipo?: 'estandar' | 'dialogico' | string;
    namtrikContexto?: string | null;
    nombreCientifico?: string | null;
    respuestaNamtrik?: string | null;
    formas?: Array<{
      id: string;
      orden?: number;
      lema: string;
      variante?: string | null;
    }>;
    ubicaciones?: Array<{
      campo?: {
        id: string;
        codigo: string;
        namtrikTermino?: string | null;
        espanolTermino: string;
      } | null;
      subcampo?: {
        id: string;
        codigo: string;
        namtrikTermino?: string | null;
        espanolTermino: string;
      } | null;
      microcampo?: {
        id: string;
        codigo: string;
        namtrikTermino?: string | null;
        espanolTermino: string;
      } | null;
    }>;
  } | null;
  forma?: {
    id: string;
    sentidoId?: string;
    lema: string;
    categoriaGramatical?: string | null;
    variante?: string | null;
  } | null;
  campoSemantico?: {
    id: string;
    codigo: string;
    namtrikTermino: string;
    espanolTermino?: string | null;
  } | null;
  subcampoSemantico?: {
    id: string;
    codigo: string;
    namtrikTermino: string;
    espanolTermino?: string | null;
  } | null;
  microcampo?: {
    id: string;
    codigo: string;
    namtrikTermino: string;
    espanolTermino?: string | null;
  } | null;
}

export interface AdminMediaListParams {
  tipo?: AdminMediaTipo;
  estado?: 'borrador' | 'ratificado';
  origen?: 'taxonomia' | 'directo';
  sentidoId?: string;
  formaId?: string;
  campoSemanticoId?: string;
  subcampoSemanticoId?: string;
  microcampoId?: string;
  query?: string;
  limit?: number;
  offset?: number;
}

export interface AdminMediaListResponse {
  items: AdminMediaItem[];
  total: number;
  limit: number;
  offset: number;
}

export function useAdminMediaList(
  params: AdminMediaListParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['admin', 'medios', params],
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      const query = new URLSearchParams();
      if (params.tipo) query.set('tipo', params.tipo);
      if (params.estado) query.set('estado', params.estado);
      if (params.origen) query.set('origen', params.origen);
      if (params.sentidoId) query.set('sentidoId', params.sentidoId);
      if (params.formaId) query.set('formaId', params.formaId);
      if (params.campoSemanticoId) query.set('campoSemanticoId', params.campoSemanticoId);
      if (params.subcampoSemanticoId) query.set('subcampoSemanticoId', params.subcampoSemanticoId);
      if (params.microcampoId) query.set('microcampoId', params.microcampoId);
      if (params.query) query.set('query', params.query);
      if (params.limit !== undefined) query.set('limit', String(params.limit));
      if (params.offset !== undefined) query.set('offset', String(params.offset));

      const qs = query.toString();
      const res = await adminHttp<{
        success: boolean;
        data: AdminMediaListResponse | AdminMediaItem[];
        total?: number;
        limit?: number;
        offset?: number;
      }>(`/api/admin/medios${qs ? `?${qs}` : ''}`);

      if (Array.isArray(res.data)) {
        return {
          items: res.data,
          total: res.total ?? res.data.length,
          limit: res.limit ?? params.limit ?? 15,
          offset: res.offset ?? params.offset ?? 0,
        };
      }
      return res.data;
    },
  });
}

export function useUploadAdminMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: FormData) => {
      return adminHttp<{ success: boolean; data: AdminMediaItem }>('/api/admin/medios/upload', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useRatifyAdminMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      return adminHttp<{ success: boolean; data: AdminMediaItem }>(
        `/api/admin/medios/${id}/ratificar`,
        {
          method: 'POST',
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteAdminMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      return adminHttp<{ success: boolean; message: string }>(`/api/admin/medios/${id}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'papelera'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateAdminMediaMetadata() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<AdminMediaItem> }) => {
      return adminHttp<{ success: boolean; data: AdminMediaItem }>(`/api/admin/medios/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sentidos'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'progreso'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export interface AdminMediaTaxonomyNode {
  id: string;
  codigo: string;
  slug: string;
  namtrikTermino: string;
  espanolTermino: string;
  nivel: 'campo' | 'subcampo' | 'microcampo' | 'subnivel';
  hijos?: AdminMediaTaxonomyNode[];
}

export function useAdminMediaTaxonomyCatalog(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'medios', 'catalogo-taxonomia'],
    enabled,
    queryFn: async () => {
      const res = await adminHttp<{ success: boolean; data: AdminMediaTaxonomyNode[] }>(
        '/api/admin/medios/catalogo-taxonomia',
      );
      return res.data ?? [];
    },
  });
}

export function useAdminMediaSentidoSearch(query: string, enabled = true, limit = 25) {
  return useQuery({
    queryKey: ['admin', 'medios', 'buscar-sentidos', query, limit],
    enabled,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      params.set('limit', String(limit));
      const res = await adminHttp<{ success: boolean; data: AdminSentidoItem[] }>(
        `/api/admin/medios/buscar-sentidos?${params.toString()}`,
      );
      return res.data ?? [];
    },
  });
}

// =============================================================================
// Spec 017 (T-021) — Gestión de Portada: Carrusel Hero, HOME_HERO_CONFIG y Slots
// =============================================================================

export interface VersionConflictDetails {
  serverVersion: number;
  serverData?: {
    lema?: string;
    glosa?: string;
    version?: number;
    updatedAt?: string;
    [key: string]: unknown;
  };
}

/**
 * Extrae metadatos de conflicto de concurrencia (HTTP 409 VERSION_CONFLICT)
 * desde un AdminApiError para alimentar ConflictoVersionDialog.
 */
export function extractVersionConflict(err: unknown): VersionConflictDetails | null {
  if (!(err instanceof AdminApiError) || err.statusCode !== 409) {
    return null;
  }
  const details = err.details;
  if (!details || typeof details !== 'object') {
    return { serverVersion: 1 };
  }

  const record = details as Record<string, unknown>;
  const serverVersionRaw = record.serverVersion;
  const serverVersion = typeof serverVersionRaw === 'number' ? serverVersionRaw : 1;
  const rawServerData = record.serverData;
  const serverData =
    rawServerData && typeof rawServerData === 'object'
      ? (rawServerData as VersionConflictDetails['serverData'])
      : undefined;

  return {
    serverVersion,
    serverData,
  };
}

export interface AdminHeroSlideItem {
  id: string;
  uuid: string;
  medioId: string;
  orden: number;
  activo: boolean;
  tituloCortoNamtrik?: string | null;
  tituloCortoEspanol?: string | null;
  altTextOverride?: string | null;
  scrimIntensity: HeroScrimIntensity;
  focalX: number;
  focalY: number;
  mobileFocalX: number;
  mobileFocalY: number;
  vigenteDesde?: string | null;
  vigenteHasta?: string | null;
  estado: 'borrador' | 'ratificado' | string;
  version: number;
  creadoPorId?: string | null;
  ultimoEditorId?: string | null;
  ultimoEditorAt?: string | null;
  ratificadoPorId?: string | null;
  ratificadoAt?: string | null;
  createdAt: string;
  updatedAt: string;
  medio?: AdminMediaItem | null;
  origenTaxonomia?: AdminTaxonomyOriginSummary[];
}

export interface CreateHeroSlideInput {
  medioId: string;
  orden?: number;
  activo?: boolean;
  tituloCortoNamtrik?: string | null;
  tituloCortoEspanol?: string | null;
  altTextOverride?: string | null;
  scrimIntensity?: HeroScrimIntensity;
  focalX?: number;
  focalY?: number;
  mobileFocalX?: number;
  mobileFocalY?: number;
  vigenteDesde?: string | null;
  vigenteHasta?: string | null;
}

export interface UpdateHeroSlideInput {
  id: string;
  version: number;
  orden?: number;
  activo?: boolean;
  tituloCortoNamtrik?: string | null;
  tituloCortoEspanol?: string | null;
  altTextOverride?: string | null;
  scrimIntensity?: HeroScrimIntensity;
  focalX?: number;
  focalY?: number;
  mobileFocalX?: number;
  mobileFocalY?: number;
  vigenteDesde?: string | null;
  vigenteHasta?: string | null;
}

export function useAdminHeroSlides(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'home', 'hero-slides'],
    enabled,
    queryFn: async () => {
      const res = await adminHttp<{ success: boolean; data: AdminHeroSlideItem[] }>(
        '/api/admin/home/hero-slides',
      );
      return res.data ?? [];
    },
  });
}

export function useCreateHeroSlide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateHeroSlideInput) => {
      const res = await adminHttp<{ success: boolean; data: AdminHeroSlideItem }>(
        '/api/admin/home/hero-slides',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateHeroSlide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: UpdateHeroSlideInput) => {
      const res = await adminHttp<{ success: boolean; data: AdminHeroSlideItem }>(
        `/api/admin/home/hero-slides/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useRatifyHeroSlide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, version }: { id: string; version: number }) => {
      const res = await adminHttp<{ success: boolean; data: AdminHeroSlideItem }>(
        `/api/admin/home/hero-slides/${id}/ratificar`,
        {
          method: 'POST',
          body: JSON.stringify({ version }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useReorderHeroSlides() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (items: Array<{ id: string; orden: number; version: number }>) => {
      const res = await adminHttp<{ success: boolean; data: AdminHeroSlideItem[] }>(
        '/api/admin/home/hero-slides/reordenar',
        {
          method: 'PUT',
          body: JSON.stringify({ items }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useDeleteHeroSlide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, version }: { id: string; version?: number }) => {
      await adminHttp<void>(`/api/admin/home/hero-slides/${id}`, {
        method: 'DELETE',
        body: version !== undefined ? JSON.stringify({ version }) : undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export interface AdminHomeHeroConfigResponse {
  config: HomeHeroConfig;
  version: number;
  updatedAt: string;
}

export function useAdminHomeHeroConfig(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'settings', 'home-hero'],
    enabled,
    queryFn: async () => {
      return adminHttp<AdminHomeHeroConfigResponse>('/api/admin/settings/home-hero');
    },
  });
}

export function useUpdateAdminHomeHeroConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<HomeHeroConfig> & { version: number }) => {
      return adminHttp<AdminHomeHeroConfigResponse>('/api/admin/settings/home-hero', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-hero'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export interface AdminHomeSlotSemanticField {
  id: string;
  codigo: string;
  slug: string;
  namtrikTermino: string;
  espanolTermino: string;
  estado: 'borrador' | 'ratificado' | string;
}

export interface AdminHomeSlotItem {
  id: string;
  clave: string;
  etiqueta: string;
  posicion: number;
  campoSemanticoId?: string | null;
  version: number;
  updatedAt: string;
  campo?: AdminHomeSlotSemanticField | null;
}

export interface AdminHomeSlotsResponse {
  slots: AdminHomeSlotItem[];
  campos: AdminHomeSlotSemanticField[];
}

export function useAdminHomeSlots(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'home', 'slots'],
    enabled,
    queryFn: async () => {
      const res = await adminHttp<{ success: boolean; data: AdminHomeSlotsResponse }>(
        '/api/admin/home/slots',
      );
      return res.data;
    },
  });
}

export function useUpdateAdminHomeSlot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      etiqueta,
      posicion,
      campoSemanticoId,
      version,
    }: {
      id: string;
      etiqueta?: string;
      posicion?: number;
      campoSemanticoId?: string | null;
      version: number;
    }) => {
      const res = await adminHttp<{ success: boolean; data: AdminHomeSlotItem }>(
        `/api/admin/home/slots/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            etiqueta,
            posicion,
            campoSemanticoId,
            version,
          }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'home', 'slots'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary', 'home-slots'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

// =============================================================================
// Spec 017 (T-029) — Gestión de Medios Culturales por Nodo Taxonómico
// =============================================================================

export interface TaxonomyMediaLinkItem {
  id: string;
  uuid: string;
  medioId: string;
  rol: 'portada' | 'galeria';
  orden: number;
  focalX: number;
  focalY: number;
  caption: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  heroSlide?: {
    id: string;
    activo: boolean;
    estado: 'borrador' | 'ratificado' | string;
    orden: number;
    version: number;
  } | null;
  medio: {
    id: string;
    uuid: string;
    tipo: AdminMediaTipo;
    estado: 'borrador' | 'ratificado' | string;
    altText: string | null;
    descripcionEspanol: string | null;
    descripcionNamtrik: string | null;
    hablanteAutor: string | null;
    licenciaComunitaria: string;
    anchoPx: number | null;
    altoPx: number | null;
    adminStreamUrl: string;
    thumbUrl: string;
  };
}

export interface TaxonomyMediaCollection {
  portada: TaxonomyMediaLinkItem | null;
  galeria: TaxonomyMediaLinkItem[];
}

export type TaxonomyApiNivel = 'campo' | 'subcampo' | 'microcampo';

export function normalizeTaxonomyApiNivel(nivel: AdminTaxonomyNode['nivel']): TaxonomyApiNivel {
  return nivel === 'subnivel' ? 'microcampo' : nivel;
}

export function useTaxonomiaMedios(
  nivel: AdminTaxonomyNode['nivel'] | undefined,
  id: string | undefined,
  enabled = true,
) {
  const apiNivel = nivel ? normalizeTaxonomyApiNivel(nivel) : undefined;
  return useQuery({
    queryKey: ['admin', 'taxonomia', 'medios', apiNivel, id],
    enabled: enabled && Boolean(apiNivel && id),
    queryFn: async () => {
      const res = await adminHttp<{ success: boolean; data: TaxonomyMediaCollection }>(
        `/api/admin/dictionary/taxonomia/${apiNivel}/${id}/medios`,
      );
      return res.data;
    },
  });
}

export function useAssignTaxonomiaMedio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nivel,
      id,
      medioId,
      rol,
      focalX,
      focalY,
      caption,
      orden,
      nodeVersion,
    }: {
      nivel: AdminTaxonomyNode['nivel'];
      id: string;
      medioId: string;
      rol: 'portada' | 'galeria';
      focalX?: number;
      focalY?: number;
      caption?: string | null;
      orden?: number;
      nodeVersion?: number;
    }) => {
      const apiNivel = normalizeTaxonomyApiNivel(nivel);
      const res = await adminHttp<{ success: boolean; data: TaxonomyMediaCollection }>(
        `/api/admin/dictionary/taxonomia/${apiNivel}/${id}/medios`,
        {
          method: 'POST',
          body: JSON.stringify({
            medioId,
            rol,
            focalX,
            focalY,
            caption,
            orden,
            nodeVersion,
          }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUpdateTaxonomiaMedio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nivel,
      id,
      vinculoId,
      rol,
      focalX,
      focalY,
      caption,
      version,
    }: {
      nivel: AdminTaxonomyNode['nivel'];
      id: string;
      vinculoId: string;
      rol?: 'portada' | 'galeria';
      focalX?: number;
      focalY?: number;
      caption?: string | null;
      version: number;
    }) => {
      const apiNivel = normalizeTaxonomyApiNivel(nivel);
      const res = await adminHttp<{ success: boolean; data: TaxonomyMediaCollection }>(
        `/api/admin/dictionary/taxonomia/${apiNivel}/${id}/medios/${vinculoId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ rol, focalX, focalY, caption, version }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useReorderTaxonomiaGaleria() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nivel,
      id,
      items,
    }: {
      nivel: AdminTaxonomyNode['nivel'];
      id: string;
      items: Array<{ id: string; orden: number; version: number }>;
    }) => {
      const apiNivel = normalizeTaxonomyApiNivel(nivel);
      const res = await adminHttp<{ success: boolean; data: TaxonomyMediaCollection }>(
        `/api/admin/dictionary/taxonomia/${apiNivel}/${id}/medios/reordenar`,
        {
          method: 'PUT',
          body: JSON.stringify({ items }),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useUnlinkTaxonomiaMedio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nivel,
      id,
      vinculoId,
      version,
    }: {
      nivel: AdminTaxonomyNode['nivel'];
      id: string;
      vinculoId: string;
      version?: number;
    }) => {
      const apiNivel = normalizeTaxonomyApiNivel(nivel);
      const res = await adminHttp<{ success: boolean; data: TaxonomyMediaCollection }>(
        `/api/admin/dictionary/taxonomia/${apiNivel}/${id}/medios/${vinculoId}`,
        {
          method: 'DELETE',
          body: JSON.stringify(version !== undefined ? { version } : {}),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'taxonomia'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'medios'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'home'] });
      queryClient.invalidateQueries({ queryKey: ['dictionary'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}
