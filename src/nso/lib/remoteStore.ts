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
import { CrewMember, DEFAULT_STORE_PIN, LeftoverProductLine, ReadinessItem, ReportData, StoreHistoryItem, TimerRecord } from './types';
import {
  DEFAULT_PRODUCT_MASTER,
  isBuiltInDefaultProductId,
  productMasterDedupKey,
} from './productMaster';
import { getLiveProductMasterSnapshot } from './liveProductMaster';
import { normalizeStoreName, uid } from './normalize';
import { makeCrew, syncCrewDependentRows } from './reportDefaults';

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
  return new Date().toISOString();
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

export function mergeRemoteAudienceData(localReport: ReportData, remoteReport: ReportData | null): ReportData {
  if (!remoteReport) return localReport;
  const local = syncCrewDependentRows(localReport);
  const remote = syncCrewDependentRows(remoteReport);

  const crews = local.crews;
  const deletedSet = new Set(local.deletedCrewIds ?? []);
  const remoteAudienceCrews = remote.crews.filter(
    (remoteCrew) => remoteCrew.createdSource === 'audience' && !crews.some((crew) => sameCrew(crew, remoteCrew)) && !deletedSet.has(remoteCrew.id)
  );

  const deletedGroupSet = new Set([
    ...(local.deletedSpeedGroupIds ?? []),
    ...(remote.deletedSpeedGroupIds ?? []),
  ]);
  const deletedTrxSet = new Set([
    ...(local.deletedTransactionIds ?? []),
    ...(remote.deletedTransactionIds ?? []),
  ]);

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
      const mergedTrx = group.transactions
        .filter((trx) => !deletedTrxSet.has(trx.id))
        .map((trx) => {
          const remoteTrx = remoteGroup.transactions.find((item) => item.id === trx.id);
          if (!remoteTrx) return trx;

          const localActual = String(trx.actualTime ?? '').trim();
          const remoteActual = String(remoteTrx.actualTime ?? '').trim();
          let resolvedActual = '';
          if (localActual) {
            resolvedActual = localActual;
          } else if (remoteActual) {
            if (trx.actualTimeClearedAt && (!remoteTrx.capturedAt || trx.actualTimeClearedAt > remoteTrx.capturedAt)) {
              resolvedActual = '';
            } else {
              resolvedActual = remoteActual;
            }
          }

          const localKetClean = cleanKeterangan(trx.keterangan);
          const remoteKetClean = cleanKeterangan(remoteTrx.keterangan);
          let resolvedKet = trx.keterangan ?? '';
          if (!localKetClean && remoteKetClean) {
            resolvedKet = remoteTrx.keterangan;
          } else if (
            localKetClean &&
            remoteKetClean &&
            remoteTrx.noteUpdatedAt &&
            (!trx.noteUpdatedAt || remoteTrx.noteUpdatedAt > trx.noteUpdatedAt)
          ) {
            resolvedKet = remoteTrx.keterangan;
          }

          const localGap = String(trx.gapFinding ?? '').trim();
          const localCorr = String(trx.correction ?? '').trim();
          const latestNoteAt = [trx.noteUpdatedAt, remoteTrx.noteUpdatedAt].filter(Boolean).sort().pop();
          const clearedByFacilitator = Boolean(
            !resolvedActual &&
              trx.actualTimeClearedAt &&
              (!remoteTrx.lockedAt || trx.actualTimeClearedAt > remoteTrx.lockedAt)
          );

          return {
            ...trx,
            actualTime: resolvedActual,
            keterangan: resolvedKet,
            gapFinding: localGap ? trx.gapFinding : (remoteTrx.gapFinding ?? ''),
            correction: localCorr ? trx.correction : (remoteTrx.correction ?? ''),
            capturedAt: resolvedActual ? (trx.capturedAt || remoteTrx.capturedAt) : undefined,
            capturedByDeviceId: clearedByFacilitator ? undefined : (trx.capturedByDeviceId || remoteTrx.capturedByDeviceId),
            lockedByDeviceId: clearedByFacilitator ? undefined : (trx.lockedByDeviceId || remoteTrx.lockedByDeviceId),
            lockedAt: clearedByFacilitator ? undefined : (trx.lockedAt || remoteTrx.lockedAt),
            noteUpdatedAt: latestNoteAt,
            customerName: trx.customerName || remoteTrx.customerName || '',
            cashierCrewId: trx.cashierCrewId || remoteTrx.cashierCrewId || '',
            cashierCrewName: trx.cashierCrewName || remoteTrx.cashierCrewName || '',
            actualTimeClearedAt: resolvedActual ? undefined : (trx.actualTimeClearedAt || remoteTrx.actualTimeClearedAt),
          };
        });

      const localTrxIds = new Set(group.transactions.map((t) => t.id));
      const missingRemoteTrx = remoteGroup.transactions.filter(
        (t) => !localTrxIds.has(t.id) && !deletedTrxSet.has(t.id)
      );

      return {
        ...group,
        transactions: [...mergedTrx, ...missingRemoteTrx]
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

  const mergedReport = syncCrewDependentRows({
    ...local,
    crews: [...crews, ...remoteAudienceCrews],
    timers,
    speedGroups: mergedSpeedGroups,
    readinessChecklist: readinessMerged.items,
    readinessChecklistEnabled: local.readinessChecklistEnabled ?? remote.readinessChecklistEnabled,
    leftoverProducts: leftoverMerged,
    leftoverInputEnabled: local.leftoverInputEnabled ?? remote.leftoverInputEnabled,
    deletedLeftoverIds: Array.from(deletedLeftoverSet),
    deletedReadinessIds: Array.from(deletedReadinessSet),
    deletedSpeedGroupIds: Array.from(deletedGroupSet),
    deletedTransactionIds: Array.from(deletedTrxSet),
    timerSessionActive: local.timerSessionActive ?? remote.timerSessionActive,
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

/** Membersihkan foto Base64 lama & duplikasi katalog produk default/Google Sheet agar tidak menyebabkan error 1MB di Firestore */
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
  return {
    ...report,
    productMaster: customProductMaster,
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

export async function upsertRemoteReport(report: ReportData) {
  const now = nowIso();
  const localSynced = normalizeReport({ ...report, updatedAt: now });
  // Always save locally first — safety net if Firebase fails
  saveReport(localSynced);
  upsertHistory(localSynced);
  if (!firebaseDb) return;

  const refDoc = storeDocRef(report.id);
  const savedReport = await runTransaction(firebaseDb, async (tx) => {
    const snap = await tx.get(refDoc);
    const existingRow = snap.exists() ? docToRow(snap.id, snap.data()) : null;
    const remoteCurrent = existingRow ? rowToReport(existingRow) : null;
    const merged = remoteCurrent ? mergeRemoteAudienceData(localSynced, remoteCurrent) : localSynced;
    const finalReport = normalizeReport({
      ...merged,
      id: report.id,
      accessCode: normalizedPin(merged.accessCode),
      updatedAt: now,
    });
    const cleaned = stripBase64Photos(finalReport);
    tx.set(refDoc, buildStoreEnvelope(cleaned), { merge: true });
    return finalReport;
  });

  // Sync merged result (e.g. newly captured customer actualTime) back into localStorage
  try {
    saveReport(savedReport);
  } catch {
    // ignore storage quota warning
  }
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

export async function uploadMedia(file: File, storeId: string): Promise<string> {
  if (GOOGLE_SCRIPT_URL && GOOGLE_SCRIPT_URL.startsWith('https://script.google.com')) {
    try {
      const base64Url = await fileToDataUrl(file);
      const extension = file.name.includes('.') ? file.name.split('.').pop() : 'jpg';
      const filename = `${Date.now()}_${uid('media')}.${String(extension || 'jpg').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg'}`;

      const response = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          filename: `${storeId}_${filename}`,
          mimeType: file.type || 'image/jpeg',
          base64: base64Url
        })
      });

      if (!response.ok) {
        throw new Error(`Google Apps Script mengembalikan HTTP status ${response.status} (${response.statusText}).`);
      }

      const result = await response.json();

      const photoUrl = result.url || result.directUrl || result.fileUrl || (result.fileId ? `https://lh3.googleusercontent.com/d/${result.fileId}` : '');
      if ((result.success || result.status === 'success' || result.status === 'ONLINE') && photoUrl) {
        return photoUrl;
      }

      throw new Error(result.error || result.message || 'Script Google Drive tidak mengembalikan URL foto.');
    } catch (error) {
      console.error('Gagal upload ke Google Drive:', error);
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed')) {
        throw new Error('Gagal menghubungi Google Apps Script. Pastikan koneksi internet aktif.');
      }
      throw new Error(msg);
    }
  }

  throw new Error('Sistem penyimpanan Google Drive belum dikonfigurasi.');
}

export async function getPublicStoreByToken(token: string): Promise<ReportData | null> {
  const row = await getRemoteReportByToken(token);
  return row?.report ?? null;
}

export async function submitAudienceProfile(token: string, payload: Record<string, unknown>) {
  const applyProfile = (report: ReportData): ReportData => {
    const normalized = normalizeReport(report);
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
          createdSource: 'audience' as const
        }
      : makeCrew({
          id: `crew_${safeId(nik || name)}`,
          name,
          nik,
          level: String(payload.level ?? 'MG1') as any,
          photoUrl: groomingPhotoUrl,
          groomingPhotoUrl,
          createdSource: 'audience'
        });
    const crews = existingIndex >= 0
      ? normalized.crews.map((crew, index) => index === existingIndex ? nextCrew : crew)
      : [...normalized.crews, nextCrew];
    return syncCrewDependentRows({ ...normalized, crews, updatedAt: nowIso() });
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
    return updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      lockedByDeviceId: deviceId,
      lockedAt: current.lockedAt || nowIso()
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

    outcome = { status: 'claimed', transactionId: firstFree.id };
    return updateGroupTransaction(reportData, groupId, firstFree.id, (current) => ({
      ...current,
      lockedByDeviceId: deviceId,
      lockedAt: nowIso(),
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
              actualTimeClearedAt: ts,
            };
          }
          if (trx?.id === toTransactionId) {
            return {
              ...trx,
              lockedByDeviceId: deviceId,
              lockedAt: trx.lockedAt || ts,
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

export async function submitAudienceTimer(token: string, payload: TimerRecord) {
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
    let nextData = updateGroupTransaction(reportData, groupId, transactionId, (current) => ({
      ...current,
      actualTime: elapsedText,
      keterangan: text(payload.keterangan) || current.keterangan || '-',
      capturedAt: text(payload.createdAt) || nowIso(),
      capturedByDeviceId: deviceId,
      lockedByDeviceId: current.lockedByDeviceId || deviceId,
      lockedAt: current.lockedAt || text(payload.createdAt) || nowIso(),
      customerName: text(payload.customerName) || current.customerName || '',
      cashierCrewId: text(payload.cashierCrewId) || current.cashierCrewId || '',
      cashierCrewName: text(payload.cashierCrewName) || current.cashierCrewName || '',
      actualTimeClearedAt: undefined,
    }));
    const timers = Array.isArray(reportData.timers) ? reportData.timers : [];
    nextData = syncCrewDependentRows({
      ...nextData,
      timers: [payload, ...timers.filter((timer: any) => timer?.id !== payload.id)],
    });
    return nextData;
  };

  if (!firebaseDb) {
    const local = findReportByToken(token);
    if (!local) throw new Error('Link timer tidak valid.');
    saveReport(applyTimer(local));
    return;
  }

  await mutateByTokenTransactionally(token, 'Link timer tidak valid.', applyTimer);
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

