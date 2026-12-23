const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export async function fetchClients({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/api/clients`, {
    headers: { Accept: 'application/json' },
    signal,
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Impossible de charger les clients.')
  }

  if (!Array.isArray(payload?.data)) {
    throw new Error('La réponse du serveur est invalide.')
  }

  return payload.data
}

async function mutateClient(path, method, client) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(client ? { body: JSON.stringify(client) } : {}),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error?.message || 'La requête client n’a pas abouti.')
  return payload
}

export async function createClient(client) {
  const payload = await mutateClient('/api/clients', 'POST', client)
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé le client créé.')
  return payload.data
}

export async function updateClient(clientId, client) {
  const payload = await mutateClient(`/api/clients/${encodeURIComponent(clientId)}`, 'PUT', client)
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé le client modifié.')
  return payload.data
}

export async function deleteClient(clientId) {
  return mutateClient(`/api/clients/${encodeURIComponent(clientId)}`, 'DELETE')
}
