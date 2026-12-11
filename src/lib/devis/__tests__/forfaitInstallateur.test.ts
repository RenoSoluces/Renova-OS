import { describe, it, expect } from 'vitest'
import { forfaitInstallateur } from '../forfaitInstallateur'

const forfaits = [{ installateur_id: 'inst1', categorie_produit: 'poele_granules', variante_produit: 'H1_bleu', montant_ttc: '2294.05' }]

describe('forfait installateur', () => {
  it('retrouve le tarif de l’installateur pour la variante', () => {
    expect(forfaitInstallateur(forfaits, 'inst1', 'poele_granules', 'H1_bleu')).toBe(2294.05)
  })
  it('ne renvoie rien pour un autre installateur, une autre variante ou sans installateur', () => {
    expect(forfaitInstallateur(forfaits, 'inst2', 'poele_granules', 'H1_bleu')).toBeNull()
    expect(forfaitInstallateur(forfaits, 'inst1', 'poele_granules', 'H2_bleu')).toBeNull()
    expect(forfaitInstallateur(forfaits, null, 'poele_granules', 'H1_bleu')).toBeNull()
  })
})
