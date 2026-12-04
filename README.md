# Finanzas personales con Google Apps Script

App web para llevar las finanzas personales con **ingreso variable**. El presupuesto se reparte por porcentajes en "sobres", los gastos fijos tienen recordatorios en Google Calendar y hay seguimiento de metas y deudas. Los gastos se registran escribiéndole a un asistente de IA en lenguaje natural.

**[▶ Ver la demo en vivo](https://finanzas-demo-mu.vercel.app)**: datos ficticios, funciona en el navegador y no requiere cuenta.

![Resumen en tema claro](docs/capturas/escritorio-claro-resumen.png)

> 🇬🇧 **English summary:** Personal finance web app for variable income, built on **Google Apps Script** with Google Sheets as the database.
> - **Budgeting:** percentage-based envelope budgeting, recurring bills with Google Calendar reminders, and savings goals plus debt tracking with interest simulation.
> - **Monthly reports:** Excel reports with charts.
> - **Chat input:** expenses typed in natural language to an AI assistant are written to a Drive "inbox" and applied every 5 minutes.
> - **Demo:** the live demo runs the **same backend code in the browser**, against in-memory mocks of Google services, and is deployed as a static site on Vercel.
> - **Code quality:** 87 logic tests, a WCAG 2.2 AA audit with axe-core, and no frameworks or chart libraries.

---

## El problema
Con un ingreso que cambia cada mes, un presupuesto en pesos fijos no sirve. Esta app reparte **porcentajes** del ingreso real (por ejemplo, 20 % ahorro, 40 % gastos fijos, 30 % gustos y 10 % metas) y lleva lo apartado en sobres. Su objetivo es responder tres preguntas:
- ¿Cuánto me queda para gastar este mes sin tocar lo que necesito?
- ¿Qué pagos vienen y si ya tengo el dinero apartado?
- ¿Cuándo termino de pagar la deuda y cuándo llego a mis metas?

## Funcionalidades
| | |
|---|---|
| **Presupuesto por porcentajes** | Editable y con subdivisiones. Cada cambio crea una versión nueva, así que los meses anteriores no se alteran. |
| **Reparto en sobres** | Un ingreso se reparte con un clic. Primero cubre los pagos de los próximos 35 días y luego reparte el resto según el peso de cada sobre. |
| **Regla "no contar dos veces"** | Lo apartado cuenta para el porcentaje del mes; lo que luego se paga desde ese sobre ya no. |
| **Gastos fijos** | Se registran solos el día del cobro. Avisan en Google Calendar 3 días antes, 2 días antes y 3 veces el día anterior. Cada cambio de precio queda en un historial con su motivo. |
| **Metas y deudas** | Simulación de intereses (tasa E.A. a mensual), meses restantes y reserva vinculada a la deuda. También el "dinero por recibir" de terceros. |
| **Saldos** | Fondos, reservas y cuentas con historial. Son lo acumulado y no alteran los porcentajes del mes. |
| **Registro por chat** | *"Gasté 25 mil en almuerzo con Nequi"*. El asistente crea un JSON en una carpeta "Bandeja" de Drive y un activador lo valida y aplica cada 5 minutos. |
| **Informes en Excel** | Mensual, por rango o anual, con dashboard y gráficas. Se generan solos el día 1 y se guardan en `Informes/AAAA/MM`. |
| **Interfaz** | Tema claro y oscuro, diseño para celular, gráficas SVG propias y WCAG 2.2 AA. |

## Arquitectura

```mermaid
flowchart LR
  subgraph Entrada
    U[Usuario en el navegador]
    C[Chat con asistente IA]
  end
  subgraph Google
    W[Web app<br/>HtmlService]
    B[(Carpeta Bandeja<br/>Drive)]
    T[Activadores<br/>cada 5 min · diario · mensual]
    L[Lógica .gs<br/>validar → aplicar]
    S[(Google Sheets<br/>11 hojas)]
    K[Google Calendar]
    X[Informes .xlsx<br/>en Drive]
  end
  U -- google.script.run --> W --> L
  C -- archivo JSON --> B
  T --> B --> L
  L <--> S
  T --> K
  T --> X
```

- **Backend:** Google Apps Script (JavaScript V8), unas 3.800 líneas en 17 archivos (.gs y .html).
- **Base de datos:** Google Sheets. Cada pestaña es una tabla y los esquemas están versionados, con migraciones que agregan columnas sin perder datos.
- **Frontend:** HTML, CSS y JavaScript sin frameworks. Las gráficas son SVG dibujadas a mano.
- **Despliegue:** `clasp` y `publicar.sh`. El script corre las pruebas, sube el código, crea una versión y la publica en la misma URL.

### Decisiones técnicas
- **Validar todo y luego aplicar.** Un archivo de la bandeja con varias operaciones se valida completo antes de escribir nada. Si una operación falla, no se aplica ninguna y el archivo queda marcado como `ERROR`.
- **Seguridad por diseño:**
  - la web solo responde a su dueño (`access: MYSELF` más una verificación en el servidor);
  - la bandeja rechaza archivos de otros dueños, de más de 200 KB o que no sean JSON;
  - los textos que empiezan con `=` se neutralizan para evitar inyección de fórmulas en la hoja;
  - cada operación queda en una hoja de auditoría.
- **Idempotencia.** La tarea diaria puede ejecutarse varias veces sin duplicar cobros, y anular un movimiento dos veces no devuelve el dinero dos veces.
- **Sin dependencias.** Ni el backend ni la interfaz usan librerías: la página pesa unos 65 KB comprimida.

## La demo: el mismo código en dos entornos
Apps Script solo se ejecuta en los servidores de Google, así que la demo no es una maqueta: **carga los mismos archivos `.gs` en el navegador** y reemplaza los servicios de Google por simulaciones.

```
apps-script/*.gs ──► demo/construir.js ──► dist/backend.js   (código real, sin cambios)
demo/gas-simulado.js   SpreadsheetApp, Calendar y Drive en memoria; se guarda en localStorage
demo/datos-demo.js     12 meses ficticios, generados con la propia lógica de la app
demo/arranque.js       reemplaza google.script.run por llamadas locales
```

- **Datos ficticios realistas.** Los meses de ejemplo se generan haciendo "viajar en el tiempo" la función `hoy_()`. Cada ingreso, reparto y cobro de un gasto fijo pasa por las mismas validaciones que en producción.
- **Nada sale del navegador.** La política de seguridad (`connect-src 'none'`) impide cualquier petición de red.
- **Lo que necesita Google** (crear el Excel en Drive, enviar el correo) se explica en pantalla en lugar de ejecutarse.

## Capturas
| Tema oscuro | Celular |
|---|---|
| ![Tema oscuro](docs/capturas/escritorio-oscuro-resumen.png) | ![Celular](docs/capturas/celular-claro-resumen.png) |

| Gastos fijos con historial | Metas y deudas |
|---|---|
| ![Gastos fijos](docs/capturas/escritorio-claro-fijos.png) | ![Metas y deudas](docs/capturas/escritorio-claro-metas.png) |

| Saldos | Reparto de un ingreso |
|---|---|
| ![Saldos](docs/capturas/escritorio-claro-saldos.png) | ![Reparto](docs/capturas/reparto.png) |

## Pruebas
```bash
node pruebas/logica.js           # 87 pruebas de la lógica con simulaciones en memoria (sin dependencias)
node pruebas/demo.js             # usa la demo como un visitante: registra, reparte, recarga y reinicia
node pruebas/demo.js --capturas  # además regenera docs/capturas/
node pruebas/accesibilidad.js    # auditoría axe-core WCAG 2.2 AA en tema claro y oscuro
```
`demo.js` y `accesibilidad.js` necesitan Playwright: `npm install --no-save playwright axe-core`.

## Ejecutar la demo en local
```bash
node demo/construir.js     # genera dist/
npx serve dist             # o abre dist/index.html directamente
```
En Vercel se despliega sola: `vercel.json` define el build (`node demo/construir.js`) y la carpeta `dist/`.

## Instalarla en tu propia cuenta de Google
1. Crea una hoja de cálculo y abre **Extensiones → Apps Script**.
2. Sube el código de `apps-script/` con [clasp](https://github.com/google/clasp): copia `.clasp.json.example` como `.clasp.json`, pon el ID del script y ejecuta `clasp push`.
3. En el editor, ejecuta `instalar` y acepta los permisos. Se crean las hojas, la bandeja, el calendario y los activadores.
4. Ve a **Implementar → Nueva implementación → Aplicación web**, con *Ejecutar como: Yo* y *Acceso: Solo yo*.
5. Para actualizar, copia `.publicar.env.example` como `.publicar.env` y ejecuta `./publicar.sh "qué cambió"`.

La guía completa, con la bandeja, los porcentajes, los activadores y la solución de problemas, está en [`docs/COMO_FUNCIONA.md`](docs/COMO_FUNCIONA.md). El protocolo que sigue el asistente para registrar por chat está en [`CLAUDE.md`](CLAUDE.md).

## Estructura
```
apps-script/   Backend (.gs) e interfaz (.html) de la app real
demo/          Build y simulación para la demo estática
pruebas/       Lógica, demo y accesibilidad
docs/          Guía de funcionamiento y capturas
publicar.sh    Pruebas, clasp push, versión y redeploy en un paso
vercel.json    Despliegue de la demo y cabeceras de seguridad
```

## Créditos
Diseño, decisiones y validación: [David34-bw](https://github.com/David34-bw). Desarrollado con asistencia de IA ([Claude Code](https://claude.com/claude-code)).
Las cifras de la demo, las capturas y las pruebas son ficticias.
