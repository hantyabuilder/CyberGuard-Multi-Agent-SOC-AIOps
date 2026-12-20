import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-helium';

const app = express();
app.use(express.json({ limit: '2mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY belum dikonfigurasi. Periksa panel Settings > Secrets untuk mengaktifkan integrasi Gemini API.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'MISSING_API_KEY';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseJsonSafe<T>(rawText: string | undefined, agentName: string): T {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new Error(`Respons kosong dari ${agentName}.`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as T;
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error(`Gagal mem-parsing output JSON dari ${agentName}.`);
  }
}

function formatGeminiError(error: unknown): { message: string; code: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: number }).status)
      : undefined;

  if (
    raw.includes('MISSING_API_KEY') ||
    raw.includes('GEMINI_API_KEY belum dikonfigurasi')
  ) {
    return {
      message:
        'GEMINI_API_KEY belum dikonfigurasi. Silakan periksa dan atur kunci API di panel Settings > Secrets.',
      code: 'MISSING_API_KEY',
    };
  }
  if (
    status === 403 ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID')
  ) {
    return {
      message:
        'Akses Gemini API ditolak atau kunci API tidak valid. Periksa kunci Anda di panel Settings > Secrets.',
      code: 'AUTH_ERROR',
    };
  }
  if (status === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      message:
        'Batas kuota Gemini API tercapai (429). Tunggu beberapa saat atau gunakan kunci API dengan kuota aktif di Settings > Secrets.',
      code: 'RATE_LIMIT',
    };
  }
  return {
    message: raw || 'Terjadi kesalahan saat memanggil Gemini API.',
    code: 'UPSTREAM_ERROR',
  };
}

async function runWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : '';
      const retryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('ECONNRESET') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('fetch failed');
      if (!retryable || attempt === retries) {
        throw error;
      }
      await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
    }
  }
  throw lastError;
}

const detectorSchema = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['normal', 'suspicious', 'malicious'],
    },
    severity: {
      type: 'string',
      enum: ['Low', 'Medium', 'High', 'Critical'],
    },
    incidentTitle: { type: 'string' },
    incidentCategory: { type: 'string' },
    summary: { type: 'string' },
    confidenceLevel: {
      type: 'string',
      enum: ['Tinggi', 'Sedang', 'Rendah'],
    },
    falsePositivesFiltered: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          event: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['event', 'reason'],
      },
    },
    suspiciousIndicators: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          value: { type: 'string' },
          risk: { type: 'string' },
          count: { type: 'string' },
        },
        required: ['type', 'value', 'risk', 'count'],
      },
    },
    keyLogLines: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'status',
    'severity',
    'incidentTitle',
    'incidentCategory',
    'summary',
    'confidenceLevel',
    'falsePositivesFiltered',
    'suspiciousIndicators',
    'keyLogLines',
  ],
};

const forensicSchema = {
  type: 'object',
  properties: {
    rootCauseSummary: { type: 'string' },
    attackChronology: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          timestamp: { type: 'string' },
          phase: { type: 'string' },
          description: { type: 'string' },
          evidence: { type: 'string' },
        },
        required: ['timestamp', 'phase', 'description', 'evidence'],
      },
    },
    mitreMappings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tactic: { type: 'string' },
          techniqueId: { type: 'string' },
          techniqueName: { type: 'string' },
          relevance: { type: 'string' },
        },
        required: ['tactic', 'techniqueId', 'techniqueName', 'relevance'],
      },
    },
    impactedAssets: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          asset: { type: 'string' },
          type: { type: 'string' },
          impactLevel: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
          details: { type: 'string' },
        },
        required: ['asset', 'type', 'impactLevel', 'details'],
      },
    },
    blastRadius: { type: 'string' },
    technicalEvidence: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'rootCauseSummary',
    'attackChronology',
    'mitreMappings',
    'impactedAssets',
    'blastRadius',
    'technicalEvidence',
  ],
};

const remediationSchema = {
  type: 'object',
  properties: {
    containmentStrategy: { type: 'string' },
    estimatedDowntimeRisk: { type: 'string' },
    riskWarnings: {
      type: 'array',
      items: { type: 'string' },
    },
    commands: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          stepTitle: { type: 'string' },
          purpose: { type: 'string' },
          riskLevel: { type: 'string', enum: ['Rendah', 'Sedang', 'Tinggi'] },
          requiresSudo: { type: 'boolean' },
          command: { type: 'string' },
          rollbackCommand: { type: 'string' },
          verificationCommand: { type: 'string' },
        },
        required: [
          'id',
          'stepTitle',
          'purpose',
          'riskLevel',
          'requiresSudo',
          'command',
          'rollbackCommand',
          'verificationCommand',
        ],
      },
    },
    nginxOrConfigPatch: { type: 'string' },
    postContainmentChecks: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'containmentStrategy',
    'estimatedDowntimeRisk',
    'riskWarnings',
    'commands',
    'nginxOrConfigPatch',
    'postContainmentChecks',
  ],
};

const reporterSchema = {
  type: 'object',
  properties: {
    reportId: { type: 'string' },
    executiveSummary: { type: 'string' },
    businessImpact: { type: 'string' },
    complianceNotes: {
      type: 'array',
      items: { type: 'string' },
    },
    timelineSummary: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          time: { type: 'string' },
          event: { type: 'string' },
          actor: { type: 'string' },
        },
        required: ['time', 'event', 'actor'],
      },
    },
    preventionChecklist: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          priority: {
            type: 'string',
            enum: ['Segera (24 Jam)', 'Jangka Pendek (7 Hari)', 'Jangka Panjang (30 Hari)'],
          },
          action: { type: 'string' },
          owner: { type: 'string' },
        },
        required: ['priority', 'action', 'owner'],
      },
    },
    markdownReport: { type: 'string' },
  },
  required: [
    'reportId',
    'executiveSummary',
    'businessImpact',
    'complianceNotes',
    'timelineSummary',
    'preventionChecklist',
    'markdownReport',
  ],
};

function sendSse(res: Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'CyberGuard SOC & AIOps API' });
});

app.post('/api/soc/analyze', async (req: Request, res: Response) => {
  const { rawLog, scenarioLabel } = req.body ?? {};
  if (typeof rawLog !== 'string' || rawLog.trim().length < 10) {
    res.status(400).json({
      error: 'Masukkan minimal beberapa baris log server/jaringan (minimal 10 karakter) untuk dianalisis.',
    });
    return;
  }

  const trimmedLog = rawLog.trim().slice(0, 30000);
  const label = typeof scenarioLabel === 'string' && scenarioLabel.trim() ? scenarioLabel.trim() : 'Log Sistem Kustom';

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  const pipelineStart = Date.now();
  let activeAgent: string | undefined;

  try {
    const ai = getGeminiClient();

    // --- AGEN 1: Log Monitor & Threat Detector ---
    activeAgent = 'detector';
    sendSse(res, {
      type: 'agent_start',
      agent: 'detector',
      label: 'Agen 1: Pemantau Log & Deteksi Ancaman',
      message: 'Memindai log mentah, menyaring false positive, dan mengidentifikasi indikator ancaman kritis...',
    });

    const t1 = Date.now();
    const detectorRes = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Anda adalah Agen 1 (Log Monitor & Threat Detector) dalam sistem CyberGuard Multi-Agent SOC & AIOps. Tugas Anda memindai log server, trafik jaringan, atau alert sistem dengan ketelitian tinggi. Saring aktivitas normal/benign sebagai false positive, klasifikasikan tingkat keparahan (Low/Medium/High/Critical), ekstrak indikator ancaman konkret (IP, endpoint, user, payload, proses, atau metrik) persis seperti yang tertulis pada log tanpa mengarang IP baru. Gunakan Bahasa Indonesia profesional dan ringkas untuk seluruh narasi.',
        input: `Skenario: ${label}\n\nLog Sistem Mentah:\n\`\`\`\n${trimmedLog}\n\`\`\`\n\nLakukan triase deteksi ancaman dan kembalikan hasil dalam JSON terstruktur sesuai skema.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: detectorSchema,
        },
        store: false,
      })
    );

    if (clientClosed) return;
    const detectorData = parseJsonSafe<Record<string, unknown>>(
      detectorRes.output_text,
      'Agen 1 (Deteksi Ancaman)'
    );
    sendSse(res, {
      type: 'agent_complete',
      agent: 'detector',
      durationMs: Date.now() - t1,
      data: detectorData,
    });

    // --- AGEN 2: Root Cause & Forensic Analyst ---
    activeAgent = 'forensic';
    sendSse(res, {
      type: 'agent_start',
      agent: 'forensic',
      label: 'Agen 2: Analis Forensik & Akar Masalah',
      message: 'Menyusun kronologi insiden, memetakan teknik MITRE ATT&CK, dan memetakan aset terdampak...',
    });

    const t2 = Date.now();
    const forensicRes = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Anda adalah Agen 2 (Root Cause & Forensic Analyst) dalam sistem CyberGuard Multi-Agent SOC & AIOps. Berdasarkan temuan Agen 1 dan log asli, susun analisis akar masalah (Root Cause Analysis), kronologi serangan/gangguan berurutan dengan timestamp asli dari log, pemetaan kerangka MITRE ATT&CK yang akurat (taktik, technique ID seperti T1110, T1190, T1498, dsb. jika relevan secara keamanan), serta daftar layanan/database/host yang terdampak dan estimasi blast radius. Gunakan Bahasa Indonesia yang tajam, teknis, dan terstruktur.',
        input: `Skenario: ${label}\n\nTemuan Agen 1 (Deteksi):\n${JSON.stringify(detectorData, null, 2)}\n\nLog Asli:\n\`\`\`\n${trimmedLog}\n\`\`\`\n\nLakukan analisis forensik dan akar masalah secara mendalam.`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: forensicSchema,
        },
        store: false,
      })
    );

    if (clientClosed) return;
    const forensicData = parseJsonSafe<Record<string, unknown>>(
      forensicRes.output_text,
      'Agen 2 (Analis Forensik)'
    );
    sendSse(res, {
      type: 'agent_complete',
      agent: 'forensic',
      durationMs: Date.now() - t2,
      data: forensicData,
    });

    // --- AGEN 3: Automated Remediation & Playbook Engineer ---
    activeAgent = 'remediation';
    sendSse(res, {
      type: 'agent_start',
      agent: 'remediation',
      label: 'Agen 3: Agen Eksekutor & Mitigasi',
      message: 'Menyusun playbook containment, aturan firewall, patch konfigurasi, dan peringatan risiko...',
    });

    const t3 = Date.now();
    const remediationRes = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Anda adalah Agen 3 (Automated Remediation & Playbook Engineer) dalam sistem CyberGuard Multi-Agent SOC & AIOps. Susun 3 sampai 5 langkah mitigasi darurat (Containment) teknis yang aman, realistis, dan siap dijalankan di Linux/Nginx/firewall/database berdasarkan analisis Agen 1 & Agen 2. Setiap perintah harus memakai IP/port/endpoint/service nyata dari log, dilengkapi rollbackCommand, verificationCommand, tingkat risiko (Rendah/Sedang/Tinggi), serta peringatan risiko sebelum eksekusi. Sertakan nginxOrConfigPatch bila relevan (atau string kosong jika tidak relevan). Gunakan Bahasa Indonesia untuk penjelasan.',
        input: `Skenario: ${label}\n\nTemuan Agen 1:\n${JSON.stringify(detectorData, null, 2)}\n\nAnalisis Agen 2:\n${JSON.stringify(forensicData, null, 2)}\n\nSusun playbook mitigasi teknis siap salin beserta skrip rollback dan peringatan risiko.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: remediationSchema,
        },
        store: false,
      })
    );

    if (clientClosed) return;
    const remediationData = parseJsonSafe<Record<string, unknown>>(
      remediationRes.output_text,
      'Agen 3 (Eksekutor & Mitigasi)'
    );
    sendSse(res, {
      type: 'agent_complete',
      agent: 'remediation',
      durationMs: Date.now() - t3,
      data: remediationData,
    });

    // --- AGEN 4: Incident Reporter & Compliance Auditor ---
    activeAgent = 'reporter';
    sendSse(res, {
      type: 'agent_start',
      agent: 'reporter',
      label: 'Agen 4: Pelapor Insiden & Audit',
      message: 'Menyusun Post-Incident Report formal (Markdown), catatan kepatuhan, dan checklist pencegahan ulang...',
    });

    const t4 = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    const reporterRes = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'Anda adalah Agen 4 (Incident Reporter & Compliance Auditor) dalam sistem CyberGuard Multi-Agent SOC & AIOps. Rangkum seluruh hasil kerja Agen 1, Agen 2, dan Agen 3 menjadi Post-Incident Report formal dalam Bahasa Indonesia yang siap dibaca manajemen TI dan auditor keamanan. Sertakan reportId unik (format INC-YYYYMMDD-XXX), ringkasan eksekutif, dampak bisnis, catatan kepatuhan relevan (misal ISO/IEC 27001, NIST CSF, atau UU PDP Indonesia jika ada risiko data pribadi), timeline terstruktur, checklist pencegahan ulang berprioritas, dan laporan lengkap berformat Markdown rapi (heading ##, tabel ringkas, blok kode perintah bila perlu, daftar checkbox - [ ]).',
        input: `Tanggal Laporan: ${todayStr}\nSkenario: ${label}\n\nHasil Agen 1 (Deteksi):\n${JSON.stringify(detectorData, null, 2)}\n\nHasil Agen 2 (Forensik):\n${JSON.stringify(forensicData, null, 2)}\n\nHasil Agen 3 (Mitigasi):\n${JSON.stringify(remediationData, null, 2)}\n\nSusun laporan pasca-insiden lengkap dan audit kepatuhan.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: reporterSchema,
        },
        store: false,
      })
    );

    if (clientClosed) return;
    const reporterData = parseJsonSafe<Record<string, unknown>>(
      reporterRes.output_text,
      'Agen 4 (Pelapor Insiden & Audit)'
    );
    sendSse(res, {
      type: 'agent_complete',
      agent: 'reporter',
      durationMs: Date.now() - t4,
      data: reporterData,
    });

    sendSse(res, {
      type: 'pipeline_complete',
      totalDurationMs: Date.now() - pipelineStart,
    });
    res.end();
  } catch (error) {
    if (clientClosed) return;
    const formatted = formatGeminiError(error);
    sendSse(res, {
      type: 'error',
      agent: activeAgent,
      message: formatted.message,
      code: formatted.code,
    });
    res.end();
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname);
  const rootDistPath = path.resolve(__dirname, 'dist');
  const staticDir =
    fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : fs.existsSync(path.join(rootDistPath, 'index.html'))
        ? rootDistPath
        : null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (staticDir) {
    app.use(express.static(staticDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CyberGuard SOC server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
