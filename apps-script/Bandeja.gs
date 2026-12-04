/**
 * Bandeja de entrada: procesa los JSON que Claude deja en la carpeta de Drive.
 */

/**
 * Procesa los archivos JSON de la carpeta bandeja. Formato:
 * {"v":1,"operaciones":[{"op":"movimiento", ...}, ...]}
 * Solo acepta archivos cuyo dueño es el mismo dueño de este script.
 */
function procesarBandeja() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    var id = leerConfig_('CarpetaBandejaId');
    if (!id) return;
    asegurarEsquema_();
    var carpeta = DriveApp.getFolderById(id);
    var yo = Session.getEffectiveUser().getEmail();
    var procesados = {};
    leer_('Registro').forEach(function (r) { if (r.ArchivoId && r.Resultado === 'OK') procesados[r.ArchivoId] = true; });

    var archivos = carpeta.getFiles();
    var huboCambiosFijos = false;
    while (archivos.hasNext()) {
      var archivo = archivos.next();
      var nombre = archivo.getName();
      if (/^(ERROR|RECHAZADO)/.test(nombre)) continue;

      var duenio = archivo.getOwner();
      if (!duenio || duenio.getEmail() !== yo) {
        archivo.setName('RECHAZADO - ' + nombre);
        registrar_('bandeja', nombre, archivo.getId(), 'RECHAZADO', 'El archivo no pertenece al dueño de la hoja.');
        continue;
      }
      if (procesados[archivo.getId()]) { archivo.setTrashed(true); continue; }
      var tipoMime = archivo.getMimeType();
      if (archivo.getSize() > MAX_BYTES_ARCHIVO || (tipoMime !== 'application/json' && tipoMime !== 'text/plain')) {
        archivo.setName('ERROR - ' + nombre);
        registrar_('bandeja', nombre, archivo.getId(), 'ERROR', 'Se espera un JSON de máximo 200 KB (tipo recibido: ' + tipoMime + ').');
        continue;
      }

      try {
        var datos = JSON.parse(archivo.getBlob().getDataAsString('UTF-8'));
        if (!datos || datos.v !== 1) throw errorVal_('Versión de formato no soportada (se espera "v": 1).');
        var mensajes = aplicarOperaciones_(datos.operaciones, 'chat');
        if (datos.operaciones.some(function (o) { return ['fijo', 'deuda'].indexOf(clave_(o.op)) >= 0; })) huboCambiosFijos = true;
        registrar_('bandeja', nombre, archivo.getId(), 'OK', mensajes.join(' | '));
        archivo.setTrashed(true);
      } catch (e) {
        archivo.setName('ERROR - ' + nombre);
        registrar_('bandeja', nombre, archivo.getId(), 'ERROR', e.validacion ? e.message : 'Error interno: ' + e.message);
      }
    }
    if (huboCambiosFijos) sincronizarCalendario();
  } finally {
    lock.releaseLock();
  }
}
