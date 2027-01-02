import { describe, expect, it } from 'vitest';
import { mergeRemoteAudienceData } from './remoteStore';
import { createBlankReport, makeCrew, syncCrewDependentRows } from './reportDefaults';
import { ReportData } from './types';

function baseReport(): ReportData {
  const report = createBlankReport('MERGE TEST');
  report.id = 'nso_merge_test';
  report.updatedAt = '2027-01-02T00:00:00.000Z';
  return syncCrewDependentRows(report);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

describe('mergeRemoteAudienceData', () => {
  it('returns the local report untouched when there is no remote', () => {
    const local = baseReport();
    expect(mergeRemoteAudienceData(local, null)).toBe(local);
  });

  it('adds crews registered by participants via QR (audience) on the remote', () => {
    const local = baseReport();
    const remote = clone(local);
    remote.crews = [makeCrew({ id: 'crew_123456', name: 'PESERTA BARU', nik: '123456', createdSource: 'audience' })];
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.crews.map((c) => c.id)).toContain('crew_123456');
    expect(merged.behaviorRows.some((r) => r.crewId === 'crew_123456')).toBe(true);
  });

  it('does NOT resurrect an audience crew the facilitator deleted', () => {
    const local = baseReport();
    local.deletedCrewIds = ['crew_123456'];
    const remote = clone(local);
    remote.deletedCrewIds = [];
    remote.crews = [makeCrew({ id: 'crew_123456', name: 'PESERTA', nik: '123456', createdSource: 'audience' })];
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.crews.map((c) => c.id)).not.toContain('crew_123456');
  });

  it('keeps the customer actual time captured remotely when local is still empty', () => {
    const local = baseReport();
    const remote = clone(local);
    const trxId = remote.speedGroups[0].transactions[0].id;
    remote.speedGroups[0].transactions[0].actualTime = '01:10';
    remote.speedGroups[0].transactions[0].capturedAt = '2027-01-02T00:30:00.000Z';
    const merged = mergeRemoteAudienceData(local, remote);
    const trx = merged.speedGroups[0].transactions.find((t) => t.id === trxId);
    expect(trx?.actualTime).toBe('01:10');
  });

  it('local actual time wins over a different remote value', () => {
    const local = baseReport();
    local.speedGroups[0].transactions[0].actualTime = '02:00';
    const remote = clone(local);
    remote.speedGroups[0].transactions[0].actualTime = '01:00';
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.speedGroups[0].transactions[0].actualTime).toBe('02:00');
  });

  it('a timer explicitly cleared by the facilitator is not restored from an older remote capture', () => {
    const local = baseReport();
    local.speedGroups[0].transactions[0].actualTime = '';
    local.speedGroups[0].transactions[0].actualTimeClearedAt = '2027-01-02T01:00:00.000Z';
    const remote = clone(local);
    remote.speedGroups[0].transactions[0].actualTime = '01:10';
    remote.speedGroups[0].transactions[0].capturedAt = '2027-01-02T00:30:00.000Z';
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.speedGroups[0].transactions[0].actualTime).toBe('');
  });

  it('does not resurrect a deleted speed group or transaction', () => {
    const local = baseReport();
    const deletedGroup = local.speedGroups[1];
    const keptGroup = local.speedGroups[0];
    const deletedTrx = keptGroup.transactions[0];
    const remote = clone(local);
    local.speedGroups = local.speedGroups.filter((g) => g.id !== deletedGroup.id);
    local.deletedSpeedGroupIds = [deletedGroup.id];
    local.speedGroups[0].transactions = local.speedGroups[0].transactions.filter((t) => t.id !== deletedTrx.id);
    local.deletedTransactionIds = [deletedTrx.id];
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.speedGroups.map((g) => g.id)).not.toContain(deletedGroup.id);
    const mergedKept = merged.speedGroups.find((g) => g.id === keptGroup.id);
    expect(mergedKept?.transactions.map((t) => t.id)).not.toContain(deletedTrx.id);
  });

  it('merges leftover products by id and keeps the newest edit, skipping deleted ones', () => {
    const local = baseReport();
    local.leftoverProducts = [
      { id: 'a', product: 'Siomay', qty: 1, updatedAt: '2027-01-02T01:00:00.000Z' },
      { id: 'gone', product: 'Dihapus', qty: 1 },
    ];
    local.deletedLeftoverIds = ['gone'];
    const remote = clone(local);
    remote.deletedLeftoverIds = [];
    remote.leftoverProducts = [
      { id: 'a', product: 'Siomay', qty: 9, updatedAt: '2027-01-02T02:00:00.000Z' },
      { id: 'gone', product: 'Dihapus', qty: 1 },
      { id: 'b', product: 'Baru dari crew', qty: 2, source: 'crew', updatedAt: '2027-01-02T02:00:00.000Z' },
    ];
    const merged = mergeRemoteAudienceData(local, remote);
    const byId = new Map((merged.leftoverProducts ?? []).map((p) => [p.id, p]));
    expect(byId.get('a')?.qty).toBe(9);
    expect(byId.has('b')).toBe(true);
    expect(byId.has('gone')).toBe(false);
  });

  it('never loses local photos', () => {
    const local = baseReport();
    local.documentationPhotos = ['https://x/doc.jpg'];
    local.layoutCounterPhotos = ['https://x/layout.jpg'];
    local.planogramPhotos = ['https://x/plano.jpg'];
    const remote = clone(baseReport());
    const merged = mergeRemoteAudienceData(local, remote);
    expect(merged.documentationPhotos).toEqual(['https://x/doc.jpg']);
    expect(merged.layoutCounterPhotos).toEqual(['https://x/layout.jpg']);
    expect(merged.planogramPhotos).toEqual(['https://x/plano.jpg']);
  });
});
