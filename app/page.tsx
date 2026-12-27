import Link from "next/link";
import Logo from "@/components/Logo";
import WorkloadForm from "@/components/WorkloadForm";

export default function Home() {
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
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Your LLM bill is negotiable.
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 sm:text-base">
            Enter your current models and monthly volume. All math runs locally in
            your browser from published pricing — no login required.
          </p>
        </div>

        <WorkloadForm />
      </main>
    </div>
  );
}
