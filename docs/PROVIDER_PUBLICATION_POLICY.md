# Provider verification and automatic listing publication

## Product rule
MealMate requires one initial verification of a provider account. After an administrator verifies the provider application, the account receives the `provider` role. The provider can then create and manage their own service listings, regular prices, meal plans, and 1-day/2-day trial charges without waiting for an administrator to approve each listing or price.

## Public discovery
A listing appears in discovery when all of these are true:
- Its owner has completed initial provider verification.
- `providers.is_verified = true`.
- `providers.is_approved = true` (retained as a compatibility/publication flag).
- `providers.is_available = true`.

Meal plans appear publicly when active and attached to such a provider listing.

## Admin responsibilities
- Verify a provider account once, before provider dashboard access is granted.
- Review customer reports and respond to suspicious or fraudulent activity.
- Moderate listings when there is a valid complaint or policy violation.
- Admin does not approve individual listings, meal plans, regular prices, or trial prices.

## Applying the migration
Run `supabase/migrations/20261116_provider_self_managed_listings.sql` in Supabase SQL Editor. It:
- Changes the default publication flags for newly created provider listings to true.
- Publishes listings owned by provider accounts whose applications are already approved.
- Updates RLS policies so only verified provider accounts can create public listings.
- Keeps initial provider verification restricted to administrators.
- Updates the provider-application review function to grant the provider role and verify any existing listings.

The migration does not delete provider records, meal plans, bookings, or subscriptions.
