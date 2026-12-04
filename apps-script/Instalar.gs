/**
 * Instalación: pestañas, valores iniciales, carpeta bandeja, calendario, disparadores y menú.
 */

/** Crea pestañas, valores iniciales, carpeta bandeja, calendario y disparadores. Idempotente. */
function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HOJAS).forEach(function (nombre) { asegurarHoja_(ss, nombre, HOJAS[nombre]); });

  var hojaInicial = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1') || ss.getSheetByName('Hoja1');
  if (hojaInicial && hojaInicial.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(hojaInicial);

  var config = ss.getSheetByName('Config');
  if (config.getLastRow() < 2) config.getRange(2, 1, CONFIG_INICIAL.length, 2).setValues(CONFIG_INICIAL);
  else {
    // Instalaciones anteriores: agrega las claves nuevas sin tocar las existentes.
    var existentes = leer_('Config').map(function (c) { return c.Clave; });
    CONFIG_INICIAL.forEach(function (c) { if (existentes.indexOf(c[0]) < 0) agregarFila_('Config', { Clave: c[0], Valor: c[1] }); });
  }

  var presupuesto = ss.getSheetByName('Presupuesto');
  if (presupuesto.getLastRow() < 2) {
    var desde = Utilities.formatDate(new Date(), ZONA, 'yyyy-MM');
    presupuesto.getRange('A:A').setNumberFormat('@');
    presupuesto.getRange(2, 1, PRESUPUESTO_INICIAL.length, 4)
      .setValues(PRESUPUESTO_INICIAL.map(function (f) { return [desde].concat(f); }));
  }

  var categorias = ss.getSheetByName('Categorias');
  if (categorias.getLastRow() < 2) categorias.getRange(2, 1, CATEGORIAS_INICIALES.length, 3).setValues(CATEGORIAS_INICIALES);

  formatearHojas_(ss);
  asegurarHojasSaldos_();
  guardarConfig_('VersionEsquema', VERSION_ESQUEMA);

  var carpeta = asegurarCarpetaBandeja_(ss);
  var calendario = asegurarCalendario_();
  instalarDisparadores_(ss);
  sincronizarCalendario();

  registrar_('instalar', '', '', 'OK', 'Bandeja: ' + carpeta.getId() + ' · Calendario: ' + calendario.getId());
  return 'Instalación completa. Bandeja: ' + carpeta.getUrl();
}

function asegurarHoja_(ss, nombre, encabezados) {
  var hoja = ss.getSheetByName(nombre);
  if (!hoja) hoja = ss.insertSheet(nombre);
  var actuales = hoja.getLastColumn() > 0 ? hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0] : [];
  while (actuales.length && actuales[actuales.length - 1] === '') actuales.pop();
  // Columnas agregadas en versiones nuevas: si las actuales son el inicio de las esperadas, se completan.
  var esPrefijo = actuales.length < encabezados.length && actuales.every(function (a, i) { return a === encabezados[i]; });
  if (actuales.join('|') !== encabezados.join('|')) {
    if (!esPrefijo && hoja.getLastRow() > 1 && actuales.length && actuales[0] !== '') {
      throw new Error('La pestaña "' + nombre + '" tiene encabezados distintos a los esperados. Revísala antes de reinstalar.');
    }
    hoja.getRange(1, 1, 1, encabezados.length).setValues([encabezados]);
  }
  hoja.setFrozenRows(1);
  hoja.getRange(1, 1, 1, encabezados.length).setFontWeight('bold');
  return hoja;
}

/**
 * Actualiza el esquema de una instalación anterior (pestañas y columnas nuevas) sin tocar datos.
 * Es barato: solo trabaja cuando VersionEsquema en Config es menor que VERSION_ESQUEMA.
 */
function asegurarEsquema_() {
  if (Number(leerConfig_('VersionEsquema')) >= VERSION_ESQUEMA) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HOJAS).forEach(function (nombre) { if (ss.getSheetByName(nombre)) asegurarHoja_(ss, nombre, HOJAS[nombre]); });
  asegurarHojasSaldos_();
  guardarConfig_('VersionEsquema', VERSION_ESQUEMA);
}

function formatearHojas_(ss) {
  var formatoPesos = '"$"#,##0';
  ss.getSheetByName('Movimientos').getRange('B:B').setNumberFormat('yyyy-mm-dd');
  ss.getSheetByName('Movimientos').getRange('E:E').setNumberFormat(formatoPesos);
  ss.getSheetByName('Fijos').getRange('C:C').setNumberFormat(formatoPesos);
  ss.getSheetByName('Fijos').getRange('F:F').setNumberFormat('yyyy-mm-dd');
  ss.getSheetByName('Metas').getRange('C:C').setNumberFormat(formatoPesos);
  ss.getSheetByName('Metas').getRange('D:D').setNumberFormat('yyyy-mm-dd');
  ss.getSheetByName('Deudas').getRange('C:C').setNumberFormat(formatoPesos);
  ss.getSheetByName('Deudas').getRange('E:E').setNumberFormat(formatoPesos);
  ss.getSheetByName('Deudas').getRange('G:G').setNumberFormat('yyyy-mm-dd');
}

function asegurarCarpetaBandeja_(ss) {
  var id = leerConfig_('CarpetaBandejaId');
  if (id) {
    try {
      var existente = DriveApp.getFolderById(id);
      if (!existente.isTrashed()) return existente;
    } catch (e) { /* se recrea abajo */ }
  }
  var archivo = DriveApp.getFileById(ss.getId());
  var padres = archivo.getParents();
  var padre = padres.hasNext() ? padres.next() : DriveApp.getRootFolder();
  var previas = padre.getFoldersByName(NOMBRE_CARPETA_BANDEJA);
  var carpeta = previas.hasNext() ? previas.next() : padre.createFolder(NOMBRE_CARPETA_BANDEJA);
  carpeta.setDescription('Bandeja de entrada de operaciones para la hoja de Finanzas. No compartir.');
  guardarConfig_('CarpetaBandejaId', carpeta.getId());
  return carpeta;
}

function asegurarCalendario_() {
  var id = leerConfig_('CalendarioId');
  if (id) {
    var existente = CalendarApp.getCalendarById(id);
    if (existente) return existente;
  }
  var cal = CalendarApp.createCalendar(NOMBRE_CALENDARIO, {
    summary: 'Recordatorios de pagos fijos (generado por la hoja de Finanzas).',
    timeZone: ZONA,
    color: CalendarApp.Color.RED
  });
  guardarConfig_('CalendarioId', cal.getId());
  return cal;
}

function instalarDisparadores_(ss) {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('procesarBandeja').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('tareaDiaria').timeBased().everyDays(1).atHour(6).inTimezone(ZONA).create();
  ScriptApp.newTrigger('informeMensual').timeBased().onMonthDay(1).atHour(7).inTimezone(ZONA).create();
  ScriptApp.newTrigger('resumenMensual').timeBased().onMonthDay(1).atHour(8).inTimezone(ZONA).create();
  ScriptApp.newTrigger('alEditar').forSpreadsheet(ss).onEdit().create();
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Finanzas')
    .addItem('Procesar bandeja ahora', 'procesarBandeja')
    .addItem('Sincronizar calendario', 'sincronizarCalendario')
    .addItem('Ejecutar tarea diaria', 'tareaDiaria')
    .addItem('Informe: mes anterior', 'generarInformeMesAnterior')
    .addItem('Informe: mes actual', 'generarInformeMesActual')
    .addItem('Informe: año actual', 'generarInformeAnioActual')
    .addItem('Informe: año anterior', 'generarInformeAnioAnterior')
    .addItem('Informe: rango de meses…', 'generarInformeRango')
    .addSeparator()
    .addItem('Instalar / reparar', 'instalar')
    .addToUi();
}

/** Si se edita a mano la pestaña Fijos, el calendario se actualiza solo. */
function alEditar(e) {
  if (!e || !e.range) return;
  var nombre = e.range.getSheet().getName();
  if (nombre === 'Fijos') {
    registrarEdicionManualFijo_(e);
    normalizarDiasPago_();
    sincronizarCalendario();
  }
}
