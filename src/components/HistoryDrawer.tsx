import { Clock, Trash2, X } from 'lucide-react';
import type { IncidentRecord } from '../types/soc';

interface HistoryDrawerProps {
  open: boolean;
  records: IncidentRecord[];
  activeRecordId?: string;
  onClose: () => void;
  onSelect: (record: IncidentRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  open,
  records,
  activeRecordId,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Insiden"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0F1623] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Riwayat Analisis ({records.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {records.length > 0 ? (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs text-slate-400 transition-colors hover:text-red-400 cursor-pointer"
              >
                Hapus Semua
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              aria-label="Tutup riwayat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
          {records.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Belum ada riwayat analisis tersimpan di browser ini.
            </div>
          ) : (
            records.map((rec) => {
              const isActive = rec.id === activeRecordId;
              const postureText =
                rec.posture === 'terkendali'
                  ? 'Terkendali'
                  : rec.posture === 'waspada'
                    ? 'Waspada'
                    : 'Normal';
              const postureCls =
                rec.posture === 'terkendali'
                  ? 'text-emerald-400'
                  : rec.posture === 'waspada'
                    ? 'text-amber-400'
                    : 'text-sky-400';

              return (
                <div
                  key={rec.id}
                  className={`flex items-start justify-between gap-3 px-5 py-3.5 transition-colors ${
                    isActive ? 'bg-[#152033]' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(rec);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {rec.detector?.incidentTitle || rec.scenarioLabel}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                      <span className={`font-medium ${postureCls}`}>{postureText}</span>
                      {rec.detector?.severity ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rec.detector.severity}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(rec.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(rec.id)}
                    className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-red-400 cursor-pointer shrink-0"
                    aria-label="Hapus riwayat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
