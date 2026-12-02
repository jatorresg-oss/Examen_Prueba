/**
 * Detalle de un viaje (Día 13).
 * Muestra la programación, permite iniciar/finalizar/cancelar, cambiar el
 * estado, registrar novedades y consultar el historial de seguimiento.
 * Las transiciones y validaciones de cliente replican a ViajesController.php;
 * el backend vuelve a comprobarlas antes de escribir en la base de datos.
 */

const ESTADOS_VIAJE = {
  programado: "Programado",
  en_transito: "En tránsito",
  retrasado: "Retrasado",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

const TRANSICIONES_VIAJE = {
  programado: ["en_transito", "retrasado", "cancelado"],
  en_transito: ["retrasado", "finalizado", "cancelado"],
  retrasado: ["en_transito", "finalizado", "cancelado"],
  finalizado: [],
  cancelado: [],
};

const idViaje = Number(new URLSearchParams(window.location.search).get("id") || 0);

const catalogos = {
  conductores: new Map(),
  vehiculos: new Map(),
  rutas: new Map(),
};

let dom = {};
let viajeActual = null;
let iniciado = false;

if (Session.requireAuth()) {
  initDetalle();
}

async function initDetalle() {
  const valid = await Session.validateSession();
  if (!valid) {
    return;
  }

  dom = {
    userName: document.getElementById("userName"),
    pageMessage: document.getElementById("pageMessage"),
    logoutBtn: document.getElementById("logoutBtn"),
    titulo: document.getElementById("detalleTitulo"),
    conductor: document.getElementById("detalleConductor"),
    vehiculo: document.getElementById("detalleVehiculo"),
    ruta: document.getElementById("detalleRuta"),
    salida: document.getElementById("detalleSalida"),
    llegada: document.getElementById("detalleLlegada"),
    estado: document.getElementById("detalleEstado"),
    observaciones: document.getElementById("detalleObservaciones"),
    accionesPanel: document.getElementById("accionesPanel"),
    iniciarBtn: document.getElementById("iniciarBtn"),
    finalizarBtn: document.getElementById("finalizarBtn"),
    cancelarBtn: document.getElementById("cancelarBtn"),
    cambioEstadoForm: document.forms["cambioEstadoForm"],
    cambioEstado: document.getElementById("cambioEstado"),
    novedadPanel: document.getElementById("novedadPanel"),
    novedadForm: document.forms["novedadForm"],
    novedad: document.getElementById("novedad"),
    novedadEstado: document.getElementById("novedadEstado"),
    historialCount: document.getElementById("historialCount"),
    historialBody: document.getElementById("historialBody"),
  };

  const user = Session.getUser() || {};
  dom.userName.textContent = user.nombre || user.usuario || user.correo || "Usuario";

  dom.logoutBtn.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Cerrando sesión…";
    await Session.logout();
  });

  if (!idViaje) {
    UI.mostrarMensaje(dom.pageMessage, "No se indicó un viaje válido.", "error");
    return;
  }

  dom.iniciarBtn.addEventListener("click", () => ejecutarAccion("iniciar"));
  dom.finalizarBtn.addEventListener("click", () => ejecutarAccion("finalizar"));
  dom.cancelarBtn.addEventListener("click", () => ejecutarAccion("cancelar"));
  dom.cambioEstadoForm.addEventListener("submit", aplicarEstado);
  dom.novedadForm.addEventListener("submit", guardarNovedad);

  // Cargar los catálogos antes del detalle evita mostrar solo IDs si el viaje
  // responde más rápido que los servicios de conductores y vehículos.
  await cargarCatalogos();
  await cargarDetalle();
}

async function cargarCatalogos() {
  const resultados = await Promise.allSettled([
    Api.conductores.listar(),
    Api.vehiculos.listar(),
    Api.rutas.listar(),
  ]);

  const listas = resultados.map((resultado) =>
    resultado.status === "fulfilled" && Array.isArray(resultado.value) ? resultado.value : []
  );

  catalogos.conductores = new Map(listas[0].map((item) => [Number(item.id), item]));
  catalogos.vehiculos = new Map(listas[1].map((item) => [Number(item.id), item]));
  catalogos.rutas = new Map(listas[2].map((item) => [Number(item.id), item]));
}

/** Carga el viaje y su historial; cualquier error 404/500 se muestra al usuario. */
async function cargarDetalle(limpiarMensajeAlCargar = true) {
  try {
    const [viaje, historial] = await Promise.all([
      Api.viajes.obtener(idViaje),
      Api.viajes.historial(idViaje),
    ]);

    const seguimientos = Array.isArray(historial.seguimientos) ? historial.seguimientos : [];
    viajeActual = viaje;
    iniciado = seguimientos.some((registro) => registro.estado === "en_transito");

    renderDetalle(viaje);
    renderHistorial(seguimientos);

    if (limpiarMensajeAlCargar) {
      UI.limpiarMensaje(dom.pageMessage);
    }
  } catch (error) {
    UI.mostrarMensaje(
      dom.pageMessage,
      error.message || "No fue posible cargar el viaje.",
      "error"
    );
  }
}

function renderDetalle(viaje) {
  const estado = viaje.estado || "programado";
  const permitidas = TRANSICIONES_VIAJE[estado] || [];

  dom.titulo.textContent = `Viaje #${viaje.id}`;
  dom.conductor.textContent = nombreConductor(viaje.conductor_id);
  dom.vehiculo.textContent = nombreVehiculo(viaje.vehiculo_id);
  dom.ruta.textContent = nombreRuta(viaje.ruta_id);

  dom.salida.textContent = String(viaje.fecha_salida || "").slice(0, 10);
  if (viaje.hora_salida) {
    const hora = document.createElement("span");
    hora.className = "cell-note";
    hora.textContent = String(viaje.hora_salida).slice(0, 5);
    dom.salida.appendChild(hora);
  }

  dom.llegada.textContent = String(viaje.fecha_estimada_llegada || "").slice(0, 10);
  dom.observaciones.textContent = viaje.observaciones || "—";
  dom.estado.textContent = "";
  dom.estado.appendChild(UI.crearBadge(ESTADOS_VIAJE[estado] || estado, `estado-${estado}`));

  dom.iniciarBtn.hidden = !(estado === "programado" || estado === "retrasado");
  dom.finalizarBtn.hidden = !(iniciado && (estado === "en_transito" || estado === "retrasado"));
  dom.cancelarBtn.hidden = !permitidas.includes("cancelado");

  const terminal = permitidas.length === 0;
  dom.accionesPanel.hidden = terminal;
  dom.cambioEstadoForm.hidden = terminal;
  dom.novedadPanel.hidden = terminal;

  // "finalizado" solo se ofrece si ya existe un seguimiento "en_transito".
  const opciones = permitidas.filter((item) => item !== "finalizado" || iniciado);
  llenarOpciones(dom.cambioEstado, opciones, "Seleccione…");
  llenarOpciones(dom.novedadEstado, opciones, "Conservar el estado actual");
}

function llenarOpciones(select, estados, textoInicial) {
  select.textContent = "";

  const inicial = document.createElement("option");
  inicial.value = "";
  inicial.textContent = textoInicial;
  select.appendChild(inicial);

  estados.forEach((estado) => {
    const opcion = document.createElement("option");
    opcion.value = estado;
    opcion.textContent = ESTADOS_VIAJE[estado] || estado;
    select.appendChild(opcion);
  });
}

function renderHistorial(seguimientos) {
  dom.historialCount.textContent = String(seguimientos.length);
  dom.historialBody.textContent = "";

  if (seguimientos.length === 0) {
    dom.historialBody.appendChild(
      UI.filaVacia(4, "Este viaje todavía no tiene novedades registradas.")
    );
    return;
  }

  const fragmento = document.createDocumentFragment();

  seguimientos.forEach((registro) => {
    const fila = document.createElement("tr");
    fila.appendChild(UI.celdaTexto(String(registro.fecha || "").slice(0, 10)));
    fila.appendChild(UI.celdaTexto(String(registro.hora || "").slice(0, 8)));

    const celdaEstado = document.createElement("td");
    const estado = registro.estado || "programado";
    celdaEstado.appendChild(UI.crearBadge(ESTADOS_VIAJE[estado] || estado, `estado-${estado}`));
    fila.appendChild(celdaEstado);

    const celdaNovedad = UI.celdaTexto(registro.novedad || "—");
    celdaNovedad.className = "novedad-texto";
    fila.appendChild(celdaNovedad);

    fragmento.appendChild(fila);
  });

  dom.historialBody.appendChild(fragmento);
}

async function ejecutarAccion(accion) {
  const avisos = {
    iniciar: "¿Iniciar el viaje y registrar el cambio en el historial?",
    finalizar: "¿Finalizar el viaje? No se podrán registrar más novedades.",
    cancelar: "¿Cancelar el viaje? Esta acción conserva el historial.",
  };

  if (!UI.confirmar(avisos[accion])) {
    return;
  }

  deshabilitarAcciones(true);

  try {
    if (accion === "iniciar") {
      await Api.viajes.iniciar(idViaje);
    } else if (accion === "finalizar") {
      await Api.viajes.finalizar(idViaje);
    } else {
      await Api.viajes.cambiarEstado(idViaje, "cancelado");
    }

    UI.mostrarMensaje(
      dom.pageMessage,
      `Viaje ${accion === "cancelar" ? "cancelado" : accion === "finalizar" ? "finalizado" : "iniciado"} correctamente.`,
      "success"
    );
    await cargarDetalle(false);
  } catch (error) {
    UI.mostrarMensaje(dom.pageMessage, error.message || "No fue posible completar la acción.", "error");
    await cargarDetalle(false);
  } finally {
    deshabilitarAcciones(false);
  }
}

function deshabilitarAcciones(deshabilitado) {
  [dom.iniciarBtn, dom.finalizarBtn, dom.cancelarBtn].forEach((boton) => {
    boton.disabled = deshabilitado;
  });
}

async function aplicarEstado(event) {
  event.preventDefault();
  const estado = dom.cambioEstado.value;
  const permitidas = viajeActual ? TRANSICIONES_VIAJE[viajeActual.estado] || [] : [];

  if (!estado || !permitidas.includes(estado)) {
    UI.mostrarMensaje(dom.pageMessage, "Seleccione una transición de estado válida.", "error");
    return;
  }

  if (estado === "finalizado" && !iniciado) {
    UI.mostrarMensaje(dom.pageMessage, "El viaje todavía no ha sido iniciado.", "error");
    return;
  }

  try {
    await Api.viajes.cambiarEstado(idViaje, estado);
    UI.mostrarMensaje(dom.pageMessage, `Estado actualizado a ${ESTADOS_VIAJE[estado]}.`, "success");
    await cargarDetalle(false);
  } catch (error) {
    UI.mostrarMensaje(dom.pageMessage, error.message || "No fue posible cambiar el estado.", "error");
  }
}

async function guardarNovedad(event) {
  event.preventDefault();

  const novedad = dom.novedad.value.trim();
  const estado = dom.novedadEstado.value;

  if (!novedad) {
    UI.mostrarMensaje(dom.pageMessage, "La novedad es obligatoria.", "error");
    return;
  }

  if (novedad.length > 1000) {
    UI.mostrarMensaje(dom.pageMessage, "La novedad no puede superar los 1000 caracteres.", "error");
    return;
  }

  const datos = { novedad };
  if (estado) {
    datos.estado = estado;
  }

  try {
    await Api.viajes.registrarNovedad(idViaje, datos);
    dom.novedad.value = "";
    dom.novedadEstado.value = "";
    UI.mostrarMensaje(dom.pageMessage, "Novedad registrada en el historial.", "success");
    await cargarDetalle(false);
  } catch (error) {
    UI.mostrarMensaje(dom.pageMessage, error.message || "No fue posible registrar la novedad.", "error");
  }
}

function nombreConductor(id) {
  const conductor = catalogos.conductores.get(Number(id));
  if (!conductor) {
    return `Conductor #${id || "?"}`;
  }
  return `${conductor.nombres || ""} ${conductor.apellidos || ""}`.trim() || `Conductor #${id}`;
}

function nombreVehiculo(id) {
  const vehiculo = catalogos.vehiculos.get(Number(id));
  return vehiculo ? vehiculo.placa || `Vehículo #${id}` : `Vehículo #${id || "?"}`;
}

function nombreRuta(id) {
  const ruta = catalogos.rutas.get(Number(id));
  return ruta
    ? `${ruta.ciudad_origen || "?"} → ${ruta.ciudad_destino || "?"}`
    : `Ruta #${id || "?"}`;
}
