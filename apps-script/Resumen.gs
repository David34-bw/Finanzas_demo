/**
 * Resumen mensual por correo (solo al dueño).
 */

function resumenMensual() {
  if (leerConfig_('ResumenMensualEmail') !== 'SI') return;
  var hoy = hoy_();
  var inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  var fin = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  var mesTxt = Utilities.formatDate(inicio, ZONA, 'MMMM yyyy');
  var datos = datos_();  // Corre como disparador del dueño: no hay usuario activo que verificar.
  var delMes = datos.movimientos.filter(function (m) {
    var f = parsearFecha_(m.fecha); return f >= inicio && f < fin;
  });
  var suma = function (pred) { return delMes.filter(pred).reduce(function (s, m) { return s + m.monto; }, 0); };
  var ingresos = suma(function (m) { return m.tipo === 'Ingreso'; });
  var salidas = suma(function (m) { return m.tipo === 'Gasto' || m.tipo === 'PagoDeuda'; });
  var sinDestino = ingresos - suma(function (m) { return m.cuenta; });
  var porBolsillo = usadoPorBolsillo_(delMes);
  var mesClave = Utilities.formatDate(inicio, ZONA, 'yyyy-MM');
  var plan = presupuestoVigente_(datos.presupuesto, mesClave).filter(function (p) { return !p.subdivision; });

  var pesos = function (n) { return '$' + Math.round(n).toLocaleString('es-CO'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var filas = plan.map(function (p) {
    var asignado = ingresos * p.porcentaje / 100;
    var usado = porBolsillo[p.bolsillo] || 0;
    return '<tr><td>' + esc(p.bolsillo) + ' (' + p.porcentaje + '%)</td><td>' + pesos(asignado) + '</td><td>' + pesos(usado) + '</td><td>' +
      (asignado ? Math.round(usado / asignado * 100) + '%' : '—') + '</td></tr>';
  }).join('');
  var urlInforme = urlInforme_(mesClave);
  var html = '<h2>Resumen de ' + esc(mesTxt) + '</h2>' +
    '<p>Ingresos: <b>' + pesos(ingresos) + '</b><br>Gastos: <b>' + pesos(salidas) + '</b><br>Sin destino (por repartir): <b>' + pesos(sinDestino) + '</b></p>' +
    '<table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>Bolsillo</th><th>Asignado</th><th>Usado</th><th>% usado</th></tr>' + filas + '</table>' +
    (urlInforme ? '<p><a href="' + esc(urlInforme) + '">Abrir el informe en Excel con gráficas</a></p>' : '') +
    '<p style="color:#666">Generado automáticamente por tu hoja de Finanzas.</p>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'Finanzas: resumen de ' + mesTxt, htmlBody: html });
}
