import { useEffect, useRef, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import Icon from '../components/Icon.jsx'
import { fetchAgencySettings, saveAgencySettings } from '../services/settingsApi.js'
import './Parametres.css'

const PREFERENCES_KEY = 'rentalo.settings.preferences.v1'
const defaultPreferences = {
  currency: 'MAD',
  language: 'fr',
  vehicleReturnReminders: true,
  pendingContractAlerts: true,
  weeklySummary: false,
}

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}')
    return {
      currency: ['MAD', 'EUR'].includes(saved.currency) ? saved.currency : defaultPreferences.currency,
      language: ['fr', 'ar', 'en'].includes(saved.language) ? saved.language : defaultPreferences.language,
      vehicleReturnReminders: typeof saved.vehicleReturnReminders === 'boolean' ? saved.vehicleReturnReminders : defaultPreferences.vehicleReturnReminders,
      pendingContractAlerts: typeof saved.pendingContractAlerts === 'boolean' ? saved.pendingContractAlerts : defaultPreferences.pendingContractAlerts,
      weeklySummary: typeof saved.weeklySummary === 'boolean' ? saved.weeklySummary : defaultPreferences.weeklySummary,
    }
  } catch {
    return defaultPreferences
  }
}

function Toggle({ checked, label, onChange }) {
  return <button type="button" className={`toggle ${checked ? 'toggle-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>
}

export default function Parametres() {
  const [agency, setAgency] = useState({ agencyName: '', email: '', phone: '', city: '', address: '' })
  const [agencyStatus, setAgencyStatus] = useState('loading')
  const [agencyError, setAgencyError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState(null)
  const [preferences, setPreferences] = useState(readPreferences)
  const [preferenceError, setPreferenceError] = useState('')
  const submitInProgress = useRef(false)
  const [loadToken, setLoadToken] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setAgencyStatus('loading')
    setAgencyError('')
    fetchAgencySettings({ signal: controller.signal })
      .then((savedAgency) => {
        setAgency({
          agencyName: savedAgency.agencyName || '',
          email: savedAgency.email || '',
          phone: savedAgency.phone || '',
          city: savedAgency.city || '',
          address: savedAgency.address || '',
        })
        setAgencyStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setAgencyError(error.message || 'Impossible de charger les informations de l’agence.')
        setAgencyStatus('error')
      })
    return () => controller.abort()
  }, [loadToken])

  function updateAgency(field, value) {
    setAgency((current) => ({ ...current, [field]: value }))
    setSaveMessage(null)
  }

  function updatePreference(field, value) {
    const updated = { ...preferences, [field]: value }
    setPreferences(updated)
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(updated))
      setPreferenceError('')
    } catch {
      setPreferenceError('Le navigateur n’a pas pu enregistrer les préférences localement.')
    }
  }

  async function saveAgency(event) {
    event.preventDefault()
    if (submitInProgress.current || agencyStatus !== 'ready') return
    submitInProgress.current = true
    setSaving(true)
    setSaveMessage(null)
    try {
      const saved = await saveAgencySettings(Object.fromEntries(Object.entries(agency).map(([key, value]) => [key, value.trim()])))
      setAgency({
        agencyName: saved.agencyName || '',
        email: saved.email || '',
        phone: saved.phone || '',
        city: saved.city || '',
        address: saved.address || '',
      })
      setSaveMessage({ type: 'success', text: 'Les informations de l’agence ont été enregistrées.' })
    } catch (error) {
      setSaveMessage({ type: 'error', text: error.message || 'Impossible d’enregistrer les informations de l’agence.' })
    } finally {
      submitInProgress.current = false
      setSaving(false)
    }
  }

  const agencyFormDisabled = agencyStatus !== 'ready' || saving

  return <>
    <PageHeading eyebrow="CONFIGURATION DE L’AGENCE" title="Paramètres" description="Personnalisez les informations et préférences de votre espace.">
      <button className="button-primary" type="submit" form="agency-settings-form" disabled={agencyFormDisabled || submitInProgress.current}><Icon name="check" size={17} />{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
    </PageHeading>
    <div className="settings-layout">
      <nav className="panel settings-nav" aria-label="Sections des paramètres"><a className="settings-nav-item active" href="#agence"><Icon name="dashboard" size={17} /> Informations de l’agence</a><a className="settings-nav-item" href="#preferences"><Icon name="settings" size={17} /> Préférences</a><a className="settings-nav-item" href="#notifications"><Icon name="bell" size={17} /> Notifications</a><a className="settings-nav-item" href="#securite"><Icon name="clients" size={17} /> Sécurité</a></nav>
      <div className="settings-content">
        <section className="panel settings-panel" id="agence">
          <div className="panel-heading"><div><h3>Informations de l’agence</h3><p>Coordonnées affichées sur vos documents</p></div></div>
          {agencyStatus === 'loading' && <div className="settings-feedback" role="status"><span className="loading-ring" />Chargement des paramètres de l’agence…</div>}
          {agencyStatus === 'error' && <div className="settings-feedback settings-feedback-error" role="alert"><span>{agencyError}</span><button type="button" className="button-secondary" onClick={() => setLoadToken((value) => value + 1)}>Réessayer</button></div>}
          {saveMessage && <div className={`settings-feedback settings-feedback-${saveMessage.type}`} role={saveMessage.type === 'error' ? 'alert' : 'status'}>{saveMessage.text}</div>}
          {agencyStatus === 'ready' && <form id="agency-settings-form" onSubmit={saveAgency}>
            <div className="settings-form-grid"><label>Nom de l’agence<input required maxLength="120" value={agency.agencyName} onChange={(event) => updateAgency('agencyName', event.target.value)} disabled={saving} /></label><label>E-mail professionnel<input required type="email" maxLength="254" value={agency.email} onChange={(event) => updateAgency('email', event.target.value)} disabled={saving} /></label><label>Téléphone<input required type="tel" maxLength="30" value={agency.phone} onChange={(event) => updateAgency('phone', event.target.value)} disabled={saving} /></label><label>Ville<input required maxLength="100" value={agency.city} onChange={(event) => updateAgency('city', event.target.value)} disabled={saving} /></label><label className="settings-full">Adresse<input required maxLength="250" value={agency.address} onChange={(event) => updateAgency('address', event.target.value)} disabled={saving} /></label></div>
          </form>}
        </section>

        <section className="panel settings-panel" id="preferences"><div className="panel-heading"><div><h3>Préférences de l’application</h3><p>Ces préférences sont enregistrées dans ce navigateur.</p></div></div>
          <div className="setting-row"><div><strong>Devise</strong><span>Devise de préférence · MAD par défaut</span></div><select value={preferences.currency} onChange={(event) => updatePreference('currency', event.target.value)}><option value="MAD">MAD — Dirham marocain</option><option value="EUR">EUR — Euro</option></select></div>
          <div className="setting-row"><div><strong>Langue de l’interface</strong><span>Préférence enregistrée localement; la traduction de l’interface n’est pas encore disponible.</span></div><select value={preferences.language} onChange={(event) => updatePreference('language', event.target.value)}><option value="fr">Français</option><option value="ar">العربية</option><option value="en">English</option></select></div>
          {preferenceError && <div className="settings-inline-error" role="alert">{preferenceError}</div>}
        </section>

        <section className="panel settings-panel" id="notifications"><div className="panel-heading"><div><h3>Notifications</h3><p>Préférences locales uniquement; aucun rappel ni e-mail n’est envoyé.</p></div></div>
          <div className="setting-row"><div><strong>Retours de véhicules</strong><span>Préférence de rappel avant la date de retour prévue</span></div><Toggle checked={preferences.vehicleReturnReminders} label="Notifications de retour" onChange={(value) => updatePreference('vehicleReturnReminders', value)} /></div>
          <div className="setting-row"><div><strong>Contrats en attente</strong><span>Préférence d’alerte pour les contrats à traiter</span></div><Toggle checked={preferences.pendingContractAlerts} label="Notifications de contrat" onChange={(value) => updatePreference('pendingContractAlerts', value)} /></div>
          <div className="setting-row"><div><strong>Résumé hebdomadaire</strong><span>Préférence de résumé d’activité chaque lundi</span></div><Toggle checked={preferences.weeklySummary} label="Résumé hebdomadaire" onChange={(value) => updatePreference('weeklySummary', value)} /></div>
        </section>

        <section className="panel settings-panel" id="securite"><div className="panel-heading"><div><h3>Sécurité du compte</h3><p>Gestion des accès administrateur</p></div></div><div className="settings-security-note"><span className="settings-security-icon"><Icon name="clock" size={17} /></span><div><strong>Gestion de compte non disponible</strong><p>Cette application ne dispose pas encore d’un système d’authentification. La gestion du profil administrateur et le changement de mot de passe ne sont donc pas disponibles.</p></div></div></section>
      </div>
    </div>
  </>
}
