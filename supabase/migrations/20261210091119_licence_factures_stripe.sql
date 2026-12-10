alter table public.licence_factures
  add column if not exists stripe_session_id text,
  add column if not exists stripe_payment_intent text;

create index if not exists licence_factures_stripe_session_idx on public.licence_factures (stripe_session_id) where stripe_session_id is not null;

comment on column public.licence_factures.stripe_session_id is 'Dernière session Stripe Checkout créée pour cette facture';
comment on column public.licence_factures.stripe_payment_intent is 'PaymentIntent Stripe ayant réglé la facture';
