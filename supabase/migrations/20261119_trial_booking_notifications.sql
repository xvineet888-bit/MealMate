-- MealMate in-app notifications for trial booking activity.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('trial_request', 'trial_accepted', 'trial_rejected')),
  title text not null,
  message text not null,
  booking_id uuid references public.trial_bookings(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update(is_read) on public.notifications to authenticated;

create or replace function public.create_trial_booking_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_provider_name text;
begin
  if TG_OP = 'INSERT' then
    select p.owner_id, p.name
      into v_owner_id, v_provider_name
    from public.providers p
    where p.id = NEW.provider_id;

    if v_owner_id is not null then
      insert into public.notifications(user_id, type, title, message, booking_id)
      values (
        v_owner_id,
        'trial_request',
        'New trial request',
        'A customer has requested a ' || NEW.trial_days::text ||
          '-day trial for ' || coalesce(v_provider_name, 'your service') || '.',
        NEW.id
      );
    end if;

    return NEW;
  end if;

  if NEW.status is distinct from OLD.status
     and NEW.status in ('accepted'::public.booking_status, 'rejected'::public.booking_status) then
    insert into public.notifications(user_id, type, title, message, booking_id)
    values (
      NEW.customer_id,
      case when NEW.status = 'accepted'::public.booking_status
        then 'trial_accepted' else 'trial_rejected' end,
      case when NEW.status = 'accepted'::public.booking_status
        then 'Trial request accepted' else 'Trial request declined' end,
      case when NEW.status = 'accepted'::public.booking_status
        then 'Your trial request has been accepted by the provider.'
        else 'Your trial request was declined by the provider.' end,
      NEW.id
    );
  end if;

  return NEW;
end;
$$;

drop trigger if exists trial_booking_notifications on public.trial_bookings;
create trigger trial_booking_notifications
  after insert or update of status on public.trial_bookings
  for each row
  execute function public.create_trial_booking_notifications();

-- Enable live notification delivery in Supabase Realtime.
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then
    raise notice 'supabase_realtime publication was not found; enable Realtime for public.notifications in the Supabase dashboard.';
end;
$$;
