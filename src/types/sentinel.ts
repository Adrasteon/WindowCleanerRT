export type ProcessCategory =
  | "telemetry_bloat"
  | "game_launcher"
  | "updater"
  | "hardware_helper"
  | "core_os"
  | "user_app"
  | "malware_suspicious"
  | "unknown";

export type RiskLevel = "safe" | "low" | "medium" | "high" | "critical" | "unknown";

export type ExecutionMode = "default" | "gaming" | "coding" | "render";

export type PolicyAction =
  | "ignore"
  | "audit_only"
  | "suspend"
  | "demote_io_cpu"
  | "terminate";

export type PolicyVerdict =
  | "IGNORE"
  | "AUDIT_ONLY"
  | "SUSPEND"
  | "DEMOTE_IO_CPU"
  | "TERMINATE";

export type UserOverride = "none" | "always_allow" | "always_suspend" | "always_kill";

export type SignatureMethod = "embedded" | "catalog" | "unsigned" | "kernel";

export type ProcessRuntimeState = "running" | "suspended" | "demoted" | "terminated";

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface ProcessSnapshot {
  pid: number;
  name: string;
  exePath: string;
  normalizedPath: string;
  cmdline: string[];
  parentProcess: string;
  ppid: number;
  cpuPercent: number;
  memoryMb: number;
  ioBytesDelta: number;
  sha256Hash: string;
  isSigned: boolean;
  isMicrosoftSigned: boolean;
  signatureMethod: SignatureMethod;
  publisherName: string;
  isFalseIdle: boolean;
  falseIdleReasons: string[];
  serviceName: string | null;
  runtimeState: ProcessRuntimeState;
}

export interface ProcessProfile {
  sha256Hash: string;
  executableName: string;
  normalizedPath: string;
  publisherName: string;
  isAuthenticodeSigned: boolean;
  category: ProcessCategory;
  riskLevel: RiskLevel;
  safeToSuspend: boolean;
  safeToKill: boolean;
  respawnWatchdogService: string | null;
  summary: string;
  sourceUrls: GroundingSource[];
  userOverride: UserOverride;
  updatedAt: string;
}

export interface AuditLogEntry {
  logId: string;
  timestamp: string;
  pid: number;
  executableName: string;
  sha256Hash: string;
  actionTaken: string;
  recommendedAction: PolicyVerdict;
  cpuPercentBefore: number;
  memoryMbReclaimed: number;
  executionMode: ExecutionMode;
  userApproved: 0 | 1 | -1; // 0=Pending, 1=Approved, -1=Rejected
  reason: string;
}

export interface ModePolicySet {
  telemetry_bloat: PolicyAction;
  game_launchers: PolicyAction;
  updaters: PolicyAction;
  hardware_helpers: PolicyAction;
}

export type ThemePreference = "dark" | "light" | "system";

export interface PolicyConfig {
  activeMode: ExecutionMode;
  auditOnly: boolean;
  pollIntervalSeconds: number;
  aiTriageEnabled: boolean;
  autoTriageBatchSize: number;
  targetIdleCpuPercent: number;
  targetIdleRamPercent: number;
  falseIdlenessIoThresholdBytes: number;
  hydraAvoidanceEnabled: boolean;
  resumeOnExit: boolean;
  theme: ThemePreference;
  autostartAtBoot: boolean;
  startMinimizedToTray: boolean;
  requireUacElevation: boolean;
  trayNotificationsEnabled: boolean;
  protectedDirectories: string[];
  protectedExecutables: string[];
  policies: Record<ExecutionMode, ModePolicySet>;
}

export interface PolicyDecision {
  verdict: PolicyVerdict;
  recommendedVerdict: PolicyVerdict;
  reason: string;
  auditWrapped: boolean;
}

export interface ActionResult {
  success: boolean;
  action: string;
  pid: number;
  message: string;
  blockedBySafety: boolean;
  hydraConvertedToSuspend?: boolean;
}

export interface TelemetryPoint {
  time: string;
  cpuReclaimedPct: number;
  ramReclaimedMb: number;
  event: string;
  mode: ExecutionMode;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  timestamp: string;
  groundingSources?: GroundingSource[];
  modelUsed?: string;
}

export type HelpTopicKind =
  | "setting"
  | "process"
  | "service"
  | "policy"
  | "binary";

export interface HelpTopic {
  id: string;
  kind: HelpTopicKind;
  title: string;
  subtitle?: string;
  prompt: string;
  details?: Record<string, unknown>;
}

