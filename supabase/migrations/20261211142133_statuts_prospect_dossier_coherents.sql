-- Cohérence des statuts : prospect et dossier avancent ensemble, jamais en arrière.
create or replace function public.rang_statut_dossier(p_statut text)
returns int language sql immutable as $$
  select case lower(coalesce(p_statut, ''))
    when 'creation' then 0 when 'en_cours' then 0 when 'attente' then 0 when 'en_attente' then 0
    when 'signe' then 1 when 'installation' then 2 when 'installe' then 3
    else null end;
$$;

-- Prospect → dossiers : « Signé », « Installation », « Installé » font avancer les dossiers en retard.
create or replace function public.fn_prospect_statut_vers_dossiers()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  cible text;
begin
  if new.statut is not distinct from old.statut then return new; end if;
  cible := case lower(coalesce(new.statut, ''))
    when 'signé' then 'signe' when 'installation' then 'installation' when 'installé' then 'installe'
    else null end;
  if cible is null then return new; end if;
  update public.dossiers d set statut = cible
   where d.prospect_id = new.id
     and public.rang_statut_dossier(d.statut) is not null
     and public.rang_statut_dossier(d.statut) < public.rang_statut_dossier(cible);
  return new;
end; $$;

revoke all on function public.fn_prospect_statut_vers_dossiers() from public, anon, authenticated;

drop trigger if exists trg_prospect_statut_vers_dossiers on public.prospects;
create trigger trg_prospect_statut_vers_dossiers
  after update of statut on public.prospects
  for each row execute function public.fn_prospect_statut_vers_dossiers();

-- Dossier → prospect : un dossier « signé » fait passer le prospect en « Signé » (sans jamais reculer).
create or replace function public.fn_dossier_installation()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if NEW.prospect_id is null then return NEW; end if;
  if NEW.statut in ('installation', 'installe') then
    update prospects set statut = case when NEW.statut = 'installe' then 'Installé' else 'Installation' end where id = NEW.prospect_id;
  elsif NEW.statut = 'signe' then
    update prospects set statut = 'Signé'
     where id = NEW.prospect_id
       and public.rang_statut_prospect(statut) is not null
       and public.rang_statut_prospect(statut) < public.rang_statut_prospect('Signé');
  end if;
  return NEW;
end; $$;

-- Remise à niveau des dossiers existants en retard sur leur prospect.
update public.dossiers d set statut = case lower(p.statut) when 'signé' then 'signe' when 'installation' then 'installation' else 'installe' end
  from public.prospects p
 where p.id = d.prospect_id
   and lower(p.statut) in ('signé', 'installation', 'installé')
   and public.rang_statut_dossier(d.statut) is not null
   and public.rang_statut_dossier(d.statut) < public.rang_statut_dossier(case lower(p.statut) when 'signé' then 'signe' when 'installation' then 'installation' else 'installe' end);
