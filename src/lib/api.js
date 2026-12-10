// Llamadas al servidor de Plazafolio (las cookies de sesión viajan solas)
export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = r.status === 204 ? null : await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(data?.error ?? `Error ${r.status}`), { status: r.status })
  return data
}
