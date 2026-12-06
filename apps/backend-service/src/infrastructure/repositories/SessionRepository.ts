/**
 * SessionRepository Implementation
 * Spec 002 - Auth RBAC
 * Implementa ISessionRepository usando Prisma, con familias de rotación
 * y token_hash (SHA-256) para detección de reuso (R-006).
 */

import type { Session } from '../../domain/entities/Session.js';
import type {
  ISessionRepository,
  RotateSessionInput,
} from '../../domain/interfaces/IAuthServices.js';
import { prisma } from '../../shared/config/prisma.js';
import { hashToken } from '../../shared/utils/hashToken.js';

export class SessionRepository implements ISessionRepository {
  async create(data: {
    userId: bigint;
    token: string;
    ipAddress?: string;
    userAgent?: string;
    expiresAt: Date;
    familyId?: string;
  }): Promise<Session> {
    // biome-ignore lint/suspicious/noExplicitAny: construcción condicional de payload Prisma con exactOptionalPropertyTypes
    const createData: any = {
      userId: data.userId,
      token: data.token,
      tokenHash: hashToken(data.token),
      expiresAt: data.expiresAt,
    };
    if (data.ipAddress) createData.ipAddress = data.ipAddress;
    if (data.userAgent) createData.userAgent = data.userAgent;
    if (data.familyId) createData.familyId = data.familyId;

    return prisma.session.create({
      data: createData,
    });
  }

  async rotateSession(data: RotateSessionInput): Promise<Session | null> {
    return prisma.$transaction(async (tx) => {
      const revoked = await tx.session.updateMany({
        where: { id: data.oldSessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (revoked.count !== 1) {
        return null;
      }

      // biome-ignore lint/suspicious/noExplicitAny: construcción condicional de payload Prisma con exactOptionalPropertyTypes
      const createData: any = {
        userId: data.userId,
        token: data.token,
        tokenHash: hashToken(data.token),
        expiresAt: data.expiresAt,
        familyId: data.familyId,
      };
      if (data.ipAddress) createData.ipAddress = data.ipAddress;
      if (data.userAgent) createData.userAgent = data.userAgent;

      return tx.session.create({
        data: createData,
      });
    });
  }

  async findByToken(token: string): Promise<Session | null> {
    return prisma.session.findUnique({
      where: { token },
    });
  }

  async findByTokenHash(token: string): Promise<Session | null> {
    return prisma.session.findFirst({
      where: { tokenHash: hashToken(token), revokedAt: null },
    });
  }

  async findRevokedByTokenHash(token: string): Promise<Session | null> {
    return prisma.session.findFirst({
      where: { tokenHash: hashToken(token), revokedAt: { not: null } },
    });
  }

  async revoke(id: string): Promise<void> {
    await prisma.session.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFamily(familyId: string): Promise<number> {
    const result = await prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  async revokeAllForUser(userId: bigint): Promise<number> {
    const result = await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  async deleteByToken(token: string): Promise<void> {
    await prisma.session.delete({
      where: { token },
    });
  }

  async deleteExpired(): Promise<number> {
    const result = await prisma.session.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });

    return result.count;
  }
}
