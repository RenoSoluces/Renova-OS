import { describe, it, expect, vi } from 'vitest'

vi.mock('../../supabase', () => ({ supabase: {} }))
import { validerResultat, essaisRestants, rappelParDefaut, MAX_TENTATIVES } from '../resultatAppel'

describe('résultat d’appel', () => {
  it('exige une date pour « à rappeler »', () => {
    expect(validerResultat({ resultat: 'a_rappeler' })).toMatch(/date/i)
    expect(validerResultat({ resultat: 'a_rappeler', rappel: 'n’importe quoi' })).toMatch(/invalide/i)
    expect(validerResultat({ resultat: 'a_rappeler', rappel: '2026-12-14T10:00' })).toBeNull()
  })
  it('exige un motif pour « pas intéressé »', () => {
    expect(validerResultat({ resultat: 'pas_interesse' })).toMatch(/motif/i)
    expect(validerResultat({ resultat: 'pas_interesse', motif: '  ' })).toMatch(/motif/i)
    expect(validerResultat({ resultat: 'pas_interesse', motif: 'Déjà équipé' })).toBeNull()
  })
  it('accepte les deux autres résultats sans détail', () => {
    expect(validerResultat({ resultat: 'ne_repond_pas' })).toBeNull()
    expect(validerResultat({ resultat: 'interesse' })).toBeNull()
  })
  it('compte les essais restants', () => {
    expect(essaisRestants(0)).toBe(MAX_TENTATIVES)
    expect(essaisRestants(2)).toBe(1)
    expect(essaisRestants(7)).toBe(0)
    expect(essaisRestants(null)).toBe(MAX_TENTATIVES)
  })
  it('propose demain 10 h par défaut', () => {
    expect(rappelParDefaut(new Date(2026, 11, 11, 15, 0))).toBe('2026-12-12T10:00')
  })
})
