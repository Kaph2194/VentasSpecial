/**
 * =====================================================================
 *  BACKEND DE VENTAS — Seguimiento comercial de vehículos (Google Apps Script)
 * ---------------------------------------------------------------------
 *  Basado en el backend del módulo de Cartera (SpecialTO).
 *
 *  Se crea e implementa DESDE LA CUENTA DUEÑA del sistema (p.ej. ventas@empresa.com).
 *  Esa cuenta guarda la hoja de cálculo, las cotizaciones en Drive, envía los
 *  correos y tiene el calendario "Ventas - Seguimientos". Cada comercial entra
 *  a la app con SU correo personal: recibe un código de acceso en ese correo y
 *  los seguimientos de sus leads le llegan como invitación a su propio calendario.
 *
 *  Qué hace:
 *    1. Usuarios (comerciales y administradores) y acceso con código al correo.
 *    2. Leads: # lead consecutivo, datos del prospecto, vehículo de interés,
 *       estados hasta la finalización (entregado o perdido) con historial.
 *    3. Gestiones / seguimientos con próxima fecha y hora -> evento en el
 *       calendario con el comercial como invitado (recordatorios).
 *    4. Cotizaciones: consecutivo, PDF guardado en Drive, cotizaciones cargadas
 *       (PDF/imagen), envío por correo con el PDF adjunto.
 *    5. Perfiles: comercial, supervisor (equipo asignado por gerencia), gerencia y administrador.
 *    6. Informe automático "día vencido" (gestiones del día anterior) a ceo@ y agenda diaria a cada comercial.
 *
 *  Instalación: ver VENTAS_SETUP.md.
 * =====================================================================
 */

// Versión del backend: la app avisa si la página espera una versión distinta
const VERSION_BACKEND = '2026-12-11.4';

const CONFIG = {
  EMPRESA: {
    nombre: 'Special Car',
    nit: '901.252.081',
    direccion: 'Cra 45 # 144-21 Bogotá',
    ciudad: 'Bogotá D.C.',
    telefono: '',
    correo: '',
    web: 'www.specialcar.com.co'
  },
  NOMBRE_REMITENTE: 'Ventas - Special Car',
  ZONA: 'America/Bogota',
  URL_APP: 'https://ventas.specialcar.com.co',                                // URL pública de la app (Vercel; respaldo: GitHub Pages); se pone en los correos y eventos
  SHEET_ID: '',                      // vacío = se crea "Ventas - Seguimiento comercial" en el Drive de la cuenta dueña
  CALENDARIO_NOMBRE: 'Ventas - Seguimientos',  // '' = calendario principal de la cuenta dueña
  ENVIAR_INVITACIONES: true,         // el comercial recibe la invitación (así queda en SU calendario, sea Gmail u otro)
  DURACION_EVENTO_MIN: 30,
  CARPETA_COTIZACIONES: 'Ventas - Cotizaciones',
  VALIDEZ_COTIZACION_DIAS: 8,
  DURACION_SESION_DIAS: 30,          // días que la app recuerda el ingreso en ese navegador
  ADMINS: [],                        // correos que siempre son administradores (además de la cuenta dueña)
  GERENCIA: ['ceo@specialcar.com.co', 'gerente@specialcar.com.co'], // correos que siempre tienen perfil Gerencia (se crean solos si faltan)
  PERMITIR_REGISTRO: true,           // comerciales y supervisores se registran solos con su correo; quedan como Comercial
  // "Continuar con Google": ID de cliente OAuth (tipo Aplicación web) creado en console.cloud.google.com.
  // Debe ser el mismo que GOOGLE_CLIENT_ID en app.js. Vacío = solo ingreso con código al correo.
  GOOGLE_CLIENT_ID: '820863349253-ih6mgrjnksm2rjlrg08597bk8c1umcmn.apps.googleusercontent.com',
  REGISTRO_SOLO_GOOGLE: true,       // con GOOGLE_CLIENT_ID configurado, las cuentas nuevas solo se crean con "Continuar con Google"
  DOMINIOS_REGISTRO: [],             // vacío = cualquier correo; p.ej. ['specialcar.com.co','gmail.com'] para restringir
  AVISAR_REGISTROS: true,            // gerencia y administradores reciben un correo con cada registro nuevo
  HORA_AGENDA: 7,                    // hora (0-23) del correo diario de agenda e informe
  ENVIAR_AGENDA_COMERCIALES: true,   // cada comercial recibe sus seguimientos vencidos y del día
  // Informe "día vencido": cada mañana llegan las gestiones del día anterior (el lunes: sábado y domingo)
  CORREO_INFORME: 'ceo@specialcar.com.co',
  CC_INFORME: ['gerente@specialcar.com.co'],   // copias del informe general (gerencia)
  RESUMEN_POR_COMERCIAL: true,       // gerencia recibe cada mañana un correo por comercial con su resumen (gestiones, embudo, cotizaciones/ventas y pendientes)
  CORREOS_RESUMEN_COMERCIAL: [],     // destinatarios de ese resumen; vacío = CONFIG.GERENCIA
  INFORME_A_SUPERVISORES: true,      // cada supervisor recibe el mismo informe solo con su equipo
  DIAS_SIN_GESTION_ALERTA: 3,        // leads activos sin gestión en N días aparecen en el resumen
  // Líneas de negocio que atiende cada usuario (se editan en 👥 Usuarios). Si la columna "Líneas" está vacía:
  // los correos de LINEAS_INICIALES usan esas líneas y los demás comerciales atienden Nuevos y Taller (usados solo los indicados)
  LINEAS_INICIALES: {
    'dannygar3113@gmail.com': ['nuevos', 'usados', 'taller'],
    'roblesjimena87@gmail.com': ['nuevos', 'usados', 'taller']
  },
  // Mensaje de "primera gestión" que el comercial envía desde su propio WhatsApp con un clic (gerencia lo edita en la app).
  // Variables: {cliente} {comercial} {empresa} {vehiculo} {servicio} {telefono_comercial}
  PLANTILLAS_MENSAJE: {
    nuevos: 'Hola {cliente} 👋, soy {comercial}, asesor(a) de vehículos nuevos de {empresa}. Recibí tu solicitud de información y quiero ayudarte a encontrar el vehículo ideal y la mejor forma de financiarlo. ¿En qué horario te puedo llamar?',
    usados: 'Hola {cliente} 👋, soy {comercial}, asesor(a) de vehículos usados de {empresa}. Vi que te interesa un usado: cuéntame qué vehículo buscas y tu presupuesto aproximado para enviarte las mejores opciones. ¿En qué horario te puedo llamar?',
    taller: 'Hola {cliente} 👋, soy {comercial} del taller de {empresa}. Recibí tu solicitud de servicio. ¿Qué necesita tu vehículo y qué día te queda bien para agendar la cita en el taller?'
  }
};

// ===================== CATÁLOGOS (mismos que ventas.js) =====================
const ESTADOS_ = [
  ['nuevo', 'Nuevo'], ['contactado', 'Contactado'], ['cita', 'Cita / visita agendada'],
  ['cotizado', 'Cotizado'], ['negociacion', 'Negociación'], ['credito', 'Crédito en estudio'], ['aprobado', 'Aprobado / separado'],
  ['facturado', 'Facturado'], ['entregado', 'Entregado'], ['perdido', 'Perdido'], ['descartado', 'Descartado'],
  // embudo del taller (línea aparte)
  ['agendado', 'Agendado en taller'], ['atendido', 'Atendido'], ['facturado_taller', 'Facturado (taller)'], ['no_asistio', 'No asistió']
];
// Líneas de negocio: vehículos nuevos y usados comparten el embudo de ventas; el taller tiene el suyo
const LINEAS_ = { nuevos: 'Vehículos nuevos', usados: 'Usados', taller: 'Taller' };
const EMBUDO_ = {
  ventas: ['nuevo', 'contactado', 'cita', 'cotizado', 'negociacion', 'credito', 'aprobado', 'facturado', 'entregado'],
  taller: ['nuevo', 'contactado', 'agendado', 'atendido', 'facturado_taller', 'no_asistio']
};
const grupoLinea_ = ln => ln === 'taller' ? 'taller' : 'ventas';
// los leads anteriores no tienen línea: los de la base de usados cuentan como Usados y el resto como Nuevos
function lineaDe_(l) { return LINEAS_[l && l.linea] ? l.linea : /^Base de usados/i.test(String(l && l.observaciones || '')) ? 'usados' : 'nuevos'; }
const estadoValido_ = (estado, linea) => SIN_VENTA_.indexOf(estado) >= 0 || EMBUDO_[grupoLinea_(linea)].indexOf(estado) >= 0 || (estado === 'prueba' && grupoLinea_(linea) === 'ventas');
// Cerrados sin venta: Perdido (se trabajó y no compró) y Descartado (no califica: reportado, no contesta, condiciones, otra ciudad/curioso)
const SIN_VENTA_ = ['perdido', 'descartado'];
const MOTIVO_REPORTADO_ = 'Reportado en centrales de riesgo / sin perfil (incluye conductor sin experiencia)';
const ESTADO_TXT_ = {}; ESTADOS_.forEach(e => ESTADO_TXT_[e[0]] = e[1]);
const ORDEN_ESTADO_ = {}; ESTADOS_.forEach((e, i) => ORDEN_ESTADO_[e[0]] = i);
// "Prueba de manejo" dejó de ser un estado: los leads antiguos se leen como "Cita / visita" (el historial conserva el nombre)
ESTADO_TXT_.prueba = 'Prueba de manejo'; ORDEN_ESTADO_.prueba = ORDEN_ESTADO_.cita;
// Volver a un estado anterior (o reabrir un perdido) solo lo hace supervisor, gerencia o admin, con justificación
function esRetroceso_(de, a, linea) {
  if (!de || de === a || SIN_VENTA_.indexOf(a) >= 0) return false;
  if (SIN_VENTA_.indexOf(de) >= 0) return true;
  if (de === 'no_asistio' && a === 'agendado') return false;   // reagendar a quien no asistió no es retroceso
  const orden = EMBUDO_[grupoLinea_(linea)];
  if (orden.indexOf(a) >= 0 && orden.indexOf(de) >= 0) return orden.indexOf(a) < orden.indexOf(de);
  return (ORDEN_ESTADO_[a] || 0) < (ORDEN_ESTADO_[de] || 0);
}
const FINALES_ = ['entregado', 'perdido', 'descartado', 'facturado_taller', 'no_asistio'];
const GANADOS_ = ['facturado', 'entregado'];
const esActivo_ = l => FINALES_.indexOf(l.estado) < 0;
// Perfiles: comercial (sus leads) · supervisor (su equipo, asignado por gerencia) · gerencia y admin (todo)
const ROLES_ = { comercial: 'Comercial', supervisor: 'Supervisor', gerencia: 'Gerencia', admin: 'Administrador' };
const verTodo_ = u => u.rol === 'admin' || u.rol === 'gerencia';
const gestionaUsuarios_ = u => verTodo_(u);
function rolDe_(t) { t = String(t || ''); return /admin/i.test(t) ? 'admin' : /geren/i.test(t) ? 'gerencia' : /super/i.test(t) ? 'supervisor' : 'comercial'; }

// ===================== WEB APP =====================
function doGet() {
  return json_(Object.assign({ servicio: 'ventas-seguimiento-comercial' }, estadoServicio_()));
}

function doPost(e) {
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    asegurarDisparador_();
    // acciones públicas (sin sesión)
    switch (p.accion) {
      case 'ping':            return json_(estadoServicio_());
      case 'solicitarCodigo': return json_(solicitarCodigo_(p.correo, p.registro));
      case 'verificarCodigo': return json_(verificarCodigo_(p.correo, p.codigo));
      case 'ingresarGoogle':  return json_(ingresarGoogle_(p.credential));
      case 'completarRegistro': return json_(completarRegistro_(p.registroToken, p.datos));
      case 'ingresarClave':   return json_(ingresarClave_(p.correo, p.clave));
    }
    const u = usuarioDeToken_(p.token);
    if (!u) return json_({ error: 'sesion' });
    switch (p.accion) {
      case 'guardarPerfil':      return json_(guardarPerfil_(u, p.datos));
      case 'cambiarClave':       return json_(cambiarClave_(u, p.actual, p.nueva));
      case 'cerrarSesion':       PropertiesService.getScriptProperties().deleteProperty('SES_' + p.token); return json_({ ok: true });
      case 'obtenerDatos':       return json_(obtenerDatos_(u, p.version));
      case 'guardarLead':        return json_(guardarLead_(u, p.lead));
      case 'importarLeads':      return json_(importarLeads_(u, p.leads, p.comercial, p.linea));
      case 'guardarCotizacion':  return json_(guardarCotizacion_(u, p.cotizacion, p.pdfBase64, p.archivo));
      case 'obtenerArchivo':     return json_(obtenerArchivo_(u, p.cotizacionId));
      case 'enviarCotizacion':   return json_(enviarCotizacion_(u, p));
      case 'guardarVenta':       return json_(guardarVenta_(u, p));
      case 'subirDocumentoVenta':return json_(subirDocumentoVenta_(u, p));
      case 'obtenerDocumento':   return json_(obtenerDocumento_(u, p.leadId, p.tipo));
      case 'guardarUsuario':     return json_(guardarUsuario_(u, p.usuario));
      case 'guardarPlantillas':  return json_(guardarPlantillas_(u, p.plantillas));
      case 'metaEstado':         return json_(metaEstado_(u));
      case 'metaGuardar':        return json_(metaGuardar_(u, p.config));
      case 'metaFormularios':    return json_(metaFormularios_(u));
      case 'metaTraerAhora':     return json_(metaTraerAhora_(u, p.dias));
      case 'enviarInforme':      return json_(enviarInformeAhora_(u));
      default: return json_({ error: 'accion desconocida: ' + p.accion });
    }
  } catch (err) {
    console.error(err);
    return json_({ error: String(err && err.message || err) });
  }
}
// Estado público (sin datos de clientes): versión, disparador del informe y último envío
function estadoServicio_() {
  const props = PropertiesService.getScriptProperties();
  let ult = null, err = props.getProperty('ULTIMO_INFORME_ERROR');
  try { ult = JSON.parse(props.getProperty('ULTIMO_INFORME') || 'null'); } catch (e) {}
  const disp = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'informeDiarioAutomatico').length;
  return { ok: true, empresa: CONFIG.EMPRESA.nombre, version: VERSION_BACKEND, registro: CONFIG.PERMITIR_REGISTRO, google: !!CONFIG.GOOGLE_CLIENT_ID,
    meta: metaResumen_(),
    informeAutomatico: { programado: disp > 0, hora: CONFIG.HORA_AGENDA + ':00', zona: CONFIG.ZONA, ultimoEnvio: ult ? ult.fecha : null, periodo: ult ? ult.desde + ' a ' + ult.hasta : null, gestiones: ult ? ult.gestiones : null, ultimoError: err || null } };
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ===================== HOJA DE CÁLCULO =====================
function libro_() {
  const props = PropertiesService.getScriptProperties();
  const id = CONFIG.SHEET_ID || props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create('Ventas - Seguimiento comercial');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}
function hoja_(nombre, encabezados) {
  const ss = libro_();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    if (encabezados) { h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#2c4887').setFontColor('#ffffff'); h.setFrozenRows(1); }
    const def = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
    if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  }
  return h;
}
function versionActual_() { return PropertiesService.getScriptProperties().getProperty('VERSION') || '0'; }
function tocarVersion_() { PropertiesService.getScriptProperties().setProperty('VERSION', String(Date.now())); }
// Consecutivos (# lead, # cotización). Se llaman siempre dentro del lock.
function siguiente_(clave) {
  const props = PropertiesService.getScriptProperties();
  const n = (Number(props.getProperty('SEQ_' + clave)) || 0) + 1;
  props.setProperty('SEQ_' + clave, String(n));
  return n;
}
const pad_ = (n, l) => ('00000000' + n).slice(-Math.max(l, String(n).length));

// ===================== USUARIOS Y ACCESO =====================
const ENC_USUARIOS = ['Correo', 'Nombre', 'Rol', 'Activo', 'Teléfono', 'Cargo', 'Creado', 'Último ingreso', 'Supervisor', 'Documento', 'Ciudad', 'Dirección', 'Contacto de emergencia', 'Teléfono de emergencia', 'Foto', 'Origen registro', 'Líneas'];
function correoOk_(c) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c); }
function normCorreo_(c) { return String(c || '').trim().toLowerCase(); }

function leerUsuarios_() {
  const h = hoja_('Usuarios', ENC_USUARIOS);
  if (h.getLastRow() < 2) asegurarUsuariosIniciales_(h);
  asegurarFijos_(h);
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  const admins = CONFIG.ADMINS.map(normCorreo_).concat([normCorreo_(Session.getEffectiveUser().getEmail())]);
  const gerencia = (CONFIG.GERENCIA || []).map(normCorreo_);
  const claves = clavesGuardadas_();
  if (h.getLastColumn && h.getLastColumn() < ENC_USUARIOS.length) h.getRange(1, 1, 1, ENC_USUARIOS.length).setValues([ENC_USUARIOS]);
  return h.getRange(2, 1, n, ENC_USUARIOS.length).getValues().filter(f => f[0]).map((f, i) => {
    const correo = normCorreo_(f[0]);
    return { fila: i + 2, correo: correo, nombre: String(f[1] || correo), rol: admins.indexOf(correo) >= 0 ? 'admin' : gerencia.indexOf(correo) >= 0 ? 'gerencia' : rolDe_(f[2]), tieneClave: !!claves[correo],
      activo: !/^(no|false|0|inactivo)$/i.test(String(f[3]).trim()), telefono: String(f[4] || ''), cargo: String(f[5] || ''), supervisor: normCorreo_(f[8]),
      creado: f[6] instanceof Date ? f[6].toISOString() : String(f[6] || ''), documento: String(f[9] || ''), ciudad: String(f[10] || ''), direccion: String(f[11] || ''),
      contactoEmergencia: String(f[12] || ''), telEmergencia: String(f[13] || ''), foto: String(f[14] || ''), origen: String(f[15] || ''),
      lineas: lineasDe_(f[16], correo, rolDe_(f[2])) };
  });
}
/** Líneas que atiende un usuario: columna "Líneas" (p. ej. "nuevos, usados") o, si está vacía, los valores iniciales. */
function lineasDe_(celda, correo, rol) {
  const t = String(celda || '').toLowerCase();
  if (t.trim()) return Object.keys(LINEAS_).filter(k => t.indexOf(k) >= 0 || t.indexOf(LINEAS_[k].toLowerCase()) >= 0).concat(/pausa/.test(t) ? ['pausa'] : []);
  if (CONFIG.LINEAS_INICIALES && CONFIG.LINEAS_INICIALES[correo]) return CONFIG.LINEAS_INICIALES[correo].slice();
  return rol === 'comercial' ? ['nuevos', 'taller'] : [];
}
/**
 * Reparto por turno: siguiente usuario activo que atiende la línea (y que esté dentro del alcance de quien asigna).
 * `estado` guarda el último asignado por línea durante una carga; se persiste con guardarTurnos_.
 */
function siguienteEnTurno_(linea, usuarios, alc, estado) {
  const cands = usuarios.filter(x => x.activo && (x.lineas || []).indexOf(linea) >= 0 && (x.lineas || []).indexOf('pausa') < 0 && (!alc || alc[x.correo])).map(x => x.correo).sort();
  if (!cands.length) throw new Error('No hay usuarios activos que atiendan la línea ' + LINEAS_[linea] + ' (configúralo en 👥 Usuarios)');
  const props = PropertiesService.getScriptProperties();
  const ultimo = estado[linea] !== undefined ? estado[linea] : (props.getProperty('TURNO_' + linea) || '');
  const i = cands.indexOf(ultimo), sig = cands[(i + 1) % cands.length];
  estado[linea] = sig;
  return sig;
}
function guardarTurnos_(estado) { const props = PropertiesService.getScriptProperties(); Object.keys(estado).forEach(k => props.setProperty('TURNO_' + k, estado[k])); }
/** Mensajes de primera gestión (por línea): los guardados por gerencia o los de CONFIG. */
function plantillas_() {
  let g = {}; try { g = JSON.parse(PropertiesService.getScriptProperties().getProperty('PLANTILLAS') || '{}'); } catch (e) {}
  const r = {}; Object.keys(LINEAS_).forEach(k => r[k] = String(g[k] || CONFIG.PLANTILLAS_MENSAJE[k] || ''));
  return r;
}
function guardarPlantillas_(u, p) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador pueden editar los mensajes');
  const r = {};
  Object.keys(LINEAS_).forEach(k => { const t = String(p && p[k] || '').trim(); if (t.length < 10) throw new Error('Escribe el mensaje de ' + LINEAS_[k]); if (t.length > 900) throw new Error('El mensaje de ' + LINEAS_[k] + ' es muy largo (máx. 900)'); r[k] = t; });
  PropertiesService.getScriptProperties().setProperty('PLANTILLAS', JSON.stringify(r));
  tocarVersion_();
  return { ok: true, plantillas: plantillas_() };
}
function asegurarUsuariosIniciales_(h) {
  const dueno = normCorreo_(Session.getEffectiveUser().getEmail());
  const lista = [dueno].concat(CONFIG.ADMINS.map(normCorreo_)).filter((c, i, a) => c && a.indexOf(c) === i);
  lista.forEach(c => h.appendRow([c, c === dueno ? 'Administrador' : c, 'Administrador', 'Sí', '', 'Gerente comercial', new Date(), '']));
}
// Crea (una sola vez) las filas de los correos fijos de CONFIG.ADMINS y CONFIG.GERENCIA que aún no estén en la hoja
function asegurarFijos_(h) {
  const fijos = CONFIG.ADMINS.map(c => [normCorreo_(c), 'Administrador']).concat((CONFIG.GERENCIA || []).map(c => [normCorreo_(c), 'Gerencia'])).filter(x => correoOk_(x[0]));
  if (!fijos.length) return;
  const firma = fijos.map(x => x[0]).join(',');
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('FIJOS_OK') === firma) return;
  const n = h.getLastRow() - 1;
  const hay = n > 0 ? h.getRange(2, 1, n, 1).getValues().map(f => normCorreo_(f[0])) : [];
  fijos.forEach(x => { if (hay.indexOf(x[0]) < 0) h.appendRow([x[0], x[0].split('@')[0].replace(/^./, m => m.toUpperCase()), x[1], 'Sí', '', x[1] === 'Gerencia' ? 'Gerencia' : 'Administrador', new Date(), '', '', '', '', '', '', '', '', 'Configuración']); });
  props.setProperty('FIJOS_OK', firma);
}
function usuarioPorCorreo_(correo) { correo = normCorreo_(correo); return leerUsuarios_().filter(u => u.correo === correo)[0] || null; }
// Datos de un usuario para la app. Los datos personales (documento, dirección, emergencia) solo los ven
// gerencia/administradores y la propia persona; los demás ven nombre, contacto y foto.
function publico_(x, viewer) {
  const b = { correo: x.correo, nombre: x.nombre, rol: x.rol, activo: x.activo, tieneClave: (!viewer || viewer.correo === x.correo || verTodo_(viewer)) ? !!x.tieneClave : undefined, telefono: x.telefono, cargo: x.cargo, supervisor: x.supervisor || '', lineas: x.lineas || [], creado: x.creado || '', foto: x.foto || '', ciudad: x.ciudad || '' };
  if (!viewer || viewer.correo === x.correo || verTodo_(viewer)) Object.assign(b, { documento: x.documento || '', direccion: x.direccion || '', contactoEmergencia: x.contactoEmergencia || '', telEmergencia: x.telEmergencia || '', origen: x.origen || '' });
  return b;
}
// Valida los datos de perfil (registro y "Mi perfil"): obligatorios nombre, celular, documento y ciudad; foto opcional
function datosPerfil_(d) {
  d = d || {};
  const t = (x, n) => String(x || '').trim().replace(/\s+/g, ' ').slice(0, n);
  const r = { nombre: t(d.nombre, 80), telefono: t(String(d.telefono || '').replace(/[^\d+ ]/g, ''), 20), documento: t(String(d.documento || '').replace(/[^\dA-Za-z.-]/g, ''), 20),
    ciudad: t(d.ciudad, 60), direccion: t(d.direccion, 120), contactoEmergencia: t(d.contactoEmergencia, 80), telEmergencia: t(String(d.telEmergencia || '').replace(/[^\d+ ]/g, ''), 20), foto: String(d.foto || '') };
  if (r.nombre.length < 5 || r.nombre.indexOf(' ') < 0) throw new Error('Escribe tu nombre y apellido');
  if (r.telefono.replace(/\D/g, '').length < 7) throw new Error('Escribe tu número de celular');
  if (r.foto && !(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r.foto) && r.foto.length <= 45000) && !/^https:\/\/[a-z0-9.-]*googleusercontent\.com\//.test(r.foto)) r.foto = '';
  return r;
}
// Correos cuyos leads ve el usuario: todos (gerencia/admin), él + su equipo (supervisor), solo él (comercial)
function alcance_(u, usuarios) {
  if (verTodo_(u)) return null;
  const s = {}; s[u.correo] = true;
  if (u.rol === 'supervisor') (usuarios || leerUsuarios_()).forEach(x => { if (x.supervisor === u.correo) s[x.correo] = true; });
  return s;
}

/**
 * Envía un código de 6 dígitos al correo (válido 10 minutos).
 * Con `registro` ({nombre, telefono}) y un correo que aún no existe, es un registro nuevo:
 * al verificar el código se crea el usuario como Comercial (gerencia/admin luego cambian perfil y equipo).
 */
function solicitarCodigo_(correo, registro) {
  correo = normCorreo_(correo);
  if (!correoOk_(correo)) throw new Error('Escribe un correo válido');
  let u = usuarioPorCorreo_(correo), nombre = u ? u.nombre : '';
  const cacheR = CacheService.getScriptCache();
  if (u && !u.activo) throw new Error('Tu usuario está inactivo. Comunícate con gerencia o el administrador.');
  if (!u) {
    if (!registro) throw new Error(CONFIG.PERMITIR_REGISTRO ? 'Este correo no está registrado. Usa "Crear cuenta" para registrarte.' : 'Este correo no está autorizado. Pide al administrador que te registre en la app.');
    if (!CONFIG.PERMITIR_REGISTRO) throw new Error('El registro está desactivado. Pide al administrador que te registre.');
    if (CONFIG.REGISTRO_SOLO_GOOGLE && CONFIG.GOOGLE_CLIENT_ID) throw new Error('Para crear tu cuenta usa el botón "Continuar con Google".');
    const dom = correo.split('@')[1];
    if (CONFIG.DOMINIOS_REGISTRO.length && CONFIG.DOMINIOS_REGISTRO.map(normCorreo_).indexOf(dom) < 0) throw new Error('Solo se pueden registrar correos de: ' + CONFIG.DOMINIOS_REGISTRO.join(', '));
    const datos = datosPerfil_(registro); nombre = datos.nombre;
    cacheR.put('REG_' + correo, JSON.stringify(Object.assign(datos, { origen: 'Código al correo' })), 900);
  }
  const cache = CacheService.getScriptCache();
  const nEnvios = Number(cache.get('OTPN_' + correo)) || 0;
  if (nEnvios >= 5) throw new Error('Pediste demasiados códigos. Espera 15 minutos e inténtalo de nuevo.');
  cache.put('OTPN_' + correo, String(nEnvios + 1), 900);
  const codigo = String(100000 + Math.floor(Math.random() * 900000));
  cache.put('OTP_' + correo, JSON.stringify({ c: codigo, i: 0 }), 600);
  MailApp.sendEmail(correo, 'Tu código de acceso: ' + codigo, 'Tu código para entrar a la app de Ventas es ' + codigo + '. Vence en 10 minutos.', {
    name: CONFIG.NOMBRE_REMITENTE,
    htmlBody: '<div style="' + S_.wrap + ';max-width:460px">' + logoCorreo_() + '<h1 style="' + S_.h1 + '">Código de acceso</h1>' +
      '<p style="font-size:13px">Hola ' + esc_(nombre) + ', este es tu código para ' + (u ? 'entrar a' : 'terminar tu registro en') + ' la app de seguimiento comercial:</p>' +
      '<p style="font-size:34px;font-weight:800;letter-spacing:8px;color:#2c4887;margin:18px 0">' + codigo + '</p>' +
      '<p style="font-size:12px;color:#6b7280">Vence en 10 minutos. Si no lo pediste, ignora este correo.</p></div>'
  });
  return { ok: true, enviado: true, nuevo: !u };
}
// Crea el usuario registrado (Comercial, activo) y avisa a gerencia/administradores
function crearRegistro_(correo, reg) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    if (usuarioPorCorreo_(correo)) return;
    hoja_('Usuarios', ENC_USUARIOS).appendRow([correo, reg.nombre, 'Comercial', 'Sí', reg.telefono, 'Asesor comercial', new Date(), '', '',
      reg.documento || '', reg.ciudad || '', reg.direccion || '', reg.contactoEmergencia || '', reg.telEmergencia || '', reg.foto || '', reg.origen || '']);
    tocarVersion_();
  } finally { lock.releaseLock(); }
  if (!CONFIG.AVISAR_REGISTROS) return;
  const destinos = leerUsuarios_().filter(x => x.activo && verTodo_(x)).map(x => x.correo);
  if (!destinos.length) return;
  try {
    MailApp.sendEmail(destinos.join(','), '[VENTAS] Nuevo registro: ' + reg.nombre, reg.nombre + ' (' + correo + ') se registró como Comercial.', {
      name: CONFIG.NOMBRE_REMITENTE,
      htmlBody: '<div style="' + S_.wrap + ';max-width:520px">' + logoCorreo_() + '<h1 style="' + S_.h1 + '">Nuevo usuario registrado</h1>' +
        '<p style="font-size:13px"><b>' + esc_(reg.nombre) + '</b> (' + esc_(correo) + ', ' + esc_(reg.telefono) + ') se registró en la app y quedó con perfil <b>Comercial</b>.</p>' +
        '<p style="font-size:13px">Si es supervisor, cambia su perfil; si es comercial, asígnale su supervisor en <b>👥 Usuarios</b>' + (CONFIG.URL_APP ? ': <a href="' + CONFIG.URL_APP + '?real#usuarios">abrir la app</a>' : '') + '. Si no pertenece al equipo, desactívalo.</p></div>'
    });
  } catch (e) { console.warn('Aviso de registro', e); }
}
function verificarCodigo_(correo, codigo) {
  correo = normCorreo_(correo);
  const cache = CacheService.getScriptCache();
  const raw = cache.get('OTP_' + correo);
  if (!raw) throw new Error('El código venció o no se ha pedido. Solicita uno nuevo.');
  const o = JSON.parse(raw);
  if (String(codigo || '').replace(/\D/g, '') !== o.c) {
    o.i++;
    if (o.i >= 5) { cache.remove('OTP_' + correo); throw new Error('Demasiados intentos. Solicita un código nuevo.'); }
    cache.put('OTP_' + correo, JSON.stringify(o), 600);
    throw new Error('Código incorrecto (' + (5 - o.i) + ' intento(s) más)');
  }
  cache.remove('OTP_' + correo);
  if (!usuarioPorCorreo_(correo)) {
    const reg = cache.get('REG_' + correo);
    if (!reg || !CONFIG.PERMITIR_REGISTRO) throw new Error('Este correo no está registrado');
    crearRegistro_(correo, JSON.parse(reg)); cache.remove('REG_' + correo);
  }
  return abrirSesion_(usuarioPorCorreo_(correo));
}
function abrirSesion_(u) {
  if (!u || !u.activo) throw new Error('Usuario inactivo');
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const props = PropertiesService.getScriptProperties();
  limpiarSesiones_(props);
  props.setProperty('SES_' + token, JSON.stringify({ c: u.correo, e: Date.now() + CONFIG.DURACION_SESION_DIAS * 86400000 }));
  try { hoja_('Usuarios', ENC_USUARIOS).getRange(u.fila, 8).setValue(new Date()); } catch (e) {}
  return { ok: true, token: token, usuario: publico_(u, u) };
}

// ---------- Continuar con Google ----------
// Verifica el token de Google Identity Services (firma, audiencia y vencimiento los valida el endpoint tokeninfo de Google)
function verificarGoogle_(credential) {
  if (!CONFIG.GOOGLE_CLIENT_ID) throw new Error('El ingreso con Google no está configurado (CONFIG.GOOGLE_CLIENT_ID)');
  if (!credential || String(credential).split('.').length !== 3) throw new Error('Respuesta de Google inválida');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Google no validó el ingreso. Inténtalo de nuevo.');
  const t = JSON.parse(r.getContentText());
  if (t.aud !== CONFIG.GOOGLE_CLIENT_ID) throw new Error('El ingreso con Google no corresponde a esta app');
  if (['accounts.google.com', 'https://accounts.google.com'].indexOf(t.iss) < 0) throw new Error('Emisor de Google inválido');
  if (String(t.email_verified) !== 'true') throw new Error('Tu correo de Google no está verificado');
  if (Number(t.exp) * 1000 < Date.now()) throw new Error('El ingreso con Google venció. Inténtalo de nuevo.');
  return { correo: normCorreo_(t.email), nombre: String(t.name || ''), foto: String(t.picture || '') };
}
/** Ingreso con Google: si ya está registrado abre la sesión; si es nuevo devuelve sus datos para completar el registro. */
function ingresarGoogle_(credential) {
  const g = verificarGoogle_(credential);
  const u = usuarioPorCorreo_(g.correo);
  if (u) {
    if (!u.activo) throw new Error('Tu usuario está inactivo. Comunícate con gerencia o el administrador.');
    if (!u.foto && g.foto) { try { hoja_('Usuarios', ENC_USUARIOS).getRange(u.fila, 15).setValue(g.foto); u.foto = g.foto; } catch (e) {} }
    return abrirSesion_(u);
  }
  if (!CONFIG.PERMITIR_REGISTRO) throw new Error('Tu correo no está registrado. Pide al administrador que te agregue.');
  const dom = g.correo.split('@')[1];
  if (CONFIG.DOMINIOS_REGISTRO.length && CONFIG.DOMINIOS_REGISTRO.map(normCorreo_).indexOf(dom) < 0) throw new Error('Solo se pueden registrar correos de: ' + CONFIG.DOMINIOS_REGISTRO.join(', '));
  const rt = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('GREG_' + rt, JSON.stringify(g), 1800);
  return { ok: true, nuevo: true, registroToken: rt, correo: g.correo, nombre: g.nombre, foto: g.foto };
}
/** Termina el registro hecho con Google: datos personales obligatorios + foto opcional. */
function completarRegistro_(registroToken, datos) {
  const cache = CacheService.getScriptCache();
  const raw = registroToken && cache.get('GREG_' + registroToken);
  if (!raw) throw new Error('El registro venció. Vuelve a hacer clic en "Continuar con Google".');
  const g = JSON.parse(raw);
  const d = datosPerfil_(datos);
  if (!d.foto && g.foto) d.foto = g.foto;
  crearRegistro_(g.correo, Object.assign(d, { origen: 'Google' }));
  cache.remove('GREG_' + registroToken);
  return abrirSesion_(usuarioPorCorreo_(g.correo));
}
/** "Mi perfil": cada usuario actualiza sus datos personales y su foto (no su perfil ni su equipo). */
function guardarPerfil_(u, datos) {
  const d = datosPerfil_(datos);
  if (datos && datos.foto === '') d.foto = '';
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const h = hoja_('Usuarios', ENC_USUARIOS);
    // el perfil solo pide nombre, celular y foto: los demás datos que ya existían en la hoja se conservan
    h.getRange(u.fila, 2).setValue(d.nombre); h.getRange(u.fila, 5).setValue(d.telefono); h.getRange(u.fila, 15).setValue(d.foto);
    tocarVersion_();
  } finally { lock.releaseLock(); }
  return { ok: true, usuario: publico_(usuarioPorCorreo_(u.correo), u) };
}
// ---------- Contraseña (opcional, la asigna gerencia/admin; se guarda cifrada en las propiedades del script, nunca en la hoja) ----------
function clavesGuardadas_() {
  const todo = PropertiesService.getScriptProperties().getProperties(), r = {};
  Object.keys(todo).forEach(k => { if (k.indexOf('PWD_') === 0) r[k.slice(4)] = true; });
  return r;
}
function hashClave_(clave, sal, n) {
  let h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + clave, Utilities.Charset.UTF_8);
  for (let i = 1; i < n; i++) h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h.concat(Utilities.newBlob(sal).getBytes()));
  return Utilities.base64Encode(h);
}
function validarClaveNueva_(c) {
  c = String(c || '');
  if (c.length < 8 || !/[A-Za-z]/.test(c) || !/\d/.test(c)) throw new Error('La contraseña debe tener mínimo 8 caracteres, con letras y números');
  return c;
}
function fijarClave_(correo, clave) {
  const sal = Utilities.getUuid().replace(/-/g, ''), n = 400;
  PropertiesService.getScriptProperties().setProperty('PWD_' + normCorreo_(correo), JSON.stringify({ s: sal, n: n, h: hashClave_(clave, sal, n) }));
}
function claveCorrecta_(correo, clave) {
  const raw = PropertiesService.getScriptProperties().getProperty('PWD_' + normCorreo_(correo));
  if (!raw || !clave) return false;
  const o = JSON.parse(raw);
  return hashClave_(String(clave), o.s, o.n) === o.h;
}
/** Ingreso con correo + contraseña (máx. 5 intentos fallidos cada 15 minutos por correo). */
function ingresarClave_(correo, clave) {
  correo = normCorreo_(correo);
  if (!correoOk_(correo) || !clave) throw new Error('Escribe tu correo y tu contraseña');
  const cache = CacheService.getScriptCache(), k = 'PWDF_' + correo, fallos = Number(cache.get(k)) || 0;
  if (fallos >= 5) throw new Error('Demasiados intentos. Espera 15 minutos o entra con Google o con un código al correo.');
  const u = usuarioPorCorreo_(correo);
  if (!u || !claveCorrecta_(correo, clave)) { cache.put(k, String(fallos + 1), 900); Utilities.sleep(400); throw new Error('Correo o contraseña incorrectos'); }
  if (!u.activo) throw new Error('Tu usuario está inactivo. Comunícate con gerencia o el administrador.');
  cache.remove(k);
  return abrirSesion_(u);
}
/** Cada usuario cambia su propia contraseña (si ya tiene, debe escribir la actual). */
function cambiarClave_(u, actual, nueva) {
  if (u.tieneClave && !claveCorrecta_(u.correo, actual)) throw new Error('La contraseña actual no es correcta');
  fijarClave_(u.correo, validarClaveNueva_(nueva));
  return { ok: true, usuario: publico_(usuarioPorCorreo_(u.correo), u) };
}
function limpiarSesiones_(props) {
  const ahora = Date.now(), todo = props.getProperties();
  Object.keys(todo).forEach(k => { if (k.indexOf('SES_') === 0) { try { if (JSON.parse(todo[k]).e < ahora) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); } } });
}
function usuarioDeToken_(token) {
  if (!token) return null;
  const raw = PropertiesService.getScriptProperties().getProperty('SES_' + token);
  if (!raw) return null;
  let s; try { s = JSON.parse(raw); } catch (e) { return null; }
  if (s.e < Date.now()) return null;
  const u = usuarioPorCorreo_(s.c);
  return u && u.activo ? u : null;
}
function guardarUsuario_(u, nuevo) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador pueden gestionar usuarios');
  const correo = normCorreo_(nuevo && nuevo.correo);
  if (!correoOk_(correo)) throw new Error('Correo inválido');
  const rol = ROLES_[nuevo.rol] ? nuevo.rol : 'comercial';
  if (correo === u.correo && (nuevo.activo === false || rol !== u.rol)) throw new Error('No puedes desactivar ni cambiar el perfil de tu propio usuario');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const h = hoja_('Usuarios', ENC_USUARIOS);
    const todos = leerUsuarios_();
    const ex = todos.filter(x => x.correo === correo)[0];
    if (u.rol !== 'admin' && (rol === 'admin' || (ex && ex.rol === 'admin'))) throw new Error('Solo un administrador puede crear o modificar administradores');
    let sup = normCorreo_(nuevo.supervisor);
    if (sup) { const s2 = todos.filter(x => x.correo === sup)[0]; if (!s2 || s2.rol !== 'supervisor') throw new Error('El supervisor asignado no tiene perfil de Supervisor'); }
    if (rol !== 'comercial') sup = '';
    const fila = [correo, String(nuevo.nombre || correo).trim(), ROLES_[rol], nuevo.activo === false ? 'No' : 'Sí', String(nuevo.telefono || '').trim(), String(nuevo.cargo || '').trim()];
    const lineas = Array.isArray(nuevo.lineas) ? Object.keys(LINEAS_).concat(['pausa']).filter(k => nuevo.lineas.indexOf(k) >= 0).join(', ') : null;
    if (ex) { h.getRange(ex.fila, 1, 1, fila.length).setValues([fila]); h.getRange(ex.fila, 9).setValue(sup); }
    else h.appendRow(fila.concat([new Date(), '', sup]));
    // "ninguna" deja la celda con texto para que no se apliquen los valores iniciales
    if (lineas !== null) h.getRange(ex ? ex.fila : h.getLastRow(), 17).setValue(lineas || 'ninguna');
    // si deja de ser supervisor, su equipo queda sin supervisor
    if (ex && ex.rol === 'supervisor' && rol !== 'supervisor') todos.filter(x => x.supervisor === correo).forEach(x => h.getRange(x.fila, 9).setValue(''));
    if (nuevo.clave) fijarClave_(correo, validarClaveNueva_(nuevo.clave));
    else if (nuevo.quitarClave) PropertiesService.getScriptProperties().deleteProperty('PWD_' + correo);
    tocarVersion_();
  } finally { lock.releaseLock(); }
  return { ok: true, usuarios: leerUsuarios_().map(x => publico_(x, u)) };
}

// ===================== LEADS =====================
const ENC_LEADS = ['# Lead', 'Fecha contacto', 'Prospecto', 'Teléfono', 'Correo', 'Documento', 'Ciudad', 'Marca', 'Referencia', 'Versión / Modelo',
  'Origen', 'Estado', 'Fecha seguimiento', 'Hora', 'Comercial', 'Nombre comercial', 'Valor estimado', 'Forma de pago', 'Motivo pérdida', 'Observaciones',
  '# Cotizaciones', 'Última gestión', 'Fecha venta', 'Creado', 'Actualizado', 'JSON'];

function leerLeads_() {
  const h = hoja_('Leads', ENC_LEADS);
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, ENC_LEADS.length, n, 1).getValues().map((f, i) => {
    try { const o = JSON.parse(f[0]); o._fila = i + 2; if (o.estado === 'prueba') o.estado = 'cita'; return o; } catch (e) { return null; }
  }).filter(Boolean);
}
function puedeVer_(u, lead, alc) { if (alc === undefined) alc = alcance_(u); return !alc || !!alc[normCorreo_(lead.comercial)]; }
function limpio_(o) { const c = JSON.parse(JSON.stringify(o)); delete c._fila; return c; }

// Une dos listas por id (nada de lo ya guardado se pierde si otro navegador manda una copia vieja)
function unir_(previa, nueva) {
  const mapa = {}, orden = [];
  (previa || []).concat(nueva || []).forEach(x => { if (!x || !x.id) return; if (!mapa[x.id]) orden.push(x.id); mapa[x.id] = Object.assign({}, mapa[x.id] || {}, x); });
  return orden.map(id => mapa[id]).sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
}

function guardarLead_(u, lead) {
  if (!lead) throw new Error('Lead inválido');
  if (!String(lead.prospecto || '').trim()) throw new Error('El nombre del prospecto es obligatorio');
  if (!String(lead.telefono || '').trim()) throw new Error('El teléfono es obligatorio');
  if (lead.estado === 'prueba' || !ESTADO_TXT_[lead.estado]) lead.estado = lead.estado === 'prueba' ? 'cita' : 'nuevo';
  lead.linea = lineaDe_(lead);
  if (!estadoValido_(lead.estado, lead.linea)) throw new Error('El estado "' + ESTADO_TXT_[lead.estado] + '" no aplica a la línea ' + LINEAS_[lead.linea]);
  // # Lead: lo escribe el usuario (viene de la app de origen: KOMMO, campaña, formulario…); si llega vacío se asigna un consecutivo
  const esNuevo = !!lead.nuevo || !lead.id; delete lead.nuevo;
  if (lead.id) { lead.id = String(lead.id).replace(/\s+/g, ''); if (!/^[A-Za-z0-9#._-]{1,30}$/.test(lead.id)) throw new Error('El # del lead solo admite letras, números y . _ - #'); }
  if (lead.estado === 'perdido' && !String(lead.motivoPerdida || '').trim()) throw new Error('Indica el motivo por el que se perdió el lead');
  if (lead.estado === 'descartado' && !String(lead.motivoDescarte || '').trim()) throw new Error('Indica el motivo por el que se descarta el lead');
  const usuarios = leerUsuarios_();
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let res;
  try {
    const todos = leerLeads_();
    const alc = alcance_(u, usuarios);
    if (esNuevo && lead.id) { const ya = todos.filter(x => String(x.id).toLowerCase() === lead.id.toLowerCase())[0]; if (ya) throw new Error('Ya existe el lead #' + ya.id + ' (' + ya.prospecto + ')'); }
    const previo = esNuevo ? null : todos.filter(x => x.id === lead.id)[0] || null;
    if (!esNuevo && !previo) throw new Error('No existe el lead #' + lead.id);
    const ahora = new Date().toISOString();
    if (previo) {
      if (!puedeVer_(u, previo, alc)) throw new Error('Este lead pertenece a otro comercial');
      if (u.rol === 'comercial') lead.comercial = previo.comercial;     // gerencia/admin reasignan a cualquiera; el supervisor, dentro de su equipo
      lead.historial = unir_(previo.historial, lead.historial);
      lead.seguimientos = unir_(previo.seguimientos, lead.seguimientos);
      lead.creado = previo.creado; lead.creadoPor = previo.creadoPor; lead.eventId = previo.eventId; lead.eventoInvitado = previo.eventoInvitado; lead.eventCal = previo.eventCal;
      lead.venta = previo.venta;   // el cierre de venta solo se cambia con guardarVenta
    } else {
      if (!lead.id) lead.id = 'L-' + pad_(siguiente_('LEAD'), 4);
      lead.creado = ahora; lead.creadoPor = u.correo;
      if (u.rol === 'comercial' || !lead.comercial) lead.comercial = u.correo;
      else if (lead.comercial === 'auto') {
        if (!u.sistema) lead.comercial = u.correo;   // el turno es solo para lo que entra de Meta
        else { const t = {}; lead.comercial = siguienteEnTurno_(lead.linea, usuarios, alc, t); guardarTurnos_(t); }
      }
      lead.historial = lead.historial || [];
      if (!lead.historial.length) lead.historial.push({ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: '', a: lead.estado, nota: 'Lead creado', usuario: u.correo });
    }
    lead.comercial = normCorreo_(lead.comercial);
    if (alc && !alc[lead.comercial]) throw new Error('Solo puedes asignar leads a comerciales de tu equipo');
    const com = usuarios.filter(x => x.correo === lead.comercial)[0];
    if (!com) throw new Error('El comercial asignado no está registrado: ' + lead.comercial);
    lead.nombreComercial = com.nombre;
    // retrocesos: el asesor no puede; supervisor/gerencia/admin con justificación (queda en el historial)
    const just = String(lead.justificacionRetroceso || '').trim(); delete lead.justificacionRetroceso;
    if (previo && esRetroceso_(previo.estado, lead.estado, lead.linea)) {
      if (u.rol === 'comercial') throw new Error('No puedes devolver el lead a "' + ESTADO_TXT_[lead.estado] + '": solo el supervisor o gerencia pueden hacerlo, con una justificación');
      if (just.length < 10) throw new Error('Escribe la justificación para volver a un estado anterior (mínimo 10 caracteres)');
      const idsPrev = {}; (previo.historial || []).forEach(x => idsPrev[x.id] = true);
      const h = (lead.historial || []).filter(x => !idsPrev[x.id] && x.a === lead.estado).slice(-1)[0];
      const marca = '↩ Retroceso autorizado: ' + just;
      if (h) { if (String(h.nota || '').indexOf('Retroceso autorizado') < 0) h.nota = marca + (h.nota ? ' · ' + h.nota : ''); h.usuario = u.correo; }
      else lead.historial.push({ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: previo.estado, a: lead.estado, nota: marca, usuario: u.correo });
    }
    // si cambió el estado y el navegador no dejó el registro en el historial, se agrega aquí
    if (previo && previo.estado !== lead.estado && !(lead.historial || []).some(x => x.a === lead.estado && String(x.fecha) >= String(previo.actualizado || ''))) {
      lead.historial.push({ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: previo.estado, a: lead.estado, nota: '', usuario: u.correo });
    }
    // la venta exige el cierre (valores) y la entrega exige además los 4 documentos
    const cambiaEstado = !previo || previo.estado !== lead.estado;
    // fecha del lead = día en que se crea o se sube; fecha de contacto = día en que sale de "Nuevo" (se registra sola)
    lead.fechaLead = previo ? (previo.fechaLead || previo.fechaContacto || fechaLoc_(previo.creado)) : hoyISO_();
    if (!previo) lead.fechaContacto = lead.estado === 'nuevo' || SIN_VENTA_.indexOf(lead.estado) >= 0 ? '' : hoyISO_();
    else {
      // en leads anteriores a este cambio la "fecha de contacto" era la fecha de ingreso: mientras sigan en Nuevo pasa a ser la fecha del lead
      const fcPrev = !previo.fechaLead && previo.estado === 'nuevo' ? '' : (previo.fechaContacto || '');
      lead.fechaContacto = fcPrev || (previo.estado === 'nuevo' && lead.estado !== 'nuevo' && SIN_VENTA_.indexOf(lead.estado) < 0 ? hoyISO_() : '');
    }
    // vehículo de interés: obligatorio desde "Contactado" en adelante, o desde el inicio si es una visita en vitrina
    if (cambiaEstado && faltaVehiculo_(lead)) throw new Error(esVitrina_(lead.origen) && lead.estado === 'nuevo'
      ? 'En una visita en vitrina indica la marca y la referencia del vehículo de interés'
      : 'Para pasar a "' + ESTADO_TXT_[lead.estado] + '" indica la marca y la referencia del vehículo' + (lead.linea === 'taller' ? ' del cliente' : ' de interés'));
    if (cambiaEstado && GANADOS_.indexOf(lead.estado) >= 0 && !(lead.venta && Number(lead.venta.valorVenta) > 0)) throw new Error('Para pasar a ' + ESTADO_TXT_[lead.estado] + ' registra el cierre de venta (valor de venta, valor neto, membresía y documentos)');
    if (cambiaEstado && lead.estado === 'entregado') { const f = docsFaltantes_(lead.venta); if (f.length) throw new Error('Para finalizar como Entregado faltan documentos: ' + f.join(', ')); }
    if (GANADOS_.indexOf(lead.estado) >= 0) lead.fechaVenta = (lead.venta && lead.venta.fecha) || lead.fechaVenta || hoyISO_(); else delete lead.fechaVenta;
    if (FINALES_.indexOf(lead.estado) >= 0) lead.fechaCierre = lead.fechaCierre || hoyISO_(); else delete lead.fechaCierre;
    lead.actualizado = ahora; lead.actualizadoPor = u.correo;
    lead.nCotizaciones = leerCotizaciones_().filter(c => c.leadId === lead.id).length;
    try { sincronizarEventoLead_(lead, previo); } catch (e) { console.warn('Calendario ' + lead.id, e); lead.errorCalendario = String(e.message || e); }
    escribirLead_(lead, previo ? previo._fila : null);
    registrarBitacora_(lead, previo);
    tocarVersion_();
    res = { ok: true, lead: limpio_(lead) };
  } finally { lock.releaseLock(); }
  return res;
}

const esVitrina_ = o => /vitrina|showroom/i.test(String(o || ''));
function faltaVehiculo_(l) {
  // taller: el vehículo del cliente se pide desde la cita en el taller
  const exige = grupoLinea_(lineaDe_(l)) === 'taller' ? ['agendado', 'atendido', 'facturado_taller'].indexOf(l.estado) >= 0
    : esVitrina_(l.origen) || (l.estado !== 'nuevo' && SIN_VENTA_.indexOf(l.estado) < 0);
  return exige && !(String(l.marca || '').trim() && String(l.referencia || '').trim());
}

/**
 * Carga masiva (base diaria de Meta/KOMMO en Excel): crea los leads en estado "Nuevo", asignados a `comercial`
 * (el comercial que la sube se los asigna a sí mismo). Omite filas sin nombre/teléfono y teléfonos ya existentes.
 */
function importarLeads_(u, filas, comercial, linea) {
  if (!Array.isArray(filas) || !filas.length) throw new Error('La base no tiene filas');
  if (filas.length > 500) throw new Error('Máximo 500 leads por carga');
  const usuarios = leerUsuarios_(), alc = alcance_(u, usuarios);
  linea = LINEAS_[linea] ? linea : 'nuevos';
  // La base que sube cada comercial es suya (supervisor/gerencia pueden elegir a quién). El reparto por turno
  // solo se usa con los leads que entran de Meta (u.sistema = proceso automático de ingreso).
  const auto = comercial === 'auto' && !!u.sistema;
  if (comercial === 'auto' && !auto) comercial = '';
  comercial = auto ? '' : normCorreo_(u.rol === 'comercial' || !comercial ? u.correo : comercial);
  const porCorreo = {}; usuarios.forEach(x => porCorreo[x.correo] = x);
  if (!auto) {
    if (alc && !alc[comercial]) throw new Error('Solo puedes asignar leads a comerciales de tu equipo');
    if (!porCorreo[comercial] || !porCorreo[comercial].activo) throw new Error('El comercial asignado no está registrado o está inactivo: ' + comercial);
  }
  const turnos = {}, asignados = {};
  const t = (x, n) => String(x == null ? '' : x).trim().replace(/\s+/g, ' ').slice(0, n || 200);
  const tel10 = x => String(x || '').replace(/\D/g, '').slice(-10);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  const creados = [], omitidos = []; let descartados = 0;
  try {
    const todos = leerLeads_(), vistos = {};
    todos.forEach(l => { const k = tel10(l.telefono); if (k) vistos[k] = l; });
    const ahora = new Date().toISOString(), hoy = hoyISO_();
    const nuevos = [];
    var nuevosRet = nuevos;
    filas.forEach((f, i) => {
      const fila = f && f.fila || i + 2;
      const prospecto = t(f && f.prospecto, 80), telefono = t(f && f.telefono, 25);
      if (!prospecto || tel10(telefono).length < 7) { omitidos.push({ fila: fila, prospecto: prospecto, motivo: !prospecto ? 'Sin nombre' : 'Teléfono inválido' }); return; }
      const dup = vistos[tel10(telefono)];
      if (dup) { omitidos.push({ fila: fila, prospecto: prospecto, motivo: dup.id ? 'Ya existe: ' + dup.id + ' (' + (dup.nombreComercial || dup.comercial) + ')' : 'Repetido en la misma base' }); return; }
      const cal = f.calificacion && typeof f.calificacion === 'object' ? f.calificacion : undefined;
      // Los que responden "Sí" a reporte negativo en centrales entran directo como Descartados
      const reportado = !!cal && /^s[ií]/i.test(String(cal.reporteNegativo || '').trim());
      const estado = reportado ? 'descartado' : 'nuevo';
      const ln = LINEAS_[f.linea] ? f.linea : linea;
      // en reparto automático los descartados de entrada no consumen turno: quedan a nombre de quien carga
      const asignado = !auto ? comercial : reportado ? u.correo : siguienteEnTurno_(ln, usuarios, alc, turnos);
      asignados[asignado] = (asignados[asignado] || 0) + (reportado ? 0 : 1);
      const lead = { id: 'L-' + pad_(siguiente_('LEAD'), 4), estado: estado, linea: ln, prospecto: prospecto, telefono: telefono, correo: t(f.correo, 120).toLowerCase(),
        ciudad: t(f.ciudad, 60), origen: t(f.origen, 60) || 'Formulario', marca: t(f.marca, 40), referencia: t(f.referencia, 60), formaPago: 'Por definir',
        observaciones: t(f.observaciones, 1000), calificacion: cal, meta: f.meta && typeof f.meta === 'object' ? f.meta : undefined,
        fechaLead: hoy, fechaContacto: '', fechaSeguimiento: '', horaSeguimiento: '', comercial: asignado, nombreComercial: porCorreo[asignado].nombre,
        creado: ahora, creadoPor: u.correo, actualizado: ahora, actualizadoPor: u.correo, nCotizaciones: 0, importado: hoy, seguimientos: [],
        historial: [{ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: '', a: estado, nota: (f.meta ? 'Lead recibido de Meta' + (f.meta.formulario ? ' · formulario ' + t(f.meta.formulario, 80) : '') + (f.meta.campana ? ' · campaña ' + t(f.meta.campana, 80) : '') : 'Lead creado desde la base cargada' + (f.archivo ? ' (' + t(f.archivo, 80) + ')' : '')) + (reportado ? ' · Descartado: ' + MOTIVO_REPORTADO_ : ''), usuario: u.correo }] };
      if (reportado) { lead.motivoDescarte = MOTIVO_REPORTADO_; lead.fechaCierre = hoy; descartados++; }
      vistos[tel10(telefono)] = { id: '', prospecto: prospecto };
      nuevos.push(lead); creados.push(lead.id);
    });
    if (nuevos.length) {
      const h = hoja_('Leads', ENC_LEADS);
      h.getRange(h.getLastRow() + 1, 1, nuevos.length, ENC_LEADS.length).setValues(nuevos.map(filaLead_));
      const b = hoja_('Bitacora', ENC_BITACORA);
      b.getRange(b.getLastRow() + 1, 1, nuevos.length, ENC_BITACORA.length).setValues(nuevos.map(l => { const x = l.historial[0];
        return [new Date(x.fecha), l.id, l.prospecto, l.nombreComercial, 'Estado', '', ESTADO_TXT_[l.estado], x.nota, '', u.correo, x.id]; }));
      tocarVersion_();
    }
    if (auto) guardarTurnos_(turnos);
  } finally { lock.releaseLock(); }
  return { ok: true, creados: creados, omitidos: omitidos, descartados: descartados, comercial: comercial || 'auto', linea: linea, nuevos: nuevosRet,
    asignados: Object.keys(asignados).filter(k => asignados[k]).map(k => ({ correo: k, nombre: porCorreo[k].nombre, leads: asignados[k] })) };
}

function escribirLead_(l, fila) {
  const h = hoja_('Leads', ENC_LEADS);
  const datos = filaLead_(l);
  if (fila) h.getRange(fila, 1, 1, datos.length).setValues([datos]);
  else h.appendRow(datos);
}
function filaLead_(l) {
  const ult = (l.seguimientos || []).slice(-1)[0];
  return [l.id, l.fechaContacto || '', l.prospecto || '', "'" + String(l.telefono || ''), l.correo || '', l.documento ? "'" + l.documento : '', l.ciudad || '',
    l.marca || '', l.referencia || '', l.version || '', l.origen || '', ESTADO_TXT_[l.estado] || l.estado, l.fechaSeguimiento || '', l.horaSeguimiento || '',
    l.comercial, l.nombreComercial || '', Number(l.valorEstimado) || '', l.formaPago || '', l.motivoPerdida || l.motivoDescarte || '', l.observaciones || '', l.nCotizaciones || 0,
    ult ? String(ult.fecha).slice(0, 10) + ' · ' + (ult.medio || '') + ' · ' + (ult.resultado || '') : '', l.fechaVenta || '', l.creado ? new Date(l.creado) : '', new Date(), JSON.stringify(limpio_(l))];
}

// Bitácora plana (una fila por cambio de estado o gestión) para filtrar en Sheets
const ENC_BITACORA = ['Fecha', '# Lead', 'Prospecto', 'Comercial', 'Tipo', 'Medio', 'Resultado / estado', 'Detalle', 'Próximo seguimiento', 'Usuario', 'ID'];
function registrarBitacora_(l, previo) {
  const ya = {};
  if (previo) (previo.historial || []).concat(previo.seguimientos || []).forEach(x => ya[x.id] = true);
  const filas = [];
  (l.historial || []).filter(x => !ya[x.id]).forEach(x => filas.push([new Date(x.fecha), l.id, l.prospecto, l.nombreComercial, 'Estado', '',
    (x.de ? (ESTADO_TXT_[x.de] || x.de) + ' → ' : '') + (ESTADO_TXT_[x.a] || x.a), x.nota || '', '', x.usuario || '', x.id]));
  (l.seguimientos || []).filter(x => !ya[x.id]).forEach(x => filas.push([new Date(x.fecha), l.id, l.prospecto, l.nombreComercial, 'Gestión', x.medio || '',
    x.resultado || '', x.nota || '', x.proximaFecha ? x.proximaFecha + (x.proximaHora ? ' ' + x.proximaHora : '') : '', x.usuario || '', x.id]));
  if (!filas.length) return;
  const h = hoja_('Bitacora', ENC_BITACORA);
  h.getRange(h.getLastRow() + 1, 1, filas.length, ENC_BITACORA.length).setValues(filas);
}

// ===================== CALENDARIO =====================
function calendario_() {
  if (!CONFIG.CALENDARIO_NOMBRE) return CalendarApp.getDefaultCalendar();
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CALENDARIO_ID');
  if (id) { const c = CalendarApp.getCalendarById(id); if (c) return c; }
  const c = CalendarApp.getCalendarsByName(CONFIG.CALENDARIO_NOMBRE)[0] || CalendarApp.createCalendar(CONFIG.CALENDARIO_NOMBRE, { timeZone: CONFIG.ZONA, color: CalendarApp.Color.BLUE });
  props.setProperty('CALENDARIO_ID', c.getId());
  return c;
}
function borrarEvento_(cal, id) {
  if (!id) return;
  try { const ev = cal.getEventById(id); if (ev) ev.deleteEvent(); } catch (e) { console.warn('No se pudo borrar evento ' + id, e); }
}
function fechaHora_(iso, hora) {
  const p = String(iso).split('-').map(Number);
  const h = String(hora || '').match(/^(\d{1,2}):(\d{2})/);
  return h ? new Date(p[0], p[1] - 1, p[2], Number(h[1]), Number(h[2])) : new Date(p[0], p[1] - 1, p[2]);
}
function diaSiguiente_(iso) { const d = fechaHora_(iso); d.setDate(d.getDate() + 1); return Utilities.formatDate(d, CONFIG.ZONA, 'yyyy-MM-dd'); }
/**
 * Un evento por lead (el próximo seguimiento), en el calendario de la cuenta dueña
 * con el comercial como invitado: le llega la invitación y queda en SU calendario
 * (Gmail, Outlook, etc.). Si se reprograma o se reasigna, el comercial recibe la
 * actualización. Al cerrar el lead (entregado / perdido) el evento se cancela.
 * Usa el servicio avanzado "Google Calendar API" (activado en appsscript.json).
 */
function sincronizarEventoLead_(l, previo) {
  ocultarAgendaDueno_();
  const dueno = normCorreo_(Session.getEffectiveUser().getEmail());
  // Cada agenda queda en el correo del usuario dueño del lead: los leads de otros usuarios se crean en el calendario
  // de servicio "Ventas - Seguimientos" (oculto y sin recordatorios en la cuenta dueña) con el usuario como invitado;
  // los leads propios de la cuenta dueña van a su calendario principal.
  const propio = normCorreo_(l.comercial) === dueno;
  const calVentas = calendario_().getId();
  const calId = propio ? 'primary' : calVentas;
  const calPrevio = l.eventCal === 'primary' ? 'primary' : calVentas;
  const envio = CONFIG.ENVIAR_INVITACIONES ? 'all' : 'none';
  if (!esActivo_(l) || !l.fechaSeguimiento) {
    if (l.eventId) { try { Calendar.Events.remove(calPrevio, l.eventId, { sendUpdates: envio }); } catch (e) { console.warn('Evento ya borrado ' + l.eventId); } }
    delete l.eventId; delete l.eventoInvitado; delete l.eventCal; return;
  }
  if (l.eventId && calPrevio !== calId) {   // cambió de dueño entre la cuenta dueña y otro usuario
    try { Calendar.Events.remove(calPrevio, l.eventId, { sendUpdates: envio }); } catch (e) { console.warn('Evento ya borrado ' + l.eventId); }
    delete l.eventId;
  }
  const ult = (l.seguimientos || []).slice(-1)[0];
  // Qué hacer en la tarea, según el último resultado registrado
  const ultR = (l.seguimientos || []).slice(-1)[0];
  const accion = !ultR ? 'Primer contacto con el prospecto' : /no contest|errado/i.test(ultR.resultado) ? 'Volver a llamar (no contestó)' : /cotizaci/i.test(ultR.resultado) ? 'Hacer seguimiento a la cotización enviada'
    : /prueba/i.test(ultR.resultado) ? 'Confirmar la prueba de manejo' : /cita|visita/i.test(ultR.resultado) ? 'Confirmar la cita / visita' : /cr[eé]dito/i.test(ultR.resultado) ? 'Revisar el estado del crédito' : 'Seguimiento comercial';
  const desc = '☑ TAREA: ' + accion + '\nAl terminar, registra el resultado en la app (botón 📞 Gestión): así se agenda la siguiente tarea.\n\n' +
    'Prospecto: ' + l.prospecto + '\nTeléfono: ' + l.telefono + '\nWhatsApp: https://wa.me/' + telWa_(l.telefono) +
    (l.correo ? '\nCorreo: ' + l.correo : '') + '\nVehículo: ' + [l.marca, l.referencia, l.version].filter(String).join(' ') +
    '\nEstado: ' + (ESTADO_TXT_[l.estado] || l.estado) + '\nOrigen: ' + (l.origen || '') + '\nComercial: ' + (l.nombreComercial || l.comercial) +
    (ult ? '\n\nÚltima gestión (' + String(ult.fecha).slice(0, 10) + ', ' + (ult.medio || '') + '): ' + (ult.resultado || '') + (ult.nota ? ' — ' + ult.nota : '') : '') +
    (l.observaciones ? '\n\nObservaciones: ' + l.observaciones : '') + (CONFIG.URL_APP ? '\n\nAbrir en la app: ' + CONFIG.URL_APP + '#lead=' + l.id : '');
  const conHora = /^\d{1,2}:\d{2}/.test(l.horaSeguimiento || '');
  const inicio = fechaHora_(l.fechaSeguimiento, l.horaSeguimiento);
  const f = d => Utilities.formatDate(d, CONFIG.ZONA, "yyyy-MM-dd'T'HH:mm:ss");
  const recurso = {
    summary: '☑ Tarea: ' + accion + ' · ' + l.prospecto + ' (' + l.id + ')' + (l.marca ? ' · ' + l.marca + ' ' + (l.referencia || '') : ''),
    description: desc,
    start: conHora ? { dateTime: f(inicio), timeZone: CONFIG.ZONA } : { date: l.fechaSeguimiento },
    end: conHora ? { dateTime: f(new Date(inicio.getTime() + CONFIG.DURACION_EVENTO_MIN * 60000)), timeZone: CONFIG.ZONA } : { date: diaSiguiente_(l.fechaSeguimiento) },
    attendees: propio ? [] : [{ email: l.comercial, displayName: l.nombreComercial || '' }],
    guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false,
    // los recordatorios del evento solo aplican al calendario donde se crea: para los leads de otros usuarios se dejan vacíos
    // (la cuenta dueña no recibe avisos ajenos; el invitado usa los recordatorios de su propio calendario)
    reminders: !propio ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: conHora ? [{ method: 'popup', minutes: 30 }, { method: 'popup', minutes: 24 * 60 }, { method: 'email', minutes: 60 }]
      : [{ method: 'popup', minutes: 15 * 60 }, { method: 'email', minutes: 15 * 60 }] }   // todo el día: el día anterior 9:00 a.m.
  };
  // solo se notifica al comercial si cambió la fecha, la hora o el comercial (no por cada gestión)
  const cambio = !previo || previo.fechaSeguimiento !== l.fechaSeguimiento || (previo.horaSeguimiento || '') !== (l.horaSeguimiento || '') || previo.comercial !== l.comercial || !esActivo_(previo);
  if (l.eventId) {
    try { l.eventId = Calendar.Events.update(recurso, calId, l.eventId, { sendUpdates: cambio ? envio : 'none' }).id; l.eventoInvitado = l.comercial; l.eventCal = propio ? 'primary' : 'ventas'; return; }
    catch (e) { console.warn('No se pudo actualizar el evento ' + l.eventId + ', se crea de nuevo', e); }
  }
  l.eventId = Calendar.Events.insert(recurso, calId, { sendUpdates: envio }).id;
  l.eventoInvitado = l.comercial; l.eventCal = propio ? 'primary' : 'ventas';
}
/** Oculta el calendario de servicio "Ventas - Seguimientos" en la cuenta dueña y le quita avisos (una sola vez). */
function ocultarAgendaDueno_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('AGENDA_DUENO_OCULTA') === '1' || !CONFIG.CALENDARIO_NOMBRE) return;
  try {
    Calendar.CalendarList.patch({ hidden: true, selected: false, defaultReminders: [], notificationSettings: { notifications: [] } }, calendario_().getId());
    props.setProperty('AGENDA_DUENO_OCULTA', '1');
  } catch (e) { console.warn('No se pudo ocultar el calendario de seguimientos', e); }
}
/**
 * Una sola vez: deja cada agenda solo en el correo de su usuario. Quita los recordatorios de la cuenta dueña en los
 * eventos de otros usuarios (sin reenviar invitaciones) y pasa a su calendario principal los de sus propios leads.
 * Corre sola en el informe diario; también se puede ejecutar a mano.
 */
function separarAgendasPorUsuario() {
  const props = PropertiesService.getScriptProperties();
  ocultarAgendaDueno_();
  const dueno = normCorreo_(Session.getEffectiveUser().getEmail()), calVentas = calendario_().getId();
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let n = 0, m = 0;
  try {
    leerLeads_().forEach(l => {
      if (!l.eventId || l.eventCal) return;
      try {
        if (normCorreo_(l.comercial) === dueno) { Calendar.Events.move(calVentas, l.eventId, 'primary'); l.eventCal = 'primary'; m++; }
        else { Calendar.Events.patch({ reminders: { useDefault: false, overrides: [] } }, calVentas, l.eventId, { sendUpdates: 'none' }); l.eventCal = 'ventas'; n++; }
        escribirLead_(l, l._fila);
      } catch (e) { console.warn(l.id, e); }
    });
    props.setProperty('AGENDAS_SEPARADAS', '1');
    if (n || m) tocarVersion_();
  } finally { lock.releaseLock(); }
  return n + ' agenda(s) de otros usuarios sin avisos en la cuenta dueña · ' + m + ' propia(s) pasadas al calendario principal';
}
function telWa_(t) { let d = String(t || '').replace(/\D/g, ''); if (d.length === 10 && d.charAt(0) === '3') d = '57' + d; return d; }

/** Ejecutar a mano si se borraron eventos o se cambió de calendario: vuelve a crear/actualizar todos. */
function resincronizarCalendarios() {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    let n = 0;
    leerLeads_().forEach(l => { try { sincronizarEventoLead_(l, null); escribirLead_(l, l._fila); n++; } catch (e) { console.warn(l.id, e); } });
    tocarVersion_();
    return n + ' leads sincronizados';
  } finally { lock.releaseLock(); }
}

// ===================== COTIZACIONES =====================
const ENC_COT = ['N° Cotización', 'Fecha', '# Lead', 'Prospecto', 'Comercial', 'Marca', 'Referencia', 'Versión / Modelo', 'Precio lista', 'Descuento', 'Total',
  'Forma de pago', 'Cuota inicial', 'Plazo (meses)', 'Cuota mensual', 'Estado', 'Válida hasta', 'Tipo', 'Archivo', 'FileId', 'Actualizado', 'JSON'];
function leerCotizaciones_() {
  const h = hoja_('Cotizaciones', ENC_COT);
  const n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, ENC_COT.length, n, 1).getValues().map((f, i) => { try { const o = JSON.parse(f[0]); o._fila = i + 2; return o; } catch (e) { return null; } }).filter(Boolean);
}
function carpetaCotizaciones_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CARPETA_COT_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(CONFIG.CARPETA_COTIZACIONES);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.CARPETA_COTIZACIONES);
  props.setProperties({ CARPETA_COT_ID: f.getId(), CARPETA_COT_URL: f.getUrl() });
  return f;
}
function subcarpeta_(padre, nombre) { const it = padre.getFoldersByName(nombre); return it.hasNext() ? it.next() : padre.createFolder(nombre); }
function nombreArchivo_(s) { return String(s || '').replace(/[\\/:*?"<>|#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }

function guardarCotizacion_(u, cot, pdfBase64, archivo) {
  if (!cot || !cot.leadId) throw new Error('Cotización inválida');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let lead, res;
  try {
    lead = leerLeads_().filter(x => x.id === cot.leadId)[0];
    if (!lead) throw new Error('No existe el lead ' + cot.leadId);
    if (!puedeVer_(u, lead)) throw new Error('Este lead pertenece a otro comercial');
    const todas = leerCotizaciones_();
    let previa = cot.id ? todas.filter(x => x.id === cot.id)[0] || null : null;
    // un solo documento cargado por lead: si ya existe, el nuevo archivo lo reemplaza (mismo número)
    if (!previa && cot.tipo === 'cargada') { previa = todas.filter(x => x.leadId === cot.leadId && x.tipo === 'cargada')[0] || null; if (previa) cot.id = previa.id; }
    const ahora = new Date().toISOString();
    if (!previa) {
      const anio = hoyISO_().slice(0, 4);
      cot.id = 'COT-' + anio + '-' + pad_(siguiente_('COT_' + anio), 4);
      cot.creado = ahora; cot.usuario = u.correo;
      cot.estado = cot.estado || 'emitida';
    } else { cot.creado = previa.creado; cot.usuario = previa.usuario; cot.archivo = cot.archivo || previa.archivo; }
    cot.comercial = lead.comercial; cot.nombreComercial = lead.nombreComercial;
    cot.fecha = cot.fecha || hoyISO_();
    cot.actualizado = ahora;
    // archivo en Drive: PDF generado por la app o archivo cargado (PDF / imagen)
    const blob = pdfBase64 ? Utilities.newBlob(Utilities.base64Decode(pdfBase64), 'application/pdf', nombreArchivo_(cot.id + ' - ' + lead.prospecto + ' - ' + [cot.vehiculo && cot.vehiculo.marca, cot.vehiculo && cot.vehiculo.referencia].filter(String).join(' ')) + '.pdf')
      : archivo && archivo.base64 ? Utilities.newBlob(Utilities.base64Decode(archivo.base64), archivo.mime || 'application/octet-stream', nombreArchivo_(cot.id + ' - ' + (archivo.nombre || 'cotizacion'))) : null;
    if (blob) {
      const carpeta = subcarpeta_(carpetaCotizaciones_(), nombreArchivo_(lead.id + ' - ' + lead.prospecto));
      const f = carpeta.createFile(blob);
      if (previa && previa.archivo && previa.archivo.fileId) { try { DriveApp.getFileById(previa.archivo.fileId).setTrashed(true); } catch (e) {} }
      cot.archivo = { fileId: f.getId(), url: f.getUrl(), nombre: archivo && archivo.nombre || f.getName(), mime: blob.getContentType() };
    }
    escribirCotizacion_(cot, previa ? previa._fila : null);
    // el lead pasa a "Cotizado" si estaba en una etapa anterior y queda la gestión registrada
    const previoLead = JSON.parse(JSON.stringify(lead));
    if (!previa) {
      if (ORDEN_ESTADO_[lead.estado] < ORDEN_ESTADO_.cotizado) {
        lead.historial = (lead.historial || []).concat([{ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: lead.estado, a: 'cotizado', nota: 'Cotización ' + cot.id, usuario: u.correo }]);
        lead.estado = 'cotizado';
      }
      lead.seguimientos = (lead.seguimientos || []).concat([{ id: 'S-' + Utilities.getUuid().slice(0, 8), fecha: ahora, medio: 'Cotización', resultado: cot.tipo === 'cargada' ? 'Cotización cargada' : 'Cotización emitida',
        nota: cot.id + ' · ' + [cot.vehiculo && cot.vehiculo.marca, cot.vehiculo && cot.vehiculo.referencia].filter(String).join(' ') + ' · ' + cop_(cot.total), usuario: u.correo }]);
    }
    lead.nCotizaciones = leerCotizaciones_().filter(c => c.leadId === lead.id).length;
    lead.actualizado = ahora;
    escribirLead_(lead, lead._fila);
    registrarBitacora_(lead, previoLead);
    tocarVersion_();
    res = { ok: true, cotizacion: limpio_(cot), lead: limpio_(lead) };
  } finally { lock.releaseLock(); }
  return res;
}
function escribirCotizacion_(c, fila) {
  const h = hoja_('Cotizaciones', ENC_COT);
  const v = c.vehiculo || {};
  const est = { emitida: 'Emitida', enviada: 'Enviada', aceptada: 'Aceptada', rechazada: 'Rechazada' };
  const datos = [c.id, c.fecha, c.leadId, (c.cliente || {}).nombre || '', c.nombreComercial || c.comercial, v.marca || '', v.referencia || '', [v.version, v.modelo].filter(String).join(' '),
    Number(c.precioLista) || '', Number(c.descuento) || '', Number(c.total) || 0, c.formaPago || '', Number(c.cuotaInicial) || '', Number(c.plazoMeses) || '', Number(c.cuotaMensual) || '',
    est[c.estado] || c.estado || '', c.validaHasta || '', c.tipo === 'cargada' ? 'Cargada' : 'Generada', c.archivo ? c.archivo.url : '', c.archivo ? c.archivo.fileId : '', new Date(), JSON.stringify(limpio_(c))];
  if (fila) h.getRange(fila, 1, 1, datos.length).setValues([datos]);
  else h.appendRow(datos);
  h.getRange(fila || h.getLastRow(), 9, 1, 7).setNumberFormat('$#,##0');
}
function cotAccesible_(u, id) {
  const c = leerCotizaciones_().filter(x => x.id === id)[0];
  if (!c) throw new Error('No existe la cotización ' + id);
  if (!puedeVer_(u, { comercial: c.comercial })) throw new Error('Esta cotización pertenece a otro comercial');
  return c;
}
function obtenerArchivo_(u, id) {
  const c = cotAccesible_(u, id);
  if (!c.archivo || !c.archivo.fileId) throw new Error('La cotización no tiene archivo guardado');
  const b = DriveApp.getFileById(c.archivo.fileId).getBlob();
  return { ok: true, nombre: c.archivo.nombre || b.getName(), mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
/** Envía la cotización al cliente desde la cuenta dueña, con copia y respuesta al comercial. */
function enviarCotizacion_(u, p) {
  const c = cotAccesible_(u, p.cotizacionId);
  const para = String(p.para || '').trim();
  if (!correoOk_(para)) throw new Error('Correo del cliente inválido');
  if (!c.archivo || !c.archivo.fileId) throw new Error('La cotización no tiene PDF guardado. Ábrela y guárdala de nuevo.');
  const com = usuarioPorCorreo_(c.comercial) || u;
  const blob = DriveApp.getFileById(c.archivo.fileId).getBlob();
  const cuerpo = String(p.mensaje || '');
  MailApp.sendEmail(para, String(p.asunto || 'Cotización ' + c.id), cuerpo, {
    name: com.nombre + ' - ' + CONFIG.EMPRESA.nombre, replyTo: com.correo, cc: com.correo, attachments: [blob],
    htmlBody: '<div style="' + S_.wrap + ';max-width:640px;font-size:13px;white-space:pre-wrap">' + esc_(cuerpo) + '</div>'
  });
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let lead;
  try {
    const ahora = new Date().toISOString();
    if (c.estado === 'emitida') { c.estado = 'enviada'; c.actualizado = ahora; escribirCotizacion_(c, c._fila); }
    lead = leerLeads_().filter(x => x.id === c.leadId)[0];
    if (lead) {
      const s = { id: 'S-' + Utilities.getUuid().slice(0, 8), fecha: ahora, medio: 'Correo', resultado: 'Cotización enviada', nota: c.id + ' enviada a ' + para, usuario: u.correo };
      const previo = JSON.parse(JSON.stringify(lead));
      lead.seguimientos = (lead.seguimientos || []).concat([s]); lead.actualizado = ahora;
      escribirLead_(lead, lead._fila); registrarBitacora_(lead, previo);
    }
    tocarVersion_();
  } finally { lock.releaseLock(); }
  return { ok: true, cotizacion: limpio_(c), lead: lead ? limpio_(lead) : null };
}

// ===================== CIERRE DE VENTA =====================
// Valor real de venta vs. cotización, membresía, meses de administración cubiertos por el comercial,
// valor neto del vehículo (rentabilidad real) y documentos: factura, homologación, aduana y contrato.
const DOCS_VENTA_ = { factura: 'Factura', homologacion: 'Ficha de homologación', aduana: 'Certificado de aduana', contrato: 'Contrato de membresía' };
function docsFaltantes_(v) { return Object.keys(DOCS_VENTA_).filter(k => !(v && v.documentos && v.documentos[k] && v.documentos[k].fileId)).map(k => DOCS_VENTA_[k]); }
function calcVenta_(v) {
  const n = x => Number(x) || 0;
  const venta = n(v.valorVenta), neto = n(v.valorNeto), cot = n(v.valorCotizado), memb = n(v.membresia), costoAdm = n(v.mesesAdmin) * n(v.valorMesAdmin);
  const r = { diferencia: cot ? venta - cot : null, pctDiferencia: cot ? (venta - cot) / cot : null, comparacion: !cot ? 'Sin cotización' : venta === cot ? 'Igual a la cotización' : venta < cot ? 'Por debajo de la cotización' : 'Por encima de la cotización',
    utilidadVehiculo: venta - neto, margenVenta: venta ? (venta - neto) / venta : null, margenCosto: neto ? (venta - neto) / neto : null, costoAdmin: costoAdm };
  r.utilidadTotal = r.utilidadVehiculo + memb - costoAdm;
  r.margenTotal = venta + memb ? r.utilidadTotal / (venta + memb) : null;
  return r;
}
const ENC_VENTAS = ['# Lead', 'Fecha venta', 'Prospecto', 'Comercial', 'Marca', 'Referencia', 'N° factura', 'Cotización', 'Valor cotizado', 'Valor venta real', 'Diferencia vs cotización', '% diferencia', 'Comparación',
  'Valor neto vehículo', 'Utilidad vehículo', '% margen sobre venta', '% sobre valor neto', 'Membresía', 'Meses administración (comercial)', 'Valor mes administración', 'Costo administración', 'Utilidad total', '% margen total',
  'Factura', 'Ficha homologación', 'Certificado aduana', 'Contrato membresía', 'Documentos faltantes', 'Actualizado'];
function escribirVenta_(l) {
  const h = hoja_('Ventas', ENC_VENTAS), v = l.venta, c = calcVenta_(v), d = v.documentos || {};
  const link = k => d[k] && d[k].url ? d[k].url : '';
  const fila = [l.id, v.fecha || '', l.prospecto, l.nombreComercial || l.comercial, l.marca || '', l.referencia || '', v.factura || '', v.cotizacionId || '', Number(v.valorCotizado) || '', Number(v.valorVenta) || 0,
    c.diferencia === null ? '' : c.diferencia, c.pctDiferencia === null ? '' : c.pctDiferencia, c.comparacion, Number(v.valorNeto) || 0, c.utilidadVehiculo, c.margenVenta === null ? '' : c.margenVenta, c.margenCosto === null ? '' : c.margenCosto,
    Number(v.membresia) || 0, Number(v.mesesAdmin) || 0, Number(v.valorMesAdmin) || 0, c.costoAdmin, c.utilidadTotal, c.margenTotal === null ? '' : c.margenTotal,
    link('factura'), link('homologacion'), link('aduana'), link('contrato'), docsFaltantes_(v).join(', '), new Date()];
  const n = h.getLastRow() - 1, ids = n > 0 ? h.getRange(2, 1, n, 1).getValues().map(f => String(f[0])) : [];
  const i = ids.indexOf(l.id), r = i >= 0 ? i + 2 : h.getLastRow() + 1;
  h.getRange(r, 1, 1, fila.length).setValues([fila]);
  try { h.getRange(r, 9, 1, 3).setNumberFormat('$#,##0'); h.getRange(r, 12).setNumberFormat('0.0%'); h.getRange(r, 14, 1, 2).setNumberFormat('$#,##0'); h.getRange(r, 16, 1, 2).setNumberFormat('0.0%');
    h.getRange(r, 18).setNumberFormat('$#,##0'); h.getRange(r, 20, 1, 3).setNumberFormat('$#,##0'); h.getRange(r, 23).setNumberFormat('0.0%'); } catch (e) {}
}
/** Registra o corrige el cierre de venta; opcionalmente cambia el estado (facturado / entregado). Los archivos se suben aparte. */
function guardarVenta_(u, p) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const usuarios = leerUsuarios_(), alc = alcance_(u, usuarios);
    const l = leerLeads_().filter(x => x.id === p.leadId)[0];
    if (!l) throw new Error('No existe el lead ' + p.leadId);
    if (!puedeVer_(u, l, alc)) throw new Error('Este lead pertenece a otro comercial');
    const e = p.venta || {}, n = x => Math.max(0, Number(x) || 0);
    if (!(n(e.valorVenta) > 0)) throw new Error('Indica el valor real de la venta');
    if (!(n(e.valorNeto) > 0)) throw new Error('Indica el valor neto del vehículo');
    const previo = JSON.parse(JSON.stringify(l)), ahora = new Date().toISOString(), ant = l.venta || {};
    const cot = e.cotizacionId ? leerCotizaciones_().filter(c => c.id === e.cotizacionId && c.leadId === l.id)[0] : null;
    l.venta = { fecha: String(e.fecha || hoyISO_()).slice(0, 10), factura: String(e.factura || '').trim(), cotizacionId: cot ? cot.id : '', valorCotizado: cot ? Number(cot.total) || 0 : n(e.valorCotizado),
      valorVenta: n(e.valorVenta), valorNeto: n(e.valorNeto), membresia: n(e.membresia), mesesAdmin: n(e.mesesAdmin), valorMesAdmin: n(e.valorMesAdmin), observaciones: String(e.observaciones || '').trim(),
      documentos: ant.documentos || {}, registradoPor: ant.registradoPor || u.correo, registrado: ant.registrado || ahora, actualizado: ahora, actualizadoPor: u.correo };
    l.venta.calculo = calcVenta_(l.venta);
    if (cot && cot.estado !== 'aceptada') { cot.estado = 'aceptada'; cot.actualizado = ahora; escribirCotizacion_(cot, cot._fila); }
    const nuevo = p.estado && GANADOS_.indexOf(p.estado) >= 0 ? p.estado : null;
    if (nuevo && esRetroceso_(l.estado, nuevo) && u.rol === 'comercial') throw new Error('No puedes reabrir este lead: solo el supervisor o gerencia pueden hacerlo');
    if (nuevo === 'entregado') { const f = docsFaltantes_(l.venta); if (f.length) throw new Error('Para finalizar como Entregado faltan documentos: ' + f.join(', ')); }
    if (nuevo && nuevo !== l.estado) {
      const c = l.venta.calculo;
      l.historial = (l.historial || []).concat([{ id: 'H-' + Utilities.getUuid().slice(0, 8), fecha: ahora, de: l.estado, a: nuevo, usuario: u.correo,
        nota: (String(p.nota || '').trim() ? String(p.nota).trim() + ' · ' : '') + 'Venta ' + cop_(l.venta.valorVenta) + ' (' + c.comparacion.toLowerCase() + (c.diferencia ? ' ' + cop_(c.diferencia) : '') + ') · membresía ' + cop_(l.venta.membresia) }]);
      l.estado = nuevo;
    }
    if (GANADOS_.indexOf(l.estado) >= 0) l.fechaVenta = l.venta.fecha;
    if (FINALES_.indexOf(l.estado) >= 0) l.fechaCierre = l.fechaCierre || hoyISO_();
    l.actualizado = ahora; l.actualizadoPor = u.correo;
    try { sincronizarEventoLead_(l, previo); } catch (err) { console.warn('Calendario ' + l.id, err); }
    escribirLead_(l, l._fila); escribirVenta_(l); registrarBitacora_(l, previo);
    tocarVersion_();
    return { ok: true, lead: limpio_(l) };
  } finally { lock.releaseLock(); }
}
function subirDocumentoVenta_(u, p) {
  if (!DOCS_VENTA_[p.tipo]) throw new Error('Tipo de documento inválido');
  const a = p.archivo || {};
  if (!a.base64) throw new Error('No llegó el archivo');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const l = leerLeads_().filter(x => x.id === p.leadId)[0];
    if (!l) throw new Error('No existe el lead ' + p.leadId);
    if (!puedeVer_(u, l)) throw new Error('Este lead pertenece a otro comercial');
    if (!l.venta) throw new Error('Primero registra el cierre de venta');
    const carpeta = subcarpeta_(subcarpeta_(carpetaCotizaciones_(), nombreArchivo_(l.id + ' - ' + l.prospecto)), 'Documentos de venta');
    const ext = (String(a.nombre || '').match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
    const f = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(a.base64), a.mime || 'application/octet-stream', nombreArchivo_(l.id + ' - ' + DOCS_VENTA_[p.tipo] + ' - ' + l.prospecto) + ext));
    const docs = l.venta.documentos = l.venta.documentos || {};
    if (docs[p.tipo] && docs[p.tipo].fileId) { try { DriveApp.getFileById(docs[p.tipo].fileId).setTrashed(true); } catch (e) {} }
    docs[p.tipo] = { fileId: f.getId(), url: f.getUrl(), nombre: a.nombre || f.getName(), mime: a.mime || '', subido: new Date().toISOString(), usuario: u.correo };
    l.actualizado = new Date().toISOString();
    escribirLead_(l, l._fila); escribirVenta_(l); tocarVersion_();
    return { ok: true, lead: limpio_(l) };
  } finally { lock.releaseLock(); }
}
function obtenerDocumento_(u, leadId, tipo) {
  const l = leerLeads_().filter(x => x.id === leadId)[0];
  if (!l || !puedeVer_(u, l)) throw new Error('No tienes acceso a este lead');
  const d = l.venta && l.venta.documentos && l.venta.documentos[tipo];
  if (!d || !d.fileId) throw new Error('Documento no cargado');
  const b = DriveApp.getFileById(d.fileId).getBlob();
  return { ok: true, nombre: d.nombre || b.getName(), mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}

// ===================== LECTURA PARA LA APP =====================
function obtenerDatos_(u, version) {
  const v = versionActual_();
  if (version && version === v) return { sinCambios: true, version: v };
  const usuarios = leerUsuarios_(), alc = alcance_(u, usuarios);
  const leads = leerLeads_().filter(l => puedeVer_(u, l, alc)).map(limpio_);
  const ids = {}; leads.forEach(l => ids[l.id] = true);
  const cots = leerCotizaciones_().filter(c => ids[c.leadId]).map(limpio_);
  return { version: v, versionBackend: VERSION_BACKEND, usuario: publico_(u, u), usuarios: usuarios.map(x => publico_(x, u)), leads: leads, cotizaciones: cots,
    plantillas: plantillas_(), registroAbierto: CONFIG.PERMITIR_REGISTRO, googleClientId: CONFIG.GOOGLE_CLIENT_ID, empresa: CONFIG.EMPRESA, validezCotizacion: CONFIG.VALIDEZ_COTIZACION_DIAS, calendario: CONFIG.CALENDARIO_NOMBRE || 'principal',
    hoja: verTodo_(u) ? libro_().getUrl() : '', carpeta: verTodo_(u) ? (PropertiesService.getScriptProperties().getProperty('CARPETA_COT_URL') || '') : '' };
}

// ===================== INFORMES POR CORREO =====================
const S_ = {
  wrap: 'font-family:Segoe UI,Arial,sans-serif;color:#1f2937;max-width:1000px;margin:0 auto',
  h1: 'font-size:20px;color:#2c4887;margin:0 0 2px',
  sub: 'color:#6b7280;font-size:12px;margin:0 0 18px',
  h2: 'font-size:14px;color:#2c4887;margin:20px 0 8px;border-bottom:2px solid #e5e7eb;padding-bottom:5px',
  tbl: 'width:100%;border-collapse:collapse;font-size:11px',
  th: 'background:#2c4887;color:#fff;padding:6px 8px;text-align:left;font-size:10px;text-transform:uppercase',
  td: 'padding:4px 6px;border-bottom:1px solid #eee',
  kpi: 'padding:12px;border-radius:8px;text-align:center;border:1.5px solid #e5e7eb'
};
// Logo en los correos (se toma de la app publicada: CONFIG.URL_APP + /img/logo-azul.png)
function logoCorreo_() { return CONFIG.URL_APP ? '<img src="' + CONFIG.URL_APP.replace(/\/+$/, '') + '/img/logo-azul.png" alt="' + esc_(CONFIG.EMPRESA.nombre) + '" style="height:46px;margin:0 0 12px"><br>' : ''; }
function kpis_(lista) {
  return '<table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin:0 -8px 8px"><tr>' + lista.map(k =>
    '<td style="' + S_.kpi + ';background:' + k[2] + '"><div style="font-size:20px;font-weight:800;color:' + k[3] + '">' + k[0] + '</div><div style="font-size:11px;color:#6b7280">' + k[1] + '</div></td>').join('') + '</tr></table>';
}
function tabla_(enc, filas, derecha) {
  derecha = derecha || [];
  return '<table style="' + S_.tbl + '"><thead><tr>' + enc.map((h, i) => '<th style="' + S_.th + (derecha.indexOf(i) >= 0 ? ';text-align:right' : '') + '">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    filas.map((f, j) => '<tr' + (j % 2 ? ' bgcolor="#f9fafb"' : '') + '>' + f.map((c, i) => '<td style="' + S_.td + (derecha.indexOf(i) >= 0 ? ';text-align:right;white-space:nowrap' : '') + '">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}
const enlaceApp_ = id => CONFIG.URL_APP ? ' <a href="' + CONFIG.URL_APP + '#lead=' + id + '">abrir</a>' : '';
function filaAgenda_(l, hoy) {
  const ult = (l.seguimientos || []).slice(-1)[0];
  return [l.fechaSeguimiento < hoy ? '<span style="color:#b91c1c;font-weight:700">' + fmt_(l.fechaSeguimiento) + '</span>' : '<b>HOY</b>' + (l.horaSeguimiento ? ' ' + l.horaSeguimiento : ''),
    '<b>' + esc_(l.id) + '</b>' + enlaceApp_(l.id), esc_(l.prospecto), '<a href="https://wa.me/' + telWa_(l.telefono) + '">' + esc_(l.telefono) + '</a>',
    esc_([l.marca, l.referencia].filter(String).join(' ')), esc_(ESTADO_TXT_[l.estado] || l.estado), ult ? esc_(String(ult.resultado || '') + (ult.nota ? ' — ' + String(ult.nota).slice(0, 70) : '')) : 'Sin gestión'];
}
function htmlAgenda_(u, leads) {
  const hoy = hoyISO_();
  const pend = leads.filter(l => esActivo_(l) && l.fechaSeguimiento && l.fechaSeguimiento <= hoy).sort((a, b) => (a.fechaSeguimiento + (a.horaSeguimiento || '')).localeCompare(b.fechaSeguimiento + (b.horaSeguimiento || '')));
  const sinFecha = leads.filter(l => esActivo_(l) && !l.fechaSeguimiento);
  return '<div style="' + S_.wrap + '">' + logoCorreo_() + '<h1 style="' + S_.h1 + '">Tu agenda comercial de hoy</h1>' +
    '<p style="' + S_.sub + '">' + esc_(u.nombre) + ' — ' + fechaLarga_() + '</p>' +
    kpis_([[pend.filter(l => l.fechaSeguimiento < hoy).length, 'Seguimientos vencidos', '#fef2f2', '#b91c1c'], [pend.filter(l => l.fechaSeguimiento === hoy).length, 'Para hoy', '#eff6ff', '#1d4ed8'],
      [leads.filter(esActivo_).length, 'Leads activos', '#f0fdf4', '#15803d'], [sinFecha.length, 'Activos sin fecha de seguimiento', '#fffbeb', '#92400e']]) +
    '<h2 style="' + S_.h2 + '">Seguimientos vencidos y de hoy (' + pend.length + ')</h2>' +
    (pend.length ? tabla_(['Fecha', '# Lead', 'Prospecto', 'Teléfono', 'Vehículo', 'Estado', 'Última gestión'], pend.map(l => filaAgenda_(l, hoy))) : '<p style="' + S_.sub + '">Nada pendiente 🎉</p>') +
    (sinFecha.length ? '<h2 style="' + S_.h2 + '">Leads activos sin fecha de seguimiento (' + sinFecha.length + ')</h2>' +
      tabla_(['# Lead', 'Prospecto', 'Teléfono', 'Vehículo', 'Estado'], sinFecha.map(l => ['<b>' + esc_(l.id) + '</b>' + enlaceApp_(l.id), esc_(l.prospecto), esc_(l.telefono), esc_([l.marca, l.referencia].filter(String).join(' ')), esc_(ESTADO_TXT_[l.estado])])) : '') +
    '<p style="font-size:10px;color:#9ca3af;text-align:center;margin-top:24px">Enviado automáticamente — ' + esc_(CONFIG.EMPRESA.nombre) + ' · Seguimiento comercial</p></div>';
}
// ---------- Informe "día vencido": gestiones del periodo anterior ----------
// Por defecto el día anterior; el lunes cubre sábado y domingo.
function periodoInforme_() {
  const hoy = fechaHora_(hoyISO_()), dow = Number(Utilities.formatDate(new Date(), CONFIG.ZONA, 'u'));
  const f = d => Utilities.formatDate(d, CONFIG.ZONA, 'yyyy-MM-dd');
  const hasta = new Date(hoy.getTime() - 86400000);
  const desde = dow === 1 ? new Date(hoy.getTime() - 2 * 86400000) : hasta;
  return { desde: f(desde), hasta: f(hasta) };
}
const fechaLoc_ = iso => iso ? Utilities.formatDate(new Date(iso), CONFIG.ZONA, 'yyyy-MM-dd') : '';
function htmlInformeDia_(leads, cots, usuarios, per, titulo, opc) {
  opc = opc || {};
  const enP = iso => { const d = String(iso || '').length > 10 ? fechaLoc_(iso) : String(iso || ''); return d >= per.desde && d <= per.hasta; };
  const hoy = hoyISO_(), nom = c => (usuarios.filter(x => x.correo === c)[0] || {}).nombre || c;
  const gest = [], cambios = [];
  leads.forEach(l => {
    (l.seguimientos || []).forEach(g => { if (enP(g.fecha) && g.medio !== 'Cotización') gest.push({ l: l, g: g }); });
    (l.historial || []).forEach(h => { if (enP(h.fecha) && h.de) cambios.push({ l: l, h: h }); });
  });
  gest.sort((a, b) => String(a.g.fecha).localeCompare(String(b.g.fecha)));
  const nuevos = leads.filter(l => enP(l.fechaLead || l.fechaContacto));
  const cotP = cots.filter(c => enP(c.fecha));
  const ventas = leads.filter(l => GANADOS_.indexOf(l.estado) >= 0 && enP(l.fechaVenta));
  const perdidos = leads.filter(l => l.estado === 'perdido' && enP(l.fechaCierre));
  const descartados = leads.filter(l => l.estado === 'descartado' && enP(l.fechaCierre));
  const activos = leads.filter(esActivo_), vencidos = activos.filter(l => l.fechaSeguimiento && l.fechaSeguimiento < hoy);
  const coms = {}; leads.forEach(l => coms[l.comercial] = true); gest.forEach(x => coms[x.g.usuario] = true);
  const porCom = Object.keys(coms).filter(Boolean).map(c => {
    const g = gest.filter(x => x.l.comercial === c);
    return [esc_(nom(c)), g.length, g.filter(x => /no contest|errado/i.test(x.g.resultado)).length, nuevos.filter(l => l.comercial === c).length,
      cotP.filter(x => x.comercial === c).length, ventas.filter(l => l.comercial === c).length, perdidos.filter(l => l.comercial === c).length,
      activos.filter(l => l.comercial === c).length, vencidos.filter(l => l.comercial === c).length];
  }).filter(f => f.slice(1).some(n => n > 0)).sort((a, b) => b[1] - a[1]);
  const porRes = {}; gest.forEach(x => porRes[x.g.resultado] = (porRes[x.g.resultado] || 0) + 1);
  const hora = iso => Utilities.formatDate(new Date(iso), CONFIG.ZONA, per.desde === per.hasta ? 'HH:mm' : 'dd/MM HH:mm');
  const txtPer = per.desde === per.hasta ? fmt_(per.desde) : fmt_(per.desde) + ' al ' + fmt_(per.hasta);
  return '<div style="' + S_.wrap + '">' + logoCorreo_() + '<h1 style="' + S_.h1 + '">' + esc_(titulo || 'Informe de gestiones comerciales') + '</h1>' +
    '<p style="' + S_.sub + '">' + esc_(CONFIG.EMPRESA.nombre) + ' — gestiones del ' + txtPer + ' · enviado el ' + fechaLarga_() + '</p>' +
    kpis_([[gest.length, 'Gestiones', '#e9eef8', '#2c4887'], [nuevos.length, 'Leads nuevos', '#eff6ff', '#1d4ed8'],
      [cotP.length + ' · ' + cop_(cotP.reduce((s, c) => s + (Number(c.total) || 0), 0)), 'Cotizaciones', '#fffbeb', '#92400e'],
      [ventas.length, 'Ventas', '#ecfdf5', '#047857'], [perdidos.length, 'Perdidos', '#fef2f2', '#b91c1c'], [descartados.length, 'Descartados', '#f3f4f6', '#4b5563']]) +
    (opc.comercial ? htmlEmbudoComercial_(leads, hoy) : '<h2 style="' + S_.h2 + '">Por comercial</h2>' +
    (porCom.length ? tabla_(['Comercial', 'Gestiones', 'Sin contacto', 'Leads nuevos', 'Cotizaciones', 'Ventas', 'Perdidos', 'Activos hoy', 'Vencidos hoy'], porCom, [1, 2, 3, 4, 5, 6, 7, 8]) : '<p style="' + S_.sub + '">Sin actividad en el periodo</p>')) +
    '<h2 style="' + S_.h2 + '">Resultados de las gestiones</h2><p style="font-size:12px">' + (Object.keys(porRes).sort((a, b) => porRes[b] - porRes[a]).map(k => esc_(k) + ': <b>' + porRes[k] + '</b>').join(' · ') || 'Ninguna gestión registrada') + '</p>' +
    '<h2 style="' + S_.h2 + '">Detalle de gestiones (' + gest.length + ')</h2>' +
    (gest.length ? tabla_(['Hora', 'Comercial', '# Lead', 'Prospecto', 'Vehículo', 'Medio', 'Resultado', 'Detalle', 'Próximo'], gest.map(x => [hora(x.g.fecha), esc_(nom(x.l.comercial)), '<b>' + esc_(x.l.id) + '</b>' + enlaceApp_(x.l.id), esc_(x.l.prospecto),
      esc_([x.l.marca, x.l.referencia].filter(String).join(' ')), esc_(x.g.medio || ''), esc_(x.g.resultado || ''), esc_(String(x.g.nota || '').slice(0, 90)), x.g.proximaFecha ? fmt_(x.g.proximaFecha) : '—'])) : '<p style="' + S_.sub + '">Ninguna</p>') +
    (cambios.length ? '<h2 style="' + S_.h2 + '">Cambios de estado (' + cambios.length + ')</h2>' + tabla_(['Hora', 'Comercial', '# Lead', 'Prospecto', 'Cambio', 'Nota'], cambios.map(x => [hora(x.h.fecha), esc_(nom(x.l.comercial)), '<b>' + esc_(x.l.id) + '</b>', esc_(x.l.prospecto),
      esc_((ESTADO_TXT_[x.h.de] || x.h.de) + ' → ' + (ESTADO_TXT_[x.h.a] || x.h.a)), esc_(String(x.h.nota || '').slice(0, 80))])) : '') +
    (ventas.length ? '<h2 style="' + S_.h2 + '">Ventas (' + ventas.length + ')</h2>' + tabla_(['Comercial', '# Lead', 'Cliente', 'Vehículo', 'Cotizado', 'Venta real', 'vs cotización', 'Utilidad', '% margen', 'Membresía', 'Meses adm.', 'Docs'],
      ventas.map(l => { const v = l.venta || {}, c = v.calculo || calcVenta_(v), f = docsFaltantes_(v); return [esc_(nom(l.comercial)), '<b>' + esc_(l.id) + '</b>', esc_(l.prospecto), esc_([l.marca, l.referencia].filter(String).join(' ')),
        v.valorCotizado ? cop_(v.valorCotizado) : '—', '<b>' + cop_(v.valorVenta) + '</b>', c.diferencia === null ? '—' : c.diferencia < 0 ? '<span style="color:#b91c1c">' + cop_(c.diferencia) + ' (' + (c.pctDiferencia * 100).toFixed(1) + '%)</span>' : c.diferencia === 0 ? 'Igual' : '+' + cop_(c.diferencia),
        cop_(c.utilidadVehiculo), c.margenVenta === null ? '—' : (c.margenVenta * 100).toFixed(1) + '%', cop_(v.membresia), v.mesesAdmin || 0, f.length ? '<span style="color:#b91c1c">Faltan ' + f.length + '</span>' : '✅']; }), [4, 5, 6, 7, 8, 9, 10]) : '') +
    (cotP.length ? '<h2 style="' + S_.h2 + '">Cotizaciones (' + cotP.length + ')</h2>' + tabla_(['N°', 'Comercial', 'Cliente', 'Vehículo', 'Pago', 'Total'], cotP.map(c => ['<b>' + esc_(c.id) + '</b>', esc_(nom(c.comercial)), esc_((c.cliente || {}).nombre || ''),
      esc_([c.vehiculo && c.vehiculo.marca, c.vehiculo && c.vehiculo.referencia].filter(String).join(' ')), esc_(c.formaPago || ''), cop_(c.total)]), [5]) : '') +
    '<h2 style="' + S_.h2 + '">Seguimientos vencidos al día de hoy (' + vencidos.length + ')</h2>' +
    (vencidos.length ? tabla_(['Fecha', '# Lead', 'Prospecto', 'Teléfono', 'Vehículo', 'Estado', 'Última gestión'], vencidos.slice(0, 80).map(l => filaAgenda_(l, hoy))) : '<p style="' + S_.sub + '">Ninguno</p>') +
    (opc.comercial ? htmlPendientesComercial_(activos, hoy) : '') +
    '<p style="font-size:10px;color:#9ca3af;text-align:center;margin-top:24px">Informe automático día vencido — Seguimiento comercial · Confidencial</p></div>';
}
/** Resumen por comercial: cuántos leads tiene en cada estado (activos) y cerrados en los últimos 30 días. */
function htmlEmbudoComercial_(leads, hoy) {
  const hace30 = Utilities.formatDate(new Date(Date.now() - 30 * 864e5), CONFIG.ZONA, 'yyyy-MM-dd');
  const filas = ESTADOS_.map(e => {
    const k = e[0], cerrado = FINALES_.indexOf(k) >= 0;
    const n = leads.filter(l => l.estado === k && (!cerrado || String(l.fechaCierre || l.fechaVenta || '').slice(0, 10) >= hace30)).length;
    return [esc_(e[1]) + (cerrado ? ' <span style="color:#9ca3af">(últimos 30 días)</span>' : ''), n];
  }).filter(f => f[1] > 0);
  const act = leads.filter(esActivo_).length;
  return '<h2 style="' + S_.h2 + '">Estado de su embudo (' + act + ' activos)</h2>' + (filas.length ? tabla_(['Estado', 'Leads'], filas, [1]) : '<p style="' + S_.sub + '">Sin leads asignados</p>');
}
/** Resumen por comercial: seguimientos de hoy y leads activos sin fecha. */
function htmlPendientesComercial_(activos, hoy) {
  const deHoy = activos.filter(l => l.fechaSeguimiento === hoy).sort((a, b) => String(a.horaSeguimiento || '').localeCompare(String(b.horaSeguimiento || '')));
  const sinFecha = activos.filter(l => !l.fechaSeguimiento);
  return '<h2 style="' + S_.h2 + '">Seguimientos para hoy (' + deHoy.length + ')</h2>' +
    (deHoy.length ? tabla_(['Fecha', '# Lead', 'Prospecto', 'Teléfono', 'Vehículo', 'Estado', 'Última gestión'], deHoy.map(l => filaAgenda_(l, hoy))) : '<p style="' + S_.sub + '">Ninguno</p>') +
    '<h2 style="' + S_.h2 + '">Leads activos sin fecha de seguimiento (' + sinFecha.length + ')</h2>' +
    (sinFecha.length ? tabla_(['# Lead', 'Prospecto', 'Teléfono', 'Vehículo', 'Estado'], sinFecha.slice(0, 80).map(l => ['<b>' + esc_(l.id) + '</b>' + enlaceApp_(l.id), esc_(l.prospecto), esc_(l.telefono),
      esc_([l.marca, l.referencia].filter(String).join(' ')), esc_(ESTADO_TXT_[l.estado] || l.estado)])) : '<p style="' + S_.sub + '">Ninguno</p>');
}
/** Gerencia: un correo por comercial (y supervisor con leads propios) con su resumen del día anterior. Devuelve cuántos se enviaron. */
function enviarResumenesPorComercial_(leads, cots, usuarios, per) {
  const para = (CONFIG.CORREOS_RESUMEN_COMERCIAL && CONFIG.CORREOS_RESUMEN_COMERCIAL.length ? CONFIG.CORREOS_RESUMEN_COMERCIAL : CONFIG.GERENCIA || []).map(normCorreo_).filter(Boolean);
  if (!para.length) return 0;
  const txtPer = per.desde === per.hasta ? fmt_(per.desde) : fmt_(per.desde) + ' al ' + fmt_(per.hasta);
  let n = 0;
  usuarios.filter(u => u.activo && (u.rol === 'comercial' || u.rol === 'supervisor')).forEach(u => {
    const mis = leads.filter(l => l.comercial === u.correo);
    if (!mis.length) return;
    try {
      const ids = {}; mis.forEach(l => ids[l.id] = true);
      const misCots = cots.filter(c => ids[c.leadId]);
      const html = htmlInformeDia_(mis, misCots, usuarios, per, 'Resumen diario — ' + (u.nombre || u.correo), { comercial: true });
      const g = mis.reduce((s, l) => s + (l.seguimientos || []).filter(x => { const d = fechaLoc_(x.fecha); return d >= per.desde && d <= per.hasta && x.medio !== 'Cotización'; }).length, 0);
      const venc = mis.filter(l => esActivo_(l) && l.fechaSeguimiento && l.fechaSeguimiento < hoyISO_()).length;
      MailApp.sendEmail(para.join(','), '[RESUMEN COMERCIAL] ' + (u.nombre || u.correo) + ' · ' + txtPer + ' · ' + g + ' gestión(es) · ' + venc + ' vencido(s)',
        'Resumen diario del comercial ' + (u.nombre || u.correo) + ' (' + txtPer + ').', {
          htmlBody: html, name: CONFIG.NOMBRE_REMITENTE, replyTo: u.correo,
          attachments: [pdf_(html, 'Resumen_' + String(u.nombre || u.correo).replace(/[^\wáéíóúñÁÉÍÓÚÑ]+/g, '_') + '_' + per.hasta)] });
      n++;
    } catch (e) { console.warn('Resumen comercial ' + u.correo, e); }
  });
  return n;
}
function csvGestiones_(leads, usuarios, per) {
  const nom = c => (usuarios.filter(x => x.correo === c)[0] || {}).nombre || c;
  const filas = [['Fecha', 'Hora', 'Comercial', '# Lead', 'Prospecto', 'Teléfono', 'Marca', 'Referencia', 'Estado actual', 'Medio', 'Resultado', 'Detalle', 'Próximo seguimiento']];
  leads.forEach(l => (l.seguimientos || []).forEach(g => { const d = fechaLoc_(g.fecha); if (d >= per.desde && d <= per.hasta) filas.push([d, Utilities.formatDate(new Date(g.fecha), CONFIG.ZONA, 'HH:mm'), nom(l.comercial), l.id, l.prospecto, l.telefono, l.marca || '', l.referencia || '', ESTADO_TXT_[l.estado] || l.estado, g.medio || '', g.resultado || '', g.nota || '', g.proximaFecha || '']); }));
  const csv = filas.map(f => f.map(c => '"' + String(c === null || c === undefined ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  return Utilities.newBlob('﻿' + csv, 'text/csv', 'gestiones_' + per.desde + (per.hasta !== per.desde ? '_a_' + per.hasta : '') + '.csv');
}
function enviarInformeDia_(para, cc, leads, cots, usuarios, per, titulo) {
  const html = htmlInformeDia_(leads, cots, usuarios, per, titulo);
  const n = leads.reduce((s, l) => s + (l.seguimientos || []).filter(g => { const d = fechaLoc_(g.fecha); return d >= per.desde && d <= per.hasta && g.medio !== 'Cotización'; }).length, 0);
  const txtPer = per.desde === per.hasta ? fmt_(per.desde) : fmt_(per.desde) + ' al ' + fmt_(per.hasta);
  MailApp.sendEmail(para, '[INFORME COMERCIAL] Gestiones del ' + txtPer + ' · ' + n + ' gestión(es)', 'Informe de gestiones comerciales del ' + txtPer + '.', {
    htmlBody: html, name: CONFIG.NOMBRE_REMITENTE, cc: (cc || []).join(','),
    attachments: [pdf_(html, 'Informe_comercial_' + per.hasta), csvGestiones_(leads, usuarios, per)] });
  return n;
}
function pdf_(html, nombre) {
  return Utilities.newBlob('<html><head><meta charset="UTF-8"></head><body style="margin:24px">' + html + '</body></html>', 'text/html', nombre + '.html').getAs('application/pdf').setName(nombre + '.pdf');
}
function enviarAgenda_(u, leads) {
  const mios = leads.filter(l => l.comercial === u.correo);
  const hoy = hoyISO_();
  const n = mios.filter(l => esActivo_(l) && l.fechaSeguimiento && l.fechaSeguimiento <= hoy).length;
  MailApp.sendEmail(u.correo, '[AGENDA VENTAS] ' + n + ' seguimiento(s) pendientes · ' + fmt_(hoy), 'Tu agenda comercial de hoy.', { htmlBody: htmlAgenda_(u, mios), name: CONFIG.NOMBRE_REMITENTE });
  return n;
}
/** Botón de la app: gerencia/admin y supervisores reciben el informe día vencido (su alcance); el comercial, su agenda. */
function enviarInformeAhora_(u) {
  const usuarios = leerUsuarios_(), alc = alcance_(u, usuarios);
  const leads = leerLeads_().filter(l => puedeVer_(u, l, alc)).map(limpio_);
  if (u.rol === 'comercial') return { ok: true, tipo: 'agenda', para: u.correo, pendientes: enviarAgenda_(u, leads) };
  const ids = {}; leads.forEach(l => ids[l.id] = true);
  const per = periodoInforme_();
  const n = enviarInformeDia_(u.correo, [], leads, leerCotizaciones_().map(limpio_).filter(c => ids[c.leadId]), usuarios, per, u.rol === 'supervisor' ? 'Informe de gestiones — equipo de ' + u.nombre : null);
  return { ok: true, tipo: 'informe', para: u.correo, gestiones: n, desde: per.desde, hasta: per.hasta };
}
/**
 * Lo ejecuta el disparador diario (HORA_AGENDA). Informe "día vencido" a CONFIG.CORREO_INFORME
 * (lunes a sábado; el lunes trae sábado y domingo), a cada supervisor con su equipo, y la agenda del día a cada comercial.
 */
function informeDiarioAutomatico() {
  if (PropertiesService.getScriptProperties().getProperty('AGENDAS_SEPARADAS') !== '1') { try { console.log(separarAgendasPorUsuario()); } catch (e) { console.warn('separarAgendasPorUsuario', e); } }
  if (Number(Utilities.formatDate(new Date(), CONFIG.ZONA, 'u')) === 7) return;   // domingo no (el lunes llega sábado + domingo)
  const leads = leerLeads_().map(limpio_), usuarios = leerUsuarios_(), activos = usuarios.filter(x => x.activo), hoy = hoyISO_();
  const cots = leerCotizaciones_().map(limpio_), per = periodoInforme_();
  // se envía siempre (aunque no haya habido gestiones), sin intervención de ningún usuario
  if (CONFIG.CORREO_INFORME) {
    try { const n = enviarInformeDia_(CONFIG.CORREO_INFORME, CONFIG.CC_INFORME, leads, cots, usuarios, per);
      PropertiesService.getScriptProperties().setProperty('ULTIMO_INFORME', JSON.stringify({ fecha: new Date().toISOString(), para: CONFIG.CORREO_INFORME, desde: per.desde, hasta: per.hasta, gestiones: n })); }
    catch (e) { console.error('Informe CEO', e); PropertiesService.getScriptProperties().setProperty('ULTIMO_INFORME_ERROR', new Date().toISOString() + ' ' + (e.message || e)); }
  }
  if (CONFIG.RESUMEN_POR_COMERCIAL) {
    try { const n = enviarResumenesPorComercial_(leads, cots, usuarios, per); PropertiesService.getScriptProperties().setProperty('ULTIMO_RESUMEN_COMERCIAL', JSON.stringify({ fecha: new Date().toISOString(), correos: n })); }
    catch (e) { console.error('Resúmenes por comercial', e); }
  }
  if (CONFIG.INFORME_A_SUPERVISORES) activos.filter(u => u.rol === 'supervisor').forEach(u => {
    try { const alc = alcance_(u, usuarios); const mis = leads.filter(l => alc[l.comercial]); if (!mis.length) return; const ids = {}; mis.forEach(l => ids[l.id] = true);
      enviarInformeDia_(u.correo, [], mis, cots.filter(c => ids[c.leadId]), usuarios, per, 'Informe de gestiones — equipo de ' + u.nombre); }
    catch (e) { console.warn('Informe supervisor ' + u.correo, e); }
  });
  if (CONFIG.ENVIAR_AGENDA_COMERCIALES) activos.forEach(u => {
    try { if (leads.some(l => l.comercial === u.correo && esActivo_(l) && (!l.fechaSeguimiento || l.fechaSeguimiento <= hoy))) enviarAgenda_(u, leads); }
    catch (e) { console.warn('Agenda ' + u.correo, e); }
  });
}

// ===================== DISPARADORES Y CONFIGURACIÓN =====================
function asegurarDisparador_() {
  try {
    const props = PropertiesService.getScriptProperties();
    const clave = 'DISPARADOR_V2_' + CONFIG.HORA_AGENDA;
    if (props.getProperty(clave) && ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'informeDiarioAutomatico')) return true;
    instalarDisparadores();
    props.setProperty(clave, new Date().toISOString());
    return true;
  } catch (e) { console.warn('No se pudo instalar el disparador', e); return false; }
}
// =====================================================================
// META (Facebook / Instagram): ingreso automático de los leads de los formularios
// El token del usuario del sistema y la configuración viven en las propiedades del script (nunca en el código ni en la hoja).
// Cada formulario se asocia a una línea (nuevos, usados, taller) o se ignora; cada 10 minutos se traen los leads nuevos,
// se reparten por turno entre quienes atienden la línea y se guarda el ID del lead, la campaña, el conjunto y el anuncio.
// =====================================================================
const META_API_ = 'https://graph.facebook.com/v25.0/';
function metaConfig_() {
  let c = {}; try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('META_CONFIG') || '{}'); } catch (e) {}
  c.formularios = c.formularios || {}; c.desde = c.desde || {};
  return c;
}
function metaGuardarConfig_(c) { PropertiesService.getScriptProperties().setProperty('META_CONFIG', JSON.stringify(c)); }
function metaToken_() { return PropertiesService.getScriptProperties().getProperty('META_TOKEN') || ''; }
function metaGet_(ruta, params) {
  const tok = metaToken_(); if (!tok) throw new Error('Falta el token de Meta');
  const q = Object.keys(params || {}).map(k => k + '=' + encodeURIComponent(typeof params[k] === 'string' ? params[k] : JSON.stringify(params[k]))).join('&');
  const url = /^https:/.test(ruta) ? ruta : META_API_ + ruta + (q ? '?' + q : '');
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok } });
  let d = {}; try { d = JSON.parse(r.getContentText() || '{}'); } catch (e) {}
  if (r.getResponseCode() >= 400 || d.error) {
    const m = d.error ? (d.error.message || '') + (d.error.code ? ' (código ' + d.error.code + ')' : '') : 'HTTP ' + r.getResponseCode();
    throw new Error('Meta: ' + m);
  }
  return d;
}
function metaResumen_() {
  const c = metaConfig_(), props = PropertiesService.getScriptProperties();
  let ult = null; try { ult = JSON.parse(props.getProperty('META_ULTIMA') || 'null'); } catch (e) {}
  return { conectado: !!metaToken_() && !!c.paginaId, pagina: c.paginaNombre || '', formularios: Object.keys(c.formularios).filter(k => c.formularios[k].linea && c.formularios[k].linea !== 'ignorar').length,
    ultimaSincronizacion: ult, ultimoError: props.getProperty('META_ERROR') || null };
}
function metaEstado_(u) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador');
  const c = metaConfig_();
  return { ok: true, tokenGuardado: !!metaToken_(), paginaId: c.paginaId || '', paginaNombre: c.paginaNombre || '', formularios: c.formularios,
    resumen: metaResumen_(), programado: ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sincronizarMeta') };
}
/** Guarda token (solo si viene), ID de página y la línea de cada formulario. El token nunca se devuelve. */
function metaGuardar_(u, cfg) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador');
  cfg = cfg || {};
  const props = PropertiesService.getScriptProperties(), c = metaConfig_();
  if (cfg.token !== undefined && String(cfg.token).trim()) {
    const tok = String(cfg.token).trim();
    if (!/^[A-Za-z0-9_\-|.]{40,}$/.test(tok)) throw new Error('El token no parece válido (cópialo completo)');
    props.setProperty('META_TOKEN', tok);
  }
  if (cfg.borrarToken) { props.deleteProperty('META_TOKEN'); }
  if (cfg.paginaId !== undefined) {
    const pid = String(cfg.paginaId).replace(/\D/g, '');
    if (cfg.paginaId && !pid) throw new Error('El ID de la página debe ser numérico');
    c.paginaId = pid;
  }
  if (cfg.formularios && typeof cfg.formularios === 'object') Object.keys(cfg.formularios).forEach(id => {
    const f = cfg.formularios[id] || {}, ln = LINEAS_[f.linea] ? f.linea : 'ignorar';
    const antes = c.formularios[id] || {};
    c.formularios[id] = { nombre: String(f.nombre || antes.nombre || '').slice(0, 120), linea: ln };
    // al activar un formulario se traen solo los leads desde ese momento (para no duplicar bases ya cargadas a mano)
    if (ln !== 'ignorar' && (!antes.linea || antes.linea === 'ignorar') && !c.desde[id]) c.desde[id] = Math.floor(Date.now() / 1000);
  });
  if (metaToken_() && c.paginaId) {
    const pg = metaGet_(c.paginaId, { fields: 'id,name' });
    c.paginaNombre = pg.name || '';
  }
  metaGuardarConfig_(c);
  if (metaToken_() && c.paginaId) instalarDisparadorMeta_();
  props.deleteProperty('META_ERROR');
  return metaEstado_(u);
}
/** Lista los formularios de la página (para asignarles línea). */
function metaFormularios_(u) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador');
  const c = metaConfig_(); if (!c.paginaId) throw new Error('Falta el ID de la página');
  let d = metaGet_(c.paginaId + '/leadgen_forms', { fields: 'id,name,status,leads_count,created_time', limit: '100' }), lista = d.data || [];
  while (d.paging && d.paging.next && lista.length < 500) { d = metaGet_(d.paging.next); lista = lista.concat(d.data || []); }
  return { ok: true, formularios: lista.map(f => ({ id: f.id, nombre: f.name, estado: f.status, leads: f.leads_count, creado: f.created_time,
    linea: (c.formularios[f.id] || {}).linea || '' })) };
}
function instalarDisparadorMeta_() {
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sincronizarMeta')) return;
  ScriptApp.newTrigger('sincronizarMeta').timeBased().everyMinutes(10).create();
}
/** Gerencia/admin: traer ya (opcional: los últimos N días, máx. 30; los teléfonos repetidos no se duplican). */
function metaTraerAhora_(u, dias) {
  if (!gestionaUsuarios_(u)) throw new Error('Solo gerencia o un administrador');
  return sincronizarMeta(Math.min(30, Math.max(0, Number(dias) || 0)));
}
/** Disparador cada 10 minutos (también se puede ejecutar a mano desde el editor). */
function sincronizarMeta(dias) {
  const props = PropertiesService.getScriptProperties(), c = metaConfig_();
  if (!metaToken_() || !c.paginaId) return { ok: false, error: 'Meta no está configurado' };
  const activos = Object.keys(c.formularios).filter(id => LINEAS_[c.formularios[id].linea]);
  const res = { ok: true, fecha: new Date().toISOString(), creados: 0, omitidos: 0, descartados: 0, porFormulario: [], asignados: {} };
  try {
    const ahora = Math.floor(Date.now() / 1000);
    const vistosMeta = {}; leerLeads_().forEach(l => { if (l.meta && l.meta.id) vistosMeta[l.meta.id] = true; });
    const dueno = leerUsuarios_().filter(x => x.correo === normCorreo_(Session.getEffectiveUser().getEmail()))[0] || { correo: normCorreo_(Session.getEffectiveUser().getEmail()), nombre: 'Meta', rol: 'admin' };
    const sistema = Object.assign({}, dueno, { rol: 'admin', sistema: true });
    activos.forEach(id => {
      const f = c.formularios[id];
      const desde = dias ? ahora - dias * 86400 : (c.desde[id] || ahora);
      let d = metaGet_(id + '/leads', { fields: 'id,created_time,field_data,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id,platform,is_organic',
        filtering: [{ field: 'time_created', operator: 'GREATER_THAN', value: desde }], limit: '100' });
      let leads = d.data || [];
      while (d.paging && d.paging.next && leads.length < 2000) { d = metaGet_(d.paging.next); leads = leads.concat(d.data || []); }
      leads = leads.filter(x => !vistosMeta[x.id]).sort((a, b) => String(a.created_time).localeCompare(String(b.created_time)));
      let maxTs = c.desde[id] || desde;
      leads.forEach(x => { const ts = Math.floor(new Date(x.created_time).getTime() / 1000); if (ts > maxTs) maxTs = ts; });
      if (leads.length) {
        const r = importarLeads_(sistema, leads.map((x, i) => metaAFila_(x, f, i)), 'auto', f.linea);
        res.creados += r.creados.length; res.omitidos += r.omitidos.length; res.descartados += r.descartados || 0;
        (r.asignados || []).forEach(a => res.asignados[a.nombre] = (res.asignados[a.nombre] || 0) + a.leads);
        res.porFormulario.push({ formulario: f.nombre, linea: f.linea, creados: r.creados.length, omitidos: r.omitidos.length });
        avisarLeadsMeta_(r.nuevos || []);
      }
      if (!dias) c.desde[id] = maxTs;
    });
    metaGuardarConfig_(c);
    props.setProperty('META_ULTIMA', JSON.stringify({ fecha: res.fecha, creados: res.creados, omitidos: res.omitidos }));
    props.deleteProperty('META_ERROR');
  } catch (e) {
    props.setProperty('META_ERROR', new Date().toISOString() + ' · ' + (e && e.message || e));
    console.error('sincronizarMeta', e);
    return { ok: false, error: String(e && e.message || e) };
  }
  return res;
}
/** Convierte un lead de Meta en una fila para importarLeads_ (mismas reglas que la carga del Excel). */
function metaAFila_(x, form, i) {
  const campo = {}; (x.field_data || []).forEach(fd => campo[String(fd.name || '').toLowerCase()] = (fd.values || []).join(', '));
  const limpia = v => String(v || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const nombre = campo.full_name || [campo.first_name, campo.last_name].filter(Boolean).join(' ') || campo.nombre || campo['nombre completo'] || '';
  const tel = String(campo.phone_number || campo.telefono || campo['número de teléfono'] || '').replace(/\D/g, '').replace(/^57(?=\d{10}$)/, '');
  const calificacion = { formulario: form.nombre }, obs = ['Formulario: ' + form.nombre];
  const normales = ['full_name', 'first_name', 'last_name', 'phone_number', 'email', 'city', 'nombre', 'telefono'];
  Object.keys(campo).forEach(k => {
    if (normales.indexOf(k) >= 0) return;
    const v = limpia(campo[k]), vt = /^s[ií]$/i.test(v) ? 'Sí' : /^no$/i.test(v) ? 'No' : v;
    if (!v) return;
    const p = limpia(k).replace(/^¿/, '').replace(/\?$/, '');
    if (/reporte|centrales/i.test(k)) calificacion.reporteNegativo = vt;
    else if (/ingreso/i.test(k)) calificacion.ingresos = vt;
    else if (/cuota|inicial/i.test(k)) calificacion.cuotaInicial = vt;
    obs.push(p.charAt(0).toUpperCase() + p.slice(1) + '? ' + vt);
  });
  const plat = String(x.platform || '').toLowerCase();
  const origen = { fb: 'Facebook', facebook: 'Facebook', ig: 'Instagram', instagram: 'Instagram', an: 'Audience Network (Meta)', msg: 'Facebook', messenger: 'Facebook', wa: 'WhatsApp' }[plat] || 'Formulario';
  if (x.campaign_name) obs.push('Campaña: ' + x.campaign_name + (x.ad_name ? ' · Anuncio: ' + x.ad_name : ''));
  const ciudad = limpia(campo.city || campo.ciudad || '');
  return { fila: i + 1, prospecto: limpia(nombre).toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '), telefono: tel, correo: campo.email || '',
    ciudad: ciudad ? ciudad.charAt(0).toUpperCase() + ciudad.slice(1).toLowerCase() : '', origen: origen, calificacion: calificacion, observaciones: obs.join(' · '),
    meta: { id: x.id, fecha: x.created_time, formularioId: x.form_id || '', formulario: form.nombre, campanaId: x.campaign_id || '', campana: x.campaign_name || '',
      conjunto: x.adset_name || '', anuncioId: x.ad_id || '', anuncio: x.ad_name || '', plataforma: plat, organico: !!x.is_organic } };
}
/** Aviso por correo al comercial que recibe el lead de Meta (para que haga la primera gestión de inmediato). */
function avisarLeadsMeta_(leads) {
  const porCom = {}; leads.filter(l => l.estado === 'nuevo').forEach(l => (porCom[l.comercial] = porCom[l.comercial] || []).push(l));
  Object.keys(porCom).forEach(correo => {
    try {
      const ls = porCom[correo];
      const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937"><h2 style="color:#2C4887;margin:0 0 8px">Nuevo' + (ls.length > 1 ? 's' : '') + ' lead' + (ls.length > 1 ? 's' : '') + ' de Meta para ti</h2>' +
        '<p>Envía el <b>mensaje inicial</b> desde la app (botón 💬) y luego haz el contacto real.</p>' +
        ls.map(l => '<p style="margin:10px 0;padding:10px;border:1px solid #e5e7eb;border-radius:8px"><b>' + esc_(l.prospecto) + '</b> · ' + esc_(l.telefono) + ' · ' + esc_(LINEAS_[l.linea]) +
          '<br><span style="color:#6b7280">' + esc_((l.meta && l.meta.campana) || '') + (l.meta && l.meta.anuncio ? ' · ' + esc_(l.meta.anuncio) : '') + '</span>' + enlaceApp_(l.id) + '</p>').join('') + '</div>';
      MailApp.sendEmail(correo, (ls.length > 1 ? ls.length + ' nuevos leads' : 'Nuevo lead: ' + ls[0].prospecto) + ' de Meta', 'Tienes ' + ls.length + ' lead(s) nuevos de Meta en la app de Ventas.', { htmlBody: html, name: CONFIG.NOMBRE_REMITENTE });
    } catch (e) { console.warn('Aviso de lead de Meta a ' + correo, e); }
  });
}
function instalarDisparadores() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'informeDiarioAutomatico').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('informeDiarioAutomatico').timeBased().everyDays(1).atHour(CONFIG.HORA_AGENDA).inTimezone(CONFIG.ZONA).create();
  return 'Correo diario programado a las ' + CONFIG.HORA_AGENDA + ':00 (' + CONFIG.ZONA + ')';
}
/**
 * EJECUTAR UNA VEZ desde el editor con la cuenta dueña: pide todos los permisos,
 * crea la hoja, el calendario y la carpeta, registra al dueño como administrador
 * y programa el correo diario. El resultado queda en el "Registro de ejecución".
 */
function configurarTodo() {
  const info = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
  if (info.getAuthorizationStatus() === ScriptApp.AuthorizationStatus.REQUIRED) { console.warn('Faltan permisos: ' + info.getAuthorizationUrl()); ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); }
  const ss = libro_();
  hoja_('Leads', ENC_LEADS); hoja_('Cotizaciones', ENC_COT); hoja_('Ventas', ENC_VENTAS); hoja_('Bitacora', ENC_BITACORA);
  const us = leerUsuarios_();
  console.log('Hoja: ' + ss.getUrl());
  console.log('Usuarios: ' + us.map(u => u.correo + ' (' + u.rol + ')').join(', '));
  console.log('Calendario: ' + calendario_().getName());
  console.log(separarAgendasPorUsuario());
  console.log('Carpeta de cotizaciones: ' + carpetaCotizaciones_().getUrl());
  console.log(instalarDisparadores());
  tocarVersion_();
}
/** Prueba manual: envía la agenda y el resumen a la cuenta dueña. */
function probarCorreos() {
  const yo = usuarioPorCorreo_(Session.getEffectiveUser().getEmail());
  console.log(JSON.stringify(enviarInformeAhora_(yo)));
}
/** Prueba manual: envía ya mismo a gerencia el resumen de cada comercial. */
function probarResumenesComercial() {
  console.log(enviarResumenesPorComercial_(leerLeads_().map(limpio_), leerCotizaciones_().map(limpio_), leerUsuarios_(), periodoInforme_()) + ' resumen(es) enviados a ' + ((CONFIG.CORREOS_RESUMEN_COMERCIAL || []).length ? CONFIG.CORREOS_RESUMEN_COMERCIAL : CONFIG.GERENCIA).join(', '));
}
/** Prueba manual: envía ya mismo el informe día vencido a CONFIG.CORREO_INFORME. */
function probarInformeCEO() {
  const per = periodoInforme_();
  console.log(enviarInformeDia_(CONFIG.CORREO_INFORME, CONFIG.CC_INFORME, leerLeads_().map(limpio_), leerCotizaciones_().map(limpio_), leerUsuarios_(), per) + ' gestiones · ' + per.desde + ' a ' + per.hasta);
}

// ===================== UTILIDADES =====================
function hoyISO_() { return Utilities.formatDate(new Date(), CONFIG.ZONA, 'yyyy-MM-dd'); }
function fmt_(iso) { if (!iso) return '—'; const p = String(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso); }
function fechaLarga_() { const m = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']; const p = hoyISO_().split('-'); return Number(p[2]) + ' de ' + m[Number(p[1]) - 1] + ' de ' + p[0]; }
function cop_(n) { n = Math.round(Number(n) || 0); return '$ ' + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.').replace(/^/, n < 0 ? '-' : ''); }
function esc_(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
