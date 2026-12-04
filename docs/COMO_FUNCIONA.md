# Cómo funciona tu sistema de finanzas

Guía para entender qué es cada pieza, cómo se conectan y qué pasa por dentro cuando registras un gasto. No hace falta saber programar para leerla.

---

## 1. La idea en una frase

Tus datos viven en una **hoja de Google Sheets**. Un pequeño programa (**Apps Script**) que corre en los servidores de Google se encarga de **anotar**, **validar**, **recordarte pagos** y **mostrarte una web** con gráficas. Claude solo deja "notas" en una carpeta de Drive; el programa las revisa y las anota.

```
 Tú (chat con Claude)                 Tú (navegador / celular)
        │                                     │
        ▼                                     ▼
 Claude deja un archivo JSON          Web privada (/exec)
 en "Finanzas - Bandeja"              solo la abre tu cuenta
        │                                     │
        └──────────────┐       ┌──────────────┘
                       ▼       ▼
              ┌──────────────────────────┐
              │      APPS SCRIPT         │  corre en Google,
              │  (tu código, tu cuenta)  │  no en tu PC
              └──────────────────────────┘
                 │         │          │
                 ▼         ▼          ▼
          Google Sheets  Google     Gmail
          (tus datos)    Calendar   (resumen
                         (avisos)    mensual)
```

---

## 2. ¿Qué es Google Apps Script?

Es una plataforma **gratuita de Google** para escribir pequeños programas en JavaScript que trabajan con tus servicios de Google (Sheets, Drive, Calendar, Gmail…).

| Característica | Qué significa para ti |
|---|---|
| Corre en los servidores de Google | Funciona con tu PC apagado, 24/7 |
| Corre **con tu cuenta** | Solo tiene acceso a lo que tú le autorizaste; nadie más lo ejecuta |
| Está **ligado a tu hoja** | Lo abres desde la hoja con *Extensiones → Apps Script* |
| Tiene **activadores** (triggers) | Puede ejecutarse solo: cada 5 minutos, cada día, cada mes |
| Puede publicar una **web** | La URL `/exec` que guardaste es tu dashboard |
| Es gratis | Con límites de uso diarios (ver sección 9), de sobra para uso personal |

**Lenguaje:** JavaScript. Los archivos `.gs` son JavaScript que corre en el servidor; los `.html` son la página que ves en el navegador.

---

## 3. Las piezas que usamos

| Pieza | Para qué |
|---|---|
| **Google Sheets** — hoja *Finanzas Personales* | Base de datos. Cada pestaña es una "tabla" |
| **Google Drive** — carpeta *Finanzas - Bandeja* | Buzón donde Claude deja los registros que le mandas por chat |
| **Google Calendar** — calendario *Finanzas - Pagos* | Recordatorios de tus gastos fijos |
| **Gmail** | Resumen mensual, solo a tu propio correo |
| **Apps Script** | El "cerebro": une todo lo anterior |
| **GitHub** — repositorio privado `Finanzas` | Guarda el **código** (nunca tus datos) y su historial de cambios |
| **clasp** | Herramienta de Google para subir el código desde tu PC a Apps Script |
| **Claude** | Interpreta lo que escribes ("gasté 25 mil en almuerzo") y lo convierte en un registro |

### Las pestañas de la hoja

| Pestaña | Qué guarda |
|---|---|
| **Movimientos** | Cada ingreso, gasto, ahorro, aporte a meta o pago de deuda |
| **Fijos** | Gastos fijos: monto, cada cuántos meses, próximo pago |
| **Metas** | Objetivo, fecha límite |
| **Deudas** | Saldo, tasa E.A., cuota |
| **Presupuesto** | Tus porcentajes por bolsillo, con la fecha desde la que aplican |
| **Categorias** | A qué bolsillo pertenece cada categoría (ej. Restaurantes → Gustos) |
| **Config** | Ajustes: hora de avisos, umbral de gasto hormiga, correo mensual SI/NO… |
| **Registro** | Bitácora: qué llegó por la bandeja, cuándo y si salió bien |
| **Saldos** | Dinero acumulado en fondos, reservas y cuentas (fondo de emergencia, reserva para pagos, fondo de viaje…) |
| **HistorialSaldos** | Cada cambio de un saldo: antes, después, motivo y origen |
| **HistorialFijos** | Cada cambio de un gasto fijo (precio, fecha, frecuencia…) con su observación y de dónde vino (web, chat u hoja) |

Puedes editar la hoja a mano si quieres; la web y el calendario se ajustan solos.

---

## 4. Qué pasa cuando me escribes un gasto

Ejemplo: *"gasté 25 mil en almuerzo hoy con Nequi"*.

1. **Claude interpreta** el mensaje → tipo `Gasto`, fecha de hoy, `25000`, categoría `Restaurantes`, medio `Nequi`.
2. **Claude crea un archivo** pequeño en *Finanzas - Bandeja*:
   ```json
   {"v":1,"operaciones":[{"op":"movimiento","tipo":"Gasto","fecha":"2026-10-26",
     "monto":25000,"descripcion":"Almuerzo","categoria":"Restaurantes","medioPago":"Nequi"}]}
   ```
3. **Cada 5 minutos** el activador ejecuta `procesarBandeja()`, que:
   - verifica que el archivo **sea tuyo** (si no, lo marca `RECHAZADO` y no lo lee);
   - verifica tamaño y formato;
   - **valida todo** (fecha real, monto positivo, textos sin fórmulas…);
   - si todo está bien, escribe la fila en *Movimientos*, anota en *Registro* y manda el archivo a la papelera;
   - si algo falla, **no aplica nada** y renombra el archivo a `ERROR - …` para revisarlo.
4. La próxima vez que abras la web, el gasto aparece en las gráficas.

¿Por qué una carpeta y no escribir directo en la hoja? Porque en este chat Claude solo tiene el conector de Drive (puede crear archivos, no editar celdas). Además es más seguro: todo pasa por la misma validación y queda registrado.

---

## 5. Cómo funciona la web

La URL `/exec` abre `Index.html`, que el servidor arma juntando tres archivos:

| Archivo | Qué hace |
|---|---|
| `Index.html` | La estructura: cabecera, pestañas, tarjetas, formularios |
| `Estilos.html` | Los colores y formas: tema claro/oscuro, tarjetas, gráficas |
| `App.html` | La lógica en el navegador: pide los datos, dibuja todo, envía lo que registras |

**Comunicación con el servidor:** el navegador llama funciones del servidor con `google.script.run`:

- `api_datos()` → devuelve tus movimientos, fijos, metas, porcentajes… (ya calculados: saldo de deudas, bolsillo de cada gasto).
- `api_operar(operación)` → guarda algo (un gasto, un cambio de porcentajes) usando **la misma validación** que la bandeja.

Cada llamada vuelve a verificar que quien la hace eres tú.

**Las gráficas** están dibujadas a mano en SVG (sin librerías externas), así ningún código de terceros corre junto a tus datos. La única carga externa es la tipografía *Urbanist* de Google Fonts (solo la letra).

**Pestañas de la web:**

| Pestaña | Para qué |
|---|---|
| Resumen | Balance, fondo de emergencia, dona de gastos, distribución por porcentajes, movimientos recientes, 12 meses, categorías, próximos pagos, gastos hormiga |
| Movimientos | Buscar "¿cuándo gasté en…?", filtrar, anular |
| Registrar | Agregar un movimiento a mano; ver lo que llegó desde el chat |
| Porcentajes | Cambiar o dividir los bolsillos; asignar categorías |
| Gastos fijos | Agregar/editar; el calendario se actualiza solo |
| Metas y deudas | Progreso, cuánto aportar al mes, meses para pagar una deuda |
| Saldos | Fondos, reservas y cuentas: cuánto hay en cada uno y su historial |

**Accesibilidad (WCAG 2.2 AA):** contraste suficiente en ambos temas, foco visible al navegar con teclado, pestañas que se recorren con las flechas (← → Inicio Fin), enlace "Saltar al contenido", gráficas con descripción para lectores de pantalla, errores que no desaparecen solos y respeto a "reducir movimiento" del sistema. Se verifica con `pruebas/accesibilidad.js`.

**Botones de la cabecera:** 🔍 buscar · 📊 generar el informe en Excel del mes elegido · 🌙 tema claro/oscuro · ⟳ recargar datos · 👁 (en el balance) ocultar montos. El tema y el ojo se recuerdan en ese navegador.

---

## 5.1 Informes en Excel

Puedes generar el informe de **un mes**, de **un rango de meses** (máximo 36) o de **un año completo**:
- **Web:** botón 📊 de la cabecera. Abre un diálogo con atajos (mes elegido, últimos 3 o 6 meses, este año, año anterior) o eliges *Desde* y *Hasta*.
- **Menú de la hoja:** *Finanzas → Informe: mes anterior / mes actual / año actual / año anterior / rango de meses…*
- **Automático:** el día 1 de cada mes (mes anterior) y el 1 de enero (año anterior completo).

```
Finanzas/
  Informes/
    2026/
      10 - Octubre/
        Informe financiero 2026-10.xlsx
      Informe financiero 2026 (anual).xlsx
      Rangos/
        Informe financiero 2026-08 a 2026-10.xlsx
    Rangos/                      (rangos que cruzan de un año a otro)
```

| Pestaña del Excel | Contenido |
|---|---|
| **Dashboard** | Ingresos, salidas, balance, tasa de ahorro, gasto promedio por día (y por mes en rangos), variación vs. el periodo anterior, mayor gasto, y gráficas: salidas por bolsillo, plan vs. real, top categorías, salidas e ingresos por día (un mes) o por mes (rango/año), medios de pago |
| Por mes | Solo en rangos y años: ingresos, salidas, balance y ahorro de cada mes |
| Por categoría | Total, % y número de movimientos por categoría |
| Por bolsillo | Asignado según tus porcentajes (cada mes con su ingreso y sus % vigentes) vs. usado |
| Por día | Solo en informes de un mes |
| Movimientos | Detalle completo del periodo |
| Medios de pago, Saldos, Cambios en fijos | Si hay datos |

Las gráficas leen sus datos de una pestaña oculta (*Datos gráficas*) con encabezados, así cada serie muestra su nombre real. El dashboard usa columnas de ancho fijo para que las gráficas no se encimen al abrir el archivo.

Si regeneras el mismo periodo, el informe anterior va a la papelera de Drive. Ajustes en **Config**: `InformeMensual` (SI/NO) e `InformeFormato` (`xlsx`, `sheets` o `ambos`).

---

## 5.2 Saldos: lo acumulado, aparte de lo mensual

Los **movimientos** son lo que entra y sale cada mes, y con ellos se calculan los porcentajes. Los **saldos** son lo que tienes guardado: no son ingresos del mes, así que no inflan ni desinflan tus porcentajes.

| Tipo | Ejemplo |
|---|---|
| Fondo | Fondo de emergencia, Ahorro para planes |
| Reserva | Dinero apartado para pagos ya previstos (ej. la cuota de la tarjeta del próximo mes) |
| Cuenta | Dinero disponible en un banco o billetera |

- Pestaña **Saldos** de la web: ver, crear, fijar el total, agregar o retirar con un motivo, e historial de cada uno.
- Un gasto puede **salir de un saldo** (campo *Sale de / entra a un saldo* al registrar): se descuenta solo. Si lo anulas, el dinero vuelve.
- Un gasto fijo puede **pagarse desde un saldo** (*Pagar desde*): cada cobro automático se descuenta de ahí. Si no alcanza, el gasto se registra igual y la pestaña *Registro* muestra un aviso.
- **Monto solo del próximo cobro:** para un cobro distinto por una vez (ej. el plan cuesta 60.000 este mes y luego vuelve a 45.000). Después de ese cobro se limpia solo.
- Un saldo nunca queda negativo.
- La tarjeta lima del resumen muestra el saldo **Fondo de emergencia** si existe, y el total de todos los saldos.

---

## 5.3 Dinero apartado y reparto en sobres

Cada bolsillo tiene **sobres** (saldos conectados a él):

| Bolsillo | Sobres | Cómo se reparte |
|---|---|---|
| Ahorro | Fondo de emergencia | Todo al fondo |
| Gastos fijos | Reserva tarjeta, Gastos fijos del mes | Primero cubre los pagos de los próximos 35 días que no tienen dinero; **lo que sobra se deja para el mes siguiente** en *Gastos fijos del mes* |
| Gustos | Gustos del mes | Todo al sobre; **lo que no gastas pasa al mes siguiente** |
| Metas | Fondo viaje, Fondo portátil | 60% y 40% (columna *Reparto*) |

**Repartir:** cuando registras un ingreso en la web se abre el diálogo *Repartir ingreso* (también con el botón *Repartir $X* del resumen). Muestra cuánto le toca a cada sobre, con avisos si un bolsillo no alcanza para sus pagos próximos. Puedes cambiar los montos antes de pulsar **Apartar dinero**.

**Regla para no contar dos veces**

| Movimiento | ¿Cuenta para los porcentajes del mes? |
|---|---|
| Dinero apartado del ingreso a un sobre | **Sí** (para el bolsillo del sobre) |
| Ahorro o aporte a meta | **Sí** |
| Gasto pagado directo (sin sobre) | **Sí** |
| Gasto pagado **desde un sobre** (Spotify desde una reserva, almuerzo desde Gustos del mes) | **No**: ya contó al apartarlo |
| Aporte de un tercero a una reserva (ej. un familiar que paga su parte de una compra) | **No**: no es ingreso tuyo |

**Pendiente por recibir:** si alguien te va a dar dinero para un pago y aún no llega, se anota en el sobre como *pendiente por recibir*. Cuenta para cubrir el pago en el reparto (así no se aparta dinero tuyo para eso), pero no suma al saldo real. Cuando llega, se suma al saldo y lo pendiente vuelve a $0.

**Gastos desde el sobre correcto:** al registrar un gasto sin elegir sobre, sale solo del sobre principal de su bolsillo (el de mayor %). Si no alcanza, queda como gasto directo y la web te avisa.

**Vista por bolsillo (Resumen → Distribución):** usado vs. asignado, cuánto se apartó, cuánto se gastó directo y, según el bolsillo, el total en sus sobres, si los pagos próximos están cubiertos o el disponible para gastar por día.

**Sin repartir:** el número grande del resumen es lo que entró y aún no tiene destino.

---

## 6. Porcentajes (tu ingreso variable)

Cada mes se reparte **lo que realmente entró**:

```
Ingresos del mes: $2.000.000
  Ahorro        25% → $500.000
  Gastos fijos  35% → $700.000
  Gustos        30% → $600.000
  Metas         10% → $200.000
```

- Cada **categoría** pertenece a un **bolsillo** (Restaurantes → Gustos).
- Un bolsillo se puede **dividir** (Ahorro → 60% fondo de emergencia / 40% inversión).
- Cada cambio tiene **"vigente desde"**: los meses anteriores conservan sus porcentajes, así las comparaciones históricas siguen siendo justas.
- Los tipos `Ahorro` y `AporteMeta` van directo a los bolsillos *Ahorro* y *Metas*; los pagos de deudas, al bolsillo configurado en *Config* (`BolsilloDeudas`).

---

## 7. Tareas automáticas (activadores)

| Cuándo | Función | Qué hace |
|---|---|---|
| Cada 5 minutos | `procesarBandeja` | Revisa la carpeta bandeja |
| Cada día ~6:00 | `tareaDiaria` | Registra los fijos que tocaban hoy (si *AutoRegistrar = SI*), avanza su próxima fecha y sincroniza el calendario |
| Día 1 de cada mes ~7:00 | `informeMensual` | Informe en Excel del mes anterior (y en enero, también el del año anterior) |
| Día 1 de cada mes ~8:00 | `resumenMensual` | Te envía el resumen del mes anterior (con enlace al informe) |
| Al editar la pestaña Fijos | `alEditar` | Actualiza el calendario |

Los ves en Apps Script → **Activadores** (⏰). Si un activador falla, Google te manda un correo.

**Gastos fijos sin sorpresas:**
- Si guardas un fijo con una fecha que ya pasó, se toma como "día de cobro" y se mueve al próximo cobro futuro; no se registran pagos hacia atrás.
- Un mismo fijo nunca se registra dos veces en la misma fecha.
- Bajo cada campo de fecha la web muestra la fecha en palabras ("= 6 de noviembre de 2026"), porque según el idioma del navegador el campo puede pedir mes/día en lugar de día/mes.
- Cada cambio queda en **HistorialFijos**; en la web, botón *Historial* de cada fijo y columna *Último cambio*.

**Deudas:** si una deuda activa tiene *día de pago*, el calendario también te recuerda su próximo pago con los mismos avisos.

**Calendario:** cada pago fijo se crea como evento a las 9:00 del día de pago con 5 avisos: 3 días antes, 2 días antes, y el día anterior a las 9:00, 13:00 y 18:00 (Google permite máximo 5). Solo se tocan eventos creados por el script.

---

## 8. Seguridad

| Riesgo | Cómo está cubierto |
|---|---|
| Que otra persona abra la web | Publicada como *Solo yo* + verificación del dueño en cada llamada |
| Que alguien meta datos en la bandeja | Solo se procesan archivos cuyo dueño es tu cuenta |
| Datos mal escritos o maliciosos | Validación estricta; un archivo con un error no aplica nada |
| Fórmulas inyectadas en la hoja | Textos que empiezan por `= + - @` se guardan como texto |
| Código de terceros | Sin librerías externas en la web; textos insertados de forma segura |
| Perder rastro de cambios | Pestaña *Registro*; anular marca, no borra |
| Tus datos en GitHub | El repo solo tiene código; `.gitignore` bloquea exportaciones, capturas y credenciales |

**Lo que depende de ti:** verificación en 2 pasos en tu cuenta de Google, no compartir la hoja ni la carpeta *Finanzas*, y no publicar la URL `/exec`.

---

## 9. Límites de Google (cuentas gratuitas)

Valores aproximados según la [documentación de cuotas de Apps Script](https://developers.google.com/apps-script/guides/services/quotas); Google puede cambiarlos.

| Límite | Valor aprox. | Tu uso estimado |
|---|---|---|
| Tiempo total de activadores por día | 90 min | ~5–10 min (la bandeja vacía se revisa en 1–2 s) |
| Duración máxima de una ejecución | 6 min | Segundos |
| Correos por día | 100 destinatarios | 1 al mes |

---

## 10. El código, archivo por archivo

```
apps-script/
  Config.gs        Constantes: pestañas, tipos, avisos, valores iniciales
  Instalar.gs      instalar(), menú "Finanzas", activadores
  Datos.gs         Leer/escribir filas, configuración, registro, fechas
  Validacion.gs    Limpieza y validación de toda entrada
  Operaciones.gs   Validar un lote completo y aplicarlo
  Bandeja.gs       procesarBandeja()
  Fijos.gs         Gastos fijos y sincronización del calendario
  Historial.gs     Historial de cambios de los gastos fijos
  Informe.gs       Informes en Excel (mes, rango o año) con dashboard y gráficas
  Saldos.gs        Fondos, reservas y cuentas, con su historial
  Reparto.gs       Dinero apartado, plan de reparto y pagos próximos
  Calculos.gs      Deudas (interés compuesto) y presupuesto vigente
  Web.gs           doGet, incluir(), api_datos, api_operar
  Resumen.gs       Correo mensual
  Index.html       Estructura de la web
  Estilos.html     Estilos (claro/oscuro)
  App.html         Lógica de la web
  appsscript.json  Manifiesto: zona horaria, permisos, web solo para ti
pruebas/
  logica.js        87 pruebas de la lógica con datos ficticios (sin tocar Google)
  demo.js          Usa la demo como un visitante y toma capturas
  accesibilidad.js Auditoría de accesibilidad con axe-core
demo/
  construir.js     Genera dist/: la web real + el backend real para el navegador
  gas-simulado.js  Sheets, Drive y Calendar simulados en memoria (localStorage)
  datos-demo.js    12 meses de datos ficticios creados con la propia lógica
  arranque.js      Reemplaza google.script.run por llamadas locales
docs/
  COMO_FUNCIONA.md Esta guía
  capturas/        Imágenes de la demo (datos ficticios)
```

**¿Por qué varios archivos y no clases?** Apps Script carga todos los `.gs` en un mismo espacio: cualquier archivo ve las funciones de los demás sin importar nada. Los activadores, el menú y la web necesitan funciones sueltas, así que separar por tema da orden sin añadir capas.

**Convención:** las funciones que terminan en `_` (ej. `leer_`) son internas: no aparecen en el selector de funciones del editor ni se pueden llamar desde la web.

---

## 11. Cómo hacer cambios

### Flujo recomendado (con clasp)

```bash
git pull                         # 1. traer lo último
# ... editar archivos en apps-script/ ...
./publicar.sh "qué cambió"       # 2. pruebas + subir + versión + publicar en la misma URL
git add . && git commit -m "qué cambió" && git push   # 3. guardar en GitHub (manual)
```

La configuración inicial de clasp está en el README.

### Cambios comunes sin tocar código

| Quiero… | Dónde |
|---|---|
| Cambiar porcentajes o dividir un bolsillo | Web → Porcentajes |
| Agregar / cambiar un gasto fijo | Web → Gastos fijos (o pestaña Fijos, o decírselo a Claude) |
| Cambiar la hora de los avisos | Pestaña Config → `HoraRecordatorio` |
| Desactivar el correo mensual | Pestaña Config → `ResumenMensualEmail = NO` |
| Cambiar qué es "gasto hormiga" | Pestaña Config → `UmbralGastoHormiga` |
| Corregir un gasto mal registrado | Web → Movimientos → Anular, y registrar el correcto |

---

## 12. Si algo falla

| Síntoma | Qué revisar |
|---|---|
| Un gasto del chat no aparece | Pestaña *Registro* (¿ERROR?) o la carpeta bandeja (¿archivo `ERROR - …`?). Menú *Finanzas → Procesar bandeja ahora* |
| No llegan avisos | ¿El fijo tiene *ProximoPago*? ¿Calendario *Finanzas - Pagos* con notificaciones activas en el celular? |
| La web no muestra un cambio de código | ¿Creaste una **nueva versión** de la implementación? |
| "Acceso no autorizado" en la web | Estás con otra cuenta de Google en ese navegador |
| Error raro | Apps Script → **Ejecuciones**: ahí está el detalle; cópiaselo a Claude |

---

## 13. Glosario rápido

- **Apps Script:** programas de Google que corren en sus servidores con tu cuenta.
- **Activador (trigger):** regla que ejecuta una función sola (por tiempo o por evento).
- **Implementación (deployment):** versión publicada de la web; mantiene la misma URL.
- **JSON:** formato de texto para datos estructurados (`{"monto": 25000}`).
- **Bandeja:** carpeta de Drive que funciona como buzón de entrada.
- **clasp:** programa de línea de comandos para subir/bajar el código de Apps Script.
- **Git / GitHub:** historial de cambios del código y su copia en la nube.
- **Bolsillo:** cada parte en que divides tu ingreso (Ahorro, Gustos…).
- **E.A.:** tasa efectiva anual de una deuda; el sistema la convierte a mensual.
