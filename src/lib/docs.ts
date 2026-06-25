export const companyDocuments = {
  "Company Policy Document": `
- Refund requests: Require human supervisor approval.
- Subscription cancellation: Require human supervisor approval.
- Account closure requests: Require human supervisor approval.
- Compensation requests: Require human supervisor approval.
- Escalation to management: Require human supervisor approval.
  `,
  "Pricing Guide": `
- Basic Plan: $15/month (Includes core features, up to 10 users).
- Pro Plan: $49/month (Includes all features, priority support, unlimited users).
- Annual subscription: 20% discount on all plans.
  `,
  "Technical Manual": `
- Application crashes on file upload: Check if the file size exceeds 50MB. Only PDF, JPG, and PNG are supported.
- Login problems: Ensure cookies are enabled.
- Installation issues: Windows 10+ or macOS 12+ required.
  `,
  "FAQ Document": `
- Forgot password: Use the "Forgot Password" link on the login page to receive a reset email.
- Profile updates: Can be done in the "Settings" > "Profile" section.
- Invoice requests: Available under "Billing" > "Invoices" section.
  `
};

export function retrieveContext(issueType: string): string {
  switch (issueType) {
    case "Sales":
      return companyDocuments["Pricing Guide"];
    case "Technical":
      return companyDocuments["Technical Manual"];
    case "Billing":
      return companyDocuments["Company Policy Document"] + "\n" + companyDocuments["FAQ Document"];
    case "Account":
      return companyDocuments["FAQ Document"] + "\n" + companyDocuments["Company Policy Document"];
    default:
      return Object.values(companyDocuments).join("\n\n");
  }
}
