// Historial de cambios, contraseñas y cierre por inactividad
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const hoy = new Date().toLocaleDateString('es-CO');
  await sembrar(p, { docs: {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '3001112233' },
    'tiendas/demo/facturas/1': { id: 1, num: 'F-0001', clienteId: 1, clienteNombre: 'Ana', canal: 'TikTok Live', vendedor: '', fecha: hoy, items: [{ ref: 'Blusa', pre: 50000, can: 1, sub: 50000 }], total: 50000, saldo: 50000, estado: 'pendiente', abonos: [] },
  } });
  await entrar(p, 'dueno');
  await p.evaluate(() => { go('facturas'); abrirAbonar(1); document.getElementById('abono-monto').value = 20000; document.getElementById('abono-metodo').value = 'Nequi'; guardarAbono(); });
  await p.waitForTimeout(400);
  const regs = await nube(p, 'tiendas/demo/auditoria/');
  const r = regs.find(x => /abono de \$\s?20\.000/.test(x.accion));
  ok(!!r && r.uid === 'uDueno' && r.quien === 'Dueña' && r.facturaId === '1', 'el abono queda en el historial con quién lo hizo');
  await p.evaluate(() => verFactura(1)); await p.waitForTimeout(300);
  ok((await p.textContent('#det-historial')).includes('Historial de cambios'), 'el detalle de la factura muestra el historial');
  await p.evaluate(() => cerrarModal());

  await p.evaluate(() => { nubePermitirBorrar('facturas', 1); facturas = facturas.filter(f => f.id !== 1); save(); });
  await p.waitForTimeout(300);
  ok((await nube(p, 'tiendas/demo/auditoria/')).some(x => /^Eliminó la factura de Ana/.test(x.accion)), 'borrar una factura queda registrado con lo que debía');

  await p.evaluate(() => go('usuarios'));
  const msg = await p.evaluate(() => { document.getElementById('usr-nombre').value = 'Pepa'; document.getElementById('usr-email').value = 'pepa@t.com'; document.getElementById('usr-clave').value = 'abc123'; usrCrear(); return document.getElementById('usr-msg').textContent; });
  ok(/al menos 8 caracteres/.test(msg), 'las contraseñas nuevas piden mínimo 8 caracteres con letras y números');

  await p.evaluate(() => localStorage.setItem('lp_ultimo_uso', String(Date.now() - 13 * 3600e3)));
  await p.reload();
  await p.waitForSelector('#login-form', { state: 'visible', timeout: 5000 }).catch(() => {});
  ok(await p.isVisible('#login-form'), 'después de 12 horas sin uso, la sesión se cierra sola');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
