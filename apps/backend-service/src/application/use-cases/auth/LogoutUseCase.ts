/**
 * LogoutUseCase
 * Spec 002 - Auth RBAC
 * R-010: cerrar sesión invalidando el refresh token + auditoría del evento.
 */

import type { ISessionRepository } from '../../../domain/interfaces/IAuthServices.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { defaultRefreshGraceStore, type RefreshGraceStore } from './RefreshGraceStore.js';

export interface LogoutInput {
  refreshToken: string;
  ipAddress?: string;
  userAgent?: string | undefined;
}

export class LogoutUseCase {
  constructor(
    private readonly sessionRepository: ISessionRepository,
    private readonly auditService?: AuditService,
    private readonly graceStore: RefreshGraceStore = defaultRefreshGraceStore,
  ) {}

  async execute(input: LogoutInput): Promise<void> {
    // 1. Buscar la sesión (activa, recién rotada o legado)
    const session =
      (await this.sessionRepository.findByTokenHash(input.refreshToken)) ??
      (typeof this.sessionRepository.findRevokedByTokenHash === 'function'
        ? await this.sessionRepository.findRevokedByTokenHash(input.refreshToken)
        : null) ??
      (await this.sessionRepository.findByToken(input.refreshToken));

    if (!session) {
      // Sesión ya no existe, logout exitoso igualmente
      return;
    }

    // 2. Purgar ventana de gracia e invalidar toda la familia de rotación
    this.graceStore.purgeByFamilyId(session.familyId);
    await this.sessionRepository.revokeFamily(session.familyId);

    // R-010: auditar logout
    await this.auditService?.record({
      action: 'auth.logout',
      entity: 'session',
      entityId: session.id,
      actorUserId: session.userId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }
}
