import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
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
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          >
            <Logo variant="light" size="sm" />
          </Link>
          <span className="text-xs font-medium text-zinc-600">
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
