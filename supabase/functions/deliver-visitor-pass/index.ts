import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type PassEmailDetails = {
  recipient_email: string;
  visitor_name: string;
  branch_name: string;
  host_name: string;
  visit_date: string;
  starts_at: string;
  ends_at: string;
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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const sender = Deno.env.get("EMAIL_FROM");
  if (!supabaseUrl || !anonKey) return json({ error: "Visitor pass service is not configured." }, 503);
  if (!apiKey || !sender) return json({ error: "Set RESEND_API_KEY and EMAIL_FROM to enable visitor pass emails." }, 503);

  let visitorId: string;
  let passToken: string;
  let verificationCode: string;
  let passUrl: string;
  try {
    const body = await request.json();
    visitorId = String(body.visitor_id ?? "");
    passToken = String(body.pass_token ?? "").toLowerCase();
    verificationCode = String(body.verification_code ?? "");
    passUrl = String(body.pass_url ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(visitorId)) {
      return json({ error: "A valid visitor id is required." }, 400);
    }
    if (!/^[0-9a-f]{64}$/.test(passToken) || !/^[0-9]{6}$/.test(verificationCode)) {
      return json({ error: "A valid visitor pass and six-digit code are required." }, 400);
    }
    const parsedPassUrl = new URL(passUrl);
    if (
      !["https:", "http:"].includes(parsedPassUrl.protocol)
      || parsedPassUrl.pathname !== `/visitor-pass/${passToken}`
      || parsedPassUrl.username
      || parsedPassUrl.password
    ) {
      return json({ error: "A valid visitor pass link is required." }, 400);
    }
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Sign in to deliver this visitor pass." }, 401);
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: "Your session is invalid or expired." }, 401);

  const { data: details, error: detailsError } = await supabase.rpc("get_visitor_pass_email_details", {
    p_visitor_id: visitorId,
    p_pass_token: passToken,
    p_verification_code: verificationCode,
  });
  if (detailsError || !details) {
    return json({ error: detailsError?.message ?? "Could not authorize this visitor pass." }, 403);
  }

  const passDetails = details as PassEmailDetails;
  const date = new Date(`${passDetails.visit_date}T00:00:00`).toLocaleDateString("en-ZA", {
    dateStyle: "long",
    timeZone: "Africa/Johannesburg",
  });
  const start = new Date(passDetails.starts_at).toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Johannesburg",
  });
  const end = new Date(passDetails.ends_at).toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Johannesburg",
  });
  const safeName = escapeHtml(passDetails.visitor_name);
  const safeBranch = escapeHtml(passDetails.branch_name);
  const safeHost = escapeHtml(passDetails.host_name);
  const safePassUrl = escapeHtml(passUrl);
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#202733;line-height:1.55"><h2>Your Office &amp; Co visitor pass</h2><p>Hello ${safeName}, ${safeHost} has pre-registered you to visit ${safeBranch}.</p><p><strong>Date:</strong> ${escapeHtml(date)}<br><strong>Time:</strong> ${escapeHtml(start)}–${escapeHtml(end)}</p><p><strong>Your six-digit verification code:</strong> <span style="font-size:24px;font-weight:700;letter-spacing:4px">${verificationCode}</span></p><p>Show your QR pass to reception and provide this code. Reception will confirm your registration before checking you in.</p><p><a href="${safePassUrl}">Open your QR pass</a></p><p style="color:#667085;font-size:13px">Keep this pass and code private.</p></div>`;
  const text = [
    `Hello ${passDetails.visitor_name},`,
    `${passDetails.host_name} has pre-registered you to visit ${passDetails.branch_name}.`,
    `Date: ${date}`,
    `Time: ${start}–${end}`,
    `Your six-digit verification code: ${verificationCode}`,
    "Show your QR pass to reception and provide this code. Reception will confirm your registration before checking you in.",
    `Open your QR pass: ${passUrl}`,
    "Keep this pass and code private.",
  ].join("\n\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: sender,
      to: [passDetails.recipient_email],
      subject: `Your visitor pass for ${passDetails.branch_name}`,
      html,
      text,
    }),
  });
  if (!response.ok) {
    return json({ error: `Email provider returned ${response.status}: ${(await response.text()).slice(0, 500)}` }, 502);
  }
  return json({ sent: true });
});
