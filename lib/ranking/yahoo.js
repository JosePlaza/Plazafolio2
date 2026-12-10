// Descarga de Yahoo Finance: 13 años de cierres y dividendos, y fundamentales anuales (si los hay)
import YahooFinance from 'yahoo-finance2'

let client
const yf = () => (client ??= new YahooFinance({ suppressNotices: ['yahooSurvey'] }))
const iso = (d) => new Date(d).toISOString().slice(0, 10)

export async function fetchAsset(symbol) {
  const period1 = new Date(Date.now() - 13 * 365 * 864e5)
  const c = await yf().chart(symbol, { period1, interval: '1d', events: 'div|split', return: 'array' }, { validateResult: false })
  const prices = (c.quotes ?? []).filter((q) => q.close != null).map((q) => ({ date: iso(q.date), close: q.close }))
  const dividends = (c.events?.dividends ?? []).filter((d) => d.amount > 0).map((d) => ({ date: iso(d.date), dividend: d.amount })).sort((a, b) => a.date.localeCompare(b.date))
  let fundamentals = []
  if (c.meta?.instrumentType !== 'ETF') {
    try {
      fundamentals = await yf().fundamentalsTimeSeries(symbol, { period1: new Date(Date.now() - 6 * 365 * 864e5), type: 'annual', module: 'all' }, { validateResult: false })
    } catch { fundamentals = [] }
  }
  return { prices, dividends, fundamentals: Array.isArray(fundamentals) ? fundamentals : [], currency: c.meta?.currency ?? null, name: c.meta?.longName ?? c.meta?.shortName ?? null }
}
