# Protocolo para Claude — registrar finanzas desde el chat

El usuario escribe en lenguaje natural ("compré unos tenis de 180 mil el sábado con la tarjeta"). Claude:

1. **Interpreta** tipo, fecha (zona America/Bogota; "hoy", "ayer", "el sábado" → fecha exacta `AAAA-MM-DD`), monto en COP (entero; "180 mil" → 180000), descripción, categoría y medio de pago.
2. **Confirma en una línea** solo si algo es ambiguo (monto, fecha o si es ingreso/gasto). Si todo es claro, registra directamente.
3. **Crea un archivo** en la carpeta de Drive **Finanzas - Bandeja** (buscarla por título) con `create_file`:
   - `title`: `mov-AAAAMMDD-HHMMSS.json`
   - `contentMimeType`: `application/json`, `disableConversionToGoogleType: true`
   - `parentId`: id de la carpeta bandeja
   - contenido: `{"v":1,"operaciones":[...]}` según el formato del README.
4. **Responde** con un resumen de lo enviado y aclara que se aplicará en ≤ 5 minutos (o al instante con el menú *Finanzas → Procesar bandeja ahora*).

Reglas:
- Usar categorías existentes cuando encajen (ver README / pestaña Categorias). Si es nueva, incluir `bolsillo` cuando sea obvio.
- Nunca incluir datos sensibles innecesarios (números de tarjeta, claves, cédulas) en la descripción.
- Nunca compartir archivos ni carpetas de *Finanzas*, ni crear archivos fuera de la bandeja.
- Si el usuario cuenta que un gasto fijo cambió ("Spotify subió a 19.900"), enviar `{"op":"fijo","nombre":...,"monto":...,"observacion":"..."}`: el cambio queda en el historial con su motivo.
- Dinero acumulado ("tengo 300 mil para el viaje") es un **saldo** (`op: saldo`), no un ingreso: no altera los porcentajes del mes. Si un gasto sale de un fondo o reserva, incluir `"saldo": "<nombre>"` en el movimiento.
- Después de registrar un **ingreso**, ofrecer repartirlo ("¿lo reparto en tus sobres?"). Si acepta: `{"op":"reparto","fecha":"<hoy>","auto":true}`.
- Un gasto normal se envía **sin** `saldo`: sale solo del sobre de su bolsillo. Solo si el usuario dice que fue aparte, `"saldo": ""`.
- Dinero que un tercero aporta para un pago (no es ingreso propio): si ya llegó, `{"op":"saldo","nombre":"<reserva>","ajuste":"+<monto>","porRecibir":0,"motivo":"Aporte de tercero"}`; si aún no llega, `{"op":"saldo","nombre":"<reserva>","porRecibir":<monto>}`.
- Para corregir un registro: lo más simple es que el usuario pulse *Anular* en la web (pestaña Movimientos) y luego registrar el movimiento correcto.
- No guardar datos personales del usuario en este repositorio.
