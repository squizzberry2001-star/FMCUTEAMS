import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  Calendar,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { AgendaRescheduleRequest, ScheduleAgenda, User as UserType } from '../../types';

export interface RescheduleVisitModalProps {
  isOpen: boolean;
  agenda: ScheduleAgenda;
  currentUser?: UserType | null;
  onClose: () => void;
  onSubmitReschedule: (updatedAgenda: ScheduleAgenda) => void;
}

const RESCHEDULE_REASONS = [
  { id: 'BENTROK', label: 'Bentrok Agenda / NSO', text: 'Bentrok dengan jadwal agenda operasional / NSO lain pada tanggal tersebut.' },
  { id: 'TOKO_TUTUP', label: 'Toko Renovasi / Tutup', text: 'Toko sedang tutup / renovasi sehingga kunjungan perlu dijadwalkan ulang.' },
  { id: 'IZIN_SAKIT', label: 'Izin / Sakit', text: 'Personil sedang izin / sakit sehingga kunjungan diajukan pindah tanggal.' },
  { id: 'CUACA_AKSES', label: 'Kendala Cuaca / Akses', text: 'Terkendala cuaca ekstrem / akses menuju lokasi toko.' },
  { id: 'ARAHAN_AM_RM', label: 'Arahan AM / RM', text: 'Penyesuaian jadwal kunjungan sesuai arahan Area Manager / Regional Manager.' },
  { id: 'LAINNYA', label: 'Alasan Lainnya', text: '' },
];

function formatDateShortId(ymd?: string): string {
  if (!ymd) return '-';
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const m = Number(parts[1]) - 1;
  return `${parts[2]} ${months[m] || parts[1]} ${parts[0]}`;
}

export const RescheduleVisitModal: React.FC<RescheduleVisitModalProps> = ({
  isOpen,
  agenda,
  currentUser,
  onClose,
  onSubmitReschedule,
}) => {
  const existingReq = agenda.rescheduleRequest;
  const [requestedDate, setRequestedDate] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [selectedChip, setSelectedChip] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (existingReq && existingReq.status === 'PENDING') {
      setRequestedDate(existingReq.requestedDate || '');
      setReason(existingReq.reason || '');
      setSelectedChip('');
    } else {
      // Default to +1 day from scheduled date
      let nextDate = '';
      if (agenda.date && /^\d{4}-\d{2}-\d{2}$/.test(agenda.date)) {
        const d = new Date(`${agenda.date}T00:00:00`);
        if (!Number.isNaN(d.getTime())) {
          d.setDate(d.getDate() + 1);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          nextDate = `${yyyy}-${mm}-${dd}`;
        }
      }
      setRequestedDate(nextDate);
      setReason('');
      setSelectedChip('');
    }
  }, [isOpen, agenda.id, agenda.date, existingReq]);

  if (!isOpen) return null;

  const handlePickReasonChip = (id: string, defaultText: string) => {
    setSelectedChip(id);
    if (defaultText) {
      setReason(defaultText);
    }
    setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!requestedDate) {
      setErrorMsg('Pilih tanggal baru yang diajukan.');
      return;
    }
    if (requestedDate === agenda.date) {
      setErrorMsg('Tanggal baru harus berbeda dari tanggal jadwal saat ini.');
      return;
    }
    if (!reason.trim() || reason.trim().length < 5) {
      setErrorMsg('Tuliskan alasan pengajuan reschedule (minimal 5 karakter).');
      return;
    }

    const reqPayload: AgendaRescheduleRequest = {
      status: 'PENDING',
      originalDate: agenda.date,
      requestedDate,
      requestedTime: agenda.time || '08:30',
      reason: reason.trim(),
      requestedBy: currentUser?.name || agenda.pic || 'Staff',
      requestedAt: new Date().toISOString(),
    };

    const updated: ScheduleAgenda = {
      ...agenda,
      rescheduleRequest: reqPayload,
    };

    onSubmitReschedule(updated);
    onClose();
  };

  const handleCancelPending = () => {
    const updated: ScheduleAgenda = {
      ...agenda,
      rescheduleRequest: undefined,
    };
    onSubmitReschedule(updated);
    onClose();
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-xs fmcu-sheet-backdrop select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-slate-100 flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden fmcu-sheet-panel"
      >
        {/* Subtle Mobile Bottom-Sheet Drag Handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-1 bg-indigo-600 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-white/40" />
        </div>
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center backdrop-blur-md shrink-0 border border-white/20">
              <CalendarClock className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/25 px-2 py-0.5 rounded-full leading-none">
                  Req Reschedule Visit
                </span>
                <span className="text-[10px] text-indigo-100 font-semibold">
                  Butuh Approval Admin
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-black truncate mt-0.5">
                {agenda.storeName || agenda.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition cursor-pointer shrink-0 active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form id="reschedule-visit-form" onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Current Schedule Info */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase text-slate-500">
                Jadwal Visit Saat Ini
              </span>
              {agenda.storeCode && (
                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                  #{agenda.storeCode}
                </span>
              )}
            </div>
            <p className="text-xs font-extrabold text-slate-900 truncate">
              {agenda.storeName || agenda.title}
            </p>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{formatDateShortId(agenda.date)}</span>
              <span>•</span>
              <span>PIC: {agenda.pic}</span>
            </div>
          </div>

          {/* Existing Reschedule Status Callout */}
          {existingReq && (
            <div
              className={`p-3 rounded-2xl border space-y-1 ${
                existingReq.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : existingReq.status === 'APPROVED'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              <div className="flex items-center gap-1.5 font-black text-[11px]">
                {existingReq.status === 'PENDING' ? (
                  <>
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Menunggu Approval Admin</span>
                  </>
                ) : existingReq.status === 'APPROVED' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Reschedule Disetujui Admin</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Pengajuan Sebelumnya Ditolak</span>
                  </>
                )}
              </div>
              <div className="text-[11px] flex items-center gap-1.5 font-bold">
                <span>{formatDateShortId(existingReq.originalDate)}</span>
                <ArrowRight className="w-3 h-3" />
                <span>{formatDateShortId(existingReq.requestedDate)}</span>
              </div>
              <p className="text-[11px] opacity-90">{existingReq.reason}</p>
              {existingReq.adminNote && (
                <p className="text-[11px] font-semibold pt-1 border-t border-black/10">
                  Catatan Admin ({existingReq.reviewedBy || 'Admin'}): {existingReq.adminNote}
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px] flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Requested New Date */}
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 mb-1.5 tracking-wider">
              Tanggal Visit Baru yang Diajukan
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-500 text-center">
                {formatDateShortId(agenda.date)}
              </div>
              <ArrowRight className="w-4 h-4 text-indigo-500 shrink-0" />
              <input
                type="date"
                value={requestedDate}
                onChange={(e) => {
                  setRequestedDate(e.target.value);
                  setErrorMsg('');
                }}
                required
                className="flex-1 px-3 py-2.5 rounded-xl bg-white border border-indigo-300 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Quick Reason Chips */}
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 mb-1.5 tracking-wider">
              Pilih Alasan Cepat
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RESCHEDULE_REASONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePickReasonChip(r.id, r.text)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                    selectedChip === r.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reason Textarea */}
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 mb-1.5 tracking-wider">
              Alasan Reschedule
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Jelaskan alasan pengajuan perubahan tanggal visit..."
              required
              className="w-full p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition resize-none"
            />
          </div>

          {existingReq?.status === 'PENDING' && (
            <button
              type="button"
              onClick={handleCancelPending}
              className="w-full py-2 text-rose-600 hover:text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Batalkan Pengajuan Reschedule</span>
            </button>
          )}
        </form>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 font-black text-xs border border-slate-200 transition active:scale-95 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            form="reschedule-visit-form"
            className="flex-[2] py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-105 text-white font-black text-xs shadow-md transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {existingReq?.status === 'PENDING'
                ? 'Perbarui Pengajuan Reschedule'
                : 'Ajukan Reschedule ke Admin'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
