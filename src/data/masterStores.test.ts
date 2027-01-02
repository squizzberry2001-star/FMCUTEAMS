import { describe, expect, it } from 'vitest';
import {
  extractTrailingBranchNumber,
  findMasterStoreByCodeOrName,
  getMasterStores,
  isSamePersonName,
  normalizeStoreCode,
  normalizeStoreNameForCompare,
} from './masterStoresData';

describe('master store data', () => {
  it('ships a non-trivial master list with unique store codes', () => {
    const stores = getMasterStores();
    expect(stores.length).toBeGreaterThan(400);
    const codes = stores.map((s) => String(s.code).toUpperCase());
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('findMasterStoreByCodeOrName', () => {
  const stores = getMasterStores();

  it('finds every store by its exact code', () => {
    for (const store of stores.slice(0, 50)) {
      expect(findMasterStoreByCodeOrName(store.code)?.code).toBe(store.code);
    }
  });

  it('finds a store by its exact name (case/space insensitive)', () => {
    const store = stores.find((s) => s.name && s.name.length > 6)!;
    const query = `  ${store.name.toLowerCase().replace(/ /g, '  ')} `;
    const hit = findMasterStoreByCodeOrName(query);
    expect(hit?.name.toUpperCase().replace(/\s+/g, ' ')).toBe(store.name.toUpperCase().replace(/\s+/g, ' '));
  });

  it('finds a store by explicit "(CODE)" marker in agenda text', () => {
    const store = stores[10];
    expect(findMasterStoreByCodeOrName(`Visit Toko Apa Saja (${store.code})`)?.code).toBe(store.code);
  });

  it.each(['OFF', 'Libur', 'CUTI', 'Sakit', 'WFH', 'Town Hall', 'FMCU Meeting', 'Belum Ditentukan', '', '   '])(
    'never maps non-store text %j to a physical store',
    (text) => {
      expect(findMasterStoreByCodeOrName(text)).toBeNull();
    }
  );

  it('returns null for null/undefined', () => {
    expect(findMasterStoreByCodeOrName(null)).toBeNull();
    expect(findMasterStoreByCodeOrName(undefined)).toBeNull();
  });

  it('never mutates a numbered branch into its base branch', () => {
    // Regression guard: "X 2" must never resolve to the store named "X" (or vice-versa).
    for (const store of stores) {
      const num = extractTrailingBranchNumber(store.name);
      if (!num) continue;
      const base = store.name.replace(new RegExp(`[\\s-]+${num}$`), '').trim();
      const hit = findMasterStoreByCodeOrName(store.name);
      expect(hit?.code).toBe(store.code);
      const baseHit = findMasterStoreByCodeOrName(base);
      if (baseHit) expect(extractTrailingBranchNumber(baseHit.name)).toBe('');
    }
  });
});

describe('name helpers', () => {
  it('extractTrailingBranchNumber reads the branch number', () => {
    expect(extractTrailingBranchNumber('KEMANG 2')).toBe('2');
    expect(extractTrailingBranchNumber('CONDET')).toBe('');
    expect(extractTrailingBranchNumber('BDG SURYA SUMANTRI (3013) - Bandung')).toBe('');
  });

  it('normalizeStoreNameForCompare strips agenda prefixes and codes', () => {
    expect(normalizeStoreNameForCompare('Visit Toko: Familymart Gandaria City (3013) - Jakarta')).toBe('familymart gandaria city');
    expect(normalizeStoreNameForCompare('Toko Belum Ditentukan')).toBe('');
    expect(normalizeStoreNameForCompare('')).toBe('');
  });

  it('normalizeStoreCode is stable for numeric and string input', () => {
    expect(normalizeStoreCode(555)).toBe(normalizeStoreCode('555'));
    expect(normalizeStoreCode(null)).toBe('');
  });

  it('isSamePersonName ignores case and extra spaces', () => {
    expect(isSamePersonName('Aan Bagus Permana', '  aan   bagus permana ')).toBe(true);
    expect(isSamePersonName('Aan Bagus Permana', 'Bagus Pradika')).toBe(false);
    expect(isSamePersonName('', 'Aan')).toBe(false);
  });
});
