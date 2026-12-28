// Plazo para pagar, link de pago, política de cambios e impacto de moda circular
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const H = 3600e3, ahora = Date.now();
  const hoy = new Date().toLocaleDateString('es-CO');
  const fac = (id, nom, extra) => Object.assign({ id, num: 'F-' + String(id).slice(-4), clienteId: 1, clienteNombre: nom, clienteTel: '3001112233', canal: 'TikTok Live', vendedor: '', fecha: hoy,
    items: [{ ref: 'Blusa', pre: 30000, can: 1, sub: 30000 }, { ref: 'Jean', pre: 0, can: 1, sub: 0, obsequio: true }], total: 30000, saldo: 30000, estado: 'pendiente', abonos: [] }, extra);
  const idV = ahora - 50 * H, idA = ahora - 45 * H, idB = ahora - 80 * H, idP = ahora - 90 * H;
  await sembrar(p, { docs: {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '3001112233' },
    ['tiendas/demo/facturas/' + idV]: fac(idV, 'Vencida Ana'),
    ['tiendas/demo/facturas/' + idA]: fac(idA, 'Casi Luisa'),
    ['tiendas/demo/facturas/' + idB]: fac(idB, 'Abonó Paola', { saldo: 10000, abonos: [{ id: 1, fecha: hoy, valor: 20000, metodo: 'Nequi', nota: '' }] }),
    ['tiendas/demo/facturas/' + idP]: fac(idP, 'Pagó Diana', { saldo: 0, estado: 'pagada', abonos: [{ id: 2, fecha: hoy, valor: 30000, metodo: 'Nequi', nota: '' }] }),
    'tiendas/demo/config/marca': { json: JSON.stringify({ nombre: 'Otra Vida', logo: '', cuentas: 'Nequi 300 000 0000', linkPago: 'https://pago.ejemplo/ov', politica: 'Cambios en 5 días con la prenda sin usar.' }) },
  } });
  await entrar(p, 'dueno');
  await p.evaluate(() => { window.open = u => { window.__url = u; }; go('facturas'); });

  const tabla = await p.textContent('#tf');
  ok(await p.isVisible('#fx-vencidas') && (await p.textContent('#fx-vencidas')).includes('1 apartado'), 'avisa que hay 1 apartado sin pagar con el plazo vencido (48 h por defecto)');
  ok(/Venció hace/.test(tabla) && /Vence en/.test(tabla), 'semáforo: rojo para la vencida y amarillo para la que está por vencer');
  ok((tabla.match(/Venció|Vence en/g) || []).length === 2, 'las facturas con abonos o pagadas no tienen semáforo');

  await p.click('.fx-bar .desp-tab[data-e=vencida]');
  const filtrada = await p.textContent('#tf');
  ok(filtrada.includes('Vencida Ana') && !filtrada.includes('Casi Luisa'), 'el filtro "Vencidas" muestra solo las vencidas');

  await p.evaluate(id => verFactura(id), idV);
  ok((await p.textContent('#modal-det')).includes('Venció el plazo'), 'el detalle explica que venció y qué hacer');
  await p.click('#modal-det button:has-text("Darle 24 h más")');
  ok(await p.evaluate(id => !plazoVencido(facturas.find(f => f.id === id)), idV), 'darle 24 h más la saca de vencidas');
  ok(!!(await nube(p, 'tiendas/demo/facturas/' + idV)).plazoHasta, 'el nuevo plazo queda guardado en la nube');
  await p.evaluate(() => cerrarModal());

  const msg = await p.evaluate(id => { enviarWhatsApp(id); return decodeURIComponent(window.__url.split('text=')[1]); }, idA);
  ok(msg.includes('Te lo apartamos hasta') && msg.includes('https://pago.ejemplo/ov') && msg.includes('Cambios en 5 días'), 'el WhatsApp lleva el plazo, el link de pago y la política de cambios');

  await p.click('#nav-tienda'); await p.click('#nav-sub-tienda [data-t="usuarios-cobros"]');
  ok(await p.inputValue('#cobro-plazo') === '48', 'Mi tienda muestra el plazo (48 h por defecto)');
  await p.selectOption('#cobro-plazo', '0'); await p.click('#cobros-card button:has-text("Guardar")');
  await p.evaluate(() => go('facturas'));
  ok(!(await p.isVisible('#fx-vencidas')) && !/Venció|Vence en/.test(await p.textContent('#tf')), 'sin plazo no hay semáforo');
  ok(JSON.parse((await nube(p, 'tiendas/demo/config/ajustes')).json).plazoPago === 0, 'el plazo queda guardado para todo el equipo');

  await p.evaluate(() => go('dashboard'));
  ok((await p.textContent('#d-imp-mes')).trim() === '8', 'impacto: cuenta las prendas con segunda vida del mes, obsequios incluidos');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
