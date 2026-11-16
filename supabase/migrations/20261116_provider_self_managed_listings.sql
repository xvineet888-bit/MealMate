-- MealMate: provider verification and self-managed listings
-- Run once in Supabase SQL Editor. Safe for existing records.
-- Admin verification remains required for provider accounts. Individual listings,
-- prices and meal plans are published automatically for verified providers.

ALTER TABLE public.providers
  ALTER COLUMN is_approved SET DEFAULT false,
  ALTER COLUMN is_verified SET DEFAULT false;

-- Automatically publish a listing only when its owner has completed the
-- one-time provider verification. The browser cannot choose these flags.
CREATE OR REPLACE FUNCTION public.set_provider_listing_publication_flags()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_verified_provider boolean;
BEGIN
  SELECT
    (p.role = 'provider' AND EXISTS (
      SELECT 1
      FROM public.provider_applications pa
      WHERE pa.user_id = NEW.owner_id
        AND pa.status = 'approved'
    ))
  INTO v_is_verified_provider
  FROM public.profiles p
  WHERE p.id = NEW.owner_id;

  IF NOT COALESCE(v_is_verified_provider, false) THEN
    RAISE EXCEPTION 'Provider account must be approved before publishing listings';
  END IF;

  NEW.is_approved := true;
  NEW.is_verified := true;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS provider_listing_auto_publish ON public.providers;
CREATE TRIGGER provider_listing_auto_publish
BEFORE INSERT ON public.providers
FOR EACH ROW
EXECUTE FUNCTION public.set_provider_listing_publication_flags();

-- Existing accounts whose provider application was approved are already verified.
UPDATE public.providers p
SET is_approved = true,
    is_verified = true
FROM public.profiles pr
JOIN public.provider_applications pa
  ON pa.user_id = pr.id
WHERE p.owner_id = pr.id
  AND pr.role = 'provider'
  AND pa.status = 'approved';



-- Providers cannot alter their own verification/publication flags after creation.
CREATE OR REPLACE FUNCTION public.guard_provider_listing_flags()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() = OLD.owner_id AND NOT public.is_admin() THEN
    IF NEW.is_approved IS DISTINCT FROM OLD.is_approved
       OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
      RAISE EXCEPTION 'Only an administrator can change listing ownership, verification, or moderation status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS provider_listing_flags_guard ON public.providers;
CREATE TRIGGER provider_listing_flags_guard
BEFORE UPDATE ON public.providers
FOR EACH ROW
EXECUTE FUNCTION public.guard_provider_listing_flags();

-- Public discovery is limited to listings owned by verified provider accounts.
DROP POLICY IF EXISTS providers_public_or_owner_read ON public.providers;
CREATE POLICY providers_public_or_owner_read
ON public.providers
FOR SELECT TO anon, authenticated
USING (
  (is_approved = true AND is_verified = true)
  OR owner_id = auth.uid()
  OR public.is_admin()
);

-- Only a provider account that has passed initial admin verification may publish.
DROP POLICY IF EXISTS providers_owner_insert ON public.providers;
CREATE POLICY providers_owner_insert
ON public.providers
FOR INSERT TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'provider'
  )
  AND is_approved = true
  AND is_verified = true
);

-- Active meal plans become public automatically with their verified provider listing.
DROP POLICY IF EXISTS meal_plans_read_active_approved ON public.meal_plans;
CREATE POLICY meal_plans_read_active_approved
ON public.meal_plans
FOR SELECT TO anon, authenticated
USING (
  (
    is_active
    AND EXISTS (
      SELECT 1 FROM public.providers p
      WHERE p.id = provider_id
        AND p.is_approved = true
        AND p.is_verified = true
    )
  )
  OR EXISTS (
    SELECT 1 FROM public.providers p
    WHERE p.id = provider_id
      AND (p.owner_id = auth.uid() OR public.is_admin())
  )
);

-- Customers can request trials only from verified, available providers.
DROP POLICY IF EXISTS bookings_customer_insert ON public.trial_bookings;
CREATE POLICY bookings_customer_insert
ON public.trial_bookings
FOR INSERT TO authenticated
WITH CHECK (
  customer_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'customer'
  )
  AND status = 'requested'
  AND EXISTS (
    SELECT 1 FROM public.providers p
    WHERE p.id = provider_id
      AND p.is_approved = true
      AND p.is_verified = true
      AND p.is_available = true
  )
  AND (
    plan_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.meal_plans mp
      WHERE mp.id = plan_id
        AND mp.provider_id = provider_id
        AND mp.is_active = true
    )
  )
);

-- Customers can subscribe only to active plans from verified providers.
DROP POLICY IF EXISTS subscriptions_customer_insert ON public.subscriptions;
CREATE POLICY subscriptions_customer_insert
ON public.subscriptions
FOR INSERT TO authenticated
WITH CHECK (
  customer_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'customer'
  )
  AND status = 'pending'
  AND payment_status = 'not_paid'
  AND EXISTS (
    SELECT 1 FROM public.providers p
    WHERE p.id = provider_id
      AND p.is_approved = true
      AND p.is_verified = true
  )
  AND EXISTS (
    SELECT 1 FROM public.meal_plans mp
    WHERE mp.id = plan_id
      AND mp.provider_id = provider_id
      AND mp.is_active = true
  )
);



-- Keep the initial provider verification workflow: only an admin can grant the
-- provider role. Once verified, any listings owned by that account are publishable.
CREATE OR REPLACE FUNCTION public.review_provider_application(
  p_application_id uuid,
  p_decision text,
  p_admin_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  app public.provider_applications%rowtype;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  SELECT * INTO app
  FROM public.provider_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

  UPDATE public.provider_applications
  SET status = p_decision,
      admin_note = left(p_admin_note, 500),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = p_application_id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles SET role = 'provider' WHERE id = app.user_id;
    UPDATE public.providers
    SET is_approved = true, is_verified = true
    WHERE owner_id = app.user_id;
  ELSE
    UPDATE public.profiles SET role = 'customer' WHERE id = app.user_id;
    UPDATE public.providers
    SET is_approved = false, is_verified = false
    WHERE owner_id = app.user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_provider_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_provider_application(uuid, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
