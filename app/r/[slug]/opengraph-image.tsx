import { ImageResponse } from "next/og";
import { formatUsd } from "@/lib/format";
import { getPublicReportBySlug } from "@/lib/reports";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const report = await getPublicReportBySlug(slug);

  const annualText = report
    ? formatUsd(report.annualSavings, { whole: true })
    : "$0";
  const monthlyText = report ? formatUsd(report.monthlySavings) : "$0.00";
  const lineCount = report?.workload.length ?? 0;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#09090b",
          color: "#fafafa",
          border: "8px solid #047857",
          fontFamily: "sans-serif",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#047857",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
              }}
            >
              H
            </div>
            <span style={{ fontSize: "34px", fontWeight: 700 }}>Haggle</span>
          </div>
          <span
            style={{
              fontSize: "22px",
              color: "#a1a1aa",
              fontWeight: 500,
            }}
          >
            Your LLM bill is negotiable.
          </span>
        </div>

        {/* Center savings figure */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 600,
              color: "#34d399",
              textTransform: "uppercase",
              letterSpacing: "2px",
            }}
          >
            {report ? "Estimated annual savings" : "LLM Cost Optimizer"}
          </span>
          <span
            style={{
              fontSize: "104px",
              fontWeight: 800,
              lineHeight: 1.05,
              color: "#ffffff",
            }}
          >
            {report ? `${annualText}/yr` : "Your LLM bill is negotiable."}
          </span>
          {report && (
            <span style={{ fontSize: "28px", color: "#d4d4d8" }}>
              {`${monthlyText}/month across ${lineCount} ${lineCount === 1 ? "workload" : "workloads"}`}
            </span>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #27272a",
            paddingTop: "20px",
            fontSize: "20px",
            color: "#a1a1aa",
          }}
        >
          <span>Model tiering · Prompt caching · Batch pricing · Routing</span>
          <span style={{ color: "#34d399", fontWeight: 600 }}>haggle</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
