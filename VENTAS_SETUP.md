# Ventas — Seguimiento comercial de vehículos · Instalación

App para el equipo comercial, construida sobre el módulo de **Cartera** de SpecialTO (misma arquitectura: página web en GitHub Pages + backend en Google Apps Script con Sheets, Calendar, Drive y Gmail).

## Qué hace

| Función | Detalle |
|---|---|
| **Ingreso** | **Continuar con Google** (un clic con su cuenta de Google), con su correo y un **código de 6 dígitos**, o con **correo y contraseña** si gerencia o el administrador le asignaron una en 👥 Usuarios (se guarda cifrada en el servidor, nunca en la hoja ni en el código; cada uno la cambia en *Mi perfil*; 5 intentos fallidos bloquean 15 minutos). La sesión se recuerda 30 días en ese navegador. |
| **Usuarios fijos** | La cuenta dueña del script (directortransporte@specialcar.com.co) es **Administrador**; `CONFIG.GERENCIA` (ceo@specialcar.com.co y gerente@specialcar.com.co) siempre tienen perfil **Gerencia** y se crean solos en la hoja si no existen. |
| **Perfil del usuario** | Solo se pide **nombre y apellido, celular y foto (opcional)**; el correo viene del ingreso. **No se pide cédula** en ningún perfil. Con Google, el nombre y la foto vienen de la cuenta. Cada uno los actualiza en **Mi perfil** (clic en su foto o nombre arriba a la derecha). |
| **Carga de la base diaria** | Botón **⬆ Cargar base** (arriba, junto a *+ Nuevo lead*): se sube el Excel/CSV que reciben los comerciales (columnas `full_name`, `phone_number`, `email`, `city`, `platform` y las preguntas del formulario). Muestra una vista previa y crea cada fila como lead en **Nuevo**, con **fecha del lead = día de la carga**, número `L-0001…`, origen según `platform` (**fb = Facebook, ig = Instagram, an = Audience Network (Meta)**), ciudad normalizada y las respuestas de calificación (reporte negativo, ingresos, cuota inicial) en las observaciones. Omite teléfonos que ya existen o se repiten. El comercial que sube la base se la asigna a sí mismo; supervisor/gerencia eligen a quién. |
| **Registro propio** | Comerciales y supervisores se registran solos en **Crear cuenta**, **únicamente con su cuenta de Google** (botón *Continuar con Google*; luego completan su nombre, celular y foto opcional) y **quedan como Comercial**. El código al correo queda solo para *Ingresar* de usuarios ya registrados (`CONFIG.REGISTRO_SOLO_GOOGLE`). Gerencia y administradores reciben un correo por cada registro, y en 👥 Usuarios los nuevos aparecen marcados para **cambiar el perfil a Supervisor** o **asignarles su supervisor**; a quien no pertenezca al equipo se le desactiva (un usuario inactivo no puede volver a registrarse). Se puede restringir a ciertos dominios con `CONFIG.DOMINIOS_REGISTRO` o apagar con `CONFIG.PERMITIR_REGISTRO = false`. |
| **Leads** | **# Lead** escrito a mano (el mismo número que trae la otra aplicación, p. ej. KOMMO; no se puede repetir ni cambiar después de crear), nombre del prospecto, teléfono (enlace a WhatsApp), correo, cédula, **ciudad** (lista de las principales ciudades de Colombia, con opción *Otra…*), **fecha del lead** (cuando se crea o se sube), **fecha de contacto** (se registra sola al pasar a *Contactado*), **fecha y hora de seguimiento**, **marca** y **referencia** del vehículo (opcionales en *Nuevo*; **obligatorias al pasar a Contactado**, o desde el inicio si el origen es *Vitrina / showroom*), versión, **origen** (Campaña, WhatsApp, Formulario, KOMMO, Instagram, Facebook, TikTok, Página web / Google, Llamada entrante, Vitrina, Referido, Cliente antiguo, Base de datos, Feria / evento, TuCarro / Marketplace, Correo, Otro), forma de pago, retoma, valor estimado, observaciones. Aviso de duplicado por teléfono. |
| **Vista Kanban** | Vista principal de los leads en **2 filas de 5 columnas** (Nuevo → Entregado, y Perdido / Descartado apilados en la última columna; en los cerrados solo los de los últimos 30 días, con enlaces a todos los perdidos y descartados) y en cada tarjeta **solo el nombre del prospecto** (borde rojo = seguimiento vencido, azul = hoy, ámbar = sin fecha). Al hacer clic se abre la ficha con todo lo necesario para gestionar: WhatsApp/llamada, vehículo, próximo seguimiento, registro de gestión, cotizaciones, cierre de venta e historial. Arrastrar la tarjeta cambia el estado. También hay vista de tabla. |
| **Estados hasta la finalización** | Nuevo → Contactado → Cita / visita → Cotizado → Negociación → Crédito en estudio → Aprobado / separado → Facturado → **Entregado** (fin, venta) · o **Perdido** (fin, con motivo obligatorio: se trabajó y no compró) · o **Descartado** (fin, el lead no califica, con motivo obligatorio: reportado en centrales / sin perfil —incluye conductor sin experiencia—, no contesta, otra ciudad, solo averiguaba, sin cuota inicial, solo con aprobación al 100 % (capacidad transportadora), solo un banco específico u otro). Descartar no exige vehículo ni registra fecha de contacto. Al **subir la base**, los que responden **Sí** a «reporte negativo en centrales» entran directo como **Descartados** (motivo: reportado). Los reportes muestran los **motivos de descarte** y el Excel incluye la columna *Motivo descarte*; la tasa de cierre sigue siendo ventas vs. perdidos. Cada cambio queda en el historial con fecha y usuario. **Los comerciales solo pueden avanzar**: devolver un lead a un estado anterior (o reabrir un perdido) solo lo pueden hacer el **supervisor o gerencia/administrador**, escribiendo una **justificación** (mín. 10 caracteres) que queda en el historial como «↩ Retroceso autorizado». Los leads que estaban en *Prueba de manejo* pasan a *Cita / visita*. Se cambia desde la tabla, la ficha (barra de pasos) o arrastrando en el **tablero**. |
| **Líneas de negocio** | Cada lead pertenece a una línea: **Vehículos nuevos**, **Usados** o **Taller** (los antiguos cuentan como Nuevos, y los de la base de usados como Usados). En el tablero se elige la línea (🚗 Ventas = nuevos y usados, o 🔧 Taller); Reportes y el Excel también filtran por línea. En **👥 Usuarios** cada persona tiene casillas con las líneas que atiende y **⏸ En pausa** (no recibe leads por turno de Meta). Por defecto los comerciales atienden Nuevos y Taller; **Usados solo Danny Garzón y Jimena Robles** (`CONFIG.LINEAS_INICIALES`). |
| **Reparto por turno** | **Solo para los leads que entran de Meta** (cuando se conecte): cada lead va al siguiente usuario activo, no en pausa, que atiende su línea, y el turno continúa. **La base que carga cada comercial es suya** (supervisor y gerencia pueden elegir a quién asignarla); los leads creados a mano también son de quien los crea o de quien elija gerencia. |
| **Taller** | Embudo propio: Nuevo → Contactado → **Agendado en taller** → **Atendido** → **Facturado (taller)**, o **No asistió** (se puede reagendar sin permiso), Perdido o Descartado. Campos de **placa** y **servicio solicitado**; el vehículo del cliente se pide al agendar. Sin cotizaciones ni cierre de venta de vehículo. Lo atienden los comerciales con la línea Taller y la persona del taller (crear su usuario con la casilla Taller). |
| **Primera gestión** | En cada lead nuevo sin gestión aparece **💬 Enviar mensaje inicial** (en la ficha y en la tarjeta del tablero): abre el **WhatsApp del propio comercial** con el mensaje de bienvenida de su línea, **con su nombre**; el comercial solo pulsa Enviar (WhatsApp no permite enviar solo desde un número personal). Queda registrado como gestión «Mensaje inicial enviado», el lead sigue en Nuevo y se agenda el **contacto real** (en una hora si es horario hábil, si no al día siguiente 9:00). Gerencia edita los mensajes en 👥 Usuarios → *💬 Mensajes de primera gestión* (variables `{cliente}`, `{comercial}`, `{empresa}`, `{vehiculo}`, `{servicio}`, `{telefono_comercial}`). El envío 100 % automático desde el número central (API de WhatsApp con plantilla aprobada) queda para la conexión con Meta. |
| **Conexión con Meta** | En 👥 Usuarios → *🔗 Conexión con Meta* (gerencia/admin): se pega el **ID de la página** y el **token del usuario del sistema** (queda en las propiedades del script, nunca en la hoja ni en el código) y se asigna una **línea a cada formulario** (Nuevos, Usados, Taller o No traer). Cada **10 minutos** se traen los leads nuevos de los formularios activos (desde el momento en que se activan; botones para traer las últimas 24 h o 7 días sin duplicar teléfonos), se **reparten por turno** entre quienes atienden la línea, el que dice Sí a reporte negativo entra Descartado, y cada lead guarda el **ID de Meta, la campaña, el conjunto, el anuncio y el formulario** (visibles en la ficha). El comercial recibe un **correo de aviso** para hacer la primera gestión. Estado y último error en el `/exec` del backend (`meta`). |
| **Gestiones** | Llamada, WhatsApp, visita… con resultado, detalle y **próximo seguimiento**; botones rápidos "No contestó" / "Respondió". |
| **Tareas en el calendario** | Cada gestión deja agendado el siguiente seguimiento como una **tarea (☑ Tarea: …)** en el Google Calendar del comercial o supervisor dueño del lead, con lo que hay que hacer según el último resultado (volver a llamar, seguir la cotización…). **Cada agenda queda solo en el correo registrado de su usuario**: técnicamente es un evento en el calendario de servicio **"Ventas - Seguimientos"** de la cuenta dueña con el **usuario como invitado** (le llega la invitación y queda en **su propio calendario**, con sus propios recordatorios). Ese calendario está **oculto y sin avisos** en la cuenta dueña, así que directortransporte@ no ve ni recibe recordatorios de las agendas de los demás; los seguimientos de sus propios leads van a su calendario principal. (`separarAgendasPorUsuario()` hizo este ajuste una sola vez con los eventos ya creados, sin reenviar invitaciones.) Si se reprograma o se reasigna, recibe la actualización; al cerrar el lead, el evento se cancela. Además, cada mañana (lun–sáb, 7:00) cada comercial recibe **por correo su agenda** (vencidos, hoy y leads sin fecha). |
| **Cotizaciones** | Se **crean** en la app (precio, descuento, accesorios, trámites, SOAT, retoma, contado o crédito con cálculo de cuota) con número consecutivo **COT-2026-0001**, o se **cargan** (PDF/imagen hecha en otro lugar, p. ej. del concesionario): **un solo documento por lead** (si se sube otro, reemplaza al anterior y conserva el número). Se puede subir desde el recuadro 📎 arriba en la **ficha del lead** (arrastrando el archivo o con *Subir archivo*), desde el 📎 de cada **tarjeta del tablero**, desde el formulario **Nueva cotización** (*¿La cotización ya está hecha en otro lugar?*) o desde la pestaña **Cotizaciones** (*⬆ Cargar cotización*, eligiendo el lead). Se **descargan en PDF**, se **comparten por WhatsApp** (en el celular, con el PDF adjunto) y se **envían por correo** con el PDF, copia al comercial y respuesta a su correo. Todas quedan en Drive, en una carpeta por lead. Al crear la primera, el lead pasa a "Cotizado". |
| **Reportes** | Por periodo, comercial y marca: leads nuevos, gestiones, cotizaciones y valor cotizado, ventas y valor vendido, tasa de cierre, tiempo promedio de cierre, embudo, resultados por comercial, marcas, referencias, origen de los leads (con % que compró), motivos de pérdida, tendencia semanal. **Excel** (leads, cotizaciones, historial, comerciales), **imprimir/PDF** y **resumen diario por correo** a los administradores. |
| **Cierre de venta** | Al pasar a **Facturado** se registra: **valor real de venta** (la app lo compara con la cotización y avisa si quedó **igual o por debajo**, con la diferencia en $ y %), **valor neto del vehículo** (utilidad y **% de ganancia real** sobre la venta y sobre el neto), valor cobrado como **MEMBRESÍA**, **meses de administración cubiertos por el comercial** (y su costo si se indica el valor mensual) y la utilidad total. Se adjuntan **Factura, Ficha de homologación, Certificado de aduana y Contrato de membresía**: los 4 son obligatorios para finalizar como **Entregado**. Todo queda en la pestaña *Ventas* de la hoja y en Drive. |
| **Perfiles** | **Comercial**: ve y gestiona solo sus leads. **Supervisor**: tiene su propia **gestión comercial** (sus leads, cotizaciones y ventas, como un comercial) y además ve los leads, la agenda y las estadísticas de **su equipo** (los comerciales que gerencia le asigna en 👥 Usuarios) y puede reasignar dentro de su equipo. **Gerencia**: ve todo, reasigna, crea usuarios y asigna supervisores. **Administrador**: igual que gerencia y además es el único que crea o modifica administradores. |
| **Informe día vencido** | **Automático, sin intervención de ningún usuario** (un disparador de tiempo de Google que se instala solo y se reinstala si falta). Cada mañana (7:00, lunes a sábado), aunque no haya habido actividad, llega a **ceo@specialcar.com.co** (con copia a **gerente@specialcar.com.co**) el informe de las gestiones del **día anterior** (el lunes trae sábado y domingo): totales, resultados por comercial, detalle de cada gestión, cambios de estado, cotizaciones, ventas con su rentabilidad y seguimientos vencidos, con PDF y CSV adjuntos. Además, **gerencia (ceo@ y gerente@) recibe un correo por cada comercial** (y supervisor con leads propios) con su **resumen diario**: gestiones del día anterior con resultado y detalle, **estado de su embudo** (leads por estado), cotizaciones y ventas, cambios de estado, **seguimientos vencidos, los de hoy y los leads sin fecha**, con PDF adjunto; al responder, el correo le llega al comercial (`CONFIG.RESUMEN_POR_COMERCIAL`, destinatarios en `CONFIG.CORREOS_RESUMEN_COMERCIAL`, vacío = `CONFIG.GERENCIA`; prueba manual: `probarResumenesComercial()`). Cada supervisor recibe el mismo informe general solo con su equipo, y cada comercial su agenda del día. |

---

## Dirección de la app

La app funciona **solo con datos reales**: **https://ventas.specialcar.com.co** (la dirección anterior https://kaph2194.github.io/VentasSpecial/ redirige aquí) (el modo demo se desactivó el 23/11/2026; `?real` ya no es necesario, pero los enlaces antiguos con `?real` siguen funcionando).

---

## Instalación (una sola vez, ~15 minutos)

### 1. Elegir la cuenta dueña
Una cuenta de Google que será la "dueña" del sistema, por ejemplo `ventas@specialcar.com.co` (o un Gmail creado para esto). Desde ella salen los correos y los códigos, y en su Drive quedan la hoja y las cotizaciones. **No uses la cuenta personal de un comercial.**

### 2. Crear el backend
1. Con la cuenta dueña, abrir <https://script.google.com> → **Nuevo proyecto** → nombre `Ventas - Seguimiento comercial`.
2. En `Código.gs`: borrar todo y pegar el contenido de [`apps-script/Ventas.gs`](apps-script/Ventas.gs).
3. Al inicio del archivo, en `CONFIG.EMPRESA`, completar nombre, NIT, dirección, teléfono, correo y web (salen en el encabezado de las cotizaciones). Ajustar `NOMBRE_REMITENTE` si se quiere.
4. ⚙️ **Configuración del proyecto** → activar *Mostrar el archivo de manifiesto "appsscript.json"* → abrir `appsscript.json` y reemplazar todo por [`apps-script/appsscript.json`](apps-script/appsscript.json) (activa el servicio avanzado de Google Calendar, necesario para que el comercial reciba las invitaciones). Guardar 💾.
5. En el editor, elegir la función **`configurarTodo`** → **Ejecutar** → **Revisar permisos** → cuenta dueña → *Configuración avanzada* → *Ir a Ventas…* → **Permitir** (Hojas de cálculo, Drive, Calendar, envío de correo).
   En el *Registro de ejecución* aparecen la URL de la hoja, el calendario y la carpeta de cotizaciones. La cuenta dueña queda registrada como **administrador**.

### 3. Publicar el backend
**Implementar → Nueva implementación** → tipo **Aplicación web**:
- Ejecutar como: **Yo (cuenta dueña)**
- Quién tiene acceso: **Cualquier usuario**

**Implementar** y copiar la **URL de la aplicación web** (termina en `/exec`).

> "Cualquier usuario" solo significa que la página puede hablar con el backend. Ningún dato sale sin un código de acceso válido enviado al correo de un usuario registrado.

### 4. Conectar la página
1. En [`app.js`](app.js), pegar la URL en `const VENTAS_WEBAPP_URL = '...';` (al inicio del archivo). **Ya está configurada** con la implementación `AKfycbwgbdo6…/exec`.
2. Publicar la carpeta en **GitHub Pages** (repositorio nuevo → *Settings → Pages → Deploy from branch → main / root*). También puede ir como subcarpeta `ventas/` del repositorio SpecialTO.
3. En `Ventas.gs`, poner esa dirección en `CONFIG.URL_APP` (por ejemplo `https://kaph2194.github.io/VentasSpecial`) y publicar una nueva versión (paso "Mantenimiento"): así los correos muestran el logo y traen un enlace directo al lead.

### 5. Ingreso con Google (una vez, ~10 minutos)
Con la cuenta dueña (directortransporte@specialcar.com.co):
1. Abrir <https://console.cloud.google.com> → arriba, **Seleccionar proyecto → Proyecto nuevo** → nombre `Ventas Special Car` → Crear.
2. Menú ☰ → **APIs y servicios → Pantalla de consentimiento de OAuth** (o *Google Auth Platform*) → **Comenzar**: nombre de la app `Special Car - Ventas`, correo de asistencia, **Público: Externo** (para que entren correos personales como Gmail), correo de contacto → Crear.
3. En **Público**, pulsar **Publicar app** (pasa a *En producción*). Solo usa los permisos básicos (correo, nombre y foto), así que Google no exige verificación.
4. **APIs y servicios → Credenciales → + Crear credenciales → ID de cliente de OAuth** → Tipo **Aplicación web** → nombre `Ventas web` → en **Orígenes autorizados de JavaScript** agregar `https://kaph2194.github.io` → Crear.
5. Copiar el **ID de cliente** (termina en `.apps.googleusercontent.com`) y pegarlo en:
   - `Ventas.gs` → `CONFIG.GOOGLE_CLIENT_ID: '...'` (y publicar nueva versión), y
   - `app.js` → `const GOOGLE_CLIENT_ID = '...';` (o enviarlo para que lo suban a GitHub).
6. En el editor de Apps Script, ejecutar una vez `configurarTodo` y **Permitir** el permiso nuevo *"Conectarse a un servicio externo"* (lo usa el backend para validar con Google cada ingreso).

Mientras no haya ID de cliente, el botón de Google no aparece y el ingreso sigue funcionando con el código al correo.

### 6. Registrar a los comerciales
Compartir la dirección de la app con el equipo para que cada uno se registre en **Crear cuenta** (https://ventas.specialcar.com.co/?registro abre directamente el registro). Todos quedan como **Comercial**. Luego, con la cuenta dueña o de gerencia, en **👥 Usuarios**: cambiar a **Supervisor** a quien corresponda y, en cada comercial, elegir su **supervisor a cargo**. También se pueden crear usuarios a mano con **+ Agregar usuario**.

---

## Dirección oficial: https://ventas.specialcar.com.co (GitHub Pages)

La página se publica con **GitHub Pages** (repositorio `Kaph2194/VentasSpecial`, rama `main`) y el subdominio propio **ventas.specialcar.com.co**, con HTTPS gratuito. El archivo [`CNAME`](CNAME) le indica a GitHub Pages el dominio; cada cambio subido a `main` se publica solo. La antigua dirección https://kaph2194.github.io/VentasSpecial/ redirige al subdominio.

1. **DNS (en Vercel → Domains → specialcar.com.co → DNS Records):** borrar el registro **A `ventas` → 38.225.51.180** y agregar **CNAME `ventas` → `kaph2194.github.io`** (TTL 60). No se cambia nada más de Vercel.
2. **GitHub → VentasSpecial → Settings → Pages:** *Custom domain* = `ventas.specialcar.com.co` (lo pone el archivo `CNAME`); cuando aparezca el certificado, activar **Enforce HTTPS**.
3. **Google Cloud → Credenciales → ID de cliente *Ventas web* → Orígenes autorizados de JavaScript:** agregar `https://ventas.specialcar.com.co`.
4. **Apps Script:** publicar la versión `2026-12-02.1` o posterior (`CONFIG.URL_APP = 'https://ventas.specialcar.com.co'` para los correos).

## Alternativa: publicar en el servidor Ubuntu (requiere abrir puertos en el router)

La página también puede servirse desde el servidor Ubuntu de la empresa (el mismo del digiturno) en **https://ventas.specialcar.com.co**. El backend sigue siendo el mismo Apps Script; el servidor solo entrega la página.

1. **Instalar en el servidor.** En la terminal del servidor (por ejemplo, la consola web `https://IP-del-servidor:9090` → Terminal) pegue:
   ```
   curl -fsSL https://raw.githubusercontent.com/Kaph2194/VentasSpecial/main/servidor/instalar-ubuntu.sh | sudo bash -s -- ventas.specialcar.com.co
   ```
   El instalador ([`servidor/instalar-ubuntu.sh`](servidor/instalar-ubuntu.sh)) descarga la app a `/opt/ventas`, publica la página en `/var/www/ventas` y la **actualiza sola desde GitHub cada 5 minutos**. Si el servidor ya tiene **nginx** o **apache**, solo agrega un sitio nuevo para el subdominio; si no tiene ninguno, instala **Caddy**. No toca el digiturno ni otras páginas. Al final muestra la IP pública y el registro DNS que hay que crear.
2. **DNS en Vercel.** Vercel → *Domains* → `specialcar.com.co` → *DNS Records* → *Add*: **Name** `ventas`, **Type** `A`, **Value** = la IP pública que mostró el instalador, **TTL** 60.
3. **Router (si el servidor está en la oficina).** Reenviar los puertos **TCP 80 y 443** del router hacia la IP local del servidor (la muestra el instalador). Si el proveedor de internet cambia la IP pública, hay que actualizar el registro A.
4. **Certificado HTTPS.** Con el DNS y los puertos listos, vuelva a pegar el mismo comando: pide el certificado gratuito de Let's Encrypt (se renueva solo). Con Caddy se pide automáticamente.
5. **Google y correos.**
   - En <https://console.cloud.google.com> → *Credenciales* → el ID de cliente *Ventas web* → **Orígenes autorizados de JavaScript** → agregar `https://ventas.specialcar.com.co` (sin esto, el botón "Continuar con Google" no funciona en el subdominio).
   - En `Ventas.gs`, cambiar `CONFIG.URL_APP` a `'https://ventas.specialcar.com.co'` y publicar una nueva versión (los correos enlazan y muestran el logo desde esa dirección).

La dirección de GitHub Pages (https://kaph2194.github.io/VentasSpecial/) sigue funcionando como respaldo.

Comandos útiles en el servidor: `sudo /opt/ventas/actualizar.sh` (traer ya la última versión), `systemctl list-timers ventas-actualizar.timer`, `journalctl -u ventas-actualizar -n 20`.

## Cosas a tener en cuenta

- **Calendario del comercial:** el evento llega como invitación. En Gmail se agrega solo al calendario (si el comercial tiene activado *Agregar invitaciones a mi calendario*; si no, debe aceptar la primera invitación). Los recordatorios en el calendario del comercial son los **predeterminados de su propio calendario** (Google no deja imponerlos al invitado); por eso además está el correo diario de agenda. Desde la ficha y la agenda también hay botones **📅 Google Calendar** y **📅 .ics** (Outlook/iPhone).
- **Cupo de correos de Google:** un Gmail gratuito envía ~100 correos/día desde scripts; Google Workspace, ~1.500. Cada código de acceso, agenda diaria, resumen y cotización enviada cuenta. Para un equipo grande, usar una cuenta de Workspace como dueña.
- **Datos personales:** los datos de los prospectos viven solo en la hoja de la cuenta dueña, nunca en el repositorio. Aun así, se recomienda que el repositorio sea privado.
- **Hoja de cálculo:** pestañas *Usuarios* (con la columna *Supervisor* para armar los equipos), *Leads*, *Cotizaciones*, *Ventas* (cierre y rentabilidad de cada venta, con enlaces a los documentos) y *Bitacora* (una fila por cambio de estado o gestión, ideal para tablas dinámicas). La columna *JSON* la usa la app: no editarla a mano. Los usuarios se pueden editar en la hoja o desde la app.

## Mantenimiento

- Al cambiar `Ventas.gs`: **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar** (así la URL no cambia).
- `resincronizarCalendarios()` vuelve a crear/actualizar los eventos de todos los leads (por ejemplo, si se borró el calendario).
- `probarCorreos()` envía ya mismo el informe a la cuenta dueña; `probarInformeCEO()` lo envía a `CONFIG.CORREO_INFORME` (ceo@specialcar.com.co). Copias adicionales: `CONFIG.CC_INFORME`.
- Para verificar el informe automático sin entrar a la app: abrir la URL `/exec` del backend en el navegador; muestra la versión, si el informe está programado, la fecha del último envío y el último error si lo hubo.
- Para cambiar la hora del correo diario: `CONFIG.HORA_AGENDA` y publicar una nueva versión (se reprograma solo).

## Identidad visual Special Car

| Uso | Color | Dónde |
|---|---|---|
| Azul del logo (principal) | `#2C4887` | Cabecera, botones, barras de reportes, encabezado y pie del PDF, títulos de correos |
| Azul sombra del logo | `#213E80` | Degradado de la cabecera, encabezados de tablas, franja bajo el encabezado del PDF |
| Azul claro (fondos) | `#E9EEF8` | Fila de total del PDF, resaltados |
| Hover | `#3A5BA8` | Botones al pasar el mouse |
| Blanco | `#FFFFFF` | Logo sobre fondos azules |

Los colores de estado (verde = ganado, rojo = vencido/perdido, ámbar = alerta) se mantienen porque comunican significado.

Logos en `img/`: `logo-blanco.png` (transparente, para la cabecera y el PDF), `logo-azul.png` (transparente, para el ingreso y los correos) e `icono.png` (ícono del navegador). Para cambiar el logo basta con reemplazar esos archivos con el mismo nombre.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html`, `styles.css` | Página y estilos (base del módulo de Cartera, con la paleta Special Car). |
| `img/` | Logos y el ícono. |
| `app.js` | Configuración, catálogos (estados, orígenes, marcas…), ingreso por código, sincronización, usuarios. |
| `leads.js` | Tabla y tablero de leads, ficha, estados, gestiones, agenda. |
| `venta.js` | Cierre de venta: comparación con la cotización, rentabilidad, membresía, administración y documentos. |
| `cotizaciones.js` | Formulario, cálculo de crédito, PDF, carga de archivos, compartir y enviar. |
| `reportes.js` | Reportes, Excel e informe imprimible. |
| `demo.js` | Modo demo antiguo (ya no se carga en la página; se conserva para pruebas locales). |
| `apps-script/Ventas.gs`, `apps-script/appsscript.json` | Backend (Sheets + Calendar + Drive + Gmail). |
| `CNAME` | Subdominio propio de GitHub Pages (ventas.specialcar.com.co). |
| `servidor/instalar-ubuntu.sh` | Instalador para publicar la página en el servidor Ubuntu con el subdominio y HTTPS. |
