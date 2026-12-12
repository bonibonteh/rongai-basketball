-- Leadership directory: office holders, 2027 aspirants, political parties with verified affiliation.
-- Informational only: no ranking, no endorsement. Everything stays unpublished until verified.

create table if not exists public.political_parties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 120),
  abbreviation text not null check (char_length(btrim(abbreviation)) between 2 and 20),
  logo_path text check (logo_path is null or char_length(logo_path) <= 200),
  website_url text check (website_url is null or website_url ~ '^https://'),
  source text not null check (char_length(btrim(source)) between 3 and 300), source_year int check (source_year between 1900 and 2100),
  coverage text not null default 'National' check (char_length(btrim(coverage)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','verified','published')),
  uploaded_by uuid default auth.uid(), uploaded_by_name text, verified_by uuid, verified_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

alter table public.county_leaders
  add column if not exists leader_type text not null default 'office_holder' check (leader_type in ('office_holder','aspirant')),
  add column if not exists office_level text not null default 'Other' check (office_level in ('Governor','Senator','Woman Representative','Member of Parliament','Member of County Assembly','Other')),
  add column if not exists term_status text not null default 'current' check (term_status in ('current','former')),
  add column if not exists election_year int check (election_year is null or election_year between 1960 and 2100),
  add column if not exists ward text check (ward is null or char_length(btrim(ward)) between 2 and 80),
  add column if not exists party_id uuid references public.political_parties(id),
  add column if not exists party_status text not null default 'pending' check (party_status in ('pending','confirmed','independent')),
  add column if not exists party_source text check (party_source is null or char_length(party_source) <= 300),
  add column if not exists party_source_url text check (party_source_url is null or party_source_url ~ '^https://'),
  add column if not exists party_verified_at date,
  add column if not exists previous_parties text check (previous_parties is null or char_length(previous_parties) <= 500),
  add column if not exists responsibilities text check (responsibilities is null or char_length(responsibilities) <= 2000),
  add column if not exists public_statements text check (public_statements is null or char_length(public_statements) <= 3000),
  add column if not exists source_url text check (source_url is null or source_url ~ '^https://'),
  add column if not exists document_path text check (document_path is null or char_length(document_path) <= 200),
  add column if not exists verified_on date,
  add column if not exists public_party_id uuid references public.political_parties(id);
alter table public.county_leaders drop constraint if exists county_leaders_party_confirmed_chk;
alter table public.county_leaders add constraint county_leaders_party_confirmed_chk
  check (party_status <> 'confirmed' or (party_id is not null and party_source is not null and party_verified_at is not null));
alter table public.county_leaders drop constraint if exists county_leaders_aspirant_year_chk;
alter table public.county_leaders add constraint county_leaders_aspirant_year_chk check (leader_type <> 'aspirant' or election_year is not null);

-- Workflow guard: derived/verification-date columns do not count as "details changed".
create or replace function public.county_workflow_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare v_changed boolean; v_skip text[] := array['status','verified_by','verified_at','published_at','updated_at','verified_on','public_photo_path','public_party_id'];
begin
  if tg_op = 'INSERT' then
    if not public.rbt_has_perm('content.manage') then raise exception 'You cannot add county information.' using errcode = 'RB403'; end if;
    new.status := coalesce(new.status, 'draft');
    if new.status in ('verified','published') and not public.rbt_has_perm('content.publish') then
      raise exception 'Only a publisher can verify or publish information.' using errcode = 'RB403';
    end if;
    new.uploaded_by := auth.uid();
    new.uploaded_by_name := (select coalesce(display_name, full_name) from public.profiles where id = auth.uid());
    new.created_at := now(); new.updated_at := now();
    if new.status = 'published' then new.verified_by := auth.uid(); new.verified_at := now(); new.published_at := now(); end if;
    return new;
  end if;
  if not public.rbt_has_perm('content.manage') then raise exception 'You cannot edit county information.' using errcode = 'RB403'; end if;
  new.uploaded_by := old.uploaded_by; new.uploaded_by_name := old.uploaded_by_name; new.created_at := old.created_at;
  new.updated_at := now();
  v_changed := (to_jsonb(new) - v_skip) is distinct from (to_jsonb(old) - v_skip);
  if new.status is distinct from old.status then
    if new.status = 'pending' and old.status = 'draft' then null;
    elsif new.status = 'draft' then
      if old.status in ('verified','published') and not public.rbt_has_perm('content.publish') then raise exception 'Only a publisher can withdraw verified or published information.' using errcode = 'RB403'; end if;
    elsif new.status = 'verified' and old.status = 'pending' and public.rbt_has_perm('content.publish') then
      new.verified_by := auth.uid(); new.verified_at := now();
    elsif new.status = 'published' and old.status = 'verified' and public.rbt_has_perm('content.publish') then
      new.published_at := now();
    else
      raise exception 'That status change is not allowed. Order: draft, pending verification, verified, published.' using errcode = 'RB409';
    end if;
    if v_changed then raise exception 'Change the status and the details in separate steps.' using errcode = 'RB409'; end if;
  elsif v_changed and old.status in ('verified','published','pending') then
    new.status := 'draft'; new.verified_by := null; new.verified_at := null; new.published_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.county_workflow_guard() from public, anon, authenticated;

-- Leader rules: a traceable source is needed to verify; derived public fields; verification date.
create or replace function public.county_leaders_pubphoto() returns trigger language plpgsql set search_path = public as $$
begin
  new.public_photo_path := case when new.photo_permission then new.photo_path end;
  new.public_party_id := case when new.party_status = 'confirmed' then new.party_id end;
  if new.status in ('verified','published') and new.source_url is null and new.document_path is null then
    raise exception 'A source link or an official document is required before a leader or candidate can be verified.' using errcode = 'RB400';
  end if;
  if new.status in ('verified','published') then new.verified_on := coalesce(new.verified_on, current_date); else new.verified_on := null; end if;
  return new;
end $$;
revoke execute on function public.county_leaders_pubphoto() from public, anon, authenticated;

-- Parties use the same workflow and RLS as the other county content.
do $$ declare t text := 'political_parties'; begin
  execute format('drop trigger if exists %1$s_workflow on public.%1$s', t);
  execute format('create trigger %1$s_workflow before insert or update on public.%1$s for each row execute function public.county_workflow_guard()', t);
  execute format('alter table public.%s enable row level security', t);
  execute format('revoke all on public.%s from anon, authenticated', t);
  execute format('drop policy if exists %1$s_public_read on public.%1$s', t);
  execute format('create policy %1$s_public_read on public.%1$s for select to anon, authenticated using (status = ''published'')', t);
  execute format('create policy %1$s_staff_read on public.%1$s for select to authenticated using (public.rbt_has_perm(''content.manage'') or public.rbt_has_perm(''content.publish''))', t);
  execute format('create policy %1$s_staff_ins on public.%1$s for insert to authenticated with check (public.rbt_has_perm(''content.manage''))', t);
  execute format('create policy %1$s_staff_upd on public.%1$s for update to authenticated using (public.rbt_has_perm(''content.manage'')) with check (public.rbt_has_perm(''content.manage''))', t);
  execute format('create policy %1$s_staff_del on public.%1$s for delete to authenticated using (public.rbt_has_perm(''content.manage'') and (status = ''draft'' or public.rbt_has_perm(''content.publish'')))', t);
  execute format('grant select, insert, update, delete on public.%s to authenticated', t);
end $$;
grant select (id, name, abbreviation, logo_path, website_url, source, source_year, status) on public.political_parties to anon;
-- Public leader columns (no internal review columns, no unconfirmed party id, photo only with permission).
revoke select on public.county_leaders from anon;
grant select (id, county_code, constituency, ward, full_name, position, office_level, leader_type, term_status, election_year, public_photo_path, public_party_id, party_status, party_verified_at, party_source, party_source_url, previous_parties,
  bio, responsibilities, public_statements, youth_contributions, initiatives, website_url, social_url, source, source_url, source_year, coverage, verified_on, updated_at, status) on public.county_leaders to anon;

-- Initial Tharaka-Nithi data (as supplied by League administration). Saved as DRAFT with party affiliation PENDING:
-- nothing here is public until an administrator confirms the sources and publishes it.
alter table public.county_leaders disable trigger county_leaders_workflow;
alter table public.political_parties disable trigger political_parties_workflow;
insert into public.political_parties(name, abbreviation, source, source_year, coverage, uploaded_by_name) values
  ('United Democratic Alliance','UDA','Supplied by League administration, Dec 2026; confirm against the Registrar of Political Parties',2026,'National','System: initial data'),
  ('The Service Party','TSP','Supplied by League administration, Dec 2026 (name expanded from the abbreviation TSP: confirm)',2026,'National','System: initial data')
on conflict (name) do nothing;
insert into public.county_leaders(county_code, full_name, position, office_level, constituency, leader_type, term_status, election_year, party_id, party_status, source, source_year, coverage, uploaded_by_name, bio)
select 13, v.n, v.p, v.l, v.c, 'office_holder', 'current', null, (select id from public.political_parties where abbreviation = v.a), 'pending',
  'Supplied by League administration, Dec 2026. Office held since the 2022 General Election: confirm against IEBC gazetted results and official county or Parliament of Kenya records.', 2022, v.cov, 'System: initial data',
  null
from (values
  ('Muthomi Njuki','Governor of Tharaka-Nithi','Governor',null,'UDA','County'),
  ('Mwenda Gataya (Mo Fire)','Senator, Tharaka-Nithi','Senator',null,'UDA','County'),
  ('Susan Ngugi Nduyo','Woman Representative, Tharaka-Nithi','Woman Representative',null,'TSP','County'),
  ('George Gitonga Murugara','Member of Parliament, Tharaka','Member of Parliament','Tharaka','UDA','Constituency'),
  ('Japhet Mbiuki','Member of Parliament, Maara','Member of Parliament','Maara','UDA','Constituency')
) as v(n,p,l,c,a,cov)
where not exists (select 1 from public.county_leaders x where x.county_code = 13 and x.full_name = v.n);
-- Aspirant awaiting verification: party NOT assigned.
insert into public.county_leaders(county_code, full_name, position, office_level, leader_type, term_status, election_year, party_status, source, source_year, coverage, uploaded_by_name, bio)
select 13, 'Hon. Jonah Nkari', 'Aspirant for Senator, Tharaka-Nithi', 'Senator', 'aspirant', 'current', 2027, 'pending',
  'Campaign poster supplied by League administration (undated). Party and formal candidacy not yet verified: do not publish until confirmed with an official source (IEBC, party announcement).', 2026, 'County', 'System: initial data',
  null
where not exists (select 1 from public.county_leaders x where x.county_code = 13 and x.full_name = 'Hon. Jonah Nkari');
alter table public.county_leaders enable trigger county_leaders_workflow;
alter table public.political_parties enable trigger political_parties_workflow;
