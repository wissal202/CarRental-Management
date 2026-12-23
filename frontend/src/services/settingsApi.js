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
  if (!response.ok) throw new Error(payload?.error?.message || 'La requête de paramètres n’a pas abouti.')
  return payload
}

export async function fetchAgencySettings({ signal } = {}) {
  const payload = await request('/api/settings/agency', { signal })
  if (!payload?.data) throw new Error('La réponse des informations de l’agence est invalide.')
  return payload.data
}

export async function saveAgencySettings(agency) {
  const payload = await request('/api/settings/agency', {
    method: 'PUT',
    body: JSON.stringify(agency),
  })
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé les informations enregistrées.')
  return payload.data
}
