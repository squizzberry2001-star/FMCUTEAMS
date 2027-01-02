import { describe, expect, it } from 'vitest';
import { isSamePersonName, normalizePersonName } from './personNameUtils';

describe('personNameUtils', () => {
  it('strips parenthetical annotations and punctuation', () => {
    expect(normalizePersonName('M. Ghifary (Bestie Bandung)')).toBe('m ghifary');
  });

  it('matches abbreviated first-name initials when surname matches', () => {
    expect(isSamePersonName('M Ghifary', 'Muhammad Ghifary')).toBe(true);
    expect(isSamePersonName('Ahmad F.', 'Ahmad Fauzi')).toBe(true);
  });

  it('matches 3-word vs 2-word variations of the same employee', () => {
    expect(isSamePersonName('Seftiana Putri', 'Seftiana Putri Rahmawati')).toBe(true);
  });

  it('rejects distinct employees who only share a short token', () => {
    expect(isSamePersonName('Aan Bagus Permana', 'Bagus Pradika')).toBe(false);
    expect(isSamePersonName('Muhammad Fikri', 'Muhammad Ghifary')).toBe(false);
  });
});
