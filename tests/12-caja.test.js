// Cierre de caja: medio de pago en ventas de contado, conteo, bloqueo del día, aprobar y reabrir
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const d = new Date(), ayer = new Date(Date.now() - 864e5);
  const hoy = d.toLocaleDateString('es-CO'), fAyer = ayer.toLocaleDateString('es-CO');
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const HOY = iso(d), AYER = iso(ayer);
  const fac = (id, extra) => Object.assign({ id, num: 'F-' + id, clienteId: 1, clienteNombre: 'Ana', clienteTel: '', canal: 'Tienda Física', vendedor: 'Paula', modalidad: 'credito', fecha: hoy,
    items: [{ dsc: 'Blusa', pre: 40000, can: 1, sub: 40000 }], total: 40000, saldo: 40000, estado: 'pendiente', abonos: [] }, extra);
  await sembrar(p, { docs: {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '3001112233' },
    'tiendas/demo/facturas/101': fac(101, { saldo: 20000, abonos: [{ id: 'a1', fecha: hoy, valor: 20000, metodo: 'Nequi', nota: '' }] }),
    'tiendas/demo/facturas/102': fac(102, { fecha: fAyer, modalidad: 'contado', saldo: 0, estado: 'pagada', abonos: [{ id: 'a2', fecha: fAyer, valor: 40000, metodo: 'Efectivo', nota: '' }] }),
  } });

  // 1) Venta de contado: LIVEpos pide cómo pagó y guarda el pago (con dos medios)
  await entrar(p, 'dueno');
  await p.evaluate(() => { go('nueva'); document.getElementById('f0').value = '1'; document.getElementById('pre1').value = '70000'; document.getElementById('f3').value = 'contado'; fPagoPintar(); });
  ok(await p.isVisible('#f-pago'), 'en contado aparece "¿Cómo pagó?"');
  await p.evaluate(() => crearFactura());
  ok(p._dialogs.some(x => /Elige cómo pagó/.test(x)), 'no deja guardar una venta de contado sin el medio de pago');
  await p.click('#f-metodos [data-m="Efectivo"]');
  await p.click('#f-mixto-btn');
  await p.fill('#f-monto2', '20'); await p.selectOption('#f-metodo2', 'Nequi');
  await p.evaluate(() => crearFactura());
  const nueva = await p.evaluate(() => facturas.find(f => f.total === 70000));
  ok(nueva && nueva.estado === 'pagada' && nueva.abonos.length === 2 && nueva.abonos[0].metodo === 'Efectivo' && nueva.abonos[0].valor === 50000 && nueva.abonos[1].valor === 20000, 'la venta queda pagada con $50.000 en efectivo y $20.000 por Nequi');
  await p.evaluate(() => { go('nueva'); document.getElementById('f3').value = 'credito'; fPagoPintar(); });
  ok(!(await p.isVisible('#f-pago')), 'en crédito no pregunta cómo pagó');
  await p.evaluate(() => cerrarSesion());

  // 2) La vendedora hace el cierre
  await entrar(p, 'vendedor');
  ok(await p.isVisible('#nav-caja'), 'la vendedora ve "Caja"');
  ok((await p.textContent('#nav-caja-n')).trim() === '1', 'el menú avisa que falta cerrar un día');
  await p.evaluate(() => go('caja'));
  ok((await p.textContent('#caja-avisos')).includes('Falta cerrar la caja'), 'avisa que falta cerrar la caja de ayer');
  ok(await p.isVisible('#caja-abrir-base') && !(await p.isVisible('#caja-form')), 'si hoy no se ha abierto, empieza en Abrir');
  await p.click('#caja-abrir-btn');
  ok(/con cuánta plata/.test(await p.textContent('#caja-abrir-msg')), 'pide con cuánta base se empieza');
  await p.fill('#caja-abrir-base', '100'); await p.click('#caja-abrir-btn');
  ok(/valor completo/.test(await p.textContent('#caja-abrir-msg')), 'si escribe 100 pide el valor completo');
  await p.fill('#caja-abrir-base', '90.000'); await p.click('#caja-abrir-btn');
  await p.waitForSelector('#caja-abierta');
  const ab = await nube(p, 'tiendas/demo/cierres/' + HOY);
  ok(ab.estado === 'abierto' && ab.base === 90000 && ab.abiertoPor.uid === 'uVend', 'la caja queda abierta con su base y a nombre de quien la abrió');
  await p.click('#caja-corregir'); await p.fill('#caja-abrir-base', '100.000'); await p.click('#caja-abrir-btn');
  await p.waitForFunction(d => cierres[d].base === 100000, HOY);
  ok((await nube(p, 'tiendas/demo/cierres/' + HOY)).historial.some(h => /corrigió/.test(h.accion)), 'corregir la base queda en el historial');
  await p.click('#caja-tabs [data-v="cerrar"]');
  const kpis = await p.textContent('#caja-kpis');
  ok(kpis.includes('$50.000') && kpis.includes('$40.000'), 'muestra $50.000 en efectivo y $40.000 por transferencia');
  ok(await p.inputValue('#caja-base') === '100.000' && await p.$eval('#caja-base', e => e.readOnly), 'al cerrar toma la base con que se abrió');
  await p.fill('#caja-sal-con', 'Bolsas'); await p.fill('#caja-sal-val', '10'); await p.click('.caja-salida-nueva button');
  await p.fill('#caja-form [data-den="100000"]', '1');
  await p.fill('#caja-form [data-den="20000"]', '1');
  ok((await p.textContent('#caja-res')).includes('Faltan $20.000'), 'si falta plata lo dice al instante (debería haber $140.000)');
  await p.click('#caja-cerrar');
  ok((await p.textContent('#caja-msg')).includes('escribe en notas'), 'si no cuadra, pide explicar qué pasó');
  await p.fill('#caja-form [data-den="20000"]', '2');
  ok((await p.textContent('#caja-res')).includes('Cuadra'), 'al contar bien, la caja cuadra');
  await p.fill('#caja-basesig', '100.000');
  ok((await p.textContent('#caja-entrega')).includes('$40.000'), 'dice cuánto se entrega al dueño');
  await p.click('#caja-cerrar');
  await p.waitForSelector('.caja-cerrada');
  const c = await nube(p, 'tiendas/demo/cierres/' + HOY);
  ok(c && c.estado === 'cerrado' && c.efectivo.esperado === 140000 && c.efectivo.contado === 140000 && c.efectivo.diferencia === 0 && c.cerradoPor.uid === 'uVend', 'el cierre queda guardado a nombre de la vendedora');
  ok(c.metodos.Nequi && c.metodos.Nequi.esperado === 40000 && c.salidas[0].concepto === 'Bolsas' && c.baseSiguiente === 100000, 'guarda transferencias, salidas y la base para mañana');
  ok(!(await p.isVisible('#caja-aprobar')), 'la vendedora no puede aprobar');

  await p.evaluate(() => cerrarSesion());

  // 4) El admin aprueba; el dueño reabre
  await entrar(p, 'admin');
  await p.evaluate(() => go('caja'));
  await p.click('#caja-aprobar');
  await p.waitForFunction(d => cierres[d] && cierres[d].estado === 'aprobado', HOY);
  const ap = await nube(p, 'tiendas/demo/cierres/' + HOY);
  ok(ap.estado === 'aprobado' && ap.aprobadoPor.uid === 'uAdmin', 'el admin aprueba el cierre');
  ok(await p.evaluate(() => gastos.some(g => g.cat === 'Caja menor' && g.valor === 10000)), 'lo que salió de la caja queda como gasto en Finanzas');
  ok(!(await p.isVisible('#caja-reabrir')), 'el admin no puede reabrir');
  // Con la caja cerrada no se registran pagos de ese día
  await p.evaluate(() => { window.__al = ''; window.alert = m => { window.__al = m; }; abrirAbonar(101); });
  ok(/ya está cerrada/.test(await p.evaluate(() => window.__al)) && !(await p.isVisible('#modal-abono')), 'no deja registrar un abono en un día cerrado');
  await p.evaluate(() => { document.getElementById('abono-fid').value = '101'; document.getElementById('abono-ids').value = ''; document.getElementById('abono-fecha').value = today(); document.getElementById('abono-monto').value = '5000'; document.getElementById('abono-metodo').value = 'Efectivo'; guardarAbono(); });
  ok((await p.textContent('#abono-err')).includes('ya está cerrada') && (await nube(p, 'tiendas/demo/facturas/101')).abonos.length === 1, 'ni forzando el formulario se guarda el abono');
  await p.evaluate(fid => { delF(fid); }, 101);
  ok(/caja de ese día ya está cerrada/.test(await p.evaluate(() => window.__al || '')), 'no deja borrar una factura con pagos de un día cerrado');
  await p.evaluate(() => cerrarSesion());

  await entrar(p, 'dueno');
  await p.evaluate(() => go('caja'));
  p._respuestas.push('Faltó registrar un pago');
  await p.click('#caja-reabrir');
  await p.waitForFunction(d => cierres[d] && cierres[d].estado === 'reabierto', HOY);
  const re = await nube(p, 'tiendas/demo/cierres/' + HOY);
  ok(re.estado === 'reabierto' && re.motivoReapertura === 'Faltó registrar un pago' && re.historial.length === 5, 'el dueño reabre con motivo y queda en el historial');
  ok(await p.isVisible('#caja-cerrar') && (await p.textContent('#caja-form')).includes('la reabrió'), 'reabierta, se puede volver a contar y cerrar');
  ok(!(await p.evaluate(d => cajaBloqueada(d), HOY)), 'reabierta, ya se pueden registrar pagos');

  await p.click('#caja-tabs [data-v="historial"]');
  ok(/Base \$\s?100\.000/.test(await p.textContent('#caja-hist')) && !(await p.isVisible('#caja-dia')), 'el historial muestra cada caja con su base');

  // Ayer: la base viene vacía porque no hubo cierre antes; el cambio de pagos después de cerrar se nota
  await p.evaluate(d => cajaIr(d), AYER);
  ok((await p.textContent('#caja-kpis')).includes('$40.000'), 'se puede cerrar un día anterior');
  // Otro día: si la base no es la que quedó, hay que decir por qué; Nueva factura avisa que falta abrir
  await p.evaluate(a => { const h = hoyISO(); cierres = { [a]: { fecha: a, estado: 'aprobado', baseSiguiente: 50000, efectivo: {}, base: 1 } }; cajaTab = null; cajaIr(h); }, AYER);
  ok(await p.inputValue('#caja-abrir-base') === '50.000', 'al abrir propone lo que quedó en el último cierre');
  await p.fill('#caja-abrir-base', '70.000'); await p.click('#caja-abrir-btn');
  ok(/escribe por qué/.test(await p.textContent('#caja-abrir-msg')), 'si empieza con otra base, pide explicar');
  await p.evaluate(() => go('nueva'));
  ok(await p.isVisible('#nf-caja'), 'Nueva factura avisa si la caja de hoy no está abierta');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
