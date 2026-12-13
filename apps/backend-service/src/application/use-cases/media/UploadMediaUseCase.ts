import { randomUUID } from 'node:crypto';
import type {
  CreateMedioVariantePayload,
  MedioCultural,
  PropositoMedio,
  TipoMedio,
} from '../../../domain/entities/MedioCultural.js';
import {
  isPropositoValido,
  isTipoMedioValido,
  MAX_SIZE_AUDIO_BYTES,
  MAX_SIZE_DOCUMENTO_BYTES,
  MAX_SIZE_IMAGEN_BYTES,
  MAX_SIZE_MODELO_3D_BYTES,
  resolveMaxVideoUploadBytes,
} from '../../../domain/entities/MedioCultural.js';
import type { IMedioCulturalRepository } from '../../../domain/interfaces/IMedioCulturalRepository.js';
import type { AuditService } from '../../../shared/audit/AuditService.js';
import { env } from '../../../shared/config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';
import {
  type IImageProcessingService,
  ImageProcessingService,
} from '../../../shared/media/ImageProcessingService.js';
import type { IStorageService } from '../../../shared/storage/storage.service.js';
import { validateMediaFile } from '../../../shared/validation/magic-byte-validator.js';

export interface UploadMediaInput {
  fileBuffer: Buffer;
  originalFilename: string;
  declaredMimetype: string;
  tipo: TipoMedio;
  proposito: PropositoMedio;
  sentidoId?: bigint | null | undefined;
  formaId?: bigint | null | undefined;
  campoSemanticoId?: bigint | null | undefined;
  subcampoSemanticoId?: bigint | null | undefined;
  microcampoId?: bigint | null | undefined;
  hablanteAutor?: string | null | undefined;
  varianteDialectal?: string | null | undefined;
  descripcionEspanol?: string | null | undefined;
  descripcionNamtrik?: string | null | undefined;
  licenciaComunitaria?: string | undefined;
  altText?: string | null | undefined;
  consentimientoComunitario?: boolean | undefined;
  consentimientoVerificado?: boolean | undefined;
  duracionSegundos?: number | null | undefined;
  anchoPx?: number | null | undefined;
  altoPx?: number | null | undefined;
  posterUuid?: string | null | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  userId?: bigint | null | undefined;
  actorUsername?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

const EXTENSION_MAP: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
};

const CONTROL_CHAR_PATTERN = /[\p{Cc}\p{Cf}]/u;

function assertSafeOriginalFilename(filename: string): string {
  const trimmed = (filename ?? '').trim();
  if (
    !trimmed ||
    CONTROL_CHAR_PATTERN.test(trimmed) ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..')
  ) {
    throw new AppError('Nombre de archivo inválido o inseguro', 400);
  }
  return trimmed;
}

export class UploadMediaUseCase {
  constructor(
    private readonly mediaRepository: IMedioCulturalRepository,
    private readonly storageService: IStorageService,
    private readonly imageProcessingService: IImageProcessingService = new ImageProcessingService(),
    private readonly auditService?: AuditService,
    private readonly maxVideoUploadMb: number = env.MAX_VIDEO_UPLOAD_MB,
  ) {}

  async execute(input: UploadMediaInput): Promise<MedioCultural> {
    const safeOriginalFilename = assertSafeOriginalFilename(input.originalFilename);

    // 1. Validar tipo y propósito
    if (!isTipoMedioValido(input.tipo)) {
      throw new AppError(`Tipo de medio inválido: ${input.tipo}`, 400);
    }
    if (!isPropositoValido(input.proposito)) {
      throw new AppError(`Propósito de medio inválido: ${input.proposito}`, 400);
    }

    // 2. Validar límite de tamaño según tipo de medio
    if (input.tipo === 'audio' && input.fileBuffer.length > MAX_SIZE_AUDIO_BYTES) {
      throw new AppError(
        `El archivo de audio excede el tamaño máximo permitido de 10 MB (${(input.fileBuffer.length / (1024 * 1024)).toFixed(2)} MB)`,
        400,
      );
    }
    if (input.tipo === 'imagen' && input.fileBuffer.length > MAX_SIZE_IMAGEN_BYTES) {
      throw new AppError(
        `El archivo de imagen excede el tamaño máximo permitido de 10 MB (${(input.fileBuffer.length / (1024 * 1024)).toFixed(2)} MB)`,
        400,
      );
    }
    const maxVideoBytes = resolveMaxVideoUploadBytes(this.maxVideoUploadMb);
    if (input.tipo === 'video' && input.fileBuffer.length > maxVideoBytes) {
      const maxVideoMb = Math.round(maxVideoBytes / (1024 * 1024));
      throw new AppError(
        `El archivo de video excede el tamaño máximo permitido de ${maxVideoMb} MB (${(input.fileBuffer.length / (1024 * 1024)).toFixed(2)} MB)`,
        400,
      );
    }
    if (input.tipo === 'documento' && input.fileBuffer.length > MAX_SIZE_DOCUMENTO_BYTES) {
      throw new AppError(
        `El archivo de documento excede el tamaño máximo permitido de 25 MB (${(input.fileBuffer.length / (1024 * 1024)).toFixed(2)} MB)`,
        400,
      );
    }
    if (input.tipo === 'modelo_3d' && input.fileBuffer.length > MAX_SIZE_MODELO_3D_BYTES) {
      throw new AppError(
        `El archivo de modelo 3D excede el tamaño máximo permitido de 50 MB (${(input.fileBuffer.length / (1024 * 1024)).toFixed(2)} MB)`,
        400,
      );
    }

    // 3. Validar Magic Bytes de cabecera binaria
    const validation = validateMediaFile(input.fileBuffer, input.declaredMimetype, input.tipo);
    if (!validation.isValid || !validation.detectedMimetype) {
      throw new AppError(
        validation.error || 'Tipo de archivo no permitido o cabecera binaria corrupta',
        400,
      );
    }

    let detectedMimetype = validation.detectedMimetype;
    let payloadBuffer = input.fileBuffer;
    let resolvedAnchoPx = input.anchoPx ?? null;
    let resolvedAltoPx = input.altoPx ?? null;
    let processedVariants: Awaited<
      ReturnType<IImageProcessingService['processUploadedImage']>
    >['variants'] = [];

    if (input.tipo === 'imagen') {
      const processed = await this.imageProcessingService.processUploadedImage(
        input.fileBuffer,
        detectedMimetype,
      );
      payloadBuffer = processed.original.buffer;
      detectedMimetype = processed.original.mimeType;
      resolvedAnchoPx = processed.original.anchoPx;
      resolvedAltoPx = processed.original.altoPx;
      processedVariants = processed.variants;
    }

    const extension = EXTENSION_MAP[detectedMimetype];
    if (!extension) {
      throw new AppError(`Tipo MIME no permitido para almacenamiento: ${detectedMimetype}`, 400);
    }
    const uuid = randomUUID();
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const objectKeyPrefix = `media/${input.tipo}/${year}/${month}/${uuid}`;
    const originalObjectKey = `${objectKeyPrefix}/original.${extension}`;

    // 4. Resolver y validar coherencia sentidoId <-> formaId
    let resolvedSentidoId = input.sentidoId ?? null;
    if (input.formaId != null && this.mediaRepository.findSentidoIdByFormaId) {
      const parentSentidoId = await this.mediaRepository.findSentidoIdByFormaId(input.formaId);
      if (parentSentidoId === null) {
        throw new AppError('La forma léxica seleccionada no existe', 400);
      }
      if (resolvedSentidoId !== null && parentSentidoId !== resolvedSentidoId) {
        throw new AppError('La forma léxica seleccionada no pertenece al sentido indicado', 400);
      }
      if (resolvedSentidoId === null) {
        resolvedSentidoId = parentSentidoId;
      }
    }

    // 5. Subir original + variantes al almacenamiento agnóstico (con rollback ante fallo parcial)
    const uploadedKeys: string[] = [];
    const variantRecords: CreateMedioVariantePayload[] = [];
    let savedOriginal: Awaited<ReturnType<IStorageService['putObject']>>;

    try {
      savedOriginal = await this.storageService.putObject({
        objectKey: originalObjectKey,
        buffer: payloadBuffer,
        mimeType: detectedMimetype,
      });
      uploadedKeys.push(savedOriginal.objectKey);

      for (const variant of processedVariants) {
        const variantKey = `${objectKeyPrefix}/${variant.perfil}.webp`;
        const savedVariant = await this.storageService.putObject({
          objectKey: variantKey,
          buffer: variant.buffer,
          mimeType: variant.mimeType,
          cacheControl: 'public, max-age=31536000, immutable',
        });
        uploadedKeys.push(savedVariant.objectKey);
        variantRecords.push({
          perfil: variant.perfil,
          formato: variant.formato,
          objectKey: savedVariant.objectKey,
          mimeType: variant.mimeType,
          anchoPx: variant.anchoPx,
          altoPx: variant.altoPx,
          sizeBytes: savedVariant.sizeBytes,
          hashSha256: variant.hashSha256,
        });
      }
    } catch (storageError) {
      if (uploadedKeys.length > 0) {
        await this.storageService.deleteObjects(uploadedKeys).catch(() => undefined);
      }
      throw storageError;
    }

    const createPayload = {
      uuid,
      sentidoId: resolvedSentidoId,
      formaId: input.formaId ?? null,
      campoSemanticoId: input.campoSemanticoId ?? null,
      subcampoSemanticoId: input.subcampoSemanticoId ?? null,
      microcampoId: input.microcampoId ?? null,
      tipo: input.tipo,
      proposito: input.proposito,
      filename: savedOriginal.objectKey,
      originalName: safeOriginalFilename,
      mimetype: detectedMimetype,
      sizeBytes: BigInt(savedOriginal.sizeBytes),
      hashSha256: savedOriginal.hashSha256,
      duracionSegundos: input.duracionSegundos ?? null,
      anchoPx: resolvedAnchoPx,
      altoPx: resolvedAltoPx,
      posterUuid: input.posterUuid ?? null,
      metadata: input.metadata,
      estado: 'borrador' as const,
      hablanteAutor: input.hablanteAutor ?? null,
      varianteDialectal: input.varianteDialectal ?? null,
      descripcionEspanol: input.descripcionEspanol ?? null,
      descripcionNamtrik: input.descripcionNamtrik ?? null,
      licenciaComunitaria:
        input.licenciaComunitaria ?? 'Propiedad Intelectual Colectiva del Pueblo Misak',
      altText: input.altText?.trim() ? input.altText.trim() : null,
      consentimientoComunitario: input.consentimientoComunitario ?? false,
      consentimientoVerificado: input.consentimientoVerificado ?? false,
      subidoPorId: input.userId ?? null,
      variantes: variantRecords,
    };

    const buildAuditData = (medio: MedioCultural) => ({
      action: 'MEDIA_UPLOAD',
      entity: 'medios_culturales',
      entityId: medio.id.toString(),
      actorUserId: input.userId ?? undefined,
      actorUsername: input.actorUsername,
      newData: {
        uuid: medio.uuid,
        tipo: medio.tipo,
        proposito: medio.proposito,
        estado: medio.estado,
        variantesCount: variantRecords.length,
        sentidoId: medio.sentidoId?.toString() ?? null,
        formaId: medio.formaId?.toString() ?? null,
      },
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    // 6. Crear registro en BD + AuditLog en una sola transacción; limpiar objetos físicos si falla
    try {
      if (this.mediaRepository.withTransaction) {
        return await this.mediaRepository.withTransaction(async (txRepo, txClient) => {
          const medio = await txRepo.create(createPayload);
          if (this.auditService) {
            await this.auditService.recordInTx(
              txClient as Parameters<AuditService['recordInTx']>[0],
              buildAuditData(medio),
            );
          }
          return medio;
        });
      }

      const medio = await this.mediaRepository.create(createPayload);
      if (this.auditService) {
        await this.auditService.record(buildAuditData(medio));
      }
      return medio;
    } catch (error) {
      await this.storageService.deleteObjects(uploadedKeys).catch(() => undefined);
      throw error;
    }
  }
}
