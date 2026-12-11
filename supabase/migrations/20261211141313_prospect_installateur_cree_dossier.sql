-- Choisir un installateur sur un prospect (« Confié à ») ouvre automatiquement le dossier correspondant.
-- Règles : si le prospect a déjà un dossier pour cet installateur, rien ne change ;
-- sinon un dossier sans installateur ni partenaire ni devis est affecté ; sinon un nouveau dossier est créé.
create or replace function public.fn_prospect_installateur_cree_dossier()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_dossier uuid;
begin
  if new.installateur_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.installateur_id is not distinct from new.installateur_id then return new; end if;

  if exists (select 1 from public.dossiers d where d.prospect_id = new.id and d.installateur_id = new.installateur_id) then
    return new;
  end if;

  select d.id into v_dossier
    from public.dossiers d
   where d.prospect_id = new.id and d.installateur_id is null and d.partenaire_organisation_id is null and d.devis_id is null
   order by d.created_at
   limit 1;

  if v_dossier is not null then
    update public.dossiers set installateur_id = new.installateur_id where id = v_dossier;
    return new;
  end if;

  insert into public.dossiers (prospect_id, installateur_id, reference, statut, montant_total, commentaires)
  values (new.id, new.installateur_id, 'DOS-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)), 'creation', 0,
          'Dossier créé automatiquement au choix de l''installateur.')
  returning id into v_dossier;

  insert into public.documents (dossier_id, prospect_id, nom, type, categorie, recu) values
    (v_dossier, new.id, 'Avis d’impôts (avis d’imposition)', 'avis_imposition', 'Administratif', false),
    (v_dossier, new.id, 'Taxe foncière', 'taxe_fonciere', 'Administratif', false),
    (v_dossier, new.id, 'Carte nationale d’identité (CNI)', 'piece_identite', 'Administratif', false),
    (v_dossier, new.id, 'Justificatif de domicile', 'justificatif_domicile', 'Administratif', false),
    (v_dossier, new.id, 'Photos avant travaux', 'photos', 'Technique', false);

  return new;
end;
$function$;

revoke all on function public.fn_prospect_installateur_cree_dossier() from public, anon, authenticated;

drop trigger if exists trg_prospect_installateur_cree_dossier on public.prospects;
create trigger trg_prospect_installateur_cree_dossier
  after insert or update of installateur_id on public.prospects
  for each row execute function public.fn_prospect_installateur_cree_dossier();
