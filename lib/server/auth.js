// Email y contraseña con Supabase Auth. Solo el dueño (OWNER_EMAIL) puede registrarse y entrar.
// Supabase envía los emails de confirmación y de recuperación; la sesión de Plazafolio sigue siendo nuestra cookie firmada.
import { createClient } from '@supabase/supabase-js'
import { env, baseUrl } from './env.js'
import { db } from './supabase.js'

// Cliente aparte, sin sesión guardada, para no mezclar la sesión de un usuario con la clave de servicio
const authClient = () => createClient(env.supabaseUrl, env.anonKey ?? env.serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit' } })
const isOwner = (email) => String(email ?? '').trim().toLowerCase() === env.ownerEmail
const fail = (status, message) => Object.assign(new Error(message), { status })
const checkPassword = (p) => { if (typeof p !== 'string' || p.length < 8) throw fail(400, 'La contraseña debe tener al menos 8 caracteres') }

export async function login(email, password) {
  if (!email || !password) throw fail(400, 'Escribe tu email y tu contraseña')
  const { data, error } = await authClient().auth.signInWithPassword({ email: email.trim(), password })
  if (error) {
    if (/confirm/i.test(error.message)) throw fail(403, 'Aún no has confirmado tu email: revisa el correo que te enviamos al registrarte')
    throw fail(401, 'Email o contraseña incorrectos')
  }
  if (!isOwner(data.user?.email)) throw fail(403, 'Esta cuenta no tiene acceso a Plazafolio')
  return env.ownerEmail
}

export async function register(req, email, password) {
  if (!isOwner(email)) throw fail(403, 'Plazafolio es una app privada: este email no puede registrarse')
  checkPassword(password)
  const { data, error } = await authClient().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${baseUrl(req)}/login?confirmado=1` } })
  if (error) throw fail(400, /registered|exists/i.test(error.message) ? 'Ya tienes cuenta: entra o recupera la contraseña' : error.message)
  // Si la cuenta ya existía, Supabase no lo dice (devuelve un usuario sin identidades)
  if (data.user && !data.user.identities?.length) throw fail(409, 'Ya tienes cuenta: entra o recupera la contraseña')
  return { needsConfirmation: !data.session }
}

export async function forgot(req, email) {
  // La respuesta es la misma exista o no la cuenta; solo se envía al dueño
  if (isOwner(email)) {
    const { error } = await authClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${baseUrl(req)}/restablecer` })
    if (error && !/rate|seconds/i.test(error.message)) throw fail(400, error.message)
    if (error) throw fail(429, 'Has pedido varios enlaces seguidos: espera un minuto y vuelve a intentarlo')
  }
}

export async function reset(accessToken, password) {
  checkPassword(password)
  if (!accessToken) throw fail(400, 'El enlace no es válido: pide uno nuevo')
  const { data, error } = await db().auth.getUser(accessToken)
  if (error || !data.user) throw fail(401, 'El enlace ha caducado: pide uno nuevo')
  if (!isOwner(data.user.email)) throw fail(403, 'Esta cuenta no tiene acceso a Plazafolio')
  const up = await db().auth.admin.updateUserById(data.user.id, { password })
  if (up.error) throw fail(400, up.error.message)
  return env.ownerEmail
}
