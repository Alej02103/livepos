// Modo Live y Bazar: flechas, obsequios, 2ª opción, cierre, facturación y pasar a 2ª opción
const { nuevaPagina, sembrar, entrar, nube, filaLive, ok } = require('./helpers');
const foco = p => p.evaluate(() => document.activeElement && document.activeElement.dataset.f);

module.exports = async ctx => {
  const p = await nuevaPagina(ctx); await sembrar(p); await entrar(p, 'dueno');
  await p.evaluate(() => go('live')); await p.waitForTimeout(150);
  ok((await p.textContent('.lv-head')).includes('2ª opción'), 'columna 2ª opción');

  // flechas
  await p.click('#lv-tabla .lv-new input[data-f="ref"]');
  await p.keyboard.type('Blusa'); await p.keyboard.press('ArrowLeft');
  ok(await foco(p) === 'ref', '← en medio del texto no salta');
  await p.keyboard.press('End'); await p.keyboard.press('ArrowRight');
  ok(await foco(p) === 'cod', '→ al final pasa a Código');
  await p.keyboard.type('7'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('30');
  await p.keyboard.press('ArrowRight'); await p.keyboard.type('Ana'); await p.keyboard.press('ArrowRight');
  ok(await foco(p) === 'alt', '→ llega hasta 2ª opción');
  await p.keyboard.type('Luisa'); await p.keyboard.press('Enter');
  // obsequio (sin precio) y otra prenda
  await filaLive(p, ['Medias', '8', '', 'Ana']);
  await filaLive(p, ['Jean', '9', '50', 'Ana']);
  await p.waitForTimeout(300);
  ok(await p.textContent('#lv-total') === '$80.000', 'total $80.000 (obsequio en $0)');

  // cerrar y facturar
  await p.click('#btn-cerrar-live'); await p.waitForTimeout(200);
  ok(p._dialogs.some(d => /obsequio/.test(d)), 'avisa que hay obsequios');
  await p.click('#btn-facturar-todos');
  ok(p._dialogs.some(x => /quién vendió/.test(x)) && !(await nube(p, 'tiendas/demo/facturas/')).length, 'no factura el live sin decir quién vendió');
  await p.selectOption('#lv-vend-global', { index: 1 });
  await p.click('#btn-facturar-todos'); await p.waitForTimeout(400);
  const f = (await nube(p, 'tiendas/demo/facturas/'))[0] || {};
  ok(f.total === 80000 && f.items && f.items.length === 3, 'factura de Ana por $80.000 con 3 prendas');
  ok(f.items && f.items.some(i => i.obsequio) && f.items.some(i => i.alt === 'Luisa') && /^\d{4}-\d{2}-\d{2}$/.test(f.liveId || ''), 'guarda obsequio, 2ª opción y fecha del live');

  // pasar a la 2ª opción
  await p.evaluate(() => { window.open = () => {}; verFactura(facturas[0].id); }); await p.waitForTimeout(200);
  await p.click('.items-det button:has-text("Pasar a Luisa")'); await p.waitForTimeout(400);
  const fs = await nube(p, 'tiendas/demo/facturas/');
  const ana = fs.find(x => x.clienteNombre === 'Ana'), lui = fs.find(x => x.clienteNombre === 'Luisa');
  ok(ana && ana.total === 50000 && lui && lui.total === 30000 && lui.items[0].desde === 'Ana', 'la prenda pasa a Luisa y el total de Ana baja');

  // Bazar: hoja aparte, sin código
  await p.evaluate(() => { cerrarModal(); go('bazar'); }); await p.waitForTimeout(200);
  ok(!(await p.isVisible('.lv-head > div:nth-child(3)')), 'bazar sin columna Código');
  await filaLive(p, ['Vestido', '45', 'Rosa']);
  await p.evaluate(() => go('live')); await p.waitForTimeout(150);
  ok((await p.$$('#lv-tabla .lv-row:not(.lv-new)')).length === 0, 'el bazar no se mezcla con el live');
  await p.evaluate(() => go('bazar')); await p.click('#btn-cerrar-live'); await p.waitForTimeout(150);
  await p.click('#btn-facturar-todos'); await p.waitForTimeout(300);
  const rosa = (await nube(p, 'tiendas/demo/facturas/')).find(x => x.clienteNombre === 'Rosa');
  ok(rosa && rosa.canal === 'Bazar Fotográfico' && /-bazar$/.test(rosa.liveId), 'factura del bazar con su canal y fecha');
  // Al abrir el live, si la persona ya empezó a escribir, el cursor no salta a otra fila
  ok(await p.evaluate(async () => {
    go('facturas'); go('live');
    const e = document.querySelector('#lv-tabla .lv-new input[data-f="ref"]'); e.focus(); e.value = 'Bl'; e.dispatchEvent(new Event('input', { bubbles: true }));
    const antes = document.activeElement; await new Promise(r => setTimeout(r, 120));
    return document.activeElement === antes && antes.value === 'Bl';
  }), 'al empezar a escribir rápido, el cursor se queda en la misma prenda');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
