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

import { produitsDepuisProspect } from '../typesProduit'
describe('produitsDepuisProspect', () => {
  it('lit le projet de la fiche prospect', () => {
    expect(produitsDepuisProspect({ produits_interesses: [], commentaires: 'Recommandé par X\nProjet : Poêle à granulés, VMC', tags: ['Recommandation', 'Poêle à granulés'] })).toEqual(['Poêle à granulés', 'VMC'])
    expect(produitsDepuisProspect({ produits_interesses: ['PAC'], commentaires: null, tags: [] })).toEqual(['PAC'])
    expect(produitsDepuisProspect({ produits_interesses: null, commentaires: null, tags: ['Recommandation', 'Poêle à granulés'] })).toEqual(['Poêle à granulés'])
    expect(produitsDepuisProspect(null)).toEqual([])
  })
})

describe('produitsDepuisProspect avec identifiants du catalogue', () => {
  it('remplace les identifiants par leur libellé et écarte les inconnus', () => {
    const id = '1d0c6bf9-1d95-4791-8762-43905ac2800e'
    expect(produitsDepuisProspect({ produits_interesses: [id], commentaires: null, tags: [] }, x => (x === id ? 'PAC Air/Eau' : ''))).toEqual(['PAC Air/Eau'])
    expect(produitsDepuisProspect({ produits_interesses: [id], commentaires: null, tags: [] })).toEqual([])
  })
})
