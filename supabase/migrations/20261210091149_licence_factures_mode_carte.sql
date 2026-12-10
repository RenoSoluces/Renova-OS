alter table public.licence_factures drop constraint licence_factures_mode_paiement_check;
alter table public.licence_factures add constraint licence_factures_mode_paiement_check check (mode_paiement = any (array['prelevement'::text, 'virement'::text, 'carte'::text, 'autre'::text]));
