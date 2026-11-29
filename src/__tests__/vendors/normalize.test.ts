import { describe, expect, it } from '@jest/globals';

import { toAddress as toAddr } from '../../services/vendors/normalize';
describe('saved addresses show their real text (1.1)', () => {
  it('uses the tag and the address text, never "Address 1"', () => {
    expect(toAddr({ id: 'a1', tag: 'Home', address: 'Flat 4B, Rose Apartments, Indiranagar, Bengaluru' })).toEqual({ id: 'a1', label: 'Home', line: 'Flat 4B, Rose Apartments, Indiranagar, Bengaluru' });
    const gen = toAddr({ id: 'a2', label: 'Address 2', flatNo: '12', building: 'Sky Towers', area: 'HSR Layout', city: 'Bengaluru' });
    expect(gen?.label).toBe('12');
    expect(gen?.line).toBe('12, Sky Towers, HSR Layout, Bengaluru');
  });
  it('falls back to any address-like text when the field names are unknown', () => {
    const a = toAddr({ id: 'a3', weirdField: '221B Baker Street, Marylebone, London', phoneNumber: '9999999999' });
    expect(a?.line).toBe('221B Baker Street, Marylebone, London');
  });
});

describe('toProduct uses the SPIN id Swiggy update_cart needs', () => {
  it('prefers spinId over skuId', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { toProduct } = require('../../services/vendors/normalize');
    expect(toProduct({ spinId: 'SPIN1', skuId: 'SKU1', name: 'Milk' }).skuId).toBe('SPIN1');
  });
});
