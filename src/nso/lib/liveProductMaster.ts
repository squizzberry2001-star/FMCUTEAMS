import { useCallback, useEffect, useState } from 'react';
import { ProductMasterItem } from './types';
import {
  DEFAULT_PRODUCT_MASTER,
  NSO_PRODUCT_MASTER_SHEET_ID,
  NSO_PRODUCT_MASTER_SHEET_URL,
} from './productMaster';

const STORAGE_KEY = 'fmcu_nso_live_product_master_v1';
const CACHE_TTL_MS = 5 * 60 * 1000; // Revalidate live Google Sheet every 5 minutes

export interface LiveProductMasterState {
  items: ProductMasterItem[];
  source: 'sheet' | 'cache' | 'default';
  syncedAt: string;
  fetchedAtMs: number;
  syncing: boolean;
  error: string;
  sourceId: string;
  sourceUrl: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  });
}

function readCachedItems(): { items: ProductMasterItem[]; syncedAt: string; fetchedAtMs: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.items) || parsed.items.length < 10) return null;
    return {
      items: parsed.items as ProductMasterItem[],
      syncedAt: typeof parsed.syncedAt === 'string' ? parsed.syncedAt : '',
      fetchedAtMs: typeof parsed.fetchedAtMs === 'number' ? parsed.fetchedAtMs : 0,
    };
  } catch {
    return null;
  }
}

function writeCachedItems(items: ProductMasterItem[], syncedAt: string, fetchedAtMs: number) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        sourceId: NSO_PRODUCT_MASTER_SHEET_ID,
        items,
        syncedAt,
        fetchedAtMs,
      })
    );
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

const initialCache = readCachedItems();

let storeState: LiveProductMasterState = {
  items: initialCache?.items ?? DEFAULT_PRODUCT_MASTER,
  source: initialCache ? 'cache' : 'default',
  syncedAt: initialCache?.syncedAt ?? '',
  fetchedAtMs: initialCache?.fetchedAtMs ?? 0,
  syncing: false,
  error: '',
  sourceId: NSO_PRODUCT_MASTER_SHEET_ID,
  sourceUrl: NSO_PRODUCT_MASTER_SHEET_URL,
};

let inFlightPromise: Promise<ProductMasterItem[]> | null = null;

export function getLiveProductMasterSnapshot(): ProductMasterItem[] {
  return storeState.items.length ? storeState.items : DEFAULT_PRODUCT_MASTER;
}

export async function refreshLiveProductMaster(force = false): Promise<ProductMasterItem[]> {
  const now = Date.now();
  if (!force && storeState.fetchedAtMs > 0 && now - storeState.fetchedAtMs < CACHE_TTL_MS) {
    return storeState.items;
  }
  if (inFlightPromise && !force) {
    return inFlightPromise;
  }

  storeState = { ...storeState, syncing: true, error: '' };
  emitChange();

  let task: Promise<ProductMasterItem[]> | null = null;
  task = (async () => {
    try {
      const endpoint = force
        ? `/api/nso/product-master?refresh=1&_t=${Date.now()}`
        : '/api/nso/product-master';
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        let msg = `HTTP ${response.status}`;
        try {
          const errBody = await response.json();
          if (errBody?.message) msg = String(errBody.message);
        } catch {
          // ignore non-JSON error
        }
        throw new Error(msg);
      }
      const data = await response.json();
      if (!data?.ok || !Array.isArray(data?.items) || data.items.length === 0) {
        throw new Error(data?.message || 'Data produk dari Google Sheet kosong.');
      }

      const nextItems = data.items as ProductMasterItem[];
      const syncedAt = typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString();
      const fetchedAtMs = Date.now();
      writeCachedItems(nextItems, syncedAt, fetchedAtMs);

      storeState = {
        ...storeState,
        items: nextItems,
        source: 'sheet',
        syncedAt,
        fetchedAtMs,
        syncing: false,
        error: '',
        sourceId: typeof data.sourceId === 'string' ? data.sourceId : NSO_PRODUCT_MASTER_SHEET_ID,
        sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : NSO_PRODUCT_MASTER_SHEET_URL,
      };
      emitChange();
      return nextItems;
    } catch (err) {
      storeState = {
        ...storeState,
        syncing: false,
        error: err instanceof Error ? err.message : 'Gagal sinkronisasi master produk.',
      };
      emitChange();
      return storeState.items;
    } finally {
      if (inFlightPromise === task) {
        inFlightPromise = null;
      }
    }
  })();

  inFlightPromise = task;
  return task;
}

export function useLiveProductMaster() {
  const [state, setState] = useState<LiveProductMasterState>(storeState);

  useEffect(() => {
    const syncLocal = () => setState(storeState);
    listeners.add(syncLocal);
    syncLocal();
    // Auto-sync in background when stale (> 5 min) or never synced yet
    if (storeState.fetchedAtMs === 0 || Date.now() - storeState.fetchedAtMs >= CACHE_TTL_MS) {
      void refreshLiveProductMaster(false);
    }
    return () => {
      listeners.delete(syncLocal);
    };
  }, []);

  const refresh = useCallback(() => refreshLiveProductMaster(true), []);

  return { ...state, refresh };
}
