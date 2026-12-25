# MealMate 2.0 staging release

No destructive data migration, real payments, private messaging, AI or PWA. The new
front-end requires the additive V2 migration before deploying. Main and production
are intentionally not changed by the feature branch.

## Setup

- Back up the existing database and storage. Use a separate Supabase staging project,
  ideally with synthetic accounts/listings rather than personal production data.
- For a fresh project: apply `supabase/schema.sql`, then
  `supabase/migrations/20261119_trial_booking_notifications.sql`, then
  `supabase/migrations/20261225_mealmate_v2.sql`. The current baseline already includes
  the earlier application and hardening changes; do not replay older migrations over
  it. For an existing project, verify the previously documented migrations are applied,
  then apply only the V2 migration.
- Confirm the provider-photos bucket is public for intentional listing photos, 5 MB
  limit, JPEG/PNG/WebP only. Do not upload private media. Removing an image from a
  listing does not delete the underlying public object; admins can clean orphan objects.
- Configure auth redirect URLs and staging environment variables, then run npm ci,
  npm run typecheck, npm run build, npm audit --audit-level=high.
- Deploy a preview using staging database credentials. Do not merge until the checks
  below pass. New subscriptions snapshot price/period/name; pre-existing subscriptions
  have unknown original prices and are never silently backfilled. Pending subscriptions
  remain unpaid; approved meal changes are schedule requests, not refunds or payment adjustments.

## Automated local database test

Run `npm run test:db`. It uses embedded PostgreSQL with synthetic Auth and Storage schema fixtures; it verifies SQL behavior and RLS, not actual Supabase Auth or Storage HTTP endpoints. CI runs this test.

## Acceptance checks (staging, separate browser profiles)

- Anonymous discovery: search/category/filter/sort/page, public images and review count;
  cannot read private contact columns or participant bookings.
- Provider A cannot list/manage Provider B's listings, plans, photos or menus in its
  dashboard; direct RPC attempts against B must fail. Editing keeps existing menu,
  description, status and capacity. A failed plan write must roll back listing changes.
- Provider photos: reject invalid type/oversized file; cover/gallery persists; public
  link shows selected photos; other owners cannot update listing or upload in A's folder.
- Customer: choose active plan, start today/future, see pending status and immutable
  snapshot; cannot self-activate or modify other users' subscriptions; cancel own trial.
- Provider: accept/reject requested trials, complete accepted trials, no invalid
  transitions; overlapping acceptances respect configured customer capacity.
- Active subscription: provider publishes dated menu; customer sees relevant dates, asks
  to skip/reschedule; owning provider can accept/reject once; another provider cannot.
- Admin: provider applications, unpublish listings, reports, audit events; audit
  rows are not writable by client roles.
- Verify mobile sidebar, keyboard focus, empty/error states, all original auth routes.
- Verify existing records, notifications, and provider image URLs survive migration.
- Keep payment processing disabled; no actual billing or confirmed delivery.

## Release gate

A successful build is not an authorization or live database test. Run the above
checks against staging with real Supabase Auth and Storage, then apply the additive
migration to production before merging the reviewed branch. Roll back application
deployment independently if needed; retain additive columns/tables and user data.
