import { useEffect, useMemo, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import Icon from '../components/Icon.jsx'
import { fetchClients } from '../services/clientsApi.js'
import { createRental, fetchRentals, returnRental } from '../services/rentalsApi.js'
import { fetchVehicles } from '../services/vehiclesApi.js'
import './Locations.css'

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function dateKey(value) {
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(value) {
  const key = dateKey(value)
  if (!key) return '—'
  const date = new Date(`${key}T12:00:00`)
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '—'
  return `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(value))} MAD`
}

function rentalStatusDisplay(status) {
  return ({ ACTIVE: ['En cours', 'rented'], COMPLETED: ['Terminée', 'complete'], CANCELLED: ['Annulée', 'neutral'] })[status] || [status || 'Inconnu', 'neutral']
}

function rentalReference(id) {
  return `LOC-${String(id).padStart(4, '0')}`
}

function rentalDuration(start, end) {
  const first = dateKey(start)
  const last = dateKey(end)
  if (!first || !last) return 0
  const [sy, sm, sd] = first.split('-').map(Number)
  const [ey, em, ed] = last.split('-').map(Number)
  return Math.max(0, Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000))
}

function makeRentalForm() {
  const today = localDate()
  return { clientId: '', vehicleId: '', startDate: today, endDate: '' }
}

export default function Locations() {
  const [rentals, setRentals] = useState([])
  const [rentalStatus, setRentalStatus] = useState('idle')
  const [rentalError, setRentalError] = useState('')
  const [rentalReload, setRentalReload] = useState(0)
  const [clients, setClients] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [lookupStatus, setLookupStatus] = useState('loading')
  const [lookupError, setLookupError] = useState('')
  const [lookupReload, setLookupReload] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(makeRentalForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [returningId, setReturningId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setRentalStatus('loading')
    setRentalError('')
    fetchRentals({ signal: controller.signal })
      .then((rows) => {
        setRentals(rows)
        setRentalStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setRentalError(error.message || 'Impossible de charger les locations.')
        setRentalStatus('error')
      })
    return () => controller.abort()
  }, [rentalReload])

  useEffect(() => {
    const controller = new AbortController()
    setLookupStatus('loading')
    setLookupError('')
    Promise.all([fetchClients({ signal: controller.signal }), fetchVehicles({ signal: controller.signal })])
      .then(([clientRows, vehicleRows]) => {
        setClients(clientRows)
        setVehicles(vehicleRows)
        setLookupStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setLookupError(error.message || 'Impossible de charger clients et véhicules.')
        setLookupStatus('error')
      })
    return () => controller.abort()
  }, [lookupReload])

  const availableVehicles = useMemo(() => vehicles.filter((vehicle) => vehicle.STATUS === 'AVAILABLE'), [vehicles])
  const selectedVehicle = availableVehicles.find((vehicle) => String(vehicle.VEHICLE_ID) === form.vehicleId)
  const duration = rentalDuration(form.startDate, form.endDate)
  const dailyRate = Number(selectedVehicle?.DAILY_RATE) || 0
  const estimatedTotal = duration * dailyRate
  const activeCount = rentals.filter((rental) => rental.STATUS === 'ACTIVE').length
  const dueTodayCount = rentals.filter((rental) => rental.STATUS === 'ACTIVE' && dateKey(rental.END_DATE) === localDate()).length
  const completedCount = rentals.filter((rental) => rental.STATUS === 'COMPLETED').length

  function openForm() {
    setForm(makeRentalForm())
    setFormError('')
    setSuccessMessage('')
    setFormOpen(true)
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setFormError('')
  }

  async function submitRental(event) {
    event.preventDefault()
    if (!form.clientId || !selectedVehicle || !form.startDate || !form.endDate || duration < 1) {
      setFormError('Choisissez un client, un véhicule disponible et une période valide.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const created = await createRental({
        clientId: Number(form.clientId),
        vehicleId: Number(form.vehicleId),
        startDate: form.startDate,
        endDate: form.endDate,
      })
      setFormOpen(false)
      setSuccessMessage(`Location ${rentalReference(created.RENTAL_ID)} créée. Total calculé par le serveur : ${formatMoney(created.TOTAL_AMOUNT)}.`)
      setRentalReload((value) => value + 1)
      setLookupReload((value) => value + 1)
    } catch (error) {
      setFormError(error.message || 'Impossible de créer la location.')
    } finally {
      setSaving(false)
    }
  }

  async function handleReturn(rental) {
    if (!window.confirm(`Confirmer le retour du véhicule ${rental.VEHICLE_BRAND} ${rental.VEHICLE_MODEL} pour ${rentalReference(rental.RENTAL_ID)} ?`)) return
    const returnDate = localDate()
    setReturningId(rental.RENTAL_ID)
    setActionError('')
    setSuccessMessage('')
    try {
      await returnRental(rental.RENTAL_ID, returnDate)
      setSuccessMessage(`${rentalReference(rental.RENTAL_ID)} a été clôturée et le véhicule est disponible.`)
      setRentalReload((value) => value + 1)
      setLookupReload((value) => value + 1)
    } catch (error) {
      setActionError(error.message || 'Impossible d’enregistrer le retour.')
    } finally {
      setReturningId(null)
    }
  }

  return (
    <>
      <PageHeading eyebrow="SUIVI DES LOCATIONS" title="Locations" description="Gérez les départs, retours et locations en cours.">
        <button className="button-secondary" onClick={() => { setRentalReload((value) => value + 1); setLookupReload((value) => value + 1) }} disabled={rentalStatus === 'loading'}><Icon name="refresh" size={17} /> Actualiser</button>
        <button className="button-primary" onClick={openForm}><Icon name="plus" size={17} /> Nouvelle location</button>
      </PageHeading>

      {successMessage && <div className="locations-message locations-success" role="status"><Icon name="check" size={16} />{successMessage}</div>}
      {actionError && <div className="locations-message locations-error" role="alert">{actionError}</div>}

      <div className="mini-stats-grid">
        <div className="mini-stat"><span className="mini-stat-icon tone-violet"><Icon name="rental" size={18} /></span><div><small>Locations actives</small><strong>{rentalStatus === 'ready' ? activeCount : '—'}</strong></div><span className="mini-trend">Données API</span></div>
        <div className="mini-stat"><span className="mini-stat-icon tone-orange"><Icon name="clock" size={18} /></span><div><small>Retours aujourd’hui</small><strong>{rentalStatus === 'ready' ? dueTodayCount : '—'}</strong></div><span className="mini-trend">À surveiller</span></div>
        <div className="mini-stat"><span className="mini-stat-icon tone-green"><Icon name="check" size={18} /></span><div><small>Locations terminées</small><strong>{rentalStatus === 'ready' ? completedCount : '—'}</strong></div><span className="mini-trend">Total affiché</span></div>
      </div>

      <section className="panel data-panel">
        <div className="clients-toolbar"><div><h3>Locations récentes</h3><p>{rentalStatus === 'ready' ? `${rentals.length} location${rentals.length === 1 ? '' : 's'} enregistrée${rentals.length === 1 ? '' : 's'}` : 'Historique des locations'}</p></div><button className="button-filter" onClick={() => { setRentalReload((value) => value + 1); setLookupReload((value) => value + 1) }} disabled={rentalStatus === 'loading'}><Icon name="refresh" size={17} /> Actualiser</button></div>

        {rentalStatus === 'loading' && <div className="table-state"><span className="loading-ring" /><strong>Chargement des locations…</strong><span>Connexion au serveur de l’agence</span></div>}
        {rentalStatus === 'error' && <div className="table-state table-error"><span className="state-icon-error">!</span><strong>Les locations n’ont pas pu être chargées.</strong><span>{rentalError}</span><button className="button-secondary" onClick={() => setRentalReload((value) => value + 1)}>Réessayer</button></div>}
        {rentalStatus === 'ready' && rentals.length === 0 && <div className="table-state"><span className="state-empty"><Icon name="rental" size={21} /></span><strong>Aucune location enregistrée.</strong><span>Les locations créées apparaîtront ici.</span></div>}

        {rentalStatus === 'ready' && rentals.length > 0 && (
          <div className="table-responsive">
            <table className="table management-table align-middle mb-0 locations-table">
              <thead><tr><th>RÉFÉRENCE</th><th>CLIENT</th><th>VÉHICULE</th><th>PÉRIODE</th><th>PRIX / JOUR</th><th>TOTAL</th><th>STATUT</th><th>ACTION</th></tr></thead>
              <tbody>{rentals.map((rental) => {
                const [label, tone] = rentalStatusDisplay(rental.STATUS)
                return <tr key={rental.RENTAL_ID}>
                  <td><strong className="table-ref">{rentalReference(rental.RENTAL_ID)}</strong></td>
                  <td>{[rental.CLIENT_FIRST_NAME, rental.CLIENT_LAST_NAME].filter(Boolean).join(' ') || `Client #${rental.CLIENT_ID}`}</td>
                  <td><div className="locations-vehicle-cell"><strong>{[rental.VEHICLE_BRAND, rental.VEHICLE_MODEL].filter(Boolean).join(' ') || `Véhicule #${rental.VEHICLE_ID}`}</strong><small>{rental.VEHICLE_REGISTRATION_NUMBER || 'Immatriculation —'}</small></div></td>
                  <td><div className="locations-period-cell"><span>{formatDate(rental.START_DATE)}</span><small>au {formatDate(rental.END_DATE)}</small></div></td>
                  <td>{formatMoney(rental.DAILY_RATE)}</td>
                  <td><strong>{formatMoney(rental.TOTAL_AMOUNT)}</strong></td>
                  <td><span className={`status-pill status-${tone}`}><i />{label}</span></td>
                  <td>{rental.STATUS === 'ACTIVE' ? <button className="locations-return-button" disabled={returningId === rental.RENTAL_ID} onClick={() => handleReturn(rental)}>{returningId === rental.RENTAL_ID ? 'Retour…' : 'Retourner'}</button> : <span className="locations-no-action">—</span>}</td>
                </tr>
              })}</tbody>
            </table>
          </div>
        )}
        {rentalStatus === 'ready' && rentals.length > 0 && <div className="table-footer"><span>Source : API de l’agence</span><span>{rentals.length} location{rentals.length === 1 ? '' : 's'} affichée{rentals.length === 1 ? '' : 's'}</span></div>}
      </section>

      {formOpen && <div className="locations-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false) }}>
        <section className="locations-modal panel" role="dialog" aria-modal="true" aria-labelledby="rental-form-title">
          <div className="locations-modal-heading"><div><span className="locations-modal-icon"><Icon name="rental" size={18} /></span><div><h3 id="rental-form-title">Nouvelle location</h3><p>Le tarif final sera calculé par la base de données.</p></div></div><button type="button" className="locations-modal-close" onClick={() => setFormOpen(false)} disabled={saving} aria-label="Fermer">×</button></div>
          {lookupStatus === 'loading' && <div className="locations-lookups-state"><span className="loading-ring" />Chargement des clients et véhicules…</div>}
          {lookupStatus === 'error' && <div className="locations-form-error" role="alert">{lookupError}<button type="button" className="button-secondary" onClick={() => setLookupReload((value) => value + 1)}>Réessayer</button></div>}
          {lookupStatus === 'ready' && <form onSubmit={submitRental}>
            <div className="locations-form-grid">
              <label className="locations-form-full">Client *<select required value={form.clientId} onChange={(event) => updateForm('clientId', event.target.value)}><option value="">Sélectionner un client</option>{clients.map((client) => <option key={client.CLIENT_ID} value={client.CLIENT_ID}>{[client.FIRST_NAME, client.LAST_NAME].filter(Boolean).join(' ') || `Client #${client.CLIENT_ID}`}</option>)}</select>{clients.length === 0 && <small>Aucun client n’est disponible dans l’API.</small>}</label>
              <label className="locations-form-full">Véhicule disponible *<select required value={form.vehicleId} onChange={(event) => updateForm('vehicleId', event.target.value)}><option value="">Sélectionner un véhicule</option>{availableVehicles.map((vehicle) => <option key={vehicle.VEHICLE_ID} value={vehicle.VEHICLE_ID}>{vehicle.BRAND} {vehicle.MODEL} · {vehicle.REGISTRATION_NUMBER} · {formatMoney(vehicle.DAILY_RATE)}/jour</option>)}</select>{availableVehicles.length === 0 && <small>Aucun véhicule avec le statut AVAILABLE n’est disponible.</small>}</label>
              <label>Date de départ *<input type="date" required value={form.startDate} onChange={(event) => updateForm('startDate', event.target.value)} /></label>
              <label>Date de retour prévue *<input type="date" required min={form.startDate || undefined} value={form.endDate} onChange={(event) => updateForm('endDate', event.target.value)} /></label>
            </div>
            <div className="locations-estimate"><div><span>Tarif journalier sélectionné</span><strong>{selectedVehicle ? formatMoney(dailyRate) : '—'}</strong></div><div><span>Durée estimée</span><strong>{duration} jour{duration === 1 ? '' : 's'}</strong></div><div className="locations-estimate-total"><span>Estimation du total</span><strong>{selectedVehicle && duration > 0 ? formatMoney(estimatedTotal) : '—'}</strong></div><small>Estimation indicative. Le montant enregistré est calculé par RENTAL_PKG.</small></div>
            {formError && <div className="locations-form-error" role="alert">{formError}</div>}
            <div className="locations-modal-actions"><button type="button" className="button-secondary" onClick={() => setFormOpen(false)} disabled={saving}>Annuler</button><button type="submit" className="button-primary" disabled={saving || !clients.length || !availableVehicles.length}>{saving ? 'Création…' : 'Créer la location'}</button></div>
          </form>}
        </section>
      </div>}
    </>
  )
}
