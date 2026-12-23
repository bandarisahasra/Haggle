import type { LeverSavings } from "@/lib/engine";
import { formatUsd } from "@/lib/format";

interface LeverChartProps {
  savings: LeverSavings;
  committedDiscountRate: number;
}

interface BarItem {
  id: string;
  label: string;
  amount: number;
  detail: string;
  fillClass: string;
  pattern?: "striped";
}

export default function LeverChart({
  savings,
  committedDiscountRate,
}: LeverChartProps) {
  const bars: BarItem[] = [
    {
      id: "downgrade",
      label: "Model downgrade",
      amount: savings.downgrade,
      detail: "Switch 100% of traffic to a cheaper eligible model",
      fillClass: "fill-emerald-700",
    },
    {
      id: "routing",
      label: "Smart routing",
      amount: savings.routing,
      detail: "Send easy requests to a smaller rated model",
      fillClass: "fill-teal-600",
    },
    {
      id: "caching",
      label: "Prompt caching",
      amount: savings.caching,
      detail: "Cache repeated system prompts or shared context",
      fillClass: "fill-sky-700",
    },
    {
      id: "batch",
      label: "Batch pricing",
      amount: savings.batch,
      detail: "Discount requests that can wait up to 24 hours",
      fillClass: "fill-indigo-600",
    },
    {
      id: "committed",
      label: `Committed capacity (${Math.round(committedDiscountRate * 100)}%)`,
      amount: savings.committedCapacity,
      detail: "Meterline assumed discount applied separately on top",
      fillClass: "fill-amber-600",
      pattern: "striped",
    },
  ];

  const maxAmount = Math.max(...bars.map((b) => b.amount), 1);
  const totalWithCommitted = bars.reduce((sum, b) => sum + b.amount, 0);

  const chartWidth = 640;
  const labelWidth = 220;
  const valueWidth = 105;
  const barAreaWidth = chartWidth - labelWidth - valueWidth;
  const rowHeight = 46;
  const topPadding = 12;
  const chartHeight = topPadding + bars.length * rowHeight + 12;

  const accessibleSummary = bars
    .map((b) => `${b.label}: ${formatUsd(b.amount)} per month`)
    .join("; ");

  return (
    <figure className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <figcaption className="text-base font-semibold text-zinc-900">
          Monthly savings by lever
        </figcaption>
        <span className="text-xs text-zinc-500">
          Applied sequentially — no double-counting
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          role="img"
          aria-labelledby="lever-chart-title lever-chart-desc"
          className="h-auto w-full min-w-[320px]"
        >
          <title id="lever-chart-title">Monthly savings contribution by lever</title>
          <desc id="lever-chart-desc">{accessibleSummary}</desc>
          <defs>
            <pattern
              id="committed-stripe"
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="8" height="8" fill="#d97706" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#fef3c7" strokeWidth="3" />
            </pattern>
          </defs>

          {bars.map((bar, i) => {
            const y = topPadding + i * rowHeight;
            const barY = y + 10;
            const barHeight = 22;
            const width =
              bar.amount > 0 ? Math.max(4, (bar.amount / maxAmount) * barAreaWidth) : 0;

            return (
              <g key={bar.id}>
                <text
                  x={0}
                  y={barY + 15}
                  className="fill-zinc-800 text-[13px] font-medium"
                >
                  {bar.label}
                </text>
                <rect
                  x={labelWidth}
                  y={barY}
                  width={barAreaWidth}
                  height={barHeight}
                  rx={6}
                  className="fill-zinc-100"
                />
                {bar.id === "committed" && (
                  <line
                    x1={0}
                    y1={y - 1}
                    x2={chartWidth}
                    y2={y - 1}
                    className="stroke-zinc-200"
                    strokeDasharray="4 4"
                  />
                )}
                {width > 0 && (
                  <rect
                    x={labelWidth}
                    y={barY}
                    width={width}
                    height={barHeight}
                    rx={6}
                    className={bar.pattern ? undefined : bar.fillClass}
                    fill={bar.pattern ? "url(#committed-stripe)" : undefined}
                  />
                )}
                <text
                  x={chartWidth}
                  y={barY + 15}
                  textAnchor="end"
                  className="fill-zinc-900 font-mono text-[13px] font-semibold"
                >
                  {formatUsd(bar.amount)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Text breakdown so values are always readable without relying on colour or SVG */}
      <dl className="mt-4 grid grid-cols-1 gap-2 border-t border-zinc-100 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
        {bars.map((bar) => (
          <div key={bar.id} className="flex items-start justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2">
            <div>
              <dt className="font-medium text-zinc-800">{bar.label}</dt>
              <dd className="text-zinc-500">{bar.detail}</dd>
            </div>
            <span className="shrink-0 font-mono font-semibold text-zinc-900 tabular-nums">
              {formatUsd(bar.amount)}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2">
          <dt className="font-semibold text-zinc-900">Total incl. committed</dt>
          <span className="shrink-0 font-mono font-bold text-emerald-800 tabular-nums">
            {formatUsd(totalWithCommitted)}/mo
          </span>
        </div>
      </dl>
    </figure>
  );
}
