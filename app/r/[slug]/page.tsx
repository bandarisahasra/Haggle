import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ResultsView from "@/components/ResultsView";
import { formatUsd } from "@/lib/format";
import { getPublicReportBySlug } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const report = await getPublicReportBySlug(slug);

  if (!report) {
    return {
      title: "Report not found — Haggle",
      description: "This shared LLM cost report could not be found.",
    };
  }

  const annual = formatUsd(report.annualSavings, { whole: true });
  const monthly = formatUsd(report.monthlySavings);
  const title = `Save ${annual}/year on LLM APIs — Haggle`;
  const description = `Haggle found ${monthly}/month (${annual}/year) in deterministic LLM API savings across ${report.workload.length} workload ${report.workload.length === 1 ? "line" : "lines"}.`;
  const ogImageUrl = `/r/${report.slug}/opengraph-image`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SharedReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const report = await getPublicReportBySlug(slug);

  if (!report) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-sm font-bold text-white"
            >
              H
            </span>
            <span className="text-base font-semibold tracking-tight text-zinc-900">
              Haggle
            </span>
          </Link>
          <span className="text-xs font-medium text-zinc-500">
            Shared Cost Report
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <ResultsView publicReport={report} />
      </main>
    </div>
  );
}
