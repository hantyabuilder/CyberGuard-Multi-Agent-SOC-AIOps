import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCode2,
  Play,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { SAMPLE_SCENARIOS } from './data/scenarios';
import { AgentInspector } from './components/AgentInspector';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MarkdownViewer } from './components/MarkdownViewer';
import { MitigationPanel } from './components/MitigationPanel';
import { SocPipelineHeader } from './components/SocPipelineHeader';
import type {
  AgentId,
  AgentStatus,
  DetectorOutput,
  ExecutionLogEntry,
  ForensicOutput,
  IncidentRecord,
  RemediationCommand,
  RemediationOutput,
  ReporterOutput,
  SocPosture,
  StreamEvent,
} from './types/soc';

const STORAGE_KEY = 'cyberguard_soc_history_v1';

const INITIAL_STATUSES: Record<AgentId, AgentStatus> = {
  detector: 'idle',
  forensic: 'idle',
  remediation: 'idle',
  reporter: 'idle',
};

function loadHistory(): IncidentRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IncidentRecord[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(records: IncidentRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [rawLog, setRawLog] = useState(SAMPLE_SCENARIOS[0].logContent);
  const [scenarioLabel, setScenarioLabel] = useState(SAMPLE_SCENARIOS[0].label);
  const [posture, setPosture] = useState<SocPosture>('normal');
  const [agentStatuses, setAgentStatuses] = useState<Record<AgentId, AgentStatus>>(INITIAL_STATUSES);
  const [durationsMs, setDurationsMs] = useState<Partial<Record<AgentId, number>>>({});
  const [activeTab, setActiveTab] = useState<AgentId>('detector');
  const [statusMessage, setStatusMessage] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();

  const [detector, setDetector] = useState<DetectorOutput | undefined>();
  const [forensic, setForensic] = useState<ForensicOutput | undefined>();
  const [remediation, setRemediation] = useState<RemediationOutput | undefined>();
  const [reporter, setReporter] = useState<ReporterOutput | undefined>();

  const [mitigationExecuted, setMitigationExecuted] = useState(false);
  const [executedCommandIds, setExecutedCommandIds] = useState<string[]>([]);
  const [executionLogs, setExecutionLogs] = useState<ExecutionLogEntry[]>([]);
  const [executedAt, setExecutedAt] = useState<string | undefined>();

  const [activeRecordId, setActiveRecordId] = useState<string | undefined>();
  const [history, setHistory] = useState<IncidentRecord[]>(() => loadHistory());
  const [historyOpen, setHistoryOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const handleLoadScenario = (scenarioId: string) => {
    const found = SAMPLE_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    setRawLog(found.logContent);
    setScenarioLabel(found.label);
    setErrorMessage(undefined);
  };

  const handleResetSession = () => {
    abortRef.current?.abort();
    setIsRunning(false);
    setPosture('normal');
    setAgentStatuses(INITIAL_STATUSES);
    setDurationsMs({});
    setActiveTab('detector');
    setStatusMessage('');
    setErrorMessage(undefined);
    setDetector(undefined);
    setForensic(undefined);
    setRemediation(undefined);
    setReporter(undefined);
    setMitigationExecuted(false);
    setExecutedCommandIds([]);
    setExecutionLogs([]);
    setExecutedAt(undefined);
    setActiveRecordId(undefined);
  };

  const handleStopPipeline = () => {
    abortRef.current?.abort();
    setIsRunning(false);
    setStatusMessage('Pipeline dihentikan oleh operator.');
  };

  const handleRunPipeline = async () => {
    if (rawLog.trim().length < 10) {
      setErrorMessage('Tempelkan minimal beberapa baris log server/jaringan sebelum menjalankan analisis.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRunning(true);
    setErrorMessage(undefined);
    setPosture('normal');
    setAgentStatuses(INITIAL_STATUSES);
    setDurationsMs({});
    setDetector(undefined);
    setForensic(undefined);
    setRemediation(undefined);
    setReporter(undefined);
    setMitigationExecuted(false);
    setExecutedCommandIds([]);
    setExecutionLogs([]);
    setExecutedAt(undefined);
    setActiveTab('detector');
    setStatusMessage('Menghubungkan ke pipeline Multi-Agent Gemini...');

    const newRecordId = `run-${Date.now()}`;
    setActiveRecordId(newRecordId);

    const collectedDurations: Partial<Record<AgentId, number>> = {};
    let collectedDetector: DetectorOutput | undefined;
    let collectedForensic: ForensicOutput | undefined;
    let collectedRemediation: RemediationOutput | undefined;
    let collectedReporter: ReporterOutput | undefined;
    let finalPosture: SocPosture = 'normal';

    try {
      const response = await fetch('/api/soc/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawLog,
          scenarioLabel,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.error || `Permintaan gagal (HTTP ${response.status}).`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming SSE tidak didukung oleh respons server.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          const dataLine = chunk
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const event = JSON.parse(dataLine.slice(6)) as StreamEvent;

          if (event.type === 'agent_start') {
            setAgentStatuses((prev) => ({ ...prev, [event.agent]: 'running' }));
            setActiveTab(event.agent);
            setStatusMessage(event.message);
          } else if (event.type === 'agent_complete') {
            collectedDurations[event.agent] = event.durationMs;
            setDurationsMs({ ...collectedDurations });
            setAgentStatuses((prev) => ({ ...prev, [event.agent]: 'completed' }));

            if (event.agent === 'detector') {
              const d = event.data as DetectorOutput;
              collectedDetector = d;
              setDetector(d);
              finalPosture = d.status === 'normal' ? 'normal' : 'waspada';
              setPosture(finalPosture);
            } else if (event.agent === 'forensic') {
              const f = event.data as ForensicOutput;
              collectedForensic = f;
              setForensic(f);
            } else if (event.agent === 'remediation') {
              const r = event.data as RemediationOutput;
              collectedRemediation = r;
              setRemediation(r);
            } else if (event.agent === 'reporter') {
              const rep = event.data as ReporterOutput;
              collectedReporter = rep;
              setReporter(rep);
            }
          } else if (event.type === 'pipeline_complete') {
            const totalSec = (event.totalDurationMs / 1000).toFixed(1);
            setStatusMessage(
              finalPosture === 'waspada'
                ? `Seluruh 4 agen selesai dalam ${totalSec} detik. Tinjau dan konfirmasi skrip mitigasi untuk memulihkan status.`
                : `Seluruh 4 agen selesai dalam ${totalSec} detik. Tidak ditemukan ancaman kritis.`
            );

            const record: IncidentRecord = {
              id: newRecordId,
              createdAt: new Date().toISOString(),
              scenarioLabel,
              rawLog,
              posture: finalPosture,
              mitigationExecuted: false,
              executedCommandIds: [],
              executionLogs: [],
              detector: collectedDetector,
              forensic: collectedForensic,
              remediation: collectedRemediation,
              reporter: collectedReporter,
              durationsMs: collectedDurations,
            };
            setHistory((prev) => [record, ...prev].slice(0, 20));
          } else if (event.type === 'error') {
            if (event.agent) {
              setAgentStatuses((prev) => ({ ...prev, [event.agent!]: 'error' }));
              setActiveTab(event.agent);
            }
            setErrorMessage(event.message);
            setStatusMessage(`Pipeline terhenti: ${event.message}`);
          }
        }
      }
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') {
        return;
      }
      const msg = error instanceof Error ? error.message : 'Gagal menjalankan analisis multi-agent.';
      setErrorMessage(msg);
      setStatusMessage(msg);
    } finally {
      setIsRunning(false);
    }
  };

  const handleExecuteMitigation = (selectedCommands: RemediationCommand[]) => {
    const nowIso = new Date().toISOString();
    const nowClock = new Date().toLocaleTimeString('id-ID', { hour12: false });
    const newLogs: ExecutionLogEntry[] = selectedCommands.map((cmd, idx) => ({
      timestamp: nowClock,
      commandId: cmd.id,
      stepTitle: cmd.stepTitle,
      command: cmd.command,
      output: `[SIMULASI SANDBOX] OK (${idx + 1}/${selectedCommands.length}) — Perubahan diterapkan & diverifikasi: "${cmd.verificationCommand}"`,
      status: 'verified',
    }));
    const newIds = selectedCommands.map((c) => c.id);

    setMitigationExecuted(true);
    setExecutedAt(nowIso);
    setExecutedCommandIds(newIds);
    setExecutionLogs((prev) => [...prev, ...newLogs]);
    setPosture('terkendali');
    setStatusMessage(
      `Mitigasi berhasil disimulasikan (${selectedCommands.length} perintah disetujui operator). Postur SOC beralih menjadi Terkendali.`
    );

    if (activeRecordId) {
      setHistory((prev) =>
        prev.map((rec) =>
          rec.id === activeRecordId
            ? {
                ...rec,
                posture: 'terkendali',
                mitigationExecuted: true,
                executedAt: nowIso,
                executedCommandIds: newIds,
                executionLogs: [...rec.executionLogs, ...newLogs],
              }
            : rec
        )
      );
    }
  };

  const handleSelectHistory = (rec: IncidentRecord) => {
    abortRef.current?.abort();
    setIsRunning(false);
    setActiveRecordId(rec.id);
    setScenarioLabel(rec.scenarioLabel);
    setRawLog(rec.rawLog);
    setPosture(rec.posture);
    setDetector(rec.detector);
    setForensic(rec.forensic);
    setRemediation(rec.remediation);
    setReporter(rec.reporter);
    setDurationsMs(rec.durationsMs || {});
    setMitigationExecuted(rec.mitigationExecuted);
    setExecutedAt(rec.executedAt);
    setExecutedCommandIds(rec.executedCommandIds || []);
    setExecutionLogs(rec.executionLogs || []);
    setErrorMessage(undefined);
    setAgentStatuses({
      detector: rec.detector ? 'completed' : 'idle',
      forensic: rec.forensic ? 'completed' : 'idle',
      remediation: rec.remediation ? 'completed' : 'idle',
      reporter: rec.reporter ? 'completed' : 'idle',
    });
    setActiveTab('detector');
    setStatusMessage(
      `Memuat arsip analisis: ${rec.detector?.incidentTitle || rec.scenarioLabel}.`
    );
  };

  const handleExportMarkdown = () => {
    if (!reporter) return;
    const filename = `${reporter.reportId || 'cyberguard-incident-report'}.md`;
    triggerDownload(filename, reporter.markdownReport, 'text/markdown;charset=utf-8');
  };

  const handleExportText = () => {
    if (!reporter) return;
    const plain = reporter.markdownReport
      .replace(/^#{1,4}\s+/gm, '')
      .replace(/\*\*/g, '')
      .replace(/```[a-z]*\n?/gi, '')
      .trim();
    const filename = `${reporter.reportId || 'cyberguard-incident-report'}.txt`;
    triggerDownload(filename, plain, 'text/plain;charset=utf-8');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const logLineCount = rawLog ? rawLog.split('\n').length : 0;

  return (
    <div className="min-h-screen bg-[#090E17] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 clean single-row zones */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#090E17]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            CyberGuard
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => scrollToSection('pipeline')}
              className="transition-colors hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('inspector')}
              className="transition-colors hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspeksi
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('mitigasi')}
              className="transition-colors hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mitigasi
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('laporan')}
              className="transition-colors hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Laporan
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="transition-colors hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Riwayat
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleResetSession}
              className="rounded-lg border border-slate-700 bg-[#101724] px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-slate-500 hover:bg-[#162033] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sesi Baru
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 space-y-5">
        {/* Compact Page Intro */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
              CyberGuard Multi-Agent SOC &amp; AIOps
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Orkestrasi 4 agen AI untuk triase ancaman, analisis forensik, mitigasi playbook, dan pelaporan audit insiden.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="text-xs font-medium text-sky-400 hover:text-sky-300 md:hidden self-start cursor-pointer"
          >
            Lihat Riwayat ({history.length})
          </button>
        </div>

        {/* Visualisasi Status SOC & Pipeline Agen */}
        <SocPipelineHeader
          posture={posture}
          severity={detector?.severity}
          agentStatuses={agentStatuses}
          durationsMs={durationsMs}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          statusMessage={statusMessage}
          isRunning={isRunning}
        />

        {/* Workspace 2 Kolom */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Sisi Kiri: Panel Input Log & Skenario Serangan */}
          <aside className="lg:col-span-4 space-y-5">
            <section
              className="rounded-xl border border-slate-800 bg-[#101724] p-5"
              aria-label="Panel Input Log dan Skenario Serangan"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-slate-100">Input Log &amp; Skenario</h2>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {logLineCount} baris
                </span>
              </div>

              <div className="mt-3.5">
                <div className="mb-2 text-xs text-slate-400">Muat Contoh Log Insiden</div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
                  {SAMPLE_SCENARIOS.map((sc) => {
                    const selected = scenarioLabel === sc.label;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => handleLoadScenario(sc.id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          selected
                            ? 'border-sky-500/60 bg-[#152033] text-slate-50'
                            : 'border-slate-800 bg-[#0B111D] text-slate-300 hover:border-slate-700 hover:text-slate-100'
                        }`}
                      >
                        <span className="font-medium truncate">{sc.label}</span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {sc.shortTag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="raw-log-input" className="mb-1.5 block text-xs text-slate-400">
                  Log Server / Trafik Jaringan Mentah
                </label>
                <textarea
                  id="raw-log-input"
                  value={rawLog}
                  onChange={(e) => {
                    setRawLog(e.target.value);
                    if (scenarioLabel !== 'Log Sistem Kustom') {
                      setScenarioLabel('Log Sistem Kustom');
                    }
                  }}
                  spellCheck={false}
                  rows={14}
                  placeholder="Tempelkan baris log auth.log, Nginx, firewall, atau alert PostgreSQL di sini..."
                  className="w-full resize-y rounded-lg border border-slate-800 bg-[#090E17] p-3 font-mono text-[11.5px] leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500/40"
                />
              </div>

              {errorMessage ? (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-900/70 bg-[#1A1014] p-3 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
              ) : null}

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={handleRunPipeline}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">
                    {isRunning ? 'Menjalankan 4 Agen...' : 'Jalankan Respons Insiden Multi-Agent'}
                  </span>
                </button>
                {isRunning ? (
                  <button
                    type="button"
                    onClick={handleStopPipeline}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#0B111D] p-2.5 text-slate-300 transition-colors hover:border-red-500/60 hover:text-red-400 cursor-pointer"
                    aria-label="Hentikan pipeline"
                  >
                    <Square className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Keempat agen dijalankan berurutan di server menggunakan Gemini API; keluaran tiap agen diteruskan ke agen berikutnya secara otomatis.
              </p>
            </section>

            {/* Ringkasan Kepatuhan & Checklist Pencegahan (Agen 4) */}
            {reporter ? (
              <section className="rounded-xl border border-slate-800 bg-[#101724] p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                  <span>Checklist Pencegahan Ulang</span>
                </div>
                <ul className="mt-3 space-y-2.5 text-xs">
                  {reporter.preventionChecklist.map((item, idx) => (
                    <li
                      key={idx}
                      className="border-b border-slate-800/70 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span
                          className={`font-medium ${
                            item.priority.startsWith('Segera')
                              ? 'text-amber-400'
                              : item.priority.startsWith('Jangka Pendek')
                                ? 'text-sky-400'
                                : 'text-slate-300'
                          }`}
                        >
                          {item.priority}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.owner}</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-200">{item.action}</p>
                    </li>
                  ))}
                </ul>

                {reporter.complianceNotes.length > 0 ? (
                  <div className="mt-4 border-t border-slate-800/80 pt-3.5">
                    <div className="mb-2 text-xs font-semibold text-slate-300">
                      Catatan Kepatuhan &amp; Audit
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-400">
                      {reporter.complianceNotes.map((note, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}
          </aside>

          {/* Sisi Kanan: Inspeksi Agen, Skrip Mitigasi & Laporan Akhir */}
          <div className="lg:col-span-8 space-y-5">
            <AgentInspector
              activeTab={activeTab}
              agentStatuses={agentStatuses}
              detector={detector}
              forensic={forensic}
              remediation={remediation}
              reporter={reporter}
              errorMessage={errorMessage}
              onExportMarkdown={handleExportMarkdown}
              onExportText={handleExportText}
              onFocusMitigation={() => scrollToSection('mitigasi')}
            />

            <MitigationPanel
              remediation={remediation}
              isRunning={isRunning}
              mitigationExecuted={mitigationExecuted}
              executedCommandIds={executedCommandIds}
              executionLogs={executionLogs}
              executedAt={executedAt}
              onExecuteMitigation={handleExecuteMitigation}
            />

            {/* Panel Laporan Akhir (Agen 4) */}
            <section
              id="laporan"
              className="rounded-xl border border-slate-800 bg-[#101724]"
              aria-label="Post-Incident Report"
            >
              <div className="flex flex-col gap-3 border-b border-slate-800/80 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-base font-semibold tracking-tight text-slate-50">
                      Post-Incident Report (Agen 4)
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {reporter
                      ? `${reporter.reportId} · Siap dibagikan ke manajemen TI dan tim audit keamanan.`
                      : 'Laporan formal dalam format Markdown akan tampil otomatis setelah Agen 4 menyelesaikan sintesis.'}
                  </p>
                </div>

                {reporter ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh .md</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportText}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B111D] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh .txt</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {!reporter ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  {isRunning
                    ? 'Agen 4 menunggu hasil dari Agen 1–3 untuk merangkum laporan pasca-insiden...'
                    : 'Belum ada laporan insiden aktif. Klik "Jalankan Respons Insiden Multi-Agent" untuk memulai.'}
                </div>
              ) : (
                <div className="p-5">
                  <MarkdownViewer content={reporter.markdownReport} />
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="mt-8 border-t border-slate-800/80 px-4 py-4 text-center text-xs text-slate-500">
        CyberGuard Multi-Agent SOC &amp; AIOps · Seluruh eksekusi perintah berjalan dalam mode simulasi sandbox aman.
      </footer>

      <HistoryDrawer
        open={historyOpen}
        records={history}
        activeRecordId={activeRecordId}
        onClose={() => setHistoryOpen(false)}
        onSelect={handleSelectHistory}
        onDelete={(id) => setHistory((prev) => prev.filter((r) => r.id !== id))}
        onClearAll={() => setHistory([])}
      />
    </div>
  );
}
