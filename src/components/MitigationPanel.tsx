import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Copy,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import type { ExecutionLogEntry, RemediationCommand, RemediationOutput } from '../types/soc';

interface MitigationPanelProps {
  remediation?: RemediationOutput;
  isRunning: boolean;
  mitigationExecuted: boolean;
  executedCommandIds: string[];
  executionLogs: ExecutionLogEntry[];
  executedAt?: string;
  onExecuteMitigation: (selectedCommands: RemediationCommand[]) => void;
}

function riskColor(risk: string) {
  if (risk === 'Tinggi') return 'text-red-400';
  if (risk === 'Sedang') return 'text-amber-400';
  return 'text-emerald-400';
}

export function MitigationPanel({
  remediation,
  isRunning,
  mitigationExecuted,
  executedCommandIds,
  executionLogs,
  executedAt,
  onExecuteMitigation,
}: MitigationPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [acknowledged, setAcknowledged] = useState(false);

  const openConfirmModal = () => {
    if (!remediation) return;
    const initial: Record<string, boolean> = {};
    for (const cmd of remediation.commands) {
      initial[cmd.id] = true;
    }
    setSelectedIds(initial);
    setAcknowledged(false);
    setConfirmOpen(true);
  };

  const handleCopyCommand = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCopyAll = async () => {
    if (!remediation) return;
    const bundle = remediation.commands
      .map((cmd, idx) => `# ${idx + 1}. ${cmd.stepTitle}\n${cmd.command}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(bundle);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const toggleDetail = (id: string) => {
    setExpandedDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleConfirmSubmit = () => {
    if (!remediation || !acknowledged) return;
    const chosen = remediation.commands.filter((c) => selectedIds[c.id]);
    if (chosen.length === 0) return;
    setConfirmOpen(false);
    onExecuteMitigation(chosen);
  };

  const chosenCount = remediation
    ? remediation.commands.filter((c) => selectedIds[c.id]).length
    : 0;

  return (
    <>
      <section
        id="mitigasi"
        className="rounded-xl border border-slate-800 bg-[#101724]"
        aria-label="Skrip Mitigasi Siap Eksekusi"
      >
        <div className="flex flex-col gap-3 border-b border-slate-800/80 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-sky-400" />
              <h2 className="text-base font-semibold tracking-tight text-slate-50">
                Skrip Mitigasi Siap Eksekusi
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Playbook containment dari Agen 3 dengan verifikasi Human-in-the-Loop sebelum eksekusi simulasi.
            </p>
          </div>

          {remediation ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111D] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 cursor-pointer whitespace-nowrap"
              >
                {copiedAll ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
                <span>{copiedAll ? 'Semua Tersalin' : 'Salin Semua Perintah'}</span>
              </button>

              <button
                type="button"
                onClick={openConfirmModal}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mitigationExecuted
                    ? 'border border-emerald-600/60 bg-emerald-600/15 text-emerald-300 hover:bg-emerald-600/25'
                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {mitigationExecuted
                    ? 'Jalankan Ulang Simulasi'
                    : 'Konfirmasi Eksekusi Mitigasi'}
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {!remediation ? (
          <div className="p-8 text-center">
            <p className="text-xs text-slate-400">
              {isRunning
                ? 'Menunggu Agen 3 menyusun skrip mitigasi darurat berdasarkan temuan forensik...'
                : 'Jalankan respons insiden multi-agent untuk menghasilkan perintah mitigasi iptables/ufw, patch konfigurasi, dan verifikasi.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {/* Risk Warning Banner */}
            {remediation.riskWarnings.length > 0 ? (
              <div className="bg-[#181410] px-5 py-3.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-300">
                      Peringatan Risiko Sebelum Eksekusi
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-amber-100/80">
                      {remediation.riskWarnings[0]}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Command List */}
            <div className="divide-y divide-slate-800/70">
              {remediation.commands.map((cmd, idx) => {
                const isDone = executedCommandIds.includes(cmd.id);
                const isExpanded = !!expandedDetails[cmd.id];

                return (
                  <div key={cmd.id} className="p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className="font-mono text-slate-500">0{idx + 1}.</span>
                          <span className="font-semibold text-slate-100">{cmd.stepTitle}</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className={`font-medium ${riskColor(cmd.riskLevel)}`}>
                            Risiko {cmd.riskLevel}
                          </span>
                          {cmd.requiresSudo ? (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="font-mono text-[11px] text-slate-400">sudo</span>
                            </>
                          ) : null}
                          {isDone ? (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Tereksekusi (Simulasi)</span>
                              </span>
                            </>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{cmd.purpose}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyCommand(cmd.id, cmd.command)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#0B111D] px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100 cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === cmd.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === cmd.id ? 'Tersalin' : 'Salin Perintah'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDetail(cmd.id)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-slate-400 transition-colors hover:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <span>{isExpanded ? 'Tutup' : 'Rollback'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#090E17] px-3.5 py-2.5 font-mono text-[12px] leading-relaxed text-sky-200">
                      <code>{cmd.command}</code>
                    </pre>

                    {isExpanded ? (
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <div className="mb-1 text-[11px] font-medium text-slate-400">
                            Perintah Verifikasi
                          </div>
                          <pre className="overflow-x-auto rounded-md border border-slate-800 bg-[#0B111D] px-3 py-2 font-mono text-[11.5px] text-emerald-300">
                            <code>{cmd.verificationCommand}</code>
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 text-[11px] font-medium text-slate-400">
                            Perintah Rollback
                          </div>
                          <pre className="overflow-x-auto rounded-md border border-slate-800 bg-[#0B111D] px-3 py-2 font-mono text-[11.5px] text-amber-300">
                            <code>{cmd.rollbackCommand}</code>
                          </pre>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Sandbox Execution Log */}
            {executionLogs.length > 0 ? (
              <div className="bg-[#0B111D] p-5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Log Simulasi Eksekusi Sandbox (Human-in-the-Loop)</span>
                  </div>
                  {executedAt ? (
                    <span className="font-mono tabular-nums text-slate-500">
                      Dijalankan: {new Date(executedAt).toLocaleString('id-ID')}
                    </span>
                  ) : null}
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800 bg-[#060A11] p-3 font-mono text-[11.5px] leading-relaxed text-slate-300 space-y-2">
                  {executionLogs.map((entry, idx) => (
                    <div key={`${entry.commandId}-${idx}`} className="border-b border-slate-900 pb-2 last:border-b-0 last:pb-0">
                      <div className="text-slate-500">
                        [{entry.timestamp}] # {entry.stepTitle}
                      </div>
                      <div className="text-sky-300">$ {entry.command}</div>
                      <div className="text-emerald-400">{entry.output}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Human-in-the-Loop Confirmation Modal */}
      {confirmOpen && remediation ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hitl-modal-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#101724] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h3 id="hitl-modal-title" className="text-base font-semibold text-slate-50">
                  Konfirmasi Eksekusi Mitigasi (Human-in-the-Loop)
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Tindakan ini disimulasikan secara aman pada lingkungan sandbox dan mengubah status SOC menjadi Terkendali.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                aria-label="Tutup dialog konfirmasi"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto px-5 py-4 space-y-3">
              <div className="text-xs font-medium text-slate-300">
                Pilih perintah yang akan disetujui untuk dijalankan:
              </div>
              {remediation.commands.map((cmd) => (
                <label
                  key={cmd.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-800 bg-[#0B111D] p-3 hover:border-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={!!selectedIds[cmd.id]}
                    onChange={() => toggleSelected(cmd.id)}
                    className="mt-1 h-4 w-4 accent-sky-500"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100">{cmd.stepTitle}</span>
                      <span className={riskColor(cmd.riskLevel)}>Risiko {cmd.riskLevel}</span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-sky-300 break-all">
                      {cmd.command}
                    </div>
                  </div>
                </label>
              ))}

              <label className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-800/60 bg-[#181410] p-3 text-xs text-amber-100/90">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-500"
                />
                <span>
                  Saya telah meninjau peringatan risiko, memastikan ketersediaan perintah rollback, dan menyetujui eksekusi simulasi containment untuk {chosenCount} langkah terpilih.
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 px-5 py-4">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-700 bg-[#0B111D] px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!acknowledged || chosenCount === 0}
                onClick={handleConfirmSubmit}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                Setujui &amp; Jalankan ({chosenCount})
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
