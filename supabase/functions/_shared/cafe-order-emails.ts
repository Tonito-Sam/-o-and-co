import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { sendSmtpEmail } from "./smtp.ts";

type CafeOrderEmailRow = {
  id: string;
  recipient_email: string;
  payload: Record<string, unknown>;
  attempts: number;
};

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

function emailContent(payload: Record<string, unknown>) {
  const orderNumber = String(payload.order_number ?? "Café order");
  const status = String(payload.status ?? "updated").toLowerCase();
  const statusText: Record<string, string> = {
    queued: "Your order has been received and is waiting for the kitchen.",
    accepted: "The kitchen has accepted your order.",
    preparing: "The kitchen is preparing your order.",
    ready: "Your order is ready for collection.",
    collected: "Your order has been collected. Thank you!",
  };
  const message = statusText[status] ?? `Your order status is now ${status}.`;
  const items = Array.isArray(payload.items) ? payload.items : [];
  const itemRows = items.map((item) => {
    const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
    const quantity = Number(row.qty ?? row.quantity ?? 1);
    const name = String(row.name ?? "Café item");
    const price = Number(row.price ?? 0);
    return `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #e8ebef">${escapeHtml(name)}</td><td style="padding:8px 12px;text-align:right;border-bottom:1px solid #e8ebef">${Number.isFinite(quantity) ? quantity : 1}</td><td style="padding:8px 0;text-align:right;border-bottom:1px solid #e8ebef">${escapeHtml(formatZar(price * (Number.isFinite(quantity) ? quantity : 1)))}</td></tr>`;
  }).join("");
  const itemsTable = itemRows
    ? `<table style="width:100%;border-collapse:collapse;margin:20px 0"><thead><tr><th style="padding:8px 12px 8px 0;text-align:left">Item</th><th style="padding:8px 12px;text-align:right">Qty</th><th style="padding:8px 0;text-align:right">Total</th></tr></thead><tbody>${itemRows}</tbody></table>`
    : `<p>${escapeHtml(payload.item ?? "Your café order")}</p>`;
  const amount = formatZar(payload.amount_zar);
  const subject = `Café order #${orderNumber}: ${status}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#202733;line-height:1.55"><h2 style="font-size:22px">Café order #${escapeHtml(orderNumber)}</h2><p>${escapeHtml(message)}</p>${itemsTable}<p style="font-weight:700">Total: ${escapeHtml(amount)}</p><p>Follow your order in <a href="https://app.officeandco.co.za/cafe?view=orders">WorkspaceOS Café</a>.</p><p style="color:#667085;font-size:13px">Office &amp; Co</p></div>`;
  const text = [
    `Café order #${orderNumber}`,
    message,
    ...items.map((item) => {
      const row = item && typeof item === "object" ? item as Record<string, unknown> : {};
      return `${Number(row.qty ?? row.quantity ?? 1)} × ${String(row.name ?? "Café item")}`;
    }),
    `Total: ${amount}`,
    "Follow your order: https://app.officeandco.co.za/cafe?view=orders",
    "Office & Co",
  ].join("\n\n");
  return { subject, html, text };
}

export async function dispatchCafeOrderEmails(
  admin: SupabaseClient,
  orderId: string,
) {
  const staleSendingCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: rows, error: queryError } = await admin
    .from("cafe_order_email_outbox")
    .select("id,recipient_email,payload,attempts")
    .eq("order_id", orderId)
    .or(`status.in.(pending,failed),and(status.eq.sending,updated_at.lt.${staleSendingCutoff})`)
    .order("created_at", { ascending: true });
  if (queryError) throw new Error("Could not load café order email deliveries.");

  let sent = 0;
  let failed = 0;
  for (const row of (rows ?? []) as CafeOrderEmailRow[]) {
    const { data: claimed, error: claimError } = await admin
      .from("cafe_order_email_outbox")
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
    if (claimError) throw new Error("Could not claim a café order email for delivery.");
    if (!claimed) continue;

    try {
      const content = emailContent(row.payload);
      await sendSmtpEmail({
        to: row.recipient_email,
        subject: content.subject,
        html: content.html,
        text: content.text,
        messageId: `cafe-${row.id}@officeandco.co.za`,
      });
      const { error: sentError } = await admin
        .from("cafe_order_email_outbox")
        .update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (sentError) throw new Error("Email was accepted, but its delivery status could not be saved.");
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Café order email delivery failed.";
      const { error: failureStatusError } = await admin
        .from("cafe_order_email_outbox")
        .update({ status: "failed", last_error: message.slice(0, 1000), updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (failureStatusError) {
        throw new Error("Café order email failed, and its retry status could not be recorded.");
      }
      failed += 1;
    }
  }

  const [
    { count: sentCount, error: sentCountError },
    { count: deliveryCount, error: deliveryCountError },
  ] = await Promise.all([
    admin.from("cafe_order_email_outbox").select("id", { count: "exact", head: true }).eq("order_id", orderId).eq("status", "sent"),
    admin.from("cafe_order_email_outbox").select("id", { count: "exact", head: true }).eq("order_id", orderId),
  ]);
  if (sentCountError || deliveryCountError) throw new Error("Could not verify café order email delivery status.");
  return { sent, failed, has_deliveries: (deliveryCount ?? 0) > 0, already_sent: sentCount ?? 0 };
}
