import { ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { MonthlyInvoiceCard } from "@/components/welcome/MonthlyInvoiceCard";

type WhyOfficeAndCoProps = {
  sectionId: string;
  locationsHref: string;
  onOpenTourSelector: () => void;
};

const stats = [
  { value: "365", label: "Days open for you" },
  { value: "100", label: "Customisable Layouts" },
  { value: "100%", label: "Commitment to your success" },
];

export function WhyOfficeAndCo({
  sectionId,
  locationsHref,
  onOpenTourSelector,
}: WhyOfficeAndCoProps) {
  return (
    <section
      id={sectionId}
      aria-labelledby={`${sectionId}-heading`}
      className="relative overflow-hidden bg-[#0b0b0d] text-white"
    >
      <div className="pointer-events-none absolute -left-32 top-0 size-[28rem] rounded-full bg-amber-300/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 size-[28rem] rounded-full bg-cyan-400/10 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
        <div className="flex items-center gap-3">
          <span className="h-px w-10 bg-gradient-to-r from-amber-200/80 to-transparent" />
          <span className="text-xs font-medium uppercase tracking-[0.28em] text-amber-200/80">
            Why Office &amp; Co
          </span>
        </div>

        <div className="mt-8 grid items-center gap-10 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
          <div>
            <h2
              id={`${sectionId}-heading`}
              className="max-w-2xl font-display text-4xl font-medium leading-[1.08] tracking-tight sm:text-5xl md:text-6xl"
            >
              Why Office &amp; Co.{" "}
              <span className="bg-gradient-to-r from-amber-100 via-white to-cyan-100 bg-clip-text text-transparent">
                is Your Ideal Business Space
              </span>
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
              Discover the perfect blend of functionality and sophistication with Office &amp; Co.
              Our spaces are designed to fuel productivity, creativity, and growth.
            </p>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/50 sm:text-base">
              Find a dedicated office or meeting space in Kyalami or Rosebank, or bring your team
              together for an event at Union Station.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={locationsHref}
                className="group inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-medium text-black transition hover:bg-white/90"
              >
                Explore locations
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <button
                type="button"
                onClick={onOpenTourSelector}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-medium text-white/85 transition hover:border-white/40 hover:text-white"
              >
                Take a virtual tour
              </button>
              <Link
                to="/about-us"
                className="inline-flex items-center gap-2 px-2 py-3 text-sm font-medium text-amber-100 transition hover:text-white"
              >
                About Office &amp; Co <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <MonthlyInvoiceCard />
        </div>

        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="group relative flex flex-col items-center justify-center bg-[#0b0b0d] px-6 py-10 text-center transition-colors hover:bg-white/[0.03] sm:py-12"
            >
              <span className="font-display text-4xl font-medium tracking-tight text-white sm:text-5xl">
                {stat.value}
              </span>
              <span className="mt-3 text-xs uppercase tracking-[0.22em] text-white/45 sm:text-sm sm:tracking-[0.18em]">
                {stat.label}
              </span>
              <span className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-200/40 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
