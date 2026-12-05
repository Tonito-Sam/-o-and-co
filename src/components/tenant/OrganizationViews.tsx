import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  Check,
  Clock3,
  Coffee,
  DoorOpen,
  LifeBuoy,
  LoaderCircle,
  MapPin,
  ShoppingBag,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSupabaseClient } from "@/lib/supabase";
import { dispatchInvoiceEmail } from "@/lib/invoice-email";
import { formatZAR } from "@/lib/mock";
import { UnionStationBookingDialog } from "@/components/UnionStationBookingDialog";
import { AvailableFacilitySpacesGallery } from "@/components/AvailableFacilitySpacesGallery";

type Branch = { id: string; name: string; city: string | null; status: string };
type OrganizationContext = { userId: string; organizationId: string; branchId: string };
type ResourceType = "room" | "facility_space" | "office" | "desk" | "parking" | "equipment";
type Resource = {
  id: string;
  branchId: string;
  name: string;
  type: ResourceType;
  detail: string;
  rate: number;
  ratePeriod: "hour" | "month";
  bookingMode?: "room_allowance" | "event_quote";
};
type FacilityBookingSlot = { starts_at: string; ends_at: string; status: string };
type InvoiceRow = {
  id: string;
  reference: string;
  amount_zar: number;
  status: string;
  issued_at: string;
  due_at: string;
  paid_at: string | null;
  metadata: Record<string, unknown> | null;
};
type UnionStationRequestRow = {
  id: string;
  reference: string;
  event_type: string;
  event_date: string;
  status: string;
  estimate_zar: number;
};
type TicketRow = {
  id: string;
  reference: string | null;
  subject: string;
  body: string | null;
  priority: string;
  status: string;
  created_at: string;
};
type TicketMessageRow = {
  id: string;
  ticket_id: string;
  author_id: string;
  message: string;
  created_at: string;
};

function toLocalDateTimeInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

async function getOrganizationContext(): Promise<OrganizationContext> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Workspace data is not configured.");
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error(authError?.message || "Sign in to continue.");
  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("organization_id,branch_id")
    .eq("user_id", auth.user.id)
    .eq("status", "active")
    .maybeSingle();
  if (error || !membership) throw new Error(error?.message || "No active organization was found.");
  return {
    userId: auth.user.id,
    organizationId: membership.organization_id,
    branchId: membership.branch_id,
  };
}

async function getLiveBranches() {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Workspace data is not configured.");
  const { data, error } = await supabase
    .from("branches")
    .select("id,name,city,status")
    .eq("status", "live")
    .order("name");
  if (error) throw error;
  return (data ?? []) as Branch[];
}

async function getBranchResources(branchId: string): Promise<Resource[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Workspace data is not configured.");
  const [
    sectionsResult,
    roomsResult,
    facilitySpacesResult,
    officesResult,
    desksResult,
    parkingResult,
    equipmentResult,
  ] = await Promise.all([
    supabase
      .from("branch_sections")
      .select("section_key")
      .eq("branch_id", branchId)
      .eq("enabled", true),
    supabase
      .from("rooms")
      .select("id,branch_id,name,kind,capacity,hourly_zar,is_active")
      .eq("branch_id", branchId)
      .eq("is_active", true),
    supabase
      .from("facility_spaces")
      .select("id,branch_id,name,category")
      .eq("branch_id", branchId)
      .eq("is_bookable", true)
      .eq("status", "shared"),
    supabase
      .from("branch_offices")
      .select("id,branch_id,name,capacity,monthly_zar,status")
      .eq("branch_id", branchId)
      .eq("status", "available"),
    supabase
      .from("branch_desks")
      .select("id,branch_id,name,desk_type,monthly_zar,status")
      .eq("branch_id", branchId)
      .eq("status", "available"),
    supabase
      .from("branch_parking_spaces")
      .select("id,branch_id,name,parking_type,monthly_zar,status")
      .eq("branch_id", branchId)
      .eq("status", "available"),
    supabase
      .from("branch_equipment")
      .select("id,branch_id,name,category,available_quantity,hourly_zar,is_active")
      .eq("branch_id", branchId)
      .eq("is_active", true)
      .gt("available_quantity", 0),
  ]);
  const results = [
    sectionsResult,
    roomsResult,
    facilitySpacesResult,
    officesResult,
    desksResult,
    parkingResult,
    equipmentResult,
  ];
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
  const enabled = new Set((sectionsResult.data ?? []).map((section) => section.section_key));
  const resources: Resource[] = [];
  if (enabled.has("rooms"))
    for (const item of roomsResult.data ?? [])
      resources.push({
        id: item.id,
        branchId: item.branch_id,
        name: item.name,
        type: "room",
        detail: `${item.kind} · capacity ${item.capacity}`,
        rate: item.hourly_zar ?? 0,
        ratePeriod: "hour",
      });
  for (const item of facilitySpacesResult.data ?? [])
    resources.push({
      id: item.id,
      branchId: item.branch_id,
      name: item.name,
      type: "facility_space",
      detail:
        item.category === "meeting_room"
          ? "Boardroom / meeting room"
          : "Event space · quote provided after request",
      rate: 0,
      ratePeriod: "hour",
      bookingMode: item.category === "meeting_room" ? "room_allowance" : "event_quote",
    });
  if (enabled.has("offices"))
    for (const item of officesResult.data ?? [])
      resources.push({
        id: item.id,
        branchId: item.branch_id,
        name: item.name,
        type: "office",
        detail: `Private office · ${item.capacity} desks`,
        rate: item.monthly_zar ?? 0,
        ratePeriod: "month",
      });
  if (enabled.has("desks"))
    for (const item of desksResult.data ?? [])
      resources.push({
        id: item.id,
        branchId: item.branch_id,
        name: item.name,
        type: "desk",
        detail: item.desk_type.replaceAll("_", " "),
        rate: item.monthly_zar ?? 0,
        ratePeriod: "month",
      });
  if (enabled.has("parking"))
    for (const item of parkingResult.data ?? [])
      resources.push({
        id: item.id,
        branchId: item.branch_id,
        name: item.name,
        type: "parking",
        detail: item.parking_type.replaceAll("_", " "),
        rate: item.monthly_zar ?? 0,
        ratePeriod: "month",
      });
  if (enabled.has("equipment"))
    for (const item of equipmentResult.data ?? [])
      resources.push({
        id: item.id,
        branchId: item.branch_id,
        name: item.name,
        type: "equipment",
        detail: `${item.category} · ${item.available_quantity} available`,
        rate: item.hourly_zar ?? 0,
        ratePeriod: "hour",
      });
  return resources;
}

const resourceLabel: Record<ResourceType, string> = {
  room: "Room",
  facility_space: "Boardroom / meeting space",
  office: "Private office",
  desk: "Desk",
  parking: "Parking",
  equipment: "Equipment",
};
const resourceOptionGroups: { type: ResourceType; label: string; emptyLabel: string }[] = [
  { type: "room", label: "Rooms", emptyLabel: "No rooms currently listed" },
  {
    type: "facility_space",
    label: "Boardrooms, meeting rooms & event spaces",
    emptyLabel: "No bookable spaces currently listed",
  },
  { type: "office", label: "Private offices", emptyLabel: "No private offices currently listed" },
  { type: "desk", label: "Desks", emptyLabel: "No desks currently listed" },
  { type: "parking", label: "Parking", emptyLabel: "No parking spaces currently listed" },
  { type: "equipment", label: "Equipment", emptyLabel: "No equipment currently listed" },
];

export function OrganizationFacilitiesView() {
  const navigate = useNavigate();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | ResourceType>("all");
  useEffect(() => {
    let active = true;
    void Promise.all([getOrganizationContext(), getLiveBranches()])
      .then(([context, liveBranches]) => {
        if (!active) return;
        setBranches(liveBranches);
        setBranchId(
          liveBranches.some((branch) => branch.id === context.branchId)
            ? context.branchId
            : (liveBranches[0]?.id ?? ""),
        );
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Could not load facilities.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!branchId) return;
    let active = true;
    setLoading(true);
    void getBranchResources(branchId)
      .then((items) => {
        if (active) setResources(items);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load branch availability.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  const visibleResources = useMemo(
    () => (filter === "all" ? resources : resources.filter((resource) => resource.type === filter)),
    [resources, filter],
  );
  const bookResource = (resource: Resource) => {
    sessionStorage.setItem(
      "woos.booking-selection",
      JSON.stringify({ branchId, resourceId: resource.id, resourceType: resource.type }),
    );
    void navigate({ to: "/bookings" });
  };

  return (
    <div className="mx-auto max-w-350">
      <PageHeader
        eyebrow="Your Office & Co workspace"
        title="Facilities"
        description="Explore available rooms, offices, desks, parking, and equipment at live branches."
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "room", "office", "desk", "parking", "equipment"] as const).map((type) => (
            <Button
              key={type}
              size="sm"
              variant={filter === type ? "default" : "outline"}
              onClick={() => setFilter(type)}
            >
              {type === "all" ? "All facilities" : `${resourceLabel[type]}s`}
            </Button>
          ))}
        </div>
        <select
          aria-label="Branch"
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          className="h-9 rounded-md border bg-background px-3 text-sm"
        >
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
              {branch.city ? ` · ${branch.city}` : ""}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" />
          Loading live availability…
        </div>
      ) : visibleResources.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleResources.map((resource) => (
            <Card
              key={`${resource.type}-${resource.id}`}
              className="flex flex-col p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-10 place-items-center rounded-lg bg-brand/10 text-brand">
                  <DoorOpen className="size-5" />
                </span>
                <Badge variant="secondary">Available</Badge>
              </div>
              <div className="mt-4 font-display text-lg font-semibold">{resource.name}</div>
              <p className="mt-1 text-sm capitalize text-muted-foreground">{resource.detail}</p>
              <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                <div className="text-sm font-semibold">
                  {formatZAR(resource.rate)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    / {resource.ratePeriod}
                  </span>
                </div>
                <Button size="sm" onClick={() => bookResource(resource)}>
                  Book
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-8 text-center">
          <div className="mx-auto grid size-11 place-items-center rounded-full bg-muted">
            <MapPin className="size-5 text-muted-foreground" />
          </div>
          <h2 className="mt-3 font-display text-lg font-semibold">No available facilities</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Try another branch or check back later.
          </p>
        </Card>
      )}
    </div>
  );
}

export function OrganizationBookingsView() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [resources, setResources] = useState<Resource[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState("");
  const [startsAt, setStartsAt] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 3600000)),
  );
  const [endsAt, setEndsAt] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 7200000)));
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [ownBookings, setOwnBookings] = useState<
    Array<{
      id: string;
      starts_at: string;
      ends_at: string;
      status: string;
      notes: string | null;
      space_name?: string;
      branch_name?: string;
      facility_space_category?: string;
      included_hours_applied?: number;
      overage_amount_zar?: number;
      event_quote_amount_zar?: number | null;
    }>
  >([]);
  const [includedHours, setIncludedHours] = useState(3);
  const [usedHours, setUsedHours] = useState(0);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");
  const [overageRate, setOverageRate] = useState(450);
  const [availabilitySlots, setAvailabilitySlots] = useState<FacilityBookingSlot[]>([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([getOrganizationContext(), getLiveBranches()])
      .then(async ([context, liveBranches]) => {
        if (!active) return;
        setBranches(liveBranches);
        setOrganizationId(context.organizationId);
        const initial = liveBranches.find((branch) => branch.id === context.branchId)
          ? context.branchId
          : (liveBranches[0]?.id ?? "");
        const saved = sessionStorage.getItem("woos.booking-selection");
        const selection = saved
          ? (JSON.parse(saved) as {
              branchId?: string;
              resourceId?: string;
              resourceType?: ResourceType;
            })
          : null;
        const nextBranch =
          selection?.branchId && liveBranches.some((branch) => branch.id === selection.branchId)
            ? selection.branchId
            : initial;
        setBranchId(nextBranch);
        if (selection?.resourceId) setSelectedResourceId(selection.resourceId);
        const supabase = getSupabaseClient();
        const { data: membership } = await supabase!
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", context.userId)
          .eq("status", "active")
          .maybeSingle();
        if (membership) {
          const { data: invoices } = await supabase!
            .from("invoices")
            .select("booking_id,resource_booking_id")
            .eq("organization_id", membership.organization_id);
          const invoiceBookingIds = new Set(
            (invoices ?? []).map((invoice) => invoice.booking_id).filter(Boolean),
          );
          const invoiceResourceIds = new Set(
            (invoices ?? []).map((invoice) => invoice.resource_booking_id).filter(Boolean),
          );
          const [rooms, resourcesForOrg] = await Promise.all([
            supabase!
              .from("bookings")
              .select("id,starts_at,ends_at,status,notes")
              .eq("booked_by", context.userId)
              .order("starts_at", { ascending: false })
              .limit(20),
            supabase!
              .from("branch_resource_bookings")
              .select("id,starts_at,ends_at,status,notes")
              .eq("organization_id", membership.organization_id)
              .order("starts_at", { ascending: false })
              .limit(20),
          ]);
          const [facilityBookings, settings] = await Promise.all([
            supabase!
              .from("branch_resource_bookings")
              .select(
                "id,starts_at,ends_at,status,notes,included_hours_applied,overage_amount_zar,event_quote_amount_zar,facility_spaces(name,category),branches(name)",
              )
              .eq("organization_id", membership.organization_id)
              .not("facility_space_id", "is", null)
              .order("starts_at", { ascending: false })
              .limit(20),
            supabase!
              .from("facility_booking_settings")
              .select("included_hours_monthly,overage_hourly_zar")
              .eq("id", 1)
              .single(),
          ]);
          if (active && (settings.error || facilityBookings.error)) {
            throw settings.error ?? facilityBookings.error;
          }
          if (active && settings.data) {
            setIncludedHours(Number(settings.data.included_hours_monthly));
            setOverageRate(settings.data.overage_hourly_zar);
          }
          if (active) {
            const completedFacilityBookings = facilityBookings.data ?? [];
            setOwnBookings(
              [
                ...(rooms.data ?? []).filter((booking) => invoiceBookingIds.has(booking.id)),
                ...(resourcesForOrg.data ?? []).filter((booking) =>
                  invoiceResourceIds.has(booking.id),
                ),
                ...completedFacilityBookings.map((booking) => {
                  const spaceRelation = booking.facility_spaces;
                  const branchRelation = booking.branches;
                  const space = Array.isArray(spaceRelation) ? spaceRelation[0] : spaceRelation;
                  const branch = Array.isArray(branchRelation) ? branchRelation[0] : branchRelation;
                  return {
                    ...booking,
                    space_name: space?.name ?? "Meeting space",
                    facility_space_category: space?.category ?? "meeting_room",
                    branch_name: branch?.name ?? "Branch",
                  };
                }),
              ].sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
            );
          }
        }
        if (active) setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Could not load booking workspace.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    void getBranchResources(branchId)
      .then((items) => {
        if (active) setResources(items);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load branch facilities.");
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  const selectedResource = resources.find((resource) => resource.id === selectedResourceId) ?? null;
  const selectedAvailabilityResourceId = selectedResource?.id ?? "";
  const selectedAvailabilityResourceType = selectedResource?.type;
  const quantityValue = Math.max(1, Number.parseInt(quantity, 10) || 1);
  const durationHours =
    startsAt && endsAt
      ? Math.max(
          1,
          Math.ceil((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 3600000),
        )
      : 1;
  const exactDurationHours =
    startsAt && endsAt
      ? Math.max(0, (new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 3600000)
      : 0;
  const freeHoursRemaining = Math.max(0, includedHours - usedHours);
  const estimate = selectedResource
    ? selectedResource.type === "facility_space"
      ? selectedResource.bookingMode === "room_allowance"
        ? Math.ceil(Math.max(0, exactDurationHours - freeHoursRemaining)) * overageRate
        : 0
      : selectedResource.ratePeriod === "hour"
        ? selectedResource.rate * durationHours * quantityValue
        : selectedResource.rate * quantityValue
    : 0;
  const requestedStart = new Date(startsAt);
  const requestedDurationMs = new Date(endsAt).getTime() - requestedStart.getTime();
  const isFacilityBooking = selectedResource?.type === "facility_space";
  const isSchedulableResource = isFacilityBooking || selectedResource?.type === "room";
  const isRoomAllowanceBooking = selectedResource?.bookingMode === "room_allowance";
  const selectedSlotUnavailable =
    isSchedulableResource &&
    availabilitySlots.some(
      (slot) =>
        new Date(slot.starts_at).getTime() < new Date(endsAt).getTime() &&
        new Date(slot.ends_at).getTime() > requestedStart.getTime(),
    );
  let nextAvailableStart: Date | null = requestedStart;
  if (isSchedulableResource && selectedSlotUnavailable && requestedDurationMs > 0) {
    for (const slot of [...availabilitySlots].sort((a, b) =>
      a.starts_at.localeCompare(b.starts_at),
    )) {
      const candidateEnd = nextAvailableStart.getTime() + requestedDurationMs;
      if (candidateEnd <= new Date(slot.starts_at).getTime()) break;
      if (nextAvailableStart.getTime() < new Date(slot.ends_at).getTime()) {
        nextAvailableStart = new Date(slot.ends_at);
      }
    }
    const selectedDayEnd = new Date(`${startsAt.slice(0, 10)}T00:00:00`);
    selectedDayEnd.setDate(selectedDayEnd.getDate() + 1);
    if (nextAvailableStart.getTime() + requestedDurationMs > selectedDayEnd.getTime()) {
      nextAvailableStart = null;
    }
  }

  useEffect(() => {
    if (!organizationId || !isRoomAllowanceBooking || !startsAt) {
      setUsedHours(0);
      setUsageLoading(false);
      setUsageError("");
      return;
    }
    let active = true;
    setUsedHours(0);
    setUsageLoading(true);
    setUsageError("");
    const monthKey = startsAt.slice(0, 7);
    const monthStart = new Date(`${monthKey}-01T00:00:00+02:00`);
    const nextMonthStart = new Date(monthStart);
    nextMonthStart.setMonth(nextMonthStart.getMonth() + 1);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setUsageError("Workspace data is not configured.");
      setUsageLoading(false);
      return;
    }
    void Promise.resolve(
      supabase
        .from("branch_resource_bookings")
        .select("included_hours_applied")
        .eq("organization_id", organizationId)
        .eq("status", "confirmed")
        .not("facility_space_id", "is", null)
        .gte("starts_at", monthStart.toISOString())
        .lt("starts_at", nextMonthStart.toISOString()),
    )
      .then(({ data, error: usageError }) => {
        if (!active) return;
        if (usageError) {
          setUsageError(usageError.message);
          setUsageLoading(false);
          return;
        }
        setUsedHours(
          (data ?? []).reduce((total, booking) => total + booking.included_hours_applied, 0),
        );
        setUsageLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setUsageError(cause instanceof Error ? cause.message : "Could not load monthly usage.");
        setUsageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isRoomAllowanceBooking, organizationId, startsAt]);

  useEffect(() => {
    if (
      !selectedAvailabilityResourceId ||
      (selectedAvailabilityResourceType !== "facility_space" &&
        selectedAvailabilityResourceType !== "room") ||
      !startsAt
    ) {
      setAvailabilitySlots([]);
      setAvailabilityLoading(false);
      setAvailabilityError("");
      return;
    }
    let active = true;
    setAvailabilityLoading(true);
    setAvailabilityError("");
    const dayStart = new Date(`${startsAt.slice(0, 10)}T00:00:00`);
    const nextDay = new Date(dayStart);
    nextDay.setDate(nextDay.getDate() + 1);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAvailabilityError("Workspace data is not configured.");
      setAvailabilityLoading(false);
      return;
    }
    const availabilityRequest =
      selectedAvailabilityResourceType === "facility_space"
        ? supabase.rpc("get_facility_space_availability", {
            p_space_id: selectedAvailabilityResourceId,
            p_from: dayStart.toISOString(),
            p_to: nextDay.toISOString(),
          })
        : supabase.rpc("get_room_availability", {
            p_room_id: selectedAvailabilityResourceId,
            p_from: dayStart.toISOString(),
            p_to: nextDay.toISOString(),
          });
    void Promise.resolve(availabilityRequest)
      .then(({ data, error: availabilityError }) => {
        if (!active) return;
        if (availabilityError) {
          setAvailabilityError(availabilityError.message);
          setAvailabilitySlots([]);
          setAvailabilityLoading(false);
          return;
        }
        setAvailabilitySlots((data ?? []) as FacilityBookingSlot[]);
        setAvailabilityLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setAvailabilityError(
          cause instanceof Error ? cause.message : "Could not load room availability.",
        );
        setAvailabilitySlots([]);
        setAvailabilityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAvailabilityResourceId, selectedAvailabilityResourceType, startsAt]);

  const submitBooking = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedResource) {
      toast.error("Choose an available facility.");
      return;
    }
    if (new Date(endsAt) <= new Date(startsAt)) {
      toast.error("End time must be after start time.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSubmitting(true);
    if (selectedResource.type === "facility_space") {
      const { data, error: requestError } = await supabase.rpc("request_facility_space_booking", {
        p_branch_id: branchId,
        p_space_id: selectedResource.id,
        p_starts_at: new Date(startsAt).toISOString(),
        p_ends_at: new Date(endsAt).toISOString(),
        p_guests: quantityValue,
        p_notes: notes.trim() || null,
      });
      setSubmitting(false);
      if (requestError) {
        toast.error(requestError.message);
        return;
      }
      const result = data as {
        resource_booking_id: string;
        space_name: string;
        space_category: string;
        status: string;
      };
      setOwnBookings((current) =>
        [
          {
            id: result.resource_booking_id,
            starts_at: new Date(startsAt).toISOString(),
            ends_at: new Date(endsAt).toISOString(),
            status: result.status,
            notes: notes.trim() || null,
            space_name: result.space_name,
            branch_name: branches.find((branch) => branch.id === branchId)?.name ?? "Branch",
            facility_space_category: result.space_category,
            included_hours_applied: 0,
            overage_amount_zar: estimate,
            event_quote_amount_zar: null,
          },
          ...current,
        ].slice(0, 20),
      );
      setAvailabilitySlots((current) => [
        ...current,
        {
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          status: "requested",
        },
      ]);
      toast.success(
        selectedResource.bookingMode === "event_quote"
          ? "Event-space request sent. The branch will send a quote for your approval."
          : estimate > 0
            ? `Booking request sent. Estimated overage: ${formatZAR(estimate)}; charge is finalized on approval.`
            : "Booking request sent. Your included monthly hours cover this request.",
      );
      return;
    }
    const { data, error: requestError } = await supabase.rpc(
      "request_organization_resource_booking",
      {
        p_branch_id: branchId,
        p_resource_type: selectedResource.type,
        p_resource_id: selectedResource.id,
        p_starts_at: new Date(startsAt).toISOString(),
        p_ends_at: new Date(endsAt).toISOString(),
        p_quantity: quantityValue,
        p_notes: notes.trim() || null,
      },
    );
    setSubmitting(false);
    if (requestError) {
      toast.error(requestError.message);
      return;
    }
    if (selectedResource.type === "room") {
      setAvailabilitySlots((current) => [
        ...current,
        {
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          status: "requested",
        },
      ]);
    }
    sessionStorage.removeItem("woos.booking-selection");
    const invoice = data as { invoice_id: string; reference: string; amount_zar: number };
    try {
      await dispatchInvoiceEmail(invoice.invoice_id);
    } catch (cause) {
      toast.warning(
        `Booking saved, but its invoice email needs attention: ${
          cause instanceof Error ? cause.message : "delivery failed"
        }`,
      );
    }
    toast.success(`Booking request submitted. Invoice ${invoice.reference} is ready in Billing.`);
    const context = await getOrganizationContext();
    const supabaseAgain = getSupabaseClient();
    const { data: existingInvoices } = await supabaseAgain!
      .from("invoices")
      .select("booking_id,resource_booking_id")
      .eq("organization_id", context.organizationId);
    const ids = new Set(
      (existingInvoices ?? [])
        .map((item) => item.booking_id ?? item.resource_booking_id)
        .filter(Boolean),
    );
    const [rooms, resourcesForOrg] = await Promise.all([
      supabaseAgain!
        .from("bookings")
        .select("id,starts_at,ends_at,status,notes")
        .eq("booked_by", context.userId)
        .order("starts_at", { ascending: false })
        .limit(20),
      supabaseAgain!
        .from("branch_resource_bookings")
        .select("id,starts_at,ends_at,status,notes")
        .eq("organization_id", context.organizationId)
        .order("starts_at", { ascending: false })
        .limit(20),
    ]);
    setOwnBookings(
      [...(rooms.data ?? []), ...(resourcesForOrg.data ?? [])]
        .filter((booking) => ids.has(booking.id))
        .sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    );
  };

  const respondToEventQuote = async (bookingId: string, accept: boolean) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSubmitting(true);
    const { data, error: responseError } = await supabase.rpc("respond_to_facility_event_quote", {
      p_booking_id: bookingId,
      p_accept: accept,
    });
    setSubmitting(false);
    if (responseError) {
      toast.error(
        `Could not ${accept ? "accept" : "decline"} the event quote: ${responseError.message}`,
      );
      return;
    }
    const result = data as { status: string; invoice_reference?: string };
    setOwnBookings((current) =>
      current.map((booking) =>
        booking.id === bookingId ? { ...booking, status: result.status } : booking,
      ),
    );
    let invoiceEmailNeedsAttention = false;
    if (accept && result.invoice_reference) {
      const { data: invoiceRow, error: invoiceLookupError } = await supabase
        .from("invoices")
        .select("id")
        .eq("reference", result.invoice_reference)
        .maybeSingle();
      if (invoiceLookupError || !invoiceRow) {
        invoiceEmailNeedsAttention = true;
      } else {
        try {
          await dispatchInvoiceEmail(invoiceRow.id);
        } catch (cause) {
          console.error("Facility event invoice email failed:", cause);
          invoiceEmailNeedsAttention = true;
        }
      }
    }
    if (invoiceEmailNeedsAttention) {
      toast.warning(
        `Quote accepted. Invoice ${result.invoice_reference} is ready in Billing, but email delivery needs attention.`,
      );
    } else {
      toast.success(
        accept
          ? result.invoice_reference
            ? `Quote accepted. Invoice ${result.invoice_reference} is ready in Billing.`
            : "Quote accepted and booking confirmed."
          : "Quote declined; the event space is available again.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-350">
      <PageHeader
        eyebrow="Your Office & Co workspace"
        title="Bookings"
        description="Book available rooms and meeting spaces across live branches, and track your requests and reservations."
      />
      <AvailableFacilitySpacesGallery />
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-5 md:p-7">
          <h2 className="mb-5 font-display text-lg font-semibold">Request a booking</h2>
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading availability…
            </div>
          ) : (
            <form onSubmit={submitBooking} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="booking-branch">Branch</Label>
                <select
                  id="booking-branch"
                  value={branchId}
                  onChange={(event) => {
                    setBranchId(event.target.value);
                    setSelectedResourceId("");
                  }}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                      {branch.city ? ` · ${branch.city}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="booking-resource">Space or service</Label>
                <select
                  id="booking-resource"
                  required
                  value={selectedResourceId}
                  onChange={(event) => setSelectedResourceId(event.target.value)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  <option value="">Choose a space or service</option>
                  {resourceOptionGroups.map((group) => {
                    const groupResources = resources.filter(
                      (resource) => resource.type === group.type,
                    );
                    return (
                      <optgroup key={group.type} label={group.label}>
                        {groupResources.length ? (
                          groupResources.map((resource) => (
                            <option key={`${resource.type}-${resource.id}`} value={resource.id}>
                              {resource.name} · {resource.detail}
                              {resource.type === "facility_space"
                                ? resource.bookingMode === "event_quote"
                                  ? " · Quote required"
                                  : ` · ${freeHoursRemaining.toFixed(1)} included hr left · ${formatZAR(overageRate)}/overage hr`
                                : ` · ${formatZAR(resource.rate)}/${resource.ratePeriod}`}
                            </option>
                          ))
                        ) : (
                          <option value={`unlisted-${group.type}`} disabled>
                            {group.emptyLabel}
                          </option>
                        )}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
              {isRoomAllowanceBooking ? (
                <div className="rounded-md border bg-muted/20 p-3 text-sm">
                  <p className="font-medium">Monthly room allowance</p>
                  <p className="mt-1 text-muted-foreground">
                    {usageLoading
                      ? "Checking this month's confirmed room usage…"
                      : usageError
                        ? `Usage unavailable: ${usageError}`
                        : `${usedHours.toFixed(1)} of ${includedHours} included hours used · ${freeHoursRemaining.toFixed(1)} remaining this month. After that, overage is ${formatZAR(overageRate)}/hour.`}
                  </p>
                </div>
              ) : null}
              {selectedResource?.bookingMode === "event_quote" ? (
                <p className="rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">
                  The event team will quote this space separately. Your booking is confirmed only
                  after you accept the quote.
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="booking-start">Start</Label>
                  <Input
                    id="booking-start"
                    type="datetime-local"
                    required
                    value={startsAt}
                    onChange={(event) => setStartsAt(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="booking-end">End</Label>
                  <Input
                    id="booking-end"
                    type="datetime-local"
                    required
                    value={endsAt}
                    onChange={(event) => setEndsAt(event.target.value)}
                  />
                </div>
              </div>
              {isSchedulableResource ? (
                <div className="rounded-md border p-3">
                  {availabilityError ? (
                    <p role="alert" className="mb-2 text-sm text-destructive">
                      Availability unavailable: {availabilityError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      Availability ·{" "}
                      {new Date(`${startsAt.slice(0, 10)}T00:00:00`).toLocaleDateString()}
                    </p>
                    <Badge variant={selectedSlotUnavailable ? "destructive" : "secondary"}>
                      {availabilityLoading
                        ? "Checking availability…"
                        : selectedSlotUnavailable
                          ? nextAvailableStart
                            ? `Unavailable · next gap ${nextAvailableStart.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                            : "No later gap today"
                          : "Selected time is clear"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pending and confirmed bookings hold their time slot.
                  </p>
                  {availabilitySlots.length ? (
                    <ul className="mt-3 space-y-1">
                      {availabilitySlots.map((slot) => (
                        <li
                          key={`${slot.starts_at}-${slot.ends_at}`}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span>
                            {new Date(slot.starts_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            {" – "}
                            {new Date(slot.ends_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <span className="capitalize text-muted-foreground">
                            {slot.status === "requested"
                              ? "Awaiting confirmation"
                              : slot.status === "quoted"
                                ? "Quote awaiting acceptance"
                                : "Booked"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-muted-foreground">
                      No reservations recorded for this date.
                    </p>
                  )}
                </div>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="booking-quantity">People / quantity</Label>
                  <Input
                    id="booking-quantity"
                    type="number"
                    min={1}
                    max={100}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    {selectedResource?.bookingMode === "event_quote"
                      ? "Event-space quote"
                      : "Estimated charge"}
                  </Label>
                  <div className="flex h-10 items-center rounded-md border bg-muted/30 px-3 text-sm font-semibold">
                    {selectedResource?.bookingMode === "event_quote"
                      ? "Provided after request"
                      : formatZAR(estimate)}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="booking-notes">Notes for branch team</Label>
                <Textarea
                  id="booking-notes"
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Share setup or access requirements"
                />
              </div>
              <Button
                type="submit"
                disabled={
                  submitting ||
                  !resources.length ||
                  (isRoomAllowanceBooking && (usageLoading || Boolean(usageError))) ||
                  (isSchedulableResource &&
                    (availabilityLoading || Boolean(availabilityError) || selectedSlotUnavailable))
                }
                className="w-full"
              >
                {submitting
                  ? "Submitting request…"
                  : isFacilityBooking
                    ? selectedResource?.bookingMode === "event_quote"
                      ? "Request event-space quote"
                      : "Request room booking"
                    : "Request booking and invoice"}
              </Button>
              <p className="text-xs text-muted-foreground">
                {isFacilityBooking
                  ? selectedResource?.bookingMode === "event_quote"
                    ? "The slot is held while the branch prepares a quote. It is confirmed only after you accept."
                    : "The slot is held while the branch reviews your request. Included hours are used only after approval; any overage is invoiced then."
                  : "Your request is held for branch confirmation. The invoice will appear in Billing; payment is due by its listed date."}
              </p>
            </form>
          )}
        </Card>
        <section>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold">Your bookings</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Recent requests and reservations.
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/billing">
                Billing <Wallet className="ml-1 size-4" />
              </Link>
            </Button>
          </div>
          <div className="divide-y border-y">
            {ownBookings.map((booking) => (
              <div key={booking.id} className="flex items-start justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-medium">
                    {booking.space_name || booking.notes || "Facility booking"}
                  </p>
                  {booking.branch_name ? (
                    <p className="text-xs text-muted-foreground">{booking.branch_name}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(booking.starts_at))}
                    {" – "}
                    {new Intl.DateTimeFormat("en", {
                      timeStyle: "short",
                    }).format(new Date(booking.ends_at))}
                  </p>
                  {booking.overage_amount_zar ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {booking.status === "confirmed" ? "Overage charge" : "Estimated overage"}{" "}
                      {formatZAR(booking.overage_amount_zar)}
                    </p>
                  ) : null}
                  {booking.included_hours_applied ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {booking.included_hours_applied.toFixed(1)} included hours applied
                    </p>
                  ) : null}
                  {booking.event_quote_amount_zar !== null &&
                  booking.event_quote_amount_zar !== undefined ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Event quote: {formatZAR(booking.event_quote_amount_zar)}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge variant={booking.status === "confirmed" ? "secondary" : "outline"}>
                    {booking.status}
                  </Badge>
                  {booking.status === "quoted" &&
                  booking.facility_space_category !== "meeting_room" ? (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => void respondToEventQuote(booking.id, true)}
                        disabled={submitting}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void respondToEventQuote(booking.id, false)}
                        disabled={submitting}
                      >
                        Decline
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {!ownBookings.length && (
              <p className="py-5 text-sm text-muted-foreground">No booking requests yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function OrganizationSupportView() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [ticketMessages, setTicketMessages] = useState<Record<string, TicketMessageRow[]>>({});
  const [viewerId, setViewerId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const loadTickets = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Workspace data is not configured.");
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) throw new Error("Sign in to view support requests.");
    setViewerId(user.user.id);
    const [membership, userRole] = await Promise.all([
      supabase
        .from("organization_members")
        .select("branch_id")
        .eq("user_id", user.user.id)
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("branch_id")
        .eq("user_id", user.user.id)
        .eq("role", "tenant_admin")
        .maybeSingle(),
    ]);
    const memberBranchId = membership.data?.branch_id ?? userRole.data?.branch_id;
    if (!memberBranchId) throw new Error("Your account has no assigned Office & Co branch.");
    setBranchId(memberBranchId);
    const { data, error: ticketError } = await supabase
      .from("support_tickets")
      .select("id,reference,subject,body,priority,status,created_at")
      .eq("raised_by", user.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (ticketError) throw ticketError;
    const ticketRows = (data ?? []) as TicketRow[];
    setTickets(ticketRows);
    if (!ticketRows.length) {
      setTicketMessages({});
      return;
    }
    const { data: messages, error: messageError } = await supabase
      .from("support_ticket_messages")
      .select("id,ticket_id,author_id,message,created_at")
      .in(
        "ticket_id",
        ticketRows.map((ticket) => ticket.id),
      )
      .order("created_at", { ascending: true });
    if (messageError) throw messageError;
    setTicketMessages(
      (messages ?? []).reduce<Record<string, TicketMessageRow[]>>((grouped, message) => {
        const ticketMessagesForTicket = grouped[message.ticket_id] ?? [];
        ticketMessagesForTicket.push(message as TicketMessageRow);
        grouped[message.ticket_id] = ticketMessagesForTicket;
        return grouped;
      }, {}),
    );
  };
  useEffect(() => {
    void loadTickets()
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : "Could not load tickets."),
      )
      .finally(() => setLoading(false));
  }, []);

  const submitTicket = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) {
      toast.error("Sign in to submit a request.");
      return;
    }
    setSubmitting(true);
    const { error: insertError } = await supabase.from("support_tickets").insert({
      branch_id: branchId,
      raised_by: user.user.id,
      subject: subject.trim(),
      body: body.trim(),
      priority: "medium",
      status: "open",
    });
    setSubmitting(false);
    if (insertError) {
      toast.error(insertError.message);
      return;
    }
    setSubject("");
    setBody("");
    await loadTickets();
    toast.success("Support request submitted.");
  };

  return (
    <div className="mx-auto max-w-350">
      <PageHeader
        eyebrow="Your Office & Co workspace"
        title="Support"
        description="Create a request and track updates from your branch team."
      />
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="p-5 md:p-7">
          <h2 className="mb-4 font-display text-lg font-semibold">New support request</h2>
          <form onSubmit={submitTicket} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="support-subject">Subject</Label>
              <Input
                id="support-subject"
                required
                maxLength={180}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="support-description">What do you need help with?</Label>
              <Textarea
                id="support-description"
                required
                rows={6}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={!branchId || submitting} className="w-full">
              {submitting ? "Submitting…" : "Submit request"}
            </Button>
          </form>
        </Card>
        <section>
          <h2 className="mb-3 font-display text-lg font-semibold">Your requests</h2>
          {loading ? (
            <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading requests…
            </div>
          ) : (
            <div className="divide-y border-y">
              {tickets.map((ticket) => (
                <div key={ticket.id} className="flex items-start justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{ticket.subject}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{ticket.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ticket.reference ?? ticket.id.slice(0, 8)} ·{" "}
                      {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
                        new Date(ticket.created_at),
                      )}
                    </p>
                    {(ticketMessages[ticket.id]?.length ?? 0) > 0 && (
                      <details className="mt-3 rounded-md border px-3 py-2">
                        <summary className="cursor-pointer text-xs font-medium">
                          Support replies ({ticketMessages[ticket.id].length})
                        </summary>
                        <div className="mt-3 space-y-3">
                          {ticketMessages[ticket.id].map((message) => (
                            <div key={message.id} className="border-t pt-2">
                              <div className="text-[11px] font-medium">
                                {message.author_id === viewerId ? "You" : "Office & Co support"}
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-xs">{message.message}</p>
                              <p className="mt-1 text-[10px] text-muted-foreground">
                                {new Date(message.created_at).toLocaleString()}
                              </p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                  <Badge
                    variant={
                      ticket.status === "resolved" || ticket.status === "closed"
                        ? "secondary"
                        : "outline"
                    }
                  >
                    {ticket.status.replaceAll("_", " ")}
                  </Badge>
                </div>
              ))}
              {tickets.length === 0 && (
                <p className="py-5 text-sm text-muted-foreground">
                  You have not submitted a support request yet.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function OrganizationBillingView() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [venueRequests, setVenueRequests] = useState<UnionStationRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quoteDialogOpen, setQuoteDialogOpen] = useState(false);
  const [requestsRefreshKey, setRequestsRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      const context = await getOrganizationContext();
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Workspace data is not configured.");
      const [invoiceResult, requestResult] = await Promise.all([
        supabase
          .from("invoices")
          .select("id,reference,amount_zar,status,issued_at,due_at,paid_at,metadata")
          .eq("organization_id", context.organizationId)
          .order("issued_at", { ascending: false }),
        supabase
          .from("union_station_requests")
          .select("id,reference,event_type,event_date,status,estimate_zar")
          .eq("organization_id", context.organizationId)
          .order("created_at", { ascending: false }),
      ]);
      if (invoiceResult.error) throw invoiceResult.error;
      if (requestResult.error) throw requestResult.error;
      if (active) {
        setInvoices((invoiceResult.data ?? []) as InvoiceRow[]);
        setVenueRequests((requestResult.data ?? []) as UnionStationRequestRow[]);
      }
    })()
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Could not load organization invoices.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestsRefreshKey]);
  const outstanding = invoices.filter(
    (invoice) => invoice.status !== "paid" && invoice.status !== "void",
  );
  const totalDue = outstanding.reduce((sum, invoice) => sum + invoice.amount_zar, 0);
  return (
    <div className="mx-auto max-w-350">
      <PageHeader
        eyebrow="Your Office & Co workspace"
        title="Billing"
        description="Track issued invoices, payments, and Union Station event quotes linked to your organization."
      />
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="mb-6 grid grid-cols-2 gap-4 md:max-w-xl">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Outstanding invoices</p>
          <p className="mt-2 font-display text-2xl font-semibold">{outstanding.length}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Balance due</p>
          <p className="mt-2 font-display text-2xl font-semibold">{formatZAR(totalDue)}</p>
        </Card>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" />
          Loading invoices…
        </div>
      ) : (
        <div className="divide-y border-y">
          {invoices.map((invoice) => {
            const checkoutUrl =
              typeof invoice.metadata?.checkout_url === "string"
                ? invoice.metadata.checkout_url
                : null;
            const purchaserName =
              invoice.metadata?.kind === "cafe" &&
              typeof invoice.metadata.purchaser_name === "string"
                ? invoice.metadata.purchaser_name
                : null;
            const purchaserEmail =
              invoice.metadata?.kind === "cafe" &&
              typeof invoice.metadata.purchaser_email === "string"
                ? invoice.metadata.purchaser_email
                : null;
            return (
              <div
                key={invoice.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium">{invoice.reference}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Issued {invoice.issued_at} · Due {invoice.due_at}
                  </p>
                  {purchaserName && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <UserRound className="size-3.5 shrink-0" />
                      Café charge by {purchaserName}
                      {purchaserEmail ? ` · ${purchaserEmail}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">{formatZAR(invoice.amount_zar)}</span>
                  <Badge variant={invoice.status === "paid" ? "secondary" : "outline"}>
                    {invoice.status}
                  </Badge>
                  {checkoutUrl && (
                    <Button asChild size="sm">
                      <a href={checkoutUrl} target="_blank" rel="noreferrer">
                        Pay invoice
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
          {!invoices.length && (
            <Card className="my-5 p-8 text-center">
              <Wallet className="mx-auto size-6 text-muted-foreground" />
              <h2 className="mt-3 font-display font-semibold">No invoices yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Booking invoices will appear here when issued for your organization.
              </p>
            </Card>
          )}
        </div>
      )}
      {!loading && (
        <section className="mt-8">
          <div className="border-b pb-3">
            <h2 className="font-display text-base font-semibold">
              Union Station requests &amp; quotes
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Quotes are not invoices. An invoice appears above once the venue team issues it.
            </p>
          </div>
          {venueRequests.length ? (
            <div className="divide-y">
              {venueRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {request.reference} · {request.event_type}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Event date {request.event_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {request.estimate_zar > 0 ? (
                      <span className="text-sm font-semibold">
                        {formatZAR(request.estimate_zar)}
                      </span>
                    ) : null}
                    <Badge
                      variant={
                        request.status === "quoted" || request.status === "invoiced"
                          ? "default"
                          : "outline"
                      }
                    >
                      {request.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              No Union Station requests are linked to your organization yet.{" "}
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 align-baseline font-medium text-brand underline underline-offset-4"
                onClick={() => setQuoteDialogOpen(true)}
              >
                Request a quote
              </Button>
              .
            </p>
          )}
        </section>
      )}
      <UnionStationBookingDialog
        open={quoteDialogOpen}
        onOpenChange={setQuoteDialogOpen}
        onSubmitted={() => setRequestsRefreshKey((key) => key + 1)}
      />
    </div>
  );
}
