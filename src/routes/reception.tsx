import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarDays, LoaderCircle, RefreshCw, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSupabaseClient } from "@/lib/supabase";
import { useRole } from "@/lib/role-context";

export const Route = createFileRoute("/reception")({
  head: () => ({ meta: [{ title: "Reception — WorkspaceOS" }] }),
  validateSearch: (search: Record<string, unknown>): { view: "dashboard" | "visitors" | "bookings" } => ({
    view: search.view === "visitors" || search.view === "bookings" ? search.view : "dashboard",
  }),
  component: Reception,
});

type Branch = { id: string; name: string };
type Visitor = {
  id: string;
  branch_id: string;
  organization_id: string | null;
  visitor_name: string;
  visitor_email: string | null;
  visitor_phone: string | null;
  visitor_company: string | null;
  purpose: string | null;
  visit_date: string;
  starts_at: string;
  ends_at: string;
  status: string;
  host_name: string;
  host_email: string | null;
  organization_name: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
};
type ScheduleEntry = {
  source: string;
  booking_id: string;
  reference: string | null;
  branch_name: string;
  space_name: string;
  category: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  organization_name: string | null;
  contact_name: string | null;
  guests: number | null;
  all_day: boolean;
};

const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const dateTime = (value: string) =>
  new Date(value).toLocaleString("en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function Reception() {
  const { view } = Route.useSearch();
  const { role, isLoading: roleLoading } = useRole();
  const isTenant = role.id === "organization-admin" || role.id === "organization-member";
  const canManageReception = [
    "branch-receptionist",
    "branch-manager",
    "community-manager",
    "group-admin",
    "group-ceo",
    "superadmin",
  ].includes(role.id);
  const currentView = isTenant && view === "dashboard" ? "visitors" : view;
  const showVisitors = currentView === "dashboard" || currentView === "visitors";
  const showSchedule = canManageReception &&
    (currentView === "dashboard" || currentView === "bookings");
  const assignedBranchIds = (role.branchIds ?? []).join(",");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [fromDate, setFromDate] = useState(() => localDate(new Date()));
  const [toDate, setToDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 14);
    return localDate(date);
  });
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [visitorName, setVisitorName] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [visitorCompany, setVisitorCompany] = useState("");
  const [hostName, setHostName] = useState("");
  const [hostEmail, setHostEmail] = useState("");
  const [visitDate, setVisitDate] = useState(() => localDate(new Date()));
  const [visitStart, setVisitStart] = useState("10:00");
  const [visitEnd, setVisitEnd] = useState("11:00");
  const [purpose, setPurpose] = useState("");

  useEffect(() => {
    if (roleLoading || (!isTenant && !canManageReception)) return;
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Workspace reception is not configured.");
      setLoading(false);
      return;
    }

    void (async () => {
      if (isTenant) {
        const { data: membership, error: membershipError } = await supabase
          .from("organization_members")
          .select("branch_id")
          .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "")
          .eq("status", "active")
          .maybeSingle();
        if (membershipError) throw membershipError;
        if (!membership?.branch_id) throw new Error("Your organization does not have a branch assigned.");
        const { data: branch, error: branchError } = await supabase
          .from("branches")
          .select("id,name")
          .eq("id", membership.branch_id)
          .maybeSingle();
        if (branchError) throw branchError;
        if (!branch) throw new Error("Your organization branch could not be found.");
        if (active) {
          setBranches([branch]);
          setBranchId(branch.id);
          setLoading(false);
        }
        return;
      }

      let branchQuery = supabase.from("branches").select("id,name").eq("status", "live").order("name");
      if (assignedBranchIds) {
        branchQuery = branchQuery.in("id", assignedBranchIds.split(","));
      } else if (role.branch) {
        branchQuery = branchQuery.eq("name", role.branch);
      } else if (!["superadmin", "group-admin", "group-ceo"].includes(role.id)) {
        throw new Error("No branch is assigned to your reception role.");
      }
      const { data, error: branchError } = await branchQuery;
      if (branchError) throw branchError;
      const nextBranches = (data ?? []) as Branch[];
      if (active) {
        setBranches(nextBranches);
        setBranchId((current) =>
          nextBranches.some((branch) => branch.id === current)
            ? current
            : (nextBranches[0]?.id ?? ""),
        );
        setLoading(false);
      }
    })().catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Could not load reception branches.");
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [assignedBranchIds, canManageReception, isTenant, role.branch, role.id, roleLoading]);

  useEffect(() => {
    if (roleLoading || !branchId || !fromDate || !toDate || (!isTenant && !canManageReception)) {
      setVisitors([]);
      setSchedule([]);
      return;
    }
    if (toDate < fromDate) {
      setError("The end date must be on or after the start date.");
      return;
    }
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Workspace reception is not configured.");
      return;
    }
    setLoading(true);
    setError("");
    const visitorsRequest = supabase.rpc("list_reception_visitors", {
      p_branch_id: isTenant ? null : branchId,
      p_from: fromDate,
      p_to: toDate,
    });
    const scheduleRequest = canManageReception
      ? supabase.rpc("get_reception_schedule", {
          p_branch_id: branchId,
          p_from: fromDate,
          p_to: toDate,
        })
      : Promise.resolve({ data: [], error: null });
    void Promise.all([visitorsRequest, scheduleRequest])
      .then(([visitorsResult, scheduleResult]) => {
        if (!active) return;
        if (visitorsResult.error) throw visitorsResult.error;
        if (scheduleResult.error) throw scheduleResult.error;
        setVisitors((visitorsResult.data ?? []) as Visitor[]);
        setSchedule((scheduleResult.data ?? []) as ScheduleEntry[]);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Could not load reception activity.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchId, canManageReception, fromDate, isTenant, refreshKey, roleLoading, toDate]);

  const submitVisitor = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Workspace reception is not configured.");
      return;
    }
    if (visitEnd <= visitStart) {
      toast.error("The visitor end time must be after the arrival time.");
      return;
    }
    setSaving(true);
    const result = isTenant
      ? await supabase.rpc("register_tenant_visitor", {
          p_visitor_name: visitorName.trim(),
          p_visitor_email: visitorEmail.trim() || null,
          p_visitor_phone: visitorPhone.trim() || null,
          p_visitor_company: visitorCompany.trim() || null,
          p_visit_date: visitDate,
          p_starts_at: visitStart,
          p_ends_at: visitEnd,
          p_purpose: purpose.trim() || null,
        })
      : await supabase.rpc("register_reception_walk_in", {
          p_branch_id: branchId,
          p_visitor_name: visitorName.trim(),
          p_visitor_email: visitorEmail.trim() || null,
          p_visitor_phone: visitorPhone.trim() || null,
          p_visitor_company: visitorCompany.trim() || null,
          p_host_name: hostName.trim() || null,
          p_host_email: hostEmail.trim() || null,
          p_purpose: purpose.trim() || null,
        });
    setSaving(false);
    if (result.error) {
      toast.error(result.error.message);
      return;
    }
    setVisitorName("");
    setVisitorEmail("");
    setVisitorPhone("");
    setVisitorCompany("");
    setHostName("");
    setHostEmail("");
    setPurpose("");
    toast.success(isTenant ? "Visitor pre-registered. Reception has been notified." : "Walk-in visitor checked in.");
    setRefreshKey((key) => key + 1);
  };

  const updateVisitor = async (visitor: Visitor, action: "check_in" | "check_out" | "cancel") => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSaving(true);
    const { error: updateError } = await supabase.rpc("update_reception_visitor_status", {
      p_visitor_id: visitor.id,
      p_action: action,
    });
    setSaving(false);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    toast.success(
      action === "check_in"
        ? "Visitor checked in and their host has been notified."
        : action === "check_out"
          ? "Visitor checked out."
          : "Visitor registration cancelled.",
    );
    setRefreshKey((key) => key + 1);
  };

  if (roleLoading) return null;
  if (!isTenant && !canManageReception) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Operations" title="Reception" description="This workspace is not available to your role." />
        <p role="alert" className="rounded-md border p-4 text-sm text-muted-foreground">
          You do not have permission to access tenant visitors or reception schedules.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-350 space-y-6">
      <PageHeader
        eyebrow={isTenant ? "Your Office & Co workspace" : "Operations · reception"}
        title={
          isTenant || currentView === "visitors"
            ? "Visitors"
            : currentView === "bookings"
              ? "Bookings & availability"
              : "Reception dashboard"
        }
        description={
          isTenant
            ? "Pre-register visitors so your branch reception team can prepare for their arrival."
            : currentView === "visitors"
              ? "Pre-register tenant guests, record walk-ins, and manage check-ins."
              : currentView === "bookings"
                ? "View boardroom time slots and full-day office bookings in one shared schedule."
                : "A branch-wide overview of today's visitors and upcoming space bookings."
        }
      />

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        {!isTenant && (
          <div className="min-w-48 space-y-2">
            <Label htmlFor="reception-branch">Branch</Label>
            <select
              id="reception-branch"
              required
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="reception-from-date">From</Label>
          <Input id="reception-from-date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reception-to-date">To</Label>
          <Input id="reception-to-date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </div>
        <Button type="button" size="icon" variant="outline" aria-label="Refresh reception data" onClick={() => setRefreshKey((key) => key + 1)}>
          <RefreshCw className="size-4" />
        </Button>
      </div>

      {currentView === "dashboard" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Visitors in selected period</p>
            <p className="mt-2 text-2xl font-semibold">{visitors.length}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Currently checked in</p>
            <p className="mt-2 text-2xl font-semibold">{visitors.filter((visitor) => visitor.status === "checked_in").length}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Bookings in selected period</p>
            <p className="mt-2 text-2xl font-semibold">{schedule.length}</p>
          </Card>
        </div>
      )}

      {currentView === "visitors" && <Card className="p-5">
        <form onSubmit={(event) => void submitVisitor(event)} className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="grid size-10 place-items-center rounded-lg bg-brand/10 text-brand">
              {isTenant ? <UserRound className="size-5" /> : <Users className="size-5" />}
            </span>
            <div>
              <h2 className="font-display font-semibold">
                {isTenant ? "Pre-register a visitor" : "Register a walk-in"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isTenant
                  ? `Reception at ${branches.find((branch) => branch.id === branchId)?.name ?? "your branch"} will be notified.`
                  : `Walk-ins are recorded as checked in at ${branches.find((branch) => branch.id === branchId)?.name ?? "the selected branch"}.`}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="visitor-name">Visitor name</Label>
              <Input id="visitor-name" required minLength={2} maxLength={160} value={visitorName} onChange={(event) => setVisitorName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="visitor-company">Company</Label>
              <Input id="visitor-company" maxLength={160} value={visitorCompany} onChange={(event) => setVisitorCompany(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="visitor-email">Visitor email</Label>
              <Input id="visitor-email" type="email" maxLength={254} value={visitorEmail} onChange={(event) => setVisitorEmail(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="visitor-phone">Visitor phone</Label>
              <Input id="visitor-phone" type="tel" maxLength={40} value={visitorPhone} onChange={(event) => setVisitorPhone(event.target.value)} />
            </div>
            {isTenant ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="visitor-date">Visit date</Label>
                  <Input id="visitor-date" type="date" required min={localDate(new Date())} max={localDate(new Date(Date.now() + 90 * 86400000))} value={visitDate} onChange={(event) => setVisitDate(event.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="visitor-start">Arrival</Label>
                    <Input id="visitor-start" type="time" required value={visitStart} onChange={(event) => setVisitStart(event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="visitor-end">Expected end</Label>
                    <Input id="visitor-end" type="time" required value={visitEnd} onChange={(event) => setVisitEnd(event.target.value)} />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="visitor-host">Tenant host</Label>
                  <Input id="visitor-host" maxLength={160} value={hostName} onChange={(event) => setHostName(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="visitor-host-email">Host email</Label>
                  <Input id="visitor-host-email" type="email" maxLength={254} value={hostEmail} onChange={(event) => setHostEmail(event.target.value)} />
                </div>
              </>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="visitor-purpose">Visit purpose</Label>
              <Textarea id="visitor-purpose" rows={2} maxLength={500} value={purpose} onChange={(event) => setPurpose(event.target.value)} />
            </div>
          </div>
          <Button type="submit" disabled={saving || !branchId}>
            {saving ? "Saving…" : isTenant ? "Pre-register visitor" : "Register and check in"}
          </Button>
        </form>
      </Card>}

      <div className="grid gap-6 xl:grid-cols-2">
        {showVisitors && <Card className="overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b p-5">
            <div>
              <h2 className="font-display font-semibold">Visitors</h2>
              <p className="mt-1 text-xs text-muted-foreground">Pre-registered guests and reception walk-ins.</p>
            </div>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" /> Loading visitors…
            </div>
          ) : visitors.length ? (
            <ul className="divide-y">
              {visitors.map((visitor) => (
                <li key={visitor.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{visitor.visitor_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {visitor.visitor_company || visitor.organization_name || "Visitor"}
                        {" · "}
                        {visitor.host_name}
                      </p>
                    </div>
                    <Badge variant={visitor.status === "checked_in" ? "default" : visitor.status === "cancelled" ? "secondary" : "outline"}>
                      {visitor.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {dateTime(visitor.starts_at)} – {new Date(visitor.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                    {visitor.visitor_email ? ` · ${visitor.visitor_email}` : ""}
                    {visitor.visitor_phone ? ` · ${visitor.visitor_phone}` : ""}
                  </p>
                  {visitor.purpose && <p className="text-sm">{visitor.purpose}</p>}
                  {!isTenant && visitor.visit_date === localDate(new Date()) && (
                    <div className="flex flex-wrap gap-2">
                      {visitor.status === "registered" && (
                        <Button size="sm" onClick={() => void updateVisitor(visitor, "check_in")} disabled={saving}>Check in</Button>
                      )}
                      {visitor.status === "checked_in" && (
                        <Button size="sm" variant="outline" onClick={() => void updateVisitor(visitor, "check_out")} disabled={saving}>Check out</Button>
                      )}
                      {visitor.status === "registered" && (
                        <Button size="sm" variant="ghost" onClick={() => void updateVisitor(visitor, "cancel")} disabled={saving}>Cancel</Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">No visitors in this date range.</p>
          )}
        </Card>}

        {showSchedule && (
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b p-5">
              <CalendarDays className="size-5 text-brand" />
              <div>
                <h2 className="font-display font-semibold">Shared bookings schedule</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Boardroom time slots and full-day office bookings from both booking workflows.
                </p>
              </div>
            </div>
            {loading ? (
              <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Loading schedule…
              </div>
            ) : schedule.length ? (
              <ul className="divide-y">
                {schedule.map((entry) => (
                  <li key={`${entry.source}-${entry.booking_id}`} className="space-y-1.5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{entry.space_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.reference || entry.organization_name || entry.contact_name || "Booking"}
                          {entry.guests ? ` · ${entry.guests} people` : ""}
                        </p>
                      </div>
                      <Badge variant={["confirmed", "invoice_sent"].includes(entry.status) ? "default" : "outline"}>
                        {entry.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {entry.all_day
                        ? `${new Date(entry.starts_at).toLocaleDateString("en-ZA")} · All day`
                        : `${dateTime(entry.starts_at)} – ${new Date(entry.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}`}
                      {entry.organization_name ? ` · ${entry.organization_name}` : ""}
                      {entry.contact_name ? ` · ${entry.contact_name}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-sm text-muted-foreground">No boardroom or office bookings in this date range.</p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
