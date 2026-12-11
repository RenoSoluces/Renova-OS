/** Libellés lisibles des catégories de produits du catalogue (même vocabulaire que le devis). */
export const LIBELLES_TYPE_PRODUIT: Record<string, string> = {
  combles_perdus: 'Isolation des combles perdus', rampants: 'Isolation des rampants', ite: 'Isolation par l’extérieur (ITE)', plancher: 'Isolation plancher bas',
  menuiseries: 'Fenêtres', menuiseries_portes: 'Portes', pac_air_eau: 'PAC Air/Eau', pac_air_air: 'PAC Air/Air', pac_geothermie: 'PAC géothermique',
  ballon_thermodynamique: 'Ballon thermodynamique', vmc: 'VMC', photovoltaique: 'Panneaux photovoltaïques', pro_photovoltaique: 'Panneaux photovoltaïques',
  batterie_stockage: 'Batterie de stockage', domotique: 'Domotique et pilotage énergétique', solaire_thermique: 'Solaire thermique', ssc: 'Système solaire combiné (SSC)',
  poele_granules: 'Poêle à granulés', destratificateur: 'Destratificateur d’air', hp_flottante: 'HP flottante', isolation_toiture_pro: 'Isolation toiture plate',
  professionnel_cee: 'Professionnels — CEE', professionnel_hors_cee: 'Professionnels — hors CEE', autre: 'Autre prestation',
}
export const libelleTypeProduit = (c?: string | null) => (c ? LIBELLES_TYPE_PRODUIT[c] || c.replace(/_/g, ' ') : '')

export interface ProduitDossier { designation: string; quantite: number; type: string }
export interface ProduitsDossier { types: string[]; lignes: ProduitDossier[] }

/** Regroupe, par dossier, les types de produits et les lignes de son devis. */
export function produitsParDossier(
  dossiers: { id: string; devis_id?: string | null }[],
  devis: { id: string; dossier_id: string | null }[],
  lignes: { devis_id: string; produit_id: string | null; designation: string; quantite: number; ordre?: number | null }[],
  categorieDuProduit: Record<string, string>,
): Record<string, ProduitsDossier> {
  const devisDuDossier: Record<string, Set<string>> = {}
  for (const d of dossiers) if (d.devis_id) (devisDuDossier[d.id] ||= new Set()).add(d.devis_id)
  for (const v of devis) if (v.dossier_id) (devisDuDossier[v.dossier_id] ||= new Set()).add(v.id)
  const sortie: Record<string, ProduitsDossier> = {}
  for (const [dossierId, ids] of Object.entries(devisDuDossier)) {
    const ls = lignes.filter(l => ids.has(l.devis_id)).sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0))
    const produits = ls.map(l => ({ designation: l.designation, quantite: Number(l.quantite) || 1, type: libelleTypeProduit(l.produit_id ? categorieDuProduit[l.produit_id] : '') }))
    const types = [...new Set(produits.map(p => p.type).filter(Boolean))]
    if (produits.length) sortie[dossierId] = { types, lignes: produits }
  }
  return sortie
}

/** Produit demandé tel qu'il figure sur la fiche prospect, quand le dossier n'a pas (encore) de devis :
 *  produits d'intérêt, sinon « Projet : … » du commentaire (apporteurs, partenaires), sinon étiquettes. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Les produits d'intérêt d'une fiche prospect sont parfois des identifiants du catalogue : on les remplace par leur libellé (ou on les écarte s'ils sont inconnus). */
export function produitsDepuisProspect(p?: { produits_interesses?: string[] | null; commentaires?: string | null; tags?: string[] | null } | null, libelleDe: (id: string) => string = () => ''): string[] {
  if (!p) return []
  const interesses = (p.produits_interesses || []).map(x => String(x).trim()).filter(Boolean).map(x => (UUID.test(x) ? libelleDe(x) : x)).filter(Boolean)
  if (interesses.length) return [...new Set(interesses)]
  const m = /(?:^|\n)\s*Projet\s*:\s*(.+)/i.exec(p.commentaires || '')
  if (m) return [...new Set(m[1].split(',').map(x => x.trim()).filter(Boolean))]
  const NON_PRODUITS = new Set(['recommandation', 'lead', 'chaud', 'tiede', 'tiède', 'froid'])
  return (p.tags || []).map(x => String(x).trim()).filter(x => x && !NON_PRODUITS.has(x.toLowerCase()))
}
