import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  ChevronLeft,
  Calendar,
  Clock,
  MapPin,
  User as UserIcon,
  Share2,
  Camera,
  Store,
  Building2,
  ClipboardCheck,
  Users,
  GraduationCap,
  ArrowRight,
  Mountain,
  FileText,
  Tag,
  CheckCircle2,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Lock,
  Navigation,
  AlertTriangle,
  CalendarClock,
  HeartPulse,
  XCircle,
} from 'lucide-react';
import { KendalaAgendaModal } from './common/KendalaAgendaModal';
import { RescheduleVisitModal } from './common/RescheduleVisitModal';
import { showToast } from './common/ToastHost';
import { ScheduleAgenda, ScheduleCategory, User } from '../types';
import {
  loadLeaflet,
  resolveAgendaGeoPoints,
  resolvePrimaryAgendaGeoPoint,
  createStorePinLeafletIcon,
  isNsoGeoPoint,
} from '../utils/mapGeoUtils';
import { isSamePersonName } from '../data/masterStoresData';
import {
  getDailyStoreSequenceInfo,
  getTodayWibYmd,
  performSilentActualCheckIn,
  startStoreGeofenceWatch,
  subscribeSilentGpsUpdates,
  STRICT_STORE_RADIUS_METERS,
} from '../services/actualAttendanceService';

interface AgendaDetailViewProps {
  agenda: ScheduleAgenda;
  allAgendas?: ScheduleAgenda[];
  onUpdateAgenda?: (updated: ScheduleAgenda) => void;
  currentUser?: User | null;
  onBack: () => void;
  onOpenVisitForm?: () => void;
  onOpenNsoForm?: () => void;
}

function getMinimalistPinLabel(rawName: string): string {
  const cleaned = (rawName || '')
    .replace(/^(?:familymart|family mart|fm|fmi|toko|cabang)\s+/i, '')
    .trim();
  if (cleaned.length <= 11) return cleaned;
  return `${cleaned.slice(0, 10).trim()}…`;
}

export const AgendaDetailView: React.FC<AgendaDetailViewProps> = ({
  agenda,
  allAgendas = [],
  onUpdateAgenda,
  currentUser,
  onBack,
  onOpenVisitForm,
  onOpenNsoForm,
}) => {
  // Hanya tampilkan Maps jika agenda adalah VISIT
  const isVisitAgenda = agenda.category === 'VISIT';
  const isNsoAgenda =
    agenda.category === 'NSO' || /\bnso\b|grand\s*opening|new\s*store\s*opening/i.test(agenda.title || '');
  const [liveDistanceMeters, setLiveDistanceMeters] = useState<number | undefined>(
    agenda.silentAudit?.inDistanceToStoreMeters
  );
  const [showKendalaModal, setShowKendalaModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);

  // Urutan kunjungan toko hari ini (mendukung 1 hari visit 2 toko atau lebih)
  const { storeOrderIndex, totalStoresToday } = useMemo(
    () => getDailyStoreSequenceInfo(agenda, allAgendas.length > 0 ? allAgendas : [agenda]),
    [agenda, allAgendas]
  );

  // Cek apakah user yang login adalah PIC yang dijadwalkan pada agenda ini
  const isAssignedPerson = useMemo(() => {
    const picName = (agenda.pic || '').trim();
    if (!picName) return true; // jika tidak ditentukan pic khusus, fallback
    const currentName = (currentUser?.name || '').trim();
    if (!currentName) return false;
    return (
      isSamePersonName(picName, currentName) ||
      picName.toLowerCase().includes(currentName.toLowerCase()) ||
      currentName.toLowerCase().includes(picName.toLowerCase())
    );
  }, [agenda.pic, currentUser?.name]);

  const latestAgendaRef = useRef(agenda);
  latestAgendaRef.current = agenda;
  const latestAllAgendasRef = useRef(allAgendas);
  latestAllAgendasRef.current = allAgendas;
  const latestOnUpdateRef = useRef(onUpdateAgenda);
  latestOnUpdateRef.current = onUpdateAgenda;

  // Automatic System Check-In & Exit Detection ONLY for the assigned field PIC on today's Visit agenda
  const canRunAutoGeofence = Boolean(
    isVisitAgenda &&
    isAssignedPerson &&
    Boolean((agenda.pic || '').trim()) &&
    !currentUser?.isExecutiveViewer &&
    !currentUser?.isAdmin
  );

  useEffect(() => {
    if (!canRunAutoGeofence) return;
    const todayWib = getTodayWibYmd();
    if (agenda.date && agenda.date !== todayWib) return;
    // If both IN and OUT are already finalized, no need to power up high-accuracy GPS hardware
    if (agenda.actualIn && agenda.actualOut) return;

    let active = true;
    const releaseGpsWatch = startStoreGeofenceWatch({
      mode: agenda.actualIn ? 'monitor' : 'checkin',
    });

    const mergeAttendancePatch = (updated: ScheduleAgenda): ScheduleAgenda => {
      const latest = latestAgendaRef.current;
      if (latest.id !== updated.id) return updated;
      return {
        ...latest,
        actualIn: updated.actualIn ?? latest.actualIn,
        actualInIso: updated.actualInIso ?? latest.actualInIso,
        actualOut: updated.actualOut ?? latest.actualOut,
        actualOutIso: updated.actualOutIso ?? latest.actualOutIso,
        completed: updated.completed ?? latest.completed,
        silentAudit: updated.silentAudit ?? latest.silentAudit,
      };
    };

    const triggerAutoCheckInIfInRadius = async () => {
      const currentAgenda = latestAgendaRef.current;
      const currentList = latestAllAgendasRef.current;
      const res = await performSilentActualCheckIn(
        currentAgenda,
        currentList.length > 0 ? currentList : [currentAgenda]
      );
      if (!active) return;
      if (res.distanceMeters !== undefined) {
        setLiveDistanceMeters(res.distanceMeters);
      }
      const onUpdate = latestOnUpdateRef.current;
      if (res.recorded) {
        if (res.autoClosedPrevStore && onUpdate) {
          onUpdate(res.autoClosedPrevStore);
        }
        if (onUpdate) {
          onUpdate(mergeAttendancePatch(res.updatedTarget));
        }
      } else if (res.autoCheckedOutTarget && onUpdate) {
        onUpdate(mergeAttendancePatch(res.autoCheckedOutTarget));
      }
    };

    triggerAutoCheckInIfInRadius();

    const unsubscribe = subscribeSilentGpsUpdates(() => {
      triggerAutoCheckInIfInRadius();
    });

    return () => {
      active = false;
      unsubscribe();
      releaseGpsWatch();
    };
  }, [canRunAutoGeofence, agenda.id, agenda.date, agenda.actualIn, agenda.actualOut]);

  // Tanggal Hari Ini (Actual)
  const todayYmd = useMemo(() => getTodayWibYmd(), []);

  // Cek apakah jadwal kunjungan berada di masa depan (ke depan): agenda.date > todayYmd
  const isFutureVisit = useMemo(() => {
    return Boolean(agenda.date && agenda.date > todayYmd);
  }, [agenda.date, todayYmd]);

  // Form visit HANYA boleh dibuka jika:
  // 1. User yang login adalah personel yang dijadwalkan (PIC)
  // 2. Kunjungan bukan di masa depan (hari ini atau masa lalu)
  const isVisitOpenable = useMemo(() => {
    if (!isVisitAgenda) return true;
    if (!isAssignedPerson) return false;
    return !isFutureVisit;
  }, [isVisitAgenda, isAssignedPerson, isFutureVisit]);

  const handleOpenVisitFormWithAutoIn = async () => {
    if (!isAssignedPerson) {
      showToast(
        `Akses ditolak: Form visit khusus untuk ${agenda.pic || 'personel yang dijadwalkan'}.`,
        'warning',
        3800
      );
      return;
    }
    if (!isVisitOpenable) {
      showToast(`Form Visit terkunci. Jadwal kunjungan (${agenda.date}) belum tiba.`, 'warning', 3200);
      return;
    }
    if (!agenda.actualIn) {
      const res = await performSilentActualCheckIn(
        agenda,
        allAgendas.length > 0 ? allAgendas : [agenda]
      );
      if (res.recorded) {
        if (res.autoClosedPrevStore && onUpdateAgenda) {
          onUpdateAgenda(res.autoClosedPrevStore);
        }
        if (onUpdateAgenda) {
          onUpdateAgenda(res.updatedTarget);
        }
      }
    }
    if (onOpenVisitForm) {
      onOpenVisitForm();
    }
  };

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const [leafletReady, setLeafletReady] = useState(false);
  const [isMapFullScreen, setIsMapFullScreen] = useState(false);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.invalidateSize();
    const timer = setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [isMapFullScreen]);

  // Resolve store geo point(s) (Lat, Lng, Altitude) from Master Data Store
  const matchedGeoPoints = useMemo(() => resolveAgendaGeoPoints(agenda), [agenda]);
  const primaryGeoPoint = useMemo(() => resolvePrimaryAgendaGeoPoint(agenda), [agenda]);
  const activePoints = useMemo(
    () => (matchedGeoPoints.length > 0 ? matchedGeoPoints : [primaryGeoPoint]),
    [matchedGeoPoints, primaryGeoPoint]
  );

  // Otomatis Buka Google Maps Directions / Rute ke Lokasi Toko
  const handleOpenGoogleMapsRoute = () => {
    let url = '';
    if (primaryGeoPoint && primaryGeoPoint.lat && primaryGeoPoint.lng) {
      url = `https://www.google.com/maps/dir/?api=1&destination=${primaryGeoPoint.lat},${primaryGeoPoint.lng}`;
    } else {
      const query = encodeURIComponent(
        `${agenda.storeName || agenda.location || agenda.title || 'FamilyMart'} ${primaryGeoPoint?.city || ''}`.trim()
      );
      url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (!isVisitAgenda) return;
    let mounted = true;
    loadLeaflet().then((L) => {
      if (mounted && L) setLeafletReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [isVisitAgenda]);

  useEffect(() => {
    if (!isVisitAgenda || !leafletReady || !mapContainerRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const canvasRenderer = L.canvas({ padding: 0.5 });

    const map = L.map(mapContainerRef.current, {
      center: [primaryGeoPoint.lat, primaryGeoPoint.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true,
      renderer: canvasRenderer,
      fadeAnimation: false,
      markerZoomAnimation: false,
      zoomAnimation: true,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    // 100% Free OpenStreetMap Tile Server (No API Key Required) with Esri fallback
    const tl = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      updateWhenIdle: false,
      updateWhenZooming: false,
      keepBuffer: 2,
    }).addTo(map);

    tl.on('tileerror', () => {
      tl.setUrl(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
      );
    });

    const boundsCoords: [number, number][] = [];

    // Draw route line: HANYA dimunculkan khusus untuk hari actual jika ada visit (>= 2 titik)
    const isActualToday = Boolean(agenda.date && agenda.date === todayYmd);
    if (isActualToday && isVisitAgenda && activePoints.length >= 2) {
      const latlngs: [number, number][] = activePoints.map((p) => [p.lat, p.lng]);
      L.polyline(latlngs, {
        color: '#0D9488',
        weight: 3.5,
        dashArray: '6, 5',
      }).addTo(map);
    }

    // Add radius circle if Admin
    if (currentUser?.isAdmin) {
      activePoints.forEach((pt) => {
        L.circle([pt.lat, pt.lng], {
          radius: 200,
          color: '#0D9488',
          weight: 1.5,
          fillColor: '#14B8A6',
          fillOpacity: 0.15,
        }).addTo(map);
      });
    }

    // Add Store Pinpoints (Differentiated Visit vs NSO Icon)
    activePoints.forEach((pt, idx) => {
      boundsCoords.push([pt.lat, pt.lng]);
      const shortLabel = getMinimalistPinLabel(pt.name);
      const enrichedPt = {
        ...pt,
        agendaCategory: pt.agendaCategory || agenda.category,
        agendaTitle: pt.agendaTitle || agenda.title,
        routeOrder: activePoints.length > 1 ? idx + 1 : undefined,
      };
      const isNso = isNsoGeoPoint(enrichedPt);

      const storePinIcon = createStorePinLeafletIcon(L, enrichedPt, {
        isToday: isActualToday,
        showOrder: activePoints.length > 1,
      });

      const esc = (s: unknown) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const labelIcon = L.divIcon({
        className: 'fmcu-detail-pin-label',
        html: `<div style="transform:translate(-50%,5px);pointer-events:none;background:${isNso ? '#78350F' : 'rgba(15,23,42,0.92)'};color:${isNso ? '#FEF3C7' : '#fff'};font-size:8px;font-weight:800;padding:1px 5px;border-radius:4px;max-width:74px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.2;border:1px solid ${isNso ? '#FBBF24' : 'rgba(255,255,255,0.25)'};box-shadow:0 2px 5px rgba(0,0,0,0.25);">${isNso ? '★ NSO • ' : ''}${esc(shortLabel)}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      L.marker([pt.lat, pt.lng], { icon: labelIcon, interactive: false, keyboard: false }).addTo(map);

      L.marker([pt.lat, pt.lng], { icon: storePinIcon, zIndexOffset: isNso ? 250 : 150 })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:system-ui,sans-serif;font-size:11px;">
            <span style="display:inline-block;margin-bottom:2px;font-size:9px;font-weight:900;padding:1px 5px;border-radius:4px;background:${isNso ? '#FEF3C7' : '#ECFDF5'};color:${isNso ? '#92400E' : '#047857'};">${isNso ? '★ NSO Toko Baru' : '🏬 Visit Toko'}</span><br/>
            <strong>Toko ${esc(pt.name)}</strong> ${pt.code !== 'FMCU' ? `(#${esc(pt.code)})` : ''}<br/>
            <span style="color:#64748B;font-size:10px;">${esc(pt.address)}</span><br/>
            <span style="color:#0D9488;font-weight:800;font-size:10px;">Lat: ${pt.lat.toFixed(5)}° • Lng: ${pt.lng.toFixed(5)}° • Alt: ${esc(pt.altitude)} mdpl</span>
          </div>`
        );
    });

    if (boundsCoords.length > 1) {
      map.fitBounds(L.latLngBounds(boundsCoords), { padding: [30, 30], maxZoom: 15 });
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 120);

    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isVisitAgenda, leafletReady, primaryGeoPoint, activePoints, currentUser?.isAdmin, agenda.date, agenda.category, agenda.title, todayYmd]);

  const renderCategoryIcon = (category: ScheduleCategory) => {
    switch (category) {
      case 'VISIT':
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#32C2AD] to-[#20A894] flex items-center justify-center text-white shadow-xs shrink-0">
            <Store className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
      case 'NSO':
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FF7E98] to-[#FF5376] flex items-center justify-center text-white shadow-xs shrink-0">
            <Building2 className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
      case 'AUDIT':
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FBBF24] to-[#F59E0B] flex items-center justify-center text-white shadow-xs shrink-0">
            <ClipboardCheck className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
      case 'MEETING':
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#60A5FA] to-[#3B82F6] flex items-center justify-center text-white shadow-xs shrink-0">
            <Users className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
      case 'IZIN_SAKIT':
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#FB923C] to-[#EA580C] flex items-center justify-center text-white shadow-xs shrink-0">
            <HeartPulse className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
      case 'TRAINING':
      default:
        return (
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#A855F7] to-[#8B5CF6] flex items-center justify-center text-white shadow-xs shrink-0">
            <GraduationCap className="w-5 h-5 stroke-[2.2]" />
          </div>
        );
    }
  };

  return (
    <div className="fmcu-drill-enter flex flex-col justify-between h-[100dvh] max-h-[100dvh] overflow-hidden bg-[#F8F9FD] px-4 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top,14px))] pb-[max(0.75rem,env(safe-area-inset-bottom,14px))] w-full max-w-xl sm:max-w-2xl md:max-w-3xl mx-auto select-none gap-2.5">
      {/* 1. Compact Top Header */}
      <div className="flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-full iphone-glass-icon-btn flex items-center justify-center text-black active:scale-95 transition-transform cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.4]" />
        </button>

        <div className="text-center">
          <span className="text-[9px] font-bold text-teal-600 uppercase tracking-wider block leading-none">
            FMCU Schedule Detail
          </span>
          <h2 className="text-base font-black text-slate-800 leading-tight mt-0.5">
            Detail Agenda
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            if (navigator.clipboard) {
              navigator.clipboard.writeText(
                `${agenda.title} - ${agenda.date} ${agenda.time} WIB di ${agenda.location}`
              );
              showToast('Informasi agenda disalin ke clipboard', 'success', 2200);
            }
          }}
          className="w-9 h-9 rounded-full iphone-glass-icon-btn flex items-center justify-center text-black active:scale-95 transition-transform cursor-pointer"
          title="Salin Info Agenda"
        >
          <Share2 className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* 2. Unified Compact Info Card */}
      <div className="bg-white rounded-3xl p-3.5 shadow-soft-card border border-slate-100 space-y-2.5 shrink-0">
        {/* Title & Category Row */}
        <div className="flex items-center gap-3">
          {renderCategoryIcon(agenda.category)}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
              <span
                className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                  agenda.category === 'IZIN_SAKIT'
                    ? 'text-orange-700 bg-orange-50 border-orange-200'
                    : 'text-teal-700 bg-teal-50 border-teal-200'
                }`}
              >
                {agenda.category === 'IZIN_SAKIT' ? 'Izin / Sakit' : agenda.category}
              </span>
              {isVisitAgenda && primaryGeoPoint.code !== 'FMCU' && (
                <span className="text-[9px] font-extrabold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                  Toko #{primaryGeoPoint.code}
                </span>
              )}
              {agenda.priority === 'HIGH' && (
                <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                  Prioritas Tinggi
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug line-clamp-2">
              {agenda.title}
            </h3>
          </div>
        </div>

        {/* 2x2 Operational Grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-50 rounded-2xl p-2 border border-slate-100 flex items-center gap-2 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <div className="min-w-0">
              <span className="text-[9px] font-bold text-slate-400 uppercase block leading-none">
                Tanggal
              </span>
              <p className="text-[11px] font-extrabold text-slate-800 truncate mt-0.5">
                {agenda.date}
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl p-2 border border-slate-100 flex items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <span className="text-[9px] font-bold text-slate-400 uppercase block leading-none">
                Waktu
              </span>
              <p className="text-[11px] font-extrabold text-slate-800 truncate mt-0.5">
                {agenda.time}
                {agenda.endTime ? ` - ${agenda.endTime}` : ''} WIB
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl p-2 border border-slate-100 flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <span className="text-[9px] font-bold text-slate-400 uppercase block leading-none">
                Lokasi
              </span>
              <p className="text-[11px] font-extrabold text-slate-800 truncate mt-0.5">
                {agenda.location}
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl p-2 border border-slate-100 flex items-center gap-2 min-w-0">
            <UserIcon className="w-3.5 h-3.5 text-purple-600 shrink-0" />
            <div className="min-w-0">
              <span className="text-[9px] font-bold text-slate-400 uppercase block leading-none">
                Nama / PIC
              </span>
              <p className="text-[11px] font-extrabold text-slate-800 truncate mt-0.5">
                {agenda.pic}
              </p>
            </div>
          </div>
        </div>

        {/* Short Note for Visit */}
        {isVisitAgenda && agenda.description && (
          <div className="bg-slate-50/80 px-2.5 py-1.5 rounded-xl border border-slate-100 flex items-center justify-between gap-2">
            <p className="text-[10px] text-slate-600 font-medium line-clamp-1 flex-1">
              {agenda.description.replace(/\n+/g, ' • ')}
            </p>
            {primaryGeoPoint.storeHead && primaryGeoPoint.storeHead !== '-' && (
              <span className="text-[9px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md shrink-0">
                SH: {primaryGeoPoint.storeHead}
              </span>
            )}
          </div>
        )}

        {/* Kendala Lapangan Callout Banner (Jika Ada) */}
        {agenda.kendala && (
          <div className="bg-amber-50/95 border border-amber-300 rounded-2xl p-2.5 flex items-start gap-2 shadow-2xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-black uppercase text-amber-800 tracking-wider">
                  ⚠️ Kendala Dilaporkan {agenda.kendalaCategory ? `• ${agenda.kendalaCategory}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setShowKendalaModal(true)}
                  className="text-[9.5px] font-extrabold text-amber-700 underline hover:text-amber-900 cursor-pointer"
                >
                  Ubah
                </button>
              </div>
              <p className="text-[11px] font-semibold text-amber-950 mt-0.5 whitespace-pre-wrap leading-tight">
                {agenda.kendala}
              </p>
              {agenda.kendalaReportedBy && (
                <span className="text-[9px] text-amber-600 font-bold block mt-0.5">
                  Oleh: {agenda.kendalaReportedBy}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Status Pengajuan Reschedule Visit (Jika Ada) */}
        {agenda.rescheduleRequest && (
          <div
            className={`rounded-2xl p-2.5 border flex items-start gap-2 shadow-2xs ${
              agenda.rescheduleRequest.status === 'PENDING'
                ? 'bg-indigo-50/95 border-indigo-300 text-indigo-950'
                : agenda.rescheduleRequest.status === 'APPROVED'
                ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950'
                : 'bg-rose-50/95 border-rose-300 text-rose-950'
            }`}
          >
            {agenda.rescheduleRequest.status === 'REJECTED' ? (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : agenda.rescheduleRequest.status === 'APPROVED' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-black uppercase tracking-wider">
                  {agenda.rescheduleRequest.status === 'PENDING'
                    ? 'Menunggu Approval Reschedule Admin'
                    : agenda.rescheduleRequest.status === 'APPROVED'
                    ? 'Reschedule Visit Disetujui'
                    : 'Reschedule Visit Ditolak'}
                </span>
                {(isAssignedPerson || currentUser?.isAdmin) && !currentUser?.isExecutiveViewer && (
                  <button
                    type="button"
                    onClick={() => setShowRescheduleModal(true)}
                    className="text-[9.5px] font-extrabold underline cursor-pointer shrink-0"
                  >
                    {agenda.rescheduleRequest.status === 'PENDING' ? 'Ubah' : 'Detail'}
                  </button>
                )}
              </div>
              <p className="text-[10.5px] font-bold mt-0.5 leading-tight">
                {agenda.rescheduleRequest.originalDate} → {agenda.rescheduleRequest.requestedDate}
                {agenda.rescheduleRequest.reason ? ` • ${agenda.rescheduleRequest.reason}` : ''}
              </p>
              {agenda.rescheduleRequest.adminNote && (
                <p className="text-[9.5px] font-semibold opacity-90 mt-0.5">
                  Admin ({agenda.rescheduleRequest.reviewedBy || 'Admin'}): {agenda.rescheduleRequest.adminNote}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. Middle Section:
          - JIKA VISIT: Tampilkan Peta Interaktif Pinpoint Toko (Dengan Fitur Mode Fullscreen)
          - JIKA BUKAN VISIT: Tidak menampilkan Maps (Tampilkan Detail Catatan & Tag Agenda) */}
      {isVisitAgenda ? (
        <div
          className={
            isMapFullScreen
              ? 'fixed inset-0 z-[9999] bg-white p-3 sm:p-4 flex flex-col overflow-hidden animate-fadeIn'
              : 'flex-1 min-h-[155px] bg-white rounded-3xl p-2.5 shadow-soft-card border border-slate-100 flex flex-col overflow-hidden'
          }
        >
          <div className="flex items-center justify-between px-1 mb-1.5 shrink-0 gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="text-[10px] sm:text-xs font-black text-slate-800 uppercase tracking-wider truncate">
                Pinpoint Toko: {primaryGeoPoint.name}
              </span>
              <span className="text-[9px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-100 shrink-0">
                {primaryGeoPoint.city}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsMapFullScreen((v) => !v)}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold flex items-center gap-1 transition active:scale-95 shrink-0 cursor-pointer ${
                isMapFullScreen
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200'
              }`}
              title={isMapFullScreen ? 'Keluar dari Mode Fullscreen' : 'Buka Peta Layar Penuh'}
            >
              {isMapFullScreen ? (
                <>
                  <Minimize2 className="w-3 h-3 text-teal-400" />
                  <span>Keluar Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3 text-teal-600" />
                  <span>Fullscreen</span>
                </>
              )}
            </button>
          </div>

          {/* Interactive Leaflet Container (Zero API Key) */}
          <div className="relative flex-1 w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/70">
            <div ref={mapContainerRef} className="w-full h-full z-10" />

            {/* Coordinate & Altitude Overlay Pill at Map Bottom */}
            <div className="absolute bottom-2 left-2 right-2 z-20 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200/90 shadow-sm flex items-center justify-between gap-2 text-[9px] font-bold text-slate-600 tabular-nums">
              <div className="flex items-center gap-2 truncate">
                <span>
                  Lat: <strong className="text-slate-900">{primaryGeoPoint.lat.toFixed(5)}°</strong>
                </span>
                <span>•</span>
                <span>
                  Lng: <strong className="text-slate-900">{primaryGeoPoint.lng.toFixed(5)}°</strong>
                </span>
              </div>
              <span className="text-teal-700 font-extrabold flex items-center gap-0.5 shrink-0">
                <Mountain className="w-3 h-3" />
                Alt: {primaryGeoPoint.altitude} mdpl
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-[120px] bg-white rounded-3xl p-4 shadow-soft-card border border-slate-100 flex flex-col justify-between overflow-hidden">
          <div className="space-y-2 overflow-y-auto no-scrollbar">
            <div className="flex items-center gap-1.5 text-slate-700">
              <FileText className="w-3.5 h-3.5 text-teal-600" />
              <span className="text-[10px] font-black uppercase tracking-wider">
                Rincian &amp; Catatan Kegiatan
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-medium whitespace-pre-line">
              {agenda.description ||
                `Kegiatan ${agenda.title} dijadwalkan pada ${agenda.date} pukul ${agenda.time} WIB bertempat di ${agenda.location}.`}
            </p>
          </div>

          {agenda.tags && agenda.tags.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap shrink-0">
              <Tag className="w-3 h-3 text-slate-400 shrink-0" />
              {agenda.tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/70"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Bottom Primary Action Bar:
          - Panel Presensi Actual IN & Actual OUT (Tanpa teks GPS di sisi user — berjalan senyap di balik sistem)
          - Tombol Buka Form Visit Report HANYA untuk Jadwal VISIT */}
      {isVisitAgenda ? (
        <div className="shrink-0 space-y-2">
          {/* Compact Automatic System Actual IN / OUT Bar (Read-Only, Auto-Recorded within 1-50m) */}
          <div className="bg-white rounded-2xl p-2.5 shadow-soft-card border border-slate-100">
            <div className="flex items-center justify-between px-0.5 mb-1.5">
              <span className="text-[10px] font-extrabold text-slate-700">
                {totalStoresToday > 1
                  ? `Presensi Otomatis Toko Ke-${storeOrderIndex} dari ${totalStoresToday}`
                  : 'Presensi Sistem Otomatis (Radius 1–50m Toko)'}
              </span>
              <span className="text-[9px] font-semibold text-teal-700">
                {agenda.silentAudit?.syncStatus === 'OFFLINE_QUEUED'
                  ? 'Tersimpan Lokal (Auto-Sync)'
                  : agenda.actualIn && agenda.actualOut
                  ? 'Selesai (IN & OUT Otomatis)'
                  : agenda.actualIn
                  ? 'Terekam Otomatis (1–50m)'
                  : liveDistanceMeters !== undefined && liveDistanceMeters > STRICT_STORE_RADIUS_METERS
                  ? `Di Luar Radius 1–50m (${liveDistanceMeters}m)`
                  : 'Deteksi Otomatis Sistem'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Read-Only System Auto Actual IN Status */}
              <div
                className={`py-2 px-2.5 rounded-xl border text-left flex items-center justify-between gap-1.5 ${
                  agenda.actualIn
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`text-[9px] font-bold uppercase block leading-none ${
                      agenda.actualIn ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    Actual IN {storeOrderIndex === 1 ? '(08:30)' : `(Toko ${storeOrderIndex})`}
                  </span>
                  <span className="text-[11px] font-black block mt-0.5 truncate">
                    {agenda.actualIn ? agenda.actualIn : 'Otomatis (1–50m)'}
                  </span>
                </div>
                {agenda.actualIn ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <LogIn className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>

              {/* Read-Only System Auto Actual OUT Status */}
              <div
                className={`py-2 px-2.5 rounded-xl border text-left flex items-center justify-between gap-1.5 ${
                  agenda.actualOut
                    ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`text-[9px] font-bold uppercase block leading-none ${
                      agenda.actualOut ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    Actual OUT {storeOrderIndex < totalStoresToday ? '(Pindah Toko)' : '(17:30)'}
                  </span>
                  <span className="text-[11px] font-black block mt-0.5 truncate">
                    {agenda.actualOut ? agenda.actualOut : 'Otomatis Sistem'}
                  </span>
                </div>
                {agenda.actualOut ? (
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <LogOut className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>
            </div>

            {/* Khusus Admin: Tampilkan Audit Sistem Senyap */}
            {currentUser?.isAdmin && agenda.silentAudit && (
              <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[9px] text-slate-500">
                <span>
                  Audit Admin:{' '}
                  {agenda.silentAudit.inDistanceToStoreMeters !== undefined
                    ? `Jarak ${agenda.silentAudit.inDistanceToStoreMeters}m dari toko`
                    : 'Terekam di Latar Belakang'}
                </span>
                <span className="font-bold text-teal-700">
                  {agenda.silentAudit.inTimingStatus === 'LATE'
                    ? `Telat +${agenda.silentAudit.lateMinutes || 0}m`
                    : agenda.silentAudit.inTimingStatus === 'CONTINUATION_VISIT'
                    ? `Toko Lanjutan${
                        agenda.silentAudit.transitMinutesFromPrevStore !== undefined
                          ? ` (Transit ${agenda.silentAudit.transitMinutesFromPrevStore}m)`
                          : ''
                      }`
                    : 'On Time'}
                </span>
              </div>
            )}
          </div>

          {/* Secondary Quick Actions Row: Kendala, Reschedule (Visit), & Rute */}
          <div
            className={`grid gap-1.5 w-full ${
              (isAssignedPerson || currentUser?.isAdmin) &&
              !currentUser?.isExecutiveViewer &&
              (!agenda.completed || Boolean(agenda.rescheduleRequest))
                ? 'grid-cols-3'
                : 'grid-cols-2'
            }`}
          >
            {/* Tombol Kendala */}
            <button
              type="button"
              onClick={() => setShowKendalaModal(true)}
              className={`py-2.5 px-2.5 rounded-2xl border transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 font-black text-[11px] shadow-xs cursor-pointer ${
                agenda.kendala
                  ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                  : 'bg-white hover:bg-amber-50/80 border-slate-200/90 text-amber-800 hover:border-amber-300'
              }`}
              title="Lapor Kendala Lapangan"
            >
              <AlertTriangle className={`w-3.5 h-3.5 ${agenda.kendala ? 'text-white' : 'text-amber-600'} stroke-[2.2] shrink-0`} />
              <span className="truncate">KENDALA</span>
            </button>

            {/* Tombol Req Reschedule Visit */}
            {(isAssignedPerson || currentUser?.isAdmin) &&
              !currentUser?.isExecutiveViewer &&
              (!agenda.completed || Boolean(agenda.rescheduleRequest)) && (
                <button
                  type="button"
                  onClick={() => setShowRescheduleModal(true)}
                  className={`py-2.5 px-2.5 rounded-2xl border transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 font-black text-[11px] shadow-xs cursor-pointer ${
                    agenda.rescheduleRequest?.status === 'PENDING'
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700'
                      : agenda.rescheduleRequest?.status === 'APPROVED'
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                      : agenda.rescheduleRequest?.status === 'REJECTED'
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                      : 'bg-white hover:bg-indigo-50/80 border-slate-200/90 text-indigo-700 hover:border-indigo-300'
                  }`}
                  title="Ajukan Reschedule Tanggal Visit (Butuh Approval Admin)"
                >
                  <CalendarClock className="w-3.5 h-3.5 stroke-[2.2] shrink-0" />
                  <span className="truncate">
                    {agenda.rescheduleRequest?.status === 'PENDING'
                      ? 'PENDING'
                      : 'RESCHEDULE'}
                  </span>
                </button>
              )}

            {/* Tombol Rute Google Maps */}
            <button
              type="button"
              onClick={handleOpenGoogleMapsRoute}
              title={`Buka Navigasi Rute Google Maps ke ${primaryGeoPoint?.name || agenda.storeName || agenda.location}`}
              className="py-2.5 px-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 hover:text-teal-700 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 font-black text-[11px] shadow-xs cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-teal-600 fill-teal-600/20 stroke-[2.4] shrink-0" />
              <span className="truncate">RUTE</span>
            </button>
          </div>

          {/* Primary CTA: Tombol Buka Form Visit Report */}
          <div className="w-full">
            {isVisitOpenable ? (
              <button
                type="button"
                onClick={handleOpenVisitFormWithAutoIn}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#00A389] to-[#00826D] text-white text-xs font-black shadow-pill-teal hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer truncate"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span className="truncate">BUKA FORM VISIT REPORT</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5] shrink-0" />
              </button>
            ) : !isAssignedPerson ? (
              <button
                type="button"
                disabled
                className="w-full py-3 px-3 rounded-2xl bg-slate-100 text-slate-400 text-xs font-black border border-slate-200 flex items-center justify-center gap-1.5 cursor-not-allowed select-none shadow-none truncate"
                title={`Form visit khusus untuk ${agenda.pic}. Akun Anda (${currentUser?.name || 'User'}) tidak dijadwalkan.`}
              >
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">KHUSUS UNTUK {agenda.pic?.toUpperCase() || 'PERSONEL TERJADWAL'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full py-3 px-3 rounded-2xl bg-slate-100 text-slate-400 text-xs font-black border border-slate-200 flex items-center justify-center gap-1.5 cursor-not-allowed select-none shadow-none truncate"
                title={`Form Visit terkunci. Kunjungan ke depan baru dapat dibuka saat tanggal ${agenda.date} tiba.`}
              >
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">FORM VISIT TERKUNCI (HARI H)</span>
              </button>
            )}
          </div>

          {!isAssignedPerson ? (
            <p className="text-[10px] text-center font-semibold text-amber-700 bg-amber-50 py-1.5 px-3 rounded-xl border border-amber-200/80">
              🔒 Form visit ini hanya dapat dibuka & diisi oleh personel yang dijadwalkan ({agenda.pic}).
            </p>
          ) : !isVisitOpenable ? (
            <p className="text-[10px] text-center font-semibold text-slate-400">
              Jadwal visit ke depan terkunci hingga tanggal kunjungan ({agenda.date}). Jadwal hari ini atau yang sudah lewat dapat dibuka.
            </p>
          ) : null}
        </div>
      ) : isNsoAgenda ? (
        <div className="shrink-0 space-y-2 pt-1">
          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setShowKendalaModal(true)}
              className={`py-3 px-3 sm:px-3.5 rounded-2xl border transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 font-black text-xs shadow-xs cursor-pointer shrink-0 ${
                agenda.kendala
                  ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                  : 'bg-white hover:bg-amber-50/80 border-slate-200/90 text-amber-800 hover:border-amber-300'
              }`}
              title="Lapor Kendala Agenda NSO"
            >
              <AlertTriangle className={`w-4 h-4 ${agenda.kendala ? 'text-white' : 'text-amber-600'} stroke-[2.2]`} />
              <span>KENDALA</span>
            </button>

            <div className="flex-1 min-w-0">
              {isAssignedPerson || currentUser?.isAdmin ? (
                <button
                  type="button"
                  onClick={() => onOpenNsoForm && onOpenNsoForm()}
                  className="w-full py-3 px-3.5 sm:px-4 rounded-2xl bg-gradient-to-r from-[#FF7E98] to-[#FF5376] text-white text-xs font-black shadow-sm hover:brightness-105 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer truncate"
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">BUKA FORM NSO REPORT</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5] shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-3 px-3 rounded-2xl bg-slate-100 text-slate-400 text-xs font-black border border-slate-200 flex items-center justify-center gap-1.5 cursor-not-allowed select-none shadow-none truncate"
                  title={`Form NSO khusus untuk ${agenda.pic}.`}
                >
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">KHUSUS UNTUK {agenda.pic?.toUpperCase() || 'PERSONEL TERJADWAL'}</span>
                </button>
              )}
            </div>
          </div>
          {!isAssignedPerson && !currentUser?.isAdmin && (
            <p className="text-[10px] text-center font-semibold text-amber-700 bg-amber-50 py-1.5 px-3 rounded-xl border border-amber-200/80">
              🔒 Form NSO ini hanya dapat dibuka oleh personel yang dijadwalkan ({agenda.pic}).
            </p>
          )}
        </div>
      ) : (
        <div className="shrink-0 pt-1">
          <button
            type="button"
            onClick={() => setShowKendalaModal(true)}
            className={`w-full py-3 px-4 rounded-2xl border transition-all active:scale-[0.98] flex items-center justify-center gap-2 font-black text-xs shadow-xs cursor-pointer ${
              agenda.kendala
                ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600'
                : 'bg-white hover:bg-amber-50/80 border-slate-200/90 text-amber-800 hover:border-amber-300'
            }`}
          >
            <AlertTriangle className={`w-4 h-4 ${agenda.kendala ? 'text-white' : 'text-amber-600'}`} />
            <span>{agenda.kendala ? 'LIHAT / UBAH KENDALA AGENDA' : 'LAPOR KENDALA AGENDA'}</span>
          </button>
        </div>
      )}

      {/* Modal Lapor Kendala Agenda */}
      <KendalaAgendaModal
        isOpen={showKendalaModal}
        agenda={agenda}
        currentUser={currentUser}
        onClose={() => setShowKendalaModal(false)}
        onSaveKendala={(updated) => {
          if (onUpdateAgenda) {
            onUpdateAgenda(updated);
          }
        }}
      />

      {/* Modal Req Reschedule Visit */}
      <RescheduleVisitModal
        isOpen={showRescheduleModal}
        agenda={agenda}
        currentUser={currentUser}
        onClose={() => setShowRescheduleModal(false)}
        onSubmitReschedule={(updated) => {
          if (onUpdateAgenda) {
            onUpdateAgenda(updated);
          }
        }}
      />
    </div>
  );
};
