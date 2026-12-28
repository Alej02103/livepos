// Nueva factura: recibo en vivo, color de cada banco y venta completa tocando la pantalla
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');
const color = (p, s) => p.$eval(s, e => getComputedStyle(e).backgroundColor);

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const MALO = '<img src=x onerror="window.__xss=1">';
  await sembrar(p, { docs: { 'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '3001112233' } } });
  await entrar(p, 'vendedor');
  await p.setViewportSize({ width: 390, height: 800 });
  await p.evaluate(() => { document.querySelector('.nf-cab').style.transition = 'none'; go('nueva'); });

  await p.fill('#cli-search', 'ana'); await p.click('#cli-results > div');
  ok(await p.isVisible('#cli-selected') && !(await p.isVisible('#cli-buscar')), 'al elegir la clienta queda su ficha y se quita el buscador');
  ok(await p.isVisible('#dsc1'), 'en el celular también se puede escribir la descripción');
  await p.fill('#dsc1', MALO); await p.fill('#pre1', '35000'); await p.click('#it1 [aria-label="Agregar una"]');
  await p.click('.nf-mas'); await p.fill('#dsc2', 'Chaqueta'); await p.fill('#pre2', '70000');
  ok((await p.textContent('#rt')).replace(/\s/g, '') === '$140.000' && /3 prendas/.test(await p.textContent('#nf-n')), 'el recibo suma prendas y cantidades mientras se escribe');
  ok((await p.textContent('#nf-lineas')).includes('2 × <img') && !(await p.evaluate(() => window.__xss)), 'el recibo muestra el texto tal cual, sin ejecutarlo');

  await p.click('#f-metodos [data-m="Bancolombia"]');
  ok(await color(p, '.nf-cab') === 'rgb(253, 218, 36)' && await color(p, '.banco.on') === 'rgb(253, 218, 36)', 'Bancolombia pone el botón y el recibo en amarillo');
  await p.click('#f-metodos [data-m="Nequi"]');
  ok(await color(p, '.nf-cab') === 'rgb(32, 0, 32)', 'Nequi los pone en morado oscuro');
  await p.click('#f-mixto-btn'); await p.fill('#f-monto2', '40'); await p.selectOption('#f-metodo2', 'Efectivo');
  ok(/Nequi \$\s?100\.000 y Efectivo \$\s?40\.000/.test(await p.textContent('#nf-medio')), 'con dos medios dice cuánto va por cada uno');
  await p.click('#f3-seg [data-v="credito"]');
  ok(/Queda debiendo/.test(await p.textContent('#nf-medio')) && !(await p.isVisible('#f-pago')), 'si es fiado, el recibo dice que queda debiendo');
  await p.click('#f3-seg [data-v="contado"]'); await p.click('#f1-seg [data-v="Mayorista"]');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe en el celular');
  await p.click('.nf-crear'); await p.waitForTimeout(300);
  const f = (await nube(p, 'tiendas/demo/facturas/'))[0];
  ok(f && f.total === 140000 && f.canal === 'Mayorista' && f.estado === 'pagada' && f.abonos[0].metodo === 'Nequi' && f.abonos[0].valor === 100000 && f.abonos[1].valor === 40000 && f.vendedor === 'Paula', 'la venta queda guardada con canal, vendedora y los dos pagos');
  await p.evaluate(() => go('nueva'));
  ok((await p.textContent('#rt')).trim() === '$0' && !(await p.$('.banco.on')) && await p.isVisible('#cli-buscar'), 'la siguiente factura empieza limpia');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
