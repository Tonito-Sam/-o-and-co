import { createFileRoute } from "@tanstack/react-router";
import { LegalPageLayout } from "@/components/LegalPageLayout";

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: "Delete your account — Office & Co" },
      {
        name: "description",
        content:
          "How to request deletion of your Office & Co WorkspaceOS account and associated personal data.",
      },
    ],
  }),
  component: DeleteAccount,
});

function DeleteAccount() {
  return (
    <LegalPageLayout
      title="Delete your Office & Co account"
      summary="Office & Co South Africa provides this public guide for WorkspaceOS users who want to request deletion of their account and associated personal data."
    >
      <section>
        <h2>Request account deletion</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Sign in to your Office &amp; Co WorkspaceOS account.</li>
          <li>
            Open the <a href="/account">Account page</a>.
          </li>
          <li>
            Select <strong>Request account deletion</strong> in the Account deletion section.
          </li>
          <li>
            Office &amp; Co will review the request and may contact you to verify your identity
            before processing it.
          </li>
        </ol>
        <p>
          The request does not immediately disable or delete the account. You can use the account
          page above to submit a request while signed in.
        </p>
      </section>

      <section>
        <h2>If you cannot sign in</h2>
        <p>
          Email{" "}
          <a href="mailto:info@officeandco.co.za?subject=Office%20%26%20Co%20account%20deletion%20request">
            info@officeandco.co.za
          </a>{" "}
          with the subject “Office &amp; Co account deletion request” and the email address
          associated with your account. Do not send your password. We will verify that you own the
          account before processing the request.
        </p>
      </section>

      <section>
        <h2>Data deleted and data retained</h2>
        <p>
          After verification and review, we delete or de-identify account access information,
          profile details, and personal information that is no longer needed. Personal content
          associated only with your account is deleted where feasible. Information that forms part
          of shared organization records may be retained in a de-identified form so the records
          remain usable by the organization.
        </p>
        <p>
          We may retain transaction, billing, booking, support, security, and legal records when
          needed for tax and accounting obligations, an audit, a dispute, fraud prevention, or to
          protect other users and organizations. Those records are kept only for the applicable
          statutory or operational retention period and then deleted or de-identified. A legal hold
          or active dispute may require a longer period. For more information, see our{" "}
          <a href="/privacy">Privacy Policy</a> or contact us using the email above.
        </p>
      </section>
    </LegalPageLayout>
  );
}
