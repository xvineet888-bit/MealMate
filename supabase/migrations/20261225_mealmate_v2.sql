-- Additive upgrade. Run after all earlier migrations on a staging database first.
begin;
alter table public.providers add column if not exists image_url text;
alter table public.providers add column if not exists gallery_urls text[] not null default '{}';
grant select(image_url,gallery_urls) on public.providers to anon,authenticated;
grant insert(image_url,gallery_urls),update(image_url,gallery_urls) on public.providers to authenticated;

-- Public reviews follow listing visibility; unpublishing a listing hides its reviews.
drop policy if exists reviews_public_read on public.provider_reviews;
create policy reviews_public_read on public.provider_reviews for select to anon,authenticated using(
 exists(select 1 from public.providers p where p.id=provider_id and ((p.is_approved and p.is_verified) or p.owner_id=auth.uid() or public.is_admin()))
);
-- Public ratings expose aggregate data only, not reviewer identities.
create or replace function public.provider_rating_summary()
returns table(provider_id uuid, avg_rating numeric, review_count bigint)
language sql stable security definer set search_path='' as $$
 select r.provider_id,round(avg(r.rating),1),count(*) from public.provider_reviews r
 join public.providers p on p.id=r.provider_id
 where p.is_approved and p.is_verified and p.is_available group by r.provider_id
$$;
revoke all on function public.provider_rating_summary() from public;
grant execute on function public.provider_rating_summary() to anon,authenticated;

-- Historical rows cannot be reliably backfilled with their original price.
alter table public.subscriptions add column if not exists agreed_price numeric(10,2);
alter table public.subscriptions add column if not exists agreed_period text;
alter table public.subscriptions add column if not exists agreed_plan_name text;
create or replace function public.snapshot_subscription() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.meal_plans%rowtype;
begin
 select * into p from public.meal_plans where id=new.plan_id and provider_id=new.provider_id and is_active;
 if not found or not exists(select 1 from public.providers where id=new.provider_id and is_available and is_verified and is_approved) then raise exception 'Plan unavailable'; end if;
 if new.start_date < current_date then raise exception 'Start date cannot be in the past'; end if;
 new.agreed_price:=p.price; new.agreed_period:=p.period; new.agreed_plan_name:=p.name;
 new.end_date:=case p.period when 'day' then new.start_date when 'month' then (new.start_date + interval '1 month' - interval '1 day')::date else (new.start_date + interval '1 year' - interval '1 day')::date end;
 new.next_renewal_date:=new.end_date+1;
 return new;
end $$;
drop trigger if exists snapshot_subscription on public.subscriptions;
create trigger snapshot_subscription before insert on public.subscriptions for each row execute function public.snapshot_subscription();

-- Atomic listing + plan edits; invoker permissions and RLS still apply.
create or replace function public.save_provider_listing(p_id uuid,p_plan_id uuid,p_listing jsonb,p_plan jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare l public.providers%rowtype; m public.meal_plans%rowtype; v_id uuid; v_plan uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='provider') then raise exception 'Provider access required'; end if;
 l:=jsonb_populate_record(null::public.providers,p_listing);
 m:=jsonb_populate_record(null::public.meal_plans,p_plan);
 if p_id is null then
  insert into public.providers(owner_id,name,provider_type,locality,city,pincode,description,starting_price,price_basis,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total)
  values(auth.uid(),l.name,l.provider_type,l.locality,l.city,l.pincode,l.description,l.starting_price,l.price_basis,l.cuisine,l.meal_types,l.menu,l.timings,l.delivery_available,l.is_available,l.capacity_total) returning id into v_id;
 else
  update public.providers set name=l.name,provider_type=l.provider_type,locality=l.locality,city=l.city,pincode=l.pincode,description=l.description,starting_price=l.starting_price,price_basis=l.price_basis,cuisine=l.cuisine,meal_types=l.meal_types,menu=l.menu,timings=l.timings,delivery_available=l.delivery_available,is_available=l.is_available,capacity_total=l.capacity_total where id=p_id and owner_id=auth.uid() returning id into v_id;
  if v_id is null then raise exception 'Listing not owned by you'; end if;
 end if;
 if p_plan_id is null then
  insert into public.meal_plans(provider_id,name,description,meals_per_day,price,period,price_basis,trial_price_1_day,trial_price_2_day,is_active)
  values(v_id,m.name,m.description,m.meals_per_day,m.price,m.period,m.price_basis,m.trial_price_1_day,m.trial_price_2_day,m.is_active);
 else
  update public.meal_plans set name=m.name,description=m.description,meals_per_day=m.meals_per_day,price=m.price,period=m.period,price_basis=m.price_basis,trial_price_1_day=m.trial_price_1_day,trial_price_2_day=m.trial_price_2_day,is_active=m.is_active where id=p_plan_id and provider_id=v_id returning id into v_plan;
  if v_plan is null then raise exception 'Plan not owned by this listing'; end if;
 end if;
 return v_id;
end $$;
revoke all on function public.save_provider_listing(uuid,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.save_provider_listing(uuid,uuid,jsonb,jsonb) to authenticated;

-- Dated menus and customer requests. Nobody can impersonate another participant.
create table if not exists public.daily_menus(
 provider_id uuid not null references public.providers(id) on delete cascade,
 meal_date date not null, menu text not null check(length(menu) between 2 and 1000),
 primary key(provider_id,meal_date)
);
alter table public.daily_menus enable row level security;
revoke all on public.daily_menus from anon,authenticated;
grant select on public.daily_menus to anon,authenticated;
grant insert,update,delete on public.daily_menus to authenticated;
drop policy if exists menu_read on public.daily_menus;
create policy menu_read on public.daily_menus for select using(exists(select 1 from public.providers p where p.id=provider_id and ((p.is_approved and p.is_verified and p.is_available) or p.owner_id=auth.uid() or public.is_admin())));
drop policy if exists menu_manage on public.daily_menus;
create policy menu_manage on public.daily_menus for all to authenticated using(exists(select 1 from public.providers p join public.profiles u on u.id=p.owner_id where p.id=provider_id and p.owner_id=auth.uid() and u.role='provider')) with check(exists(select 1 from public.providers p join public.profiles u on u.id=p.owner_id where p.id=provider_id and p.owner_id=auth.uid() and u.role='provider'));

create table if not exists public.meal_change_requests(
 id uuid primary key default gen_random_uuid(), subscription_id uuid not null references public.subscriptions(id) on delete cascade,
 meal_date date not null, new_date date, kind text not null check(kind in ('skip','reschedule')),
 status text not null default 'requested' check(status in ('requested','accepted','rejected')),
 created_at timestamptz not null default now(), unique(subscription_id,meal_date),
 check((kind='skip' and new_date is null) or (kind='reschedule' and new_date is not null and new_date<>meal_date))
);
alter table public.meal_change_requests enable row level security;
revoke all on public.meal_change_requests from anon,authenticated;
grant select on public.meal_change_requests to authenticated;
grant insert(subscription_id,meal_date,new_date,kind) on public.meal_change_requests to authenticated;
grant update(status) on public.meal_change_requests to authenticated;
drop policy if exists meal_change_read on public.meal_change_requests;
create policy meal_change_read on public.meal_change_requests for select to authenticated using(exists(select 1 from public.subscriptions s where s.id=subscription_id));
drop policy if exists meal_change_insert on public.meal_change_requests;
create policy meal_change_insert on public.meal_change_requests for insert to authenticated with check(status='requested' and meal_date>=current_date and exists(select 1 from public.subscriptions s where s.id=subscription_id and s.customer_id=auth.uid() and s.status='active' and meal_date between s.start_date and s.end_date and (new_date is null or (new_date>=current_date and new_date between s.start_date and s.end_date))));
drop policy if exists meal_change_response on public.meal_change_requests;
create policy meal_change_response on public.meal_change_requests for update to authenticated using(status='requested' and exists(select 1 from public.subscriptions s join public.providers p on p.id=s.provider_id join public.profiles u on u.id=p.owner_id where s.id=subscription_id and p.owner_id=auth.uid() and u.role='provider')) with check(status in ('accepted','rejected') and exists(select 1 from public.subscriptions s join public.providers p on p.id=s.provider_id join public.profiles u on u.id=p.owner_id where s.id=subscription_id and p.owner_id=auth.uid() and u.role='provider'));

-- Public food photos only. Files are immutable and uploads are limited by owner folder and MIME size.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('provider-photos','provider-photos',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists provider_photo_upload on storage.objects;
create policy provider_photo_upload on storage.objects for insert to authenticated with check(bucket_id='provider-photos' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.profiles where id=auth.uid() and role='provider'));

-- Admin audit records are written by triggers, never by client inserts.
create table if not exists public.admin_audit(
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null,
 action text not null,target_id uuid not null,created_at timestamptz not null default now()
);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon,authenticated;
grant select on public.admin_audit to authenticated;
drop policy if exists audit_admin_read on public.admin_audit;
create policy audit_admin_read on public.admin_audit for select to authenticated using(public.is_admin());
create or replace function public.record_admin_action() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() and auth.uid() is not null then
 insert into public.admin_audit(actor_id,action,target_id) values(auth.uid(),tg_table_name||' updated',new.id);
 end if;
 return new;
end $$;
drop trigger if exists audit_listing on public.providers;
create trigger audit_listing after update of is_approved,is_verified on public.providers for each row execute function public.record_admin_action();
drop trigger if exists audit_application on public.provider_applications;
create trigger audit_application after update of status on public.provider_applications for each row execute function public.record_admin_action();
drop trigger if exists audit_report on public.provider_reports;
create trigger audit_report after update of status on public.provider_reports for each row execute function public.record_admin_action();
drop trigger if exists audit_booking on public.trial_bookings;
create trigger audit_booking after update of status on public.trial_bookings for each row execute function public.record_admin_action();

-- Preserve existing customer/provider/admin ownership rules and constrain transitions.
create or replace function public.provider_respond_to_booking(p_booking_id uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare b public.trial_bookings%rowtype; cap integer; occupied integer;
begin
 select * into b from public.trial_bookings where id=p_booking_id for update;
 if not found or auth.uid() is null then raise exception 'Booking unavailable'; end if;
 if not (public.is_admin() or exists(select 1 from public.providers p join public.profiles u on u.id=p.owner_id where p.id=b.provider_id and p.owner_id=auth.uid() and u.role='provider') or (b.customer_id=auth.uid() and p_status='cancelled')) then raise exception 'Not authorized'; end if;
 if p_status is null or not ((b.status='requested' and p_status in ('accepted','rejected','cancelled')) or (b.status='accepted' and p_status in ('completed','cancelled'))) then raise exception 'Invalid status transition'; end if;
 if p_status='accepted' then
   -- Serialize acceptance on the listing and count overlapping accepted trials and active subscriptions.
   select capacity_total into cap from public.providers where id=b.provider_id and is_available and is_verified and is_approved for update;
   if not found then raise exception 'Listing is unavailable'; end if;
   if b.preferred_start_date<current_date then raise exception 'Trial date has passed'; end if;
   if cap is not null then
     select count(*) into occupied from (
       select customer_id from public.trial_bookings where provider_id=b.provider_id and status='accepted' and id<>b.id
       and preferred_start_date<=b.preferred_start_date+b.trial_days-1 and preferred_start_date+trial_days-1>=b.preferred_start_date
       union
       select customer_id from public.subscriptions where provider_id=b.provider_id and status='active'
       and start_date<=b.preferred_start_date+b.trial_days-1 and end_date>=b.preferred_start_date
     ) as customers where customer_id<>b.customer_id;
     if occupied>=cap then raise exception 'Listing capacity reached for this trial window'; end if;
   end if;
 end if;
 update public.trial_bookings set status=p_status::public.booking_status where id=p_booking_id;
end $$;
revoke all on function public.provider_respond_to_booking(uuid,text) from public,anon;
grant execute on function public.provider_respond_to_booking(uuid,text) to authenticated;
commit;
