/*
 * Datos ficticios de la demo. Se generan relativos a la fecha del visitante (6 meses de historia)
 * usando la misma lógica del backend: cada operación pasa por aplicarOperaciones_() y los gastos
 * fijos se cobran con avanzarFijos_(), "viajando en el tiempo" mes a mes.
 * Ninguna cifra corresponde a una persona real.
 */
(function (global) {
  'use strict';

  // Generador pseudoaleatorio con semilla: la demo se ve igual en cada reinicio.
  var semilla;
  function azar() { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; }
  function entre(a, b, paso) { paso = paso || 100; return Math.round((a + azar() * (b - a)) / paso) * paso; }
  function p2(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }

  /** Aplica operaciones una a una; si un pago desde un sobre no alcanza, lo registra como gasto directo. */
  function aplicar(ops, origen) {
    ops.forEach(function (op) {
      try { aplicarOperaciones_([op], origen || 'web'); } catch (e) {
        if (op.saldo) { var copia = Object.assign({}, op, { saldo: '' }); try { aplicarOperaciones_([copia], origen || 'web'); } catch (e2) { /* se omite */ } }
      }
    });
  }

  var INGRESOS = [
    ['Pago cliente – tienda en línea', 'Freelance'], ['Pago cliente – app de reservas', 'Freelance'],
    ['Salario medio tiempo', 'Salario'], ['Pago cliente – sitio corporativo', 'Freelance'],
    ['Pago cliente – mantenimiento web', 'Freelance'], ['Salario medio tiempo', 'Salario']
  ];
  var VARIABLES = [
    // [descripción, categoría, veces al mes, mínimo, máximo, medios de pago]
    ['Mercado del mes', 'Mercado', 3, 85000, 140000, ['Débito', 'Tarjeta de crédito']],
    ['Transporte', 'Transporte', 5, 8000, 22000, ['Nequi', 'Efectivo']],
    ['Café', 'Restaurantes', 5, 4500, 9000, ['Efectivo', 'Nequi']],
    ['Almuerzo fuera', 'Restaurantes', 3, 22000, 45000, ['Débito', 'Nequi']],
    ['Cine', 'Entretenimiento', 1, 28000, 42000, ['Débito']],
    ['Salida con amigos', 'Salidas', 2, 45000, 110000, ['Débito', 'Efectivo']],
    ['Domicilio', 'Restaurantes', 4, 28000, 48000, ['Nequi', 'Tarjeta de crédito']],
    ['Ropa', 'Compras', 1, 70000, 190000, ['Tarjeta de crédito']],
    ['Paseo de fin de semana', 'Viajes', 0.3, 280000, 520000, ['Tarjeta de crédito']],
    ['Regalo de cumpleaños', 'Regalos', 0.4, 50000, 90000, ['Débito']]
  ];

  var MESES_HISTORIA = 12;

  function sembrar() {
    semilla = 20240917;
    var hoyReal = hoy_;
    var hoy = hoyReal();
    var fijarHoy = function (d) { global.hoy_ = function () { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }; };
    var meses = [];
    for (var i = MESES_HISTORIA - 1; i >= 0; i--) meses.push(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1));
    var inicio = meses[0];
    var mesClave = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1); };

    try {
      fijarHoy(inicio);
      instalar();
      // Porcentajes: una versión inicial y un ajuste a mitad del periodo (se ve en "Porcentajes").
      aplicar([
        { op: 'presupuesto', vigenteDesde: mesClave(inicio), items: [
          { bolsillo: 'Ahorro', porcentaje: 15 }, { bolsillo: 'Gastos fijos', porcentaje: 45 },
          { bolsillo: 'Gustos', porcentaje: 30 }, { bolsillo: 'Metas', porcentaje: 10 }] },
        { op: 'presupuesto', vigenteDesde: mesClave(meses[MESES_HISTORIA - 4]), items: [
          { bolsillo: 'Ahorro', porcentaje: 20 }, { bolsillo: 'Gastos fijos', porcentaje: 40 },
          { bolsillo: 'Gustos', porcentaje: 30 }, { bolsillo: 'Metas', porcentaje: 10 }] }
      ]);
      // La instalación crea una versión del mes actual; se reemplaza por la misma del ajuste.
      aplicar([{ op: 'presupuesto', vigenteDesde: mesClave(meses[MESES_HISTORIA - 1]), items: [
        { bolsillo: 'Ahorro', porcentaje: 20 }, { bolsillo: 'Gastos fijos', porcentaje: 40 },
        { bolsillo: 'Gustos', porcentaje: 30 }, { bolsillo: 'Metas', porcentaje: 10 }] }]);

      aplicar([
        { op: 'saldo', nombre: 'Fondo de emergencia', tipo: 'Fondo', saldo: 400000, ubicacion: 'Banco', bolsillo: 'Ahorro', reparto: 100 },
        { op: 'saldo', nombre: 'Gastos fijos del mes', tipo: 'Reserva', saldo: 0, ubicacion: 'Banco', bolsillo: 'Gastos fijos', reparto: 100 },
        { op: 'saldo', nombre: 'Reserva tarjeta', tipo: 'Reserva', saldo: 0, ubicacion: 'Banco', bolsillo: 'Gastos fijos', reparto: 0 },
        { op: 'saldo', nombre: 'Gustos del mes', tipo: 'Reserva', saldo: 0, ubicacion: 'Nequi', bolsillo: 'Gustos', reparto: 100 },
        { op: 'saldo', nombre: 'Efectivo', tipo: 'Cuenta', saldo: 120000, ubicacion: 'Billetera' },
        { op: 'saldo', nombre: 'Ahorro para planes', tipo: 'Fondo', saldo: 0, ubicacion: 'Banco', notas: 'Aquí va lo que sobra de Gustos' },
        { op: 'fijo', nombre: 'Arriendo', monto: 650000, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 5)), categoria: 'Vivienda', medioPago: 'Transferencia' },
        { op: 'fijo', nombre: 'Gimnasio', monto: 99000, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 3)), categoria: 'Cuidado personal', medioPago: 'Débito' },
        { op: 'fijo', nombre: 'Spotify', monto: 17900, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 8)), categoria: 'Suscripciones', medioPago: 'Tarjeta de crédito' },
        { op: 'fijo', nombre: 'Internet hogar', monto: 89900, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 15)), categoria: 'Celular e internet', medioPago: 'Débito' },
        { op: 'fijo', nombre: 'Plan celular', monto: 45000, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 13)), categoria: 'Celular e internet', medioPago: 'Débito' },
        { op: 'fijo', nombre: 'Seguro de salud', monto: 180000, cadaMeses: 3, proximoPago: iso(new Date(inicio.getFullYear(), inicio.getMonth(), 25)), categoria: 'Salud', medioPago: 'Débito', notas: 'Pago trimestral' },
        { op: 'meta', nombre: 'Viaje a Cartagena', objetivo: 3000000, fechaLimite: iso(new Date(hoy.getFullYear(), hoy.getMonth() + 7, 15)), prioridad: 1 },
        { op: 'meta', nombre: 'Portátil nuevo', objetivo: 4200000, fechaLimite: iso(new Date(hoy.getFullYear() + 1, hoy.getMonth() + 3, 1)), prioridad: 2 },
        { op: 'deuda', nombre: 'Tarjeta de crédito', saldoInicial: 3600000, tasaEA: 26, cuota: 250000, diaPago: 20,
          fechaInicio: iso(inicio), reserva: 'Reserva tarjeta' }
      ]);

      meses.forEach(function (mes, k) {
        var esActual = k === meses.length - 1;
        var ultimoDia = esActual ? hoy.getDate() : new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
        var fecha = function (dia) { return new Date(mes.getFullYear(), mes.getMonth(), Math.min(dia, ultimoDia)); };

        // Ingreso principal, aporte a metas y reparto en sobres (día 1).
        var ingreso = entre(3300000, 4300000, 50000) - (esActual ? 900000 : 0);
        fijarHoy(fecha(1));
        aplicar([{ op: 'movimiento', tipo: 'Ingreso', fecha: iso(fecha(1)), monto: ingreso, descripcion: INGRESOS[k % INGRESOS.length][0], categoria: INGRESOS[k % INGRESOS.length][1], medioPago: 'Transferencia' }], 'chat');
        var aporte = Math.round(ingreso * 0.10 / 1000) * 1000;
        aplicar([
          { op: 'movimiento', tipo: 'AporteMeta', fecha: iso(fecha(1)), monto: Math.round(aporte * 0.6 / 1000) * 1000, descripcion: 'Aporte viaje', referencia: 'Viaje a Cartagena' },
          { op: 'movimiento', tipo: 'AporteMeta', fecha: iso(fecha(1)), monto: aporte - Math.round(aporte * 0.6 / 1000) * 1000, descripcion: 'Aporte portátil', referencia: 'Portátil nuevo' },
          { op: 'reparto', fecha: iso(fecha(1)), auto: true }
        ]);

        // Gastos variables y eventos del mes, en orden cronológico.
        var eventos = [];
        VARIABLES.forEach(function (v) {
          var veces = v[2] >= 1 ? v[2] : (azar() < v[2] ? 1 : 0);
          for (var n = 0; n < veces; n++) {
            var dia = 2 + Math.floor(azar() * 27);
            eventos.push({ dia: dia, ops: [{ op: 'movimiento', tipo: 'Gasto', fecha: null, monto: entre(v[3], v[4]), descripcion: v[0], categoria: v[1], medioPago: v[5][Math.floor(azar() * v[5].length)] }], origen: azar() < 0.6 ? 'chat' : 'web' });
          }
        });
        eventos.push({ dia: 20, ops: [{ op: 'movimiento', tipo: 'PagoDeuda', fecha: null, monto: 250000, descripcion: 'Cuota tarjeta', referencia: 'Tarjeta de crédito', saldo: 'Reserva tarjeta' }] });
        var N = MESES_HISTORIA;
        if (k === N - 4) eventos.push({ dia: 9, ops: [{ op: 'fijo', nombre: 'Spotify', monto: 19900, observacion: 'Subió el precio del plan' }], origen: 'chat' });
        if (k === N - 3) eventos.push({ dia: 14, ops: [{ op: 'fijo', nombre: 'Plan celular', monto: 49000, observacion: 'Cambio a un plan con más datos' }] });
        if (k === 3) eventos.push({ dia: 11, ops: [{ op: 'movimiento', tipo: 'Gasto', fecha: null, monto: 380000, descripcion: 'Reparación del portátil', categoria: 'Otros gustos', saldo: 'Fondo de emergencia' }], origen: 'chat' });
        if (k === N - 2 || k === 5) eventos.push({ dia: 16, ops: [{ op: 'movimiento', tipo: 'Ingreso', fecha: null, monto: 650000, descripcion: 'Pago cliente – ajustes extra', categoria: 'Freelance', medioPago: 'Transferencia' }, { op: 'reparto', fecha: null, auto: true }], origen: 'chat' });
        eventos.sort(function (a, b) { return a.dia - b.dia; });

        eventos.forEach(function (ev) {
          if (ev.dia > ultimoDia) return;
          var f = fecha(ev.dia);
          fijarHoy(f);
          avanzarFijos_();
          aplicar(ev.ops.map(function (o) { return o.fecha === null ? Object.assign({}, o, { fecha: iso(f) }) : o; }), ev.origen);
        });
        fijarHoy(fecha(ultimoDia));
        avanzarFijos_();
        // Cierre del mes: lo que sobró de Gustos pasa a un fondo (movimiento entre saldos, no es gasto).
        var gustos = buscarPorNombre_(leerSaldos_(), 'Nombre', 'Gustos del mes');
        var sobra = gustos ? Math.floor((Number(gustos.Saldo) - 200000) / 10000) * 10000 : 0;
        if (!esActual && sobra > 0) aplicar([
          { op: 'saldo', nombre: 'Gustos del mes', ajuste: '-' + sobra, motivo: 'Lo que sobró del mes pasa a Ahorro para planes' },
          { op: 'saldo', nombre: 'Ahorro para planes', ajuste: '+' + sobra, motivo: 'Sobrante de Gustos del mes' }
        ]);
      });

      // Mes actual: un ingreso reciente sin repartir (para probar el botón "Repartir")
      // y un aporte de un tercero que aún no llega.
      fijarHoy(hoy);
      aplicar([
        { op: 'movimiento', tipo: 'Ingreso', fecha: iso(hoy), monto: 1150000, descripcion: 'Pago cliente – landing page', categoria: 'Freelance', medioPago: 'Transferencia' },
        { op: 'movimiento', tipo: 'AporteMeta', fecha: iso(hoy), monto: 115000, descripcion: 'Aporte viaje', referencia: 'Viaje a Cartagena' },
        { op: 'saldo', nombre: 'Reserva tarjeta', porRecibir: 120000, motivo: 'Un familiar paga su parte de una compra' }
      ], 'chat');
      // Historial de la bandeja (lo que en la app real llega desde el chat con Claude).
      registrar_('bandeja', 'mov-' + iso(hoy).replace(/-/g, '') + '-091512.json', '', 'OK', '3 operaciones aplicadas: ingreso, aporte a meta y saldo por recibir.');
      registrar_('bandeja', 'mov-' + iso(hoy).replace(/-/g, '') + '-081004.json', '', 'OK', '1 operación aplicada: gasto "Café".');
    } finally {
      global.hoy_ = hoyReal;
    }
    try { sincronizarCalendario(); } catch (e) { /* calendario simulado */ }
  }

  global.sembrarDemo = sembrar;
})(window);
