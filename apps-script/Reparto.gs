/**
 * Dinero apartado y reparto del ingreso en sobres.
 *
 * Cada bolsillo (Ahorro, Gastos fijos, Gustos, Metas) tiene sobres: saldos con Bolsillo = ese
 * bolsillo. "Repartir" toma lo que entró en el mes y aún no tiene destino, calcula cuánto le
 * toca a cada bolsillo según sus porcentajes y lo aparta en sus sobres:
 *  - Gastos fijos: primero cubre los pagos de los próximos 35 días que aún no tienen dinero;
 *    lo que sobra se deja en el sobre principal para el mes siguiente.
 *  - Los demás: se divide entre sus sobres según la columna Reparto (% del bolsillo).
 * Regla para no contar dos veces: cuenta para el bolsillo lo que se aparta del ingreso y lo que
 * se gasta directo; lo que se paga DESDE un sobre no vuelve a contar.
 */

var DIAS_OBLIGACIONES = 35;

/** Para un gasto sin sobre indicado: el sobre de su bolsillo (o la reserva de la deuda), si alcanza. */
function sobreAutomatico_(estado, n) {
  if (!estado.saldos) estado.saldos = leerSaldos_();
  var sobre = null;
  if (n.Tipo === 'PagoDeuda') {
    var d = buscarPorNombre_(estado.deudas, 'Nombre', n.Referencia);
    if (d && d.Reserva) sobre = buscarPorNombre_(estado.saldos, 'Nombre', d.Reserva);
  } else {
    var cat = buscarPorNombre_(estado.categorias, 'Categoria', n.Categoria);
    if (cat && cat.Bolsillo) sobre = sobrePrincipal_(estado.saldos, cat.Bolsillo);
  }
  if (!sobre) return {};
  if (Number(sobre.Saldo) >= n.Monto) return { saldo: sobre.Nombre };
  return { aviso: '"' + sobre.Nombre + '" no alcanzaba ($' + (Number(sobre.Saldo) || 0).toLocaleString('es-CO') + '): quedó como gasto directo' };
}

/** Pagos de los próximos días (fijos y deudas) con el sobre del que saldrían. */
function obligacionesProximas_(fijos, deudas, saldos, categorias, pagosDeuda, dias) {
  var hoy = hoy_();
  var limite = new Date(hoy.getTime() + (dias || DIAS_OBLIGACIONES) * 86400000);
  var lista = [];
  fijos.forEach(function (f) {
    if (f.Activo !== 'SI' || !(f.ProximoPago instanceof Date) || f.ProximoPago > limite) return;
    var monto = Number(f.MontoProximo) > 0 ? Number(f.MontoProximo) : Number(f.Monto);
    if (!(monto > 0)) return;
    var sobre = f.PagarDesde || '';
    if (!sobre) {
      var cat = buscarPorNombre_(categorias, 'Categoria', f.Categoria);
      var p = cat && cat.Bolsillo ? sobrePrincipal_(saldos, cat.Bolsillo) : null;
      sobre = p ? p.Nombre : '';
    }
    lista.push({ nombre: String(f.Nombre), fecha: fmtFecha_(f.ProximoPago), monto: monto, sobre: String(sobre) });
  });
  deudas.forEach(function (d) {
    var dia = Number(d.DiaPago);
    if (d.Activa !== 'SI' || !dia) return;
    var e = estadoDeuda_(d, pagosDeuda[clave_(d.Nombre)] || []);
    if (e.saldo <= 0) return;
    var fecha = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12);
    fecha.setDate(Math.min(dia, ultimoDiaMes_(fecha.getFullYear(), fecha.getMonth())));
    if (fecha < hoy) fecha = sumarMeses_(fecha, 1, dia);
    if (fecha > limite) return;
    lista.push({ nombre: String(d.Nombre), fecha: fmtFecha_(fecha), monto: Math.min(Number(d.Cuota) || e.saldo, e.saldo), sobre: String(d.Reserva || '') });
  });
  // ¿Cuánto falta en cada sobre para cubrir sus pagos? (en orden de fecha)
  // Lo pendiente por recibir cuenta como cobertura (no se aparta dinero propio para eso), pero se informa aparte.
  var disponible = {}, pendiente = {};
  saldos.forEach(function (s) { disponible[clave_(s.Nombre)] = Number(s.Saldo) || 0; pendiente[clave_(s.Nombre)] = Number(s.PorRecibir) || 0; });
  lista.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }).forEach(function (o) {
    var k = clave_(o.sobre);
    var hay = o.sobre && k in disponible ? disponible[k] : 0;
    var porRecibir = o.sobre && k in pendiente ? pendiente[k] : 0;
    var conDinero = Math.min(hay, o.monto);
    var conPendiente = Math.min(porRecibir, o.monto - conDinero);
    o.cubierto = conDinero + conPendiente;
    o.porRecibir = conPendiente;
    o.falta = o.monto - o.cubierto;
    if (o.sobre && k in disponible) { disponible[k] = hay - conDinero; pendiente[k] = porRecibir - conPendiente; }
  });
  return lista;
}

/** Lo que cuenta para los porcentajes del mes en cada bolsillo (ver regla en el encabezado). */
function usadoPorBolsillo_(movimientosWeb) {
  var u = {};
  movimientosWeb.forEach(function (m) { if (m.cuenta) u[m.bolsillo] = (u[m.bolsillo] || 0) + m.monto; });
  return u;
}

/**
 * Plan de reparto del mes: cuánto apartar en cada sobre. No escribe nada.
 * @param {string} mes 'AAAA-MM' (por defecto, el actual)
 */
function planReparto_(mes) {
  mes = mes || Utilities.formatDate(new Date(), ZONA, 'yyyy-MM');
  var d = datos_();
  var delMes = d.movimientos.filter(function (m) { return m.fecha.slice(0, 7) === mes; });
  var ingresos = delMes.filter(function (m) { return m.tipo === 'Ingreso'; }).reduce(function (t, m) { return t + m.monto; }, 0);
  var usado = usadoPorBolsillo_(delMes);
  var yaContado = Object.keys(usado).filter(function (b) { return b; }).reduce(function (t, b) { return t + usado[b]; }, 0);
  var porRepartir = Math.max(0, ingresos - yaContado);

  var saldos = leerSaldos_();
  var plan = presupuestoVigente_(d.presupuesto, mes).filter(function (p) { return !p.subdivision; });
  var obligaciones = d.obligaciones;
  var lineas = plan.map(function (p) {
    var asignado = Math.round(ingresos * p.porcentaje / 100);
    var pendiente = Math.max(0, asignado - (usado[p.bolsillo] || 0));
    return { bolsillo: p.bolsillo, porcentaje: p.porcentaje, asignado: asignado, usado: usado[p.bolsillo] || 0, pendiente: pendiente, sobres: [], avisos: [] };
  });
  // Si lo pendiente supera lo que hay por repartir (gastos directos en otros bolsillos), se reduce en proporción.
  var totalPendiente = lineas.reduce(function (t, l) { return t + l.pendiente; }, 0);
  var factor = totalPendiente > porRepartir && totalPendiente ? porRepartir / totalPendiente : 1;
  lineas.forEach(function (l) { l.aApartar = Math.floor(l.pendiente * factor); });

  var avisos = [];
  lineas.forEach(function (l) {
    var sobres = sobresDeBolsillo_(saldos, l.bolsillo);
    if (!sobres.length) {
      if (l.aApartar) l.avisos.push('No tiene sobres: crea uno en Saldos con bolsillo "' + l.bolsillo + '".');
      return;
    }
    var restante = l.aApartar;
    // 1) Pagos próximos sin cubrir que salen de sobres de este bolsillo.
    var nombres = sobres.map(function (s) { return clave_(s.Nombre); });
    var faltantes = {};
    obligaciones.filter(function (o) { return o.falta > 0 && nombres.indexOf(clave_(o.sobre)) >= 0; }).forEach(function (o) {
      faltantes[o.sobre] = (faltantes[o.sobre] || []).concat([o]);
    });
    var faltaTotal = 0;
    Object.keys(faltantes).forEach(function (sobre) {
      var falta = faltantes[sobre].reduce(function (t, o) { return t + o.falta; }, 0);
      faltaTotal += falta;
      var monto = Math.min(falta, restante);
      if (monto > 0) {
        l.sobres.push({ saldo: sobre, monto: monto, motivo: 'Cubre: ' + faltantes[sobre].map(function (o) { return o.nombre + ' (' + o.fecha + ')'; }).join(', ') });
        restante -= monto;
      }
    });
    if (faltaTotal > l.aApartar) {
      var msj = l.bolsillo + ' necesita $' + faltaTotal.toLocaleString('es-CO') + ' para los pagos de los próximos ' + DIAS_OBLIGACIONES + ' días y su ' + l.porcentaje + '% da $' + l.aApartar.toLocaleString('es-CO') + '. Faltan $' + (faltaTotal - l.aApartar).toLocaleString('es-CO') + '.';
      l.avisos.push(msj); avisos.push(msj);
    }
    // 2) El resto: según el Reparto de cada sobre (en Gastos fijos, al principal: "para el mes siguiente").
    if (restante > 0) {
      var esFijos = Object.keys(faltantes).length || obligaciones.some(function (o) { return nombres.indexOf(clave_(o.sobre)) >= 0; });
      var destino = esFijos ? [sobrePrincipal_(saldos, l.bolsillo)] : sobres;
      var pesos = destino.map(function (s) { return Number(s.Reparto) > 0 ? Number(s.Reparto) : (esFijos ? 1 : 0); });
      var sumaPesos = pesos.reduce(function (t, x) { return t + x; }, 0);
      if (!sumaPesos) { pesos = destino.map(function () { return 1; }); sumaPesos = destino.length; }
      var asignadoRestante = 0;
      destino.forEach(function (s, i) {
        var monto = i === destino.length - 1 ? restante - asignadoRestante : Math.floor(restante * pesos[i] / sumaPesos);
        asignadoRestante += monto;
        if (monto > 0) {
          var previo = l.sobres.filter(function (x) { return clave_(x.saldo) === clave_(s.Nombre); })[0];
          var motivo = esFijos ? 'Para los gastos fijos del mes siguiente' : 'Reparto de ' + l.bolsillo;
          if (previo) { previo.monto += monto; previo.motivo += ' · ' + motivo; }
          else l.sobres.push({ saldo: String(s.Nombre), monto: monto, motivo: motivo });
        }
      });
    }
  });
  return { mes: mes, ingresos: ingresos, yaContado: yaContado, porRepartir: porRepartir, lineas: lineas, avisos: avisos, obligaciones: obligaciones };
}

/** Valida la operación "reparto": lista de {saldo, monto} o "auto": true para usar el plan calculado. */
function validarOpReparto_(op, saldos) {
  var n = { op: 'reparto', Fecha: fecha_(op.fecha || Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd'), 'fecha', true), Auto: op.auto === true, asignaciones: [] };
  n.Mes = Utilities.formatDate(n.Fecha, ZONA, 'yyyy-MM');
  if (!n.Auto) {
    if (!Array.isArray(op.asignaciones) || !op.asignaciones.length || op.asignaciones.length > 30) throw errorVal_('asignaciones inválidas.');
    n.asignaciones = op.asignaciones.map(function (a) {
      var s = texto_(a.saldo, 60, 'saldo', true);
      if (saldos.indexOf(clave_(s)) < 0) throw errorVal_('el saldo "' + s + '" no existe.');
      return { saldo: s, monto: monto_(a.monto, 'monto', true), motivo: texto_(a.motivo, 200, 'motivo') };
    });
  }
  return n;
}

function ejecutarOpReparto_(n, origen, estado) {
  var asignaciones = n.asignaciones;
  if (n.Auto) {
    asignaciones = [];
    planReparto_(n.Mes).lineas.forEach(function (l) { l.sobres.forEach(function (s) { asignaciones.push(s); }); });
    if (!asignaciones.length) return 'Nada por repartir en ' + n.Mes;
  }
  var total = 0;
  asignaciones.forEach(function (a) {
    var id = nuevoId_('MOV');
    var s = moverSaldo_(estado, a.saldo, a.monto, 'Dinero apartado' + (a.motivo ? ': ' + a.motivo : '') + ' (' + id + ')', origen);
    agregarFila_('Movimientos', {
      ID: id, Fecha: n.Fecha, Tipo: 'Apartado', Descripcion: 'Dinero apartado → ' + s.Nombre, Monto: a.monto,
      Categoria: '', MedioPago: '', Referencia: a.motivo || '', Origen: origen, RegistradoEn: new Date(), Estado: 'Activo', Saldo: s.Nombre
    });
    total += a.monto;
  });
  return 'Dinero apartado: $' + total.toLocaleString('es-CO') + ' en ' + asignaciones.length + ' sobres';
}

/** Para la web: plan de reparto del mes. */
function api_planReparto(mes) {
  verificarDuenio_();
  if (mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes))) return { ok: false, error: 'Mes inválido.' };
  return { ok: true, plan: planReparto_(mes ? String(mes) : '') };
}
