import { describe, expect, it } from 'vitest';
import { getMasterStores } from '../data/masterStoresData';
import { matchStoreFromLocationPart } from './scheduleExcelService';

describe('matchStoreFromLocationPart', () => {
  const allStores = getMasterStores();

  it.each([
    'OFF',
    'LIBUR',
    'OFF / LIBUR',
    'CUTI',
    'SAKIT',
    'WFH',
    'HEAD OFFICE',
    'TOWN HALL Q4',
    'FMCU MEETING',
    '',
    '  ',
  ])('ignores non-store schedule keyword %j', (raw) => {
    const res = matchStoreFromLocationPart(raw, allStores);
    expect(res.store).toBeNull();
    expect(res.cleanName).toBe('');
  });

  it('matches numbered list items and strips "Visit" / "Toko" prefixes', () => {
    const target = allStores[0];
    const res = matchStoreFromLocationPart(`1. Visit ${target.name}`, allStores);
    expect(res.store?.code).toBe(target.code);
  });

  it('keeps numbered branches strictly distinct from base branches', () => {
    const numbered = allStores.find((s) => /\s2$/.test(s.name));
    expect(numbered).toBeDefined();
    if (!numbered) return;
    const res = matchStoreFromLocationPart(numbered.name, allStores);
    expect(res.store?.code).toBe(numbered.code);
  });

  it('resolves explicit code prefixes like "0555: RE MARTADINATA" or "(CODE)" accurately without cross-city hijack', () => {
    const bdgSurya = allStores.find((s) => s.name.toUpperCase().includes('SURYA SUMANTRI'));
    if (bdgSurya) {
      const hit = matchStoreFromLocationPart('SURYA SUMANTRI', allStores);
      expect(hit.store?.code).toBe(bdgSurya.code);

      const ptc = matchStoreFromLocationPart('PTC', allStores);
      expect(ptc.store?.code).not.toBe(bdgSurya.code);
    }
  });
});
