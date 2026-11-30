begin;
create or replace function public.update_subscription_status(p_subscription_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions%rowtype;
begin
  if p_status not in ('paused','active','cancelled') then raise exception 'Invalid subscription status'; end if;
  select * into s from public.subscriptions where id = p_subscription_id for update;
  if not found then raise exception 'Subscription not found'; end if;
  if auth.uid() is null or (s.customer_id is distinct from auth.uid() and not public.is_admin()) then raise exception 'Not authorized'; end if;
  if s.status not in ('active','paused','pending') then raise exception 'Subscription cannot be changed from its current state'; end if;
  if s.status = 'pending' and p_status <> 'cancelled' then raise exception 'Pending subscriptions cannot be activated; payment confirmation is required'; end if;
  update public.subscriptions set status = p_status where id = p_subscription_id;
end; $$;
revoke execute on function public.submit_provider_application(text,public.provider_type,text,text,text,text) from public, anon;
revoke execute on function public.review_provider_application(uuid,text,text) from public, anon;
revoke execute on function public.provider_respond_to_booking(uuid,text) from public, anon;
revoke execute on function public.update_subscription_status(uuid,text) from public, anon;
grant execute on function public.update_subscription_status(uuid,text) to authenticated;
revoke select on public.providers, public.provider_reviews from public, anon, authenticated;
revoke select (phone,email) on public.providers from public, anon, authenticated;
revoke select (customer_id,booking_id) on public.provider_reviews from public, anon, authenticated;
grant select (id,owner_id,name,provider_type,description,locality,city,pincode,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total,capacity_booked,is_verified,is_approved,created_at,updated_at,starting_price,price_basis) on public.providers to anon, authenticated;
grant select on public.meal_plans to anon, authenticated;
grant select (id,provider_id,rating,comment,created_at) on public.provider_reviews to anon, authenticated;
drop policy if exists bookings_customer_insert on public.trial_bookings;
create policy bookings_customer_insert on public.trial_bookings for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer') and status = 'requested' and exists(select 1 from public.providers p where p.id = provider_id and p.is_approved and p.is_verified and p.is_available) and (plan_id is null or exists(select 1 from public.meal_plans mp where mp.id = trial_bookings.plan_id and mp.provider_id = trial_bookings.provider_id and mp.is_active)));
drop policy if exists subscriptions_customer_insert on public.subscriptions;
create policy subscriptions_customer_insert on public.subscriptions for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer') and status = 'pending' and payment_status = 'not_paid' and exists(select 1 from public.providers p where p.id = provider_id and p.is_approved and p.is_verified) and exists(select 1 from public.meal_plans mp where mp.id = subscriptions.plan_id and mp.provider_id = subscriptions.provider_id and mp.is_active));
drop policy if exists reviews_verified_insert on public.provider_reviews;
create policy reviews_verified_insert on public.provider_reviews for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.trial_bookings b where b.id = provider_reviews.booking_id and b.provider_id = provider_reviews.provider_id and b.customer_id = auth.uid() and b.status = 'completed'));
commit;
