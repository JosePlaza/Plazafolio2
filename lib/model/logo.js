// Logo de un activo: el de la empresa (imágenes públicas de Financial Modeling Prep, sin clave) o el de la gestora del ETF
const ISSUERS = [
  [/ISHARES|BLACKROCK/i, 'BLK'], [/\bJPM\b|J\.?P\.? ?MORGAN/i, 'JPM'], [/VANG|VNGD|VANGUARD/i, 'domain:vanguard.com'],
  [/\bGX\b|GLOBAL X/i, 'domain:globalxetfs.com'], [/XTRACKERS|DWS/i, 'domain:dws.com'], [/SPDR/i, 'STT'], [/AMUNDI/i, 'AMUN.PA'], [/INVESCO/i, 'IVZ'], [/WISDOMTREE/i, 'WT'],
]
const fmp = (sym) => `https://financialmodelingprep.com/image-stock/${encodeURIComponent(sym)}.png`
const fav = (domain) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`

export function logoUrl({ symbol, name = '', isin = '', ticker = '' }) {
  if (/BITCOIN/i.test(name) || ticker === 'BTC') return fmp('BTCUSD')
  const etf = /^(IE|LU)/.test(isin ?? '') || /ETF|UCITS|ETC/i.test(name)
  if (etf) {
    const hit = ISSUERS.find(([re]) => re.test(name))
    if (hit) return hit[1].startsWith('domain:') ? fav(hit[1].slice(7)) : fmp(hit[1])
    return null
  }
  if (!symbol) return null
  // Acciones de EE. UU. sin sufijo; las europeas con el sufijo de Yahoo (IBE.MC, LOG.MC…)
  return fmp(symbol)
}
