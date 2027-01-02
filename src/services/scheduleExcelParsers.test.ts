import { describe, expect, it } from 'vitest';
import { parseExcelSerialDate, parseExcelTime24 } from './scheduleExcelService';

describe('parseExcelSerialDate', () => {
  it('converts Excel serial numbers to ISO dates', () => {
    expect(parseExcelSerialDate(46023)).toBe('2026-01-01');
    expect(parseExcelSerialDate(46386)).toBe('2026-12-30');
  });

  it('ignores the time fraction of a serial (no day rollover)', () => {
    expect(parseExcelSerialDate(46386.9999)).toBe('2026-12-30');
  });

  it('accepts a numeric serial passed as string', () => {
    expect(parseExcelSerialDate('46386')).toBe('2026-12-30');
  });

  it('parses ISO dates', () => {
    expect(parseExcelSerialDate('2026-12-30')).toBe('2026-12-30');
    expect(parseExcelSerialDate('2026-12-30T08:30:00')).toBe('2026-12-30');
  });

  it('parses Indonesian DD/MM/YYYY', () => {
    expect(parseExcelSerialDate('30/12/2026')).toBe('2026-12-30');
    expect(parseExcelSerialDate('02/11/2026')).toBe('2026-11-02');
  });

  it('parses day-month-name formats', () => {
    expect(parseExcelSerialDate('02-Nov-2026')).toBe('2026-11-02');
    expect(parseExcelSerialDate('2 Nov 2026')).toBe('2026-11-02');
  });

  it('strips weekday prefixes', () => {
    expect(parseExcelSerialDate('Senin, 30 Nov 2026')).toBe('2026-11-30');
  });

  it('returns null for empty or invalid input', () => {
    expect(parseExcelSerialDate('')).toBeNull();
    expect(parseExcelSerialDate(null)).toBeNull();
    expect(parseExcelSerialDate(undefined)).toBeNull();
    expect(parseExcelSerialDate('bukan tanggal')).toBeNull();
    expect(parseExcelSerialDate('31/02/2026')).toBeNull();
  });
});

describe('parseExcelTime24', () => {
  it('converts Excel day fractions', () => {
    expect(parseExcelTime24(0.5)).toBe('12:00');
    expect(parseExcelTime24(0.354166667)).toBe('08:30');
  });

  it('parses text times with colon or dot', () => {
    expect(parseExcelTime24('08:30')).toBe('08:30');
    expect(parseExcelTime24('8.30')).toBe('08:30');
  });

  it('handles AM/PM', () => {
    expect(parseExcelTime24('2:15 PM')).toBe('14:15');
    expect(parseExcelTime24('12:05 AM')).toBe('00:05');
    expect(parseExcelTime24('12:30 PM')).toBe('12:30');
  });

  it('falls back for empty / unparseable values', () => {
    expect(parseExcelTime24('')).toBe('08:30');
    expect(parseExcelTime24('abc')).toBe('08:30');
    expect(parseExcelTime24(undefined, '09:00')).toBe('09:00');
  });
});
