// Prueba de la demo publicada (dist/): construye, abre en Chromium y usa la app como un visitante.
// Verifica que no haya errores, que registrar/repartir/reiniciar funcionen y que no haya
// desborde horizontal en celular. Con --capturas guarda imágenes en docs/capturas/.
// Requiere Playwright. Uso: node pruebas/demo.js [--capturas]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
execFileSync(process.execPath, [path.join(RAIZ, 'demo', 'construir.js')], { stdio: 'inherit' });
const URL = 'file://' + path.join(RAIZ, 'dist', 'index.html');
const CAPTURAS = process.argv.includes('--capturas') ? path.join(RAIZ, 'docs', 'capturas') : null;
if (CAPTURAS) fs.mkdirSync(CAPTURAS, { recursive: true });

let fallos = 0;
const ok = (c, m) => { console.log((c ? 'ok  ' : 'FALLO ') + m); if (!c) fallos++; };
const pausa = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const navegador = await chromium.launch();

  // ── Escritorio: flujo completo ──
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  p.on('dialog', d => d.accept());
  await p.goto(URL);
  await p.waitForSelector('text=Demo con datos ficticios');
  await pausa(500);
  const datos = await p.evaluate(() => JSON.parse(JSON.stringify(datos_())));
  ok(datos.movimientos.length > 200, 'datos ficticios generados: ' + datos.movimientos.length + ' movimientos');
  ok(new Set(datos.movimientos.map(m => m.fecha.slice(0, 7))).size === 12, '12 meses de historia');
  ok(datos.fijos.length >= 5 && datos.saldos.length >= 5 && datos.deudas.length === 1 && datos.metas.length === 2, 'fijos, saldos, deudas y metas');

  // Registrar un gasto desde el formulario.
  await p.click('#tabs button[data-tab=registrar]');
  await p.selectOption('#rTipo', 'Gasto');
  await p.fill('#formMov input[name=monto]', '23000');
  await p.fill('#formMov input[name=descripcion]', 'Prueba automática');
  await p.fill('#formMov input[name=categoria]', 'Restaurantes');
  await p.click('#formMov button[type=submit]');
  await pausa(400);
  const registrado = await p.evaluate(() => datos_().movimientos.some(m => m.descripcion === 'Prueba automática'));
  ok(registrado, 'registrar un gasto desde el formulario');

  // Repartir el ingreso pendiente.
  await p.click('#tabs button[data-tab=resumen]');
  const antes = await p.evaluate(() => planReparto_(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM')).porRepartir);
  ok(antes > 0, 'hay dinero sin repartir al iniciar: ' + antes);
  await p.getByRole('button', { name: /^Repartir \$/ }).click();
  await p.waitForSelector('#dlgRepartir[open]');
  if (CAPTURAS) await p.locator('#dlgRepartir').screenshot({ path: path.join(CAPTURAS, 'reparto.png') });
  await p.click('#btnConfirmarReparto');
  await pausa(400);
  const despues = await p.evaluate(() => planReparto_(Utilities.formatDate(new Date(), ZONA, 'yyyy-MM')).porRepartir);
  ok(despues === 0, 'repartir deja $0 sin repartir');

  // Informe: en la demo se explica en lugar de crear el archivo.
  await p.click('#btnInforme');
  await p.click('#btnConfirmarInforme');
  await pausa(300);
  ok(/versión real/.test(await p.textContent('#mensaje')), 'informe en Excel explicado en la demo');

  // Persistencia y reinicio.
  await p.reload(); await pausa(400);
  ok(await p.evaluate(() => datos_().movimientos.some(m => m.descripcion === 'Prueba automática')), 'los cambios se conservan al recargar');
  await p.click('#demoReiniciar'); await p.waitForLoadState('load'); await pausa(500);
  ok(!(await p.evaluate(() => datos_().movimientos.some(m => m.descripcion === 'Prueba automática'))), 'reiniciar vuelve a los datos de ejemplo');
  ok(errores.length === 0, 'sin errores de JavaScript ' + JSON.stringify(errores));
  await ctx.close();

  // ── Capturas y desborde: escritorio claro/oscuro y celular ──
  const vistas = [['escritorio-claro', { width: 1280, height: 900 }, 'light'], ['escritorio-oscuro', { width: 1280, height: 900 }, 'dark'], ['celular-oscuro', { width: 390, height: 844 }, 'dark'], ['celular-claro', { width: 390, height: 844 }, 'light']];
  for (const [nombre, viewport, tema] of vistas) {
    const c = await navegador.newContext({ viewport, colorScheme: tema, deviceScaleFactor: CAPTURAS ? 2 : 1, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
    const q = await c.newPage();
    const errs = [];
    q.on('pageerror', e => errs.push(e.message));
    await q.goto(URL); await q.waitForSelector('text=Demo con datos ficticios'); await pausa(600);
    for (const t of ['resumen', 'movimientos', 'registrar', 'presupuesto', 'fijos', 'metas', 'saldos']) {
      await q.click(`#tabs button[data-tab=${t}]`); await pausa(150);
      const desborde = await q.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (desborde) ok(false, `${nombre}/${t}: desborde horizontal`);
      if (CAPTURAS && (t === 'resumen' || nombre === 'escritorio-claro')) await q.screenshot({ path: path.join(CAPTURAS, `${nombre}-${t}.png`), fullPage: t === 'resumen' && !nombre.startsWith('celular') });
    }
    ok(errs.length === 0, `${nombre}: sin errores y sin desborde`);
    await c.close();
  }
  await navegador.close();
  console.log(fallos ? `\n${fallos} prueba(s) fallaron.` : '\nTodas las pruebas de la demo pasaron.');
  if (fallos) process.exitCode = 1;
})();
