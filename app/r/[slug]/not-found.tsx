import Link from "next/link";

export default function SharedReportNotFound() {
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

      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <section className="rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-xs">
          <p className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
            404 — Report not found
          </p>
          <h1 className="mt-2 text-2xl font-bold text-zinc-900">
            We couldn&apos;t find that shared report
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            The link may be incomplete or the report may no longer exist. You can run a
            new estimate in a few seconds.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
          >
            Estimate your LLM savings
          </Link>
        </section>
      </main>
    </div>
  );
}
