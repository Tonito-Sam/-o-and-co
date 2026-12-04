import { createFileRoute } from "@tanstack/react-router";
import { LegalPageLayout } from "@/components/LegalPageLayout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Office & Co" },
      {
        name: "description",
        content:
          "How Office & Co South Africa collects, uses, shares, and protects personal information.",
      },
    ],
  }),
  component: PrivacyPolicy,
});

function PrivacyPolicy() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      summary="This notice explains how Office & Co South Africa, trading as Office & Co, handles personal information when you visit our website, use WorkspaceOS, contact us, or enquire about our workspaces and venues."
    >
      <section>
        <h2>1. Who we are and how to contact us</h2>
        <p>
          Office &amp; Co South Africa is the trading name used for the services described in this
          notice. We operate in Johannesburg, South Africa, including our Rosebank and Kyalami
          locations. For privacy questions, access or correction requests, complaints, or requests
          to delete an account, contact{" "}
          <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a>. We will direct
          requests to the appropriate person responsible for privacy matters.
        </p>
      </section>

      <section>
        <h2>2. Who this notice covers</h2>
        <p>
          Our account and workspace services are intended for people aged 18 or older. This notice
          applies to website visitors, prospective customers, tenants, their authorized users, event
          enquirers and attendees, suppliers, and people who communicate with us.
        </p>
      </section>

      <section>
        <h2>3. Personal information we handle</h2>
        <ul>
          <li>
            <strong>Accounts and access:</strong> name, email address, password credentials managed
            by our authentication provider, profile details, organization and branch membership,
            roles, and sign-in/session information.
          </li>
          <li>
            <strong>Enquiries and bookings:</strong> contact and company details, requested
            workspace or venue, dates and times, attendee numbers, event and catering requirements,
            communications, booking status, and related notes.
          </li>
          <li>
            <strong>Workspace activity:</strong> support requests, messages, community content,
            facility or resource booking details, event check-in details, and information submitted
            by an organization administrator about its users.
          </li>
          <li>
            <strong>Orders and payments:</strong> order details, amounts, payment references and
            status. When Paystack checkout is used, Paystack processes payment details; we receive
            transaction information needed to reconcile the order.
          </li>
          <li>
            <strong>Technical information:</strong> device/browser details and service logs needed
            to operate, secure, and troubleshoot the website and application.
          </li>
          <li>
            <strong>Connected accounting:</strong> if an authorized organization connects Sage, we
            process the connection and accounting information needed to provide that integration.
          </li>
        </ul>
        <p>
          Please do not include sensitive personal information in booking notes or messages unless
          it is necessary for your request.
        </p>
      </section>

      <section>
        <h2>4. Why we use information</h2>
        <p>We use information to:</p>
        <ul>
          <li>
            create and secure accounts, provide the application, and manage organization access;
          </li>
          <li>respond to workspace, tour, support, event, and booking requests;</li>
          <li>
            administer bookings, contracts, invoices, orders, payments, and customer relationships;
          </li>
          <li>send service messages and, where permitted, marketing communications;</li>
          <li>operate, maintain, troubleshoot, and protect our services;</li>
          <li>meet legal, accounting, regulatory, and dispute-resolution obligations; and</li>
          <li>investigate misuse, fraud, or security incidents.</li>
        </ul>
        <p>
          We process information on appropriate grounds under applicable law, including to provide
          requested services, meet legal obligations, pursue legitimate business interests, or with
          consent where required. You can withdraw marketing consent at any time using the
          communication’s unsubscribe method or by contacting us.
        </p>
      </section>

      <section>
        <h2>5. When we share information</h2>
        <p>We share information only as needed for the purposes above, including with:</p>
        <ul>
          <li>
            <strong>Supabase</strong> for authentication and application data services;
          </li>
          <li>
            <strong>Render</strong> for application hosting;
          </li>
          <li>
            <strong>Paystack</strong> when its payment checkout is used;
          </li>
          <li>
            <strong>Resend or an SMTP email provider</strong>, depending on deployment
            configuration, to deliver booking messages, service notifications, and customer
            outreach. These providers receive recipient addresses and the message information needed
            to send the email.
          </li>
          <li>
            <strong>Sage</strong> when an authorized organization connects its accounting service;
          </li>
          <li>
            your organization’s authorized administrators and relevant Office &amp; Co personnel,
            where needed to provide and manage services; and
          </li>
          <li>
            professional advisers, regulators, courts, or authorities where disclosure is required
            or legally permitted.
          </li>
        </ul>
        <p>
          These providers process information under their own terms and privacy notices. We do not
          sell personal information. Our current application code does not configure third-party
          advertising or analytics tracking.
        </p>
      </section>

      <section>
        <h2>6. International processing</h2>
        <p>
          Our service providers may process or store information in countries other than South
          Africa. The location can depend on provider configuration and your organization’s
          integrations. Where required by applicable law, we use appropriate safeguards for
          cross-border transfers. Contact us if you need more information about a particular
          transfer.
        </p>
      </section>

      <section>
        <h2>7. How long we keep information</h2>
        <p>
          We keep personal information only for as long as reasonably necessary to provide the
          service, manage a customer or booking relationship, meet legal and accounting
          requirements, resolve disputes, and protect our services. Retention depends on the type of
          information and its purpose. When it is no longer needed, we delete it or remove
          identifying details, subject to lawful retention requirements and legitimate records
          involving other people or organizations.
        </p>
      </section>

      <section id="security">
        <h2>8. Security</h2>
        <p>
          We use access controls and service-provider security features intended to protect
          information. No online service or transmission is completely secure. Please protect your
          sign-in credentials and tell us promptly at{" "}
          <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a> if you suspect
          unauthorized access. We will assess and handle security incidents as required by law.
        </p>
      </section>

      <section id="cookies">
        <h2>9. Cookies and local storage</h2>
        <p>
          The application uses essential browser storage for sign-in sessions and functional
          preferences, such as remembering a navigation setting. These are needed for the service to
          work. Our current application code does not configure advertising or analytics cookies.
          Payment or connected third-party services may apply their own storage when you use them;
          their notices explain those practices.
        </p>
      </section>

      <section>
        <h2>10. Your choices and privacy rights</h2>
        <p>
          Depending on the law that applies, you may have the right to request access to or
          correction of your information, ask us to delete or restrict it, object to certain
          processing, withdraw consent, or request a copy in a usable format. Organization
          administrators may control some account information for their organization.
        </p>
        <p>
          You can request account deletion from the Account page while signed in, follow our{" "}
          <a href="/delete-account">public account deletion instructions</a>, or contact us at{" "}
          <a href="mailto:info@officeandco.co.za">info@officeandco.co.za</a>. Account deletion is
          reviewed before processing. We may retain or de-identify records where required by law,
          needed for billing or disputes, or necessary to preserve other users’ or organizations’
          records. We may ask you to verify your identity before acting.
        </p>
        <p>
          In South Africa, you may also lodge a complaint with the Information Regulator at{" "}
          <a href="https://inforegulator.org.za/" target="_blank" rel="noreferrer">
            inforegulator.org.za
          </a>
          . If another privacy law applies to you, you may have additional rights under that law.
        </p>
      </section>

      <section>
        <h2>11. Automated processing</h2>
        <p>
          The application uses role and workflow rules to provide access and route requests. We do
          not use those rules to make decisions about you solely by automated means that produce
          legal or similarly significant effects.
        </p>
      </section>

      <section>
        <h2>12. Changes to this notice</h2>
        <p>
          We may update this notice when our services or legal obligations change. The latest
          version will be posted on this page with its revision date. If a change materially affects
          account holders, we will provide an appropriate notice.
        </p>
      </section>
    </LegalPageLayout>
  );
}
