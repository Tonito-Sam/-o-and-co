import { createFileRoute } from "@tanstack/react-router";
import { LegalPageLayout } from "@/components/LegalPageLayout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms and Conditions — Office & Co" },
      {
        name: "description",
        content:
          "Terms for Office & Co websites, WorkspaceOS, workspace enquiries, venue requests, and related services.",
      },
    ],
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPageLayout
      title="Terms and Conditions"
      summary="These terms govern your use of Office & Co websites and WorkspaceOS, including workspace and venue enquiries, account features, and related services."
    >
      <section>
        <h2>1. About these terms</h2>
        <p>
          Office &amp; Co South Africa, trading as Office &amp; Co, provides the services described
          here. By using an account or submitting an enquiry, you agree to these terms and our{" "}
          <a href="/privacy">Privacy Policy</a>. Separate signed leases, booking confirmations,
          invoices, or service agreements may also apply and will govern the specific transaction
          where they differ from these general website terms.
        </p>
      </section>

      <section>
        <h2>2. Eligibility and accounts</h2>
        <p>
          You must be at least 18 years old and able to enter a binding agreement to create or use
          an account. Provide accurate information, keep your sign-in credentials confidential, and
          promptly tell us if you suspect your account has been compromised. You are responsible for
          activity carried out through your account, except where applicable law provides otherwise.
        </p>
        <p>
          Organization administrators may manage access for their organization. Do not use another
          person’s account or attempt to access information you are not authorized to see.
        </p>
      </section>

      <section>
        <h2>3. Enquiries and bookings</h2>
        <p>
          A tour, workspace, or Union Station venue enquiry is a request for information or
          availability, not a confirmed booking. A booking is confirmed only when Office &amp; Co
          confirms it in writing or through the relevant booking workflow. Prices, availability,
          deposits, and other transaction terms will be provided in the applicable quotation,
          invoice, lease, or booking agreement.
        </p>
        <p>
          You must provide accurate event and attendee details and ensure you have permission to
          provide contact information for other attendees. You are responsible for ensuring that
          your use of a venue or workspace complies with the applicable booking agreement and
          reasonable site rules.
        </p>
      </section>

      <section>
        <h2>4. Venue request cancellation</h2>
        <p>
          Signed-in users can cancel eligible future Union Station venue requests from the Account
          page while the request is submitted, in review, or quoted and has not been invoiced or
          confirmed. Invoiced or confirmed event arrangements must be discussed with the venue team
          at <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a>. The self-service
          cancellation does not automatically issue a refund or waive fees. Any cancellation charges
          or refund are determined by the applicable invoice, signed agreement, and mandatory law.
        </p>
        <p>
          Other workspace bookings, leases, and café orders are governed by their own transaction
          terms and are not cancelled by the Union Station venue-request control.
        </p>
      </section>

      <section>
        <h2>5. Payments and third-party services</h2>
        <p>
          You agree to pay charges shown in the applicable quotation, invoice, or checkout. Payment
          processing may be provided by Paystack, and organizations may choose to connect Sage
          accounting services. Those services are subject to their own terms and privacy notices.
          Office &amp; Co is not responsible for third-party services outside its control.
        </p>
      </section>

      <section>
        <h2>6. Acceptable use</h2>
        <p>You must not:</p>
        <ul>
          <li>use the services unlawfully, fraudulently, or to harm another person;</li>
          <li>attempt to bypass access controls or access another user’s information;</li>
          <li>
            upload malicious code or interfere with the security or availability of the services;
          </li>
          <li>submit information or content that you do not have the right to provide; or</li>
          <li>use the services to send unlawful, misleading, or unsolicited communications.</li>
        </ul>
        <p>
          We may restrict or suspend access where reasonably necessary to protect users, investigate
          misuse, comply with law, or enforce these terms. Where appropriate, we will provide notice
          and an opportunity to address the issue.
        </p>
      </section>

      <section>
        <h2>7. Your content and our intellectual property</h2>
        <p>
          You retain rights you hold in content you submit. You give Office &amp; Co a limited
          permission to host, display, and use that content as necessary to provide and secure the
          services and carry out the transaction for which it was submitted. You confirm that you
          have the rights and permissions needed to provide it.
        </p>
        <p>
          Office &amp; Co and its licensors retain rights in the services, software, branding, and
          materials we provide. You may use them only as permitted by these terms and applicable
          law.
        </p>
      </section>

      <section>
        <h2>8. Privacy and account deletion</h2>
        <p>
          Our <a href="/privacy">Privacy Policy</a> explains how personal information is handled.
          You may request account deletion from your Account page, follow our{" "}
          <a href="/delete-account">public account deletion instructions</a>, or contact{" "}
          <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a>. Deletion requests are
          reviewed before processing. We may retain or de-identify information that must be kept for
          legal, accounting, security, dispute-resolution, or other users’ and organizations’
          records. Your account remains available until the request is processed, unless we tell you
          otherwise.
        </p>
      </section>

      <section>
        <h2>9. Availability and liability</h2>
        <p>
          We work to keep the services available and accurate, but they may be changed, interrupted,
          or unavailable from time to time. Website information is general and does not replace a
          written quotation, booking confirmation, or signed agreement.
        </p>
        <p>
          To the extent permitted by law, Office &amp; Co is not liable for indirect or
          consequential loss arising from use of the website or application. Nothing in these terms
          limits liability or consumer rights that cannot lawfully be limited or excluded. Any
          transaction-specific liability is also subject to the applicable signed agreement and law.
        </p>
      </section>

      <section>
        <h2>10. Governing law and disputes</h2>
        <p>
          These terms are governed by the laws of South Africa, subject to any mandatory rights
          available to you. Please first contact us at{" "}
          <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a> so we can try to
          resolve a dispute. The courts with jurisdiction in South Africa may hear disputes, subject
          to applicable consumer-protection laws.
        </p>
      </section>

      <section>
        <h2>11. Changes and contact</h2>
        <p>
          We may update these terms as our services or legal requirements change. The current
          version and revision date will appear on this page. Continued use after an update takes
          effect means you accept the revised terms to the extent permitted by law. For questions,
          contact <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
