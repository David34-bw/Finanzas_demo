// Auditoría de accesibilidad (WCAG 2.2 AA) con axe-core sobre todas las pestañas, en tema claro y oscuro.
// Audita la demo construida en dist/ (la misma interfaz de la app real, con datos ficticios).
// Requiere: npm install --no-save axe-core playwright
// Uso: node pruebas/accesibilidad.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let axePath, chromium;
try {
  axePath = require.resolve('axe-core/axe.min.js');
  ({ chromium } = require('playwright'));
} catch (e) {
  console.error('Faltan dependencias. Ejecuta: npm install --no-save axe-core playwright');
  process.exit(1);
}

execFileSync(process.execPath, [path.join(__dirname, '..', 'demo', 'construir.js')], { stdio: 'ignore' });
const pagina = path.join(__dirname, '..', 'dist', 'index.html');
const axe = fs.readFileSync(axePath, 'utf8');

(async () => {
  const navegador = await chromium.launch();
  let total = 0;
  for (const tema of ['light', 'dark']) {
    const p = await navegador.newPage({ viewport: { width: 1280, height: 1000 }, colorScheme: tema });
    await p.goto('file://' + pagina);
    await p.waitForSelector('text=Demo con datos ficticios');
    await p.waitForTimeout(400);
    for (const t of ['resumen', 'movimientos', 'registrar', 'presupuesto', 'fijos', 'metas', 'saldos']) {
      await p.click(`#tab-btn-${t}`);
      await p.waitForTimeout(150);
      await p.addScriptTag({ content: axe });
      const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
      r.violations.forEach(v => {
        total += v.nodes.length;
        console.log(`[${tema}/${t}] ${v.impact} ${v.id}: ${v.help}`);
        v.nodes.slice(0, 5).forEach(n => console.log('   - ' + n.target.join(' ')));
      });
    }
  }
  await navegador.close();
  console.log(total ? `\n${total} problemas de accesibilidad.` : '\nSin problemas de accesibilidad detectados.');
  if (total) process.exitCode = 1;
})();
