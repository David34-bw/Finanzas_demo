/**
 * Web app: página, API para el dashboard y verificación del dueño.
 */

function doGet() {
  verificarDuenio_();
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Mis finanzas')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Inserta otro archivo HTML del proyecto (Estilos, App) dentro de Index. */
function incluir(nombre) {
  return HtmlService.createHtmlOutputFromFile(nombre).getContent();
}

/** Defensa extra además de "access: MYSELF": solo el dueño del script puede usar la web. */
function verificarDuenio_() {
  var activo = Session.getActiveUser().getEmail();
  var duenio = Session.getEffectiveUser().getEmail();
  if (!activo || activo !== duenio) throw new Error('Acceso no autorizado.');
}

/** Datos para el dashboard (todo como texto/números, sin objetos Date). */
function api_datos() {
  verificarDuenio_();
  return datos_();
}

function datos_() {
  asegurarEsquema_();
  var historialFijos = historialPorFijo_();
  var categorias = leer_('Categorias');
  var mapaCat = {};
  categorias.forEach(function (c) { mapaCat[clave_(c.Categoria)] = c; });
  var bolsilloDeudas = leerConfig_('BolsilloDeudas') || 'Gastos fijos';

  var saldosHoja = leerSaldos_();
  var bolsilloDeSaldo = {};
  saldosHoja.forEach(function (s) { bolsilloDeSaldo[clave_(s.Nombre)] = String(s.Bolsillo || ''); });
  var movimientos = leer_('Movimientos').filter(function (m) { return m.Estado !== 'Anulado' && m.Fecha instanceof Date; });
  var salidaMov = movimientos.map(function (m) {
    var cat = mapaCat[clave_(m.Categoria)];
    var bolsillo = m.Tipo === 'Ingreso' ? '' :
      m.Tipo === 'Apartado' ? (bolsilloDeSaldo[clave_(m.Saldo)] || 'Sin clasificar') :
      m.Tipo === 'PagoDeuda' ? bolsilloDeudas :
      BOLSILLO_POR_TIPO[m.Tipo] || (cat && cat.Bolsillo) || 'Sin clasificar';
    // Cuenta para los porcentajes del mes: lo apartado/ahorrado y lo gastado directo (sin sobre).
    var cuenta = m.Tipo === 'Apartado' || m.Tipo === 'Ahorro' || m.Tipo === 'AporteMeta' ||
      ((m.Tipo === 'Gasto' || m.Tipo === 'PagoDeuda') && !m.Saldo);
    return {
      id: m.ID, fecha: fmtFecha_(m.Fecha), tipo: m.Tipo, descripcion: String(m.Descripcion), monto: Number(m.Monto) || 0,
      categoria: String(m.Categoria || ''), bolsillo: bolsillo,
      subdivision: cat && cat.Bolsillo === bolsillo ? String(cat.Subdivision || '') : '',
      medioPago: String(m.MedioPago || ''), referencia: String(m.Referencia || ''), origen: String(m.Origen || ''),
      saldo: String(m.Saldo || ''), cuenta: cuenta
    };
  });

  var pagosPorDeuda = {};
  movimientos.filter(function (m) { return m.Tipo === 'PagoDeuda'; }).forEach(function (m) {
    var k = clave_(m.Referencia);
    (pagosPorDeuda[k] = pagosPorDeuda[k] || []).push(m);
  });
  var aportesPorMeta = {};
  movimientos.filter(function (m) { return m.Tipo === 'AporteMeta'; }).forEach(function (m) {
    var k = clave_(m.Referencia);
    aportesPorMeta[k] = (aportesPorMeta[k] || 0) + Number(m.Monto);
  });

  var config = {};
  leer_('Config').forEach(function (c) {
    if (['CarpetaBandejaId', 'CalendarioId', 'CarpetaInformesId'].indexOf(c.Clave) < 0) config[c.Clave] = c.Valor;
  });

  return {
    generado: Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd'T'HH:mm"),
    hoy: fmtFecha_(hoy_()),
    config: config,
    movimientos: salidaMov,
    saldos: saldosParaWeb_(),
    obligaciones: obligacionesProximas_(leer_('Fijos'), leer_('Deudas'), saldosHoja, categorias, pagosPorDeuda),
    presupuesto: leer_('Presupuesto').map(function (p) {
      return { vigenteDesde: normalizarMes_(p.VigenteDesde), bolsillo: String(p.Bolsillo), subdivision: String(p.Subdivision || ''), porcentaje: Number(p.Porcentaje) || 0 };
    }),
    categorias: categorias.map(function (c) { return { categoria: String(c.Categoria), bolsillo: String(c.Bolsillo || ''), subdivision: String(c.Subdivision || '') }; }),
    fijos: leer_('Fijos').map(function (f) {
      var historial = historialFijos[f.ID] || [];
      return {
        historial: historial.slice(0, 30),
        id: f.ID, nombre: String(f.Nombre), monto: Number(f.Monto) || 0, cadaMeses: Number(f.CadaMeses) || 1,
        proximoPago: fmtFecha_(f.ProximoPago), categoria: String(f.Categoria || ''), medioPago: String(f.MedioPago || ''),
        autoRegistrar: f.AutoRegistrar === 'SI', activo: f.Activo === 'SI', notas: String(f.Notas || ''),
        montoProximo: Number(f.MontoProximo) || 0, pagarDesde: String(f.PagarDesde || '')
      };
    }),
    metas: leer_('Metas').map(function (m) {
      return {
        id: m.ID, nombre: String(m.Nombre), objetivo: Number(m.Objetivo) || 0, fechaLimite: fmtFecha_(m.FechaLimite),
        prioridad: Number(m.Prioridad) || 5, activa: m.Activa === 'SI', notas: String(m.Notas || ''),
        aportado: aportesPorMeta[clave_(m.Nombre)] || 0
      };
    }),
    deudas: leer_('Deudas').map(function (d) {
      var e = estadoDeuda_(d, pagosPorDeuda[clave_(d.Nombre)] || []);
      return {
        id: d.ID, nombre: String(d.Nombre), saldoInicial: Number(d.SaldoInicial) || 0, tasaEA: Number(d.TasaEA) || 0,
        cuota: Number(d.Cuota) || 0, diaPago: Number(d.DiaPago) || '', fechaInicio: fmtFecha_(d.FechaInicio),
        activa: d.Activa === 'SI', estado: e, reserva: String(d.Reserva || '')
      };
    }),
    registro: leer_('Registro').slice(-15).reverse().map(function (r) {
      return { fecha: Utilities.formatDate(r.Fecha instanceof Date ? r.Fecha : new Date(), ZONA, 'yyyy-MM-dd HH:mm'), resultado: String(r.Resultado), detalle: String(r.Detalle).slice(0, 300) };
    })
  };
}

/** Recibe una operación desde la web, la aplica y devuelve los datos actualizados. */
function api_operar(op) {
  verificarDuenio_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var mensajes;
  try {
    mensajes = aplicarOperaciones_([op], 'web');
    if (op && (clave_(op.op) === 'fijo' || clave_(op.op) === 'deuda')) sincronizarCalendario();
  } catch (e) {
    return { ok: false, error: e.validacion ? e.message : 'Error interno: ' + e.message };
  } finally {
    lock.releaseLock();
  }
  return { ok: true, mensajes: mensajes, datos: datos_() };
}
