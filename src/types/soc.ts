export type AgentId = 'detector' | 'forensic' | 'remediation' | 'reporter';

export type AgentStatus = 'idle' | 'running' | 'completed' | 'error';

export type SocPosture = 'normal' | 'waspada' | 'terkendali';

export type SeverityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface FalsePositiveItem {
  event: string;
  reason: string;
}

export interface SuspiciousIndicator {
  type: string;
  value: string;
  risk: string;
  count: string;
}

export interface DetectorOutput {
  status: 'normal' | 'suspicious' | 'malicious';
  severity: SeverityLevel;
  incidentTitle: string;
  incidentCategory: string;
  summary: string;
  confidenceLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  falsePositivesFiltered: FalsePositiveItem[];
  suspiciousIndicators: SuspiciousIndicator[];
  keyLogLines: string[];
}

export interface ChronologyStep {
  timestamp: string;
  phase: string;
  description: string;
  evidence: string;
}

export interface MitreMapping {
  tactic: string;
  techniqueId: string;
  techniqueName: string;
  relevance: string;
}

export interface ImpactedAsset {
  asset: string;
  type: string;
  impactLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  details: string;
}

export interface ForensicOutput {
  rootCauseSummary: string;
  attackChronology: ChronologyStep[];
  mitreMappings: MitreMapping[];
  impactedAssets: ImpactedAsset[];
  blastRadius: string;
  technicalEvidence: string[];
}

export interface RemediationCommand {
  id: string;
  stepTitle: string;
  purpose: string;
  riskLevel: 'Rendah' | 'Sedang' | 'Tinggi';
  requiresSudo: boolean;
  command: string;
  rollbackCommand: string;
  verificationCommand: string;
}

export interface RemediationOutput {
  containmentStrategy: string;
  estimatedDowntimeRisk: string;
  riskWarnings: string[];
  commands: RemediationCommand[];
  nginxOrConfigPatch: string;
  postContainmentChecks: string[];
}

export interface ReportTimelineItem {
  time: string;
  event: string;
  actor: string;
}

export interface PreventionItem {
  priority: 'Segera (24 Jam)' | 'Jangka Pendek (7 Hari)' | 'Jangka Panjang (30 Hari)';
  action: string;
  owner: string;
}

export interface ReporterOutput {
  reportId: string;
  executiveSummary: string;
  businessImpact: string;
  complianceNotes: string[];
  timelineSummary: ReportTimelineItem[];
  preventionChecklist: PreventionItem[];
  markdownReport: string;
}

export interface ExecutionLogEntry {
  timestamp: string;
  commandId: string;
  stepTitle: string;
  command: string;
  output: string;
  status: 'ok' | 'verified';
}

export interface IncidentRecord {
  id: string;
  createdAt: string;
  scenarioLabel: string;
  rawLog: string;
  posture: SocPosture;
  mitigationExecuted: boolean;
  executedAt?: string;
  executedCommandIds: string[];
  executionLogs: ExecutionLogEntry[];
  detector?: DetectorOutput;
  forensic?: ForensicOutput;
  remediation?: RemediationOutput;
  reporter?: ReporterOutput;
  durationsMs: Partial<Record<AgentId, number>>;
}

export interface SampleScenario {
  id: string;
  label: string;
  shortTag: string;
  description: string;
  expectedSeverity: SeverityLevel;
  logContent: string;
}

export type StreamEvent =
  | {
      type: 'agent_start';
      agent: AgentId;
      label: string;
      message: string;
    }
  | {
      type: 'agent_complete';
      agent: AgentId;
      durationMs: number;
      data: DetectorOutput | ForensicOutput | RemediationOutput | ReporterOutput;
    }
  | {
      type: 'pipeline_complete';
      totalDurationMs: number;
    }
  | {
      type: 'error';
      agent?: AgentId;
      message: string;
      code?: string;
    };
