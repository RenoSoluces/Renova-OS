-- Tarif forfaitaire d'un installateur pour un produit et une variante (ex. poêle à granulés H1 bleu chez CLIMANKRI).
create table if not exists public.installateur_forfaits (
  id uuid primary key default gen_random_uuid(),
  installateur_id uuid not null references public.installateurs(id) on delete cascade,
  categorie_produit text not null,
  variante_produit text not null default '',
  montant_ttc numeric(12,2) not null check (montant_ttc >= 0),
  libelle text,
  created_at timestamptz not null default now(),
  unique (installateur_id, categorie_produit, variante_produit)
);
alter table public.installateur_forfaits enable row level security;
drop policy if exists installateur_forfaits_admin on public.installateur_forfaits;
create policy installateur_forfaits_admin on public.installateur_forfaits
  for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

insert into public.installateur_forfaits (installateur_id, categorie_produit, variante_produit, montant_ttc, libelle)
select i.id, 'poele_granules', 'H1_bleu', 2294.05, 'Poêle à granulés — H1 bleu (CLIMANKRI)'
  from public.installateurs i where i.nom = 'CLIMANKRI'
on conflict (installateur_id, categorie_produit, variante_produit) do update set montant_ttc = excluded.montant_ttc;

-- Barème : poêle à granulés H1 bleu = 150 € société, 100 € commercial (une règle par commercial, comme les autres produits).
insert into public.commission_bareme
  (type, libelle, montant_commercial, montant_societe, actif, commercial_id, mode, base_pourcentage, priorite, public_cible, categorie_produit, variante_produit)
select 'devis_signe', 'Poêle à granulés — H1 bleu · grille décembre 2026', 100, 150, true, c.commercial_id, 'fixe', 'montant_ht', 100, 'particulier', 'poele_granules', 'H1_bleu'
  from (select distinct commercial_id from public.commission_bareme where type = 'devis_signe' and commercial_id is not null) c
 where not exists (
   select 1 from public.commission_bareme b
    where b.type = 'devis_signe' and b.commercial_id = c.commercial_id and b.categorie_produit = 'poele_granules' and b.variante_produit = 'H1_bleu');
