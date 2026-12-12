-- Any active official can verify county information (pending -> verified, or return it for correction).
-- Editing still needs content.manage; publishing still needs content.publish.
-- The "source link or document required" rule on leaders is removed (the free-text source stays required).
create or replace function public.county_leaders_pubphoto() returns trigger language plpgsql set search_path = public as $$
begin
  new.public_photo_path := case when new.photo_permission then new.photo_path end;
  new.public_party_id := case when new.party_status in ('confirmed','reported') then new.party_id end;
  if new.status in ('verified','published') then new.verified_on := coalesce(new.verified_on, current_date); else new.verified_on := null; end if;
  return new;
end $$;
revoke execute on function public.county_leaders_pubphoto() from public, anon, authenticated;

create or replace function public.county_workflow_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare v_changed boolean; v_mgr boolean; v_off boolean; v_skip text[] := array['status','verified_by','verified_at','published_at','updated_at','verified_on','public_photo_path','public_party_id'];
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
  v_mgr := public.rbt_has_perm('content.manage'); v_off := public.rbt_is_official();
  if not v_mgr and not v_off then raise exception 'You cannot edit county information.' using errcode = 'RB403'; end if;
  new.uploaded_by := old.uploaded_by; new.uploaded_by_name := old.uploaded_by_name; new.created_at := old.created_at;
  new.updated_at := now();
  v_changed := (to_jsonb(new) - v_skip) is distinct from (to_jsonb(old) - v_skip);
  if not v_mgr and (v_changed or not (old.status = 'pending' and new.status in ('verified','draft'))) then
    raise exception 'Officials can verify a record or send it back for correction, but only content editors can change its details.' using errcode = 'RB403';
  end if;
  if new.status is distinct from old.status then
    if new.status = 'pending' and old.status = 'draft' then null;
    elsif new.status = 'draft' then
      if old.status in ('verified','published') and not public.rbt_has_perm('content.publish') then raise exception 'Only a publisher can withdraw verified or published information.' using errcode = 'RB403'; end if;
    elsif new.status = 'verified' and old.status = 'pending' and (v_off or public.rbt_has_perm('content.publish')) then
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

do $$ declare t text; begin
  foreach t in array array['county_profiles','election_stats','county_leaders','county_impact','political_parties'] loop
    execute format('drop policy if exists %1$s_staff_read on public.%1$s', t);
    execute format('drop policy if exists %1$s_staff_upd on public.%1$s', t);
    execute format('create policy %1$s_staff_read on public.%1$s for select to authenticated using (public.rbt_has_perm(''content.manage'') or public.rbt_has_perm(''content.publish'') or public.rbt_is_official())', t);
    execute format('create policy %1$s_staff_upd on public.%1$s for update to authenticated using (public.rbt_has_perm(''content.manage'') or public.rbt_is_official()) with check (public.rbt_has_perm(''content.manage'') or public.rbt_is_official())', t);
  end loop;
end $$;
