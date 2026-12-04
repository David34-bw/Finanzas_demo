/**
 * Informes en Excel: de un mes, de un rango de meses o de un año completo. Cada archivo trae
 * un dashboard (indicadores y gráficas) y las tablas de detalle. Se guardan en Drive:
 *   Informes / AAAA / MM - Mes /   → informe de un mes
 *   Informes / AAAA /              → informe anual
 *   Informes / AAAA / Rangos /     → rango dentro de un mismo año
 *   Informes / Rangos /            → rango que cruza años
 * Automático: el día 1 de cada mes (mes anterior) y el 1 de enero (año anterior).
 * A pedido: desde la web (botón de informe) o el menú Finanzas.
 */

var MESES_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
var MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
var NOMBRE_CARPETA_INFORMES = 'Informes';
var COLORES_INFORME = ['#4f9a1f', '#7b5ce0', '#f06a35', '#2a78d6', '#e87ba4'];  // validados para daltonismo
var FORMATO_PESOS = '"$"#,##0';
var MAX_MESES_INFORME = 36;

// Distribución del dashboard: columnas de ancho fijo para que las gráficas no se encimen
// al abrir el archivo (en Sheets o en Excel).
var ANCHO_GRAFICA = 560;
var ALTO_GRAFICA = 320;
var FILAS_POR_GRAFICA = 17;  // 17 filas de 21 px > 320 px de alto, con margen

// ── Disparador y menú ──

/** Disparador mensual (día 1): informe del mes anterior; en enero, también el anual del año anterior. */
function informeMensual() {
  if (leerConfig_('InformeMensual') === 'NO') return;
  var mes = mesAnterior_();
  generarInforme_(mes, mes);
  if (hoy_().getMonth() === 0) {
    var anio = hoy_().getFullYear() - 1;
    generarInforme_(anio + '-01', anio + '-12');
  }
}

function generarInformeMesAnterior() { var m = mesAnterior_(); mostrarEnlaceInforme_(generarInforme_(m, m)); }
function generarInformeMesActual() { var m = mesActual_(); mostrarEnlaceInforme_(generarInforme_(m, m)); }
function generarInformeAnioActual() { var a = hoy_().getFullYear(); mostrarEnlaceInforme_(generarInforme_(a + '-01', mesActual_())); }
function generarInformeAnioAnterior() { var a = hoy_().getFullYear() - 1; mostrarEnlaceInforme_(generarInforme_(a + '-01', a + '-12')); }

/** Menú: pide el rango con dos preguntas (AAAA-MM). */
function generarInformeRango() {
  var ui = SpreadsheetApp.getUi();
  var d = ui.prompt('Informe por rango', 'Mes inicial (AAAA-MM), por ejemplo 2026-08:', ui.ButtonSet.OK_CANCEL);
  if (d.getSelectedButton() !== ui.Button.OK) return;
  var h = ui.prompt('Informe por rango', 'Mes final (AAAA-MM), por ejemplo 2026-10:', ui.ButtonSet.OK_CANCEL);
  if (h.getSelectedButton() !== ui.Button.OK) return;
  mostrarEnlaceInforme_(generarInforme_(d.getResponseText().trim(), h.getResponseText().trim()));
}

function mostrarEnlaceInforme_(url) {
  try { SpreadsheetApp.getUi().alert('Informe generado:\n' + url); } catch (e) { /* sin interfaz (disparador) */ }
}

function mesActual_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM'); }

function mesAnterior_() {
  var hoy = hoy_();
  return Utilities.formatDate(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1, 12), ZONA, 'yyyy-MM');
}

// ── Periodo ──

function sumarMesClave_(mes, n) {
  var p = mes.split('-');
  var d = new Date(+p[0], +p[1] - 1 + n, 1, 12);
  return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1);
}

function nombreMesCorto_(mes) { var p = mes.split('-'); return MESES_CORTOS[+p[1] - 1] + ' ' + p[0]; }
function nombreMesLargo_(mes) { var p = mes.split('-'); return MESES_ES[+p[1] - 1] + ' ' + p[0]; }

/** Normaliza y valida un periodo de meses. Devuelve meses, tipo, título, nombre de archivo. */
function periodoInforme_(desde, hasta) {
  hasta = hasta || desde;
  [desde, hasta].forEach(function (m) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m))) throw errorVal_('Mes inválido: "' + m + '". Usa AAAA-MM.');
  });
  if (desde > hasta) { var t = desde; desde = hasta; hasta = t; }
  var meses = [];
  for (var m = desde; m <= hasta; m = sumarMesClave_(m, 1)) {
    meses.push(m);
    if (meses.length > MAX_MESES_INFORME) throw errorVal_('El rango máximo es de ' + MAX_MESES_INFORME + ' meses.');
  }
  var anioD = desde.slice(0, 4), anioH = hasta.slice(0, 4);
  var tipo = meses.length === 1 ? 'mes' : (anioD === anioH && desde.slice(5) === '01' && (hasta.slice(5) === '12' || hasta === mesActual_())) ? 'anual' : 'rango';
  var titulo = tipo === 'mes' ? nombreMesLargo_(desde)
    : tipo === 'anual' ? 'Año ' + anioD + (hasta.slice(5) === '12' ? '' : ' (hasta ' + MESES_ES[+hasta.slice(5) - 1].toLowerCase() + ')')
    : nombreMesCorto_(desde) + ' a ' + nombreMesCorto_(hasta);
  var archivo = tipo === 'mes' ? 'Informe financiero ' + desde
    : tipo === 'anual' ? 'Informe financiero ' + anioD + ' (anual' + (hasta.slice(5) === '12' ? '' : ' hasta ' + hasta) + ')'
    : 'Informe financiero ' + desde + ' a ' + hasta;
  return { desde: desde, hasta: hasta, meses: meses, tipo: tipo, titulo: titulo, archivo: archivo };
}

// ── Generación ──

/**
 * Genera el informe del periodo (meses 'AAAA-MM'), reemplaza el anterior del mismo periodo
 * si existe y devuelve la URL del archivo.
 */
function generarInforme_(desde, hasta) {
  var per = periodoInforme_(desde, hasta);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var r = calcularInforme_(datos_(), per.desde, per.hasta);
    var carpeta = carpetaInforme_(per);
    var nombre = per.archivo;
    var formato = String(leerConfig_('InformeFormato') || 'xlsx').toLowerCase();

    // Reemplaza versiones anteriores del mismo periodo (quedan en la papelera de Drive).
    [nombre, nombre + '.xlsx'].forEach(function (n) {
      var previos = carpeta.getFilesByName(n);
      while (previos.hasNext()) previos.next().setTrashed(true);
    });

    var ss = SpreadsheetApp.create(nombre);
    construirInforme_(ss, r);
    SpreadsheetApp.flush();
    var archivo = DriveApp.getFileById(ss.getId());
    archivo.moveTo(carpeta);
    var url = archivo.getUrl();

    if (formato !== 'sheets') {
      var xlsx = carpeta.createFile(exportarXlsx_(ss.getId(), nombre + '.xlsx'));
      url = xlsx.getUrl();
      if (formato !== 'ambos') archivo.setTrashed(true);  // solo Excel: borra la copia de trabajo
    }
    registrar_('informe', nombre, '', 'OK', url);
    return url;
  } finally {
    lock.releaseLock();
  }
}

/** Convierte la hoja de Google a .xlsx usando el exportador de Google (requiere script.external_request). */
function exportarXlsx_(id, nombre) {
  var resp = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) throw new Error('No se pudo exportar a Excel (código ' + resp.getResponseCode() + ').');
  return resp.getBlob().setName(nombre);
}

/** Carpeta base "Informes" junto a la hoja de finanzas (la crea si no existe). */
function carpetaInformesBase_() {
  var id = leerConfig_('CarpetaInformesId');
  if (id) {
    try { var c = DriveApp.getFolderById(id); if (!c.isTrashed()) return c; } catch (e) { /* se recrea */ }
  }
  var padres = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
  var raiz = padres.hasNext() ? padres.next() : DriveApp.getRootFolder();
  var base = subcarpeta_(raiz, NOMBRE_CARPETA_INFORMES);
  guardarConfig_('CarpetaInformesId', base.getId());
  return base;
}

/** Carpeta según el tipo de periodo (ver encabezado del archivo). */
function carpetaInforme_(per) {
  var base = carpetaInformesBase_();
  var anio = per.desde.slice(0, 4);
  if (per.tipo === 'mes') return subcarpeta_(subcarpeta_(base, anio), per.desde.slice(5) + ' - ' + MESES_ES[+per.desde.slice(5) - 1]);
  if (per.tipo === 'anual') return subcarpeta_(base, anio);
  if (anio === per.hasta.slice(0, 4)) return subcarpeta_(subcarpeta_(base, anio), 'Rangos');
  return subcarpeta_(base, 'Rangos');
}

/** Compatibilidad: carpeta del informe de un mes. */
function carpetaInformeMes_(mes) { return carpetaInforme_(periodoInforme_(mes, mes)); }

function subcarpeta_(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

/** URL del informe ya generado de un mes, o '' si no existe (no crea carpetas). */
function urlInforme_(mes) {
  var id = leerConfig_('CarpetaInformesId');
  if (!id) return '';
  try {
    var p = mes.split('-');
    var anio = DriveApp.getFolderById(id).getFoldersByName(p[0]);
    if (!anio.hasNext()) return '';
    var m = anio.next().getFoldersByName(p[1] + ' - ' + MESES_ES[+p[1] - 1]);
    if (!m.hasNext()) return '';
    var carpeta = m.next();
    var nombres = ['Informe financiero ' + mes + '.xlsx', 'Informe financiero ' + mes];
    for (var i = 0; i < nombres.length; i++) {
      var f = carpeta.getFilesByName(nombres[i]);
      if (f.hasNext()) return f.next().getUrl();
    }
  } catch (e) { /* carpeta borrada */ }
  return '';
}

// ── Cálculos (sin efectos: se prueban con datos ficticios) ──

function calcularInforme_(datos, desde, hasta) {
  var per = periodoInforme_(desde, hasta);
  var enPeriodo = function (meses) { return function (m) { return meses.indexOf(m.fecha.slice(0, 7)) >= 0; }; };
  var movs = datos.movimientos.filter(enPeriodo(per.meses));
  var mesesAnteriores = per.meses.map(function (m) { return sumarMesClave_(m, -per.meses.length); });
  var anterior = datos.movimientos.filter(enPeriodo(mesesAnteriores));

  var suma = function (lista, pred) { return lista.filter(pred).reduce(function (s, m) { return s + m.monto; }, 0); };
  // Gasto real (lo que salió de verdad, desde un sobre o directo). Lo apartado no es gasto.
  var esSalida = function (m) { return m.tipo === 'Gasto' || m.tipo === 'PagoDeuda'; };
  var esApartado = function (m) { return m.tipo === 'Apartado'; };
  var cuenta = function (m) { return !!m.cuenta; };
  var esIngreso = function (m) { return m.tipo === 'Ingreso'; };
  // Ahorro: lo que va a los bolsillos de Ahorro y Metas (aportes, ahorro y dinero apartado en sus sobres).
  var esAhorro = function (m) { return m.cuenta && ['ahorro', 'metas'].indexOf(clave_(m.bolsillo)) >= 0 && m.tipo !== 'Gasto' && m.tipo !== 'PagoDeuda'; };

  var ingresos = suma(movs, esIngreso);
  var salidas = suma(movs, esSalida);
  var ahorro = suma(movs, esAhorro);
  var apartado = suma(movs, esApartado);
  var contado = suma(movs, cuenta);
  var salidasAnterior = suma(anterior, esSalida);

  var porCategoria = {};
  movs.filter(esSalida).forEach(function (m) {
    var k = m.categoria || 'Sin categoría';
    var c = porCategoria[k] = porCategoria[k] || { categoria: k, bolsillo: m.bolsillo, total: 0, cantidad: 0 };
    c.total += m.monto; c.cantidad++;
  });
  var categorias = Object.keys(porCategoria).map(function (k) { return porCategoria[k]; })
    .sort(function (a, b) { return b.total - a.total; });

  // Plan vs. real: cada mes se asigna con SU ingreso y SUS porcentajes vigentes, y se suman.
  var porBolsillo = {}, orden = [];
  per.meses.forEach(function (mes) {
    var delMes = movs.filter(function (m) { return m.fecha.slice(0, 7) === mes; });
    var ingMes = suma(delMes, esIngreso);
    presupuestoVigente_(datos.presupuesto, mes).filter(function (p) { return !p.subdivision; }).forEach(function (p) {
      if (!porBolsillo[p.bolsillo]) { porBolsillo[p.bolsillo] = { bolsillo: p.bolsillo, porcentaje: p.porcentaje, asignado: 0, usado: 0 }; orden.push(p.bolsillo); }
      porBolsillo[p.bolsillo].asignado += Math.round(ingMes * p.porcentaje / 100);
      porBolsillo[p.bolsillo].porcentaje = p.porcentaje;  // queda el porcentaje más reciente
    });
  });
  // Usado = lo que cuenta para los porcentajes: apartado/ahorrado + gastado directo (no lo pagado desde un sobre).
  movs.filter(cuenta).forEach(function (m) {
    if (!porBolsillo[m.bolsillo]) { porBolsillo[m.bolsillo] = { bolsillo: m.bolsillo, porcentaje: 0, asignado: 0, usado: 0 }; orden.push(m.bolsillo); }
    porBolsillo[m.bolsillo].usado += m.monto;
  });
  var bolsillos = orden.map(function (b) { return porBolsillo[b]; });

  // Serie temporal: por día si es un mes; por mes si es un rango.
  var dias = [];
  if (per.tipo === 'mes') {
    var p = per.desde.split('-');
    var diasMes = new Date(+p[0], +p[1], 0).getDate();
    for (var d = 1; d <= diasMes; d++) {
      var f = per.desde + '-' + (d < 10 ? '0' : '') + d;
      var delDia = movs.filter(function (m) { return m.fecha === f; });
      dias.push({ dia: d, fecha: f, salidas: suma(delDia, esSalida), ingresos: suma(delDia, esIngreso) });
    }
  }
  var porMes = per.meses.map(function (mes) {
    var delMes = movs.filter(function (m) { return m.fecha.slice(0, 7) === mes; });
    var ing = suma(delMes, esIngreso), sal = suma(delMes, esSalida);
    return { mes: mes, etiqueta: nombreMesCorto_(mes), ingresos: ing, salidas: sal, balance: ing - suma(delMes, cuenta), ahorro: suma(delMes, esAhorro) };
  });

  var porMedio = {};
  movs.filter(esSalida).forEach(function (m) { var k = m.medioPago || 'Sin especificar'; porMedio[k] = (porMedio[k] || 0) + m.monto; });

  // Días del periodo que ya pasaron (para el promedio diario).
  var hoy = Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd');
  var diasTranscurridos = 0;
  per.meses.forEach(function (mes) {
    var q = mes.split('-'); var total = new Date(+q[0], +q[1], 0).getDate();
    if (mes < hoy.slice(0, 7)) diasTranscurridos += total;
    else if (mes === hoy.slice(0, 7)) diasTranscurridos += +hoy.slice(8, 10);
  });
  var mesesConDatos = porMes.filter(function (x) { return x.ingresos || x.salidas; }).length;
  var salidasOrdenadas = movs.filter(esSalida).sort(function (a, b) { return b.monto - a.monto; });

  var cambiosFijos = [];
  datos.fijos.forEach(function (fj) {
    (fj.historial || []).filter(function (h) { return per.meses.indexOf(h.fecha.slice(0, 7)) >= 0 && h.campo !== 'Creado'; }).forEach(function (h) {
      cambiosFijos.push({ fijo: fj.nombre, fecha: h.fecha, campo: h.etiqueta, antes: h.antes, despues: h.despues, observacion: h.observacion });
    });
  });

  return {
    desde: per.desde, hasta: per.hasta, meses: per.meses, tipo: per.tipo, mes: per.desde,
    titulo: per.titulo, generado: Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm'),
    ingresos: ingresos, salidas: salidas, balance: ingresos - contado, ahorro: ahorro, apartado: apartado,
    tasaAhorro: ingresos ? ahorro / ingresos : 0,
    variacionSalidas: salidasAnterior ? (salidas - salidasAnterior) / salidasAnterior : null,
    promedioDiario: diasTranscurridos ? salidas / diasTranscurridos : 0,
    promedioMensual: mesesConDatos ? salidas / mesesConDatos : 0,
    cantidad: movs.length,
    mayorGasto: salidasOrdenadas[0] || null,
    categorias: categorias, bolsillos: bolsillos, dias: dias, porMes: porMes,
    medios: Object.keys(porMedio).map(function (k) { return { medio: k, total: porMedio[k] }; }).sort(function (a, b) { return b.total - a.total; }),
    movimientos: movs.slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; }),
    cambiosFijos: cambiosFijos,
    saldos: (datos.saldos || []).map(function (s) { return { nombre: s.nombre, tipo: s.tipo, ubicacion: s.ubicacion, saldo: s.saldo }; })
  };
}

// ── Construcción del archivo ──

function construirInforme_(ss, r) {
  var dash = ss.getSheets()[0].setName('Dashboard');
  var esRango = r.tipo !== 'mes';

  // Tablas de detalle (visibles)
  if (esRango) {
    tablaInforme_(ss, 'Por mes', ['Mes', 'Ingresos', 'Gastos', 'Sin destino', 'Ahorro y metas'],
      r.porMes.map(function (m) { return [m.etiqueta, m.ingresos, m.salidas, m.balance, m.ahorro]; }), { 2: FORMATO_PESOS, 3: FORMATO_PESOS, 4: FORMATO_PESOS, 5: FORMATO_PESOS });
  }
  tablaInforme_(ss, 'Por categoría', ['Categoría', 'Bolsillo', 'Total', '% de los gastos', 'Movimientos'],
    r.categorias.map(function (c) { return [c.categoria, c.bolsillo, c.total, r.salidas ? c.total / r.salidas : 0, c.cantidad]; }), { 3: FORMATO_PESOS, 4: '0.0%' });
  tablaInforme_(ss, 'Por bolsillo', ['Bolsillo', '% del ingreso', 'Asignado', 'Usado (apartado + gasto directo)', '% usado'],
    r.bolsillos.map(function (b) { return [b.bolsillo, b.porcentaje / 100, b.asignado, b.usado, b.asignado ? b.usado / b.asignado : '']; }), { 2: '0%', 3: FORMATO_PESOS, 4: FORMATO_PESOS, 5: '0%' });
  if (!esRango) {
    tablaInforme_(ss, 'Por día', ['Día', 'Fecha', 'Gastos', 'Ingresos'],
      r.dias.map(function (d) { return [d.dia, d.fecha, d.salidas, d.ingresos]; }), { 3: FORMATO_PESOS, 4: FORMATO_PESOS });
  }
  tablaInforme_(ss, 'Movimientos', ['Fecha', 'Tipo', 'Descripción', 'Categoría', 'Bolsillo', 'Medio de pago', 'Monto'],
    r.movimientos.map(function (m) { return [m.fecha, m.tipo, m.descripcion, m.categoria, m.bolsillo, m.medioPago, m.tipo === 'Ingreso' ? m.monto : -m.monto]; }), { 7: FORMATO_PESOS });
  tablaInforme_(ss, 'Medios de pago', ['Medio de pago', 'Total'], r.medios.map(function (m) { return [m.medio, m.total]; }), { 2: FORMATO_PESOS });
  if (r.saldos.length) {
    tablaInforme_(ss, 'Saldos', ['Saldo', 'Tipo', 'Dónde está', 'Valor al generar el informe'],
      r.saldos.map(function (s) { return [s.nombre, s.tipo, s.ubicacion, s.saldo]; }), { 4: FORMATO_PESOS });
  }
  if (r.cambiosFijos.length) {
    tablaInforme_(ss, 'Cambios en fijos', ['Gasto fijo', 'Fecha', 'Qué cambió', 'Antes', 'Después', 'Observación'],
      r.cambiosFijos.map(function (c) { return [c.fijo, c.fecha, c.campo, c.antes, c.despues, c.observacion]; }), {});
  }

  // Datos de las gráficas: bloques contiguos con encabezado, para que cada serie tenga su
  // nombre real (no "Series1") y la fila de encabezado no se dibuje como un dato.
  var g = ss.insertSheet('Datos gráficas');
  var nCat = Math.min(10, r.categorias.length);
  var serie = esRango
    ? r.porMes.map(function (m) { return [m.etiqueta, m.salidas, m.ingresos]; })
    : r.dias.map(function (d) { return [String(d.dia), d.salidas, d.ingresos]; });
  var bloques = {
    bolsillo: bloqueGrafica_(g, 1, ['Bolsillo', 'Usado'], r.bolsillos.filter(function (b) { return b.usado > 0; }).map(function (b) { return [b.bolsillo, b.usado]; })),
    plan: bloqueGrafica_(g, 4, ['Bolsillo', 'Asignado según tus %', 'Usado'], r.bolsillos.map(function (b) { return [b.bolsillo, b.asignado, b.usado]; })),
    categorias: bloqueGrafica_(g, 8, ['Categoría', 'Total'], r.categorias.slice(0, nCat).map(function (c) { return [c.categoria, c.total]; })),
    serie: bloqueGrafica_(g, 11, [esRango ? 'Mes' : 'Día', 'Gastos', 'Ingresos'], serie),
    medios: bloqueGrafica_(g, 15, ['Medio de pago', 'Total'], r.medios.map(function (m) { return [m.medio, m.total]; }))
  };
  g.hideSheet();

  // Indicadores
  dash.getRange('A1').setValue('Informe financiero · ' + r.titulo).setFontSize(18).setFontWeight('bold');
  dash.getRange('A2').setValue('Generado el ' + r.generado + ' · ' + r.cantidad + ' movimientos').setFontColor('#55574f');
  var kpis = [
    ['Ingresos', r.ingresos, FORMATO_PESOS],
    ['Gastos', r.salidas, FORMATO_PESOS],
    ['Dinero apartado en sobres', r.apartado, FORMATO_PESOS],
    ['Sin destino (por repartir)', r.balance, FORMATO_PESOS],
    ['Ahorro y metas', r.ahorro, FORMATO_PESOS],
    ['Tasa de ahorro', r.tasaAhorro, '0.0%'],
    ['Gasto promedio por día', Math.round(r.promedioDiario), FORMATO_PESOS]
  ];
  if (esRango) kpis.push(['Gasto promedio por mes', Math.round(r.promedioMensual), FORMATO_PESOS]);
  kpis.push(
    [esRango ? 'Gastos vs. periodo anterior' : 'Gastos vs. mes anterior', r.variacionSalidas === null ? 'sin datos' : r.variacionSalidas, '+0.0%;-0.0%;0%'],
    ['Mayor gasto', r.mayorGasto ? r.mayorGasto.monto : 0, FORMATO_PESOS],
    ['  ↳ en', r.mayorGasto ? textoSeguroInforme_(r.mayorGasto.descripcion) + ' (' + r.mayorGasto.fecha + ')' : '—', '@']
  );
  dash.getRange(4, 1, kpis.length, 2).setValues(kpis.map(function (k) { return [k[0], k[1]]; }));
  kpis.forEach(function (k, i) { if (typeof k[1] === 'number') dash.getRange(4 + i, 2).setNumberFormat(k[2]); });
  dash.getRange(4, 1, kpis.length, 1).setFontColor('#55574f');
  dash.getRange(4, 2, kpis.length, 1).setFontWeight('bold').setHorizontalAlignment('right');
  dash.getRange(4, 1, kpis.length, 2).setBorder(null, null, true, null, null, true, '#e4e5e0', SpreadsheetApp.BorderStyle.SOLID);
  if (!r.cantidad) dash.getRange(4 + kpis.length + 1, 1).setValue('No hubo movimientos registrados en este periodo.');

  // Cuadrícula fija: A+B+C = 400 px (indicadores), D..L de 100 px. Columna derecha desde F (600 px).
  dash.setColumnWidth(1, 210);
  dash.setColumnWidth(2, 160);
  dash.setColumnWidth(3, 30);
  for (var c = 4; c <= 12; c++) dash.setColumnWidth(c, 100);
  dash.setHiddenGridlines(true);

  var fila1 = 1, fila2 = 1 + FILAS_POR_GRAFICA + 1, fila3 = fila2 + FILAS_POR_GRAFICA + 1, fila4 = fila3 + FILAS_POR_GRAFICA + 1;
  var COL_DER = 6;  // x ≈ 600 px: no se cruza con una gráfica de 560 px que empieza en A
  var grafica = function (tipo, rango, titulo, fila, col, opciones, ancho) {
    var b = dash.newChart().setChartType(tipo).addRange(rango).setNumHeaders(1)
      .setPosition(fila, col, 0, 0)
      .setOption('title', titulo).setOption('width', ancho || ANCHO_GRAFICA).setOption('height', ALTO_GRAFICA);
    Object.keys(opciones || {}).forEach(function (k) { b = b.setOption(k, opciones[k]); });
    dash.insertChart(b.build());
  };

  if (bloques.bolsillo) {
    grafica(Charts.ChartType.PIE, bloques.bolsillo, 'Uso de cada bolsillo', fila1, 4,
      { pieHole: 0.5, colors: COLORES_INFORME, legend: { position: 'right' } }, 520);
  }
  if (bloques.plan && r.ingresos) {
    grafica(Charts.ChartType.COLUMN, bloques.plan, 'Plan vs. real por bolsillo', fila2, 1,
      { colors: ['#c9cbc3', '#4f9a1f'], legend: { position: 'top' } });
  }
  if (bloques.categorias) {
    grafica(Charts.ChartType.BAR, bloques.categorias, 'En qué se fue el dinero (top ' + nCat + ' categorías)', fila2, COL_DER,
      { colors: ['#2a78d6'], legend: { position: 'none' } });
  }
  if (bloques.serie && (r.salidas || r.ingresos)) {
    grafica(Charts.ChartType.COLUMN, bloques.serie, esRango ? 'Cuándo: gastos e ingresos por mes' : 'Cuándo: gastos e ingresos por día', fila3, 1,
      { colors: ['#7b5ce0', '#4f9a1f'], legend: { position: 'top' } }, 1160);
  }
  if (bloques.medios && r.medios.length > 1) {
    grafica(Charts.ChartType.PIE, bloques.medios, 'Medios de pago', fila4, 1,
      { pieHole: 0.5, colors: COLORES_INFORME, legend: { position: 'right' } });
  }
  ss.setActiveSheet(dash);
}

/** Escribe un bloque (encabezado + filas) en la hoja de datos de gráficas desde la columna indicada. */
function bloqueGrafica_(hoja, col, encabezados, filas) {
  if (!filas.length) return null;
  var datos = [encabezados].concat(filas.map(function (f) { return f.map(textoSeguroInforme_); }));
  var rango = hoja.getRange(1, col, datos.length, encabezados.length);
  rango.setValues(datos);
  return rango;
}

/** Crea una pestaña con encabezado en negrita, filas y formatos por columna (índice 1-based → formato). */
function tablaInforme_(ss, nombre, encabezados, filas, formatos) {
  var h = ss.insertSheet(nombre);
  h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#eef7e0');
  if (filas.length) {
    h.getRange(2, 1, filas.length, encabezados.length).setValues(filas.map(function (f) { return f.map(textoSeguroInforme_); }));
    Object.keys(formatos).forEach(function (col) { h.getRange(2, +col, filas.length, 1).setNumberFormat(formatos[col]); });
  }
  h.setFrozenRows(1);
  h.autoResizeColumns(1, encabezados.length);
  return h;
}

/** Textos que empiezan por = + - @ se escriben como texto, nunca como fórmula. */
function textoSeguroInforme_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

/** Para la web: genera el informe del periodo indicado y devuelve su URL. */
function api_generarInforme(desde, hasta) {
  verificarDuenio_();
  try {
    return { ok: true, url: generarInforme_(String(desde), String(hasta || desde)) };
  } catch (e) {
    return { ok: false, error: e.validacion ? e.message : 'No se pudo generar el informe: ' + e.message };
  }
}
