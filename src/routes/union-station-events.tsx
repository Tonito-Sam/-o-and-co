import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Landmark,
  MapPin,
  Play,
  Sparkles,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnionStationBookingDialog } from "@/components/UnionStationBookingDialog";
import { VirtualTour } from "@/components/VirtualTour";
import { tours } from "@/lib/tours";
import { requestTourLandscape } from "@/lib/tour-orientation";
import unionStationLogo from "../../WhatsApp Image 2026-12-04 at 11.07.56 AM.jpeg";

export const Route = createFileRoute("/union-station-events")({
  head: () => ({
    meta: [
      { title: "Union Station | Events, dining & celebrations in Johannesburg" },
      {
        name: "description",
        content:
          "Discover Union Station, a character-filled Johannesburg venue for company events, celebrations, dining and memorable gatherings.",
      },
      { property: "og:title", content: "Union Station — Gather somewhere memorable" },
      {
        property: "og:description",
        content:
          "Explore the Grand Hall, Garden Patio and dining spaces at Union Station. Share your event brief and request a tailored quote.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: UnionStationEventsPage,
});

const eventSpaces = [
  {
    name: "The Grand Hall",
    capacity: "Up to 120 guests",
    description: "A character-rich setting for company celebrations, launches and dinners.",
    image: "/union-station/grand-hall.jpg",
  },
  {
    name: "The Garden Patio",
    capacity: "Up to 60 guests",
    description: "An open-air setting for welcome drinks, relaxed receptions and fresh-air breaks.",
    image: "/union-station/garden-patio.jpg",
  },
  {
    name: "Event Dining",
    capacity: "Seats up to 40",
    description: "A warm dining room for shared tables, team meals and special occasions.",
    image: "/union-station/event-dining.jpg",
  },
  {
    name: "The Dining Room",
    capacity: "Seats up to 12",
    description: "An intimate space for private dinners and smaller gatherings.",
    image: "/union-station/dining-room.jpg",
  },
];

const archiveGalleryPhotos = import.meta.glob<string>(
  "../assets/union-station-gallery/*.jpg",
  { eager: true, query: "?url", import: "default" },
);

const photoStories = [
  ...eventSpaces.map((space) => ({
    id: `venue-${space.name}`,
    title: space.name,
    image: space.image,
    description: space.description,
  })),
  ...Object.entries(archiveGalleryPhotos)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([path, image], index) => ({
      id: path,
      title: `Union Station view ${String(index + 1).padStart(2, "0")}`,
      image,
      description: "Landscape photograph of the Union Station venue.",
    })),
  ...tours["union-station"].spaces.map((space) => ({
    id: space.id,
    title: space.name,
    image: space.image,
    description: space.description,
  })),
];

const journalNotes = [
  {
    category: "Planning guide",
    title: "Choosing a space for your company event",
    excerpt: "Start with the feeling you want guests to take away, then match the room and layout to it.",
    body:
      "A focused workshop, a seated dinner and a lively celebration each need a different rhythm. Consider how guests will arrive, where conversations will happen and whether the event moves between indoor and outdoor spaces. Union Station's team can help shape the layout around your brief.",
  },
  {
    category: "Hosting well",
    title: "Make the most of a shared table",
    excerpt: "Good food and a thoughtful seating plan can turn a meal into the heart of the event.",
    body:
      "Think about the pace of the evening, dietary needs and the kind of conversation you want to encourage. Share these details early so the events team can talk through menus, service and room setup with you.",
  },
  {
    category: "Venue notes",
    title: "Take the conversation outside",
    excerpt: "A garden moment can give a gathering a natural pause and a fresh change of scene.",
    body:
      "Use an outdoor space as a welcome point, a break between sessions or a relaxed close to the day. When you request a quote, include your preferred timing and any weather or access considerations.",
  },
];

function UnionStationEventsPage() {
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const venueTour = tours["union-station"];

  const openTour = () => {
    requestTourLandscape();
    setTourOpen(true);
  };

  return (
    <main className="min-h-screen bg-[#f7f5f0] text-[#201e1b]">
      <section className="relative isolate min-h-[88svh] overflow-hidden bg-[#171511] text-white">
        <img
          src="/union-station/grand-hall.jpg"
          alt="An elegant event space at Union Station"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
          fetchPriority="high"
          style={{ filter: "brightness(1.03) contrast(1.05) saturate(1.08)" }}
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/55 to-black/20" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/55 via-transparent to-black/25" />

        <header className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-5 sm:px-8">
          <Link to="/union-station-events" className="flex items-center gap-3" aria-label="Union Station home">
            <span className="grid size-14 place-items-center overflow-hidden rounded-full bg-white p-1 shadow-lg">
              <img src={unionStationLogo} alt="" className="h-full w-full object-contain" />
            </span>
            <span className="hidden text-xs font-medium uppercase tracking-[0.2em] text-white/85 sm:block">
              Events · Dining · Gatherings
            </span>
          </Link>
          <nav aria-label="Union Station" className="hidden items-center gap-6 text-sm text-white/85 lg:flex">
            <a href="#spaces" className="transition hover:text-white">Spaces</a>
            <a href="#gallery" className="transition hover:text-white">Gallery</a>
            <a href="#journal" className="transition hover:text-white">Journal</a>
            <a href="#visit" className="transition hover:text-white">Find us</a>
          </nav>
          <Button
            onClick={() => setQuoteOpen(true)}
            className="bg-[#d6b77a] text-[#201e1b] hover:bg-[#e2c995]"
          >
            Book Union Station <ArrowRight className="ml-2 size-4" />
          </Button>
        </header>

        <div className="mx-auto flex min-h-[calc(88svh-88px)] max-w-7xl items-center px-5 pb-20 pt-10 sm:px-8">
          <div className="max-w-3xl">
            <p className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.24em] text-[#ead4a6]">
              <Landmark className="size-4" /> Johannesburg · Union Station
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[0.98] tracking-tight text-balance sm:text-6xl lg:text-7xl">
              Gather somewhere
              <span className="block font-light italic text-[#ead4a6]">memorable.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/85 sm:text-lg">
              A distinctive venue for company celebrations, private dining and the moments worth
              bringing people together for.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => setQuoteOpen(true)}
                className="bg-[#d6b77a] text-[#201e1b] hover:bg-[#e2c995]"
              >
                Request an event quote <ArrowRight className="ml-2 size-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={openTour}
                className="border-white/45 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <Play className="mr-2 size-4" /> Take the virtual tour
              </Button>
            </div>
            <a href="#spaces" className="mt-12 inline-flex items-center gap-2 text-sm text-white/75 hover:text-white">
              Explore the spaces <ArrowDown className="size-4" />
            </a>
          </div>
        </div>
      </section>

      <section className="border-b border-[#e6e0d5] bg-white">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-8 sm:grid-cols-3 sm:px-8">
          {[
            { icon: Sparkles, title: "Distinctive atmosphere", text: "A memorable backdrop for meaningful occasions." },
            { icon: Utensils, title: "Food worth gathering for", text: "Catering options shaped around your event brief." },
            { icon: CalendarDays, title: "Events made personal", text: "A dedicated team to help plan the details." },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f4efe4] text-[#8b6a36]">
                <item.icon className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold">{item.title}</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="spaces" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#8b6a36]">The venue</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Spaces with their own character.
              </h2>
              <p className="mt-3 text-muted-foreground">
                From a lively company gathering to an intimate dinner, explore the settings and
                share what you have in mind.
              </p>
            </div>
            <Button variant="outline" onClick={openTour}>
              Explore every room <ChevronRight className="ml-1 size-4" />
            </Button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {eventSpaces.map((space) => (
              <article key={space.name} className="group overflow-hidden rounded-xl border border-[#e7e1d7] bg-white shadow-sm">
                <div className="aspect-[4/3] overflow-hidden">
                  <img
                    src={space.image}
                    alt={space.name}
                    loading="lazy"
                    className="h-full w-full object-cover brightness-[1.03] contrast-[1.05] saturate-[1.08] transition duration-500 group-hover:scale-[1.04]"
                  />
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8b6a36]">{space.capacity}</p>
                  <h3 className="mt-2 font-display text-xl font-semibold">{space.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{space.description}</p>
                  <button
                    type="button"
                    onClick={() => setQuoteOpen(true)}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#76582b] hover:underline"
                  >
                    Ask about this space <ArrowRight className="size-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="gallery" className="scroll-mt-8 bg-[#211e19] px-5 py-20 text-white sm:px-8 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-9 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#e2c995]">A look around</p>
            <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Picture the occasion.</h2>
            <p className="mt-3 leading-7 text-white/70">
              Explore every landscape view of Union Station, from the event spaces to the finer details.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {photoStories.map((story) => (
              <figure
                key={story.id}
                className="group relative aspect-[4/3] overflow-hidden rounded-lg"
              >
                <img
                  src={story.image}
                  alt={story.title}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover brightness-[1.03] contrast-[1.05] saturate-[1.08] transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                <figcaption className="absolute inset-x-0 bottom-0 p-5">
                  <h3 className="font-display text-lg font-semibold">{story.title}</h3>
                  <p className="mt-1 max-w-sm text-xs leading-5 text-white/75">{story.description}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section id="journal" className="scroll-mt-8 px-5 py-20 sm:px-8 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#8b6a36]">The Union Station journal</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Ideas for getting together.
              </h2>
              <p className="mt-3 text-muted-foreground">
                Planning inspiration, hosting notes and ways to make an occasion feel considered.
              </p>
            </div>
            <span className="text-xs text-muted-foreground">Event planning inspiration</span>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {journalNotes.map((post) => (
              <article key={post.title} className="flex flex-col rounded-xl border border-[#e7e1d7] bg-white p-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#8b6a36]">{post.category}</p>
                <h3 className="mt-3 font-display text-xl font-semibold leading-snug">{post.title}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{post.excerpt}</p>
                <details className="group mt-5 border-t border-[#eee9e0] pt-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-[#76582b]">
                    Read the note
                    <ChevronRight className="size-4 transition group-open:rotate-90" />
                  </summary>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{post.body}</p>
                </details>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8 lg:pb-28">
        <div className="mx-auto grid max-w-7xl overflow-hidden rounded-2xl bg-[#e9e1d2] md:grid-cols-2">
          <img
            src="/union-station/garden-patio.jpg"
            alt="Garden Patio at Union Station"
            loading="lazy"
            className="h-72 w-full object-cover brightness-[1.03] contrast-[1.05] saturate-[1.08] md:h-full"
          />
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#76582b]">Your event, your way</p>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight">
              Tell us what you’re bringing people together for.
            </h2>
            <p className="mt-4 leading-7 text-[#5b554c]">
              Share your preferred date, guest numbers and event plans. Our team will help shape
              the right space, catering and setup, then come back with a tailored quote.
            </p>
            <Button
              onClick={() => setQuoteOpen(true)}
              className="mt-6 w-fit bg-[#201e1b] text-white hover:bg-[#39352e]"
            >
              Start your event enquiry <ArrowRight className="ml-2 size-4" />
            </Button>
          </div>
        </div>
      </section>

      <footer id="visit" className="scroll-mt-8 bg-[#171511] px-5 py-12 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center overflow-hidden rounded-full bg-white p-1">
                <img src={unionStationLogo} alt="" className="h-full w-full object-contain" />
              </span>
              <div>
                <p className="font-display text-lg font-semibold">Union Station</p>
                <p className="text-xs text-white/65">Events · Dining · Gatherings</p>
              </div>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-white/70">
              <MapPin className="size-4 text-[#e2c995]" /> Johannesburg, South Africa
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" asChild className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link to="/welcome">Office &amp; Co home</Link>
            </Button>
            <Button onClick={() => setQuoteOpen(true)} className="bg-[#d6b77a] text-[#201e1b] hover:bg-[#e2c995]">
              Request a quote <ArrowRight className="ml-2 size-4" />
            </Button>
          </div>
        </div>
      </footer>

      <UnionStationBookingDialog open={quoteOpen} onOpenChange={setQuoteOpen} />
      <VirtualTour
        tour={venueTour}
        open={tourOpen}
        onOpenChange={setTourOpen}
        onRequestTour={() => {
          setTourOpen(false);
          setQuoteOpen(true);
        }}
      />
    </main>
  );
}
