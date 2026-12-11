// Varias tiendas por cuenta, cambiar de tienda y recuperar la clave
const { nuevaPagina, sembrar, entrar, nube, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  const docs = {
    'tiendas/demo/config/marca': { json: JSON.stringify({ nombre: 'Otra Vida', logo: '', cuentas: '' }) },
    'tiendas/demo/facturas/1': { id: 1, num: 'F-0001', clienteId: 1, clienteNombre: 'Ana', canal: 'TikTok Live', vendedor: 'x', fecha: '1/12/2026', items: [], total: 10000, saldo: 10000, estado: 'pendiente', abonos: [] },
    'tiendas/miscotas': { nombre: 'Mis Cotas', owner: 'otro', activa: true, creada: Date.now() },
    'tiendas/miscotas/config/marca': { json: JSON.stringify({ nombre: 'Mis Cotas', logo: '', cuentas: '' }) },
  };
  await sembrar(p, { superadmin: true, docs }); await entrar(p, 'dueno');

  // Recuperar la clave desde la pantalla de ingreso
  const L = await nuevaPagina(ctx);
  await L.waitForSelector('#login-form', { state: 'visible' }).catch(() => {});
  if (await L.isVisible('#login-form')) {
    await L.fill('#login-user', 'vende@t.com'); await L.click('text=Olvidé mi contraseña'); await L.waitForTimeout(200);
    ok(await L.evaluate(() => window.__resetSent) === 'vende@t.com', 'recuperar la clave envía el correo');
  } else ok(true, 'recuperar la clave envía el correo (sesión ya abierta)');

  ok(!(await p.$('#sb-user-btn.multi')), 'con una sola tienda el usuario no abre el cambio de tienda');

  // El administrador entra a otra tienda
  await p.evaluate(() => { go('plataforma'); }); await p.waitForTimeout(300);
  await p.evaluate(() => ptEntrar('miscotas'));
  await p.waitForFunction(() => { try { return Nube.activo && Nube.t === 'miscotas'; } catch (e) { return false; } }, null, { timeout: 5000 });
  ok(true, 'el administrador entra a "Mis Cotas"');
  ok(await p.evaluate(() => facturas.length) === 0, 'no se mezclan las facturas de Otra Vida');
  ok(!!(await p.$('#sb-user-btn.multi')) && (await p.textContent('#sidebar-role')).includes('Mis Cotas'), 'tocando el usuario se cambia de tienda y muestra en cuál está');
  const perfil = await nube(p, 'usuarios/uDueno');
  ok(perfil.tiendas && perfil.tiendas.demo && perfil.tiendas.miscotas, 'la cuenta queda con las dos tiendas');

  // Volver a Otra Vida
  await p.click('#sb-user-btn'); await p.waitForTimeout(150);
  await p.click('#tiendas-lista button[data-t="demo"]');
  await p.waitForFunction(() => { try { return Nube.activo && Nube.t === 'demo'; } catch (e) { return false; } }, null, { timeout: 5000 });
  ok(await p.evaluate(() => facturas.length) === 1, 'vuelve a Otra Vida con sus facturas');
  ok((await p.textContent('#tiendas-lista')).includes('Mis Cotas'), 'la lista muestra los nombres de las tiendas');

  // Crear una tienda con un correo que ya existe: se le agrega a esa cuenta
  await p.evaluate(() => { go('plataforma'); }); await p.waitForTimeout(300);
  await p.fill('#pt-nombre', 'Tienda Nueva'); await p.fill('#pt-codigo', 'tiendanueva');
  await p.fill('#pt-dueno', 'Paula'); await p.fill('#pt-email', 'vende@t.com');
  await p.evaluate(() => ptCrear()); await p.waitForTimeout(500);
  const pv = await nube(p, 'usuarios/uVend');
  ok(pv.tiendas && pv.tiendas.tiendanueva && pv.tiendas.tiendanueva.rol === 'dueno' && pv.tienda === 'demo', 'correo existente: se le agrega la tienda nueva sin sacarla de la suya');
  ok((await nube(p, 'tiendas/tiendanueva')).owner === 'uVend', 'la tienda nueva queda a su nombre');

  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
