# Provider-defined trial charges

MealMate providers set two trial prices on each meal plan:

- 1-day trial charge
- 2-day trial charge

The provider enters the charge using the plan's existing `price_basis`:

- If the plan basis contains `per person`, the entered amount is per person and MealMate multiplies it by the customer's people count.
- Otherwise, the entered amount is the total household charge and is not multiplied.

Customers see the provider's charges before sending a trial request. The browser does not submit the amount. A database trigger reads the selected active meal plan and calculates/stores `trial_bookings.estimated_trial_amount`, preventing a customer from changing the amount in the request payload.

## Existing Supabase projects

Apply `supabase/migrations/20261116_provider_defined_trial_charges.sql` in the Supabase SQL Editor before deploying this code. Existing meal plans receive NULL trial prices; providers must edit each plan and enter both charges before customers can request a trial for it.

## Fresh Supabase projects

The main `supabase/schema.sql` includes the two columns and trigger. Run the schema as part of the normal setup.

No payment is collected by this change. Provider acceptance and a future payment integration remain separate steps.
