// Usuarios, roles y permisos por persona; lista de vendedores
const fs = require('fs');
const path = require('path');
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');
const visibles = p => p.$$eval('.sidebar .nav[id]', b => b.filter(x => getComputedStyle(x).display !== 'none').map(x => x.id.replace('nav-', '')).sort().join(','));
const chk = k => '#usr-perms [data-p="' + k + '"]';
const ficha = async (p, uid) => { await p.waitForSelector('#usr-lista [data-uid="' + uid + '"]'); await p.click('#usr-lista [data-uid="' + uid + '"]'); };
const cerrada = p => p.waitForSelector('#modal-usr', { state: 'hidden' });

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const hoy = new Date().toLocaleDateString('es-CO');
  await sembrar(p, { docs: {
    'tiendas/demo/clientes/1': { id: 1, nombre: 'Ana', telefono: '3001112233' },
    'tiendas/demo/facturas/101': { id: 101, num: 'F-0001', clienteId: 1, clienteNombre: 'Ana', canal: 'TikTok Live', vendedor: 'Paula', fecha: hoy, items: [{ ref: 'Blusa', pre: 40000, can: 1, sub: 40000 }], total: 40000, saldo: 40000, estado: 'pendiente', abonos: [] },
  } });
  await entrar(p, 'dueno');

  // Los permisos de cada rol son los mismos en la app y en las reglas de Firebase
  const reglas = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  const app = await p.evaluate(() => PERM_ROL);
  ok(Object.keys(app).every(r => { const m = reglas.match(new RegExp("'" + r + "': \\[([^\\]]*)\\]")); return m && m[1].replace(/[' ]/g, '') === app[r].join(','); }), 'los permisos de cada rol coinciden con las reglas de Firebase');

  // Crear una persona con un permiso de más
  await p.click('#nav-tienda'); await p.click('#nav-sub-tienda [data-t="equipo"]');
  await p.click('#usr-nuevo');
  ok(await p.isChecked(chk('facturar')) && await p.isChecked(chk('caja')) && !(await p.isChecked(chk('cobrar'))), 'una persona nueva empieza como vendedor');
  await p.fill('#usr-nombre', 'Laura'); await p.fill('#usr-email', 'laura@t.com'); await p.fill('#usr-clave', 'laura2026');
  await p.check(chk('cobrar'));
  await p.click('#usr-guardar'); await cerrada(p);
  const laura = (await nube(p, 'usuarios/')).find(u => u.email === 'laura@t.com');
  ok(laura && laura.rol === 'vendedor' && laura.permisos.demo.lista.includes('cobrar'), 'queda creada con su permiso extra');
  await p.waitForFunction(() => /Además: Registrar pagos/.test(document.getElementById('usr-lista').textContent));
  ok(true, 'la lista dice qué tiene de más');
  await p.click('#usr-nuevo'); await p.fill('#usr-nombre', 'laura '); await p.fill('#usr-email', 'l2@t.com'); await p.fill('#usr-clave', 'laura2026'); await p.click('#usr-guardar');
  ok(/Ya hay alguien con ese nombre/.test(await p.textContent('#usr-msg')), 'no deja dos personas activas con el mismo nombre');
  await p.evaluate(() => usrCerrar());

  // Dependencias entre permisos y volver a los del rol
  await ficha(p, 'uAdmin');
  await p.uncheck(chk('facturas'));
  ok(!(await p.isChecked(chk('cobrar'))) && !(await p.isChecked(chk('borrar'))), 'sin "Ver facturas" se apagan cobrar y eliminar');
  await p.check(chk('cobrar'));
  ok(await p.isChecked(chk('facturas')), 'al prender "Registrar pagos" se prende "Ver facturas"');
  await p.click('#usr-perm-base');
  ok(await p.isChecked(chk('borrar')) && !(await p.isVisible('#usr-perm-base')), '"Volver a los del rol" los deja como venían');
  await p.uncheck(chk('finanzas')); await p.uncheck(chk('borrar')); await p.click('#usr-guardar'); await cerrada(p);
  await ficha(p, 'uDueno');
  ok(!(await p.isVisible('#usr-activar')) && (await p.$$('.usr-rol')).length === 1, 'el dueño no se puede quitar su propio rol ni desactivarse');
  await p.evaluate(() => usrCerrar());

  // El admin sin Finanzas ni eliminar
  const A = await nuevaPagina(ctx); await entrar(A, 'admin');
  ok(await visibles(A) === 'caja,clientes,despachos,facturas,finanzas,inventario,ventas' && await A.evaluate(() => { irModulo('finanzas'); return paginaActual() === 'dashboard' && !document.getElementById('mod-tabs').offsetParent && document.getElementById('d-impacto').offsetParent !== null; }), 'el admin sin Finanzas solo ve el resumen de ventas, y no ve Mi tienda');
  await A.evaluate(() => go('facturas'));
  ok(!(await A.$('#tf .ab-del')) && await A.evaluate(() => usuarioPuede('cobrar')), 'no ve el botón de eliminar, pero sí puede cobrar');
  await A.close();

  // La vendedora: sale en la lista de vendedores con su nombre elegido
  const V = await nuevaPagina(ctx); await entrar(V, 'vendedor');
  const vend = await V.$$eval('#f2 option', o => o.map(x => x.text));
  ok(await V.inputValue('#f2') === 'Paula' && await V.evaluate(() => document.getElementById('lv-fact').value) === 'Paula', 'al facturar queda elegida la persona que inició sesión');
  ok(vend.includes('Laura') && !vend.includes('Sebas') && !vend.includes('Kevin'), 'en Vendedor sale el equipo que vende: ' + vend.join(', '));
  // Le dan un permiso mientras está adentro
  await V.evaluate(() => { document.getElementById('fobs').value = 'a medias'; });
  await ficha(p, 'uVend'); await p.check(chk('cobrar')); await p.uncheck(chk('live')); await p.click('#usr-guardar'); await cerrada(p);
  await V.waitForSelector('#perm-aviso', { state: 'visible' });
  ok(await V.inputValue('#fobs') === 'a medias', 'si cambian sus permisos le avisa, sin borrar lo que estaba escribiendo');
  await V.click('#perm-aviso button');
  await V.waitForFunction(() => { try { return Nube.activo && usuarioPuede('cobrar'); } catch (e) { return false; } });
  await V.waitForTimeout(200);
  ok(await visibles(V) === 'caja,facturas,ventas' && !(await V.isVisible('#perm-aviso')), 'al actualizar ve solo lo que le dejaron: ' + await visibles(V));
  await V.evaluate(() => { go('facturas'); verFactura(101); });
  ok(await V.isVisible('#det-body button:has-text("Registrar Abono")'), 'y ya puede registrar abonos');
  await V.evaluate(() => cerrarModal());

  // Cambiar de rol limpia lo personalizado
  await ficha(p, 'uVend'); await p.click('.usr-rol[data-r="bodega"]');
  ok(await p.isChecked(chk('despachos')) && !(await p.isChecked(chk('cobrar'))), 'al cambiar el rol se ponen los permisos de ese rol');
  await p.click('#usr-guardar'); await cerrada(p);
  const pv = await nube(p, 'usuarios/uVend');
  ok(pv.rol === 'bodega' && !pv.permisos.demo, 'y se guarda sin excepciones');

  // Desactivar saca a la persona de inmediato
  await ficha(p, 'uVend'); await p.click('#usr-activar'); await cerrada(p);
  await V.waitForSelector('#login-aviso', { state: 'visible' });
  ok(/desactivado/.test(await V.textContent('#login-aviso-txt')) && await V.evaluate(() => facturas.length) === 0, 'al desactivarla sale de inmediato y no quedan datos en su equipo');
  await p.waitForFunction(() => (AJUSTES.equipo.off || []).includes('Paula'));
  ok(!(await p.evaluate(() => listaVendedores())).includes('Paula'), 'deja de salir en la lista de vendedores');

  // En el celular
  await p.setViewportSize({ width: 390, height: 800 });
  await ficha(p, 'uBodega');
  ok(await p.evaluate(() => { const b = document.querySelector('#modal-usr .modal-box'); return b.scrollWidth <= b.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), 'la ficha cabe en el celular');
  if (process.env.FOTOS) { await p.screenshot({ path: process.env.FOTOS + '/ficha.png' }); await p.evaluate(() => usrCerrar()); await p.screenshot({ path: process.env.FOTOS + '/lista.png' }); }
  ok(!p._errs.length && !V._errs.length, 'sin errores de JavaScript ' + p._errs.concat(V._errs).join(' | '));
};
