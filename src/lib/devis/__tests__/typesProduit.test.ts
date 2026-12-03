import { describe, it, expect } from 'vitest'
import { produitsParDossier, libelleTypeProduit } from '../typesProduit'

describe('produitsParDossier', () => {
  it('regroupe les types de produits par dossier (devis lié par dossier ou par devis_id)', () => {
    const r = produitsParDossier(
      [{ id: 'd1', devis_id: 'v1' }, { id: 'd2', devis_id: null }],
      [{ id: 'v2', dossier_id: 'd2' }],
      [
        { devis_id: 'v1', produit_id: 'p1', designation: 'PAC Atlantic', quantite: 1 },
        { devis_id: 'v1', produit_id: 'p2', designation: 'Ballon', quantite: 1 },
        { devis_id: 'v1', produit_id: 'p1', designation: 'Option PAC', quantite: 2 },
        { devis_id: 'v2', produit_id: null, designation: 'Main d’œuvre', quantite: 1 },
      ],
      { p1: 'pac_air_eau', p2: 'ballon_thermodynamique' },
    )
    expect(r.d1.types).toEqual(['PAC Air/Eau', 'Ballon thermodynamique'])
    expect(r.d1.lignes).toHaveLength(3)
    expect(r.d2.types).toEqual([])
    expect(libelleTypeProduit('vmc')).toBe('VMC')
  })
})
