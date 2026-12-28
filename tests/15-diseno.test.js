// Diseño: ninguna pantalla se sale hacia los lados en el celular, y las facturas se ven como tarjetas
const { nuevaPagina, sembrar, entrar, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const hoy = new Date().toLocaleDateString('es-CO');
  const docs = { 'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana Lucía Restrepo de la Cruz', telefono: '3001112233' },
    'tiendas/demo/config/bultos': { json: JSON.stringify([{ id: 1, creado: 1, nombre: 'Lote', costo: 800000, fecha: '2026-12-01', precios: [{ nombre: 'Prendas', precio: 35000, cantidad: 40 }] }]) } };
  ['TikTok Live', 'Tienda Física', 'Mayorista', 'Bazar Fotográfico'].forEach((canal, i) => { docs['tiendas/demo/facturas/' + (i + 1)] = { id: i + 1, num: 'F-000' + (i + 1), clienteId: 1, clienteNombre: 'Ana Lucía Restrepo de la Cruz', canal, vendedor: 'Paula', fecha: hoy, items: [{ ref: 'Blusa', cod: '1', pre: 1250000, can: 1, sub: 1250000 }], total: 1250000, saldo: i ? 1250000 : 0, estado: i ? 'pendiente' : 'pagada', abonos: [] }; });
  await sembrar(p, { docs }); await entrar(p, 'dueno');
  await p.setViewportSize({ width: 360, height: 760 });
  const anchas = [];
  for (const x of ['nueva', 'live', 'bazar', 'facturas', 'cartera', 'caja', 'clientes', 'despachos', 'bultos', 'dashboard', 'admin', 'usuarios', 'equipo']) {
    await p.evaluate(k => go(k), x); await p.waitForTimeout(80);
    const d = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (d > 0) anchas.push(x + ' (+' + d + ')');
  }
  ok(!anchas.length, 'ninguna pantalla se sale hacia los lados en el celular ' + anchas.join(', '));
  await p.evaluate(() => go('facturas'));
  ok(await p.$$eval('#tf tr', t => t.every(r => [...r.querySelectorAll('button')].every(b => b.getBoundingClientRect().right <= innerWidth))), 'en el celular los botones de cada factura quedan a la vista');
  await p.evaluate(() => go('caja'));
  ok(await p.isVisible('#tb-caja'), 'Cierre de caja tiene su título');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
