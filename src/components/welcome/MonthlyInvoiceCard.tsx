import { BadgeCheck, Building2, Check, Sparkles, Wifi, Zap } from "lucide-react";

const inclusions = [
  { label: "Office rental", Icon: Building2 },
  { label: "Electricity", Icon: Zap },
  { label: "High-speed internet", Icon: Wifi },
  { label: "Cleaning", Icon: Sparkles },
];

export function MonthlyInvoiceCard() {
  return (
    <figure
      aria-label="One monthly invoice: office rental, electricity, high-speed internet and cleaning"
      className="mx-auto w-full max-w-[480px] overflow-hidden rounded-[1.75rem] border border-[#e0e5dc] bg-white shadow-[0_28px_90px_-45px_rgba(35,47,37,0.55)]"
    >
      <div className="bg-[#3f472e] px-6 py-6 text-white sm:px-7 sm:py-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e7d5a5]">
              <Sparkles aria-hidden="true" className="size-3.5" />
              All-inclusive workspace
            </p>
            <h3 className="mt-4 font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
              One monthly invoice
            </h3>
            <p className="mt-2 text-sm text-white/70">Your workspace. All taken care of.</p>
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10">
            <BadgeCheck aria-hidden="true" className="size-6 text-[#e7d5a5]" />
          </span>
        </div>
      </div>
      <div className="p-5 sm:p-6">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#777f71]">
          Included in your monthly bill
        </p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {inclusions.map(({ label, Icon }) => (
            <li
              key={label}
              className="flex min-h-[76px] items-center gap-3 rounded-2xl border border-[#e9ede6] bg-[#f8f9f6] p-3"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e8eee1] text-[#3f472e]">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-[#31392f]">{label}</span>
                <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.08em] text-[#687454]">
                  <Check aria-hidden="true" className="size-3" />
                  Included
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#f1f3eb] px-4 py-4">
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777f71]">
              Clear. Predictable. Simple.
            </span>
            <span className="mt-1 block font-display text-base font-semibold text-[#31392f]">
              One simple monthly bill.
            </span>
          </span>
          <BadgeCheck aria-hidden="true" className="size-6 shrink-0 text-[#9a7436]" />
        </div>
      </div>
    </figure>
  );
}
