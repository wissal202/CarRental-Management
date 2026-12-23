import { useEffect, useMemo, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import Icon from '../components/Icon.jsx'
import { createVehicle, fetchCategories, fetchVehicles } from '../services/vehiclesApi.js'
import './Vehicles.css'

const filters = [
  { label: 'Tous', value: 'ALL' },
  { label: 'Disponible', value: 'AVAILABLE' },
  { label: 'En location', value: 'RENTED' },
  { label: 'Entretien', value: 'MAINTENANCE' },
  { label: 'Retiré', value: 'RETIRED' },
]

function statusLabel(status) {
  return ({ AVAILABLE: 'Disponible', RENTED: 'En location', MAINTENANCE: 'Entretien', RETIRED: 'Retiré' })[status] || status || 'Inconnu'
}

function statusTone(status) {
  return ({ AVAILABLE: 'available', RENTED: 'rented', MAINTENANCE: 'service', RETIRED: 'neutral' })[status] || 'neutral'
}

function formatPrice(value) {
  if (value === null || value === undefined || value === '') return '—'
  return new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(value))
}

function VehiclePhoto({ vehicle }) {
  const [failed, setFailed] = useState(false)
  const name = [vehicle.BRAND, vehicle.MODEL].filter(Boolean).join(' ')
  if (!vehicle.IMAGE_URL || failed) {
    return <div className="vehicle-image-placeholder d-flex flex-column align-items-center justify-content-center gap-2 text-secondary" role="img" aria-label={`Photo indisponible pour ${name || 'ce véhicule'}`}><Icon name="vehicles" size={42} /><span className="small">Photo non disponible</span></div>
  }
  return <img className="vehicle-photo" src={vehicle.IMAGE_URL} alt={`${name || 'Véhicule'}${vehicle.COLOR ? `, ${vehicle.COLOR}` : ''}`} loading="lazy" onError={() => setFailed(true)} />
}

function VehicleFormModal({ onClose, onCreated }) {
  const [categories, setCategories] = useState([])
  const [categoryStatus, setCategoryStatus] = useState('loading')
  const [categoryError, setCategoryError] = useState('')
  const [retryCategories, setRetryCategories] = useState(0)
  const [form, setForm] = useState({ brand: '', model: '', registrationNumber: '', categoryId: '', modelYear: '', color: '', imageUrl: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setCategoryStatus('loading')
    setCategoryError('')
    fetchCategories({ signal: controller.signal })
      .then((rows) => {
        setCategories(rows)
        setCategoryStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setCategoryError(error.message || 'Impossible de charger les catégories.')
        setCategoryStatus('error')
      })
    return () => controller.abort()
  }, [retryCategories])

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setFormError('')
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const created = await createVehicle({ ...form, categoryId: Number(form.categoryId), modelYear: Number(form.modelYear) })
      onCreated(created)
    } catch (error) {
      setFormError(error.message || 'Impossible d’ajouter le véhicule.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="vehicle-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className="vehicle-modal panel" role="dialog" aria-modal="true" aria-labelledby="vehicle-modal-title">
        <div className="vehicle-modal-heading"><div><span className="vehicle-modal-icon"><Icon name="vehicles" size={18} /></span><div><h3 id="vehicle-modal-title">Ajouter un véhicule</h3><p>Renseignez les informations enregistrées dans la flotte.</p></div></div><button type="button" className="vehicle-modal-close" onClick={onClose} disabled={saving} aria-label="Fermer">×</button></div>
        <form onSubmit={submit}>
          <div className="vehicle-modal-grid">
            <label>Marque *<input autoFocus maxLength="60" required value={form.brand} onChange={(event) => update('brand', event.target.value)} placeholder="Ex. Dacia" /></label>
            <label>Modèle *<input maxLength="80" required value={form.model} onChange={(event) => update('model', event.target.value)} placeholder="Ex. Sandero" /></label>
            <label>Immatriculation *<input maxLength="30" required value={form.registrationNumber} onChange={(event) => update('registrationNumber', event.target.value)} placeholder="Ex. 12345-A-6" /></label>
            <label>Catégorie *<select required value={form.categoryId} onChange={(event) => update('categoryId', event.target.value)} disabled={categoryStatus !== 'ready' || categories.length === 0}><option value="">{categoryStatus === 'loading' ? 'Chargement…' : categoryStatus === 'error' ? 'Catégories indisponibles' : 'Sélectionner une catégorie'}</option>{categories.map((category) => <option key={category.CATEGORY_ID} value={category.CATEGORY_ID}>{category.CATEGORY_NAME} · {new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(category.DAILY_RATE))} MAD/jour</option>)}</select>{categoryStatus === 'error' && <small className="vehicle-form-error">{categoryError} <button type="button" onClick={() => setRetryCategories((value) => value + 1)}>Réessayer</button></small>}{categoryStatus === 'ready' && categories.length === 0 && <small>Aucune catégorie n’est disponible.</small>}</label>
            <label>Année modèle *<input type="number" min="1950" max="2100" step="1" required value={form.modelYear} onChange={(event) => update('modelYear', event.target.value)} placeholder="2024" /></label>
            <label>Couleur<input maxLength="40" value={form.color} onChange={(event) => update('color', event.target.value)} placeholder="Facultatif" /></label>
            <label className="vehicle-modal-full">URL ou chemin de l’image<input maxLength="1000" value={form.imageUrl} onChange={(event) => update('imageUrl', event.target.value)} placeholder="Facultatif — URL ou /images/vehicles/..." /><small>La photo sera affichée si le chemin est accessible depuis le navigateur.</small></label>
          </div>
          {formError && <div className="vehicle-modal-error" role="alert">{formError}</div>}
          <div className="vehicle-modal-actions"><button type="button" className="button-secondary" onClick={onClose} disabled={saving}>Annuler</button><button type="submit" className="button-primary" disabled={saving || categoryStatus !== 'ready' || categories.length === 0}>{saving ? 'Enregistrement…' : 'Enregistrer le véhicule'}</button></div>
        </form>
      </section>
    </div>
  )
}

export default function Vehicles() {
  const [vehicles, setVehicles] = useState([])
  const [filter, setFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setError('')

    fetchVehicles({ signal: controller.signal })
      .then((rows) => {
        setVehicles(rows)
        setStatus('ready')
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return
        setError(requestError.message || 'Impossible de charger les véhicules.')
        setStatus('error')
      })

    return () => controller.abort()
  }, [reloadToken])

  const filteredVehicles = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr')
    return vehicles.filter((vehicle) => {
      const matchesFilter = filter === 'ALL' || vehicle.STATUS === filter
      const haystack = [vehicle.BRAND, vehicle.MODEL, vehicle.REGISTRATION_NUMBER, vehicle.CATEGORY_NAME, vehicle.COLOR]
        .map((value) => String(value ?? '').toLocaleLowerCase('fr')).join(' ')
      return matchesFilter && haystack.includes(term)
    })
  }, [vehicles, filter, search])

  const availableCount = vehicles.filter((vehicle) => vehicle.STATUS === 'AVAILABLE').length
  const rentedCount = vehicles.filter((vehicle) => vehicle.STATUS === 'RENTED').length
  const maintenanceCount = vehicles.filter((vehicle) => vehicle.STATUS === 'MAINTENANCE').length

  return (
    <>
      <PageHeading eyebrow="PARC AUTOMOBILE" title="Gestion des véhicules" description="Consultez les véhicules et leur disponibilité depuis les données de l'agence.">
        <button className="button-secondary" onClick={() => setReloadToken((value) => value + 1)} disabled={status === 'loading'}><Icon name="refresh" size={17} /> Actualiser</button>
        <button className="button-primary" onClick={() => { setSuccessMessage(''); setAddOpen(true) }}><Icon name="plus" size={17} /> Ajouter un véhicule</button>
      </PageHeading>

      {successMessage && <div className="vehicle-success-banner" role="status"><Icon name="check" size={16} />{successMessage}</div>}

      <div className="vehicle-overview-strip">
        <div><span className="summary-icon summary-blue"><Icon name="vehicles" size={18} /></span><span><small>Total flotte</small><strong>{status === 'ready' ? `${vehicles.length} véhicule${vehicles.length === 1 ? '' : 's'}` : '—'}</strong></span></div>
        <div><span className="legend-dot dot-available" /><span><small>Disponibles</small><strong>{status === 'ready' ? `${availableCount} véhicule${availableCount === 1 ? '' : 's'}` : '—'}</strong></span></div>
        <div><span className="legend-dot dot-rented" /><span><small>En location</small><strong>{status === 'ready' ? `${rentedCount} véhicule${rentedCount === 1 ? '' : 's'}` : '—'}</strong></span></div>
        <div><span className="legend-dot dot-service" /><span><small>En entretien</small><strong>{status === 'ready' ? `${maintenanceCount} véhicule${maintenanceCount === 1 ? '' : 's'}` : '—'}</strong></span></div>
      </div>

      <section className="vehicle-toolbar">
        <div className="filter-tabs">{filters.map((item) => <button key={item.value} type="button" className={filter === item.value ? 'filter-tab active' : 'filter-tab'} onClick={() => setFilter(item.value)}>{item.label}</button>)}</div>
        <label className="client-search vehicle-search"><Icon name="search" size={18} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Marque, modèle, immatriculation..." aria-label="Rechercher un véhicule" /></label>
      </section>

      {status === 'loading' && <div className="table-state"><span className="loading-ring" /><strong>Chargement des véhicules…</strong><span>Connexion au serveur de l'agence</span></div>}
      {status === 'error' && <div className="table-state table-error"><span className="state-icon-error">!</span><strong>Les véhicules n'ont pas pu être chargés.</strong><span>{error}</span><button className="button-secondary" onClick={() => setReloadToken((value) => value + 1)}>Réessayer</button></div>}
      {status === 'ready' && filteredVehicles.length === 0 && <div className="table-state"><span className="state-empty"><Icon name="search" size={21} /></span><strong>{vehicles.length ? 'Aucun résultat trouvé.' : 'Aucun véhicule enregistré.'}</strong><span>{vehicles.length ? 'Essayez une autre recherche ou un autre filtre.' : 'Les véhicules apparaîtront ici une fois enregistrés.'}</span></div>}

      {status === 'ready' && filteredVehicles.length > 0 && (
        <section className="vehicle-grid">
          {filteredVehicles.map((vehicle) => (
            <article className="vehicle-card" key={vehicle.VEHICLE_ID}>
              <div className="vehicle-photo-wrap"><VehiclePhoto vehicle={vehicle} /><span className={`status-pill status-${statusTone(vehicle.STATUS)}`}><i />{statusLabel(vehicle.STATUS)}</span></div>
              <div className="vehicle-card-body">
                <div className="vehicle-name-line"><div><span className="vehicle-category">{vehicle.CATEGORY_NAME || 'Catégorie non renseignée'} <span>·</span> VH-{String(vehicle.VEHICLE_ID).padStart(4, '0')}</span><h3>{[vehicle.BRAND, vehicle.MODEL].filter(Boolean).join(' ') || 'Véhicule sans nom'}</h3></div><div className="vehicle-price"><strong>{formatPrice(vehicle.DAILY_RATE)}</strong><small>MAD / jour</small></div></div>
                <div className="vehicle-specs"><span><Icon name="calendar" size={15} /> {vehicle.MODEL_YEAR ?? 'Année non renseignée'}</span>{vehicle.COLOR && <span><Icon name="settings" size={15} /> {vehicle.COLOR}</span>}</div>
                <div className="vehicle-card-footer"><span>Immatriculation</span><strong>{vehicle.REGISTRATION_NUMBER || '—'}</strong></div>
              </div>
            </article>
          ))}
        </section>
      )}
      {addOpen && <VehicleFormModal onClose={() => setAddOpen(false)} onCreated={(created) => { setAddOpen(false); setSuccessMessage(`Véhicule ${created.BRAND} ${created.MODEL} ajouté avec succès.`); setReloadToken((value) => value + 1) }} />}
    </>
  )
}
