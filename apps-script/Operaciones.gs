/**
 * Operaciones de negocio: validar un lote completo y luego aplicarlo.
 */

/**
 * Valida y aplica una lista de operaciones. Primero valida todas (sin escribir);
 * si alguna falla no se aplica ninguna.
 * @return {string[]} mensajes por operación.
 */
function aplicarOperaciones_(ops, origen) {
  if (!Array.isArray(ops) || ops.length === 0) throw errorVal_('No hay operaciones.');
  if (ops.length > MAX_OPERACIONES_POR_ARCHIVO) throw errorVal_('Máximo ' + MAX_OPERACIONES_POR_ARCHIVO + ' operaciones por envío.');

  var estado = {
    metas: leer_('Metas'), deudas: leer_('Deudas'), fijos: leer_('Fijos'),
    categorias: leer_('Categorias'), movimientos: null, saldos: leerSaldos_()
  };
  // Nombres que existirán tras aplicar el lote (permite crear una meta y aportarle en el mismo envío).
  var metas = estado.metas.map(function (m) { return clave_(m.Nombre); });
  var deudas = estado.deudas.map(function (d) { return clave_(d.Nombre); });
  var saldos = estado.saldos.map(function (s) { return clave_(s.Nombre); });

  var normalizadas = ops.map(function (op, i) {
    try {
      var n = validarOperacion_(op, metas, deudas, saldos);
      if (n.op === 'meta') metas.push(clave_(n.Nombre));
      if (n.op === 'deuda') deudas.push(clave_(n.Nombre));
      if (n.op === 'saldo') saldos.push(clave_(n.Nombre));
      return n;
    } catch (e) {
      throw errorVal_('Operación ' + (i + 1) + ': ' + e.message);
    }
  });

  return normalizadas.map(function (n) { return ejecutarOperacion_(n, origen, estado); });
}

function validarOperacion_(op, metas, deudas, saldos) {
  saldos = saldos || [];
  var saldoExistente = function (v, campo) {
    var s = texto_(v, 60, campo);
    if (s && saldos.indexOf(clave_(s)) < 0) throw errorVal_('el saldo "' + s + '" no existe.');
    return s;
  };
  if (!op || typeof op !== 'object') throw errorVal_('formato inválido.');
  var tipoOp = clave_(op.op);
  switch (tipoOp) {
    case 'movimiento': {
      var t = tipo_(op.tipo);
      var ref = texto_(op.referencia, 80, 'referencia');
      if (t === 'AporteMeta' && metas.indexOf(clave_(ref)) < 0) throw errorVal_('la meta "' + ref + '" no existe.');
      if (t === 'PagoDeuda' && deudas.indexOf(clave_(ref)) < 0) throw errorVal_('la deuda "' + ref + '" no existe.');
      // Sin "saldo": los gastos salen solos del sobre de su bolsillo. "saldo": "" = gasto directo.
      var autoSaldo = op.saldo === undefined && (t === 'Gasto' || t === 'PagoDeuda');
      if (t === 'Apartado' && !op.saldo) throw errorVal_('el dinero apartado necesita el sobre ("saldo") al que va.');
      return {
        AutoSaldo: autoSaldo,
        op: 'movimiento', Tipo: t,
        Fecha: fecha_(op.fecha, 'fecha', true),
        Monto: monto_(op.monto, 'monto', true),
        Descripcion: texto_(op.descripcion, 120, 'descripcion', true),
        Categoria: texto_(op.categoria, 60, 'categoria'),
        BolsilloNuevaCategoria: texto_(op.bolsillo, 40, 'bolsillo'),
        MedioPago: texto_(op.medioPago, 40, 'medioPago'),
        Referencia: ref,
        Saldo: saldoExistente(op.saldo, 'saldo')
      };
    }
    case 'fijo':
      return {
        op: 'fijo',
        Nombre: texto_(op.nombre, 60, 'nombre', true),
        Monto: op.monto === undefined ? undefined : (op.monto === null || op.monto === '' ? '' : monto_(op.monto, 'monto')),
        CadaMeses: op.cadaMeses === undefined ? undefined : numero_(op.cadaMeses, 'cadaMeses', 1, 24, true),
        ProximoPago: op.proximoPago === undefined ? undefined : fecha_(op.proximoPago, 'proximoPago'),
        Categoria: op.categoria === undefined ? undefined : texto_(op.categoria, 60, 'categoria'),
        MedioPago: op.medioPago === undefined ? undefined : texto_(op.medioPago, 40, 'medioPago'),
        AutoRegistrar: op.autoRegistrar === undefined ? undefined : siNo_(op.autoRegistrar),
        Activo: op.activo === undefined ? undefined : siNo_(op.activo),
        Notas: op.notas === undefined ? undefined : texto_(op.notas, 200, 'notas'),
        MontoProximo: op.montoProximo === undefined ? undefined : (op.montoProximo === null || op.montoProximo === '' ? '' : monto_(op.montoProximo, 'montoProximo')),
        PagarDesde: op.pagarDesde === undefined ? undefined : saldoExistente(op.pagarDesde, 'pagarDesde'),
        Observacion: texto_(op.observacion, 200, 'observacion')
      };
    case 'meta':
      return {
        op: 'meta',
        Nombre: texto_(op.nombre, 60, 'nombre', true),
        Objetivo: op.objetivo === undefined ? undefined : monto_(op.objetivo, 'objetivo'),
        FechaLimite: op.fechaLimite === undefined ? undefined : fecha_(op.fechaLimite, 'fechaLimite'),
        Prioridad: op.prioridad === undefined ? undefined : numero_(op.prioridad, 'prioridad', 1, 10),
        Activa: op.activa === undefined ? undefined : siNo_(op.activa),
        Notas: op.notas === undefined ? undefined : texto_(op.notas, 200, 'notas')
      };
    case 'deuda':
      return {
        op: 'deuda',
        Nombre: texto_(op.nombre, 60, 'nombre', true),
        SaldoInicial: op.saldoInicial === undefined ? undefined : monto_(op.saldoInicial, 'saldoInicial'),
        TasaEA: op.tasaEA === undefined ? undefined : numero_(op.tasaEA, 'tasaEA', 0, 200),
        Cuota: op.cuota === undefined ? undefined : monto_(op.cuota, 'cuota'),
        DiaPago: op.diaPago === undefined ? undefined : numero_(op.diaPago, 'diaPago', 1, 31),
        FechaInicio: op.fechaInicio === undefined ? undefined : fecha_(op.fechaInicio, 'fechaInicio'),
        Activa: op.activa === undefined ? undefined : siNo_(op.activa),
        Notas: op.notas === undefined ? undefined : texto_(op.notas, 200, 'notas'),
        Reserva: op.reserva === undefined ? undefined : saldoExistente(op.reserva, 'reserva')
      };
    case 'anular':
      if (!/^MOV-[A-Z0-9]{10}$/.test(String(op.id || ''))) throw errorVal_('id de movimiento inválido.');
      return { op: 'anular', ID: String(op.id) };
    case 'categoria':
      return {
        op: 'categoria',
        Categoria: texto_(op.nombre, 60, 'nombre', true),
        Bolsillo: texto_(op.bolsillo, 40, 'bolsillo', true),
        Subdivision: texto_(op.subdivision, 40, 'subdivision')
      };
    case 'presupuesto':
      return validarPresupuesto_(op);
    case 'saldo':
      return validarOpSaldo_(op, saldos);
    case 'reparto':
      return validarOpReparto_(op, saldos);
    default:
      throw errorVal_('op desconocida "' + op.op + '". Usa movimiento, fijo, meta, deuda, saldo, reparto, anular, categoria o presupuesto.');
  }
}

/** Porcentajes de primer nivel suman 100; las subdivisiones de cada bolsillo también suman 100. */
function validarPresupuesto_(op) {
  var desde = String(op.vigenteDesde || Utilities.formatDate(new Date(), ZONA, 'yyyy-MM'));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(desde)) throw errorVal_('vigenteDesde debe ser AAAA-MM.');
  if (!Array.isArray(op.items) || !op.items.length || op.items.length > 60) throw errorVal_('items inválidos.');
  var items = op.items.map(function (it) {
    return {
      Bolsillo: texto_(it.bolsillo, 40, 'bolsillo', true),
      Subdivision: texto_(it.subdivision, 40, 'subdivision'),
      Porcentaje: Math.round(numero_(it.porcentaje, 'porcentaje', 0, 100, true) * 100) / 100
    };
  });
  var principales = items.filter(function (i) { return !i.Subdivision; });
  var suma = principales.reduce(function (s, i) { return s + i.Porcentaje; }, 0);
  if (Math.abs(suma - 100) > 0.01) throw errorVal_('los bolsillos principales suman ' + suma + '%, deben sumar 100%.');
  var vistos = {};
  principales.forEach(function (p) {
    if (vistos[clave_(p.Bolsillo)]) throw errorVal_('bolsillo repetido: ' + p.Bolsillo);
    vistos[clave_(p.Bolsillo)] = 0;
  });
  items.filter(function (i) { return i.Subdivision; }).forEach(function (s) {
    if (!(clave_(s.Bolsillo) in vistos)) throw errorVal_('la subdivisión "' + s.Subdivision + '" apunta a un bolsillo inexistente.');
    vistos[clave_(s.Bolsillo)] += s.Porcentaje;
  });
  principales.forEach(function (p) {
    var sub = vistos[clave_(p.Bolsillo)];
    if (sub > 0 && Math.abs(sub - 100) > 0.01) throw errorVal_('las subdivisiones de "' + p.Bolsillo + '" suman ' + sub + '%, deben sumar 100%.');
  });
  return { op: 'presupuesto', VigenteDesde: desde, items: items };
}

function ejecutarOperacion_(n, origen, estado) {
  var ahora = new Date();
  switch (n.op) {
    case 'movimiento': {
      if (n.Categoria) asegurarCategoria_(estado, n.Categoria, n.BolsilloNuevaCategoria, n.Tipo);
      var id = nuevoId_('MOV');
      // Primero el saldo (puede rechazar si quedaría negativo); luego el movimiento.
      var saldoTxt = '';
      if (n.AutoSaldo) {
        var auto = sobreAutomatico_(estado, n);
        if (auto.saldo) n.Saldo = auto.saldo;
        saldoTxt = auto.aviso ? ' · ' + auto.aviso : '';
      }
      if (n.Saldo) {
        var s = moverSaldo_(estado, n.Saldo, efectoEnSaldo_(n.Tipo, n.Monto), n.Descripcion + ' (' + id + ')', origen);
        saldoTxt += ' · ' + s.Nombre + ' queda en $' + Number(s.Saldo).toLocaleString('es-CO');
      }
      agregarFila_('Movimientos', {
        ID: id, Fecha: n.Fecha, Tipo: n.Tipo, Descripcion: n.Descripcion, Monto: n.Monto,
        Categoria: n.Categoria, MedioPago: n.MedioPago, Referencia: n.Referencia,
        Origen: origen, RegistradoEn: ahora, Estado: 'Activo', Saldo: n.Saldo
      });
      return n.Tipo + ' registrado: ' + n.Descripcion + ' $' + n.Monto + ' (' + id + ')' + saldoTxt;
    }
    case 'fijo': {
      var f = buscarPorNombre_(estado.fijos, 'Nombre', n.Nombre);
      var nuevo = !f;
      if (nuevo) f = { ID: nuevoId_('FIJ'), Nombre: n.Nombre, CadaMeses: 1, AutoRegistrar: 'SI', Activo: 'SI', Categoria: 'Suscripciones' };
      var previo = nuevo ? {} : JSON.parse(JSON.stringify(f, function (k, v) { return k === '_fila' ? undefined : v; }));
      if (!nuevo && f.ProximoPago instanceof Date) previo.ProximoPago = fmtFecha_(f.ProximoPago);
      ['Monto', 'CadaMeses', 'ProximoPago', 'Categoria', 'MedioPago', 'AutoRegistrar', 'Activo', 'Notas', 'MontoProximo', 'PagarDesde'].forEach(function (k) {
        if (n[k] !== undefined) f[k] = n[k];
      });
      if (n.ProximoPago) f.DiaPago = n.ProximoPago.getDate();
      var ajusteFecha = '';
      if (f.ProximoPago instanceof Date && f.ProximoPago < hoy_()) {
        // Una fecha pasada indica el día de cobro, no pagos por registrar hacia atrás.
        var fecha = f.ProximoPago, vueltas = 0;
        while (fecha < hoy_() && vueltas++ < 240) fecha = sumarMeses_(fecha, Number(f.CadaMeses) || 1, Number(f.DiaPago) || fecha.getDate());
        ajusteFecha = ' (la fecha ' + fmtFecha_(f.ProximoPago) + ' ya pasó: próximo cobro ' + fmtFecha_(fecha) + ')';
        f.ProximoPago = fecha;
      }
      f.Actualizado = ahora;
      if (f.Categoria) asegurarCategoria_(estado, f.Categoria, '', 'Gasto');
      if (nuevo) { agregarFila_('Fijos', f); estado.fijos.push(f); } else actualizarFila_('Fijos', f._fila, f);
      var cambios = nuevo
        ? [{ campo: 'Creado', antes: '', despues: f.Monto ? String(f.Monto) : 'por definir' }]
        : diferenciasFijo_(previo, f);
      registrarCambiosFijo_(f, cambios, n.Observacion, origen);
      var cambioPrecio = cambios.filter(function (c) { return c.campo === 'Monto'; })[0];
      return 'Gasto fijo ' + (nuevo ? 'creado' : 'actualizado') + ': ' + f.Nombre +
        (cambioPrecio ? ' (precio ' + (cambioPrecio.antes || 'sin definir') + ' → ' + (cambioPrecio.despues || 'sin definir') + ')' : '') +
        (n.Observacion ? ' · ' + n.Observacion : '') + ajusteFecha;
    }
    case 'meta': {
      var m = buscarPorNombre_(estado.metas, 'Nombre', n.Nombre);
      var nuevaMeta = !m;
      if (nuevaMeta) m = { ID: nuevoId_('MET'), Nombre: n.Nombre, Prioridad: 5, Activa: 'SI' };
      ['Objetivo', 'FechaLimite', 'Prioridad', 'Activa', 'Notas'].forEach(function (k) { if (n[k] !== undefined) m[k] = n[k]; });
      if (nuevaMeta) { agregarFila_('Metas', m); estado.metas.push(m); } else actualizarFila_('Metas', m._fila, m);
      return 'Meta ' + (nuevaMeta ? 'creada' : 'actualizada') + ': ' + m.Nombre;
    }
    case 'deuda': {
      var d = buscarPorNombre_(estado.deudas, 'Nombre', n.Nombre);
      var nuevaDeuda = !d;
      if (nuevaDeuda) d = { ID: nuevoId_('DEU'), Nombre: n.Nombre, Activa: 'SI', FechaInicio: hoy_() };
      ['SaldoInicial', 'TasaEA', 'Cuota', 'DiaPago', 'FechaInicio', 'Activa', 'Notas', 'Reserva'].forEach(function (k) { if (n[k] !== undefined) d[k] = n[k]; });
      if (nuevaDeuda) { agregarFila_('Deudas', d); estado.deudas.push(d); } else actualizarFila_('Deudas', d._fila, d);
      return 'Deuda ' + (nuevaDeuda ? 'creada' : 'actualizada') + ': ' + d.Nombre;
    }
    case 'anular': {
      if (!estado.movimientos) estado.movimientos = leer_('Movimientos');
      var mov = null;
      for (var i = 0; i < estado.movimientos.length; i++) if (estado.movimientos[i].ID === n.ID) mov = estado.movimientos[i];
      if (!mov) throw errorVal_('No existe el movimiento ' + n.ID);
      if (mov.Estado === 'Anulado') return 'El movimiento ' + n.ID + ' ya estaba anulado';
      var revertido = '';
      if (mov.Saldo) {
        // Deshace el efecto en el saldo vinculado.
        var sr = moverSaldo_(estado, mov.Saldo, -efectoEnSaldo_(mov.Tipo, Number(mov.Monto)), 'Anulación de ' + n.ID, origen);
        revertido = ' · ' + sr.Nombre + ' vuelve a $' + Number(sr.Saldo).toLocaleString('es-CO');
      }
      hoja_('Movimientos').getRange(mov._fila, HOJAS.Movimientos.indexOf('Estado') + 1).setValue('Anulado');
      mov.Estado = 'Anulado';
      return 'Movimiento anulado: ' + n.ID + revertido;
    }
    case 'categoria': {
      var c = buscarPorNombre_(estado.categorias, 'Categoria', n.Categoria);
      if (c) {
        c.Bolsillo = n.Bolsillo; c.Subdivision = n.Subdivision;
        actualizarFila_('Categorias', c._fila, c);
        return 'Categoría actualizada: ' + n.Categoria;
      }
      var nc = { Categoria: n.Categoria, Bolsillo: n.Bolsillo, Subdivision: n.Subdivision };
      agregarFila_('Categorias', nc); estado.categorias.push(nc);
      return 'Categoría creada: ' + n.Categoria;
    }
    case 'saldo':
      return ejecutarOpSaldo_(n, origen, estado);
    case 'reparto':
      return ejecutarOpReparto_(n, origen, estado);
    case 'presupuesto': {
      var hoja = hoja_('Presupuesto');
      var filas = leer_('Presupuesto');
      // Borra la versión del mismo mes (de abajo hacia arriba) y escribe la nueva.
      filas.filter(function (r) { return normalizarMes_(r.VigenteDesde) === n.VigenteDesde; })
        .map(function (r) { return r._fila; }).sort(function (a, b) { return b - a; })
        .forEach(function (fila) { hoja.deleteRow(fila); });
      var nuevas = n.items.map(function (it) { return [n.VigenteDesde, it.Bolsillo, it.Subdivision, it.Porcentaje]; });
      var inicio = hoja.getLastRow() + 1;
      hoja.getRange(inicio, 1, nuevas.length, 1).setNumberFormat('@');
      hoja.getRange(inicio, 1, nuevas.length, 4).setValues(nuevas);
      return 'Presupuesto guardado desde ' + n.VigenteDesde;
    }
  }
  throw errorVal_('Operación no soportada.');
}

/** Si la categoría no existe la crea; sin bolsillo queda "Sin clasificar" para revisarla luego. */
function asegurarCategoria_(estado, categoria, bolsillo, tipo) {
  if (buscarPorNombre_(estado.categorias, 'Categoria', categoria)) return;
  var nc = { Categoria: categoria, Bolsillo: tipo === 'Ingreso' ? 'Ingreso' : (bolsillo || ''), Subdivision: '' };
  agregarFila_('Categorias', nc);
  estado.categorias.push(nc);
}
