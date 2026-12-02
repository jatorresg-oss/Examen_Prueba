/**
 * Panel operativo (Días 3 y 14).
 * Valida la sesión contra ms-auth y resume en vivo el estado de los cinco
 * microservicios: contadores, salidas activas y accesos a cada módulo.
 * Los datos de la API se insertan siempre como texto, nunca como HTML.
 */

const ESTADOS_VIAJE = {
  programado: "Programado",
  en_transito: "En tránsito",
  retrasado: "Retrasado",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

const ESTADOS_ACTIVOS = ["programado", "en_transito", "retrasado"];

const catalogos = {
  conductores: new Map(),
  vehiculos: new Map(),
  rutas: new Map(),
};

let dom = {};

if (Session.requireAuth()) {
  initDashboard();
}

async function initDashboard() {
  // El guard valida el token contra ms-auth antes de mostrar datos del panel.
  const valid = await Session.validateSession();
  if (!valid) {
    return;
  }

  dom = {
    userName: document.getElementById("userName"),
    welcome: document.getElementById("welcome"),
    pageMessage: document.getElementById("pageMessage"),
    logoutBtn: document.getElementById("logoutBtn"),
    refreshBtn: document.getElementById("refreshBtn"),
    lastUpdated: document.getElementById("lastUpdated"),
    salidasBody: document.getElementById("salidasBody"),
    statConductores: document.getElementById("statConductores"),
    statConductoresDetalle: document.getElementById("statConductoresDetalle"),
    statVehiculos: document.getElementById("statVehiculos"),
    statVehiculosDetalle: document.getElementById("statVehiculosDetalle"),
    statRutas: document.getElementById("statRutas"),
    statRutasDetalle: document.getElementById("statRutasDetalle"),
    statViajesActivos: document.getElementById("statViajesActivos"),
    statViajesDetalle: document.getElementById("statViajesDetalle"),
    statNovedades: document.getElementById("statNovedades"),
    statNovedadesDetalle: document.getElementById("statNovedadesDetalle"),
    modConductores: document.getElementById("modConductores"),
    modVehiculos: document.getElementById("modVehiculos"),
    modRutas: document.getElementById("modRutas"),
    modProgramacion: document.getElementById("modProgramacion"),
    modViajes: document.getElementById("modViajes"),
  };

  const user = Session.getUser() || {};
  const displayName = user.nombre || user.usuario || user.correo || "Usuario";

  dom.userName.textContent = displayName;
  dom.welcome.textContent = `Sesión iniciada como ${displayName} (${user.rol || "sin rol"}).`;

  dom.logoutBtn.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Cerrando sesión…";

    await Session.logout();
  });

  dom.refreshBtn.addEventListener("click", () => cargarResumen());

  await cargarResumen();
}

/** Consulta en paralelo los cinco servicios y tolera fallos parciales. */
async function cargarResumen() {
  dom.refreshBtn.disabled = true;
  dom.refreshBtn.textContent = "Actualizando…";

  const [rConductores, rVehiculos, rRutas, rViajes, rSeguimientos] =
    await Promise.allSettled([
      Api.conductores.listar(),
      Api.vehiculos.listar(),
      Api.rutas.listar(),
      Api.viajes.listar(),
      Api.viajes.seguimientos(),
    ]);

  const fallos = [];
  const conductores = leerLista(rConductores, "conductores", fallos);
  const vehiculos = leerLista(rVehiculos, "vehículos", fallos);
  const rutas = leerLista(rRutas, "rutas", fallos);
  const viajes = leerLista(rViajes, "viajes", fallos);
  const seguimientos = leerLista(rSeguimientos, "seguimientos", fallos);

  catalogos.conductores = mapaPorId(conductores);
  catalogos.vehiculos = mapaPorId(vehiculos);
  catalogos.rutas = mapaPorId(rutas);

  renderResumen({ conductores, vehiculos, rutas, viajes, seguimientos });
  renderSalidas(viajes);
  renderModulos({ conductores, vehiculos, rutas, viajes });

  if (fallos.length > 0) {
    UI.mostrarMensaje(
      dom.pageMessage,
      `No fue posible consultar: ${fallos.join(", ")}. Verifique que MySQL y los microservicios estén iniciados.`,
      "error"
    );
  } else {
    UI.limpiarMensaje(dom.pageMessage);
  }

  const hora = new Date().toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });
  dom.lastUpdated.textContent = `Actualizado a las ${hora}`;

  dom.refreshBtn.disabled = false;
  dom.refreshBtn.textContent = "Actualizar";
}

/** Devuelve la lista o registra el servicio que falló. */
function leerLista(resultado, nombre, fallos) {
  if (resultado.status === "fulfilled" && Array.isArray(resultado.value)) {
    return resultado.value;
  }

  fallos.push(nombre);
  return null;
}

function mapaPorId(lista) {
  return new Map((lista || []).map((item) => [Number(item.id), item]));
}

function contar(lista, estado) {
  return (lista || []).filter((item) => item.estado === estado).length;
}

function cantidad(valor, singular, plural) {
  return `${valor} ${valor === 1 ? singular : plural}`;
}

function renderResumen({ conductores, vehiculos, rutas, viajes, seguimientos }) {
  if (conductores) {
    const disponibles = contar(conductores, "disponible");
    const enRuta = contar(conductores, "en_ruta");
    const inactivos = contar(conductores, "inactivo");

    dom.statConductores.textContent = String(conductores.length);
    dom.statConductoresDetalle.textContent =
      `${cantidad(disponibles, "disponible", "disponibles")} · ` +
      `${cantidad(enRuta, "en ruta", "en ruta")} · ` +
      `${cantidad(inactivos, "inactivo", "inactivos")}`;
  } else {
    sinDatos(dom.statConductores, dom.statConductoresDetalle, "ms-conductores");
  }

  if (vehiculos) {
    const disponibles = contar(vehiculos, "disponible");
    const enRuta = contar(vehiculos, "en_ruta");
    const mantenimiento = contar(vehiculos, "mantenimiento");

    dom.statVehiculos.textContent = String(vehiculos.length);
    dom.statVehiculosDetalle.textContent =
      `${cantidad(disponibles, "disponible", "disponibles")} · ` +
      `${cantidad(enRuta, "en ruta", "en ruta")} · ` +
      `${mantenimiento} en mantenimiento`;
  } else {
    sinDatos(dom.statVehiculos, dom.statVehiculosDetalle, "ms-vehiculos");
  }

  if (rutas) {
    const distancia = rutas.reduce((total, ruta) => total + (Number(ruta.distancia) || 0), 0);

    dom.statRutas.textContent = String(rutas.length);
    dom.statRutasDetalle.textContent = `${formatearNumero(distancia)} km de trayectos registrados`;
  } else {
    sinDatos(dom.statRutas, dom.statRutasDetalle, "ms-rutas");
  }

  if (viajes) {
    const activos = viajes.filter((viaje) => ESTADOS_ACTIVOS.includes(viaje.estado)).length;
    const programados = contar(viajes, "programado");
    const enTransito = contar(viajes, "en_transito");
    const retrasados = contar(viajes, "retrasado");

    dom.statViajesActivos.textContent = String(activos);
    dom.statViajesDetalle.textContent =
      `${cantidad(programados, "programado", "programados")} · ` +
      `${cantidad(enTransito, "en tránsito", "en tránsito")} · ` +
      `${cantidad(retrasados, "retrasado", "retrasados")}`;
  } else {
    sinDatos(dom.statViajesActivos, dom.statViajesDetalle, "ms-viajes");
  }

  if (seguimientos) {
    dom.statNovedades.textContent = String(seguimientos.length);

    const ultimo = [...seguimientos].sort(ordenarSeguimientos)[0];
    dom.statNovedadesDetalle.textContent = ultimo
      ? `Último registro: ${fechaCorta(ultimo.fecha)} ${horaCorta(ultimo.hora)}`
      : "Todavía no hay novedades registradas";
  } else {
    sinDatos(dom.statNovedades, dom.statNovedadesDetalle, "seguimientos");
  }
}

function sinDatos(valor, detalle, servicio) {
  valor.textContent = "—";
  detalle.textContent = `Sin conexión con ${servicio}`;
}

/** Tabla de salidas activas ordenada por fecha y hora de salida. */
function renderSalidas(viajes) {
  dom.salidasBody.textContent = "";

  if (!viajes) {
    dom.salidasBody.appendChild(
      UI.filaVacia(7, "No fue posible cargar las salidas desde ms-viajes.")
    );
    return;
  }

  const activas = viajes
    .filter((viaje) => ESTADOS_ACTIVOS.includes(viaje.estado))
    .sort(ordenarSalidas)
    .slice(0, 5);

  if (activas.length === 0) {
    dom.salidasBody.appendChild(
      UI.filaVacia(7, "No hay salidas activas. Programe un viaje para comenzar el flujo operativo.")
    );
    return;
  }

  const fragmento = document.createDocumentFragment();

  activas.forEach((viaje) => {
    const fila = document.createElement("tr");
    fila.appendChild(UI.celdaTexto(`#${viaje.id}`));
    fila.appendChild(UI.celdaTexto(nombreRuta(viaje.ruta_id)));
    fila.appendChild(UI.celdaTexto(nombreConductor(viaje.conductor_id)));
    fila.appendChild(UI.celdaTexto(nombreVehiculo(viaje.vehiculo_id)));

    const salida = document.createElement("td");
    salida.textContent = fechaCorta(viaje.fecha_salida);
    if (viaje.hora_salida) {
      const hora = document.createElement("span");
      hora.className = "cell-note";
      hora.textContent = horaCorta(viaje.hora_salida);
      salida.appendChild(hora);
    }
    fila.appendChild(salida);

    const estado = viaje.estado || "programado";
    const celdaEstado = document.createElement("td");
    celdaEstado.appendChild(UI.crearBadge(ESTADOS_VIAJE[estado] || estado, `estado-${estado}`));
    fila.appendChild(celdaEstado);

    const acciones = document.createElement("td");
    acciones.className = "acciones";
    const enlace = document.createElement("a");
    enlace.className = "btn-small btn-primary";
    enlace.href = `viaje-detalle.html?id=${encodeURIComponent(viaje.id)}`;
    enlace.textContent = "Ver detalle";
    acciones.appendChild(enlace);
    fila.appendChild(acciones);

    fragmento.appendChild(fila);
  });

  dom.salidasBody.appendChild(fragmento);
}

/** Actualiza los badges de las tarjetas de módulos con los contadores reales. */
function renderModulos({ conductores, vehiculos, rutas, viajes }) {
  if (conductores) {
    const disponibles = contar(conductores, "disponible");
    aplicarBadge(
      dom.modConductores,
      `${disponibles} disponible${disponibles === 1 ? "" : "s"} de ${conductores.length}`,
      disponibles > 0 ? "success" : "pending"
    );
  } else {
    aplicarBadge(dom.modConductores, "Sin conexión", "pending");
  }

  if (vehiculos) {
    const disponibles = contar(vehiculos, "disponible");
    aplicarBadge(
      dom.modVehiculos,
      `${disponibles} disponible${disponibles === 1 ? "" : "s"} de ${vehiculos.length}`,
      disponibles > 0 ? "success" : "pending"
    );
  } else {
    aplicarBadge(dom.modVehiculos, "Sin conexión", "pending");
  }

  if (rutas) {
    aplicarBadge(
      dom.modRutas,
      `${rutas.length} ruta${rutas.length === 1 ? "" : "s"} registrada${rutas.length === 1 ? "" : "s"}`,
      rutas.length > 0 ? "success" : "pending"
    );
  } else {
    aplicarBadge(dom.modRutas, "Sin conexión", "pending");
  }

  if (viajes) {
    const activos = viajes.filter((viaje) => ESTADOS_ACTIVOS.includes(viaje.estado)).length;
    const finalizados = contar(viajes, "finalizado");
    aplicarBadge(
      dom.modProgramacion,
      `${activos} salida${activos === 1 ? "" : "s"} activa${activos === 1 ? "" : "s"}`,
      activos > 0 ? "success" : "pending"
    );
    aplicarBadge(
      dom.modViajes,
      `${finalizados} finalizado${finalizados === 1 ? "" : "s"} de ${viajes.length}`,
      "success"
    );
  } else {
    aplicarBadge(dom.modProgramacion, "Sin conexión", "pending");
    aplicarBadge(dom.modViajes, "Sin conexión", "pending");
  }
}

function aplicarBadge(elemento, texto, variante) {
  elemento.className = `badge ${variante}`.trim();
  elemento.textContent = texto;
}

function ordenarSalidas(a, b) {
  return claveSalida(a).localeCompare(claveSalida(b)) || Number(a.id) - Number(b.id);
}

function claveSalida(viaje) {
  return `${String(viaje.fecha_salida || "").slice(0, 10)} ${horaCorta(viaje.hora_salida)}`;
}

function ordenarSeguimientos(a, b) {
  return claveSeguimiento(b).localeCompare(claveSeguimiento(a));
}

function claveSeguimiento(registro) {
  return `${String(registro.fecha || "").slice(0, 10)} ${horaCorta(registro.hora)}`;
}

function fechaCorta(valor) {
  const texto = String(valor || "").slice(0, 10);
  const partes = texto.split("-");

  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "—";
}

function horaCorta(valor) {
  return String(valor || "").slice(0, 5);
}

function formatearNumero(valor) {
  return Number(valor).toLocaleString("es-CO", { maximumFractionDigits: 0 });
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
  if (!vehiculo) {
    return `Vehículo #${id || "?"}`;
  }
  return `${vehiculo.placa || `Vehículo #${id}`}${vehiculo.tipo_vehiculo ? ` · ${vehiculo.tipo_vehiculo}` : ""}`;
}

function nombreRuta(id) {
  const ruta = catalogos.rutas.get(Number(id));
  return ruta
    ? `${ruta.ciudad_origen || "?"} → ${ruta.ciudad_destino || "?"}`
    : `Ruta #${id || "?"}`;
}
