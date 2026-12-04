// Pruebas de la lógica: ejecuta los .gs en Node con simulaciones en memoria de los servicios
// de Google (hoja, Drive, Calendar). Solo usa datos ficticios.
// Uso: node pruebas/logica.js [archivo-salida-datos.json]
const fs = require('fs');
const vm = require('vm');
const pathMod = require('path');
const DIR = pathMod.join(__dirname, '..', 'apps-script');
const codigo = fs.readdirSync(DIR).filter(f => f.endsWith('.gs')).sort()
  .map(f => fs.readFileSync(pathMod.join(DIR, f), 'utf8')).join('\n');
process.env.TZ = 'America/Bogota';

function colIdx(letter) { return letter.charCodeAt(0) - 64; }
class Rango {
  constructor(h, r, c, nr, nc) { Object.assign(this, { h, r, c, nr, nc }); }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const f = []; for (let j = 0; j < this.nc; j++) f.push(this.h.get(this.r + i, this.c + j)); o.push(f); } return o; }
  setValues(v) { v.forEach((f, i) => f.forEach((x, j) => this.h.set(this.r + i, this.c + j, x))); return this; }
  setValue(x) { this.h.set(this.r, this.c, x); return this; }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
  setFontSize() { return this; }
  setFontColor() { return this; }
  setHorizontalAlignment() { return this; }
  setBorder() { return this; }
  setBackground() { return this; }
  getValue() { return this.h.get(this.r, this.c); }
  getSheet() { return this.h; }
  getRow() { return this.r; }
  getColumn() { return this.c; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
}
class Hoja {
  constructor(n) { this.n = n; this.d = []; }
  getName() { return this.n; }
  get(r, c) { return (this.d[r - 1] || [])[c - 1] ?? ''; }
  set(r, c, v) { while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = v; }
  getLastRow() { for (let i = this.d.length; i > 0; i--) if ((this.d[i - 1] || []).some(v => v !== '' && v !== undefined)) return i; return 0; }
  getLastColumn() { return Math.max(0, ...this.d.map(f => f.length)); }
  getRange(r, c, nr, nc) {
    if (typeof r === 'string') {
      const m = /^([A-Z])(\d+)?(?::[A-Z])?$/.exec(r);
      return m[2] ? new Rango(this, +m[2], colIdx(m[1]), 1, 1) : new Rango(this, 1, colIdx(m[1]), 1000, 1);
    }
    return new Rango(this, r, c, nr || 1, nc || 1);
  }
  setName(n) { this.n = n; return this; }
  insertChart(c) { (this.graficas = this.graficas || []).push(c); }
  newChart() { const o = {}; const b = new Proxy({}, { get: (_, k) => k === 'build' ? () => o : (...a) => { if (k === 'setChartType') o.tipo = a[0]; if (k === 'setOption') o[a[0]] = a[1]; if (k === 'addRange') (o.rangos = o.rangos || []).push(a[0]); if (k === 'setPosition') o.pos = a; return b; } }); return b; }
  setColumnWidth() {}
  setHiddenGridlines() {}
  autoResizeColumns() {}
  hideSheet() { this.oculta = true; }
  appendRow(f) { const r = this.getLastRow() + 1; f.forEach((v, j) => this.set(r, j + 1, v)); }
  deleteRow(r) { this.d.splice(r - 1, 1); }
  setFrozenRows() {}
}
const hojas = { 'Hoja 1': new Hoja('Hoja 1') };
const ss = {
  getSheetByName: n => hojas[n] || null,
  insertSheet: n => (hojas[n] = new Hoja(n)),
  getSheets: () => Object.values(hojas),
  deleteSheet: h => delete hojas[h.getName()],
  getId: () => 'SS'
};
const eventos = [];
const cal = {
  getId: () => 'CAL',
  getEvents: (a, b) => eventos.filter(e => !e.borrado && e.inicio >= a && e.inicio <= b),
  createEvent: (titulo, inicio, fin) => {
    const e = { titulo, inicio, avisos: [], tags: {}, removeAllReminders() { this.avisos = []; }, addPopupReminder(m) { this.avisos.push(m); },
      setTag(k, v) { this.tags[k] = v; }, getTag(k) { return this.tags[k]; }, deleteEvent() { this.borrado = true; } };
    eventos.push(e); return e;
  }
};
const archivosBandeja = [];
// Drive simulado: árbol de carpetas y archivos.
let sigId = 1;
const carpetasPorId = {};
const archivosPorId = {};
class Carpeta {
  constructor(nombre) { this.nombre = nombre; this.id = 'CARP' + sigId++; this.hijas = []; this.archivos = []; carpetasPorId[this.id] = this; }
  getId() { return this.id; } getName() { return this.nombre; } getUrl() { return 'https://drive.google.com/drive/folders/' + this.id; }
  isTrashed() { return false; } setDescription() {}
  createFolder(n) { const c = new Carpeta(n); this.hijas.push(c); return c; }
  getFoldersByName(n) { const l = this.hijas.filter(c => c.nombre === n); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }
  getFilesByName(n) { const l = this.archivos.filter(a => a.nombre === n && !a.trashed); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }
  createFile(blob) { const a = nuevoArchivo(blob.n); this.archivos.push(a); return a; }
  getFiles() { const l = this.nombre === 'Finanzas - Bandeja' ? archivosBandeja.filter(a => !a.trashed) : this.archivos; let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }
}
function nuevoArchivo(nombre) {
  const a = { id: 'ARCH' + sigId++, nombre, trashed: false, getUrl() { return 'https://docs.google.com/file/' + this.id; }, setTrashed(v) { this.trashed = v; },
    moveTo(c) { c.archivos.push(this); } };
  archivosPorId[a.id] = a; return a;
}
const raizDrive = new Carpeta('Mi unidad');
const hojasCreadas = [];
const ctx = {
  console,
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ss,
    flush: () => {},
    BorderStyle: { SOLID: 'solid' },
    create: nombre => {
      const hs = [new Hoja('Hoja 1')];
      const nuevo = { nombre, getSheets: () => hs, insertSheet: n => { const h = new Hoja(n); hs.push(h); return h; }, setActiveSheet() {},
        getSheetByName: n => hs.find(h => (h.n || h.getName()) === n) };
      const arch = nuevoArchivo(nombre); nuevo.getId = () => arch.id; nuevo.archivo = arch;
      hojasCreadas.push(nuevo); return nuevo;
    }
  },
  Charts: { ChartType: { PIE: 'PIE', COLUMN: 'COLUMN', BAR: 'BAR' } },
  UrlFetchApp: { fetch: url => { ctx.ultimaExportacion = url; return { getResponseCode: () => 200, getBlob: () => ({ setName(n) { this.n = n; return this; } }) }; } },
  Utilities: {
    getUuid: () => require('crypto').randomUUID(),
    formatDate: (d, tz, f) => {
      const p = n => String(n).padStart(2, '0');
      const s = d.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }); // yyyy-mm-dd hh:mm:ss
      const [fe, ho] = s.split(' ');
      if (f === 'yyyy-MM-dd') return fe;
      if (f === 'yyyy-MM') return fe.slice(0, 7);
      if (f === 'MMMM yyyy') return fe.slice(0, 7);
      return fe + 'T' + ho.slice(0, 5);
    }
  },
  DriveApp: {
    getFileById: id => archivosPorId[id] || { getParents: () => ({ hasNext: () => false }) },
    getRootFolder: () => raizDrive,
    getFolderById: id => { if (!carpetasPorId[id]) throw new Error('no existe'); return carpetasPorId[id]; }
  },
  CalendarApp: { getCalendarById: () => cal, createCalendar: () => cal, Color: { RED: 'r' } },
  ScriptApp: { getOAuthToken: () => 'TOKEN', getProjectTriggers: () => [], newTrigger: () => { const t = new Proxy({}, { get: () => () => t }); return t; } },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'yo@x.com' }), getActiveUser: () => ({ getEmail: () => 'yo@x.com' }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
  MailApp: { sendEmail: o => { ctx.correo = o; } }
};
vm.createContext(ctx);
vm.runInContext(codigo, ctx);
const run = c => vm.runInContext(c, ctx);

run('instalar()');
const ok = (c, m) => { if (!c) { console.error('FALLO: ' + m); process.exitCode = 1; } else console.log('ok  ' + m); };

// Bandeja: archivo válido
function archivo(nombre, obj, duenio = 'yo@x.com', mime = 'application/json') {
  const a = { nombre, trashed: false, getName() { return this.nombre; }, setName(n) { this.nombre = n; }, getId: () => nombre,
    getOwner: () => ({ getEmail: () => duenio }), getSize: () => 100, getMimeType: () => mime,
    getBlob: () => ({ getDataAsString: () => JSON.stringify(obj) }), setTrashed(v) { this.trashed = v; } };
  archivosBandeja.push(a); return a;
}
const hoy = new Date(); const iso = d => d.toISOString().slice(0, 10);
const en = n => iso(new Date(hoy.getTime() + n * 86400000));
const a1 = archivo('lote1.json', { v: 1, operaciones: [
  { op: 'fijo', nombre: 'Spotify', monto: 17900, cadaMeses: 1, proximoPago: en(10), categoria: 'Suscripciones' },
  { op: 'fijo', nombre: 'Plan celular', monto: '45.000', proximoPago: en(20), categoria: 'Celular e internet' },
  { op: 'fijo', nombre: 'Gimnasio', monto: 89000, categoria: 'Cuidado personal', autoRegistrar: false },
  { op: 'fijo', nombre: 'Almacenamiento en la nube', categoria: 'Suscripciones' },
  { op: 'movimiento', tipo: 'ingreso', fecha: en(-3), monto: 2500000, descripcion: 'Pago proyecto', categoria: 'Freelance' },
  { op: 'movimiento', tipo: 'Gasto', fecha: en(-1), monto: '$35.000', descripcion: 'Almuerzo', categoria: 'Restaurantes', medioPago: 'Efectivo' },
  { op: 'movimiento', tipo: 'Gasto', fecha: en(-1), monto: 9000, descripcion: '=HYPERLINK("x")', categoria: 'Snacks' },
  { op: 'meta', nombre: 'Viaje', objetivo: 3000000, fechaLimite: en(200) },
  { op: 'movimiento', tipo: 'AporteMeta', fecha: en(-1), monto: 250000, descripcion: 'Aporte', referencia: 'viaje' }
] });
const a2 = archivo('malo.json', { v: 1, operaciones: [{ op: 'movimiento', tipo: 'Gasto', fecha: '2026-02-30', monto: 1, descripcion: 'x' }] });
const a3 = archivo('ajeno.json', { v: 1, operaciones: [] }, 'otro@x.com');
const a4 = archivo('doc', { v: 1 }, 'yo@x.com', 'application/vnd.google-apps.document');
run('procesarBandeja()');
ok(a1.trashed, 'lote válido procesado y enviado a papelera');
ok(a2.nombre.startsWith('ERROR') && !a2.trashed, 'fecha inválida rechazada: ' + a2.nombre);
ok(a3.nombre.startsWith('RECHAZADO'), 'archivo de otro dueño rechazado');
ok(a4.nombre.startsWith('ERROR'), 'Google Doc rechazado');
const desc = hojas.Movimientos.d.map(f => f[3]);
ok(desc.includes("'=HYPERLINK(\"x\")"), 'fórmula neutralizada');
ok(hojas.Categorias.d.some(f => f[0] === 'Snacks' && f[1] === ''), 'categoría nueva queda sin clasificar');

const datos = run('datos_()');
ok(datos.movimientos.length === 4, 'movimientos: ' + datos.movimientos.length);
ok(datos.movimientos.find(m => m.categoria === 'Snacks').bolsillo === 'Sin clasificar', 'bolsillo sin clasificar');
ok(datos.movimientos.find(m => m.tipo === 'AporteMeta').bolsillo === 'Metas', 'aporte va a Metas');
ok(datos.metas[0].aportado === 250000, 'aportado a meta');
ok(datos.fijos.length === 4 && datos.fijos.find(f => f.nombre === 'Plan celular').monto === 45000, 'fijos y monto con puntos');
ok(!('CarpetaBandejaId' in datos.config), 'IDs internos no se exponen a la web');

const vivos = eventos.filter(e => !e.borrado);
ok(vivos.length >= 4, 'eventos de calendario creados: ' + vivos.length);
ok(vivos.every(e => e.avisos.join() === '4320,2880,1440,1200,900' && e.inicio.getHours() === 9), 'avisos 3d/2d/1d×3 a las 9:00');

// Edición: cambia monto → evento rehecho
run(`aplicarOperaciones_([{op:'fijo', nombre:'spotify', monto: 19900}], 'web'); sincronizarCalendario();`);
const yt = eventos.filter(e => !e.borrado && e.titulo.includes('Spotify'));
ok(yt.length >= 2 && yt.every(e => e.titulo.includes('19.900')), 'cambio de monto actualiza el calendario: ' + yt[0].titulo);
// Desactivar → eventos eliminados
run(`aplicarOperaciones_([{op:'fijo', nombre:'Plan celular', activo: false}], 'web'); sincronizarCalendario();`);
ok(!eventos.some(e => !e.borrado && e.titulo.includes('celular')), 'fijo inactivo sin eventos');

// Presupuesto
let err = '';
try { run(`aplicarOperaciones_([{op:'presupuesto', vigenteDesde:'2026-11', items:[{bolsillo:'Ahorro',porcentaje:50},{bolsillo:'Gustos',porcentaje:40}]}],'web')`); } catch (e) { err = e.message; }
ok(/suman 90/.test(err), 'presupuesto que no suma 100 rechazado');
run(`aplicarOperaciones_([{op:'presupuesto', vigenteDesde:'2026-11', items:[{bolsillo:'Ahorro',porcentaje:25},{bolsillo:'Ahorro',subdivision:'Fondo',porcentaje:60},{bolsillo:'Ahorro',subdivision:'Inversión',porcentaje:40},{bolsillo:'Gastos fijos',porcentaje:35},{bolsillo:'Gustos',porcentaje:30},{bolsillo:'Metas',porcentaje:10}]}],'web')`);
run(`aplicarOperaciones_([{op:'presupuesto', vigenteDesde:'2026-11', items:[{bolsillo:'Ahorro',porcentaje:30},{bolsillo:'Gastos fijos',porcentaje:30},{bolsillo:'Gustos',porcentaje:30},{bolsillo:'Metas',porcentaje:10}]}],'web')`);
const p = run('datos_()').presupuesto;
ok(p.filter(x => x.vigenteDesde === '2026-11').length === 4, 'misma vigencia reemplazada, no duplicada');
ok(p.filter(x => x.vigenteDesde !== '2026-11').length === 4, 'versión anterior conservada');

// Deuda: 1.000.000 al 24% EA, cuota 100.000
run(`aplicarOperaciones_([{op:'deuda', nombre:'Tarjeta', saldoInicial:1000000, tasaEA:24, cuota:100000, fechaInicio:'${en(0)}'}],'web')`);
const d = run('datos_()').deudas[0].estado;
ok(d.mesesRestantes === 12 && d.interesesFuturos > 100000 && d.interesesFuturos < 120000, 'meses para pagar deuda: ' + d.mesesRestantes + ', intereses ' + d.interesesFuturos);

// Fecha pasada al guardar un fijo: se mueve al siguiente cobro y NO registra pagos atrasados
const movsAntes = run('datos_()').movimientos.length;
const msgPasada = run(`aplicarOperaciones_([{op:'fijo', nombre:'Netflix', monto:20000, proximoPago:'${en(-140)}'}],'web')`)[0];
const tras = run('datos_()');
ok(tras.movimientos.length === movsAntes, 'fecha pasada no crea pagos atrasados');
ok(tras.fijos.find(f => f.nombre === 'Netflix').proximoPago >= en(0) && /ya pasó/.test(msgPasada), 'fecha pasada ajustada al próximo cobro: ' + msgPasada);

// Fijo cuyo cobro llegó (la tarea diaria lo registra una sola vez aunque se repita)
run(`(function(){ var f = leer_('Fijos').filter(function(x){return x.Nombre==='Netflix';})[0];
  hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('ProximoPago') + 1).setValue(parsearFecha_('${en(-1)}')); })()`);
run('avanzarFijos_()');
run(`(function(){ var f = leer_('Fijos').filter(function(x){return x.Nombre==='Netflix';})[0];
  hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('ProximoPago') + 1).setValue(parsearFecha_('${en(-1)}')); })()`);
run('avanzarFijos_()');
const nf = run('datos_()');
ok(nf.movimientos.filter(m => m.descripcion === 'Pago fijo: Netflix' && m.fecha === en(-1)).length === 1, 'autoregistro sin duplicados');
ok(nf.movimientos.some(m => m.descripcion === 'Pago fijo: Netflix' && m.fecha === en(-1)), 'pago fijo autoregistrado');
ok(nf.fijos.find(f => f.nombre === 'Netflix').proximoPago > en(0), 'próximo pago avanzado: ' + nf.fijos.find(f => f.nombre === 'Netflix').proximoPago);

// Historial de cambios de fijos
run(`aplicarOperaciones_([{op:'fijo', nombre:'Netflix', monto:24900, observacion:'Subió por IVA'}],'chat')`);
let hf = run('datos_()').fijos.find(f => f.nombre === 'Netflix').historial;
ok(hf[0].campo === 'Monto' && hf[0].antes === '20000' && hf[0].despues === '24900' && hf[0].observacion === 'Subió por IVA', 'cambio de precio con observación en historial');
ok(hf.some(h => h.campo === 'Creado'), 'creación registrada en historial');
const nHist = hf.length;
run(`aplicarOperaciones_([{op:'fijo', nombre:'Netflix', monto:24900}],'web')`);
ok(run('datos_()').fijos.find(f => f.nombre === 'Netflix').historial.length === nHist, 'guardar sin cambios no agrega historial');
run(`aplicarOperaciones_([{op:'fijo', nombre:'Netflix', observacion:'Revisar plan familiar'}],'web')`);
hf = run('datos_()').fijos.find(f => f.nombre === 'Netflix').historial;
ok(hf[0].campo === 'Nota' && hf[0].observacion === 'Revisar plan familiar', 'observación sola queda como nota');
// Edición manual en la hoja
run(`(function(){ var f = leer_('Fijos').filter(function(x){return x.Nombre==='Netflix';})[0];
  var col = HOJAS.Fijos.indexOf('Monto') + 1; var h = hoja_('Fijos');
  h.getRange(f._fila, col).setValue(26900);
  alEditar({ range: h.getRange(f._fila, col), oldValue: 24900, value: 26900 }); })()`);
hf = run('datos_()').fijos.find(f => f.nombre === 'Netflix').historial;
ok(hf[0].campo === 'Monto' && hf[0].despues === '26900' && hf[0].origen === 'hoja', 'edición manual en la hoja queda en historial');

// Anular
const idMov = nf.movimientos[0].id;
run(`aplicarOperaciones_([{op:'anular', id:'${idMov}'}],'web')`);
ok(!run('datos_()').movimientos.some(m => m.id === idMov), 'movimiento anulado no cuenta');

// sumarMeses_ con día 31
const s = run(`[fmtFecha_(sumarMeses_(parsearFecha_('2026-01-31'),1,31)), fmtFecha_(sumarMeses_(parsearFecha_('2026-02-28'),1,31))]`);
ok(s[0] === '2026-02-28' && s[1] === '2026-03-31', 'día 31 se conserva: ' + s);

// Saldos: fondos, reservas y cuentas
run(`aplicarOperaciones_([
  {op:'saldo', nombre:'Fondo de emergencia', saldo:800000, tipo:'fondo', ubicacion:'Banco'},
  {op:'saldo', nombre:'Reserva suscripciones', saldo:'120.000', tipo:'Reserva'}],'chat')`);
let sal = run('datos_()').saldos;
ok(sal.length === 2 && sal.find(x => x.nombre === 'Fondo de emergencia').saldo === 800000 && sal.find(x => x.tipo === 'Reserva').saldo === 120000, 'saldos creados');
run(`aplicarOperaciones_([{op:'saldo', nombre:'fondo de emergencia', ajuste:'+50000', motivo:'Ahorro de noviembre'}],'web')`);
sal = run('datos_()').saldos;
ok(sal.find(x => x.nombre === 'Fondo de emergencia').saldo === 850000 && sal.find(x => x.nombre === 'Fondo de emergencia').historial[0].motivo === 'Ahorro de noviembre', 'ajuste de saldo con historial');
let errSal = '';
try { run(`aplicarOperaciones_([{op:'saldo', nombre:'Fondo de emergencia', ajuste:'-999999'}],'web')`); } catch (e) { errSal = e.message; }
ok(/negativo/.test(errSal), 'un saldo no puede quedar negativo');
// Movimiento pagado desde un saldo y su anulación
const msgMovSal = run(`aplicarOperaciones_([{op:'movimiento', tipo:'Gasto', fecha:'${en(0)}', monto:17900, descripcion:'Spotify', categoria:'Suscripciones', saldo:'Reserva suscripciones'}],'chat')`)[0];
ok(run('datos_()').saldos.find(x => x.tipo === 'Reserva').saldo === 102100 && /queda en/.test(msgMovSal), 'gasto descuenta del saldo vinculado');
const idMovSal = /\((MOV-[A-Z0-9]+)\)/.exec(msgMovSal)[1];
run(`aplicarOperaciones_([{op:'anular', id:'${idMovSal}'}],'web')`);
ok(run('datos_()').saldos.find(x => x.tipo === 'Reserva').saldo === 120000, 'anular devuelve el dinero al saldo');
const msgDoble = run(`aplicarOperaciones_([{op:'anular', id:'${idMovSal}'}],'web')`)[0];
ok(/ya estaba anulado/.test(msgDoble) && run('datos_()').saldos.find(x => x.tipo === 'Reserva').saldo === 120000, 'anular dos veces no duplica la devolución');
let errNoExiste = '';
try { run(`aplicarOperaciones_([{op:'movimiento', tipo:'Gasto', fecha:'${en(0)}', monto:1000, descripcion:'x', saldo:'Inventado'}],'web')`); } catch (e) { errNoExiste = e.message; }
ok(/no existe/.test(errNoExiste), 'saldo inexistente rechazado');
// Fijo con monto puntual y pago desde la reserva
run(`aplicarOperaciones_([{op:'fijo', nombre:'Plan celular', activo:true, monto:45000, montoProximo:60000, pagarDesde:'Reserva suscripciones', proximoPago:'${en(5)}'}],'web'); sincronizarCalendario();`);
const evPlan = eventos.filter(e => !e.borrado && e.titulo.includes('Plan celular')).sort((a, b) => a.inicio - b.inicio);
ok(evPlan[0].titulo.includes('60.000') && (!evPlan[1] || evPlan[1].titulo.includes('45.000')), 'calendario: monto puntual solo en el próximo cobro');
run(`(function(){ var f = leer_('Fijos').filter(function(x){return x.Nombre==='Plan celular';})[0];
  hoja_('Fijos').getRange(f._fila, HOJAS.Fijos.indexOf('ProximoPago') + 1).setValue(parsearFecha_('${en(0)}')); })()`);
run('avanzarFijos_()');
const dPlan = run('datos_()');
const pagoPlan = dPlan.movimientos.find(m => m.descripcion === 'Pago fijo: Plan celular' && m.fecha === en(0));
ok(pagoPlan && pagoPlan.monto === 60000 && pagoPlan.saldo === 'Reserva suscripciones', 'autoregistro usa el monto puntual y el saldo');
ok(dPlan.saldos.find(x => x.tipo === 'Reserva').saldo === 60000, 'reserva descontada por el pago automático');
ok(dPlan.fijos.find(f => f.nombre === 'Plan celular').montoProximo === 0, 'monto puntual se limpia tras usarse');
// Deuda con día de pago → recordatorio en el calendario
run(`aplicarOperaciones_([{op:'deuda', nombre:'Tarjeta de crédito', saldoInicial:900000, tasaEA:0, cuota:900000, diaPago:${+en(10).slice(8)}, fechaInicio:'${en(0)}'}],'chat'); sincronizarCalendario();`);
ok(eventos.some(e => !e.borrado && e.titulo === 'Pagar Tarjeta de crédito – $900.000' && e.avisos.length === 5), 'deuda con recordatorio en el calendario');
// Migración desde el esquema 1 (sin columnas nuevas)
run(`(function(){ var h = hoja_('Fijos'); h.getRange(1, 13).setValue(''); h.getRange(1, 14).setValue(''); guardarConfig_('VersionEsquema', 1); asegurarEsquema_(); })()`);
ok(run(`hoja_('Fijos').getRange(1, 1, 1, 14).getValues()[0].join('|')`) === run(`HOJAS.Fijos.join('|')`) && run(`leerConfig_('VersionEsquema')`) == run('VERSION_ESQUEMA'), 'migración agrega columnas nuevas sin borrar datos');
// Deuda vinculada a una reserva
run(`aplicarOperaciones_([{op:'saldo', nombre:'Reserva tarjeta', tipo:'Reserva', saldo:500000},
  {op:'deuda', nombre:'Tarjeta de crédito', reserva:'Reserva tarjeta'}],'chat')`);
const deu = run('datos_()').deudas.find(d => d.nombre === 'Tarjeta de crédito');
ok(deu.reserva === 'Reserva tarjeta' && deu.estado.saldo === 900000, 'deuda vinculada a su reserva');
run(`aplicarOperaciones_([{op:'movimiento', tipo:'PagoDeuda', fecha:'${en(0)}', monto:500000, descripcion:'Abono tarjeta', referencia:'Tarjeta de crédito', saldo:'Reserva tarjeta'}],'web')`);
const dd = run('datos_()');
ok(dd.deudas.find(d => d.nombre === 'Tarjeta de crédito').estado.saldo === 400000 && dd.saldos.find(x => x.nombre === 'Reserva tarjeta').saldo === 0, 'pago desde la reserva baja la deuda y la reserva');
let errRes = '';
try { run(`aplicarOperaciones_([{op:'deuda', nombre:'Tarjeta de crédito', reserva:'No existe'}],'web')`); } catch (e) { errRes = e.message; }
ok(/no existe/.test(errRes), 'reserva inexistente rechazada en deuda');

// Dinero apartado y reparto en sobres
run(`aplicarOperaciones_([
  {op:'saldo', nombre:'T Ahorro', tipo:'Fondo', saldo:0, bolsillo:'Ahorro', reparto:100},
  {op:'saldo', nombre:'T Fijos', tipo:'Reserva', saldo:0, bolsillo:'Gastos fijos', reparto:100},
  {op:'saldo', nombre:'T Gustos', tipo:'Reserva', saldo:0, bolsillo:'Gustos', reparto:100},
  {op:'saldo', nombre:'T Viaje', tipo:'Fondo', saldo:0, bolsillo:'Metas', reparto:50},
  {op:'saldo', nombre:'T Pasajes', tipo:'Fondo', saldo:0, bolsillo:'Metas', reparto:50},
  {op:'movimiento', tipo:'Ingreso', fecha:'2027-03-05', monto:1000000, descripcion:'Ingreso prueba', categoria:'Freelance'}],'chat')`);
const pl = run(`planReparto_('2027-03')`);
const lin = b => pl.lineas.find(l => l.bolsillo === b);
const enSobre = (b, n) => (lin(b).sobres.find(x => x.saldo === n) || {}).monto || 0;
const pct = b => lin(b).porcentaje;
ok(pl.porRepartir === 1000000, 'reparto: todo el ingreso del mes está por repartir');
ok(enSobre('Ahorro', 'T Ahorro') === 10000 * pct('Ahorro'), 'reparto: ahorro al fondo según su %');
ok(enSobre('Metas', 'T Viaje') === enSobre('Metas', 'T Pasajes') && enSobre('Metas', 'T Viaje') * 2 === 10000 * pct('Metas'), 'reparto: metas dividido 50/50');
ok(lin('Gastos fijos').sobres.reduce((t, x) => t + x.monto, 0) === 10000 * pct('Gastos fijos'), 'reparto: gastos fijos completos en su sobre');
ok(pl.lineas.reduce((t, l) => t + l.sobres.reduce((u, x) => u + x.monto, 0), 0) === 1000000, 'reparto: se reparte exactamente el ingreso');
run(`aplicarOperaciones_([{op:'reparto', fecha:'2027-03-05', auto:true}],'web')`);
let dR = run('datos_()');
const salR = n => dR.saldos.find(x => x.nombre === n).saldo;
ok(salR('T Gustos') === 10000 * pct('Gustos') && run(`planReparto_('2027-03')`).porRepartir === 0, 'reparto aplicado: sobres cargados y nada pendiente');
ok(dR.movimientos.filter(m => m.tipo === 'Apartado' && m.fecha === '2027-03-05').every(m => m.cuenta), 'dinero apartado cuenta para su bolsillo');
// Gasto automático desde el sobre: no cuenta otra vez
const usoGustosAntes = dR.movimientos.filter(m => m.fecha.startsWith('2027-03') && m.cuenta && m.bolsillo === 'Gustos').reduce((t, m) => t + m.monto, 0);
const msgG = run(`aplicarOperaciones_([{op:'movimiento', tipo:'Gasto', fecha:'2027-03-06', monto:20000, descripcion:'Cena', categoria:'Restaurantes'}],'chat')`)[0];
dR = run('datos_()');
const cena = dR.movimientos.find(m => m.descripcion === 'Cena');
ok(cena.saldo === 'T Gustos' && !cena.cuenta && salR('T Gustos') === 10000 * pct('Gustos') - 20000, 'gasto sale solo del sobre de su bolsillo: ' + msgG);
ok(dR.movimientos.filter(m => m.fecha.startsWith('2027-03') && m.cuenta && m.bolsillo === 'Gustos').reduce((t, m) => t + m.monto, 0) === usoGustosAntes, 'pagar desde el sobre no cuenta dos veces');
const msgGrande = run(`aplicarOperaciones_([{op:'movimiento', tipo:'Gasto', fecha:'2027-03-07', monto:99999999, descripcion:'Compra grande', categoria:'Compras'}],'chat')`)[0];
dR = run('datos_()');
ok(/no alcanzaba/.test(msgGrande) && dR.movimientos.find(m => m.descripcion === 'Compra grande').cuenta, 'si el sobre no alcanza, queda como gasto directo con aviso');
run(`aplicarOperaciones_([{op:'movimiento', tipo:'Gasto', fecha:'2027-03-07', monto:5000, descripcion:'Directo', categoria:'Restaurantes', saldo:''}],'chat')`);
ok(run('datos_()').movimientos.find(m => m.descripcion === 'Directo').saldo === '', 'saldo vacío = gasto directo a propósito');
let errAp = '';
try { run(`aplicarOperaciones_([{op:'movimiento', tipo:'Dinero apartado', fecha:'2027-03-07', monto:1000, descripcion:'x'}],'chat')`); } catch (e) { errAp = e.message; }
ok(/sobre/.test(errAp), 'dinero apartado exige sobre (alias "Dinero apartado" reconocido)');
// Obligaciones próximas: la deuda con reserva insuficiente aparece con lo que falta
const obl = run('datos_()').obligaciones;
const tarjeta = obl.find(o => o.nombre === 'Tarjeta de crédito');
ok(tarjeta && tarjeta.sobre === 'Reserva tarjeta' && tarjeta.falta === tarjeta.monto - Math.min(tarjeta.monto, run('datos_()').saldos.find(x => x.nombre === 'Reserva tarjeta').saldo), 'obligaciones: la tarjeta muestra lo que falta en su reserva');

// Dinero pendiente por recibir: cubre el pago en el plan sin ser saldo real
run(`aplicarOperaciones_([{op:'saldo', nombre:'Reserva tarjeta', bolsillo:'Gastos fijos', reparto:0, porRecibir:'1.000.000', motivo:'Aporte de tercero prometido'}],'chat')`);
const dPend = run('datos_()');
const tPend = dPend.obligaciones.find(o => o.nombre === 'Tarjeta de crédito');
ok(tPend.falta === 0 && tPend.porRecibir > 0, 'pendiente por recibir cubre la deuda en el plan');
ok(dPend.saldos.find(x => x.nombre === 'Reserva tarjeta').saldo === 0 && dPend.saldos.find(x => x.nombre === 'Reserva tarjeta').porRecibir === 1000000, 'pendiente por recibir no suma al saldo real');
ok(dPend.saldos.find(x => x.nombre === 'Reserva tarjeta').historial[0].motivo.startsWith('Pendiente por recibir'), 'pendiente por recibir queda en el historial');
run(`aplicarOperaciones_([{op:'saldo', nombre:'Reserva tarjeta', ajuste:'+1000000', porRecibir:0, motivo:'Recibido aporte de tercero'}],'chat')`);
const sRec = run('datos_()').saldos.find(x => x.nombre === 'Reserva tarjeta');
ok(sRec.saldo === 1000000 && sRec.porRecibir === 0, 'al recibirlo: sube el saldo y se limpia lo pendiente');

// Informe mensual en Excel
const mesInf = en(0).slice(0, 7);
run(`aplicarOperaciones_([
  {op:'movimiento', tipo:'Ingreso', fecha:'${en(0)}', monto:2000000, descripcion:'Pago cliente', categoria:'Freelance'},
  {op:'movimiento', tipo:'Gasto', fecha:'${en(0)}', monto:80000, descripcion:'=HYPERLINK("malo")', categoria:'Restaurantes', medioPago:'Nequi'}],'chat')`);
const datosInf = run('datos_()');
const r = run(`calcularInforme_(datos_(), '${mesInf}')`);
const salidasEsperadas = datosInf.movimientos.filter(m => m.fecha.slice(0, 7) === mesInf && (m.tipo === 'Gasto' || m.tipo === 'PagoDeuda')).reduce((a, m) => a + m.monto, 0);
ok(r.ingresos === 2000000 && r.salidas === salidasEsperadas, 'informe: totales del mes (' + r.salidas + ')');
ok(r.dias.length >= 28 && r.dias.reduce((a, d) => a + d.salidas, 0) === r.salidas, 'informe: salidas por día cuadran');
ok(r.categorias[0].total >= r.categorias[r.categorias.length - 1].total, 'informe: categorías ordenadas');
const url1 = run(`generarInforme_('${mesInf}')`);
const pInf = mesInf.split('-');
const carpInformes = raizDrive.hijas.find(c => c.nombre === 'Informes');
const carpMes = carpInformes && carpInformes.hijas.find(c => c.nombre === pInf[0]).hijas[0];
ok(carpMes && /^\d\d - [A-Z][a-z]+$/.test(carpMes.nombre), 'informe: carpeta Informes/' + pInf[0] + '/' + (carpMes && carpMes.nombre));
ok(carpMes.archivos.some(a => a.nombre === 'Informe financiero ' + mesInf + '.xlsx' && !a.trashed) && /docs\.google\.com\/spreadsheets\/d\/.+\/export\?format=xlsx/.test(ctx.ultimaExportacion), 'informe: Excel guardado en la carpeta del mes');
const libro = hojasCreadas[hojasCreadas.length - 1];
ok(libro.archivo.trashed, 'informe: copia de trabajo de Google Sheets eliminada (formato xlsx)');
const dash = libro.getSheets()[0];
ok(dash.n === 'Dashboard' && (dash.graficas || []).length >= 4, 'informe: dashboard con ' + (dash.graficas || []).length + ' gráficas');
const hojaMovs = libro.getSheetByName('Movimientos');
ok(hojaMovs.d.some(f => f[2] === "'=HYPERLINK(\"malo\")") || hojaMovs.d.some(f => String(f[2]).startsWith("'")), 'informe: textos con = no se convierten en fórmula');
run(`generarInforme_('${mesInf}')`);
ok(carpMes.archivos.filter(a => a.nombre.endsWith('.xlsx') && !a.trashed).length === 1, 'informe: regenerar reemplaza el anterior');
ok(run(`urlInforme_('${mesInf}')`).startsWith('https://'), 'informe: el correo puede enlazarlo');
// Gráficas: series con nombre (encabezados) y sin encimarse
const graf = dash.graficas;
ok(graf.every(g => g.rangos.length === 1), 'informe: cada gráfica usa un solo rango contiguo (nombres de serie reales)');
const posiciones = graf.map(g => ({ fila: g.pos[0], col: g.pos[1], ancho: g.width, alto: g.height }));
const anchoCol = c => c === 1 ? 210 : c === 2 ? 160 : c === 3 ? 30 : 100;
const xDe = col => { let x = 0; for (let c = 1; c < col; c++) x += anchoCol(c); return x; };
const cajas = posiciones.map(p => ({ x1: xDe(p.col), x2: xDe(p.col) + p.ancho, y1: (p.fila - 1) * 21, y2: (p.fila - 1) * 21 + p.alto }));
let encimadas = 0;
cajas.forEach((a, i) => cajas.forEach((b, j) => { if (i < j && a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2) encimadas++; }));
ok(encimadas === 0, 'informe: ninguna gráfica se encima con otra');
ok(cajas.every(c => c.y1 >= 14 * 21 || c.x1 >= 400), 'informe: las gráficas no tapan los indicadores');
// Rango de meses y año completo
const mesAnt = run(`sumarMesClave_('${mesInf}', -2)`);
const rr = run(`calcularInforme_(datos_(), '${mesAnt}', '${mesInf}')`);
ok(rr.tipo === 'rango' && rr.porMes.length === 3 && rr.porMes.reduce((a, m) => a + m.salidas, 0) === rr.salidas, 'informe por rango: ' + rr.titulo + ' (por mes cuadra)');
ok(run(`periodoInforme_('${mesInf}', '${mesAnt}').desde`) === mesAnt, 'informe por rango: acepta el rango al revés');
const anio = mesInf.slice(0, 4);
const pa = run(`periodoInforme_('${anio}-01', '${anio}-12')`);
ok(pa.tipo === 'anual' && pa.archivo === 'Informe financiero ' + anio + ' (anual)', 'informe anual: ' + pa.archivo);
run(`generarInforme_('${anio}-01', '${anio}-12')`);
const carpAnio = carpInformes.hijas.find(c => c.nombre === anio);
ok(carpAnio.archivos.some(a => a.nombre === 'Informe financiero ' + anio + ' (anual).xlsx' && !a.trashed), 'informe anual guardado en Informes/' + anio);
const libroAnual = hojasCreadas[hojasCreadas.length - 1];
ok(libroAnual.getSheetByName('Por mes') && !libroAnual.getSheetByName('Por día'), 'informe anual: pestaña Por mes en lugar de Por día');
run(`generarInforme_('${mesAnt}', '${mesInf}')`);
ok(carpAnio.hijas.some(c => c.nombre === 'Rangos' && c.archivos.some(a => a.nombre.endsWith('.xlsx'))), 'informe por rango guardado en Informes/' + anio + '/Rangos');
let errRango = '';
try { run(`periodoInforme_('2020-01', '2026-12')`); } catch (e) { errRango = e.message; }
ok(/máximo/.test(errRango), 'informe: rango de más de 36 meses rechazado');
ok(!('CarpetaInformesId' in run('datos_()').config), 'informe: id de carpeta no se expone a la web');

run('resumenMensual()');
ok(ctx.correo && ctx.correo.to === 'yo@x.com', 'resumen mensual enviado solo al dueño');

// Datos de muestra (ficticios) para la prueba visual
if (process.argv[2]) {
  const salida = run('datos_()');
  salida.__plan = run(`(function(){ var a = leer_('Movimientos'); return planReparto_(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM')); })()`);
  fs.writeFileSync(process.argv[2], JSON.stringify(salida));
}
if (!process.exitCode) console.log('\nTodas las pruebas pasaron.');
