# NEXUS Accounts, Roles and Usage

## Account identity

A NEXUS account is created with a name, email address and password. The email address is normalized and stored as the account identifier. Email verification is required before sign-in. Verification codes, welcome messages, password-reset links, sign-in/security notices, usage-limit messages, usage reports and account-bound event registrations are delivered to the email saved on that account.

When a signed-in user registers for a public event, the server takes the email and display name from the authenticated account rather than trusting editable browser fields. A visitor who is not signed in may still register as a guest using an address they can access.

## Platform owner

The platform owner is identified by the configured `ADMIN_EMAIL` environment variable. In production this must be `meet.arnesh@gmail.com`. The display name is normalized to **Arnesh Barik**.

Global permissions are based on the normalized account email on the server, not on a role or plan value sent by a browser. When a session is checked, legacy role and plan values are normalized: the platform owner receives the owner role and Enterprise entitlement; other accounts receive the Member role and Free entitlement. The only account with unlimited NEXUS platform usage is the platform owner.

## Member access

Members can:
- Use the NEXUS AI workspace and account-owned provider keys.
- Use the personal mini-app workspaces and view their own saved data.
- View their AI token/request allowance, activity and usage reports.
- Browse published public programs and register.
- View and download their own pass using the private pass link they receive.

Members cannot create or publish programs, review or reconcile payments, issue or revoke other users' passes, view platform-wide attendee lists, open gate scanners, manage team roles, or access global Control Room and platform operations. These restrictions are enforced by server layouts and API handlers; hiding a navigation link is not the security boundary.

## Free usage limits

The current Free plan allowance is 50,000 AI tokens and 50 AI requests per usage month. Provider-level billing remains separate: NEXUS platform token/request limits are usage counters, while any provider-reported cost and quota are read from the issuing provider when available. The platform owner is unlimited.

Usage increments are performed with conditional SQLite updates so concurrent requests cannot exceed a member quota through a read/write race. A request that exceeds its request or token allowance receives HTTP 429 and a quota notice is attempted to the account email.

## Event operations

Only the platform owner can create programs and manage the organizer workspace. Members see published programs from the public event catalogue; free registrations receive active passes and paid registrations stay pending until the owner verifies the payment against the actual bank/UPI credit.

See [Events and Digital Passes](events-and-passes.md) for UPI payment flow, email delivery, pass security and scanner details.

## Compatibility upgrades

On first DB access after an upgrade, NEXUS ensures the base tables and applies additive legacy SQLite migrations for user entitlement fields, usage counters, audit logs and pass category/status/timestamp fields. Existing pass categories are backfilled to `General`; new pass creation writes timestamps explicitly for upgraded schemas.

The migration is additive and does not drop or rewrite attendee/payment/pass identities. For a production upgrade, review Vercel runtime logs after the first database-backed request. A successful build does not, by itself, prove the production database migration or outbound email delivery.
