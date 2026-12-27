// Pruebas de las reglas de seguridad de Firestore (corren en GitHub Actions con el emulador)
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

const SUPER = 'PEGA_AQUI_TU_UID';
let pasan = 0, fallan = 0;
async function caso(nombre, fn) {
  try { await fn(); pasan++; console.log('  ✓ ' + nombre); }
  catch (e) { fallan++; console.log('  ✗ ' + nombre + ' → ' + (e && e.message)); }
}

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-livepos',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });

  // Datos de partida (sin reglas)
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    const u = (uid, rol, tienda = 'demo', activo = true) => db.doc('usuarios/' + uid).set({ nombre: uid, rol, tienda, activo });
    await u('dueno', 'dueno'); await u('admin', 'admin'); await u('vende', 'vendedor'); await u('bodega', 'bodega');
    await u('inactivo', 'vendedor', 'demo', false); await u('otra', 'dueno', 'otra');
    await db.doc('tiendas/demo').set({ nombre: 'Demo', owner: 'dueno', activa: true });
    await db.doc('tiendas/otra').set({ nombre: 'Otra', owner: 'otra', activa: true });
    await db.doc('tiendas/demo/facturas/1').set({ id: 1, num: 'F-0001', total: 50000, saldo: 50000, estado: 'pendiente', abonos: [], items: [{ ref: 'Blusa', pre: 50000 }], clienteId: 7, etapa: 'bodega' });
    await db.doc('tiendas/demo/config/marca').set({ json: '{}' });
    await db.doc('tiendas/demo/config/stock').set({ json: '{}' });
    await db.doc('tiendas/demo/gastos/1').set({ valor: 1000 });
    await db.doc('tiendas/demo/clientes/7').set({ nombre: 'Ana' });
  });
  const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
  const fac = uid => db(uid).doc('tiendas/demo/facturas/1');

  console.log('\n■ reglas de Firestore');
  // A4: el documento de la tienda
  await caso('el equipo lee su tienda', () => assertSucceeds(db('vende').doc('tiendas/demo').get()));
  await caso('alguien de otra tienda no lee la tienda', () => assertFails(db('otra').doc('tiendas/demo').get()));
  await caso('una cuenta sin perfil no lee la tienda', () => assertFails(db('extrano').doc('tiendas/demo').get()));
  await caso('sin sesión no se lee nada', () => assertFails(db(null).doc('tiendas/demo/facturas/1').get()));
  await caso('un usuario desactivado no lee facturas', () => assertFails(db('inactivo').doc('tiendas/demo/facturas/1').get()));
  await caso('el administrador de LIVEpos lista las tiendas', () => assertSucceeds(db(SUPER).collection('tiendas').get()));
  await caso('un dueño no lista todas las tiendas', () => assertFails(db('dueno').collection('tiendas').get()));
  await caso('el dueño no puede reactivarse si está suspendido', () => assertFails(db('dueno').doc('tiendas/demo').update({ activa: false })));

  // C2: dinero en facturas
  await caso('el vendedor crea facturas', () => assertSucceeds(db('vende').doc('tiendas/demo/facturas/2').set({ id: 2, total: 10000, saldo: 10000 })));
  await caso('el vendedor no cambia el saldo', () => assertFails(fac('vende').update({ saldo: 0 })));
  await caso('el vendedor no marca una factura como pagada', () => assertFails(fac('vende').update({ estado: 'pagada' })));
  await caso('el vendedor no agrega abonos', () => assertFails(fac('vende').update({ abonos: [{ valor: 50000 }] })));
  await caso('el vendedor no cambia las prendas', () => assertFails(fac('vende').update({ items: [] })));
  await caso('el vendedor no borra facturas', () => assertFails(fac('vende').delete()));
  await caso('bodega actualiza el despacho', () => assertSucceeds(fac('bodega').update({ etapa: 'despachado', guia: '123' })));
  await caso('el vendedor puede renumerar una factura duplicada', () => assertSucceeds(fac('vende').update({ num: 'F-0002' })));
  await caso('el admin registra un abono', () => assertSucceeds(fac('admin').update({ saldo: 20000, abonos: [{ valor: 30000 }] })));
  await caso('otra tienda no toca estas facturas', () => assertFails(fac('otra').update({ guia: 'x' })));

  // C1: configuración
  await caso('el vendedor no cambia la marca', () => assertFails(db('vende').doc('tiendas/demo/config/marca').set({ json: '{"nombre":"x"}' })));
  await caso('el vendedor no cambia los ajustes (comisión)', () => assertFails(db('vende').doc('tiendas/demo/config/ajustes').set({ json: '{}' })));
  await caso('el vendedor actualiza el stock al vender', () => assertSucceeds(db('vende').doc('tiendas/demo/config/stock').set({ json: '{"a":1}' })));
  await caso('el admin cambia los ajustes', () => assertSucceeds(db('admin').doc('tiendas/demo/config/ajustes').set({ json: '{}' })));
  await caso('el dueño cambia la marca', () => assertSucceeds(db('dueno').doc('tiendas/demo/config/marca').set({ json: '{}' })));

  // Gastos y clientes
  await caso('el vendedor no ve gastos', () => assertFails(db('vende').doc('tiendas/demo/gastos/1').get()));
  await caso('el admin ve gastos', () => assertSucceeds(db('admin').doc('tiendas/demo/gastos/1').get()));
  await caso('el vendedor no borra clientas', () => assertFails(db('vende').doc('tiendas/demo/clientes/7').delete()));
  await caso('el vendedor edita clientas', () => assertSucceeds(db('vende').doc('tiendas/demo/clientes/7').update({ telefono: '300' })));

  // Perfiles
  await caso('el vendedor no se sube a dueño', () => assertFails(db('vende').doc('usuarios/vende').update({ rol: 'dueno' })));
  await caso('el dueño agrega usuarios a su tienda', () => assertSucceeds(db('dueno').doc('usuarios/nuevo').set({ tienda: 'demo', rol: 'vendedor', activo: true })));
  await caso('el dueño no agrega usuarios a otra tienda', () => assertFails(db('dueno').doc('usuarios/nuevo2').set({ tienda: 'otra', rol: 'vendedor', activo: true })));

  // Varias tiendas por cuenta
  await env.withSecurityRulesDisabled(async c => {
    await c.firestore().doc('usuarios/multi').set({ nombre: 'Multi', rol: 'dueno', tienda: 'demo', activo: true,
      tiendas: { demo: { rol: 'dueno', nombre: 'Demo' }, otra: { rol: 'admin', nombre: 'Otra' } } });
  });
  await caso('una cuenta con dos tiendas se pasa a la otra con su rol de allá', () => assertSucceeds(db('multi').doc('usuarios/multi').update({ tienda: 'otra', rol: 'admin' })));
  await caso('al pasarse, no puede subirse de rol', () => assertFails(db('multi').doc('usuarios/multi').update({ tienda: 'demo', rol: 'dueno', activo: true, nombre: 'x' })));
  await caso('no puede pasarse a una tienda que no tiene', () => assertFails(db('vende').doc('usuarios/vende').update({ tienda: 'otra', rol: 'vendedor' })));
  await caso('no puede agregarse tiendas por su cuenta', () => assertFails(db('multi').doc('usuarios/multi').update({ tiendas: { demo: { rol: 'dueno' }, otra: { rol: 'dueno' }, x: { rol: 'dueno' } } })));
  await caso('un dueño no le da a su vendedor acceso a otra tienda', () => assertFails(db('dueno').doc('usuarios/vende').update({ tiendas: { demo: { rol: 'vendedor' }, otra: { rol: 'dueno' } } })));
  await caso('un dueño no crea usuarios con acceso a otras tiendas', () => assertFails(db('dueno').doc('usuarios/nuevo3').set({ tienda: 'demo', rol: 'vendedor', activo: true, tiendas: { otra: { rol: 'dueno' } } })));
  await caso('el administrador de LIVEpos le agrega una tienda a una cuenta', () => assertSucceeds(db(SUPER).doc('usuarios/vende').update({ tiendas: { demo: { rol: 'vendedor' }, otra: { rol: 'vendedor' } } })));

  // Tienda suspendida y historial de cambios
  await caso('el vendedor escribe en el historial a su nombre', () => assertSucceeds(db('vende').doc('tiendas/demo/auditoria/a1').set({ col: 'facturas', facturaId: '1', num: 'F-0001', accion: 'Creó la factura', uid: 'vende', quien: 'Paula', rol: 'vendedor', ts: 1 })));
  await caso('nadie escribe en el historial a nombre de otro', () => assertFails(db('vende').doc('tiendas/demo/auditoria/a2').set({ col: 'facturas', facturaId: '1', num: '', accion: 'x', uid: 'dueno', quien: 'x', rol: 'x', ts: 1 })));
  await caso('el vendedor no lee el historial', () => assertFails(db('vende').doc('tiendas/demo/auditoria/a1').get()));
  await caso('el dueño lee el historial', () => assertSucceeds(db('dueno').doc('tiendas/demo/auditoria/a1').get()));
  await caso('ni el dueño puede borrar el historial', () => assertFails(db('dueno').doc('tiendas/demo/auditoria/a1').delete()));
  await caso('ni el dueño puede editar el historial', () => assertFails(db('dueno').doc('tiendas/demo/auditoria/a1').update({ accion: 'otra cosa' })));
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('tiendas/demo').update({ activa: false }); });
  await caso('tienda suspendida: el vendedor ya no lee facturas', () => assertFails(db('vende').doc('tiendas/demo/facturas/1').get()));
  await caso('tienda suspendida: el dueño tampoco puede facturar', () => assertFails(db('dueno').doc('tiendas/demo/facturas/9').set({ id: 9, total: 1 })));
  await caso('tienda suspendida: el administrador de LIVEpos sí la ve', () => assertSucceeds(db(SUPER).doc('tiendas/demo').get()));
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('tiendas/demo').update({ activa: true }); });
  await caso('al reactivarla, el vendedor vuelve a entrar', () => assertSucceeds(db('vende').doc('tiendas/demo/facturas/1').get()));

  await caso('un usuario reporta un error a su nombre', () => assertSucceeds(db('vende').doc('errores/e1').set({ msg: 'falló', donde: 'x', tienda: 'demo', quien: 'Paula', uid: 'vende', pagina: 'live', equipo: 'cel', version: '1', ts: 1 })));
  await caso('los errores solo los lee el administrador de LIVEpos', () => assertFails(db('dueno').doc('errores/e1').get()));
  await caso('el administrador de LIVEpos lee los errores', () => assertSucceeds(db(SUPER).doc('errores/e1').get()));

  // Cierre de caja
  const cierre = (uid, extra) => Object.assign({ fecha: '2026-12-20', estado: 'cerrado', cerradoPor: { uid, nombre: uid, rol: 'x' }, base: 100000, historial: [] }, extra);
  const cz = (uid, d = '2026-12-20') => db(uid).doc('tiendas/demo/cierres/' + d);
  await caso('la vendedora cierra la caja a su nombre', () => assertSucceeds(cz('vende').set(cierre('vende'))));
  await caso('nadie cierra la caja a nombre de otro', () => assertFails(cz('vende', '2026-12-21').set(cierre('dueno', { fecha: '2026-12-21' }))));
  await caso('el cierre debe ser del mismo día del documento', () => assertFails(cz('vende', '2026-12-22').set(cierre('vende'))));
  await caso('la vendedora no aprueba el cierre', () => assertFails(cz('vende').update({ estado: 'aprobado', aprobadoPor: { uid: 'vende' }, aprobadoTs: 1 })));
  await caso('la vendedora no puede cambiar un cierre ya hecho', () => assertFails(cz('vende').update({ base: 0 })));
  await caso('al aprobar no se pueden cambiar los números', () => assertFails(cz('admin').update({ estado: 'aprobado', aprobadoPor: { uid: 'admin' }, aprobadoTs: 1, base: 0 })));
  await caso('el admin aprueba el cierre de la vendedora', () => assertSucceeds(cz('admin').update({ estado: 'aprobado', aprobadoPor: { uid: 'admin' }, aprobadoTs: 1, historial: [{ accion: 'aprobó' }] })));
  await caso('el admin no aprueba su propio cierre', async () => {
    await assertSucceeds(cz('admin', '2026-12-23').set(cierre('admin', { fecha: '2026-12-23' })));
    await assertFails(cz('admin', '2026-12-23').update({ estado: 'aprobado', aprobadoPor: { uid: 'admin' }, aprobadoTs: 1 }));
  });
  await caso('el admin no reabre la caja', () => assertFails(cz('admin').update({ estado: 'reabierto', reabiertoPor: { uid: 'admin' }, reabiertoTs: 1, motivoReapertura: 'x' })));
  await caso('el dueño reabre la caja con motivo', () => assertSucceeds(cz('dueno').update({ estado: 'reabierto', reabiertoPor: { uid: 'dueno' }, reabiertoTs: 1, motivoReapertura: 'faltó un pago' })));
  await caso('después de reabierta, la vendedora la vuelve a cerrar', () => assertSucceeds(cz('vende').set(cierre('vende', { version: 2 }))));
  await caso('nadie borra un cierre, ni el dueño', () => assertFails(cz('dueno').delete()));
  await caso('otra tienda no ve los cierres', () => assertFails(cz('otra').get()));
  await caso('bodega lee pero no cierra con nombre ajeno', () => assertFails(cz('bodega', '2026-12-24').set(cierre('vende', { fecha: '2026-12-24' }))));

  await env.cleanup();
  console.log('\n' + pasan + ' correctas · ' + fallan + ' fallidas');
  process.exit(fallan ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
