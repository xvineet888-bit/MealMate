-- MealMate: allow an existing customer account to submit one provider application.
-- No browser-side INSERT grant is added; this narrowly scoped RPC validates auth.uid().
CREATE OR REPLACE FUNCTION public.submit_provider_application(
  p_business_name text,
  p_provider_type public.provider_type,
  p_locality text,
  p_city text,
  p_pincode text,
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_application_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please log in first';
  END IF;

  IF p_business_name IS NULL OR char_length(trim(p_business_name)) NOT BETWEEN 2 AND 100
     OR p_locality IS NULL OR char_length(trim(p_locality)) NOT BETWEEN 2 AND 80
     OR p_city IS NULL OR char_length(trim(p_city)) NOT BETWEEN 2 AND 80
     OR p_pincode IS NULL OR trim(p_pincode) !~ '^[0-9]{6}$'
     OR (p_description IS NOT NULL AND char_length(p_description) > 1000) THEN
    RAISE EXCEPTION 'Please provide valid provider application details';
  END IF;

  IF p_provider_type NOT IN ('tiffin_service'::public.provider_type, 'home_cook'::public.provider_type) THEN
    RAISE EXCEPTION 'Invalid provider type';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_user_id;
  IF v_role IS DISTINCT FROM 'customer'::public.user_role THEN
    RAISE EXCEPTION 'Only customer accounts can submit a provider application';
  END IF;

  IF EXISTS (SELECT 1 FROM public.provider_applications WHERE user_id = v_user_id) THEN
    RAISE EXCEPTION 'You already have a provider application';
  END IF;

  INSERT INTO public.provider_applications (
    user_id, business_name, provider_type, locality, city, pincode, description
  ) VALUES (
    v_user_id, trim(p_business_name), p_provider_type, trim(p_locality),
    trim(p_city), trim(p_pincode), NULLIF(trim(p_description), '')
  ) RETURNING id INTO v_application_id;

  RETURN v_application_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_provider_application(
  text, public.provider_type, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_provider_application(
  text, public.provider_type, text, text, text, text
) TO authenticated;
