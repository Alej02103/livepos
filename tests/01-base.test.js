// Ingreso, menú según el rol y sincronización entre dos equipos
const { nuevaPagina, sembrar, entrar, nube, filaLive, ok } = require('./helpers');
const visibles = p => p.$$eval('.sidebar .nav', b => b.filter(x => getComputedStyle(x).display !== 'none').map(x => x.id.replace('nav-', '')));

module.exports = async ctx => {
  const A = await nuevaPagina(ctx);
  await sembrar(A);
  // clave incorrecta
  await A.waitForSelector('#login-form', { state: 'visible' });
  await A.fill('#login-user', 'dueno@t.com'); await A.fill('#login-pass', 'mala'); await A.click('#login-btn'); await A.waitForTimeout(300);
  ok(/incorrect/i.test(await A.textContent('#login-screen')), 'clave incorrecta avisa');
  await entrar(A, 'dueno');
  const nd = await visibles(A);
  ok(nd.includes('admin') && nd.includes('usuarios') && nd.includes('bazar') && !nd.includes('plataforma'), 'dueña ve su menú (sin Tiendas si no es administradora de LIVEpos): ' + nd.join(','));

  const B = await nuevaPagina(ctx); await entrar(B, 'vendedor');
  const nv = await visibles(B);
  ok(JSON.stringify(nv.sort()) === JSON.stringify(['bazar', 'caja', 'facturas', 'live', 'nueva']), 'vendedor solo ve Nueva factura, Live, Bazar, Facturas y Cierre de caja: ' + nv.join(','));

  const C = await nuevaPagina(ctx); await entrar(C, 'bodega');
  ok(JSON.stringify(await visibles(C)) === JSON.stringify(['despachos']), 'bodega solo ve Despachos');
  await C.close();

  // tiempo real: lo que anota el vendedor aparece en el equipo de la dueña
  await B.evaluate(() => go('live')); await A.evaluate(() => go('live'));
  await filaLive(B, ['Blusa negra', '7', '35', 'Ana']);
  await A.waitForFunction(() => document.querySelectorAll('#lv-tabla .lv-row:not(.lv-new)').length === 1, null, { timeout: 6000 }).catch(() => {});
  ok((await A.$$('#lv-tabla .lv-row:not(.lv-new)')).length === 1, 'la fila del vendedor aparece en el equipo de la dueña');
  if ((await A.$$('#lv-tabla .lv-row:not(.lv-new)')).length !== 1) console.log('      [diagnóstico] B:', JSON.stringify(await B.evaluate(() => ({ filas: filasLive, nube: Nube.activo, pend: Nube.pendientes, err: Nube.error, pagina: paginaActual(), inputs: [...document.querySelectorAll('#lv-tabla .lv-new input')].map(i => i.dataset.f + '=' + i.value) }))), 'A:', JSON.stringify(await A.evaluate(() => ({ filas: filasLive.length, pagina: paginaActual() }))));
  ok((await nube(A, 'tiendas/demo/live/')).length === 1, 'la fila quedó guardada en la nube');
  ok(!A._errs.length && !B._errs.length, 'sin errores de JavaScript ' + A._errs.concat(B._errs).join(' | '));
};
