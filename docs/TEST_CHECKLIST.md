# MealMate end-to-end Supabase test checklist

Configure `.env.local`, run the complete `supabase/schema.sql` in Supabase SQL Editor, then run `npm install`, `npm run typecheck`, `npm run build`, and `npm run dev`.

## Provider application and listings
- [ ] Register a provider account and verify its email.
- [ ] Confirm the account remains a customer until an administrator approves the application.
- [ ] Approve the application in the Admin dashboard and confirm the role becomes provider.
- [ ] Create a tiffin listing and a home-cook listing. Confirm both rows and their meal plans exist in Supabase.
- [ ] Confirm only verified providers can publish available listings.
- [ ] Approve each listing and verify the correct category appears in `/providers?type=tiffin` or `/providers?type=cook`.
- [ ] Edit, pause, resume, and delete a listing; verify Supabase rows change accordingly.

## Trial booking lifecycle
- [ ] Sign in as a customer and submit a 1-day and 2-day trial request for an approved provider.
- [ ] Confirm each request is inserted into `trial_bookings` with the authenticated customer ID, provider ID, plan ID and estimate.
- [ ] Confirm the provider can see only requests for their own listings and accept/reject a requested booking.
- [ ] Complete an accepted booking and verify the customer dashboard reflects the status.
- [ ] Confirm unauthenticated users cannot create trial bookings and customers cannot update booking status directly.

## Reviews and reports
- [ ] Confirm a customer with a completed trial can submit one review for that provider.
- [ ] Confirm customers without a completed trial cannot submit a review.
- [ ] Confirm duplicate provider/customer reviews are rejected by the database unique constraint.
- [ ] Submit a listing report and confirm it is stored in `provider_reports`.
- [ ] Confirm only the reporter and administrators can read a report; only administrators can resolve it.

## Subscriptions
- [ ] Create a subscription for an approved provider's active plan.
- [ ] Confirm the record is inserted with `pending` status and `not_paid` payment status.
- [ ] Confirm no client can mark a pending subscription active without payment confirmation.
- [ ] Test cancellation, pause and resume using the guarded RPC and verify invalid transitions fail.

## Favorites and comparison
- [ ] Save and unsave providers while signed in; verify `provider_favorites` rows change.
- [ ] Sign out and confirm favorites are not available to another account.
- [ ] Compare two or three approved provider listings and confirm data comes from Supabase.

## Security / RLS
- [ ] Test with separate customer, provider and admin accounts in separate browser profiles.
- [ ] Attempt to read another customer's bookings/subscriptions and another provider's private listings; requests must be denied or filtered by RLS.
- [ ] Attempt to self-assign provider/admin role, approve own listing, or alter protected ownership flags; database must reject it.
- [ ] Confirm browser code contains only the Supabase publishable/anon key. Never expose a service-role key.

## Connection and deployment
- [ ] Run `supabase/schema.sql` in the target project.
- [ ] Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` and deployment environment variables.
- [ ] Verify the dashboard Supabase connection status reports success.
- [ ] Configure Supabase Auth site URL, redirect URLs, email confirmation and production SMTP.

## Boundaries
- Payments are simulated; no money is charged and subscriptions remain pending/unpaid until a real payment provider and trusted payment webhook are implemented.
- Public discovery contains only provider-created listings that have been approved by an administrator. Hard-coded sample providers are not written to the live database.
- Complete the full test matrix before accepting real customer data or launching publicly.
