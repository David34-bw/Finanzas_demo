/**
 * Validación y limpieza de toda entrada (bandeja y web). Nada se escribe sin pasar por aquí.
 */

function errorVal_(msg) { var e = new Error(msg); e.validacion = true; return e; }

/** Texto seguro: sin caracteres de control, longitud limitada y sin ejecutar fórmulas. */
function texto_(v, max, campo, requerido) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' && typeof v !== 'number') throw errorVal_(campo + ': debe ser texto.');
  var s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (requerido && !s) throw errorVal_(campo + ': es obligatorio.');
  if (s.length > max) throw errorVal_(campo + ': máximo ' + max + ' caracteres.');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

/** Pesos colombianos: acepta 35000, "35.000", "$35.000". Entero positivo. */
function monto_(v, campo, requerido) {
  if (v === undefined || v === null || v === '') {
    if (requerido) throw errorVal_(campo + ': es obligatorio.');
    return '';
  }
  var n = typeof v === 'number' ? v : Number(String(v).replace(/[$\s.]/g, '').replace(',', '.'));
  if (!isFinite(n) || n <= 0 || n > 1e11) throw errorVal_(campo + ': monto inválido (' + v + ').');
  return Math.round(n);
}

function fecha_(v, campo, requerido) {
  if (v === undefined || v === null || v === '') {
    if (requerido) throw errorVal_(campo + ': es obligatoria (formato AAAA-MM-DD).');
    return '';
  }
  var f = v instanceof Date ? v : parsearFecha_(v);
  if (!f || f.getFullYear() < 2000 || f.getFullYear() > 2100) throw errorVal_(campo + ': fecha inválida (' + v + '), usa AAAA-MM-DD.');
  return f;
}

function numero_(v, campo, min, max, requerido) {
  if (v === undefined || v === null || v === '') {
    if (requerido) throw errorVal_(campo + ': es obligatorio.');
    return '';
  }
  var n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  if (!isFinite(n) || n < min || n > max) throw errorVal_(campo + ': debe estar entre ' + min + ' y ' + max + '.');
  return n;
}

function siNo_(v, porDefecto) {
  if (v === undefined || v === null || v === '') return porDefecto;
  if (v === true || clave_(v) === 'si' || clave_(v) === 'true') return 'SI';
  if (v === false || clave_(v) === 'no' || clave_(v) === 'false') return 'NO';
  throw errorVal_('Valor SI/NO inválido: ' + v);
}

function tipo_(v) {
  var k = clave_(v);
  if (k === 'dinero apartado') return 'Apartado';
  for (var i = 0; i < TIPOS.length; i++) if (clave_(TIPOS[i]) === k) return TIPOS[i];
  throw errorVal_('tipo: debe ser uno de ' + TIPOS.join(', ') + ' (Apartado = "Dinero apartado").');
}
