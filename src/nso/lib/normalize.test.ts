import { describe, expect, it } from 'vitest';
import { isLikelySameStore, msToTimer, normalizeStoreName, storeSimilarity, uid } from './normalize';

describe('normalizeStoreName', () => {
  it('lowercases and strips digits, punctuation, and spaces', () => {
    expect(normalizeStoreName('FamilyMart Gandaria 2!')).toBe('familymartgandaria');
  });

  it('removes diacritics', () => {
    expect(normalizeStoreName('Café Résumé')).toBe('caferesume');
  });

  it('handles empty input', () => {
    expect(normalizeStoreName('')).toBe('');
  });
});

describe('storeSimilarity / isLikelySameStore', () => {
  it('returns 1 for identical normalized names', () => {
    expect(storeSimilarity('Duri Kosambi Raya', 'DURI KOSAMBI RAYA')).toBe(1);
  });

  it('returns 0.92 when one name contains the other', () => {
    expect(storeSimilarity('Pagelarang', 'Pagelarang Setu')).toBe(0.92);
  });

  it('returns 0 when a name is empty', () => {
    expect(storeSimilarity('', 'Gandaria')).toBe(0);
  });

  it('treats unrelated stores as different', () => {
    expect(isLikelySameStore('PTC', 'BDG SURYA SUMANTRI')).toBe(false);
  });

  it('treats near-identical stores as the same', () => {
    expect(isLikelySameStore('Familymart Gandaria', 'FamilyMart Gandaria City')).toBe(true);
  });
});

describe('msToTimer', () => {
  it('formats milliseconds as mm:ss', () => {
    expect(msToTimer(90_500)).toBe('01:30');
    expect(msToTimer(0)).toBe('00:00');
  });

  it('clamps negative values to 00:00', () => {
    expect(msToTimer(-5000)).toBe('00:00');
  });
});

describe('uid', () => {
  it('prefixes ids and produces unique values', () => {
    const a = uid('crew');
    const b = uid('crew');
    expect(a.startsWith('crew_')).toBe(true);
    expect(a).not.toBe(b);
  });
});
