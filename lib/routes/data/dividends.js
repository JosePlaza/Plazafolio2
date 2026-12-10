// Dividendos: cobros, retenciones y previsión
import { requireOwner } from '../../server/session.js'
import { loadModel } from '../../server/load.js'
import { buildDividends } from '../../model/dividends.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const model = await loadModel()
    if (!model.transactions.length) return res.status(200).json({ empty: true })
    res.status(200).json(buildDividends(model))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
