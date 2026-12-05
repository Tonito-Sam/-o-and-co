import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { getSupabaseClient } from "@/lib/supabase";

export const Route = createFileRoute("/visitor-pass/$token")({
  head: () => ({ meta: [{ title: "Visitor pass — Office & Co" }] }),
  component: VisitorPass,
});

type PassDetails = {
  visitor_name: string;
  visitor_company: string | null;
  visit_date: string;
  starts_at: string;
  ends_at: string;
  host_name: string;
  branch_name: string;
};

function VisitorPass() {
  const { token } = Route.useParams();
  const [details, setDetails] = useState<PassDetails | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseClient();
    if (!supabase || !/^[0-9a-f]{64}$/i.test(token)) {
      setError("This visitor pass link is invalid or has expired.");
      return () => {
        active = false;
      };
    }

    void (async () => {
      try {
        const { data, error: passError } = await supabase.rpc("get_public_visitor_pass", {
          p_pass_token: token,
        });
        if (!active) return;
        if (passError) throw passError;
        if (!data) throw new Error("This visitor pass link is invalid or has expired.");
        const passDetails = data as PassDetails;
        const code = await QRCode.toDataURL(`${window.location.origin}/visitor-pass/${token}`, {
          width: 280,
          margin: 2,
          errorCorrectionLevel: "M",
        });
        if (!active) return;
        setDetails(passDetails);
        setQrDataUrl(code);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load this visitor pass.");
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
      <header>
        <p className="text-sm font-medium text-brand">Office &amp; Co · Visitor Management</p>
        <h1 className="mt-2 font-display text-2xl font-semibold">Your visitor pass</h1>
      </header>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : details && qrDataUrl ? (
        <Card className="space-y-4 p-6">
          <div className="text-center">
            <img src={qrDataUrl} alt="Visitor pass QR code" className="mx-auto size-64" />
          </div>
          <div className="space-y-1 text-sm">
            <p><strong>Visitor:</strong> {details.visitor_name}</p>
            {details.visitor_company ? <p><strong>Company:</strong> {details.visitor_company}</p> : null}
            <p><strong>Host:</strong> {details.host_name}</p>
            <p><strong>Location:</strong> {details.branch_name}</p>
            <p><strong>Date:</strong> {new Date(`${details.visit_date}T00:00:00`).toLocaleDateString("en-ZA", { dateStyle: "long" })}</p>
            <p>
              <strong>Time:</strong>{" "}
              {new Date(details.starts_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
              {"–"}
              {new Date(details.ends_at).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <p className="rounded-md bg-muted p-3 text-sm">
            Show this QR code to reception and provide the separate six-digit code sent to you by email.
          </p>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">Loading your visitor pass…</p>
      )}
    </main>
  );
}
