-- MealMate production-oriented Supabase schema.
-- Run in Supabase SQL Editor. Public users can NEVER self-assign provider/admin roles.
-- Admin bootstrap instructions are in docs/AUTH_AND_DEPLOYMENT.md.
create extension if not exists pgcrypto;

do $$ begin create type public.user_role as enum ('customer','provider','admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.provider_type as enum ('tiffin_service','home_cook'); exception when duplicate_object then null; end $$;
do $$ begin create type public.booking_status as enum ('requested','accepted','rejected','completed','cancelled'); exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text,
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table if not exists public.provider_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 100),
  provider_type public.provider_type not null,
  locality text not null check (char_length(locality) between 2 and 80),
  city text not null check (char_length(city) between 2 and 80),
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  provider_type public.provider_type not null,
  description text,
  phone text,
  email text,
  locality text not null,
  city text not null,
  pincode text not null check (pincode ~ '^[0-9]{6}$'),
  cuisine text[] not null default '{}',
  meal_types text[] not null default '{}',
  menu jsonb not null default '[]',
  timings jsonb not null default '{}',
  delivery_available boolean not null default false,
  is_available boolean not null default true,
  capacity_total integer check (capacity_total is null or capacity_total >= 0),
  capacity_booked integer not null default 0 check (capacity_booked >= 0),
  is_verified boolean not null default true,
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.providers add column if not exists starting_price numeric(10,2) check (starting_price is null or starting_price >= 0);
alter table public.providers add column if not exists price_basis text not null default 'See meal plans';
create index if not exists providers_location_idx on public.providers(pincode, city, locality);
create index if not exists providers_owner_idx on public.providers(owner_id);

-- Providers cannot approve or verify their own listings, even if they submit a crafted update.
create or replace function public.guard_provider_listing_flags() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = old.owner_id and not public.is_admin() then
    if new.is_approved is distinct from old.is_approved or new.is_verified is distinct from old.is_verified or new.owner_id is distinct from old.owner_id then
      raise exception 'Only an administrator can change listing ownership, approval, or verification';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists provider_listing_flags_guard on public.providers;
create trigger provider_listing_flags_guard before update on public.providers for each row execute procedure public.guard_provider_listing_flags();

create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  name text not null,
  description text,
  meals_per_day integer not null default 1 check (meals_per_day > 0),
  price numeric(10,2) not null check (price >= 0),
  period text not null check (period in ('day','month','year')),
  price_basis text not null default 'per person',
  trial_price_1_day numeric(10,2) check (trial_price_1_day is null or trial_price_1_day >= 0),
  trial_price_2_day numeric(10,2) check (trial_price_2_day is null or trial_price_2_day >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.meal_plans add column if not exists trial_price_1_day numeric(10,2) check (trial_price_1_day is null or trial_price_1_day >= 0);
alter table public.meal_plans add column if not exists trial_price_2_day numeric(10,2) check (trial_price_2_day is null or trial_price_2_day >= 0);
create index if not exists meal_plans_provider_idx on public.meal_plans(provider_id);

create table if not exists public.trial_bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  plan_id uuid references public.meal_plans(id) on delete set null,
  trial_days integer not null check (trial_days in (1,2)),
  meal_type text not null,
  preferred_start_date date not null,
  customer_name text not null,
  customer_phone text not null,
  people_count integer not null default 1 check (people_count > 0),
  estimated_trial_amount numeric(10,2) not null default 0 check (estimated_trial_amount >= 0),
  notes text,
  status public.booking_status not null default 'requested',
  created_at timestamptz not null default now()
);
create index if not exists trial_bookings_provider_idx on public.trial_bookings(provider_id, created_at desc);
create index if not exists trial_bookings_customer_idx on public.trial_bookings(customer_id, created_at desc);

-- The provider sets trial charges on each meal plan. The database copies the
-- correct charge into the booking and applies the per-person multiplier.
create or replace function public.set_trial_booking_amount_from_provider_charge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trial_charge numeric(10,2);
  v_price_basis text;
  v_plan_provider_id uuid;
begin
  if auth.uid() is null or new.customer_id is distinct from auth.uid() then
    raise exception 'You can only request a trial for your own account';
  end if;

  select
    case when new.trial_days = 1 then mp.trial_price_1_day
         when new.trial_days = 2 then mp.trial_price_2_day
         else null end,
    mp.price_basis,
    mp.provider_id
  into v_trial_charge, v_price_basis, v_plan_provider_id
  from public.meal_plans mp
  where mp.id = new.plan_id and mp.is_active = true;

  if not found or v_plan_provider_id is distinct from new.provider_id then
    raise exception 'Please select an active meal plan from this provider';
  end if;
  if v_trial_charge is null then
    raise exception 'The provider has not configured this trial duration yet';
  end if;

  new.estimated_trial_amount := round(
    v_trial_charge * case when v_price_basis ilike '%per person%' then new.people_count else 1 end,
    2
  );
  return new;
end;
$$;

drop trigger if exists trial_booking_amount_from_provider_charge on public.trial_bookings;
create trigger trial_booking_amount_from_provider_charge
before insert or update of plan_id, trial_days, people_count
on public.trial_bookings
for each row execute function public.set_trial_booking_amount_from_provider_charge();

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  plan_id uuid not null references public.meal_plans(id),
  start_date date not null,
  end_date date not null,
  next_renewal_date date,
  status text not null default 'pending' check (status in ('pending','active','paused','cancelled','expired')),
  payment_status text not null default 'not_paid',
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists subscriptions_customer_idx on public.subscriptions(customer_id, status);
create index if not exists subscriptions_provider_idx on public.subscriptions(provider_id, status);

create table if not exists public.provider_reviews (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  booking_id uuid not null references public.trial_bookings(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 8 and 500),
  created_at timestamptz not null default now(),
  unique(provider_id, customer_id),
  unique(booking_id)
);
create index if not exists provider_reviews_provider_idx on public.provider_reviews(provider_id, created_at desc);

create table if not exists public.provider_favorites (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(customer_id, provider_id)
);

create table if not exists public.provider_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','investigating','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- Every new account starts as a customer. Provider metadata creates an application only;
-- it does not grant provider privileges. Admin must approve it separately.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles(id, full_name, phone, role)
  values (new.id, coalesce(nullif(left(meta->>'full_name',80),''),'New customer'), nullif(left(meta->>'phone',20),''), 'customer')
  on conflict (id) do nothing;
  if meta->>'requested_role' = 'provider' then
    if coalesce(meta->>'business_name','') = '' or coalesce(meta->>'locality','') = '' or coalesce(meta->>'city','') = '' or coalesce(meta->>'pincode','') !~ '^[0-9]{6}$' then
      raise exception 'Provider application details are incomplete';
    end if;
    insert into public.provider_applications(user_id,business_name,provider_type,locality,city,pincode,description)
    values (
      new.id,
      coalesce(nullif(left(meta->>'business_name',100),''),'Provider application'),
      case when meta->>'provider_type' = 'home_cook' then 'home_cook'::public.provider_type else 'tiffin_service'::public.provider_type end,
      coalesce(nullif(left(meta->>'locality',80),''),'Not provided'),
      coalesce(nullif(left(meta->>'city',80),''),'Not provided'),
      case when meta->>'pincode' ~ '^[0-9]{6}$' then meta->>'pincode' else '000000' end,
      left(meta->>'description',1000)
    ) on conflict (user_id) do nothing;
  end if;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Existing customer accounts can submit a provider application without creating a second account.
-- The function is SECURITY DEFINER so the client does not need direct INSERT permission.
create or replace function public.submit_provider_application(
  p_business_name text,
  p_provider_type public.provider_type,
  p_locality text,
  p_city text,
  p_pincode text,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_application_id uuid;
begin
  if v_user_id is null then raise exception 'Please log in first'; end if;
  if p_business_name is null or char_length(trim(p_business_name)) not between 2 and 100
     or p_locality is null or char_length(trim(p_locality)) not between 2 and 80
     or p_city is null or char_length(trim(p_city)) not between 2 and 80
     or p_pincode is null or trim(p_pincode) !~ '^[0-9]{6}$'
     or (p_description is not null and char_length(p_description) > 1000) then
    raise exception 'Please provide valid provider application details';
  end if;
  if p_provider_type not in ('tiffin_service'::public.provider_type, 'home_cook'::public.provider_type) then
    raise exception 'Invalid provider type';
  end if;
  select role into v_role from public.profiles where id = v_user_id;
  if v_role is distinct from 'customer'::public.user_role then
    raise exception 'Only customer accounts can submit a provider application';
  end if;
  if exists (select 1 from public.provider_applications where user_id = v_user_id) then
    raise exception 'You already have a provider application';
  end if;
  insert into public.provider_applications(user_id,business_name,provider_type,locality,city,pincode,description)
  values (v_user_id,trim(p_business_name),p_provider_type,trim(p_locality),trim(p_city),trim(p_pincode),nullif(trim(p_description),''))
  returning id into v_application_id;
  return v_application_id;
end; $$;

-- Admin-only provider application review. Approval is the only public workflow that can grant provider role.
create or replace function public.review_provider_application(p_application_id uuid, p_decision text, p_admin_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare app public.provider_applications%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select * into app from public.provider_applications where id = p_application_id for update;
  if not found then raise exception 'Application not found'; end if;
  update public.provider_applications set status = p_decision, admin_note = left(p_admin_note,500), reviewed_by = auth.uid(), reviewed_at = now() where id = p_application_id;
  if p_decision = 'approved' then
    update public.profiles set role = 'provider' where id = app.user_id;
    update public.providers set is_approved = true, is_verified = true where owner_id = app.user_id;
  else
    update public.profiles set role = 'customer' where id = app.user_id;
    update public.providers set is_approved = false, is_verified = false where owner_id = app.user_id;
  end if;
end; $$;

create or replace function public.provider_respond_to_booking(p_booking_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.trial_bookings%rowtype;
begin
  if p_status not in ('accepted','rejected','completed','cancelled') then raise exception 'Invalid booking status'; end if;
  select * into b from public.trial_bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if not public.is_admin() and not exists(select 1 from public.providers p where p.id = b.provider_id and p.owner_id = auth.uid() and (select role from public.profiles where id = auth.uid()) = 'provider') then raise exception 'Not authorized'; end if;
  if p_status in ('accepted','rejected') and b.status <> 'requested' then raise exception 'Only requested bookings can be accepted or rejected'; end if;
  if p_status = 'completed' and b.status <> 'accepted' then raise exception 'Only accepted bookings can be completed'; end if;
  update public.trial_bookings set status = p_status::public.booking_status where id = p_booking_id;
end; $$;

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

alter table public.profiles enable row level security;
alter table public.provider_applications enable row level security;
alter table public.providers enable row level security;
alter table public.meal_plans enable row level security;
alter table public.trial_bookings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.provider_reviews enable row level security;
alter table public.provider_favorites enable row level security;
alter table public.provider_reports enable row level security;

-- Remove policies from the earlier prototype schema. PostgreSQL combines permissive
-- policies with OR, so leaving an older broad policy would weaken the new rules.
drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists approved_providers_public_read on public.providers;
drop policy if exists public_read_active_plans on public.meal_plans;
drop policy if exists provider_manage_plans on public.meal_plans;
drop policy if exists booking_read_participants on public.trial_bookings;
drop policy if exists customer_create_booking on public.trial_bookings;
drop policy if exists provider_update_booking on public.trial_bookings;
drop policy if exists subscription_read_participants on public.subscriptions;
drop policy if exists customer_create_subscription on public.subscriptions;
drop policy if exists customer_update_subscription on public.subscriptions;
drop policy if exists verified_customer_review_insert on public.provider_reviews;
drop policy if exists review_admin_delete on public.provider_reviews;
drop policy if exists favorites_own_rows on public.provider_favorites;
drop policy if exists reports_read_reporter_admin on public.provider_reports;
drop policy if exists reports_insert_authenticated on public.provider_reports;
drop policy if exists reports_admin_update on public.provider_reports;

-- Older prototype databases used a different default; all new pending subscriptions are unpaid.
alter table public.subscriptions alter column payment_status set default 'not_paid';

-- Remove broad defaults and grant only required operations/columns.
revoke all on public.profiles, public.provider_applications, public.providers, public.meal_plans, public.trial_bookings, public.subscriptions, public.provider_reviews, public.provider_favorites, public.provider_reports from anon, authenticated;
grant select on public.profiles to authenticated;
grant update(full_name, phone) on public.profiles to authenticated;
grant select on public.provider_applications to authenticated;
grant select (id,owner_id,name,provider_type,description,locality,city,pincode,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total,capacity_booked,is_verified,is_approved,created_at,updated_at,starting_price,price_basis) on public.providers to anon, authenticated;
grant select on public.meal_plans to anon, authenticated;
grant select (id,provider_id,rating,comment,created_at) on public.provider_reviews to anon, authenticated;
grant select on public.trial_bookings, public.subscriptions, public.provider_favorites, public.provider_reports to authenticated;
grant insert(owner_id,name,provider_type,description,phone,email,locality,city,pincode,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total,starting_price,price_basis) on public.providers to authenticated;
grant update(name,provider_type,description,phone,email,locality,city,pincode,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total,starting_price,price_basis,is_approved,is_verified) on public.providers to authenticated;
grant insert(provider_id,name,description,meals_per_day,price,period,price_basis,trial_price_1_day,trial_price_2_day,is_active) on public.meal_plans to authenticated;
grant update(name,description,meals_per_day,price,period,price_basis,trial_price_1_day,trial_price_2_day,is_active) on public.meal_plans to authenticated;
grant delete on public.meal_plans to authenticated;
grant insert(customer_id,provider_id,plan_id,trial_days,meal_type,preferred_start_date,customer_name,customer_phone,people_count,notes) on public.trial_bookings to authenticated;
revoke insert (estimated_trial_amount) on public.trial_bookings from authenticated;
grant insert(customer_id,provider_id,plan_id,start_date,end_date,next_renewal_date) on public.subscriptions to authenticated;
grant insert(provider_id,customer_id,booking_id,rating,comment) on public.provider_reviews to authenticated;
grant insert(customer_id,provider_id) on public.provider_favorites to authenticated;
grant delete on public.provider_favorites to authenticated;
grant insert(reporter_id,provider_id,reason,details) on public.provider_reports to authenticated;
grant update(status) on public.provider_reports to authenticated;
revoke execute on function public.submit_provider_application(text,public.provider_type,text,text,text,text) from public, anon;
revoke execute on function public.review_provider_application(uuid,text,text) from public, anon;
revoke execute on function public.provider_respond_to_booking(uuid,text) from public, anon;
revoke execute on function public.update_subscription_status(uuid,text) from public, anon;
grant execute on function public.submit_provider_application(text,public.provider_type,text,text,text,text) to authenticated;
grant execute on function public.review_provider_application(uuid,text,text) to authenticated;
grant execute on function public.provider_respond_to_booking(uuid,text) to authenticated;
grant execute on function public.update_subscription_status(uuid,text) to authenticated;

-- Profiles: role cannot be updated through the client because only full_name/phone columns are granted.
drop policy if exists profiles_read_self_admin on public.profiles;
create policy profiles_read_self_admin on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Provider applications: users can read their own application; only the trigger inserts and admin RPC updates.
drop policy if exists provider_application_read_owner_admin on public.provider_applications;
create policy provider_application_read_owner_admin on public.provider_applications for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists provider_application_admin_update on public.provider_applications;
create policy provider_application_admin_update on public.provider_applications for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Approved provider listings are public; only approved provider accounts can create/manage their own.
drop policy if exists providers_public_or_owner_read on public.providers;
create policy providers_public_or_owner_read on public.providers for select to anon, authenticated using ((is_approved = true and is_verified = true) or owner_id = auth.uid() or public.is_admin());
drop policy if exists providers_owner_insert on public.providers;
create policy providers_owner_insert on public.providers for insert to authenticated with check (owner_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'provider') and is_approved = true and is_verified = true);
drop policy if exists providers_owner_update on public.providers;
create policy providers_owner_update on public.providers for update to authenticated using ((owner_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'provider')) or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
drop policy if exists providers_owner_delete on public.providers;
create policy providers_owner_delete on public.providers for delete to authenticated using ((owner_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'provider')) or public.is_admin());

-- Active plans are public only for approved providers; provider owners manage their own.
drop policy if exists meal_plans_read_active_approved on public.meal_plans;
create policy meal_plans_read_active_approved on public.meal_plans for select to anon, authenticated using ((is_active and exists(select 1 from public.providers p where p.id = provider_id and p.is_approved and p.is_verified)) or exists(select 1 from public.providers p where p.id = provider_id and (p.owner_id = auth.uid() or public.is_admin())));
drop policy if exists meal_plans_owner_manage on public.meal_plans;
create policy meal_plans_owner_manage on public.meal_plans for all to authenticated using (exists(select 1 from public.providers p where p.id = provider_id and ((p.owner_id = auth.uid() and exists(select 1 from public.profiles me where me.id = auth.uid() and me.role = 'provider')) or public.is_admin()))) with check (exists(select 1 from public.providers p where p.id = provider_id and ((p.owner_id = auth.uid() and exists(select 1 from public.profiles me where me.id = auth.uid() and me.role = 'provider')) or public.is_admin())));

-- Customers can create requests only for approved providers. They cannot directly alter status.
drop policy if exists bookings_participant_read on public.trial_bookings;
create policy bookings_participant_read on public.trial_bookings for select to authenticated using (customer_id = auth.uid() or exists(select 1 from public.providers p where p.id = provider_id and p.owner_id = auth.uid() and exists(select 1 from public.profiles me where me.id = auth.uid() and me.role = 'provider')) or public.is_admin());
drop policy if exists bookings_customer_insert on public.trial_bookings;
create policy bookings_customer_insert on public.trial_bookings for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer') and status = 'requested' and exists(select 1 from public.providers p where p.id = provider_id and p.is_approved and p.is_verified and p.is_available) and (plan_id is null or exists(select 1 from public.meal_plans mp where mp.id = trial_bookings.plan_id and mp.provider_id = trial_bookings.provider_id and mp.is_active)));

-- Subscription creation is pending only; status changes go through the guarded RPC.
drop policy if exists subscriptions_participant_read on public.subscriptions;
create policy subscriptions_participant_read on public.subscriptions for select to authenticated using (customer_id = auth.uid() or exists(select 1 from public.providers p where p.id = provider_id and p.owner_id = auth.uid() and exists(select 1 from public.profiles me where me.id = auth.uid() and me.role = 'provider')) or public.is_admin());
drop policy if exists subscriptions_customer_insert on public.subscriptions;
create policy subscriptions_customer_insert on public.subscriptions for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer') and status = 'pending' and payment_status = 'not_paid' and exists(select 1 from public.providers p where p.id = provider_id and p.is_approved and p.is_verified) and exists(select 1 from public.meal_plans mp where mp.id = subscriptions.plan_id and mp.provider_id = subscriptions.provider_id and mp.is_active));

-- Reviews require a completed trial owned by the authenticated customer.
drop policy if exists reviews_public_read on public.provider_reviews;
create policy reviews_public_read on public.provider_reviews for select to anon, authenticated using (true);
drop policy if exists reviews_verified_insert on public.provider_reviews;
create policy reviews_verified_insert on public.provider_reviews for insert to authenticated with check (customer_id = auth.uid() and exists(select 1 from public.trial_bookings b where b.id = provider_reviews.booking_id and b.provider_id = provider_reviews.provider_id and b.customer_id = auth.uid() and b.status = 'completed'));

-- Customer-owned favorites.
drop policy if exists favorites_owner_all on public.provider_favorites;
create policy favorites_owner_all on public.provider_favorites for all to authenticated using (customer_id = auth.uid()) with check (customer_id = auth.uid());

-- Customers submit reports; only reporter/admin can read; only admin can change status.
drop policy if exists reports_read_owner_admin on public.provider_reports;
create policy reports_read_owner_admin on public.provider_reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists reports_customer_insert on public.provider_reports;
create policy reports_customer_insert on public.provider_reports for insert to authenticated with check (reporter_id = auth.uid() and exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'customer'));
drop policy if exists reports_admin_update on public.provider_reports;
create policy reports_admin_update on public.provider_reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public roles need read-only schema access. Never add a service-role key to browser variables.
grant usage on schema public to anon, authenticated;
