# MealMate authentication and authorization test matrix

Run after applying `supabase/schema.sql` and configuring email confirmation.

| Test | Expected result |
|---|---|
| Open `/dashboard` while signed out | Redirect to `/login` |
| Sign up as customer and verify email | Profile is created with `customer` role |
| Sign up as provider and verify email | Profile remains `customer`; provider application is `pending` |
| Open `/dashboard` with pending provider account | Redirect to `/provider/pending` |
| Customer tries to update own `profiles.role` through Supabase client | Database denies it (no column grant) |
| Customer calls `review_provider_application` | Database function rejects with Admin access required |
| Admin approves provider application | Profile role becomes `provider`; application becomes `approved` |
| Provider signs in after approval | Provider dashboard only |
| Customer signs in | Customer dashboard only |
| Admin signs in | Admin dashboard only |
| Customer attempts to read another customer's bookings/subscriptions | RLS returns no unauthorized rows |
| Provider attempts to update booking status directly | Database denies direct update; use guarded RPC |
| Provider tries to mark own listing approved/verified | Trigger rejects the change |
| Verified provider creates an available listing | Listing becomes publicly discoverable |
| Sign out, then revisit `/dashboard` | Redirect to `/login` |
| Request password reset | Email link returns through `/auth/callback` to `/update-password` |

Also test that expired/invalid verification links fail safely and that the Supabase Auth logs show no unexpected sign-ins. Test with separate browser profiles or private windows so sessions do not overlap.

## Data integration verification note

Provider listings, meal plans, trial bookings, subscriptions, reviews, favorites, reports and dashboard analytics now use Supabase queries and mutations. Run the end-to-end checklist against a configured Supabase project; static type/build verification could not be completed without installing the project dependencies. Payments remain simulated.
