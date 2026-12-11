// =====================================================================
// LEADS — tabla / tablero por estado, ficha del prospecto, cambios de
// estado hasta la finalización, gestiones con próximo seguimiento y agenda.
// (Equivalente a "Placas", "Gestiones" y "Agenda" del módulo de Cartera.)
// =====================================================================

let leadsModo = 'tablero';               // 'tablero' (Kanban, por defecto) | 'tabla'
let leadsOrden = { campo: 'fechaSeguimiento', dir: 1 };
let leadsFiltrados = [];

// ===== FILTROS =====
// El backend ya entrega solo lo que el perfil puede ver (comercial: suyos · supervisor: su equipo · gerencia/admin: todo)
function leadsVisibles() { return S.leads; }
// Línea que se ve: 'ventas' (nuevos y usados, por defecto), 'nuevos', 'usados', 'taller' o 'todas' (solo tabla)
function lineaVista() { return ($('lLinea') || {}).value || 'ventas'; }
function grupoVista() { return lineaVista() === 'taller' ? 'taller' : 'ventas'; }
function pasaLinea(l, lv) {
  lv = lv || lineaVista();
  if (lv === 'todas') return leadsModo === 'tabla' || grupoLinea(l.linea) === 'ventas';
  if (lv === 'ventas') return grupoLinea(l.linea) === 'ventas';
  return l.linea === lv;
}
function filtrarLeads(ignorarEstado) {
  const q = normTxt($('lBuscar').value), est = $('lEstado').value, com = $('lComercial').value, marca = $('lMarca').value,
    origen = $('lOrigen').value, seg = $('lSeg').value, desde = $('lDesde').value, hasta = $('lHasta').value;
  return leadsVisibles().filter(l => {
    if (!pasaLinea(l)) return false;
    if (!ignorarEstado) {
      if (est === 'activos' && !esActivo(l)) return false;
      if (est === 'finales' && esActivo(l)) return false;
      if (est && EST[est] && l.estado !== est) return false;
    }
    if (com && l.comercial !== com) return false;
    if (marca && l.marca !== marca) return false;
    if (origen && l.origen !== origen) return false;
    if (desde && String(l.fechaLead) < desde) return false;
    if (hasta && String(l.fechaLead) > hasta) return false;
    if (seg) {
      const d = l.fechaSeguimiento ? diasR(l.fechaSeguimiento) : null;
      if (!esActivo(l)) return false;
      if (seg === 'vencido' && !(d !== null && d < 0)) return false;
      if (seg === 'hoy' && d !== 0) return false;
      if (seg === 'semana' && !(d !== null && d >= 0 && d <= 7)) return false;
      if (seg === 'sin' && l.fechaSeguimiento) return false;
      if (seg === 'singestion' && !(Date.now() - new Date(ultimaActividad(l)).getTime() > 3 * 86400000)) return false;
    }
    if (q && !normTxt(`${l.id} ${l.prospecto} ${l.telefono} ${l.correo} ${l.documento} ${l.marca} ${l.referencia} ${l.version} ${l.placa || ''} ${l.servicio || ''} ${l.ciudad} ${nombreUsuario(l.comercial)}`).includes(q)) return false;
    return true;
  });
}
function ordenarLeads(campo) { leadsOrden = leadsOrden.campo === campo ? { campo, dir: -leadsOrden.dir } : { campo, dir: ['fechaLead', 'id'].includes(campo) ? -1 : 1 }; renderTablaLeads(); }
function valorOrden(l, c) {
  if (c === 'fechaSeguimiento') return esActivo(l) ? (l.fechaSeguimiento ? l.fechaSeguimiento + (l.horaSeguimiento || '') : '9999') : 'zzzz';
  if (c === 'estado') return EST[l.estado].i;
  if (c === 'id') return Number(String(l.id).replace(/\D/g, '')) || 0;
  if (c === 'comercial') return nombreUsuario(l.comercial);
  return String(l[c] || '').toLowerCase();
}
function limpiarFiltrosLeads() { ['lBuscar', 'lComercial', 'lMarca', 'lOrigen', 'lSeg', 'lDesde', 'lHasta'].forEach(id => $(id).value = ''); $('lEstado').value = 'activos'; renderLeads(); }
function filtrarPorEstado(k) { const s = $('lEstado'); s.value = s.value === k ? 'activos' : k; renderLeads(); }
function filtrarSeg(k) { const s = $('lSeg'); s.value = s.value === k ? '' : k; renderLeads(); }
function cambiarModoLeads(m) { leadsModo = m; renderLeads(); }

// ===== VISTA LEADS =====
function renderLeads() {
  const mios = leadsVisibles(), act = mios.filter(esActivo);
  const venc = act.filter(l => l.fechaSeguimiento && diasR(l.fechaSeguimiento) < 0).length;
  const hoy = act.filter(l => l.fechaSeguimiento && diasR(l.fechaSeguimiento) === 0).length;
  const sin = act.filter(l => !l.fechaSeguimiento).length;
  const mes = hoyISO().slice(0, 7);
  $('k-activos').textContent = act.length;
  $('k-activos-sub').textContent = `${mios.filter(l => String(l.fechaLead).slice(0, 7) === mes).length} nuevos este mes`;
  $('k-hoy').textContent = hoy; $('k-venc').textContent = venc; $('k-sin').textContent = sin;
  $('k-ventas').textContent = mios.filter(l => GANADOS.includes(l.estado) && String(l.fechaVenta || '').slice(0, 7) === mes).length;
  // chips del embudo (cuentan con los demás filtros aplicados)
  const base = filtrarLeads(true), est = $('lEstado').value;
  $('embudo-chips').innerHTML = estadosDe(lineaVista() === 'todas' ? 'ventas' : grupoVista()).map(e => { const n = base.filter(l => l.estado === e.k).length;
    return `<button class="chip-est ${est === e.k ? 'activo' : ''} ${n ? '' : 'vacio'}" onclick="filtrarPorEstado('${e.k}')"><span class="st ${e.c}">${esc(e.t)}</span><b>${n}</b></button>`; }).join('');
  document.querySelectorAll('.kpi-click').forEach(k => k.classList.toggle('activo', k.dataset.seg === $('lSeg').value));
  $('btn-modo-tabla').classList.toggle('activo', leadsModo === 'tabla'); $('btn-modo-tablero').classList.toggle('activo', leadsModo === 'tablero');
  $('leads-tabla').classList.toggle('hidden', leadsModo !== 'tabla'); $('leads-tablero').classList.toggle('hidden', leadsModo !== 'tablero');
  $('sec-embudo').classList.toggle('hidden', leadsModo === 'tablero');
  $('lEstado').classList.toggle('hidden', leadsModo === 'tablero');   // en Kanban los estados son las columnas
  $('th-comercial').classList.toggle('hidden', !esAdmin());
  if (leadsModo === 'tabla') renderTablaLeads(); else renderTablero();
}
function renderTablaLeads() {
  leadsFiltrados = filtrarLeads();
  const { campo, dir } = leadsOrden;
  leadsFiltrados.sort((a, b) => { const x = valorOrden(a, campo), y = valorOrden(b, campo); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; });
  $('l-count').textContent = `${leadsFiltrados.length} lead(s)`;
  document.querySelectorAll('#tablaLeads th[data-ord]').forEach(th => { th.classList.toggle('ord-activo', th.dataset.ord === campo); th.dataset.dir = dir > 0 ? '▲' : '▼'; });
  const tb = $('tbodyLeads');
  if (!leadsVisibles().length) { tb.innerHTML = `<tr><td colspan="13" class="empty-msg">Aún no tienes leads.<br><br><button class="btn btn-primary-dark" onclick="abrirFormLead()">+ Crear el primer lead</button></td></tr>`; return; }
  if (!leadsFiltrados.length) { tb.innerHTML = '<tr><td colspan="13" class="empty-msg">Sin resultados con esos filtros</td></tr>'; return; }
  tb.innerHTML = leadsFiltrados.map(l => {
    const u = ultimaGestion(l), nc = cotizacionesDe(l.id).length;
    const d = l.fechaSeguimiento ? diasR(l.fechaSeguimiento) : null;
    return `<tr class="${!esActivo(l) ? (CERRADOS_SIN_VENTA.includes(l.estado) ? 'fila-perdido' : 'fila-ganado') : d !== null && d < 0 ? 'fila-vencido' : ''}">
      <td class="td-id"><a href="#lead=${esc(l.id)}" onclick="event.preventDefault();abrirFicha('${esc(l.id)}')">${esc(l.id)}</a></td>
      <td class="td-nombre" onclick="abrirFicha('${esc(l.id)}')" title="${esc(l.prospecto)}">${esc(l.prospecto)}<div class="td-sub">${esc([l.ciudad, l.origen].filter(Boolean).join(' · '))}</div></td>
      <td class="td-contacto"><a href="${linkWa(l.telefono)}" target="_blank" rel="noopener" title="WhatsApp">${esc(l.telefono)}</a>${l.correo ? `<div class="td-sub">${esc(l.correo)}</div>` : ''}</td>
      <td>${fmtD(l.fechaLead)}<div class="td-sub">${l.fechaContacto ? 'Contacto ' + fmtD(l.fechaContacto) : 'Sin contactar'}</div></td>
      <td>${badgeSeguimiento(l)}</td>
      <td><b>${esc(l.marca || '—')}</b></td>
      <td class="td-ref" title="${esc([l.referencia, l.version].filter(Boolean).join(' '))}">${esc(l.referencia || '—')}${l.version ? `<div class="td-sub">${esc(l.version)}</div>` : ''}</td>
      <td><select class="sel-st ${EST[l.estado].c}" onchange="cambiarEstadoRapido('${esc(l.id)}',this)">${estadosDe(l.linea).map(e => `<option value="${e.k}" ${e.k === l.estado ? 'selected' : ''} ${!puedeRetroceder() && esRetroceso(l.estado, e.k, l.linea) ? 'disabled' : ''}>${esc(e.t)}</option>`).join('')}</select></td>
      <td class="${esAdmin() ? '' : 'hidden'} td-sub2">${esc(nombreUsuario(l.comercial))}</td>
      <td style="text-align:center">${nc ? `<button class="link-btn" onclick="abrirFicha('${esc(l.id)}','cotizaciones')">${nc}</button>` : '<span class="cell-n">0</span>'}</td>
      <td class="td-gestion" onclick="abrirFicha('${esc(l.id)}','gestion')">${u ? `<span class="res-tag ${CLASE_RES(u.resultado)}">${esc(u.resultado)}</span><div class="td-sub">${fmtFH(u.fecha)} · ${esc(u.medio || '')}</div>` : '<span class="cell-n">Sin gestión</span>'}</td>
      <td class="td-acc">
        <button class="btn-notif btn-gestion" onclick="abrirFicha('${esc(l.id)}','gestion')" title="Registrar llamada, WhatsApp, visita…">📞 Gestión</button>
        <button class="btn-notif" onclick="abrirFormCotizacion('${esc(l.id)}')" title="Nueva cotización">📄 Cotizar</button>
      </td></tr>`;
  }).join('');
}

// ===== TABLERO (kanban): arrastrar una tarjeta cambia el estado =====
function renderTablero() {
  // 2 filas de 5: Nuevo → Entregado y, en la última casilla, Perdido y Descartado uno sobre otro. Cerrados: últimos 30 días.
  const hace30 = sumarDias(hoyISO(), -30);
  const base = filtrarLeads(true);
  const lista = base.filter(l => esActivo(l) || String(l.fechaCierre || l.fechaVenta || l.actualizado || '').slice(0, 10) >= hace30);
  const g = grupoVista(), cols = estadosDe(g), cierres = g === 'taller' ? ['no_asistio', 'perdido', 'descartado'] : CERRADOS_SIN_VENTA;
  $('l-count').textContent = `${lista.filter(esActivo).length} activo(s)`;
  $('leads-tablero').innerHTML = `<div class="kb-leyenda"><span><i class="kb-dot kb-venc"></i>Seguimiento vencido</span><span><i class="kb-dot kb-hoy"></i>Para hoy</span><span><i class="kb-dot kb-sin"></i>Sin fecha</span><span class="td-sub">Clic en el nombre para gestionar · arrastra la tarjeta para cambiar de estado</span><span class="kb-perdidos"><button class="link-btn" onclick="verPerdidos()">Ver todos los perdidos</button> · <button class="link-btn" onclick="verDescartados()">Ver todos los descartados</button></span></div><div class="kb-cols">`
    + cols.filter(e => !cierres.includes(e.k)).map(colKanban).join('')
    + `<div class="kb-stack">${cierres.map(k => colKanban(EST[k])).join('')}</div></div>`;
  function colKanban(e) {
    const items = lista.filter(l => l.estado === e.k).sort((a, b) => valorOrden(a, 'fechaSeguimiento').localeCompare(valorOrden(b, 'fechaSeguimiento')));
    return `<div class="kb-col" data-estado="${e.k}" ondragover="event.preventDefault();this.classList.add('kb-over')" ondragleave="this.classList.remove('kb-over')" ondrop="soltarEnColumna(event,'${e.k}')">
      <div class="kb-tit"><span class="st ${e.c}">${esc(e.t)}</span><b>${items.length}</b></div>${FINALES.includes(e.k) ? '<div class="td-sub kb-nota">Últimos 30 días</div>' : ''}
      <div class="kb-items">${items.map(l => { const d = esActivo(l) && l.fechaSeguimiento ? diasR(l.fechaSeguimiento) : null;
        const cls = !esActivo(l) ? '' : !l.fechaSeguimiento ? 'kb-sin' : d < 0 ? 'kb-venc' : d === 0 ? 'kb-hoy' : '';
        const tip = `${l.id} · ${[l.marca, l.referencia].filter(Boolean).join(' ')}${veEquipo() ? ' · ' + nombreUsuario(l.comercial) : ''}${l.fechaSeguimiento && esActivo(l) ? ' · seguimiento ' + fmtD(l.fechaSeguimiento) : ''}`;
        return `<button class="kb-card ${cls}" draggable="true" title="${esc(tip)}" ondragstart="event.dataTransfer.setData('text/plain','${esc(l.id)}')" onclick="abrirFicha('${esc(l.id)}')"><span class="kb-nom">${esc(l.prospecto)}</span>${l.estado === 'nuevo' && !l.primeraGestion && !(l.seguimientos || []).length ? `<span class="kb-msg" role="button" title="Enviar el mensaje inicial desde tu WhatsApp" onclick="event.stopPropagation();enviarMensajeInicial('${esc(l.id)}')">💬</span>` : ''}${grupoLinea(l.linea) === 'taller' ? '' : `<span class="kb-clip${cotCargadaDe(l.id) ? ' kb-clip-ok' : ''}" role="button" title="${cotCargadaDe(l.id) ? 'Cotización cargada ' + esc(cotCargadaDe(l.id).id) + ' · clic para reemplazar' : 'Subir cotización (PDF / imagen)'}" onclick="event.stopPropagation();elegirArchivoCotizacion('${esc(l.id)}')">📎</span>`}</button>`; }).join('') || '<div class="kb-vacio">—</div>'}</div></div>`;
  }
}
function verDescartados() { leadsModo = 'tabla'; $('lEstado').value = 'descartado'; renderLeads(); }
function verPerdidos() { leadsModo = 'tabla'; $('lEstado').value = 'perdido'; renderLeads(); }
function soltarEnColumna(ev, estado) {
  ev.preventDefault(); document.querySelectorAll('.kb-over').forEach(x => x.classList.remove('kb-over'));
  const id = ev.dataTransfer.getData('text/plain'); const l = S.leads.find(x => x.id === id);
  if (l && l.estado !== estado) pedirCambioEstado(id, estado);
}

// ===== CAMBIO DE ESTADO =====
function cambiarEstadoRapido(id, sel) {
  const l = S.leads.find(x => x.id === id); if (!l) return;
  const nuevo = sel.value; sel.value = l.estado;    // se aplica cuando el backend confirma
  pedirCambioEstado(id, nuevo);
}
// Pide nota (y motivo si es "Perdido") antes de cambiar el estado
function pedirCambioEstado(id, nuevo) {
  const l = S.leads.find(x => x.id === id); if (!l || l.estado === nuevo) return;
  if (!estadosDe(l.linea).some(e => e.k === nuevo)) { mostrarToast(`“${EST[nuevo].t}” no aplica a la línea ${LINEAS[l.linea]}`, 'error'); return; }
  const atras = esRetroceso(l.estado, nuevo, l.linea);
  if (atras && !puedeRetroceder()) { mostrarToast(`No puedes devolver el lead a “${EST[nuevo].t}”: solo el supervisor o gerencia pueden hacerlo, con una justificación.`, 'error'); return; }
  // la venta pide el cierre: valor real, valor neto, membresía, meses de administración y documentos
  if ((!atras || !l.venta) && (nuevo === 'facturado' || (nuevo === 'entregado' && (!l.venta || docsFaltantes(l.venta).length)))) { abrirCierreVenta(id, nuevo); return; }
  const e = EST[nuevo], fin = FINALES.includes(nuevo);
  const pideVeh = exigeVehiculo(nuevo, l.origen, l.linea) && !(l.marca && l.referencia);
  abrirModal(`Cambiar estado — ${esc(l.id)} · ${esc(l.prospecto)}`, `
    <div class="cambio-est">${badgeEstado(l.estado)} <span>${atras ? '↩' : '→'}</span> ${badgeEstado(nuevo)}</div>
    ${l.estado === 'nuevo' && nuevo !== 'nuevo' && !CERRADOS_SIN_VENTA.includes(nuevo) && !l.fechaContacto ? `<p class="nota-cal">📅 Se registra hoy (${fmtD(hoyISO())}) como fecha de contacto.</p>` : ''}
    ${pideVeh ? `<div class="form-sect" style="margin-top:12px">${l.linea === 'taller' ? 'Vehículo del cliente' : 'Vehículo de interés'} *</div><div class="form-grid">
      <div class="form-group"><label>Marca *</label><input id="ce_marca" list="dl-marcas" value="${esc(l.marca || '')}" oninput="actualizarDlReferencias('ce_marca','dl-refs')" placeholder="Ej: Mazda"/></div>
      <div class="form-group"><label>Referencia *</label><input id="ce_ref" list="dl-refs" value="${esc(l.referencia || '')}" placeholder="Ej: CX-30"/></div>
      <div class="form-group"><label>Versión / año</label><input id="ce_version" value="${esc(l.version || '')}"/></div></div>` : ''}
    ${atras ? `<div class="aviso-retroceso">↩ <b>${l.estado === 'perdido' ? 'Reabrir un lead perdido' : l.estado === 'descartado' ? 'Reactivar un lead descartado' : 'Volver a un estado anterior'}</b>: queda registrado en el historial con tu nombre y la justificación.</div>
      <div class="form-group" style="margin-top:12px"><label>Justificación *</label><textarea id="ce_just" rows="2" placeholder="Ej: el banco negó el crédito y el cliente volvió a negociar otra referencia"></textarea></div>` : ''}
    ${nuevo === 'perdido' ? `<div class="form-group" style="margin-top:14px"><label>Motivo de pérdida *</label><select id="ce_motivo"><option value="">— Selecciona —</option>${MOTIVOS_PERDIDA.map(m => `<option ${l.motivoPerdida === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>` : ''}
    ${nuevo === 'descartado' ? `<div class="form-group" style="margin-top:14px"><label>Motivo del descarte *</label><select id="ce_motivo_desc"><option value="">— Selecciona —</option>${MOTIVOS_DESCARTE.map(m => `<option ${l.motivoDescarte === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>` : ''}
    <div class="form-group" style="margin-top:14px"><label>Nota (opcional)</label><textarea id="ce_nota" rows="2" placeholder="${nuevo === 'descartado' ? 'Ej: tiene reporte con un banco; vuelve a consultar en 6 meses' : nuevo === 'perdido' ? 'Ej: compró un Kia Sportage en otro concesionario' : nuevo === 'facturado' ? 'Ej: factura FV-1234, entrega programada' : 'Detalle del avance'}"></textarea></div>
    ${!fin ? `<div class="form-grid" style="margin-top:12px"><div class="form-group"><label>Próximo seguimiento</label><input type="date" id="ce_fecha" value="${esc(l.fechaSeguimiento && diasR(l.fechaSeguimiento) >= 0 ? l.fechaSeguimiento : sumarDias(hoyISO(), 2))}"/></div>
      <div class="form-group"><label>Hora</label><input type="time" id="ce_hora" value="${esc(l.horaSeguimiento || '09:00')}"/></div></div>`
      : `<p class="nota-cal">${nuevo === 'descartado' ? '⛔ El lead se cierra como <b>descartado</b> (no califica)' : nuevo === 'perdido' ? '✖ El lead se cierra como <b>perdido</b>' : nuevo === 'no_asistio' ? '🚫 El cliente <b>no asistió</b> al taller (se puede reagendar)' : nuevo === 'facturado_taller' ? '✅ El servicio de taller queda <b>facturado</b>' : '✅ El lead finaliza como <b>venta entregada</b>'}: se cancela el seguimiento pendiente en el calendario.</p>`}`,
    `<button class="btn btn-primary-dark" onclick="confirmarCambioEstado('${esc(id)}','${nuevo}',this)">Cambiar a “${esc(e.t)}”</button>`, 'modal-md');
}
async function confirmarCambioEstado(id, nuevo, btn) {
  const orig = S.leads.find(x => x.id === id); if (!orig) return;
  const l = JSON.parse(JSON.stringify(orig));
  const nota = ($('ce_nota') || {}).value || '';
  if (nuevo === 'perdido') { const m = $('ce_motivo').value; if (!m) { mostrarToast('Selecciona el motivo de pérdida', 'error'); return; } l.motivoPerdida = m; }
  else delete l.motivoPerdida;
  if (nuevo === 'descartado') { const m = $('ce_motivo_desc').value; if (!m) { mostrarToast('Selecciona el motivo del descarte', 'error'); return; } l.motivoDescarte = m; }
  else delete l.motivoDescarte;
  const atras = esRetroceso(orig.estado, nuevo, orig.linea), just = (($('ce_just') || {}).value || '').trim();
  if (atras && just.length < 10) { mostrarToast('Escribe la justificación (mínimo 10 caracteres)', 'error'); return; }
  if (atras) l.justificacionRetroceso = just;
  if ($('ce_marca')) {
    l.marca = $('ce_marca').value.trim(); l.referencia = $('ce_ref').value.trim(); l.version = $('ce_version').value.trim() || l.version || '';
    if (!l.marca || !l.referencia) { mostrarToast('Indica la marca y la referencia del vehículo de interés', 'error'); ($('ce_marca').value ? $('ce_ref') : $('ce_marca')).focus(); return; }
  }
  if ($('ce_fecha')) { l.fechaSeguimiento = $('ce_fecha').value || ''; l.horaSeguimiento = $('ce_hora').value || ''; }
  l.historial = (l.historial || []).concat([{ id: uid('H'), fecha: ahoraISO(), de: l.estado, a: nuevo, nota: (atras ? '↩ Retroceso autorizado: ' + just + (nota.trim() ? ' · ' : '') : '') + nota.trim() + (nuevo === 'perdido' ? (nota.trim() ? ' · ' : '') + 'Motivo: ' + l.motivoPerdida : nuevo === 'descartado' ? (nota.trim() ? ' · ' : '') + 'Descartado: ' + l.motivoDescarte : ''), usuario: S.usuario.correo }]);
  l.estado = nuevo;
  await conEspera(btn, async () => {
    try { await guardarLeadRemoto(l); cerrarModal(); mostrarToast(`${l.id}: ${EST[nuevo].t}`, 'success'); if (nuevo === 'facturado') sugerirSiguiente(l.id); }
    catch (e) { mostrarToast(e.message, 'error'); }
  });
}
function sugerirSiguiente(id) { setTimeout(() => mostrarToast('🎉 ¡Venta facturada! Cuando entregues el vehículo, pasa el lead a “Entregado” para finalizarlo.', 'success'), 400); }

// ===== FORMULARIO NUEVO / EDITAR LEAD =====
function abrirFormLead(id) {
  const l = id ? JSON.parse(JSON.stringify(S.leads.find(x => x.id === id))) : {
    estado: 'nuevo', origen: '', formaPago: 'Por definir', fechaSeguimiento: sumarDias(hoyISO(), 1), horaSeguimiento: '09:00', comercial: S.usuario.correo,
    linea: lineaVista() === 'taller' || lineaVista() === 'usados' ? lineaVista() : 'nuevos' };
  const coms = asignables().concat(S.usuarios.filter(u => u.correo === l.comercial && !asignables().includes(u)));
  abrirModal(id ? `Editar lead ${esc(l.id)}` : 'Nuevo lead', `
    <input type="hidden" id="lf_id" value="${esc(l.id || '')}"/>
    <div class="form-sect">Prospecto</div>
    <div class="form-grid form-grid-3">
      <div class="form-group"><label># Lead *</label><input id="lf_numero" value="${esc(l.id || '')}" ${id ? 'disabled title="El número del lead no se cambia después de creado"' : ''} placeholder="Número en la app de origen" maxlength="30" autocomplete="off"/></div>
      <div class="form-group span-2"><label>Nombre del prospecto *</label><input id="lf_prospecto" value="${esc(l.prospecto || '')}" placeholder="Nombre y apellido"/></div>
      <div class="form-group"><label>Teléfono / celular *</label><input id="lf_tel" type="tel" value="${esc(l.telefono || '')}" placeholder="300 123 4567"/></div>
      <div class="form-group"><label>Correo</label><input id="lf_correo" type="email" value="${esc(l.correo || '')}"/></div>
      <div class="form-group"><label>Cédula / NIT</label><input id="lf_doc" value="${esc(l.documento || '')}"/></div>
      <div class="form-group"><label>Ciudad</label>${htmlCiudad('lf_ciudad', l.ciudad)}</div>
      <div class="form-group"><label>Fechas</label><div class="fechas-auto">Lead: <b>${fmtD(l.fechaLead || hoyISO())}</b><br>Contacto: <b>${l.fechaContacto ? fmtD(l.fechaContacto) : 'al pasar a Contactado'}</b></div></div>
      <div class="form-group"><label>Línea *</label><select id="lf_linea" onchange="cambioLineaForm()" ${id && !esActivo(l) ? 'disabled' : ''}>${Object.entries(LINEAS).map(([k, t]) => `<option value="${k}" ${lineaDe(l) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="form-group"><label>Origen del lead</label><select id="lf_origen" onchange="marcarVehiculoObligatorio()"><option value="">— Selecciona —</option>${(l.origen && !ORIGENES.includes(l.origen) ? [l.origen] : []).concat(ORIGENES).map(o => `<option ${l.origen === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
    </div>
    <div class="form-sect"><span id="lf_veh_tit">Vehículo de interés</span> <span class="td-sub" id="lf_veh_nota"></span></div>
    <div class="form-grid form-grid-3 ln-taller-only">
      <div class="form-group"><label>Placa</label><input id="lf_placa" value="${esc(l.placa || '')}" placeholder="ABC123" maxlength="8" style="text-transform:uppercase"/></div>
      <div class="form-group span-2"><label>Servicio solicitado</label><input id="lf_servicio" list="dl-servicios" value="${esc(l.servicio || '')}" placeholder="Ej: mantenimiento de 10.000 km"/>
        <datalist id="dl-servicios">${SERVICIOS_TALLER.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
    </div>
    <div class="form-grid form-grid-3">
      <div class="form-group"><label>Marca del vehículo <span class="req-veh">*</span></label><input id="lf_marca" list="dl-marcas" value="${esc(l.marca || '')}" oninput="actualizarDlReferencias('lf_marca','dl-refs')" placeholder="Ej: Mazda"/></div>
      <div class="form-group"><label>Referencia del vehículo <span class="req-veh">*</span></label><input id="lf_ref" list="dl-refs" value="${esc(l.referencia || '')}" placeholder="Ej: CX-30"/></div>
      <div class="form-group"><label>Versión / año modelo</label><input id="lf_version" value="${esc(l.version || '')}" placeholder="Ej: Grand Touring 2026"/></div>
      <div class="form-group"><label>Valor estimado (COP)</label><input id="lf_valor" type="number" min="0" step="100000" value="${esc(l.valorEstimado || '')}"/></div>
      <div class="form-group"><label>Forma de pago</label><select id="lf_pago">${FORMAS_PAGO.map(f => `<option ${l.formaPago === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Vehículo de retoma</label><input id="lf_retoma" value="${esc(l.retoma || '')}" placeholder="Ej: Chevrolet Spark 2018"/></div>
    </div>
    <div class="form-sect">Seguimiento</div>
    <div class="form-grid form-grid-3">
      <div class="form-group"><label>Estado</label><select id="lf_estado" onchange="marcarVehiculoObligatorio()" ${id ? 'disabled title="Cámbialo desde la ficha o la tabla para que quede en el historial"' : ''}>${estadosDe(lineaDe(l)).filter(e => !FINALES.includes(e.k) || l.estado === e.k).map(e => `<option value="${e.k}" ${e.k === l.estado ? 'selected' : ''}>${esc(e.t)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Fecha de seguimiento ${esActivo(l) ? '*' : ''}</label><input id="lf_fseg" type="date" value="${esc(l.fechaSeguimiento || '')}"/></div>
      <div class="form-group"><label>Hora (opcional)</label><input id="lf_hseg" type="time" value="${esc(l.horaSeguimiento || '')}"/></div>
      ${esAdmin() ? `<div class="form-group"><label>Comercial asignado</label><select id="lf_comercial">${coms.map(u => `<option value="${esc(u.correo)}" ${u.correo === l.comercial ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select></div>` : ''}
    </div>
    <div class="form-group" style="margin-top:12px"><label>Observaciones</label><textarea id="lf_obs" rows="2" placeholder="Necesidad, color preferido, presupuesto, quién decide la compra…">${esc(l.observaciones || '')}</textarea></div>
    <p class="nota-cal">📅 La fecha de seguimiento se agenda en ${veEquipo() ? 'el calendario del comercial asignado' : 'tu calendario'} (invitación a ${esc(esAdmin() ? 'su' : 'tu')} correo) con recordatorio.${MODO_DEMO ? ' <b>En modo demo</b> usa el botón 📅 de la agenda para agregarlo.' : ''}</p>`,
    `<button class="btn btn-primary-dark" onclick="guardarFormLead(this)">💾 ${id ? 'Guardar cambios' : 'Crear lead'}</button>`);
  actualizarDlReferencias('lf_marca', 'dl-refs'); cambioLineaForm(true);
  if (!id) setTimeout(() => { const ae = document.activeElement; if (!ae || !ae.closest('#modal') || ae.tagName === 'BUTTON') $('lf_numero').focus(); }, 60);
}
const SERVICIOS_TALLER = ['Mantenimiento preventivo', 'Mantenimiento por kilometraje', 'Sincronización', 'Frenos', 'Suspensión', 'Cambio de aceite', 'Alineación y balanceo',
  'Latonería y pintura', 'Diagnóstico / escáner', 'Aire acondicionado', 'Eléctrico', 'Revisión técnico-mecánica', 'Garantía', 'Otro'];
// Al cambiar la línea en el formulario: campos del taller, títulos y estados disponibles
function cambioLineaForm(inicial) {
  const ln = ($('lf_linea') || {}).value || 'nuevos', taller = ln === 'taller';
  document.querySelectorAll('.ln-taller-only').forEach(x => x.classList.toggle('hidden', !taller));
  if ($('lf_veh_tit')) $('lf_veh_tit').textContent = taller ? 'Vehículo del cliente' : 'Vehículo de interés';
  const sel = $('lf_estado');
  if (sel && !sel.disabled && !inicial) { const v = sel.value; sel.innerHTML = estadosDe(ln).filter(e => !FINALES.includes(e.k)).map(e => `<option value="${e.k}" ${e.k === v ? 'selected' : ''}>${esc(e.t)}</option>`).join(''); }
  marcarVehiculoObligatorio();
}
function marcarVehiculoObligatorio() {
  const ln = ($('lf_linea') || {}).value || 'nuevos';
  const req = exigeVehiculo(($('lf_estado') || {}).value || 'nuevo', ($('lf_origen') || {}).value, ln);
  document.querySelectorAll('.req-veh').forEach(x => x.classList.toggle('hidden', !req));
  if ($('lf_veh_nota')) $('lf_veh_nota').textContent = req ? '' : ln === 'taller' ? '(obligatorio al agendar en el taller)' : '(opcional mientras está en Nuevo; obligatorio al pasar a Contactado o si es visita en vitrina)';
}
function actualizarDlReferencias(inputId, dlId) { const m = ($(inputId) || {}).value || ''; $(dlId).innerHTML = referenciasDe(m).map(r => `<option value="${esc(r)}">`).join(''); }
async function guardarFormLead(btn) {
  const id = $('lf_id').value; const previo = id ? S.leads.find(x => x.id === id) : null;
  const l = previo ? JSON.parse(JSON.stringify(previo)) : { historial: [], seguimientos: [] };
  const v = k => ($(k) || {}).value !== undefined ? $(k).value.trim() : '';
  Object.assign(l, { prospecto: v('lf_prospecto'), telefono: v('lf_tel'), correo: v('lf_correo').toLowerCase(), documento: v('lf_doc'), ciudad: v('lf_ciudad'),
    origen: v('lf_origen'), marca: v('lf_marca'), referencia: v('lf_ref'), version: v('lf_version'), linea: v('lf_linea') || lineaDe(l),
    placa: v('lf_placa').toUpperCase().replace(/[^A-Z0-9]/g, ''), servicio: v('lf_servicio'),
    valorEstimado: Number(v('lf_valor')) || 0, formaPago: v('lf_pago'), retoma: v('lf_retoma'), fechaSeguimiento: v('lf_fseg'), horaSeguimiento: v('lf_hseg'), observaciones: v('lf_obs') });
  if (!previo) {
    l.estado = v('lf_estado') || 'nuevo';
    // número del lead tal como viene de la app de origen (KOMMO, campaña, formulario…)
    const num = v('lf_numero').replace(/\s+/g, '');
    if (!num) { mostrarToast('Escribe el # del lead (el número que trae de la app de origen)', 'error'); $('lf_numero').focus(); return; }
    if (!/^[A-Za-z0-9#._-]{1,30}$/.test(num)) { mostrarToast('El # del lead solo admite letras, números y . _ - #', 'error'); return; }
    const ya = S.leads.find(x => String(x.id).toLowerCase() === num.toLowerCase());
    if (ya) { mostrarToast(`Ya existe el lead #${ya.id} (${ya.prospecto}, ${nombreUsuario(ya.comercial)})`, 'error'); return; }
    l.id = num; l.nuevo = true;
  }
  if ($('lf_comercial')) l.comercial = $('lf_comercial').value; else if (!previo) l.comercial = S.usuario.correo;
  if (!estadosDe(l.linea).some(e => e.k === l.estado)) { mostrarToast(`El estado “${EST[l.estado].t}” no aplica a la línea ${LINEAS[l.linea]}`, 'error'); return; }
  const falta = [['prospecto', 'el nombre del prospecto'], ['telefono', 'el teléfono']].concat(exigeVehiculo(l.estado, l.origen, l.linea) ? [['marca', 'la marca del vehículo'], ['referencia', 'la referencia del vehículo']] : []).find(([k]) => !l[k]);
  if (falta) { mostrarToast(`Falta ${falta[1]}`, 'error'); return; }
  if (String(l.telefono).replace(/\D/g, '').length < 7) { mostrarToast('Revisa el teléfono', 'error'); return; }
  if (l.correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.correo)) { mostrarToast('Revisa el correo del prospecto', 'error'); return; }
  if (esActivo(l) && !l.fechaSeguimiento) { mostrarToast('Indica la fecha de seguimiento', 'error'); return; }
  if (!previo) { // posible duplicado por teléfono
    const dup = S.leads.find(x => esActivo(x) && telWa(x.telefono) === telWa(l.telefono));
    if (dup && !confirm(`Ya existe el lead activo ${dup.id} (${dup.prospecto}, ${nombreUsuario(dup.comercial)}) con ese teléfono. ¿Crear otro de todas formas?`)) return;
  }
  await conEspera(btn, async () => {
    try {
      const g = await guardarLeadRemoto(l);
      cerrarModal(); mostrarToast(previo ? `Lead ${g.id} actualizado` : `Lead ${g.id} creado y agendado`, 'success');
      if (!previo) abrirFicha(g.id);
    } catch (e) { mostrarToast(e.message, 'error'); }
  });
}

// ===== FICHA DEL LEAD =====
function abrirFicha(id, foco) {
  const l = S.leads.find(x => x.id === id); if (!l) { mostrarToast('No se encontró el lead ' + id, 'error'); return; }
  history.replaceState(null, '', '#lead=' + id);
  const act = esActivo(l), cots = cotizacionesDe(id), taller = grupoLinea(l.linea) === 'taller';
  const orden = EMBUDO[grupoLinea(l.linea)], idxE = orden.indexOf(l.estado);
  const pasos = estadosDe(l.linea).filter(e => !CERRADOS_SIN_VENTA.includes(e.k) && e.k !== 'no_asistio').map(e => Object.assign({}, e, { i: orden.indexOf(e.k) }));
  const timeline = [].concat((l.historial || []).map(h => ({ f: h.fecha, tipo: 'estado', h })), (l.seguimientos || []).map(s => ({ f: s.fecha, tipo: 'gestion', s })))
    .sort((a, b) => String(b.f).localeCompare(String(a.f)));
  const saludo = `Hola ${String(l.prospecto).split(' ')[0]}, te saluda ${S.usuario.nombre} de ${EMPRESA.nombre}. `;
  const sinGestion = !(l.seguimientos || []).length && !l.primeraGestion;
  abrirModal(`<span class="td-id">${esc(l.id)}</span> ${esc(l.prospecto)} ${badgeEstado(l.estado)} <span class="ln-tag ln-${l.linea}">${esc(LINEAS[l.linea])}</span>`, `
    <div class="ficha-top">
      <div class="ficha-datos">
        ${act && l.estado === 'nuevo' ? `<div class="primera-gest${sinGestion ? '' : ' pg-hecha'}"><span>${sinGestion ? '💬 <b>Primera gestión:</b> envía el mensaje de bienvenida con tu nombre desde tu WhatsApp. Luego haz el contacto real y agenda.' : '✓ Mensaje inicial enviado ' + fmtFH(l.primeraGestion || '') + '. Falta el contacto real y el agendamiento.'}</span>
          <button class="btn btn-sm ${sinGestion ? 'btn-wa' : 'btn-outline-dark'}" onclick="enviarMensajeInicial('${esc(l.id)}',this)">${sinGestion ? '💬 Enviar mensaje inicial' : '↻ Reenviar mensaje'}</button></div>` : ''}
        <div><a class="btn btn-sm btn-wa" href="${linkWa(l.telefono, saludo)}" target="_blank" rel="noopener">WhatsApp ${esc(l.telefono)}</a>
          <a class="btn btn-sm btn-outline-dark" href="tel:${esc(String(l.telefono).replace(/\s/g, ''))}">📞 Llamar</a>
          ${l.correo ? `<a class="btn btn-sm btn-outline-dark" href="mailto:${esc(l.correo)}">✉️ ${esc(l.correo)}</a>` : ''}</div>
        ${taller ? '' : htmlDocCotizacion(l)}
        <div class="ficha-grid">
          ${l.meta ? `<div><label>📣 Meta</label><b>${esc(l.meta.campana || l.meta.formulario || 'Formulario')}</b><small>${esc([l.meta.anuncio, l.meta.conjunto].filter(Boolean).join(' · '))}${l.meta.formulario ? '<br>Formulario: ' + esc(l.meta.formulario) : ''}</small></div>` : ''}
          ${taller ? `<div><label>Servicio</label><b>${esc(l.servicio || '—')}</b>${l.placa ? `<small>Placa ${esc(l.placa)}</small>` : ''}</div>` : ''}
          <div><label>${taller ? 'Vehículo del cliente' : 'Vehículo'}</label><b>${esc([l.marca, l.referencia].filter(Boolean).join(' ') || '—')}</b>${l.version ? `<small>${esc(l.version)}</small>` : ''}</div>
          <div><label>Fecha del lead</label><b>${fmtD(l.fechaLead)}</b><small>${esc(l.origen || 'Origen sin definir')} · ${l.fechaContacto ? 'Contactado ' + fmtD(l.fechaContacto) : 'sin contactar'}</small></div>
          <div><label>Próximo seguimiento</label><b>${badgeSeguimiento(l)}</b></div>
          <div><label>Comercial</label><b>${esc(nombreUsuario(l.comercial))}</b><small>${esc(l.comercial)}</small></div>
          ${taller ? '' : `<div><label>Forma de pago</label><b>${esc(l.formaPago || '—')}</b>${l.retoma ? `<small>Retoma: ${esc(l.retoma)}</small>` : ''}</div>`}
          <div><label>Valor estimado</label><b>${l.valorEstimado ? fmtCOP(l.valorEstimado) : '—'}</b>${l.documento ? `<small>CC/NIT ${esc(l.documento)}</small>` : ''}</div>
        </div>
        ${l.observaciones ? `<div class="ficha-obs">📝 ${esc(l.observaciones)}</div>` : ''}
        ${l.estado === 'perdido' ? `<div class="ficha-obs txt-r">✖ Perdido: ${esc(l.motivoPerdida || '')}</div>` : ''}
        ${l.estado === 'descartado' ? `<div class="ficha-obs txt-desc">⛔ Descartado: ${esc(l.motivoDescarte || '')}</div>` : ''}
      </div>
    </div>
    <div class="stepper">${pasos.map(e => `<button class="paso ${e.i < idxE && !CERRADOS_SIN_VENTA.includes(l.estado) ? 'hecho' : ''} ${e.k === l.estado ? 'actual' : ''} ${!puedeRetroceder() && esRetroceso(l.estado, e.k, l.linea) ? 'bloqueado' : ''}" onclick="pedirCambioEstado('${esc(l.id)}','${e.k}')" title="${!puedeRetroceder() && esRetroceso(l.estado, e.k) ? 'Solo supervisor o gerencia pueden volver a un estado anterior' : 'Cambiar a ' + esc(e.t)}"><span>${e.i + 1}</span>${esc(e.t)}</button>`).join('')}
      ${taller ? `<button class="paso paso-perdido ${l.estado === 'no_asistio' ? 'actual' : ''}" onclick="pedirCambioEstado('${esc(l.id)}','no_asistio')">🚫 No asistió</button>` : ''}<button class="paso paso-perdido ${l.estado === 'perdido' ? 'actual' : ''}" onclick="pedirCambioEstado('${esc(l.id)}','perdido')">✖ Perdido</button><button class="paso paso-descartado ${l.estado === 'descartado' ? 'actual' : ''}" onclick="pedirCambioEstado('${esc(l.id)}','descartado')">⛔ Descartado</button></div>

    ${act ? `<div class="form-sect" id="sec-gestion">Registrar gestión</div>
    <div class="gest-rapida">
      <span class="td-sub">Rápido:</span>
      <button class="btn btn-sm btn-outline-dark" onclick="gestionRapida('${esc(l.id)}','Llamada','No contestó',this)">📵 No contestó</button>
      <button class="btn btn-sm btn-outline-dark" onclick="gestionRapida('${esc(l.id)}','WhatsApp','Interesado',this)">💬 Respondió por WhatsApp</button>
    </div>
    <div class="form-grid form-grid-4" style="margin-top:10px">
      <div class="form-group"><label>Medio</label><select id="gs_medio">${MEDIOS.map(m => `<option>${esc(m)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Resultado *</label><select id="gs_res"><option value="">— Selecciona —</option>${RESULTADOS.map(r => `<option>${esc(r.t)}</option>`).join('')}</select></div>
      <div class="form-group"><label>Próximo seguimiento</label><input type="date" id="gs_fecha" value="${sumarDias(hoyISO(), 2)}"/></div>
      <div class="form-group"><label>Hora</label><input type="time" id="gs_hora" value="${esc(l.horaSeguimiento || '09:00')}"/></div>
    </div>
    <div class="form-grid" style="margin-top:10px;grid-template-columns:2fr 1fr">
      <div class="form-group"><label>Detalle</label><textarea id="gs_nota" rows="2" placeholder="Qué se habló, objeciones, compromisos…"></textarea></div>
      <div class="form-group"><label>Avanzar estado a</label><select id="gs_estado"><option value="">Mantener: ${esc(EST[l.estado].t)}</option>${estadosDe(l.linea).filter(e => !FINALES.includes(e.k) && !GANADOS.includes(e.k) && e.k !== l.estado && !esRetroceso(l.estado, e.k, l.linea)).map(e => `<option value="${e.k}">${esc(e.t)}</option>`).join('')}</select></div>
    </div>
    <div class="gest-envio"><button class="btn btn-primary-dark" onclick="guardarGestion('${esc(l.id)}',this)">💾 Guardar gestión y agendar</button>
      ${l.fechaSeguimiento ? `<a class="btn btn-sm btn-outline-dark" href="${urlGoogleCalendar(l)}" target="_blank" rel="noopener" title="Agregar el seguimiento actual a Google Calendar">📅 Google Calendar</a><button class="btn btn-sm btn-outline-dark" onclick="descargarICS('${esc(l.id)}')" title="Para Outlook / iPhone">📅 .ics</button>` : ''}</div>` : ''}

    ${taller ? '' : `${htmlVentaFicha(l)}
    <div class="form-sect" id="sec-cotizaciones">Cotizaciones (${cots.length})</div>
    <div class="gest-envio" style="margin:0 0 10px"><button class="btn btn-sm btn-primary-dark" onclick="abrirFormCotizacion('${esc(l.id)}')">📄 Nueva cotización</button>
      <button class="btn btn-sm btn-outline-dark" onclick="abrirCargaCotizacion('${esc(l.id)}')">${cotCargadaDe(l.id) ? '⟳ Reemplazar documento de cotización' : '⬆ Cargar cotización (PDF / imagen)'}</button></div>
    ${cots.length ? `<table class="tabla-mini"><thead><tr><th>N°</th><th>Fecha</th><th>Vehículo</th><th style="text-align:right">Total</th><th>Pago</th><th>Estado</th><th></th></tr></thead><tbody>
      ${cots.map(c => `<tr><td><b>${esc(c.id)}</b>${c.tipo === 'cargada' ? '<div class="td-sub">Cargada</div>' : ''}</td><td>${fmtD(c.fecha)}</td><td>${esc([c.vehiculo.marca, c.vehiculo.referencia, c.vehiculo.version].filter(Boolean).join(' '))}</td>
        <td style="text-align:right"><b>${fmtCOP(c.total)}</b></td><td>${esc(c.formaPago || '—')}</td><td>${badgeCot(c)}</td>
        <td class="td-acc">${botonesCot(c)}</td></tr>`).join('')}</tbody></table>` : '<div class="cell-n" style="padding:6px 0 4px">Aún no hay cotizaciones para este lead.</div>'}`}

    <div class="form-sect">Historial (${timeline.length})</div>
    <div class="timeline">${timeline.map(x => x.tipo === 'estado' ? `<div class="tl-item tl-estado"><div class="tl-f">${fmtFH(x.f)}</div><div>${x.h.de ? badgeEstado(x.h.de) + ' → ' : ''}${badgeEstado(x.h.a)} ${x.h.nota ? `<div class="tl-nota">${esc(x.h.nota)}</div>` : ''}<div class="td-sub">${esc(nombreUsuario(x.h.usuario))}</div></div></div>`
      : `<div class="tl-item"><div class="tl-f">${fmtFH(x.f)}<small>${esc(x.s.medio || '')}</small></div><div><span class="res-tag ${CLASE_RES(x.s.resultado)}">${esc(x.s.resultado)}</span>${x.s.nota ? `<div class="tl-nota">${esc(x.s.nota)}</div>` : ''}${x.s.proximaFecha ? `<div class="td-sub">Próximo seguimiento: ${fmtD(x.s.proximaFecha)} ${esc(x.s.proximaHora || '')}</div>` : ''}<div class="td-sub">${esc(nombreUsuario(x.s.usuario))}</div></div></div>`).join('') || '<div class="cell-n">Sin movimientos</div>'}</div>`,
    `<button class="btn btn-outline-dark" onclick="abrirFormLead('${esc(l.id)}')">✏️ Editar datos</button>`);
  if (foco) setTimeout(() => { const s = $(foco === 'cotizaciones' ? 'sec-cotizaciones' : foco === 'venta' ? 'sec-venta' : 'sec-gestion'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
}

// ===== GESTIONES =====
async function guardarGestion(id, btn) {
  const orig = S.leads.find(x => x.id === id); if (!orig) return;
  const res = $('gs_res').value, nota = $('gs_nota').value.trim(), fecha = $('gs_fecha').value, hora = $('gs_hora').value, nuevoEst = $('gs_estado').value;
  if (!res) { mostrarToast('Selecciona el resultado de la gestión', 'error'); return; }
  if (!fecha) { mostrarToast('Indica la fecha del próximo seguimiento', 'error'); return; }
  const l = JSON.parse(JSON.stringify(orig));
  l.seguimientos = (l.seguimientos || []).concat([{ id: uid('S'), fecha: ahoraISO(), medio: $('gs_medio').value, resultado: res, nota, proximaFecha: fecha, proximaHora: hora, usuario: S.usuario.correo }]);
  l.fechaSeguimiento = fecha; l.horaSeguimiento = hora;
  if (nuevoEst) { l.historial = (l.historial || []).concat([{ id: uid('H'), fecha: ahoraISO(), de: l.estado, a: nuevoEst, nota: res + (nota ? ' — ' + nota : ''), usuario: S.usuario.correo }]); l.estado = nuevoEst; }
  else if (l.estado === 'nuevo' && !/no contest|errado/i.test(res)) { l.historial = (l.historial || []).concat([{ id: uid('H'), fecha: ahoraISO(), de: 'nuevo', a: 'contactado', nota: 'Primer contacto: ' + res, usuario: S.usuario.correo }]); l.estado = 'contactado'; }
  await conEspera(btn, async () => {
    try { await guardarLeadRemoto(l); mostrarToast(`Gestión guardada · próximo seguimiento ${fmtD(fecha)}${hora ? ' ' + hora : ''}`, 'success'); abrirFicha(id); }
    catch (e) { mostrarToast(e.message, 'error'); }
  });
}
async function gestionRapida(id, medio, res, btn) {
  const orig = S.leads.find(x => x.id === id); if (!orig) return;
  const l = JSON.parse(JSON.stringify(orig));
  const prox = res === 'No contestó' ? sumarDias(hoyISO(), 1) : (l.fechaSeguimiento && diasR(l.fechaSeguimiento) > 0 ? l.fechaSeguimiento : sumarDias(hoyISO(), 2));
  l.seguimientos = (l.seguimientos || []).concat([{ id: uid('S'), fecha: ahoraISO(), medio, resultado: res, nota: '', proximaFecha: prox, proximaHora: l.horaSeguimiento || '', usuario: S.usuario.correo }]);
  l.fechaSeguimiento = prox;
  if (l.estado === 'nuevo' && res !== 'No contestó') { l.historial = (l.historial || []).concat([{ id: uid('H'), fecha: ahoraISO(), de: 'nuevo', a: 'contactado', nota: 'Primer contacto', usuario: S.usuario.correo }]); l.estado = 'contactado'; }
  await conEspera(btn, async () => {
    try { await guardarLeadRemoto(l); mostrarToast(`${res} · se reagendó para ${fmtD(prox)}`, 'success'); abrirFicha(id); }
    catch (e) { mostrarToast(e.message, 'error'); }
  });
}

// ===== PRIMERA GESTIÓN: mensaje predeterminado con el nombre del comercial =====
// Se envía desde el WhatsApp del propio comercial (el del celular o WhatsApp Web donde abre la app): la app deja el mensaje
// listo y el comercial solo pulsa Enviar. Queda registrado como gestión; el lead sigue en Nuevo hasta el contacto real.
function textoMensajeInicial(l) {
  const com = S.usuarios.find(u => u.correo === l.comercial) || S.usuario || {};
  const pl = (S.plantillas || {})[l.linea] || (S.plantillas || {}).nuevos || 'Hola {cliente}, soy {comercial} de {empresa}. Recibimos tu solicitud. ¿En qué horario te puedo llamar?';
  const nombre = String(l.prospecto || '').trim(), cliente = /^sin nombre$/i.test(nombre) ? '' : nombre.split(/\s+/)[0];
  return pl.replace(/\{cliente\}/g, cliente).replace(/\{comercial\}/g, com.nombre || '').replace(/\{empresa\}/g, EMPRESA.nombre || '')
    .replace(/\{vehiculo\}/g, [l.marca, l.referencia].filter(Boolean).join(' ') || 'el vehículo que te interesa').replace(/\{servicio\}/g, l.servicio || 'el servicio')
    .replace(/\{telefono_comercial\}/g, com.telefono || '').replace(/ +([,.!?])/g, '$1').replace(/ {2,}/g, ' ').trim();
}
async function enviarMensajeInicial(id, btn) {
  const orig = S.leads.find(x => x.id === id); if (!orig) return;
  if (!telWa(orig.telefono)) { mostrarToast('El lead no tiene un celular válido', 'error'); return; }
  window.open(linkWa(orig.telefono, textoMensajeInicial(orig)), '_blank', 'noopener');   // se abre en el mismo clic (evita el bloqueo de ventanas)
  const l = JSON.parse(JSON.stringify(orig)), ahora = new Date();
  // el contacto real queda agendado: hoy en una hora si es horario hábil (8–17 h); si no, mañana a las 9:00
  const h = ahora.getHours(), dentro = h >= 8 && h < 17 && ahora.getDay() !== 0;
  const prox = l.fechaSeguimiento && diasR(l.fechaSeguimiento) >= 0 ? l.fechaSeguimiento : dentro ? hoyISO() : sumarDias(hoyISO(), 1);
  const hora = l.fechaSeguimiento && diasR(l.fechaSeguimiento) >= 0 ? (l.horaSeguimiento || '') : dentro ? `${String(h + 1).padStart(2, '0')}:00` : '09:00';
  l.seguimientos = (l.seguimientos || []).concat([{ id: uid('S'), fecha: ahoraISO(), medio: 'WhatsApp', resultado: 'Mensaje inicial enviado',
    nota: `Primera gestión: mensaje predeterminado de ${LINEAS[l.linea]} enviado desde el WhatsApp del comercial. Pendiente el contacto real.`, proximaFecha: prox, proximaHora: hora, usuario: S.usuario.correo }]);
  if (!l.primeraGestion) l.primeraGestion = ahoraISO();
  l.fechaSeguimiento = prox; l.horaSeguimiento = hora;
  const hacer = async () => {
    try { await guardarLeadRemoto(l); mostrarToast(`💬 Mensaje inicial registrado · contacto real agendado ${fmtD(prox)} ${hora}`, 'success'); if ($('modal') && !$('modal').classList.contains('hidden') && $('modal').querySelector('.primera-gest')) abrirFicha(id); }
    catch (e) { mostrarToast(e.message, 'error'); }
  };
  if (btn) await conEspera(btn, hacer); else await hacer();
}
// Gerencia: editar los mensajes de primera gestión por línea
function abrirPlantillas() {
  const p = S.plantillas || {}, ej = { prospecto: 'Carlos Pérez', comercial: S.usuario.correo, marca: 'Kia', referencia: 'Picanto', servicio: 'mantenimiento de 10.000 km' };
  abrirModal('💬 Mensajes de primera gestión', `
    <p class="td-sub" style="margin-top:0">Cada comercial los envía con un clic desde <b>su propio WhatsApp</b> (botón 💬 en la tarjeta y en la ficha de los leads nuevos). Variables:
      <code>{cliente}</code> primer nombre del cliente · <code>{comercial}</code> nombre del comercial asignado · <code>{empresa}</code> · <code>{vehiculo}</code> · <code>{servicio}</code> (taller) · <code>{telefono_comercial}</code></p>
    ${Object.entries(LINEAS).map(([k, t]) => `<div class="form-group" style="margin-top:10px"><label>${t}</label><textarea id="pl_${k}" rows="3" maxlength="900" oninput="previaPlantilla('${k}')">${esc(p[k] || '')}</textarea>
      <div class="pl-previa" id="pl_prev_${k}"></div></div>`).join('')}`,
    `<button class="btn btn-primary-dark" onclick="guardarPlantillas(this)">💾 Guardar mensajes</button>`, 'modal-md');
  window._plEj = ej; Object.keys(LINEAS).forEach(previaPlantilla);
}
function previaPlantilla(k) {
  const tmp = S.plantillas; S.plantillas = Object.assign({}, tmp, { [k]: $('pl_' + k).value });
  $('pl_prev_' + k).textContent = 'Vista previa: ' + textoMensajeInicial(Object.assign({ linea: k, telefono: '' }, window._plEj));
  S.plantillas = tmp;
}
async function guardarPlantillas(btn) {
  const plantillas = {}; Object.keys(LINEAS).forEach(k => plantillas[k] = $('pl_' + k).value.trim());
  await conEspera(btn, async () => {
    try { const r = await api('guardarPlantillas', { plantillas }); S.plantillas = r.plantillas; S.version = null; cerrarModal(); mostrarToast('Mensajes guardados', 'success'); }
    catch (e) { mostrarToast(e.message, 'error'); }
  });
}

// ===== AGENDA =====
function renderAgenda() {
  const com = $('aComercial').value, dias = Number($('aDias').value) || 7;
  const lim = sumarDias(hoyISO(), dias);
  const base = leadsVisibles().filter(l => esActivo(l) && (!com || l.comercial === com));
  const items = base.filter(l => l.fechaSeguimiento && l.fechaSeguimiento <= lim).sort((a, b) => (a.fechaSeguimiento + (a.horaSeguimiento || '99')).localeCompare(b.fechaSeguimiento + (b.horaSeguimiento || '99')));
  const sinFecha = base.filter(l => !l.fechaSeguimiento);
  const grupos = {};
  items.forEach(l => { const k = l.fechaSeguimiento < hoyISO() ? '__venc' : l.fechaSeguimiento; (grupos[k] = grupos[k] || []).push(l); });
  const item = (l, venc) => { const u = ultimaGestion(l); return `<div class="agenda-item">
      <span class="agenda-hora">${venc ? fmtD(l.fechaSeguimiento) : esc(l.horaSeguimiento || 'Todo el día')}</span>
      <span class="td-id" onclick="abrirFicha('${esc(l.id)}')">${esc(l.id)}</span>
      <span class="agenda-nombre" onclick="abrirFicha('${esc(l.id)}')"><b>${esc(l.prospecto)}</b><small>${esc([l.marca, l.referencia].filter(Boolean).join(' '))}${esAdmin() ? ' · 👤 ' + esc(nombreUsuario(l.comercial)) : ''}</small></span>
      ${badgeEstado(l.estado)}
      <span class="agenda-ult">${u ? `<span class="res-tag ${CLASE_RES(u.resultado)}">${esc(u.resultado)}</span>` : '<span class="cell-n">Sin gestión</span>'}</span>
      <span class="agenda-acc"><a class="btn-notif btn-wa-sm" href="${linkWa(l.telefono)}" target="_blank" rel="noopener">WhatsApp</a>
        <button class="btn-notif btn-gestion" onclick="abrirFicha('${esc(l.id)}','gestion')">📞 Gestión</button>
        ${l.fechaSeguimiento ? `<a class="btn-notif" href="${urlGoogleCalendar(l)}" target="_blank" rel="noopener" title="Agregar a Google Calendar">📅</a>` : ''}</span></div>`; };
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  $('lista-agenda').innerHTML = (Object.keys(grupos).sort().map(k => `<div class="agenda-dia ${k === '__venc' ? 'agenda-venc' : k === hoyISO() ? 'agenda-hoy' : ''}">
      <div class="agenda-tit">${k === '__venc' ? '⚠️ Vencidos — pendientes de días anteriores' : k === hoyISO() ? 'Hoy · ' + fmtD(k) : cap(parseD(k).toLocaleDateString('es-CO', { weekday: 'long', day: '2-digit', month: 'long' }))}<span>${grupos[k].length}</span></div>
      ${grupos[k].map(l => item(l, k === '__venc')).join('')}</div>`).join('') +
    (sinFecha.length ? `<div class="agenda-dia agenda-sin"><div class="agenda-tit">Leads activos sin fecha de seguimiento<span>${sinFecha.length}</span></div>${sinFecha.map(l => item(l, false)).join('')}</div>` : '')) ||
    '<div class="empty-msg">No hay seguimientos pendientes en el periodo 🎉</div>';
  $('a-resumen').textContent = `${items.filter(l => l.fechaSeguimiento < hoyISO()).length} vencidos · ${items.filter(l => l.fechaSeguimiento === hoyISO()).length} hoy · ${items.filter(l => l.fechaSeguimiento > hoyISO()).length} próximos`;
}
async function enviarAgendaCorreo(btn) {
  await conEspera(btn, async () => {
    try { const r = await api('enviarInforme'); mostrarToast(r.tipo === 'informe' ? `Informe de gestiones (${fmtD(r.desde)}${r.hasta !== r.desde ? ' a ' + fmtD(r.hasta) : ''}: ${r.gestiones}) enviado a ${r.para}` : `Agenda enviada a ${r.para} (${r.pendientes} pendientes)`, 'success'); }
    catch (e) { mostrarToast(e.message, 'error'); }
  });
}

// ===== CARGA DE LA BASE DIARIA (Excel/CSV de Meta, KOMMO…) =====
// Crea los leads en "Nuevo" con fecha del lead = hoy. El vehículo es opcional hasta pasar a Contactado.
let _carga = null;
const ORIGEN_PLATAFORMA = { fb: 'Facebook', facebook: 'Facebook', messenger: 'Facebook', ig: 'Instagram', instagram: 'Instagram',
  an: 'Audience Network (Meta)', wa: 'WhatsApp', whatsapp: 'WhatsApp', tt: 'TikTok', tiktok: 'TikTok', web: 'Página web / Google', google: 'Página web / Google', kommo: 'KOMMO' };
function abrirCargaBase() {
  _carga = null;
  const coms = asignables();
  abrirModal('⬆ Cargar base de leads', `
    <p class="td-sub" style="margin-top:0">Sube el archivo diario (Excel o CSV). Cada fila se crea como lead en <b>Nuevo</b>, con fecha del lead de hoy. Se reconocen las columnas
      <code>full_name</code>, <code>phone_number</code>, <code>email</code>, <code>city</code>, <code>platform</code> (fb = Facebook, ig = Instagram, an = Audience Network)
      y las preguntas del formulario, que quedan en las observaciones. El vehículo de interés se pide al pasar a <b>Contactado</b>.</p>
    <div class="form-grid">
      <div class="form-group"><label>Archivo *</label><input type="file" id="cb_archivo" accept=".xlsx,.xls,.csv" onchange="leerBaseLeads(this)"/></div>
      <div class="form-group"><label>Línea *</label><select id="cb_linea">${Object.entries(LINEAS).map(([k, t]) => `<option value="${k}" ${k === (['usados', 'taller'].includes(lineaVista()) ? lineaVista() : 'nuevos') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${veEquipo() ? `<div class="form-group"><label>Asignar a</label><select id="cb_comercial">${coms.map(u => `<option value="${esc(u.correo)}" ${u.correo === S.usuario.correo ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select></div>` : ''}
    </div>
    <div id="cb_prev"></div>`,
    `<button class="btn btn-primary-dark" id="cb_btn" disabled onclick="confirmarCargaBase(this)">Crear leads</button>`, 'modal-lg');
}
const limpiarCelda = v => String(v == null ? '' : v).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const siNo = v => { const t = normTxt(limpiarCelda(v)); return t === 'si' ? 'Sí' : t === 'no' ? 'No' : limpiarCelda(v); };
const nombrePropio = n => limpiarCelda(n).toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Del|La|Las|Los|Y)(?=\s)/g, m => m.toLowerCase());
function telefonoBase(t) { let d = String(t || '').replace(/\D/g, ''); if (d.length === 12 && d.startsWith('57')) d = d.slice(2); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d; }
function ciudadBase(c) {
  const t = normTxt(limpiarCelda(c)); if (!t) return '';
  const hit = CIUDADES.find(x => normTxt(x) === t) || ALIAS_CIUDAD[t] || Object.entries(ALIAS_CIUDAD).find(([k]) => normTxt(k) === t)?.[1];
  return hit || nombrePropio(c);
}
function origenBase(p) { const t = normTxt(p); return ORIGEN_PLATAFORMA[t] || ORIGENES.find(o => normTxt(o) === t) || (t ? nombrePropio(p) : 'Formulario'); }
async function leerBaseLeads(input) {
  const f = input.files[0]; if (!f) return;
  if (typeof XLSX === 'undefined') { mostrarToast('No cargó la librería de Excel (revisa la conexión)', 'error'); return; }
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }).filter(r => r.some(x => String(x).trim()));
    if (filas.length < 2) throw new Error('El archivo no tiene filas de datos');
    const enc = filas[0].map(h => normTxt(h));
    const col = (...nombres) => enc.findIndex(h => nombres.some(n => h === n || h.replace(/[\s_]+/g, '') === n.replace(/[\s_]+/g, '')));
    const c = { nombre: col('full_name', 'nombre', 'nombre completo', 'prospecto', 'name', 'cliente'), tel: col('phone_number', 'phone', 'telefono', 'celular', 'whatsapp', 'movil'),
      correo: col('email', 'correo', 'correo electronico', 'e-mail'), ciudad: col('city', 'ciudad'), origen: col('platform', 'plataforma', 'origen', 'fuente', 'source'),
      form: col('form_name', 'formulario'), marca: col('marca'), ref: col('referencia', 'vehiculo', 'modelo') };
    if (c.nombre < 0 || c.tel < 0) throw new Error('No encontré las columnas de nombre (full_name) y teléfono (phone_number)');
    const preguntas = enc.map((h, i) => ({ h: limpiarCelda(filas[0][i]).replace(/^¿/, '').replace(/\?.*$/, '?'), i, k: /reporte|centrales/.test(h) ? 'reporteNegativo' : /ingreso/.test(h) ? 'ingresos' : /cuota/.test(h) ? 'cuotaInicial' : '' }))
      .filter(p => /^¿|\?/.test(String(filas[0][p.i])));
    const vistos = {};
    const leads = filas.slice(1).map((r, n) => {
      const g = i => i >= 0 ? r[i] : '';
      const telefono = telefonoBase(g(c.tel)), calificacion = {}, obs = [];
      if (c.form >= 0 && g(c.form)) { calificacion.formulario = limpiarCelda(g(c.form)); obs.push('Formulario: ' + calificacion.formulario); }
      preguntas.forEach(p => { const v = siNo(r[p.i]); if (!v) return; if (p.k) calificacion[p.k] = v; obs.push(`${p.h.charAt(0).toUpperCase() + p.h.slice(1)} ${v}`); });
      const l = { fila: n + 2, prospecto: nombrePropio(g(c.nombre)), telefono, correo: limpiarCelda(g(c.correo)).toLowerCase(), ciudad: ciudadBase(g(c.ciudad)),
        origen: origenBase(g(c.origen)), marca: limpiarCelda(g(c.marca)), referencia: limpiarCelda(g(c.ref)), observaciones: obs.join(' · '), calificacion, archivo: f.name };
      const k = telWa(telefono), dup = S.leads.find(x => telWa(x.telefono) === k);
      l.problema = !l.prospecto ? 'Sin nombre' : String(telefono).replace(/\D/g, '').length < 7 ? 'Teléfono inválido' : dup ? `Ya existe: ${dup.id} (${nombreUsuario(dup.comercial)})` : vistos[k] ? 'Repetido en el archivo' : '';
      vistos[k] = true;
      l.descartar = /^s[ií]/i.test(String(calificacion.reporteNegativo || '').trim());
      return l;
    });
    _carga = leads;
    const ok = leads.filter(l => !l.problema), desc = ok.filter(l => l.descartar).length, enNuevo = ok.length - desc;
    $('cb_prev').innerHTML = `<div class="cb-resumen"><b>${leads.length}</b> fila(s) · <span class="txt-v"><b>${enNuevo}</b> se crearán en Nuevo</span>${desc ? ` · <span class="txt-desc"><b>${desc}</b> quedarán Descartados (reportados)</span>` : ''}${leads.length - ok.length ? ` · <span class="txt-r"><b>${leads.length - ok.length}</b> se omitirán</span>` : ''}</div>
      <div class="table-wrapper cb-tabla"><table><thead><tr><th>Fila</th><th>Prospecto</th><th>Teléfono</th><th>Ciudad</th><th>Origen</th><th>Calificación</th><th></th></tr></thead><tbody>
      ${leads.map(l => `<tr class="${l.problema ? 'fila-perdido' : ''}"><td>${l.fila}</td><td><b>${esc(l.prospecto || '—')}</b><div class="td-sub">${esc(l.correo)}</div></td><td>${esc(l.telefono)}</td><td>${esc(l.ciudad)}</td><td>${esc(l.origen)}</td>
        <td class="td-sub">${esc([l.calificacion.reporteNegativo ? 'Reporte negativo: ' + l.calificacion.reporteNegativo : '', l.calificacion.ingresos ? 'Ingresos: ' + l.calificacion.ingresos : '', l.calificacion.cuotaInicial ? 'Cuota inicial: ' + l.calificacion.cuotaInicial : ''].filter(Boolean).join(' · '))}</td>
        <td>${l.problema ? `<span class="txt-r">${esc(l.problema)}</span>` : l.descartar ? '<span class="txt-desc">⛔ Se descarta: reportado</span>' : '<span class="txt-v">✓ Nuevo</span>'}</td></tr>`).join('')}
      </tbody></table></div>`;
    $('cb_btn').disabled = !ok.length; $('cb_btn').textContent = !ok.length ? 'Nada para crear' : desc ? `Crear ${ok.length} lead(s) (${enNuevo} en Nuevo, ${desc} descartados)` : `Crear ${ok.length} lead(s) en Nuevo`;
  } catch (e) { _carga = null; $('cb_prev').innerHTML = `<p class="txt-r">${esc(e.message)}</p>`; $('cb_btn').disabled = true; }
}
async function confirmarCargaBase(btn) {
  const filas = (_carga || []).filter(l => !l.problema).map(({ problema, ...l }) => l);
  if (!filas.length) return;
  const comercial = ($('cb_comercial') || {}).value || S.usuario.correo, linea = ($('cb_linea') || {}).value || 'nuevos';
  await conEspera(btn, async () => {
    try {
      const r = await api('importarLeads', { leads: filas, comercial, linea });
      await sincronizar(true);
      cerrarModal();
      const nDesc = r.descartados || 0;
      const para = r.comercial === 'auto' ? 'repartidos por turno (' + (r.asignados || []).map(a => `${a.nombre.split(' ')[0]}: ${a.leads}`).join(', ') + ')' : 'para ' + nombreUsuario(r.comercial);
      mostrarToast(`✅ ${r.creados.length} lead(s) de ${LINEAS[r.linea || linea]} creados ${para} (${r.creados.length - nDesc} en Nuevo${nDesc ? `, ${nDesc} descartados` : ''})${r.omitidos.length ? ` · ${r.omitidos.length} omitido(s)` : ''}`, 'success');
      if (r.omitidos.length) console.warn('Filas omitidas', r.omitidos);
      leadsModo = 'tablero'; if (typeof irAVista === 'function') irAVista('leads'); else renderLeads();
    } catch (e) { mostrarToast(e.message, 'error'); }
  });
}
