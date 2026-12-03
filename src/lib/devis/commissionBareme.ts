/** Calcul d'une commission de dossier d'après le barème (règles « devis signé »), pour les dossiers sans devis. */
export interface RegleBareme {
  commercial_id: string | null; categorie_produit: string | null; variante_produit: string | null; public_cible: string | null; produit_id?: string | null
  mode: string | null; montant_commercial: number | string | null; montant_societe: number | string | null
  pourcentage_commercial: number | string | null; pourcentage_societe: number | string | null; base_pourcentage: string | null; priorite: number | null
}
const n = (v: unknown) => Number(v) || 0
const arrondi = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100

/** Règle la plus précise pour une catégorie : propre au commercial d'abord, puis priorité. */
export function regleBareme(regles: RegleBareme[], categorie: string, commercialId: string | null, publicProspect: string): RegleBareme | null {
  const candidates = regles.filter(r =>
    r.categorie_produit === categorie && !r.produit_id && !r.variante_produit
    && (r.commercial_id === null || r.commercial_id === commercialId)
    && (!r.public_cible || r.public_cible === 'tous' || r.public_cible === publicProspect))
  candidates.sort((a, b) => (Number(b.commercial_id !== null) - Number(a.commercial_id !== null)) || (n(b.priorite) - n(a.priorite)))
  return candidates[0] ?? null
}

/** Montants de commission d'un dossier de montant TTC donné (base HT = TTC / (1 + TVA)). */
export function commissionDepuisRegle(r: RegleBareme, montantTtc: number, tvaPct = 20) {
  const ht = arrondi(montantTtc / (1 + tvaPct / 100))
  const base = r.base_pourcentage === 'montant_ttc' ? montantTtc : ht
  const societe = arrondi(n(r.montant_societe) + n(r.pourcentage_societe) / 100 * base)
  const commercial = arrondi((r.mode === 'pourcentage' ? 0 : n(r.montant_commercial)) + n(r.pourcentage_commercial) / 100 * base)
  return { ht, societe, commercial }
}
