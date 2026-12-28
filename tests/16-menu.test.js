// Menú por módulos con pestañas
const { nuevaPagina, sembrar, entrar, ok } = require('./helpers');
const tabs = p => p.$$eval('#mod-tabs button', b => b[0].offsetParent ? b.map(x => x.textContent.trim()).join(',') : '');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  await sembrar(p, { docs: { 'tiendas/demo/config/bultos': { json: JSON.stringify([{ id: 1, creado: 1, nombre: 'Lote', costo: 1, fecha: '2026-12-01', precios: [{ nombre: 'Prendas', precio: 35000, cantidad: 4 }] }]) } } });
  await entrar(p, 'dueno');
  const espera = { ventas: 'Nueva factura,Live,Bazar', facturas: 'Todas,Por cobrar', caja: '', clientes: '', despachos: '', inventario: 'Disponible,Compras', finanzas: 'Resumen,Gastos,Comisiones,Lives', tienda: 'Datos,Cobros,Usuarios' };
  const mal = [];
  for (const k of Object.keys(espera)) { await p.click('#nav-' + k); const t = await tabs(p); if (t !== espera[k] || !(await p.$('#nav-' + k + '.active'))) mal.push(k + ': ' + t); }
  ok(!mal.length, 'cada módulo tiene sus pestañas ' + mal.join(' | '));
  // Cada pestaña abre y queda marcada
  const malas = [];
  for (const k of Object.keys(espera)) {
    await p.click('#nav-' + k); const n = espera[k] ? espera[k].split(',').length : 0;
    for (let i = 0; i < n; i++) { await p.click('#mod-tabs button >> nth=' + i); if (!(await p.$('#mod-tabs button:nth-child(' + (i + 1) + ').on')) || (await p.$$('#mod-tabs .on')).length !== 1) malas.push(k + i); }
  }
  ok(!malas.length, 'cada pestaña abre y queda marcada ' + malas.join(','));
  await p.click('#nav-inventario'); await p.click('#mod-tabs [data-t="bultos-disponible"]');
  ok(await p.isVisible('#bl-disponible') && !(await p.isVisible('#bl-compras')), 'Inventario separa lo disponible de las compras');
  await p.click('#nav-ventas'); await p.click('#mod-tabs [data-t="live"]'); await p.click('#nav-clientes'); await p.click('#nav-ventas');
  ok(await p.isVisible('#page-live'), 'al volver a Ventas sigue en la pestaña donde iba');
  await p.click('#nav-finanzas'); await p.click('#mod-tabs [data-t="admin-resumen"]');
  ok(await p.isVisible('#d-impacto') && await p.isVisible('#fin-vend'), 'el resumen de Finanzas trae ventas por vendedor y moda circular');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  await V.click('#nav-facturas');
  ok(await tabs(V) === '', 'la vendedora no ve la pestaña Por cobrar');
};
