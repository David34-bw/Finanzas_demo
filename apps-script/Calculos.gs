/**
 * Cálculos financieros: deudas y presupuesto vigente.
 */

function tasaMensual_(ea) {
  return Math.pow(1 + (Number(ea) || 0) / 100, 1 / 12) - 1;
}

/** Saldo de una deuda a hoy: aplica interés compuesto entre pagos y resta cada pago. */
function estadoDeuda_(d, pagos) {
  var r = tasaMensual_(d.TasaEA);
  var saldo = Number(d.SaldoInicial) || 0;
  var ultimo = d.FechaInicio instanceof Date ? d.FechaInicio : hoy_();
  var pagado = 0, intereses = 0;
  pagos.sort(function (a, b) { return a.Fecha - b.Fecha; }).forEach(function (p) {
    var meses = Math.max(0, (p.Fecha - ultimo) / (30.4375 * 86400000));
    var crecido = saldo * Math.pow(1 + r, meses);
    intereses += crecido - saldo;
    saldo = Math.max(0, crecido - Number(p.Monto));
    pagado += Number(p.Monto);
    ultimo = p.Fecha;
  });
  var cuota = Number(d.Cuota) || 0;
  var meses = null, interesesFuturos = null;
  if (saldo <= 0) { meses = 0; interesesFuturos = 0; }
  else if (cuota > 0 && r === 0) { meses = Math.ceil(saldo / cuota); interesesFuturos = 0; }
  else if (cuota > saldo * r) {
    // Simula mes a mes: la última cuota es parcial, así que no basta con meses × cuota.
    var s = saldo; meses = 0; interesesFuturos = 0;
    while (s > 0.5 && meses < 600) {
      var interes = s * r;
      interesesFuturos += interes;
      s = s + interes - Math.min(cuota, s + interes);
      meses++;
    }
  }
  return {
    saldo: Math.round(saldo), pagado: Math.round(pagado), interesesPagados: Math.round(intereses),
    tasaMensual: r, mesesRestantes: meses,
    interesesFuturos: interesesFuturos === null ? null : Math.round(interesesFuturos),
    fechaFin: meses === null ? '' : fmtFecha_(sumarMeses_(hoy_(), meses))
  };
}

function presupuestoVigente_(presupuesto, mes) {
  var versiones = presupuesto.map(function (p) { return p.vigenteDesde; }).filter(function (v) { return v <= mes; }).sort();
  var v = versiones.length ? versiones[versiones.length - 1] : (presupuesto.map(function (p) { return p.vigenteDesde; }).sort()[0]);
  return presupuesto.filter(function (p) { return p.vigenteDesde === v; });
}
