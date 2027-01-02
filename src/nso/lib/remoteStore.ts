import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe
} from 'firebase/firestore';
import { firebaseDb, firebaseDiagnostics } from './firebaseClient';
import { findReportByToken, saveReport, upsertHistory } from './localStore';
import {
  CrewBehaviorRow,
  CrewMember,
  CrewSpeedRow,
  DEFAULT_STORE_PIN,
  LeftoverProductLine,
  ReadinessItem,
  ReportData,
  SpeedAccuracyGroup,
  StoreHistoryItem,
  SummaryItem,
  SyncedTimerStatus,
  TimerRecord
} from './types';
import {
  DEFAULT_PRODUCT_MASTER,
  isBuiltInDefaultProductId,
  productMasterDedupKey,
} from './productMaster';
import { getLiveProductMasterSnapshot } from './liveProductMaster';
import { getServerNowIso } from './serverTime';
import { normalizeStoreName, uid } from './normalize';
import {
  buildRoleComposition,
  makeCrew,
  renameCrewInSpeedGroups,
  sanitizeRoleAssignments,
  syncCrewDependentRows,
} from './reportDefaults';

// Compatibility exports: existing pages still import `convex` / `remoteDb`.
// They now mean "Firebase Firestore is configured".
export const convex = firebaseDb;
export const remoteDb = firebaseDb;

const STORES_COLLECTION = 'stores';

type StoreRow = {
  id: string;
  storeName: string;
  storeKey: string;
  audienceToken: string;
  accessCode?: string;
  facilitator?: string;
  facilitator2?: string;
  updatedAt: string;
  reportData?: ReportData;
};

function nowIso() {
  return getServerNowIso();
}

function text(value: unknown) {
  return String(value ?? '').trim();
}

function safeId(value: unknown) {
  return text(value).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'item';
}

function normalizedPin(value?: string) {
  return String(value ?? '').replace(/\D/g, '') || DEFAULT_STORE_PIN;
}

function normalizeReport(report: ReportData): ReportData {
  return syncCrewDependentRows({ ...report, accessCode: normalizedPin(report.accessCode) });
}

function storeDocRef(id: string) {
  if (!firebaseDb) throw new Error('Firebase Firestore belum dikonfigurasi.');
  return doc(firebaseDb, STORES_COLLECTION, id);
}

function storesCollectionRef() {
  if (!firebaseDb) throw new Error('Firebase Firestore belum dikonfigurasi.');
  return collection(firebaseDb, STORES_COLLECTION);
}

function rowToHistory(row: StoreRow): StoreHistoryItem {
  return {
    id: row.id,
    storeName: row.storeName,
    storeKey: row.storeKey,
    audienceToken: row.audienceToken,
    accessCode: normalizedPin(row.accessCode),
    facilitator: text(row.facilitator || row.reportData?.general?.facilitator),
    facilitator2: text(row.facilitator2 || row.reportData?.general?.facilitator2),
    updatedAt: row.updatedAt
  };
}

function docToRow(id: string, data: DocumentData | undefined): StoreRow | null {
  if (!data) return null;
  const reportData = data.reportData as ReportData | undefined;
  const storeId = text(data.storeId || data.id || reportData?.id || id);
  const storeName = text(data.storeName || reportData?.storeName);
  const storeKey = text(data.storeKey || reportData?.storeKey || reportData?.general?.storeCode || storeName);
  const audienceToken = text(data.audienceToken || reportData?.audienceToken);
  const facilitator = text(data.facilitator || reportData?.general?.facilitator);
  const facilitator2 = text(data.facilitator2 || reportData?.general?.facilitator2);
  const updatedAt = text(data.updatedAt || reportData?.updatedAt) || nowIso();
  if (!storeId || !storeName || !audienceToken) return null;
  return {
    id: storeId,
    storeName,
    storeKey: storeKey || normalizeStoreName(storeName),
    audienceToken,
    accessCode: normalizedPin(data.accessCode || reportData?.accessCode),
    facilitator,
    facilitator2,
    updatedAt,
    reportData: reportData ? normalizeReport({ ...reportData, id: storeId, storeName, storeKey: storeKey || reportData.storeKey, audienceToken, updatedAt }) : undefined
  };
}

function rowToReport(row: StoreRow): ReportData | null {
  if (!row.reportData) return null;
  return normalizeReport({
    ...row.reportData,
    id: row.id,
    storeName: row.storeName,
    storeKey: row.storeKey,
    audienceToken: row.audienceToken,
    accessCode: normalizedPin(row.accessCode || row.reportData.accessCode),
    updatedAt: row.updatedAt || row.reportData.updatedAt || nowIso()
  });
}

function sameCrew(a: CrewMember, b: CrewMember) {
  const nikA = (a.nik || '').trim();
  const nikB = (b.nik || '').trim();
  if (nikA && nikB) return nikA === nikB;
  return a.id === b.id;
}

function cleanKeterangan(value?: string) {
  const s = String(value ?? '').trim();
  return s && s !== '-' ? s : '';
}

function maxIsoTimestamp(a?: string, b?: string) {
  const ta = a ? Date.parse(a) : NaN;
  const tb = b ? Date.parse(b) : NaN;
  if (!Number.isNaN(ta) && !Number.isNaN(tb)) return ta >= tb ? a! : b!;
  if (!Number.isNaN(ta)) return a!;
  if (!Number.isNaN(tb)) return b!;
  return a || b || nowIso();
}

function isReadinessReady(item: ReadinessItem) {
  return item.checked || item.status === 'OK';
}

function readinessIssueLabel(item: ReadinessItem) {
  const status = item.checked ? 'OK' : (item.status || 'Pending');
  return `${item.name} | Qty: ${item.qty || '-'} | Status: ${status}`;
}

function numberedReadinessLines(lines: string[]) {
  return lines.length ? lines.map((line, index) => `${index + 1}. ${line}`).join('\n') : '-';
}

export function applyReadinessToSummary(report: ReportData): ReportData {
  const items = report.readinessChecklist ?? [];
  const issues = items.filter((item) => !isReadinessReady(item));
  const equipment = issues.filter((item) => item.area === 'Equipment').map(readinessIssueLabel);
  const tools = issues.filter((item) => item.section === 'Tools').map(readinessIssueLabel);
  const rawmat = issues.filter((item) => item.section === 'Rawmat' || item.section === 'Supplies').map(readinessIssueLabel);
  const correction = issues.length ? 'Rekomendasi STO/Order/Reservasi Order/Pembelian Pettycash' : '-';
  return {
    ...report,
    summaryItems: (report.summaryItems ?? []).map((item) => {
      if (item.jenis === 'Equipments') return { ...item, keterangan: numberedReadinessLines(equipment), koreksi: equipment.length ? correction : '-' };
      if (item.jenis === 'Tools') return { ...item, keterangan: numberedReadinessLines(tools), koreksi: tools.length ? correction : '-' };
      if (item.jenis === 'Raw Material') return { ...item, keterangan: numberedReadinessLines(rawmat), koreksi: rawmat.length ? correction : '-' };
      return item;
    }),
  };
}

function mergeReadinessChecklist(
  localItems: ReadinessItem[] = [],
  remoteItems: ReadinessItem[] = [],
  deletedSet: Set<string> = new Set()
): { items: ReadinessItem[]; remoteChanged: boolean } {
  const filteredLocal = localItems.filter((item) => item?.id && !deletedSet.has(item.id));
  const filteredRemote = remoteItems.filter((item) => item?.id && !deletedSet.has(item.id));
  const localMap = new Map(filteredLocal.map((item) => [item.id, item]));
  const remoteMap = new Map(filteredRemote.map((item) => [item.id, item]));
  let remoteChanged = filteredLocal.length !== localItems.length;

  const merged = filteredLocal.map((localItem) => {
    const remoteItem = remoteMap.get(localItem.id);
    if (!remoteItem) return localItem;
    if (remoteItem.updatedAt && (!localItem.updatedAt || remoteItem.updatedAt > localItem.updatedAt)) {
      remoteChanged = true;
      return remoteItem;
    }
    return localItem;
  });

  for (const remoteItem of filteredRemote) {
    if (!localMap.has(remoteItem.id)) {
      remoteChanged = true;
      merged.push(remoteItem);
    }
  }

  return { items: merged, remoteChanged };
}

function mergeLeftoverProducts(
  localItems: LeftoverProductLine[] = [],
  remoteItems: LeftoverProductLine[] = [],
  deletedSet: Set<string>
): LeftoverProductLine[] {
  const mergedMap = new Map<string, LeftoverProductLine>();
  for (const item of localItems) {
    if (!item?.id || deletedSet.has(item.id)) continue;
    mergedMap.set(item.id, item);
  }
  for (const remoteItem of remoteItems) {
    if (!remoteItem?.id || deletedSet.has(remoteItem.id)) continue;
    const existing = mergedMap.get(remoteItem.id);
    if (!existing) {
      mergedMap.set(remoteItem.id, remoteItem);
      continue;
    }
    const existingAt = existing.updatedAt ?? '';
    const remoteAt = remoteItem.updatedAt ?? '';
    if (remoteAt && (!existingAt || remoteAt > existingAt)) {
      mergedMap.set(remoteItem.id, remoteItem);
    }
  }
  return Array.from(mergedMap.values());
}

function parseIsoMs(value?: string): number {
  if (!value) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : NaN;
}

function isNewerIso(candidate?: string, current?: string): boolean {
  const cMs = parseIsoMs(candidate);
  if (Number.isNaN(cMs)) return false;
  const curMs = parseIsoMs(current);
  if (Number.isNaN(curMs)) return true;
  return cMs > curMs;
}

function latestIso(...values: (string | undefined)[]): string | undefined {
  let best: string | undefined;
  let bestMs = -Infinity;
  for (const v of values) {
    const ms = parseIsoMs(v);
    if (!Number.isNaN(ms) && ms > bestMs) {
      bestMs = ms;
      best = v;
    }
  }
  return best;
}

function mergePhotoLists(
  localUrls: string[] = [],
  remoteUrls: string[] = [],
  deletedSet: Set<string>
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const url of [...localUrls, ...remoteUrls]) {
    const clean = typeof url === 'string' ? url.trim() : '';
    if (!clean || deletedSet.has(clean) || seen.has(clean)) continue;
    seen.add(clean);
    merged.push(clean);
  }
  return merged;
}

function hasAnyCheckedValue(values: Record<string, string> | undefined): boolean {
  if (!values) return false;
  return Object.values(values).some((v) => v === 'Y' || v === 'F');
}

function mergeCrews(
  localCrews: CrewMember[] = [],
  remoteCrews: CrewMember[] = [],
  deletedSet: Set<string>
): CrewMember[] {
  const filteredLocal = localCrews.filter((c) => c?.id && !deletedSet.has(c.id));
  const filteredRemote = remoteCrews.filter((c) => c?.id && !deletedSet.has(c.id));
  const matchedRemoteIds = new Set<string>();

  const merged = filteredLocal.map((localCrew) => {
    const remoteCrew = filteredRemote.find((rc) => sameCrew(localCrew, rc));
    if (!remoteCrew) return localCrew;
    matchedRemoteIds.add(remoteCrew.id);
    if (isNewerIso(remoteCrew.updatedAt, localCrew.updatedAt)) {
      return {
        ...localCrew,
        ...remoteCrew,
        id: localCrew.id,
        photoUrl: remoteCrew.photoUrl ?? '',
        groomingPhotoUrl: remoteCrew.groomingPhotoUrl ?? '',
      };
    }
    if (localCrew.updatedAt) {
      return {
        ...localCrew,
        photoUrl: localCrew.photoUrl ?? '',
        groomingPhotoUrl: localCrew.groomingPhotoUrl ?? '',
        updatedAt: latestIso(localCrew.updatedAt, remoteCrew.updatedAt),
      };
    }
    return {
      ...localCrew,
      name: localCrew.name || remoteCrew.name,
      nik: localCrew.nik || remoteCrew.nik,
      photoUrl: localCrew.photoUrl || remoteCrew.photoUrl,
      groomingPhotoUrl: localCrew.groomingPhotoUrl || remoteCrew.groomingPhotoUrl,
      updatedAt: latestIso(localCrew.updatedAt, remoteCrew.updatedAt),
    };
  });

  for (const remoteCrew of filteredRemote) {
    if (matchedRemoteIds.has(remoteCrew.id)) continue;
    if (!merged.some((c) => sameCrew(c, remoteCrew))) {
      merged.push(remoteCrew);
    }
  }

  return merged;
}

function mergeBehaviorRows(
  localRows: CrewBehaviorRow[] = [],
  remoteRows: CrewBehaviorRow[] = []
): CrewBehaviorRow[] {
  const remoteMap = new Map(remoteRows.map((r) => [r.crewId, r]));
  const seen = new Set<string>();
  const merged = localRows.map((localRow) => {
    seen.add(localRow.crewId);
    const remoteRow = remoteMap.get(localRow.crewId);
    if (!remoteRow) return localRow;
    if (isNewerIso(remoteRow.updatedAt, localRow.updatedAt)) return remoteRow;
    if (
      !localRow.updatedAt &&
      !remoteRow.updatedAt &&
      !hasAnyCheckedValue(localRow.values) &&
      hasAnyCheckedValue(remoteRow.values)
    ) {
      return remoteRow;
    }
    return localRow;
  });
  for (const remoteRow of remoteRows) {
    if (!seen.has(remoteRow.crewId)) merged.push(remoteRow);
  }
  return merged;
}

function mergeSpeedRows(
  localRows: CrewSpeedRow[] = [],
  remoteRows: CrewSpeedRow[] = []
): CrewSpeedRow[] {
  const remoteMap = new Map(remoteRows.map((r) => [r.crewId, r]));
  const seen = new Set<string>();
  const merged = localRows.map((localRow) => {
    seen.add(localRow.crewId);
    const remoteRow = remoteMap.get(localRow.crewId);
    if (!remoteRow) return localRow;

    const takeRemoteMain =
      isNewerIso(remoteRow.updatedAt, localRow.updatedAt) ||
      (!localRow.updatedAt &&
        !remoteRow.updatedAt &&
        !hasAnyCheckedValue(localRow.values) &&
        hasAnyCheckedValue(remoteRow.values));

    const takeRemoteKsk =
      isNewerIso(remoteRow.kskTimerUpdatedAt, localRow.kskTimerUpdatedAt) ||
      (!localRow.kskTimerUpdatedAt &&
        !remoteRow.kskTimerUpdatedAt &&
        !localRow.kskTime &&
        Boolean(remoteRow.kskTime || remoteRow.kskTimerStatus === 'running'));

    const takeRemoteIceTea =
      isNewerIso(remoteRow.iceTeaTimerUpdatedAt, localRow.iceTeaTimerUpdatedAt) ||
      (!localRow.iceTeaTimerUpdatedAt &&
        !remoteRow.iceTeaTimerUpdatedAt &&
        !localRow.iceTeaTime &&
        Boolean(remoteRow.iceTeaTime || remoteRow.iceTeaTimerStatus === 'running'));

    const base = takeRemoteMain ? remoteRow : localRow;
    const kskSource = takeRemoteKsk ? remoteRow : localRow;
    const iceSource = takeRemoteIceTea ? remoteRow : localRow;

    return {
      ...base,
      kskTime: kskSource.kskTime,
      kskTimerStatus: kskSource.kskTimerStatus,
      kskTimerStartedAtMs: kskSource.kskTimerStartedAtMs,
      kskTimerAccumulatedMs: kskSource.kskTimerAccumulatedMs,
      kskTimerUpdatedAt: kskSource.kskTimerUpdatedAt,
      iceTeaTime: iceSource.iceTeaTime,
      iceTeaTimerStatus: iceSource.iceTeaTimerStatus,
      iceTeaTimerStartedAtMs: iceSource.iceTeaTimerStartedAtMs,
      iceTeaTimerAccumulatedMs: iceSource.iceTeaTimerAccumulatedMs,
      iceTeaTimerUpdatedAt: iceSource.iceTeaTimerUpdatedAt,
      updatedAt: latestIso(localRow.updatedAt, remoteRow.updatedAt),
    };
  });
  for (const remoteRow of remoteRows) {
    if (!seen.has(remoteRow.crewId)) merged.push(remoteRow);
  }
  return merged;
}

function mergeSummaryItems(
  localItems: SummaryItem[] = [],
  remoteItems: SummaryItem[] = []
): SummaryItem[] {
  const remoteById = new Map(remoteItems.map((i) => [i.id, i]));
  const remoteByJenis = new Map(remoteItems.map((i) => [i.jenis.toLowerCase(), i]));
  return localItems.map((localItem) => {
    const remoteItem = remoteById.get(localItem.id) ?? remoteByJenis.get(localItem.jenis.toLowerCase());
    if (!remoteItem) return localItem;
    if (isNewerIso(remoteItem.updatedAt, localItem.updatedAt)) {
      return { ...localItem, keterangan: remoteItem.keterangan, koreksi: remoteItem.koreksi, updatedAt: remoteItem.updatedAt };
    }
    const localEmpty = !cleanKeterangan(localItem.keterangan) && !cleanKeterangan(localItem.koreksi);
    const remoteFilled = Boolean(cleanKeterangan(remoteItem.keterangan) || cleanKeterangan(remoteItem.koreksi));
    if (!localItem.updatedAt && !remoteItem.updatedAt && localEmpty && remoteFilled) {
      return { ...localItem, keterangan: remoteItem.keterangan, koreksi: remoteItem.koreksi };
    }
    return localItem;
  });
}

export function mergeRemoteAudienceData(localReport: ReportData, remoteReport: ReportData | null): ReportData {
  if (!remoteReport) return localReport;
  const local = syncCrewDependentRows(localReport);
  const remote = syncCrewDependentRows(remoteReport);

  const deletedCrewSet = new Set([
    ...(local.deletedCrewIds ?? []),
    ...(remote.deletedCrewIds ?? []),
  ]);
  const mergedCrews = mergeCrews(local.crews, remote.crews, deletedCrewSet);
  const mergedBehaviorRows = mergeBehaviorRows(local.behaviorRows, remote.behaviorRows);
  const mergedSpeedRows = mergeSpeedRows(local.speedRows, remote.speedRows);

  const deletedGroupSet = new Set([
    ...(local.deletedSpeedGroupIds ?? []),
    ...(remote.deletedSpeedGroupIds ?? []),
  ]);
  const deletedTrxSet = new Set([
    ...(local.deletedTransactionIds ?? []),
    ...(remote.deletedTransactionIds ?? []),
  ]);

  const remoteTimerSessionNewer = isNewerIso(remote.timerSessionUpdatedAt, local.timerSessionUpdatedAt);

  const speedGroups = local.speedGroups
    .filter((group) => !deletedGroupSet.has(group.id))
    .map((group) => {
      const remoteGroup = remote.speedGroups.find((item) => item.id === group.id);
      if (!remoteGroup) {
        return {
          ...group,
          transactions: group.transactions.filter((trx) => !deletedTrxSet.has(trx.id)),
        };
      }

      const remoteGroupMetaNewer = isNewerIso(remoteGroup.updatedAt, group.updatedAt);
      const localRolesClean = sanitizeRoleAssignments(group.roleAssignments);
      const remoteRolesClean = sanitizeRoleAssignments(remoteGroup.roleAssignments);
      const localHasRoles = Object.values(localRolesClean).some((arr) => arr.some((v) => Boolean(v.trim())));
      const remoteHasRoles = Object.values(remoteRolesClean).some((arr) => arr.some((v) => Boolean(v.trim())));
      let remoteGroupRoleNewer: boolean;
      if (remoteGroup.roleUpdatedAt || group.roleUpdatedAt) {
        remoteGroupRoleNewer = isNewerIso(remoteGroup.roleUpdatedAt, group.roleUpdatedAt);
      } else if (localHasRoles && !remoteHasRoles) {
        // Legacy docs without roleUpdatedAt: NEVER let an empty remote overwrite assigned local roles
        remoteGroupRoleNewer = false;
      } else if (!localHasRoles && remoteHasRoles) {
        remoteGroupRoleNewer = true;
      } else {
        remoteGroupRoleNewer = remoteGroupMetaNewer;
      }
      const remoteGroupTimerNewer =
        isNewerIso(remoteGroup.timerStateUpdatedAt, group.timerStateUpdatedAt) ||
        remoteTimerSessionNewer;

      const mergedTrx = group.transactions
        .filter((trx) => !deletedTrxSet.has(trx.id))
        .map((trx) => {
          const remoteTrx = remoteGroup.transactions.find((item) => item.id === trx.id);
          if (!remoteTrx) return trx;

          const localActual = String(trx.actualTime ?? '').trim();
          const remoteActual = String(remoteTrx.actualTime ?? '').trim();

          const localTimerTs = latestIso(trx.timerUpdatedAt, trx.capturedAt, trx.lockedAt, trx.actualTimeClearedAt);
          const remoteTimerTs = latestIso(
            remoteTrx.timerUpdatedAt,
            remoteTrx.capturedAt,
            remoteTrx.lockedAt,
            remoteTrx.actualTimeClearedAt
          );

          // Determine which side holds the authoritative timer lifecycle state
          // (Start / Pause / Resume / Stop-Save / Claim-Switch / Facilitator Reset-Unlock)
          let timerWinner: 'local' | 'remote';
          if (isNewerIso(remoteTimerTs, localTimerTs)) {
            timerWinner = 'remote';
          } else if (isNewerIso(localTimerTs, remoteTimerTs)) {
            timerWinner = 'local';
          } else if (
            !localActual &&
            trx.actualTimeClearedAt &&
            (!remoteTrx.capturedAt || trx.actualTimeClearedAt >= remoteTrx.capturedAt)
          ) {
            timerWinner = 'local';
          } else if (!localActual && remoteActual) {
            timerWinner = 'remote';
          } else if (
            !localActual &&
            (remoteTrx.timerStatus === 'running' || remoteTrx.timerStatus === 'paused') &&
            (!trx.timerStatus || trx.timerStatus === 'idle')
          ) {
            timerWinner = 'remote';
          } else if (!trx.lockedByDeviceId && remoteTrx.lockedByDeviceId && !trx.actualTimeClearedAt) {
            timerWinner = 'remote';
          } else {
            timerWinner = 'local';
          }

          const timerSrc = timerWinner === 'remote' ? remoteTrx : trx;
          const resolvedActual = String(timerSrc.actualTime ?? '').trim();

          const localKetClean = cleanKeterangan(trx.keterangan);
          const remoteKetClean = cleanKeterangan(remoteTrx.keterangan);
          let resolvedKet = trx.keterangan ?? '';
          if (isNewerIso(remoteTrx.noteUpdatedAt, trx.noteUpdatedAt)) {
            resolvedKet = remoteTrx.keterangan ?? '';
          } else if (!localKetClean && remoteKetClean && !trx.noteUpdatedAt) {
            resolvedKet = remoteTrx.keterangan;
          }

          const remoteMetaNewer = isNewerIso(remoteTrx.updatedAt, trx.updatedAt);
          const localGap = String(trx.gapFinding ?? '').trim();
          const localCorr = String(trx.correction ?? '').trim();
          const latestNoteAt = latestIso(trx.noteUpdatedAt, remoteTrx.noteUpdatedAt);

          return {
            ...trx,
            label: remoteMetaNewer ? remoteTrx.label : trx.label,
            products: remoteMetaNewer && remoteTrx.products?.length ? remoteTrx.products : trx.products,
            gapFinding: remoteMetaNewer
              ? (remoteTrx.gapFinding ?? '')
              : trx.updatedAt
                ? (trx.gapFinding ?? '')
                : (localGap ? trx.gapFinding : (remoteTrx.gapFinding ?? '')),
            correction: remoteMetaNewer
              ? (remoteTrx.correction ?? '')
              : trx.updatedAt
                ? (trx.correction ?? '')
                : (localCorr ? trx.correction : (remoteTrx.correction ?? '')),
            keterangan: resolvedKet,
            noteUpdatedAt: latestNoteAt,
            actualTime: resolvedActual,
            capturedAt: resolvedActual ? timerSrc.capturedAt : undefined,
            capturedByDeviceId: timerSrc.capturedByDeviceId,
            lockedByDeviceId: timerSrc.lockedByDeviceId,
            lockedAt: timerSrc.lockedAt,
            timerStatus: resolvedActual ? 'idle' : timerSrc.timerStatus,
            timerStartedAtMs: resolvedActual ? undefined : timerSrc.timerStartedAtMs,
            timerAccumulatedMs: resolvedActual ? undefined : timerSrc.timerAccumulatedMs,
            timerUpdatedAt: latestIso(trx.timerUpdatedAt, remoteTrx.timerUpdatedAt),
            customerName: timerSrc.customerName || trx.customerName || remoteTrx.customerName || '',
            cashierCrewId: timerSrc.cashierCrewId || trx.cashierCrewId || remoteTrx.cashierCrewId || '',
            cashierCrewName: timerSrc.cashierCrewName || trx.cashierCrewName || remoteTrx.cashierCrewName || '',
            actualTimeClearedAt: resolvedActual ? undefined : timerSrc.actualTimeClearedAt,
            updatedAt: latestIso(trx.updatedAt, remoteTrx.updatedAt),
          };
        });

      const localTrxIds = new Set(group.transactions.map((t) => t.id));
      const missingRemoteTrx = remoteGroup.transactions.filter(
        (t) => !localTrxIds.has(t.id) && !deletedTrxSet.has(t.id)
      );

      const chosenRoleAssignments = remoteGroupRoleNewer ? remoteRolesClean : localRolesClean;
      const chosenModeLabel = remoteGroupRoleNewer ? remoteGroup.modeLabel : group.modeLabel;
      const chosenTeamMembers =
        Object.values(chosenRoleAssignments).flat().filter(Boolean).join('\n') ||
        (remoteGroupRoleNewer ? remoteGroup.teamMembers : group.teamMembers);
      const chosenRoleComposition = remoteGroupRoleNewer
        ? (remoteGroup.roleComposition || buildRoleComposition(chosenModeLabel, chosenRoleAssignments))
        : (group.roleComposition || buildRoleComposition(chosenModeLabel, chosenRoleAssignments));

      return {
        ...group,
        modeLabel: chosenModeLabel,
        roleComposition: chosenRoleComposition,
        roleAssignments: chosenRoleAssignments,
        roleUpdatedAt: latestIso(group.roleUpdatedAt, remoteGroup.roleUpdatedAt),
        teamMembers: chosenTeamMembers,
        updatedAt: latestIso(group.updatedAt, remoteGroup.updatedAt),
        timerEnabled: remoteGroupTimerNewer ? Boolean(remoteGroup.timerEnabled) : Boolean(group.timerEnabled),
        timerStateUpdatedAt: latestIso(group.timerStateUpdatedAt, remoteGroup.timerStateUpdatedAt),
        transactions: [...mergedTrx, ...missingRemoteTrx],
      };
    });

  const localGroupIds = new Set(speedGroups.map((g) => g.id));
  const missingRemoteGroups = remote.speedGroups
    .filter((g) => !localGroupIds.has(g.id) && !deletedGroupSet.has(g.id))
    .map((g) => ({
      ...g,
      transactions: g.transactions.filter((trx) => !deletedTrxSet.has(trx.id)),
    }));
  const mergedSpeedGroups = [...speedGroups, ...missingRemoteGroups];

  // Track transactions explicitly cleared by facilitator so deleted timers are not resurrected
  const clearedTrxMap = new Map<string, string>();
  for (const g of mergedSpeedGroups) {
    for (const t of g.transactions) {
      if (!String(t.actualTime ?? '').trim() && t.actualTimeClearedAt) {
        clearedTrxMap.set(t.id, t.actualTimeClearedAt);
      }
    }
  }

  const remoteTimers = remote.timers ?? [];
  const timerIds = new Set((local.timers ?? []).map((timer) => timer.id));
  const timers = [
    ...(local.timers ?? []),
    ...remoteTimers.filter((timer) => !timerIds.has(timer.id))
  ]
    .filter((timer) => {
      if (timer.groupId && deletedGroupSet.has(timer.groupId)) return false;
      if (timer.transactionId && deletedTrxSet.has(timer.transactionId)) return false;
      if (!timer.transactionId) return true;
      const clearedAt = clearedTrxMap.get(timer.transactionId);
      if (!clearedAt) return true;
      return Boolean(timer.createdAt && timer.createdAt > clearedAt);
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const deletedLeftoverSet = new Set([
    ...(local.deletedLeftoverIds ?? []),
    ...(remote.deletedLeftoverIds ?? []),
  ]);
  const deletedReadinessSet = new Set([
    ...(local.deletedReadinessIds ?? []),
    ...(remote.deletedReadinessIds ?? []),
  ]);
  const deletedPhotoSet = new Set([
    ...(local.deletedPhotoUrls ?? []),
    ...(remote.deletedPhotoUrls ?? []),
  ]);

  const readinessMerged = mergeReadinessChecklist(
    local.readinessChecklist ?? [],
    remote.readinessChecklist ?? [],
    deletedReadinessSet
  );
  const leftoverMerged = mergeLeftoverProducts(
    local.leftoverProducts ?? [],
    remote.leftoverProducts ?? [],
    deletedLeftoverSet
  );

  const remoteGeneralNewer = isNewerIso(remote.generalUpdatedAt, local.generalUpdatedAt);
  const mergedGeneral = remoteGeneralNewer
    ? {
        ...local.general,
        ...remote.general,
        coverPhotoUrl:
          remote.general.coverPhotoUrl && !deletedPhotoSet.has(remote.general.coverPhotoUrl)
            ? remote.general.coverPhotoUrl
            : '',
      }
    : {
        ...remote.general,
        ...local.general,
        coverPhotoUrl:
          local.general.coverPhotoUrl && !deletedPhotoSet.has(local.general.coverPhotoUrl)
            ? local.general.coverPhotoUrl
            : !local.generalUpdatedAt && remote.general.coverPhotoUrl && !deletedPhotoSet.has(remote.general.coverPhotoUrl)
              ? remote.general.coverPhotoUrl
              : '',
      };

  const remoteReadinessToggleNewer = isNewerIso(remote.readinessEnabledUpdatedAt, local.readinessEnabledUpdatedAt);
  const remoteLeftoverToggleNewer = isNewerIso(remote.leftoverEnabledUpdatedAt, local.leftoverEnabledUpdatedAt);
  const remoteActionCrewNewer = isNewerIso(remote.actionPlanCrewUpdatedAt, local.actionPlanCrewUpdatedAt);
  const remoteActionTeamNewer = isNewerIso(remote.actionPlanTeamUpdatedAt, local.actionPlanTeamUpdatedAt);

  const activeGroupFromMerged = mergedSpeedGroups.find((g) => g.timerEnabled);
  const resolvedTimerSessionActive = remoteTimerSessionNewer
    ? Boolean(remote.timerSessionActive)
    : Boolean(activeGroupFromMerged || local.timerSessionActive);
  const resolvedActiveSpeedGroupId = activeGroupFromMerged?.id ?? (remoteTimerSessionNewer ? (remote.activeSpeedGroupId ?? '') : (local.activeSpeedGroupId ?? ''));

  const mergedReport = syncCrewDependentRows({
    ...local,
    storeName: remoteGeneralNewer ? remote.storeName : (local.storeName || remote.storeName),
    storeKey: remoteGeneralNewer ? remote.storeKey : (local.storeKey || remote.storeKey),
    general: mergedGeneral,
    generalUpdatedAt: latestIso(local.generalUpdatedAt, remote.generalUpdatedAt),
    crews: mergedCrews,
    behaviorRows: mergedBehaviorRows,
    speedRows: mergedSpeedRows,
    timers,
    speedGroups: mergedSpeedGroups,
    activeSpeedGroupId: resolvedActiveSpeedGroupId,
    timerSessionActive: resolvedTimerSessionActive,
    timerSessionUpdatedAt: latestIso(local.timerSessionUpdatedAt, remote.timerSessionUpdatedAt),
    readinessChecklist: readinessMerged.items,
    readinessChecklistEnabled: remoteReadinessToggleNewer
      ? Boolean(remote.readinessChecklistEnabled)
      : Boolean(local.readinessChecklistEnabled),
    readinessEnabledUpdatedAt: latestIso(local.readinessEnabledUpdatedAt, remote.readinessEnabledUpdatedAt),
    leftoverProducts: leftoverMerged,
    leftoverInputEnabled: remoteLeftoverToggleNewer
      ? Boolean(remote.leftoverInputEnabled)
      : Boolean(local.leftoverInputEnabled),
    leftoverEnabledUpdatedAt: latestIso(local.leftoverEnabledUpdatedAt, remote.leftoverEnabledUpdatedAt),
    summaryItems: mergeSummaryItems(local.summaryItems, remote.summaryItems),
    actionPlanCrew: remoteActionCrewNewer ? remote.actionPlanCrew : (local.actionPlanCrew || remote.actionPlanCrew),
    actionPlanCrewUpdatedAt: latestIso(local.actionPlanCrewUpdatedAt, remote.actionPlanCrewUpdatedAt),
    actionPlanTeam: remoteActionTeamNewer ? remote.actionPlanTeam : (local.actionPlanTeam || remote.actionPlanTeam),
    actionPlanTeamUpdatedAt: latestIso(local.actionPlanTeamUpdatedAt, remote.actionPlanTeamUpdatedAt),
    documentationPhotos: mergePhotoLists(local.documentationPhotos, remote.documentationPhotos, deletedPhotoSet),
    layoutCounterPhotos: mergePhotoLists(local.layoutCounterPhotos, remote.layoutCounterPhotos, deletedPhotoSet),
    planogramPhotos: mergePhotoLists(local.planogramPhotos, remote.planogramPhotos, deletedPhotoSet),
    deletedCrewIds: Array.from(deletedCrewSet),
    deletedLeftoverIds: Array.from(deletedLeftoverSet),
    deletedReadinessIds: Array.from(deletedReadinessSet),
    deletedSpeedGroupIds: Array.from(deletedGroupSet),
    deletedTransactionIds: Array.from(deletedTrxSet),
    deletedPhotoUrls: Array.from(deletedPhotoSet),
    updatedAt: maxIsoTimestamp(local.updatedAt, remote.updatedAt)
  });

  return readinessMerged.remoteChanged ? applyReadinessToSummary(mergedReport) : mergedReport;
}

const tokenToStoreIdCache = new Map<string, string>();

async function getRemoteReportById(id: string): Promise<ReportData | null> {
  if (!firebaseDb) return null;
  const snap = await getDoc(storeDocRef(id));
  const row = docToRow(snap.id, snap.data());
  return row ? rowToReport(row) : null;
}

async function getRemoteReportByToken(token: string): Promise<{ id: string; report: ReportData } | null> {
  if (!firebaseDb) return null;
  const snap = await getDocs(query(storesCollectionRef(), where('audienceToken', '==', token), limit(1)));
  const first = snap.docs[0];
  if (!first) return null;
  const row = docToRow(first.id, first.data());
  const report = row ? rowToReport(row) : null;
  if (row && report) {
    tokenToStoreIdCache.set(token, row.id);
    return { id: row.id, report };
  }
  return null;
}

async function resolveStoreIdByToken(token: string): Promise<string | null> {
  const cached = tokenToStoreIdCache.get(token);
  if (cached) return cached;
  const row = await getRemoteReportByToken(token);
  return row?.id ?? null;
}

function buildStoreEnvelope(cleanedForFirestore: ReportData) {
  return {
    storeId: cleanedForFirestore.id,
    id: cleanedForFirestore.id,
    storeName: cleanedForFirestore.storeName,
    storeKey: cleanedForFirestore.storeKey || normalizeStoreName(cleanedForFirestore.storeName),
    audienceToken: cleanedForFirestore.audienceToken,
    accessCode: normalizedPin(cleanedForFirestore.accessCode),
    facilitator: text(cleanedForFirestore.general?.facilitator),
    facilitator2: text(cleanedForFirestore.general?.facilitator2),
    updatedAt: cleanedForFirestore.updatedAt,
    reportData: cleanedForFirestore
  };
}

const defaultProductMasterKeys = new Set(DEFAULT_PRODUCT_MASTER.map((item) => productMasterDedupKey(item)));

export const NSO_FIRESTORE_MAX_BYTES = 1_048_576;
const MAX_STORED_TIMER_RECORDS = 150;

/** Membersihkan foto Base64 lama, katalog default duplikat, & batas log timer agar tidak menyentuh limit 1MB Firestore */
function stripBase64Photos(report: ReportData): ReportData {
  function clean(arr: string[] | undefined): string[] {
    return (arr ?? []).filter((url) => typeof url === 'string' && url.startsWith('http'));
  }
  const liveKeys = new Set(getLiveProductMasterSnapshot().map((item) => productMasterDedupKey(item)));
  const customProductMaster = (report.productMaster ?? []).filter((item) => {
    if (isBuiltInDefaultProductId(item.id)) return false;
    const key = productMasterDedupKey(item);
    return !defaultProductMasterKeys.has(key) && !liveKeys.has(key);
  });
  // Cap historical timer records to latest 150 unique entries to prevent unbounded document bloat
  const rawTimers = Array.isArray(report.timers) ? report.timers : [];
  const seenTimerIds = new Set<string>();
  const trimmedTimers: TimerRecord[] = [];
  for (const item of rawTimers) {
    if (!item?.id || seenTimerIds.has(item.id)) continue;
    seenTimerIds.add(item.id);
    trimmedTimers.push(item);
    if (trimmedTimers.length >= MAX_STORED_TIMER_RECORDS) break;
  }
  return {
    ...report,
    productMaster: customProductMaster,
    timers: trimmedTimers,
    general: {
      ...report.general,
      coverPhotoUrl: typeof report.general.coverPhotoUrl === 'string' && report.general.coverPhotoUrl.startsWith('http') ? report.general.coverPhotoUrl : '',
    },
    documentationPhotos: clean(report.documentationPhotos),
    layoutCounterPhotos: clean(report.layoutCounterPhotos),
    planogramPhotos: clean(report.planogramPhotos),
    crews: (report.crews ?? []).map((crew) => ({
      ...crew,
      photoUrl: typeof crew.photoUrl === 'string' && crew.photoUrl.startsWith('http') ? crew.photoUrl : '',
      groomingPhotoUrl: typeof crew.groomingPhotoUrl === 'string' && crew.groomingPhotoUrl.startsWith('http') ? crew.groomingPhotoUrl : '',
    })),
  };
}

/** Estimasi ukuran dokumen Firestore (UTF-8 bytes) setelah pembersihan payload untuk peringatan kapasitas >= 70% */
export function estimateNsoReportBytes(report: ReportData): { bytes: number; percent: number } {
  try {
    const cleaned = stripBase64Photos(report);
    const json = JSON.stringify(buildStoreEnvelope(cleaned));
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(json).length : json.length;
    const percent = Math.min(100, Math.round((bytes / NSO_FIRESTORE_MAX_BYTES) * 100));
    return { bytes, percent };
  } catch {
    return { bytes: 0, percent: 0 };
  }
}

async function writeRemoteReport(id: string, report: ReportData) {
  if (!firebaseDb) return;
  const synced = normalizeReport({ ...report, id, accessCode: normalizedPin(report.accessCode), updatedAt: nowIso() });
  const cleanedForFirestore = stripBase64Photos(synced);

  await setDoc(storeDocRef(id), buildStoreEnvelope(cleanedForFirestore), { merge: true });
}

function isTransientFirestoreError(err: unknown): boolean {
  const code = String((err as any)?.code ?? '').toLowerCase();
  const msg = String((err as any)?.message ?? err ?? '').toLowerCase();
  return (
    code.includes('aborted') ||
    code.includes('failed-precondition') ||
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('resource-exhausted') ||
    msg.includes('aborted') ||
    msg.includes('failed-precondition') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('timeout')
  );
}

async function mutateStoreReportTransactionally(
  storeId: string,
  mutator: (current: ReportData) => ReportData
): Promise<ReportData> {
  if (!firebaseDb) throw new Error('Firebase Firestore belum dikonfigurasi.');
  const refDoc = storeDocRef(storeId);
  const backoffMs = [250, 600, 1200];

  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    try {
      return await runTransaction(firebaseDb, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) {
          throw new Error('Store tidak ditemukan.');
        }
        const row = docToRow(snap.id, snap.data());
        const current = row ? rowToReport(row) : null;
        if (!current) {
          throw new Error('Data store tidak valid.');
        }
        const mutated = mutator(current);
        // No-op fast path: skip unnecessary Firestore writes when nothing changed (prevents transaction contention!)
        if (mutated === current) {
          return current;
        }
        const synced = normalizeReport({
          ...mutated,
          id: storeId,
          accessCode: normalizedPin(mutated.accessCode),
          updatedAt: nowIso(),
        });
        const cleaned = stripBase64Photos(synced);
        tx.set(refDoc, buildStoreEnvelope(cleaned), { merge: true });
        return synced;
      });
    } catch (err) {
      if (attempt < backoffMs.length && isTransientFirestoreError(err)) {
        const delay = backoffMs[attempt] + Math.floor(Math.random() * 150);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw new Error('Gagal memperbarui transaksi Firestore.');
}

async function mutateByTokenTransactionally(
  token: string,
  notFoundMessage: string,
  mutator: (current: ReportData) => ReportData
): Promise<ReportData> {
  const storeId = await resolveStoreIdByToken(token);
  if (!storeId) throw new Error(notFoundMessage);
  try {
    return await mutateStoreReportTransactionally(storeId, mutator);
  } catch (err) {
    if (err instanceof Error && err.message === 'Store tidak ditemukan.') {
      tokenToStoreIdCache.delete(token);
      const fresh = await getRemoteReportByToken(token);
      if (!fresh) throw new Error(notFoundMessage);
      return await mutateStoreReportTransactionally(fresh.id, mutator);
    }
    throw err;
  }
}

export async function testFirebaseConnection() {
  if (!firebaseDb) {
    return {
      ok: false,
      message: firebaseDiagnostics.missingEnv.length
        ? `Firebase belum aktif. Env yang belum terbaca di build: ${firebaseDiagnostics.missingEnv.join(', ')}`
        : 'Firebase belum aktif. Cek value environment variables dan redeploy production.',
      diagnostics: firebaseDiagnostics
    };
  }

  try {
    const testRef = doc(firebaseDb, STORES_COLLECTION, 'firebase_connection_test_doc');
    await setDoc(testRef, {
      diagnostic: true,
      updatedAt: nowIso(),
      source: 'NSO Firebase connection test'
    }, { merge: true });
    try { await deleteDoc(testRef); } catch { /* ignore delete test cleanup failure */ }
    return {
      ok: true,
      message: `Firebase Firestore OK${firebaseDiagnostics.projectId ? ` (${firebaseDiagnostics.projectId})` : ''}.`,
      diagnostics: firebaseDiagnostics
    };
  } catch (error) {
    const anyError = error as { code?: string; message?: string };
    return {
      ok: false,
      message: `${anyError.code ? `${anyError.code}: ` : ''}${anyError.message || 'Firebase test gagal.'}`,
      diagnostics: firebaseDiagnostics
    };
  }
}

export async function listRemoteReports() {
  if (!firebaseDb) return [];
  const queryRef = storesCollectionRef();
  
  // Timeout to prevent infinite hanging if Firebase connection fails silently
  const snap = await Promise.race([
    getDocs(queryRef),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firebase connection timeout')), 8000))
  ]);

  return snap.docs
    .map((item) => docToRow(item.id, item.data()))
    .filter((row): row is StoreRow => Boolean(row))
    .map(rowToHistory)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function loadRemoteReport(id: string): Promise<ReportData | null> {
  return await getRemoteReportById(id);
}

export async function upsertRemoteReport(report: ReportData): Promise<ReportData | null> {
  const now = nowIso();
  const localSynced = normalizeReport({ ...report, updatedAt: now });
  // Always save locally first — safety net if Firebase fails
  saveReport(localSynced);
  upsertHistory(localSynced);
  if (!firebaseDb) return localSynced;

  const refDoc = storeDocRef(report.id);
  const backoffMs = [250, 600, 1200];
  let savedReport: ReportData | null = null;

  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    try {
      savedReport = await runTransaction(firebaseDb, async (tx) => {
        const snap = await tx.get(refDoc);
        const existingRow = snap.exists() ? docToRow(snap.id, snap.data()) : null;
        const remoteCurrent = existingRow ? rowToReport(existingRow) : null;
        const merged = remoteCurrent ? mergeRemoteAudienceData(localSynced, remoteCurrent) : localSynced;
        const finalReport = normalizeReport({
          ...merged,
          id: report.id,
          accessCode: normalizedPin(merged.accessCode),
          updatedAt: nowIso(),
        });
        const cleaned = stripBase64Photos(finalReport);
        tx.set(refDoc, buildStoreEnvelope(cleaned), { merge: true });
        return finalReport;
      });
      break;
    } catch (err) {
      if (attempt < backoffMs.length && isTransientFirestoreError(err)) {
        const delay = backoffMs[attempt] + Math.floor(Math.random() * 150);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }

  // Sync merged result (e.g. newly captured customer actualTime or co-facilitator edits) back into localStorage
  if (savedReport) {
    try {
      saveReport(savedReport);
    } catch {
      // ignore storage quota warning
    }
  }
  return savedReport;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


function cleanFileName(file: File) {
  const extension = file.name.includes('.') ? file.name.split('.').pop() : 'jpg';
  return `${Date.now()}_${uid('media')}.${String(extension || 'jpg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg'}`;
}

// URL Web App Google Apps Script untuk Google Drive photo upload NSO
export const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw34WJkdZvFbz09TYdcp5Exz5prQHkCoTEjOUYk98IyACXSoF_F4LwtcPVMhZk2Nr85_g/exec';

export function pingUploadServer() {
  if (GOOGLE_SCRIPT_URL) {
    fetch(GOOGLE_SCRIPT_URL, { mode: 'no-cors' }).catch(() => {});
  }
}

export interface UploadMediaOptions {
  maxRetries?: number;
  timeoutMs?: number;
  onRetry?: (nextAttempt: number, maxAttempts: number) => void;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function waitForOnlineBrief(maxWaitMs = 4500): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('online', finish);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, maxWaitMs);
    window.addEventListener('online', finish, { once: true });
  });
}

export async function uploadMedia(file: File, storeId: string, options?: UploadMediaOptions): Promise<string> {
  if (GOOGLE_SCRIPT_URL && GOOGLE_SCRIPT_URL.startsWith('https://script.google.com')) {
    const maxAttempts = Math.max(1, Math.min(5, options?.maxRetries ?? 3));
    const timeoutMs = Math.max(8_000, options?.timeoutMs ?? 28_000);
    const base64Url = await fileToDataUrl(file);
    const extension = file.name.includes('.') ? file.name.split('.').pop() : 'jpg';
    const filename = `${Date.now()}_${uid('media')}.${String(extension || 'jpg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg'}`;
    const payloadBody = JSON.stringify({
      filename: `${storeId}_${filename}`,
      mimeType: file.type || 'image/jpeg',
      base64: base64Url
    });

    let lastError: Error = new Error('Upload foto gagal.');

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        await waitForOnlineBrief();
        const response = await fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payloadBody,
          signal: controller.signal
        });
        window.clearTimeout(timeoutId);

        if (!response.ok) {
          const nonRetryable = response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
          const err = new Error(`Google Apps Script mengembalikan HTTP status ${response.status} (${response.statusText}).`);
          if (nonRetryable) throw Object.assign(err, { noRetry: true });
          throw err;
        }

        const result = await response.json();
        const photoUrl = result.url || result.directUrl || result.fileUrl || (result.fileId ? `https://lh3.googleusercontent.com/d/${result.fileId}` : '');
        if ((result.success || result.status === 'success' || result.status === 'ONLINE') && photoUrl) {
          return photoUrl;
        }

        throw new Error(result.error || result.message || 'Script Google Drive tidak mengembalikan URL foto.');
      } catch (error) {
        window.clearTimeout(timeoutId);
        const isAbort = error instanceof Error && error.name === 'AbortError';
        const rawMsg = error instanceof Error ? error.message : String(error);
        const friendlyMsg = isAbort
          ? 'Koneksi upload timeout. Sinyal terlalu lambat.'
          : rawMsg.includes('Failed to fetch') || rawMsg.includes('NetworkError') || rawMsg.includes('Load failed')
            ? 'Gagal menghubungi server upload. Periksa koneksi internet.'
            : rawMsg;
        lastError = new Error(friendlyMsg);

        const noRetry = Boolean((error as { noRetry?: boolean } | null)?.noRetry);
        if (noRetry || attempt >= maxAttempts) {
          console.error(`Gagal upload ke Google Drive (percobaan ${attempt}/${maxAttempts}):`, error);
          throw lastError;
        }

        const backoffMs = attempt === 1 ? 1100 : 2400;
        options?.onRetry?.(attempt + 1, maxAttempts);
        await waitMs(backoffMs);
      }
    }

    throw lastError;
  }

  throw new Error('Sistem penyimpanan Google Drive belum dikonfigurasi.');
}

export async function uploadNsoPdfToDrive(
  blob: Blob,
  fileName: string,
  storeId: string,
  options?: UploadMediaOptions
): Promise<{ driveUrl: string; fileId?: string }> {
  if (!GOOGLE_SCRIPT_URL || !GOOGLE_SCRIPT_URL.startsWith('https://script.google.com')) {
    throw new Error('Sistem penyimpanan Google Drive belum dikonfigurasi.');
  }

  const safeName = (fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`)
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const pdfFile = new File([blob], safeName, { type: 'application/pdf' });
  const base64Url = await fileToDataUrl(pdfFile);
  const maxAttempts = Math.max(1, Math.min(3, options?.maxRetries ?? 2));
  const timeoutMs = Math.max(30_000, options?.timeoutMs ?? 90_000);
  const payloadBody = JSON.stringify({
    filename: `${storeId}_${safeName}`,
    mimeType: 'application/pdf',
    base64: base64Url,
  });

  let lastError: Error = new Error('Gagal menyimpan PDF NSO ke Google Drive.');

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      await waitForOnlineBrief();
      const response = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: payloadBody,
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (!response.ok) {
        const nonRetryable =
          response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
        const err = new Error(`Server Drive mengembalikan HTTP ${response.status}.`);
        if (nonRetryable) throw Object.assign(err, { noRetry: true });
        throw err;
      }

      const result = await response.json();
      const rawUrl = String(result.fileUrl || result.url || result.directUrl || '');
      const extractedId =
        String(result.fileId || '') ||
        (rawUrl.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? '') ||
        (rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1] ?? '');

      const driveUrl =
        (rawUrl && !rawUrl.includes('lh3.googleusercontent.com') ? rawUrl : '') ||
        (extractedId ? `https://drive.google.com/file/d/${extractedId}/view` : '') ||
        rawUrl;

      if ((result.success || result.status === 'success' || result.status === 'ONLINE') && driveUrl) {
        return { driveUrl, fileId: extractedId || undefined };
      }

      throw new Error(result.error || result.message || 'Server Drive tidak mengembalikan link PDF.');
    } catch (error) {
      window.clearTimeout(timeoutId);
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const rawMsg = error instanceof Error ? error.message : String(error);
      lastError = new Error(
        isAbort
          ? 'Upload PDF ke Google Drive timeout. Coba ulangi saat sinyal stabil.'
          : rawMsg.includes('Failed to fetch') || rawMsg.includes('NetworkError') || rawMsg.includes('Load failed')
            ? 'Koneksi ke Google Drive terputus. Periksa jaringan internet.'
            : rawMsg
      );

      const noRetry = Boolean((error as { noRetry?: boolean } | null)?.noRetry);
      if (noRetry || attempt >= maxAttempts) throw lastError;

      options?.onRetry?.(attempt + 1, maxAttempts);
      await waitMs(1500);
    }
  }

  throw lastError;
}

export async function getPublicStoreByToken(token: string): Promise<ReportData | null> {
  const row = await getRemoteReportByToken(token);
  return row?.report ?? null;
}

export async function submitAudienceProfile(token: string, payload: Record<string, unknown>) {
  const applyProfile = (report: ReportData): ReportData => {
    const normalized = normalizeReport(report);
    const ts = nowIso();
    const nik = String(payload.nik ?? '').trim();
    const name = String(payload.name ?? '').trim().toUpperCase();
    const groomingPhotoUrl = String(payload.groomingPhotoUrl ?? '');
    const existingIndex = normalized.crews.findIndex((crew) => (nik && crew.nik === nik) || crew.name === name);
    const nextCrew = existingIndex >= 0
      ? {
          ...normalized.crews[existingIndex],
          name,
          nik,
          level: String(payload.level ?? normalized.crews[existingIndex].level) as any,
          photoUrl: normalized.crews[existingIndex].photoUrl || groomingPhotoUrl,
          groomingPhotoUrl: groomingPhotoUrl || normalized.crews[existingIndex].groomingPhotoUrl,
          createdSource: 'audience' as const,
          updatedAt: ts,
        }
      : makeCrew({
          id: `crew_${safeId(nik || name)}`,
          name,
          nik,
          level: String(payload.level ?? 'MG1') as any,
          photoUrl: groomingPhotoUrl,
          groomingPhotoUrl,
          createdSource: 'audience',
          updatedAt: ts,
        });
    const prevCrewName = existingIndex >= 0 ? normalized.crews[existingIndex].name : '';
    const crews = existingIndex >= 0
      ? normalized.crews.map((crew, index) => index === existingIndex ? nextCrew : crew)
      : [...normalized.crews, nextCrew];
    const nextSpeedGroups = prevCrewName
      ? renameCrewInSpeedGroups(normalized.speedGroups, prevCrewName, name, ts)
      : normalized.speedGroups;
    // Allow a previously deleted crew (deterministic id crew_<nik>) to re-register via QR Peserta!
    const nextDeletedCrewIds = (normalized.deletedCrewIds ?? []).filter((id) => id !== nextCrew.id);
    return syncCrewDependentRows({
      ...normalized,
      crews,
      speedGroups: nextSpeedGroups,
      deletedCrewIds: nextDeletedCrewIds,
      updatedAt: ts,
    });
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Store tidak ditemukan.');
    saveReport(applyProfile(local));
    return;
  }

  await mutateByTokenTransactionally(token, 'Store tidak ditemukan.', applyProfile);
}

function getGroups(reportData: ReportData) {
  return Array.isArray(reportData?.speedGroups) ? reportData.speedGroups : [];
}

function groupById(reportData: ReportData, groupId: string) {
  return getGroups(reportData).find((group) => group?.id === groupId);
}

function transactionById(group: any, transactionId: string) {
  return (Array.isArray(group?.transactions) ? group.transactions : []).find((trx: any) => trx?.id === transactionId);
}

function updateGroupTransaction(reportData: ReportData, groupId: string, transactionId: string, updater: (trx: any, group: any) => any): ReportData {
  const speedGroups = getGroups(reportData).map((group) => {
    if (group?.id !== groupId) return group;
    return {
      ...group,
      transactions: (Array.isArray(group.transactions) ? group.transactions : []).map((trx: any) => {
        if (trx?.id !== transactionId) return trx;
        return updater(trx, group);
      })
    };
  });
  return syncCrewDependentRows({ ...reportData, speedGroups, updatedAt: nowIso() });
}

export async function claimAudienceTransaction(token: string, payload: { groupId: string; transactionId: string; deviceId: string }) {
  const groupId = text(payload.groupId);
  const transactionId = text(payload.transactionId);
  const deviceId = text(payload.deviceId);
  if (!groupId || !transactionId || !deviceId) throw new Error('Payload transaksi tidak lengkap.');

  const applyClaim = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    if (!group?.timerEnabled) throw new Error('Simulasi belum dimulai oleh fasilitator.');
    const trx = transactionById(group, transactionId);
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.actualTime) throw new Error('Transaksi ini sudah terekam.');
    if (trx.lockedByDeviceId && trx.lockedByDeviceId !== deviceId) throw new Error('Transaksi sudah dipilih customer lain.');
    const ts = nowIso();
    return updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      lockedByDeviceId: deviceId,
      lockedAt: current.lockedAt || ts,
      timerUpdatedAt: ts,
      actualTimeClearedAt: undefined,
    }));
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    saveReport(applyClaim(local));
    return;
  }

  await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyClaim);
}

export type AutoClaimResult = {
  status: 'claimed' | 'existing' | 'completed' | 'all_taken';
  transactionId: string;
  report: ReportData;
};

/**
 * Atomically selects & locks the first available transaction in a group for this device.
 * Safe under concurrent QR scans from multiple customers simultaneously.
 */
export async function autoClaimAudienceTransaction(
  token: string,
  payload: { groupId: string; deviceId: string; allowNextAfterCompleted?: boolean }
): Promise<AutoClaimResult> {
  const groupId = text(payload.groupId);
  const deviceId = text(payload.deviceId);
  const allowNextAfterCompleted = Boolean(payload.allowNextAfterCompleted);
  if (!groupId || !deviceId) throw new Error('Payload transaksi tidak lengkap.');

  let outcome: Omit<AutoClaimResult, 'report'> = { status: 'all_taken', transactionId: '' };

  const applyAutoClaim = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    if (!group?.timerEnabled) throw new Error('Simulasi belum dimulai oleh fasilitator.');
    const transactions = Array.isArray(group.transactions) ? group.transactions : [];

    // 1. Resume an active (unrecorded) transaction already locked by this device
    const ownActive = transactions.find(
      (trx: any) => trx?.lockedByDeviceId === deviceId && !String(trx?.actualTime ?? '').trim()
    );
    if (ownActive) {
      outcome = { status: 'existing', transactionId: ownActive.id };
      return reportData;
    }

    // 2. If this device already completed a transaction in this group, show its receipt unless explicitly taking the next one
    if (!allowNextAfterCompleted) {
      const ownCompleted = [...transactions]
        .reverse()
        .find(
          (trx: any) =>
            (trx?.capturedByDeviceId === deviceId || trx?.lockedByDeviceId === deviceId) &&
            String(trx?.actualTime ?? '').trim()
        );
      if (ownCompleted) {
        outcome = { status: 'completed', transactionId: ownCompleted.id };
        return reportData;
      }
    }

    // 3. Auto-select the first available (unclaimed & unrecorded) transaction in this group
    const firstFree = transactions.find(
      (trx: any) => !String(trx?.actualTime ?? '').trim() && !String(trx?.lockedByDeviceId ?? '').trim()
    );
    if (!firstFree) {
      outcome = { status: 'all_taken', transactionId: '' };
      return reportData;
    }

    const ts = nowIso();
    outcome = { status: 'claimed', transactionId: firstFree.id };
    return updateGroupTransaction(reportData, groupId, firstFree.id, (current) => ({
      ...current,
      lockedByDeviceId: deviceId,
      lockedAt: ts,
      timerStatus: 'idle',
      timerStartedAtMs: undefined,
      timerAccumulatedMs: 0,
      timerUpdatedAt: ts,
      actualTimeClearedAt: undefined,
    }));
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    const nextReport = applyAutoClaim(local);
    saveReport(nextReport);
    return { ...outcome, report: nextReport };
  }

  const savedReport = await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyAutoClaim);
  return { ...outcome, report: savedReport };
}

/**
 * Atomically switches a device's lock from one unrecorded transaction to another available transaction
 * (only allowed before timer has started/recorded).
 */
export async function switchAudienceTransaction(
  token: string,
  payload: { groupId: string; fromTransactionId?: string; toTransactionId: string; deviceId: string }
): Promise<ReportData> {
  const groupId = text(payload.groupId);
  const fromTransactionId = text(payload.fromTransactionId);
  const toTransactionId = text(payload.toTransactionId);
  const deviceId = text(payload.deviceId);
  if (!groupId || !toTransactionId || !deviceId) throw new Error('Payload transaksi tidak lengkap.');

  const applySwitch = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    if (!group?.timerEnabled) throw new Error('Simulasi belum dimulai oleh fasilitator.');
    const target = transactionById(group, toTransactionId);
    if (!target) throw new Error('Transaksi tidak ditemukan.');
    if (String(target.actualTime ?? '').trim()) throw new Error('Transaksi ini sudah terekam.');
    if (target.lockedByDeviceId && target.lockedByDeviceId !== deviceId) {
      throw new Error('Transaksi sudah dipilih customer lain.');
    }

    const ts = nowIso();
    const speedGroups = getGroups(reportData).map((g) => {
      if (g?.id !== groupId) return g;
      return {
        ...g,
        transactions: (Array.isArray(g.transactions) ? g.transactions : []).map((trx: any) => {
          if (
            fromTransactionId &&
            fromTransactionId !== toTransactionId &&
            trx?.id === fromTransactionId &&
            trx?.lockedByDeviceId === deviceId &&
            !String(trx?.actualTime ?? '').trim()
          ) {
            return {
              ...trx,
              lockedByDeviceId: undefined,
              lockedAt: undefined,
              timerStatus: 'idle',
              timerStartedAtMs: undefined,
              timerAccumulatedMs: undefined,
              timerUpdatedAt: ts,
              actualTimeClearedAt: undefined,
            };
          }
          if (trx?.id === toTransactionId) {
            return {
              ...trx,
              lockedByDeviceId: deviceId,
              lockedAt: trx.lockedAt || ts,
              timerStatus: trx.timerStatus === 'running' || trx.timerStatus === 'paused' ? trx.timerStatus : 'idle',
              timerUpdatedAt: ts,
              actualTimeClearedAt: undefined,
            };
          }
          return trx;
        }),
      };
    });
    return syncCrewDependentRows({ ...reportData, speedGroups, updatedAt: ts });
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    const nextReport = applySwitch(local);
    saveReport(nextReport);
    return nextReport;
  }

  return await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applySwitch);
}

/**
 * Syncs live Customer Timer state (running / paused / idle with server-calibrated epoch ms)
 * to Firestore so Facilitator & all other devices see the exact same live stopwatch in real time.
 */
export async function syncAudienceTimerState(
  token: string,
  payload: {
    groupId: string;
    transactionId: string;
    deviceId: string;
    timerStatus: SyncedTimerStatus;
    timerStartedAtMs?: number;
    timerAccumulatedMs: number;
  }
): Promise<ReportData | null> {
  const groupId = text(payload.groupId);
  const transactionId = text(payload.transactionId);
  const deviceId = text(payload.deviceId);
  if (!groupId || !transactionId || !deviceId) return null;

  const applyTimerState = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    const trx = transactionById(group, transactionId);
    if (!group || !trx) return reportData;
    if (String(trx.actualTime ?? '').trim()) return reportData;
    if (trx.lockedByDeviceId && trx.lockedByDeviceId !== deviceId) return reportData;

    const ts = nowIso();
    return updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      lockedByDeviceId: current.lockedByDeviceId || deviceId,
      lockedAt: current.lockedAt || ts,
      timerStatus: payload.timerStatus,
      timerStartedAtMs: payload.timerStatus === 'running' ? payload.timerStartedAtMs : undefined,
      timerAccumulatedMs: Math.max(0, Math.round(payload.timerAccumulatedMs || 0)),
      timerUpdatedAt: ts,
      actualTimeClearedAt: undefined,
    }));
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) return null;
    const next = applyTimerState(local);
    saveReport(next);
    return next;
  }

  return await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyTimerState);
}

export async function submitAudienceTransactionNote(token: string, payload: { groupId: string; transactionId: string; deviceId: string; keterangan: string }) {
  const groupId = text(payload.groupId);
  const transactionId = text(payload.transactionId);
  const deviceId = text(payload.deviceId);
  const note = text(payload.keterangan) || '-';

  const applyNote = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    const trx = transactionById(group, transactionId);
    if (!group) throw new Error('Simulasi belum dimulai oleh fasilitator.');
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (!group.timerEnabled && !(deviceId && trx.lockedByDeviceId === deviceId)) {
      throw new Error('Simulasi belum dimulai oleh fasilitator.');
    }
    if (trx.lockedByDeviceId && trx.lockedByDeviceId !== deviceId) throw new Error('Transaksi sedang dipakai customer lain.');
    return updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      keterangan: note,
      noteUpdatedAt: nowIso()
    }));
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    saveReport(applyNote(local));
    return;
  }

  await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyNote);
}

export async function submitAudienceTimer(token: string, payload: TimerRecord): Promise<ReportData> {
  const groupId = text(payload.groupId);
  const transactionId = text(payload.transactionId);
  const deviceId = text(payload.deviceId);
  const elapsedText = text(payload.elapsedText);
  if (!groupId || !transactionId || !elapsedText) throw new Error('Payload timer tidak lengkap.');

  const applyTimer = (reportData: ReportData): ReportData => {
    const group = groupById(reportData, groupId);
    const trx = transactionById(group, transactionId);
    if (!group) throw new Error('Kelompok timer belum diaktifkan fasilitator.');
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (!group.timerEnabled && !(deviceId && trx.lockedByDeviceId === deviceId)) {
      throw new Error('Kelompok timer belum diaktifkan fasilitator.');
    }
    if (String(trx.actualTime ?? '').trim()) return reportData;
    if (trx.lockedByDeviceId && deviceId && trx.lockedByDeviceId !== deviceId) {
      throw new Error('Transaksi sudah dipilih customer lain.');
    }
    const ts = nowIso();
    const recordTs = text(payload.createdAt) || ts;
    let nextData = updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      actualTime: elapsedText,
      keterangan: text(payload.keterangan) || current.keterangan || '-',
      capturedAt: recordTs,
      capturedByDeviceId: deviceId,
      lockedByDeviceId: current.lockedByDeviceId || deviceId,
      lockedAt: current.lockedAt || recordTs,
      timerStatus: 'idle',
      timerStartedAtMs: undefined,
      timerAccumulatedMs: undefined,
      timerUpdatedAt: ts,
      customerName: text(payload.customerName) || current.customerName || '',
      cashierCrewId: text(payload.cashierCrewId) || current.cashierCrewId || '',
      cashierCrewName: text(payload.cashierCrewName) || current.cashierCrewName || '',
      actualTimeClearedAt: undefined,
    }));
    const timers = Array.isArray(reportData.timers) ? reportData.timers : [];
    nextData = syncCrewDependentRows({
      ...nextData,
      timers: [{ ...payload, createdAt: recordTs }, ...timers.filter((timer: any) => timer?.id !== payload.id)],
    });
    return nextData;
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    const nextReport = applyTimer(local);
    saveReport(nextReport);
    return nextReport;
  }

  return await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyTimer);
}

/**
 * Atomically starts/stops a Simulasi Team group timer session across all connected devices immediately.
 */
export async function setFacilitatorGroupTimer(
  storeId: string,
  groupId: string,
  enabled: boolean,
  roleSnapshot?: {
    modeLabel?: string;
    roleAssignments?: SpeedAccuracyGroup['roleAssignments'];
    roleComposition?: string;
    teamMembers?: string;
    roleUpdatedAt?: string;
  }
): Promise<ReportData | null> {
  const ts = nowIso();
  const applyToggle = (current: ReportData): ReportData => ({
    ...current,
    activeSpeedGroupId: enabled ? groupId : '',
    timerSessionActive: enabled,
    timerSessionUpdatedAt: ts,
    speedGroups: (current.speedGroups ?? []).map((g) => {
      if (g.id !== groupId) {
        return {
          ...g,
          timerEnabled: false,
          timerStateUpdatedAt: ts,
        };
      }
      const nextGroup: SpeedAccuracyGroup = {
        ...g,
        timerEnabled: enabled,
        timerStateUpdatedAt: ts,
      };
      if (roleSnapshot) {
        const snapRoles = sanitizeRoleAssignments(roleSnapshot.roleAssignments);
        const remoteRoles = sanitizeRoleAssignments(g.roleAssignments);
        const snapHasRoles = Object.values(snapRoles).some((arr) => arr.some((v) => Boolean(v.trim())));
        const remoteHasRoles = Object.values(remoteRoles).some((arr) => arr.some((v) => Boolean(v.trim())));
        const snapIsNewer =
          (roleSnapshot.roleUpdatedAt && isNewerIso(roleSnapshot.roleUpdatedAt, g.roleUpdatedAt)) ||
          (snapHasRoles && !remoteHasRoles);
        if (snapIsNewer) {
          const resolvedMode = roleSnapshot.modeLabel || g.modeLabel;
          nextGroup.modeLabel = resolvedMode;
          nextGroup.roleAssignments = snapRoles;
          nextGroup.teamMembers =
            Object.values(snapRoles).flat().filter(Boolean).join('\n') || roleSnapshot.teamMembers || '';
          nextGroup.roleComposition =
            roleSnapshot.roleComposition || buildRoleComposition(resolvedMode, snapRoles);
          nextGroup.roleUpdatedAt = roleSnapshot.roleUpdatedAt || ts;
        }
      }
      return nextGroup;
    }),
    updatedAt: ts,
  });

  if (!firebaseDb) return null;
  const saved = await mutateStoreReportTransactionally(storeId, applyToggle);
  try {
    saveReport(saved);
  } catch {
    // ignore storage quota warning
  }
  return saved;
}

/**
 * Atomically resets & unlocks any transaction slot (recorded, running, paused, or stuck locked by an abandoned device).
 */
export async function resetFacilitatorTransaction(
  storeId: string,
  groupId: string,
  transactionId: string
): Promise<ReportData | null> {
  const ts = nowIso();
  const applyReset = (current: ReportData): ReportData => ({
    ...current,
    timers: (current.timers ?? []).filter((t) => t.transactionId !== transactionId),
    speedGroups: (current.speedGroups ?? []).map((g) => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        transactions: (g.transactions ?? []).map((trx) => {
          if (trx.id !== transactionId) return trx;
          return {
            ...trx,
            actualTime: '',
            capturedAt: undefined,
            capturedByDeviceId: undefined,
            lockedByDeviceId: undefined,
            lockedAt: undefined,
            timerStatus: 'idle',
            timerStartedAtMs: undefined,
            timerAccumulatedMs: undefined,
            timerUpdatedAt: ts,
            actualTimeClearedAt: ts,
          };
        }),
      };
    }),
    updatedAt: ts,
  });

  if (!firebaseDb) return null;
  const saved = await mutateStoreReportTransactionally(storeId, applyReset);
  try {
    saveReport(saved);
  } catch {
    // ignore
  }
  return saved;
}

/**
 * Atomically toggles public QR links (Checklist Kesiapan / Sisa Produk) without waiting for debounced autosave.
 */
export async function toggleFacilitatorPublicLink(
  storeId: string,
  field: 'readinessChecklistEnabled' | 'leftoverInputEnabled',
  enabled: boolean
): Promise<ReportData | null> {
  const ts = nowIso();
  const applyToggle = (current: ReportData): ReportData => ({
    ...current,
    [field]: enabled,
    ...(field === 'readinessChecklistEnabled'
      ? { readinessEnabledUpdatedAt: ts }
      : { leftoverEnabledUpdatedAt: ts }),
    updatedAt: ts,
  });

  if (!firebaseDb) return null;
  const saved = await mutateStoreReportTransactionally(storeId, applyToggle);
  try {
    saveReport(saved);
  } catch {
    // ignore
  }
  return saved;
}

/**
 * Atomically syncs Barista KSK / Ice Tea stopwatch state (Start / Stop / Reset) across facilitator devices.
 */
export async function syncFacilitatorCrewTimer(
  storeId: string,
  crewId: string,
  metric: 'ksk' | 'iceTea',
  payload: {
    status: SyncedTimerStatus;
    startedAtMs?: number;
    accumulatedMs?: number;
    timeValue?: string;
  }
): Promise<ReportData | null> {
  const ts = nowIso();
  const applyCrewTimer = (current: ReportData): ReportData => ({
    ...current,
    speedRows: (current.speedRows ?? []).map((row) => {
      if (row.crewId !== crewId) return row;
      if (metric === 'ksk') {
        return {
          ...row,
          ...(payload.timeValue !== undefined ? { kskTime: payload.timeValue } : {}),
          kskTimerStatus: payload.status,
          kskTimerStartedAtMs: payload.status === 'running' ? payload.startedAtMs : undefined,
          kskTimerAccumulatedMs: payload.status === 'idle' ? undefined : Math.max(0, Math.round(payload.accumulatedMs || 0)),
          kskTimerUpdatedAt: ts,
        };
      }
      return {
        ...row,
        ...(payload.timeValue !== undefined ? { iceTeaTime: payload.timeValue } : {}),
        iceTeaTimerStatus: payload.status,
        iceTeaTimerStartedAtMs: payload.status === 'running' ? payload.startedAtMs : undefined,
        iceTeaTimerAccumulatedMs: payload.status === 'idle' ? undefined : Math.max(0, Math.round(payload.accumulatedMs || 0)),
        iceTeaTimerUpdatedAt: ts,
      };
    }),
    updatedAt: ts,
  });

  if (!firebaseDb) return null;
  const saved = await mutateStoreReportTransactionally(storeId, applyCrewTimer);
  try {
    saveReport(saved);
  } catch {
    // ignore
  }
  return saved;
}

export async function submitAudienceReadinessChecklist(
  token: string,
  changedItems: ReadinessItem[]
): Promise<ReportData> {
  const applyChecklist = (current: ReportData): ReportData => {
    const incomingMap = new Map(changedItems.map((item) => [item.id, item]));
    const existingList = Array.isArray(current.readinessChecklist) ? current.readinessChecklist : [];
    const seen = new Set<string>();
    const mergedList = existingList.map((existing) => {
      seen.add(existing.id);
      const incoming = incomingMap.get(existing.id);
      if (!incoming) return existing;
      if (!existing.updatedAt || !incoming.updatedAt || incoming.updatedAt >= existing.updatedAt) {
        return { ...existing, ...incoming };
      }
      return existing;
    });
    for (const incoming of changedItems) {
      if (!seen.has(incoming.id)) {
        mergedList.push(incoming);
      }
    }
    return syncCrewDependentRows(
      applyReadinessToSummary({
        ...current,
        readinessChecklist: mergedList,
        updatedAt: nowIso(),
      })
    );
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link checklist tidak valid.');
    const updated = applyChecklist(local);
    saveReport(updated);
    return updated;
  }

  const saved = await mutateByTokenTransactionally(token, 'Link checklist tidak valid.', applyChecklist);
  try {
    saveReport(saved);
  } catch {
    // ignore storage quota warning
  }
  return saved;
}

export async function submitAudienceLeftoverProducts(
  token: string,
  payload: { items: LeftoverProductLine[]; deletedIds?: string[] }
): Promise<ReportData> {
  const applyLeftover = (current: ReportData): ReportData => {
    const deletedSet = new Set([
      ...(current.deletedLeftoverIds ?? []),
      ...(payload.deletedIds ?? []),
    ]);
    const mergedMap = new Map<string, LeftoverProductLine>();
    for (const existing of current.leftoverProducts ?? []) {
      if (!existing?.id || deletedSet.has(existing.id)) continue;
      mergedMap.set(existing.id, existing);
    }
    for (const incoming of payload.items ?? []) {
      if (!incoming?.id || deletedSet.has(incoming.id)) continue;
      const existing = mergedMap.get(incoming.id);
      if (!existing) {
        mergedMap.set(incoming.id, incoming);
        continue;
      }
      const existingAt = existing.updatedAt ?? '';
      const incomingAt = incoming.updatedAt ?? '';
      if (!existingAt || !incomingAt || incomingAt >= existingAt) {
        mergedMap.set(incoming.id, incoming);
      }
    }
    return syncCrewDependentRows({
      ...current,
      leftoverProducts: Array.from(mergedMap.values()),
      deletedLeftoverIds: Array.from(deletedSet),
      updatedAt: nowIso(),
    });
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link sisa produk tidak valid.');
    const updated = applyLeftover(local);
    saveReport(updated);
    return updated;
  }

  const saved = await mutateByTokenTransactionally(token, 'Link sisa produk tidak valid.', applyLeftover);
  try {
    saveReport(saved);
  } catch {
    // ignore storage quota warning
  }
  return saved;
}

function snapshotHasDocs(snapshot: QuerySnapshot<DocumentData>) {
  return snapshot.docs.length > 0;
}

export function subscribeReports(callback: (remoteItems: StoreHistoryItem[]) => void): Unsubscribe {
  if (!firebaseDb) return () => undefined;
  return onSnapshot(
    storesCollectionRef(),
    (snap) => {
      const items = snap.docs
        .map((item) => docToRow(item.id, item.data()))
        .filter((row): row is StoreRow => Boolean(row))
        .map(rowToHistory)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      callback(items);
    },
    () => { /* keep UI on local fallback when cloud listener fails */ }
  );
}

export function subscribeReport(id: string, callback: (data: ReportData) => void): Unsubscribe {
  if (!firebaseDb || !id) return () => undefined;
  return onSnapshot(
    storeDocRef(id),
    (snap) => {
      const row = docToRow(snap.id, snap.data());
      if (row) {
        const report = rowToReport(row);
        if (report) callback(report);
      }
    },
    () => { /* keep UI on local fallback when cloud listener fails */ }
  );
}

export function subscribeReportByToken(
  token: string,
  callback: (report?: ReportData) => void
): Unsubscribe {
  if (!firebaseDb || !token) return () => undefined;
  return onSnapshot(
    query(storesCollectionRef(), where('audienceToken', '==', token), limit(1)),
    (snapshot) => {
      if (!snapshotHasDocs(snapshot)) return;
      const first = snapshot.docs[0];
      const row = docToRow(first.id, first.data());
      const report = row ? rowToReport(row) : null;
      if (row && report) {
        tokenToStoreIdCache.set(token, row.id);
        callback(report);
      } else {
        callback();
      }
    },
    () => { /* keep UI on local fallback when cloud listener fails */ }
  );
}

export async function deleteStoreMedia(storeId: string) {
  // We use ImgBB which hosts files anonymously, no need to delete them explicitly
  return;
}

export async function deleteRemoteReport(id: string) {
  if (!firebaseDb) return;
  await deleteStoreMedia(id);
  await deleteDoc(storeDocRef(id));
}

