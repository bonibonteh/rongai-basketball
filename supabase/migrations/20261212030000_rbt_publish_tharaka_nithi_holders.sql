-- Party affiliation "reported": supplied by League administration, shown publicly with a clear "official confirmation pending" label.
alter table public.county_leaders drop constraint if exists county_leaders_party_status_check;
alter table public.county_leaders add constraint county_leaders_party_status_check check (party_status in ('pending','reported','confirmed','independent'));

create or replace function public.county_leaders_pubphoto() returns trigger language plpgsql set search_path = public as $$
begin
  new.public_photo_path := case when new.photo_permission then new.photo_path end;
  new.public_party_id := case when new.party_status in ('confirmed','reported') then new.party_id end;
  if new.status in ('verified','published') and (tg_op = 'INSERT' or new.status is distinct from old.status) and new.source_url is null and new.document_path is null then
    raise exception 'A source link or an official document is required before a leader or candidate can be verified.' using errcode = 'RB400';
  end if;
  if new.status in ('verified','published') then new.verified_on := coalesce(new.verified_on, current_date); else new.verified_on := null; end if;
  return new;
end $$;

-- Publish the five Tharaka-Nithi office holders supplied by the League administration, and their two parties.
-- The aspirant (Hon. Jonah Nkari) stays a draft until his candidacy and party have a traceable source.
alter table public.county_leaders disable trigger county_leaders_workflow;
alter table public.county_leaders disable trigger county_leaders_pubphoto;
alter table public.political_parties disable trigger political_parties_workflow;
update public.political_parties set status = 'published', published_at = now() where abbreviation in ('UDA','TSP') and status = 'draft';
update public.county_leaders set status = 'published', published_at = now(), party_status = 'reported', public_party_id = party_id, verified_on = null
 where county_code = 13 and leader_type = 'office_holder' and status = 'draft' and uploaded_by_name = 'System: initial data';
alter table public.county_leaders enable trigger county_leaders_workflow;
alter table public.county_leaders enable trigger county_leaders_pubphoto;
alter table public.political_parties enable trigger political_parties_workflow;
