// Colores de las señales del Ranking: rojo vender · ámbar caro · gris mantener · púrpura vigilar · azul compra · verde compra fuerte
const COLOR = { Vender: 'loss', Caro: 'chart-2', Mantener: 'chart-6', Vigilar: 'chart-5', Compra: 'chart-1', 'Compra fuerte': 'gain' }
export const sig = (s) => ({ '--c': `var(--${COLOR[s] ?? 'chart-6'})` })
