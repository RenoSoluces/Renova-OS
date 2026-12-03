import jsPDF from 'jspdf'

type RGB = readonly [number, number, number]
const C = { ink: [24, 34, 29] as RGB, vert: [31, 69, 54] as RGB, moyen: [62, 120, 92] as RGB, fond: [246, 249, 247] as RGB, gris: [112, 122, 116] as RGB, trait: [222, 228, 224] as RGB }
const safe = (v: unknown) => String(v ?? '').replace(/·/g, '.').replace(/[‑‐]/g, '-').replace(/[  ]/g, ' ')
const euro = (n: number) => { const v = Number(n) || 0; const [a, b] = Math.abs(v).toFixed(2).split('.'); return `${v < 0 ? '-' : ''}${a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${b} €` }
const dateFr = (v?: string | null) => (v ? new Date(v.length <= 10 ? `${v}T12:00:00` : v).toLocaleDateString('fr-FR') : '')

export interface FournisseurFacture { nom: string; forme?: string; capital?: string; siret?: string; tva?: string; adresse?: string; telephone?: string; email?: string; iban?: string; bic?: string; banque?: string; logo?: string }
export interface DonneesFactureLicence {
  numero: string; emiseLe: string; periodeDebut: string; periodeFin: string; formule: 'mensuel' | 'annuel'
  nbLicences: number; prixHtMensuel: number; remiseAnnuellePct: number
  montantHt: number; montantTtc: number; tvaTaux: number
  client: { nom: string; forme?: string | null; siret?: string | null; adresse?: string; email?: string | null }
  fournisseur: FournisseurFacture; sepaActif: boolean
  payeeLe?: string | null
}

/** Facture d'une licence Renova OS, dans la même présentation que les factures de dossiers. */
export function genererFactureLicencePDF(d: DonneesFactureLicence): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight(), M = 16, W = PW - 2 * M
  const f = d.fournisseur
  const txt = (c: RGB) => doc.setTextColor(...c)
  const label = (s: string, x: number, y: number) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); txt(C.moyen); doc.text(s.toUpperCase(), x, y, { charSpace: 0.6 }) }

  doc.setFillColor(...C.vert); doc.rect(0, 0, PW, 2.2, 'F')
  let x = M
  if (f.logo && f.logo.startsWith('data:image')) { try { doc.addImage(f.logo, f.logo.includes('image/png') ? 'PNG' : 'JPEG', M, 13, 22, 22, undefined, 'FAST'); x = M + 27 } catch { /* logo illisible */ } }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); txt(C.vert); doc.text(safe(f.nom), x, 23)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); txt(C.gris)
  const sub = [f.forme, f.capital ? `capital ${f.capital} €` : ''].filter(Boolean).join(' . ')
  if (sub) doc.text(safe(sub), x, 28.5)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(29); txt(C.ink); doc.text('FACTURE', PW - M, 23, { align: 'right', charSpace: 1.4 })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); txt(C.gris)
  doc.text(safe(`N° ${d.numero}`), PW - M, 30, { align: 'right' }); doc.text(safe(`Émise le ${dateFr(d.emiseLe)}`), PW - M, 36, { align: 'right' })
  doc.setDrawColor(...C.vert); doc.setLineWidth(0.5); doc.line(M, 42, PW - M, 42)

  let y = 48; const h = 17, cw = W / 3
  doc.setFillColor(...C.fond); doc.roundedRect(M, y, W, h, 2, 2, 'F')
  const cells: [string, string][] = [['Prestation', 'Licence Renova OS'], ['Période', `${dateFr(d.periodeDebut)} au ${dateFr(d.periodeFin)}`], ['Total TTC', euro(d.montantTtc)]]
  cells.forEach(([k, v], i) => { const cx = M + i * cw + 5; label(k, cx, y + 6); doc.setFont('helvetica', 'bold'); doc.setFontSize(i === 2 ? 11.5 : 9.3); txt(C.ink); doc.text(safe(v), cx, y + 13); if (i > 0) { doc.setDrawColor(...C.trait); doc.line(M + i * cw, y + 3, M + i * cw, y + h - 3) } })
  y += h + 10

  const col = (W - 12) / 2, x2 = M + col + 12
  label('Émetteur', M, y); label('Facturé à', x2, y); doc.setDrawColor(...C.trait); doc.line(M, y + 2, M + col, y + 2); doc.line(x2, y + 2, PW - M, y + 2)
  let ya = y + 8, yb = y + 8
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); txt(C.ink); doc.text(safe(f.nom), M, ya); ya += 5; doc.text(safe(d.client.nom), x2, yb); yb += 5
  const emetteur = [f.adresse, f.siret ? `SIRET : ${f.siret}` : '', f.tva ? `TVA intracommunautaire : ${f.tva}` : '', [f.telephone, f.email].filter(Boolean).join(' . ')].filter(Boolean) as string[]
  const client = [d.client.forme || '', d.client.adresse || '', d.client.siret ? `SIRET : ${d.client.siret}` : '', d.client.email || ''].filter(Boolean) as string[]
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); txt(C.gris)
  for (const l of emetteur) for (const s of doc.splitTextToSize(safe(l), col) as string[]) { doc.text(s, M, ya); ya += 4.2 }
  for (const l of client) for (const s of doc.splitTextToSize(safe(l), col) as string[]) { doc.text(s, x2, yb); yb += 4.2 }
  y = Math.max(ya, yb) + 10

  label('Détail de la facturation', M, y); y += 7
  doc.setFillColor(...C.fond); doc.rect(M, y - 4, W, 8, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); txt(C.gris)
  doc.text('DÉSIGNATION', M + 2, y + 1); doc.text('QTÉ', PW - M - 62, y + 1, { align: 'right' }); doc.text('PRIX HT', PW - M - 34, y + 1, { align: 'right' }); doc.text('MONTANT HT', PW - M - 2, y + 1, { align: 'right' })
  y += 9
  const annuel = d.formule === 'annuel'
  const designation = `Licence d'utilisation de la plateforme Renova OS - offre ${annuel ? 'annuelle' : 'mensuelle'}\nPériode du ${dateFr(d.periodeDebut)} au ${dateFr(d.periodeFin)}${annuel && d.remiseAnnuellePct ? ` (remise annuelle de ${d.remiseAnnuellePct} %)` : ''}`
  const rows = doc.splitTextToSize(safe(designation), W - 96) as string[]
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); txt(C.ink); doc.text(rows, M + 2, y)
  const mois = annuel ? 12 : 1
  doc.text(String(d.nbLicences), PW - M - 62, y, { align: 'right' }); doc.text(euro(d.prixHtMensuel * mois * (annuel ? 1 - d.remiseAnnuellePct / 100 : 1)), PW - M - 34, y, { align: 'right' }); doc.text(euro(d.montantHt), PW - M - 2, y, { align: 'right' })
  y += Math.max(8, rows.length * 4.2 + 3); doc.setDrawColor(...C.trait); doc.setLineWidth(0.2); doc.line(M, y, PW - M, y); y += 8

  const tx = PW - M - 82; const tva = d.montantTtc - d.montantHt
  const totaux: [string, string, boolean][] = [['Total HT', euro(d.montantHt), false], [`TVA ${d.tvaTaux} %`, euro(tva), false], ['TOTAL TTC', euro(d.montantTtc), true]]
  for (const [k, v, gras] of totaux) { if (gras) { doc.setDrawColor(...C.trait); doc.line(tx, y - 4, PW - M, y - 4) } doc.setFont('helvetica', gras ? 'bold' : 'normal'); doc.setFontSize(gras ? 11 : 9); txt(gras ? C.ink : C.gris); doc.text(k, tx, y); doc.text(v, PW - M, y, { align: 'right' }); y += gras ? 8 : 6 }
  y += 2; doc.setFillColor(...C.vert); doc.roundedRect(tx - 4, y - 2, 86, 15, 2, 2, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(190, 215, 200); doc.text(d.payeeLe ? 'RÉGLÉE' : 'À RÉGLER', tx + 1, y + 4, { charSpace: 0.6 })
  doc.setFontSize(12.5); doc.setTextColor(255, 255, 255); doc.text(d.payeeLe ? `Payée le ${dateFr(d.payeeLe)}` : euro(d.montantTtc), PW - M - 2, y + 10, { align: 'right' })
  y += 24

  // Règlement par virement
  if (!d.sepaActif && (f.iban || f.bic)) {
    label('Règlement par virement', M, y); doc.setDrawColor(...C.trait); doc.line(M, y + 2, PW - M, y + 2); y += 8
    const lignes: [string, string][] = [['Bénéficiaire', f.nom], ['IBAN', f.iban || ''], ['BIC', f.bic || ''], ...(f.banque ? [['Banque', f.banque] as [string, string]] : []), ['Référence à indiquer', d.numero]]
    for (const [k, v] of lignes) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); txt(C.gris); doc.text(k, M, y); doc.setFont('helvetica', 'bold'); txt(C.ink); doc.text(safe(v), M + 40, y); y += 5.2 }
    y += 4
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); txt(C.gris)
  const mentions = [
    d.sepaActif ? "Règlement par prélèvement SEPA à l'échéance." : 'Paiement à réception de facture, par virement.',
    "Pénalités de retard : 3 fois le taux d'intérêt légal. Indemnité forfaitaire pour frais de recouvrement : 40 €. Escompte pour paiement anticipé : néant.",
  ]
  for (const m of mentions) for (const s of doc.splitTextToSize(safe(m), W) as string[]) { doc.text(s, M, y); y += 4.2 }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setDrawColor(...C.trait); doc.setLineWidth(0.2); doc.line(M, PH - 13, PW - M, PH - 13)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); txt(C.gris)
    doc.text(safe([f.nom, f.siret ? `SIRET ${f.siret}` : '', f.tva ? `TVA ${f.tva}` : ''].filter(Boolean).join(' . ')), M, PH - 8)
    doc.text(`Page ${i}/${pages}`, PW - M, PH - 8, { align: 'right' })
  }
  return doc
}
