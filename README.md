# SentinelProc — AI-Assisted Windows Process Manager

SentinelProc is a full-stack web control plane and process triage workbench that combines deterministic Windows process-management guardrails with **Gemini** (`gemini-4-hydrogen` and `gemini-3.1-flash-lite`) and **Google Search Grounding** for out-of-band identification of unfamiliar background executables.

## Architecture Overview

SentinelProc implements a three-tier **Muscle / Memory / Brain** architecture:

1. **The Muscle — Deterministic Policy & Safety Engine (`src/engine/sentinelEngine.ts`)**
   - **Non-Overridable OS Guardrails**: Blocks suspension or termination on kernel PIDs (`0`, `4`), critical Windows executables (`lsass.exe`, `csrss.exe`, `svchost.exe`, `MsMpEng.exe`, etc.), and Microsoft-signed binaries inside protected system roots (`System32`, `SysWOW64`, `WinSxS`).
   - **False-Idleness Shielding**: Protects processes exhibiting active WASAPI audio playback, established network sockets, foreground GUI/input focus, or active I/O deltas from background suspension.
   - **SCM Hydra Avoidance**: Detects Windows Service Control Manager (`SCM`) service ownership and automatically converts hard termination requests into thread suspension so watchdog services do not trigger respawn loops.
   - **7-Step Deterministic Evaluator**: Evaluates every process against hardcoded protections, SHA-256 profile overrides, false-idleness checks, workload mode rules, and Audit-First wrapping.

2. **The Memory — SHA-256 Binary Cache & Policy Configuration (`src/data/initialProcesses.ts`, `src/components/BinaryCacheView.tsx`, `src/components/PolicyMatrixView.tsx`)**
   - Stores executable classifications, safety flags (`safeToSuspend`, `safeToKill`), watchdog service names, and clickable Google Search Grounding reference URLs indexed by SHA-256 digest.
   - Supports per-binary persistent overrides (`none`, `always_allow`, `always_suspend`, `always_kill`).
   - Provides a live policy matrix across four workload modes (`default`, `gaming`, `coding`, `render`) and generates an exportable `preferences.toml` configuration.

3. **The Brain — Server-Side Gemini Triage & Multi-Turn Advisor (`server.ts`, `src/components/ProcessAdvisorView.tsx`)**
   - **Batch Process Triage (`POST /api/triage`)**: Classifies unseen executables using `gemini-4-hydrogen` with Google Search Grounding and structured JSON output (with automatic two-step grounded research fallback and exponential backoff).
   - **Interactive AI Advisor (`POST /api/chat`)**: Multi-turn chat interface grounded in live workbench telemetry (PIDs, paths, Authenticode status, SCM services, and false-idleness flags) with switchable **Grounded (`gemini-4-hydrogen` + Search)** and **Fast (`gemini-3.1-flash-lite`)** modes.

---

## Core Views & Usage

- **Audit Queue (`AuditDashboardView`)**:
  - Switch workload modes (`Default`, `Gaming`, `Coding`, `Render`), toggle **Audit-First Mode**, trigger **Run Policy Scan**, or execute the emergency **Resume All** override.
  - Monitor cumulative **CPU Overhead Mitigated (%)** and **RAM Usage Reclaimed (MB)** over time via **Telemetry Charts** (`src/components/TelemetryCharts.tsx`), supporting both **Split Charts** and **Combined Overlay** `AreaChart` views.
  - Review pending recommendations with grounded references and click **Approve**, **Always Suspend**, or **Allow List**.
- **Live Processes (`LiveProcessesView`)**:
  - Search and filter processes (`All Active`, `Unclassified`, `False-Idle Shielded`, `OS Protected`, `Suspended`).
  - Inspect full paths, command lines, SHA-256 digests, and false-idleness reasons in the inspector panel, or submit a custom Windows binary for live Gemini triage.
  - Execute `Suspend`, `Resume`, `Demote I/O`, or `Terminate` actions directly (subject to OS safety guardrails and Hydra avoidance) or click **Ask Advisor** to analyze a selected process in chat.
- **Binary Cache (`BinaryCacheView`)**:
  - Browse cached SHA-256 binary profiles, review grounded sources, and adjust per-hash user overrides.
- **Policy Matrix (`PolicyMatrixView`)**:
  - Customize per-category actions (`ignore`, `audit_only`, `demote_io_cpu`, `suspend`, `terminate`) across every workload mode, adjust poll intervals, and copy or download `preferences.toml`.
- **AI Advisor (`ProcessAdvisorView`)**:
  - Ask multi-turn questions about any running executable, select processes from the live sidebar to inspect them, and apply recommended actions directly.

---

## Getting Started

### Prerequisites

- **Node.js** 20+ (with `npm`)
- A **Gemini API Key** configured in your environment (`GEMINI_API_KEY`)

### Installation & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (copy `.env.example` to `.env` and set `GEMINI_API_KEY`):
   ```bash
   cp .env.example .env
   ```

3. Start the full-stack Express + Vite development server on port `3000`:
   ```bash
   npm run dev
   ```

4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```

### Server API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server readiness and Gemini configuration status. |
| `POST` | `/api/triage` | Accepts `{ processes: [...] }` (up to 5 binaries) and returns structured verdicts + Google Search Grounding sources. |
| `POST` | `/api/chat` | Accepts multi-turn `{ messages, context, speedMode }` and returns grounded process identification and action recommendations. |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Express, `tsx`, `@google/genai` SDK
- **Build & Tooling**: Vite 8, TypeScript

---

## License

This project is licensed under the **MIT License**. See the [`LICENSE`](./LICENSE) file for the full text.

```text
MIT License

Copyright (c) 2026 SentinelProc Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
