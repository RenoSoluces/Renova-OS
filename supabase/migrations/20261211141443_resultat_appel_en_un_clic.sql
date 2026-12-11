-- Résultat d'appel en un clic : enregistre l'appel, crée la prochaine action, compte les tentatives.
alter table public.prospects
  add column if not exists nb_tentatives integer not null default 0,
  add column if not exists motif_perte text;

create or replace function public.renova_resultat_appel(
  p_prospect uuid,
  p_resultat text,
  p_motif text default null,
  p_rappel timestamptz default null,
  p_note text default null
) returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_p public.prospects%rowtype;
  v_me public.profiles%rowtype;
  v_autorise boolean := false;
  v_n integer;
  v_nom text;
  v_jour date;
  v_due timestamptz;
  v_pot boolean := false;
  v_texte text;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_resultat not in ('ne_repond_pas', 'a_rappeler', 'interesse', 'pas_interesse') then
    raise exception 'Résultat d''appel inconnu : %', p_resultat;
  end if;

  select * into v_p from public.prospects where id = p_prospect for update;
  if not found then raise exception 'Prospect introuvable'; end if;
  select * into v_me from public.profiles where id = auth.uid();

  v_autorise := public.is_super_admin()
    or v_p.commercial_id = auth.uid()
    or v_p.liste_appels_pour = auth.uid()
    or (v_me.role in ('manager', 'commercial_manager', 'partner_admin', 'company_admin')
        and v_me.organisation_id is not null and v_me.organisation_id = v_p.organisation_id);
  if not v_autorise then raise exception 'Accès refusé à ce prospect'; end if;

  v_nom := trim(coalesce(v_p.prenom, '') || ' ' || coalesce(v_p.nom, ''));

  -- Prochain jour ouvré à 10 h / 16 h (heure de Paris)
  v_jour := (now() at time zone 'Europe/Paris')::date + 1;
  if extract(dow from v_jour) = 6 then v_jour := v_jour + 2;
  elsif extract(dow from v_jour) = 0 then v_jour := v_jour + 1; end if;

  -- L'appel ou la relance en attente est traité
  update public.tasks set done = true, done_at = now()
   where prospect_id = p_prospect and done = false and type in ('appel', 'relance');

  if p_resultat = 'ne_repond_pas' then
    v_n := v_p.nb_tentatives + 1;
    update public.prospects set nb_tentatives = v_n where id = p_prospect;
    if v_n >= 3 then
      v_pot := true;
      update public.prospects
         set pot_commun = true, pot_commun_at = now(),
             pot_commun_ancien_commercial = v_p.commercial,
             commercial_id = null, commercial = null
       where id = p_prospect;
      v_texte := format('Pas de réponse (tentative %s) : le prospect retourne au pot commun.', v_n);
    else
      v_due := ((v_jour + case when v_n = 1 then time '10:00' else time '16:00' end) at time zone 'Europe/Paris');
      insert into public.tasks (prospect_id, titre, type, priorite, assigne, due_at, description)
      values (p_prospect, 'Rappeler ' || v_nom || ' (tentative ' || (v_n + 1) || ')', 'appel', 'normale', auth.uid()::text, v_due,
              'Rappel automatique après un appel sans réponse.');
      v_texte := format('Pas de réponse (tentative %s). Rappel programmé automatiquement.', v_n);
    end if;

  elsif p_resultat = 'a_rappeler' then
    if p_rappel is null then raise exception 'La date de rappel est obligatoire'; end if;
    update public.prospects set nb_tentatives = 0 where id = p_prospect;
    v_due := p_rappel;
    insert into public.tasks (prospect_id, titre, type, priorite, assigne, due_at, description)
    values (p_prospect, 'Rappeler ' || v_nom, 'appel', 'normale', auth.uid()::text, v_due, 'Rappel demandé par le prospect.');
    v_texte := 'À rappeler le ' || to_char(p_rappel at time zone 'Europe/Paris', 'DD/MM/YYYY à HH24:MI') || '.';

  elsif p_resultat = 'interesse' then
    update public.prospects set nb_tentatives = 0, motif_perte = null,
           statut = case when statut = 'Nouveau' then 'Qualifié' else statut end
     where id = p_prospect;
    v_due := ((v_jour + time '10:00') at time zone 'Europe/Paris');
    insert into public.tasks (prospect_id, titre, type, priorite, assigne, due_at, description)
    values (p_prospect, 'Proposer un rendez-vous à ' || v_nom, 'rdv', 'haute', auth.uid()::text, v_due, 'Prospect intéressé à l''appel.');
    v_texte := 'Prospect intéressé. Tâche « proposer un rendez-vous » créée.';

  else
    if coalesce(trim(p_motif), '') = '' then raise exception 'Le motif est obligatoire'; end if;
    update public.prospects set motif_perte = trim(p_motif), nb_tentatives = 0, statut = 'Perdu' where id = p_prospect;
    update public.tasks set done = true, done_at = now() where prospect_id = p_prospect and done = false;
    v_texte := 'Pas intéressé : ' || trim(p_motif) || '.';
  end if;

  insert into public.interactions (prospect_id, type, auteur, contenu, meta)
  values (p_prospect, 'appel', coalesce(v_me.nom_complet, 'Vous'),
          'Résultat d''appel : ' || v_texte || case when coalesce(trim(p_note), '') <> '' then ' — ' || trim(p_note) else '' end,
          jsonb_build_object('resultat', p_resultat, 'motif', p_motif, 'source', 'resultat_appel'));
  update public.prospects set derniere_interaction_at = now() where id = p_prospect;

  return jsonb_build_object('resultat', p_resultat, 'pot_commun', v_pot, 'prochaine_action', v_due, 'message', v_texte);
end;
$function$;

revoke all on function public.renova_resultat_appel(uuid, text, text, timestamptz, text) from public, anon;
grant execute on function public.renova_resultat_appel(uuid, text, text, timestamptz, text) to authenticated;
