import { useEffect, useMemo, useRef, useState } from 'react'
import PageHeading from '../components/PageHeading.jsx'
import Icon from '../components/Icon.jsx'
import { fetchRentals } from '../services/rentalsApi.js'
import { createPayment, fetchPayments, fetchRentalBalance } from '../services/paymentsApi.js'
import './Paiements.css'

const paymentMethods = [
  ['CASH', 'Espèces'],
  ['CARD', 'Carte bancaire'],
  ['BANK_TRANSFER', 'Virement bancaire'],
  ['OTHER', 'Autre'],
]

function formatMoney(value) {
  return `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(value) || 0)} MAD`
}

function dateValue(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value) {
  const date = dateValue(value)
  return date ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date) : '—'
}

function clientLabel(row) {
  return [row?.CLIENT_FIRST_NAME, row?.CLIENT_LAST_NAME].filter(Boolean).join(' ') || `Client #${row?.CLIENT_ID ?? '—'}`
}

function methodLabel(method) {
  return paymentMethods.find(([value]) => value === method)?.[1] || method || '—'
}

function statusTone(status) {
  if (status === 'COMPLETED') return 'available'
  if (status === 'PENDING') return 'warning'
  if (status === 'FAILED') return 'service'
  return 'neutral'
}

function statusLabel(status) {
  return ({ COMPLETED: 'Payé', PENDING: 'En attente', REFUNDED: 'Remboursé', FAILED: 'Échoué' })[status] || status || '—'
}

export default function Paiements() {
  const [payments, setPayments] = useState([])
  const [paymentStatus, setPaymentStatus] = useState('loading')
  const [pageError, setPageError] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [rentals, setRentals] = useState([])
  const [rentalStatus, setRentalStatus] = useState('idle')
  const [rentalError, setRentalError] = useState('')
  const [rentalId, setRentalId] = useState('')
  const [balance, setBalance] = useState(null)
  const [balanceStatus, setBalanceStatus] = useState('idle')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('CASH')
  const [reference, setReference] = useState('')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const submitInProgress = useRef(false)

  async function refreshPayments() {
    setPaymentStatus('loading')
    try {
      const rows = await fetchPayments()
      setPayments(rows)
      setPageError('')
      setPaymentStatus('ready')
      return rows
    } catch (error) {
      setPageError(error.message || 'Impossible de charger les paiements.')
      setPaymentStatus('error')
      throw error
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    fetchPayments({ signal: controller.signal })
      .then((rows) => { setPayments(rows); setPaymentStatus('ready') })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setPageError(error.message || 'Impossible de charger les paiements.')
        setPaymentStatus('error')
      })
    return () => controller.abort()
  }, [])

  const filteredPayments = useMemo(() => payments.filter((payment) => {
    const query = search.trim().toLocaleLowerCase('fr')
    const matchesQuery = !query || [
      payment.PAYMENT_ID, payment.CLIENT_FIRST_NAME, payment.CLIENT_LAST_NAME,
      payment.VEHICLE_BRAND, payment.VEHICLE_MODEL, payment.VEHICLE_REGISTRATION_NUMBER,
      payment.RENTAL_ID, payment.REFERENCE,
    ].some((value) => String(value ?? '').toLocaleLowerCase('fr').includes(query))
    return matchesQuery && (!methodFilter || payment.METHOD === methodFilter)
  }), [payments, search, methodFilter])

  const stats = useMemo(() => {
    const now = new Date()
    const thisMonth = payments.filter((payment) => {
      const date = dateValue(payment.PAYMENT_DATE)
      return payment.STATUS === 'COMPLETED' && date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()
    })
    const pending = payments.filter((payment) => payment.STATUS === 'PENDING')
    return {
      monthTotal: thisMonth.reduce((sum, payment) => sum + Number(payment.AMOUNT || 0), 0),
      pendingTotal: pending.reduce((sum, payment) => sum + Number(payment.AMOUNT || 0), 0),
      pendingCount: pending.length,
      count: payments.length,
    }
  }, [payments])

  const selectedRental = rentals.find((rental) => String(rental.RENTAL_ID) === rentalId)
  const numericAmount = Number(amount)
  const amountValid = amount !== '' && Number.isFinite(numericAmount) && numericAmount > 0 && balance && numericAmount <= Number(balance.REMAINING_BALANCE)

  async function openForm() {
    setFormOpen(true)
    setFormError('')
    setSuccessMessage('')
    setRentalId('')
    setBalance(null)
    setAmount('')
    setMethod('CASH')
    setReference('')
    setRentalStatus('loading')
    try {
      const allRentals = await fetchRentals()
      const activeRentals = allRentals.filter((rental) => rental.STATUS === 'ACTIVE')
      const balanceResults = await Promise.allSettled(activeRentals.map((rental) => fetchRentalBalance(rental.RENTAL_ID)))
      const eligible = activeRentals.filter((_, index) => balanceResults[index].status === 'fulfilled' && Number(balanceResults[index].value.REMAINING_BALANCE) > 0)
      setRentals(eligible)
      setRentalStatus('ready')
      if (eligible.length === 0) setRentalError('Aucune location active avec un solde restant n’est disponible.')
      else setRentalError('')
    } catch (error) {
      setRentalError(error.message || 'Impossible de charger les locations actives.')
      setRentalStatus('error')
    }
  }

  async function selectRental(value) {
    setRentalId(value)
    setBalance(null)
    setAmount('')
    setFormError('')
    if (!value) {
      setBalanceStatus('idle')
      return
    }
    setBalanceStatus('loading')
    try {
      const data = await fetchRentalBalance(value)
      if (Number(data.RENTAL_STATUS === 'ACTIVE' ? data.REMAINING_BALANCE : 0) <= 0) {
        setBalance(data)
        setBalanceStatus('ready')
        setFormError('Cette location ne dispose plus de solde à régler.')
        return
      }
      setBalance(data)
      setBalanceStatus('ready')
    } catch (error) {
      setBalanceStatus('error')
      setFormError(error.message || 'Impossible de charger le solde de cette location.')
    }
  }

  async function submitPayment(event) {
    event.preventDefault()
    if (submitInProgress.current) return
    if (!selectedRental || !balance || balanceStatus !== 'ready') {
      setFormError('Sélectionnez une location active avec un solde disponible.')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Saisissez un montant supérieur à zéro.')
      return
    }
    if (numericAmount > Number(balance.REMAINING_BALANCE)) {
      setFormError('Le montant ne peut pas dépasser le solde restant.')
      return
    }
    submitInProgress.current = true
    setSaving(true)
    setFormError('')
    setSuccessMessage('')
    try {
      const payment = await createPayment({
        rentalId: Number(rentalId),
        amount: numericAmount,
        method,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      })
      const [paymentsResult, balanceResult] = await Promise.allSettled([
        fetchPayments(),
        fetchRentalBalance(rentalId),
      ])
      if (paymentsResult.status === 'fulfilled') {
        setPayments(paymentsResult.value)
        setPaymentStatus('ready')
        setPageError('')
      } else {
        setPayments((current) => [payment, ...current.filter((item) => String(item.PAYMENT_ID) !== String(payment.PAYMENT_ID))])
        setPaymentStatus('ready')
      }
      const refreshedBalance = balanceResult.status === 'fulfilled' ? balanceResult.value : null
      if (refreshedBalance) setBalance(refreshedBalance)
      setAmount('')
      setReference('')
      const refreshWarning = paymentsResult.status === 'rejected' || balanceResult.status === 'rejected'
        ? ' Le paiement est enregistré, mais une actualisation a échoué.'
        : ''
      setSuccessMessage(`Paiement #${payment.PAYMENT_ID} enregistré avec succès.${refreshWarning}`)
      if (refreshedBalance && Number(refreshedBalance.REMAINING_BALANCE) <= 0) {
        setRentals((current) => current.filter((rental) => String(rental.RENTAL_ID) !== String(rentalId)))
        setRentalId('')
        setBalance(null)
      }
    } catch (error) {
      setFormError(error.message || 'Impossible d’enregistrer le paiement.')
    } finally {
      submitInProgress.current = false
      setSaving(false)
    }
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setBalance(null)
    setRentalId('')
    setFormError('')
  }

  return (
    <>
      <PageHeading eyebrow="SUIVI FINANCIER" title="Paiements" description="Suivez les règlements associés aux locations.">
        <button className="button-primary" onClick={openForm}><Icon name="plus" size={17} /> Enregistrer un paiement</button>
      </PageHeading>

      {successMessage && !formOpen && <div className="payments-notice payments-notice-success" role="status">{successMessage}</div>}
      <div className="mini-stats-grid">
        <div className="mini-stat"><span className="mini-stat-icon tone-green"><Icon name="payment" size={18} /></span><div><small>Encaissé ce mois</small><strong>{formatMoney(stats.monthTotal)}</strong></div><span className="mini-trend">Paiements confirmés</span></div>
        <div className="mini-stat"><span className="mini-stat-icon tone-orange"><Icon name="clock" size={18} /></span><div><small>En attente</small><strong>{formatMoney(stats.pendingTotal)}</strong></div><span className="mini-trend">{stats.pendingCount} règlement{stats.pendingCount === 1 ? '' : 's'}</span></div>
        <div className="mini-stat"><span className="mini-stat-icon tone-blue"><Icon name="trend" size={18} /></span><div><small>Total des transactions</small><strong>{stats.count}</strong></div><span className="mini-trend">Données PostgreSQL</span></div>
      </div>

      <section className="panel data-panel">
        <div className="clients-toolbar"><div><h3>Historique des paiements</h3><p>{paymentStatus === 'ready' ? `${payments.length} transaction${payments.length === 1 ? '' : 's'} enregistrée${payments.length === 1 ? '' : 's'}` : 'Transactions de l’agence'}</p></div><div className="payments-toolbar-actions"><button className="button-filter" onClick={() => setFilterOpen((open) => !open)}><Icon name="filter" size={18} /> Filtrer</button><button className="button-filter" onClick={() => refreshPayments().catch(() => {})} disabled={paymentStatus === 'loading'}>Actualiser</button></div></div>
        {filterOpen && <div className="payments-filters"><label>Recherche<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Client, véhicule, location, référence…" /></label><label>Mode de paiement<select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}><option value="">Tous les modes</option>{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="button-secondary" onClick={() => { setSearch(''); setMethodFilter('') }}>Effacer</button></div>}
        {paymentStatus === 'loading' && <div className="payments-state"><span className="loading-ring" />Chargement des paiements…</div>}
        {paymentStatus === 'error' && <div className="payments-error" role="alert">{pageError}<button className="button-secondary" onClick={() => refreshPayments().catch(() => {})}>Réessayer</button></div>}
        {paymentStatus === 'ready' && <div className="table-responsive"><table className="table management-table align-middle mb-0"><thead><tr><th>ID</th><th>CLIENT</th><th>VÉHICULE</th><th>LOCATION</th><th>DATE</th><th>MODE</th><th>MONTANT</th><th>STATUT</th><th>RÉFÉRENCE</th></tr></thead><tbody>{filteredPayments.map((payment) => <tr key={payment.PAYMENT_ID}><td><strong className="table-ref">#{payment.PAYMENT_ID}</strong></td><td>{clientLabel(payment)}</td><td><span className="payments-vehicle-cell"><strong>{payment.VEHICLE_BRAND} {payment.VEHICLE_MODEL}</strong><small>{payment.VEHICLE_REGISTRATION_NUMBER}</small></span></td><td>#{payment.RENTAL_ID}</td><td>{formatDate(payment.PAYMENT_DATE)}</td><td><span className="payment-method"><span className="method-card"><Icon name="payment" size={14} /></span>{methodLabel(payment.METHOD)}</span></td><td><strong>{formatMoney(payment.AMOUNT)}</strong></td><td><span className={`status-pill status-${statusTone(payment.STATUS)}`}><i />{statusLabel(payment.STATUS)}</span></td><td>{payment.REFERENCE || '—'}</td></tr>)}</tbody></table>{filteredPayments.length === 0 && <div className="payments-empty">Aucun paiement ne correspond aux filtres.</div>}</div>}
        {paymentStatus === 'ready' && <div className="table-footer"><span>Source : API PostgreSQL</span><span>{filteredPayments.length} paiement{filteredPayments.length === 1 ? '' : 's'} affiché{filteredPayments.length === 1 ? '' : 's'}</span></div>}
      </section>

      {formOpen && <div className="payments-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm() }}>
        <section className="payments-modal panel" role="dialog" aria-modal="true" aria-labelledby="payment-form-title">
          <div className="payments-modal-heading"><div><span className="payments-modal-icon"><Icon name="payment" size={18} /></span><div><h3 id="payment-form-title">Enregistrer un paiement</h3><p>Le montant final sera validé par le serveur.</p></div></div><button type="button" className="payments-modal-close" onClick={closeForm} disabled={saving} aria-label="Fermer">×</button></div>
          {rentalStatus === 'loading' && <div className="payments-state"><span className="loading-ring" />Chargement des locations actives…</div>}
          {rentalStatus === 'error' && <div className="payments-error" role="alert">{rentalError}<button className="button-secondary" onClick={openForm}>Réessayer</button></div>}
          {rentalStatus === 'ready' && <form onSubmit={submitPayment} noValidate>
            {rentalError && <div className="payments-notice payments-notice-error">{rentalError}</div>}
            <div className="payments-form-grid">
              <label className="payments-form-full">Location active avec solde disponible *<select required value={rentalId} onChange={(event) => selectRental(event.target.value)} disabled={saving || !rentals.length}><option value="">Sélectionner une location</option>{rentals.map((rental) => <option key={rental.RENTAL_ID} value={String(rental.RENTAL_ID)}>Location #{rental.RENTAL_ID} · {rental.CLIENT_FIRST_NAME} {rental.CLIENT_LAST_NAME} · {rental.VEHICLE_BRAND} {rental.VEHICLE_MODEL}</option>)}</select>{rentals.length === 0 && <small>Aucune location active avec un solde restant.</small>}</label>
              {balanceStatus === 'loading' && <div className="payments-form-full payments-state"><span className="loading-ring" />Chargement du solde…</div>}
              {balance && <div className="payments-balance-card payments-form-full"><div><span>Client</span><strong>{clientLabel(balance)}</strong></div><div><span>Véhicule</span><strong>{balance.VEHICLE_BRAND} {balance.VEHICLE_MODEL} · {balance.VEHICLE_REGISTRATION_NUMBER}</strong></div><div><span>Total location</span><strong>{formatMoney(balance.TOTAL_AMOUNT)}</strong></div><div><span>Déjà réglé</span><strong>{formatMoney(balance.PAID_AMOUNT)}</strong></div><div className="payments-balance-remaining"><span>Solde restant</span><strong>{formatMoney(balance.REMAINING_BALANCE)}</strong></div></div>}
              <label>Montant *<input type="number" min="0.01" max={balance?.REMAINING_BALANCE} step="0.01" value={amount} onChange={(event) => { setAmount(event.target.value); setFormError('') }} required disabled={!balance || saving} />{amount && balance && numericAmount > Number(balance.REMAINING_BALANCE) && <small>Le montant dépasse le solde restant.</small>}</label>
              <label>Mode de paiement *<select value={method} onChange={(event) => setMethod(event.target.value)} disabled={saving}>{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="payments-form-full">Référence (facultatif)<input type="text" maxLength="100" value={reference} onChange={(event) => setReference(event.target.value)} disabled={saving} placeholder="Numéro de transaction ou reçu" /></label>
            </div>
            {formError && <div className="payments-form-error" role="alert">{formError}</div>}
            {successMessage && <div className="payments-notice payments-notice-success" role="status">{successMessage}</div>}
            <div className="payments-modal-actions"><button type="button" className="button-secondary" onClick={closeForm} disabled={saving}>Fermer</button><button type="submit" className="button-primary" disabled={saving || !amountValid || balanceStatus !== 'ready' || !selectedRental}>{saving ? 'Enregistrement en cours…' : 'Enregistrer le paiement'}</button></div>
          </form>}
        </section>
      </div>}
    </>
  )
}
