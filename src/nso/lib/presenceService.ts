import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseDb } from './firebaseClient';
import { getServerNowMs } from './serverTime';

export interface ActiveNsoEditor {
  sessionId: string;
  name: string;
  updatedAtMs: number;
}

const HEARTBEAT_MS = 45_000;
const STALE_CUTOFF_MS = 95_000;
const SESSION_KEY = 'nso-editor-presence-session-id';

function getPresenceSessionId(): string {
  if (typeof window === 'undefined') return `srv_${Date.now().toString(36)}`;
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `ed_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return `ed_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

/**
 * Tracks active co-facilitators editing the same NSO store using an ISOLATED subcollection
 * (`stores/{storeId}/active_editors/{sessionId}`) so it NEVER touches the main store document
 * or interferes with autosave / Customer Timer transactions.
 *
 * Silently degrades with zero UI errors if Firestore rules or offline state block subcollection access.
 */
export function subscribeNsoStorePresence(
  storeId: string,
  editorName: string,
  onPeersChange: (peers: ActiveNsoEditor[]) => void
): () => void {
  if (!firebaseDb || !storeId) {
    onPeersChange([]);
    return () => {};
  }

  const db = firebaseDb;
  const selfId = getPresenceSessionId();
  const cleanName = String(editorName || '').trim() || 'Fasilitator';
  const colRef = collection(db, 'stores', storeId, 'active_editors');
  const selfRef = doc(db, 'stores', storeId, 'active_editors', selfId);

  let disposed = false;
  let lastDocs: ActiveNsoEditor[] = [];

  const emitActivePeers = () => {
    if (disposed) return;
    const now = getServerNowMs();
    const active = lastDocs.filter(
      (item) =>
        item.sessionId !== selfId &&
        Number.isFinite(item.updatedAtMs) &&
        now - item.updatedAtMs < STALE_CUTOFF_MS
    );
    onPeersChange(active);
  };

  const writeHeartbeat = () => {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    void setDoc(
      selfRef,
      {
        sessionId: selfId,
        name: cleanName.slice(0, 60),
        updatedAtMs: getServerNowMs(),
      },
      { merge: true }
    ).catch(() => {
      // Silent degrade: never interrupt facilitator workflow if rules/network disallow presence writes
    });
  };

  const removePresence = () => {
    void deleteDoc(selfRef).catch(() => {
      // ignore cleanup failures on close/offline
    });
  };

  writeHeartbeat();

  let unsubSnap: Unsubscribe | null = null;
  try {
    unsubSnap = onSnapshot(
      colRef,
      (snapshot) => {
        if (disposed) return;
        const rows: ActiveNsoEditor[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (!data) return;
          const sid = String(data.sessionId || docSnap.id || '').trim();
          const name = String(data.name || 'Fasilitator').trim();
          const updatedAtMs = Number(data.updatedAtMs || 0);
          if (sid && updatedAtMs > 0) {
            rows.push({ sessionId: sid, name, updatedAtMs });
          }
        });
        lastDocs = rows;
        emitActivePeers();
      },
      () => {
        // Silent degrade if subcollection read is denied or offline
        if (!disposed) onPeersChange([]);
      }
    );
  } catch {
    onPeersChange([]);
  }

  const heartbeatTimer = window.setInterval(() => {
    writeHeartbeat();
    emitActivePeers();
  }, HEARTBEAT_MS);

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      writeHeartbeat();
      emitActivePeers();
    }
  };
  const onPageHide = () => {
    removePresence();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);

  return () => {
    disposed = true;
    window.clearInterval(heartbeatTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    try {
      unsubSnap?.();
    } catch {
      // ignore
    }
    removePresence();
  };
}
