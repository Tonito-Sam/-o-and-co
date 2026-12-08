// src/routes/welcome.tsx
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandLogo } from "@/components/BrandLogo";
import { UnionStationBookingDialog } from "@/components/UnionStationBookingDialog";
import { UnionStationMenuPicker } from "@/components/UnionStationMenuPicker";
import { MobileHome } from "@/components/welcome/MobileHome";
import { HeroVideoTreatment } from "@/components/welcome/HeroVideoTreatment";
import { VirtualTour } from "@/components/VirtualTour";
import { VirtualTourSelector } from "@/components/VirtualTourSelector";
import { BranchContactCards } from "@/components/welcome/BranchContactCards";
import { MonthlyInvoiceCard } from "@/components/welcome/MonthlyInvoiceCard";
import { WhyOfficeAndCo } from "@/components/welcome/WhyOfficeAndCo";
import { welcomeFaqs } from "@/components/welcome/faq-data";
import bryanstonImg from "@/assets/space-bryanston.jpg";
import {
  WELCOME_HERO_CAPTION_INTERVAL_MS,
  heroCaptions,
  setWelcomeVideoPlaybackSpeed,
  welcomeSlides,
} from "@/components/welcome/hero-media";
import {
  ArrowRight, Check, Sparkles, MapPin, Calendar, Users, Coffee, ShieldCheck,
  Landmark, ChevronRight, ChevronLeft, LogIn, Phone, Mail, CheckCircle2,
  Clock, Play, Wifi, Presentation, Building2, Star, SquareStack,
  Menu as MenuIcon, X,
  Volume2, VolumeX,
} from "lucide-react";
import { branches } from "@/lib/mock";
import { toast } from "sonner";
import { getSupabaseClient } from "@/lib/supabase";
import { tours, type Tour } from "@/lib/tours";
import { requestTourLandscape } from "@/lib/tour-orientation";
import { formatUnionStationMenuRequirements } from "@/lib/union-station-menu";
import { welcomeHeroSoundtrack } from "@/lib/soundtracks";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Office & Co — Private offices & meeting rooms in Johannesburg" },
      {
        name: "description",
        content:
          "Explore private offices, meeting rooms and shared workspace at Office & Co Kyalami and Rosebank. Union Station for company events.",
      },
      { property: "og:title", content: "Office & Co — Workspaces, community, events." },
      {
        property: "og:description",
        content:
          "Explore private offices, meeting rooms and shared workspace at Office & Co Kyalami and Rosebank.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { unionBooking?: "open" } => ({
    ...(search.unionBooking === "open" ? { unionBooking: "open" } : {}),
  }),
  component: Welcome,
});

const tomorrowDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return new Intl.DateTimeFormat("en-CA").format(d);
};

type OneOffBookingResult = {
  lead_id: string;
  booking_id: string;
  reference: string;
  branch_id: string;
  email_token: string;
};

type PublicBookingSpace = {
  id: string;
  branch_id: string;
  branch_name: string;
  space_name: string;
  category: string;
  status: string;
  capacity: number | null;
  area_sqm: number | null;
  can_tour: boolean;
  can_request: boolean;
};

type PublicSpaceAvailability = { starts_at: string; ends_at: string; status: string };

const guestCountOptions = (capacity: number) =>
  Array.from({ length: Math.min(capacity, 1000) }, (_, index) => index + 1);

const oneHourAfter = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + 60;
  return `${String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
};

type BookingTab = "tour" | "space" | "lease";

/* ------------------------------------------------------------------ */
/* ROOT                                                               */
/* ------------------------------------------------------------------ */
function Welcome() {
  const nav = useNavigate();
  const { unionBooking } = Route.useSearch();
  const [activeTour, setActiveTour] = useState<Tour | null>(null);
  const [tourSelectorOpen, setTourSelectorOpen] = useState(false);
  const [unionBookingOpen, setUnionBookingOpen] = useState(false);
  const [bookingRequest, setBookingRequest] = useState<{ branch: string; tab: BookingTab } | null>(null);
  const isOverlayOpen = activeTour !== null || tourSelectorOpen || unionBookingOpen || bookingRequest !== null;
  const openBookingRequest = (branch: string, tab: BookingTab = "tour") =>
    setBookingRequest({ branch, tab });
  const openTour = (id: Tour["id"]) => {
    requestTourLandscape();
    setActiveTour(tours[id]);
  };
  const selectVirtualTour = (id: Tour["id"]) => {
    requestTourLandscape();
    setTourSelectorOpen(false);
    nav({ to: "/virtual-tour/$branch", params: { branch: id } });
  };

  useEffect(() => {
    if (unionBooking === "open") setUnionBookingOpen(true);
  }, [unionBooking]);

  return (
    <div className="bg-background">
      <div className="hidden md:block">
        <SiteNav onOpenBooking={() => openBookingRequest("Kyalami", "tour")} />
        <Hero
          onOpenTourSelector={() => setTourSelectorOpen(true)}
          onOpenBooking={() => openBookingRequest("Kyalami", "tour")}
          isOverlayOpen={isOverlayOpen}
        />
        <ChooseYourNeed onOpenTour={openTour} />
        <Locations onOpenTour={openTour} onOpenBooking={openBookingRequest} />
        <Experience />
        <UnionStationFeature
          onOpenTour={() => openTour("union-station")}
          onOpenBooking={() => setUnionBookingOpen(true)}
        />
        <WhyOfficeAndCo
          sectionId="proof"
          locationsHref="#locations"
          onOpenTourSelector={() => setTourSelectorOpen(true)}
        />
        <FAQ />
      </div>
      <BookingSection
        open={bookingRequest !== null}
        onOpenChange={(open) => {
          if (!open) setBookingRequest(null);
        }}
        onOpenBooking={openBookingRequest}
        initialBranch={bookingRequest?.branch ?? "Kyalami"}
        initialTab={bookingRequest?.tab ?? "tour"}
        sectionClassName="hidden md:block"
      />
      <div className="hidden md:block">
        <FinalCTA onOpenBooking={(tab) => openBookingRequest("Kyalami", tab)} />
        <Footer />
      </div>
      <MobileHome
        onOpenTour={openTour}
        onOpenTourSelector={() => setTourSelectorOpen(true)}
        onOpenBooking={openBookingRequest}
        onOpenUnionBooking={() => setUnionBookingOpen(true)}
        isOverlayOpen={isOverlayOpen}
      />

      <VirtualTour
        tour={activeTour}
        open={activeTour !== null}
        onOpenChange={(open) => {
          if (!open) setActiveTour(null);
        }}
        onRequestTour={(tourId) => {
          setActiveTour(null);
          if (tourId === "union-station") {
            setUnionBookingOpen(true);
            return;
          }
          nav({ to: "/tour-request", search: { branch: tourId } });
        }}
      />
      <VirtualTourSelector
        open={tourSelectorOpen}
        onOpenChange={setTourSelectorOpen}
        onSelect={selectVirtualTour}
      />
      <UnionStationBookingDialog
        open={unionBookingOpen}
        onOpenChange={(open) => {
          setUnionBookingOpen(open);
          if (!open && unionBooking === "open") nav({ to: "/welcome", search: {}, replace: true });
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* NAV                                                                */
/* ------------------------------------------------------------------ */
function SiteNav({ onOpenBooking }: { onOpenBooking: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/welcome" className="flex items-center gap-2.5 min-w-0">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary">
            <BrandLogo className="size-6 object-contain" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="font-display text-sm font-semibold truncate">Office &amp; Co</div>
            <div className="text-[10px] text-muted-foreground">South Africa</div>
          </div>
        </Link>
        <nav className="hidden md:flex items-center gap-7 text-sm text-foreground/80">
          <a href="#choose" className="hover:text-foreground">Spaces</a>
          <a href="#locations" className="hover:text-foreground">Locations</a>
          <a href="#union-station" className="hover:text-foreground">Events</a>
          <a href="#proof" className="hover:text-foreground">Why us</a>
          <Link to="/about" className="hover:text-foreground">About</Link>
          <a href="#book" className="hover:text-foreground">Book</a>
        </nav>
        <div className="hidden sm:flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth/sign-in" className="gap-1.5">
              <LogIn className="size-3.5" /> Portal login
            </Link>
          </Button>
          <Button size="sm" className="gap-1.5" onClick={onOpenBooking}>
            Book a tour <ArrowRight className="size-3.5" />
          </Button>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-10 sm:hidden"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          aria-controls="mobile-site-navigation"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <MenuIcon className="size-5" />}
        </Button>
      </div>
      {open && (
        <nav id="mobile-site-navigation" className="sm:hidden border-t bg-background px-4 py-4 space-y-2">
          <a href="#choose" onClick={() => setOpen(false)} className="block text-sm py-1">Spaces</a>
          <a href="#locations" onClick={() => setOpen(false)} className="block text-sm py-1">Locations</a>
          <a href="#union-station" onClick={() => setOpen(false)} className="block text-sm py-1">Events</a>
          <a href="#proof" onClick={() => setOpen(false)} className="block text-sm py-1">Why us</a>
          <Link to="/about" onClick={() => setOpen(false)} className="block text-sm py-1">About Office &amp; Co</Link>
          <a href="#book" onClick={() => setOpen(false)} className="block text-sm py-1">Book</a>
          <div className="flex gap-2 pt-2">
            <Button asChild variant="outline" size="sm" className="flex-1">
              <Link to="/auth/sign-in">Portal login</Link>
            </Button>
            <Button size="sm" className="flex-1" onClick={() => {
              setOpen(false);
              onOpenBooking();
            }}>
              Book a tour
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* HERO — one confident frame, real tour as the second CTA             */
/* ------------------------------------------------------------------ */
function Hero({
  onOpenTourSelector,
  onOpenBooking,
  isOverlayOpen,
}: {
  onOpenTourSelector: () => void;
  onOpenBooking: () => void;
  isOverlayOpen: boolean;
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeCaptionIndex, setActiveCaptionIndex] = useState(0);
  const [soundtrackPlaying, setSoundtrackPlaying] = useState(false);
  const soundtrackRef = useRef<HTMLAudioElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const handleHeroVideoRef = useCallback((video: HTMLVideoElement | null) => {
    if (video) setWelcomeVideoPlaybackSpeed(video);
  }, []);
  const heroCaption = heroCaptions[activeCaptionIndex];

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(
      () => setActiveCaptionIndex((index) => (index + 1) % heroCaptions.length),
      WELCOME_HERO_CAPTION_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isOverlayOpen) soundtrackRef.current?.pause();
  }, [isOverlayOpen]);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) soundtrackRef.current?.pause();
    }, { threshold: 0.1 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  const toggleSoundtrack = async () => {
    const audio = soundtrackRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    try {
      await audio.play();
    } catch {
      toast.error("Unable to play the welcome soundtrack. Please try again.");
    }
  };

  return (
    <section ref={heroRef} className="relative isolate overflow-hidden bg-primary text-white">
      <audio
        ref={soundtrackRef}
        className="hidden"
        src={welcomeHeroSoundtrack}
        loop
        preload="none"
        onPlay={() => setSoundtrackPlaying(true)}
        onPause={() => setSoundtrackPlaying(false)}
      />
      <div className="relative h-[min(78svh,680px)] min-h-[520px] max-h-[860px] w-full md:h-[88vh] md:min-h-[560px]">
        <div className="absolute inset-0 -z-20">
          {welcomeSlides.map((item, index) => {
            const active = index === activeSlide;
            const className = `absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-[1800ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              active ? "scale-100 opacity-100" : "scale-[1.06] opacity-0"
            }`;

            return (
              <video
                key={item.src}
                src={active ? item.src : undefined}
                aria-label={item.alt}
                aria-hidden={!active}
                autoPlay={active}
                loop
                muted
                playsInline
                ref={handleHeroVideoRef}
                preload={active ? "auto" : "none"}
                className={className}
                style={{ filter: "brightness(1.06) contrast(1.2) saturate(1.4)" }}
                onLoadedMetadata={(event) => setWelcomeVideoPlaybackSpeed(event.currentTarget)}
              />
            );
          })}
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/50 via-black/35 to-black/85" />
        <HeroVideoTreatment />

        <div className="absolute right-8 top-8 z-10 flex justify-center px-3 text-center">
          <div className="flex flex-col items-center rounded-xl bg-black/55 px-5 py-3 text-center backdrop-blur-sm ring-1 ring-white/15">
            <BrandLogo className="mx-auto h-auto w-20 drop-shadow-lg" />
            <p className="mt-2 font-display text-xs font-medium tracking-[0.18em] text-white/90">
              Spaces that Inspire
            </p>
          </div>
        </div>

        <div className="relative z-10 mx-auto max-w-7xl h-full px-4 sm:px-6 flex flex-col justify-end pb-16 md:pb-16 text-white">
          <div className="md:translate-y-6">
            <div className="mb-3 text-[10px] font-medium uppercase tracking-[0.2em] text-white/75">
              Johannesburg · Kyalami &amp; Rosebank
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.h1
                key={heroCaption}
                initial={{ opacity: 0, y: 22, filter: "blur(10px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -16, filter: "blur(8px)" }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="font-display text-3xl sm:text-5xl md:text-5xl lg:text-7xl font-semibold tracking-tight max-w-3xl leading-[1.02] text-balance"
              >
                {heroCaption}
              </motion.h1>
            </AnimatePresence>
            <p className="mt-4 sm:mt-5 text-sm sm:text-base md:text-lg text-white/85 max-w-xl leading-relaxed">
              Private offices, meeting rooms and shared workspace — made for the way you work.
            </p>
          </div>
          <div className="mt-5 sm:mt-7 flex flex-wrap items-center justify-end gap-3">
            <Button size="lg" className="gap-1.5" onClick={onOpenBooking}>
              Book a tour <ArrowRight className="size-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="bg-white/10 border-white/30 text-white hover:bg-white/20 hover:text-white gap-1.5"
              onClick={onOpenTourSelector}
            >
              <Play className="size-4" /> Virtual tour
            </Button>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/75">
            <span className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-400" /> Kyalami and Rosebank</span>
            <span className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-400" /> Private offices</span>
            <span className="flex items-center gap-1.5"><Check className="size-3.5 text-emerald-400" /> Meeting rooms</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void toggleSoundtrack()}
          aria-label={soundtrackPlaying ? "Mute welcome soundtrack" : "Play welcome soundtrack"}
          aria-pressed={soundtrackPlaying}
          title={soundtrackPlaying ? "Mute welcome soundtrack" : "Play welcome soundtrack"}
          className="absolute left-5 top-5 z-20 grid size-11 place-items-center rounded-full border border-white/30 bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
        >
          {soundtrackPlaying ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </button>
        {welcomeSlides.length > 1 && (
          <>
            <button
              aria-label="Previous slide"
              onClick={() => setActiveSlide((activeSlide - 1 + welcomeSlides.length) % welcomeSlides.length)}
              className="hidden md:grid absolute left-5 top-1/2 -translate-y-1/2 size-11 place-items-center rounded-full bg-white/10 border border-white/20 text-white backdrop-blur hover:bg-white/20"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              aria-label="Next slide"
              onClick={() => setActiveSlide((activeSlide + 1) % welcomeSlides.length)}
              className="hidden md:grid absolute right-5 top-1/2 -translate-y-1/2 size-11 place-items-center rounded-full bg-white/10 border border-white/20 text-white backdrop-blur hover:bg-white/20"
            >
              <ChevronRight className="size-5" />
            </button>

            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2">
              {welcomeSlides.map((item, index) => (
                <button
                  key={item.src}
                  aria-label={`Show hero slide ${index + 1} of ${welcomeSlides.length}`}
                  aria-pressed={index === activeSlide}
                  onClick={() => setActiveSlide(index)}
                  className={`h-1.5 rounded-full transition-all ${index === activeSlide ? "w-8 bg-white" : "w-3 bg-white/40 hover:bg-white/70"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CHOOSE YOUR NEED — the decision fork                                */
/* ------------------------------------------------------------------ */
function ChooseYourNeed({ onOpenTour }: { onOpenTour: (id: Tour["id"]) => void }) {
  const needs = [
    {
      icon: Building2,
      title: "Private office",
      desc: "A dedicated, lockable space for your team.",
      tour: "kyalami" as Tour["id"],
      cta: "See offices",
    },
    {
      icon: Users,
      title: "Shared workspace",
      desc: "Flexible desks and lounge space in Rosebank.",
      tour: "rosebank" as Tour["id"],
      cta: "See shared space",
    },
    {
      icon: Presentation,
      title: "Meeting room",
      desc: "Boardrooms for client sessions and reviews.",
      tour: "kyalami" as Tour["id"],
      cta: "See meeting rooms",
    },
    {
      icon: Landmark,
      title: "Event venue",
      desc: "Union Station for company gatherings.",
      tour: "union-station" as Tour["id"],
      cta: "See the venue",
    },
  ];
  return (
    <section id="choose" className="py-16 md:py-20 border-b bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl mb-10">
          <div className="text-[11px] uppercase tracking-[0.18em] text-brand font-medium mb-2">
            Start here
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            What are you looking for?
          </h2>
          <p className="mt-3 text-muted-foreground">
            Pick a path and take a virtual tour of the actual spaces.
          </p>
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(22rem,0.8fr)]">
          <div className="grid gap-3 sm:grid-cols-2">
            {needs.map((n) => (
              <button
                key={n.title}
                onClick={() => onOpenTour(n.tour)}
                className="group card-soft flex w-full items-start gap-4 p-5 text-left transition hover:ring-2 hover:ring-brand/40"
              >
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <n.icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{n.title}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{n.desc}</p>
                  <div className="mt-3 flex items-center gap-1 text-sm font-medium text-brand transition-all group-hover:gap-2">
                    {n.cta} <ArrowRight className="size-3.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>
          <aside className="flex flex-col items-center gap-4">
            <MonthlyInvoiceCard />
            <Button asChild variant="outline" className="gap-2">
              <Link to="/about">
                Learn more <ArrowRight className="size-4" />
              </Link>
            </Button>
          </aside>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* LOCATIONS — real per-branch content, driven by tours registry       */
/* ------------------------------------------------------------------ */
function Locations({ onOpenTour, onOpenBooking }: {
  onOpenTour: (id: Tour["id"]) => void;
  onOpenBooking: (branch: string, tab: BookingTab) => void;
}) {
  const live = branches.filter(
    (b) => b.status === "live" && (b.name === "Kyalami" || b.name === "Rosebank"),
  );

  return (
    <section id="locations" className="py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl mb-10">
          <div className="text-[11px] uppercase tracking-[0.18em] text-brand font-medium mb-2">
            Locations
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            Choose your office location: Kyalami or Rosebank.
          </h2>
          <p className="mt-3 text-muted-foreground">
            Each branch has its own dedicated offices and workspaces. Choose the location where
            you want to base your team.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {live.map((b) => {
            const tour = tours[b.name.toLowerCase() as Tour["id"]];
            if (!tour) return null;
            const preview = tour.spaces.slice(0, 4);
            return (
              <article key={b.id} className="card-soft overflow-hidden group">
                <div className="aspect-16/10 overflow-hidden">
                  <div className="grid h-full grid-cols-2 grid-rows-2 gap-1 bg-background">
                    {preview.map((s, i) => (
                      <img
                        key={s.id}
                        src={s.image}
                        alt={`${b.name} ${s.name}`}
                        loading="lazy"
                        className={`h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03] ${preview.length === 3 && i === 0 ? "col-span-2" : ""}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MapPin className="size-3" /> {b.city} · {b.region}
                  </div>
                  <h3 className="font-display text-2xl font-semibold mt-1">{b.name}</h3>
                  <p className="text-sm text-muted-foreground mt-2">{tour.tagline}</p>
                  <p className="text-xs text-muted-foreground mt-3 pt-3 border-t">
                    {tour.spaces.length} spaces available to explore
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => onOpenTour(tour.id)}>
                      <Play className="mr-1.5 size-3.5" /> Virtual tour
                    </Button>
                    <Button
                      size="sm"
                      className="bg-[#3f472e] text-white hover:bg-[#303923]"
                      onClick={() => onOpenBooking(b.name, "tour")}
                    >
                      Book a visit <ArrowRight className="size-3.5 ml-1" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onOpenBooking(b.name, "space")}>
                      Book a space
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onOpenBooking(b.name, "lease")}>
                      Lease office space
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* EXPERIENCE — tightened, verifiable amenities                       */
/* ------------------------------------------------------------------ */
function Experience() {
  const amenities = [
    { icon: Wifi, t: "Work-ready offices", d: "Furnished, lockable, connected from day one." },
    { icon: Presentation, t: "Meeting rooms", d: "Boardrooms and meeting spaces for real conversations." },
    { icon: Coffee, t: "Café & shared areas", d: "A change of scene between meetings and focus." },
    { icon: ShieldCheck, t: "Access & security", d: "Controlled entry, secure parking." },
  ];
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl mb-10">
          <div className="text-[11px] uppercase tracking-[0.18em] text-brand font-medium mb-2">
            The experience
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            Professional space, with room for people.
          </h2>
          <p className="mt-3 text-muted-foreground">
            Step out of the office for a conversation, settle into a quieter room, or bring the team together around a table.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {amenities.map((a) => (
            <div key={a.t} className="card-soft p-5">
              <div className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand mb-3">
                <a.icon className="size-5" />
              </div>
              <div className="font-medium text-sm">{a.t}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{a.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* UNION STATION — elevated first-class events path                    */
/* ------------------------------------------------------------------ */
function UnionStationFeature({ onOpenTour, onOpenBooking }: { onOpenTour: () => void; onOpenBooking: () => void }) {
  const tour = tours["union-station"];
  return (
    <section id="union-station" className="py-16 md:py-24 bg-primary text-primary-foreground relative overflow-hidden">
      <div className="absolute inset-0 surface-grid opacity-[0.06]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 grid lg:grid-cols-2 gap-10 lg:gap-12 items-center">
        <div>
          <Badge variant="outline" className="mb-4 gap-1.5 bg-white/10 border-white/25 text-white">
            <Landmark className="size-3" /> Union Station · Events
          </Badge>
          <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            A distinctive setting for your next company event.
          </h2>
          <p className="mt-5 text-white/80 leading-relaxed">
            Grand Hall, Garden Patio, Event Dining and an intimate Dining Room — explore the venue room by room, then share your event brief.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Corporate events and gatherings",
              "Grand Hall up to 120 guests",
              "Options discussed around your event brief",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <Check className="size-4 text-emerald-400 shrink-0 mt-0.5" /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              className="gap-1.5 border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              onClick={onOpenTour}
            >
              <Play className="size-4" /> Virtual tour
            </Button>
            <Button type="button" variant="secondary" className="gap-1.5" onClick={onOpenBooking}>
              Book Union Station <ArrowRight className="size-4" />
            </Button>
            <Button
              type="button"
              asChild
              variant="outline"
              className="gap-1.5 border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link to="/union-station-events">
                Learn more <ChevronRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
        <div className="relative">
          <div className="grid aspect-4/3 grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-lg shadow-2xl">
            {tour.spaces.slice(0, 4).map((s) => (
              <img
                key={s.id}
                src={s.image}
                alt={`Union Station ${s.name}`}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                */
/* ------------------------------------------------------------------ */
function FAQ() {
  return (
    <section id="faq" className="py-16 md:py-24 bg-muted/30 border-y">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center mb-10">
          <div className="text-[11px] uppercase tracking-[0.18em] text-brand font-medium mb-2">
            FAQ
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-semibold">
            Frequently Asked Questions…and Answers
          </h2>
        </div>
        <div className="space-y-3">
          {welcomeFaqs.map((item) => (
            <details key={item.question} className="card-soft p-5 group">
              <summary className="font-medium cursor-pointer flex justify-between items-center gap-3">
                {item.question}
                <span className="text-muted-foreground group-open:rotate-45 transition-transform">
                  +
                </span>
              </summary>
              <p className="text-sm text-muted-foreground mt-2">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* BOOKING — tours, day bookings, and office leases                    */
/* ------------------------------------------------------------------ */
function BookingSection({ open, onOpenChange, onOpenBooking, initialBranch, initialTab, sectionClassName = "" }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenBooking: (branch: string, tab: BookingTab) => void;
  initialBranch: string;
  initialTab: BookingTab;
  sectionClassName?: string;
}) {
  const live = branches.filter((b) => b.status === "live");
  const [publicSpaces, setPublicSpaces] = useState<PublicBookingSpace[]>([]);
  const [spacesLoading, setSpacesLoading] = useState(false);
  const [spacesError, setSpacesError] = useState("");

  /* ---- Tour request form ---- */
  const [tourName, setTourName] = useState("");
  const [tourEmail, setTourEmail] = useState("");
  const [tourPhone, setTourPhone] = useState("");
  const [tourBranch, setTourBranch] = useState(initialBranch);
  const [tourSpaceId, setTourSpaceId] = useState("");
  const [tourGuests, setTourGuests] = useState("1");
  const [tourDate, setTourDate] = useState(tomorrowDate);
  const [tourTime, setTourTime] = useState("10:00");
  const [tourAvailability, setTourAvailability] = useState<PublicSpaceAvailability[]>([]);
  const [tourAvailabilityLoading, setTourAvailabilityLoading] = useState(false);
  const [tourAvailabilityError, setTourAvailabilityError] = useState("");
  const [tourAvailabilityCheckedFor, setTourAvailabilityCheckedFor] = useState("");
  const [tourNotes, setTourNotes] = useState("");

  /* ---- Space request form ---- */
  const [spaceName, setSpaceName] = useState("");
  const [spaceEmail, setSpaceEmail] = useState("");
  const [spacePhone, setSpacePhone] = useState("");
  const [spaceCompany, setSpaceCompany] = useState("");
  const [spaceBranch, setSpaceBranch] = useState(initialBranch);
  const [spaceId, setSpaceId] = useState("");
  const [spaceKind, setSpaceKind] = useState<"boardroom" | "day_office" | null>(null);
  const [spaceGuests, setSpaceGuests] = useState("1");
  const [spaceDate, setSpaceDate] = useState(tomorrowDate);
  const [spaceStart, setSpaceStart] = useState("09:00");
  const [spaceEnd, setSpaceEnd] = useState("13:00");
  const [spaceMenuServed, setSpaceMenuServed] = useState<"yes" | "no" | "">("");
  const [spaceMenuSelections, setSpaceMenuSelections] = useState<string[]>([]);
  const [spaceAvailability, setSpaceAvailability] = useState<PublicSpaceAvailability[]>([]);
  const [spaceAvailabilityLoading, setSpaceAvailabilityLoading] = useState(false);
  const [spaceAvailabilityError, setSpaceAvailabilityError] = useState("");
  const [spaceAvailabilityCheckedFor, setSpaceAvailabilityCheckedFor] = useState("");
  const [spaceNotes, setSpaceNotes] = useState("");

  /* ---- Confirmation ---- */
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [requestReference, setRequestReference] = useState("");
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [confirmationEmailStatus, setConfirmationEmailStatus] = useState("Sending confirmation…");
  const [activeTab, setActiveTab] = useState<BookingTab>(initialTab);

  useEffect(() => {
    if (!open) return;
    setTourBranch(initialBranch);
    setSpaceBranch(initialBranch);
    setSpaceKind(null);
    setSpaceMenuServed("");
    setSpaceMenuSelections([]);
    setActiveTab(initialTab);
  }, [open, initialBranch, initialTab]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadPublicSpaces = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setSpacesError("Workspace data is not configured.");
        setPublicSpaces([]);
        return;
      }
      setSpacesLoading(true);
      setSpacesError("");
      const { data, error } = await supabase.rpc("get_public_booking_spaces");
      if (cancelled) return;
      setSpacesLoading(false);
      if (error) {
        setSpacesError(`Could not load available spaces: ${error.message}`);
        setPublicSpaces([]);
        return;
      }
      const rows = (data ?? []) as Array<
        Omit<PublicBookingSpace, "capacity" | "area_sqm"> & {
          capacity: number | string | null;
          area_sqm: number | string | null;
        }
      >;
      setPublicSpaces(rows.map((space) => ({
        ...space,
        capacity: space.capacity === null ? null : Number(space.capacity),
        area_sqm: space.area_sqm === null ? null : Number(space.area_sqm),
      })));
    };
    void loadPublicSpaces();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const tourSpaces = useMemo(
    () => publicSpaces.filter((space) => space.can_tour && space.branch_name === tourBranch),
    [publicSpaces, tourBranch],
  );
  const requestSpaces = useMemo(
    () => publicSpaces.filter((space) =>
      space.can_request &&
      space.status === "shared" &&
      space.branch_name === spaceBranch &&
      (spaceKind === "boardroom"
        ? space.category === "meeting_room"
        : spaceKind === "day_office" && space.category === "office")),
    [publicSpaces, spaceBranch, spaceKind],
  );
  const leaseSpaces = useMemo(
    () => publicSpaces.filter((space) =>
      space.can_request &&
      space.status === "vacant" &&
      space.category === "office" &&
      space.branch_name === spaceBranch),
    [publicSpaces, spaceBranch],
  );
  const tourBranches = useMemo(
    () => Array.from(new Set(publicSpaces.filter((space) => space.can_tour).map((space) => space.branch_name))),
    [publicSpaces],
  );
  const requestBranches = useMemo(
    () => Array.from(new Set(publicSpaces
      .filter((space) =>
        space.can_request &&
        space.status === "shared" &&
        (spaceKind === "boardroom"
          ? space.category === "meeting_room"
          : spaceKind === "day_office" && space.category === "office"))
      .map((space) => space.branch_name))),
    [publicSpaces, spaceKind],
  );
  const leaseBranches = useMemo(
    () => Array.from(new Set(publicSpaces
      .filter((space) => space.can_request && space.status === "vacant" && space.category === "office")
      .map((space) => space.branch_name))),
    [publicSpaces],
  );
  const activeRequestBranches = activeTab === "lease" ? leaseBranches : requestBranches;
  const activeRequestSpaces = activeTab === "lease" ? leaseSpaces : requestSpaces;
  const selectedTourSpace = tourSpaces.find((space) => space.id === tourSpaceId);
  const selectedRequestSpace = activeRequestSpaces.find((space) => space.id === spaceId);
  const selectedTourSpaceId = selectedTourSpace?.id ?? "";
  const selectedRequestSpaceId = selectedRequestSpace?.id ?? "";
  const tourAvailabilityKey = selectedTourSpace ? `${selectedTourSpace.id}:${tourDate}` : "";
  const tourAvailabilityReady = tourAvailabilityCheckedFor === tourAvailabilityKey;
  const tourEndTime = oneHourAfter(tourTime);
  const tourStartsAt = Date.parse(`${tourDate}T${tourTime}:00+02:00`);
  const tourEndsAt = Date.parse(`${tourDate}T${tourEndTime}:00+02:00`);
  const tourSlotUnavailable = tourAvailability.some(
    (slot) => Date.parse(slot.starts_at) < tourEndsAt && Date.parse(slot.ends_at) > tourStartsAt,
  );
  const isLeaseRequest = activeTab === "lease";
  const canRequestMenu = activeTab === "space" && (spaceBranch === "Kyalami" || spaceBranch === "Rosebank");
  const isFullDayOfficeRequest = selectedRequestSpace?.category === "office";
  const requestStartTime = isFullDayOfficeRequest ? "00:00" : spaceStart;
  const requestEndTime = isFullDayOfficeRequest ? "23:59" : spaceEnd;
  const spaceAvailabilityKey = selectedRequestSpace ? `${selectedRequestSpace.id}:${spaceDate}` : "";
  const spaceAvailabilityReady = spaceAvailabilityCheckedFor === spaceAvailabilityKey;
  const requestStartsAt = Date.parse(`${spaceDate}T${requestStartTime}:00+02:00`);
  const requestEndsAt = Date.parse(`${spaceDate}T${requestEndTime}:00+02:00`);
  const requestSlotUnavailable = spaceAvailability.some(
    (slot) =>
      Date.parse(slot.starts_at) < requestEndsAt &&
      Date.parse(slot.ends_at) > requestStartsAt,
  );

  useEffect(() => {
    if (tourBranches.length > 0 && !tourBranches.includes(tourBranch)) {
      setTourBranch(tourBranches[0]);
    }
  }, [tourBranch, tourBranches]);
  useEffect(() => {
    if (activeRequestBranches.length > 0 && !activeRequestBranches.includes(spaceBranch)) {
      setSpaceBranch(activeRequestBranches[0]);
    }
  }, [activeRequestBranches, spaceBranch]);
  useEffect(() => {
    if (!tourSpaces.some((space) => space.id === tourSpaceId)) {
      setTourSpaceId(tourSpaces[0]?.id ?? "");
    }
  }, [tourSpaceId, tourSpaces]);
  useEffect(() => {
    if (!activeRequestSpaces.some((space) => space.id === spaceId)) {
      setSpaceId(activeRequestSpaces[0]?.id ?? "");
    }
  }, [activeRequestSpaces, spaceId]);
  useEffect(() => {
    const capacity = selectedTourSpace?.capacity;
    if (capacity === null || capacity === undefined) return;
    const guests = Number.parseInt(tourGuests, 10);
    if (!Number.isInteger(guests) || guests < 1) {
      setTourGuests("1");
    } else if (guests > capacity) {
      setTourGuests(String(capacity));
    }
  }, [selectedTourSpace?.capacity, tourGuests]);
  useEffect(() => {
    const capacity = selectedRequestSpace?.capacity;
    if (capacity === null || capacity === undefined) return;
    const guests = Number.parseInt(spaceGuests, 10);
    if (!Number.isInteger(guests) || guests < 1) {
      setSpaceGuests("1");
    } else if (guests > capacity) {
      setSpaceGuests(String(capacity));
    }
  }, [selectedRequestSpace?.capacity, spaceGuests]);

  useEffect(() => {
    if (!open || (activeTab !== "space" && activeTab !== "lease") || !selectedRequestSpaceId || !spaceDate) {
      setSpaceAvailability([]);
      setSpaceAvailabilityLoading(false);
      setSpaceAvailabilityError("");
      setSpaceAvailabilityCheckedFor("");
      return;
    }
    let cancelled = false;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setSpaceAvailabilityError("Workspace availability is not configured.");
      setSpaceAvailability([]);
      return;
    }
    const dayStart = new Date(`${spaceDate}T00:00:00+02:00`);
    const nextDay = new Date(dayStart);
    nextDay.setDate(nextDay.getDate() + 1);
    setSpaceAvailabilityLoading(true);
    setSpaceAvailabilityError("");
    setSpaceAvailabilityCheckedFor("");
    void Promise.resolve(supabase.rpc("get_public_facility_space_availability", {
      p_space_id: selectedRequestSpaceId,
      p_from: dayStart.toISOString(),
      p_to: nextDay.toISOString(),
    })).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        setSpaceAvailability([]);
        setSpaceAvailabilityError(`Could not check availability: ${error.message}`);
      } else {
        setSpaceAvailability((data ?? []) as PublicSpaceAvailability[]);
        setSpaceAvailabilityCheckedFor(`${selectedRequestSpaceId}:${spaceDate}`);
      }
      setSpaceAvailabilityLoading(false);
    }).catch((cause: unknown) => {
      if (cancelled) return;
      setSpaceAvailability([]);
      setSpaceAvailabilityError(
        cause instanceof Error ? `Could not check availability: ${cause.message}` : "Could not check availability.",
      );
      setSpaceAvailabilityLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, open, selectedRequestSpaceId, spaceDate]);

  useEffect(() => {
    if (!open || activeTab !== "tour" || !selectedTourSpaceId || !tourDate) {
      setTourAvailability([]);
      setTourAvailabilityLoading(false);
      setTourAvailabilityError("");
      setTourAvailabilityCheckedFor("");
      return;
    }
    let cancelled = false;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setTourAvailabilityError("Workspace availability is not configured.");
      setTourAvailability([]);
      return;
    }
    const dayStart = new Date(`${tourDate}T00:00:00+02:00`);
    const nextDay = new Date(dayStart);
    nextDay.setDate(nextDay.getDate() + 1);
    setTourAvailabilityLoading(true);
    setTourAvailabilityError("");
    setTourAvailabilityCheckedFor("");
    void Promise.resolve(supabase.rpc("get_public_facility_space_availability", {
      p_space_id: selectedTourSpaceId,
      p_from: dayStart.toISOString(),
      p_to: nextDay.toISOString(),
    })).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        setTourAvailability([]);
        setTourAvailabilityError(`Could not check availability: ${error.message}`);
      } else {
        setTourAvailability((data ?? []) as PublicSpaceAvailability[]);
        setTourAvailabilityCheckedFor(`${selectedTourSpaceId}:${tourDate}`);
      }
      setTourAvailabilityLoading(false);
    }).catch((cause: unknown) => {
      if (cancelled) return;
      setTourAvailability([]);
      setTourAvailabilityError(
        cause instanceof Error ? `Could not check availability: ${cause.message}` : "Could not check availability.",
      );
      setTourAvailabilityLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, open, selectedTourSpaceId, tourDate]);

  const submitRequest = async (details: {
    name: string;
    email: string;
    phone: string;
    company: string;
    spaceId: string;
    requestType: "tour" | "space" | "lease";
    date: string;
    startTime: string;
    endTime: string;
    guests: string;
    notes: string;
  }) => {
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim()) ||
      details.phone.trim().length < 5
    ) {
      toast.error("Enter a valid email address and phone number.");
      return false;
    }
    if (details.notes.trim().length > 2000) {
      toast.error("Menu selections and notes must be 2,000 characters or fewer.");
      return false;
    }
    const startsAt = Date.parse(`${details.date}T${details.startTime}:00+02:00`);
    const guests = Number.parseInt(details.guests, 10);
    if (
      !Number.isFinite(startsAt) ||
      startsAt <= Date.now() ||
      !Number.isInteger(guests) ||
      guests < 1 ||
      guests > 1000
    ) {
      toast.error("Choose a future date and time, and a guest count between 1 and 1,000.");
      return false;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Your request could not be sent. Please try again later.");
      return false;
    }
    const { data, error } = await supabase.rpc("create_public_facility_request", {
      p_space_id: details.spaceId,
      p_request_type: details.requestType,
      p_contact_name: details.name.trim(),
      p_contact_email: details.email.trim(),
      p_contact_phone: details.phone.trim(),
      p_company_name: details.company.trim() || details.name.trim(),
      p_booking_date: details.date,
      p_starts_at: details.startTime,
      p_ends_at: details.endTime,
      p_guests: guests,
      p_notes: details.notes.trim() || null,
    });
    if (error) {
      toast.error(error.message);
      return false;
    }
    const booking = data as OneOffBookingResult;
    setRequestReference(booking.reference);
    setConfirmationEmail(details.email.trim());
    setConfirmationEmailStatus("Sending confirmation…");
    setConfirmationOpen(true);
    const { data: delivery, error: deliveryError } = await supabase.functions.invoke(
      "deliver-booking-emails",
      { body: { booking_id: booking.booking_id, email_token: booking.email_token } },
    );
    if (deliveryError || delivery?.failed > 0) {
      setConfirmationEmailStatus("Delivery needs attention");
      toast.warning(`Request ${booking.reference} was saved, but email delivery needs attention.`);
    } else {
      setConfirmationEmailStatus("Sent");
      toast.success(`Request ${booking.reference} received. A confirmation email has been sent.`);
    }
    return true;
  };

  const submitTour = async () => {
    if (!tourName.trim() || !tourEmail.trim() || !tourPhone.trim()) {
      toast.error("Please complete your name, email and phone.");
      return;
    }
    if (tourTime >= "23:00") {
      toast.error("Choose a tour start time before 23:00.");
      return;
    }
    if (!selectedTourSpace) {
      toast.error("Choose an available space to tour.");
      return;
    }
    if (tourAvailabilityLoading || !tourAvailabilityReady || tourAvailabilityError) {
      toast.error(tourAvailabilityError || "Wait for the selected tour time availability check.");
      return;
    }
    if (tourSlotUnavailable) {
      toast.error("That tour time is no longer available. Choose another time.");
      return;
    }
    const ok = await submitRequest({
      name: tourName,
      email: tourEmail,
      phone: tourPhone,
      company: "",
      spaceId: selectedTourSpace.id,
      requestType: "tour",
      date: tourDate,
      startTime: tourTime,
      endTime: tourEndTime,
      guests: tourGuests,
      notes: tourNotes,
    });
    if (ok) {
      setTourName("");
      setTourEmail("");
      setTourPhone("");
      setTourGuests("1");
    }
  };

  const submitSpace = async () => {
    if (!spaceName.trim() || !spaceEmail.trim() || !spacePhone.trim()) {
      toast.error("Please complete your name, email and phone.");
      return;
    }
    if (!isFullDayOfficeRequest && spaceEnd <= spaceStart) {
      toast.error("Booking end time must be after the start time.");
      return;
    }
    if (!selectedRequestSpace) {
      toast.error("Choose an available space to request.");
      return;
    }
    if (canRequestMenu && !spaceMenuServed) {
      toast.error("Choose whether you would like a menu served.");
      return;
    }
    const guests = Number.parseInt(spaceGuests, 10);
    if (
      selectedRequestSpace.capacity !== null &&
      Number.isInteger(guests) &&
      guests > selectedRequestSpace.capacity
    ) {
      toast.error(`This space can accommodate up to ${selectedRequestSpace.capacity} people.`);
      return;
    }
    const ok = await submitRequest({
      name: spaceName,
      email: spaceEmail,
      phone: spacePhone,
      company: spaceCompany,
      spaceId: selectedRequestSpace.id,
      requestType: isLeaseRequest ? "lease" : "space",
      date: spaceDate,
      startTime: requestStartTime,
      endTime: requestEndTime,
      guests: spaceGuests,
      notes: [
        canRequestMenu
          ? formatUnionStationMenuRequirements(
            spaceMenuServed === "yes" ? spaceMenuSelections : [],
            [],
            "",
            spaceMenuServed === "yes",
          )
          : "",
        spaceNotes.trim(),
      ].filter(Boolean).join("\n\n"),
    });
    if (ok) {
      setSpaceName("");
      setSpaceEmail("");
      setSpacePhone("");
      setSpaceCompany("");
      setSpaceMenuServed("");
      setSpaceMenuSelections([]);
    }
  };

  return (
    <>
      <section id="book" className={`${sectionClassName} border-b py-10 md:py-14`}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-4 sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-semibold">Book a visit or find your space</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose a branch and send your request to its team.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="bg-[#3f472e] text-white hover:bg-[#303923]"
              onClick={() => onOpenBooking(initialBranch, "tour")}
            >
              Book a visit
            </Button>
            <Button variant="outline" onClick={() => onOpenBooking(initialBranch, "space")}>Book a space</Button>
            <Button variant="outline" onClick={() => onOpenBooking(initialBranch, "lease")}>Lease office space</Button>
          </div>
        </div>
      </section>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[92vh] w-[calc(100%-1rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100%-2rem)]">
          <DialogHeader className="border-b px-5 py-4 pr-12 text-left sm:px-7">
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-brand">Office &amp; Co · {activeTab === "tour" ? "Visit" : activeTab === "lease" ? "Office lease enquiry" : "Space booking"}</div>
            <DialogTitle className="mt-1 font-display text-xl sm:text-2xl">
              {activeTab === "tour" ? "Book a visit" : activeTab === "lease" ? "Lease office space" : "Book a space"}
            </DialogTitle>
            <DialogDescription>
              {activeTab === "tour"
                ? "Choose a branch and preferred time for a guided visit. The branch team will confirm your request."
                : activeTab === "lease"
                  ? "Choose from offices currently available for lease. The branch team will confirm availability, pricing and terms."
                  : "Choose a boardroom or day office, then select a branch and time."}
            </DialogDescription>
          </DialogHeader>
          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              const nextTab = value as BookingTab;
              setActiveTab(nextTab);
              if (nextTab === "space") setSpaceKind(null);
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="border-b px-4 py-3 sm:px-7">
              <TabsList className="grid grid-cols-3 w-full">
                <TabsTrigger value="tour" className="gap-1.5 text-xs sm:text-sm">
                  <Play className="size-3.5" /> Book a tour
                </TabsTrigger>
                <TabsTrigger value="space" className="gap-1.5 text-xs sm:text-sm">
                  <SquareStack className="size-3.5" /> Book a space
                </TabsTrigger>
                <TabsTrigger value="lease" className="gap-1.5 text-xs sm:text-sm">
                  <Building2 className="size-3.5" /> Lease office
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ---- TOUR TAB ---- */}
            <TabsContent value="tour" className="mt-0 min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Full name <span className="text-red-500">*</span></label>
                  <Input value={tourName} onChange={(e) => setTourName(e.target.value)} placeholder="Jane Doe" className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Email <span className="text-red-500">*</span></label>
                  <Input type="email" value={tourEmail} onChange={(e) => setTourEmail(e.target.value)} placeholder="jane@company.com" className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Phone <span className="text-red-500">*</span></label>
                  <Input type="tel" value={tourPhone} onChange={(e) => setTourPhone(e.target.value)} placeholder="+27 ..." className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Branch</label>
                  <select value={tourBranch} onChange={(e) => { setTourBranch(e.target.value); setTourSpaceId(""); }} disabled={spacesLoading || tourBranches.length === 0} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                    {tourBranches.map((name) => {
                      const branch = live.find((item) => item.name === name);
                      return <option key={name} value={name}>{name}{branch?.city ? ` — ${branch.city}` : ""}</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Space to tour</label>
                  <select value={tourSpaceId} onChange={(e) => setTourSpaceId(e.target.value)} disabled={spacesLoading || tourSpaces.length === 0} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                    <option value="">{spacesLoading ? "Loading available spaces…" : "Select a space"}</option>
                    {tourSpaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.space_name} · {space.capacity === null ? "Capacity not recorded" : `${space.capacity} people`} · {space.area_sqm === null ? "Size not recorded" : `${space.area_sqm} m²`}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedTourSpace ? (
                  <p className="sm:col-span-2 -mt-2 text-xs text-muted-foreground">
                    {selectedTourSpace.space_name} · {selectedTourSpace.capacity === null ? "Capacity not recorded" : `${selectedTourSpace.capacity} people`} · {selectedTourSpace.area_sqm === null ? "Size not recorded" : `${selectedTourSpace.area_sqm} m²`}
                  </p>
                ) : null}
                {!spacesLoading && !spacesError && tourSpaces.length === 0 ? (
                  <p className="sm:col-span-2 text-sm text-muted-foreground">
                    No tourable spaces are listed for this branch yet. Please contact the branch team.
                  </p>
                ) : null}
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Visitors</label>
                  {selectedTourSpace?.capacity != null ? (
                    <select value={tourGuests} onChange={(e) => setTourGuests(e.target.value)} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                      {guestCountOptions(selectedTourSpace.capacity).map((count) => (
                        <option key={count} value={count}>{count} {count === 1 ? "visitor" : "visitors"}</option>
                      ))}
                    </select>
                  ) : (
                    <Input type="number" min="1" max="1000" value={tourGuests} onChange={(e) => setTourGuests(e.target.value)} className="bg-muted/30" />
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Preferred date</label>
                  <Input type="date" value={tourDate} onChange={(e) => setTourDate(e.target.value)} className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Preferred time</label>
                  <Input type="time" max="22:59" value={tourTime} onChange={(e) => setTourTime(e.target.value)} className="bg-muted/30" />
                </div>
                <div className="sm:col-span-2 rounded-md border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">
                        Tour availability · {new Date(`${tourDate}T00:00:00`).toLocaleDateString("en-ZA")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Tours are one-hour appointments. Requested, quoted, and confirmed bookings hold their time slots.
                      </p>
                    </div>
                    <Badge variant={tourSlotUnavailable ? "destructive" : "secondary"}>
                      {tourAvailabilityLoading || !tourAvailabilityReady
                        ? "Checking…"
                        : tourSlotUnavailable
                          ? "Unavailable"
                          : "Available"}
                    </Badge>
                  </div>
                  {tourAvailabilityError ? (
                    <p role="alert" className="mt-2 text-sm text-destructive">{tourAvailabilityError}</p>
                  ) : null}
                  {!tourAvailabilityLoading && !tourAvailabilityError && tourAvailability.length ? (
                    <ul className="mt-3 space-y-1 border-t pt-2">
                      {tourAvailability.map((slot) => (
                        <li key={`${slot.starts_at}-${slot.ends_at}`} className="flex justify-between gap-3 text-xs">
                          <span>
                            {new Date(slot.starts_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                            {" – "}
                            {new Date(slot.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="capitalize text-muted-foreground">
                            {slot.status === "requested" ? "Awaiting review" : slot.status === "quoted" ? "Quote pending" : "Booked"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium">Notes (optional)</label>
                  <Textarea value={tourNotes} onChange={(e) => setTourNotes(e.target.value)} rows={3} className="bg-muted/30 resize-none" placeholder="Who's coming, what you'd like to see…" />
                </div>
              </div>
              {spacesError ? <p role="alert" className="mt-4 text-sm text-destructive">{spacesError}</p> : null}
              <div className="mt-6 flex justify-end">
                <Button
                  onClick={submitTour}
                  disabled={
                    spacesLoading ||
                    !selectedTourSpace ||
                    tourAvailabilityLoading ||
                    !tourAvailabilityReady ||
                    Boolean(tourAvailabilityError) ||
                    tourSlotUnavailable
                  }
                  className="gap-1.5 px-6 bg-brand hover:bg-brand/90 text-white"
                >
                  <CheckCircle2 className="size-4" /> Request tour
                </Button>
              </div>
            </TabsContent>

            {/* ---- SPACE TAB ---- */}
            <TabsContent value={activeTab === "lease" ? "lease" : "space"} className="mt-0 min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
              {activeTab === "space" && !spaceKind ? (
                <div>
                  <h3 className="mb-1 font-medium">What type of space do you need?</h3>
                  <p className="mb-4 text-sm text-muted-foreground">Choose a boardroom or a day office to see matching availability.</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => { setSpaceKind("boardroom"); setSpaceId(""); }}
                      className="rounded-xl border p-5 text-left transition hover:border-brand hover:bg-brand/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Presentation className="mb-3 size-6 text-brand" />
                      <span className="block font-semibold">Boardroom</span>
                      <span className="mt-1 block text-sm text-muted-foreground">Book a boardroom or meeting room by the hour.</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSpaceKind("day_office"); setSpaceId(""); }}
                      className="rounded-xl border p-5 text-left transition hover:border-brand hover:bg-brand/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Building2 className="mb-3 size-6 text-brand" />
                      <span className="block font-semibold">Day office</span>
                      <span className="mt-1 block text-sm text-muted-foreground">Book a shared, bookable office for the day.</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
              {activeTab === "space" ? (
                <Button type="button" variant="ghost" size="sm" className="mb-3 -ml-2" onClick={() => { setSpaceKind(null); setSpaceId(""); }}>
                  <ChevronLeft className="mr-1 size-4" /> Choose another space type
                </Button>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Full name <span className="text-red-500">*</span></label>
                  <Input value={spaceName} onChange={(e) => setSpaceName(e.target.value)} placeholder="Jane Doe" className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Company</label>
                  <Input value={spaceCompany} onChange={(e) => setSpaceCompany(e.target.value)} placeholder="Acme Inc." className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Email <span className="text-red-500">*</span></label>
                  <Input type="email" value={spaceEmail} onChange={(e) => setSpaceEmail(e.target.value)} placeholder="jane@company.com" className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">Phone <span className="text-red-500">*</span></label>
                  <Input type="tel" value={spacePhone} onChange={(e) => setSpacePhone(e.target.value)} placeholder="+27 ..." className="bg-muted/30" />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium">Branch</label>
                  <select value={spaceBranch} onChange={(e) => { setSpaceBranch(e.target.value); setSpaceId(""); }} disabled={spacesLoading || activeRequestBranches.length === 0} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                    {activeRequestBranches.map((name) => {
                      const branch = live.find((item) => item.name === name);
                      return <option key={name} value={name}>{name}{branch?.city ? ` — ${branch.city}` : ""}</option>;
                    })}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium">{isLeaseRequest ? "Office available for lease" : spaceKind === "day_office" ? "Day office" : "Boardroom / meeting room"}</label>
                  <select value={spaceId} onChange={(e) => setSpaceId(e.target.value)} disabled={spacesLoading || activeRequestSpaces.length === 0} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                    <option value="">{spacesLoading ? "Loading available spaces…" : "Select a space"}</option>
                    {activeRequestSpaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.space_name} · {space.capacity === null ? "Capacity not recorded" : `${space.capacity} people`} · {space.area_sqm === null ? "Size not recorded" : `${space.area_sqm} m²`}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedRequestSpace ? (
                  <p className="sm:col-span-2 -mt-2 text-xs text-muted-foreground">
                    {selectedRequestSpace.space_name} · {selectedRequestSpace.capacity === null ? "Capacity not recorded" : `${selectedRequestSpace.capacity} people`} · {selectedRequestSpace.area_sqm === null ? "Size not recorded" : `${selectedRequestSpace.area_sqm} m²`}
                  </p>
                ) : null}
                {!spacesLoading && !spacesError && activeRequestSpaces.length === 0 ? (
                  <p className="sm:col-span-2 text-sm text-muted-foreground">
                    {isLeaseRequest
                      ? "No offices are currently listed as available for lease at this branch."
                      : spaceKind === "day_office"
                        ? "No bookable day offices are listed for this branch yet."
                        : "No bookable boardrooms or meeting rooms are listed for this branch yet."}
                  </p>
                ) : null}
                <div>
                  <label className="mb-1.5 block text-xs font-medium">{isLeaseRequest ? "Preferred move-in date" : "Date"}</label>
                  <Input type="date" value={spaceDate} onChange={(e) => setSpaceDate(e.target.value)} className="bg-muted/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">People / seats needed</label>
                  {selectedRequestSpace?.capacity != null ? (
                    <select value={spaceGuests} onChange={(e) => setSpaceGuests(e.target.value)} className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm">
                      {guestCountOptions(selectedRequestSpace.capacity).map((count) => (
                        <option key={count} value={count}>{count} {count === 1 ? "person" : "people"}</option>
                      ))}
                    </select>
                  ) : (
                    <Input type="number" min="1" max="1000" value={spaceGuests} onChange={(e) => setSpaceGuests(e.target.value)} className="bg-muted/30" />
                  )}
                </div>
                {canRequestMenu ? (
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-medium">
                      Would you like a menu served? <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={spaceMenuServed}
                      onChange={(event) => {
                        const value = event.target.value as "yes" | "no" | "";
                        setSpaceMenuServed(value);
                        if (value !== "yes") setSpaceMenuSelections([]);
                      }}
                      className="w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-sm"
                    >
                      <option value="">Choose an option</option>
                      <option value="yes">Yes, I’d like to choose menu items</option>
                      <option value="no">No menu, thank you</option>
                    </select>
                  </div>
                ) : null}
                {canRequestMenu && spaceMenuServed === "yes" ? (
                  <div className="sm:col-span-2">
                    <UnionStationMenuPicker
                      selectedItemIds={spaceMenuSelections}
                      onToggle={(itemId) => setSpaceMenuSelections((current) =>
                        current.includes(itemId)
                          ? current.filter((selected) => selected !== itemId)
                          : [...current, itemId])}
                      idPrefix="space-booking-menu"
                    />
                  </div>
                ) : null}
                {isFullDayOfficeRequest ? (
                  <div className="sm:col-span-2 rounded-md border bg-muted/20 p-3 text-sm">
                    <p className="font-medium">{isLeaseRequest ? "Office lease enquiry" : "Full-day day office request"}</p>
                    <p className="mt-1 text-muted-foreground">
                      {isLeaseRequest
                        ? "The team will confirm the office's availability and lease terms for your preferred move-in date."
                        : "This office will be reserved for the whole selected date while the branch reviews your request."}
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium">Start time</label>
                      <Input type="time" value={spaceStart} onChange={(e) => setSpaceStart(e.target.value)} className="bg-muted/30" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium">End time</label>
                      <Input type="time" value={spaceEnd} onChange={(e) => setSpaceEnd(e.target.value)} className="bg-muted/30" />
                    </div>
                  </>
                )}
                <div className="sm:col-span-2 rounded-md border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">
                        Availability · {new Date(`${spaceDate}T00:00:00`).toLocaleDateString("en-ZA")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {isFullDayOfficeRequest
                          ? isLeaseRequest
                            ? "Existing requests or bookings on your preferred move-in date will be shown here."
                            : "A full-day request is unavailable if any booking overlaps that date."
                          : "Requested, quoted, and confirmed bookings hold their time slots."}
                      </p>
                    </div>
                    <Badge variant={requestSlotUnavailable ? "destructive" : "secondary"}>
                      {spaceAvailabilityLoading || !spaceAvailabilityReady
                        ? "Checking…"
                        : requestSlotUnavailable
                          ? "Unavailable"
                          : "Available"}
                    </Badge>
                  </div>
                  {spaceAvailabilityError ? (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      {spaceAvailabilityError}
                    </p>
                  ) : null}
                  {!spaceAvailabilityLoading && !spaceAvailabilityError && spaceAvailability.length ? (
                    <ul className="mt-3 space-y-1 border-t pt-2">
                      {spaceAvailability.map((slot) => (
                        <li key={`${slot.starts_at}-${slot.ends_at}`} className="flex justify-between gap-3 text-xs">
                          <span>
                            {new Date(slot.starts_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                            {" – "}
                            {new Date(slot.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="capitalize text-muted-foreground">
                            {slot.status === "requested" ? "Awaiting review" : slot.status === "quoted" ? "Quote pending" : "Booked"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium">Notes (optional)</label>
                  <Textarea value={spaceNotes} onChange={(e) => setSpaceNotes(e.target.value)} rows={3} className="bg-muted/30 resize-none" placeholder="Catering, AV, layout requirements…" />
                </div>
              </div>
              {spacesError ? <p role="alert" className="mt-4 text-sm text-destructive">{spacesError}</p> : null}
              <div className="mt-6 flex justify-end">
                <Button
                  onClick={submitSpace}
                  disabled={
                    spacesLoading ||
                    !selectedRequestSpace ||
                    spaceAvailabilityLoading ||
                    !spaceAvailabilityReady ||
                    Boolean(spaceAvailabilityError) ||
                    requestSlotUnavailable
                  }
                  className="gap-1.5 px-6 bg-brand hover:bg-brand/90 text-white"
                >
                  <CheckCircle2 className="size-4" /> {isLeaseRequest ? "Send lease enquiry" : "Book this space"}
                </Button>
              </div>
                </>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Confirmation */}
      <Dialog open={confirmationOpen} onOpenChange={setConfirmationOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Request received</DialogTitle>
            <DialogDescription>
              The branch team will check availability and prepare a quote. This is not a confirmed reservation, and no invoice is due yet. We'll email you with the next step.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border bg-muted/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Request reference</span>
              <span className="text-sm text-muted-foreground">{requestReference || "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Status</span>
              <span className="rounded-full bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-600">
                Awaiting availability review
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Email confirmation</span>
              <span className="text-sm text-muted-foreground">
                {confirmationEmail} · {confirmationEmailStatus}
              </span>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmationOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* FINAL CTA                                                          */
/* ------------------------------------------------------------------ */
function FinalCTA({ onOpenBooking }: { onOpenBooking: (tab: BookingTab) => void }) {
  return (
    <section className="py-16 md:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="rounded-2xl bg-primary text-primary-foreground p-8 md:p-12 text-center relative overflow-hidden shadow-elevated">
          <div className="absolute inset-0 surface-grid opacity-[0.06]" />
          <h2 className="relative font-display text-3xl md:text-4xl font-semibold">
            Come see it for yourself.
          </h2>
          <p className="relative text-white/70 mt-3 max-w-xl mx-auto">
            Take the virtual tour, then book a visit at Kyalami or Rosebank.
          </p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="secondary" onClick={() => onOpenBooking("tour")}>
              Book a tour
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="bg-transparent text-white border-white/30 hover:bg-white/10 hover:text-white"
              onClick={() => onOpenBooking("space")}
            >
              Book a space
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="bg-transparent text-white border-white/30 hover:bg-white/10 hover:text-white"
              onClick={() => onOpenBooking("lease")}
            >
              Lease office space
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FOOTER                                                             */
/* ------------------------------------------------------------------ */
function Footer() {
  return (
    <footer className="border-t py-12 text-sm">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-md bg-primary">
              <BrandLogo className="size-5 object-contain" />
            </div>
            <span className="font-display font-semibold">Office &amp; Co</span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Private offices and meeting rooms in Kyalami and Rosebank. Union Station for corporate events.
          </p>
        </div>
        <BranchContactCards className="grid gap-6 sm:grid-cols-2 lg:col-span-2" />
        {[
          {
            t: "Company",
            l: [
              { label: "About Office & Co", href: "/about" },
              "Careers",
              "Press",
              "Contact",
            ],
          },
          {
            t: "Legal",
            l: [
              { label: "Terms and Conditions", href: "/terms" },
              { label: "Privacy Policy (POPIA)", href: "/privacy" },
              { label: "Security", href: "/privacy#security" },
              { label: "Cookies", href: "/privacy#cookies" },
            ],
          },
        ].map((c) => (
          <div key={c.t}>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium mb-3">
              {c.t}
            </div>
            <ul className="space-y-2 text-foreground/80">
              {c.l.map((item) => {
                const label = typeof item === "string" ? item : item.label;
                const href = typeof item === "string" ? "#" : item.href;
                return (
                  <li key={label}>
                    <a href={href} className="hover:text-foreground">
                      {label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-10 pt-6 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div>© {new Date().getFullYear()} Office &amp; Co Group · Anthony Manas, Group CEO</div>
        <div>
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
        </div>
      </div>
    </footer>
  );
}