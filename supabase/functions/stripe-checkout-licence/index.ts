import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

/** Crée une session Stripe Checkout pour régler une facture de licence. Le montant vient toujours de la base, jamais du navigateur. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
  const appUrl = (Deno.env.get('APP_URL') || 'https://renova-os.netlify.app').replace(/\/$/, '')
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Configuration Supabase serveur manquante.' }, 500)
  if (!stripeKey) return json({ error: 'Paiement en ligne non configuré : ajoutez STRIPE_SECRET_KEY dans les secrets Supabase.' }, 503)

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Authentification requise.' }, 401)
  const admin = createClient(supabaseUrl, serviceRoleKey)
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'Session utilisateur invalide.' }, 401)
  const { data: profile } = await admin.from('profiles').select('role,organisation_id').eq('id', userData.user.id).maybeSingle()
  if (!profile) return json({ error: 'Profil introuvable.' }, 403)

  let payload: { factureId?: string }
  try { payload = await req.json() } catch { return json({ error: 'Corps de requête invalide.' }, 400) }
  if (!payload.factureId) return json({ error: 'Facture manquante.' }, 400)

  const { data: facture } = await admin.from('licence_factures').select('id,numero,statut,montant_ttc,licence_id').eq('id', payload.factureId).maybeSingle()
  if (!facture) return json({ error: 'Facture introuvable.' }, 404)
  const { data: licence } = await admin.from('licences').select('organisation_id,client_raison_sociale,signataire_email').eq('id', facture.licence_id).maybeSingle()
  if (!licence) return json({ error: 'Licence introuvable.' }, 404)

  // Seul le Grand Admin ou un membre de l'entreprise titulaire de la licence peut payer cette facture.
  const autorise = profile.role === 'admin' || (!!profile.organisation_id && profile.organisation_id === licence.organisation_id)
  if (!autorise) return json({ error: 'Accès refusé à cette facture.' }, 403)
  if (facture.statut === 'payee') return json({ error: 'Cette facture est déjà réglée.' }, 409)

  const centimes = Math.round(Number(facture.montant_ttc) * 100)
  if (!Number.isFinite(centimes) || centimes < 50) return json({ error: 'Montant de facture invalide.' }, 400)

  const form = new URLSearchParams()
  form.set('mode', 'payment')
  form.set('client_reference_id', facture.id)
  form.set('metadata[licence_facture_id]', facture.id)
  form.set('payment_intent_data[metadata][licence_facture_id]', facture.id)
  form.set('payment_intent_data[description]', `Licence Renova OS — facture ${facture.numero}`)
  form.set('line_items[0][quantity]', '1')
  form.set('line_items[0][price_data][currency]', 'eur')
  form.set('line_items[0][price_data][unit_amount]', String(centimes))
  form.set('line_items[0][price_data][product_data][name]', `Licence Renova OS — facture ${facture.numero}`)
  if (licence.signataire_email && String(licence.signataire_email).includes('@')) form.set('customer_email', String(licence.signataire_email))
  form.set('success_url', `${appUrl}/?paiement=ok`)
  form.set('cancel_url', `${appUrl}/?paiement=annule`)
  form.set('locale', 'fr')

  const reponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `${facture.id}-${Math.floor(Date.now() / 600000)}` },
    body: form,
  })
  const session = await reponse.json().catch(() => ({}))
  if (!reponse.ok || !session?.url) return json({ error: session?.error?.message || `Stripe a répondu ${reponse.status}.` }, 502)

  await admin.from('licence_factures').update({ stripe_session_id: session.id }).eq('id', facture.id)
  return json({ url: session.url })
})
