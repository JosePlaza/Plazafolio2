// Highcharts en castellano
import Highcharts from 'highcharts'
import 'highcharts/modules/treemap'
Highcharts.setOptions({
  lang: {
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    shortMonths: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    weekdays: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    decimalPoint: ',', thousandsSep: '.',
  },
})
export default Highcharts
