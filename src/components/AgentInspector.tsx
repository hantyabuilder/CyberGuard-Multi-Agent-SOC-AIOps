import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileText,
  Filter,
  Loader2,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AgentId,
  AgentStatus,
  DetectorOutput,
  ForensicOutput,
  RemediationOutput,
  ReporterOutput,
} from '../types/soc';
import { MarkdownViewer } from './MarkdownViewer';

interface AgentInspectorProps {
  activeTab: AgentId;
  agentStatuses: Record<AgentId, AgentStatus>;
  detector?: DetectorOutput;
  forensic?: ForensicOutput;
  remediation?: RemediationOutput;
  reporter?: ReporterOutput;
  errorMessage?: string;
  onExportMarkdown: () => void;
  onExportText: () => void;
  onFocusMitigation: () => void;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 bg-[#0B111D] text-slate-500">
        <FileText className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-200">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">{description}</p>
    </div>
  );
}

function LoadingState({ agentName }: { agentName: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
      <h3 className="mt-3 text-sm font-semibold text-slate-100">{agentName} sedang bekerja...</h3>
      <p className="mt-1 max-w-md text-xs text-slate-400">
        Memproses konteks insiden melalui Gemini API dan menyusun keluaran terstruktur.
      </p>
    </div>
  );
}

function severityTextClass(severity: string) {
  switch (severity) {
    case 'Critical':
      return 'text-red-400';
    case 'High':
      return 'text-orange-400';
    case 'Medium':
      return 'text-amber-400';
    default:
      return 'text-emerald-400';
  }
}

export function AgentInspector({
  activeTab,
  agentStatuses,
  detector,
  forensic,
  remediation,
  reporter,
  errorMessage,
  onExportMarkdown,
  onExportText,
  onFocusMitigation,
}: AgentInspectorProps) {
  const [copiedPatch, setCopiedPatch] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [reportViewMode, setReportViewMode] = useState<'rendered' | 'raw'>('rendered');

  const status = agentStatuses[activeTab];

  const handleCopyText = async (text: string, target: 'patch' | 'report') => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'patch') {
        setCopiedPatch(true);
        setTimeout(() => setCopiedPatch(false), 1800);
      } else {
        setCopiedReport(true);
        setTimeout(() => setCopiedReport(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  if (status === 'error') {
    return (
      <div className="rounded-xl border border-red-900/60 bg-[#14101A] p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <h3 className="text-sm font-semibold text-red-300">Eksekusi Agen Terhenti</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-300">
              {errorMessage || 'Terjadi kendala saat berkomunikasi dengan server Gemini API.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      id="inspector"
      className="rounded-xl border border-slate-800 bg-[#101724]"
      aria-label="Inspeksi Hasil Kerja Agen"
    >
      {/* AGEN 1: DETECTOR */}
      {activeTab === 'detector' ? (
        status === 'running' ? (
          <LoadingState agentName="Agen 1 (Pemantau Log & Deteksi Ancaman)" />
        ) : !detector ? (
          <EmptyState
            title="Agen 1: Pemantau Log & Deteksi Ancaman"
            description="Siap memindai log server, trafik jaringan, dan alert sistem untuk menyaring false positive serta mengekstrak indikator ancaman kritis."
          />
        ) : (
          <div className="divide-y divide-slate-800/80">
            <div className="p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span className={`font-semibold ${severityTextClass(detector.severity)}`}>
                  Severity: {detector.severity}
                </span>
                <span aria-hidden="true">·</span>
                <span>{detector.incidentCategory}</span>
                <span aria-hidden="true">·</span>
                <span>Keyakinan: {detector.confidenceLevel}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">Status: {detector.status}</span>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight text-slate-50">
                {detector.incidentTitle}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{detector.summary}</p>
            </div>

            {/* Indikator Ancaman */}
            <div className="p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <span>Indikator Ancaman & Anomali ({detector.suspiciousIndicators.length})</span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0B111D] text-slate-400">
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Tipe</th>
                      <th className="px-3.5 py-2.5 font-medium">Nilai Indikator</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Frekuensi</th>
                      <th className="px-3.5 py-2.5 font-medium">Penilaian Risiko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {detector.suspiciousIndicators.map((ind, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30">
                        <td className="px-3.5 py-2.5 font-medium text-slate-300 whitespace-nowrap">
                          {ind.type}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-sky-300 break-all">
                          {ind.value}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                          {ind.count}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-300">{ind.risk}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* False Positive Filtered */}
            <div className="p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Filter className="h-4 w-4 text-emerald-400" />
                <span>
                  False Positive Disaring ({detector.falsePositivesFiltered.length})
                </span>
              </div>
              {detector.falsePositivesFiltered.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Tidak ada log noise signifikan yang disaring pada sampel ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-800/70 border border-slate-800 rounded-lg bg-[#0C1320]">
                  {detector.falsePositivesFiltered.map((fp, idx) => (
                    <li key={idx} className="px-3.5 py-2.5 text-xs">
                      <div className="font-mono text-slate-200">{fp.event}</div>
                      <div className="mt-1 text-slate-400">{fp.reason}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Key Log Lines */}
            {detector.keyLogLines.length > 0 ? (
              <div className="p-5">
                <h4 className="mb-2.5 text-xs font-semibold text-slate-200">
                  Cuplikan Baris Log Kritis
                </h4>
                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B111D] p-3.5 font-mono text-[11.5px] leading-relaxed text-amber-200/90">
                  {detector.keyLogLines.join('\n')}
                </pre>
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {/* AGEN 2: FORENSIC */}
      {activeTab === 'forensic' ? (
        status === 'running' ? (
          <LoadingState agentName="Agen 2 (Analis Forensik & Akar Masalah)" />
        ) : !forensic ? (
          <EmptyState
            title="Agen 2: Analis Forensik & Akar Masalah"
            description="Akan menelusuri kronologi serangan dari temuan Agen 1, memetakan teknik ke kerangka MITRE ATT&CK, serta mengidentifikasi layanan terdampak."
          />
        ) : (
          <div className="divide-y divide-slate-800/80">
            <div className="p-5">
              <div className="text-xs font-semibold text-sky-400">Analisis Akar Masalah</div>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                {forensic.rootCauseSummary}
              </p>
              <div className="mt-3 text-xs text-slate-400">
                <span className="font-medium text-slate-300">Radius Dampak:</span>{' '}
                {forensic.blastRadius}
              </div>
            </div>

            {/* Kronologi Serangan */}
            <div className="p-5">
              <h4 className="mb-3.5 text-xs font-semibold text-slate-200">
                Kronologi Kejadian
              </h4>
              <ol className="space-y-4">
                {forensic.attackChronology.map((step, idx) => (
                  <li key={idx} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr] sm:gap-4">
                    <div className="font-mono text-xs tabular-nums text-slate-400">
                      {step.timestamp}
                    </div>
                    <div className="border-b border-slate-800/70 pb-3 sm:last:border-b-0">
                      <div className="text-xs font-semibold text-slate-100">{step.phase}</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {step.description}
                      </p>
                      <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                        Bukti: {step.evidence}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* MITRE ATT&CK */}
            <div className="p-5">
              <h4 className="mb-3 text-xs font-semibold text-slate-200">
                Pemetaan MITRE ATT&CK ({forensic.mitreMappings.length})
              </h4>
              {forensic.mitreMappings.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Tidak ada teknik serangan musuh terpetakan (insiden murni operasional infrastruktur).
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0B111D] text-slate-400">
                        <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">ID Teknik</th>
                        <th className="px-3.5 py-2.5 font-medium">Taktik & Nama Teknik</th>
                        <th className="px-3.5 py-2.5 font-medium">Relevansi Log</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {forensic.mitreMappings.map((m, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/30">
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-sky-300 whitespace-nowrap align-top">
                            {m.techniqueId}
                          </td>
                          <td className="px-3.5 py-2.5 align-top">
                            <div className="font-medium text-slate-100">{m.techniqueName}</div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{m.tactic}</div>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-300 align-top">
                            {m.relevance}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Aset Terdampak */}
            <div className="p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Server className="h-4 w-4 text-sky-400" />
                <span>Peta Layanan & Aset Terdampak</span>
              </div>
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0C1320]">
                {forensic.impactedAssets.map((asset, idx) => {
                  const lvlCls =
                    asset.impactLevel === 'Tinggi'
                      ? 'text-red-400'
                      : asset.impactLevel === 'Sedang'
                        ? 'text-amber-400'
                        : 'text-emerald-400';
                  return (
                    <div
                      key={idx}
                      className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-100">
                            {asset.asset}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-400">{asset.type}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">{asset.details}</p>
                      </div>
                      <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${lvlCls}`}>
                        Dampak {asset.impactLevel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      ) : null}

      {/* AGEN 3: REMEDIATION */}
      {activeTab === 'remediation' ? (
        status === 'running' ? (
          <LoadingState agentName="Agen 3 (Agen Eksekutor & Mitigasi)" />
        ) : !remediation ? (
          <EmptyState
            title="Agen 3: Agen Eksekutor & Mitigasi"
            description="Akan menyusun langkah isolasi darurat, aturan firewall iptables/ufw, patch konfigurasi Nginx/Linux, serta peringatan risiko sebelum eksekusi."
          />
        ) : (
          <div className="divide-y divide-slate-800/80">
            <div className="p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-sky-400">Strategi Containment</div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                  {remediation.containmentStrategy}
                </p>
                <div className="mt-2 text-xs text-slate-400">
                  Estimasi risiko downtime:{' '}
                  <span className="text-slate-200">{remediation.estimatedDowntimeRisk}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onFocusMitigation}
                className="inline-flex items-center justify-center rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Panel Eksekusi
              </button>
            </div>

            {remediation.riskWarnings.length > 0 ? (
              <div className="p-5">
                <h4 className="mb-2 text-xs font-semibold text-amber-400">
                  Peringatan Risiko Pra-Eksekusi
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {remediation.riskWarnings.map((warn, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                      <span className="leading-relaxed">{warn}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {remediation.nginxOrConfigPatch ? (
              <div className="p-5">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-200">
                    Patch Konfigurasi / Aturan Rekomendasi
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleCopyText(remediation.nginxOrConfigPatch, 'patch')}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-slate-100 cursor-pointer"
                  >
                    {copiedPatch ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedPatch ? 'Tersalin' : 'Salin Patch'}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B111D] p-3.5 font-mono text-[12px] leading-relaxed text-sky-200">
                  {remediation.nginxOrConfigPatch}
                </pre>
              </div>
            ) : null}

            <div className="p-5">
              <h4 className="mb-2.5 text-xs font-semibold text-slate-200">
                Verifikasi Pasca-Containment
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {remediation.postContainmentChecks.map((check, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{check}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )
      ) : null}

      {/* AGEN 4: REPORTER */}
      {activeTab === 'reporter' ? (
        status === 'running' ? (
          <LoadingState agentName="Agen 4 (Pelapor Insiden & Audit)" />
        ) : !reporter ? (
          <EmptyState
            title="Agen 4: Pelapor Insiden & Audit"
            description="Akan menyusun Post-Incident Report formal dalam format Markdown lengkap dengan timeline kejadian, catatan kepatuhan, dan checklist pencegahan ulang."
          />
        ) : (
          <div className="divide-y divide-slate-800/80">
            <div className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono font-semibold text-sky-300">{reporter.reportId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Post-Incident & Audit Report</span>
                </div>
                <p className="mt-1.5 text-sm text-slate-200">{reporter.executiveSummary}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopyText(reporter.markdownReport, 'report')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111D] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 cursor-pointer whitespace-nowrap"
                >
                  {copiedReport ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedReport ? 'Tersalin' : 'Salin'}</span>
                </button>
                <button
                  type="button"
                  onClick={onExportMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor .md</span>
                </button>
                <button
                  type="button"
                  onClick={onExportText}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111D] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor .txt</span>
                </button>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center justify-between px-5 py-2.5 bg-[#0C1320]">
              <span className="text-xs text-slate-400">
                Dampak Bisnis: <span className="text-slate-300">{reporter.businessImpact}</span>
              </span>
              <div className="inline-flex rounded-md border border-slate-800 bg-[#090E17] p-0.5 text-xs shrink-0 ml-4">
                <button
                  type="button"
                  onClick={() => setReportViewMode('rendered')}
                  className={`rounded px-2.5 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    reportViewMode === 'rendered'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Pratinjau
                </button>
                <button
                  type="button"
                  onClick={() => setReportViewMode('raw')}
                  className={`rounded px-2.5 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    reportViewMode === 'raw'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Markdown Mentah
                </button>
              </div>
            </div>

            <div className="p-5">
              {reportViewMode === 'rendered' ? (
                <MarkdownViewer content={reporter.markdownReport} />
              ) : (
                <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B111D] p-4 font-mono text-[12px] leading-relaxed text-slate-200 whitespace-pre-wrap">
                  {reporter.markdownReport}
                </pre>
              )}
            </div>
          </div>
        )
      ) : null}
    </section>
  );
}
