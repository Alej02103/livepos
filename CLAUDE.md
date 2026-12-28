# LIVEpos — reglas para trabajar en este repositorio

LIVEpos es un punto de venta para tiendas de ropa (sobre todo de segunda mano) que venden por TikTok Live y en bazares. La tienda piloto es **Otra Vida, Moda Circular**. El dueño del producto es Alejandro y la meta es venderlo a otras tiendas.

## Cómo trabajar con Alejandro
- **Siempre en español**, en lenguaje sencillo y sin jerga técnica. Explica qué cambió para la tienda, no cómo está hecho el código.
- Él suele escribir desde el celular: respuestas cortas, con los pasos numerados cuando él tenga que hacer algo.
- Si una tarea es grande o ambigua, propón primero un plan corto. Si es clara, hazla.

## Pruebas, publicación y producción
- **Antes de cada commit corre las pruebas:** `npm test`. Para el navegador local usa `PW_CHROMIUM=/opt/pw-browsers/chromium` si existe. Todas deben pasar.
- Las reglas de Firestore se prueban con `npm run test:rules` (emulador). En la nube puede no descargarse; en ese caso las corre GitHub Actions.
- Toda función nueva lleva su prueba en `tests/NN-nombre.test.js` (Playwright + Firebase simulado en `tests/fake-firebase.js`).
- **Pruebas = rama `main`** → GitHub Pages (https://alej02103.github.io/livepos/). Se puede subir a `main` sin preguntar, con las pruebas en verde.
- **Producción = rama `produccion`** → Netlify (la tienda real que usa Otra Vida). **Solo se actualiza cuando Alejandro diga "pásalo a producción".** Cada despliegue gasta créditos de Netlify, así que se agrupan los cambios.
- Después de subir a `main`, revisa que GitHub Actions ("Pruebas") termine en verde.

## Reglas de Firebase (`firestore.rules`)
- El repositorio tiene el marcador `PEGA_AQUI_TU_UID` en lugar del UID real del administrador. **No lo reemplaces** en el repositorio.
- Las reglas no se publican solas: Alejandro las pega a mano en la consola de Firebase. Si cambian, avísale y mándale el archivo.
- Los permisos se revisan también en las reglas (`puede(t, 'permiso')`). De base, vendedor y bodega no tocan el dinero de las facturas (total, saldo, estado, abonos, items). La marca (cuentas de pago) es solo del dueño; ajustes y gastos, de quien tenga Finanzas.

## Cómo está hecho
- Toda la app está en un solo archivo: `index.html` (HTML + CSS + JavaScript, Firebase compat 10.12.2).
- La landing comercial está en `sitio/index.html`. El botón de demo va al WhatsApp de ventas 316 499 4360.
- Datos en Firestore: `tiendas/{tienda}/{clientes, facturas, live, gastos, comprobantes, config/*}` y `usuarios/{uid}` (una cuenta puede tener varias tiendas en `tiendas`).
- Roles: dueño, admin, vendedor, bodega (`ROLES` en `index.html`). Cada rol trae permisos de base (`PERM_ROL`) y el dueño los ajusta por persona en la pantalla Usuarios; quedan en `usuarios/{uid}.permisos[tienda] = {rol, lista}`. Para revisar un permiso usa `usuarioPuede('cobrar')`, nunca el nombre del rol. `PERM_ROL` y `base()` de `firestore.rules` deben ser iguales.
- Menú: 8 módulos con pestañas (`MODULOS` en `index.html`). Ventas, Finanzas y Mi tienda (`desp:true`) se despliegan en el menú lateral en vez de mostrar pestañas arriba; las comisiones van dentro de Finanzas → Resumen. Una pestaña es una pantalla (`p`) o una parte de ella (`s`); cada persona ve solo las que sus permisos le dejan.
- Diseño: el bloque `DISEÑO GENERAL` del CSS manda en todas las pantallas. Cada sección tiene su color (`--gc`), cada medio de pago el suyo (`metodoClase()`) y cada canal el suyo (`canalPunto()`). Títulos de tarjeta: `<div class="ct"><i class="ti … nf-azul"></i> Título</div>`. Sin MAYÚSCULAS sostenidas. Revisa siempre a 360 px y en modo oscuro.
- La lista de vendedores sale de los usuarios activos (`AJUSTES.equipo`) y de quienes vendieron en los últimos 60 días.

## Cuidados que no se negocian
- Escapa todo texto que venga de usuarios con `lvEsc()`; en los `onclick` usa `jsv()` o `jss()`. La prueba de seguridad (`04-seguridad`) lo verifica.
- En la nube solo se borra lo que alguien eliminó a propósito: usa `nubePermitirBorrar(col, id)` antes de quitar una clienta, factura o gasto.
- Los abonos llevan `id` propio y se suben como agregados (no reemplazan la lista) para que dos personas cobrando a la vez no se pisen.
- Nunca guardes claves, contraseñas ni tokens en el repositorio.
- No escribas "factura electrónica": lo que se envía a la clienta es un comprobante de venta.
