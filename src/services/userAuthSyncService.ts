import { User } from '../types';
import {
  CLOUDFLARE_D1_API_URL,
  GAS_VAULT_API_URL,
  isD1QuotaExhausted,
  inspectD1ErrorPayload,
  clearD1QuotaCooldown,
} from './cloudScheduleSyncService';

export const USER_PASSWORD_SYNC_EVENT = 'fmcu:user:password:updated';
export const FMCU_USERS_STORAGE_KEY = 'fmcu_users_v6';
export const FMCU_USER_SESSION_KEY = 'fmcu_user_session_v3';
export const DEFAULT_STAFF_PASSWORD = '0000';

const LEGACY_DUMMY_STAFF_PASSWORDS = new Set([
  '123',
  '01012026',
  '02022026',
  '-',
  'null',
  'undefined',
]);

/**
 * Returns true if a stored staff password is a legacy/broken placeholder
 * (e.g. OneGate 'TR-...' slugs, '123', '01012026', '02022026', non-numeric, or < 4 digits).
 */
export function isLegacyInvalidStaffPassword(val?: string | null): boolean {
  if (!val) return true;
  const clean = String(val).trim();
  if (!clean) return true;
  if (/^tr-/i.test(clean)) return true;
  if (LEGACY_DUMMY_STAFF_PASSWORDS.has(clean.toLowerCase())) return true;
  // Login password input is numeric-only ([0-9]*), minimum 4 digits
  if (!/^\d{4,}$/.test(clean)) return true;
  return false;
}

/**
 * Returns true only for genuine employee NIK values (numeric >= 6 digits, excluding dummy placeholders).
 */
export function isRealEmployeeNik(val?: string | null): boolean {
  if (!val) return false;
  const clean = String(val).trim();
  if (clean === DEFAULT_STAFF_PASSWORD) return false;
  if (isLegacyInvalidStaffPassword(clean)) return false;
  return /^\d{6,}$/.test(clean);
}

/**
 * Resolve effective password for a user:
 * - Admin & Executive Viewer remain completely untouched.
 * - Staff with valid NIK or valid custom numeric password keep it.
 * - Staff without a valid NIK default to '0000'.
 */
export function resolveStaffPassword(user?: Partial<User> | null): string {
  if (!user) return DEFAULT_STAFF_PASSWORD;
  if (user.isAdmin || user.isExecutiveViewer) {
    return String(user.password || '').trim();
  }
  const rawPass = String(user.password || '').trim();
  if (rawPass && !isLegacyInvalidStaffPassword(rawPass)) {
    return rawPass;
  }
  const rawNik = String(user.nik || '').trim();
  if (rawNik && isRealEmployeeNik(rawNik)) {
    return rawNik;
  }
  return DEFAULT_STAFF_PASSWORD;
}

/**
 * Normalize a non-admin staff user so invalid/legacy NIK or password placeholders
 * cleanly fall back to default '0000' while preserving real NIKs, Admin, and Executive accounts.
 */
export function normalizeStaffUserAuth(user: User): User {
  if (!user || user.isAdmin || user.isExecutiveViewer) return user;
  const cleanNik = isRealEmployeeNik(user.nik) ? String(user.nik).trim() : undefined;
  const cleanPassword = resolveStaffPassword({ ...user, nik: cleanNik });
  if (user.nik === cleanNik && user.password === cleanPassword) {
    return user;
  }
  return {
    ...user,
    nik: cleanNik,
    password: cleanPassword,
  };
}

let authBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    authBroadcastChannel = new BroadcastChannel('fmcu_user_auth_sync_channel');
  }
} catch {
  authBroadcastChannel = null;
}

function normalizeKey(str?: string): string {
  return String(str || '').trim().toLowerCase().replace(/\([^)]+\)\s*/g, '').trim();
}

/**
 * Menyimpan password user ke Cloudflare D1 Edge SQLite dan Google Apps Script Vault
 * sekaligus menyinkronkan ke localStorage dan broadcast ke semua tab di perangkat yang sama.
 */
export async function syncUserPasswordOnline(
  user: User,
  newPassword: string,
  options: { updateCurrentSession?: boolean } = {}
): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  if (!user || !user.name || !newPassword) {
    return { success: false, cloudSynced: false, message: 'Data pengguna atau sandi baru tidak valid.' };
  }

  const cleanPassword = String(newPassword).trim();
  const preservedNik = isRealEmployeeNik(user.nik)
    ? String(user.nik).trim()
    : isRealEmployeeNik(cleanPassword)
      ? cleanPassword
      : undefined;
  const updatedUser: User = {
    ...user,
    password: cleanPassword,
    nik: preservedNik,
  };

  // 1. Simpan segera ke localStorage (Instant offline & fast-reload guarantee)
  try {
    // Update user session ONLY if explicitly allowed AND the active session belongs to this same user!
    // Prevents Admin password resets or adding new staff from hijacking Admin's own session!
    if (options.updateCurrentSession !== false) {
      let shouldUpdateSession = false;
      const rawSession = localStorage.getItem(FMCU_USER_SESSION_KEY);
      if (!rawSession) {
        shouldUpdateSession = true;
      } else {
        try {
          const activeSession = JSON.parse(rawSession);
          if (
            activeSession &&
            (normalizeKey(activeSession.name) === normalizeKey(user.name) ||
              (activeSession.id && user.id && String(activeSession.id) === String(user.id)))
          ) {
            shouldUpdateSession = true;
          }
        } catch {
          shouldUpdateSession = false;
        }
      }
      if (shouldUpdateSession) {
        localStorage.setItem(FMCU_USER_SESSION_KEY, JSON.stringify(updatedUser));
      }
    }

    // Update master users list in storage (upsert if newly added staff)
    const rawUsers = localStorage.getItem(FMCU_USERS_STORAGE_KEY) || localStorage.getItem('fmcu_users_v5');
    if (rawUsers) {
      const parsed = JSON.parse(rawUsers);
      if (Array.isArray(parsed)) {
        let found = false;
        const nextList = parsed.map((u: any) => {
          if (normalizeKey(u.name) === normalizeKey(user.name) || String(u.id) === String(user.id)) {
            found = true;
            return {
              ...u,
              password: cleanPassword,
              nik: preservedNik || (isRealEmployeeNik(u.nik) ? String(u.nik).trim() : undefined),
            };
          }
          return u;
        });
        if (!found) {
          nextList.unshift(updatedUser);
        }
        localStorage.setItem(FMCU_USERS_STORAGE_KEY, JSON.stringify(nextList));
      }
    }
  } catch (err) {
    console.warn('Gagal menyimpan password ke localStorage:', err);
  }

  // 2. Broadcast ke semua tab terbuka
  try {
    if (authBroadcastChannel) {
      authBroadcastChannel.postMessage({
        type: 'USER_PASSWORD_UPDATED',
        userName: user.name,
        newPassword: cleanPassword,
        timestamp: Date.now(),
      });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(USER_PASSWORD_SYNC_EVENT, {
          detail: { userName: user.name, newPassword: cleanPassword },
        })
      );
    }
  } catch {
    // ignore broadcast errors
  }

  // 3. Payload untuk Cloudflare D1 & GAS Vault
  const cloudItem = {
    ...updatedUser,
    username: user.email?.split('@')[0] || user.name.toLowerCase().replace(/\s+/g, '.'),
    password: cleanPassword,
    nik: preservedNik || '',
    updatedAt: new Date().toISOString(),
  };

  let cloudSynced = false;

  // 4. Push ke Cloudflare D1 Edge SQLite (~20ms) - auto-bypassed if quota exhausted
  if (!isD1QuotaExhausted()) {
    try {
      const d1Res = await fetch(CLOUDFLARE_D1_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'db_save_item',
          collection: 'users',
          item: cloudItem,
        }),
      });
      if (d1Res.ok) {
        const d1Json = await d1Res.json().catch(() => null);
        if (d1Json && d1Json.status === 'ERROR') {
          inspectD1ErrorPayload(500, String(d1Json.message || ''));
        } else if (d1Json && d1Json.status === 'SUCCESS') {
          clearD1QuotaCooldown();
          cloudSynced = true;
        }
      } else {
        const errText = await d1Res.text().catch(() => '');
        inspectD1ErrorPayload(d1Res.status, errText);
      }
    } catch (err) {
      console.warn('Gagal sinkron password ke Cloudflare D1:', err);
    }
  }

  // 5. Push ke Google Apps Script Vault (Backup redundansi cloud via read-merge-save db_save_collection;
  //    JANGAN pernah kirim action: 'db_save_item' ke GAS_VAULT_API_URL karena tidak didukung dan jatuh ke sendReport!)
  try {
    const gasGetRes = await fetch(GAS_VAULT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'db_get_collection',
        collection: 'users',
      }),
    });
    if (gasGetRes.ok) {
      const gasGetJson = await gasGetRes.json().catch(() => null);
      if (gasGetJson && gasGetJson.status === 'SUCCESS' && Array.isArray(gasGetJson.data)) {
        let replaced = false;
        const mergedUsers = gasGetJson.data.map((u: any) => {
          if (
            u &&
            (normalizeKey(u.name) === normalizeKey(cloudItem.name) ||
              (u.id && cloudItem.id && String(u.id) === String(cloudItem.id)))
          ) {
            replaced = true;
            return { ...u, ...cloudItem };
          }
          return u;
        });
        if (!replaced) {
          mergedUsers.push(cloudItem);
        }
        const gasSaveRes = await fetch(GAS_VAULT_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'db_save_collection',
            collection: 'users',
            data: mergedUsers,
          }),
        });
        if (gasSaveRes.ok) {
          const gasSaveJson = await gasSaveRes.json().catch(() => null);
          if (gasSaveJson && gasSaveJson.status === 'SUCCESS') {
            cloudSynced = true;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Gagal sinkron password ke GAS Vault:', err);
  }

  return {
    success: true,
    cloudSynced,
    message: cloudSynced
      ? 'Sandi berhasil diperbarui dan tersinkronisasi online di semua perangkat.'
      : 'Sandi berhasil diperbarui secara lokal. Sinkronisasi cloud akan berlanjut di latar belakang.',
  };
}

/**
 * Mengambil daftar user & password terkini dari cloud (Cloudflare D1 / GAS)
 */
export async function fetchOnlineUserPasswords(): Promise<Record<string, string>> {
  const result: Record<string, string> = {};

  if (!isD1QuotaExhausted()) {
    try {
      // 1. Coba Cloudflare D1
      const d1Res = await fetch(CLOUDFLARE_D1_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'db_get_collection',
          collection: 'users',
        }),
      });

      if (d1Res.ok) {
        const d1Json = await d1Res.json().catch(() => null);
        if (d1Json && d1Json.status === 'ERROR') {
          inspectD1ErrorPayload(500, String(d1Json.message || ''));
        } else if (d1Json && d1Json.status === 'SUCCESS' && Array.isArray(d1Json.data)) {
          clearD1QuotaCooldown();
          d1Json.data.forEach((u: any) => {
            if (u?.isAdmin || u?.isExecutiveViewer) return;
            const resolved = resolveStaffPassword(u);
            if (u?.name && resolved && !isLegacyInvalidStaffPassword(resolved)) {
              const key = normalizeKey(u.name);
              result[key] = resolved;
              if (u.id) result[String(u.id)] = resolved;
              if (u.username) result[normalizeKey(u.username)] = resolved;
            }
          });
          return result;
        }
      } else {
        const errText = await d1Res.text().catch(() => '');
        inspectD1ErrorPayload(d1Res.status, errText);
      }
    } catch (err) {
      console.warn('Fetch online passwords from D1 error:', err);
    }
  }

  // 2. Fallback GAS Vault
  try {
    const gasRes = await fetch(GAS_VAULT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'db_get_collection',
        collection: 'users',
      }),
    });

    if (gasRes.ok) {
      const gasJson = await gasRes.json().catch(() => null);
      if (gasJson && gasJson.status === 'SUCCESS' && Array.isArray(gasJson.data)) {
        gasJson.data.forEach((u: any) => {
          if (u?.isAdmin || u?.isExecutiveViewer) return;
          const resolved = resolveStaffPassword(u);
          if (u?.name && resolved && !isLegacyInvalidStaffPassword(resolved)) {
            const key = normalizeKey(u.name);
            result[key] = resolved;
            if (u.id) result[String(u.id)] = resolved;
          }
        });
      }
    }
  } catch (err) {
    console.warn('Fetch online passwords from GAS error:', err);
  }

  return result;
}

/**
 * Menggabungkan password online dari cloud ke dalam daftar User aplikasi
 */
export function mergeUsersWithOnlinePasswords(
  users: User[],
  cloudPasswords: Record<string, string>
): { updatedList: User[]; hasChanges: boolean } {
  if (!cloudPasswords || Object.keys(cloudPasswords).length === 0) {
    return { updatedList: users, hasChanges: false };
  }

  let hasChanges = false;
  const updatedList = users.map((u) => {
    if (u.isAdmin || u.isExecutiveViewer) return u;

    const normalized = normalizeStaffUserAuth(u);
    if (normalized !== u) hasChanges = true;

    const nameKey = normalizeKey(normalized.name);
    const idKey = String(normalized.id || '');
    const onlinePass = cloudPasswords[nameKey] || (idKey ? cloudPasswords[idKey] : undefined);

    if (
      onlinePass &&
      !isLegacyInvalidStaffPassword(onlinePass) &&
      onlinePass !== normalized.password
    ) {
      // Do not overwrite an existing real NIK with default '0000'
      if (onlinePass === DEFAULT_STAFF_PASSWORD && isRealEmployeeNik(normalized.nik)) {
        return normalized;
      }
      hasChanges = true;
      return {
        ...normalized,
        password: onlinePass,
        nik: isRealEmployeeNik(normalized.nik)
          ? normalized.nik
          : isRealEmployeeNik(onlinePass)
            ? onlinePass
            : undefined,
      };
    }
    return normalized;
  });

  return { updatedList, hasChanges };
}
