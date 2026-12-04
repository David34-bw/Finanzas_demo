/**
 * Historial de cambios de gastos fijos: cada cambio de precio, frecuencia, fecha, etc.
 * queda como una fila en la pestaña HistorialFijos, con una observación opcional
 * ("subió por IVA", "cambié a plan familiar"…). Los avances automáticos de fecha no se registran.
 */

// Campos de Fijos que se vigilan, con su nombre legible.
var CAMPOS_HISTORIAL_FIJO = {
  Monto: 'Precio', CadaMeses: 'Frecuencia (meses)', ProximoPago: 'Próximo pago', Categoria: 'Categoría',
  MedioPago: 'Medio de pago', AutoRegistrar: 'Registrar solo', Activo: 'Activo',
  MontoProximo: 'Monto solo del próximo cobro', PagarDesde: 'Se paga desde'
};

function valorComparable_(v) {
  if (v instanceof Date) return fmtFecha_(v);
  if (v === null || v === undefined) return '';
  return String(v);
}

/** Compara la versión anterior y la nueva de un fijo y devuelve [{campo, antes, despues}]. */
function diferenciasFijo_(antes, despues) {
  var cambios = [];
  Object.keys(CAMPOS_HISTORIAL_FIJO).forEach(function (k) {
    var a = valorComparable_(antes[k]), d = valorComparable_(despues[k]);
    if (a !== d) cambios.push({ campo: k, antes: a, despues: d });
  });
  return cambios;
}

/**
 * Escribe los cambios en HistorialFijos. Si no hubo cambios pero sí observación,
 * se guarda como nota. Crea la pestaña si aún no existe (instalaciones anteriores).
 */
function registrarCambiosFijo_(fijo, cambios, observacion, origen) {
  if (!cambios.length && !observacion) return 0;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('HistorialFijos')) {
    asegurarHoja_(ss, 'HistorialFijos', HOJAS.HistorialFijos);
    ss.getSheetByName('HistorialFijos').getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
  }
  var filas = cambios.length ? cambios : [{ campo: 'Nota', antes: '', despues: '' }];
  var ahora = new Date();
  filas.forEach(function (c) {
    agregarFila_('HistorialFijos', {
      Fecha: ahora, FijoID: fijo.ID, Nombre: fijo.Nombre, Campo: c.campo,
      Antes: c.antes, Despues: c.despues, Observacion: observacion || '', Origen: origen
    });
  });
  return filas.length;
}

/** Historial agrupado por ID de fijo, del más reciente al más antiguo (para la web). */
function historialPorFijo_() {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('HistorialFijos');
  if (!hoja) return {};
  var por = {};
  leer_('HistorialFijos').forEach(function (h) {
    (por[h.FijoID] = por[h.FijoID] || []).push({
      fecha: h.Fecha instanceof Date ? Utilities.formatDate(h.Fecha, ZONA, 'yyyy-MM-dd') : '',
      campo: String(h.Campo), etiqueta: CAMPOS_HISTORIAL_FIJO[h.Campo] || String(h.Campo),
      antes: valorComparable_(h.Antes), despues: valorComparable_(h.Despues),
      observacion: String(h.Observacion || ''), origen: String(h.Origen || '')
    });
  });
  Object.keys(por).forEach(function (k) { por[k].reverse(); });
  return por;
}

/** Edición manual de una celda en la pestaña Fijos: registra el cambio si es un campo vigilado. */
function registrarEdicionManualFijo_(e) {
  if (e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1 || e.range.getRow() < 2) return;
  var campo = HOJAS.Fijos[e.range.getColumn() - 1];
  if (!CAMPOS_HISTORIAL_FIJO[campo]) return;
  var fila = e.range.getSheet().getRange(e.range.getRow(), 1, 1, HOJAS.Fijos.length).getValues()[0];
  var fijo = { ID: fila[0], Nombre: fila[1] };
  if (!fijo.ID) return;
  var antes = e.oldValue === undefined ? '' : e.oldValue;
  var despues = valorComparable_(e.range.getValue());
  if (String(antes) === despues) return;
  registrarCambiosFijo_(fijo, [{ campo: campo, antes: antes, despues: despues }], '', 'hoja');
}
