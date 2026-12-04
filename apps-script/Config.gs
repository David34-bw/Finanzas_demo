/**
 * Finanzas personales — Google Apps Script ligado a la hoja de cálculo.
 *
 * Piezas:
 *  - Hoja de cálculo: base de datos (pestañas definidas en HOJAS).
 *  - Bandeja (carpeta de Drive): Claude deja archivos JSON con operaciones;
 *    procesarBandeja() los valida, los aplica y los envía a la papelera.
 *  - Calendario dedicado: un evento por cada pago fijo próximo, con avisos
 *    3 días antes, 2 días antes y 3 veces el día anterior.
 *  - Web app (doGet + Index.html): dashboard, accesible solo por el dueño.
 *
 * Archivos: Config (constantes) · Instalar · Datos (acceso a la hoja) · Validacion ·
 * Operaciones · Bandeja · Fijos (y calendario) · Historial (cambios de fijos) · Calculos · Web · Resumen ·
 * Informe (Excel mensual) · Saldos (fondos, reservas y cuentas).
 * Apps Script carga todos los .gs en un mismo espacio global: no hay imports.
 *
 * Instalación: ver README.md. Ejecutar instalar() una vez.
 */

var VERSION_ESQUEMA = 5;

var HOJAS = {
  // Columnas nuevas siempre al final: asegurarEsquema_() las agrega a hojas existentes sin mover datos.
  Movimientos: ['ID', 'Fecha', 'Tipo', 'Descripcion', 'Monto', 'Categoria', 'MedioPago', 'Referencia', 'Origen', 'RegistradoEn', 'Estado', 'Saldo'],
  Fijos: ['ID', 'Nombre', 'Monto', 'CadaMeses', 'DiaPago', 'ProximoPago', 'Categoria', 'MedioPago', 'AutoRegistrar', 'Activo', 'Notas', 'Actualizado', 'MontoProximo', 'PagarDesde'],
  Metas: ['ID', 'Nombre', 'Objetivo', 'FechaLimite', 'Prioridad', 'Activa', 'Notas'],
  Deudas: ['ID', 'Nombre', 'SaldoInicial', 'TasaEA', 'Cuota', 'DiaPago', 'FechaInicio', 'Activa', 'Notas', 'Reserva'],
  Presupuesto: ['VigenteDesde', 'Bolsillo', 'Subdivision', 'Porcentaje'],
  Categorias: ['Categoria', 'Bolsillo', 'Subdivision'],
  Config: ['Clave', 'Valor'],
  Registro: ['Fecha', 'Origen', 'Archivo', 'ArchivoId', 'Resultado', 'Detalle'],
  HistorialFijos: ['Fecha', 'FijoID', 'Nombre', 'Campo', 'Antes', 'Despues', 'Observacion', 'Origen'],
  Saldos: ['ID', 'Nombre', 'Tipo', 'Saldo', 'Ubicacion', 'Notas', 'Actualizado', 'Bolsillo', 'Reparto', 'PorRecibir'],
  HistorialSaldos: ['Fecha', 'SaldoID', 'Nombre', 'Antes', 'Despues', 'Cambio', 'Motivo', 'Origen']
};

// Apartado = "Dinero apartado": pasa dinero del ingreso del mes a un sobre (saldo). Cuenta para el
// bolsillo del sobre; lo que después se paga DESDE un sobre ya no vuelve a contar.
var TIPOS = ['Ingreso', 'Gasto', 'Ahorro', 'AporteMeta', 'PagoDeuda', 'Apartado'];

// Bolsillo al que va cada tipo que no depende de la categoría.
var BOLSILLO_POR_TIPO = { Ahorro: 'Ahorro', AporteMeta: 'Metas' };

var CONFIG_INICIAL = [
  ['Moneda', 'COP'],
  ['HoraRecordatorio', 9],
  ['DiasHorizonteCalendario', 75],
  ['BolsilloDeudas', 'Gastos fijos'],
  ['FondoEmergenciaMeses', 6],
  ['UmbralGastoHormiga', 20000],
  ['ResumenMensualEmail', 'SI'],
  ['InformeMensual', 'SI'],
  ['InformeFormato', 'xlsx'],
  ['CarpetaInformesId', ''],
  ['CarpetaBandejaId', ''],
  ['CalendarioId', ''],
  ['VersionEsquema', VERSION_ESQUEMA]
];

// Distribución inicial (porcentaje del ingreso de cada mes). Editable desde la web.
var PRESUPUESTO_INICIAL = [
  ['Ahorro', '', 25],
  ['Gastos fijos', '', 35],
  ['Gustos', '', 30],
  ['Metas', '', 10]
];

var CATEGORIAS_INICIALES = [
  ['Salario', 'Ingreso', ''], ['Freelance', 'Ingreso', ''], ['Ventas', 'Ingreso', ''], ['Otros ingresos', 'Ingreso', ''],
  ['Suscripciones', 'Gastos fijos', ''], ['Celular e internet', 'Gastos fijos', ''], ['Cuidado personal', 'Gastos fijos', ''],
  ['Servicios', 'Gastos fijos', ''], ['Vivienda', 'Gastos fijos', ''], ['Transporte', 'Gastos fijos', ''],
  ['Mercado', 'Gastos fijos', ''], ['Salud', 'Gastos fijos', ''], ['Educación', 'Gastos fijos', ''],
  ['Restaurantes', 'Gustos', ''], ['Salidas', 'Gustos', ''], ['Compras', 'Gustos', ''], ['Entretenimiento', 'Gustos', ''],
  ['Viajes', 'Gustos', ''], ['Regalos', 'Gustos', ''], ['Otros gustos', 'Gustos', ''],
  ['Fondo de emergencia', 'Ahorro', ''], ['Ahorro general', 'Ahorro', '']
];

// Avisos (minutos antes del evento, que se crea a HoraRecordatorio del día de pago).
// Con hora 9:00: 3 días antes 9:00, 2 días antes 9:00, día anterior 9:00, 13:00 y 18:00.
// Google Calendar admite como máximo 5 avisos por evento.
var AVISOS_MINUTOS = [4320, 2880, 1440, 1200, 900];

var NOMBRE_CARPETA_BANDEJA = 'Finanzas - Bandeja';
var NOMBRE_CALENDARIO = 'Finanzas - Pagos';
var MAX_BYTES_ARCHIVO = 200 * 1024;
var MAX_OPERACIONES_POR_ARCHIVO = 50;
var ZONA = 'America/Bogota';
