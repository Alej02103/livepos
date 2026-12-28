// Ingreso desde la landing: ventana de inicio de sesión sin cambiar de página
const { nuevaPagina, sembrar, ok } = require('./helpers');

module.exports = async ctx => {
  const p = await nuevaPagina(ctx);
  await sembrar(p);                                   // datos en la "nube" simulada (mismo sitio)
  await p.evaluate(() => { localStorage.removeItem('__sesion'); });
  await p.goto('http://localhost:8765/sitio/');
  await p.click('.barra .boton-sesion');
  await p.waitForSelector('#ingreso.abierta');
  ok(await p.isVisible('#ing-correo') && p.url().includes('/sitio/'), 'Iniciar sesión abre la ventana en la misma landing');

  await p.waitForFunction(() => document.activeElement.id === 'ing-correo');   // la ventana pone el cursor en el correo al abrir
  await p.fill('#ing-correo', 'dueno@t.com'); await p.fill('#ing-clave', 'mala');
  await p.click('#ing-btn');
  await p.waitForFunction(() => document.getElementById('ing-msg').textContent.length > 0);
  ok((await p.textContent('#ing-msg')).includes('incorrectos'), 'clave mala: mensaje claro en español, sin salir de la página');

  await p.fill('#ing-correo', ''); await p.click('text=Olvidé mi contraseña');
  ok((await p.textContent('#ing-msg')).includes('Escribe tu correo'), 'olvidé mi contraseña pide el correo');

  await p.keyboard.press('Escape'); await p.waitForFunction(() => getComputedStyle(document.getElementById('ingreso')).visibility === 'hidden', null, { timeout: 2000 }).catch(() => {});
  ok(!(await p.isVisible('#ing-correo')), 'Esc cierra la ventana');

  await p.click('.barra .boton-sesion'); await p.waitForSelector('#ingreso.abierta');
  await p.fill('#ing-correo', 'dueno@t.com'); await p.fill('#ing-clave', 'clave123');
  await p.click('#ing-btn');
  ok(await p.isVisible('#ing-hecho'), 'al entrar saluda y muestra que está entrando');
  await p.waitForURL(u => !String(u).includes('/sitio/'), { timeout: 5000 });
  await p.waitForFunction(() => { try { return !!(usuarioActual && Nube.activo); } catch (e) { return false; } }, null, { timeout: 6000 });
  ok(true, 'la app abre con la sesión ya iniciada, sin volver a pedir la clave');
  ok(!(await p.isVisible('#login-form')), 'no se ve el recuadro de ingreso de la app');

  // Con sesión abierta, "Iniciar sesión" en la landing entra directo
  await p.goto('http://localhost:8765/sitio/');
  await p.click('.barra .boton-sesion');
  await p.waitForURL(u => !String(u).includes('/sitio/'), { timeout: 5000 });
  ok(true, 'si ya tenía la sesión abierta, entra directo a la tienda');
  ok(!p._errs.length, 'sin errores de JavaScript ' + p._errs.join(' | '));
};
