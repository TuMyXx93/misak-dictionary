import { Readable } from 'node:stream';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { AppError, RangeNotSatisfiableError } from '../../shared/errors/AppError.js';
import {
  buildContentDispositionAttachment,
  isAllowedMediaStreamMimetype,
  sendMediaStreamError,
  sendMediaStreamResponse,
} from './sendMediaStream.js';

function createMockReply() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown;

  const reply = {
    header: vi.fn((name: string, val: string) => {
      headers[name] = val;
      return reply;
    }),
    code: vi.fn((code: number) => {
      statusCode = code;
      return reply;
    }),
    send: vi.fn((payload?: unknown) => {
      body = payload;
      return reply;
    }),
  };

  return {
    reply: reply as unknown as FastifyReply,
    getHeaders: () => headers,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('sendMediaStream helpers (Spec 023 R-003)', () => {
  it('valida estrictamente la lista blanca cerrada de 10 MIMEs', () => {
    expect(isAllowedMediaStreamMimetype('image/webp')).toBe(true);
    expect(isAllowedMediaStreamMimetype('AUDIO/MPEG; charset=binary')).toBe(true);
    expect(isAllowedMediaStreamMimetype('image/svg+xml')).toBe(false);
    expect(isAllowedMediaStreamMimetype('text/html')).toBe(false);
    expect(isAllowedMediaStreamMimetype('application/javascript')).toBe(false);
  });

  it('sanea Content-Disposition eliminando saltos, comillas, barras, punto y coma y acotando longitud', () => {
    const dirty = buildContentDispositionAttachment({
      uuid: 'u-1',
      originalName: `../../"evil";name\r\n\u0007_${'a'.repeat(220)}.mp3`,
    });
    expect(dirty).toMatch(/^attachment; filename="[^"]+"$/);
    expect(dirty).not.toContain('\r');
    expect(dirty).not.toContain('\n');
    expect(dirty).not.toContain('/');
    expect(dirty).not.toContain('\\');
    expect(dirty).not.toContain('; name');
    expect(dirty.endsWith('.mp3"')).toBe(true);
    const filename = dirty.slice('attachment; filename="'.length, -1);
    expect(filename.length).toBeLessThanOrEqual(180);
  });

  it('degrada de forma segura MIMEs heredados fuera de lista blanca (SVG/HTML) forzando attachment, CSP sandbox y nosniff', () => {
    const { reply, getHeaders, getStatus } = createMockReply();

    sendMediaStreamResponse(
      reply,
      {
        stream: Readable.from(['<svg></svg>']),
        totalBytes: 11,
        start: 0,
        end: 10,
        contentLength: 11,
        isPartial: false,
      },
      {
        uuid: 'u-legacy-svg',
        originalName: 'legacy.svg',
        estado: 'ratificado',
        mimetype: 'image/svg+xml',
      },
      false,
    );

    const headers = getHeaders();
    expect(getStatus()).toBe(200);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Content-Type']).toBe('application/octet-stream');
    expect(headers['Content-Security-Policy']).toBe("default-src 'none'; sandbox");
    expect(headers['Cache-Control']).toBe('private, no-store');
    expect(headers['Content-Disposition']).toBe('attachment; filename="legacy.svg"');
  });

  it('sendMediaStreamError fija siempre X-Content-Type-Options: nosniff y Cache-Control: no-store', () => {
    const mockReq = { log: { error: vi.fn() } } as unknown as FastifyRequest;

    const r416 = createMockReply();
    sendMediaStreamError(mockReq, r416.reply, new RangeNotSatisfiableError(500));
    expect(r416.getStatus()).toBe(416);
    expect(r416.getHeaders()['X-Content-Type-Options']).toBe('nosniff');
    expect(r416.getHeaders()['Cache-Control']).toBe('no-store');

    const r404 = createMockReply();
    sendMediaStreamError(mockReq, r404.reply, new AppError('No encontrado', 404));
    expect(r404.getStatus()).toBe(404);
    expect(r404.getHeaders()['X-Content-Type-Options']).toBe('nosniff');
    expect(r404.getHeaders()['Cache-Control']).toBe('no-store');

    const r500 = createMockReply();
    sendMediaStreamError(mockReq, r500.reply, new Error('Unexpected'));
    expect(r500.getStatus()).toBe(500);
    expect(r500.getHeaders()['X-Content-Type-Options']).toBe('nosniff');
    expect(r500.getHeaders()['Cache-Control']).toBe('no-store');
  });
});
