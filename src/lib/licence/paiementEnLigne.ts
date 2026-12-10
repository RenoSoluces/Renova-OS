import { supabase } from '../supabase'

/** Demande à Stripe une page de paiement (carte ou prélèvement SEPA) pour une facture de licence. Le montant est relu côté serveur. */
export async function creerLienPaiement(factureId: string): Promise<{ url?: string; erreur?: string }> {
  const { data, error } = await supabase.functions.invoke('stripe-checkout-licence', { body: { factureId } })
  if (error) {
    // Le corps de l'erreur serveur contient le vrai motif (ex. clé Stripe absente).
    const ctx = (error as { context?: Response }).context
    const detail = ctx && typeof ctx.json === 'function' ? await ctx.json().then((j: { error?: string }) => j?.error).catch(() => undefined) : undefined
    return { erreur: detail || error.message }
  }
  if (!data?.url) return { erreur: data?.error || 'Lien de paiement indisponible.' }
  return { url: data.url as string }
}
