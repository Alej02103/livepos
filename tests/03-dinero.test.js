// Cartera (pago repartido), gastos, finanzas y comisiones
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const hoy = new Date(), d = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.toLocaleDateString('es-CO'); };
  const F = (id, num, cid, nom, dias, total, saldo, canal, vend) => ({ id, num, clienteId: cid, clienteNombre: nom, canal: canal || 'TikTok Live', vendedor: vend || 'Paula', fecha: d(dias), items: [{ ref: 'Blusa', pre: total, can: 1, sub: total }], total, estado: saldo ? 'pendiente' : 'pagada', saldo, abonos: saldo === total ? [] : [{ fecha: d(dias), valor: total - saldo, metodo: 'Nequi' }] });
  const docs = {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana Gómez', telefono: '3001112233' },
    'tiendas/demo/clientes/2': { id: 2, nombre: 'Blank', telefono: '' },
    'tiendas/demo/facturas/11': F(11, 'F-0011', 1, 'Ana Gómez', 20, 50000, 30000),
    'tiendas/demo/facturas/12': F(12, 'F-0012', 1, 'Ana Gómez', 3, 40000, 40000),
    'tiendas/demo/facturas/13': F(13, 'F-0013', 2, 'Blank', 0, 92000, 92000, 'Mayorista', 'Camilo'),
  };
  await sembrar(p, { docs }); await entrar(p, 'dueno');

  // Cartera
  await p.evaluate(() => go('cartera')); await p.waitForTimeout(200);
  ok(await p.textContent('#c0') === '$162.000' && (await p.$$('.car-card')).length === 2, 'cartera: $162.000 en 2 clientas');
  await p.click('.car-card:has-text("Ana") button:has-text("Registrar pago")'); await p.waitForTimeout(150);
  await p.fill('#abono-monto', '50000'); await p.click('#abono-metodos button >> nth=0');
  await p.click('#modal-abono button:has-text("Registrar Pago")'); await p.waitForTimeout(300);
  const f11 = await nube(p, 'tiendas/demo/facturas/11'), f12 = await nube(p, 'tiendas/demo/facturas/12');
  ok(f11.estado === 'pagada' && f12.saldo === 20000, 'pago de $50.000 se reparte de la factura más vieja a la más nueva');

  // Gastos y Finanzas
  await p.evaluate(() => { go('admin'); finSetPeriodo('dia'); finSetTab('gastos'); }); await p.waitForTimeout(150);
  await p.selectOption('#g-cat', 'Envíos y domicilios'); await p.fill('#g-valor', '20'); await p.click('#fin-gastos .fin-form-btn'); await p.waitForTimeout(200);
  ok((await nube(p, 'tiendas/demo/gastos/')).some(g => g.valor === 20000), 'gasto de $20.000 guardado en la nube');
  await p.evaluate(() => finSetTab('resumen')); await p.waitForTimeout(150);
  const k = await p.$$eval('#fin-kpis .mv', e => e.map(x => x.textContent));
  ok(k[0] === '$92.000' && k[2] === '$20.000' && k[3] === '$72.000', 'resumen del día: vendido, gastos y lo que quedó (' + k.join(' | ') + ')');

  // Comisiones
  ok(await p.isVisible('#fin-resumen #com-tabla'), 'las comisiones salen dentro del resumen');
  await p.click('#fin-com-card button:has-text("Configurar %")');
  await p.fill('#com-pcts input[data-canal="Mayorista"]', '5'); await p.press('#com-pcts input[data-canal="Mayorista"]', 'Tab'); await p.waitForTimeout(150);
  ok((await p.textContent('#com-tabla')).includes('$4.600'), 'comisión 5% de Camilo sobre $92.000 = $4.600');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
