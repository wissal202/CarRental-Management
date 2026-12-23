const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export async function fetchVehicles({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
    headers: { Accept: 'application/json' },
    signal,
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Impossible de charger les véhicules.')
  }

  if (!Array.isArray(payload?.data)) {
    throw new Error('La réponse du serveur est invalide.')
  }

  return payload.data
}

export async function fetchCategories({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/api/categories`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Impossible de charger les catégories.')
  }
  if (!Array.isArray(payload?.data)) {
    throw new Error('La réponse du serveur est invalide.')
  }
  return payload.data
}

export async function createVehicle(vehicle, { signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(vehicle),
    signal,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Impossible d’ajouter le véhicule.')
  }
  if (!payload?.data) {
    throw new Error('Le serveur n’a pas renvoyé le véhicule créé.')
  }
  return payload.data
}
