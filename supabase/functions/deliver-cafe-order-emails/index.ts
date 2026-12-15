import { createClient } from "npm:@supabase/supabase-js@2";
import { dispatchCafeOrderEmails } from "../_shared/cafe-order-emails.ts";
import { smtpConfigurationError } from "../_shared/smtp.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Café order email service is not configured." }, 503);
  }
  const smtpError = smtpConfigurationError();
  if (smtpError) return json({ error: smtpError }, 503);

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Sign in to deliver this café order update." }, 401);

  let orderId = "";
  try {
    const body = await request.json();
    orderId = String(body.order_id ?? "");
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
    return json({ error: "A valid café order id is required." }, 400);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

  const { data: hasAccess, error: accessError } = await userClient.rpc(
    "can_deliver_cafe_order_email",
    { _order_id: orderId },
  );
  if (accessError) return json({ error: "Could not verify café order access." }, 500);
  if (!hasAccess) return json({ error: "You cannot access this café order." }, 403);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    return json(await dispatchCafeOrderEmails(admin, orderId));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Café order email delivery failed." }, 500);
  }
});
