import { ImageResponse } from "next/og";
import { HAGGLE_COLORS } from "@/components/Logo";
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
          backgroundColor: HAGGLE_COLORS.darkBg,
          color: HAGGLE_COLORS.darkText,
          border: `8px solid ${HAGGLE_COLORS.lightAccent}`,
          fontFamily: "sans-serif",
        }}
      >
        {/* Header with inline dark Haggle logo + tagline */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 180 58"
            width={200}
            height={64}
          >
            <path
              fill={HAGGLE_COLORS.darkText}
              d="M8 5h5.6v11.6c1.5-2.1 3.9-3.3 6.7-3.3 5 0 8.1 3.3 8.1 8.8V35h-5.6V22.9c0-3.1-1.6-5-4.3-5-2.9 0-4.9 2.1-4.9 5.3V35H8V5Z"
            />
            <path
              fill={HAGGLE_COLORS.darkText}
              fillRule="evenodd"
              clipRule="evenodd"
              d="M41.3 13.3c5.6 0 9.1 3 9.1 8.3V35h-5.2v-2.4c-1.4 1.8-3.6 2.9-6.4 2.9-4.3 0-7.2-2.6-7.2-6.3 0-3.9 3-6.2 8.1-6.6l5.3-.4v-.5c0-2.4-1.5-3.8-4.1-3.8-2.2 0-3.8.9-4.6 2.5l-4.6-2.1c1.5-3.1 4.9-5 9.6-5Zm3.7 12.9-4.3.3c-2.4.2-3.7 1-3.7 2.5 0 1.5 1.3 2.5 3.3 2.5 2.7 0 4.7-1.8 4.7-4.4v-.9Z"
            />
            <path
              fill={HAGGLE_COLORS.darkAccent}
              fillRule="evenodd"
              clipRule="evenodd"
              d="M64.2 13.3c3 0 5.3 1.2 6.7 3.2v-2.7h5.4v20c0 6-3.9 9.7-10.3 9.7-4.4 0-7.8-1.5-9.8-4.2l4.2-2.9c1.2 1.6 3.1 2.5 5.4 2.5 3.3 0 5.1-1.7 5.1-4.8v-1.7c-1.4 1.8-3.7 2.9-6.7 2.9-5.7 0-9.8-4.5-9.8-11s4.1-11 9.8-11Zm1.3 4.8c-3.2 0-5.4 2.4-5.4 6.2s2.2 6.2 5.4 6.2 5.4-2.4 5.4-6.2-2.2-6.2-5.4-6.2Z"
            />
            <path
              fill={HAGGLE_COLORS.darkAccent}
              fillRule="evenodd"
              clipRule="evenodd"
              d="M90.4 13.3c3 0 5.3 1.2 6.7 3.2v-2.7h5.4v20c0 6-3.9 9.7-10.3 9.7-4.4 0-7.8-1.5-9.8-4.2l4.2-2.9c1.2 1.6 3.1 2.5 5.4 2.5 3.3 0 5.1-1.7 5.1-4.8v-1.7c-1.4 1.8-3.7 2.9-6.7 2.9-5.7 0-9.8-4.5-9.8-11s4.1-11 9.8-11Zm1.3 4.8c-3.2 0-5.4 2.4-5.4 6.2s2.2 6.2 5.4 6.2 5.4-2.4 5.4-6.2-2.2-6.2-5.4-6.2Z"
            />
            <rect x="108" y="5" width="5.6" height="30" rx="1" fill={HAGGLE_COLORS.darkText} />
            <path
              fill={HAGGLE_COLORS.darkText}
              fillRule="evenodd"
              clipRule="evenodd"
              d="M128.7 13.3c6.3 0 10.4 4.5 10.4 11.2v1.6h-15.4c.5 3.1 2.5 4.8 5.6 4.8 2.3 0 4-.9 5.1-2.5l4.2 2.7c-1.9 2.9-5.2 4.5-9.5 4.5-6.6 0-11.2-4.5-11.2-11.2s4.6-11.1 10.8-11.1Zm-4.9 8.7h9.8c-.4-2.6-2.1-4.2-4.8-4.2-2.6 0-4.4 1.5-5 4.2Z"
            />
            <polyline
              fill="none"
              stroke={HAGGLE_COLORS.darkAccent}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              points="11,47 50,48 80,50.5 108,51 137,53.5"
            />
            <circle cx="138" cy="53.5" r="3" fill={HAGGLE_COLORS.darkAccent} />
          </svg>
          <span
            style={{
              fontSize: "24px",
              color: "#D4E4DC",
              fontWeight: 500,
            }}
          >
            Your LLM bill is negotiable.
          </span>
        </div>

        {/* Center savings figure (most prominent element) */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: HAGGLE_COLORS.darkAccent,
              textTransform: "uppercase",
              letterSpacing: "2px",
            }}
          >
            {report ? "Estimated annual savings" : "LLM Cost Optimizer"}
          </span>
          <span
            style={{
              fontSize: "112px",
              fontWeight: 800,
              lineHeight: 1.02,
              color: HAGGLE_COLORS.darkText,
            }}
          >
            {report ? `${annualText}/yr` : "Your LLM bill is negotiable."}
          </span>
          {report && (
            <span style={{ fontSize: "30px", color: "#D4E4DC" }}>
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
            borderTop: "1px solid #1E3F33",
            paddingTop: "20px",
            fontSize: "20px",
            color: "#D4E4DC",
          }}
        >
          <span>Model tiering · Prompt caching · Batch pricing · Routing</span>
          <span style={{ color: HAGGLE_COLORS.darkAccent, fontWeight: 700 }}>
            haggle
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
