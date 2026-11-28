import React, { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TelemetryPoint } from "../types/sentinel";

interface TelemetryChartsProps {
  history: TelemetryPoint[];
}

type ChartLayoutMode = "split" | "combined";

interface CustomTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  payload?: TelemetryPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}

const TelemetryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-1.5">
        <span className="font-mono tabular-nums font-medium text-slate-200">
          {label}
        </span>
        <span className="text-slate-400">Mode: {point.mode}</span>
      </div>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-6">
          <span className="text-sky-400">CPU Reclaimed</span>
          <span className="font-mono tabular-nums font-semibold text-slate-100">
            {point.cpuReclaimedPct.toFixed(1)} %
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-emerald-400">RAM Reclaimed</span>
          <span className="font-mono tabular-nums font-semibold text-slate-100">
            {point.ramReclaimedMb.toFixed(1)} MB
          </span>
        </div>
      </div>
      <p className="mt-2 max-w-[240px] border-t border-slate-800 pt-1.5 text-[11px] leading-snug text-slate-400">
        {point.event}
      </p>
    </div>
  );
};

export const TelemetryCharts: React.FC<TelemetryChartsProps> = ({ history }) => {
  const [layoutMode, setLayoutMode] = useState<ChartLayoutMode>("split");

  const latest = history[history.length - 1];
  const peakCpu = history.reduce((m, p) => Math.max(m, p.cpuReclaimedPct), 0);
  const peakRam = history.reduce((m, p) => Math.max(m, p.ramReclaimedMb), 0);

  return (
    <section aria-labelledby="telemetry-charts-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="telemetry-charts-heading"
            className="text-lg font-semibold text-slate-100"
          >
            Telemetry Charts
          </h2>
          <p className="text-xs text-slate-400">
            Cumulative CPU overhead mitigated and memory reclaimed across policy scans
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
            <span>Peak CPU: {peakCpu.toFixed(1)}%</span>
            <span aria-hidden="true">·</span>
            <span>Peak RAM: {peakRam.toFixed(1)} MB</span>
          </div>

          <div
            role="group"
            aria-label="Chart layout"
            className="inline-flex items-center rounded-lg border border-slate-800 bg-[#111827] p-1"
          >
            <button
              type="button"
              onClick={() => setLayoutMode("split")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === "split"
                  ? "bg-slate-800 text-slate-50"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Split Charts
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("combined")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === "combined"
                  ? "bg-slate-800 text-slate-50"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Combined Overlay
            </button>
          </div>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-[#111827] px-6 py-10 text-center text-sm text-slate-400">
          No telemetry samples captured yet. Run a policy scan or approve an audit action to record resource savings over time.
        </div>
      ) : layoutMode === "split" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* CPU Reclaimed Chart */}
          <div className="rounded-lg border border-slate-800 bg-[#111827] p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <h3 className="text-sm font-medium text-slate-200">
                  CPU Percentage Reclaimed
                </h3>
                <p className="text-xs text-slate-400">
                  Mitigated background thread utilization
                </p>
              </div>
              <span className="font-mono text-base font-semibold tabular-nums text-sky-400">
                {(latest?.cpuReclaimedPct ?? 0).toFixed(1)} %
              </span>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={history}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cpuAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    tickLine={false}
                    axisLine={{ stroke: "#1e293b" }}
                  />
                  <YAxis
                    width={46}
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                  />
                  <Tooltip content={<TelemetryTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="cpuReclaimedPct"
                    name="CPU Reclaimed"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    fill="url(#cpuAreaGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* RAM Reclaimed Chart */}
          <div className="rounded-lg border border-slate-800 bg-[#111827] p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <div>
                <h3 className="text-sm font-medium text-slate-200">
                  RAM Usage Reclaimed
                </h3>
                <p className="text-xs text-slate-400">
                  Working set memory freed or suspended
                </p>
              </div>
              <span className="font-mono text-base font-semibold tabular-nums text-emerald-400">
                {(latest?.ramReclaimedMb ?? 0).toFixed(1)} MB
              </span>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={history}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="ramAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    tickLine={false}
                    axisLine={{ stroke: "#1e293b" }}
                  />
                  <YAxis
                    width={52}
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<TelemetryTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="ramReclaimedMb"
                    name="RAM Reclaimed"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#ramAreaGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm font-medium text-slate-200">
              Combined CPU (%) & RAM (MB) Reclamation Timeline
            </div>
            <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="text-sky-400">
                CPU: {(latest?.cpuReclaimedPct ?? 0).toFixed(1)} %
              </span>
              <span className="text-emerald-400">
                RAM: {(latest?.ramReclaimedMb ?? 0).toFixed(1)} MB
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={history}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="combinedCpuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="combinedRamGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="time"
                  stroke="#475569"
                  tick={{ fill: "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                  tickLine={false}
                  axisLine={{ stroke: "#1e293b" }}
                />
                <YAxis
                  yAxisId="cpu"
                  width={46}
                  orientation="left"
                  stroke="#0ea5e9"
                  tick={{ fill: "#38bdf8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                  tickLine={false}
                  axisLine={false}
                  unit="%"
                />
                <YAxis
                  yAxisId="ram"
                  width={68}
                  orientation="right"
                  stroke="#10b981"
                  tick={{ fill: "#34d399", fontSize: 11, fontFamily: "JetBrains Mono, monospace" }}
                  tickLine={false}
                  axisLine={false}
                  unit=" MB"
                />
                <Tooltip content={<TelemetryTooltip />} />
                <Area
                  yAxisId="cpu"
                  type="monotone"
                  dataKey="cpuReclaimedPct"
                  name="CPU Reclaimed (%)"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  fill="url(#combinedCpuGrad)"
                  isAnimationActive={false}
                />
                <Area
                  yAxisId="ram"
                  type="monotone"
                  dataKey="ramReclaimedMb"
                  name="RAM Reclaimed (MB)"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#combinedRamGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
};
