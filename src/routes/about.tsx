import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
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
    <main className="min-h-screen bg-[#f7f6f1] text-[#202520]">
      <header className="relative z-10 bg-[#52635d] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-4 sm:px-8">
          <Link to="/welcome" className="flex items-center gap-3" aria-label="Office & Co home">
            <span className="grid size-11 place-items-center rounded-lg bg-white/10">
              <BrandLogo className="size-8 object-contain" />
            </span>
            <span>
              <span className="block font-display text-sm font-semibold">Office &amp; Co</span>
              <span className="block text-[10px] uppercase tracking-[0.16em] text-white/65">
                South Africa
              </span>
            </span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm text-white/85 md:flex">
            <a href="/welcome#choose" className="transition hover:text-white">Spaces</a>
            <a href="/welcome#locations" className="transition hover:text-white">Locations</a>
            <a href="/union-station-events" className="transition hover:text-white">Events</a>
            <Link to="/about" className="text-white">About</Link>
          </nav>
          <Button asChild className="bg-[#d5b16b] text-[#263a34] hover:bg-[#e2c47f]">
            <a href="/welcome#book">
              Get in touch <ArrowRight className="ml-2 size-4" />
            </a>
          </Button>
        </div>
      </header>

      <section className="relative isolate min-h-[430px] overflow-hidden bg-[#263a34] text-white sm:min-h-[500px]">
        <img
          src="/kyalami/hero-boardroom.jpg"
          alt="A bright, glass-walled Office & Co meeting space"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
          fetchPriority="high"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#263a34]/90 via-[#263a34]/70 to-[#263a34]/25" />
        <div className="mx-auto flex min-h-[430px] max-w-7xl items-center px-5 py-20 sm:min-h-[500px] sm:px-8">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.24em] text-[#e2c47f]">
              <Sparkles className="size-4" /> Unique Office Space Solutions
            </p>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Shaping the Future
              <span className="block font-light italic text-[#f0d99f]">of Workspaces</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/80 sm:text-lg">
              At Office &amp; Co., we bring innovation and practicality together to redefine what
              an office space can be. Our focus is on creating sophisticated, fully-equipped
              office solutions that empower businesses to thrive, no matter their size. With
              flexible workspaces in prime locations like Kyalami (Midrand), Rosebank, and Cape
              Town, we provide environments designed to inspire growth and adapt to your business’s
              unique identity.
            </p>
            <p className="mt-4 max-w-xl text-sm leading-6 text-white/75 sm:text-base">
              Let us help you find the perfect office space to support your business success.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-[#d5b16b] text-[#263a34] hover:bg-[#e2c47f]">
                <a href="https://officeandco.co.za/contact-us/">
                  Contact Us <ArrowRight className="ml-2 size-4" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white/45 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                <Link to="/welcome">Back to welcome</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="relative z-10 mx-auto -mt-10 grid max-w-7xl items-center gap-10 px-5 pb-16 sm:px-8 lg:-mt-14 lg:grid-cols-[1fr_0.85fr] lg:gap-16">
        <div className="rounded-2xl border border-[#e7e1d5] bg-white/95 p-7 shadow-sm sm:p-10">
          <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            One Monthly Invoice
          </h2>
          <p className="mt-4 leading-7 text-[#62655f]">
            <strong>We keep things simple. One monthly bill, that’s it.</strong>
          </p>
          <p className="mt-4 leading-7 text-[#62655f]">
            No juggling invoices, no surprise costs creeping in at month-end.
          </p>
          <p className="mt-4 leading-7 text-[#62655f]">
            Just a clean, predictable setup that covers your <strong>rent, electricity,
            high-speed internet, and cleaning</strong>, all wrapped into one seamless invoice.
          </p>
          <Button asChild className="mt-6 bg-[#263a34] text-white hover:bg-[#354c44]">
            <a href="https://officeandco.co.za/contact-us/">Contact Us</a>
          </Button>
        </div>
        <MonthlyInvoiceCard />
      </section>

      <section className="border-y border-[#e8e4db] bg-white px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="relative overflow-hidden rounded-2xl bg-[#e8e5dc]">
            <img
              src={mindsImage}
              alt="The minds behind Office & Co"
              loading="lazy"
              className="aspect-[4/3] h-full w-full object-contain p-4"
            />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7436]">
              The Minds Behind Office &amp; Co.
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Experience in the business of design
            </h2>
            <p className="mt-5 leading-7 text-[#62655f]">
              At Office &amp; Co., our leadership team brings together a wealth of experience in
              real estate, office design, and customer service, ensuring we remain at the
              forefront of the office space solutions industry. With a shared vision for
              innovation and excellence, each team member contributes a unique perspective,
              driving our mission to create premium workspaces in Kyalami (Midrand), Rosebank,
              and Cape Town.
            </p>
            <p className="mt-4 leading-7 text-[#62655f]">
              Together, we are shaping the future of work, providing businesses with the
              flexibility, functionality, and support they need to thrive.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-[#e8e4db] bg-white px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="order-2 lg:order-1">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7436]">
              Our Commitment to Sustainability
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Our Commitment
              <span className="block text-[#52635d]">to Sustainability</span>
            </h2>
            <p className="mt-5 font-medium text-[#35433d]">“Green Today, Greener Tomorrow.”</p>
            <p className="mt-4 leading-7 text-[#62655f]">
              Sustainability is at the heart of everything we do at Office &amp; Co. We are
              committed to creating workspaces that are not only productive but also
              environmentally responsible. Our initiatives include energy-efficient office
              designs, smart resource management, and waste reduction programs that help minimise
              our environmental footprint. By integrating sustainable practices into our
              workspaces, we ensure that businesses can operate efficiently while contributing to
              a greener future.
            </p>
          </div>
          <div className="order-1 overflow-hidden rounded-2xl bg-[#e8e5dc] lg:order-2">
            <img
              src={sustainabilityImage}
              alt="Office & Co's commitment to sustainability"
              loading="lazy"
              className="aspect-[5/4] h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="overflow-hidden rounded-2xl bg-[#e8e5dc]">
              <img
                src={clientsImage}
                alt="What Office & Co clients say"
                loading="lazy"
                className="aspect-[3/2] h-full w-full object-cover"
              />
            </div>
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7436]">
                What Our Clients Say
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Personalised service = happy clients
              </h2>
              <p className="mt-5 leading-7 text-[#62655f]">
                The success of our clients is what drives us. Businesses across Kyalami (Midrand),
                Rosebank, and Cape Town have found their perfect workspace with Office &amp; Co.,
                enabling them to grow, innovate, and thrive. Their stories of achievement inspire
                us to continue delivering exceptional office solutions that support ambition and
                success. Join our community and experience a workspace designed for your business’s
                growth.
              </p>
              <Button asChild className="mt-6 bg-[#263a34] text-white hover:bg-[#354c44]">
                <a href="https://officeandco.co.za/contact-us/">
                  Contact Us <ArrowRight className="ml-2 size-4" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e5e0d6] bg-white px-5 py-10 sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_2fr]">
          <div>
            <Link to="/welcome" className="inline-flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#52635d]">
                <BrandLogo className="size-7 object-contain" />
              </span>
              <span className="font-display font-semibold">Office &amp; Co</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-6 text-[#62655f]">
              Private offices and meeting spaces in Kyalami and Rosebank, with Union Station for
              company events.
            </p>
          </div>
          <BranchContactCards className="grid gap-6 sm:grid-cols-2" />
        </div>
        <div className="mx-auto mt-8 max-w-7xl border-t border-[#e5e0d6] pt-5 text-xs text-[#777a74]">
          <span>© {new Date().getFullYear()} Office &amp; Co Group · </span>
          <span>
            Powered by{" "}
            <a
              href="https://mftsolutions.co.za/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#354c44]"
            >
              MFT Solutions — Digital Infrastructure Architects
            </a>{" "}
            -{" "}
            <a
              href="https://ggempire.co.za"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-[#354c44]"
            >
              GG Empire
            </a>
          </span>
        </div>
      </footer>
    </main>
  );
}
