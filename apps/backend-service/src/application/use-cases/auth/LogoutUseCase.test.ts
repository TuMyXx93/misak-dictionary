/**
 * LogoutUseCase Tests
 * Spec 002 - Auth RBAC
 * R-010: logout invalida la familia de sesiones + audita el evento.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISessionRepository } from '../../../domain/interfaces/IAuthServices.js';
import { hashToken } from '../../../shared/utils/hashToken.js';
import { LogoutUseCase } from './LogoutUseCase.js';
import { defaultRefreshGraceStore, RefreshGraceStore } from './RefreshGraceStore.js';

describe('LogoutUseCase', () => {
  let logoutUseCase: LogoutUseCase;
  let mockSessionRepository: ISessionRepository;
  // biome-ignore lint/suspicious/noExplicitAny: doble de prueba ligero para AuditService
  let mockAuditService: any;

  const mockSession = {
    id: 'session-uuid-1',
    userId: BigInt(1),
    token: 'valid-refresh-token',
    tokenHash: 'hash-valid-refresh-token',
    familyId: 'family-uuid-1',
    revokedAt: null,
    ipAddress: '127.0.0.1',
    userAgent: 'Test Browser',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    createdAt: new Date(),
  };

  beforeEach(() => {
    defaultRefreshGraceStore.clear();
    // Mock SessionRepository
    mockSessionRepository = {
      findByToken: vi.fn(),
      findByTokenHash: vi.fn(),
      findRevokedByTokenHash: vi.fn().mockResolvedValue(null),
      revokeFamily: vi.fn().mockResolvedValue(1),
      deleteByToken: vi.fn(),
    } as unknown as ISessionRepository;

    mockAuditService = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    logoutUseCase = new LogoutUseCase(mockSessionRepository, mockAuditService);
  });

  afterEach(() => {
    defaultRefreshGraceStore.clear();
  });

  describe('execute', () => {
    it('debe revocar la familia de sesiones y auditar (R-010)', async () => {
      // Arrange
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(mockSession);

      // Act
      await logoutUseCase.execute({ refreshToken: 'valid-refresh-token' });

      // Assert
      expect(mockSessionRepository.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
      expect(mockAuditService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'auth.logout',
          entity: 'session',
          entityId: 'session-uuid-1',
          actorUserId: BigInt(1),
        }),
      );
    });

    it('debe resolver sin error si la sesión no existe', async () => {
      // Arrange
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(null);
      vi.mocked(mockSessionRepository.findByToken).mockResolvedValue(null);

      // Act & Assert
      await expect(
        logoutUseCase.execute({ refreshToken: 'non-existent-token' }),
      ).resolves.toBeUndefined();
      expect(mockSessionRepository.revokeFamily).not.toHaveBeenCalled();
      expect(mockAuditService.record).not.toHaveBeenCalled();
    });

    it('debe funcionar con sesiones legacy sin tokenHash (fallback findByToken)', async () => {
      // Arrange
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(null);
      vi.mocked(mockSessionRepository.findByToken).mockResolvedValue(mockSession);

      // Act
      await logoutUseCase.execute({ refreshToken: 'valid-refresh-token' });

      // Assert
      expect(mockSessionRepository.findByToken).toHaveBeenCalledWith('valid-refresh-token');
      expect(mockSessionRepository.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
    });

    it('purga la ventana de gracia por familyId al cerrar sesión incluso si el token ya rotó (Spec 020 R-001)', async () => {
      // Arrange
      const graceStore = new RefreshGraceStore({ ttlMs: 15_000 });
      graceStore.saveGraceEntry({
        oldTokenHash: hashToken('valid-refresh-token'),
        familyId: 'family-uuid-1',
        userId: BigInt(1),
        result: {
          tokens: { accessToken: 'at', refreshToken: 'rt-2', expiresIn: 900 },
        },
      });
      const localLogout = new LogoutUseCase(mockSessionRepository, mockAuditService, graceStore);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(null);
      vi.mocked(mockSessionRepository.findRevokedByTokenHash).mockResolvedValue({
        ...mockSession,
        revokedAt: new Date(),
      });

      // Act
      await localLogout.execute({ refreshToken: 'valid-refresh-token' });

      // Assert
      expect(graceStore.getGraceEntry(hashToken('valid-refresh-token'))).toBeNull();
      expect(mockSessionRepository.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
    });
  });
});
