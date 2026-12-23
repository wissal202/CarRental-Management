import { useEffect, useMemo, useRef, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import Icon from '../components/Icon.jsx'
import { createClient, deleteClient, fetchClients, updateClient } from '../services/clientsApi.js'
import './Clients.css'

const avatarTones = ['blue', 'peach', 'lavender', 'mint', 'gold']

function clientName(client) {
  return [client.FIRST_NAME, client.LAST_NAME].filter(Boolean).join(' ')
}

function initials(client) {
  return [client.FIRST_NAME, client.LAST_NAME].filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'CL'
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

export default function Clients() {
  const [clients, setClients] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editingClient, setEditingClient] = useState(null)
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', licenseNumber: '' })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [notice, setNotice] = useState(null)
  const submitInProgress = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    setError('')

    fetchClients({ signal: controller.signal })
      .then((rows) => {
        setClients(rows)
        setStatus('ready')
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return
        setError(requestError.message || 'Impossible de charger les clients.')
        setStatus('error')
      })

    return () => controller.abort()
  }, [reloadToken])

  const filteredClients = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr')
    if (!term) return clients
    return clients.filter((client) => [client.CLIENT_ID, client.FIRST_NAME, client.LAST_NAME, client.EMAIL, client.PHONE, client.LICENSE_NUMBER]
      .some((value) => String(value ?? '').toLocaleLowerCase('fr').includes(term)))
  }, [clients, search])

  function openCreateForm() {
    setEditingClient(null)
    setForm({ firstName: '', lastName: '', email: '', phone: '', licenseNumber: '' })
    setFormError('')
    setFormOpen(true)
  }

  function openEditForm(client) {
    setEditingClient(client)
    setForm({
      firstName: client.FIRST_NAME || '',
      lastName: client.LAST_NAME || '',
      email: client.EMAIL || '',
      phone: client.PHONE || '',
      licenseNumber: client.LICENSE_NUMBER || '',
    })
    setFormError('')
    setFormOpen(true)
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setFormError('')
  }

  async function submitClient(event) {
    event.preventDefault()
    if (submitInProgress.current) return
    const client = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]))
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(client.email)
    if (!client.firstName || !client.lastName || !client.email || !client.phone || !client.licenseNumber) {
      setFormError('Tous les champs sont obligatoires.')
      return
    }
    if (!emailValid) {
      setFormError('Saisissez une adresse e-mail valide.')
      return
    }
    submitInProgress.current = true
    setSaving(true)
    setFormError('')
    try {
      if (editingClient) {
        await updateClient(editingClient.CLIENT_ID, client)
        setNotice({ type: 'success', text: 'Les informations du client ont été mises à jour.' })
      } else {
        await createClient(client)
        setNotice({ type: 'success', text: 'Le nouveau client a été enregistré.' })
      }
      setFormOpen(false)
      setReloadToken((value) => value + 1)
    } catch (requestError) {
      setFormError(requestError.message || 'Impossible d’enregistrer le client.')
    } finally {
      submitInProgress.current = false
      setSaving(false)
    }
  }

  async function removeClient(client) {
    if (!window.confirm(`Supprimer le client ${clientName(client)} ?`)) return
    setDeletingId(client.CLIENT_ID)
    setNotice(null)
    try {
      await deleteClient(client.CLIENT_ID)
      setNotice({ type: 'success', text: 'Le client a été supprimé.' })
      setReloadToken((value) => value + 1)
    } catch (requestError) {
      setNotice({ type: 'error', text: requestError.message || 'Impossible de supprimer le client.' })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <>
      <PageHeading eyebrow="RELATION CLIENT" title="Gestion des clients" description="Consultez et retrouvez les clients de votre agence.">
        <button className="button-secondary" onClick={() => setReloadToken((value) => value + 1)} disabled={status === 'loading'}><Icon name="refresh" size={17} /> Actualiser</button>
        <button className="button-primary" onClick={openCreateForm}><Icon name="plus" size={17} /> Nouveau client</button>
      </PageHeading>

      {notice && <div className={`clients-notice clients-notice-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}<button type="button" onClick={() => setNotice(null)} aria-label="Fermer le message">×</button></div>}

      <section className="client-summary-row">
        <div className="client-summary-card"><span className="summary-icon summary-blue"><Icon name="clients" size={19} /></span><div><small>Clients enregistrés</small><strong>{status === 'ready' ? clients.length : '—'}</strong></div></div>
        <div className="client-summary-note"><span className="online-dot" /> Données synchronisées depuis le serveur de l'agence</div>
      </section>

      <section className="panel clients-panel">
        <div className="clients-toolbar">
          <div><h3>Liste des clients</h3><p>{status === 'ready' ? `${filteredClients.length} résultat${filteredClients.length === 1 ? '' : 's'}` : 'Répertoire clients'}</p></div>
          <div className="client-tools">
            <label className="client-search"><Icon name="search" size={18} /><input type="search" placeholder="Rechercher un client..." value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher un client" /></label>
            <button className="button-filter" aria-label="Options de filtre" title="Options de filtre"><Icon name="filter" size={18} /></button>
          </div>
        </div>

        {status === 'loading' && <div className="table-state"><span className="loading-ring" /><strong>Chargement des clients…</strong><span>Connexion au serveur de l'agence</span></div>}
        {status === 'error' && <div className="table-state table-error"><span className="state-icon-error">!</span><strong>Les clients n'ont pas pu être chargés.</strong><span>{error}</span><button className="button-secondary" onClick={() => setReloadToken((value) => value + 1)}>Réessayer</button></div>}
        {status === 'ready' && filteredClients.length === 0 && <div className="table-state"><span className="state-empty"><Icon name="search" size={21} /></span><strong>{clients.length ? 'Aucun résultat trouvé.' : 'Aucun client enregistré.'}</strong><span>{clients.length ? 'Essayez une autre recherche.' : 'Les clients apparaîtront ici une fois ajoutés.'}</span></div>}
        {status === 'ready' && filteredClients.length > 0 && (
          <div className="table-responsive client-table-wrap">
            <table className="table client-table align-middle mb-0">
              <thead><tr><th>CLIENT</th><th>COORDONNÉES</th><th>N° DE PERMIS</th><th>INSCRIPTION</th><th>IDENTIFIANT</th><th className="text-end">ACTIONS</th></tr></thead>
              <tbody>
                {filteredClients.map((client, index) => (
                  <tr key={client.CLIENT_ID}>
                    <td><div className="client-cell"><span className={`avatar avatar-${avatarTones[index % avatarTones.length]}`}>{initials(client)}</span><div><strong>{clientName(client) || 'Client sans nom'}</strong><small>{client.EMAIL || 'E-mail non renseigné'}</small></div></div></td>
                    <td><div className="contact-cell"><strong>{client.PHONE || '—'}</strong><small>{client.EMAIL || '—'}</small></div></td>
                    <td><span className="license-number">{client.LICENSE_NUMBER || '—'}</span></td>
                    <td><span className="date-cell">{formatDate(client.CREATED_AT)}</span></td>
                    <td><span className="client-id">CL-{String(client.CLIENT_ID).padStart(4, '0')}</span></td>
                    <td className="text-end"><div className="client-row-actions"><button type="button" className="client-action-edit" onClick={() => openEditForm(client)} aria-label={`Modifier ${clientName(client)}`}>Modifier</button><button type="button" className="client-action-delete" onClick={() => removeClient(client)} disabled={deletingId === client.CLIENT_ID} aria-label={`Supprimer ${clientName(client)}`}>{deletingId === client.CLIENT_ID ? 'Suppression…' : 'Supprimer'}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {status === 'ready' && filteredClients.length > 0 && <div className="table-footer"><span>Affichage de <strong>{filteredClients.length}</strong> client{filteredClients.length === 1 ? '' : 's'}</span><span>Source : API de l'agence</span></div>}
      </section>

      {formOpen && <div className="clients-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false) }}>
        <section className="clients-modal panel" role="dialog" aria-modal="true" aria-labelledby="client-form-title">
          <div className="clients-modal-heading"><div><span className="clients-modal-icon"><Icon name="clients" size={18} /></span><div><h3 id="client-form-title">{editingClient ? 'Modifier le client' : 'Nouveau client'}</h3><p>Les champs sont enregistrés dans la base de données.</p></div></div><button type="button" className="clients-modal-close" onClick={() => setFormOpen(false)} disabled={saving} aria-label="Fermer">×</button></div>
          <form onSubmit={submitClient} noValidate>
            <div className="clients-form-grid">
              <label>Prénom *<input autoFocus maxLength="80" value={form.firstName} onChange={(event) => updateField('firstName', event.target.value)} required /></label>
              <label>Nom *<input maxLength="80" value={form.lastName} onChange={(event) => updateField('lastName', event.target.value)} required /></label>
              <label className="clients-form-full">E-mail *<input type="email" maxLength="254" value={form.email} onChange={(event) => updateField('email', event.target.value)} required /></label>
              <label>Téléphone *<input type="tel" maxLength="30" value={form.phone} onChange={(event) => updateField('phone', event.target.value)} required /></label>
              <label>Permis de conduire *<input maxLength="50" value={form.licenseNumber} onChange={(event) => updateField('licenseNumber', event.target.value)} required /></label>
            </div>
            {formError && <div className="clients-form-error" role="alert">{formError}</div>}
            <div className="clients-modal-actions"><button type="button" className="button-secondary" onClick={() => setFormOpen(false)} disabled={saving}>Annuler</button><button type="submit" className="button-primary" disabled={saving || submitInProgress.current}>{saving ? 'Enregistrement…' : editingClient ? 'Enregistrer les modifications' : 'Créer le client'}</button></div>
          </form>
        </section>
      </div>}
    </>
  )
}
