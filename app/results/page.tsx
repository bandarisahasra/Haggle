import type { Metadata } from "next";
import Link from "next/link";
import ResultsView from "@/components/ResultsView";
import { isSupabaseConfigured } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Savings Results — Haggle",
  description:
    "Your deterministic LLM cost breakdown across model tiering, prompt caching, batch pricing, routing, and Meterline committed capacity.",
};

export default function ResultsPage() {
  const storageAvailable = isSupabaseConfigured();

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
            LLM Cost Optimizer
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <ResultsView storageAvailable={storageAvailable} />
      </main>
    </div>
  );
}
