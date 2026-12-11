export interface ForfaitInstallateur {
  installateur_id: string
  categorie_produit: string
  variante_produit: string | null
  montant_ttc: number | string
}

/** Tarif TTC convenu avec un installateur pour un produit (et une variante), ou null s'il n'y en a pas. */
export function forfaitInstallateur(
  forfaits: ForfaitInstallateur[],
  installateurId: string | null | undefined,
  categorie: string,
  variante: string | null | undefined,
): number | null {
  if (!installateurId || !categorie) return null
  const v = variante || ''
  const f = forfaits.find(x => x.installateur_id === installateurId && x.categorie_produit === categorie && (x.variante_produit || '') === v)
  if (!f) return null
  const montant = Number(f.montant_ttc)
  return Number.isFinite(montant) ? montant : null
}
