import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import PageHeading from '../components/PageHeading.jsx'
import { fetchRentals } from '../services/rentalsApi.js'
import { createContract, fetchContracts } from '../services/contractsApi.js'
import './Contrats.css'

const defaultConditions = `Le véhicule est remis au locataire en bon état de fonctionnement.\nLe locataire s'engage à restituer le véhicule à la date convenue et dans son état initial.\nTout retard ou dommage fera l'objet d'une évaluation conformément aux conditions de l'agence.`

function clientLabel(row) {
  return [row?.CLIENT_FIRST_NAME, row?.CLIENT_LAST_NAME].filter(Boolean).join(' ') || `Client #${row?.CLIENT_ID ?? '—'}`
}

function formatDocumentDate(value) {
  if (!value) return 'À renseigner'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'À renseigner'
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(date)
}

function dateInputValue(value) {
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatMoney(value) {
  return `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(value) || 0)} MAD`
}

function getDuration(startDate, endDate) {
  const start = dateInputValue(startDate)
  const end = dateInputValue(endDate)
  if (!start || !end) return 0
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  return Math.max(0, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000))
}

function makeContractNumber(contracts) {
  const year = new Date().getFullYear()
  const prefix = `CTR-${year}-`
  const used = new Set(contracts.map((contract) => String(contract.CONTRACT_NUMBER || '').toUpperCase()))
  const numbers = contracts
    .map((contract) => String(contract.CONTRACT_NUMBER || '').match(new RegExp(`^CTR-${year}-(\\d+)$`, 'i')))
    .filter(Boolean)
    .map((match) => Number(match[1]))
  let sequence = Math.max(0, ...numbers) + 1
  let candidate = `${prefix}${String(sequence).padStart(4, '0')}`
  while (used.has(candidate.toUpperCase())) {
    sequence += 1
    candidate = `${prefix}${String(sequence).padStart(4, '0')}`
  }
  return candidate
}

function PrintIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" /><path d="M18 11h.01" /></svg>
}

export default function Contrats() {
  const [rentals, setRentals] = useState([])
  const [contracts, setContracts] = useState([])
  const [rentalStatus, setRentalStatus] = useState('loading')
  const [contractStatus, setContractStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [rentalId, setRentalId] = useState('')
  const [termsText, setTermsText] = useState(defaultConditions)
  const [selectedContractId, setSelectedContractId] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const submissionInProgress = useRef(false)
  const [message, setMessage] = useState(null)

  async function loadData(signal) {
    setRentalStatus('loading')
    setContractStatus('loading')
    const [rentalResult, contractResult] = await Promise.allSettled([
      fetchRentals({ signal }),
      fetchContracts({ signal }),
    ])
    if (signal?.aborted) return
    if (rentalResult.status === 'fulfilled') {
      setRentals(rentalResult.value)
      setRentalStatus('ready')
    } else {
      setRentalStatus('error')
      setLoadError(rentalResult.reason?.message || 'Impossible de charger les locations.')
    }
    if (contractResult.status === 'fulfilled') {
      setContracts(contractResult.value)
      setContractStatus('ready')
    } else {
      setContractStatus('error')
      setLoadError((current) => current || contractResult.reason?.message || 'Impossible de charger les contrats.')
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    loadData(controller.signal)
    return () => controller.abort()
  }, [])

  const contractedRentalIds = useMemo(() => new Set(contracts.map((contract) => String(contract.RENTAL_ID))), [contracts])
  const availableRentals = useMemo(() => rentals.filter((rental) => !contractedRentalIds.has(String(rental.RENTAL_ID))), [rentals, contractedRentalIds])
  const selectedRental = rentals.find((rental) => String(rental.RENTAL_ID) === rentalId)
  const savedContract = contracts.find((contract) => String(contract.CONTRACT_ID) === selectedContractId)
  const preview = savedContract || (selectedRental ? {
    CONTRACT_NUMBER: makeContractNumber(contracts),
    RENTAL_ID: selectedRental.RENTAL_ID,
    STATUS: 'DRAFT',
    TERMS_TEXT: termsText,
    CLIENT_ID: selectedRental.CLIENT_ID,
    VEHICLE_ID: selectedRental.VEHICLE_ID,
    START_DATE: selectedRental.START_DATE,
    END_DATE: selectedRental.END_DATE,
    DAILY_RATE: selectedRental.DAILY_RATE,
    TOTAL_AMOUNT: selectedRental.TOTAL_AMOUNT,
    CLIENT_FIRST_NAME: selectedRental.CLIENT_FIRST_NAME,
    CLIENT_LAST_NAME: selectedRental.CLIENT_LAST_NAME,
    CLIENT_PHONE: selectedRental.CLIENT_PHONE,
    CLIENT_EMAIL: selectedRental.CLIENT_EMAIL,
    VEHICLE_BRAND: selectedRental.VEHICLE_BRAND,
    VEHICLE_MODEL: selectedRental.VEHICLE_MODEL,
    VEHICLE_REGISTRATION_NUMBER: selectedRental.VEHICLE_REGISTRATION_NUMBER,
  } : null)
  const duration = getDuration(preview?.START_DATE, preview?.END_DATE)

  function selectRental(value) {
    setRentalId(value)
    setSelectedContractId('')
    setMessage(null)
  }

  function selectSavedContract(value) {
    setSelectedContractId(value)
    setRentalId('')
    setMessage(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submissionInProgress.current) return
    if (!selectedRental || contractedRentalIds.has(String(selectedRental.RENTAL_ID))) {
      setMessage({ type: 'error', text: 'Choisissez une location sans contrat enregistré.' })
      return
    }
    if (!termsText.trim()) {
      setMessage({ type: 'error', text: 'Veuillez saisir les conditions du contrat.' })
      return
    }
    submissionInProgress.current = true
    setIsSaving(true)
    setMessage(null)
    try {
      const contract = await createContract({
        rentalId: Number(selectedRental.RENTAL_ID),
        contractNumber: makeContractNumber(contracts),
        termsText: termsText.trim(),
      })
      const [contractResult, rentalResult] = await Promise.allSettled([fetchContracts(), fetchRentals()])
      const refreshedContracts = contractResult.status === 'fulfilled'
        ? contractResult.value
        : [contract, ...contracts.filter((item) => String(item.CONTRACT_ID) !== String(contract.CONTRACT_ID))]
      setContracts(refreshedContracts)
      if (rentalResult.status === 'fulfilled') setRentals(rentalResult.value)
      setRentalId('')
      setTermsText(defaultConditions)
      setSelectedContractId(String(contract.CONTRACT_ID))
      const refreshWarning = contractResult.status === 'rejected' || rentalResult.status === 'rejected'
        ? ' Le contrat est enregistré, mais le rafraîchissement des listes a échoué.'
        : ''
      setMessage({ type: 'success', text: `Le contrat ${contract.CONTRACT_NUMBER} a été enregistré avec le statut ${contract.STATUS}.${refreshWarning}` })
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'Impossible d’enregistrer le contrat.' })
    } finally {
      submissionInProgress.current = false
      setIsSaving(false)
    }
  }

  function handlePrint() {
    if (!preview || (!savedContract && !selectedRental)) return
    const removePrintClass = () => document.body.classList.remove('printing-contract')
    document.body.classList.add('printing-contract')
    window.addEventListener('afterprint', removePrintClass, { once: true })
    window.print()
  }

  const isSavedPreview = Boolean(savedContract)
  const canSave = Boolean(selectedRental) && !isSaving && rentalStatus === 'ready' && contractStatus === 'ready'

  return (
    <div className="contract-page">
      <PageHeading eyebrow="DOCUMENTS DE LOCATION" title="Contrats" description="Créez et consultez les contrats associés aux locations enregistrées.">
        <span className="contract-draft-badge"><span /> {isSavedPreview ? `Statut : ${savedContract.STATUS}` : 'Aperçu — non enregistré'}</span>
      </PageHeading>

      <div className="contract-workspace">
        <section className="contract-form-column contract-panel">
          <div className="contract-panel-heading">
            <span className="contract-heading-icon"><Icon name="contract" size={18} /></span>
            <div><h3>Informations du contrat</h3><p>Les détails de la location sont chargés depuis l’API.</p></div>
          </div>

          <form className="contract-form" onSubmit={handleSubmit} noValidate>
            <div className="contract-form-section">
              <div className="contract-section-title"><span>01</span><strong>Location et contrat</strong></div>
              <div className="contract-fields-grid">
                <label className="contract-field contract-field-wide"><span>Contrats enregistrés</span><select value={selectedContractId} onChange={(event) => selectSavedContract(event.target.value)} disabled={contractStatus !== 'ready'}><option value="">Créer un nouveau contrat…</option>{contracts.map((contract) => <option key={contract.CONTRACT_ID} value={String(contract.CONTRACT_ID)}>{contract.CONTRACT_NUMBER} · {clientLabel(contract)} · {contract.STATUS}</option>)}</select></label>
                <label className="contract-field contract-field-wide"><span>Location disponible <i>*</i></span><select value={rentalId} onChange={(event) => selectRental(event.target.value)} disabled={!availableRentals.length || rentalStatus !== 'ready' || contractStatus !== 'ready'} required><option value="">{rentalStatus === 'loading' || contractStatus === 'loading' ? 'Chargement des locations…' : rentalStatus === 'error' || contractStatus === 'error' ? 'API indisponible' : 'Sélectionner une location'}</option>{availableRentals.map((rental) => <option key={rental.RENTAL_ID} value={String(rental.RENTAL_ID)}>Location #{rental.RENTAL_ID} · {clientLabel(rental)} · {rental.VEHICLE_BRAND} {rental.VEHICLE_MODEL}</option>)}</select>{loadError && <small className="contract-field-error">{loadError}</small>}{rentalStatus === 'ready' && contractStatus === 'ready' && !availableRentals.length && <small>Toutes les locations ont déjà un contrat.</small>}</label>
                {preview && <label className="contract-field"><span>N° de contrat</span><input value={preview.CONTRACT_NUMBER} readOnly /></label>}
                {preview && <label className="contract-field"><span>Statut</span><input value={preview.STATUS || 'DRAFT'} readOnly /></label>}
              </div>
            </div>

            {preview && <div className="contract-form-section">
              <div className="contract-section-title"><span>02</span><strong>Détails de la location</strong></div>
              <div className="contract-fields-grid">
                <div className="contract-calculated"><span>Locataire</span><output>{clientLabel(preview)}</output></div>
                <div className="contract-calculated"><span>Véhicule</span><output>{preview.VEHICLE_BRAND} {preview.VEHICLE_MODEL}</output></div>
                <div className="contract-calculated"><span>Immatriculation</span><output>{preview.VEHICLE_REGISTRATION_NUMBER || '—'}</output></div>
                <div className="contract-calculated"><span>Durée</span><output>{duration} jour{duration > 1 ? 's' : ''}</output><Icon name="calendar" size={17} /></div>
                <div className="contract-calculated"><span>Prix journalier</span><output>{formatMoney(preview.DAILY_RATE)}</output></div>
                <div className="contract-calculated contract-total-field"><span>Montant total</span><output>{formatMoney(preview.TOTAL_AMOUNT)}</output><Icon name="payment" size={17} /></div>
                <div className="contract-calculated"><span>Début</span><output>{formatDocumentDate(preview.START_DATE)}</output></div>
                <div className="contract-calculated"><span>Fin</span><output>{formatDocumentDate(preview.END_DATE)}</output></div>
              </div>
            </div>}

            <div className="contract-form-section contract-conditions-section">
              <div className="contract-section-title"><span>03</span><strong>Conditions de location</strong></div>
              <label className="contract-field"><span>Conditions générales <i>*</i></span><textarea rows="4" value={isSavedPreview ? (savedContract.TERMS_TEXT || '') : termsText} onChange={(event) => setTermsText(event.target.value)} disabled={isSavedPreview} required /></label>
            </div>

            {message && <div className={message.type === 'success' ? 'contract-success-message' : 'contract-validation-error'} role={message.type === 'success' ? 'status' : 'alert'}><Icon name={message.type === 'success' ? 'check' : 'clock'} size={16} />{message.text}</div>}
            <div className="contract-form-actions"><button type="button" className="button-secondary" onClick={() => { setRentalId(''); setSelectedContractId(''); setTermsText(defaultConditions); setMessage(null) }} disabled={isSaving}><Icon name="close" size={16} /> Nouveau</button><button type="submit" className="button-primary" disabled={!canSave || submissionInProgress.current}>{isSaving ? 'Enregistrement en cours…' : 'Enregistrer le contrat'}</button></div>
          </form>
        </section>

        <section className="contract-preview-column">
          <div className="contract-preview-toolbar">
            <div><span className="contract-preview-icon"><Icon name="contract" size={17} /></span><div><h3>Aperçu du document</h3><p>{isSavedPreview ? 'Contrat enregistré dans la base de données.' : 'Aperçu préparé à partir de la location sélectionnée.'}</p></div></div>
            <button type="button" className="contract-print-button" onClick={handlePrint} disabled={!preview}><PrintIcon /> Imprimer</button>
          </div>

          <article className="contract-preview-paper" aria-label="Aperçu imprimable du contrat de location">
            <div className="contract-paper-topline"><div className="contract-paper-brand"><span className="contract-paper-logo"><Icon name="vehicles" size={21} /></span><div><strong>rental<span>o</span></strong><small>AGENCE DE LOCATION</small></div></div><span className="contract-paper-copy">ORIGINAL · CLIENT</span></div>
            <div className="contract-agency-line"><span>Gestion de flotte & location de véhicules</span><span>Coordonnées de l’agence à renseigner</span></div>

            <div className="contract-document-heading"><div className="contract-document-kicker">DOCUMENT DE LOCATION</div><h2>CONTRAT DE LOCATION<br />DE VÉHICULE</h2><div className="contract-document-ref"><span>CONTRAT N°</span><strong>{preview?.CONTRACT_NUMBER || '—'}</strong><i /><span>STATUT</span><strong>{preview?.STATUS || 'DRAFT'}</strong></div></div>

            <div className="contract-document-section"><div className="contract-document-section-title"><span>01</span> PARTIES AU CONTRAT</div><div className="contract-document-grid"><div><small>LE LOCATAIRE</small><strong>{preview ? clientLabel(preview) : 'Sélectionner une location'}</strong><span>Tél. : {preview?.CLIENT_PHONE || 'À renseigner'}</span>{preview?.CLIENT_EMAIL && <span>{preview.CLIENT_EMAIL}</span>}</div><div><small>L’AGENCE</small><strong>Rentalo — Gestion de flotte</strong><span>Agence de location de véhicules</span><span>Coordonnées à renseigner</span></div></div></div>

            <div className="contract-document-section"><div className="contract-document-section-title"><span>02</span> VÉHICULE LOUÉ</div><div className="contract-vehicle-summary"><div className="contract-vehicle-symbol"><Icon name="vehicles" size={23} /></div><div className="contract-vehicle-name"><strong>{preview ? `${preview.VEHICLE_BRAND} ${preview.VEHICLE_MODEL}` : 'Véhicule à renseigner'}</strong><span>Véhicule de location</span></div><div className="contract-registration"><small>IMMATRICULATION</small><strong>{preview?.VEHICLE_REGISTRATION_NUMBER || 'À renseigner'}</strong></div></div></div>

            <div className="contract-document-section"><div className="contract-document-section-title"><span>03</span> DÉTAILS DE LA LOCATION</div><div className="contract-rental-dates"><div><small>DÉBUT DE LOCATION</small><strong>{formatDocumentDate(preview?.START_DATE)}</strong></div><Icon name="arrow" size={16} /><div><small>FIN DE LOCATION</small><strong>{formatDocumentDate(preview?.END_DATE)}</strong></div><div className="contract-duration-box"><small>DURÉE</small><strong>{duration} jour{duration > 1 ? 's' : ''}</strong></div></div><div className="contract-price-table"><div><span>Prix de location journalier</span><strong>{formatMoney(preview?.DAILY_RATE)}</strong></div><div><span>Durée de location</span><strong>{duration} jour{duration > 1 ? 's' : ''}</strong></div><div className="contract-price-total"><span>Montant total de la location</span><strong>{formatMoney(preview?.TOTAL_AMOUNT)}</strong></div></div></div>

            <div className="contract-document-section contract-terms-section"><div className="contract-document-section-title"><span>04</span> CONDITIONS GÉNÉRALES</div><p className="contract-terms-text">{preview?.TERMS_TEXT || (!isSavedPreview ? termsText : '') || 'Les conditions générales seront précisées par l’agence.'}</p></div>

            <div className="contract-signatures"><div><strong>Pour l’agence</strong><span>Emplacement de signature</span><i /></div><div><strong>Le locataire</strong><span>Emplacement de signature</span><i /></div></div>
            <div className="contract-paper-footer"><span>Rentalo · Contrat de location de véhicule · {preview?.STATUS || 'DRAFT'}</span><span>{preview?.CONTRACT_NUMBER || ''}</span></div>
            {!isSavedPreview && <div className="contract-demo-watermark">APERÇU</div>}
          </article>
        </section>
      </div>
    </div>
  )
}
