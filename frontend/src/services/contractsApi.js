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

export async function fetchContracts({ signal } = {}) {
  const payload = await request('/api/contracts', { signal })
  if (!Array.isArray(payload?.data)) throw new Error('La réponse des contrats est invalide.')
  return payload.data
}

export async function createContract(contract, { signal } = {}) {
  const payload = await request('/api/contracts', {
    method: 'POST',
    body: JSON.stringify(contract),
    signal,
  })
  if (!payload?.data) throw new Error('Le serveur n’a pas renvoyé le contrat créé.')
  return payload.data
}
