import { describe, expect, it } from 'vitest';
import {
  formatWeekRangeDisplay,
  getFullWeekDays,
  getMondayOfWeek,
  isGenericStaffRole,
} from './scheduleDateUtils';

describe('getMondayOfWeek', () => {
  it('returns the Monday of a mid-week date', () => {
    expect(getMondayOfWeek('2026-12-30')).toBe('2026-12-28'); // Wednesday
  });

  it('returns the same date for a Monday', () => {
    expect(getMondayOfWeek('2026-11-30')).toBe('2026-11-30');
  });

  it('maps Sunday to the preceding Monday (ISO week)', () => {
    expect(getMondayOfWeek('2027-01-03')).toBe('2026-12-28');
  });

  it('crosses year boundaries correctly', () => {
    expect(getMondayOfWeek('2027-01-01')).toBe('2026-12-28'); // Friday
  });
});

describe('getFullWeekDays', () => {
  it('returns 7 consecutive days Monday..Sunday', () => {
    const days = getFullWeekDays('2026-11-30');
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ dayName: 'SENIN', dateStr: '2026-11-30', isWeekend: false });
    expect(days[6]).toMatchObject({ dayName: 'MINGGU', dateStr: '2026-12-06', isWeekend: true });
    expect(days[5].isWeekend).toBe(true);
    expect(days[4].isWeekend).toBe(false);
  });

  it('normalizes any date in the week to that week\'s Monday', () => {
    expect(getFullWeekDays('2026-12-03')[0].dateStr).toBe('2026-11-30');
  });
});

describe('formatWeekRangeDisplay', () => {
  it('formats a week spanning two months', () => {
    expect(formatWeekRangeDisplay('2026-11-30')).toBe('30 Nov - 06 Des 2026');
  });

  it('formats a week within one month', () => {
    expect(formatWeekRangeDisplay('2026-12-07')).toBe('07 - 13 Des 2026');
  });
});

describe('isGenericStaffRole', () => {
  it('flags generic / empty roles', () => {
    expect(isGenericStaffRole('')).toBe(true);
    expect(isGenericStaffRole(undefined)).toBe(true);
    expect(isGenericStaffRole('Staff')).toBe(true);
    expect(isGenericStaffRole('FMCU Specialist')).toBe(true);
  });

  it('does not flag real job titles', () => {
    expect(isGenericStaffRole('Regional Bestie')).toBe(false);
    expect(isGenericStaffRole('Administrator Regional Bestie')).toBe(false);
  });
});
