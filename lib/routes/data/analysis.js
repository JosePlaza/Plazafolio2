// Análisis: rentabilidad, riesgo, diversificación y costes
import { requireOwner } from '../../server/session.js'
import { loadModel, loadTaxonomies, loadBitcoin } from '../../server/load.js'
import { buildAnalysis } from '../../model/analysis.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const [model, taxonomies, bitcoin] = await Promise.all([loadModel(), loadTaxonomies(), loadBitcoin()])
    if (!model.transactions.length) return res.status(200).json({ empty: true })
    res.status(200).json(buildAnalysis(model, { taxonomies, bitcoin }))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
