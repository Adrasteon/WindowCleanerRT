import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = "gemini-4-hydrogen";

const TRIAGE_SYSTEM_INSTRUCTION = `You are a Windows OS internals and cybersecurity analyst triaging unknown Windows background processes.
For each binary provided (name, path, command-line, parent process, publisher, SHA-256 hash):
1. Identify the exact parent software and vendor using Google Search when the binary is obscure or unfamiliar.
2. Classify it strictly into one of:
   - 'telemetry_bloat': background diagnostics, crash reporters, analytics, marketing helpers.
   - 'game_launcher': Steam, Epic, Battle.net, Riot, EA, Ubisoft launcher helpers.
   - 'updater': background software update daemons (Adobe, Chrome/Edge updaters, etc.).
   - 'hardware_helper': GPU/motherboard/peripheral utilities (RGB, audio control, fan helpers).
   - 'core_os': essential Windows OS components, security tools, drivers.
   - 'user_app': primary user-facing productivity, browser, IDE, media, or game binaries.
   - 'malware_suspicious': potentially unwanted or suspicious executables.
3. Be conservative about OS stability: if unsure whether suspending or killing breaks user software or triggers a watchdog respawn, set safe_to_kill=false and note the watchdog service if known.
4. Return a valid JSON object matching the requested schema.`;

const TRIAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    verdicts: {
      type: Type.ARRAY,
      description: "List of triage verdicts for each requested unknown executable process.",
      items: {
        type: Type.OBJECT,
        properties: {
          sha256_hash: {
            type: Type.STRING,
            description: "The SHA-256 hash matching the input process query.",
          },
          executable_name: {
            type: Type.STRING,
            description: "The base filename of the executable (e.g., UpdateHelper.exe).",
          },
          vendor_publisher: {
            type: Type.STRING,
            description: "Identified vendor, developer, or software parent entity.",
          },
          category: {
            type: Type.STRING,
            description:
              "One of: telemetry_bloat, game_launcher, updater, hardware_helper, core_os, user_app, malware_suspicious.",
          },
          risk_level: {
            type: Type.STRING,
            description: "One of: safe, low, medium, high, critical.",
          },
          safe_to_suspend: {
            type: Type.BOOLEAN,
            description:
              "True if process can be suspended via NtSuspendProcess without breaking active user workflows.",
          },
          safe_to_kill: {
            type: Type.BOOLEAN,
            description:
              "True if process can be safely terminated without causing data loss, service crashes, or system destabilization.",
          },
          respawn_watchdog_service: {
            type: Type.STRING,
            description:
              "Name of associated Windows Service or Task Scheduler job that automatically restarts this executable, or empty string if none.",
          },
          summary: {
            type: Type.STRING,
            description:
              "Concise 1-2 sentence description explaining process purpose, parent application, and operational recommendation.",
          },
        },
        required: [
          "sha256_hash",
          "executable_name",
          "vendor_publisher",
          "category",
          "risk_level",
          "safe_to_suspend",
          "safe_to_kill",
          "summary",
        ],
      },
    },
  },
  required: ["verdicts"],
};

interface TriageProcessInput {
  sha256_hash: string;
  executable_name: string;
  exe_path: string;
  cmdline: string[];
  parent_process: string;
  publisher_name?: string;
  is_authenticode_signed?: boolean;
}

interface GroundingSource {
  uri: string;
  title: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function callWithBackoff<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let delayMs = 1200;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : undefined;
      if ((status === 429 || (status !== undefined && status >= 500)) && attempt < maxRetries) {
        const jitter = Math.floor(Math.random() * 400);
        await new Promise((r) => setTimeout(r, delayMs + jitter));
        delayMs *= 2;
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const sources: GroundingSource[] = [];
  const seen = new Set<string>();
  try {
    const candidates = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })?.candidates;
    if (!Array.isArray(candidates)) return sources;
    for (const candidate of candidates) {
      const chunks = candidate?.groundingMetadata?.groundingChunks;
      if (!Array.isArray(chunks)) continue;
      for (const chunk of chunks) {
        const uri = chunk?.web?.uri;
        if (uri && !seen.has(uri)) {
          seen.add(uri);
          sources.push({
            uri,
            title: chunk?.web?.title || uri,
          });
        }
      }
    }
  } catch {
    // Ignore malformed metadata
  }
  return sources.slice(0, 8);
}

function parseJsonResponse(text: string | undefined): { verdicts: Array<Record<string, unknown>> } {
  const raw = (text || "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const jsonText = fenced ? fenced[1] : raw;
  const parsed = JSON.parse(jsonText);
  if (parsed && Array.isArray(parsed.verdicts)) {
    return parsed;
  }
  if (Array.isArray(parsed)) {
    return { verdicts: parsed };
  }
  return { verdicts: [] };
}

const ADVISOR_SYSTEM_INSTRUCTION = `You are SentinelProc Advisor, a Windows OS internals and process-management specialist embedded inside the SentinelProc workbench.
Your role is to help the user identify unknown Windows executables, interpret Authenticode signatures, understand false-idleness protections (WASAPI audio, active sockets, GUI input focus, I/O deltas), avoid Windows Service "Hydra" respawn loops, and recommend safe deterministic actions:
- IGNORE (keep running untouched; mandatory for Core OS / Microsoft-signed system binaries or active user apps)
- DEMOTE_IO_CPU (lower CPU priority to BELOW_NORMAL and I/O priority to Low without freezing threads)
- SUSPEND (freeze threads safely via NtSuspendProcess; preferred over kill for SCM service-managed helpers)
- TERMINATE (stop standalone background bloat/updaters when safe_to_kill is true and no watchdog service exists)
- User Overrides: always_allow, always_suspend, always_kill

Guidelines:
1. Ground obscure Windows filenames, paths, and services via Google Search when helpful.
2. Reference specific PIDs, executable names, SHA-256 prefixes, false-idleness reasons, and service names from the provided live telemetry context when answering.
3. Be conservative about OS stability: never recommend killing critical Windows binaries (lsass.exe, csrss.exe, svchost.exe, MsMpEng.exe) or processes actively playing WASAPI audio or holding foreground input focus.
4. Keep answers structured, concise, and actionable with clear recommended next steps.`;

interface ChatTurnInput {
  role: "user" | "model";
  text: string;
}

interface ChatTelemetryContext {
  activeMode?: string;
  auditOnly?: boolean;
  processes?: Array<{
    pid: number;
    name: string;
    exePath: string;
    category: string;
    riskLevel: string;
    isSigned: boolean;
    signatureMethod: string;
    serviceName: string | null;
    isFalseIdle: boolean;
    falseIdleReasons: string[];
    cpuPercent: number;
    memoryMb: number;
    runtimeState: string;
    verdict: string;
  }>;
}

async function runAdvisorChat(
  messages: ChatTurnInput[],
  context: ChatTelemetryContext | undefined,
  speedMode: "balanced" | "fast" = "balanced"
) {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error("GEMINI_API_KEY is not configured on the server.") as Error & {
      statusCode?: number;
    };
    err.statusCode = 503;
    throw err;
  }

  const selectedModel = speedMode === "fast" ? "gemini-3.1-flash-lite" : MODEL_ID;

  const contextBlock = context
    ? `\n\nCURRENT WORKBENCH TELEMETRY SNAPSHOT:\n${JSON.stringify(context, null, 2)}`
    : "";

  const contents = messages.map((m) => ({
    role: m.role,
    parts: [{ text: m.text }],
  }));

  const response = await callWithBackoff(() =>
    ai.models.generateContent({
      model: selectedModel,
      contents,
      config: {
        systemInstruction: `${ADVISOR_SYSTEM_INSTRUCTION}${contextBlock}`,
        ...(selectedModel === MODEL_ID ? { tools: [{ googleSearch: {} }] } : {}),
      },
    })
  );

  const reply = (response.text || "").trim();
  const groundingSources = extractGroundingSources(response);
  return { reply, groundingSources, model: selectedModel };
}

async function runProcessTriage(processes: TriageProcessInput[]) {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error("GEMINI_API_KEY is not configured on the server.") as Error & {
      statusCode?: number;
    };
    err.statusCode = 503;
    throw err;
  }

  const batch = processes.slice(0, 5).map((p) => ({
    sha256_hash: p.sha256_hash,
    executable_name: p.executable_name,
    exe_path: p.exe_path,
    cmdline: (p.cmdline || []).slice(0, 8),
    parent_process: p.parent_process || "",
    publisher_hint: p.publisher_name || "",
    is_authenticode_signed: Boolean(p.is_authenticode_signed),
  }));

  const prompt = `Analyze and triage the following unknown Windows processes. Verify obscure filenames and paths via Google Search before classifying.\n\nPROCESSES_JSON:\n${JSON.stringify(batch, null, 2)}`;

  // Primary attempt: Google Search Grounding + Structured JSON Schema
  try {
    const response = await callWithBackoff(() =>
      ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          systemInstruction: TRIAGE_SYSTEM_INSTRUCTION,
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json",
          responseSchema: TRIAGE_RESPONSE_SCHEMA,
        },
      })
    );

    const sources = extractGroundingSources(response);
    const parsed = parseJsonResponse(response.text);
    return { verdicts: parsed.verdicts, groundingSources: sources };
  } catch (primaryErr: unknown) {
    const msg = primaryErr instanceof Error ? primaryErr.message.toLowerCase() : "";
    const status =
      typeof primaryErr === "object" && primaryErr !== null && "status" in primaryErr
        ? Number((primaryErr as { status?: unknown }).status)
        : undefined;

    // Two-step fallback if endpoint rejects combined search grounding + JSON schema
    if (status === 400 || msg.includes("controlled generation") || msg.includes("response_mime_type") || msg.includes("schema")) {
      const researchResp = await callWithBackoff(() =>
        ai.models.generateContent({
          model: MODEL_ID,
          contents: prompt,
          config: {
            systemInstruction: TRIAGE_SYSTEM_INSTRUCTION,
            tools: [{ googleSearch: {} }],
          },
        })
      );

      const sources = extractGroundingSources(researchResp);
      const researchText = researchResp.text || "";
      if (!researchText) {
        return { verdicts: [], groundingSources: sources };
      }

      const structuredResp = await callWithBackoff(() =>
        ai.models.generateContent({
          model: MODEL_ID,
          contents: `Convert the following process triage findings into the exact JSON schema. Preserve every sha256_hash and executable_name verbatim.\n\nFINDINGS:\n${researchText}`,
          config: {
            responseMimeType: "application/json",
            responseSchema: TRIAGE_RESPONSE_SCHEMA,
          },
        })
      );

      const parsed = parseJsonResponse(structuredResp.text);
      return { verdicts: parsed.verdicts, groundingSources: sources };
    }

    throw primaryErr;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    const configured = Boolean(getGeminiClient());
    res.json({ ok: true, geminiConfigured: configured, model: MODEL_ID });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const messages = req.body?.messages;
      const context = req.body?.context;
      const speedMode = req.body?.speedMode === "fast" ? "fast" : "balanced";

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: "Request body must include a non-empty 'messages' array." });
        return;
      }

      const sanitized = messages
        .filter(
          (m): m is ChatTurnInput =>
            Boolean(m) &&
            (m.role === "user" || m.role === "model") &&
            typeof m.text === "string" &&
            m.text.trim().length > 0
        )
        .slice(-20);

      if (sanitized.length === 0) {
        res.status(400).json({ error: "No valid chat messages provided." });
        return;
      }

      const result = await runAdvisorChat(sanitized, context, speedMode);
      res.json(result);
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 500;
      const message = err instanceof Error ? err.message : "Failed to run Gemini process advisor.";
      res.status(Number.isFinite(statusCode) && statusCode >= 400 ? statusCode : 500).json({
        error: message,
      });
    }
  });

  app.post("/api/triage", async (req, res) => {
    try {
      const processes = req.body?.processes;
      if (!Array.isArray(processes) || processes.length === 0) {
        res.status(400).json({ error: "Request body must include a non-empty 'processes' array." });
        return;
      }

      const result = await runProcessTriage(processes);
      res.json(result);
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 500;
      const message = err instanceof Error ? err.message : "Failed to run Gemini process triage.";
      res.status(Number.isFinite(statusCode) && statusCode >= 400 ? statusCode : 500).json({
        error: message,
      });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SentinelProc server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start SentinelProc server:", err);
  process.exit(1);
});
