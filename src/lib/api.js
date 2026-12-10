// Llamadas al servidor de Plazafolio (las cookies de sesión viajan solas)
export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (r.status === 204) return null
  const isJson = (r.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    // Sin servidor (p. ej. «npm run dev» solo arranca Vite): /api devuelve la página HTML
    throw Object.assign(new Error('El servidor de Plazafolio no responde. En local arráncalo con «npm run dev:api» (Vercel) o usa https://plazafolio2.vercel.app.'), { status: 0 })
  }
  const data = await r.json()
  if (!r.ok) throw Object.assign(new Error(data?.error ?? `Error ${r.status}`), { status: r.status })
  return data
}
