import { describe, it, expect } from 'vitest'
import { regleBareme, commissionDepuisRegle, type RegleBareme } from '../commissionBareme'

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
})
