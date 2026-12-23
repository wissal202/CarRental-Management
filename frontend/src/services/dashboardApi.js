const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

export async function fetchDashboard({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/api/dashboard`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error?.message || 'Impossible de charger le tableau de bord.')
  if (!payload?.data) throw new Error('La réponse du tableau de bord est invalide.')
  return payload.data
}
