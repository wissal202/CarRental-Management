import { useEffect, useMemo, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import StatCard from '../components/StatCard.jsx'
import Icon from '../components/Icon.jsx'
import { fetchDashboard } from '../services/dashboardApi.js'
import './Dashboard.css'

const monthLabels = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
const money = (value) => new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 0 }).format(Number(value) || 0)

function dateValue(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function relativeTime(value) {
  const date = dateValue(value)
  if (!date) return 'Date inconnue'
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return 'À l’instant'
  if (minutes < 60) return `Il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Il y a ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'Hier' : `Il y a ${days} jours`
}

function activityRows(data) {
  const recentRentals = (data?.recent?.rentals ?? []).map((rental, index) => ({
    key: `rental-${rental.RENTAL_ID}`,
    date: dateValue(rental.CREATED_AT),
    initials: `${rental.CLIENT_FIRST_NAME?.[0] || 'C'}${rental.CLIENT_LAST_NAME?.[0] || ''}`,
    name: [rental.CLIENT_FIRST_NAME, rental.CLIENT_LAST_NAME].filter(Boolean).join(' ') || `Client #${rental.CLIENT_ID}`,
    action: rental.STATUS === 'COMPLETED' ? 'a terminé une location de' : 'a créé une location pour',
    subject: `${rental.VEHICLE_BRAND} ${rental.VEHICLE_MODEL}`,
    tone: ['peach', 'mint', 'blue', 'lavender', 'gold'][index % 5],
  }))
  const recentPayments = (data?.recent?.payments ?? []).map((payment, index) => ({
    key: `payment-${payment.PAYMENT_ID}`,
    date: dateValue(payment.PAYMENT_DATE),
    initials: `${payment.CLIENT_FIRST_NAME?.[0] || 'C'}${payment.CLIENT_LAST_NAME?.[0] || ''}`,
    name: [payment.CLIENT_FIRST_NAME, payment.CLIENT_LAST_NAME].filter(Boolean).join(' ') || 'Client',
    action: payment.STATUS === 'COMPLETED' ? 'a effectué un paiement de' : 'a enregistré un paiement de',
    subject: `${money(payment.AMOUNT)} MAD`,
    tone: ['lavender', 'mint', 'peach', 'blue', 'gold'][index % 5],
  }))
  return [...recentRentals, ...recentPayments]
    .sort((left, right) => (right.date?.getTime() ?? 0) - (left.date?.getTime() ?? 0))
    .slice(0, 6)
}

function RevenueChart({ revenue = [] }) {
  const values = monthLabels.map((_, index) => Number(revenue[index]?.revenue) || 0)
  const maxValue = Math.max(...values, 1)
  const points = values.map((value, index) => ({
    x: values.length <= 1 ? 330 : (index / (values.length - 1)) * 660,
    y: 160 - (value / maxValue) * 145,
  }))
  const linePath = points.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' ')
  const areaPath = `${linePath} L660 180 L0 180Z`
  const total = values.reduce((sum, value) => sum + value, 0)
  const peak = Math.max(...values, 0)
  const axisMax = peak ? Math.ceil(peak / 10000) * 10000 : 0

  return (
    <section className="panel revenue-panel">
      <div className="panel-heading"><div><h3>Revenus de location</h3><p>Paiements confirmés par mois · {new Date().getFullYear()}</p></div></div>
      <div className="chart-summary"><strong>{money(total)} <small>MAD</small></strong><span className="chart-period">Total encaissé cette année</span></div>
      <div className="revenue-chart" role="img" aria-label="Graphique des paiements confirmés par mois">
        <div className="chart-y-labels">{[1, .75, .5, .25, 0].map((ratio) => <span key={ratio}>{ratio ? `${Math.round(axisMax * ratio / 1000)}k` : '0'}</span>)}</div>
        <div className="chart-main"><div className="chart-grid"><i /><i /><i /><i /><i /></div>
          <svg className="line-chart" viewBox="0 0 660 180" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3276e8" stopOpacity=".20" /><stop offset="100%" stopColor="#3276e8" stopOpacity="0" /></linearGradient></defs>
            <path d={areaPath} fill="url(#areaFill)" />
            <path d={linePath} fill="none" stroke="#3276e8" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            {points.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="3" fill="#fff" stroke="#3276e8" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
          </svg>
          <div className="chart-x-labels">{monthLabels.map((label) => <span key={label}>{label}</span>)}</div>
        </div>
      </div>
    </section>
  )
}

function FleetPanel({ fleet = {} }) {
  const total = Number(fleet.total) || 0
  const available = Number(fleet.available) || 0
  const rented = Number(fleet.rented) || 0
  const maintenance = Number(fleet.maintenance) || 0
  const availableEnd = total ? (available / total) * 100 : 0
  const rentedEnd = total ? availableEnd + (rented / total) * 100 : 0
  const background = total
    ? `conic-gradient(#3975dc 0 ${availableEnd}%, #8aaef0 ${availableEnd}% ${rentedEnd}%, #e5a45b ${rentedEnd}% 100%)`
    : '#edf1f6'
  return (
    <section className="panel fleet-panel">
      <div className="panel-heading"><div><h3>État de la flotte</h3><p>Disponibilité en temps réel</p></div></div>
      <div className="fleet-overview"><div className="fleet-ring" style={{ background }}><div><strong>{total}</strong><span>véhicules</span></div></div>
        <div className="fleet-legend"><div><i className="legend-dot dot-available" /><span>Disponibles</span><b>{available}</b></div><div><i className="legend-dot dot-rented" /><span>En location</span><b>{rented}</b></div><div><i className="legend-dot dot-service" /><span>En entretien</span><b>{maintenance}</b></div></div>
      </div>
      <div className="fleet-footer"><span>{total - available - rented - maintenance} autre{total - available - rented - maintenance === 1 ? '' : 's'} véhicule{total - available - rented - maintenance === 1 ? '' : 's'}</span><span>{total} au total</span></div>
    </section>
  )
}

function ActivityPanel({ activities }) {
  return <section className="panel activity-panel"><div className="panel-heading"><div><h3>Activité récente</h3><p>Dernières locations et paiements</p></div></div>
    {activities.length ? <div className="activity-list">{activities.map((item) => <div className="activity-item" key={item.key}><span className={`avatar avatar-${item.tone}`}>{item.initials}</span><div className="activity-copy"><p><strong>{item.name}</strong> {item.action} <b>{item.subject}</b></p><span>{relativeTime(item.date)}</span></div></div>)}</div> : <div className="dashboard-empty">Aucune activité enregistrée.</div>}
  </section>
}

function BreakdownPanel({ title, description, rows, kind }) {
  const max = Math.max(1, ...rows.map((row) => Number(row.COUNT) || 0))
  return <section className="panel dashboard-breakdown-panel"><div className="panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>
    {rows.length ? <div className="dashboard-breakdown-list">{rows.map((row) => <div className="dashboard-breakdown-row" key={row.STATUS || row.CATEGORY_ID || row.CATEGORY_NAME}><div><span>{row.STATUS || row.CATEGORY_NAME}</span><strong>{Number(row.COUNT) || 0}</strong></div><div className="dashboard-breakdown-track"><i className={`dashboard-breakdown-fill ${kind}`} style={{ width: `${(Number(row.COUNT || 0) / max) * 100}%` }} /></div></div>)}</div> : <div className="dashboard-empty">Aucune donnée disponible.</div>}
  </section>
}

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetchDashboard({ signal: controller.signal })
      .then((result) => { setData(result); setStatus('ready') })
      .catch((loadError) => {
        if (loadError.name === 'AbortError') return
        setError(loadError.message || 'Impossible de charger le tableau de bord.')
        setStatus('error')
      })
    return () => controller.abort()
  }, [])

  const activities = useMemo(() => activityRows(data), [data])
  const loadingValue = status === 'loading' ? '…' : '—'
  const fleet = data?.fleet ?? {}
  const rentals = data?.rentals ?? {}
  const clients = data?.clients ?? {}
  const financial = data?.financial ?? {}

  return <>
    <PageHeading eyebrow="VOTRE ACTIVITÉ EN UN COUP D’ŒIL" title="Tableau de bord" description="Vue d’ensemble des opérations de votre agence." />
    {status === 'error' && <div className="dashboard-load-error" role="alert">{error}</div>}
    <section className="stats-grid">
      <StatCard label="Véhicules" value={status === 'ready' ? fleet.total : loadingValue} note={status === 'ready' ? `${fleet.available ?? 0} disponibles` : 'Données PostgreSQL'} icon="vehicles" tone="blue" />
      <StatCard label="Locations actives" value={status === 'ready' ? rentals.active : loadingValue} note={status === 'ready' ? `${rentals.total ?? 0} locations au total` : 'Données PostgreSQL'} icon="rental" tone="violet" />
      <StatCard label="Clients" value={status === 'ready' ? clients.total : loadingValue} note="Clients enregistrés" icon="clients" tone="orange" />
      <StatCard label="Revenus du mois" value={status === 'ready' ? money(financial.receivedThisMonth) : loadingValue} note="MAD · paiements confirmés" icon="payment" tone="green" />
    </section>
    {status === 'loading' && <div className="dashboard-loading"><span className="loading-ring" />Chargement des indicateurs…</div>}
    {status === 'ready' && <>
      <div className="dashboard-main-grid"><RevenueChart revenue={data.revenueByMonth} /><FleetPanel fleet={fleet} /></div>
      <div className="dashboard-insights-grid"><BreakdownPanel title="Locations par statut" description={`${rentals.completed ?? 0} terminées · ${rentals.total ?? 0} au total`} rows={rentals.byStatus ?? []} kind="rental" /><BreakdownPanel title="Véhicules par catégorie" description="Répartition de la flotte" rows={data.vehiclesByCategory ?? []} kind="category" /><section className="panel dashboard-financial-panel"><div className="panel-heading"><div><h3>Situation financière</h3><p>Montants calculés depuis les paiements confirmés</p></div></div><div className="dashboard-financial-row"><span>Total reçu</span><strong>{money(financial.totalReceived)} MAD</strong></div><div className="dashboard-financial-row"><span>Reçu ce mois</span><strong>{money(financial.receivedThisMonth)} MAD</strong></div><div className="dashboard-financial-row"><span>Soldes à recevoir</span><strong>{money(financial.outstandingBalance)} MAD</strong></div></section></div>
      <div className="dashboard-bottom-grid"><ActivityPanel activities={activities} /><section className="panel goal-panel dashboard-rental-summary"><div className="panel-heading"><div><h3>Locations</h3><p>Répartition globale par statut</p></div><span className="goal-icon"><Icon name="rental" size={18} /></span></div><div className="goal-total"><strong>{rentals.total ?? 0}</strong><span> locations enregistrées</span></div><div className="dashboard-rental-counts"><div><span>Actives</span><strong>{rentals.active ?? 0}</strong></div><div><span>Terminées</span><strong>{rentals.completed ?? 0}</strong></div><div><span>Annulées</span><strong>{(rentals.byStatus ?? []).find((row) => row.STATUS === 'CANCELLED')?.COUNT ?? 0}</strong></div></div></section></div>
    </>}
  </>
}
