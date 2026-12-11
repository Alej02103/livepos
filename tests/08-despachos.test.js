// Despachos: buscar una guía y rastrearla
const { nuevaPagina, sembrar, entrar, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const fac = (id, nom, extra) => Object.assign({ id, num: 'F-00' + id, clienteId: id, clienteNombre: nom, canal: 'TikTok Live', vendedor: '', fecha: '1/12/2026', items: [{ ref: 'Blusa', pre: 30000, can: 1, sub: 30000 }], total: 30000, saldo: 0, estado: 'pagada', abonos: [] }, extra);
  await sembrar(p, { docs: {
    'tiendas/demo/clientes/31': { id: 31, nombre: 'Ana Martínez', telefono: '3001112233' },
    'tiendas/demo/clientes/32': { id: 32, nombre: 'Luisa Vélez', telefono: '3004445566' },
    'tiendas/demo/facturas/31': fac(31, 'Ana Martínez', { etapa: 'despachado', tipoEnvio: 'nacional', transportadora: 'Interrapidísimo', guia: '240011223344' }),
    'tiendas/demo/facturas/32': fac(32, 'Luisa Vélez', { etapa: 'entregado', tipoEnvio: 'nacional', transportadora: 'Coordinadora', guia: '99887766554' }),
  } });
  await entrar(p, 'dueno');
  await p.evaluate(() => go('despachos'));
  await p.fill('#desp-q', '1122');
  ok((await p.textContent('#desp-lista')).includes('Ana Martínez') && !(await p.textContent('#desp-lista')).includes('Luisa'), 'buscar por parte de la guía encuentra el pedido');
  await p.fill('#desp-q', 'luisa');
  ok((await p.textContent('#desp-lista')).includes('Entregado'), 'la búsqueda incluye pedidos ya entregados y dice en qué etapa están');
  await p.fill('#desp-q', '4445566');
  ok((await p.textContent('#desp-lista')).includes('Luisa Vélez'), 'también busca por teléfono');
  const urls = await p.evaluate(() => [rastreoURL(facturas.find(f => f.id === 31)), rastreoURL(facturas.find(f => f.id === 32))]);
  ok(urls[0].includes('interrapidisimo.com') && /google\.com\/search.*99887766554/.test(urls[1]), 'cada guía tiene su enlace de rastreo');
  await p.fill('#desp-q', '');
  ok(await p.isVisible('#desp-tab-bodega'), 'al borrar la búsqueda vuelven las pestañas');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
