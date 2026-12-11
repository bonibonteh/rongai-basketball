-- KNOW YOUR COUNTY: civic information for Kenya's 47 counties.
-- Workflow DRAFT -> PENDING -> VERIFIED -> PUBLISHED, enforced in the database.
-- Editing needs content.manage; verifying and publishing need content.publish (the Director holds both).
-- No figures are seeded: only county names and IEBC codes. Every statistic is entered by an administrator with a source.

create table if not exists public.counties (
  code int primary key check (code between 1 and 47),
  name text not null unique,
  slug text not null unique
);
insert into public.counties(code, name, slug) values
 (1,'Mombasa','mombasa'),(2,'Kwale','kwale'),(3,'Kilifi','kilifi'),(4,'Tana River','tana-river'),(5,'Lamu','lamu'),(6,'Taita-Taveta','taita-taveta'),
 (7,'Garissa','garissa'),(8,'Wajir','wajir'),(9,'Mandera','mandera'),(10,'Marsabit','marsabit'),(11,'Isiolo','isiolo'),(12,'Meru','meru'),
 (13,'Tharaka-Nithi','tharaka-nithi'),(14,'Embu','embu'),(15,'Kitui','kitui'),(16,'Machakos','machakos'),(17,'Makueni','makueni'),(18,'Nyandarua','nyandarua'),
 (19,'Nyeri','nyeri'),(20,'Kirinyaga','kirinyaga'),(21,'Murang''a','muranga'),(22,'Kiambu','kiambu'),(23,'Turkana','turkana'),(24,'West Pokot','west-pokot'),
 (25,'Samburu','samburu'),(26,'Trans Nzoia','trans-nzoia'),(27,'Uasin Gishu','uasin-gishu'),(28,'Elgeyo-Marakwet','elgeyo-marakwet'),(29,'Nandi','nandi'),
 (30,'Baringo','baringo'),(31,'Laikipia','laikipia'),(32,'Nakuru','nakuru'),(33,'Narok','narok'),(34,'Kajiado','kajiado'),(35,'Kericho','kericho'),
 (36,'Bomet','bomet'),(37,'Kakamega','kakamega'),(38,'Vihiga','vihiga'),(39,'Bungoma','bungoma'),(40,'Busia','busia'),(41,'Siaya','siaya'),
 (42,'Kisumu','kisumu'),(43,'Homa Bay','homa-bay'),(44,'Migori','migori'),(45,'Kisii','kisii'),(46,'Nyamira','nyamira'),(47,'Nairobi City','nairobi-city')
on conflict (code) do nothing;

-- Columns every record carries
-- source, source_year, coverage, status, uploaded_by(+name), created_at, updated_at, verified_by, verified_at, published_at
create table if not exists public.county_profiles (
  county_code int primary key references public.counties(code),
  description text check (description is null or char_length(description) <= 3000),
  photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  population bigint check (population is null or population >= 0), population_year int check (population_year is null or population_year between 1900 and 2100),
  constituencies int check (constituencies is null or constituencies between 0 and 100),
  wards int check (wards is null or wards between 0 and 1000),
  polling_stations int check (polling_stations is null or polling_stations >= 0),
  registered_voters bigint check (registered_voters is null or registered_voters >= 0),
  other_info text check (other_info is null or char_length(other_info) <= 3000),
  source text not null check (char_length(btrim(source)) between 3 and 300), source_year int check (source_year between 1900 and 2100),
  coverage text not null default 'County' check (char_length(btrim(coverage)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','verified','published')),
  uploaded_by uuid default auth.uid(), uploaded_by_name text, verified_by uuid, verified_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.election_stats (
  id uuid primary key default gen_random_uuid(),
  county_code int not null references public.counties(code),
  constituency text check (constituency is null or char_length(btrim(constituency)) between 2 and 80),
  ward text check (ward is null or char_length(btrim(ward)) between 2 and 80),
  election_year int not null check (election_year between 1960 and 2100),
  election_type text not null default 'General Election' check (char_length(btrim(election_type)) between 3 and 60),
  registered_voters bigint check (registered_voters >= 0), votes_cast bigint check (votes_cast >= 0),
  valid_votes bigint check (valid_votes >= 0), rejected_votes bigint check (rejected_votes >= 0), polling_stations int check (polling_stations >= 0),
  document_path text check (document_path is null or char_length(document_path) <= 200), notes text check (notes is null or char_length(notes) <= 1000),
  source text not null check (char_length(btrim(source)) between 3 and 300), source_url text check (source_url is null or source_url ~ '^https://'),
  coverage text not null default 'County' check (char_length(btrim(coverage)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','verified','published')),
  uploaded_by uuid default auth.uid(), uploaded_by_name text, verified_by uuid, verified_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (votes_cast is null or registered_voters is null or votes_cast <= registered_voters),
  check (valid_votes is null or rejected_votes is null or votes_cast is null or valid_votes + rejected_votes <= votes_cast),
  check (ward is null or constituency is not null)
);
create unique index if not exists election_stats_uq on public.election_stats (county_code, election_year, election_type, coalesce(constituency,''), coalesce(ward,''));

create table if not exists public.county_leaders (
  id uuid primary key default gen_random_uuid(),
  county_code int not null references public.counties(code),
  constituency text check (constituency is null or char_length(btrim(constituency)) between 2 and 80),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  position text not null check (char_length(btrim(position)) between 2 and 120),
  photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  bio text check (bio is null or char_length(bio) <= 2000),
  youth_contributions text check (youth_contributions is null or char_length(youth_contributions) <= 2000),
  initiatives text check (initiatives is null or char_length(initiatives) <= 2000),
  website_url text check (website_url is null or website_url ~ '^https://'), social_url text check (social_url is null or social_url ~ '^https://'),
  photo_permission boolean not null default false,   -- explicit permission to show the photograph
  source text not null check (char_length(btrim(source)) between 3 and 300), source_year int check (source_year between 1900 and 2100),
  coverage text not null default 'County' check (char_length(btrim(coverage)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','verified','published')),
  uploaded_by uuid default auth.uid(), uploaded_by_name text, verified_by uuid, verified_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.county_impact (
  id uuid primary key default gen_random_uuid(),
  county_code int not null references public.counties(code),
  category text not null check (category in ('Youth empowerment','Sports development','Community project','Scholarships and education','Infrastructure','Employment and skills','Partnership')),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text check (description is null or char_length(description) <= 3000),
  project_date date, photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  document_path text check (document_path is null or char_length(document_path) <= 200),
  link_url text check (link_url is null or link_url ~ '^https://'),
  source text not null check (char_length(btrim(source)) between 3 and 300), source_year int check (source_year between 1900 and 2100),
  coverage text not null default 'County' check (char_length(btrim(coverage)) between 2 and 120),
  status text not null default 'draft' check (status in ('draft','pending','verified','published')),
  uploaded_by uuid default auth.uid(), uploaded_by_name text, verified_by uuid, verified_at timestamptz, published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists election_stats_county_ix on public.election_stats(county_code, status);
create index if not exists county_leaders_county_ix on public.county_leaders(county_code, status);
create index if not exists county_impact_county_ix on public.county_impact(county_code, status);

-- Workflow guard shared by all four content tables.
create or replace function public.county_workflow_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare v_changed boolean;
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
  -- UPDATE
  if not public.rbt_has_perm('content.manage') then raise exception 'You cannot edit county information.' using errcode = 'RB403'; end if;
  new.uploaded_by := old.uploaded_by; new.uploaded_by_name := old.uploaded_by_name; new.created_at := old.created_at;
  new.updated_at := now();
  v_changed := (to_jsonb(new) - array['status','verified_by','verified_at','published_at','updated_at'])
            is distinct from (to_jsonb(old) - array['status','verified_by','verified_at','published_at','updated_at']);
  if new.status is distinct from old.status then
    -- allowed moves: draft->pending (editor), pending->draft/verified/draft (publisher), verified->published/draft (publisher), published->draft (publisher), any->draft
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
    new.status := 'draft'; new.verified_by := null; new.verified_at := null; new.published_at := null;   -- edits need verifying again
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['county_profiles','election_stats','county_leaders','county_impact'] loop
    execute format('drop trigger if exists %1$s_workflow on public.%1$s', t);
    execute format('create trigger %1$s_workflow before insert or update on public.%1$s for each row execute function public.county_workflow_guard()', t);
    execute format('alter table public.%s enable row level security', t);
    execute format('revoke all on public.%s from anon, authenticated', t);
    execute format('drop policy if exists %1$s_public_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_staff_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_staff_write on public.%1$s', t);
    execute format('create policy %1$s_public_read on public.%1$s for select to anon, authenticated using (status = ''published'')', t);
    execute format('create policy %1$s_staff_read on public.%1$s for select to authenticated using (public.rbt_has_perm(''content.manage'') or public.rbt_has_perm(''content.publish''))', t);
    execute format('create policy %1$s_staff_ins on public.%1$s for insert to authenticated with check (public.rbt_has_perm(''content.manage''))', t);
    execute format('create policy %1$s_staff_upd on public.%1$s for update to authenticated using (public.rbt_has_perm(''content.manage'')) with check (public.rbt_has_perm(''content.manage''))', t);
    execute format('create policy %1$s_staff_del on public.%1$s for delete to authenticated using (public.rbt_has_perm(''content.manage'') and (status = ''draft'' or public.rbt_has_perm(''content.publish'')))', t);
    execute format('grant select, insert, update, delete on public.%s to authenticated', t);
  end loop;
end $$;
-- Public sees only published rows and never the uploader identity or the internal review columns.
grant select on public.counties to anon, authenticated;
grant select (county_code, description, photo_path, population, population_year, constituencies, wards, polling_stations, registered_voters, other_info, source, source_year, coverage, status, updated_at) on public.county_profiles to anon;
grant select (id, county_code, constituency, ward, election_year, election_type, registered_voters, votes_cast, valid_votes, rejected_votes, polling_stations, document_path, notes, source, source_url, coverage, status) on public.election_stats to anon;
grant select (id, county_code, category, title, description, project_date, photo_path, document_path, link_url, source, source_year, coverage, status) on public.county_impact to anon;
alter table public.counties enable row level security;
drop policy if exists counties_read on public.counties; create policy counties_read on public.counties for select to anon, authenticated using (true);

-- A leader's photograph is shown publicly only with recorded permission.
create or replace view public.county_leaders_public as
  select id, county_code, constituency, full_name, position, case when photo_permission then photo_path end as photo_path, bio, youth_contributions, initiatives, website_url, social_url, source, source_year, coverage
  from public.county_leaders where status = 'published';
grant select on public.county_leaders_public to anon, authenticated;

-- Media bucket: images and PDFs. Only county editors can write; files are public by URL (names are random UUIDs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('county-media','county-media', true, 8388608, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = true;
do $$ declare c text; begin
  foreach c in array array['select','insert','update','delete'] loop
    execute format('drop policy if exists county_media_%s on storage.objects', c);
  end loop;
  create policy county_media_select on storage.objects for select to authenticated using (bucket_id='county-media' and public.rbt_has_perm('content.manage'));
  create policy county_media_insert on storage.objects for insert to authenticated with check (bucket_id='county-media' and public.rbt_has_perm('content.manage'));
  create policy county_media_update on storage.objects for update to authenticated using (bucket_id='county-media' and public.rbt_has_perm('content.manage')) with check (bucket_id='county-media' and public.rbt_has_perm('content.manage'));
  create policy county_media_delete on storage.objects for delete to authenticated using (bucket_id='county-media' and public.rbt_has_perm('content.manage'));
end $$;
