import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, ClipboardList, LoaderCircle, PackageCheck, ShieldAlert, Truck, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatZAR } from "@/lib/mock";
import { useRole } from "@/lib/role-context";
import { getSupabaseClient } from "@/lib/supabase";

const PROCUREMENT_VIEWS = [
  "dashboard",
  "suppliers",
  "requests",
  "quotes",
  "orders",
  "receiving",
  "reports",
] as const;
type ProcurementView = (typeof PROCUREMENT_VIEWS)[number];
type Branch = { id: string; name: string };
type Supplier = {
  id: string;
  name: string;
  category: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  status: string;
};
type PurchaseRequest = {
  id: string;
  reference: string;
  branch_id: string;
  title: string;
  description: string | null;
  quantity: number | string;
  quantity_unit: string;
  estimated_amount_zar: number | string;
  needed_by: string | null;
  status: string;
  created_at: string;
};
type SupplierQuote = {
  id: string;
  request_id: string;
  supplier_id: string;
  quote_reference: string | null;
  amount_zar: number | string;
  valid_until: string | null;
  notes: string | null;
  created_at: string;
};
type PurchaseOrder = {
  id: string;
  reference: string;
  request_id: string;
  quote_id: string | null;
  supplier_id: string;
  quantity: number | string;
  amount_zar: number | string;
  expected_at: string | null;
  status: string;
  created_at: string;
};
type Receipt = {
  id: string;
  order_id: string;
  quantity_received: number | string;
  notes: string | null;
  received_at: string;
};
type InventoryItem = {
  id: string;
  branch_id: string;
  request_id: string;
  item_name: string;
  quantity_on_hand: number | string;
  quantity_unit: string;
  updated_at: string;
};

const viewTitles: Record<ProcurementView, string> = {
  dashboard: "Procurement dashboard",
  suppliers: "Suppliers",
  requests: "Purchase requests",
  quotes: "Supplier quotes",
  orders: "Purchase orders",
  receiving: "Receiving & inventory",
  reports: "Spend reports",
};

const viewDescriptions: Record<ProcurementView, string> = {
  dashboard: "Group-wide supplier, purchasing, delivery, and spend activity.",
  suppliers: "Maintain the central supplier directory for Office & Co.",
  requests: "Record purchasing needs across all branches.",
  quotes: "Track supplier quotes against purchase requests.",
  orders: "Prepare purchase orders and track their status.",
  receiving: "Record delivered quantities against purchase orders.",
  reports: "Review procurement request estimates, order values, and delivery totals.",
};

const numeric = (value: number | string | null | undefined) => Number(value ?? 0);

export const Route = createFileRoute("/procurement")({
  head: () => ({ meta: [{ title: "Procurement — WorkspaceOS" }] }),
  validateSearch: (search: Record<string, unknown>): { view: ProcurementView } => ({
    view: PROCUREMENT_VIEWS.includes(search.view as ProcurementView)
      ? (search.view as ProcurementView)
      : "dashboard",
  }),
  component: Procurement,
});

function Procurement() {
  const { view } = Route.useSearch();
  const { role, isLoading: roleLoading } = useRole();
  const hasAccess =
    role.id === "procurement" ||
    role.assignedRoleIds?.includes("procurement") ||
    ["superadmin", "group-admin", "group-ceo", "finance"].includes(role.id);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [quotes, setQuotes] = useState<SupplierQuote[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [supplierName, setSupplierName] = useState("");
  const [supplierCategory, setSupplierCategory] = useState("");
  const [supplierContact, setSupplierContact] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierNotes, setSupplierNotes] = useState("");

  const [requestBranch, setRequestBranch] = useState("");
  const [requestTitle, setRequestTitle] = useState("");
  const [requestDescription, setRequestDescription] = useState("");
  const [requestQuantity, setRequestQuantity] = useState("1");
  const [requestUnit, setRequestUnit] = useState("unit");
  const [requestEstimate, setRequestEstimate] = useState("");
  const [requestNeededBy, setRequestNeededBy] = useState("");

  const [quoteRequestId, setQuoteRequestId] = useState("");
  const [quoteSupplierId, setQuoteSupplierId] = useState("");
  const [quoteReference, setQuoteReference] = useState("");
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteValidUntil, setQuoteValidUntil] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");

  const [orderQuoteId, setOrderQuoteId] = useState("");
  const [orderExpectedAt, setOrderExpectedAt] = useState("");
  const [receiptOrderId, setReceiptOrderId] = useState("");
  const [receiptQuantity, setReceiptQuantity] = useState("");
  const [receiptNotes, setReceiptNotes] = useState("");

  useEffect(() => {
    if (roleLoading || !hasAccess) return;
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Procurement is not configured for this workspace.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    void Promise.all([
      supabase.from("branches").select("id,name").eq("status", "live").order("name"),
      supabase.from("procurement_suppliers").select("*").order("name"),
      supabase.from("procurement_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("procurement_quotes").select("*").order("created_at", { ascending: false }),
      supabase.from("procurement_purchase_orders").select("*").order("created_at", { ascending: false }),
      supabase.from("procurement_receipts").select("*").order("received_at", { ascending: false }),
      supabase.from("procurement_inventory").select("*").order("item_name"),
    ]).then(([branchResult, supplierResult, requestResult, quoteResult, orderResult, receiptResult, inventoryResult]) => {
      if (!active) return;
      const failed = [
        branchResult.error,
        supplierResult.error,
        requestResult.error,
        quoteResult.error,
        orderResult.error,
        receiptResult.error,
        inventoryResult.error,
      ].find(Boolean);
      if (failed) throw failed;
      const nextBranches = (branchResult.data ?? []) as Branch[];
      setBranches(nextBranches);
      setRequestBranch((current) =>
        nextBranches.some((branch) => branch.id === current) ? current : (nextBranches[0]?.id ?? ""),
      );
      setSuppliers((supplierResult.data ?? []) as Supplier[]);
      setRequests((requestResult.data ?? []) as PurchaseRequest[]);
      setQuotes((quoteResult.data ?? []) as SupplierQuote[]);
      setOrders((orderResult.data ?? []) as PurchaseOrder[]);
      setReceipts((receiptResult.data ?? []) as Receipt[]);
      setInventory((inventoryResult.data ?? []) as InventoryItem[]);
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Could not load procurement data.");
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [hasAccess, refreshKey, roleLoading]);

  const supplierById = useMemo(() => new Map(suppliers.map((supplier) => [supplier.id, supplier])), [suppliers]);
  const branchById = useMemo(() => new Map(branches.map((branch) => [branch.id, branch.name])), [branches]);
  const requestById = useMemo(() => new Map(requests.map((request) => [request.id, request])), [requests]);
  const quoteById = useMemo(() => new Map(quotes.map((quote) => [quote.id, quote])), [quotes]);
  const receivedByOrder = useMemo(() => {
    const totals = new Map<string, number>();
    for (const receipt of receipts) {
      totals.set(receipt.order_id, (totals.get(receipt.order_id) ?? 0) + numeric(receipt.quantity_received));
    }
    return totals;
  }, [receipts]);

  const saveSupplier = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Procurement is not configured for this workspace.");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase.from("procurement_suppliers").insert({
      name: supplierName.trim(),
      category: supplierCategory.trim() || null,
      contact_name: supplierContact.trim() || null,
      email: supplierEmail.trim() || null,
      phone: supplierPhone.trim() || null,
      notes: supplierNotes.trim() || null,
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    setSupplierName("");
    setSupplierCategory("");
    setSupplierContact("");
    setSupplierEmail("");
    setSupplierPhone("");
    setSupplierNotes("");
    toast.success("Supplier saved.");
    setRefreshKey((key) => key + 1);
  };

  const saveRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Procurement is not configured for this workspace.");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase.from("procurement_requests").insert({
      branch_id: requestBranch,
      title: requestTitle.trim(),
      description: requestDescription.trim() || null,
      quantity: Number(requestQuantity),
      quantity_unit: requestUnit.trim() || "unit",
      estimated_amount_zar: Number(requestEstimate),
      needed_by: requestNeededBy || null,
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    setRequestTitle("");
    setRequestDescription("");
    setRequestQuantity("1");
    setRequestUnit("unit");
    setRequestEstimate("");
    setRequestNeededBy("");
    toast.success("Purchase request submitted.");
    setRefreshKey((key) => key + 1);
  };

  const saveQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Procurement is not configured for this workspace.");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase.from("procurement_quotes").insert({
      request_id: quoteRequestId,
      supplier_id: quoteSupplierId,
      quote_reference: quoteReference.trim() || null,
      amount_zar: Number(quoteAmount),
      valid_until: quoteValidUntil || null,
      notes: quoteNotes.trim() || null,
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    setQuoteReference("");
    setQuoteAmount("");
    setQuoteValidUntil("");
    setQuoteNotes("");
    toast.success("Supplier quote saved.");
    setRefreshKey((key) => key + 1);
  };

  const saveOrder = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    const quote = quoteById.get(orderQuoteId);
    const request = quote ? requestById.get(quote.request_id) : null;
    if (!supabase || !quote || !request) {
      if (!supabase) {
        toast.error("Procurement is not configured for this workspace.");
        return;
      }
      toast.error("Choose a valid supplier quote before preparing an order.");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase.from("procurement_purchase_orders").insert({
      request_id: request.id,
      quote_id: quote.id,
      supplier_id: quote.supplier_id,
      quantity: numeric(request.quantity),
      amount_zar: numeric(quote.amount_zar),
      expected_at: orderExpectedAt || null,
      status: "pending_approval",
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    setOrderQuoteId("");
    setOrderExpectedAt("");
    toast.success("Purchase order prepared and marked pending approval.");
    setRefreshKey((key) => key + 1);
  };

  const saveReceipt = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) {
      toast.error("Procurement is not configured for this workspace.");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase.rpc("record_procurement_receipt", {
      p_order_id: receiptOrderId,
      p_quantity: Number(receiptQuantity),
      p_notes: receiptNotes.trim() || null,
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    setReceiptQuantity("");
    setReceiptNotes("");
    toast.success("Delivery receipt recorded.");
    setRefreshKey((key) => key + 1);
  };

  if (roleLoading) return null;
  if (!hasAccess) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Group operations" title="Procurement" description="This workspace is not available to your role." />
        <p role="alert" className="rounded-md border p-4 text-sm text-muted-foreground">
          Procurement access is restricted to assigned procurement staff and authorized group administrators.
        </p>
      </div>
    );
  }

  const pendingOrderValue = orders
    .filter((order) => order.status === "pending_approval")
    .reduce((total, order) => total + numeric(order.amount_zar), 0);
  const submittedRequestValue = requests
    .filter((request) => request.status !== "cancelled")
    .reduce((total, request) => total + numeric(request.estimated_amount_zar), 0);
  const totalReceived = receipts.reduce((total, receipt) => total + numeric(receipt.quantity_received), 0);

  return (
    <div className="mx-auto max-w-350 space-y-6">
      <PageHeader
        eyebrow="Group operations · all branches"
        title={viewTitles[view]}
        description={viewDescriptions[view]}
      />

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          Could not load procurement data: {error}
        </p>
      )}

      {view === "dashboard" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard icon={Truck} label="Active suppliers" value={String(suppliers.filter((supplier) => supplier.status === "active").length)} />
            <MetricCard icon={ClipboardList} label="Open purchase requests" value={String(requests.filter((request) => !["received", "cancelled"].includes(request.status)).length)} />
            <MetricCard icon={ShieldAlert} label="Pending approval" value={formatZAR(pendingOrderValue)} />
            <MetricCard icon={PackageCheck} label="Units received" value={String(totalReceived)} />
          </div>
          <Card className="flex items-start gap-3 p-4">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <div>
              <p className="font-medium">Approval authority not configured</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Purchase orders can be prepared and tracked, but issuing or approving them is disabled until the approval policy is confirmed.
              </p>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <h2 className="font-display font-semibold">Recent purchase requests</h2>
              <p className="mt-1 text-sm text-muted-foreground">Latest branch requirements and estimated values.</p>
            </div>
            <RequestList requests={requests.slice(0, 6)} branchById={branchById} />
          </Card>
        </>
      )}

      {view === "suppliers" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <Card className="p-5">
            <SectionHeading title="Add supplier" description="Create a supplier record for quote and order tracking." />
            <form onSubmit={(event) => void saveSupplier(event)} className="mt-4 space-y-3">
              <Field label="Supplier name"><Input required minLength={2} maxLength={180} value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></Field>
              <Field label="Category"><Input maxLength={100} value={supplierCategory} onChange={(event) => setSupplierCategory(event.target.value)} placeholder="e.g. Office supplies" /></Field>
              <Field label="Contact person"><Input maxLength={160} value={supplierContact} onChange={(event) => setSupplierContact(event.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email"><Input type="email" maxLength={254} value={supplierEmail} onChange={(event) => setSupplierEmail(event.target.value)} /></Field>
                <Field label="Phone"><Input type="tel" maxLength={50} value={supplierPhone} onChange={(event) => setSupplierPhone(event.target.value)} /></Field>
              </div>
              <Field label="Notes"><Textarea rows={2} maxLength={1000} value={supplierNotes} onChange={(event) => setSupplierNotes(event.target.value)} /></Field>
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save supplier"}</Button>
            </form>
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Supplier directory" description={`${suppliers.length} suppliers`} />
            <div className="divide-y">
              {loading ? <LoadingRows /> : suppliers.length ? suppliers.map((supplier) => (
                <div key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{supplier.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {[supplier.category, supplier.contact_name, supplier.email, supplier.phone].filter(Boolean).join(" · ") || "No contact details"}
                    </p>
                  </div>
                  <Badge variant={supplier.status === "active" ? "default" : "outline"}>{supplier.status}</Badge>
                </div>
              )) : <EmptyState>No suppliers added yet.</EmptyState>}
            </div>
          </Card>
        </div>
      )}

      {view === "requests" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <Card className="p-5">
            <SectionHeading title="Submit purchase request" description="Capture the branch, quantity, need date, and estimated cost." />
            <form onSubmit={(event) => void saveRequest(event)} className="mt-4 space-y-3">
              <Field label="Branch">
                <select required value={requestBranch} onChange={(event) => setRequestBranch(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">Select a branch</option>
                  {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </Field>
              <Field label="Request title"><Input required minLength={2} maxLength={180} value={requestTitle} onChange={(event) => setRequestTitle(event.target.value)} /></Field>
              <Field label="Description"><Textarea rows={3} maxLength={2000} value={requestDescription} onChange={(event) => setRequestDescription(event.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Quantity"><Input required type="number" min="0.01" step="0.01" value={requestQuantity} onChange={(event) => setRequestQuantity(event.target.value)} /></Field>
                <Field label="Unit"><Input required maxLength={40} value={requestUnit} onChange={(event) => setRequestUnit(event.target.value)} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Estimated total (ZAR)"><Input required type="number" min="0" step="0.01" value={requestEstimate} onChange={(event) => setRequestEstimate(event.target.value)} /></Field>
                <Field label="Needed by"><Input type="date" value={requestNeededBy} onChange={(event) => setRequestNeededBy(event.target.value)} /></Field>
              </div>
              <Button type="submit" disabled={saving || !branches.length}>{saving ? "Submitting…" : "Submit request"}</Button>
            </form>
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Purchase requests" description={`${requests.length} requests across branches`} />
            {loading ? <LoadingRows /> : <RequestList requests={requests} branchById={branchById} />}
          </Card>
        </div>
      )}

      {view === "quotes" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <Card className="p-5">
            <SectionHeading title="Record supplier quote" description="Link a received supplier quote to a purchase request." />
            <form onSubmit={(event) => void saveQuote(event)} className="mt-4 space-y-3">
              <Field label="Purchase request">
                <select required value={quoteRequestId} onChange={(event) => setQuoteRequestId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">Select a request</option>
                  {requests.filter((request) => request.status !== "cancelled").map((request) => <option key={request.id} value={request.id}>{request.reference} · {request.title}</option>)}
                </select>
              </Field>
              <Field label="Supplier">
                <select required value={quoteSupplierId} onChange={(event) => setQuoteSupplierId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">Select a supplier</option>
                  {suppliers.filter((supplier) => supplier.status === "active").map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </select>
              </Field>
              <Field label="Quote reference"><Input maxLength={100} value={quoteReference} onChange={(event) => setQuoteReference(event.target.value)} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Total amount (ZAR)"><Input required type="number" min="0.01" step="0.01" value={quoteAmount} onChange={(event) => setQuoteAmount(event.target.value)} /></Field>
                <Field label="Valid until"><Input type="date" value={quoteValidUntil} onChange={(event) => setQuoteValidUntil(event.target.value)} /></Field>
              </div>
              <Field label="Notes"><Textarea rows={2} maxLength={1000} value={quoteNotes} onChange={(event) => setQuoteNotes(event.target.value)} /></Field>
              <Button type="submit" disabled={saving || !requests.length || !suppliers.length}>{saving ? "Saving…" : "Save quote"}</Button>
            </form>
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Supplier quotes" description={`${quotes.length} recorded quotes`} />
            {loading ? <LoadingRows /> : quotes.length ? (
              <div className="divide-y">
                {quotes.map((quote) => (
                  <div key={quote.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">{supplierById.get(quote.supplier_id)?.name ?? "Supplier"} · {requestById.get(quote.request_id)?.reference ?? "Request"}</p>
                      <p className="text-sm text-muted-foreground">{quote.quote_reference || "No quote reference"}{quote.valid_until ? ` · Valid until ${quote.valid_until}` : ""}{quote.notes ? ` · ${quote.notes}` : ""}</p>
                    </div>
                    <strong>{formatZAR(numeric(quote.amount_zar))}</strong>
                  </div>
                ))}
              </div>
            ) : <EmptyState>No quotes recorded yet.</EmptyState>}
          </Card>
        </div>
      )}

      {view === "orders" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <Card className="p-5">
            <SectionHeading title="Prepare purchase order" description="Create an order from a supplier quote for review." />
            <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
              New orders remain pending approval. Issuing orders is disabled until approval authority is confirmed.
            </div>
            <form onSubmit={(event) => void saveOrder(event)} className="mt-4 space-y-3">
              <Field label="Supplier quote">
                <select required value={orderQuoteId} onChange={(event) => setOrderQuoteId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">Select a quote</option>
                  {quotes.map((quote) => <option key={quote.id} value={quote.id}>{supplierById.get(quote.supplier_id)?.name ?? "Supplier"} · {requestById.get(quote.request_id)?.reference ?? "Request"} · {formatZAR(numeric(quote.amount_zar))}</option>)}
                </select>
              </Field>
              <Field label="Expected delivery"><Input type="date" value={orderExpectedAt} onChange={(event) => setOrderExpectedAt(event.target.value)} /></Field>
              <Button type="submit" disabled={saving || !quotes.length}>{saving ? "Preparing…" : "Prepare pending order"}</Button>
            </form>
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Purchase orders" description={`${orders.length} orders`} />
            {loading ? <LoadingRows /> : orders.length ? (
              <div className="divide-y">
                {orders.map((order) => (
                  <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">{order.reference} · {supplierById.get(order.supplier_id)?.name ?? "Supplier"}</p>
                      <p className="text-sm text-muted-foreground">
                        {requestById.get(order.request_id)?.reference ?? "Request"} · {numeric(order.quantity)} {requestById.get(order.request_id)?.quantity_unit ?? "units"}
                        {order.expected_at ? ` · Expected ${order.expected_at}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <strong>{formatZAR(numeric(order.amount_zar))}</strong>
                      <div><Badge variant={order.status === "received" ? "default" : "outline"}>{order.status.replaceAll("_", " ")}</Badge></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : <EmptyState>No purchase orders prepared yet.</EmptyState>}
          </Card>
        </div>
      )}

      {view === "receiving" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
          <Card className="p-5">
            <SectionHeading title="Record delivery" description="Log a delivered quantity against an open order." />
            <form onSubmit={(event) => void saveReceipt(event)} className="mt-4 space-y-3">
              <Field label="Purchase order">
                <select required value={receiptOrderId} onChange={(event) => setReceiptOrderId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">Select an order</option>
                  {orders.filter((order) => !["cancelled", "received"].includes(order.status) && (receivedByOrder.get(order.id) ?? 0) < numeric(order.quantity)).map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.reference} · {supplierById.get(order.supplier_id)?.name ?? "Supplier"} · remaining {numeric(order.quantity) - (receivedByOrder.get(order.id) ?? 0)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity received"><Input required type="number" min="0.01" step="0.01" value={receiptQuantity} onChange={(event) => setReceiptQuantity(event.target.value)} /></Field>
              <Field label="Delivery notes"><Textarea rows={2} maxLength={1000} value={receiptNotes} onChange={(event) => setReceiptNotes(event.target.value)} /></Field>
              <Button type="submit" disabled={saving || !receiptOrderId}>{saving ? "Recording…" : "Record delivery"}</Button>
            </form>
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Receiving history" description={`${receipts.length} delivery records`} />
            {loading ? <LoadingRows /> : receipts.length ? (
              <div className="divide-y">
                {receipts.map((receipt) => (
                  <div key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-medium">{orders.find((order) => order.id === receipt.order_id)?.reference ?? "Purchase order"}</p>
                      <p className="text-sm text-muted-foreground">{new Date(receipt.received_at).toLocaleString("en-ZA")}{receipt.notes ? ` · ${receipt.notes}` : ""}</p>
                    </div>
                    <Badge variant="outline">{numeric(receipt.quantity_received)} units</Badge>
                  </div>
                ))}
              </div>
            ) : <EmptyState>No deliveries recorded yet.</EmptyState>}
          </Card>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Current inventory" description={`${inventory.length} tracked items`} />
            {loading ? <LoadingRows /> : inventory.length ? (
              <div className="divide-y">
                {inventory.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.item_name}</p>
                      <p className="text-sm text-muted-foreground">{branchById.get(item.branch_id) ?? "Branch"}</p>
                    </div>
                    <Badge variant="outline">{numeric(item.quantity_on_hand)} {item.quantity_unit}</Badge>
                  </div>
                ))}
              </div>
            ) : <EmptyState>No inventory recorded yet. Inventory updates when deliveries are received.</EmptyState>}
          </Card>
        </div>
      )}

      {view === "reports" && (
        <>
          <Card className="p-4 text-sm text-muted-foreground">
            These values summarize request estimates and purchase orders. They are procurement tracking totals, not reconciled accounting spend.
          </Card>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard icon={ClipboardList} label="Estimated request value" value={formatZAR(submittedRequestValue)} />
            <MetricCard icon={BarChart3} label="Pending order value" value={formatZAR(pendingOrderValue)} />
            <MetricCard icon={PackageCheck} label="Order value recorded" value={formatZAR(orders.filter((order) => order.status !== "cancelled").reduce((total, order) => total + numeric(order.amount_zar), 0))} />
            <MetricCard icon={Truck} label="Quantity received" value={String(totalReceived)} />
          </div>
          <Card className="overflow-hidden">
            <SectionHeading className="border-b p-5" title="Spend by branch" description="Estimated submitted request totals." />
            {loading ? <LoadingRows /> : branches.map((branch) => {
              const branchRequests = requests.filter((request) => request.branch_id === branch.id && request.status !== "cancelled");
              const amount = branchRequests.reduce((total, request) => total + numeric(request.estimated_amount_zar), 0);
              return (
                <div key={branch.id} className="flex items-center justify-between border-b p-4 last:border-0">
                  <div>
                    <p className="font-medium">{branch.name}</p>
                    <p className="text-sm text-muted-foreground">{branchRequests.length} requests</p>
                  </div>
                  <strong>{formatZAR(amount)}</strong>
                </div>
              );
            })}
          </Card>
        </>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium leading-none">{label}</span>
      {children}
    </label>
  );
}

function SectionHeading({ title, description, className = "" }: { title: string; description: string; className?: string }) {
  return (
    <div className={className}>
      <h2 className="font-display font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="grid size-10 place-items-center rounded-lg bg-brand/10 text-brand"><Icon className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="truncate text-xl font-semibold">{value}</p>
      </div>
    </Card>
  );
}

function RequestList({ requests, branchById }: { requests: PurchaseRequest[]; branchById: Map<string, string> }) {
  return requests.length ? (
    <div className="divide-y">
      {requests.map((request) => (
        <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-medium">{request.reference} · {request.title}</p>
            <p className="text-sm text-muted-foreground">
              {branchById.get(request.branch_id) ?? "Branch"} · {numeric(request.quantity)} {request.quantity_unit}
              {request.needed_by ? ` · Needed by ${request.needed_by}` : ""}
            </p>
          </div>
          <div className="text-right">
            <strong>{formatZAR(numeric(request.estimated_amount_zar))}</strong>
            <div><Badge variant={request.status === "received" ? "default" : "outline"}>{request.status.replaceAll("_", " ")}</Badge></div>
          </div>
        </div>
      ))}
    </div>
  ) : <EmptyState>No purchase requests recorded yet.</EmptyState>;
}

function LoadingRows() {
  return (
    <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" /> Loading procurement records…
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="p-5 text-sm text-muted-foreground">{children}</p>;
}
