// Construye la demo estática en dist/ a partir del código real de apps-script/.
// - Resuelve los incluir() de Index.html, igual que doGet() en Apps Script.
// - Une los .gs en dist/backend.js para ejecutarlos en el navegador.
// - Agrega la simulación de servicios de Google, los datos ficticios y la franja de demo.
// Uso: node demo/construir.js     (sin dependencias; lo ejecuta Vercel al desplegar)
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const GAS = path.join(RAIZ, 'apps-script');
const DIST = path.join(RAIZ, 'dist');
const REPO = 'https://github.com/David34-bw/Finanzas_demo';

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const gs = fs.readdirSync(GAS).filter(f => f.endsWith('.gs')).sort();
const backend = '// Backend real (Apps Script) unido para ejecutarse en el navegador. Archivos: ' + gs.join(', ') + '\n' +
  gs.map(f => `\n// ───── ${f} ─────\n` + fs.readFileSync(path.join(GAS, f), 'utf8')).join('\n');
fs.writeFileSync(path.join(DIST, 'backend.js'), backend);
for (const f of ['gas-simulado.js', 'datos-demo.js', 'arranque.js']) fs.copyFileSync(path.join(__dirname, f), path.join(DIST, f));

const leer = n => fs.readFileSync(path.join(GAS, n + '.html'), 'utf8');
const cabecera = `<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Demo de una app de finanzas personales: presupuesto por porcentajes, sobres, gastos fijos con recordatorios, metas y deudas. Datos ficticios.">
<meta name="theme-color" content="#b9ec74">
<meta property="og:title" content="Finanzas personales – demo">
<meta property="og:description" content="Presupuesto por porcentajes, sobres, gastos fijos, metas y deudas. Hecha con Google Apps Script.">
<meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%23b9ec74'/%3E%3Ctext x='16' y='23' font-size='20' text-anchor='middle' font-family='sans-serif' font-weight='700' fill='%2318300b'%3E$%3C/text%3E%3C/svg%3E">`;
const estilosDemo = `<style>
  .demo-franja { width: min(1240px, calc(100% - 24px)); margin: 12px auto 0; padding: 10px 16px; display: flex; flex-wrap: wrap; gap: 8px 16px;
    align-items: center; justify-content: space-between; background: var(--bosque); color: var(--sobre-bosque); border-radius: 20px; font-size: 14px; }
  .demo-franja p { margin: 0; }
  .demo-franja a { color: inherit; font-weight: 600; }
  .demo-franja .demo-acciones { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .demo-franja button { background: transparent; color: inherit; border: 1.5px solid currentColor; border-radius: 999px; padding: 6px 14px;
    min-height: 36px; font: inherit; font-weight: 600; cursor: pointer; }
  .demo-franja button:focus-visible, .demo-franja a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
</style>`;
const franja = `<aside class="demo-franja" aria-label="Aviso de demostración">
  <p><strong>Demo con datos ficticios.</strong> Tus cambios se guardan solo en este navegador.</p>
  <div class="demo-acciones"><a href="${REPO}" target="_blank" rel="noopener noreferrer">Ver el código</a><button type="button" id="demoReiniciar">Reiniciar demo</button></div>
</aside>`;
const scripts = ['gas-simulado.js', 'backend.js', 'datos-demo.js', 'arranque.js'].map(s => `<script src="${s}"></script>`).join('\n');

let html = leer('Index');
const incluir = /<\?!= incluir\('(\w+)'\); \?>/g;
html = html.replace(incluir, (_, n) => n === 'Estilos' ? leer(n) + '\n' + estilosDemo : n === 'App' ? scripts + '\n' + leer(n) : leer(n));
if (/<\?/.test(html)) throw new Error('Quedó un scriptlet de Apps Script sin resolver en Index.html');
html = html
  .replace('<base target="_top">\n', '')
  .replace(/<title>[^<]*<\/title>/, '<title>Finanzas personales – demo</title>\n' + cabecera)
  .replace(/(<a class="saltar"[^>]*>[^<]*<\/a>)/, '$1\n' + franja);
fs.writeFileSync(path.join(DIST, 'index.html'), html);

const kb = f => (fs.statSync(path.join(DIST, f)).size / 1024).toFixed(1) + ' KB';
console.log('Demo construida en dist/:', fs.readdirSync(DIST).map(f => f + ' (' + kb(f) + ')').join(', '));
