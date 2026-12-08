import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { CalendarDays, Copy, LoaderCircle, RefreshCw, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSupabaseClient } from "@/lib/supabase";
import { useRole } from "@/lib/role-context";

export const Route = createFileRoute("/reception")({
  head: () => ({ meta: [{ title: "Reception Dashboard — WorkspaceOS" }] }),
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
  has_pass: boolean;
};
type IssuedPass = {
  id: string;
  visitor_name: string;
  visitor_email: string;
  token: string;
  verification_code: string;
  qr_data_url: string;
  pass_url: string;
};
type VisitorPassDetails = {
  id: string;
  visitor_name: string;
  visitor_company: string | null;
  visit_date: string;
  starts_at: string;
  ends_at: string;
  host_name: string;
  visitor_email: string | null;
  visitor_phone: string | null;
  purpose: string | null;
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

const timeRange = (startsAt: string, endsAt: string) =>
  `${new Date(startsAt).toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
  })} – ${new Date(endsAt).toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;

const errorMessage = (cause: unknown, fallback: string) => {
  if (cause instanceof Error) return cause.message;
  if (cause !== null && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return fallback;
};

function createPassCredentials() {
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable in this browser.");
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const codeValue = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return {
    token: Array.from(tokenBytes, (byte) => byte.toString(16).padStart(2, "0")).join(""),
    verificationCode: String(codeValue).padStart(6, "0"),
  };
}

function tokenFromQr(value: string) {
  try {
    const url = new URL(value);
    const match = url.pathname.match(/\/visitor-pass\/([0-9a-f]{64})\/?$/i);
    if (match) return match[1];
  } catch {
    return value.trim();
  }
  return value.trim();
}

type QrDetector = {
  detect: (video: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
type WindowWithQrDetector = Window & {
  BarcodeDetector?: new (options: { formats: string[] }) => QrDetector;
};

function VisitorQrScanner({
  active,
  onActiveChange,
  onDetected,
}: {
  active: boolean;
  onActiveChange: (active: boolean) => void;
  onDetected: (token: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let frameId = 0;
    let stream: MediaStream | null = null;
    let activeVideo: HTMLVideoElement | null = null;
    const Detector = (window as WindowWithQrDetector).BarcodeDetector;
    if (!Detector) {
      setMessage("Camera QR scanning is not supported in this browser. Enter the 64-character token below instead.");
      return () => {
        disposed = true;
      };
    }

    const startScanner = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) throw new Error("The camera preview could not be opened.");
        activeVideo = video;
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({ formats: ["qr_code"] });
        const scanFrame = async () => {
          if (disposed || !videoRef.current) return;
          if (videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            let codes: Array<{ rawValue: string }>;
            try {
              codes = await detector.detect(videoRef.current);
            } catch (cause) {
              if (!disposed) {
                setMessage(cause instanceof Error ? cause.message : "Could not scan this QR code.");
                onActiveChange(false);
              }
              return;
            }
            if (codes[0]?.rawValue) {
              setMessage("QR pass scanned. Confirm the visitor's details and enter their code.");
              onDetected(tokenFromQr(codes[0].rawValue));
              onActiveChange(false);
              return;
            }
          }
          frameId = requestAnimationFrame(() => void scanFrame());
        };
        frameId = requestAnimationFrame(() => void scanFrame());
        setMessage("Point the camera at the visitor's QR pass.");
      } catch (cause) {
        if (disposed) return;
        setMessage(cause instanceof Error ? cause.message : "Could not access the camera.");
        onActiveChange(false);
      }
    };
    void startScanner();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      stream?.getTracks().forEach((track) => track.stop());
      if (activeVideo) activeVideo.srcObject = null;
    };
  }, [active, onActiveChange, onDetected]);

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={() => onActiveChange(!active)}>
        {active ? "Stop QR scanner" : "Scan visitor QR"}
      </Button>
      {active ? <video ref={videoRef} autoPlay muted playsInline className="max-h-64 w-full rounded-md bg-black object-cover" /> : null}
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}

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
  const today = localDate(new Date());
  const todayDate = new Date(`${today}T00:00:00`);
  const weekStartDate = new Date(todayDate);
  weekStartDate.setDate(todayDate.getDate() - ((todayDate.getDay() + 6) % 7));
  const weekEndDate = new Date(weekStartDate);
  weekEndDate.setDate(weekStartDate.getDate() + 6);
  const dashboardFromDate = localDate(weekStartDate);
  const dashboardToDate = localDate(weekEndDate);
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
  const [issuedPass, setIssuedPass] = useState<IssuedPass | null>(null);
  const [emailingPass, setEmailingPass] = useState(false);
  const [passToken, setPassToken] = useState("");
  const [passDetails, setPassDetails] = useState<VisitorPassDetails | null>(null);
  const [passLookupError, setPassLookupError] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [scannerActive, setScannerActive] = useState(false);
  const [verifyingPass, setVerifyingPass] = useState(false);

  useEffect(() => {
    const token = passToken.trim();
    if (isTenant || !canManageReception || !/^[0-9a-f]{64}$/i.test(token)) {
      setPassDetails(null);
      setPassLookupError("");
      return;
    }

    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setPassLookupError("Workspace visitor management is not configured.");
      return;
    }
    setPassDetails(null);
    setPassLookupError("");
    void (async () => {
      try {
        const { data, error: lookupError } = await supabase.rpc("lookup_reception_visitor_pass", {
          p_pass_token: token,
        });
        if (!active) return;
        if (lookupError) throw lookupError;
        if (!data) throw new Error("This visitor pass is not active for today.");
        setPassDetails(data as VisitorPassDetails);
      } catch (cause) {
        if (active) setPassLookupError(errorMessage(cause, "Could not look up this visitor pass."));
      }
    })();
    return () => {
      active = false;
    };
  }, [canManageReception, isTenant, passToken]);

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
      setError(errorMessage(cause, "Could not load reception branches."));
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [assignedBranchIds, canManageReception, isTenant, role.branch, role.id, roleLoading]);

  useEffect(() => {
    const queryFromDate = currentView === "dashboard" ? dashboardFromDate : fromDate;
    const queryToDate = currentView === "dashboard" ? dashboardToDate : toDate;
    if (roleLoading || !branchId || !queryFromDate || !queryToDate || (!isTenant && !canManageReception)) {
      setVisitors([]);
      setSchedule([]);
      return;
    }
    if (queryToDate < queryFromDate) {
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
      p_from: queryFromDate,
      p_to: queryToDate,
    });
    const scheduleRequest = canManageReception
      ? supabase.rpc("get_reception_schedule", {
          p_branch_id: branchId,
          p_from: queryFromDate,
          p_to: queryToDate,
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
        setError(errorMessage(cause, "Could not load reception activity."));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    branchId,
    canManageReception,
    currentView,
    dashboardFromDate,
    dashboardToDate,
    fromDate,
    isTenant,
    refreshKey,
    roleLoading,
    toDate,
  ]);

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
    setIssuedPass(null);
    let passCredentials: ReturnType<typeof createPassCredentials> | null = null;
    let passUrl = "";
    let qrDataUrl = "";
    try {
      if (isTenant) {
        passCredentials = createPassCredentials();
        passUrl = `${window.location.origin}/visitor-pass/${passCredentials.token}`;
        qrDataUrl = await QRCode.toDataURL(passUrl, {
          width: 280,
          margin: 2,
          errorCorrectionLevel: "M",
        });
      }
    } catch (cause) {
      setSaving(false);
      toast.error(cause instanceof Error ? cause.message : "Could not create a secure visitor pass.");
      return;
    }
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
          p_pass_token: passCredentials?.token,
          p_verification_code: passCredentials?.verificationCode,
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
    if (result.error) {
      setSaving(false);
      toast.error(result.error.message);
      return;
    }
    if (isTenant) {
      const visitorId = (result.data as { id?: unknown } | null)?.id;
      if (typeof visitorId !== "string" || !passCredentials) {
        setSaving(false);
        toast.error("The visitor was registered, but a pass could not be issued. Contact reception.");
        setRefreshKey((key) => key + 1);
        return;
      }
      const pass: IssuedPass = {
        id: visitorId,
        visitor_name: visitorName.trim(),
        visitor_email: visitorEmail.trim(),
        token: passCredentials.token,
        verification_code: passCredentials.verificationCode,
        qr_data_url: qrDataUrl,
        pass_url: passUrl,
      };
      setIssuedPass(pass);
      toast.success("Visitor registered. Share the QR pass and six-digit code with your visitor.");
      if (pass.visitor_email) await deliverVisitorPass(pass, supabase);
    }
    setVisitorName("");
    setVisitorEmail("");
    setVisitorPhone("");
    setVisitorCompany("");
    setHostName("");
    setHostEmail("");
    setPurpose("");
    setSaving(false);
    if (!isTenant) toast.success("Walk-in visitor checked in.");
    setRefreshKey((key) => key + 1);
  };

  const deliverVisitorPass = async (
    pass: IssuedPass,
    supabase = getSupabaseClient(),
  ) => {
    if (!supabase) {
      toast.error("Workspace visitor management is not configured.");
      return;
    }
    setEmailingPass(true);
    try {
      const { error: emailError } = await supabase.functions.invoke("deliver-visitor-pass", {
        body: {
          visitor_id: pass.id,
          pass_token: pass.token,
          verification_code: pass.verification_code,
          pass_url: pass.pass_url,
        },
      });
      if (emailError) {
        toast.error(`The visitor was registered, but the pass email could not be sent: ${emailError.message}`);
        return;
      }
      toast.success(`Visitor pass emailed to ${pass.visitor_email}.`);
    } catch (cause) {
      toast.error(cause instanceof Error
        ? `The visitor was registered, but the pass email could not be sent: ${cause.message}`
        : "The visitor was registered, but the pass email could not be sent.");
    } finally {
      setEmailingPass(false);
    }
  };

  const verifyVisitorPass = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passDetails) return;
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Workspace visitor management is not configured.");
      return;
    }
    setVerifyingPass(true);
    const { data, error: verifyError } = await supabase.rpc("verify_reception_visitor_pass", {
      p_pass_token: passToken.trim(),
      p_verification_code: verificationCode.trim(),
    });
    setVerifyingPass(false);
    if (verifyError) {
      toast.error(verifyError.message);
      return;
    }
    const result = data as { verified?: boolean; error?: string; visitor_name?: string } | null;
    if (!result?.verified) {
      toast.error(result?.error ?? "The visitor pass could not be verified.");
      return;
    }
    toast.success(`${result.visitor_name ?? "Visitor"} verified and checked in.`);
    setPassToken("");
    setVerificationCode("");
    setPassDetails(null);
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

  const visitorsToday = visitors
    .filter((visitor) => visitor.visit_date === today && visitor.status !== "cancelled")
    .sort((left, right) => left.starts_at.localeCompare(right.starts_at));
  const expectedVisitorsToday = visitorsToday.filter((visitor) => visitor.status === "registered");
  const checkedInToday = visitorsToday.filter((visitor) => visitor.status === "checked_in");
  const visitorsThisWeek = visitors.filter(
    (visitor) =>
      visitor.visit_date >= dashboardFromDate &&
      visitor.visit_date <= dashboardToDate &&
      visitor.status !== "cancelled",
  );
  const bookingsToday = schedule
    .filter((entry) => localDate(new Date(entry.starts_at)) === today)
    .sort((left, right) => left.starts_at.localeCompare(right.starts_at));
  const bookingsThisWeek = schedule.filter((entry) => {
    const bookingDate = localDate(new Date(entry.starts_at));
    return bookingDate >= dashboardFromDate && bookingDate <= dashboardToDate;
  });
  const visibleVisitors = currentView === "dashboard" ? visitorsToday : visitors;
  const visibleSchedule = currentView === "dashboard" ? bookingsToday : schedule;

  if (roleLoading) return null;
  if (!isTenant && !canManageReception) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Operations" title="Visitor Management" description="This workspace is not available to your role." />
        <p role="alert" className="rounded-md border p-4 text-sm text-muted-foreground">
          You do not have permission to access tenant visitors or reception schedules.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-350 space-y-6">
      <PageHeader
        eyebrow={isTenant ? "Your Office & Co workspace" : "Operations · visitor management"}
        title={
          isTenant || currentView === "visitors"
            ? "Visitors"
            : currentView === "bookings"
              ? "Bookings & availability"
              : "Reception Dashboard"
        }
        description={
          isTenant
            ? "Pre-register visitors so your branch reception team can prepare for their arrival."
            : currentView === "visitors"
              ? "Pre-register tenant guests, record walk-ins, and manage check-ins."
              : currentView === "bookings"
                ? "View boardroom time slots and full-day office bookings in one shared schedule."
                : "A live view of today’s arrivals, active check-ins, and branch bookings."
        }
        actions={
          currentView === "dashboard" && canManageReception ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to="/reception" search={{ view: "visitors" }}>Manage visitors</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/reception" search={{ view: "bookings" }}>Full schedule</Link>
              </Button>
            </div>
          ) : undefined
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
        {currentView !== "dashboard" && (
          <>
            <div className="space-y-2">
              <Label htmlFor="reception-from-date">From</Label>
              <Input id="reception-from-date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reception-to-date">To</Label>
              <Input id="reception-to-date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
            </div>
          </>
        )}
        <Button type="button" size="icon" variant="outline" aria-label="Refresh reception data" onClick={() => setRefreshKey((key) => key + 1)}>
          <RefreshCw className="size-4" />
        </Button>
      </div>

      {currentView === "dashboard" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Visitors today", value: visitorsToday.length, note: "Arrivals scheduled or completed" },
            { label: "Expected arrivals", value: expectedVisitorsToday.length, note: "Still due to check in" },
            { label: "Checked in now", value: checkedInToday.length, note: "Currently on site today" },
            { label: "Visitors this week", value: visitorsThisWeek.length, note: "Monday through Sunday" },
            { label: "Bookings today", value: bookingsToday.length, note: "Rooms and office spaces" },
            { label: "Bookings this week", value: bookingsThisWeek.length, note: "Monday through Sunday" },
          ].map((metric) => (
            <Card key={metric.label} className="p-5">
              <p className="text-sm font-medium text-muted-foreground">{metric.label}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums">
                {loading ? "—" : metric.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.note}</p>
            </Card>
          ))}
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

      {currentView === "visitors" && isTenant && issuedPass ? (
        <Card className="grid gap-5 p-5 sm:grid-cols-[auto_1fr]">
          <img src={issuedPass.qr_data_url} alt="Visitor pass QR code" className="size-56 rounded-md border p-2" />
          <div className="space-y-3">
            <div>
              <h2 className="font-display font-semibold">Pass for {issuedPass.visitor_name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Share both the QR pass and the separate six-digit code with your visitor.
              </p>
            </div>
            <p className="text-sm">
              <strong>Verification code:</strong>{" "}
              <span className="font-mono text-lg font-semibold tracking-widest">{issuedPass.verification_code}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(issuedPass.pass_url)
                  .then(() => toast.success("Visitor pass link copied."))
                  .catch(() => toast.error("Could not copy the visitor pass link."))}
              >
                <Copy className="mr-2 size-4" /> Copy pass link
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(issuedPass.verification_code)
                  .then(() => toast.success("Six-digit code copied."))
                  .catch(() => toast.error("Could not copy the six-digit code."))}
              >
                <Copy className="mr-2 size-4" /> Copy code
              </Button>
              {issuedPass.visitor_email ? (
                <Button type="button" onClick={() => void deliverVisitorPass(issuedPass)} disabled={emailingPass}>
                  {emailingPass ? "Sending…" : "Email pass"}
                </Button>
              ) : null}
            </div>
            {!issuedPass.visitor_email ? (
              <p className="text-xs text-muted-foreground">No visitor email was provided. Share the link and code separately.</p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {currentView === "visitors" && !isTenant ? (
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="font-display font-semibold">Verify a visitor pass</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Scan the visitor's QR code, then enter their separate six-digit code to confirm their registration and check them in.
            </p>
          </div>
          <VisitorQrScanner
            active={scannerActive}
            onActiveChange={setScannerActive}
            onDetected={setPassToken}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="visitor-pass-token">QR pass token (manual fallback)</Label>
              <Input
                id="visitor-pass-token"
                autoComplete="off"
                maxLength={64}
                value={passToken}
                onChange={(event) => setPassToken(event.target.value.trim())}
                placeholder="Scan the visitor QR or enter its 64-character token"
              />
            </div>
            {passLookupError ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">{passLookupError}</p>
            ) : null}
            {passDetails ? (
              <form onSubmit={(event) => void verifyVisitorPass(event)} className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                <div className="rounded-md bg-muted p-3 text-sm sm:col-span-2">
                  <p className="font-semibold">{passDetails.visitor_name}</p>
                  <p>{passDetails.visitor_company || "Visitor"} · Host: {passDetails.host_name}</p>
                  {passDetails.visitor_email ? <p>{passDetails.visitor_email}</p> : null}
                  {passDetails.visitor_phone ? <p>{passDetails.visitor_phone}</p> : null}
                  {passDetails.purpose ? <p className="mt-1">{passDetails.purpose}</p> : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="visitor-verification-code">Six-digit code</Label>
                  <Input
                    id="visitor-verification-code"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={verificationCode}
                    onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={verifyingPass || verificationCode.length !== 6}>
                    {verifyingPass ? "Verifying…" : "Verify and check in"}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {showVisitors && <Card className="overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b p-5">
            <div>
              <h2 className="font-display font-semibold">
                {currentView === "dashboard" ? "Today’s expected visitors" : "Visitors"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {currentView === "dashboard"
                  ? "Arrival time, host, and check-in status for today."
                  : "Pre-registered guests and reception walk-ins."}
              </p>
            </div>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" /> Loading visitors…
            </div>
          ) : visibleVisitors.length ? (
            <ul className="divide-y">
              {visibleVisitors.map((visitor) => (
                <li key={visitor.id} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{visitor.visitor_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {visitor.visitor_company || visitor.organization_name || "Visitor"}
                      </p>
                      <p className="mt-1 text-sm">Visiting {visitor.host_name}</p>
                    </div>
                    <Badge variant={visitor.status === "checked_in" ? "default" : visitor.status === "cancelled" ? "secondary" : "outline"}>
                      {visitor.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {currentView === "dashboard" ? timeRange(visitor.starts_at, visitor.ends_at) : dateTime(visitor.starts_at)}
                    {currentView !== "dashboard" ? ` – ${new Date(visitor.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}` : ""}
                    {visitor.visitor_email ? ` · ${visitor.visitor_email}` : ""}
                    {visitor.visitor_phone ? ` · ${visitor.visitor_phone}` : ""}
                  </p>
                  {visitor.purpose && <p className="text-sm">{visitor.purpose}</p>}
                  {!isTenant && visitor.visit_date === localDate(new Date()) && (
                    <div className="flex flex-wrap gap-2">
                      {visitor.status === "registered" && (
                        visitor.has_pass
                          ? <span className="self-center text-xs text-muted-foreground">QR and code verification required</span>
                          : <Button size="sm" onClick={() => void updateVisitor(visitor, "check_in")} disabled={saving}>Check in</Button>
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
            <p className="p-5 text-sm text-muted-foreground">
              {currentView === "dashboard" ? "No visitors are scheduled for today." : "No visitors in this date range."}
            </p>
          )}
        </Card>}

        {showSchedule && (
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b p-5">
              <CalendarDays className="size-5 text-brand" />
              <div>
                <h2 className="font-display font-semibold">
                  {currentView === "dashboard" ? "Today’s bookings" : "Shared bookings schedule"}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {currentView === "dashboard"
                    ? "Boardroom time slots and full-day office bookings."
                    : "Boardroom time slots and full-day office bookings from both booking workflows."}
                </p>
              </div>
            </div>
            {loading ? (
              <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Loading schedule…
              </div>
            ) : visibleSchedule.length ? (
              <ul className="divide-y">
                {visibleSchedule.map((entry) => (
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
              <p className="p-5 text-sm text-muted-foreground">
                {currentView === "dashboard"
                  ? "No boardroom or office bookings are scheduled for today."
                  : "No boardroom or office bookings in this date range."}
              </p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
