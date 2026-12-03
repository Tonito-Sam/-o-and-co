import { getSupabaseClient } from "@/lib/supabase";

type InvoiceEmailDeliveryResult = {
  failed: number;
  has_deliveries: boolean;
  sent: number;
  already_sent: number;
};

export async function dispatchInvoiceEmail(invoiceId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Workspace email delivery is not configured.");

  const { data, error } = await supabase.functions.invoke("deliver-invoice-emails", {
    body: { invoice_id: invoiceId },
  });
  if (error) throw new Error(error.message);

  const result = data as InvoiceEmailDeliveryResult | null;
  if (!result?.has_deliveries) {
    throw new Error("No billing email address is recorded for this invoice.");
  }
  if (result.failed > 0) throw new Error("The email provider could not deliver the invoice.");
  if (result.sent + result.already_sent < 1) {
    throw new Error("Invoice email delivery is still pending.");
  }
}
