import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Calendar,
  Clock,
  Store,
  User as UserIcon,
  Search,
  Plus,
  Check,
  MapPin,
  FileText,
  Layers,
} from 'lucide-react';
import { ScheduleAgenda, ScheduleCategory, User } from '../../types';
import { MasterStore } from '../../data/masterStoresData';
import { formatLocalYmd } from './adminTypes';

interface AdminScheduleDrawerProps {
  isOpen: boolean;
  editingAgenda: ScheduleAgenda | null;
  defaultDate?: string;
  users: User[];
  masterStores: MasterStore[];
  onClose: () => void;
  onSaveSingle: (agenda: ScheduleAgenda, isEdit: boolean) => void;
  onSaveBatch: (agendas: ScheduleAgenda[]) => void;
}

const CATEGORIES: { value: ScheduleCategory; label: string; dot: string }[] = [
  { value: 'VISIT', label: 'Visit Toko', dot: 'bg-emerald-500' },
  { value: 'NSO', label: 'NSO', dot: 'bg-amber-500' },
  { value: 'MEETING', label: 'Meeting', dot: 'bg-blue-500' },
  { value: 'TRAINING', label: 'Training', dot: 'bg-cyan-500' },
  { value: 'AUDIT', label: 'Audit', dot: 'bg-violet-500' },
  { value: 'OPERATION', label: 'Operasional', dot: 'bg-teal-500' },
  { value: 'WORK_PLAN', label: 'Work Plan', dot: 'bg-indigo-500' },
  { value: 'CUTI', label: 'Cuti', dot: 'bg-rose-500' },
  { value: 'IZIN_SAKIT', label: 'Izin / Sakit', dot: 'bg-orange-500' },
  { value: 'OFF', label: 'Off / Libur', dot: 'bg-slate-400' },
];

export const AdminScheduleDrawer: React.FC<AdminScheduleDrawerProps> = ({
  isOpen,
  editingAgenda,
  defaultDate,
  users,
  masterStores,
  onClose,
  onSaveSingle,
  onSaveBatch,
}) => {
  const isEdit = Boolean(editingAgenda);

  const staffUsers = useMemo(
    () =>
      users
        .filter((u) => !u.isAdmin && !u.isExecutiveViewer)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users]
  );

  const [category, setCategory] = useState<ScheduleCategory>('VISIT');
  const [title, setTitle] = useState('');
  const [pic, setPic] = useState('');
  const [date, setDate] = useState(defaultDate || formatLocalYmd());
  const [multiDateMode, setMultiDateMode] = useState(false);
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [datePickerInput, setDatePickerInput] = useState('');
  const [time, setTime] = useState('08:30');
  const [endTime, setEndTime] = useState('17:00');
  const [storeQuery, setStoreQuery] = useState('');
  const [showStoreDropdown, setShowStoreDropdown] = useState(false);
  const [selectedStores, setSelectedStores] = useState<MasterStore[]>([]);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const storeDropdownRef = useRef<HTMLDivElement>(null);

  const [storeClearedOnEdit, setStoreClearedOnEdit] = useState(false);

  // Initialize form ONLY when drawer opens or target agenda ID changes — NEVER wipe form on background sync!
  const editingAgendaId = editingAgenda?.id || null;
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setMultiDateMode(false);
    setExtraDates([]);
    setDatePickerInput('');
    setShowStoreDropdown(false);
    setStoreClearedOnEdit(false);

    if (editingAgenda) {
      setCategory(editingAgenda.category || 'VISIT');
      setTitle(editingAgenda.title || '');
      setPic(editingAgenda.pic || staffUsers[0]?.name || '');
      setDate(editingAgenda.date || formatLocalYmd());
      setTime(editingAgenda.time || '08:30');
      setEndTime(editingAgenda.endTime || '17:00');
      setLocation(editingAgenda.location || '');
      setDescription(editingAgenda.description || '');

      const matched = editingAgenda.storeCode
        ? masterStores.find(
            (s) => s.code.toUpperCase() === String(editingAgenda.storeCode).toUpperCase()
          ) || null
        : null;
      setSelectedStores(matched ? [matched] : []);
      setStoreQuery(matched ? `${matched.code} — ${matched.name}` : editingAgenda.storeName || '');
    } else {
      setCategory('VISIT');
      setTitle('');
      setPic(staffUsers[0]?.name || users[0]?.name || '');
      setDate(defaultDate || formatLocalYmd());
      setTime('08:30');
      setEndTime('17:00');
      setSelectedStores([]);
      setStoreQuery('');
      setLocation('');
      setDescription('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingAgendaId, defaultDate]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (storeDropdownRef.current && !storeDropdownRef.current.contains(e.target as Node)) {
        setShowStoreDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    if (!q) return masterStores.slice(0, 25);
    return masterStores
      .filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          (s.city || '').toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [masterStores, storeQuery]);

  const selectedStoreCodesSet = useMemo(
    () => new Set(selectedStores.map((s) => s.code.toUpperCase())),
    [selectedStores]
  );

  const buildDefaultStoreTitle = (st: MasterStore, cat: ScheduleCategory) => {
    if (cat === 'NSO') return `NSO ${st.name}`;
    if (cat === 'AUDIT') return `Audit ${st.name}`;
    if (cat === 'TRAINING') return `Training ${st.name}`;
    if (cat === 'OPERATION') return `Operasional ${st.name}`;
    return `Visit Toko ${st.name}`;
  };

  const isAutoGeneratedStoreTitle = (rawTitle: string): boolean => {
    const t = rawTitle.trim();
    if (!t) return true;
    return /^(?:visit\s+toko|visit\s+store|audit\s*&\s*store\s*visit|refreshment\s+qsc|refershment\s+qsc|nso|audit|training|operasional)\b/i.test(
      t
    );
  };

  const replaceStoreInTitle = (rawTitle: string, st: MasterStore, cat: ScheduleCategory): string => {
    const t = rawTitle.trim();
    if (/^visit\s+store\b/i.test(t)) return `Visit Store - ${st.name}`;
    if (/^(?:refreshment|refershment)\s+qsc\b/i.test(t)) return `Refreshment QSC - ${st.name}`;
    if (/^audit\s*&\s*store\s*visit\b/i.test(t)) return `Audit & Store Visit - Cabang ${st.name}`;
    return buildDefaultStoreTitle(st, cat);
  };

  const handleToggleSelectStore = (st: MasterStore) => {
    if (isEdit) {
      // Edit mode: single store replacement — always keep title in sync when title follows standard visit/store pattern!
      setStoreClearedOnEdit(false);
      setSelectedStores([st]);
      setStoreQuery(`${st.code} — ${st.name}`);
      setLocation(`${st.name} (${st.city || st.address || st.code})`);
      setShowStoreDropdown(false);

      if (isAutoGeneratedStoreTitle(title)) {
        setTitle(replaceStoreInTitle(title, st, category));
      }
      return;
    }

    // Create mode: multi-store selection
    const codeUpper = st.code.toUpperCase();
    const exists = selectedStoreCodesSet.has(codeUpper);
    const nextStores = exists
      ? selectedStores.filter((s) => s.code.toUpperCase() !== codeUpper)
      : [...selectedStores, st];

    setSelectedStores(nextStores);
    setStoreQuery('');

    if (nextStores.length === 1) {
      const only = nextStores[0];
      setLocation(`${only.name} (${only.city || only.address || only.code})`);
      if (isAutoGeneratedStoreTitle(title)) {
        setTitle(replaceStoreInTitle(title, only, category));
      }
    } else if (nextStores.length > 1) {
      setLocation(nextStores.map((s) => s.name).join(', '));
    } else {
      setLocation('');
    }
  };

  const handleRemoveStoreChip = (code: string) => {
    const nextStores = selectedStores.filter((s) => s.code.toUpperCase() !== code.toUpperCase());
    setSelectedStores(nextStores);
    if (nextStores.length === 1) {
      const only = nextStores[0];
      setLocation(`${only.name} (${only.city || only.address || only.code})`);
    } else if (nextStores.length > 1) {
      setLocation(nextStores.map((s) => s.name).join(', '));
    } else {
      setLocation('');
    }
  };

  const handleClearStores = () => {
    setStoreClearedOnEdit(true);
    setSelectedStores([]);
    setStoreQuery('');
    setLocation('');
  };

  const handleAddExtraDate = () => {
    if (!datePickerInput) return;
    if (datePickerInput === date || extraDates.includes(datePickerInput)) {
      setDatePickerInput('');
      return;
    }
    setExtraDates((prev) => [...prev, datePickerInput].sort());
    setDatePickerInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!pic.trim()) {
      setErrorMsg('Pilih Personil (PIC) terlebih dahulu.');
      return;
    }
    if (!date) {
      setErrorMsg('Tanggal pelaksanaan wajib diisi.');
      return;
    }

    const isLeaveOrOff = category === 'OFF' || category === 'CUTI' || category === 'IZIN_SAKIT';
    const storesForCreate: (MasterStore | null)[] =
      !isEdit && isStoreRelevant && selectedStores.length > 0
        ? selectedStores
        : [selectedStores[0] || null];

    const isMultiStoreBatch = !isEdit && isStoreRelevant && selectedStores.length > 1;

    const buildAgenda = (
      targetDate: string,
      storeItem: MasterStore | null,
      suffix = ''
    ): ScheduleAgenda => {
      const resolvedTitle = isMultiStoreBatch && storeItem
        ? buildDefaultStoreTitle(storeItem, category)
        : title.trim() ||
          (category === 'OFF'
            ? 'Off / Libur'
            : category === 'CUTI'
            ? 'Cuti'
            : category === 'IZIN_SAKIT'
            ? 'Izin / Sakit'
            : storeItem
            ? buildDefaultStoreTitle(storeItem, category)
            : `${CATEGORIES.find((c) => c.value === category)?.label || category}`);

      const resolvedLocation = isMultiStoreBatch && storeItem
        ? `${storeItem.name} (${storeItem.city || storeItem.code})`
        : location.trim() ||
          (storeItem
            ? `${storeItem.name} (${storeItem.city || storeItem.code})`
            : isLeaveOrOff
            ? category === 'IZIN_SAKIT'
              ? 'Izin / Sakit'
              : '-'
            : 'Head Office / Area');

      // Prevent inheriting old store's email/metadata when user switched to a different store or explicitly cleared store!
      const isSwitchedStore = Boolean(
        storeItem &&
          editingAgenda?.storeCode &&
          storeItem.code.toUpperCase() !== String(editingAgenda.storeCode).toUpperCase()
      );
      const keepOldStoreFallback = !isLeaveOrOff && !storeClearedOnEdit && !isSwitchedStore;

      return {
        ...(editingAgenda || {}),
        id:
          editingAgenda?.id ||
          `ag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${suffix}`,
        title: resolvedTitle,
        date: targetDate,
        time: time || '08:30',
        endDate: targetDate,
        endTime: endTime || '17:00',
        category,
        location: resolvedLocation,
        pic: pic.trim(),
        description: description.trim() || undefined,
        storeCode: isLeaveOrOff || storeClearedOnEdit ? undefined : storeItem?.code ?? (keepOldStoreFallback ? editingAgenda?.storeCode : undefined),
        storeName: isLeaveOrOff || storeClearedOnEdit ? undefined : storeItem?.name ?? (keepOldStoreFallback ? editingAgenda?.storeName : undefined),
        storeType: isLeaveOrOff || storeClearedOnEdit ? undefined : storeItem?.type ?? (keepOldStoreFallback ? editingAgenda?.storeType : undefined),
        storeHead: isLeaveOrOff || storeClearedOnEdit ? undefined : storeItem?.storeHead ?? (keepOldStoreFallback ? editingAgenda?.storeHead : undefined),
        areaManager: isLeaveOrOff || storeClearedOnEdit ? undefined : storeItem?.areaManager ?? (keepOldStoreFallback ? editingAgenda?.areaManager : undefined),
        regionalManager: isLeaveOrOff || storeClearedOnEdit
          ? undefined
          : storeItem?.regionalManager ?? (keepOldStoreFallback ? editingAgenda?.regionalManager : undefined),
        storeEmail: isLeaveOrOff || storeClearedOnEdit
          ? undefined
          : storeItem
          ? storeItem.email || undefined
          : keepOldStoreFallback
          ? editingAgenda?.storeEmail
          : undefined,
        tags: [category],
        createdBy: editingAgenda?.createdBy || 'Admin FMCU',
      };
    };

    const allDates =
      !isEdit && multiDateMode && extraDates.length > 0
        ? Array.from(new Set([date, ...extraDates]))
        : [date];

    if (isEdit || (allDates.length === 1 && storesForCreate.length === 1)) {
      onSaveSingle(buildAgenda(date, storesForCreate[0]), isEdit);
    } else {
      const batch: ScheduleAgenda[] = [];
      let seq = 0;
      for (const targetDate of allDates) {
        for (const st of storesForCreate) {
          batch.push(buildAgenda(targetDate, st, `_${seq++}`));
        }
      }
      onSaveBatch(batch);
    }
  };

  if (!isOpen) return null;

  const isStoreRelevant =
    category === 'VISIT' ||
    category === 'NSO' ||
    category === 'AUDIT' ||
    category === 'OPERATION' ||
    category === 'TRAINING';

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="relative z-10 w-full sm:max-w-[460px] bg-white h-[92vh] sm:h-full rounded-t-2xl sm:rounded-none sm:border-l border-slate-200 flex flex-col shadow-2xl admin-sheet-up sm:admin-drawer-right overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {isEdit ? 'Edit Jadwal Agenda' : 'Buat Jadwal Baru'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isEdit
                ? 'Perubahan otomatis tersinkronisasi ke Cloud & aplikasi user.'
                : 'Buat 1 jadwal cepat atau jadwal berulang beberapa tanggal sekaligus.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center transition cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form id="admin-schedule-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto admin-sheet-scroll px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Category Picker */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Kategori Kegiatan
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => {
                const active = category === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategory(c.value)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : c.dot}`} />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PIC Selector */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Personil (PIC)
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                required
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-slate-900 transition"
              >
                <option value="">-- Pilih Personil --</option>
                {staffUsers.map((u) => (
                  <option key={u.email || u.name} value={u.name}>
                    {u.name} {u.role ? `(${u.role})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Store Autocomplete (Multi-select in Create mode, Single-select in Edit mode) */}
          {isStoreRelevant && (
            <div ref={storeDropdownRef} className="relative">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {isEdit ? 'Pilih Toko (Master Store)' : 'Pilih Toko (Bisa Lebih dari 1 Toko)'}
                </label>
                {selectedStores.length > 0 && (
                  <div className="flex items-center gap-2">
                    {!isEdit && (
                      <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                        {selectedStores.length} toko dipilih
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearStores}
                      className="text-[11px] text-slate-400 hover:text-rose-600 font-medium cursor-pointer"
                    >
                      Hapus {selectedStores.length > 1 ? 'semua' : 'pilihan'}
                    </button>
                  </div>
                )}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={storeQuery}
                  onFocus={() => setShowStoreDropdown(true)}
                  onChange={(e) => {
                    setStoreQuery(e.target.value);
                    setShowStoreDropdown(true);
                  }}
                  placeholder={
                    !isEdit && selectedStores.length > 0
                      ? 'Cari & klik lagi untuk tambah toko lain...'
                      : 'Ketik kode (0001) atau nama toko...'
                  }
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition"
                />
              </div>

              {/* Selected Store Chips */}
              {selectedStores.length === 1 && (
                <div className="mt-1.5 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                  <div className="truncate">
                    <span className="font-semibold text-slate-800">#{selectedStores[0].code}</span>
                    {' • '}
                    <span className="font-semibold text-slate-800">{selectedStores[0].name}</span>
                    {' • '}
                    <span>{selectedStores[0].type}</span>
                    {selectedStores[0].city ? ` • ${selectedStores[0].city}` : ''}
                    {selectedStores[0].areaManager ? ` • AM: ${selectedStores[0].areaManager}` : ''}
                  </div>
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                </div>
              )}

              {selectedStores.length > 1 && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedStores.map((st) => (
                      <span
                        key={st.code}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-semibold text-slate-800 shadow-2xs"
                      >
                        <span className="font-mono text-emerald-700 font-bold">#{st.code}</span>
                        <span className="max-w-[150px] truncate">{st.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveStoreChip(st.code)}
                          className="w-4 h-4 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                          title={`Hapus ${st.name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <p className="text-[10.5px] text-emerald-800 font-medium">
                    Otomatis membuat <strong>{selectedStores.length} jadwal terpisah</strong> (1 agenda per toko) pada tanggal terpilih.
                  </p>
                </div>
              )}

              {showStoreDropdown && (
                <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto admin-sheet-scroll bg-white border border-slate-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100">
                  {filteredStores.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">
                      Toko tidak ditemukan di Master Store.
                    </div>
                  ) : (
                    filteredStores.map((st) => {
                      const isPicked = selectedStoreCodesSet.has(st.code.toUpperCase());
                      return (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => handleToggleSelectStore(st)}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer ${
                            isPicked ? 'bg-emerald-50/80 hover:bg-emerald-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 truncate">
                              <span className="font-mono text-emerald-700 mr-1.5">#{st.code}</span>
                              {st.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {st.type} • {st.city || '-'} {st.storeHead ? `• SH: ${st.storeHead}` : ''}
                            </div>
                          </div>
                          {isPicked ? (
                            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          ) : (
                            <Store className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Judul Agenda
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'VISIT'
                  ? 'Contoh: Visit Toko Bulungan'
                  : category === 'NSO'
                  ? 'Contoh: NSO Toko Kemang Baru'
                  : 'Tulis nama kegiatan...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition"
            />
          </div>

          {/* Date & Multi-Date Flexibility */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tanggal & Waktu
              </label>
              {!isEdit && (
                <button
                  type="button"
                  onClick={() => setMultiDateMode((v) => !v)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border transition cursor-pointer ${
                    multiDateMode
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{multiDateMode ? 'Mode Banyak Tanggal Aktif' : '+ Banyak Tanggal'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="relative col-span-3 sm:col-span-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full pl-8 pr-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full pl-8 pr-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full pl-8 pr-2 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {!isEdit && multiDateMode && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] text-slate-600 font-medium">
                  Tambahkan tanggal lain untuk menduplikasi jadwal ini otomatis:
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="date"
                      value={datePickerInput}
                      onChange={(e) => setDatePickerInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddExtraDate}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
                {extraDates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {extraDates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-mono text-slate-700"
                      >
                        {d}
                        <button
                          type="button"
                          onClick={() => setExtraDates((prev) => prev.filter((x) => x !== d))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Location */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Lokasi / Keterangan Tempat
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Nama toko, kota, atau Head Office..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Catatan / Instruksi (Opsional)
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fokus pengecekan, instruksi khusus untuk tim..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 transition resize-none"
              />
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            form="admin-schedule-form"
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {(() => {
                if (isEdit) return 'Simpan Perubahan';
                const dateCount = multiDateMode && extraDates.length > 0 ? extraDates.length + 1 : 1;
                const storeCount = isStoreRelevant && selectedStores.length > 0 ? selectedStores.length : 1;
                const total = dateCount * storeCount;
                if (total <= 1) return 'Simpan Jadwal';
                if (storeCount > 1 && dateCount > 1) {
                  return `Simpan ${total} Jadwal (${storeCount} Toko × ${dateCount} Tgl)`;
                }
                if (storeCount > 1) {
                  return `Simpan ${total} Jadwal (${storeCount} Toko)`;
                }
                return `Simpan ${total} Jadwal`;
              })()}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
