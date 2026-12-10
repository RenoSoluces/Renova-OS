import { useCallback, useEffect, useState } from 'react'
import { CreditCard, Download, Plus, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { FloatInput, FloatSelect } from '../components/ui/FloatInput'
import { conditionsLicence, VERSION_CONDITIONS } from '../lib/licence/conditionsLicence'
import { genererModelePDF } from '../lib/pdf/genererModelePDF'
import { genererFactureLicencePDF } from '../lib/pdf/genererFactureLicencePDF'
import { calculerFacture, economieAnnuelle, numeroFacture } from '../lib/licence/facturation'
import { creerLienPaiement } from '../lib/licence/paiementEnLigne'

interface Facture { id: string; numero: string; formule: string; periode_debut: string; periode_fin: string; montant_ht: number; montant_ttc: number; statut: string; emise_le: string; payee_le: string | null; mode_paiement: string | null }
interface Licence {
  formule: 'mensuel' | 'annuel'; remise_annuelle_pct: number; mandat_sepa: string
  id: string; organisation_id: string; statut: string; nb_licences: number; prix_ht_mensuel: number; engagement_mois: number; preavis_jours: number; essai_jours: number
  debut: string | null; client_raison_sociale: string | null; client_forme: string | null; client_siret: string | null
  client_adresse: string | null; client_code_postal: string | null; client_ville: string | null
  signataire_nom: string | null; signataire_fonction: string | null; signataire_email: string | null
  conditions_version: string | null; conditions_envoyees_le: string | null; acceptees_le: string | null; acceptees_par: string | null; notes: string | null
  organisation?: { nom: string } | null
}

const STATUTS: Record<string, string> = { brouillon: 'Brouillon', essai: 'Essai', active: 'Active', suspendue: 'Suspendue', resiliee: 'Résiliée' }
const dateFr = (v?: string | null) => (v ? new Date(v).toLocaleDateString('fr-FR') : '—')
const FOURNISSEUR_CLE = 'renova.licence.fournisseur'
const FOURNISSEUR_DEFAUT = { nom: 'Reno Soluces', siret: '', adresse: 'Trausse (Aude)', forme: '', capital: '', iban: '', bic: '', banque: '', tva: '', telephone: '', email: '', logo: '' }

export function LicencesPage() {
  const [licences, setLicences] = useState<Licence[]>([])
  const [edition, setEdition] = useState<Licence | null>(null)
  const [nouveau, setNouveau] = useState(false)
  const [nomNouveau, setNomNouveau] = useState('')
  const [message, setMessage] = useState('')
  const [lien, setLien] = useState<{ url: string; numero: string; copie: boolean; erreur?: string } | null>(null)
  const [factureDe, setFactureDe] = useState<Licence | null>(null)
  const [factures, setFactures] = useState<Facture[]>([])
  const [fournisseur, setFournisseur] = useState(() => {
    try { return { ...FOURNISSEUR_DEFAUT, ...JSON.parse(localStorage.getItem(FOURNISSEUR_CLE) || '{}') } } catch { return { ...FOURNISSEUR_DEFAUT } }
  })

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from('licences').select('*, organisation:organisations(nom)').order('created_at', { ascending: false })
    if (error) setMessage(`Lecture impossible : ${error.message}`)
    setLicences(((data || []) as any[]).map(l => ({ ...l, organisation: Array.isArray(l.organisation) ? l.organisation[0] : l.organisation })))
  }, [])
  useEffect(() => { void charger() }, [charger])
  // Les coordonnées du fournisseur viennent de la fiche entreprise (Paramètres) : elles priment sur le stockage local.
  useEffect(() => {
    void supabase.from('entreprises').select('raison_sociale, siret, adresse, code_postal, ville, telephone, email, logo_url, forme_juridique, capital_social, numero_tva, iban, bic, banque').limit(1).maybeSingle().then(({ data: e }) => {
      if (!e) return
      const cp = String(e.code_postal || '').replace(/\s/g, '')
      const adresse = [e.adresse, [cp, e.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ')
      setFournisseur((f: any) => ({
        ...f,
        nom: e.raison_sociale || f.nom, siret: e.siret || f.siret, adresse: adresse || f.adresse,
        forme: e.forme_juridique || f.forme, capital: e.capital_social || f.capital, tva: e.numero_tva || f.tva,
        telephone: e.telephone || f.telephone, email: e.email || f.email, logo: e.logo_url || f.logo,
        iban: e.iban || f.iban, bic: e.bic || f.bic, banque: e.banque || f.banque,
      }))
    })
  }, [])
  useEffect(() => { try { localStorage.setItem(FOURNISSEUR_CLE, JSON.stringify({ ...fournisseur, logo: '' })) } catch { /* stockage indisponible */ } }, [fournisseur])

  async function creer() {
    const nom = nomNouveau.trim()
    if (!nom) return
    setMessage('')
    const { data: org, error } = await supabase.from('organisations').insert({ nom, type: 'partenaire', actif: true, licences_max: 1, invitations_autorisees: false }).select('id').single()
    if (error || !org) { setMessage(`Création de l'entreprise impossible : ${error?.message}`); return }
    const { error: e2 } = await supabase.from('licences').insert({ organisation_id: org.id, client_raison_sociale: nom })
    if (e2) { setMessage(`Création de la licence impossible : ${e2.message}`); return }
    setNouveau(false); setNomNouveau(''); setMessage('Licence créée en brouillon : complétez les conditions puis envoyez-les au client.')
    void charger()
  }

  async function enregistrer(l: Licence) {
    const { organisation, id, ...champs } = l
    void organisation
    const { error } = await supabase.from('licences').update({ ...champs, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { setMessage(`Enregistrement impossible : ${error.message}`); return false }
    // Le nombre de comptes autorisés de l'entreprise suit la licence.
    await supabase.from('organisations').update({ licences_max: l.nb_licences, invitations_autorisees: false }).eq('id', l.organisation_id)
    setMessage('Licence enregistrée.'); void charger(); return true
  }

  const pdf = (l: Licence) => {
    const t = conditionsLicence({
      fournisseur: `${fournisseur.nom}${fournisseur.forme ? `, ${fournisseur.forme}` : ''}${fournisseur.capital ? ` au capital de ${fournisseur.capital} €` : ''}`, fournisseurSiret: fournisseur.siret, fournisseurAdresse: fournisseur.adresse,
      client: l.client_raison_sociale || l.organisation?.nom || '', clientForme: l.client_forme || undefined, clientSiret: l.client_siret || undefined,
      clientAdresse: [l.client_adresse, l.client_code_postal, l.client_ville].filter(Boolean).join(' '),
      nbLicences: l.nb_licences, prixHtMensuel: Number(l.prix_ht_mensuel), formule: l.formule, remiseAnnuellePct: Number(l.remise_annuelle_pct), engagementMois: l.engagement_mois, preavisJours: l.preavis_jours, essaiJours: l.essai_jours,
      debut: l.debut ? dateFr(l.debut) : undefined,
    })
    const blob = genererModelePDF({ titre: t.titre, corps: t.corps, emetteur: fournisseur.nom })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Contrat_licence_${(l.organisation?.nom || 'client').replace(/[^\w]+/g, '_')}.pdf`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  async function envoyerConditions(l: Licence) {
    const { error } = await supabase.from('licences').update({ conditions_version: VERSION_CONDITIONS, conditions_envoyees_le: new Date().toISOString(), acceptees_le: null, acceptees_par: null }).eq('id', l.id)
    setMessage(error ? `Impossible : ${error.message}` : 'Conditions soumises : le dirigeant du client devra les accepter à sa prochaine connexion.')
    void charger()
  }

  const chargerFactures = useCallback(async (l: Licence) => {
    const { data } = await supabase.from('licence_factures').select('*').eq('licence_id', l.id).order('periode_debut', { ascending: false })
    setFactures((data || []) as Facture[])
  }, [])
  async function ouvrirFactures(l: Licence) { setLien(null); setFactureDe(l); await chargerFactures(l) }

  async function creerFacture(l: Licence) {
    setMessage('')
    const { count } = await supabase.from('licence_factures').select('id', { count: 'exact', head: true })
    const derniere = factures.length ? [...factures.map(f => f.periode_fin)].sort().reverse()[0] : null
    const c = calculerFacture(l, derniere, l.debut)
    const annee = new Date().getFullYear()
    const { error } = await supabase.from('licence_factures').insert({
      licence_id: l.id, numero: numeroFacture(annee, (count || 0) + 1), formule: l.formule, periode_debut: c.debut, periode_fin: c.fin,
      montant_ht: c.montant_ht, tva_taux: c.tva_taux, montant_ttc: c.montant_ttc,
    })
    if (error) { setMessage(`Facture non créée : ${error.message}`); return }
    await chargerFactures(l)
  }

  async function statutFacture(l: Licence, f: Facture, statut: 'payee' | 'impayee', mode?: string) {
    const { error } = await supabase.from('licence_factures').update({ statut, payee_le: statut === 'payee' ? new Date().toISOString().slice(0, 10) : null, mode_paiement: statut === 'payee' ? mode || 'virement' : null }).eq('id', f.id)
    if (error) { setMessage(`Mise à jour impossible : ${error.message}`); return }
    setMessage(statut === 'impayee' ? 'Facture impayée : la licence est suspendue, le client n\'a plus accès à Renova OS.' : 'Facture réglée : la licence est de nouveau active.')
    await chargerFactures(l); void charger()
  }

  async function lienPaiement(f: Facture) {
    setLien(null)
    const r = await creerLienPaiement(f.id)
    if (!r.url) { setLien({ url: '', numero: f.numero, copie: false, erreur: r.erreur || 'Lien indisponible.' }); return }
    let copie = false
    try { await navigator.clipboard.writeText(r.url); copie = true } catch { /* copie manuelle via le bouton */ }
    setLien({ url: r.url, numero: f.numero, copie })
  }

  async function copierLien() {
    if (!lien?.url) return
    try { await navigator.clipboard.writeText(lien.url); setLien({ ...lien, copie: true }) } catch { /* sélection manuelle du champ */ }
  }

  const pdfFacture = (l: Licence, f: Facture) => {
    const doc = genererFactureLicencePDF({
      numero: f.numero, emiseLe: f.emise_le, periodeDebut: f.periode_debut, periodeFin: f.periode_fin, formule: f.formule as 'mensuel' | 'annuel',
      nbLicences: l.nb_licences, prixHtMensuel: Number(l.prix_ht_mensuel), remiseAnnuellePct: Number(l.remise_annuelle_pct),
      montantHt: Number(f.montant_ht), montantTtc: Number(f.montant_ttc), tvaTaux: 20,
      client: { nom: l.client_raison_sociale || l.organisation?.nom || '', forme: l.client_forme, siret: l.client_siret, adresse: [l.client_adresse, [l.client_code_postal, l.client_ville].filter(Boolean).join(' ')].filter(Boolean).join(', '), email: l.signataire_email },
      fournisseur: { ...fournisseur }, sepaActif: l.mandat_sepa === 'actif', payeeLe: f.payee_le,
    })
    doc.save(`${f.numero}.pdf`)
  }

  const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')) || 0)

  return (
    <div className="page">
      <div className="page-header">
        <div><h1 className="page-title">Licences</h1><p className="page-subtitle">Entreprises clientes de Renova OS : tarif, conditions, acceptation et statut</p></div>
        <div className="page-actions"><Button variant="primary" onClick={() => setNouveau(true)}><Plus size={16} /> Nouvelle licence</Button></div>
      </div>
      {message && <div className="card card-pad" role="status" style={{ marginBottom: 12 }}>{message}</div>}
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="font-semibold" style={{ marginBottom: 8 }}>Fournisseur (vous) — repris dans le contrat</div>
        <div className="grid grid-3 gap-3">
          <FloatInput label="Raison sociale" value={fournisseur.nom} onChange={v => setFournisseur((f: any) => ({ ...f, nom: v }))} />
          <FloatInput label="SIRET" value={fournisseur.siret} onChange={v => setFournisseur((f: any) => ({ ...f, siret: v }))} />
          <FloatInput label="Adresse" value={fournisseur.adresse} onChange={v => setFournisseur((f: any) => ({ ...f, adresse: v }))} />
        </div>
      </div>
      <div className="card">
        <table className="table">
          <thead><tr><th>Entreprise</th><th>Statut</th><th>Licences</th><th>Offre</th><th>Conditions</th><th></th></tr></thead>
          <tbody>
            {licences.length === 0 && <tr><td colSpan={6} className="text-muted">Aucune licence. Créez-en une pour votre premier client installateur.</td></tr>}
            {licences.map(l => (
              <tr key={l.id}>
                <td><b>{l.organisation?.nom || l.client_raison_sociale}</b></td>
                <td>{STATUTS[l.statut] || l.statut}</td>
                <td>{l.nb_licences}</td>
                <td>{l.formule === 'annuel' ? `Annuelle (−${Number(l.remise_annuelle_pct)} %)` : 'Mensuelle'} · {Number(l.prix_ht_mensuel).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €/mois</td>
                <td>{l.acceptees_le ? `Acceptées le ${dateFr(l.acceptees_le)} par ${l.acceptees_par}` : l.conditions_envoyees_le ? `Envoyées le ${dateFr(l.conditions_envoyees_le)}` : 'Non envoyées'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <Button variant="ghost" size="sm" onClick={() => setEdition(l)}>Modifier</Button>
                  <Button variant="ghost" size="sm" onClick={() => void ouvrirFactures(l)}>Factures</Button>
                  <Button variant="ghost" size="sm" onClick={() => pdf(l)} title="Télécharger le contrat"><Download size={14} /></Button>
                  <Button variant="ghost" size="sm" onClick={() => void envoyerConditions(l)} title="Soumettre les conditions à l'acceptation du client"><Send size={14} /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted" style={{ marginTop: 10 }}>Le texte du contrat est un projet à faire valider par un juriste avant la première signature. Une licence « suspendue » ou « résiliée » est un repère de gestion : l'arrêt effectif des accès se fait dans l'organigramme.</p>

      <Modal open={nouveau} onClose={() => setNouveau(false)} title="Nouvelle licence" footer={<><Button variant="ghost" onClick={() => setNouveau(false)}>Annuler</Button><Button variant="primary" onClick={() => void creer()} disabled={!nomNouveau.trim()}>Créer</Button></>}>
        <p className="text-sm text-muted" style={{ marginTop: 0 }}>Crée l'entreprise cliente (1 licence, création de comptes par le client désactivée) et une licence en brouillon à 39 € HT/mois.</p>
        <FloatInput label="Nom de l'entreprise" value={nomNouveau} onChange={setNomNouveau} />
      </Modal>

      {edition && (
        <Modal open onClose={() => setEdition(null)} title={`Licence — ${edition.organisation?.nom || ''}`} width={760}
          footer={<><Button variant="ghost" onClick={() => setEdition(null)}>Fermer</Button><Button variant="primary" onClick={async () => { if (await enregistrer(edition)) setEdition(null) }}>Enregistrer</Button></>}>
          <div className="grid grid-3 gap-3">
            <FloatSelect label="Statut" value={edition.statut} onChange={v => setEdition({ ...edition, statut: v })} options={Object.entries(STATUTS).map(([value, label]) => ({ value, label }))} />
            <FloatInput label="Nombre de licences" inputMode="numeric" value={edition.nb_licences} onChange={v => setEdition({ ...edition, nb_licences: Math.max(1, Math.round(num(v))) })} />
            <FloatInput label="Prix HT par mois et par licence (€)" inputMode="decimal" value={edition.prix_ht_mensuel} onChange={v => setEdition({ ...edition, prix_ht_mensuel: num(v) })} />
            <FloatSelect label="Offre" value={edition.formule} onChange={v => setEdition({ ...edition, formule: v as 'mensuel' | 'annuel' })} options={[{ value: 'mensuel', label: 'Mensuelle' }, { value: 'annuel', label: 'Annuelle (remise)' }]} />
            <FloatInput label="Remise offre annuelle (%)" inputMode="decimal" value={edition.remise_annuelle_pct} onChange={v => setEdition({ ...edition, remise_annuelle_pct: Math.min(99, num(v)) })} />
            <FloatSelect label="Mandat de prélèvement SEPA" value={edition.mandat_sepa} onChange={v => setEdition({ ...edition, mandat_sepa: v })} options={[{ value: 'aucun', label: 'Aucun (virement)' }, { value: 'en_attente', label: 'En attente de signature' }, { value: 'actif', label: 'Actif' }]} />
            <FloatInput label="Engagement (mois)" inputMode="numeric" value={edition.engagement_mois} onChange={v => setEdition({ ...edition, engagement_mois: Math.round(num(v)) })} />
            <FloatInput label="Préavis (jours)" inputMode="numeric" value={edition.preavis_jours} onChange={v => setEdition({ ...edition, preavis_jours: Math.round(num(v)) })} />
            <FloatInput label="Essai gratuit (jours)" inputMode="numeric" value={edition.essai_jours} onChange={v => setEdition({ ...edition, essai_jours: Math.round(num(v)) })} />
            <FloatInput label="Début" type="date" value={edition.debut || ''} onChange={v => setEdition({ ...edition, debut: v || null })} />
            <FloatInput label="Raison sociale" value={edition.client_raison_sociale} onChange={v => setEdition({ ...edition, client_raison_sociale: v })} />
            <FloatInput label="Forme juridique" value={edition.client_forme} onChange={v => setEdition({ ...edition, client_forme: v })} />
            <FloatInput label="SIRET" value={edition.client_siret} onChange={v => setEdition({ ...edition, client_siret: v })} />
            <FloatInput label="Adresse" value={edition.client_adresse} onChange={v => setEdition({ ...edition, client_adresse: v })} />
            <FloatInput label="Code postal" value={edition.client_code_postal} onChange={v => setEdition({ ...edition, client_code_postal: v })} />
            <FloatInput label="Ville" value={edition.client_ville} onChange={v => setEdition({ ...edition, client_ville: v })} />
            <FloatInput label="Signataire" value={edition.signataire_nom} onChange={v => setEdition({ ...edition, signataire_nom: v })} />
            <FloatInput label="Fonction" value={edition.signataire_fonction} onChange={v => setEdition({ ...edition, signataire_fonction: v })} />
            <FloatInput label="E-mail du signataire" value={edition.signataire_email} onChange={v => setEdition({ ...edition, signataire_email: v })} />
          </div>
        </Modal>
      )}

      {factureDe && (
        <Modal open onClose={() => setFactureDe(null)} title={`Factures — ${factureDe.organisation?.nom || ''}`} width={820}
          footer={<><Button variant="ghost" onClick={() => setFactureDe(null)}>Fermer</Button><Button variant="primary" onClick={() => void creerFacture(factureDe)}>Créer la prochaine facture</Button></>}>
          <p className="text-sm text-muted" style={{ marginTop: 0 }}>
            Offre {factureDe.formule === 'annuel' ? `annuelle : économie de ${economieAnnuelle(factureDe).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € HT par an` : 'mensuelle'}.
            Marquer une facture « impayée » suspend immédiatement la licence ; la marquer « réglée » la réactive.
          </p>
          {lien && (
            <div className="card card-pad" role="status" style={{ marginBottom: 12 }}>
              {lien.erreur ? (
                <p style={{ margin: 0, color: 'var(--danger, #b42318)' }}>Lien de paiement impossible : {lien.erreur}</p>
              ) : (
                <>
                  <strong>Lien de paiement — facture {lien.numero}</strong>
                  <p className="text-sm text-muted" style={{ margin: '4px 0 8px' }}>{lien.copie ? 'Lien copié. ' : ''}Le client règle par carte ou prélèvement SEPA ; la licence est réactivée automatiquement après le paiement.</p>
                  <input readOnly value={lien.url} onFocus={e => e.currentTarget.select()} aria-label="Lien de paiement" style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border, #d0d5dd)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }} />
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <Button variant="primary" size="sm" onClick={() => void copierLien()}>{lien.copie ? 'Copié ✓' : 'Copier le lien'}</Button>
                    <Button variant="ghost" size="sm" onClick={() => window.open(lien.url, '_blank', 'noopener')}>Ouvrir</Button>
                    <Button variant="ghost" size="sm" onClick={() => { window.location.href = `mailto:${factureDe.signataire_email || ''}?subject=${encodeURIComponent(`Facture ${lien.numero} — licence Renova OS`)}&body=${encodeURIComponent(`Bonjour,\n\nVoici le lien pour régler la facture ${lien.numero} de votre licence Renova OS (carte ou prélèvement SEPA) :\n${lien.url}\n\nMerci.`)}` }}>Écrire un e-mail</Button>
                  </div>
                </>
              )}
            </div>
          )}
          <table className="table">
            <thead><tr><th>N°</th><th>Période</th><th>TTC</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {factures.length === 0 && <tr><td colSpan={5} className="text-muted">Aucune facture.</td></tr>}
              {factures.map(f => (
                <tr key={f.id}>
                  <td>{f.numero}</td>
                  <td>{dateFr(f.periode_debut)} → {dateFr(f.periode_fin)}</td>
                  <td>{Number(f.montant_ttc).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €</td>
                  <td>{f.statut === 'payee' ? `Réglée${f.mode_paiement ? ` (${f.mode_paiement})` : ''}` : f.statut === 'impayee' ? 'Impayée' : 'Émise'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Button variant="ghost" size="sm" onClick={() => pdfFacture(factureDe, f)}><Download size={14} /></Button>
                    {f.statut !== 'payee' && <Button variant="ghost" size="sm" onClick={() => void lienPaiement(f)} title="Copier un lien de paiement Stripe"><CreditCard size={14} /></Button>}
                    {f.statut !== 'payee' && <Button variant="ghost" size="sm" onClick={() => void statutFacture(factureDe, f, 'payee', factureDe.mandat_sepa === 'actif' ? 'prelevement' : 'virement')}>Réglée</Button>}
                    {f.statut !== 'impayee' && f.statut !== 'payee' && <Button variant="ghost" size="sm" onClick={() => void statutFacture(factureDe, f, 'impayee')}>Impayée</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  )
}
