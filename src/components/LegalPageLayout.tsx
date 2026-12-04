import type { ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";

export function LegalPageLayout({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <a href="/welcome" className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-lg bg-primary">
              <BrandLogo className="size-7 object-contain" />
            </span>
            <span className="font-display font-semibold">Office &amp; Co</span>
          </a>
          <nav aria-label="Legal pages" className="flex gap-4 text-sm">
            <a href="/delete-account" className="text-muted-foreground hover:text-foreground">
              Delete account
            </a>
            <a href="/terms" className="text-muted-foreground hover:text-foreground">
              Terms
            </a>
            <a href="/privacy" className="text-muted-foreground hover:text-foreground">
              Privacy
            </a>
            <a href="/welcome" className="text-muted-foreground hover:text-foreground">
              Home
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-brand">
          Office &amp; Co South Africa
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">{summary}</p>
        <p className="mt-3 text-xs text-muted-foreground">Last updated: 1 December 2026</p>

        <article className="mt-10 space-y-9 text-sm leading-7 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_p+p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_li]:pl-1 [&_a]:font-medium [&_a]:text-brand [&_a]:underline">
          {children}
        </article>

        <footer className="mt-14 border-t pt-6 text-sm text-muted-foreground">
          Questions? Email{" "}
          <a className="font-medium text-foreground underline" href="mailto:info@officeandco.co.za">
            info@officeandco.co.za
          </a>
          .
        </footer>
      </main>
    </div>
  );
}
