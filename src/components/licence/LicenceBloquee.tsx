import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth/AuthContext'
import { Button } from '../ui/Button'
import { creerLienPaiement } from '../../lib/licence/paiementEnLigne'

interface FactureDue { id: string; numero: string; montant_ttc: number }

/** Bloque l'interface des utilisateurs d'une entreprise dont la licence est suspendue ou résiliée. Le Grand Admin n'est jamais bloqué. */
export function LicenceBloquee() {
  const { profile, signOut } = useAuth()
  const [statut, setStatut] = useState<string | null>(null)
  const [due, setDue] = useState<FactureDue | null>(null)
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)
  const orgId = profile?.organisation_id
  const concerne = !!profile && profile.role !== 'admin' && !!orgId

  useEffect(() => {
    if (!concerne) return
    let actif = true
    const lire = () => supabase.from('licences').select('id, statut').eq('organisation_id', orgId!).maybeSingle().then(async ({ data }) => {
      if (!actif) return
      setStatut(data?.statut ?? null)
      if (data && data.statut === 'suspendue') {
        const { data: f } = await supabase.from('licence_factures').select('id, numero, montant_ttc').eq('licence_id', data.id).neq('statut', 'payee').order('periode_debut').limit(1).maybeSingle()
        if (actif) setDue((f as FactureDue | null) ?? null)
      } else setDue(null)
    })
    void lire()
    const t = window.setInterval(lire, 5 * 60 * 1000)
    return () => { actif = false; window.clearInterval(t) }
  }, [concerne, orgId])

  async function payer() {
    if (!due) return
    setErreur(''); setEnCours(true)
    const r = await creerLienPaiement(due.id)
    setEnCours(false)
    if (!r.url) { setErreur(r.erreur || 'Paiement indisponible.'); return }
    window.location.href = r.url
  }

  if (!concerne || (statut !== 'suspendue' && statut !== 'resiliee')) return null
  return (
    <div className="modal-overlay" role="alertdialog" aria-modal="true" aria-label="Licence suspendue" style={{ zIndex: 9999 }}>
      <div className="modal" style={{ maxWidth: 480, textAlign: 'center' }}>
        <div className="modal-body" style={{ padding: 28 }}>
          <Lock size={28} />
          <h2 style={{ margin: '12px 0 6px' }}>{statut === 'resiliee' ? 'Licence résiliée' : 'Licence suspendue'}</h2>
          <p className="text-muted">{statut === 'resiliee' ? 'La licence de votre entreprise a pris fin.' : 'Un règlement de votre licence est en attente.'} L'accès à Renova OS reprendra dès la régularisation. Contactez Reno Soluces : contact@renosoluces.fr.</p>
          {due && statut === 'suspendue' && (
            <div style={{ margin: '14px 0' }}>
              <Button onClick={() => void payer()} disabled={enCours}>{enCours ? 'Redirection…' : `Payer ${Number(due.montant_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € (facture ${due.numero})`}</Button>
              <p className="text-muted" style={{ fontSize: 12, marginTop: 6 }}>Paiement sécurisé par carte ou prélèvement SEPA. L'accès est rétabli dès la confirmation du paiement.</p>
              {erreur && <p style={{ color: 'var(--danger, #b42318)', fontSize: 13 }}>{erreur}</p>}
            </div>
          )}
          <Button variant="ghost" onClick={() => void signOut()}>Se déconnecter</Button>
        </div>
      </div>
    </div>
  )
}
