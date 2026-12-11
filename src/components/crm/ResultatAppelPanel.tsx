import { useState } from 'react'
import { PhoneOff, CalendarClock, ThumbsUp, ThumbsDown } from 'lucide-react'
import { Button } from '../ui/Button'
import { FloatInput, FloatSelect } from '../ui/FloatInput'
import {
  RESULTATS_APPEL, MOTIFS_PERTE, MAX_TENTATIVES, essaisRestants, rappelParDefaut,
  enregistrerResultatAppel, validerResultat, type ResultatAppel,
} from '../../lib/crm/resultatAppel'

interface Props {
  prospectId: string
  tentatives?: number | null
  onDone: () => void
}

const ICONES: Record<ResultatAppel, typeof PhoneOff> = {
  ne_repond_pas: PhoneOff,
  a_rappeler: CalendarClock,
  interesse: ThumbsUp,
  pas_interesse: ThumbsDown,
}

/** Résultat d'appel en un clic : décide de la prochaine action du prospect. */
export function ResultatAppelPanel({ prospectId, tentatives, onDone }: Props) {
  const [choix, setChoix] = useState<ResultatAppel | null>(null)
  const [rappel, setRappel] = useState(rappelParDefaut())
  const [motif, setMotif] = useState('')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null)

  const restants = essaisRestants(tentatives)
  const besoinDetail = choix === 'a_rappeler' || choix === 'pas_interesse'

  async function valider(resultat: ResultatAppel) {
    const erreur = validerResultat({ resultat, motif, rappel })
    if (erreur) { setRetour({ ok: false, texte: erreur }); return }
    setEnvoi(true)
    setRetour(null)
    try {
      const r = await enregistrerResultatAppel({ prospectId, resultat, motif, rappel, note })
      setRetour({ ok: true, texte: r.message })
      setChoix(null); setMotif(''); setNote(''); setRappel(rappelParDefaut())
      onDone()
    } catch (e) {
      setRetour({ ok: false, texte: e instanceof Error ? e.message : 'Échec de l’enregistrement.' })
    } finally {
      setEnvoi(false)
    }
  }

  function cliquer(resultat: ResultatAppel) {
    if (resultat === 'a_rappeler' || resultat === 'pas_interesse') {
      setChoix(resultat === choix ? null : resultat)
      setRetour(null)
    } else {
      void valider(resultat)
    }
  }

  return (
    <div className="detail-section-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <div style={{ fontWeight: 600 }}>Résultat de l’appel</div>
        <div className="text-sm" style={{ opacity: 0.75 }}>
          {(tentatives || 0) > 0
            ? `${tentatives} tentative${(tentatives || 0) > 1 ? 's' : ''} sans réponse, ${restants} essai${restants > 1 ? 's' : ''} avant le pot commun.`
            : `Un clic crée la prochaine action. ${MAX_TENTATIVES} essais sans réponse renvoient le prospect au pot commun.`}
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {RESULTATS_APPEL.map(r => {
          const Icone = ICONES[r.value]
          return (
            <button
              key={r.value}
              type="button"
              className={`btn ${choix === r.value ? 'btn-primary' : 'btn-outline'}`}
              title={r.aide}
              disabled={envoi}
              onClick={() => cliquer(r.value)}
            >
              <Icone size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              {r.label}
            </button>
          )
        })}
      </div>

      {besoinDetail && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {choix === 'a_rappeler' && (
            <FloatInput type="datetime-local" label="Rappeler le" value={rappel} onChange={setRappel} />
          )}
          {choix === 'pas_interesse' && (
            <FloatSelect
              label="Motif"
              value={motif}
              onChange={setMotif}
              options={[{ value: '', label: 'Choisir…' }, ...MOTIFS_PERTE.map(m => ({ value: m, label: m }))]}
            />
          )}
          <FloatInput label="Note (facultatif)" value={note} onChange={setNote} />
          <div>
            <Button variant="primary" onClick={() => void valider(choix!)} disabled={envoi}>
              {envoi ? 'Enregistrement…' : 'Enregistrer le résultat'}
            </Button>
          </div>
        </div>
      )}

      {retour && (
        <div className="text-sm" role="status" style={{ color: retour.ok ? '#1B7F3B' : '#D62828' }}>{retour.texte}</div>
      )}
    </div>
  )
}
