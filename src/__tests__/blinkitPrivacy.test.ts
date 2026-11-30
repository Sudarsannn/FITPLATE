import { describe, expect, it } from '@jest/globals';

import { createStorageService } from '../services/storage/storageService';

describe('Blinkit login stays out of exports', () => {
  it('exportAll skips fitplate.blinkit.* keys', async () => {
    const mem = new Map<string, string>([
      ['fitplate.blinkit.session.v1', JSON.stringify({ accessToken: 'secret', authKey: 'k' })],
      ['fitplate.other.v1', JSON.stringify({ version: 1, data: { a: 1 } })],
    ]);
    const kv: any = { getItem: async (k: string) => mem.get(k) ?? null, setItem: async () => {}, removeItem: async () => {}, getAllKeys: async () => [...mem.keys()], multiRemove: async () => {} };
    const out = JSON.stringify(await createStorageService(kv).exportAll());
    expect(out).not.toContain('secret');
    expect(out).not.toContain('accessToken');
    expect(out).toContain('fitplate.other.v1');
  });
});
