import { supabase } from '../supabase'

export type ResultatAppel = 'ne_repond_pas' | 'a_rappeler' | 'interesse' | 'pas_interesse'

export const MAX_TENTATIVES = 3

export const RESULTATS_APPEL: { value: ResultatAppel; label: string; aide: string }[] = [
  { value: 'ne_repond_pas', label: 'Ne répond pas', aide: 'Rappel automatique demain, 3 essais maximum' },
  { value: 'a_rappeler', label: 'À rappeler', aide: 'Vous choisissez la date et l’heure' },
  { value: 'interesse', label: 'Intéressé', aide: 'Passe en Qualifié, rendez-vous à proposer' },
  { value: 'pas_interesse', label: 'Pas intéressé', aide: 'Le motif est demandé' },
]

export const MOTIFS_PERTE = [
  'Déjà équipé',
  'Pas de budget',
  'Pas propriétaire',
  'Plus de projet',
  'Mauvais numéro',
  'Ne veut plus être rappelé',
  'Autre',
]

/** Texte de l'aide sous les boutons selon le nombre d'essais déjà faits. */
export function essaisRestants(tentatives: number | null | undefined): number {
  return Math.max(0, MAX_TENTATIVES - (tentatives || 0))
}

/** Valeur d'un champ datetime-local (heure locale) pour demain 10 h. */
export function rappelParDefaut(maintenant = new Date()): string {
  const d = new Date(maintenant)
  d.setDate(d.getDate() + 1)
  d.setHours(10, 0, 0, 0)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export interface SaisieResultat {
  prospectId: string
  resultat: ResultatAppel
  motif?: string
  rappel?: string
  note?: string
}

/** Vérifie la saisie avant l'envoi ; retourne un message d'erreur ou null. */
export function validerResultat(s: Pick<SaisieResultat, 'resultat' | 'motif' | 'rappel'>): string | null {
  if (s.resultat === 'a_rappeler') {
    if (!s.rappel) return 'Indiquez la date et l’heure du rappel.'
    if (Number.isNaN(new Date(s.rappel).getTime())) return 'La date de rappel est invalide.'
  }
  if (s.resultat === 'pas_interesse' && !(s.motif || '').trim()) return 'Choisissez un motif.'
  return null
}

export async function enregistrerResultatAppel(s: SaisieResultat): Promise<{ message: string; potCommun: boolean }> {
  const erreur = validerResultat(s)
  if (erreur) throw new Error(erreur)
  const { data, error } = await supabase.rpc('renova_resultat_appel', {
    p_prospect: s.prospectId,
    p_resultat: s.resultat,
    p_motif: s.motif?.trim() || null,
    p_rappel: s.rappel ? new Date(s.rappel).toISOString() : null,
    p_note: s.note?.trim() || null,
  })
  if (error) throw new Error(error.message)
  const r = (data || {}) as { message?: string; pot_commun?: boolean }
  return { message: r.message || 'Résultat enregistré.', potCommun: !!r.pot_commun }
}
