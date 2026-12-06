import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RefreshGraceStore } from './RefreshGraceStore.js';
import type { RefreshTokenOutput } from './RefreshTokenUseCase.js';

function createOutput(suffix: string): RefreshTokenOutput {
  return {
    user: {
      id: '10',
      username: 'editor',
      email: 'editor@misak.edu',
      fullName: 'Editora',
      mustChangePassword: false,
      roles: ['editor'],
    },
    tokens: {
      accessToken: `at-${suffix}`,
      refreshToken: `rt-${suffix}`,
      expiresIn: 900,
    },
  };
}

describe('RefreshGraceStore', () => {
  let currentTime = 1_000;
  let store: RefreshGraceStore;

  beforeEach(() => {
    currentTime = 1_000;
    store = new RefreshGraceStore({
      ttlMs: 15_000,
      maxEntries: 3,
      now: () => currentTime,
    });
  });

  it('deduplica promesas in-flight concurrentes y limpia la entrada al finalizar', async () => {
    const task = vi.fn(async () => createOutput('1'));

    const [resA, resB] = await Promise.all([
      store.runInFlight('hash-1', task),
      store.runInFlight('hash-1', task),
    ]);

    expect(task).toHaveBeenCalledTimes(1);
    expect(resA).toEqual(resB);

    const taskAfter = vi.fn(async () => createOutput('2'));
    const resAfter = await store.runInFlight('hash-1', taskAfter);
    expect(taskAfter).toHaveBeenCalledTimes(1);
    expect(resAfter.tokens.accessToken).toBe('at-2');
  });

  it('elimina la entrada in-flight en finally ante fallo para no bloquear reintentos', async () => {
    const failingTask = vi.fn(async () => {
      throw new Error('P1017');
    });

    await expect(store.runInFlight('hash-err', failingTask)).rejects.toThrow('P1017');
    expect(store.getGraceEntry('hash-err')).toBeNull();

    const recoveryTask = vi.fn(async () => createOutput('recovered'));
    const recovered = await store.runInFlight('hash-err', recoveryTask);
    expect(recoveryTask).toHaveBeenCalledTimes(1);
    expect(recovered.tokens.accessToken).toBe('at-recovered');
  });

  it('retorna el resultado guardado dentro de 15 s y expira exactamente al superar TTL', () => {
    const output = createOutput('grace');
    store.saveGraceEntry({
      oldTokenHash: 'hash-a',
      familyId: 'fam-1',
      userId: 10n,
      result: output,
    });

    currentTime += 14_999;
    expect(store.getGraceEntry('hash-a')).toEqual(output);

    currentTime += 1;
    expect(store.getGraceEntry('hash-a')).toBeNull();
  });

  it('soporta purga inmediata por familyId, por userId y cota maxEntries', () => {
    store.saveGraceEntry({
      oldTokenHash: 'h1',
      familyId: 'fam-1',
      userId: 1n,
      result: createOutput('1'),
    });
    store.saveGraceEntry({
      oldTokenHash: 'h2',
      familyId: 'fam-1',
      userId: 1n,
      result: createOutput('2'),
    });
    store.saveGraceEntry({
      oldTokenHash: 'h3',
      familyId: 'fam-2',
      userId: 2n,
      result: createOutput('3'),
    });

    store.purgeByFamilyId('fam-1');
    expect(store.getGraceEntry('h1')).toBeNull();
    expect(store.getGraceEntry('h2')).toBeNull();
    expect(store.getGraceEntry('h3')).not.toBeNull();

    store.saveGraceEntry({
      oldTokenHash: 'h4',
      familyId: 'fam-3',
      userId: 3n,
      result: createOutput('4'),
    });
    store.saveGraceEntry({
      oldTokenHash: 'h5',
      familyId: 'fam-4',
      userId: 3n,
      result: createOutput('5'),
    });
    store.saveGraceEntry({
      oldTokenHash: 'h6',
      familyId: 'fam-5',
      userId: 4n,
      result: createOutput('6'),
    });

    // maxEntries=3 expulsó h3
    expect(store.getGraceEntry('h3')).toBeNull();

    store.purgeByUserId(3n);
    expect(store.getGraceEntry('h4')).toBeNull();
    expect(store.getGraceEntry('h5')).toBeNull();
    expect(store.getGraceEntry('h6')).not.toBeNull();
  });
});
