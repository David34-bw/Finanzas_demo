/*
 * Arranque de la demo: carga (o crea) los datos ficticios y reemplaza google.script.run,
 * que en la app real llama al servidor de Apps Script, por llamadas a las mismas funciones
 * del backend ejecutándose en el navegador.
 */
(function (global) {
  'use strict';

  function iniciarDatos() {
    if (!DemoGAS.cargarGuardado()) { sembrarDemo(); DemoGAS.guardar(); return; }
    try { asegurarEsquema_(); avanzarFijos_(); DemoGAS.guardar(); } catch (e) { reiniciar(false); }
  }

  function reiniciar(recargar) {
    DemoGAS.borrarGuardado();
    DemoGAS.limpiar();
    if (recargar !== false) { location.reload(); return; }
    sembrarDemo(); DemoGAS.guardar();
  }

  // Lo que en la app real requiere Google (Drive, Excel) se explica en lugar de ejecutarse.
  var especiales = {
    api_generarInforme: function (desde, hasta) {
      var p = periodoInforme_(desde, hasta);
      return { ok: false, error: 'Demo: en la versión real aquí se crea "' + p.archivo + '.xlsx" en Google Drive, con dashboard, gráficas y movimientos. La demo no crea archivos.' };
    }
  };

  // Imita la API asíncrona de google.script.run (withSuccessHandler / withFailureHandler).
  function corredor(exito, fallo) {
    var api = {
      withSuccessHandler: function (f) { return corredor(f, fallo); },
      withFailureHandler: function (f) { return corredor(exito, f); }
    };
    ['api_datos', 'api_operar', 'api_planReparto', 'api_generarInforme'].forEach(function (nombre) {
      api[nombre] = function () {
        var args = arguments;
        setTimeout(function () {
          var resultado;
          try {
            resultado = (especiales[nombre] || global[nombre]).apply(null, args);
            DemoGAS.guardar();
          } catch (e) {
            if (fallo) fallo(e);
            return;
          }
          // Como en Apps Script, la respuesta viaja serializada (sin objetos Date ni referencias).
          if (exito) exito(resultado === undefined ? null : JSON.parse(JSON.stringify(resultado)));
        }, 30);
      };
    });
    return api;
  }

  iniciarDatos();
  global.google = { script: { get run() { return corredor(null, null); } } };

  document.addEventListener('DOMContentLoaded', function () {
    var boton = document.getElementById('demoReiniciar');
    if (boton) boton.addEventListener('click', function () {
      if (confirm('¿Reiniciar la demo? Se borran tus cambios y vuelven los datos de ejemplo.')) reiniciar();
    });
  });
})(window);
