const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

async function request(path, options = {}) {
  const { headers: extraHeaders, ...requestOptions } = options
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestOptions,
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'La requête n’a pas pu aboutir.')
  }
  return payload
}

export async function fetchRentals({ signal } = {}) {
  const payload = await request('/api/rentals', { signal })
  if (!Array.isArray(payload?.data)) throw new Error('La réponse des locations est invalide.')
  return payload.data
}

export async function createRental(rental, { signal } = {}) {
  const payload = await request('/api/rentals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rental),
    signal,
  })
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé la location créée.')
  return payload.data
}

export async function returnRental(rentalId, returnDate, { signal } = {}) {
  const payload = await request(`/api/rentals/${encodeURIComponent(rentalId)}/return`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnDate }),
    signal,
  })
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé la location mise à jour.')
  return payload.data
}
