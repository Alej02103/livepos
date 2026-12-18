// Utilidades para las pruebas de pantalla de LIVEpos (Playwright + simulador de Firebase).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
let XLSX_LIB = '';
try { XLSX_LIB = fs.readFileSync(require.resolve('xlsx/dist/xlsx.full.min.js'), 'utf8'); } catch (e) {}

// ── Servidor estático ──
function startServer(port = 8765) {
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(port, () => r(srv)));
}

// ── Navegador ──
async function launch() {
  const opts = { headless: true };
  if (process.env.PW_CHROMIUM) opts.executablePath = process.env.PW_CHROMIUM;
  return chromium.launch(opts);
}

// Página con Firebase simulado y sin dependencias de internet
async function nuevaPagina(ctx, url = 'http://localhost:8765/index.html') {
  const p = await ctx.newPage();
  p._errs = []; p._dialogs = []; p._respuestas = [];
  p.on('pageerror', e => p._errs.push(e.message));
  p.on('dialog', d => {
    p._dialogs.push(d.message());
    const r = p._respuestas.length ? p._respuestas.shift() : undefined;
    if (r === false) d.dismiss(); else d.accept(typeof r === 'string' ? r : undefined);
  });
  await p.route(/\/vendor\/firebase-(app|auth|firestore)-compat\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().includes('app-compat') ? FAKE : '' }));
  await p.route('https://www.gstatic.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: r.request().url().includes('app-compat') ? FAKE : '' }));
  await p.route(/jsdelivr|fonts\.googleapis|fonts\.gstatic/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await p.route(/cdnjs.*xlsx/, r => XLSX_LIB ? r.fulfill({ status: 200, contentType: 'application/javascript', body: XLSX_LIB }) : r.abort());
  await p.goto(url);
  return p;
}

// Usuarios y tienda de prueba (se guardan en la "nube" simulada)
const USUARIOS = {
  dueno:    { uid: 'uDueno',  email: 'dueno@t.com',  pass: 'clave123', nombre: 'Dueña',  rol: 'dueno' },
  admin:    { uid: 'uAdmin',  email: 'admin@t.com',  pass: 'clave123', nombre: 'Caro',   rol: 'admin' },
  vendedor: { uid: 'uVend',   email: 'vende@t.com',  pass: 'clave123', nombre: 'Paula',  rol: 'vendedor' },
  bodega:   { uid: 'uBodega', email: 'bodega@t.com', pass: 'clave123', nombre: 'Sebas',  rol: 'bodega' },
};
async function sembrar(p, { tienda = 'demo', superadmin = false, docs = {} } = {}) {
  await p.evaluate(({ U, tienda, superadmin, docs }) => {
    localStorage.clear(); sessionStorage.clear();
    const users = {}, fs = {};
    Object.values(U).forEach(u => {
      users[u.email] = { uid: u.uid, email: u.email, pass: u.pass };
      fs['usuarios/' + u.uid] = { nombre: u.nombre, email: u.email, rol: u.rol, tienda, activo: true };
    });
    fs['tiendas/' + tienda] = { nombre: 'Tienda Demo', owner: U.dueno.uid, activa: true, creada: Date.now(), terminos: { version: 1, uid: U.dueno.uid, fecha: 1 } };
    Object.assign(fs, docs);
    localStorage.setItem('__users', JSON.stringify(users));
    localStorage.setItem('__fs', JSON.stringify(fs));
    if (superadmin) localStorage.setItem('__super', U.dueno.uid);
  }, { U: USUARIOS, tienda, superadmin, docs });
  await p.reload();
}
async function entrar(p, quien = 'dueno') {
  const u = USUARIOS[quien];
  // si la sesión ya estaba abierta (recarga), no hay que volver a escribir la clave
  const yaAdentro = await p.waitForFunction(() => { try { return !!(usuarioActual && Nube.activo); } catch (e) { return false; } }, null, { timeout: 1500 }).then(() => true).catch(() => false);
  if (yaAdentro) { await p.waitForTimeout(300); return; }
  await p.waitForSelector('#login-form', { state: 'visible' });
  await p.fill('#login-user', u.email); await p.fill('#login-pass', u.pass);
  await p.click('#login-btn');
  await p.waitForFunction(() => { try { return !!(usuarioActual && Nube.activo); } catch (e) { return false; } }, null, { timeout: 8000 });
  await p.waitForTimeout(300);
}
const nube = (p, ruta) => p.evaluate(r => { const db = JSON.parse(localStorage.getItem('__fs') || '{}'); return r.endsWith('/') ? Object.keys(db).filter(k => k.startsWith(r) && k.slice(r.length).indexOf('/') < 0).map(k => db[k]) : db[r]; }, ruta);

// Escribir una fila del live con Tab entre celdas (valores en el orden de las columnas visibles)
async function filaLive(p, valores) {
  await p.click('#lv-tabla .lv-new input[data-f="ref"]');
  for (const v of valores) { if (v) await p.keyboard.type(String(v)); await p.keyboard.press('Tab'); }
  await p.waitForTimeout(150);
}

// ── Mini marco de pruebas ──
const resultados = { pass: 0, fail: 0, fallas: [] };
function ok(cond, msg) {
  if (cond) { resultados.pass++; console.log('    ✓ ' + msg); }
  else { resultados.fail++; resultados.fallas.push(msg); console.log('    ✗ ' + msg); }
}

module.exports = { startServer, launch, nuevaPagina, sembrar, entrar, nube, filaLive, ok, resultados, USUARIOS };
