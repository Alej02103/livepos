// Seguridad: texto malicioso (XSS), borrados masivos, permisos del vendedor en pantalla
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

const MALO = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
const hoy = () => new Date().toLocaleDateString('es-CO');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const fac = (id, nom, saldo, extra) => Object.assign({ id, num: 'F-00' + id, clienteId: 1, clienteNombre: nom, canal: 'TikTok Live', vendedor: MALO, fecha: hoy(), items: [{ ref: MALO, cod: MALO, dsc: MALO, pre: 30000, can: 1, sub: 30000, alt: MALO }], total: 30000, estado: saldo ? 'pendiente' : 'pagada', saldo, abonos: saldo ? [] : [{ fecha: hoy(), valor: 30000, metodo: 'Nequi', nota: MALO }], obs: MALO, liveId: new Date().toISOString().slice(0, 10) }, extra || {});
  const docs = {
    'tiendas/demo/clientes/1': { id: 1, nombre: MALO, telefono: '300', ciudad: MALO, tiktok: MALO, notas: MALO, gustos: MALO, direccion: MALO },
    'tiendas/demo/facturas/21': fac(21, MALO, 30000),
    'tiendas/demo/facturas/22': fac(22, MALO, 0, { etapa: 'despachado', guia: MALO, transportadora: MALO, despachoDir: MALO }),
    'tiendas/demo/facturas/23': fac(23, MALO, 0),
    'tiendas/demo/gastos/9': { id: 9, fecha: new Date().toISOString().slice(0, 10), cat: MALO, valor: 1000, nota: MALO, por: MALO },
    'tiendas/demo/live/5': { id: 5, nombre: MALO, cod: MALO, pre: 1000, ref: MALO, alt: MALO, src: 'live' },
    'tiendas/demo/config/marca': { json: JSON.stringify({ nombre: MALO, logo: '', cuentas: MALO }) },
  };
  await sembrar(p, { docs }); await entrar(p, 'dueno');

  // 1. Texto malicioso en todas las pantallas
  const pantallas = ['nueva', 'live', 'bazar', 'facturas', 'cartera', 'clientes', 'despachos', 'dashboard', 'admin', 'usuarios', 'equipo'];
  for (const pg of pantallas) { await p.evaluate(x => go(x), pg); await p.waitForTimeout(120); }
  await p.evaluate(() => { finSetTab('gastos'); finSetTab('lives'); lvhToggle(livesTodos()[0] && livesTodos()[0].id); finSetTab('resumen'); });
  await p.evaluate(() => { go('cartera'); carToggle(carGrupos()[0] && carGrupos()[0].k); });
  await p.evaluate(() => { go('clientes'); editarCliente(1); cerrarEditCliente(); crmMensaje(1); document.getElementById('modal-crm-msg').classList.add('hidden'); });
  await p.evaluate(() => { verFactura(21); cerrarModal(); verFactura(22); cerrarModal(); });
  await p.evaluate(() => { go('despachos'); setDespTab('despachado'); setDespTab('bodega'); });
  await p.evaluate(() => { go('live'); cerrarLive(); });
  await p.waitForTimeout(400);
  const xss = await p.evaluate(() => window.__xss || 0);
  ok(xss === 0, 'ningún texto de usuario se ejecuta como código (ejecuciones: ' + xss + ')');
  ok((await p.textContent('#lv-clientes-cierre')).includes('<img'), 'el texto se muestra tal cual, como texto');
  await p.evaluate(() => volverCaptura());

  // 2. Borrado masivo accidental: si un equipo queda sin datos, no vacía la nube
  await p.evaluate(() => { facturas = []; clientes = []; save(); });
  await p.waitForTimeout(500);
  ok((await nube(p, 'tiendas/demo/facturas/')).length === 3, 'un borrado masivo accidental no se sube a la nube');
  ok((await nube(p, 'tiendas/demo/clientes/')).length === 1, 'las clientas tampoco se borran en la nube');
  // la app recupera los datos de la nube al recargar
  await p.reload(); await entrar(p, 'dueno');
  ok(await p.evaluate(() => facturas.length) === 3, 'al recargar, los datos siguen ahí');

  // 3. Borrar UNA factura sí funciona (dueña)
  await p.evaluate(() => { go('facturas'); delF(23); }); await p.waitForTimeout(400);
  ok((await nube(p, 'tiendas/demo/facturas/')).length === 2, 'borrar una factura a propósito sí funciona');

  // 4. Reiniciar e Importar: solo la dueña, aunque se llamen por código
  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  await V.evaluate(() => { try { document.getElementById('reset-confirm-input').value = 'RESETEAR'; ejecutarReset(); } catch (e) {} });
  await V.waitForTimeout(400);
  ok((await nube(V, 'tiendas/demo/facturas/')).length === 2, 'un vendedor no puede reiniciar la tienda');
  // el vendedor no ve acciones de dinero en el detalle de factura
  await V.evaluate(() => { go('facturas'); verFactura(21); }); await V.waitForTimeout(200);
  const det = await V.textContent('#modal-det');
  ok(!/Pasar a/.test(det) && !/Registrar Abono|Liquidar/.test(det), 'el vendedor no ve "Pasar a 2ª opción" ni "Abonar" en la factura');
  await V.evaluate(() => cerrarModal());
  ok(!(await V.isVisible('#tf button[title*="liminar"]')), 'el vendedor no ve el botón de eliminar factura');

  // 5. Borrar una clienta y un gasto a propósito sí se sube; la dueña sí puede reiniciar
  await p.evaluate(() => { go('clientes'); delC(1); }); await p.waitForTimeout(300);
  ok((await nube(p, 'tiendas/demo/clientes/')).length === 0, 'borrar una clienta a propósito sí funciona');
  await p.evaluate(() => { go('admin'); finSetTab('gastos'); gBorrar(9); }); await p.waitForTimeout(300);
  ok((await nube(p, 'tiendas/demo/gastos/')).length === 0, 'borrar un gasto a propósito sí funciona');
  await p.evaluate(() => { go('dashboard'); abrirReset(); document.getElementById('reset-confirm-input').value = 'RESETEAR'; ejecutarReset(); });
  await p.waitForTimeout(400);
  ok((await nube(p, 'tiendas/demo/facturas/')).length === 0, 'la dueña sí puede reiniciar la tienda');
  ok(!p._errs.length && !V._errs.length, 'sin errores de JavaScript ' + p._errs.concat(V._errs).join(' | '));
};
