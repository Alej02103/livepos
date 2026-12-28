// Menú por módulos con pestañas
const { nuevaPagina, sembrar, entrar, ok } = require('./helpers');
const tabs = p => p.$$eval('#mod-tabs button', b => b[0].offsetParent ? b.map(x => x.textContent.trim()).join(',') : '');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  await sembrar(p, { docs: { 'tiendas/demo/config/bultos': { json: JSON.stringify([{ id: 1, creado: 1, nombre: 'Lote', costo: 1, fecha: '2026-12-01', precios: [{ nombre: 'Prendas', precio: 35000, cantidad: 4 }] }]) } } });
  await entrar(p, 'dueno');
  const espera = { facturas: 'Todas,Por cobrar', caja: '', clientes: '', despachos: '', inventario: 'Disponible,Compras' };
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
  // Ventas se despliega hacia abajo en el menú
  const sub = q => q.$$eval('#nav-sub-ventas button', b => b.filter(x => x.offsetParent || getComputedStyle(x.parentElement).position === 'fixed' && x.getClientRects().length).map(x => x.textContent.trim()).join(','));
  await p.click('#nav-clientes');
  ok(await sub(p) === '', 'fuera de Ventas la lista está cerrada');
  await p.click('#nav-ventas');
  ok(await sub(p) === 'Live,Bazar,Nueva factura' && await p.isVisible('#page-clientes') && await p.getAttribute('#nav-ventas', 'aria-expanded') === 'true', 'al tocar Ventas se despliegan Live, Bazar y Nueva factura sin cambiar de pantalla');
  await p.waitForTimeout(250);
  const posV = await p.$eval('#nav-ventas', b => b.getBoundingClientRect().bottom), posS = await p.$eval('#nav-sub-ventas', b => b.getBoundingClientRect().top), posF = await p.$eval('#nav-facturas', b => b.getBoundingClientRect().top);
  ok(posS >= posV && posF > posS, 'las opciones quedan debajo de Ventas y antes de Facturas');
  const malV = [];
  for (const t of ['live', 'bazar', 'nueva']) { await p.click('#nav-sub-ventas [data-t="' + t + '"]'); if (!(await p.$('#nav-sub-ventas [data-t="' + t + '"].active')) || (await p.$$('.sidebar .nav.active')).length !== 1 || await tabs(p) !== '' || await p.evaluate(() => modPagina) !== t) malV.push(t); }
  ok(!malV.length, 'cada opción de Ventas abre y queda marcada ' + malV.join(','));
  await p.click('#nav-ventas');
  ok(await sub(p) === '' && !!(await p.$('#nav-ventas.active')), 'al tocar Ventas otra vez se recoge');
  const C = await nuevaPagina(ctx); await C.setViewportSize({ width: 360, height: 760 }); await entrar(C, 'dueno');
  await C.click('#nav-ventas');
  const caja = await C.$eval('#nav-sub-ventas', d => { const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top > 0 && r.bottom <= document.querySelector('.sidebar').getBoundingClientRect().top + 4; });
  ok(await sub(C) === 'Live,Bazar,Nueva factura' && caja, 'en el celular la lista sale encima de la barra y cabe');
  await C.click('#nav-sub-ventas [data-t="live"]');
  ok(await C.isVisible('#page-live') && await sub(C) === '', 'en el celular al escoger se abre y la lista se cierra');
  await C.click('#nav-ventas'); await C.mouse.click(340, 200);
  ok(await sub(C) === '', 'en el celular se cierra al tocar por fuera');
  // Finanzas también se despliega: para poner un gasto se entra directo a Gastos
  await p.click('#nav-clientes'); await p.click('#nav-finanzas');
  ok(await p.$$eval('#nav-sub-finanzas button', b => b.map(x => x.textContent.trim()).join(',')) === 'Resumen,Gastos,Lives' && await p.isVisible('#page-clientes'), 'Finanzas despliega Resumen, Gastos y Lives sin abrir los números');
  await p.click('#nav-sub-finanzas [data-t="admin-gastos"]');
  ok(await p.isVisible('#g-valor') && !(await p.isVisible('#fin-kpis')) && !(await p.isVisible('#fin-com-card')) && !!(await p.$('#nav-sub-finanzas [data-t="admin-gastos"].active')) && (await p.$$('#nav-sub-finanzas .active')).length === 1, 'en Gastos no se ven las ganancias ni las comisiones');
  await p.click('#nav-sub-finanzas [data-t="admin-resumen"]');
  ok(await p.isVisible('#d-impacto') && await p.isVisible('#fin-vend'), 'el resumen de Finanzas trae ventas por vendedor y moda circular');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
  await C.click('#nav-tienda'); await C.click('#nav-sub-tienda [data-t="equipo"]');
  ok(await C.isVisible('#usr-lista') && await C.isVisible('#tb-equipo button'), 'en el celular el dueño llega a Usuarios y roles desde Mi tienda');
  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  await V.click('#nav-facturas');
  ok(await tabs(V) === '', 'la vendedora no ve la pestaña Por cobrar');
};
