import { describe, expect, it } from 'vitest';
import {
  ICE_TEA_STANDARD_MS,
  KSK_STANDARD_MS,
  calculateSuggestPosition,
  formatStandard,
  isBaristaOk,
  isCashierOk,
  isTimerOk,
  timerClassName,
  timerTextToMs,
} from './evaluation';
import { CrewSpeedRow, SPEED_CASHIER_METRICS, SPEED_METRICS } from './types';

function makeRow(overrides: Partial<CrewSpeedRow> = {}, okMetrics: readonly string[] = []): CrewSpeedRow {
  const values = Object.fromEntries(SPEED_METRICS.map((m) => [m, okMetrics.includes(m) ? 'Y' : 'N'])) as CrewSpeedRow['values'];
  return {
    crewId: 'c1',
    values,
    kskTime: '',
    iceTeaTime: '',
    gapLearning: '-',
    gapNonLearning: '-',
    correction: '-',
    suggestPosition: '',
    ...overrides,
  };
}

describe('timerTextToMs', () => {
  it('parses mm:ss', () => {
    expect(timerTextToMs('01:30')).toBe(90_000);
    expect(timerTextToMs('00:00')).toBe(0);
  });

  it('accepts dot separator as colon', () => {
    expect(timerTextToMs('1.30')).toBe(90_000);
  });

  it('parses hh:mm:ss', () => {
    expect(timerTextToMs('1:02:03')).toBe(3_723_000);
  });

  it('returns null for empty, invalid, or single-part values', () => {
    expect(timerTextToMs('')).toBeNull();
    expect(timerTextToMs('   ')).toBeNull();
    expect(timerTextToMs(undefined)).toBeNull();
    expect(timerTextToMs('abc')).toBeNull();
    expect(timerTextToMs('5')).toBeNull();
  });
});

describe('isTimerOk / timerClassName', () => {
  it('is OK when > 0 and <= standard (boundary inclusive)', () => {
    expect(isTimerOk('00:59', KSK_STANDARD_MS)).toBe(true);
    expect(isTimerOk('01:00', KSK_STANDARD_MS)).toBe(true);
    expect(isTimerOk('01:01', KSK_STANDARD_MS)).toBe(false);
  });

  it('is not OK for zero, empty, or undefined', () => {
    expect(isTimerOk('00:00', KSK_STANDARD_MS)).toBe(false);
    expect(isTimerOk('', KSK_STANDARD_MS)).toBe(false);
    expect(isTimerOk(undefined, KSK_STANDARD_MS)).toBe(false);
  });

  it('maps to CSS class', () => {
    expect(timerClassName('00:30', KSK_STANDARD_MS)).toBe('timer-ok');
    expect(timerClassName('02:00', KSK_STANDARD_MS)).toBe('timer-over');
    expect(timerClassName('', KSK_STANDARD_MS)).toBe('');
    expect(timerClassName('00:00', KSK_STANDARD_MS)).toBe('');
  });

  it('uses 100s standard for Ice Tea', () => {
    expect(isTimerOk('01:40', ICE_TEA_STANDARD_MS)).toBe(true);
    expect(isTimerOk('01:41', ICE_TEA_STANDARD_MS)).toBe(false);
  });
});

describe('formatStandard', () => {
  it('formats ms as mm:ss', () => {
    expect(formatStandard(KSK_STANDARD_MS)).toBe('01:00');
    expect(formatStandard(ICE_TEA_STANDARD_MS)).toBe('01:40');
  });
});

describe('crew evaluation', () => {
  it('Cashier OK only when all 8 cashier metrics are Y', () => {
    expect(isCashierOk(makeRow({}, SPEED_CASHIER_METRICS))).toBe(true);
    expect(isCashierOk(makeRow({}, SPEED_CASHIER_METRICS.slice(1)))).toBe(false);
    expect(isCashierOk(makeRow())).toBe(false);
  });

  it('Barista OK requires SOP flags AND both timers within standard', () => {
    const sop = ['KSK Sesuai SOP', 'ICE TEA Sesuai SOP'];
    expect(isBaristaOk(makeRow({ kskTime: '00:50', iceTeaTime: '01:30' }, sop))).toBe(true);
    expect(isBaristaOk(makeRow({ kskTime: '01:10', iceTeaTime: '01:30' }, sop))).toBe(false);
    expect(isBaristaOk(makeRow({ kskTime: '00:50', iceTeaTime: '' }, sop))).toBe(false);
    expect(isBaristaOk(makeRow({ kskTime: '00:50', iceTeaTime: '01:30' }, ['KSK Sesuai SOP']))).toBe(false);
  });

  it('suggests the right position', () => {
    const sop = ['KSK Sesuai SOP', 'ICE TEA Sesuai SOP'];
    const timers = { kskTime: '00:50', iceTeaTime: '01:30' };
    expect(calculateSuggestPosition(makeRow(timers, [...SPEED_CASHIER_METRICS, ...sop]))).toBe('Cashier & Barista');
    expect(calculateSuggestPosition(makeRow({}, SPEED_CASHIER_METRICS))).toBe('Cashier');
    expect(calculateSuggestPosition(makeRow(timers, sop))).toBe('Barista');
    expect(calculateSuggestPosition(makeRow())).toBe('');
  });
});
