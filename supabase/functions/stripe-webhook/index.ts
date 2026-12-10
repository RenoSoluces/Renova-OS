import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

function reponse(texte: string, status = 200) {
  return new Response(texte, { status })
}

function egalConstant(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

async function signatureValide(corps: string, entete: string, secret: string) {
  const parties = Object.fromEntries(entete.split(',').map(p => { const [k, ...v] = p.split('='); return [k.trim(), v.join('=')] }))
  const t = parties['t']
  const attendues = entete.split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3))
  if (!t || attendues.length === 0) return false
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(`${t}.${corps}`))
  const hex = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
  return attendues.some(a => egalConstant(a, hex))
}

/** Webhook Stripe : passe la facture de licence en « payée » (le trigger SQL réactive alors la licence suspendue). */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return reponse('Méthode non autorisée', 405)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  if (!supabaseUrl || !serviceRoleKey || !secret) return reponse('Webhook non configuré', 503)

  const corps = await req.text()
  const entete = req.headers.get('stripe-signature') || ''
  if (!(await signatureValide(corps, entete, secret))) return reponse('Signature invalide', 400)

  let evenement: { type: string; data: { object: Record<string, unknown> } }
  try { evenement = JSON.parse(corps) } catch { return reponse('Corps invalide', 400) }

  const session = evenement.data.object as { id?: string; payment_status?: string; payment_intent?: string; metadata?: Record<string, string>; client_reference_id?: string; payment_method_types?: string[] }
  const factureId = session.metadata?.licence_facture_id || session.client_reference_id
  if (!factureId) return reponse('ignoré')

  const admin = createClient(supabaseUrl, serviceRoleKey)

  // Prélèvement SEPA refusé après coup : la facture reste à régler.
  if (evenement.type === 'checkout.session.async_payment_failed') return reponse('échec noté')

  const regle = evenement.type === 'checkout.session.async_payment_succeeded'
    || (evenement.type === 'checkout.session.completed' && session.payment_status === 'paid')
  if (!regle) return reponse('en attente')

  const mode = evenement.type === 'checkout.session.async_payment_succeeded' ? 'prelevement' : 'carte'
  const aujourdhui = new Date().toISOString().slice(0, 10)
  const { error } = await admin.from('licence_factures')
    .update({ statut: 'payee', payee_le: aujourdhui, mode_paiement: mode, stripe_payment_intent: typeof session.payment_intent === 'string' ? session.payment_intent : null })
    .eq('id', factureId)
    .neq('statut', 'payee')
  if (error) return reponse('Erreur base de données', 500)
  return reponse('ok')
})
