-- Replace the SECURITY DEFINER view with a derived column: the public photo path exists only when permission is recorded.
alter table public.county_leaders add column if not exists public_photo_path text;
create or replace function public.county_leaders_pubphoto() returns trigger language plpgsql set search_path = public as $$
begin
  new.public_photo_path := case when new.photo_permission then new.photo_path end;
  return new;
end $$;
drop trigger if exists county_leaders_pubphoto on public.county_leaders;
create trigger county_leaders_pubphoto before insert or update on public.county_leaders for each row execute function public.county_leaders_pubphoto();
update public.county_leaders set public_photo_path = case when photo_permission then photo_path end;
drop view if exists public.county_leaders_public;
grant select (id, county_code, constituency, full_name, position, public_photo_path, bio, youth_contributions, initiatives, website_url, social_url, source, source_year, coverage, status) on public.county_leaders to anon;
revoke execute on function public.county_workflow_guard() from public, anon, authenticated;
revoke execute on function public.county_leaders_pubphoto() from public, anon, authenticated;
