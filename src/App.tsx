import React, { useState, useEffect, useRef, useMemo, Suspense, lazy } from 'react';
import { ScheduleAgenda, User } from './types';
import { initialAgendas, initialUsers } from './data/mockData';
import { HomeScreen } from './components/HomeScreen';
import { DesktopDashboard } from './components/DesktopDashboard';
import { LoginPage } from './components/LoginPage';
import { SplashScreen } from './components/SplashScreen';
import { PageTransitionLoader } from './components/PageTransitionLoader';
import { HistorySectionSkeleton } from './components/common/SkeletonLoaders';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PwaUpdateBanner } from './components/common/PwaUpdateBanner';
import { NetworkSyncIndicator } from './components/common/NetworkSyncIndicator';
import {
  fetchSchedulesFromCloud,
  fetchUsersFromCloud,
  pushAllSchedulesToCloud,
  pushSingleAgendaToCloud,
  deleteAgendaFromCloud,
  subscribeToLocalSync,
  getDeletedAgendaIds,
  markAgendaDeletedLocally,
  markScheduleWriteProtection,
  isScheduleSyncProtected,
  getPendingSchedulesQueue,
  flushPendingSchedulesQueue,
  fetchMasterStoresFromCloud,
  subscribeMasterStoresCloudSync,
  saveAgendasToIdb,
  loadAgendasFromIdb,
  saveUsersToIdb,
  loadUsersFromIdb,
  mergeSchedulesByDateAndPic,
  type CloudSyncResult,
} from './services/cloudScheduleSyncService';
import {
  fetchAllVisitReportsFromCloud,
  cacheVisitReportSafelyToLocal,
  purgeBloatedVisitReportsFromLocalStorage,
  flushOfflineVisitReportQueue,
} from './services/crossDeviceVisitSyncService';
import {
  initSilentBackgroundPositioning,
  hydrateAgendasWithLocalAttendance,
  flushOfflineAttendanceQueue,
} from './services/actualAttendanceService';
import { isGenericStaffRole } from './utils/scheduleDateUtils';
import {
  isSamePersonName,
  hydrateMasterStoresFromIdb,
  saveMasterStoresDurable,
  getMasterStoreMetadata,
} from './data/masterStoresData';
import {
  startLivePresenceHeartbeat,
  stopLivePresenceHeartbeat,
} from './services/userLivePresenceService';
import {
  loadSharedMonitoringWebhookUrl,
  notifyMonitoringSheetAgendaCreated,
  notifyMonitoringSheetAgendasBatchCreated,
  notifyMonitoringSheetAgendaUpdated,
  notifyMonitoringSheetAgendaDeleted,
  notifyMonitoringSheetSchedulesSynced,
} from './services/monitoringSheetSyncService';
import {
  mergeUsersWithOnlinePasswords,
  normalizeStaffUserAuth,
  isLegacyInvalidStaffPassword,
  isRealEmployeeNik,
  DEFAULT_STAFF_PASSWORD,
  syncUserPasswordOnline,
  USER_PASSWORD_SYNC_EVENT,
  FMCU_USERS_STORAGE_KEY,
} from './services/userAuthSyncService';
import { Shield, ArrowLeft } from 'lucide-react';
import { GpsEnforcerGuard } from './components/common/GpsEnforcerGuard';
import { showToast } from './components/common/ToastHost';

// Code-split heavy & non-splash components to make initial splash & login load instantly on mobile
const AdminPortal = lazy(() =>
  import('./components/admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
const ExecutivePortal = lazy(() =>
  import('./components/executive/ExecutivePortal').then((m) => ({ default: m.ExecutivePortal }))
);
const VisitReportForm = lazy(() =>
  import('./components/visit/VisitReportForm').then((m) => ({ default: m.VisitReportForm }))
);
const NsoModuleHost = lazy(() =>
  import('./nso/NsoModuleHost').then((m) => ({ default: m.NsoModuleHost }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const CalendarScheduleView = lazy(() =>
  import('./components/CalendarScheduleView').then((m) => ({ default: m.CalendarScheduleView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const NewAgendaModal = lazy(() =>
  import('./components/NewAgendaModal').then((m) => ({ default: m.NewAgendaModal }))
);
const AgendaDetailView = lazy(() =>
  import('./components/AgendaDetailView').then((m) => ({ default: m.AgendaDetailView }))
);
const ExcelScheduleUploadModal = lazy(() =>
  import('./components/ExcelScheduleUploadModal').then((m) => ({
    default: m.ExcelScheduleUploadModal,
  }))
);
const LiveStoreMapsModal = lazy(() =>
  import('./components/LiveStoreMapsModal').then((m) => ({ default: m.LiveStoreMapsModal }))
);

function isPublicNsoPathname(pathname: string): boolean {
  return /^\/(audience|checklist|leftover|timer)\/[^/]+/.test(pathname);
}

function isProtectedNsoPathname(pathname: string): boolean {
  return (
    pathname === '/facilitator' ||
    pathname.startsWith('/facilitator/') ||
    pathname.startsWith('/report/')
  );
}

export const App: React.FC = () => {
  // 1. Master State for Users (Admin + 36 User dari Excel dengan password NIK/0000)
  const [users, setUsers] = useState<User[]>(() => {
    try {
      localStorage.removeItem('fmcu_users_v2');
      const saved = localStorage.getItem(FMCU_USERS_STORAGE_KEY) || localStorage.getItem('fmcu_users_v5');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seedMap = new Map(
            initialUsers.map((u) => [u.name.toLowerCase().replace(/\([^)]+\)\s*/g, '').trim(), u])
          );
          return parsed.map((u: User) => {
            if (u.isAdmin || u.isExecutiveViewer) return u;
            const cleanName = u.name.toLowerCase().replace(/\([^)]+\)\s*/g, '').trim();
            const seedUser = seedMap.get(cleanName);
            let enriched = u;
            if (seedUser && isRealEmployeeNik(seedUser.nik) && seedUser.password) {
              if (!u.password || u.password === DEFAULT_STAFF_PASSWORD || isLegacyInvalidStaffPassword(u.password)) {
                enriched = { ...enriched, password: seedUser.password, nik: seedUser.nik };
              } else if (!isRealEmployeeNik(u.nik)) {
                enriched = { ...enriched, nik: seedUser.nik };
              }
            }
            return normalizeStaffUserAuth(enriched);
          });
        }
      }
    } catch (e) {
      console.error(e);
    }
    return initialUsers.map((u) => normalizeStaffUserAuth(u));
  });

  // 2. Master State for Agendas (Jadwal resmi dari TEMPLET EXCEL JADWAL.xlsx + Live Cloud Sync + Offline Attendance)
  const [agendas, setAgendas] = useState<ScheduleAgenda[]>(() => {
    try {
      localStorage.removeItem('fmcu_agendas_master_v5');
      localStorage.removeItem('fmcu_agendas_master_v3');
      localStorage.removeItem('fmcu_agendas_master_v2');
      const saved = localStorage.getItem('fmcu_agendas_master_v6');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return hydrateAgendasWithLocalAttendance(parsed);
        }
      }
    } catch (e) {
      console.error(e);
    }
    return hydrateAgendasWithLocalAttendance(initialAgendas);
  });

  // 3. User Session State
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem('fmcu_user_session_v3');
    if (savedUser) {
      try {
        return JSON.parse(savedUser);
      } catch (e) {
        console.error(e);
      }
    }
    return null; // Tampilkan halaman Login terlebih dahulu
  });

  // Admin Preview Mode: Ketika admin ingin melihat pratinjau tampilan sisi user
  const [adminPreviewMode, setAdminPreviewMode] = useState(false);

  // Splash Screen Lifecycle:
  // Muncul saat aplikasi baru pertama kali dibuka / cold start (dimatikan lalu dibuka kembali), baik sebelum maupun sesudah login.
  // Tidak muncul jika aplikasi sedang berjalan di latar belakang (sessionStorage aktif).
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    return !sessionStorage.getItem('fmcu_session_splash_shown');
  });

  // Silent Background Positioning & Offline Attendance/Visit Auto-Sync (Deferred until Splash finishes so splash runs at locked 60/120fps)
  useEffect(() => {
    if (showSplash) return;
    initSilentBackgroundPositioning();
    flushOfflineAttendanceQueue();
    void flushOfflineVisitReportQueue();

    const handleOnlineFlush = () => {
      flushOfflineAttendanceQueue();
      void flushOfflineVisitReportQueue();
    };
    window.addEventListener('online', handleOnlineFlush);
    return () => {
      window.removeEventListener('online', handleOnlineFlush);
    };
  }, [showSplash]);

  const handleSplashComplete = () => {
    setShowSplash(false);
    sessionStorage.setItem('fmcu_session_splash_shown', 'true');
  };

  // Synchronize mobile status bar & theme-color seamless canvas (#F8F9FD) when splash is off
  useEffect(() => {
    if (!showSplash) {
      const themeColor = '#F8F9FD';
      const mTheme = document.querySelector('meta[name="theme-color"]');
      if (mTheme) mTheme.setAttribute('content', themeColor);
      const mApple = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (mApple) mApple.setAttribute('content', 'default');
      const mScheme = document.querySelector('meta[name="color-scheme"]');
      if (mScheme) mScheme.setAttribute('content', 'light');

      document.documentElement.style.setProperty('background-color', themeColor, 'important');
      document.documentElement.style.setProperty('color-scheme', 'light');
      document.body.style.setProperty('background-color', themeColor, 'important');
      document.body.style.setProperty('color-scheme', 'light');
    }
  }, [showSplash]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const [selectedAgendaState, setSelectedAgenda] = useState<ScheduleAgenda | null>(null);
  const selectedAgenda = useMemo<ScheduleAgenda | null>(() => {
    if (!selectedAgendaState) return null;
    return agendas.find((a) => a.id === selectedAgendaState.id) || selectedAgendaState;
  }, [selectedAgendaState, agendas]);

  // Mobile navigation active tab
  const [mobileTab, setMobileTab] = useState<'home' | 'calendar' | 'history' | 'profile'>('home');

  // Screen routing: 'main' (normal tabs), 'detail' (agenda detail), 'visit-form' (Form Visit), 'nso-form' (NSO Report System)
  const [mobileScreen, setMobileScreen] = useState<'main' | 'detail' | 'visit-form' | 'nso-form'>('main');
  const [directNsoPath, setDirectNsoPath] = useState<string | null>(() => {
    if (typeof window !== 'undefined' && isProtectedNsoPathname(window.location.pathname)) {
      return window.location.pathname;
    }
    return null;
  });

  // Modal State for New Agenda, Excel Schedule Upload & Live Maps
  const [showNewAgendaModal, setShowNewAgendaModal] = useState(false);
  const [showExcelUploadModal, setShowExcelUploadModal] = useState(false);
  const [showLiveMapsModal, setShowLiveMapsModal] = useState(false);

  // Forced layout override (auto / desktop / mobile) for testing on PC
  const [layoutMode, setLayoutMode] = useState<'auto' | 'desktop' | 'mobile'>('auto');

  // Only show Transition Loader when a concurrent render or Suspense load actually takes >200ms
  const [isPageTransitioning] = React.useTransition();
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Preload relevant lazy bundles AFTER Splash completes (never parse 500 KB of unused JS during splash animation!)
  useEffect(() => {
    if (showSplash) return;
    const timer = setTimeout(() => {
      if (user?.isAdmin) import('./components/admin/AdminPortal');
      if (user?.isExecutiveViewer) import('./components/executive/ExecutivePortal');
      import('./components/visit/VisitReportForm');
    }, 600);
    return () => clearTimeout(timer);
  }, [showSplash, user?.isAdmin, user?.isExecutiveViewer]);

  // Save master users to localStorage safely
  useEffect(() => {
    try {
      localStorage.setItem(FMCU_USERS_STORAGE_KEY, JSON.stringify(users));
      localStorage.setItem('fmcu_users_v5', JSON.stringify(users));
    } catch (e) {
      console.warn('localStorage users quota warning:', e);
    }
  }, [users]);

  // Listen to password update events (from ProfileView or cross-tab broadcast)
  useEffect(() => {
    const handlePasswordUpdated = (e: any) => {
      const detail = e.detail;
      if (!detail?.userName || !detail?.newPassword) return;
      const targetName = detail.userName.toLowerCase().replace(/\([^)]+\)\s*/g, '').trim();
      setUsers((prev) =>
        prev.map((u) => {
          const uName = u.name.toLowerCase().replace(/\([^)]+\)\s*/g, '').trim();
          if (uName !== targetName) return u;
          const keptNik = isRealEmployeeNik(u.nik)
            ? String(u.nik).trim()
            : isRealEmployeeNik(detail.newPassword)
              ? String(detail.newPassword).trim()
              : undefined;
          return { ...u, password: detail.newPassword, nik: keptNik };
        })
      );
      setUser((curr) => {
        if (!curr) return null;
        const currName = curr.name.toLowerCase().replace(/\([^)]+\)\s*/g, '').trim();
        if (currName === targetName) {
          const keptNik = isRealEmployeeNik(curr.nik)
            ? String(curr.nik).trim()
            : isRealEmployeeNik(detail.newPassword)
              ? String(detail.newPassword).trim()
              : undefined;
          const updated = { ...curr, password: detail.newPassword, nik: keptNik };
          try {
            localStorage.setItem('fmcu_user_session_v3', JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        }
        return curr;
      });
    };

    window.addEventListener(USER_PASSWORD_SYNC_EVENT, handlePasswordUpdated);
    return () => {
      window.removeEventListener(USER_PASSWORD_SYNC_EVENT, handlePasswordUpdated);
    };
  }, []);

  const hasHydratedDurableRef = useRef(false);
  const [isInitialCloudSyncing, setIsInitialCloudSyncing] = useState(true);

  // Save master agendas to durable IndexedDB (unlimited quota) + best-effort localStorage
  // Skip cramming huge >1.6 MB agenda JSON into 5 MB localStorage so Visit Form drafts NEVER hit QuotaExceededError!
  useEffect(() => {
    if (hasHydratedDurableRef.current && agendas.length > 0) {
      saveAgendasToIdb(agendas, 'local');
    }
    try {
      const json = JSON.stringify(agendas);
      if (json.length <= 1_600_000) {
        localStorage.setItem('fmcu_agendas_master_v6', json);
      }
    } catch (e) {
      console.warn('localStorage agendas quota warning:', e);
    }
  }, [agendas]);

  // ==========================================================================
  // CROSS-DEVICE REAL-TIME ONLINE SCHEDULE SYNC (Cloudflare D1 + GAS Vault)
  // - Schedules sync FIRST & INDEPENDENTLY (never blocked by 22 MB visit reports!)
  // - D1-quota-friendly intervals (2 min schedules, 10 min users/stores, 3 min reports)
  // - Durable IndexedDB cache guarantees 0ms instant restore on mobile reload
  // ==========================================================================
  const isSyncingSchedulesRef = useRef(false);
  const isSyncingUsersRef = useRef(false);
  const isSyncingReportsRef = useRef(false);
  const lastScheduleSyncMsRef = useRef(0);
  const lastUsersSyncMsRef = useRef(0);
  const lastReportsSyncMsRef = useRef(0);
  const lastMasterStoreSyncRef = useRef(0);

  const syncMasterStoresFromCloud = async (force = false) => {
    const nowMs = Date.now();
    if (!force && nowMs - lastMasterStoreSyncRef.current < 600_000) return;
    lastMasterStoreSyncRef.current = nowMs;

    try {
      const localHydrated = await hydrateMasterStoresFromIdb();
      const localMeta = localHydrated.meta || getMasterStoreMetadata();
      const remote = await fetchMasterStoresFromCloud();
      if (remote && Array.isArray(remote.stores) && remote.stores.length > 0) {
        const remoteVersion = Number(remote.meta?.version || 0);
        const localVersion = Number(localMeta?.version || 0);
        if (remoteVersion > localVersion || (!localMeta && remote.meta)) {
          await saveMasterStoresDurable(remote.stores, {
            ...(remote.meta || {}),
            totalStores: remote.stores.length,
            cloudSynced: true,
          });
        }
      }
    } catch (err) {
      console.warn('Master store cloud sync warning:', err);
    }
  };

  // Background users + online passwords sync (1 single call, never duplicated!)
  const syncUsersAndPasswordsBackground = async (force = false) => {
    const nowMs = Date.now();
    if (isSyncingUsersRef.current) return;
    if (!force && nowMs - lastUsersSyncMsRef.current < 600_000) return;
    isSyncingUsersRef.current = true;
    try {
      const cloudUsers = await fetchUsersFromCloud(force).catch(() => null);
      if (!cloudUsers || !Array.isArray(cloudUsers) || cloudUsers.length === 0) return;
      lastUsersSyncMsRef.current = Date.now();

      const writeProtected = isScheduleSyncProtected();
      const cleanName = (n: string) =>
        (n || '').toLowerCase().replace(/\([^)]+\)\s*/g, '').replace(/\s+/g, ' ').trim();

      // Extract valid non-admin staff passwords directly from the single users fetch
      const cloudPasswords: Record<string, string> = {};
      for (const cu of cloudUsers) {
        if (cu?.isAdmin || cu?.isExecutiveViewer) continue;
        if (cu?.name && cu?.password && !isLegacyInvalidStaffPassword(cu.password)) {
          const cleanPass = String(cu.password).trim();
          const k = cleanName(cu.name);
          if (k) cloudPasswords[k] = cleanPass;
          if (cu.id) cloudPasswords[String(cu.id)] = cleanPass;
        }
      }

      if (!writeProtected) {
        setUsers((prev) => {
          const byKey = new Map(prev.map((u) => [cleanName(u.name), normalizeStaffUserAuth(u)]));
          let changed = false;
          for (const cu of cloudUsers) {
            const key = cleanName(cu.name);
            if (!key) continue;
            if (!byKey.has(key)) {
              byKey.set(key, normalizeStaffUserAuth(cu));
              changed = true;
            }
          }
          const next = changed ? Array.from(byKey.values()) : prev;
          const { updatedList, hasChanges } = mergeUsersWithOnlinePasswords(next, cloudPasswords);
          const finalUsers = hasChanges ? updatedList : next;
          if (changed || hasChanges) {
            saveUsersToIdb(finalUsers);
            return finalUsers;
          }
          return prev;
        });
      } else if (Object.keys(cloudPasswords).length > 0) {
        setUsers((prev) => {
          const { updatedList, hasChanges } = mergeUsersWithOnlinePasswords(prev, cloudPasswords);
          return hasChanges ? updatedList : prev;
        });
      }

      if (Object.keys(cloudPasswords).length > 0) {
        setUser((prevUser) => {
          if (!prevUser || prevUser.isAdmin || prevUser.isExecutiveViewer) return prevUser;
          const k = cleanName(prevUser.name);
          const onlinePass = cloudPasswords[k] || (prevUser.id ? cloudPasswords[String(prevUser.id)] : undefined);
          if (
            onlinePass &&
            !isLegacyInvalidStaffPassword(onlinePass) &&
            onlinePass !== prevUser.password &&
            !(onlinePass === DEFAULT_STAFF_PASSWORD && isRealEmployeeNik(prevUser.nik))
          ) {
            const keptNik = isRealEmployeeNik(prevUser.nik)
              ? String(prevUser.nik).trim()
              : isRealEmployeeNik(onlinePass)
                ? onlinePass
                : undefined;
            const next = { ...prevUser, password: onlinePass, nik: keptNik };
            try {
              localStorage.setItem('fmcu_user_session_v3', JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          }
          return prevUser;
        });
      }
    } catch (err) {
      console.warn('Cloud users sync warning:', err);
    } finally {
      isSyncingUsersRef.current = false;
    }
  };

  // Non-blocking background visit reports sync:
  // NEVER delays schedules & ALWAYS stores heavy base64 photos in IndexedDB (not localStorage!)
  const syncVisitReportsBackground = async (force = false) => {
    const nowMs = Date.now();
    if (isSyncingReportsRef.current) return;
    if (!force && nowMs - lastReportsSyncMsRef.current < 180_000) return;
    isSyncingReportsRef.current = true;
    try {
      const cloudReports = await fetchAllVisitReportsFromCloud(false).catch(() => null);
      if (!cloudReports || !Array.isArray(cloudReports) || cloudReports.length === 0) return;
      lastReportsSyncMsRef.current = Date.now();

      const reportMap = new Map<string, any>();
      for (const rep of cloudReports) {
        cacheVisitReportSafelyToLocal(rep);
        if (rep.agendaId) reportMap.set(String(rep.agendaId), rep);
        if (rep.id) reportMap.set(String(rep.id), rep);
      }

      // Gently patch completion & actual IN/OUT status onto already-displayed agendas
      // IMPORTANT: Never mark an agenda completed=true from an unfinished DRAFT report!
      setAgendas((prev) => {
        let changed = false;
        const patched = prev.map((a) => {
          const matchedRep = reportMap.get(String(a.id));
          if (!matchedRep) return a;
          const nextIn = a.actualIn || matchedRep.actualIn;
          const nextOut = a.actualOut || matchedRep.actualOut;
          const isFinalizedReport =
            matchedRep.status === 'SUBMITTED' || Boolean(matchedRep.actualOut);
          const nextCompleted = Boolean(a.completed || isFinalizedReport);
          if (
            a.completed === nextCompleted &&
            a.actualIn === nextIn &&
            a.actualOut === nextOut
          ) {
            return a;
          }
          changed = true;
          return {
            ...a,
            completed: nextCompleted,
            actualIn: nextIn,
            actualOut: nextOut,
          };
        });
        if (changed) {
          saveAgendasToIdb(patched, 'cloud');
          return patched;
        }
        return prev;
      });
    } catch (err) {
      console.warn('Cloud visit reports background sync warning:', err);
    } finally {
      isSyncingReportsRef.current = false;
    }
  };

  const syncSchedulesFromCloud = async (force = false) => {
    const nowMs = Date.now();
    if (isSyncingSchedulesRef.current) return;
    // Throttle rapid focus/visibility triggers to minimum 30s unless explicitly forced
    if (!force && nowMs - lastScheduleSyncMsRef.current < 30_000) return;

    isSyncingSchedulesRef.current = true;
    try {
      // Retry any offline/failed bulk import queue first (smartly skips D1 if quota exhausted)
      if (getPendingSchedulesQueue()) {
        await flushPendingSchedulesQueue();
      }

      // PRIORITY 1: Fetch schedules IMMEDIATELY & ALONE (never wait on 22 MB visit_reports!)
      const cloudAgendas = await fetchSchedulesFromCloud();
      const writeProtected = isScheduleSyncProtected();

      if (!writeProtected && cloudAgendas !== null) {
        lastScheduleSyncMsRef.current = Date.now();
        const deletedIds = getDeletedAgendaIds();

        if (cloudAgendas.length > 0) {
          const hydratedCloud = hydrateAgendasWithLocalAttendance(cloudAgendas);
          const filteredCloud = hydratedCloud.filter((a) => !deletedIds.has(String(a.id)));
          const cloudIdSet = new Set(filteredCloud.map((a) => a.id));

          setAgendas((prev) => {
            // Preserve completion flags already patched from local reports or unsynced drafts
            const prevCompletedMap = new Map(
              prev
                .filter((a) => a.completed || a.actualIn || a.actualOut)
                .map((a) => [a.id, a])
            );
            const enrichedCloud = filteredCloud.map((a) => {
              const prevMatch = prevCompletedMap.get(a.id);
              if (!prevMatch) return a;
              return {
                ...a,
                completed: a.completed || prevMatch.completed,
                actualIn: a.actualIn || prevMatch.actualIn,
                actualOut: a.actualOut || prevMatch.actualOut,
              };
            });

            const unsyncedLocal = prev.filter(
              (a) =>
                !cloudIdSet.has(a.id) &&
                !deletedIds.has(String(a.id)) &&
                (a.id.startsWith('local-') || a.id.startsWith('draft-'))
            );
            const merged = unsyncedLocal.length > 0 ? [...unsyncedLocal, ...enrichedCloud] : enrichedCloud;

            // Persist immediately to durable IndexedDB so mobile never loses schedules on reload
            saveAgendasToIdb(merged, 'cloud');

            const buildSig = (list: ScheduleAgenda[]) =>
              list
                .map(
                  (a) =>
                    `${a.id}:${a.date}:${a.pic}:${a.title}:${a.storeCode || ''}:${a.storeName || ''}:${a.location || ''}:${a.category}:${a.completed ? 1 : 0}:${a.actualIn || ''}:${a.actualOut || ''}:${a.kendala || ''}:${a.kendalaCategory || ''}:${a.rescheduleRequest?.status || ''}:${a.rescheduleRequest?.requestedDate || ''}:${a.rescheduleRequest?.reviewedAt || ''}:${a.rescheduleRequest?.adminNote || ''}`
                )
                .sort()
                .join('|');
            if (buildSig(prev) !== buildSig(merged)) {
              return merged;
            }
            return prev;
          });
        } else if (cloudAgendas.length === 0 && deletedIds.size > 0) {
          // Safety guard: NEVER wipe a populated schedule (>5 items) to [] on an unexpected empty cloud response
          setAgendas((prev) => (prev.length <= 5 ? [] : prev));
        }
      }

      // PRIORITY 2 & 3: Fire users & visit reports completely in the background (non-blocking!)
      void syncUsersAndPasswordsBackground(force);
      void syncVisitReportsBackground(force);
    } catch (err) {
      console.warn('Cloud schedule sync warning:', err);
    } finally {
      isSyncingSchedulesRef.current = false;
      setIsInitialCloudSyncing(false);
    }
  };

  const hasStartedInitialSyncRef = useRef(false);

  useEffect(() => {
    // Wait until Splash finishes on cold start so IDB/Cloud JSON parsing & setAgendas re-renders NEVER cause splash lag!
    if (showSplash || hasStartedInitialSyncRef.current) return;
    hasStartedInitialSyncRef.current = true;
    let active = true;

    // 0. Boot-time cleanup: migrate any bloated multi-MB visit reports out of 5 MB localStorage into IndexedDB
    purgeBloatedVisitReportsFromLocalStorage();

    // 1. Instant IndexedDB durable hydration (~15ms) BEFORE cloud fetch finishes
    (async () => {
      try {
        const [idbSnap, idbUsers] = await Promise.all([
          loadAgendasFromIdb(),
          loadUsersFromIdb(),
        ]);
        if (!active) return;

        if (idbUsers && idbUsers.length > 0) {
          const normalizedIdb = idbUsers.map((u) => normalizeStaffUserAuth(u));
          setUsers((prev) => (normalizedIdb.length > prev.length ? normalizedIdb : prev));
        }

        if (idbSnap && Array.isArray(idbSnap.agendas) && idbSnap.agendas.length > 0) {
          const deletedIds = getDeletedAgendaIds();
          const cleanedIdb = hydrateAgendasWithLocalAttendance(
            idbSnap.agendas.filter((a) => !deletedIds.has(String(a.id)))
          );
          if (cleanedIdb.length > 0) {
            setAgendas((prev) => {
              // If localStorage previously failed quota and fell back to old seed (530 items),
              // immediately restore the durable IndexedDB cloud snapshot!
              const hasLocalV6 = (() => {
                try {
                  return Boolean(localStorage.getItem('fmcu_agendas_master_v6'));
                } catch {
                  return false;
                }
              })();
              if (!hasLocalV6 || cleanedIdb.length > prev.length) {
                return cleanedIdb;
              }
              return prev;
            });
          }
        }
      } finally {
        hasHydratedDurableRef.current = true;
        if (active) {
          syncSchedulesFromCloud(true);
          syncMasterStoresFromCloud(true);
        }
      }
    })();

    // 2. Quota-friendly background sync every 2 minutes when tab is active
    //    (Protects Cloudflare D1 5M/day free tier from exhausting in 20 minutes!)
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        syncSchedulesFromCloud(false);
        syncMasterStoresFromCloud(false);
      }
    }, 120_000);

    // 3. Sync when user switches back to the app (throttled to >= 30s internally)
    const handleVisibility = () => {
      if (!document.hidden) {
        syncSchedulesFromCloud(false);
        syncMasterStoresFromCloud(false);
      }
    };
    const handleFocus = () => {
      syncSchedulesFromCloud(false);
      syncMasterStoresFromCloud(false);
    };
    const handleOnline = () => {
      syncSchedulesFromCloud(true);
      syncMasterStoresFromCloud(true);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'fmcu_agendas_master_v6' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) setAgendas(parsed);
        } catch {
          // ignore
        }
      } else if (e.key === 'fmcu_deleted_agenda_ids_v5' && e.newValue) {
        try {
          const arr = JSON.parse(e.newValue);
          if (Array.isArray(arr)) {
            const delSet = new Set(arr.map(String));
            setAgendas((prev) => prev.filter((a) => !delSet.has(String(a.id))));
          }
        } catch {}
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('online', handleOnline);

    // BroadcastChannel handler for 0ms same-device sync
    const unsubBroadcast = subscribeToLocalSync((payload: any) => {
      if (payload && payload.type === 'SCHEDULE_DELETED' && payload.agendaId) {
        const delId = String(payload.agendaId);
        markAgendaDeletedLocally(delId);
        setAgendas((prev) => prev.filter((a) => String(a.id) !== delId));
        return;
      }
      if (payload && payload.type === 'MASTER_STORES_UPDATED') {
        hydrateMasterStoresFromIdb();
        return;
      }
      if (payload && (payload.type === 'SCHEDULES_UPDATED' || payload.type === 'SCHEDULE_SAVED')) {
        syncSchedulesFromCloud(true);
      }
    });

    const unsubMasterCloud = subscribeMasterStoresCloudSync(() => {
      hydrateMasterStoresFromIdb();
      syncMasterStoresFromCloud(true);
    });

    // Custom window event listener for 0ms cross-component sync
    const handleScheduleDeletedEvent = (e: any) => {
      const delId = String(e?.detail?.agendaId);
      if (delId) {
        markAgendaDeletedLocally(delId);
        setAgendas((prev) => prev.filter((a) => String(a.id) !== delId));
      }
    };
    window.addEventListener('fmcu:schedule:deleted', handleScheduleDeletedEvent);

    return () => {
      active = false;
      hasStartedInitialSyncRef.current = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('fmcu:schedule:deleted', handleScheduleDeletedEvent);
      unsubBroadcast();
      unsubMasterCloud();
    };
  }, [showSplash]);

  // Save logged-in session safely (strip plaintext password before persisting to localStorage!)
  useEffect(() => {
    try {
      if (user) {
        const { password: _strippedPassword, ...safeSessionUser } = user;
        localStorage.setItem('fmcu_user_session_v3', JSON.stringify(safeSessionUser));
      } else {
        localStorage.removeItem('fmcu_user_session_v3');
      }
    } catch (e) {
      console.warn('localStorage session quota warning:', e);
    }
  }, [user]);

  // Realtime Live Presence & GPS Heartbeat (Stabilized by user identity so background syncs never emit false 'Keluar')
  const activePresenceIdentity = user ? `${user.id || ''}|${user.name}|${user.email || ''}` : '';
  useEffect(() => {
    if (showSplash) return;
    if (user && activePresenceIdentity) {
      startLivePresenceHeartbeat(user);
    } else {
      stopLivePresenceHeartbeat(false);
    }
    return () => {
      stopLivePresenceHeartbeat(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePresenceIdentity, showSplash]);

  // Handlers for User & Profile Management
  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    setAdminPreviewMode(false);
    setMobileTab('home');
    setMobileScreen('main');
  };

  const handleLogout = () => {
    stopLivePresenceHeartbeat(true);
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-FMCU-Client': '1' },
    }).catch(() => {});
    setUser(null);
    setSelectedAgenda(null);
    setAdminPreviewMode(false);
    setDirectNsoPath(null);
    setMobileScreen('main');
    try {
      sessionStorage.removeItem('nso-regional-bestie-auth');
      sessionStorage.removeItem('nso-regional-bestie-nik');
      sessionStorage.removeItem('nso-regional-bestie-name');
    } catch {
      // ignore
    }
  };

  const handleUpdateUser = (updatedUser: User) => {
    setUser(updatedUser);
    setUsers((prev) =>
      prev.map((u) => (u.name.toLowerCase() === updatedUser.name.toLowerCase() ? updatedUser : u))
    );
  };

  // Warm up shared Monitoring Spreadsheet webhook URL once on boot so CREATE/EDIT/DELETE sync instantly
  useEffect(() => {
    void loadSharedMonitoringWebhookUrl(false);
  }, []);

  // Guard: Form visit HANYA boleh dibuka oleh personel yang dijadwalkan
  useEffect(() => {
    if (mobileScreen === 'visit-form' && selectedAgenda) {
      const picName = (selectedAgenda.pic || '').trim();
      const currentName = (user?.name || '').trim();
      const isAssigned =
        !picName ||
        (currentName &&
          (isSamePersonName(picName, currentName) ||
            picName.toLowerCase().includes(currentName.toLowerCase()) ||
            currentName.toLowerCase().includes(picName.toLowerCase())));

      if (!isAssigned) {
        showToast(
          `Akses ditolak: Form visit hanya dapat dibuka oleh ${picName}.`,
          'warning',
          4000
        );
        setMobileScreen('main');
      }
    }
  }, [mobileScreen, selectedAgenda, user?.name]);

  // Keep selectedAgenda synchronized whenever cloud/local sync updates agendas in place
  useEffect(() => {
    setSelectedAgenda((prev) => {
      if (!prev) return prev;
      const latest = agendas.find((a) => a.id === prev.id);
      if (!latest || latest === prev) return prev;
      return latest;
    });
  }, [agendas]);

  // Handlers for Agenda Management
  const handleSelectAgenda = (agenda: ScheduleAgenda) => {
    setSelectedAgenda(agenda);
    setMobileScreen('detail');
  };

  const handleAddNewAgenda = (newAgenda: ScheduleAgenda) => {
    if (user?.isExecutiveViewer) return;
    markScheduleWriteProtection(10000);
    const updated = [newAgenda, ...agendas];
    setAgendas(updated);
    setSelectedAgenda(newAgenda);
    setShowNewAgendaModal(false);
    pushSingleAgendaToCloud(newAgenda);
    notifyMonitoringSheetAgendaCreated(newAgenda);
  };

  const handleUpdateAgenda = (updated: ScheduleAgenda) => {
    if (user?.isExecutiveViewer) return;
    markScheduleWriteProtection(10000);
    const prevItem = agendas.find((a) => a.id === updated.id);
    setAgendas((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (selectedAgenda && selectedAgenda.id === updated.id) {
      setSelectedAgenda(updated);
    }
    pushSingleAgendaToCloud(updated);
    notifyMonitoringSheetAgendaUpdated(updated, prevItem);
  };

  // Non-destructive append-only batch create (for Admin multi-store / multi-day schedule creation)
  // Unlike Excel import, this NEVER overwrites existing agendas on the same (date, pic).
  const handleAddAgendasBatch = async (newBatch: ScheduleAgenda[]): Promise<CloudSyncResult> => {
    if (user?.isExecutiveViewer) {
      return {
        ok: false,
        d1Synced: false,
        gasSynced: false,
        syncedCount: 0,
        error: 'Akses Executive Viewer bersifat Read-Only.',
      };
    }
    if (!Array.isArray(newBatch) || newBatch.length === 0) {
      return { ok: true, d1Synced: true, gasSynced: true, syncedCount: 0 };
    }

    const [cloudExisting, idbSnap] = await Promise.all([
      fetchSchedulesFromCloud().catch(() => null),
      loadAgendasFromIdb().catch(() => null),
    ]);

    const batchIdSet = new Set(newBatch.map((a) => String(a.id)));
    const deletedIds = getDeletedAgendaIds();

    const byId = new Map<string, ScheduleAgenda>();
    if (Array.isArray(cloudExisting)) {
      cloudExisting.forEach((a) => {
        if (a && a.id && (!deletedIds.has(String(a.id)) || batchIdSet.has(String(a.id)))) {
          byId.set(String(a.id), a);
        }
      });
    }
    if (idbSnap && Array.isArray(idbSnap.agendas)) {
      idbSnap.agendas.forEach((a) => {
        if (a && a.id && !byId.has(String(a.id)) && (!deletedIds.has(String(a.id)) || batchIdSet.has(String(a.id)))) {
          byId.set(String(a.id), a);
        }
      });
    }
    agendas.forEach((a) => {
      if (a && a.id && (!deletedIds.has(String(a.id)) || batchIdSet.has(String(a.id)))) {
        byId.set(String(a.id), a);
      }
    });
    newBatch.forEach((a) => {
      if (a && a.id) byId.set(String(a.id), a);
    });

    const nextAgendas = Array.from(byId.values());
    saveAgendasToIdb(nextAgendas, 'import');
    try {
      localStorage.setItem('fmcu_agendas_master_v6', JSON.stringify(nextAgendas));
    } catch {
      // ignore quota warning
    }
    setAgendas(nextAgendas);
    markScheduleWriteProtection(25000);

    const syncRes = await pushAllSchedulesToCloud(nextAgendas, users, {
      replaceAll: false,
      alreadyMergedWithCloud: true,
      deltaAgendas: newBatch,
    });
    notifyMonitoringSheetAgendasBatchCreated(newBatch);
    return syncRes;
  };

  const handleDeleteAgenda = (id: string) => {
    if (user?.isExecutiveViewer) return;
    markScheduleWriteProtection(10000);
    const cleanId = String(id);
    const deletedAgenda = agendas.find((a) => String(a.id) === cleanId);
    markAgendaDeletedLocally(cleanId);
    setAgendas((prev) => {
      const next = prev.filter((a) => String(a.id) !== cleanId);
      saveAgendasToIdb(next, 'local');
      return next;
    });
    if (selectedAgenda && String(selectedAgenda.id) === cleanId) {
      setSelectedAgenda(null);
    }
    try {
      const raw = localStorage.getItem('fmcu_agendas_master_v6');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((a: any) => String(a.id) !== cleanId);
          localStorage.setItem('fmcu_agendas_master_v6', JSON.stringify(cleaned));
        }
      }
    } catch {}
    deleteAgendaFromCloud(cleanId);
    notifyMonitoringSheetAgendaDeleted(deletedAgenda);
  };

  const handleToggleComplete = (id: string) => {
    if (user?.isExecutiveViewer) return;
    const target = agendas.find((a) => a.id === id);
    if (target) {
      handleUpdateAgenda({ ...target, completed: !target.completed });
    }
  };

  // Handlers for Admin & User Excel Import & Sync
  const handleImportExcel = async (
    importedUsers: User[],
    importedAgendas: ScheduleAgenda[],
    _mode: 'merge' | 'replace' = 'merge'
  ): Promise<CloudSyncResult> => {
    if (user?.isExecutiveViewer) {
      return {
        ok: false,
        d1Synced: false,
        gasSynced: false,
        syncedCount: 0,
        error: 'Akses Executive Viewer bersifat Read-Only.',
      };
    }

    const cleanUserKey = (name: string) =>
      (name || '').toLowerCase().replace(/\([^)]+\)\s*/g, '').replace(/\s+/g, ' ').trim();

    // Merge users without duplicating normalized names AND apply Job Title role updates from Excel
    const existingMap = new Map(users.map((u) => [cleanUserKey(u.name), normalizeStaffUserAuth(u)]));
    importedUsers.forEach((u) => {
      const key = cleanUserKey(u.name);
      if (!key) return;
      const existing = existingMap.get(key);
      if (!existing) {
        existingMap.set(key, normalizeStaffUserAuth(u));
      } else if (
        !existing.isAdmin &&
        !existing.isExecutiveViewer &&
        u.role &&
        !isGenericStaffRole(u.role) &&
        existing.role !== u.role
      ) {
        existingMap.set(key, { ...existing, role: u.role });
      }
    });

    const nextUsers = Array.from(existingMap.values());

    // CRITICAL ANTI-WIPE: Always pull latest Cloud (D1/GAS) + durable IndexedDB schedules
    // BEFORE auto-merging by exact Tanggal, Bulan & Tahun (YYYY-MM-DD) + PIC so previous dates NEVER vanish!
    const [cloudExisting, idbExisting] = await Promise.all([
      fetchSchedulesFromCloud().catch(() => null),
      loadAgendasFromIdb().catch(() => null),
    ]);

    const importedIdSet = new Set(importedAgendas.map((a) => String(a.id)));
    const deletedIds = getDeletedAgendaIds();

    const baseById = new Map<string, ScheduleAgenda>();
    if (Array.isArray(cloudExisting)) {
      cloudExisting.forEach((a) => {
        if (a && a.id && (!deletedIds.has(String(a.id)) || importedIdSet.has(String(a.id)))) {
          baseById.set(String(a.id), a);
        }
      });
    }
    if (idbExisting && Array.isArray(idbExisting.agendas)) {
      idbExisting.agendas.forEach((a) => {
        if (
          a &&
          a.id &&
          !baseById.has(String(a.id)) &&
          (!deletedIds.has(String(a.id)) || importedIdSet.has(String(a.id)))
        ) {
          baseById.set(String(a.id), a);
        }
      });
    }
    agendas.forEach((a) => {
      if (a && a.id && (!deletedIds.has(String(a.id)) || importedIdSet.has(String(a.id)))) {
        baseById.set(String(a.id), a);
      }
    });

    // Always auto-merge by exact Tanggal, Bulan & Tahun (YYYY-MM-DD) + PIC so older dates/months/years stay intact
    const baseList = Array.from(baseById.values());
    const nextAgendas: ScheduleAgenda[] = mergeSchedulesByDateAndPic(baseList, importedAgendas);

    // Compute exact replaced IDs on the same (date, pic) so D1 delta sync deletes only superseded duplicates
    const nextIdSet = new Set(nextAgendas.map((a) => String(a.id)));
    const removedAgendas = baseList.filter((a) => a && a.id && !nextIdSet.has(String(a.id)));
    const removedAgendaIds = removedAgendas.map((a) => String(a.id));

    // Immediate local persistence (IndexedDB + localStorage) BEFORE cloud push so Admin & User views update immediately
    saveAgendasToIdb(nextAgendas, 'import');
    saveUsersToIdb(nextUsers);
    try {
      localStorage.setItem(FMCU_USERS_STORAGE_KEY, JSON.stringify(nextUsers));
      localStorage.setItem('fmcu_users_v5', JSON.stringify(nextUsers));
      localStorage.setItem('fmcu_agendas_master_v6', JSON.stringify(nextAgendas));
    } catch (e) {
      console.warn('localStorage quota warning during Excel import:', e);
    }

    setUsers(nextUsers);
    setAgendas(nextAgendas);

    // Protect local state from being reverted by 5s polling / focus while cloud push runs
    markScheduleWriteProtection(30000);

    const cloudRes = await pushAllSchedulesToCloud(nextAgendas, nextUsers, {
      clearDeletedTombstones: true,
      replaceAll: false,
      alreadyMergedWithCloud: true,
      deltaAgendas: importedAgendas,
      removedAgendaIds,
    });
    notifyMonitoringSheetSchedulesSynced(importedAgendas, removedAgendas);
    return cloudRes;
  };

  const handleAddUser = (newUser: User) => {
    const normalizedNew = normalizeStaffUserAuth(newUser);
    setUsers((prev) => {
      const nextList = [normalizedNew, ...prev.filter((u) => u.id !== normalizedNew.id)];
      saveUsersToIdb(nextList);
      try {
        localStorage.setItem(FMCU_USERS_STORAGE_KEY, JSON.stringify(nextList));
        localStorage.setItem('fmcu_users_v5', JSON.stringify(nextList));
      } catch {
        // ignore quota warnings
      }
      return nextList;
    });
    const initialPass =
      normalizedNew.password ||
      (isRealEmployeeNik(normalizedNew.nik) ? String(normalizedNew.nik).trim() : DEFAULT_STAFF_PASSWORD);
    void syncUserPasswordOnline(normalizedNew, initialPass, { updateCurrentSession: false });
  };

  const handleResetUserPassword = (userName: string) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.name.toLowerCase() !== userName.toLowerCase()) return u;
        if (u.isAdmin || u.isExecutiveViewer) return u;
        const resetPass = isRealEmployeeNik(u.nik) ? String(u.nik).trim() : DEFAULT_STAFF_PASSWORD;
        const updated = { ...u, password: resetPass };
        // CRITICAL: Never overwrite Admin's own login session when resetting a staff member's password!
        void syncUserPasswordOnline(updated, resetPass, { updateCurrentSession: false });
        return updated;
      })
    );
  };

  // Determine effective display layout: mobile or desktop
  const isMobileLayout =
    layoutMode === 'mobile' || (layoutMode === 'auto' && isMobileViewport);

  // 0. Public QR-scanned NSO participant pages (/audience, /checklist, /leftover, /timer)
  // Must stay accessible without FMCU Teams login so store crew & audience can scan QR codes directly
  if (typeof window !== 'undefined' && isPublicNsoPathname(window.location.pathname)) {
    return (
      <ErrorBoundary fallbackTitle="Gagal Memuat Halaman NSO" fullScreen>
        <Suspense fallback={<PageTransitionLoader visible={true} />}>
          <NsoModuleHost user={user} initialPath={window.location.pathname} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // 1. If not authenticated, render Login Page (Single login gate for both FMCU Teams & NSO)
  if (!user) {
    return (
      <GpsEnforcerGuard>
        {showSplash && (
          <SplashScreen
            onComplete={handleSplashComplete}
            user={null}
            targetThemeColor="#F8F9FD"
          />
        )}
        <PwaInstallPrompt readyToShow={!showSplash} />
        <PwaUpdateBanner hidden={showSplash} />
        <NetworkSyncIndicator hidden={showSplash} />
        <LoginPage
          users={users}
          onLogin={handleLogin}
          onReplaySplash={() => setShowSplash(true)}
        />
      </GpsEnforcerGuard>
    );
  }

  // 1b. If user opened a protected NSO URL directly (/facilitator/* or /report/*) or opened Form NSO from an agenda,
  // render NsoModuleHost at top-level document flow (so sticky headers & html2canvas PDF export work 100% natively)
  if (directNsoPath || mobileScreen === 'nso-form') {
    const startPath = directNsoPath || '/facilitator';
    const prefillStore = directNsoPath
      ? undefined
      : selectedAgenda?.storeName ||
        (selectedAgenda?.title || '').replace(/^nso\s*[:\-–]?\s*/i, '').trim();

    return (
      <ErrorBoundary fallbackTitle="Gagal Memuat Form NSO" fullScreen>
        <Suspense fallback={<PageTransitionLoader visible={true} />}>
          <NsoModuleHost
            user={user}
            initialPath={startPath}
            initialStoreName={prefillStore}
            onExit={() => {
              if (directNsoPath) {
                setDirectNsoPath(null);
                setMobileScreen('main');
              } else {
                setMobileScreen(isMobileLayout ? 'detail' : 'main');
              }
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // 2. If logged in as EXECUTIVE VIEWER and not in preview mode, render dedicated Executive Portal
  if ((user.isExecutiveViewer || user.accessLevel === 'EXECUTIVE_VIEWER') && !adminPreviewMode) {
    return (
      <GpsEnforcerGuard>
        {showSplash && (
          <SplashScreen
            onComplete={handleSplashComplete}
            user={user}
            targetThemeColor="#FFFFFF"
          />
        )}
        <PwaInstallPrompt readyToShow={!showSplash} />
        <PwaUpdateBanner hidden={showSplash} />
        <NetworkSyncIndicator hidden={showSplash} />
        <PageTransitionLoader visible={isPageTransitioning} />
        <ErrorBoundary fallbackTitle="Gagal Memuat Portal Executive">
          <Suspense fallback={showSplash ? null : <PageTransitionLoader visible={true} />}>
            <ExecutivePortal
              executiveUser={user}
              agendas={agendas}
              users={users}
              onLogout={handleLogout}
              onSwitchToUserView={() => setAdminPreviewMode(true)}
              onReplaySplash={() => setShowSplash(true)}
              onOpenLiveMaps={() => setShowLiveMapsModal(true)}
            />
          </Suspense>
        </ErrorBoundary>
        {showLiveMapsModal && (
          <Suspense fallback={null}>
            <LiveStoreMapsModal
              isOpen={showLiveMapsModal}
              onClose={() => setShowLiveMapsModal(false)}
              currentUser={user}
              users={users}
              agendas={agendas}
              selectedDate={selectedDate}
              onSelectAgenda={handleSelectAgenda}
            />
          </Suspense>
        )}
      </GpsEnforcerGuard>
    );
  }

  // 3. If logged in as ADMIN and not in preview mode, render dedicated Admin Portal
  if (user.isAdmin && !adminPreviewMode) {
    return (
      <GpsEnforcerGuard>
        {showSplash && (
          <SplashScreen
            onComplete={handleSplashComplete}
            user={user}
            targetThemeColor="#FFFFFF"
          />
        )}
        <PwaInstallPrompt readyToShow={!showSplash} />
        <PwaUpdateBanner hidden={showSplash} />
        <NetworkSyncIndicator hidden={showSplash} />
        <PageTransitionLoader visible={isPageTransitioning} />
        <ErrorBoundary fallbackTitle="Gagal Memuat Portal Admin">
          <Suspense fallback={showSplash ? null : <PageTransitionLoader visible={true} />}>
            <AdminPortal
              adminUser={user}
              agendas={agendas}
              users={users}
              onAddAgenda={handleAddNewAgenda}
              onAddAgendasBatch={handleAddAgendasBatch}
              onUpdateAgenda={handleUpdateAgenda}
              onDeleteAgenda={handleDeleteAgenda}
              onImportExcel={handleImportExcel}
              onSwitchToUserView={() => setAdminPreviewMode(true)}
              onLogout={handleLogout}
              onAddUser={handleAddUser}
              onResetUserPassword={handleResetUserPassword}
              onReplaySplash={() => setShowSplash(true)}
              onOpenLiveMaps={() => setShowLiveMapsModal(true)}
            />
          </Suspense>
        </ErrorBoundary>
        {showLiveMapsModal && (
          <Suspense fallback={null}>
            <LiveStoreMapsModal
              isOpen={showLiveMapsModal}
              onClose={() => setShowLiveMapsModal(false)}
              currentUser={user}
              users={users}
              agendas={agendas}
              selectedDate={selectedDate}
              onSelectAgenda={handleSelectAgenda}
            />
          </Suspense>
        )}
      </GpsEnforcerGuard>
    );
  }

  // 3. User View (Field Staff View or Admin in Preview Mode)
  return (
    <GpsEnforcerGuard>
      {showSplash && (
        <SplashScreen
          onComplete={handleSplashComplete}
          user={user}
          targetThemeColor="#F8F9FD"
        />
      )}
      <PwaInstallPrompt readyToShow={!showSplash} />
      <PwaUpdateBanner hidden={showSplash || mobileScreen === 'visit-form'} />
      <NetworkSyncIndicator hidden={showSplash} />
      <PageTransitionLoader visible={isPageTransitioning} />
      {isInitialCloudSyncing && !showSplash && (
        <div
          className="fixed top-0 inset-x-0 h-[3px] z-[9990] pointer-events-none overflow-hidden bg-teal-100/70"
          role="progressbar"
          aria-label="Menyinkronkan jadwal terbaru"
        >
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-teal-400 via-emerald-500 to-teal-400 fmcu-top-sync-indicator" />
        </div>
      )}
      <div className="h-[100dvh] w-full bg-[#F8F9FD] flex flex-col overflow-hidden relative select-none">
      {/* Admin / Executive Viewer Preview Floating Header */}
      {user.isAdmin && adminPreviewMode && (
        <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs shrink-0 z-50 shadow-md">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <Shield className="w-4 h-4 text-teal-400" />
            <span className="font-bold">
              {user.isExecutiveViewer
                ? 'Mode Pratinjau Tampilan User (Executive Viewer • Read-Only)'
                : 'Mode Pratinjau Tampilan User (Master Admin)'}
            </span>
            <span className="hidden sm:inline text-slate-400">
              — Anda sedang melihat aplikasi dari sudut pandang karyawan lapangan.
            </span>
          </div>

          <button
            onClick={() => setAdminPreviewMode(false)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {user.isExecutiveViewer ? 'Kembali ke Portal Executive' : 'Kembali ke Portal Admin'}
            </span>
          </button>
        </div>
      )}

      {/* Main Content: Responsive Desktop or Native Mobile */}
      {mobileScreen === 'visit-form' && selectedAgenda ? (
        /* Full UI/UX FORM VISIT (KHUSUS AGENDA VISIT) */
        <div className="flex-1 min-h-0 w-full h-full bg-[#F8F9FD] flex flex-col overflow-hidden">
          <ErrorBoundary fallbackTitle="Gagal Memuat Form Visit">
            <Suspense fallback={<PageTransitionLoader visible={true} />}>
              <VisitReportForm
                key={selectedAgenda.id}
                agenda={selectedAgenda}
                allAgendas={agendas}
                onUpdateAgenda={handleUpdateAgenda}
                user={user}
                onBack={() => setMobileScreen(isMobileLayout ? 'detail' : 'main')}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      ) : isMobileLayout ? (
        /* Mobile & Tablet Adaptive Full-Screen Web App */
        <div className="flex-1 w-full max-w-md sm:max-w-2xl md:max-w-4xl lg:max-w-5xl mx-auto min-h-screen bg-[#F8F9FD] flex flex-col relative transition-all duration-300 overflow-x-hidden">
          {mobileScreen === 'detail' && selectedAgenda ? (
            /* Halaman Detail Agenda */
            <Suspense fallback={<PageTransitionLoader visible={true} />}>
              <AgendaDetailView
                agenda={selectedAgenda}
                allAgendas={agendas}
                onUpdateAgenda={handleUpdateAgenda}
                currentUser={user}
                onBack={() => setMobileScreen('main')}
                onOpenVisitForm={() => {
                  setMobileScreen('visit-form');
                }}
                onOpenNsoForm={() => {
                  setMobileScreen('nso-form');
                }}
              />
            </Suspense>
          ) : (
            <>
              {/* Section 1: Your Weekly Schedule (Satu-satunya section dengan Navbar) */}
              {mobileTab === 'home' && (
                <HomeScreen
                  user={user}
                  agendas={agendas}
                  users={users}
                  isSyncingSchedules={isInitialCloudSyncing}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onSelectAgenda={handleSelectAgenda}
                  onOpenNewAgenda={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowNewAgendaModal(true) : undefined}
                  onOpenExcelUpload={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowExcelUploadModal(true) : undefined}
                  onOpenLiveMaps={() => setShowLiveMapsModal(true)}
                  onOpenCalendar={() => setMobileTab('calendar')}
                  onOpenHistory={() => setMobileTab('history')}
                  onOpenProfile={() => setMobileTab('profile')}
                  activeNavTab={mobileTab}
                  setActiveNavTab={(tab) => setMobileTab(tab as any)}
                />
              )}

              {/* Section 2: Jadwal Agenda Kerja (Full halaman tanpa navbar) */}
              {mobileTab === 'calendar' && (
                <div className="flex-1 flex flex-col min-h-0 fmcu-view-enter">
                  <Suspense fallback={<PageTransitionLoader visible={true} />}>
                    <CalendarScheduleView
                      user={user}
                      agendas={agendas}
                      onBack={() => setMobileTab('home')}
                      onSelectAgenda={handleSelectAgenda}
                      onOpenNewAgenda={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowNewAgendaModal(true) : undefined}
                      onOpenExcelUpload={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowExcelUploadModal(true) : undefined}
                      onToggleComplete={user?.isExecutiveViewer ? undefined : handleToggleComplete}
                      onDeleteAgenda={user?.isAdmin && !user?.isExecutiveViewer ? handleDeleteAgenda : undefined}
                      onExportExcel={(person) => {
                        void import('./services/scheduleExcelService').then((m) =>
                          m.exportScheduleToTemplateExcel(agendas, users, person || 'ALL')
                        );
                      }}
                      initialDate={selectedDate}
                      isReadOnly={Boolean(user?.isExecutiveViewer || user?.accessLevel === 'EXECUTIVE_VIEWER')}
                    />
                  </Suspense>
                </div>
              )}

              {/* Section 3: Coverage Store & History Aktivitas */}
              {mobileTab === 'history' && (
                <div className="flex-1 flex flex-col min-h-0 fmcu-view-enter">
                  <Suspense fallback={<HistorySectionSkeleton />}>
                    <HistoryView
                      user={user}
                      agendas={agendas}
                      users={users}
                      onBack={() => setMobileTab('home')}
                      onSelectAgenda={handleSelectAgenda}
                    />
                  </Suspense>
                </div>
              )}

              {/* Section 4: Akun & Profil (Full halaman tanpa navbar) */}
              {mobileTab === 'profile' && (
                <div className="flex-1 flex flex-col min-h-0 fmcu-view-enter">
                  <Suspense fallback={<PageTransitionLoader visible={true} />}>
                    <ProfileView
                      user={user}
                      medicinesCount={agendas.filter((a) => a.pic?.toLowerCase().includes(user.name.toLowerCase())).length}
                      onBack={() => setMobileTab('home')}
                      onLogout={handleLogout}
                      onUpdateUser={handleUpdateUser}
                      onReplaySplash={() => setShowSplash(true)}
                    />
                  </Suspense>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* Full Desktop Web Dashboard (statically mounted so CalendarStrip Actual Date Pill is ready at t=0ms for Splash dissolve!) */
        <div className="flex-1 min-h-0 w-full h-full overflow-hidden">
          <DesktopDashboard
            user={user}
            agendas={agendas}
            isSyncingSchedules={isInitialCloudSyncing}
            selectedAgenda={selectedAgenda}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onSelectAgenda={handleSelectAgenda}
            onOpenNewAgenda={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowNewAgendaModal(true) : undefined}
            onOpenExcelUpload={user?.isAdmin && !user?.isExecutiveViewer ? () => setShowExcelUploadModal(true) : undefined}
            onOpenLiveMaps={() => setShowLiveMapsModal(true)}
            onOpenVisitForm={(agenda) => {
              setSelectedAgenda(agenda);
              setMobileScreen('visit-form');
            }}
            onOpenNsoForm={(agenda) => {
              setSelectedAgenda(agenda);
              setMobileScreen('nso-form');
            }}
            onUpdateAgenda={user?.isExecutiveViewer ? undefined : handleUpdateAgenda}
            onDeleteAgenda={user?.isAdmin && !user?.isExecutiveViewer ? handleDeleteAgenda : undefined}
            onToggleComplete={
              user?.isExecutiveViewer
                ? undefined
                : (id) => {
                    const target = agendas.find((a) => a.id === id);
                    if (target) {
                      handleUpdateAgenda({ ...target, completed: !target.completed });
                    }
                  }
            }
            onLogout={handleLogout}
            onOpenAdminPortal={user.isAdmin ? () => setAdminPreviewMode(false) : undefined}
            onUpdateUser={handleUpdateUser}
            users={users}
          />
        </div>
      )}

      {/* New Agenda Creation Modal (Admin Only) */}
      {showNewAgendaModal && user?.isAdmin && !user?.isExecutiveViewer && (
        <Suspense fallback={null}>
          <NewAgendaModal
            initialDate={selectedDate}
            onClose={() => setShowNewAgendaModal(false)}
            onAddAgenda={handleAddNewAgenda}
          />
        </Suspense>
      )}

      {/* Upload Schedule by Excel Modal (Desktop & Mobile - Admin Only) */}
      {showExcelUploadModal && user?.isAdmin && !user?.isExecutiveViewer && (
        <Suspense fallback={null}>
          <ExcelScheduleUploadModal
            existingUsers={users}
            currentAgendasCount={agendas.length}
            onClose={() => setShowExcelUploadModal(false)}
            onImportSuccess={async (updatedUsers, newAgendas, mode) => {
              return await handleImportExcel(updatedUsers, newAgendas, mode);
            }}
          />
        </Suspense>
      )}

      {/* Live Store Maps Modal (User & Admin Mode) */}
      {showLiveMapsModal && (
        <Suspense fallback={null}>
          <LiveStoreMapsModal
            isOpen={showLiveMapsModal}
            onClose={() => setShowLiveMapsModal(false)}
            currentUser={user}
            users={users}
            agendas={agendas}
            selectedDate={selectedDate}
            onSelectAgenda={handleSelectAgenda}
          />
        </Suspense>
      )}
    </div>
    </GpsEnforcerGuard>
  );
};

export default App;
