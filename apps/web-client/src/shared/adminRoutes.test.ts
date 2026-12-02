import { describe, expect, it } from 'vitest';
import { canAccessAdminPath, resolveFirstAllowedRoute } from './adminRoutes';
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
