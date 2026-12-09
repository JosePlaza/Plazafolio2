// Convierte el objeto de Portfolio Performance a un modelo propio, en euros y fechas ISO.
const AMOUNT = 100        // importes en céntimos
const SHARES = 1e8        // títulos con 8 decimales
const QUOTE = 1e8         // cotizaciones con 8 decimales

const dayToIso = (epochDay) => new Date(epochDay * 86400000).toISOString().slice(0, 10)
const tsToIso = (ts) => (ts ? new Date((ts.seconds ?? 0) * 1000).toISOString().slice(0, 10) : null)

export function normalize(pp) {
  const securities = pp.securities.map((s) => {
    const prices = s.prices.map((p) => ({ date: dayToIso(p.date), close: p.close / QUOTE }))
    if (s.latest && s.latest.date) {
      const l = { date: dayToIso(s.latest.date), close: s.latest.close / QUOTE }
      if (!prices.length || l.date > prices.at(-1).date) prices.push(l)
    }
    return {
      id: s.uuid,
      name: s.name.replace(/\s{2,}.*$/, '').trim(),
      isin: s.isin || null,
      ticker: s.tickerSymbol || null,
      currency: s.currencyCode || null,
      retired: !!s.isRetired,
      prices,
      attributes: Object.fromEntries((s.attributes ?? []).map((a) => [a.key, a.value?.string ?? a.value?.double ?? a.value?.int64 ?? null])),
    }
  })

  const transactions = pp.transactions.map((t) => {
    const unit = (type) => t.units.filter((u) => u.type === type).reduce((s, u) => s + u.amount / AMOUNT, 0)
    return {
      id: t.uuid,
      type: t.type,
      date: tsToIso(t.date),
      account: t.account || null,
      portfolio: t.portfolio || null,
      security: t.security || null,
      amount: t.amount / AMOUNT,
      shares: t.shares ? t.shares / SHARES : 0,
      fees: unit('FEE'),
      taxes: unit('TAX'),
      exDate: t.exDate && t.exDate.epochDay ? dayToIso(t.exDate.epochDay) : null,
      note: t.note || null,
    }
  }).sort((a, b) => a.date.localeCompare(b.date))

  const taxonomies = pp.taxonomies.map((tx) => ({
    id: tx.id,
    name: tx.name,
    dimensions: tx.dimensions,
    classifications: tx.classifications.map((c) => ({
      id: c.id,
      parentId: c.parentId || null,
      name: c.name,
      color: c.color,
      assignments: c.assignments.map((a) => ({ security: a.investmentVehicle, weight: a.weight / 10000 })),
    })),
  }))

  return {
    baseCurrency: pp.baseCurrency || 'EUR',
    accounts: pp.accounts.map((a) => ({ id: a.uuid, name: a.name, currency: a.currencyCode, retired: !!a.isRetired })),
    portfolios: pp.portfolios.map((p) => ({ id: p.uuid, name: p.name, referenceAccount: p.referenceAccount || null })),
    securities,
    transactions,
    taxonomies,
    watchlists: pp.watchlists.map((w) => ({ name: w.name, securities: w.securities })),
  }
}
