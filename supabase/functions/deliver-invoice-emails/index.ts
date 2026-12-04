import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type InvoiceEmailRow = {
  id: string;
  invoice_id: string;
  recipient_email: string;
  payload: Record<string, unknown>;
  attempts: number;
};

type InvoicePayload = {
  reference?: string;
  amount_zar?: number;
  issued_at?: string;
  due_at?: string;
  customer_name?: string;
  metadata?: Record<string, unknown>;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function formatZar(value: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "R0";
  return new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function invoiceEmailContent(payload: InvoicePayload) {
  const reference = String(payload.reference ?? "Invoice");
  const customer = String(payload.customer_name ?? "Office & Co customer");
  const amount = formatZar(payload.amount_zar);
  const dueDate = String(payload.due_at ?? "See your billing account");
  const issuedDate = String(payload.issued_at ?? "");
  const metadata = payload.metadata ?? {};
  const items = Array.isArray(metadata.items) ? metadata.items : [];
  const purchaserName = metadata.kind === "cafe" ? String(metadata.purchaser_name ?? "") : "";
  const purchaserEmail = metadata.kind === "cafe" ? String(metadata.purchaser_email ?? "") : "";
  const purchaserRow = purchaserName
    ? `<tr><td style="padding:6px 16px 6px 0;color:#667085">Charged by</td><td style="padding:6px 0">${escapeHtml(purchaserName)}${purchaserEmail ? ` · ${escapeHtml(purchaserEmail)}` : ""}</td></tr>`
    : "";
  const itemRows = items.map((item) => {
    const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const quantity = Number(row.qty ?? row.quantity ?? 1);
    const unitPrice = Number(row.price ?? row.price_zar ?? 0);
    const name = String(row.name ?? row.description ?? "Item");
    return `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #e8ebef">${escapeHtml(name)}</td><td style="padding:8px 12px;text-align:right;border-bottom:1px solid #e8ebef">${Number.isFinite(quantity) ? quantity : 1}</td><td style="padding:8px 0;text-align:right;border-bottom:1px solid #e8ebef">${escapeHtml(formatZar(unitPrice * (Number.isFinite(quantity) ? quantity : 1)))}</td></tr>`;
  }).join("");
  const itemsTable = itemRows
    ? `<table style="width:100%;border-collapse:collapse;margin:20px 0"><thead><tr><th style="padding:8px 12px 8px 0;text-align:left">Description</th><th style="padding:8px 12px;text-align:right">Qty</th><th style="padding:8px 0;text-align:right">Total</th></tr></thead><tbody>${itemRows}</tbody></table>`
    : "";
  const subject = `Office & Co invoice ${reference}`;
  const heading = `Invoice ${reference}`;
  const intro = `An invoice has been issued to ${customer}.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#202733;line-height:1.55"><h2 style="font-size:22px">${escapeHtml(heading)}</h2><p>${escapeHtml(intro)}</p><table style="border-collapse:collapse;margin:20px 0"><tr><td style="padding:6px 16px 6px 0;color:#667085">Amount due</td><td style="padding:6px 0;font-weight:700">${escapeHtml(amount)}</td></tr><tr><td style="padding:6px 16px 6px 0;color:#667085">Due date</td><td style="padding:6px 0;font-weight:600">${escapeHtml(dueDate)}</td></tr>${issuedDate ? `<tr><td style="padding:6px 16px 6px 0;color:#667085">Issued</td><td style="padding:6px 0">${escapeHtml(issuedDate)}</td></tr>` : ""}${purchaserRow}</table>${itemsTable}<p>View your invoice and account details in <a href="https://app.officeandco.co.za/billing">WorkspaceOS Billing</a>.</p><p style="color:#667085;font-size:13px">Office &amp; Co</p></div>`;
  const text = [
    heading,
    intro,
    `Amount due: ${amount}`,
    `Due date: ${dueDate}`,
    issuedDate ? `Issued: ${issuedDate}` : "",
    purchaserName ? `Charged by: ${purchaserName}${purchaserEmail ? ` · ${purchaserEmail}` : ""}` : "",
    ...items.flatMap((item) => {
      const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
      return [`${String(row.name ?? row.description ?? "Item")} × ${Number(row.qty ?? row.quantity ?? 1)}: ${formatZar(Number(row.price ?? row.price_zar ?? 0) * Number(row.qty ?? row.quantity ?? 1))}`];
    }),
    "View your invoice: https://app.officeandco.co.za/billing",
    "Office & Co",
  ].filter(Boolean).join("\n\n");
  return { subject, html, text };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const sender = Deno.env.get("EMAIL_FROM");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Invoice email service is not configured." }, 503);
  }
  if (!apiKey || !sender) {
    return json({ error: "Set RESEND_API_KEY and EMAIL_FROM to enable invoice emails." }, 503);
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Sign in to deliver this invoice." }, 401);

  let invoiceId = "";
  try {
    const body = await request.json();
    invoiceId = String(body.invoice_id ?? "");
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invoiceId)) {
    return json({ error: "A valid invoice id is required." }, 400);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Your session is invalid. Sign in again." }, 401);
  const { data: hasAccess, error: accessError } = await userClient.rpc(
    "can_deliver_invoice_email",
    { _invoice_id: invoiceId },
  );
  if (accessError) return json({ error: "Could not verify invoice access." }, 500);
  if (!hasAccess) return json({ error: "You cannot access this invoice." }, 403);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const staleSendingCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: rows, error: queryError } = await admin
    .from("invoice_email_outbox")
    .select("id,invoice_id,recipient_email,payload,attempts")
    .eq("invoice_id", invoiceId)
    .or(`status.in.(pending,failed),and(status.eq.sending,updated_at.lt.${staleSendingCutoff})`)
    .order("created_at", { ascending: true });
  if (queryError) return json({ error: "Could not load invoice email deliveries." }, 500);

  let sent = 0;
  let failed = 0;
  for (const row of (rows ?? []) as InvoiceEmailRow[]) {
    const { data: claimed, error: claimError } = await admin
      .from("invoice_email_outbox")
      .update({
        status: "sending",
        attempts: row.attempts + 1,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .or(`status.in.(pending,failed),and(status.eq.sending,updated_at.lt.${staleSendingCutoff})`)
      .select("id")
      .maybeSingle();
    if (claimError) {
      failed += 1;
      continue;
    }
    if (!claimed) continue;

    try {
      const content = invoiceEmailContent(row.payload);
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": row.id,
        },
        body: JSON.stringify({
          from: sender,
          to: [row.recipient_email],
          subject: content.subject,
          html: content.html,
          text: content.text,
        }),
      });
      if (!response.ok) {
        throw new Error(`Email provider returned ${response.status}: ${(await response.text()).slice(0, 500)}`);
      }
      const { error: sentError } = await admin
        .from("invoice_email_outbox")
        .update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (sentError) throw new Error("Email was accepted, but its delivery status could not be saved.");
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invoice email delivery failed.";
      const { error: failureStatusError } = await admin
        .from("invoice_email_outbox")
        .update({ status: "failed", last_error: message.slice(0, 1000), updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (failureStatusError) {
        return json({ error: "Invoice email failed, and its retry status could not be recorded." }, 500);
      }
      failed += 1;
    }
  }

  const [
    { count: sentCount, error: sentCountError },
    { count: deliveryCount, error: deliveryCountError },
  ] = await Promise.all([
    admin.from("invoice_email_outbox").select("id", { count: "exact", head: true }).eq("invoice_id", invoiceId).eq("status", "sent"),
    admin.from("invoice_email_outbox").select("id", { count: "exact", head: true }).eq("invoice_id", invoiceId),
  ]);
  if (sentCountError || deliveryCountError) {
    return json({ error: "Could not verify invoice email delivery status." }, 500);
  }
  return json({ sent, failed, has_deliveries: (deliveryCount ?? 0) > 0, already_sent: sentCount ?? 0 });
});
