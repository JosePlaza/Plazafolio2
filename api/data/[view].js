// Una sola función para todos los datos de las vistas (el plan Hobby de Vercel admite como máximo 12 funciones)
import summary from '../../lib/routes/data/summary.js'
import portfolio from '../../lib/routes/data/portfolio.js'
import dividends from '../../lib/routes/data/dividends.js'
import analysis from '../../lib/routes/data/analysis.js'
import plan from '../../lib/routes/data/plan.js'

const routes = { summary, portfolio, dividends, analysis, plan }

export default function handler(req, res) {
  const route = routes[req.query.view]
  if (!route) return res.status(404).json({ error: 'Esta vista no existe' })
  return route(req, res)
}
