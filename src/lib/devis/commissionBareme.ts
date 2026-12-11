/** Calcul d'une commission de dossier d'après le barème (règles « devis signé »), pour les dossiers sans devis. */
export interface RegleBareme {
  commercial_id: string | null; categorie_produit: string | null; variante_produit: string | null; public_cible: string | null; produit_id?: string | null
  libelle?: string | null; panneaux_min?: number | null; panneaux_max?: number | null
  mode: string | null; montant_commercial: number | string | null; montant_societe: number | string | null
  pourcentage_commercial: number | string | null; pourcentage_societe: number | string | null; base_pourcentage: string | null; priorite: number | null
}
const n = (v: unknown) => Number(v) || 0
const arrondi = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100

const publicOk = (r: RegleBareme, publicProspect: string) => !r.public_cible || r.public_cible === 'tous' || r.public_cible === publicProspect
const commercialOk = (r: RegleBareme, commercialId: string | null) => r.commercial_id === null || r.commercial_id === commercialId

/** Règles applicables à un prospect (son commercial, son public), toutes catégories confondues. */
export function reglesApplicables(regles: RegleBareme[], commercialId: string | null, publicProspect: string) {
  return regles.filter(r => !r.produit_id && !!r.categorie_produit && commercialOk(r, commercialId) && publicOk(r, publicProspect))
}

/** Libellé court d'une variante, tiré du libellé de la règle (« Combles perdus — H1 bleu · grille octobre 2026 » → « Combles perdus — H1 bleu »). */
export function libelleVariante(r: RegleBareme) {
  const l = (r.libelle || '').split(/ [—·] grille/i)[0].trim()
  return l || String(r.variante_produit || '')
}

/** Variantes proposées pour une catégorie (puissance, zone, option…). Vide si la catégorie n'a qu'une règle simple. */
export function variantesBareme(regles: RegleBareme[], categorie: string) {
  const vues = new Map<string, string>()
  for (const r of regles) if (r.categorie_produit === categorie && r.variante_produit && !vues.has(r.variante_produit)) vues.set(r.variante_produit, libelleVariante(r))
  return [...vues].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }))
}

/** Règle la plus précise pour une catégorie (et une variante si elle existe) : propre au commercial d'abord, puis priorité. */
export function regleBareme(regles: RegleBareme[], categorie: string, commercialId: string | null, publicProspect: string, variante: string | null = null, panneaux: number | null = null): RegleBareme | null {
  const candidates = regles.filter(r =>
    r.categorie_produit === categorie && !r.produit_id
    && (variante ? r.variante_produit === variante : !r.variante_produit)
    && commercialOk(r, commercialId) && publicOk(r, publicProspect)
    && (panneaux === null || ((r.panneaux_min ?? 0) <= panneaux && panneaux <= (r.panneaux_max ?? 9999))))
  candidates.sort((a, b) => (Number(b.commercial_id !== null) - Number(a.commercial_id !== null)) || (n(b.priorite) - n(a.priorite)))
  return candidates[0] ?? null
}

/** Une catégorie de produit demande-t-elle une quantité (surface en m²) ou un nombre de panneaux ? */
export function quantiteAttendue(r: RegleBareme | null): 'surface' | 'panneaux' | null {
  if (!r) return null
  if (r.mode === 'par_m2') return 'surface'
  if (r.panneaux_min != null || r.panneaux_max != null) return 'panneaux'
  return null
}

/** Montants de commission d'un dossier de montant TTC donné (base HT = TTC / (1 + TVA)). */
export function commissionDepuisRegle(r: RegleBareme, montantTtc: number, tvaPct = 20, quantite = 1) {
  const ht = arrondi(montantTtc / (1 + tvaPct / 100))
  const base = r.base_pourcentage === 'montant_ttc' ? montantTtc : ht
  // Comme le calcul d'un devis signé : montant × quantité pour les règles au m² ; forfait pour les autres (variantes comprises, quantité 1).
  const q = r.mode === 'par_m2' ? Math.max(quantite, 0) : 1
  const societe = arrondi(n(r.montant_societe) * q + n(r.pourcentage_societe) / 100 * base)
  const commercial = arrondi((r.mode === 'pourcentage' ? 0 : n(r.montant_commercial)) * q + n(r.pourcentage_commercial) / 100 * base)
  return { ht, societe, commercial }
}
