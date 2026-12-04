/**
 * Acceso a la hoja (leer/escribir filas, configuración, registro) y utilidades de fechas.
 */

function hoja_(nombre) {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!hoja) throw new Error('Falta la pestaña "' + nombre + '". Ejecuta instalar().');
  return hoja;
}

/** Lee una pestaña como lista de objetos {encabezado: valor, _fila: n}. */
function leer_(nombre) {
  var hoja = hoja_(nombre);
  var ultima = hoja.getLastRow();
  if (ultima < 2) return [];
  var cols = HOJAS[nombre].length;
  var valores = hoja.getRange(2, 1, ultima - 1, cols).getValues();
  var enc = HOJAS[nombre];
  var filas = [];
  valores.forEach(function (fila, i) {
    if (fila.every(function (v) { return v === '' || v === null; })) return;
    var obj = { _fila: i + 2 };
    enc.forEach(function (k, j) { obj[k] = fila[j]; });
    filas.push(obj);
  });
  return filas;
}

function agregarFila_(nombre, obj) {
  var fila = HOJAS[nombre].map(function (k) { return obj[k] === undefined ? '' : obj[k]; });
  hoja_(nombre).appendRow(fila);
}

function actualizarFila_(nombre, numFila, obj) {
  var fila = HOJAS[nombre].map(function (k) { return obj[k] === undefined ? '' : obj[k]; });
  hoja_(nombre).getRange(numFila, 1, 1, fila.length).setValues([fila]);
}

function leerConfig_(clave) {
  var filas = leer_('Config');
  for (var i = 0; i < filas.length; i++) if (filas[i].Clave === clave) return filas[i].Valor;
  return '';
}

function guardarConfig_(clave, valor) {
  var filas = leer_('Config');
  for (var i = 0; i < filas.length; i++) {
    if (filas[i].Clave === clave) { hoja_('Config').getRange(filas[i]._fila, 2).setValue(valor); return; }
  }
  agregarFila_('Config', { Clave: clave, Valor: valor });
}

function nuevoId_(prefijo) {
  return prefijo + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
}

function clave_(s) {
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function fmtFecha_(d) {
  return d instanceof Date && !isNaN(d) ? Utilities.formatDate(d, ZONA, 'yyyy-MM-dd') : '';
}

function hoy_() {
  return parsearFecha_(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'));
}

/** Fecha 'YYYY-MM-DD' → Date al mediodía (evita corrimientos por zona horaria). */
function parsearFecha_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim());
  if (!m) return null;
  var a = +m[1], mes = +m[2], d = +m[3];
  var f = new Date(a, mes - 1, d, 12, 0, 0);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
  return f;
}

function ultimoDiaMes_(anio, mes0) {
  return new Date(anio, mes0 + 1, 0).getDate();
}

/** Suma meses conservando el día de pago (ajusta al último día si el mes es más corto). */
function sumarMeses_(fecha, meses, diaPago) {
  var dia = diaPago || fecha.getDate();
  var base = new Date(fecha.getFullYear(), fecha.getMonth() + meses, 1, 12, 0, 0);
  base.setDate(Math.min(dia, ultimoDiaMes_(base.getFullYear(), base.getMonth())));
  return base;
}

function buscarPorNombre_(lista, campo, nombre) {
  var k = clave_(nombre);
  for (var i = 0; i < lista.length; i++) if (clave_(lista[i][campo]) === k) return lista[i];
  return null;
}

function normalizarMes_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ZONA, 'yyyy-MM');
  return String(v).trim().slice(0, 7);
}

function registrar_(origen, archivo, archivoId, resultado, detalle) {
  agregarFila_('Registro', {
    Fecha: new Date(), Origen: origen, Archivo: texto_(archivo, 120, 'archivo'),
    ArchivoId: archivoId, Resultado: resultado, Detalle: String(detalle).slice(0, 1000)
  });
}
