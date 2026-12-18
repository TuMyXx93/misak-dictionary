import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { getEffectiveClientIp, parseValidatedClientIp } from '../../shared/http/clientIp.js';
import {
  createEdgeProxyGuard,
  EDGE_CLIENT_IP_HEADER,
  EDGE_SECRET_HEADER,
  extractPathname,
  isEdgeProtectedPath,
  isValidEdgeSecret,
} from './edgeProxyGuard.js';

const VALID_SECRET = 'edge-secret-de-prueba-con-al-menos-32-chars';

describe('edgeProxyGuard & clientIp (Spec 018 T-015 / R-010)', () => {
  it('parseValidatedClientIp valida IPv4/IPv6 y rechaza listas, puertos o arreglos', () => {
    expect(parseValidatedClientIp('190.10.20.30')).toBe('190.10.20.30');
    expect(parseValidatedClientIp('  2001:db8::1  ')).toBe('2001:db8::1');
    expect(parseValidatedClientIp('190.10.20.30, 10.0.0.1')).toBeNull();
    expect(parseValidatedClientIp('190.10.20.30:8080')).toBeNull();
    expect(parseValidatedClientIp(['190.10.20.30'])).toBeNull();
    expect(parseValidatedClientIp('not-an-ip')).toBeNull();
    expect(parseValidatedClientIp(undefined)).toBeNull();
  });

  it('extractPathname e isEdgeProtectedPath eximen GET/HEAD /health y protegen /api, /auth y /health/ready', () => {
    expect(extractPathname('/health/ready?probe=1')).toBe('/health/ready');
    expect(isEdgeProtectedPath('/health', 'GET')).toBe(false);
    expect(isEdgeProtectedPath('/health', 'HEAD')).toBe(false);
    expect(isEdgeProtectedPath('/health/ready', 'GET')).toBe(true);
    expect(isEdgeProtectedPath('/api/dictionary/words/search', 'GET')).toBe(true);
    expect(isEdgeProtectedPath('/auth/login', 'POST')).toBe(true);
    expect(isEdgeProtectedPath('/', 'GET')).toBe(false);
  });

  it('isValidEdgeSecret verifica longitud antes de timingSafeEqual sin lanzar RangeError', () => {
    expect(isValidEdgeSecret(undefined, VALID_SECRET)).toBe(false);
    expect(isValidEdgeSecret('corto', VALID_SECRET)).toBe(false);
    expect(isValidEdgeSecret(`${VALID_SECRET}extra`, VALID_SECRET)).toBe(false);
    expect(isValidEdgeSecret('edge-secret-incorrecto-con-32-chars-minimo!', VALID_SECRET)).toBe(
      false,
    );
    expect(isValidEdgeSecret(VALID_SECRET, VALID_SECRET)).toBe(true);
  });

  it('cuando EDGE_PROXY_ENFORCE=true rechaza 403 EDGE_PROXY_REQUIRED en rutas protegidas y resuelve IP validada cuando coincide secreto', async () => {
    const app = Fastify();
    app.addHook(
      'onRequest',
      createEdgeProxyGuard({
        getEnforce: () => true,
        getSecret: () => VALID_SECRET,
      }),
    );

    app.get('/health', async (req) => ({ ip: req.ip }));
    app.get('/health/ready', async (req) => ({
      ip: req.ip,
      effectiveClientIp: getEffectiveClientIp(req),
    }));
    app.get('/api/dictionary/ping', async (req) => ({
      ip: req.ip,
      effectiveClientIp: getEffectiveClientIp(req),
    }));
    app.post('/auth/login', async (req) => ({ ip: req.ip }));

    await app.ready();

    try {
      // GET y HEAD /health?ping=1 siguen accesibles sin secreto
      const healthRes = await app.inject({
        method: 'GET',
        url: '/health?ping=1',
        remoteAddress: '10.1.1.5',
      });
      expect(healthRes.statusCode).toBe(200);
      expect(JSON.parse(healthRes.payload)).toEqual({ ip: '10.1.1.5' });

      const healthHeadRes = await app.inject({
        method: 'HEAD',
        url: '/health?ping=1',
        remoteAddress: '10.1.1.5',
      });
      expect(healthHeadRes.statusCode).toBe(200);

      // Acceso directo HEAD a /health/ready sin secreto sigue bloqueado con 403
      const readyHeadDirect = await app.inject({
        method: 'HEAD',
        url: '/health/ready',
        remoteAddress: '10.1.1.5',
      });
      expect(readyHeadDirect.statusCode).toBe(403);

      // Acceso directo a /health/ready con secreto de distinta longitud retorna 403, nunca 500 RangeError
      const readyShortSecret = await app.inject({
        method: 'GET',
        url: '/health/ready?full=1',
        headers: {
          [EDGE_SECRET_HEADER]: 'demasiado-corto',
          [EDGE_CLIENT_IP_HEADER]: '190.10.20.30',
        },
      });
      expect(readyShortSecret.statusCode).toBe(403);
      expect(JSON.parse(readyShortSecret.payload)).toMatchObject({
        statusCode: 403,
        code: 'EDGE_PROXY_REQUIRED',
      });

      // Acceso directo a /api/* y /auth/* sin secreto retorna 403
      const apiNoSecret = await app.inject({ method: 'GET', url: '/api/dictionary/ping' });
      expect(apiNoSecret.statusCode).toBe(403);
      expect(JSON.parse(apiNoSecret.payload).code).toBe('EDGE_PROXY_REQUIRED');

      const authNoSecret = await app.inject({ method: 'POST', url: '/auth/login' });
      expect(authNoSecret.statusCode).toBe(403);

      // Secreto válido + IP válida sobrescribe request.ip y effectiveClientIp
      const apiValid = await app.inject({
        method: 'GET',
        url: '/api/dictionary/ping',
        remoteAddress: '10.0.0.1',
        headers: {
          [EDGE_SECRET_HEADER]: VALID_SECRET,
          [EDGE_CLIENT_IP_HEADER]: '190.10.20.30',
        },
      });
      expect(apiValid.statusCode).toBe(200);
      expect(JSON.parse(apiValid.payload)).toEqual({
        ip: '190.10.20.30',
        effectiveClientIp: '190.10.20.30',
      });

      // Secreto válido + IP inválida no sobrescribe request.ip
      const apiInvalidIp = await app.inject({
        method: 'GET',
        url: '/api/dictionary/ping',
        remoteAddress: '10.0.0.2',
        headers: {
          [EDGE_SECRET_HEADER]: VALID_SECRET,
          [EDGE_CLIENT_IP_HEADER]: 'not-valid, 1.2.3.4',
        },
      });
      expect(apiInvalidIp.statusCode).toBe(200);
      expect(JSON.parse(apiInvalidIp.payload)).toEqual({
        ip: '10.0.0.2',
        effectiveClientIp: '10.0.0.2',
      });
    } finally {
      await app.close();
    }
  });

  it('cuando EDGE_PROXY_ENFORCE=false ignora X-Misak-Client-IP falsificado si el secreto no coincide', async () => {
    const app = Fastify();
    app.addHook(
      'onRequest',
      createEdgeProxyGuard({
        getEnforce: () => false,
        getSecret: () => VALID_SECRET,
      }),
    );
    app.get('/api/dictionary/ping', async (req) => ({
      ip: req.ip,
      effectiveClientIp: getEffectiveClientIp(req),
    }));
    await app.ready();

    try {
      const spoofed = await app.inject({
        method: 'GET',
        url: '/api/dictionary/ping',
        remoteAddress: '127.0.0.9',
        headers: {
          [EDGE_CLIENT_IP_HEADER]: '203.0.113.50',
        },
      });
      expect(spoofed.statusCode).toBe(200);
      expect(JSON.parse(spoofed.payload)).toEqual({
        ip: '127.0.0.9',
        effectiveClientIp: '127.0.0.9',
      });
    } finally {
      await app.close();
    }
  });
});
