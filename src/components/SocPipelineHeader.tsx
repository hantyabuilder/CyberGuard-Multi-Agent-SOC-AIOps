import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  Loader2,
  Radar,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';
import type { AgentId, AgentStatus, SeverityLevel, SocPosture } from '../types/soc';

export interface AgentMeta {
  id: AgentId;
  order: string;
  shortTitle: string;
  role: string;
}

export const AGENT_METADATA: AgentMeta[] = [
  {
    id: 'detector',
    order: '01',
    shortTitle: 'Deteksi Ancaman',
    role: 'Pemantau Log & Triase',
  },
  {
    id: 'forensic',
    order: '02',
    shortTitle: 'Analis Forensik',
    role: 'Akar Masalah & MITRE',
  },
  {
    id: 'remediation',
    order: '03',
    shortTitle: 'Eksekutor Mitigasi',
    role: 'Playbook & Perintah',
  },
  {
    id: 'reporter',
    order: '04',
    shortTitle: 'Pelapor & Audit',
    role: 'Laporan Pasca-Insiden',
  },
];

const AGENT_ICONS: Record<AgentId, typeof Radar> = {
  detector: Radar,
  forensic: FileSearch,
  remediation: TerminalSquare,
  reporter: ClipboardCheck,
};

interface SocPipelineHeaderProps {
  posture: SocPosture;
  severity?: SeverityLevel;
  agentStatuses: Record<AgentId, AgentStatus>;
  durationsMs: Partial<Record<AgentId, number>>;
  activeTab: AgentId;
  onSelectTab: (id: AgentId) => void;
  statusMessage: string;
  isRunning: boolean;
}

function getPostureDisplay(posture: SocPosture) {
  if (posture === 'waspada') {
    return {
      label: 'Waspada',
      description: 'Anomali atau ancaman terdeteksi — memerlukan peninjauan dan mitigasi operator.',
      colorClass: 'text-amber-400',
      barClass: 'bg-amber-500',
      icon: AlertTriangle,
    };
  }
  if (posture === 'terkendali') {
    return {
      label: 'Terkendali',
      description: 'Playbook mitigasi telah dikonfirmasi dan dijalankan dalam simulasi sandbox.',
      colorClass: 'text-emerald-400',
      barClass: 'bg-emerald-500',
      icon: ShieldCheck,
    };
  }
  return {
    label: 'Normal',
    description: 'Belum ada ancaman aktif — tempelkan log atau pilih skenario untuk memulai analisis.',
    colorClass: 'text-sky-400',
    barClass: 'bg-sky-500',
    icon: ShieldCheck,
  };
}

function getStatusLabel(status: AgentStatus) {
  switch (status) {
    case 'running':
      return { text: 'Memproses', cls: 'text-sky-400' };
    case 'completed':
      return { text: 'Selesai', cls: 'text-emerald-400' };
    case 'error':
      return { text: 'Gagal', cls: 'text-red-400' };
    default:
      return { text: 'Menunggu', cls: 'text-slate-500' };
  }
}

export function SocPipelineHeader({
  posture,
  severity,
  agentStatuses,
  durationsMs,
  activeTab,
  onSelectTab,
  statusMessage,
  isRunning,
}: SocPipelineHeaderProps) {
  const postureInfo = getPostureDisplay(posture);
  const PostureIcon = postureInfo.icon;

  const completedCount = AGENT_METADATA.filter((a) => agentStatuses[a.id] === 'completed').length;
  const runningCount = AGENT_METADATA.some((a) => agentStatuses[a.id] === 'running') ? 0.5 : 0;
  const progressPct = Math.round(((completedCount + runningCount) / AGENT_METADATA.length) * 100);

  const severityColor =
    severity === 'Critical'
      ? 'text-red-400'
      : severity === 'High'
        ? 'text-orange-400'
        : severity === 'Medium'
          ? 'text-amber-400'
          : severity === 'Low'
            ? 'text-emerald-400'
            : 'text-slate-400';

  return (
    <section
      id="pipeline"
      className="rounded-xl border border-slate-800 bg-[#101724] p-5"
      aria-label="Status SOC dan Pipeline Multi-Agent"
    >
      {/* Top Row: Posture + Progress */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B111D] ${postureInfo.colorClass}`}
          >
            <PostureIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className={`font-semibold ${postureInfo.colorClass}`}>
                Status SOC: {postureInfo.label}
              </span>
              {severity ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${severityColor}`}>
                    Tingkat Keparahan: {severity}
                  </span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-300">
                {completedCount}/4 Agen Selesai
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-300">{statusMessage || postureInfo.description}</p>
          </div>
        </div>

        {/* Posture Transition Rail */}
        <div className="flex items-center gap-2 text-xs shrink-0" aria-label="Tahapan Postur SOC">
          {(['normal', 'waspada', 'terkendali'] as SocPosture[]).map((stage, idx) => {
            const active = posture === stage;
            const passed =
              (posture === 'waspada' && stage === 'normal') ||
              (posture === 'terkendali' && (stage === 'normal' || stage === 'waspada'));
            const stageLabel =
              stage === 'normal' ? 'Normal' : stage === 'waspada' ? 'Waspada' : 'Terkendali';
            const stageTextClass = active
              ? stage === 'waspada'
                ? 'font-semibold text-amber-400'
                : stage === 'terkendali'
                  ? 'font-semibold text-emerald-400'
                  : 'font-semibold text-sky-400'
              : passed
                ? 'text-slate-400'
                : 'text-slate-600';

            return (
              <div key={stage} className="flex items-center gap-2">
                <span className={`whitespace-nowrap ${stageTextClass}`}>{stageLabel}</span>
                {idx < 2 ? <span className="text-slate-700" aria-hidden="true">→</span> : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Real-time Pipeline Progress Bar */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span>Progres Koordinasi Pipeline</span>
          <span className="font-mono tabular-nums text-slate-200">{progressPct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
          <div
            className={`h-full transition-transform duration-300 ease-out origin-left ${
              isRunning ? 'bg-sky-500' : postureInfo.barClass
            }`}
            style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
          />
        </div>
      </div>

      {/* 4 Interactive Agent Tabs */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" role="tablist">
        {AGENT_METADATA.map((meta) => {
          const Icon = AGENT_ICONS[meta.id];
          const status = agentStatuses[meta.id];
          const statusInfo = getStatusLabel(status);
          const isSelected = activeTab === meta.id;
          const duration = durationsMs[meta.id];

          return (
            <button
              key={meta.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectTab(meta.id)}
              className={`group flex items-start justify-between gap-2 rounded-lg border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-sky-500/60 bg-[#152033]'
                  : 'border-slate-800/90 bg-[#0C1320] hover:border-slate-700 hover:bg-[#111A2B]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {meta.order}
                  </span>
                  <span
                    className={`truncate text-sm font-semibold ${
                      isSelected ? 'text-slate-50' : 'text-slate-200'
                    }`}
                  >
                    {meta.shortTitle}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-400">
                  <span className="truncate">{meta.role}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px]">
                  <span className={`font-medium ${statusInfo.cls}`}>{statusInfo.text}</span>
                  {duration !== undefined ? (
                    <>
                      <span className="text-slate-700" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {(duration / 1000).toFixed(1)}d
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="mt-0.5 shrink-0">
                {status === 'running' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                ) : status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : status === 'error' ? (
                  <AlertTriangle className="h-4 w-4 text-red-400" />
                ) : (
                  <span className="block h-2 w-2 rounded-full bg-slate-700 mt-1" />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
