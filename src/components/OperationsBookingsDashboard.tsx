import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, FileText, Plus, ReceiptText, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { PageHeader, StatCard } from "@/components/PageHeader";
import { AvailableFacilitySpacesGallery } from "@/components/AvailableFacilitySpacesGallery";
import { BookingCalendar } from "@/components/BookingCalendar";
import { Badge } from "@/components/ui/badge";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { hasBranchManagerPrivileges, type RoleDef } from "@/lib/mock";
import { getSupabaseClient } from "@/lib/supabase";
import { dispatchInvoiceEmail } from "@/lib/invoice-email";
import { toast } from "sonner";

type RelatedBranch = { name: string } | { name: string }[] | null;
type RoomRelation = { name: string; kind: string } | { name: string; kind: string }[] | null;
type LeadRelation =
  | { company_name: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null }
  | { company_name: string | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null }[]
  | null;
type FacilitySpaceRelation =
  { name: string; category: string; capacity: number | null; area_sqm: number | null } |
  { name: string; category: string; capacity: number | null; area_sqm: number | null }[] |
  null;

type BookingRow = {
  id: string;
  branch_id: string | null;
  room_id: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  space_name: string | null;
  facility_space_id: string | null;
  request_reference: string | null;
  request_status: string | null;
  invoice_reference: string | null;
  quote_amount_zar: number | null;
  guests: number | null;
  branches: RelatedBranch;
  rooms: RoomRelation;
  leads: LeadRelation;
  facility_spaces: FacilitySpaceRelation;
  source: "room";
};

type ResourceBooking = {
  id: string;
  branch_id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  office_id: string | null;
  desk_id: string | null;
  parking_space_id: string | null;
  equipment_id: string | null;
  facility_space_id: string | null;
  quantity: number;
  included_hours_applied: number;
  overage_amount_zar: number;
  event_quote_amount_zar: number | null;
  branches: RelatedBranch;
  facility_spaces: FacilitySpaceRelation;
  source: "resource";
};

type UnionStationRequest = {
  id: string;
  booking_id: string | null;
  reference: string;
  status: string;
  estimate_zar: number;
};

type OperationBooking = {
  id: string;
  branch_id: string | null;
  branch_name: string;
  booking_type: string;
  starts_at: string;
  ends_at: string;
  status: string;
  space_name: string;
  request_reference: string | null;
  request_status: string | null;
  invoice_reference: string | null;
  quote_amount_zar: number | null;
  guests: number | null;
  facility_space_id: string | null;
  facility_space_category: string | null;
  facility_space_capacity: number | null;
  facility_space_area_sqm: number | null;
  included_hours_applied: number;
  overage_amount_zar: number;
  event_quote_amount_zar: number | null;
  union_station_request_id: string | null;
  client_company: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
};

type QuoteLineItem = {
  id: string;
  item: string;
  description: string;
  quantity: string;
  rate: string;
  discount: string;
  serviceFee: string;
};

const VAT_RATE = 0.15;

const newQuoteLine = (item = "", description = "", quantity = "1"): QuoteLineItem => ({
  id: crypto.randomUUID(),
  item,
  description,
  quantity,
  rate: "",
  discount: "0",
  serviceFee: "0",
});

const relationName = (relation: RelatedBranch | RoomRelation) =>
  Array.isArray(relation) ? relation[0]?.name : relation?.name;
const relationKind = (relation: RoomRelation) =>
  Array.isArray(relation) ? relation[0]?.kind : relation?.kind;
const relationLead = (relation: LeadRelation) =>
  Array.isArray(relation) ? relation[0] : relation;
const relationSpace = (relation: FacilitySpaceRelation) =>
  Array.isArray(relation) ? relation[0] : relation;

const formatZAR = (amount: number) =>
  new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
    maximumFractionDigits: 0,
  }).format(amount);

export function OperationsBookingsDashboard({ role }: { role: RoleDef }) {
  const [bookings, setBookings] = useState<OperationBooking[]>([]);
  const [scheduleView, setScheduleView] = useState<"calendar" | "agenda">("calendar");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [quoteBooking, setQuoteBooking] = useState<OperationBooking | null>(null);
  const [invoicePreviewBooking, setInvoicePreviewBooking] = useState<OperationBooking | null>(null);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteRecipientAddress, setQuoteRecipientAddress] = useState("");
  const [quoteItems, setQuoteItems] = useState<QuoteLineItem[]>([]);
  const [quoteNotes, setQuoteNotes] = useState("");
  const [savingAction, setSavingAction] = useState(false);
  const [includedHours, setIncludedHours] = useState("3");
  const [overageRate, setOverageRate] = useState("450");
  const branchScope = hasBranchManagerPrivileges(role.id) ? (role.branchIds ?? []).join(",") : "all";
  const canEditFacilityBookingRules = [
    "superadmin",
    "group-admin",
    "group-ceo",
    "finance",
    "crm-manager",
    "sales-manager",
  ].includes(role.id);
  const canManageBookings = hasBranchManagerPrivileges(role.id) || [
    "group-admin",
    "group-ceo",
    "superadmin",
    "crm-manager",
    "sales-manager",
  ].includes(role.id);
  const pricedItems = quoteItems.map((item) => {
    const quantity = Number(item.quantity) || 0;
    const rate = Number(item.rate) || 0;
    const discountRate = Number(item.discount) || 0;
    const serviceFeeRate = Number(item.serviceFee) || 0;
    const subtotal = Math.round(quantity * rate);
    const discountAmount = Math.round(subtotal * discountRate / 100);
    const serviceFeeAmount = Math.round(quantity * serviceFeeRate);
    return { ...item, subtotal, discountAmount, serviceFeeAmount, amount: subtotal - discountAmount };
  });
  const quoteSubtotal = pricedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const quoteDiscount = pricedItems.reduce((sum, item) => sum + item.discountAmount, 0);
  const quoteServiceFees = pricedItems.reduce((sum, item) => sum + item.serviceFeeAmount, 0);
  const quoteTaxableAmount = quoteSubtotal - quoteDiscount + quoteServiceFees;
  const quoteVat = Math.round(quoteTaxableAmount * VAT_RATE);
  const quoteTotal = quoteTaxableAmount + quoteVat;

  const updateQuoteItem = (id: string, field: keyof Omit<QuoteLineItem, "id">, value: string) => {
    setQuoteItems((items) => items.map((item) => item.id === id ? { ...item, [field]: value } : item));
  };

  const openQuote = (booking: OperationBooking) => {
    setQuoteBooking(booking);
    setQuoteAmount("");
    setQuoteRecipientAddress("");
    setQuoteNotes("");
    if (booking.request_status === "pending_review") {
      const start = new Date(booking.starts_at);
      const end = new Date(booking.ends_at);
      const description = [
        booking.space_name,
        start.toLocaleDateString("en-ZA"),
        `${start.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}–${end.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}`,
        booking.guests === null ? null : `${booking.guests} people`,
        booking.facility_space_capacity === null ? null : `Capacity ${booking.facility_space_capacity}`,
        booking.facility_space_area_sqm === null ? null : `${booking.facility_space_area_sqm} m²`,
      ].filter(Boolean).join(" · ");
      setQuoteItems([newQuoteLine("Space hire", description)]);
    } else {
      setQuoteItems([]);
    }
  };

  const loadBookings = useCallback(async () => {
    const branchIds = branchScope === "all" ? null : branchScope ? branchScope.split(",") : [];
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Workspace bookings are not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    let roomQuery = supabase
      .from("bookings")
      .select(
        "id,branch_id,room_id,facility_space_id,starts_at,ends_at,status,space_name,request_reference,request_status,invoice_reference,quote_amount_zar,guests,branches(name),rooms(name,kind),leads(company_name,contact_name,contact_email,contact_phone),facility_spaces(name,category,capacity,area_sqm)",
      )
      .order("starts_at", { ascending: false })
      .limit(500);
    let resourceQuery = supabase
      .from("branch_resource_bookings")
      .select(
        "id,branch_id,starts_at,ends_at,status,office_id,desk_id,parking_space_id,equipment_id,facility_space_id,quantity,included_hours_applied,overage_amount_zar,event_quote_amount_zar,branches(name),facility_spaces(name,category,capacity,area_sqm)",
      )
      .order("starts_at", { ascending: false })
      .limit(500);
    if (branchIds) {
      const noBranches = branchIds.length === 0;
      const unknownBranch = "00000000-0000-0000-0000-000000000000";
      roomQuery = roomQuery.in("branch_id", noBranches ? [unknownBranch] : branchIds);
      resourceQuery = resourceQuery.in("branch_id", noBranches ? [unknownBranch] : branchIds);
    }
    let unionStationRequestQuery = supabase
      .from("union_station_requests")
      .select("id,booking_id,reference,status,estimate_zar")
      .not("booking_id", "is", null);
    if (branchIds) {
      const noBranches = branchIds.length === 0;
      const unknownBranch = "00000000-0000-0000-0000-000000000000";
      unionStationRequestQuery = unionStationRequestQuery.in(
        "branch_id",
        noBranches ? [unknownBranch] : branchIds,
      );
    }
    const [roomResult, resourceResult, settingsResult, unionStationRequestResult] =
      await Promise.all([
        roomQuery,
        resourceQuery,
        supabase
          .from("facility_booking_settings")
          .select("included_hours_monthly,overage_hourly_zar")
          .eq("id", 1)
          .single(),
        canManageBookings ? unionStationRequestQuery : Promise.resolve(null),
      ]);
    const failure =
      roomResult.error ??
      resourceResult.error ??
      settingsResult.error ??
      unionStationRequestResult?.error;
    if (failure || !settingsResult.data) {
      setError(failure?.message ?? "Facility booking rules are unavailable.");
      setBookings([]);
      setLoading(false);
      return;
    }
    setIncludedHours(String(settingsResult.data.included_hours_monthly));
    setOverageRate(String(settingsResult.data.overage_hourly_zar));

    const unionStationRequestsByBooking = new Map(
      ((unionStationRequestResult?.data ?? []) as UnionStationRequest[])
        .filter((request) => request.booking_id)
        .map((request) => [request.booking_id as string, request]),
    );
    const roomBookings = ((roomResult.data ?? []) as Omit<BookingRow, "source">[]).map(
      (booking): OperationBooking => {
        const venueRequest = unionStationRequestsByBooking.get(booking.id);
        const roomKind = relationKind(booking.rooms);
        const lead = relationLead(booking.leads);
        const facilitySpace = relationSpace(booking.facility_spaces);
        const isTourRequest = booking.space_name?.startsWith("Tour · ") ?? false;
        const venueQuoteAvailable = venueRequest
          ? ["quoted", "confirmed", "invoiced", "completed"].includes(venueRequest.status)
          : false;
        return {
          id: booking.id,
          branch_id: booking.branch_id,
          branch_name: relationName(booking.branches) ?? "Branch not assigned",
          booking_type: venueRequest
            ? "Union Station event"
            : booking.facility_space_id
              ? isTourRequest
                ? "Facility tour"
                : "Facility space request"
            : booking.room_id
              ? (roomKind ?? "Room booking")
              : booking.request_status
                ? "One-off request"
                : "Booking hold",
          starts_at: booking.starts_at,
          ends_at: booking.ends_at,
          status: venueRequest?.status ?? booking.request_status ?? booking.status,
          space_name: facilitySpace?.name ??
            booking.space_name?.replace(/^Tour · /, "") ??
            relationName(booking.rooms) ??
            "Room booking",
          request_reference: venueRequest?.reference ?? booking.request_reference,
          request_status: venueRequest?.status ?? booking.request_status,
          invoice_reference: booking.invoice_reference,
          quote_amount_zar: venueRequest
            ? venueQuoteAvailable
              ? venueRequest.estimate_zar
              : null
            : booking.quote_amount_zar,
          guests: booking.guests,
          facility_space_id: booking.facility_space_id,
          facility_space_category: facilitySpace?.category ?? null,
          facility_space_capacity: facilitySpace?.capacity ?? null,
          facility_space_area_sqm: facilitySpace?.area_sqm ?? null,
          included_hours_applied: 0,
          overage_amount_zar: 0,
          event_quote_amount_zar: null,
          union_station_request_id: venueRequest?.id ?? null,
          client_company: lead?.company_name ?? null,
          contact_name: lead?.contact_name ?? null,
          contact_email: lead?.contact_email ?? null,
          contact_phone: lead?.contact_phone ?? null,
        };
      },
    );
    const resourceBookings = ((resourceResult.data ?? []) as Omit<ResourceBooking, "source">[]).map(
      (booking): OperationBooking => {
        const facilitySpace = relationSpace(booking.facility_spaces);
        const facilitySpaceCategory = facilitySpace?.category ?? null;
        return {
          id: booking.id,
          branch_id: booking.branch_id,
          branch_name: relationName(booking.branches) ?? "Branch not assigned",
          booking_type: booking.facility_space_id
            ? facilitySpaceCategory === "meeting_room"
              ? "Meeting room"
              : "Event space"
            : booking.office_id
              ? "Private office"
              : booking.desk_id
                ? "Desk"
                : booking.parking_space_id
                  ? "Parking"
                  : "Equipment",
          starts_at: booking.starts_at,
          ends_at: booking.ends_at,
          status: booking.status,
          space_name:
            facilitySpace?.name ??
            (booking.office_id
              ? "Office resource"
              : booking.desk_id
                ? "Desk resource"
                : booking.parking_space_id
                  ? "Parking resource"
                  : "Equipment resource"),
          request_reference: null,
          request_status: null,
          invoice_reference: null,
          quote_amount_zar: null,
          guests: booking.facility_space_id ? booking.quantity : null,
          facility_space_id: booking.facility_space_id,
          facility_space_category: facilitySpaceCategory,
          facility_space_capacity: facilitySpace?.capacity ?? null,
          facility_space_area_sqm: facilitySpace?.area_sqm ?? null,
          included_hours_applied: booking.included_hours_applied,
          overage_amount_zar: booking.overage_amount_zar,
          event_quote_amount_zar: booking.event_quote_amount_zar,
          union_station_request_id: null,
          client_company: null,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
        };
      },
    );
    setBookings(
      [...roomBookings, ...resourceBookings].sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    );
    setError("");
    setLoading(false);
  }, [branchScope, canManageBookings]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const saveQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quoteBooking) return;
    const isOneOffRequest = quoteBooking.request_status === "pending_review";
    const amount = isOneOffRequest ? quoteTotal : Number(quoteAmount);
    const minimumQuote = quoteBooking.facility_space_id && !isOneOffRequest ? 0 : 1;
    if (!Number.isInteger(amount) || amount < minimumQuote || amount > 10_000_000) {
      toast.error(isOneOffRequest
        ? "Add line-item rates for a total between R1 and R10,000,000."
        : `Enter a whole-number quote between R${minimumQuote} and R10,000,000.`);
      return;
    }
    if (isOneOffRequest && !quoteRecipientAddress.trim()) {
      toast.error("Add the visitor's billing address to the quotation.");
      return;
    }
    const quoteBreakdown = isOneOffRequest
      ? [
          `OFFICE & CO | SPACE QUOTATION ${quoteBooking.request_reference ?? quoteBooking.id}`,
          `Prepared for: ${[
            quoteBooking.client_company,
            quoteBooking.contact_name,
            quoteBooking.contact_email,
          ].filter(Boolean).join(" · ") || "Visitor details not recorded"}`,
          `Billing address: ${quoteRecipientAddress.trim()}`,
          `Branch: ${quoteBooking.branch_name}`,
          `Space: ${quoteBooking.space_name}`,
          `Booking: ${new Date(quoteBooking.starts_at).toLocaleDateString("en-ZA")} · ${new Date(quoteBooking.starts_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}-${new Date(quoteBooking.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })} · ${quoteBooking.guests ?? "Not recorded"} people`,
          `Capacity: ${quoteBooking.facility_space_capacity ?? "Not recorded"} · Size: ${quoteBooking.facility_space_area_sqm === null ? "Not recorded" : `${quoteBooking.facility_space_area_sqm} m²`}`,
          "Items | Description | Qty | Rate / unit (ZAR) | Discount (%) | Service fee / unit (ZAR) | Amount (ZAR)",
          ...pricedItems.map((item) => `${item.item} | ${item.description} | ${item.quantity} | ${item.rate} | ${item.discount}% | ${item.serviceFee} | ${item.amount}`),
          `Subtotal: ${quoteSubtotal}`,
          `Discount: -${quoteDiscount}`,
          `Service fees: ${quoteServiceFees}`,
          `VAT (${VAT_RATE * 100}%): ${quoteVat}`,
          `Total: ${amount}`,
          quoteNotes.trim() ? `Terms / notes: ${quoteNotes.trim()}` : "",
        ].filter(Boolean).join("\n")
      : quoteNotes.trim() || null;
    if (isOneOffRequest && quoteBreakdown && quoteBreakdown.length > 2000) {
      toast.error("Shorten the quote descriptions or notes so the quotation can be saved.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSavingAction(true);
    if (!isOneOffRequest && quoteBooking.facility_space_id && quoteBooking.facility_space_category !== "meeting_room") {
      const { error: eventQuoteError } = await supabase.rpc("quote_facility_event_booking", {
        p_booking_id: quoteBooking.id,
        p_amount_zar: amount,
      });
      setSavingAction(false);
      if (eventQuoteError) {
        toast.error(`Could not send event-space quote: ${eventQuoteError.message}`);
        return;
      }
      setBookings((current) =>
        current.map((booking) =>
          booking.id === quoteBooking.id
            ? {
                ...booking,
                status: "quoted",
                event_quote_amount_zar: amount,
                quote_amount_zar: amount,
              }
            : booking,
        ),
      );
      setQuoteBooking(null);
      setQuoteAmount("");
      setQuoteRecipientAddress("");
      setQuoteItems([]);
      setQuoteNotes("");
      toast.success("Event-space quote sent to the tenant for approval.");
      return;
    }
    const { data: emailToken, error: quoteError } = await supabase.rpc("submit_one_off_booking_quote", {
      p_booking_id: quoteBooking.id,
      p_quote_amount_zar: amount,
      p_quote_notes: quoteBreakdown,
    });
    setSavingAction(false);
    if (quoteError) {
      toast.error(`Could not save quote: ${quoteError.message}`);
      return;
    }
    let quoteEmailSent = false;
    if (typeof emailToken === "string") {
      const { data: delivery, error: deliveryError } = await supabase.functions.invoke("deliver-booking-emails", {
        body: { booking_id: quoteBooking.id, email_token: emailToken },
      });
      quoteEmailSent = !deliveryError && delivery?.failed === 0 && delivery?.sent > 0;
    }
    setBookings((current) =>
      current.map((booking) =>
        booking.id === quoteBooking.id
          ? { ...booking, request_status: "quoted", status: "quoted", quote_amount_zar: amount }
          : booking,
      ),
    );
    setQuoteBooking(null);
    setQuoteAmount("");
    setQuoteRecipientAddress("");
    setQuoteItems([]);
    setQuoteNotes("");
    if (quoteEmailSent) {
      toast.success("Space quote saved and emailed to the contact and Finance.");
    } else {
      toast.warning("Quote saved, but its Finance email needs attention.");
    }
  };

  const issueInvoice = async (booking: OperationBooking) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSavingAction(true);
    const { data, error: invoiceError } = await supabase.rpc("issue_one_off_booking_invoice", {
      p_booking_id: booking.id,
    });
    if (invoiceError) {
      if (invoiceError.message === "This request is no longer awaiting invoicing.") {
        await loadBookings();
        setSavingAction(false);
        toast.error("This request is no longer awaiting invoicing. Its latest status has been loaded.");
        return;
      }
      setSavingAction(false);
      toast.error(`Could not issue invoice: ${invoiceError.message}`);
      return;
    }
    setSavingAction(false);
    const result = data as { invoice_reference?: string; email_token?: string };
    let invoiceEmailSent = false;
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id
          ? {
              ...item,
              request_status: "invoice_sent",
              status: "invoice_sent",
              invoice_reference: result.invoice_reference ?? item.invoice_reference,
            }
          : item,
      ),
    );
    if (result.email_token) {
      const { data: delivery, error: deliveryError } = await supabase.functions.invoke("deliver-booking-emails", {
        body: { booking_id: booking.id, email_token: result.email_token },
      });
      invoiceEmailSent = !deliveryError && delivery?.failed === 0 && delivery?.sent > 0;
    }
    setInvoicePreviewBooking(null);
    if (invoiceEmailSent) {
      toast.success(`Invoice ${result.invoice_reference ?? "issued"} and sent to the client.`);
    } else {
      toast.warning(`Invoice ${result.invoice_reference ?? "issued"} is available; email delivery needs attention.`);
    }
  };

  const reviewFacilityBooking = async (
    booking: OperationBooking,
    decision: "approve" | "decline",
  ) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSavingAction(true);
    const { data, error: reviewError } = await supabase.rpc("review_facility_space_booking", {
      p_booking_id: booking.id,
      p_decision: decision,
    });
    setSavingAction(false);
    if (reviewError) {
      toast.error(`Could not ${decision} booking: ${reviewError.message}`);
      return;
    }
    const result = data as {
      status: string;
      included_hours?: number;
      overage_amount_zar?: number;
      invoice_reference?: string;
    };
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id
          ? {
              ...item,
              status: result.status,
              included_hours_applied: result.included_hours ?? 0,
              overage_amount_zar: result.overage_amount_zar ?? 0,
            }
          : item,
      ),
    );
    let invoiceEmailNeedsAttention = false;
    if (result.invoice_reference && result.overage_amount_zar) {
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
          console.error("Facility booking invoice email failed:", cause);
          invoiceEmailNeedsAttention = true;
        }
      }
    }
    if (invoiceEmailNeedsAttention) {
      toast.warning(`Booking approved. Invoice ${result.invoice_reference} was issued, but email delivery needs attention.`);
    } else {
      toast.success(
        decision === "approve"
          ? result.overage_amount_zar
            ? `Booking approved. ${result.invoice_reference} was issued for the R${result.overage_amount_zar} overage.`
            : "Booking approved within the tenant's included monthly hours."
          : "Booking declined; the time slot is available again.",
      );
    }
  };

  const saveFacilityBookingRules = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const monthlyHours = Number(includedHours);
    const hourlyRate = Number(overageRate);
    if (!Number.isFinite(monthlyHours) || monthlyHours < 0 || monthlyHours > 1000) {
      toast.error("Enter a monthly allowance between 0 and 1,000 hours.");
      return;
    }
    if (!Number.isInteger(hourlyRate) || hourlyRate < 0 || hourlyRate > 100000) {
      toast.error("Enter a whole-number overage rate between R0 and R100,000 per hour.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSavingAction(true);
    const { error: settingsError } = await supabase
      .from("facility_booking_settings")
      .update({
        included_hours_monthly: monthlyHours,
        overage_hourly_zar: hourlyRate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setSavingAction(false);
    if (settingsError) {
      toast.error(`Could not update room booking rules: ${settingsError.message}`);
      return;
    }
    toast.success("Monthly room allowance and overage rate updated.");
  };

  const upcoming = useMemo(() => {
    const now = Date.now();
    return bookings.filter(
      (booking) =>
        new Date(booking.ends_at).getTime() >= now &&
        !["cancelled", "declined"].includes(booking.status),
    );
  }, [bookings]);
  const pending = bookings.filter((booking) =>
    [
      "held",
      "requested",
      "pending_review",
      "submitted",
      "in_review",
      "quoted",
      "invoice_sent",
    ].includes(booking.status),
  );
  const confirmed = bookings.filter((booking) =>
    ["confirmed", "checked_in", "invoiced", "completed"].includes(booking.status),
  );
  const calendarBookings = useMemo(
    () =>
      bookings.map((booking) => ({
        id: booking.id,
        title: booking.space_name,
        startsAt: booking.starts_at,
        endsAt: booking.ends_at,
        status: booking.status,
        branchName: booking.branch_name,
        subtitle: booking.request_reference ?? booking.client_company ?? booking.booking_type,
        allDay: booking.facility_space_category === "office",
        isRoom:
          booking.facility_space_id !== null ||
          booking.booking_type.toLowerCase().includes("room"),
      })),
    [bookings],
  );

  return (
    <div className="mx-auto max-w-350 space-y-5">
      <PageHeader
        eyebrow={
          role.id === "group-ceo" ? "Group Operations · Bookings" : "Branch Operations · Bookings"
        }
        title={role.id === "group-ceo" ? "Cross-branch bookings" : "Branch booking activity"}
        description={
          role.id === "group-ceo"
            ? "Live room and resource bookings across active branches."
            : "Live booking activity for your assigned branches."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={scheduleView === "calendar" ? "default" : "outline"}
              onClick={() => setScheduleView("calendar")}
            >
              Calendar
            </Button>
            <Button
              type="button"
              size="sm"
              variant={scheduleView === "agenda" ? "default" : "outline"}
              onClick={() => setScheduleView("agenda")}
            >
              Agenda
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadBookings()}
              disabled={loading}
              aria-label="Refresh bookings"
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        }
      />
      <AvailableFacilitySpacesGallery />
      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          Booking data unavailable: {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Upcoming"
          value={loading ? "—" : String(upcoming.length)}
          hint="Not cancelled or declined"
          accent="brand"
        />
        <StatCard
          label="Awaiting action"
          value={loading ? "—" : String(pending.length)}
          hint="Requests, quotes, and held bookings"
          accent={pending.length ? "warning" : "success"}
        />
        <StatCard
          label="Confirmed or completed"
          value={loading ? "—" : String(confirmed.length)}
          hint="Database status records"
        />
        <StatCard
          label="All records"
          value={loading ? "—" : String(bookings.length)}
          hint="Room and resource bookings"
        />
      </div>

      {canEditFacilityBookingRules ? (
        <form
          onSubmit={(event) => void saveFacilityBookingRules(event)}
          className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
        >
          <div className="mr-auto">
            <h2 className="text-sm font-semibold">Tenant meeting-space allowance</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Applies across branches per tenant organization and resets each calendar month.
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="facility-booking-included-hours">Included hours / month</Label>
            <Input
              id="facility-booking-included-hours"
              type="number"
              min="0"
              max="1000"
              step="0.5"
              value={includedHours}
              onChange={(event) => setIncludedHours(event.target.value)}
              className="w-36"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="facility-booking-overage-rate">Overage / hour (R)</Label>
            <Input
              id="facility-booking-overage-rate"
              type="number"
              min="0"
              max="100000"
              step="1"
              value={overageRate}
              onChange={(event) => setOverageRate(event.target.value)}
              className="w-36"
            />
          </div>
          <Button type="submit" disabled={savingAction}>
            Save rules
          </Button>
        </form>
      ) : null}

      {scheduleView === "calendar" ? (
        <BookingCalendar bookings={calendarBookings} loading={loading} />
      ) : (
      <section className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b p-4">
          <h2 className="font-display text-base font-semibold">Live booking schedule</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Bookings are read from the workspace database; no sample schedule is shown.
          </p>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-muted-foreground">Loading booking records…</p>
        ) : bookings.length === 0 ? (
          <div className="grid justify-items-center gap-2 p-10 text-center">
            <CalendarDays className="size-7 text-muted-foreground/60" />
            <p className="text-sm font-medium">No booking records found</p>
            <p className="text-xs text-muted-foreground">
              The current role scope has no room or resource bookings.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead className="border-b bg-muted/30 text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  {role.id === "group-ceo" ? (
                    <th className="px-4 py-3 font-medium">Branch</th>
                  ) : null}
                  <th className="px-4 py-3 font-medium">Space</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Starts</th>
                  <th className="px-4 py-3 font-medium">Ends</th>
                  <th className="px-4 py-3 text-right font-medium">Guests</th>
                  <th className="px-4 py-3 text-right font-medium">Quote / charge</th>
                  <th className="px-4 py-3 text-right font-medium">Status</th>
                  {canManageBookings ? (
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {bookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs">
                      {booking.request_reference ??
                        booking.invoice_reference ??
                        booking.id.slice(0, 8)}
                    </td>
                    {role.id === "group-ceo" ? (
                      <td className="px-4 py-3">{booking.branch_name}</td>
                    ) : null}
                    <td className="px-4 py-3 font-medium">
                      {booking.space_name}
                      {booking.facility_space_id ? (
                        <span className="mt-1 block text-xs font-normal text-muted-foreground">
                          {booking.facility_space_capacity === null
                            ? "Capacity not recorded"
                            : `${booking.facility_space_capacity} people`}
                          {" · "}
                          {booking.facility_space_area_sqm === null
                            ? "Size not recorded"
                            : `${booking.facility_space_area_sqm} m²`}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{booking.booking_type}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(booking.starts_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(booking.ends_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{booking.guests ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {booking.quote_amount_zar !== null
                        ? formatZAR(booking.quote_amount_zar)
                        : booking.event_quote_amount_zar !== null
                          ? formatZAR(booking.event_quote_amount_zar)
                          : booking.facility_space_id && booking.status === "confirmed"
                            ? formatZAR(booking.overage_amount_zar)
                            : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge
                        variant={
                          ["declined", "cancelled"].includes(booking.status)
                            ? "secondary"
                            : ["confirmed", "completed"].includes(booking.status)
                              ? "default"
                              : "outline"
                        }
                      >
                        {booking.status.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    {canManageBookings ? (
                      <td className="px-4 py-3 text-right">
                        {booking.union_station_request_id ? (
                          <Button asChild size="sm" variant="outline">
                            <Link
                              to="/union-station-admin"
                              search={{ requestId: booking.union_station_request_id }}
                            >
                              Open event
                            </Link>
                          </Button>
                        ) : booking.facility_space_id &&
                          booking.facility_space_category !== "meeting_room" &&
                          booking.status === "requested" ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openQuote(booking)}
                            >
                              Quote
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void reviewFacilityBooking(booking, "decline")}
                              disabled={savingAction}
                            >
                              Decline
                            </Button>
                          </div>
                        ) : booking.facility_space_id && booking.status === "requested" ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              onClick={() => void reviewFacilityBooking(booking, "approve")}
                              disabled={savingAction}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void reviewFacilityBooking(booking, "decline")}
                              disabled={savingAction}
                            >
                              Decline
                            </Button>
                          </div>
                        ) : booking.request_status === "pending_review" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openQuote(booking)}
                          >
                            <FileText className="mr-1.5 size-4" />
                            Quote
                          </Button>
                        ) : booking.request_status === "quoted" ? (
                          <Button
                            size="sm"
                            onClick={() => setInvoicePreviewBooking(booking)}
                            disabled={savingAction}
                          >
                            <ReceiptText className="mr-1.5 size-4" />
                            Issue invoice
                          </Button>
                        ) : booking.request_status === "invoice_sent" ? (
                          <span className="text-xs text-muted-foreground">Invoice sent</span>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}
      <Dialog open={quoteBooking !== null} onOpenChange={(open) => !open && setQuoteBooking(null)}>
        <DialogContent className={quoteBooking?.request_status === "pending_review" ? "max-h-[92vh] max-w-6xl overflow-y-auto" : ""}>
          <DialogHeader>
            <DialogTitle>
              {quoteBooking?.request_status === "pending_review"
                ? "Prepare space quotation"
                : quoteBooking?.facility_space_id &&
              quoteBooking.facility_space_category !== "meeting_room"
                ? "Quote event-space booking"
                : "Prepare booking quote"}
            </DialogTitle>
            <DialogDescription>
              {quoteBooking?.request_reference} · {quoteBooking?.space_name} ·{" "}
              {quoteBooking ? new Date(quoteBooking.starts_at).toLocaleDateString() : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void saveQuote(event)} className="space-y-4">
            {quoteBooking?.request_status === "pending_review" ? (
              <section className="space-y-5 border bg-background p-4 sm:p-6">
                <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
                  <div className="flex items-center gap-3">
                    <BrandLogo className="size-12 rounded-md bg-primary p-1.5 object-contain" />
                    <div>
                      <div className="font-display text-lg font-semibold">Office &amp; Co</div>
                      <div className="text-xs text-muted-foreground">{quoteBooking.branch_name}</div>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-semibold uppercase tracking-wide text-brand">Quotation</div>
                    <div className="mt-1 text-sm font-semibold">{quoteBooking.request_reference}</div>
                    <div className="text-xs text-muted-foreground">Prepared {new Date().toLocaleDateString("en-ZA")}</div>
                  </div>
                </header>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prepared for</div>
                    <div className="text-sm font-semibold">{quoteBooking.client_company || "Visitor"}</div>
                    <div className="text-sm">{quoteBooking.contact_name || "Contact name not recorded"}</div>
                    <div className="text-sm text-muted-foreground">{quoteBooking.contact_email || "Email not recorded"}</div>
                    <div className="text-sm text-muted-foreground">{quoteBooking.contact_phone || "Phone not recorded"}</div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="space-quote-address">Visitor / billing address</Label>
                    <Textarea
                      id="space-quote-address"
                      rows={3}
                      maxLength={250}
                      required
                      placeholder="Street address, suburb, city, postal code"
                      value={quoteRecipientAddress}
                      onChange={(event) => setQuoteRecipientAddress(event.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-2 border-y py-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div><span className="font-medium">Space:</span> {quoteBooking.space_name}</div>
                  <div><span className="font-medium">Date:</span> {new Date(quoteBooking.starts_at).toLocaleDateString("en-ZA")}</div>
                  <div><span className="font-medium">Time:</span> {new Date(quoteBooking.starts_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}–{new Date(quoteBooking.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}</div>
                  <div><span className="font-medium">People:</span> {quoteBooking.guests ?? "Not recorded"}</div>
                  <div><span className="font-medium">Capacity:</span> {quoteBooking.facility_space_capacity ?? "Not recorded"}</div>
                  <div><span className="font-medium">Area:</span> {quoteBooking.facility_space_area_sqm === null ? "Not recorded" : `${quoteBooking.facility_space_area_sqm} m²`}</div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Items and pricing</h3>
                    <Button type="button" size="sm" variant="outline" onClick={() => setQuoteItems((items) => [...items, newQuoteLine()])}>
                      <Plus className="mr-1 size-4" />Add item
                    </Button>
                  </div>
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full min-w-[1020px] border-collapse text-sm">
                      <thead className="bg-muted/70 text-left text-xs">
                        <tr>
                          <th className="border-b px-2 py-2">Item</th>
                          <th className="border-b px-2 py-2">Description</th>
                          <th className="border-b px-2 py-2 text-right">Qty</th>
                          <th className="border-b px-2 py-2 text-right">Rate / unit (ZAR)</th>
                          <th className="border-b px-2 py-2 text-right">Discount %</th>
                          <th className="border-b px-2 py-2 text-right">Service fee / unit (ZAR)</th>
                          <th className="border-b px-2 py-2 text-right">Amount</th>
                          <th className="w-10 border-b px-2 py-2"><span className="sr-only">Remove item</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {pricedItems.map((item) => (
                          <tr key={item.id}>
                            <td className="border-b p-1.5"><Input aria-label="Item" className="h-8 min-w-28" maxLength={80} required value={item.item} onChange={(event) => updateQuoteItem(item.id, "item", event.target.value)} /></td>
                            <td className="border-b p-1.5"><Input aria-label="Description" className="h-8 min-w-40" maxLength={140} required value={item.description} onChange={(event) => updateQuoteItem(item.id, "description", event.target.value)} /></td>
                            <td className="border-b p-1.5"><Input aria-label="Quantity" className="h-8 w-20 text-right tabular-nums" type="number" min="1" step="1" required value={item.quantity} onChange={(event) => updateQuoteItem(item.id, "quantity", event.target.value)} /></td>
                            <td className="border-b p-1.5"><Input aria-label="Rate in ZAR" className="h-8 w-28 text-right tabular-nums" type="number" min="0" max="10000000" step="1" required value={item.rate} onChange={(event) => updateQuoteItem(item.id, "rate", event.target.value)} /></td>
                            <td className="border-b p-1.5"><Input aria-label="Discount percent" className="h-8 w-24 text-right tabular-nums" type="number" min="0" max="100" step="0.01" required value={item.discount} onChange={(event) => updateQuoteItem(item.id, "discount", event.target.value)} /></td>
                            <td className="border-b p-1.5"><Input aria-label="Service fee per unit in ZAR" className="h-8 w-32 text-right tabular-nums" type="number" min="0" max="10000000" step="1" required value={item.serviceFee} onChange={(event) => updateQuoteItem(item.id, "serviceFee", event.target.value)} /></td>
                            <td className="border-b px-2 py-1.5 text-right font-medium tabular-nums">{formatZAR(item.amount)}</td>
                            <td className="border-b p-1.5 text-center">
                              <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${item.item || "line item"}`} disabled={quoteItems.length === 1} onClick={() => setQuoteItems((items) => items.filter((entry) => entry.id !== item.id))}>
                                <Trash2 className="size-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="ml-auto grid max-w-sm gap-1 border-t pt-3 text-sm">
                    <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatZAR(quoteSubtotal)}</span></div>
                    <div className="flex justify-between text-muted-foreground"><span>Discount</span><span className="tabular-nums">−{formatZAR(quoteDiscount)}</span></div>
                    <div className="flex justify-between"><span>Service fees</span><span className="tabular-nums">{formatZAR(quoteServiceFees)}</span></div>
                    <div className="flex justify-between"><span>VAT ({VAT_RATE * 100}%)</span><span className="tabular-nums">{formatZAR(quoteVat)}</span></div>
                    <div className="flex justify-between border-t pt-2 text-base font-semibold"><span>Quote total (ZAR)</span><span className="tabular-nums">{formatZAR(quoteTotal)}</span></div>
                  </div>
                </div>

                <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <div className="font-semibold uppercase tracking-wide text-foreground">Office &amp; Co · {quoteBooking.branch_name}</div>
                    <p>Pricing and availability are subject to final review and written confirmation.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="space-quote-notes">Quote terms / notes</Label>
                    <Textarea id="space-quote-notes" rows={3} maxLength={1000} value={quoteNotes} onChange={(event) => setQuoteNotes(event.target.value)} placeholder="Validity period, payment terms, or additional details" />
                  </div>
                </div>
              </section>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="booking-quote-amount">Quote amount (ZAR)</Label>
                  <Input
                    id="booking-quote-amount"
                    type="number"
                    min={quoteBooking?.facility_space_id ? "0" : "1"}
                    max="10000000"
                    step="1"
                    required
                    value={quoteAmount}
                    onChange={(event) => setQuoteAmount(event.target.value)}
                  />
                </div>
                {!quoteBooking?.facility_space_id ? (
                  <div className="space-y-2">
                    <Label htmlFor="booking-quote-notes">Quote notes</Label>
                    <Textarea
                      id="booking-quote-notes"
                      maxLength={2000}
                      value={quoteNotes}
                      onChange={(event) => setQuoteNotes(event.target.value)}
                    />
                  </div>
                ) : null}
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setQuoteBooking(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingAction || (quoteBooking?.request_status === "pending_review" && (quoteTotal < 1 || quoteTotal > 10_000_000))}
              >
                {savingAction
                  ? "Saving…"
                  : quoteBooking?.request_status === "pending_review"
                    ? `Save quote · ${formatZAR(quoteTotal)}`
                    : quoteBooking?.facility_space_id
                    ? "Send quote"
                    : "Save quote"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={invoicePreviewBooking !== null}
        onOpenChange={(open) => !open && !savingAction && setInvoicePreviewBooking(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Preview invoice before issuing</DialogTitle>
            <DialogDescription>
              Review the customer, booking, amount, and due date. No invoice or email is created
              until you confirm.
            </DialogDescription>
          </DialogHeader>
          {invoicePreviewBooking && (
            <div className="space-y-4 rounded-md border bg-muted/20 p-4 text-sm">
              <div>
                <p className="font-semibold">
                  {invoicePreviewBooking.client_company || "Visitor"}
                </p>
                <p>{invoicePreviewBooking.contact_name || "Contact name not recorded"}</p>
                <p className="text-muted-foreground">
                  {invoicePreviewBooking.contact_email || "Email not recorded"}
                </p>
              </div>
              <div className="grid gap-2 border-y py-3 sm:grid-cols-2">
                <p><span className="font-medium">Request:</span> {invoicePreviewBooking.request_reference}</p>
                <p><span className="font-medium">Branch:</span> {invoicePreviewBooking.branch_name}</p>
                <p><span className="font-medium">Space:</span> {invoicePreviewBooking.space_name}</p>
                <p>
                  <span className="font-medium">Date:</span>{" "}
                  {new Date(invoicePreviewBooking.starts_at).toLocaleDateString("en-ZA")}
                </p>
                <p>
                  <span className="font-medium">Time:</span>{" "}
                  {new Date(invoicePreviewBooking.starts_at).toLocaleTimeString("en-ZA", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {" – "}
                  {new Date(invoicePreviewBooking.ends_at).toLocaleTimeString("en-ZA", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
                <p><span className="font-medium">People:</span> {invoicePreviewBooking.guests ?? "Not recorded"}</p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Due date · 7 days after issue</span>
                <span>
                  {new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("en-ZA")}
                </span>
              </div>
              <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
                <span>Invoice total</span>
                <span>{formatZAR(invoicePreviewBooking.quote_amount_zar ?? 0)}</span>
              </div>
              {invoicePreviewBooking.quote_amount_zar === null ||
              invoicePreviewBooking.quote_amount_zar < 1 ? (
                <p role="alert" className="text-sm text-destructive">
                  This request has no valid quote amount and cannot be invoiced.
                </p>
              ) : null}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setInvoicePreviewBooking(null)}
              disabled={savingAction}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={() => invoicePreviewBooking && void issueInvoice(invoicePreviewBooking)}
              disabled={
                savingAction ||
                invoicePreviewBooking?.request_status !== "quoted" ||
                (invoicePreviewBooking.quote_amount_zar ?? 0) < 1
              }
            >
              {savingAction ? "Issuing…" : "Confirm and issue invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
