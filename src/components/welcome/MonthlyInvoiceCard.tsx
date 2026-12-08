import { BadgeCheck, Building2, Sparkles, Wifi, Zap } from "lucide-react";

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
      className="mx-auto w-full max-w-[410px] rotate-[-1deg] rounded-[1.75rem] border border-[#d6c9ac] bg-[#f7f3e8] p-3 shadow-[0_28px_90px_-35px_rgba(0,0,0,0.65)] sm:p-4"
    >
      <div className="overflow-hidden rounded-[1.25rem] border border-[#e7deca] bg-[#fffdf7]">
        <div className="bg-[#52635d] px-5 py-5 text-center text-white">
          <div className="font-display text-sm font-semibold tracking-[0.18em]">OFFICE &amp; CO.</div>
          <p className="mt-1 text-[9px] uppercase tracking-[0.24em] text-white/65">
            Premium serviced offices
          </p>
        </div>
        <div className="px-5 py-6 sm:px-7">
          <div className="text-center">
            <h3 className="font-display text-2xl font-semibold leading-tight tracking-tight text-[#263a34] sm:text-[1.7rem]">
              One monthly invoice
            </h3>
            <p className="mt-1 text-xs tracking-[0.08em] text-[#777263]">
              Your workspace. All taken care of.
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between border-y border-[#e7deca] py-2 text-[9px] font-medium uppercase tracking-[0.18em] text-[#8b8068]">
            <span>Your monthly essentials</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-[#e7deca]">
            {inclusions.map(({ label, Icon }) => (
              <li key={label} className="flex items-center justify-between gap-3 py-3">
                <span className="flex items-center gap-3 text-sm text-[#3d4843]">
                  <Icon aria-hidden="true" className="size-5 text-[#bd873b]" />
                  {label}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-[#52635d]">
                  <BadgeCheck aria-hidden="true" className="size-5 text-[#bd873b]" />
                  Included
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 rounded-xl bg-[#52635d] px-4 py-4 text-center text-white">
            <p className="text-[9px] font-medium uppercase tracking-[0.24em] text-white/65">
              All your essentials
            </p>
            <p className="mt-1 font-display text-lg font-semibold">One simple monthly bill.</p>
          </div>
        </div>
      </div>
    </figure>
  );
}
