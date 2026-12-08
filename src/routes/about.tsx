import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, MapPin, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { BranchContactCards } from "@/components/welcome/BranchContactCards";
import { MonthlyInvoiceCard } from "@/components/welcome/MonthlyInvoiceCard";
import sustainabilityImage from "../../ABOUT-US-Our-commitment-to-sustainability-600x480.jpg";
import mindsImage from "../../ABOUT-US-The-minds-of-Office-and-co-600x451.png";
import clientsImage from "../../ABOUT-US-What-our-clients-say-600x400.jpg";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Office & Co. | Workspaces designed around your business" },
      {
        name: "description",
        content:
          "Discover Office & Co.'s flexible office space solutions in Kyalami (Midrand), Rosebank and Cape Town, and learn about our people, sustainability and services.",
      },
      { property: "og:title", content: "About Office & Co." },
      { property: "og:url", content: "https://app.officeandco.co.za/about" },
      {
        property: "og:description",
        content: "Workspaces designed to support focus, creativity and business growth.",
      },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://app.officeandco.co.za/about" }],
  }),
  component: AboutOfficeAndCoPage,
});

function AboutOfficeAndCoPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-[#e5e9e1] bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/welcome" className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-primary">
              <BrandLogo className="size-6 object-contain" />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-sm font-semibold">Office &amp; Co</span>
              <span className="block text-[10px] text-muted-foreground">South Africa</span>
            </span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm md:flex">
            <a href="/welcome#choose" className="text-muted-foreground transition hover:text-foreground">
              Spaces
            </a>
            <a href="/welcome#locations" className="text-muted-foreground transition hover:text-foreground">
              Locations
            </a>
            <a href="/union-station-events" className="text-muted-foreground transition hover:text-foreground">
              Events
            </a>
            <Link to="/about" className="font-medium text-foreground">
              About
            </Link>
          </nav>
          <Button asChild size="sm" className="bg-[#3f472e] text-white hover:bg-[#303923]">
            <a href="/welcome#book">Book a visit</a>
          </Button>
        </div>
      </header>

      <section className="overflow-hidden border-b border-[#e5e9e1] bg-[#f2f4ee]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#dce3d6] bg-white/80 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#52635d]">
              <Sparkles className="size-3.5 text-[#9a7436]" />
              About Office &amp; Co
            </p>
            <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
              Shaping the future
              <span className="mt-1 block text-[#52635d]">of workspaces.</span>
            </h1>
            <p className="mt-5 text-lg font-medium text-[#52635d]">
              Unique Office Space Solutions
            </p>
            <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
              At Office &amp; Co., we bring innovation and practicality together to redefine what
              an office space can be. Our focus is on creating sophisticated, fully-equipped
              office solutions that empower businesses to thrive, no matter their size. With
              flexible workspaces in prime locations like Kyalami (Midrand), Rosebank, and Cape
              Town, we provide environments designed to inspire growth and adapt to your business’s
              unique identity.
            </p>
            <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
              Let us help you find the perfect office space to support your business success.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="bg-[#3f472e] text-white hover:bg-[#303923]">
                <a href="/welcome#book">
                  Contact Us <ArrowRight className="ml-2 size-4" />
                </a>
              </Button>
              <Button asChild variant="outline" className="border-[#d7ddd2] bg-white/70">
                <a href="/welcome#choose">Explore our spaces</a>
              </Button>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#667064]">
              {["Kyalami (Midrand)", "Rosebank", "Cape Town"].map((location) => (
                <span key={location} className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-[#9a7436]" />
                  {location}
                </span>
              ))}
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[600px]">
            <div className="absolute -right-5 -top-5 size-32 rounded-full bg-[#d5b16b]/40 blur-3xl" />
            <div className="absolute -bottom-6 -left-5 size-40 rounded-full bg-[#52635d]/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white bg-white p-2 shadow-[0_30px_90px_-45px_rgba(35,47,37,0.5)]">
              <img
                src="/kyalami/hero-boardroom.jpg"
                alt="A bright, glass-walled Office & Co meeting space"
                className="aspect-[4/3] w-full rounded-[1.5rem] object-cover"
                fetchPriority="high"
              />
              <div className="absolute bottom-5 left-5 right-5 rounded-2xl border border-white/60 bg-white/90 p-4 shadow-lg backdrop-blur sm:bottom-7 sm:left-7 sm:right-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#798173]">
                  Space to work, meet and grow
                </p>
                <p className="mt-1 font-display text-lg font-semibold text-[#303923]">
                  Built around the way your business works.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-[#e5e9e1] bg-white px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="max-w-xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a7436]">
              Simple, predictable workspace costs
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              One Monthly Invoice
            </h2>
            <p className="mt-5 leading-7 text-muted-foreground">
              <strong className="text-foreground">
                We keep things simple. One monthly bill, that’s it.
              </strong>
            </p>
            <p className="mt-4 leading-7 text-muted-foreground">
              No juggling invoices, no surprise costs creeping in at month-end.
            </p>
            <p className="mt-4 leading-7 text-muted-foreground">
              Just a clean, predictable setup that covers your{" "}
              <strong className="text-foreground">
                rent, electricity, high-speed internet, and cleaning
              </strong>
              , all wrapped into one seamless invoice.
            </p>
            <Button asChild className="mt-6 bg-[#3f472e] text-white hover:bg-[#303923]">
              <a href="/welcome#book">
                Talk to our team <ArrowRight className="ml-2 size-4" />
              </a>
            </Button>
          </div>
          <MonthlyInvoiceCard />
        </div>
      </section>

      <section className="bg-[#f5f6f2] px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative">
            <div className="overflow-hidden rounded-[2rem] border border-white bg-white p-3 shadow-[0_25px_70px_-45px_rgba(35,47,37,0.5)]">
              <img
                src={mindsImage}
                alt="The minds behind Office & Co"
                loading="lazy"
                className="aspect-[4/3] w-full rounded-[1.4rem] object-contain p-4"
              />
            </div>
            <span className="absolute -bottom-4 right-5 rounded-full border border-[#e2e8dd] bg-white px-4 py-2 text-xs font-medium text-[#52635d] shadow-sm sm:right-8">
              Experience in the business of design
            </span>
          </div>
          <div className="max-w-2xl lg:pl-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a7436]">
              The people behind the spaces
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              The Minds Behind Office &amp; Co.
            </h2>
            <p className="mt-4 text-lg font-medium text-[#52635d]">
              Experience in the business of design
            </p>
            <p className="mt-5 leading-7 text-muted-foreground">
              At Office &amp; Co., our leadership team brings together a wealth of experience in
              real estate, office design, and customer service, ensuring we remain at the
              forefront of the office space solutions industry. With a shared vision for
              innovation and excellence, each team member contributes a unique perspective,
              driving our mission to create premium workspaces in Kyalami (Midrand), Rosebank,
              and Cape Town.
            </p>
            <p className="mt-4 leading-7 text-muted-foreground">
              Together, we are shaping the future of work, providing businesses with the
              flexibility, functionality, and support they need to thrive.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-[#e5e9e1] bg-white px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9a7436]">
              Our commitment
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Green today,
              <span className="block text-[#52635d]">greener tomorrow.</span>
            </h2>
            <p className="mt-5 font-medium text-[#3f472e]">“Green Today, Greener Tomorrow.”</p>
            <p className="mt-4 leading-7 text-muted-foreground">
              Sustainability is at the heart of everything we do at Office &amp; Co. We are
              committed to creating workspaces that are not only productive but also
              environmentally responsible. Our initiatives include energy-efficient office
              designs, smart resource management, and waste reduction programs that help minimise
              our environmental footprint. By integrating sustainable practices into our
              workspaces, we ensure that businesses can operate efficiently while contributing to
              a greener future.
            </p>
          </div>
          <div className="relative">
            <img
              src={sustainabilityImage}
              alt="Office & Co's commitment to sustainability"
              loading="lazy"
              className="aspect-[5/4] w-full rounded-[2rem] object-cover shadow-[0_25px_70px_-45px_rgba(35,47,37,0.5)]"
            />
            <div className="absolute bottom-4 left-4 rounded-xl border border-white/50 bg-white/90 px-4 py-3 text-xs font-medium text-[#3f472e] shadow-sm backdrop-blur sm:bottom-6 sm:left-6">
              Thoughtful spaces. Lighter footprint.
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden bg-[#303923] px-4 py-16 text-white sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e7d5a5]">
              The Office &amp; Co community
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              What Our Clients Say
            </h2>
            <p className="mt-4 text-lg font-medium text-[#e7d5a5]">
              Personalised service = happy clients
            </p>
            <p className="mt-5 leading-7 text-white/75">
              The success of our clients is what drives us. Businesses across Kyalami (Midrand),
              Rosebank, and Cape Town have found their perfect workspace with Office &amp; Co.,
              enabling them to grow, innovate, and thrive. Their stories of achievement inspire
              us to continue delivering exceptional office solutions that support ambition and
              success. Join our community and experience a workspace designed for your business’s
              growth.
            </p>
            <Button asChild className="mt-7 bg-[#e1c47e] text-[#303923] hover:bg-[#edd79f]">
              <a href="/welcome#book">
                Find your workspace <ArrowRight className="ml-2 size-4" />
              </a>
            </Button>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 rounded-[2.5rem] border border-white/10" />
            <img
              src={clientsImage}
              alt="A welcoming Office & Co reception space"
              loading="lazy"
              className="relative aspect-[3/2] w-full rounded-[2rem] object-cover"
            />
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e5e9e1] bg-background px-4 py-10 sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_2fr]">
          <div>
            <Link to="/welcome" className="inline-flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-primary">
                <BrandLogo className="size-7 object-contain" />
              </span>
              <span className="font-display font-semibold">Office &amp; Co</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">
              Private offices and meeting spaces in Kyalami and Rosebank, with Union Station for
              company events.
            </p>
          </div>
          <BranchContactCards className="grid gap-6 sm:grid-cols-2" />
        </div>
        <div className="mx-auto mt-8 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-[#e5e9e1] pt-5 text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} Office &amp; Co Group</span>
          <span>
            Powered by{" "}
            <a
              href="https://mftsolutions.co.za/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              MFT Solutions — Digital Infrastructure Architects
            </a>{" "}
            -{" "}
            <a
              href="https://ggempire.co.za"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              GG Empire
            </a>
          </span>
        </div>
      </footer>
    </main>
  );
}
