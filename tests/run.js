// Corre todas las pruebas de pantalla:  npm test   (o: node tests/run.js nombre-de-suite)
const fs = require('fs');
const path = require('path');
const { startServer, launch, resultados } = require('./helpers');

(async () => {
  const filtro = process.argv[2] || '';
  const suites = fs.readdirSync(__dirname).filter(f => /^\d+-.*\.test\.js$/.test(f) && f.includes(filtro)).sort();
  const srv = await startServer(8765);
  const browser = await launch();
  for (const s of suites) {
    console.log('\n■ ' + s.replace(/^\d+-|\.test\.js$/g, ''));
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    ctx.setDefaultTimeout(8000);
    try { await require(path.join(__dirname, s))(ctx, browser); }
    catch (e) { resultados.fail++; resultados.fallas.push(s + ' → se detuvo: ' + e.message.split('\n')[0]); console.log('    ✗ se detuvo: ' + e.message.split('\n')[0]); }
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log(`\n${resultados.pass} correctas · ${resultados.fail} fallidas`);
  if (resultados.fail) { console.log('Fallas:\n - ' + resultados.fallas.join('\n - ')); process.exit(1); }
})();
