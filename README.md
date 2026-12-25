# MealMate

Next.js + TypeScript platform for discovering local tiffin services and home cooks. Tiffin services and home cooks remain separate categories. Home cooks prepare food in the customer's kitchen; tiffin providers prepare and supply meal boxes.

## Run locally

1. Install Node.js 24 LTS.
2. Extract the ZIP and open the inner `MealMate` folder.
3. Run `npm ci`.
4. Copy `.env.example` to `.env.local` and add your Supabase project URL and publishable/anon key.
5. Run `npm run dev` and open http://localhost:3000.

Authentication requires a configured Supabase project and the SQL in `supabase/schema.sql`. Without those values, account pages explain that Supabase setup is required.

## Authentication and roles

- `/signup`: customer registration.
- `/signup/provider`: provider registration/application.
- `/login`: sign in.
- `/forgot-password`: request a password reset.
- `/update-password`: set a new password after following the emailed link.
- `/dashboard`: server-verified role-specific dashboard.
- Provider accounts remain pending until an admin approves their application.
- Admin signup is disabled. The first admin is bootstrapped manually in Supabase SQL Editor.

See `docs/AUTH_AND_DEPLOYMENT.md` for Supabase, admin bootstrap, Vercel, and GitHub security steps.

## Security included

Supabase SSR cookie sessions, server-side `getUser()` checks, session refresh middleware, role-gated dashboard routing, email verification flow, password reset flow, no public admin registration, provider approval workflow, RLS, restricted database column grants, and guarded database functions for privileged status changes. The browser receives only the publishable/anon key; never use a service-role key in frontend code.

## Supabase-backed business data

Provider listings and meal plans, trial bookings, subscriptions, reviews, favorites, reports, provider applications, and dashboard analytics are connected to Supabase. Browser-local storage is not used as a business-data store. Public discovery shows only verified and available provider listings. Provider listing creation requires an approved provider account; verified providers can publish their own listings without individual admin approval. Trial and subscription records require an authenticated customer. Reviews require a completed trial, and reports are visible to the reporter and administrators.

Apply the complete `supabase/schema.sql` in the Supabase SQL Editor before running the app. Configure the project URL and publishable/anon key in `.env.local`. Payments remain simulated: subscription records are created as pending/unpaid and no money is collected. This is not production payment processing; complete the manual RLS test checklist before launch.

## Single-account provider applications

Customers use their existing MealMate account to apply to become a provider. The homepage and Header entry points are unchanged. The `/provider/apply` page submits applications through the `submit_provider_application` Supabase RPC; admin approval continues through the existing `review_provider_application` RPC.

For an existing Supabase project, run `supabase/migrations/20261116_single_account_provider_applications.sql` in the Supabase SQL Editor before deploying this version. New database installations should use the updated `supabase/schema.sql`.

## Public release

For an existing database, apply `supabase/migrations/20261130_public_release_hardening.sql` before deploying the updated frontend. See `docs/PUBLIC_RELEASE_CHECKLIST.md`.

## MealMate 2.0 (staging branch)
See [V2 release and migration checklist](docs/V2_RELEASE.md) for staging setup,
provider photo uploads, role workspaces, calendar, analytics and security tests.
Do not deploy the V2 frontend until the additive database migration has been applied.
