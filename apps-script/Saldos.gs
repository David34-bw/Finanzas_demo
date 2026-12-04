/**
 * Saldos: cuánto dinero hay en cada fondo, reserva o cuenta (ej. Fondo de emergencia,
 * Reserva suscripciones, Fondo viaje). Son acumulados, separados de los movimientos
 * del mes: así no inflan ni desinflan los porcentajes mensuales.
 * Cada cambio queda en HistorialSaldos con su motivo.
 */

var TIPOS_SALDO = ['Fondo', 'Reserva', 'Cuenta'];

function tipoSaldo_(v) {
  if (v === undefined || v === null || v === '') return undefined;
  var k = clave_(v);
  for (var i = 0; i < TIPOS_SALDO.length; i++) if (clave_(TIPOS_SALDO[i]) === k) return TIPOS_SALDO[i];
  throw errorVal_('tipo de saldo: debe ser ' + TIPOS_SALDO.join(', ') + '.');
}

/** Saldo absoluto: entero >= 0 (a diferencia de monto_, acepta 0). */
function saldoAbsoluto_(v, campo) {
  var n = typeof v === 'number' ? v : Number(String(v).replace(/[$\s.]/g, '').replace(',', '.'));
  if (!isFinite(n) || n < 0 || n > 1e11) throw errorVal_(campo + ': monto inválido (' + v + ').');
  return Math.round(n);
}

/** Ajuste con signo: "+50000" agrega, "-20000" retira. */
function ajusteSaldo_(v, campo) {
  var s = String(v).trim();
  var signo = s.charAt(0) === '-' ? -1 : 1;
  var n = saldoAbsoluto_(s.replace(/^[+-]/, ''), campo);
  if (!n) throw errorVal_(campo + ': el ajuste no puede ser 0.');
  return signo * n;
}

function validarOpSaldo_(op, saldos) {
  var n = {
    op: 'saldo',
    Nombre: texto_(op.nombre, 60, 'nombre', true),
    Tipo: tipoSaldo_(op.tipo),
    Ubicacion: op.ubicacion === undefined ? undefined : texto_(op.ubicacion, 40, 'ubicacion'),
    Notas: op.notas === undefined ? undefined : texto_(op.notas, 200, 'notas'),
    Bolsillo: op.bolsillo === undefined ? undefined : texto_(op.bolsillo, 40, 'bolsillo'),
    // Dinero prometido por un tercero que aún no llega: cubre pagos en el plan, pero no es saldo real.
    PorRecibir: op.porRecibir === undefined ? undefined : (op.porRecibir === null || op.porRecibir === '' ? 0 : saldoAbsoluto_(op.porRecibir, 'porRecibir')),
    Reparto: op.reparto === undefined ? undefined : (op.reparto === null || op.reparto === '' ? '' : numero_(op.reparto, 'reparto', 0, 100)),
    Motivo: texto_(op.motivo, 200, 'motivo')
  };
  var tieneSaldo = op.saldo !== undefined && op.saldo !== null && op.saldo !== '';
  var tieneAjuste = op.ajuste !== undefined && op.ajuste !== null && op.ajuste !== '';
  if (tieneSaldo && tieneAjuste) throw errorVal_('usa "saldo" (valor total) o "ajuste" (sumar/restar), no ambos.');
  if (tieneSaldo) n.SaldoNuevo = saldoAbsoluto_(op.saldo, 'saldo');
  if (tieneAjuste) {
    if (saldos.indexOf(clave_(n.Nombre)) < 0) throw errorVal_('el saldo "' + n.Nombre + '" no existe; créalo primero con "saldo".');
    n.Ajuste = ajusteSaldo_(op.ajuste, 'ajuste');
  }
  return n;
}

function asegurarHojasSaldos_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('Saldos')) {
    asegurarHoja_(ss, 'Saldos', HOJAS.Saldos);
    ss.getSheetByName('Saldos').getRange('D:D').setNumberFormat('"$"#,##0');
  }
  if (!ss.getSheetByName('HistorialSaldos')) {
    asegurarHoja_(ss, 'HistorialSaldos', HOJAS.HistorialSaldos);
    ss.getSheetByName('HistorialSaldos').getRange('E:F').setNumberFormat('"$"#,##0');
  }
}

function leerSaldos_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Saldos') ? leer_('Saldos') : [];
}

/**
 * Cambia un saldo y deja rastro. Lanza error si quedaría negativo.
 * @param {Object} estado  caché del lote (estado.saldos)
 */
function moverSaldo_(estado, nombre, cambio, motivo, origen) {
  asegurarHojasSaldos_();
  if (!estado.saldos) estado.saldos = leerSaldos_();
  var s = buscarPorNombre_(estado.saldos, 'Nombre', nombre);
  if (!s) throw errorVal_('el saldo "' + nombre + '" no existe.');
  var antes = Number(s.Saldo) || 0;
  var despues = antes + cambio;
  if (despues < 0) throw errorVal_('"' + s.Nombre + '" quedaría en negativo (tiene $' + antes.toLocaleString('es-CO') + ').');
  s.Saldo = despues;
  s.Actualizado = new Date();
  actualizarFila_('Saldos', s._fila, s);
  registrarHistorialSaldo_(s, antes, despues, motivo, origen);
  return s;
}

function registrarHistorialSaldo_(s, antes, despues, motivo, origen) {
  agregarFila_('HistorialSaldos', {
    Fecha: new Date(), SaldoID: s.ID, Nombre: s.Nombre, Antes: antes, Despues: despues,
    Cambio: despues - antes, Motivo: motivo || '', Origen: origen
  });
}

function ejecutarOpSaldo_(n, origen, estado) {
  asegurarHojasSaldos_();
  if (!estado.saldos) estado.saldos = leerSaldos_();
  var s = buscarPorNombre_(estado.saldos, 'Nombre', n.Nombre);
  var nuevo = !s;
  if (nuevo) s = { ID: nuevoId_('SAL'), Nombre: n.Nombre, Tipo: 'Fondo', Saldo: 0, Ubicacion: '', Notas: '' };
  var porRecibirAntes = Number(s.PorRecibir) || 0;
  ['Tipo', 'Ubicacion', 'Notas', 'Bolsillo', 'Reparto', 'PorRecibir'].forEach(function (k) { if (n[k] !== undefined) s[k] = n[k]; });
  var antes = Number(s.Saldo) || 0;
  var despues = n.SaldoNuevo !== undefined ? n.SaldoNuevo : n.Ajuste !== undefined ? antes + n.Ajuste : antes;
  if (despues < 0) throw errorVal_('"' + s.Nombre + '" quedaría en negativo (tiene $' + antes.toLocaleString('es-CO') + ').');
  s.Saldo = despues;
  s.Actualizado = new Date();
  if (nuevo) { agregarFila_('Saldos', s); estado.saldos = leerSaldos_(); }
  else actualizarFila_('Saldos', s._fila, s);
  if (nuevo || despues !== antes) registrarHistorialSaldo_(s, nuevo ? 0 : antes, despues, n.Motivo || (nuevo ? 'Saldo inicial' : ''), origen);
  if (n.PorRecibir !== undefined && Number(n.PorRecibir) !== porRecibirAntes) {
    registrarHistorialSaldo_(s, despues, despues, 'Pendiente por recibir: $' + Number(n.PorRecibir).toLocaleString('es-CO') + (n.Motivo ? ' · ' + n.Motivo : ''), origen);
  }
  return (nuevo ? 'Saldo creado: ' : 'Saldo actualizado: ') + s.Nombre + ' $' + despues.toLocaleString('es-CO') +
    (!nuevo && despues !== antes ? ' (antes $' + antes.toLocaleString('es-CO') + ')' : '');
}

/** Cambio que un movimiento produce en su saldo vinculado: entra dinero (+) o sale (−). */
function efectoEnSaldo_(tipo, monto) {
  return (tipo === 'Gasto' || tipo === 'PagoDeuda') ? -monto : monto;
}

/** Sobres (saldos) conectados a un bolsillo. */
function sobresDeBolsillo_(saldos, bolsillo) {
  return saldos.filter(function (s) { return s.Bolsillo && clave_(s.Bolsillo) === clave_(bolsillo); });
}

/** Sobre principal de un bolsillo: el de mayor Reparto (el primero si empatan). Recibe los gastos automáticos. */
function sobrePrincipal_(saldos, bolsillo) {
  var lista = sobresDeBolsillo_(saldos, bolsillo);
  if (!lista.length) return null;
  return lista.slice().sort(function (a, b) { return (Number(b.Reparto) || 0) - (Number(a.Reparto) || 0); })[0];
}

/** Saldos con su historial reciente, para la web y el informe. */
function saldosParaWeb_() {
  var hist = {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName('HistorialSaldos')) {
    leer_('HistorialSaldos').forEach(function (h) {
      (hist[h.SaldoID] = hist[h.SaldoID] || []).push({
        fecha: h.Fecha instanceof Date ? Utilities.formatDate(h.Fecha, ZONA, 'yyyy-MM-dd') : '',
        antes: Number(h.Antes) || 0, despues: Number(h.Despues) || 0, cambio: Number(h.Cambio) || 0,
        motivo: String(h.Motivo || ''), origen: String(h.Origen || '')
      });
    });
  }
  return leerSaldos_().map(function (s) {
    return {
      id: s.ID, nombre: String(s.Nombre), tipo: String(s.Tipo || 'Fondo'), saldo: Number(s.Saldo) || 0,
      ubicacion: String(s.Ubicacion || ''), notas: String(s.Notas || ''),
      porRecibir: Number(s.PorRecibir) || 0,
      bolsillo: String(s.Bolsillo || ''), reparto: s.Reparto === '' || s.Reparto === undefined ? '' : Number(s.Reparto),
      actualizado: s.Actualizado instanceof Date ? Utilities.formatDate(s.Actualizado, ZONA, 'yyyy-MM-dd') : '',
      historial: (hist[s.ID] || []).reverse().slice(0, 30)
    };
  });
}
