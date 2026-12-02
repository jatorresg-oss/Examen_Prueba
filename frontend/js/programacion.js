/**
 * Módulo de programación de viajes (Día 11).
 * Consume ms-rutas (8004) con el token Bearer de la sesión. Los catálogos de
 * conductores y vehículos se piden a sus propios microservicios; el frontend
 * pre-valida y el backend vuelve a comprobar todo contra la base compartida.
 */

const ESTADOS_PROGRAMACION = {
  programado: "Programado",
  en_transito: "En tránsito",
  retrasado: "Retrasado",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

const ESTADOS_EDITABLES = ["programado", "retrasado"];

const CAMPOS_PROGRAMACION = [
  "conductor_id",
  "vehiculo_id",
  "ruta_id",
  "fecha_salida",
  "hora_salida",
  "fecha_estimada_llegada",
  "observaciones",
];

/** Catálogos en memoria para mostrar nombres en la tabla y ayudas en el formulario. */
const catalogos = {
  conductores: new Map(),
  vehiculos: new Map(),
  rutas: new Map(),
};

let dom = {};
let errorCatalogos = false;

if (Session.requireAuth()) {
  initProgramacion();
}

async function initProgramacion() {
  const valid = await Session.validateSession();
  if (!valid) {
    return;
  }

  dom = {
    userName: document.getElementById("userName"),
    pageMessage: document.getElementById("pageMessage"),
    filtros: document.forms["filtrosForm"],
    body: document.getElementById("programacionesBody"),
    panel: document.getElementById("formPanel"),
    form: document.forms["programacionForm"],
    formTitulo: document.getElementById("formTitulo"),
    formMessage: document.getElementById("formMessage"),
    guardarBtn: document.getElementById("guardarBtn"),
    logoutBtn: document.getElementById("logoutBtn"),
  };

  const user = Session.getUser() || {};
  dom.userName.textContent = user.nombre || user.usuario || user.correo || "Usuario";

  dom.logoutBtn.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Cerrando sesión…";
    await Session.logout();
  });

  dom.filtros.addEventListener("submit", async (event) => {
    event.preventDefault();
    await cargarProgramaciones();
  });

  document.getElementById("limpiarFiltros").addEventListener("click", async () => {
    dom.filtros.reset();
    UI.limpiarMensaje(dom.pageMessage);
    await cargarProgramaciones();
  });

  document.getElementById("nuevoBtn").addEventListener("click", abrirNuevo);
  document.getElementById("cancelarBtn").addEventListener("click", cerrarFormulario);
  dom.form.addEventListener("submit", guardarProgramacion);

  dom.form.elements["fecha_salida"].addEventListener("change", actualizarFechaMinimaLlegada);
  ["conductor_id", "vehiculo_id", "ruta_id"].forEach((campo) => {
    dom.form.elements[campo].addEventListener("change", actualizarAyudas);
  });

  dom.body.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-accion]");
    if (!button) {
      return;
    }

    const id = Number(button.dataset.id);
    if (button.dataset.accion === "reprogramar") {
      editarProgramacion(id);
    } else if (button.dataset.accion === "cancelar") {
      cancelarProgramacion(id);
    }
  });

  // Los catálogos deben estar cargados antes de pintar la tabla: si no, las
  // filas mostrarían "Conductor #1" en lugar de los nombres.
  await cargarCatalogos();
  await cargarProgramaciones();
}

/**
 * Carga en paralelo los tres catálogos necesarios para los selects.
 * Se consultan todos los registros para poder mostrar los nombres en la tabla;
 * los selects solo ofrecen los que están disponibles.
 */
async function cargarCatalogos() {
  try {
    const [conductores, vehiculos, rutas] = await Promise.all([
      Api.conductores.listar(),
      Api.vehiculos.listar(),
      Api.rutas.listar(),
    ]);

    catalogos.conductores = new Map(
      (Array.isArray(conductores) ? conductores : []).map((item) => [Number(item.id), item])
    );
    catalogos.vehiculos = new Map(
      (Array.isArray(vehiculos) ? vehiculos : []).map((item) => [Number(item.id), item])
    );
    catalogos.rutas = new Map(
      (Array.isArray(rutas) ? rutas : []).map((item) => [Number(item.id), item])
    );

    llenarSelect(
      dom.form.elements["conductor_id"],
      Array.from(catalogos.conductores.values()).filter((item) => item.estado === "disponible"),
      etiquetaConductor,
      "No hay conductores disponibles"
    );
    llenarSelect(
      dom.form.elements["vehiculo_id"],
      Array.from(catalogos.vehiculos.values()).filter((item) => item.estado === "disponible"),
      etiquetaVehiculo,
      "No hay vehículos disponibles"
    );
    llenarSelect(
      dom.form.elements["ruta_id"],
      catalogos.rutas.values(),
      etiquetaRuta,
      "No hay rutas registradas"
    );
  } catch (error) {
    errorCatalogos = true;
    UI.mostrarMensaje(
      dom.pageMessage,
      error.message || "No fue posible cargar los catálogos de programación.",
      "error"
    );
  }
}

/** Llena un <select> con texto seguro (nunca se inserta HTML de la API). */
function llenarSelect(select, items, etiqueta, mensajeVacio) {
  select.textContent = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Seleccione…";
  select.appendChild(placeholder);

  const lista = Array.from(items);
  if (lista.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = mensajeVacio;
    option.disabled = true;
    select.appendChild(option);
    return;
  }

  lista.forEach((item) => {
    const option = document.createElement("option");
    option.value = String(item.id);
    option.textContent = etiqueta(item);
    select.appendChild(option);
  });
}

function etiquetaConductor(conductor) {
  return `${conductor.nombres || ""} ${conductor.apellidos || ""}`.trim() || `Conductor #${conductor.id}`;
}

function etiquetaVehiculo(vehiculo) {
  return `${vehiculo.placa || `Vehículo #${vehiculo.id}`}${vehiculo.tipo_vehiculo ? ` · ${vehiculo.tipo_vehiculo}` : ""}`;
}

function etiquetaRuta(ruta) {
  return `${ruta.ciudad_origen || "?"} → ${ruta.ciudad_destino || "?"}`;
}

/** Lista las programaciones aplicando los cinco filtros del formulario. */
async function cargarProgramaciones(limpiarMensajeAlCargar = true) {
  const datos = new FormData(dom.filtros);
  const filtros = {};

  for (const clave of ["conductor_id", "vehiculo_id", "ruta_id", "estado", "fecha"]) {
    const valor = String(datos.get(clave) || "").trim();
    if (valor !== "") {
      filtros[clave] = valor;
    }
  }

  try {
    const programaciones = await Api.programaciones.listar(filtros);
    renderTabla(Array.isArray(programaciones) ? programaciones : []);
    if (limpiarMensajeAlCargar && !errorCatalogos) {
      UI.limpiarMensaje(dom.pageMessage);
    }
  } catch (error) {
    renderTabla([]);
    UI.mostrarMensaje(
      dom.pageMessage,
      error.message || "No fue posible cargar las programaciones.",
      "error"
    );
  }
}

/** Dibuja la tabla; los datos de la API se insertan como texto. */
function renderTabla(programaciones) {
  dom.body.textContent = "";

  if (programaciones.length === 0) {
    dom.body.appendChild(
      UI.filaVacia(9, "No hay programaciones que coincidan con la búsqueda.")
    );
    return;
  }

  const fragmento = document.createDocumentFragment();

  programaciones.forEach((programacion) => {
    const fila = document.createElement("tr");
    fila.appendChild(UI.celdaTexto(programacion.id));

    const conductor = catalogos.conductores.get(Number(programacion.conductor_id));
    fila.appendChild(UI.celdaTexto(conductor ? etiquetaConductor(conductor) : `Conductor #${programacion.conductor_id}`));

    const vehiculo = catalogos.vehiculos.get(Number(programacion.vehiculo_id));
    fila.appendChild(UI.celdaTexto(vehiculo ? etiquetaVehiculo(vehiculo) : `Vehículo #${programacion.vehiculo_id}`));

    const ruta = catalogos.rutas.get(Number(programacion.ruta_id));
    fila.appendChild(UI.celdaTexto(ruta ? etiquetaRuta(ruta) : `Ruta #${programacion.ruta_id}`));

    const salida = document.createElement("td");
    salida.textContent = String(programacion.fecha_salida || "").slice(0, 10);
    if (programacion.hora_salida) {
      const hora = document.createElement("span");
      hora.className = "cell-note";
      hora.textContent = String(programacion.hora_salida).slice(0, 5);
      salida.appendChild(hora);
    }
    fila.appendChild(salida);

    fila.appendChild(UI.celdaTexto(String(programacion.fecha_estimada_llegada || "").slice(0, 10)));

    const estado = programacion.estado || "programado";
    const celdaEstado = document.createElement("td");
    celdaEstado.appendChild(
      UI.crearBadge(ESTADOS_PROGRAMACION[estado] || estado, `estado-${estado}`)
    );
    fila.appendChild(celdaEstado);

    fila.appendChild(UI.celdaTexto(programacion.observaciones || "—"));

    const acciones = document.createElement("td");
    acciones.className = "acciones";
    if (ESTADOS_EDITABLES.includes(estado)) {
      acciones.appendChild(UI.botonAccion("Reprogramar", "reprogramar", programacion.id));
      acciones.appendChild(UI.botonAccion("Cancelar", "cancelar", programacion.id, "btn-danger"));
    } else {
      acciones.textContent = "—";
    }
    fila.appendChild(acciones);

    fragmento.appendChild(fila);
  });

  dom.body.appendChild(fragmento);
}

/** Prepara el formulario para programar un viaje nuevo. */
function abrirNuevo() {
  const selectorActuales =
    "#conductor_id option[data-actual], #vehiculo_id option[data-actual], #ruta_id option[data-actual]";
  document.querySelectorAll(selectorActuales).forEach((option) => option.remove());

  dom.form.reset();
  document.getElementById("programacionId").value = "";
  dom.formTitulo.textContent = "Nueva programación";
  dom.guardarBtn.textContent = "Guardar programación";
  dom.form.elements["fecha_salida"].min = UI.hoyISO();
  actualizarFechaMinimaLlegada();
  limpiarAyudas();
  UI.limpiarMensaje(dom.formMessage);
  dom.panel.hidden = false;
  dom.form.elements["conductor_id"].focus();
  dom.panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Carga una programación existente en el formulario (reprogramación). */
async function editarProgramacion(id) {
  try {
    const programacion = await Api.programaciones.obtener(id);

    const selectorActuales =
      "#conductor_id option[data-actual], #vehiculo_id option[data-actual], #ruta_id option[data-actual]";
    document.querySelectorAll(selectorActuales).forEach((option) => option.remove());

    dom.form.reset();
    asegurarOpcionActual(
      dom.form.elements["conductor_id"],
      programacion.conductor_id,
      catalogos.conductores.get(Number(programacion.conductor_id)),
      etiquetaConductor,
      "Conductor"
    );
    asegurarOpcionActual(
      dom.form.elements["vehiculo_id"],
      programacion.vehiculo_id,
      catalogos.vehiculos.get(Number(programacion.vehiculo_id)),
      etiquetaVehiculo,
      "Vehículo"
    );
    asegurarOpcionActual(
      dom.form.elements["ruta_id"],
      programacion.ruta_id,
      catalogos.rutas.get(Number(programacion.ruta_id)),
      etiquetaRuta,
      "Ruta"
    );

    const valores = {};
    CAMPOS_PROGRAMACION.forEach((campo) => {
      let valor = programacion[campo] == null ? "" : String(programacion[campo]);
      if (campo === "fecha_salida" || campo === "fecha_estimada_llegada") {
        valor = valor.slice(0, 10);
      } else if (campo === "hora_salida") {
        valor = valor.slice(0, 5);
      }
      valores[campo] = valor;
    });
    Object.entries(valores).forEach(([campo, valor]) => {
      dom.form.elements[campo].value = valor;
    });

    document.getElementById("programacionId").value = String(programacion.id);
    dom.formTitulo.textContent = `Reprogramar viaje #${programacion.id}`;
    dom.guardarBtn.textContent = "Actualizar programación";
    // En edición se permite conservar una fecha de salida pasada (el backend
    // solo rechaza fechas nuevas anteriores a hoy).
    dom.form.elements["fecha_salida"].min = "";
    actualizarFechaMinimaLlegada();
    actualizarAyudas();
    UI.limpiarMensaje(dom.formMessage);
    dom.panel.hidden = false;
    dom.panel.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    UI.mostrarMensaje(
      dom.pageMessage,
      error.message || "No fue posible cargar la programación.",
      "error"
    );
  }
}

/**
 * El catálogo solo trae recursos disponibles. Si la programación existente
 * usa otro, se agrega una opción "actual" para no perder el valor al editar.
 */
function asegurarOpcionActual(select, id, item, etiqueta, tipo) {
  const valor = String(id || "");
  if (!valor) {
    return;
  }

  if (Array.from(select.options).some((option) => option.value === valor)) {
    return;
  }

  const option = document.createElement("option");
  option.value = valor;
  option.textContent = item ? `${etiqueta(item)} (actual)` : `${tipo} #${valor} (actual)`;
  option.dataset.actual = "true";
  select.appendChild(option);
}

function actualizarFechaMinimaLlegada() {
  const salida = dom.form.elements["fecha_salida"].value;
  dom.form.elements["fecha_estimada_llegada"].min = salida || "";
}

function actualizarAyudas() {
  const conductor = catalogos.conductores.get(Number(dom.form.elements["conductor_id"].value));
  const vehiculo = catalogos.vehiculos.get(Number(dom.form.elements["vehiculo_id"].value));
  const ruta = catalogos.rutas.get(Number(dom.form.elements["ruta_id"].value));

  document.getElementById("conductorInfo").textContent = conductor
    ? `Licencia ${conductor.numero_licencia || "—"} · Tel. ${conductor.telefono || "—"}`
    : "";
  document.getElementById("vehiculoInfo").textContent = vehiculo
    ? `Capacidad ${UI.numero(vehiculo.capacidad_carga, 2)} t · ${vehiculo.marca || ""} ${vehiculo.modelo || ""}`.trim()
    : "";
  document.getElementById("rutaInfo").textContent = ruta
    ? `${UI.numero(ruta.distancia, 2)} km · ${ruta.tiempo_estimado || "—"}`
    : "";
}

function limpiarAyudas() {
  ["conductorInfo", "vehiculoInfo", "rutaInfo"].forEach((id) => {
    document.getElementById(id).textContent = "";
  });
}

function cerrarFormulario() {
  dom.panel.hidden = true;
  dom.form.reset();
  limpiarAyudas();
  UI.limpiarMensaje(dom.formMessage);
}

/** Crea o reprograma según haya o no ID en el formulario. */
async function guardarProgramacion(event) {
  event.preventDefault();

  const id = document.getElementById("programacionId").value;
  const datos = {};
  CAMPOS_PROGRAMACION.forEach((campo) => {
    datos[campo] = String(dom.form.elements[campo].value).trim();
  });

  ["conductor_id", "vehiculo_id", "ruta_id"].forEach((campo) => {
    const select = dom.form.elements[campo];
    if (select.selectedIndex > 0 && select.options[select.selectedIndex].disabled) {
      datos[campo] = "";
    }
  });

  const errores = validarProgramacion(datos, !id);
  if (errores.length > 0) {
    UI.mostrarMensaje(dom.formMessage, errores.join(" "), "error");
    return;
  }

  const boton = dom.guardarBtn;
  boton.disabled = true;

  try {
    if (id) {
      await Api.programaciones.reprogramar(id, datos);
    } else {
      await Api.programaciones.crear(datos);
    }

    cerrarFormulario();
    UI.mostrarMensaje(
      dom.pageMessage,
      id ? "Programación actualizada correctamente." : "Viaje programado correctamente.",
      "success"
    );
    await cargarProgramaciones(false);
  } catch (error) {
    UI.mostrarMensaje(
      dom.formMessage,
      error.message || "No fue posible guardar la programación.",
      "error"
    );
  } finally {
    boton.disabled = false;
  }
}

/** Cancela una programación en estado programado o retrasado. */
async function cancelarProgramacion(id) {
  if (!UI.confirmar(`¿Cancelar la programación #${id}? Esta acción conserva el historial.`)) {
    return;
  }

  try {
    await Api.programaciones.cancelar(id);
    UI.mostrarMensaje(dom.pageMessage, `Programación #${id} cancelada.`, "success");
  } catch (error) {
    UI.mostrarMensaje(
      dom.pageMessage,
      error.message || "No fue posible cancelar la programación.",
      "error"
    );
  } finally {
    await cargarProgramaciones(false);
  }
}

/** Validación en cliente equivalente a las reglas de ProgramacionesController. */
function validarProgramacion(datos, esNuevo) {
  const errores = [];
  const obligatorios = [
    "conductor_id",
    "vehiculo_id",
    "ruta_id",
    "fecha_salida",
    "hora_salida",
    "fecha_estimada_llegada",
  ];

  obligatorios.forEach((campo) => {
    if (!datos[campo]) {
      errores.push(`El campo ${campo.replace(/_/g, " ")} es obligatorio.`);
    }
  });

  ["conductor_id", "vehiculo_id", "ruta_id"].forEach((campo) => {
    if (datos[campo] && !/^\d+$/.test(datos[campo])) {
      errores.push(`El campo ${campo.replace(/_/g, " ")} no es válido.`);
    }
  });

  ["fecha_salida", "fecha_estimada_llegada"].forEach((campo) => {
    if (datos[campo] && !/^\d{4}-\d{2}-\d{2}$/.test(datos[campo])) {
      errores.push(`El campo ${campo.replace(/_/g, " ")} no es válido.`);
    }
  });

  if (esNuevo && datos.fecha_salida && datos.fecha_salida < UI.hoyISO()) {
    errores.push("La fecha de salida no puede ser anterior a hoy.");
  }

  if (
    datos.fecha_salida &&
    datos.fecha_estimada_llegada &&
    datos.fecha_estimada_llegada < datos.fecha_salida
  ) {
    errores.push("La llegada estimada no puede ser anterior a la salida.");
  }

  if (datos.hora_salida && !/^([01]\d|2[0-3]):[0-5]\d$/.test(datos.hora_salida)) {
    errores.push("Hora de salida no válida: use HH:MM.");
  }

  return errores;
}
