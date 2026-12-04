/**
 * Gastos fijos: avance de fechas, autoregistro y sincronización con el calendario.
 */

/** Rellena DiaPago desde ProximoPago cuando se editan los fijos a mano. */
function normalizarDiasPago_() {
  leer_('Fijos').forEach(function (f) {
    if (f.ProximoPago instanceof Date && !f.DiaPago) {
      hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('DiaPago') + 1).setValue(f.ProximoPago.getDate());
    }
  });
}

/**
 * Para cada fijo activo cuya fecha ya llegó: registra el gasto (si AutoRegistrar = SI)
 * y avanza ProximoPago según CadaMeses.
 */
function avanzarFijos_() {
  var hoy = hoy_();
  var yaRegistrados = {};
  leer_('Movimientos').forEach(function (m) {
    if (m.Origen === 'auto-fijo' && m.Estado !== 'Anulado' && m.Fecha instanceof Date) yaRegistrados[m.Referencia + '|' + fmtFecha_(m.Fecha)] = true;
  });
  var estado = {};
  var categorias = leer_('Categorias');
  leer_('Fijos').forEach(function (f) {
    if (f.Activo !== 'SI' || !(f.ProximoPago instanceof Date)) return;
    var cada = Number(f.CadaMeses) || 1;
    var dia = Number(f.DiaPago) || f.ProximoPago.getDate();
    var proximo = f.ProximoPago;
    var cambio = false, usoPuntual = false;
    var vueltas = 0;
    while (proximo <= hoy && vueltas++ < 36) {
      var claveMov = f.ID + '|' + fmtFecha_(proximo);
      // MontoProximo aplica solo al primer cobro; después vuelve el monto normal.
      var monto = !usoPuntual && Number(f.MontoProximo) > 0 ? Number(f.MontoProximo) : Number(f.Monto);
      if (Number(f.MontoProximo) > 0) usoPuntual = true;
      if (f.AutoRegistrar === 'SI' && monto > 0 && !yaRegistrados[claveMov]) {
        yaRegistrados[claveMov] = true;
        var id = nuevoId_('MOV');
        var saldo = '';
        // Sale de su "Pagar desde"; si no tiene, del sobre principal de su bolsillo (si alcanza).
        var sobre = f.PagarDesde;
        if (!sobre) {
          if (!estado.saldos) estado.saldos = leerSaldos_();
          var cat = buscarPorNombre_(categorias, 'Categoria', f.Categoria || 'Suscripciones');
          var principal = cat && cat.Bolsillo ? sobrePrincipal_(estado.saldos, cat.Bolsillo) : null;
          if (principal && Number(principal.Saldo) >= monto) sobre = principal.Nombre;
        }
        if (sobre) {
          try {
            moverSaldo_(estado, sobre, -monto, 'Pago fijo: ' + f.Nombre + ' (' + id + ')', 'auto-fijo');
            saldo = sobre;
          } catch (e) {
            registrar_('auto-fijo', f.Nombre, '', 'AVISO', 'No se descontó de "' + sobre + '": ' + e.message);
          }
        }
        agregarFila_('Movimientos', {
          ID: id, Fecha: proximo, Tipo: 'Gasto', Descripcion: 'Pago fijo: ' + f.Nombre,
          Monto: monto, Categoria: f.Categoria || 'Suscripciones', MedioPago: f.MedioPago,
          Referencia: f.ID, Origen: 'auto-fijo', RegistradoEn: new Date(), Estado: 'Activo', Saldo: saldo
        });
      }
      proximo = sumarMeses_(proximo, cada, dia);
      cambio = true;
    }
    if (cambio) {
      hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('ProximoPago') + 1).setValue(proximo);
      if (usoPuntual) {
        hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('MontoProximo') + 1).setValue('');
        registrarCambiosFijo_(f, [{ campo: 'MontoProximo', antes: String(f.MontoProximo), despues: '' }], 'Se usó en el cobro; vuelve el monto normal', 'auto-fijo');
      }
    }
  });
}

/**
 * Deja el calendario dedicado igual a la pestaña Fijos: crea los eventos que faltan,
 * borra los que sobran y rehace los que cambiaron (nombre, monto u hora).
 * Solo toca eventos creados por este script (marcados con la etiqueta finanzas_clave).
 */
function sincronizarCalendario() {
  var id = leerConfig_('CalendarioId');
  if (!id) return;
  var cal = CalendarApp.getCalendarById(id);
  if (!cal) return;
  var hora = Number(leerConfig_('HoraRecordatorio')) || 9;
  var dias = Number(leerConfig_('DiasHorizonteCalendario')) || 75;
  var hoy = hoy_();
  var limite = new Date(hoy.getTime() + dias * 86400000);

  var deseados = {};
  leer_('Fijos').forEach(function (f) {
    if (f.Activo !== 'SI' || !(f.ProximoPago instanceof Date)) return;
    var cada = Number(f.CadaMeses) || 1;
    var dia = Number(f.DiaPago) || f.ProximoPago.getDate();
    var fecha = f.ProximoPago;
    var n = 0;
    while (fecha <= limite && n++ < 24) {
      if (fecha >= hoy) {
        var k = f.ID + '|' + fmtFecha_(fecha);
        var monto = n === 1 && Number(f.MontoProximo) > 0 ? Number(f.MontoProximo) : Number(f.Monto);
        var montoTxt = monto > 0 ? ' – $' + monto.toLocaleString('es-CO') : ' – monto por definir';
        deseados[k] = { fecha: fecha, titulo: 'Pagar ' + f.Nombre + montoTxt, huella: [f.Nombre, monto, hora, AVISOS_MINUTOS.join(',')].join('|') };
      }
      fecha = sumarMeses_(fecha, cada, dia);
    }
  });

  // Deudas activas con día de pago: un recordatorio para el próximo pago mientras quede saldo.
  var pagos = {};
  leer_('Movimientos').forEach(function (m) {
    if (m.Tipo === 'PagoDeuda' && m.Estado !== 'Anulado' && m.Fecha instanceof Date) (pagos[clave_(m.Referencia)] = pagos[clave_(m.Referencia)] || []).push(m);
  });
  leer_('Deudas').forEach(function (d) {
    var diaD = Number(d.DiaPago);
    if (d.Activa !== 'SI' || !diaD) return;
    var e = estadoDeuda_(d, pagos[clave_(d.Nombre)] || []);
    if (e.saldo <= 0) return;
    var fechaD = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12);
    fechaD.setDate(Math.min(diaD, ultimoDiaMes_(fechaD.getFullYear(), fechaD.getMonth())));
    if (fechaD < hoy) fechaD = sumarMeses_(fechaD, 1, diaD);
    if (fechaD > limite) return;
    var cuota = Math.min(Number(d.Cuota) || e.saldo, e.saldo);
    var kD = d.ID + '|' + fmtFecha_(fechaD);
    deseados[kD] = { fecha: fechaD, titulo: 'Pagar ' + d.Nombre + ' – $' + cuota.toLocaleString('es-CO'), huella: [d.Nombre, cuota, hora, AVISOS_MINUTOS.join(',')].join('|') };
  });

  var desde = new Date(hoy.getTime() - 86400000);
  cal.getEvents(desde, new Date(limite.getTime() + 2 * 86400000)).forEach(function (ev) {
    var k = ev.getTag('finanzas_clave');
    if (!k) return;
    var d = deseados[k];
    if (d && ev.getTag('finanzas_huella') === d.huella) { delete deseados[k]; return; }
    ev.deleteEvent();
  });

  Object.keys(deseados).forEach(function (k) {
    var d = deseados[k];
    var inicio = new Date(d.fecha.getFullYear(), d.fecha.getMonth(), d.fecha.getDate(), hora, 0, 0);
    var fin = new Date(inicio.getTime() + 30 * 60000);
    var ev = cal.createEvent(d.titulo, inicio, fin, {
      description: 'Recordatorio automático de la hoja de Finanzas. Para cambiarlo, edita la pestaña Fijos.'
    });
    ev.removeAllReminders();
    AVISOS_MINUTOS.forEach(function (min) { ev.addPopupReminder(min); });
    ev.setTag('finanzas_clave', k);
    ev.setTag('finanzas_huella', d.huella);
  });
}

function tareaDiaria() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    asegurarEsquema_();
    avanzarFijos_();
    sincronizarCalendario();
  } finally {
    lock.releaseLock();
  }
}
