// Abonos al mismo tiempo desde dos equipos: no se pisan
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const fac = (id, total) => ({ id, num: 'F-000' + id, clienteId: 1, clienteNombre: 'Ana', canal: 'TikTok Live', vendedor: '', fecha: '1/12/2026', items: [{ ref: 'Blusa', pre: total, can: 1, sub: total }], total, saldo: total, estado: 'pendiente', abonos: [], etapa: 'bodega' });
  await sembrar(p, { docs: { 'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '300' }, 'tiendas/demo/facturas/1': fac(1, 100000), 'tiendas/demo/facturas/2': fac(2, 50000) } });
  await entrar(p, 'dueno');
  await p.evaluate(() => go('facturas'));

  // 1. Dos abonos a la vez: quedan los dos y el saldo descuenta ambos
  await p.evaluate(() => {
    __fakeWrite('tiendas/demo/facturas/1', d => { d.abonos.push({ id: 7, fecha: '1/12/2026', valor: 30000, metodo: 'Nequi', nota: 'otro equipo' }); d.saldo -= 30000; });
    abrirAbonar(1); document.getElementById('abono-monto').value = 50000; document.getElementById('abono-metodo').value = 'Efectivo'; guardarAbono();
  });
  await p.waitForTimeout(500);
  let f1 = await nube(p, 'tiendas/demo/facturas/1');
  ok(f1.abonos.length === 2, 'dos abonos registrados al mismo tiempo quedan los dos (' + f1.abonos.length + ')');
  ok(f1.saldo === 20000, 'el saldo descuenta los dos abonos: $20.000 (' + f1.saldo + ')');
  const local1 = await p.evaluate(() => { const f = facturas.find(x => x.id === 1); return { n: f.abonos.length, saldo: f.saldo }; });
  ok(local1.n === 2 && local1.saldo === 20000, 'este equipo también ve los dos abonos');

  // 2. Bodega despacha mientras se registra un abono: no se pierde ninguno de los dos cambios
  await p.evaluate(() => {
    __fakeWrite('tiendas/demo/facturas/1', d => { d.etapa = 'despachado'; d.guia = 'ABC123'; });
    abrirAbonar(1); document.getElementById('abono-monto').value = 5000; document.getElementById('abono-metodo').value = 'Efectivo'; guardarAbono();
  });
  await p.waitForTimeout(500);
  f1 = await nube(p, 'tiendas/demo/facturas/1');
  ok(f1.etapa === 'despachado' && f1.guia === 'ABC123' && f1.abonos.length === 3 && f1.saldo === 15000, 'el despacho de bodega y el abono quedan los dos');

  // 3. Dos pagos que juntos completan la factura: queda pagada
  await p.evaluate(() => {
    __fakeWrite('tiendas/demo/facturas/2', d => { d.abonos.push({ id: 8, fecha: '1/12/2026', valor: 30000, metodo: 'Nequi', nota: 'otro' }); d.saldo -= 30000; });
    abrirAbonar(2); document.getElementById('abono-monto').value = 20000; document.getElementById('abono-metodo').value = 'Efectivo'; guardarAbono();
  });
  await p.waitForTimeout(500);
  await p.evaluate(() => save()); await p.waitForTimeout(300);
  const f2 = await nube(p, 'tiendas/demo/facturas/2');
  ok(f2.saldo === 0 && f2.estado === 'pagada', 'dos pagos que completan la factura la dejan pagada');

  // 4. Dos abonos iguales (mismo valor y día) no se confunden en uno
  await p.evaluate(() => {
    abrirAbonar(1); document.getElementById('abono-monto').value = 1000; document.getElementById('abono-metodo').value = 'Efectivo'; document.getElementById('abono-nota').value = 'igual'; guardarAbono();
    abrirAbonar(1); document.getElementById('abono-monto').value = 1000; document.getElementById('abono-metodo').value = 'Efectivo'; document.getElementById('abono-nota').value = 'igual'; guardarAbono();
  });
  await p.waitForTimeout(500);
  f1 = await nube(p, 'tiendas/demo/facturas/1');
  ok(f1.abonos.length === 5 && f1.saldo === 13000, 'dos abonos iguales cuentan como dos');

  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
