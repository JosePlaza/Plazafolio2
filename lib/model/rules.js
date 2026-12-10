// Reglas de EL PLAN, editables en Ajustes (tabla settings, clave «rules»); los valores por defecto salen de EL PLAN 2.0
export const DEFAULT_RULES = {
  goal: 100000,          // meta de patrimonio (€)
  planTarget: 250000,    // objetivo de EL PLAN a la jubilación (€)
  retireYear: 2046,      // año en que cumples 67
  coreCount: 8,          // acciones del núcleo
  satelliteCount: 4,     // acciones satélite
  coreWeight: null,      // peso objetivo de cada acción del núcleo (%)
  satelliteWeight: null, // peso objetivo de cada satélite (%)
  weightTolerance: 2,    // margen antes de avisar (puntos)
  positionMax: 10,       // ninguna posición por encima de este peso (%)
  jeqpTarget: 3, jeqpMax: 5,
  btcMin: 2, btcMax: 5, btcReview: 10,
  dilute: 'MAIN, BAM, CUBE, NTGY', // se dejan diluir: sin aportaciones
  scenarios: [4, 6, 8],  // rentabilidad anual: prudente, base, optimista (%)
  withdrawal: 4,         // retirada anual a la jubilación (%)
}

export function readRules(set = {}) {
  const r = { ...DEFAULT_RULES, ...(set.rules ?? {}) }
  if (set.goal?.amount) r.goal = Number(set.goal.amount)
  return r
}
