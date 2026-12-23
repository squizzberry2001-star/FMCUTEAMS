import React, { useState } from 'react';
import {
  CalendarClock,
  Check,
  X,
  ArrowRight,
  User as UserIcon,
  Store,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { ScheduleAgenda } from '../../types';
import { formatDisplayDateShort } from './adminTypes';

interface AdminRescheduleApprovalModalProps {
  isOpen: boolean;
  pendingAgendas: ScheduleAgenda[];
  adminName: string;
  onClose: () => void;
  onApprove: (agenda: ScheduleAgenda, adminNote: string) => void;
  onReject: (agenda: ScheduleAgenda, adminNote: string) => void;
}

export const AdminRescheduleApprovalModal: React.FC<AdminRescheduleApprovalModalProps> = ({
  isOpen,
  pendingAgendas,
  adminName,
  onClose,
  onApprove,
  onReject,
}) => {
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-blue-600 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Approval Reschedule Visit ({pendingAgendas.length})
              </h2>
              <p className="text-[11px] text-indigo-100 truncate">
                Persetujuan perubahan tanggal kunjungan oleh {adminName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70">
          {pendingAgendas.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-100">
                <Check className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                Tidak ada pengajuan reschedule yang menunggu approval.
              </p>
              <p className="text-xs text-slate-500">
                Semua permintaan pindah jadwal visit dari user sudah diproses.
              </p>
            </div>
          ) : (
            pendingAgendas.map((ag) => {
              const req = ag.rescheduleRequest!;
              const note = notesById[ag.id] || '';
              return (
                <div
                  key={ag.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3"
                >
                  {/* Top Info */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
                          <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{ag.storeName || ag.title}</span>
                        </span>
                        {ag.storeCode && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
                            #{ag.storeCode}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <UserIcon className="w-3 h-3 text-slate-400" />
                          <span>{req.requestedBy || ag.pic}</span>
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>
                            Diajukan{' '}
                            {req.requestedAt
                              ? new Date(req.requestedAt).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '-'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Date shift pill */}
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900 shrink-0 self-start">
                      <span className="line-through text-slate-500 font-semibold">
                        {formatDisplayDateShort(req.originalDate || ag.date)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="text-indigo-700 font-black">
                        {formatDisplayDateShort(req.requestedDate)}
                      </span>
                    </div>
                  </div>

                  {/* Reason */}
                  <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950">
                    <span className="text-[10px] font-black uppercase text-amber-800 block mb-0.5">
                      Alasan Pengajuan:
                    </span>
                    <p className="font-medium leading-relaxed">{req.reason}</p>
                  </div>

                  {/* Admin Note + Approve / Reject */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <div className="relative flex-1">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={note}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [ag.id]: e.target.value }))
                        }
                        placeholder="Catatan admin (opsional, mis. alasan tolak/acc)..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReject(ag, note.trim())}
                        className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onApprove(ag, note.trim())}
                        className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Setujui</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
