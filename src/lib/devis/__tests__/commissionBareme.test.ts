import { describe, it, expect } from 'vitest'
import { regleBareme, commissionDepuisRegle, variantesBareme, reglesApplicables, quantiteAttendue, type RegleBareme } from '../commissionBareme'

const base: RegleBareme = { commercial_id: null, categorie_produit: 'isolation_toiture_pro', variante_produit: null, public_cible: 'professionnel', mode: 'pourcentage', montant_commercial: 0, montant_societe: 0, pourcentage_commercial: 5, pourcentage_societe: 15, base_pourcentage: 'montant_ht', priorite: 110 }

describe('commission de dossier d’après le barème', () => {
  it('toiture plate pro : 15 % société et 5 % commercial du HT', () => {
    const r = regleBareme([{ ...base, commercial_id: 'c1' }, { ...base, commercial_id: 'c2' }], 'isolation_toiture_pro', 'c1', 'professionnel')!
    expect(commissionDepuisRegle(r, 14364)).toEqual({ ht: 11970, societe: 1795.5, commercial: 598.5 })
  })
  it('ignore les règles d’un autre commercial ou d’un autre public', () => {
    expect(regleBareme([{ ...base, commercial_id: 'c2' }], 'isolation_toiture_pro', 'c1', 'professionnel')).toBeNull()
    expect(regleBareme([base], 'isolation_toiture_pro', 'c1', 'particulier')).toBeNull()
  })
  it('propose les variantes (photovoltaïque, combles perdus) et calcule le forfait ou le m²', () => {
    const pv: RegleBareme = { ...base, categorie_produit: 'photovoltaique', variante_produit: '5', public_cible: 'particulier', mode: 'fixe', montant_societe: 5804, montant_commercial: 300, pourcentage_commercial: 0, pourcentage_societe: 0, libelle: 'Photovoltaïque 5 kWc — grille octobre 2026' }
    const combles: RegleBareme = { ...base, categorie_produit: 'combles_perdus', variante_produit: 'H1_bleu', public_cible: 'particulier', mode: 'par_m2', montant_societe: 4, montant_commercial: 1, pourcentage_commercial: 0, pourcentage_societe: 0, libelle: 'Combles perdus — H1 bleu · grille octobre 2026' }
    const regles = [pv, { ...pv, variante_produit: '6', montant_societe: 6166, libelle: 'Photovoltaïque 6 kWc — grille octobre 2026' }, combles]
    expect(reglesApplicables(regles, null, 'particulier')).toHaveLength(3)
    expect(variantesBareme(regles, 'photovoltaique').map(v => v.label)).toEqual(['Photovoltaïque 5 kWc', 'Photovoltaïque 6 kWc'])
    expect(regleBareme(regles, 'photovoltaique', null, 'particulier')).toBeNull()
    const r5 = regleBareme(regles, 'photovoltaique', null, 'particulier', '5')!
    expect(commissionDepuisRegle(r5, 20000).societe).toBe(5804)
    const rc = regleBareme(regles, 'combles_perdus', null, 'particulier', 'H1_bleu')!
    expect(quantiteAttendue(rc)).toBe('surface')
    expect(commissionDepuisRegle(rc, 3000, 20, 100)).toMatchObject({ societe: 400, commercial: 100 })
  })
  it('choisit la tranche de panneaux du solaire thermique', () => {
    const ssc: RegleBareme = { ...base, categorie_produit: 'solaire_thermique', variante_produit: 'pac_mpr_cee_H1', public_cible: 'particulier', mode: 'fixe', montant_societe: 4000, pourcentage_societe: 0, pourcentage_commercial: 0, panneaux_min: 14, panneaux_max: 15 }
    const regles = [ssc, { ...ssc, montant_societe: 5000, panneaux_min: 16, panneaux_max: 24 }]
    expect(regleBareme(regles, 'solaire_thermique', null, 'particulier', 'pac_mpr_cee_H1', 15)!.montant_societe).toBe(4000)
    expect(regleBareme(regles, 'solaire_thermique', null, 'particulier', 'pac_mpr_cee_H1', 18)!.montant_societe).toBe(5000)
    expect(quantiteAttendue(ssc)).toBe('panneaux')
  })
})
