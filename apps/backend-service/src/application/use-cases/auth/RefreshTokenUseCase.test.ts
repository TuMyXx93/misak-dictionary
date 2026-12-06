/**
 * RefreshTokenUseCase Tests
 * Spec 002 - Auth RBAC
 * R-006: rotación de refresh tokens con detección de reuso.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ISessionRepository,
  ITokenService,
  IUserRepository,
} from '../../../domain/interfaces/IAuthServices.js';
import { defaultRefreshGraceStore, RefreshGraceStore } from './RefreshGraceStore.js';
import { RefreshTokenUseCase } from './RefreshTokenUseCase.js';

describe('RefreshTokenUseCase', () => {
  let refreshTokenUseCase: RefreshTokenUseCase;
  let mockUserRepository: IUserRepository;
  let mockTokenService: ITokenService;
  let mockSessionRepository: ISessionRepository;
  // biome-ignore lint/suspicious/noExplicitAny: doble de prueba ligero para AuditService
  let mockAuditService: any;

  const mockUser = {
    id: BigInt(1),
    username: 'testuser',
    email: 'test@example.com',
    password: 'hashedPassword',
    fullName: 'Test User',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    roles: [{ role: { name: 'user' } }],
  };

  const mockSession = {
    id: 'session-uuid-1',
    userId: BigInt(1),
    token: 'valid-refresh-token',
    tokenHash: 'hash-of-valid-refresh-token',
    familyId: 'family-uuid-1',
    revokedAt: null,
    ipAddress: '127.0.0.1',
    userAgent: 'Test Browser',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 días
    createdAt: new Date(),
  };

  const mockTokenPayload = {
    userId: BigInt(1),
    username: 'testuser',
    email: 'test@example.com',
    roles: ['user'],
  };

  beforeEach(() => {
    defaultRefreshGraceStore.clear();
    // Mock UserRepository
    mockUserRepository = {
      findByIdWithRoles: vi.fn(),
    } as unknown as IUserRepository;

    // Mock TokenService
    mockTokenService = {
      generateAccessToken: vi.fn().mockReturnValue('new-access-token'),
      generateRefreshToken: vi.fn().mockReturnValue('new-refresh-token'),
      verifyRefreshToken: vi.fn(),
    } as unknown as ITokenService;

    // Mock SessionRepository
    mockSessionRepository = {
      findByToken: vi.fn(),
      findByTokenHash: vi.fn(),
      findRevokedByTokenHash: vi.fn().mockResolvedValue(null),
      revoke: vi.fn().mockResolvedValue(undefined),
      revokeFamily: vi.fn().mockResolvedValue(1),
      create: vi.fn().mockResolvedValue(mockSession),
      deleteByToken: vi.fn(),
    } as unknown as ISessionRepository;

    mockAuditService = {
      record: vi.fn().mockResolvedValue(undefined),
    };

    refreshTokenUseCase = new RefreshTokenUseCase(
      mockUserRepository,
      mockTokenService,
      mockSessionRepository,
      mockAuditService,
    );
  });

  afterEach(() => {
    defaultRefreshGraceStore.clear();
  });

  describe('execute', () => {
    it('debe rotar el refresh token con uno válido (R-006)', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue(mockUser);

      // Act
      const result = await refreshTokenUseCase.execute({
        refreshToken: 'valid-refresh-token',
      });

      // Assert
      expect(result.tokens.accessToken).toBe('new-access-token');
      expect(result.tokens.refreshToken).toBe('new-refresh-token');
      expect(mockSessionRepository.revoke).toHaveBeenCalledWith('session-uuid-1');
      expect(mockSessionRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          token: 'new-refresh-token',
          familyId: 'family-uuid-1',
        }),
      );
      expect(mockAuditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'auth.refresh.rotated' }),
      );
    });

    it('debe rechazar token con firma inválida', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(null);

      // Act & Assert
      await expect(refreshTokenUseCase.execute({ refreshToken: 'invalid-token' })).rejects.toThrow(
        'Invalid or expired refresh token',
      );
    });

    it('debe revocar la familia ante reuso de token rotado (R-006)', async () => {
      // Arrange
      const revokedSession = { ...mockSession, revokedAt: new Date() };
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(null);
      vi.mocked(mockSessionRepository.findRevokedByTokenHash).mockResolvedValue(revokedSession);
      vi.mocked(mockSessionRepository.revokeFamily).mockResolvedValue(3);

      // Act & Assert
      await expect(refreshTokenUseCase.execute({ refreshToken: 'rotated-token' })).rejects.toThrow(
        'Session revoked due to token reuse',
      );
      expect(mockSessionRepository.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
      expect(mockAuditService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'auth.refresh.reuse_detected',
          newData: expect.objectContaining({ revokedSessions: 3 }),
        }),
      );
    });

    it('debe rechazar token desconocido sin familia revocada', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(null);
      vi.mocked(mockSessionRepository.findRevokedByTokenHash).mockResolvedValue(null);

      // Act & Assert
      await expect(refreshTokenUseCase.execute({ refreshToken: 'unknown-token' })).rejects.toThrow(
        'Session not found',
      );
    });

    it('debe eliminar y rechazar sesión expirada', async () => {
      // Arrange
      const expiredSession = {
        ...mockSession,
        expiresAt: new Date(Date.now() - 1000),
      };
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(expiredSession);

      // Act & Assert
      await expect(refreshTokenUseCase.execute({ refreshToken: 'expired-token' })).rejects.toThrow(
        'Session expired',
      );
      expect(mockSessionRepository.deleteByToken).toHaveBeenCalledWith('expired-token');
    });

    it('debe devolver error genérico si el usuario no existe (R-011)', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue(null);

      // Act & Assert
      await expect(
        refreshTokenUseCase.execute({ refreshToken: 'valid-refresh-token' }),
      ).rejects.toThrow('Invalid or expired refresh token');
    });

    it('debe devolver error genérico para usuario inactivo (R-011)', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue({
        ...mockUser,
        isActive: false,
      });

      // Act & Assert
      await expect(
        refreshTokenUseCase.execute({ refreshToken: 'valid-refresh-token' }),
      ).rejects.toThrow('Invalid or expired refresh token');
    });

    it('debe generar access token con roles actualizados', async () => {
      // Arrange
      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(mockSessionRepository.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue({
        ...mockUser,
        roles: [{ role: { name: 'user' } }, { role: { name: 'admin' } }],
      });

      // Act
      await refreshTokenUseCase.execute({
        refreshToken: 'valid-refresh-token',
      });

      // Assert
      expect(mockTokenService.generateAccessToken).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: BigInt(1),
          username: 'testuser',
          roles: ['user', 'admin'],
        }),
      );
    });

    it('usa rotateSession transaccional, retorna resultado idempotente en 15 s y deduplica in-flight (Spec 020 R-001)', async () => {
      // Arrange
      let nowMs = 10_000;
      const isolatedStore = new RefreshGraceStore({ ttlMs: 15_000, now: () => nowMs });
      const rotateSession = vi.fn().mockResolvedValue({
        ...mockSession,
        id: 'session-uuid-2',
        token: 'new-refresh-token',
      });
      const casRepo = {
        ...mockSessionRepository,
        rotateSession,
      } as unknown as ISessionRepository;

      const casUseCase = new RefreshTokenUseCase(
        mockUserRepository,
        mockTokenService,
        casRepo,
        mockAuditService,
        isolatedStore,
      );

      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(casRepo.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue(mockUser);

      // Act — dos llamadas concurrentes sobre RT_1 comparten promesa in-flight
      const [first, second] = await Promise.all([
        casUseCase.execute({ refreshToken: 'valid-refresh-token' }),
        casUseCase.execute({ refreshToken: 'valid-refresh-token' }),
      ]);

      // Reintento a los 5 s dentro de la ventana de gracia tras pérdida de respuesta
      nowMs += 5_000;
      const graceRetry = await casUseCase.execute({ refreshToken: 'valid-refresh-token' });

      // Assert
      expect(rotateSession).toHaveBeenCalledTimes(1);
      expect(first.tokens).toEqual(second.tokens);
      expect(graceRetry).toEqual(first);
      expect(casRepo.revokeFamily).not.toHaveBeenCalled();

      // Pasados 15 s, el reuso de RT_1 sí revoca la familia (RFC 9700)
      nowMs += 11_000;
      vi.mocked(casRepo.findByTokenHash).mockResolvedValue(null);
      vi.mocked(casRepo.findRevokedByTokenHash).mockResolvedValue({
        ...mockSession,
        revokedAt: new Date(),
      });

      await expect(casUseCase.execute({ refreshToken: 'valid-refresh-token' })).rejects.toThrow(
        'Session revoked due to token reuse',
      );
      expect(casRepo.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
      expect(mockAuditService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'auth.refresh.reuse_detected' }),
      );
    });

    it('si rotateSession CAS retorna null, consulta ventana de gracia antes de revocar por reuso', async () => {
      // Arrange
      const isolatedStore = new RefreshGraceStore({ ttlMs: 15_000 });
      const rotateSession = vi.fn().mockResolvedValue(null);
      const casRepo = {
        ...mockSessionRepository,
        rotateSession,
      } as unknown as ISessionRepository;

      const casUseCase = new RefreshTokenUseCase(
        mockUserRepository,
        mockTokenService,
        casRepo,
        mockAuditService,
        isolatedStore,
      );

      vi.mocked(mockTokenService.verifyRefreshToken).mockReturnValue(mockTokenPayload);
      vi.mocked(casRepo.findByTokenHash).mockResolvedValue(mockSession);
      vi.mocked(mockUserRepository.findByIdWithRoles).mockResolvedValue(mockUser);

      // Act & Assert — sin entrada de gracia, CAS null revoca la familia
      await expect(casUseCase.execute({ refreshToken: 'valid-refresh-token' })).rejects.toThrow(
        'Session revoked due to token reuse',
      );
      expect(rotateSession).toHaveBeenCalledTimes(1);
      expect(casRepo.revokeFamily).toHaveBeenCalledWith('family-uuid-1');
    });
  });
});
