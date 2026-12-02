// Configuración central de los microservicios.
//
// El host se toma del que sirve el frontend para que funcione igual en
// 127.0.0.1, en localhost o desde la IP de otro equipo de la red. Se puede
// forzar con window.LOGITRANS_API_HOST antes de cargar este script.
function resolveApiHost() {
  if (window.LOGITRANS_API_HOST) {
    return window.LOGITRANS_API_HOST;
  }

  const host = window.location.hostname;
  if (!host || host === "localhost") {
    return "127.0.0.1";
  }

  return host;
}

const API_HOST = resolveApiHost();

const API = {
  auth: `http://${API_HOST}:8001`,
  conductores: `http://${API_HOST}:8002`,
  vehiculos: `http://${API_HOST}:8003`,
  rutas: `http://${API_HOST}:8004`,
  viajes: `http://${API_HOST}:8005`,
};

/**
 * Realiza una petición JSON a un microservicio.
 *
 * @param {string} base   URL base del microservicio (API.auth, API.rutas, ...).
 * @param {string} path   Ruta del endpoint, por ejemplo "/conductores".
 * @param {object} options method, body y auth.
 */
async function apiRequest(base, path, { method = "GET", body = null, auth = true } = {}) {
  const headers = { Accept: "application/json" };

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  if (auth && Session.getToken()) {
    headers["Authorization"] = `Bearer ${Session.getToken()}`;
  }

  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    console.warn("Respuesta sin JSON:", error);
  }

  if (response.status === 401) {
    // En la página de login solo se limpia la sesión; en el resto se redirige.
    Session.handleUnauthorized();
  }

  if (!response.ok) {
    throw new Error((data && data.message) || `Error ${response.status}`);
  }

  return data;
}

/** Convierte filtros en query string, omitiendo los valores vacíos. */
function buildQuery(filtros = {}) {
  const params = new URLSearchParams();

  Object.entries(filtros).forEach(([clave, valor]) => {
    const texto = String(valor == null ? "" : valor).trim();
    if (texto !== "") {
      params.set(clave, texto);
    }
  });

  const query = params.toString();
  return query ? `?${query}` : "";
}

/**
 * Contratos de los recursos usados por el frontend (Día 7).
 * Las páginas no repiten la URL base ni el verbo HTTP: solo llaman a estos
 * métodos. apiRequest sigue siendo la única función que hace fetch.
 */
const Api = {
  auth: {
    login(credenciales) {
      return apiRequest(API.auth, "/login", {
        method: "POST",
        auth: false,
        body: credenciales,
      });
    },
    validate() {
      return apiRequest(API.auth, "/validate");
    },
    logout() {
      return apiRequest(API.auth, "/logout", { method: "POST" });
    },
  },

  conductores: {
    listar(filtros = {}) {
      return apiRequest(API.conductores, `/conductores${buildQuery(filtros)}`);
    },
    obtener(id) {
      return apiRequest(API.conductores, `/conductores/${id}`);
    },
    crear(datos) {
      return apiRequest(API.conductores, "/conductores", { method: "POST", body: datos });
    },
    actualizar(id, datos) {
      return apiRequest(API.conductores, `/conductores/${id}`, { method: "PUT", body: datos });
    },
    cambiarEstado(id, estado) {
      return apiRequest(API.conductores, `/conductores/${id}/estado`, {
        method: "PATCH",
        body: { estado },
      });
    },
    eliminar(id) {
      return apiRequest(API.conductores, `/conductores/${id}`, { method: "DELETE" });
    },
  },

  vehiculos: {
    listar(filtros = {}) {
      return apiRequest(API.vehiculos, `/vehiculos${buildQuery(filtros)}`);
    },
    obtener(id) {
      return apiRequest(API.vehiculos, `/vehiculos/${id}`);
    },
    crear(datos) {
      return apiRequest(API.vehiculos, "/vehiculos", { method: "POST", body: datos });
    },
    actualizar(id, datos) {
      return apiRequest(API.vehiculos, `/vehiculos/${id}`, { method: "PUT", body: datos });
    },
    cambiarEstado(id, estado) {
      return apiRequest(API.vehiculos, `/vehiculos/${id}/estado`, {
        method: "PATCH",
        body: { estado },
      });
    },
    eliminar(id) {
      return apiRequest(API.vehiculos, `/vehiculos/${id}`, { method: "DELETE" });
    },
  },

  rutas: {
    listar(filtros = {}) {
      return apiRequest(API.rutas, `/rutas${buildQuery(filtros)}`);
    },
    buscar(filtros = {}) {
      return apiRequest(API.rutas, `/rutas/buscar${buildQuery(filtros)}`);
    },
    porCiudad(ciudad) {
      return apiRequest(API.rutas, `/rutas/ciudad/${encodeURIComponent(ciudad)}`);
    },
    tiempos() {
      return apiRequest(API.rutas, "/rutas/tiempos");
    },
    obtener(id) {
      return apiRequest(API.rutas, `/rutas/${id}`);
    },
    crear(datos) {
      return apiRequest(API.rutas, "/rutas", { method: "POST", body: datos });
    },
    actualizar(id, datos) {
      return apiRequest(API.rutas, `/rutas/${id}`, { method: "PUT", body: datos });
    },
    eliminar(id) {
      return apiRequest(API.rutas, `/rutas/${id}`, { method: "DELETE" });
    },
  },

  /** Programación de viajes (Día 11): la gestiona ms-rutas, puerto 8004. */
  programaciones: {
    listar(filtros = {}) {
      return apiRequest(API.rutas, `/programaciones${buildQuery(filtros)}`);
    },
    obtener(id) {
      return apiRequest(API.rutas, `/programaciones/${id}`);
    },
    crear(datos) {
      return apiRequest(API.rutas, "/programaciones", { method: "POST", body: datos });
    },
    reprogramar(id, datos) {
      return apiRequest(API.rutas, `/programaciones/${id}`, { method: "PUT", body: datos });
    },
    cancelar(id) {
      return apiRequest(API.rutas, `/programaciones/${id}`, {
        method: "PATCH",
        body: { estado: "cancelado" },
      });
    },
  },

  /** Viajes, estados y seguimiento (Día 13): los gestiona ms-viajes, puerto 8005. */
  viajes: {
    listar(filtros = {}) {
      return apiRequest(API.viajes, `/viajes${buildQuery(filtros)}`);
    },
    obtener(id) {
      return apiRequest(API.viajes, `/viajes/${id}`);
    },
    historial(id) {
      return apiRequest(API.viajes, `/viajes/${id}/historial`);
    },
    iniciar(id) {
      return apiRequest(API.viajes, `/viajes/${id}/iniciar`, { method: "POST" });
    },
    cambiarEstado(id, estado) {
      return apiRequest(API.viajes, `/viajes/${id}/estado`, {
        method: "PATCH",
        body: { estado },
      });
    },
    registrarNovedad(id, datos) {
      return apiRequest(API.viajes, `/viajes/${id}/novedades`, {
        method: "POST",
        body: datos,
      });
    },
    finalizar(id) {
      return apiRequest(API.viajes, `/viajes/${id}/finalizar`, { method: "POST" });
    },
    seguimientos(filtros = {}) {
      return apiRequest(API.viajes, `/seguimientos${buildQuery(filtros)}`);
    },
  },
};
