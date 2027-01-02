import { describe, expect, it } from 'vitest';
import {
  buildRoleComposition,
  createBlankReport,
  emptyBehaviorRow,
  makeCrew,
  renameCrewInSpeedGroups,
  roleSlotsForMode,
  sanitizeRoleAssignments,
  syncCrewDependentRows,
} from './reportDefaults';
import { DEFAULT_STORE_PIN, GROUP_MODES } from './types';

describe('roleSlotsForMode / buildRoleComposition', () => {
  it('returns the right slots for each mode', () => {
    expect(roleSlotsForMode(GROUP_MODES[0])).toEqual(['Cashier', 'Support']);
    expect(roleSlotsForMode(GROUP_MODES[1])).toEqual(['Cashier', 'Barista', 'Support']);
    expect(roleSlotsForMode(GROUP_MODES[2])).toEqual(['Cashier', 'Barista', 'Support', 'Support']);
    expect(roleSlotsForMode(GROUP_MODES[3])).toEqual(['Cashier', 'Cashier', 'Barista', 'Support', 'Support']);
  });

  it('falls back to Cashier + Barista + Support for unknown modes', () => {
    expect(roleSlotsForMode('mode tidak dikenal')).toEqual(['Cashier', 'Barista', 'Support']);
  });

  it('builds a label and appends assigned names', () => {
    expect(buildRoleComposition(GROUP_MODES[0])).toBe('1 Cashier + 1 Support');
    expect(buildRoleComposition(GROUP_MODES[0], { Cashier: ['Ani'] })).toBe('1 Cashier + 1 Support\nCashier 1: Ani');
  });
});

describe('sanitizeRoleAssignments', () => {
  it('fills sparse holes with empty strings but keeps slot positions', () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = ['Ani', , 'Citra'] as unknown as string[];
    expect(sanitizeRoleAssignments({ Cashier: sparse }).Cashier).toEqual(['Ani', '', 'Citra']);
  });

  it('trims trailing empty slots and drops empty roles', () => {
    const result = sanitizeRoleAssignments({ Cashier: ['Ani', '', ''], Barista: ['', ''] });
    expect(result.Cashier).toEqual(['Ani']);
    expect(result.Barista).toBeUndefined();
  });

  it('handles undefined input', () => {
    expect(sanitizeRoleAssignments(undefined)).toEqual({});
  });
});

describe('renameCrewInSpeedGroups', () => {
  it('renames a crew across roles case-insensitively and rebuilds derived fields', () => {
    const report = syncCrewDependentRows(createBlankReport('TEST'));
    const group = {
      ...report.speedGroups[0],
      modeLabel: GROUP_MODES[1],
      roleAssignments: { Cashier: ['seftiana'], Barista: ['Budi'] },
    };
    const [renamed] = renameCrewInSpeedGroups([group], 'SEFTIANA', 'SEFTIANA PUTRI', '2027-01-02T00:00:00.000Z');
    expect(renamed.roleAssignments?.Cashier).toEqual(['SEFTIANA PUTRI']);
    expect(renamed.roleAssignments?.Barista).toEqual(['Budi']);
    expect(renamed.teamMembers).toContain('SEFTIANA PUTRI');
    expect(renamed.roleUpdatedAt).toBe('2027-01-02T00:00:00.000Z');
  });

  it('returns the same group objects when nothing matches', () => {
    const report = syncCrewDependentRows(createBlankReport('TEST'));
    const groups = report.speedGroups;
    expect(renameCrewInSpeedGroups(groups, 'TIDAK ADA', 'BARU', 'ts')).toEqual(groups);
  });
});

describe('syncCrewDependentRows', () => {
  it('creates behavior + speed rows for every crew', () => {
    const report = createBlankReport('TEST');
    report.crews = [makeCrew({ id: 'c1', name: 'A' }), makeCrew({ id: 'c2', name: 'B' })];
    const synced = syncCrewDependentRows(report);
    expect(synced.behaviorRows.map((r) => r.crewId)).toEqual(['c1', 'c2']);
    expect(synced.speedRows.map((r) => r.crewId)).toEqual(['c1', 'c2']);
  });

  it('drops orphan rows whose crew no longer exists', () => {
    const report = createBlankReport('TEST');
    report.crews = [makeCrew({ id: 'c1', name: 'A' })];
    report.behaviorRows = [emptyBehaviorRow('c1'), emptyBehaviorRow('ghost')];
    const synced = syncCrewDependentRows(report);
    expect(synced.behaviorRows.map((r) => r.crewId)).toEqual(['c1']);
  });

  it('preserves existing evaluation values across re-sync', () => {
    const report = createBlankReport('TEST');
    report.crews = [makeCrew({ id: 'c1', name: 'A' })];
    const first = syncCrewDependentRows(report);
    first.behaviorRows[0].values.Senyum = 'Y';
    first.speedRows[0].kskTime = '00:45';
    const second = syncCrewDependentRows(first);
    expect(second.behaviorRows[0].values.Senyum).toBe('Y');
    expect(second.speedRows[0].kskTime).toBe('00:45');
  });

  it('is idempotent once normalized', () => {
    const report = createBlankReport('TEST');
    report.crews = [makeCrew({ id: 'c1', name: 'A' })];
    const once = syncCrewDependentRows(report);
    const twice = syncCrewDependentRows(once);
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
  });

  it('normalizes the access PIN (digits only) and defaults when missing', () => {
    const base = createBlankReport('TEST');
    expect(syncCrewDependentRows({ ...base, accessCode: '12-34' }).accessCode).toBe('1234');
    expect(syncCrewDependentRows({ ...base, accessCode: '' }).accessCode).toBe(DEFAULT_STORE_PIN);
  });

  it('keeps an explicitly emptied speedGroups list for an existing report', () => {
    const base = createBlankReport('TEST');
    const synced = syncCrewDependentRows({ ...base, speedGroups: [] });
    expect(synced.speedGroups).toHaveLength(0);
  });

  it('never loses photo lists or leftover products', () => {
    const base = createBlankReport('TEST');
    const synced = syncCrewDependentRows({
      ...base,
      documentationPhotos: ['https://x/1.jpg'],
      layoutCounterPhotos: ['https://x/2.jpg'],
      planogramPhotos: ['https://x/3.jpg'],
      leftoverProducts: [{ id: 'l1', product: 'Siomay', qty: 3 }],
    });
    expect(synced.documentationPhotos).toEqual(['https://x/1.jpg']);
    expect(synced.layoutCounterPhotos).toEqual(['https://x/2.jpg']);
    expect(synced.planogramPhotos).toEqual(['https://x/3.jpg']);
    expect(synced.leftoverProducts?.[0]).toMatchObject({ id: 'l1', product: 'Siomay', qty: 3 });
  });

  it('survives malformed input without throwing', () => {
    expect(() => syncCrewDependentRows({} as never)).not.toThrow();
    expect(() => syncCrewDependentRows({ crews: null, speedGroups: 'x' } as never)).not.toThrow();
  });
});
