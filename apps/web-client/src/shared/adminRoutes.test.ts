import { describe, expect, it } from 'vitest';
import { type AdminUserLike, canAccessAdminPath, resolveFirstAllowedRoute } from './adminRoutes';
import { PERMISSIONS } from './permissions';

describe('adminRoutes — Acceso acotado de media_admin a /admin/papelera (Spec 017 R-005)', () => {
  it('permite a un usuario con media:delete acceder a /admin/papelera aunque no tenga dictionary:delete', () => {
    const mediaAdmin = {
      userId: '10',
      roles: ['media_admin'],
      permissions: [
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.MEDIOS_ESCRIBIR,
        PERMISSIONS.MEDIOS_BORRAR,
      ],
    };

    expect(canAccessAdminPath(mediaAdmin, '/admin/papelera')).toBe(true);
    expect(
      resolveFirstAllowedRoute({
        userId: '11',
        roles: ['media_admin'],
        permissions: [PERMISSIONS.MEDIOS_BORRAR],
      }),
    ).toBe('/admin/papelera');
  });
});

describe('adminRoutes — Matriz de 6 roles en /admin/portada (Spec 018 R-004)', () => {
  const roleCases: Array<{
    role: string;
    permissions: string[];
    expectedPortada: boolean;
  }> = [
    {
      role: 'super_admin',
      permissions: [
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.DICCIONARIO_ESCRIBIR,
        PERMISSIONS.DICCIONARIO_BORRAR,
        PERMISSIONS.TAXONOMIA_RATIFICAR,
        PERMISSIONS.TAXONOMIA_REVERTIR,
        PERMISSIONS.AUDITORIA_LEER,
        PERMISSIONS.USUARIOS_GESTIONAR,
        PERMISSIONS.AJUSTES_GESTIONAR,
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.MEDIOS_ESCRIBIR,
        PERMISSIONS.MEDIOS_BORRAR,
      ],
      expectedPortada: true,
    },
    {
      role: 'admin',
      permissions: [
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.DICCIONARIO_ESCRIBIR,
        PERMISSIONS.DICCIONARIO_BORRAR,
        PERMISSIONS.AUDITORIA_LEER,
        PERMISSIONS.USUARIOS_GESTIONAR,
        PERMISSIONS.AJUSTES_GESTIONAR,
        PERMISSIONS.MEDIOS_LEER,
      ],
      expectedPortada: true,
    },
    {
      role: 'cultural_reviewer',
      permissions: [
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.TAXONOMIA_RATIFICAR,
        PERMISSIONS.TAXONOMIA_REVERTIR,
        PERMISSIONS.MEDIOS_LEER,
      ],
      expectedPortada: true,
    },
    {
      role: 'content_admin',
      permissions: [
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.DICCIONARIO_ESCRIBIR,
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.MEDIOS_ESCRIBIR,
      ],
      expectedPortada: true,
    },
    {
      role: 'media_admin',
      permissions: [
        PERMISSIONS.MEDIOS_LEER,
        PERMISSIONS.MEDIOS_ESCRIBIR,
        PERMISSIONS.MEDIOS_BORRAR,
      ],
      expectedPortada: true,
    },
    {
      role: 'analytics_viewer',
      permissions: [
        PERMISSIONS.AUDITORIA_LEER,
        PERMISSIONS.DICCIONARIO_LEER,
        PERMISSIONS.MEDIOS_LEER,
      ],
      expectedPortada: false,
    },
  ];

  it.each(roleCases)('rol "$role" -> acceso a /admin/portada = $expectedPortada', ({
    role,
    permissions,
    expectedPortada,
  }) => {
    const user: AdminUserLike = {
      userId: '100',
      roles: [role],
      permissions,
    };
    expect(canAccessAdminPath(user, '/admin/portada')).toBe(expectedPortada);
  });

  it('exige dictionary:read para /admin/dashboard (no basta con audit:read)', () => {
    const auditorOnly: AdminUserLike = {
      userId: '200',
      roles: ['auditor'],
      permissions: [PERMISSIONS.AUDITORIA_LEER],
    };
    expect(canAccessAdminPath(auditorOnly, '/admin/dashboard')).toBe(false);
    expect(resolveFirstAllowedRoute(auditorOnly)).toBe('/admin/auditoria');
  });
});
