/**
 * @module RootBootstrapService.test
 * @description Pruebas unitarias para RootBootstrapService (R-028).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PasswordService } from '../../../infrastructure/auth/PasswordService.js';
import type { UserRepository } from '../../../infrastructure/repositories/UserRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { RootBootstrapService } from './RootBootstrapService.js';

const { mockEnv } = vi.hoisted(() => ({
  mockEnv: {
    NODE_ENV: 'test' as 'development' | 'production' | 'test',
    ROOT_BOOTSTRAP_EMAIL: 'namtrik-admin@misak-dictionary.org' as string | undefined,
    ROOT_BOOTSTRAP_PASSWORD: 'SuperSecureRootPassword2026!' as string | undefined,
  },
}));

vi.mock('../../../shared/config/env.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../shared/config/env.js')>();
  return {
    ...actual,
    env: mockEnv,
  };
});

describe('RootBootstrapService', () => {
  beforeEach(() => {
    mockEnv.NODE_ENV = 'test';
    mockEnv.ROOT_BOOTSTRAP_EMAIL = 'namtrik-admin@misak-dictionary.org';
    mockEnv.ROOT_BOOTSTRAP_PASSWORD = 'SuperSecureRootPassword2026!';
  });

  it('crea el usuario super_admin institucional con mustChangePassword = true', async () => {
    const mockUserRepository = {
      countSuperAdmins: vi.fn().mockResolvedValue(0),
      findRoleByName: vi.fn().mockResolvedValue({ id: 100n, name: 'super_admin' }),
      createWithRole: vi.fn().mockResolvedValue({ id: 1n }),
    } as unknown as UserRepository;

    const mockPasswordService = {
      hash: vi.fn().mockResolvedValue('argon2_root_hash'),
    } as unknown as PasswordService;

    const mockAuditService = {
      record: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    const service = new RootBootstrapService(
      mockUserRepository,
      mockPasswordService,
      mockAuditService,
    );

    const created = await service.ensureRootExists();

    expect(created).toBe(true);
    expect(mockUserRepository.createWithRole).toHaveBeenCalledWith({
      username: 'namtrik-admin',
      email: 'namtrik-admin@misak-dictionary.org',
      password: 'argon2_root_hash',
      fullName: 'Administrador del Diccionario',
      roleId: 100n,
      mustChangePassword: true,
    });
    expect(mockAuditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.root.bootstrap',
        newData: expect.objectContaining({ mustChangePassword: true }),
      }),
    );
  });

  it('no crea el usuario si ya existe al menos un super_admin activo', async () => {
    const mockUserRepository = {
      countSuperAdmins: vi.fn().mockResolvedValue(1),
    } as unknown as UserRepository;

    const service = new RootBootstrapService(mockUserRepository);
    const created = await service.ensureRootExists();

    expect(created).toBe(false);
  });

  it('no crea el usuario si faltan ROOT_BOOTSTRAP_EMAIL o ROOT_BOOTSTRAP_PASSWORD', async () => {
    mockEnv.ROOT_BOOTSTRAP_EMAIL = undefined;
    const mockUserRepository = {
      countSuperAdmins: vi.fn(),
    } as unknown as UserRepository;

    const service = new RootBootstrapService(mockUserRepository);
    expect(await service.ensureRootExists()).toBe(false);
    expect(mockUserRepository.countSuperAdmins).not.toHaveBeenCalled();

    mockEnv.ROOT_BOOTSTRAP_EMAIL = 'namtrik-admin@misak-dictionary.org';
    mockEnv.ROOT_BOOTSTRAP_PASSWORD = undefined;
    expect(await service.ensureRootExists()).toBe(false);
  });

  it('retorna false si no existe el rol super_admin en base de datos', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mockUserRepository = {
      countSuperAdmins: vi.fn().mockResolvedValue(0),
      findRoleByName: vi.fn().mockResolvedValue(null),
      createWithRole: vi.fn(),
    } as unknown as UserRepository;

    const service = new RootBootstrapService(mockUserRepository);
    const created = await service.ensureRootExists();

    expect(created).toBe(false);
    expect(mockUserRepository.createWithRole).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('en NODE_ENV=production NUNCA ejecuta reseteo automático aunque exista super_admin bloqueado', async () => {
    mockEnv.NODE_ENV = 'production';
    const mockUserRepository = {
      countSuperAdmins: vi.fn().mockResolvedValue(1),
      findByEmail: vi.fn().mockResolvedValue({
        id: 1n,
        mustChangePassword: true,
        lockedUntil: new Date(Date.now() + 60_000),
      }),
      resetPasswordWithTemporary: vi.fn(),
    } as unknown as UserRepository;
    const mockPasswordService = {
      hash: vi.fn(),
    } as unknown as PasswordService;

    const service = new RootBootstrapService(mockUserRepository, mockPasswordService);
    const created = await service.ensureRootExists();

    expect(created).toBe(false);
    expect(mockUserRepository.findByEmail).not.toHaveBeenCalled();
    expect(mockPasswordService.hash).not.toHaveBeenCalled();
    expect(mockUserRepository.resetPasswordWithTemporary).not.toHaveBeenCalled();
  });

  it('en NODE_ENV=development restaura clave temporal si root quedó bloqueado o con mustChangePassword', async () => {
    mockEnv.NODE_ENV = 'development';
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const mockUserRepository = {
      countSuperAdmins: vi.fn().mockResolvedValue(1),
      findByEmail: vi.fn().mockResolvedValue({
        id: 10n,
        mustChangePassword: true,
        lockedUntil: null,
      }),
      resetPasswordWithTemporary: vi.fn().mockResolvedValue(undefined),
    } as unknown as UserRepository;
    const mockPasswordService = {
      hash: vi.fn().mockResolvedValue('new_temp_hash'),
    } as unknown as PasswordService;

    const service = new RootBootstrapService(mockUserRepository, mockPasswordService);
    const created = await service.ensureRootExists();

    expect(created).toBe(false);
    expect(mockUserRepository.findByEmail).toHaveBeenCalledWith(
      'namtrik-admin@misak-dictionary.org',
    );
    expect(mockPasswordService.hash).toHaveBeenCalledWith('SuperSecureRootPassword2026!');
    expect(mockUserRepository.resetPasswordWithTemporary).toHaveBeenCalledWith(
      10n,
      'new_temp_hash',
    );
    logSpy.mockRestore();
  });
});
