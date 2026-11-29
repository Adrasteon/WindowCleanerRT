# SentinelProc — AI-Assisted Windows Process Manager

SentinelProc is a full-stack web control plane and process triage workbench that combines deterministic Windows process-management guardrails with **Gemini** (`gemini-4-hydrogen` and `gemini-3.1-flash-lite`) and **Google Search Grounding** for out-of-band identification of unfamiliar background executables.

---

## Architecture Overview

SentinelProc implements a three-tier **Muscle / Memory / Brain** architecture:

1. **The Muscle — Deterministic Policy & Safety Engine (`src/engine/sentinelEngine.ts`)**
   - **Non-Overridable OS Guardrails**: Blocks suspension or termination on kernel PIDs (`0`, `4`), critical Windows executables (`lsass.exe`, `csrss.exe`, `svchost.exe`, `MsMpEng.exe`, etc.), and Microsoft-signed binaries inside protected system roots (`System32`, `SysWOW64`, `WinSxS`).
   - **False-Idleness Shielding**: Protects processes exhibiting active WASAPI audio playback, established network sockets, foreground GUI/input focus, or active I/O byte deltas from background suspension.
   - **SCM Hydra Avoidance**: Detects Windows Service Control Manager (`SCM`) service ownership and automatically converts hard termination requests into `NtSuspendProcess` thread suspension when enabled so watchdog services do not trigger respawn loops.
   - **7-Step Deterministic Evaluator**: Evaluates every process against hardcoded protections, SHA-256 profile overrides, false-idleness checks, workload mode rules, and Audit-First wrapping.

2. **The Memory — SHA-256 Binary Cache, Policy Matrix & Preferences (`src/data/initialProcesses.ts`, `src/components/BinaryCacheView.tsx`, `src/components/PolicyMatrixView.tsx`, `src/components/SettingsView.tsx`)**
   - Stores executable classifications, safety flags (`safeToSuspend`, `safeToKill`), watchdog service names, and clickable Google Search Grounding reference URLs indexed by SHA-256 digest.
   - Supports per-binary persistent overrides (`none`, `always_allow`, `always_suspend`, `always_kill`).
   - Provides a live policy matrix across four workload modes (`default`, `gaming`, `coding`, `render`), persists user configuration in browser `localStorage` (`sentinelproc_config_v1`), and generates an exportable `preferences.toml` configuration.

3. **The Brain — Server-Side Gemini Triage & Multi-Turn Advisor (`server.ts`, `src/components/ProcessAdvisorView.tsx`)**
   - **Batch Process Triage (`POST /api/triage`)**: Classifies unseen executables using `gemini-4-hydrogen` with Google Search Grounding and structured JSON output (with automatic two-step grounded research fallback and exponential backoff).
   - **Interactive AI Advisor (`POST /api/chat`)**: Multi-turn chat interface grounded in live workbench telemetry (PIDs, paths, Authenticode status, SCM services, and false-idleness flags) with switchable **Grounded (`gemini-4-hydrogen` + Search)** and **Fast (`gemini-3.1-flash-lite`)** modes.

---

## Core Views & Usage

- **Top Navigation Bar (`TopBar`)**:
  - Switch across workspace sections, run **Triage Unknowns** on unclassified binaries directly from the header, or click the **Settings** gear icon to open application preferences.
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
- **AI Advisor & Contextual `?` Help System (`ProcessAdvisorView`, `HelpChatDrawer`, `HelpTrigger`)**:
  - Ask multi-turn questions about any running executable, select processes from the live sidebar to inspect them, switch between Grounded and Fast response modes, and apply recommended actions directly.
  - Click any **`?`** icon across **Settings**, **Audit Queue** (including **Telemetry Charts**), **Live Processes** (rows, Authenticode, SCM Service Owner, False-Idleness), **Policy Matrix**, or **Binary Cache** to open the contextual help drawer, automatically prompt Gemini with the selected item's live state, and continue multi-turn chat on that setting, process, or service.
  - The Advisor is also aware of live Settings, `preferences.toml` mappings, and Electron Windows desktop packaging/runtime state (`desktopRuntime`).
- **Settings (`SettingsView` via Settings Gear Icon)**:
  - **Appearance & Theme**: Switch between **Light**, **Dark**, and **System** themes (automatically tracks OS `prefers-color-scheme`) and toggle desktop tray notifications.
  - **System Integration & Boot**: Configure autostart at Windows boot, start minimized to system tray, and UAC Administrator elevation on launch.
  - **Telemetry & Idle Thresholds**: Tune telemetry polling rate (`1s–30s`), target CPU % at idle (`0.5%–25%`), target RAM % at idle (`20%–95%`), and false-idleness I/O byte delta threshold (`1,024–65,536 B`).
  - **Policy Engine & AI Triage**: Set default workload mode, AI triage batch size, Audit-First mode, background AI triage, SCM Hydra avoidance, and automatic resume on exit.
  - **Protected Lists & Persistence**: Add/remove protected directories and executables, save settings to `localStorage`, export `preferences.toml`, or restore defaults.

---

## Project Structure

```text
.
├── .env.example                 # Environment variable template (GEMINI_API_KEY, APP_URL)
├── electron-builder.yml         # Windows NSIS & portable installer configuration
├── index.html                   # HTML entry point & Google Fonts / OpenGraph metadata
├── LICENSE                      # MIT License
├── metadata.json                # Applet metadata & server-side Gemini capability declaration
├── package.json                 # Scripts & dependencies
├── README.md                    # Project documentation
├── server.ts                    # Express server, Vite middleware, /api/triage & /api/chat
├── tsconfig.electron.json       # TypeScript configuration for Electron main/preload
├── tsconfig.json                # TypeScript configuration for React & server
├── vite.config.ts               # Vite + Tailwind CSS v4 configuration
├── electron/
│   ├── main.ts                  # Electron main process, embedded server, tray & autostart IPC
│   ├── preload.ts               # Context-isolated preload IPC bridge (window.sentinelDesktop)
│   └── resources/               # Windows application icon (.ico), PNG, and tray icon
├── scripts/
│   ├── build-electron.mjs       # Bundles electron/main.ts & preload.ts with esbuild
│   └── generate-win-icon.mjs    # Generates multi-size Windows icon assets
└── src/
    ├── App.tsx                  # Root state, theme sync, localStorage persistence & scan loop
    ├── index.css                # Tailwind CSS v4 entry & custom dark variant
    ├── main.tsx                 # React 19 mount entry
    ├── types/
    │   ├── desktop.d.ts         # Electron preload window.sentinelDesktop types
    │   └── sentinel.ts          # Core telemetry, profile, audit, and PolicyConfig types
    ├── data/
    │   └── initialProcesses.ts  # Baseline Windows process snapshots, cache & policy defaults
    ├── engine/
    │   └── sentinelEngine.ts    # Guardrails, 7-step policy evaluator, controller & TOML generator
    └── components/
        ├── AuditDashboardView.tsx
        ├── BinaryCacheView.tsx
        ├── FormattedMessageBody.tsx
        ├── HelpChatDrawer.tsx
        ├── HelpTrigger.tsx
        ├── LiveProcessesView.tsx
        ├── PolicyMatrixView.tsx
        ├── ProcessAdvisorView.tsx
        ├── SettingsView.tsx
        ├── TelemetryCharts.tsx
        └── TopBar.tsx
```

---

## Configuration (`preferences.toml`)

SentinelProc exports a structured `preferences.toml` schema from both **Policy Matrix** and **Settings**, organized into five sections:

- `[general]` — `active_mode`, `audit_only`, `poll_interval_seconds`, `ai_triage_enabled`, `auto_triage_batch_size`
- `[thresholds]` — `target_idle_cpu_percent`, `target_idle_ram_percent`, `false_idleness_io_threshold_bytes`
- `[system]` — `theme`, `autostart_at_boot`, `start_minimized_to_tray`, `require_uac_elevation`, `tray_notifications_enabled`, `hydra_avoidance_enabled`, `resume_on_exit`
- `[safety]` — `protected_directories`, `protected_executables`
- `[policies.<mode>]` — Per-category actions for `default`, `gaming`, `coding`, and `render`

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

4. Type-check (`tsconfig.json` & `tsconfig.electron.json`), build, and run in production mode:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

### Windows Desktop App & Installer (`electron-builder`)

SentinelProc includes an Electron wrapper (`electron/main.ts` + `electron/preload.ts`) and `electron-builder.yml` configured with UAC elevation (`requestedExecutionLevel: requireAdministrator`), Windows system tray support, and boot autostart integration:

- **Desktop IPC & Security**: `electron/preload.ts` exposes a context-isolated, sandboxed `window.sentinelDesktop` bridge (`getRuntimeInfo`, `syncSettings`, `notify`, `minimizeToTray`). External links are validated to `http:` / `https:` before opening in the OS browser, and the embedded Express server binds exclusively to `127.0.0.1` on an ephemeral local port.
- **Automatic Settings Sync**: Toggling **Autostart at Boot**, **Start Minimized to System Tray**, or **Desktop Tray Notifications** in **Settings** immediately syncs with Electron (`app.setLoginItemSettings` with `--minimized` launch flags and native tray notifications).

1. Build the frontend, compile the Electron main/preload bundles (`npm run build:electron`), and launch the desktop preview:
   ```bash
   npm run desktop:preview
   ```

2. Build the Windows NSIS setup wizard (`SentinelProc-1.0.0-x64-nsis.exe`) and portable executable in `release/`:
   ```bash
   npm run dist:win
   ```
   *(Use `npm run dist:win:dir` to generate an unpacked Windows application directory without packaging the installer, or `npm run clean` to clear `dist/`, `dist-electron/`, and `release/`.)*

3. For installed Windows builds, set `GEMINI_API_KEY` either as a Windows environment variable or inside `%APPDATA%\SentinelProc\.env`.

4. *(Optional)* Regenerate the multi-resolution Windows `.ico` and tray `.png` assets:
   ```bash
   node scripts/generate-win-icon.mjs
   ```

### Server API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server readiness, Gemini configuration status, and active model ID. |
| `POST` | `/api/triage` | Accepts `{ processes: [...] }` (up to 5 binaries) and returns structured verdicts + Google Search Grounding sources. |
| `POST` | `/api/chat` | Accepts multi-turn `{ messages, context, speedMode }` and returns grounded process identification and action recommendations. |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (dual light/dark/system theme), Recharts, Lucide React
- **Backend**: Express, `tsx`, `@google/genai` SDK
- **Desktop Packaging**: Electron, `electron-builder` (Windows NSIS & Portable), `esbuild`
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
