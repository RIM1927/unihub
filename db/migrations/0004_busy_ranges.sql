-- Slot computation must see every active booking for a business, but buyers must not read other
-- buyers' bookings. This function exposes only the occupied time ranges (no identities).
create or replace function app.busy_ranges(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts timestamptz, ends timestamptz, booking_id uuid)
language sql stable security definer set search_path = app, pg_temp as $$
  select lower(during), upper(during), id from app.bookings
   where business_id = p_business and status in ('pending_approval','confirmed')
     and during && tstzrange(p_from, p_to)
$$;
revoke all on function app.busy_ranges(uuid, timestamptz, timestamptz) from public;
grant execute on function app.busy_ranges(uuid, timestamptz, timestamptz) to unihub_app;

-- Keep listing rating aggregates in step with visible reviews.
create or replace function app.refresh_listing_rating() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare lid uuid;
begin
  lid := coalesce(new.listing_id, old.listing_id);
  if lid is not null then
    update app.listings l set
      rating_avg = (select round(avg(rating)::numeric, 2) from app.reviews r where r.listing_id = lid and not r.is_hidden),
      rating_count = (select count(*) from app.reviews r where r.listing_id = lid and not r.is_hidden)
    where l.id = lid;
  end if;
  return null;
end $$;
create trigger reviews_refresh_rating after insert or update or delete on app.reviews
  for each row execute function app.refresh_listing_rating();
