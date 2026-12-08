import { useEffect, useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type BookingCalendarItem = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  status: string;
  branchName?: string;
  subtitle?: string;
  allDay?: boolean;
  isRoom?: boolean;
};

type BookingCalendarProps = {
  bookings: BookingCalendarItem[];
  loading?: boolean;
  onVisibleRangeChange?: (from: string, to: string) => void;
  splitLayout?: boolean;
};

const activeStatuses = new Set(["confirmed", "checked_in", "invoiced", "in_use"]);
const bookedStatuses = new Set([...activeStatuses, "approved", "booked", "completed"]);
const pendingStatuses = new Set([
  "held",
  "pending",
  "pending_review",
  "requested",
  "submitted",
  "in_review",
  "quoted",
  "invoice_sent",
]);

const formatTime = (value: string) =>
  new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(value),
  );

const formatCountdown = (remainingMs: number) => {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

const dateKey = (date: Date) => format(date, "yyyy-MM-dd");

export function BookingCalendar({
  bookings,
  loading = false,
  onVisibleRangeChange,
  splitLayout = false,
}: BookingCalendarProps) {
  const [displayMonth, setDisplayMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [now, setNow] = useState(() => Date.now());
  const monthGrid = useMemo(() => {
    const monthStart = startOfMonth(displayMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 });
    return {
      days: eachDayOfInterval({ start: gridStart, end: gridEnd }),
      from: dateKey(gridStart),
      to: dateKey(gridEnd),
    };
  }, [displayMonth]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    onVisibleRangeChange?.(monthGrid.from, monthGrid.to);
  }, [monthGrid.from, monthGrid.to, onVisibleRangeChange]);

  const bookingsByDay = useMemo(() => {
    const grouped = new Map<string, BookingCalendarItem[]>();
    for (const booking of bookings) {
      const key = dateKey(new Date(booking.startsAt));
      const dayBookings = grouped.get(key) ?? [];
      dayBookings.push(booking);
      grouped.set(key, dayBookings);
    }
    for (const dayBookings of grouped.values()) {
      dayBookings.sort((left, right) => left.startsAt.localeCompare(right.startsAt));
    }
    return grouped;
  }, [bookings]);

  const inUseBookings = bookings.filter((booking) => {
    const start = new Date(booking.startsAt).getTime();
    const end = new Date(booking.endsAt).getTime();
    return (
      booking.isRoom === true &&
      activeStatuses.has(booking.status.toLowerCase()) &&
      start <= now &&
      end > now
    );
  });
  const visibleBookings = bookings.filter((booking) => {
    const bookingDate = dateKey(new Date(booking.startsAt));
    return bookingDate >= monthGrid.from && bookingDate <= monthGrid.to;
  });
  const selectedBookings = bookingsByDay.get(dateKey(selectedDate)) ?? [];

  const showMonth = (nextMonth: Date) => {
    setDisplayMonth(startOfMonth(nextMonth));
    if (!isSameMonth(selectedDate, nextMonth)) {
      setSelectedDate(startOfMonth(nextMonth));
    }
  };
  const goToToday = () => {
    const today = new Date();
    setDisplayMonth(startOfMonth(today));
    setSelectedDate(today);
  };

  return (
    <Card
      className={`overflow-hidden ${
        splitLayout
          ? "grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.9fr)]"
          : ""
      }`}
    >
      <div className={`flex flex-wrap items-center justify-between gap-4 border-b p-4 sm:p-5 ${splitLayout ? "xl:col-span-2" : ""}`}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-brand/10 text-brand">
            <CalendarDays className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">{format(displayMonth, "MMMM yyyy")}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{loading ? "Updating schedule…" : `${visibleBookings.length} bookings in this view`}</span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="size-2 rounded-sm bg-brand/40" />
                Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="size-2 rounded-sm bg-amber-300" />
                Pending
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={goToToday}>
            Today
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Previous month"
            onClick={() => showMonth(subMonths(displayMonth, 1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Next month"
            onClick={() => showMonth(addMonths(displayMonth, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto xl:min-w-0">
        <div className={splitLayout ? "min-w-[600px] xl:min-w-0" : "min-w-[700px]"}>
          <div className="grid grid-cols-7 border-b bg-muted/30">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div key={day} className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthGrid.days.map((day) => {
              const dayBookings = bookingsByDay.get(dateKey(day)) ?? [];
              const isSelected = isSameDay(day, selectedDate);
              const isCurrentMonth = isSameMonth(day, displayMonth);
              const hasBooked = dayBookings.some((booking) =>
                bookedStatuses.has(booking.status.toLowerCase()),
              );
              const hasPending = dayBookings.some((booking) =>
                pendingStatuses.has(booking.status.toLowerCase()),
              );
              const dayStatusLabel = [
                hasBooked ? "booked" : "",
                hasPending ? "pending" : "",
              ].filter(Boolean).join(" and ");
              const dayBackgroundClass = hasBooked && hasPending
                ? "bg-gradient-to-br from-brand/10 to-amber-50"
                : hasPending
                  ? "bg-amber-50"
                  : hasBooked
                    ? "bg-brand/10"
                    : "bg-card";
              return (
                <button
                  key={dateKey(day)}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${format(day, "EEEE, d MMMM yyyy")}, ${dayBookings.length} bookings${dayStatusLabel ? `, ${dayStatusLabel}` : ""}`}
                  onClick={() => {
                    setSelectedDate(day);
                    if (!isCurrentMonth) showMonth(day);
                  }}
                  className={`min-h-24 border-b border-r p-2 text-left transition-colors hover:bg-muted/40 ${
                    isSelected ? "ring-2 ring-inset ring-brand" : ""
                  } ${dayBackgroundClass} ${isCurrentMonth ? "" : "text-muted-foreground/60"}`}
                >
                  <span className={`grid size-7 place-items-center rounded-full text-xs ${
                    isSameDay(day, new Date()) ? "bg-brand text-brand-foreground" : ""
                  }`}>
                    {format(day, "d")}
                  </span>
                  <span className="mt-1 block space-y-1">
                    {dayBookings.slice(0, 2).map((booking) => {
                      const bookingIsActive =
                        booking.isRoom === true &&
                        activeStatuses.has(booking.status.toLowerCase()) &&
                        new Date(booking.startsAt).getTime() <= now &&
                        new Date(booking.endsAt).getTime() > now;
                      return (
                        <span
                          key={booking.id}
                          className={`block truncate rounded px-1.5 py-1 text-[10px] leading-tight ${
                            bookingIsActive
                              ? "bg-success/15 font-semibold text-success"
                              : "bg-brand/10 text-brand"
                          }`}
                        >
                          {!booking.allDay ? `${formatTime(booking.startsAt)} ` : ""}
                          {booking.title}
                        </span>
                      );
                    })}
                    {dayBookings.length > 2 ? (
                      <span className="block px-1 text-[10px] text-muted-foreground">
                        +{dayBookings.length - 2} more
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className={`grid gap-5 p-4 sm:p-5 ${
          splitLayout
            ? "xl:col-start-2 xl:row-start-2 xl:grid-cols-1"
            : "lg:grid-cols-[1fr_0.8fr]"
        }`}
      >
        <section>
          <h3 className="font-display font-semibold">{format(selectedDate, "EEEE, d MMMM")}</h3>
          {selectedBookings.length ? (
            <ul className="mt-3 divide-y">
              {selectedBookings.map((booking) => {
                const bookingIsActive =
                  booking.isRoom === true &&
                  activeStatuses.has(booking.status.toLowerCase()) &&
                  new Date(booking.startsAt).getTime() <= now &&
                  new Date(booking.endsAt).getTime() > now;
                return (
                  <li key={booking.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{booking.title}</p>
                      {booking.branchName ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3" /> {booking.branchName}
                        </p>
                      ) : null}
                      {booking.subtitle ? (
                        <p className="mt-1 text-xs text-muted-foreground">{booking.subtitle}</p>
                      ) : null}
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock3 className="size-3" />
                        {booking.allDay ? "All day" : `${formatTime(booking.startsAt)} – ${formatTime(booking.endsAt)}`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge variant={booking.status === "confirmed" ? "default" : "outline"}>
                        {booking.status.replaceAll("_", " ")}
                      </Badge>
                      {bookingIsActive ? (
                        <Badge className="bg-success/15 text-success hover:bg-success/15">
                          In use · {formatCountdown(new Date(booking.endsAt).getTime() - now)}
                        </Badge>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No bookings on this date.
            </p>
          )}
        </section>

        <aside className="rounded-xl border bg-muted/20 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display font-semibold">Rooms in use now</h3>
            <Badge variant={inUseBookings.length ? "default" : "secondary"}>
              {loading ? "—" : inUseBookings.length}
            </Badge>
          </div>
          {loading ? (
            <p className="mt-3 text-sm text-muted-foreground">Updating live room status…</p>
          ) : inUseBookings.length ? (
            <ul className="mt-3 divide-y">
              {inUseBookings.map((booking) => (
                <li key={booking.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="font-medium">{booking.title}</p>
                  {booking.branchName ? (
                    <p className="mt-1 text-xs text-muted-foreground">{booking.branchName}</p>
                  ) : null}
                  <p className="mt-1 text-sm font-semibold tabular-nums text-success">
                    Ends in {formatCountdown(new Date(booking.endsAt).getTime() - now)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No rooms are currently in use.</p>
          )}
        </aside>
      </div>
    </Card>
  );
}
