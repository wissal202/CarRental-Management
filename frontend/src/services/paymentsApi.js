const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error?.message || 'La requête n’a pas pu aboutir.')
  return payload
}

export async function fetchPayments({ signal } = {}) {
  const payload = await request('/api/payments', { signal })
  if (!Array.isArray(payload?.data)) throw new Error('La réponse des paiements est invalide.')
  return payload.data
}

export async function fetchRentalBalance(rentalId, { signal } = {}) {
  const payload = await request(`/api/payments/rentals/${encodeURIComponent(rentalId)}/balance`, { signal })
  if (!payload?.data) throw new Error('La réponse du solde est invalide.')
  return payload.data
}

export async function createPayment(payment, { signal } = {}) {
  const payload = await request('/api/payments', {
    method: 'POST',
    body: JSON.stringify(payment),
    signal,
  })
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé le paiement enregistré.')
  return payload.data
}
