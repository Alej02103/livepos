// Cambios y devoluciones, saldo a favor, apartados sin pagar, y comisión de quien vende y quien factura
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const es = d => new Date(Date.now() - d * 864e5).toLocaleDateString('es-CO'), hoy = es(0), viejo = Date.now() - 5 * 864e5;
  const it = (ref, pre, x) => Object.assign({ ref, cod: '1', pre, can: 1, sub: pre }, x);
  const fac = (id, x) => Object.assign({ id, num: 'F-' + id, clienteId: 1, clienteNombre: 'Ana', canal: 'Tienda Física', vendedor: 'Paula', modalidad: 'contado', fecha: hoy, estado: 'pagada', saldo: 0, abonos: [] }, x);
  const pend = (id, cid, nom, items) => fac(id, { clienteId: cid, clienteNombre: nom, canal: 'TikTok Live', facturador: 'Caro', modalidad: 'credito', fecha: es(5), items, total: items.reduce((s, i) => s + i.sub, 0), saldo: items.reduce((s, i) => s + i.sub, 0), estado: 'pendiente' });
  const D = {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '300' }, 'tiendas/demo/clientes/2': { id: 2, nombre: 'Luz', telefono: '301' }, 'tiendas/demo/clientes/3': { id: 3, nombre: 'Sol', telefono: '302' },
    'tiendas/demo/config/bultos': { json: JSON.stringify([{ id: 1, creado: 1, nombre: 'L', costo: 1, fecha: '2026-01-01', precios: [{ nombre: 'Prendas', precio: 40000, cantidad: 10 }] }]) },
    'tiendas/demo/facturas/201': fac(201, { items: [it('Blusa', 40000), it('Falda', 30000)], total: 70000, abonos: [{ id: 'x1', fecha: hoy, valor: 70000, metodo: 'Efectivo' }] }),
    'tiendas/demo/facturas/202': fac(202, { items: [it('Jean', 40000)], total: 40000, abonos: [{ id: 'x2', fecha: hoy, valor: 40000, metodo: 'Nequi' }] }),
  };
  [[viejo, 2, 'Luz', [it('Saco', 40000)]], [viejo + 1, 3, 'Sol', [it('Top', 20000, { alt: 'Ana' })]], [viejo + 2, 3, 'Sol', [it('Short', 25000)]]].forEach(([id, c, n, i]) => { D['tiendas/demo/facturas/' + id] = pend(id, c, n, i); });
  await sembrar(p, { docs: D }); await entrar(p, 'dueno');
  const F = id => nube(p, 'tiendas/demo/facturas/' + id);
  const disp = () => p.evaluate(() => calcBultos().precios[0].disponibles);
  const antes = await disp();

  // 1) Devuelve el dinero de una prenda
  await p.evaluate(() => { go('facturas'); verFactura(201); }); await p.click('#det-devolver');
  await p.click('#dev-ok'); ok(/Marca la prenda/.test(await p.textContent('#dev-msg')), 'pide marcar qué devuelve');
  await p.check('#dev-body [data-i="0"]'); await p.click('#dev-motivos [data-v="No le quedó"]');
  await p.click('#dev-ok'); ok(/qué hacemos/.test(await p.textContent('#dev-msg')), 'si ya pagó, pregunta qué hacer con el dinero');
  await p.click('#dev-salidas [data-v="dinero"]'); await p.click('#dev-metodos [data-m="Efectivo"]'); await p.click('#dev-ok'); await p.waitForTimeout(300);
  let f = await F(201);
  ok(f.total === 30000 && f.saldo === 0 && f.estado === 'pagada' && f.items.length === 1 && f.devoluciones[0].valor === 40000, 'la prenda sale de la factura y queda anotada');
  ok(await p.evaluate(() => cajaDatos(hoyISO()).efectivo) === 30000, 'los $40.000 devueltos salen de la caja de hoy');
  ok(await disp() === antes + 1, 'la prenda vuelve a lo disponible');
  ok(/Devoluciones/.test(await p.textContent('#det-body')), 'la factura muestra la devolución');
  await p.evaluate(() => cerrarModal());

  // 2) Cambio por otra prenda, con defecto (no vuelve a la venta)
  await p.evaluate(() => devAbrir(202));
  await p.click('#dev-motivos [data-v="Defecto"]');
  ok(!(await p.isChecked('#dev-vuelve')), 'con defecto no vuelve a la venta');
  await p.click('#dev-salidas [data-v="cambio"]'); await p.click('#dev-ok'); await p.waitForTimeout(300);
  ok(await disp() === antes + 1, 'la dañada no suma a lo disponible');
  ok(await p.isVisible('#page-nueva') && /40\.000/.test(await p.textContent('#nf-favor')) && await p.inputValue('#f0') === '1', 'abre la factura nueva con la clienta y su saldo a favor');
  await p.fill('#pre1', '55000');
  ok((await p.textContent('#rt')).includes('15.000'), 'solo paga la diferencia');
  await p.click('#f-metodos [data-m="Nequi"]'); await p.click('.nf-crear'); await p.waitForTimeout(300);
  f = await p.evaluate(() => facturas.find(x => x.total === 55000));
  ok(f.estado === 'pagada' && f.abonos[0].metodo === 'Saldo a favor' && f.abonos[0].valor === 40000 && f.abonos[1].valor === 15000 && await p.evaluate(() => saldoFavor(1)) === 0, 'gasta el saldo a favor y paga $15.000');
  ok(await p.evaluate(() => { const d = cajaDatos(hoyISO()); return d.porMet.Nequi.total === 55000 && !d.porMet['Saldo a favor']; }), 'el saldo a favor no cuenta como plata en la caja');

  // 3) Apartados que no pagaron
  await p.evaluate(() => go('despachos')); await p.click('#desp-tab-desempacar');
  ok((await p.textContent('#desp-tab-desempacar .desp-n')) === '3' && /2ª: Ana/.test(await p.textContent('#desp-lista')), 'muestra los vencidos y su 2ª opción');
  await p.click('#desp-liberar'); await p.waitForTimeout(300);
  f = await F(viejo);
  ok(f.total === 0 && f.saldo === 0 && f.items.length === 0 && f.devoluciones[0].motivo === 'No pagó' && f.desempacar, 'libera las que no tienen 2ª opción y quita la deuda');
  ok((await F(viejo + 1)).items.length === 1, 'la que tiene 2ª opción se deja para decidir');
  ok(await p.evaluate(() => gruposDesp('bodega').every(a => a.every(x => x.items.length))), 'lo liberado no sale como pedido para empacar');
  await p.click('#desp-lista button:has-text("Ya volvió a la tienda") >> nth=0'); await p.waitForTimeout(200);
  ok((await nube(p, 'tiendas/demo/facturas/')).filter(x => x.desempacado).length === 1, 'bodega marca lo que ya desempacó');
  ok(await p.evaluate(() => { go('clientes'); return /No pagó 1 vez/.test(document.getElementById('page-clientes').textContent); }), 'la clienta queda marcada como que no pagó');

  // 4) Comisiones: 10% a quien vende, 2% a quien factura el live
  const com = await p.evaluate(() => { AJUSTES.comision = { pct: { 'TikTok Live': 10 }, fact: 2, base: 'vendido' }; return comCalcular({ fs: [{ canal: 'TikTok Live', vendedor: 'Paula', facturador: 'Caro', total: 100000, saldo: 0 }, { canal: 'TikTok Live', vendedor: 'Paula', facturador: 'Paula', total: 100000, saldo: 0 }] }).map(x => x.vendedor + x.com).join(); });
  ok(com === 'Paula20000,Caro2000', 'el que vende gana 10% y el que factura su parte, sin pagar doble a la misma persona: ' + com);
  await p.evaluate(() => go('admin')); await p.click('#mod-tabs [data-t="admin-comisiones"]'); await p.click('#fin-com-card button:has-text("Configurar")');
  await p.fill('#com-fact', '3'); await p.press('#com-fact', 'Tab'); await p.waitForTimeout(200);
  ok(JSON.parse((await nube(p, 'tiendas/demo/config/ajustes')).json).comision.fact === 3, 'el porcentaje de quien factura queda guardado');

  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  await V.evaluate(() => { go('facturas'); verFactura(201); });
  ok(!(await V.$('#det-devolver')), 'la vendedora no hace devoluciones si no le das el permiso');
  ok(!p._errs.length && !V._errs.length, 'sin errores de JavaScript ' + p._errs.concat(V._errs).join(' | '));
};
