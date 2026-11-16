-- MealMate: provider-defined 1-day and 2-day trial charges.
-- Apply this migration to an existing Supabase project before deploying the code.

ALTER TABLE public.meal_plans
  ADD COLUMN IF NOT EXISTS trial_price_1_day numeric(10,2)
    CHECK (trial_price_1_day IS NULL OR trial_price_1_day >= 0),
  ADD COLUMN IF NOT EXISTS trial_price_2_day numeric(10,2)
    CHECK (trial_price_2_day IS NULL OR trial_price_2_day >= 0);

-- Providers can set these values while managing their own meal plans.
GRANT INSERT (trial_price_1_day, trial_price_2_day)
  ON public.meal_plans TO authenticated;
GRANT UPDATE (trial_price_1_day, trial_price_2_day)
  ON public.meal_plans TO authenticated;

CREATE OR REPLACE FUNCTION public.set_trial_booking_amount_from_provider_charge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trial_charge numeric(10,2);
  v_price_basis text;
  v_plan_provider_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.customer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You can only request a trial for your own account';
  END IF;

  SELECT
    CASE WHEN NEW.trial_days = 1 THEN mp.trial_price_1_day
         WHEN NEW.trial_days = 2 THEN mp.trial_price_2_day
         ELSE NULL END,
    mp.price_basis,
    mp.provider_id
  INTO v_trial_charge, v_price_basis, v_plan_provider_id
  FROM public.meal_plans mp
  WHERE mp.id = NEW.plan_id AND mp.is_active = true;

  IF NOT FOUND OR v_plan_provider_id IS DISTINCT FROM NEW.provider_id THEN
    RAISE EXCEPTION 'Please select an active meal plan from this provider';
  END IF;
  IF v_trial_charge IS NULL THEN
    RAISE EXCEPTION 'The provider has not configured this trial duration yet';
  END IF;

  NEW.estimated_trial_amount := ROUND(
    v_trial_charge * CASE
      WHEN v_price_basis ILIKE '%per person%' THEN NEW.people_count
      ELSE 1
    END,
    2
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trial_booking_amount_from_provider_charge
  ON public.trial_bookings;
CREATE TRIGGER trial_booking_amount_from_provider_charge
BEFORE INSERT OR UPDATE OF plan_id, trial_days, people_count
ON public.trial_bookings
FOR EACH ROW
EXECUTE FUNCTION public.set_trial_booking_amount_from_provider_charge();

-- Customers cannot choose or tamper with the stored amount. The trigger sets it.
REVOKE INSERT (estimated_trial_amount)
  ON public.trial_bookings FROM authenticated;
