/*
 * Simulación en el navegador de los servicios de Google que usa el backend (Apps Script).
 * Permite ejecutar los mismos archivos .gs de la app real dentro del navegador:
 * la "hoja de cálculo" vive en memoria y se guarda en localStorage del visitante.
 * No se conecta a ningún servicio de Google ni envía datos a ningún servidor.
 */
(function (global) {
  'use strict';

  var CLAVE_GUARDADO = 'finanzas-demo-v1';

  function colIdx(letra) { return letra.charCodeAt(0) - 64; }

  function Rango(h, r, c, nr, nc) { this.h = h; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  Rango.prototype = {
    getValues: function () {
      var o = [];
      for (var i = 0; i < this.nr; i++) { var f = []; for (var j = 0; j < this.nc; j++) f.push(this.h.get(this.r + i, this.c + j)); o.push(f); }
      return o;
    },
    setValues: function (v) { var s = this; v.forEach(function (f, i) { f.forEach(function (x, j) { s.h.set(s.r + i, s.c + j, x); }); }); return this; },
    setValue: function (x) { this.h.set(this.r, this.c, x); return this; },
    getValue: function () { return this.h.get(this.r, this.c); },
    getSheet: function () { return this.h; },
    getRow: function () { return this.r; },
    getColumn: function () { return this.c; },
    getNumRows: function () { return this.nr; },
    getNumColumns: function () { return this.nc; }
  };
  // Formato visual: no aplica en memoria.
  ['setNumberFormat', 'setFontWeight', 'setFontSize', 'setFontColor', 'setHorizontalAlignment', 'setBorder', 'setBackground']
    .forEach(function (m) { Rango.prototype[m] = function () { return this; }; });

  function Hoja(nombre, datos) { this.n = nombre; this.d = datos || []; }
  Hoja.prototype = {
    getName: function () { return this.n; },
    setName: function (n) { this.n = n; return this; },
    get: function (r, c) { var v = (this.d[r - 1] || [])[c - 1]; return v === undefined || v === null ? '' : v; },
    set: function (r, c, v) { while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = v; },
    getLastRow: function () {
      for (var i = this.d.length; i > 0; i--) if ((this.d[i - 1] || []).some(function (v) { return v !== '' && v !== undefined && v !== null; })) return i;
      return 0;
    },
    getLastColumn: function () { return Math.max.apply(null, [0].concat(this.d.map(function (f) { return f.length; }))); },
    getRange: function (r, c, nr, nc) {
      if (typeof r === 'string') {
        var m = /^([A-Z])(\d+)?(?::[A-Z])?$/.exec(r);
        return m[2] ? new Rango(this, +m[2], colIdx(m[1]), 1, 1) : new Rango(this, 1, colIdx(m[1]), 1000, 1);
      }
      return new Rango(this, r, c, nr || 1, nc || 1);
    },
    appendRow: function (f) { var r = this.getLastRow() + 1, s = this; f.forEach(function (v, j) { s.set(r, j + 1, v); }); },
    deleteRow: function (r) { this.d.splice(r - 1, 1); },
    insertChart: function () {},
    newChart: function () { var b = new Proxy({}, { get: function (_, k) { return k === 'build' ? function () { return {}; } : function () { return b; }; } }); return b; },
    setColumnWidth: function () {}, setHiddenGridlines: function () {}, autoResizeColumns: function () {},
    hideSheet: function () {}, setFrozenRows: function () {}
  };

  var hojas = {};
  var ss = {
    getSheetByName: function (n) { return hojas[n] || null; },
    insertSheet: function (n) { return (hojas[n] = new Hoja(n)); },
    getSheets: function () { return Object.keys(hojas).map(function (k) { return hojas[k]; }); },
    deleteSheet: function (h) { delete hojas[h.getName()]; },
    getId: function () { return 'DEMO'; }
  };

  // ── Guardado en localStorage (las fechas se guardan como {$d: milisegundos}) ──
  function exportar() {
    var o = {};
    Object.keys(hojas).forEach(function (k) { o[k] = hojas[k].d; });
    return JSON.stringify(o, function (k, v) { var crudo = this[k]; return crudo instanceof Date ? { $d: crudo.getTime() } : v; });
  }
  function importar(texto) {
    var o = JSON.parse(texto, function (k, v) { return v && typeof v === 'object' && typeof v.$d === 'number' ? new Date(v.$d) : v; });
    Object.keys(hojas).forEach(function (k) { delete hojas[k]; });
    Object.keys(o).forEach(function (k) { hojas[k] = new Hoja(k, o[k]); });
  }
  function guardar() { try { localStorage.setItem(CLAVE_GUARDADO, exportar()); } catch (e) { /* modo privado: solo en memoria */ } }
  function cargarGuardado() {
    try { var t = localStorage.getItem(CLAVE_GUARDADO); if (t) { importar(t); return true; } } catch (e) { /* datos corruptos o sin acceso */ }
    return false;
  }
  function borrarGuardado() { try { localStorage.removeItem(CLAVE_GUARDADO); } catch (e) { /* sin acceso */ } }

  // ── Calendario y Drive simulados (solo en memoria) ──
  var eventos = [];
  var calendario = {
    getId: function () { return 'CALENDARIO-DEMO'; },
    getEvents: function (a, b) { return eventos.filter(function (e) { return !e.borrado && e.inicio >= a && e.inicio <= b; }); },
    createEvent: function (titulo, inicio) {
      var e = {
        titulo: titulo, inicio: inicio, avisos: [], tags: {},
        removeAllReminders: function () { this.avisos = []; }, addPopupReminder: function (m) { this.avisos.push(m); },
        setTag: function (k, v) { this.tags[k] = v; }, getTag: function (k) { return this.tags[k]; },
        deleteEvent: function () { this.borrado = true; }
      };
      eventos.push(e); return e;
    }
  };
  var sigId = 1, carpetas = {};
  function iterador(l) { var i = 0; return { hasNext: function () { return i < l.length; }, next: function () { return l[i++]; } }; }
  function Carpeta(nombre, id) { this.nombre = nombre; this.id = id || 'CARPETA-' + sigId++; this.hijas = []; this.archivos = []; carpetas[this.id] = this; }
  Carpeta.prototype = {
    getId: function () { return this.id; }, getName: function () { return this.nombre; },
    getUrl: function () { return '#'; }, isTrashed: function () { return false; }, setDescription: function () {},
    createFolder: function (n) { var c = new Carpeta(n); this.hijas.push(c); return c; },
    getFoldersByName: function (n) { return iterador(this.hijas.filter(function (c) { return c.nombre === n; })); },
    getFilesByName: function () { return iterador([]); },
    getFiles: function () { return iterador([]); },  // la bandeja de la demo siempre está vacía
    createFile: function () { return { getUrl: function () { return '#'; }, setTrashed: function () {}, moveTo: function () {} }; }
  };
  var raiz = new Carpeta('Mi unidad');

  function p2(n) { return String(n).padStart(2, '0'); }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  var usuario = { getEmail: function () { return 'demo@ejemplo.com'; } };

  Object.assign(global, {
    SpreadsheetApp: {
      getActiveSpreadsheet: function () { return ss; },
      flush: function () {},
      BorderStyle: { SOLID: 'solid' },
      create: function () { throw new Error('La demo no crea archivos de Google.'); },
      getUi: function () { throw new Error('No disponible en la demo.'); }
    },
    Charts: { ChartType: { PIE: 'PIE', COLUMN: 'COLUMN', BAR: 'BAR' } },
    UrlFetchApp: { fetch: function () { throw new Error('La demo no hace peticiones externas.'); } },
    Utilities: {
      getUuid: function () { return global.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); },
      // La demo usa la zona horaria del navegador del visitante (en la app real: America/Bogota).
      formatDate: function (d, zona, f) {
        var fecha = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
        var hora = p2(d.getHours()) + ':' + p2(d.getMinutes());
        if (f === 'yyyy-MM-dd') return fecha;
        if (f === 'yyyy-MM') return fecha.slice(0, 7);
        if (f === 'MMMM yyyy') return MESES[d.getMonth()] + ' ' + d.getFullYear();
        if (f === 'yyyy-MM-dd HH:mm') return fecha + ' ' + hora;
        return fecha + 'T' + hora;
      }
    },
    DriveApp: {
      getRootFolder: function () { return raiz; },
      getFolderById: function (id) { return carpetas[id] || new Carpeta('Carpeta', id); },
      getFileById: function () { return { getParents: function () { return iterador([]); } }; }
    },
    CalendarApp: { getCalendarById: function () { return calendario; }, createCalendar: function () { return calendario; }, Color: { RED: 'rojo' } },
    ScriptApp: {
      getOAuthToken: function () { return ''; }, getProjectTriggers: function () { return []; }, deleteTrigger: function () {},
      newTrigger: function () { var t = new Proxy({}, { get: function () { return function () { return t; }; } }); return t; }
    },
    Session: { getEffectiveUser: function () { return usuario; }, getActiveUser: function () { return usuario; } },
    LockService: { getScriptLock: function () { return { tryLock: function () { return true; }, waitLock: function () {}, releaseLock: function () {} }; } },
    MailApp: { sendEmail: function () {} },
    HtmlService: {},
    Logger: { log: function () {} }
  });

  global.DemoGAS = {
    guardar: guardar, cargarGuardado: cargarGuardado, borrarGuardado: borrarGuardado,
    eventosCalendario: function () { return eventos.filter(function (e) { return !e.borrado; }); },
    limpiar: function () { Object.keys(hojas).forEach(function (k) { delete hojas[k]; }); eventos.length = 0; }
  };
})(window);
