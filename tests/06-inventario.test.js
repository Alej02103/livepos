// Inventario único: compras con prendas por precio y nombre libre
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  await sembrar(p, { docs: { 'tiendas/demo/config/ajustes': { json: JSON.stringify({ modoInv: 'completo', alertaMin: 5 }) } } });
  await entrar(p, 'dueno');
  ok(await p.isVisible('#nav-bultos') && (await p.textContent('#nav-bultos')).includes('Inventario') && !(await p.isVisible('#nav-inventario')),
    'un solo inventario en el menú, aunque la tienda tuviera otro modo');

  await p.evaluate(() => go('bultos'));
  await p.click('#tb-bultos button:has-text("Registrar compra")');
  await p.fill('#bl-costo', '2000000');
  const fila = n => p.locator('#bl-precios .bl-prow').nth(n);
  await fila(0).locator('[data-k=nombre]').fill('Camisas');
  await fila(0).locator('[data-k=precio]').fill('10'); await fila(0).locator('[data-k=precio]').blur();
  await fila(0).locator('[data-k=cantidad]').fill('500');
  await p.click('text=Otra línea');
  ok(await fila(1).locator('[data-k=nombre]').inputValue() === 'Camisas', 'la línea nueva repite el último nombre');
  await fila(1).locator('[data-k=nombre]').fill('Pantalones');
  await fila(1).locator('[data-k=precio]').fill('5'); await fila(1).locator('[data-k=precio]').blur();
  await fila(1).locator('[data-k=cantidad]').fill('100');
  await p.click('text=Guardar compra'); await p.waitForTimeout(300);

  const b = await p.evaluate(() => bultos[0]);
  ok(b && /^Compra del /.test(b.nombre) && b.precios.length === 2, 'la compra se guarda con nombre automático y dos líneas');
  ok(JSON.parse((await nube(p, 'tiendas/demo/config/bultos')).json).length === 1, 'la compra queda en la nube');

  // Una venta de 2 camisas de $10.000 descuenta lo disponible
  await p.evaluate(() => { facturas.unshift({ id: nubeUid(), num: 'F-0009', clienteId: 1, clienteNombre: 'Ana', canal: 'Bazar', vendedor: '', fecha: today(), items: [{ ref: 'Camisa', pre: 10000, can: 2, sub: 20000 }], total: 20000, saldo: 0, estado: 'pagada', abonos: [] }); save(); });
  const d = await p.evaluate(() => calcBultos().precios);
  const diez = d.find(x => x.precio === 10000), cinco = d.find(x => x.precio === 5000);
  ok(diez && diez.disponibles === 498 && diez.nombres.includes('Camisas'), 'quedan 498 camisas de $10.000');
  ok(cinco && cinco.disponibles === 100 && cinco.nombres.includes('Pantalones'), 'quedan 100 pantalones de $5.000');
  await p.evaluate(() => renderBultos());
  ok((await p.textContent('#bultos-cont')).includes('500 camisas de $10.000'), 'la compra muestra lo que llegó con sus nombres');

  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  ok(!(await V.isVisible('#nav-bultos')), 'el vendedor no ve el inventario');
  ok(!p._errs.length && !V._errs.length, 'sin errores de JavaScript ' + p._errs.concat(V._errs).join(' | '));
};
