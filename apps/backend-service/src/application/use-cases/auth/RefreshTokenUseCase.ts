/**
 * RefreshTokenUseCase
 * Spec 002 - Auth RBAC
 * R-006: rotación de refresh tokens con detección de reuso.
 * Si se presenta un token ya rotado, se revoca toda la familia de sesiones.
 */

import type {
  AuthTokens,
  ISessionRepository,
  ITokenService,
  IUserRepository,
  TokenPayload,
} from '../../../domain/interfaces/IAuthServices.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { hashToken } from '../../../shared/utils/hashToken.js';
import { defaultRefreshGraceStore, type RefreshGraceStore } from './RefreshGraceStore.js';

export interface RefreshTokenInput {
  refreshToken: string;
  ipAddress?: string;
  userAgent?: string | undefined;
}

export interface RefreshTokenOutput {
  user?: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    mustChangePassword: boolean;
    roles: string[];
  };
  tokens: AuthTokens;
}

export class RefreshTokenUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly tokenService: ITokenService,
    private readonly sessionRepository: ISessionRepository,
    private readonly auditService?: AuditService,
    private readonly graceStore: RefreshGraceStore = defaultRefreshGraceStore,
  ) {}

  async execute(input: RefreshTokenInput): Promise<RefreshTokenOutput> {
    // 1. Verificar firma del refresh token
    const payload = this.tokenService.verifyRefreshToken(input.refreshToken);

    if (!payload) {
      throw new Error('Invalid or expired refresh token');
    }

    const oldTokenHash = hashToken(input.refreshToken);

    // 2. Ventana de gracia idempotente de 15 s ante pérdida transitoria de respuesta
    const graceHit = this.graceStore.getGraceEntry(oldTokenHash);
    if (graceHit) {
      return graceHit;
    }

    // 3. Deduplicación in-flight por oldTokenHash (evita colisiones simultáneas en el CAS)
    return this.graceStore.runInFlight(oldTokenHash, async () => {
      const insideGraceHit = this.graceStore.getGraceEntry(oldTokenHash);
      if (insideGraceHit) {
        return insideGraceHit;
      }
      return this.executeRotation(input, payload, oldTokenHash);
    });
  }

  private async handleReuseDetected(
    sessionId: string,
    familyId: string,
    payload: TokenPayload,
    input: RefreshTokenInput,
  ): Promise<never> {
    this.graceStore.purgeByFamilyId(familyId);
    const revokedCount = await this.sessionRepository.revokeFamily(familyId);
    await this.auditService?.record({
      action: 'auth.refresh.reuse_detected',
      entity: 'session',
      entityId: sessionId,
      actorUserId: payload.userId,
      actorUsername: payload.username,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      newData: {
        familyId,
        revokedSessions: revokedCount,
      },
    });
    throw new Error('Session revoked due to token reuse');
  }

  private async executeRotation(
    input: RefreshTokenInput,
    payload: TokenPayload,
    oldTokenHash: string,
  ): Promise<RefreshTokenOutput> {
    // Buscar sesión activa (revokedAt: null) por hash
    const session = await this.sessionRepository.findByTokenHash(input.refreshToken);

    if (!session) {
      const lateGraceHit = this.graceStore.getGraceEntry(oldTokenHash);
      if (lateGraceHit) {
        return lateGraceHit;
      }

      // R-006 / RFC 9700: token ya rotado fuera de ventana de gracia → reuso detectado → revocar familia
      const revoked = await this.sessionRepository.findRevokedByTokenHash(input.refreshToken);
      if (revoked) {
        return this.handleReuseDetected(revoked.id, revoked.familyId, payload, input);
      }
      throw new Error('Session not found');
    }

    if (session.revokedAt) {
      const lateGraceHit = this.graceStore.getGraceEntry(oldTokenHash);
      if (lateGraceHit) {
        return lateGraceHit;
      }
      return this.handleReuseDetected(session.id, session.familyId, payload, input);
    }

    if (session.expiresAt < new Date()) {
      await this.sessionRepository.deleteByToken(input.refreshToken);
      throw new Error('Session expired');
    }

    // Obtener usuario con roles actualizados
    const userWithRoles = await this.userRepository.findByIdWithRoles(payload.userId);

    if (!userWithRoles || !userWithRoles.isActive) {
      throw new Error('Invalid or expired refresh token');
    }

    // Generar NUEVO par de tokens (rotación)
    const tokenPayload = {
      userId: userWithRoles.id,
      username: userWithRoles.username,
      email: userWithRoles.email,
      roles: userWithRoles.roles.map((r) => r.role.name),
    };

    const newAccessToken = this.tokenService.generateAccessToken(tokenPayload);
    const newRefreshToken = this.tokenService.generateRefreshToken(tokenPayload);

    // Rotar atómicamente en $transaction cuando el repositorio implemente CAS transaccional
    if (typeof this.sessionRepository.rotateSession === 'function') {
      const rotated = await this.sessionRepository.rotateSession({
        oldSessionId: session.id,
        userId: userWithRoles.id,
        token: newRefreshToken,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt: session.expiresAt,
        familyId: session.familyId,
      });

      if (!rotated) {
        const casGraceHit = this.graceStore.getGraceEntry(oldTokenHash);
        if (casGraceHit) {
          return casGraceHit;
        }
        return this.handleReuseDetected(session.id, session.familyId, payload, input);
      }
    } else {
      await this.sessionRepository.revoke(session.id);
      await this.sessionRepository.create({
        userId: userWithRoles.id,
        token: newRefreshToken,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt: session.expiresAt,
        familyId: session.familyId,
      });
    }

    const output: RefreshTokenOutput = {
      user: {
        id: userWithRoles.id.toString(),
        username: userWithRoles.username,
        email: userWithRoles.email,
        fullName: userWithRoles.fullName,
        mustChangePassword: userWithRoles.mustChangePassword ?? false,
        roles: userWithRoles.roles.map((r) => r.role.name),
      },
      tokens: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: 900,
      },
    };

    // Guardar en ventana de gracia únicamente tras rotación exitosa
    this.graceStore.saveGraceEntry({
      oldTokenHash,
      familyId: session.familyId,
      userId: userWithRoles.id,
      result: output,
    });

    await this.auditService?.record({
      action: 'auth.refresh.rotated',
      entity: 'session',
      entityId: session.id,
      actorUserId: userWithRoles.id,
      actorUsername: userWithRoles.username,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      newData: { tokenHash: `${hashToken(newRefreshToken).slice(0, 8)}…` },
    });

    return output;
  }
}
