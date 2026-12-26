/**
 * app.js — Lógica principal de SIVEN Admin PWA (Android + iPhone + Web).
 * Conectado directamente al esquema multisucursal de Supabase usado por SIVEN V3.
 */

const GIROS_ABARROTES = new Set([
  "Abarrotes",
  "Carnicería / Cremería / Frutería",
  "Licorería / Vinatería"
]);

const GIROS_OTROS = new Set([
  "Gimnasio",
  "Restaurante",
  "Local de Comida",
  "Papelería",
  "Refaccionaria / Taller",
  "Óptica",
  "Veterinaria / Pet Shop",
  "Veterinaria / Tienda de Mascotas",
  "Electrónica / Celulares",
  "Tienda de Ropa",
  "Ropa / Calzado / Zapatería",
  "Estética / Barbería",
  "Estética / Barbería / Spa",
  "Lavandería / Tintorería",
  "Mueblería / Línea Blanca"
]);

const state = {
  loginRole: "admin", // "admin" | "empleado"
  manualServerVisible: false,
  manualAdminEmailVisible: false,
  manualEmpUserVisible: false,
  authMode: "auth",
  activeTab: "resumen",
  selectedSucursalId: 0,
  reqSeqVentas: 0,
  reqSeqAll: 0,
  sucursales: [],
  ventas: [],
  cortes: [],
  inventario: [],
  invPageRows: [],
  invPage: 0,
  invTotalRows: null,
  invTotalCatalogCount: null,
  invAgotadosCount: null,
  invSummaryRpc: null,
  invSearchTimer: null,
  invReqSeq: 0,
  farmaciaInvCache: [],
  abarrotesInvCache: [],
  clientes: [],
  empleados: [],
  traspasos: [],
  expedientes: [],
  recetas: [],
  gymDatos: [],
  restDatos: [],
  papDatos: [],
  girosDatos: [],
  waConvs: [],
  conteos: [],
  activeConteo: null,
  conteoVivoRows: [],
  conteoVivoInvMap: {},
  conteoFotoCache: {},
  resurtidoRows: [],
  resurtidoInvMap: {},
  resurtidoTimer: null,
  resPickItem: null,
  cvPage: 0,
  resPage: 0,
  abPage: 0,
  farmPage: 0,
  scanCandCode: "",
  scanCandHits: 0,
  scanCandAt: 0,
  manualCodeCallback: null,
  resurtidoPendingRemoveCode: "",
  pendingMarkColaRowIds: [],
  liveConteoTimer: null,
  liveTimer: null,
  deferredInstallPrompt: null,
  scannerStream: null,
  scannerLoopId: null,
  scannerBoostId: null,
  scannerHtml5Qr: null,
  scannerBusy: false,
  scannerTarget: "inv_search",
  rebalanceoRows: [],
  invBajoCache: null,
  activeWaChat: null
};

const INV_PAGE_SIZE = 20;
const INV_COLS_SELECT = "id,sucursal_id,codigo_barras,clave_alterna,nombre,es_servicio,es_granel,requiere_receta,aplica_iva,tasa_iva,categoria,departamento,unidad_compra,unidad_venta,factor,clave_sat,precio_compra,precio_compra_neto,precio_venta,precio_venta_2,precio_venta_3,precio_venta_4,utilidad_1,mayoreo_2,mayoreo_3,mayoreo_4,existencia,stock_minimo,stock_maximo,localizacion,eliminado,datos_extendidos";

const PERFILES_GIRO_PWA = {
  "Página Base": {
    "categorias": [
      "SIN DEFINIR",
      "FERRETERÍA",
      "HERRAMIENTAS",
      "PLOMERÍA",
      "ELECTRICIDAD",
      "PINTURAS",
      "CONSTRUCCIÓN",
      "TORNILLERÍA",
      "ADHESIVOS",
      "JARDINERÍA",
      "CERRAJERÍA",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "GENERAL",
      "MOSTRADOR",
      "ALMACÉN",
      "CONSTRUCCIÓN",
      "HERRAMIENTAS",
      "PLOMERÍA",
      "ELÉCTRICO"
    ],
    "unidades": [
      "PZA",
      "KG",
      "MTR",
      "LT",
      "CAJA",
      "PAQ",
      "BULTO",
      "JGO",
      "ROLLO",
      "SERV"
    ]
  },
  "Abarrotes": {
    "categorias": [
      "SIN DEFINIR",
      "ABARROTES",
      "BEBIDAS",
      "BOTANAS",
      "LÁCTEOS",
      "FRUTAS Y VERDURAS",
      "CARNICERÍA / SALCHICHONERÍA",
      "PANADERÍA",
      "LIMPIEZA",
      "HIGIENE PERSONAL",
      "MASCOTAS",
      "CONGELADOS",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "ABARROTES",
      "PERECEDEROS",
      "REFRIGERADOS",
      "BEBIDAS",
      "LIMPIEZA",
      "CAJA / MOSTRADOR",
      "ALMACÉN"
    ],
    "unidades": [
      "PZA",
      "KG",
      "GR",
      "LT",
      "ML",
      "CAJA",
      "PAQ",
      "CHAROLA",
      "BOTELLA",
      "SERV"
    ]
  },
  "Farmacia": {
    "categorias": [
      "SIN DEFINIR",
      "MEDICAMENTOS",
      "ANTIBIÓTICOS",
      "CONTROLADOS",
      "ANALGÉSICOS",
      "VITAMINAS Y SUPLEMENTOS",
      "MATERIAL DE CURACIÓN",
      "DERMATOLOGÍA",
      "HIGIENE PERSONAL",
      "BEBÉS",
      "ORTOPEDIA",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "PATENTE",
      "GENÉRICOS",
      "OTC / LIBRE VENTA",
      "CONTROLADOS",
      "CURACIÓN",
      "PERFUMERÍA",
      "CONSULTORIO"
    ],
    "unidades": [
      "CAJA",
      "PZA",
      "FCO",
      "TUBO",
      "SOBRE",
      "BLISTER",
      "PAQ",
      "ML",
      "SERV"
    ]
  },
  "Refaccionaria / Taller": {
    "categorias": [
      "SIN DEFINIR",
      "FRENOS Y BALATAS",
      "SUSPENSIÓN Y DIRECCIÓN",
      "MOTOR Y AFINACIÓN",
      "ACEITES Y LUBRICANTES",
      "FILTROS",
      "ELÉCTRICO Y BATERÍAS",
      "BANDAS Y MANGUERAS",
      "ILUMINACIÓN",
      "LLANTAS",
      "MANO DE OBRA / TALLER",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "AUTOPARTES",
      "LUBRICANTES",
      "ELÉCTRICO",
      "BATERÍAS",
      "TALLER MECÁNICO",
      "MOSTRADOR",
      "ALMACÉN"
    ],
    "unidades": [
      "PZA",
      "JGO",
      "KIT",
      "LT",
      "GAL",
      "GARRAFA",
      "CAJA",
      "PAR",
      "SERV"
    ]
  },
  "Tienda de Ropa": {
    "categorias": [
      "SIN DEFINIR",
      "PLAYERAS Y BLUSAS",
      "PANTALONES Y JEANS",
      "VESTIDOS",
      "CHAMARRAS Y SUDADERAS",
      "CALZADO",
      "ROPA INTERIOR",
      "DEPORTIVO",
      "ACCESORIOS Y BOLSAS",
      "INFANTIL",
      "TEMPORADA"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "DAMA",
      "CABALLERO",
      "INFANTIL",
      "UNISEX",
      "CALZADO",
      "ACCESORIOS",
      "LIQUIDACIÓN"
    ],
    "unidades": [
      "PZA",
      "PAR",
      "JGO",
      "PAQ",
      "DOC",
      "SERV"
    ]
  },
  "Electrónica / Celulares": {
    "categorias": [
      "SIN DEFINIR",
      "CELULARES",
      "ACCESORIOS CELULAR",
      "FUNDAS Y MICAS",
      "CÓMPUTO",
      "CABLES Y CARGADORES",
      "AUDIO",
      "REFACCIONES",
      "REPARACIONES / TALLER",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "TELEFONÍA",
      "ELECTRÓNICA",
      "ACCESORIOS",
      "CÓMPUTO",
      "MOSTRADOR",
      "TALLER TÉCNICO"
    ],
    "unidades": [
      "PZA",
      "PAQ",
      "CAJA",
      "JGO",
      "MTR",
      "SERV"
    ]
  },
  "Papelería": {
    "categorias": [
      "SIN DEFINIR",
      "CUADERNOS Y LIBRETAS",
      "ESCRITURA Y COLORES",
      "PAPELES Y CARTULINAS",
      "ÚTILES ESCOLARES",
      "OFICINA Y ARCHIVO",
      "MANUALIDADES Y ARTE",
      "MOCHILAS Y LONCHERAS",
      "COPIAS E IMPRESIÓN",
      "ENGARGOLADO Y ENMICADO",
      "MONOGRAFÍAS Y MAPAS",
      "REGALOS Y ENVOLTURAS",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "ESCOLAR",
      "OFICINA",
      "COPIADO E IMPRESIÓN",
      "PAPELES SUELTOS",
      "MANUALIDADES",
      "REGALOS",
      "MOSTRADOR"
    ],
    "unidades": [
      "PZA",
      "PAQ",
      "CAJA",
      "HOJA",
      "PLIEGO",
      "BLOCK",
      "JGO",
      "ROLLO",
      "SERV"
    ]
  },
  "Restaurante": {
    "categorias": [
      "SIN DEFINIR",
      "ENTRADAS",
      "PLATILLOS FUERTES",
      "ANTOJITOS",
      "TACOS Y TORTAS",
      "DESAYUNOS",
      "ENSALADAS Y SOPAS",
      "BEBIDAS FRÍAS",
      "CAFETERÍA",
      "BARRA / CÓCTELES",
      "POSTRES",
      "COMBOS",
      "EXTRAS / GUARNICIONES",
      "INSUMOS COCINA"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "COCINA",
      "BARRA / BEBIDAS",
      "PLANCHA / PARRILLA",
      "POSTRES",
      "PARA LLEVAR",
      "DOMICILIO",
      "INSUMOS"
    ],
    "unidades": [
      "ORD",
      "PZA",
      "VASO",
      "LT",
      "KG",
      "GR",
      "PORC",
      "COMBO",
      "SERV"
    ]
  },
  "Gimnasio": {
    "categorias": [
      "SIN DEFINIR",
      "MEMBRESÍAS",
      "VISITAS Y PASES",
      "CLASES GRUPALES",
      "SUPLEMENTOS",
      "PROTEÍNAS",
      "PRE-ENTRENO",
      "BEBIDAS ENERGÉTICAS",
      "AGUA E HIDRATACIÓN",
      "SNACKS SALUDABLES",
      "ROPA DEPORTIVA",
      "ACCESORIOS GYM",
      "LOCKERS",
      "SERVICIOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "RECEPCIÓN",
      "BARRA FITNESS",
      "SUPLEMENTACIÓN",
      "TIENDA DEPORTIVA",
      "CLASES",
      "ENTRENAMIENTO"
    ],
    "unidades": [
      "SERV",
      "PZA",
      "SCOOP",
      "BOTELLA",
      "BOTE",
      "SOBRE",
      "PAQ",
      "MES",
      "VISITA"
    ]
  },
  "Óptica": {
    "categorias": [
      "SIN DEFINIR",
      "ARMAZONES OFTÁLMICOS",
      "LENTES SOLARES",
      "MICAS MONOFOCALES",
      "MICAS BIFOCALES / PROGRESIVOS",
      "LENTES DE CONTACTO",
      "SOLUCIONES Y GOTAS",
      "ESTUCHES Y MICROFIBRAS",
      "REPARACIONES",
      "EXAMEN VISUAL"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "ARMAZONES",
      "LABORATORIO",
      "CONTACTOLOGÍA",
      "SOLARES",
      "ACCESORIOS",
      "CONSULTORIO"
    ],
    "unidades": [
      "PZA",
      "PAR",
      "CAJA",
      "FCO",
      "JGO",
      "SERV"
    ]
  },
  "Veterinaria / Pet Shop": {
    "categorias": [
      "SIN DEFINIR",
      "ALIMENTO PERRO",
      "ALIMENTO GATO",
      "MEDICAMENTOS VET",
      "VACUNAS Y DESPARASITANTES",
      "ESTÉTICA Y BAÑO",
      "ACCESORIOS Y CORREAS",
      "JUGUETES MASCOTAS",
      "HIGIENE Y ARENA",
      "CONSULTAS / PENSIÓN"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "PET SHOP",
      "ALIMENTOS",
      "FARMACIA VET",
      "CONSULTORIO",
      "ESTÉTICA CANINA"
    ],
    "unidades": [
      "PZA",
      "KG",
      "BULTO",
      "DOSIS",
      "CAJA",
      "FCO",
      "PAQ",
      "SERV"
    ]
  },
  "Carnicería / Cremería / Frutería": {
    "categorias": [
      "SIN DEFINIR",
      "CORTES DE RES",
      "CARNE DE CERDO",
      "POLLO Y AVES",
      "EMBUTIDOS Y SALCHICHONERÍA",
      "QUESOS Y CREMA",
      "LÁCTEOS",
      "FRUTAS",
      "VERDURAS",
      "CHILES SECOS Y SEMILLAS",
      "COMPLEMENTOS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "CARNICERÍA",
      "CREMERÍA",
      "SALCHICHONERÍA",
      "FRUTERÍA",
      "VERDULERÍA",
      "CONGELADOS"
    ],
    "unidades": [
      "KG",
      "GR",
      "PZA",
      "CHAROLA",
      "PAQ",
      "LT",
      "MANOJO",
      "CAJA"
    ]
  },
  "Mueblería / Línea Blanca": {
    "categorias": [
      "SIN DEFINIR",
      "SALAS",
      "COMEDORES",
      "RECÁMARAS",
      "COLCHONES",
      "COCINAS",
      "REFRIGERADORES",
      "LAVADORAS Y ESTUFAS",
      "ELECTRODOMÉSTICOS",
      "BLANCOS Y DECORACIÓN",
      "FLETES Y ENTREGAS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "MUEBLES",
      "LÍNEA BLANCA",
      "COLCHONERÍA",
      "ELECTRODOMÉSTICOS",
      "BODEGA",
      "ENTREGAS"
    ],
    "unidades": [
      "PZA",
      "JGO",
      "SET",
      "CAJA",
      "SERV"
    ]
  },
  "Licorería / Vinatería": {
    "categorias": [
      "SIN DEFINIR",
      "CERVEZAS",
      "TEQUILA Y MEZCAL",
      "WHISKY Y BRANDY",
      "RON Y VODKA",
      "VINOS DE MESA",
      "MEZCLADORES Y REFRESCOS",
      "HIELO",
      "BOTANAS Y DESECHABLES",
      "COMBOS DE FIESTA"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "CERVECERÍA",
      "VINOS Y LICORES",
      "CUARTO FRÍO",
      "BOTANAS",
      "MAYOREO"
    ],
    "unidades": [
      "BOTELLA",
      "LATA",
      "SIX",
      "DOCE",
      "CARTÓN",
      "CHAROLA",
      "CAJA",
      "BOLSA",
      "PZA"
    ]
  },
  "Estética / Barbería / Spa": {
    "categorias": [
      "SIN DEFINIR",
      "CORTES Y BARBERÍA",
      "TINTES Y COLORIMETRÍA",
      "PEINADOS Y TRATAMIENTOS",
      "UÑAS Y MANICURE",
      "SPA Y MASAJES",
      "COSMÉTICOS",
      "SHAMPOO Y CUIDADO CAPILAR",
      "PAQUETES"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "SERVICIOS",
      "BARBERÍA",
      "ESTÉTICA",
      "SPA",
      "PRODUCTOS VENTA"
    ],
    "unidades": [
      "SERV",
      "PZA",
      "FCO",
      "TUBO",
      "SESIÓN",
      "PAQ"
    ]
  },
  "Lavandería / Tintorería": {
    "categorias": [
      "SIN DEFINIR",
      "LAVADO POR KILO",
      "PLANCHADO",
      "TINTORERÍA",
      "EDREDONES Y COBERTORES",
      "TENIS Y CALZADO",
      "DETERGENTES Y BOLSAS",
      "SERVICIOS EXPRESS"
    ],
    "departamentos": [
      "SIN DEFINIR",
      "LAVANDERÍA",
      "TINTORERÍA",
      "PLANCHADURÍA",
      "INSUMOS",
      "MOSTRADOR"
    ],
    "unidades": [
      "KG",
      "PZA",
      "DOC",
      "JGO",
      "PAR",
      "SERV"
    ]
  }
};


// ==================== UTILIDADES ====================
const $ = (id) => document.getElementById(id);

function esc(txt) {
  return String(txt == null ? "" : txt)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeIlikeExact(txt) {
  return String(txt == null ? "" : txt)
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
}

function money(val) {
  const n = Number(val || 0);
  return "$" + n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function nowISOFull() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${todayISO()} ${hh}:${mm}:${ss}`;
}

function parseDateOnly(txt) {
  const s = String(txt || "").trim();
  if (!s) return null;
  const m1 = s.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (m1) return new Date(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const m2 = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m2) return new Date(Number(m2[3]), Number(m2[2]) - 1, Number(m2[1]));
  return null;
}

function daysUntil(dateObj) {
  if (!dateObj) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((dateObj - today) / 86400000);
}

function safeJsonParse(raw, fallback) {
  if (raw && typeof raw === "object") return raw;
  try {
    return JSON.parse(raw || "");
  } catch (_e) {
    return fallback;
  }
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add("hidden"), 3000);
}

function sucursalMap() {
  const map = {};
  for (const s of state.sucursales) {
    map[Number(s.id)] = s;
  }
  return map;
}

function sucursalName(sid) {
  const s = sucursalMap()[Number(sid)];
  return s ? s.nombre : `Sucursal #${sid}`;
}

function sucursalGiro(sid) {
  const s = sucursalMap()[Number(sid)];
  return (s && s.tipo_pagina) || "Página Base";
}

function clasificarCaducidad(datosExtendidos) {
  const ext = safeJsonParse(datosExtendidos, {});
  const fechaStr = String(ext.fecha_caducidad || ext.caducidad || "").trim();
  const lote = String(ext.lote_actual || ext.lote || "—").trim() || "—";
  const dt = parseDateOnly(fechaStr);
  if (!dt) return { estatus: "SIN_FECHA", dias: null, fecha: "—", lote };
  const dias = daysUntil(dt);
  let estatus = "VIGENTE";
  if (dias < 0) estatus = "CADUCADO";
  else if (dias <= 30) estatus = "PROX_30";
  else if (dias <= 90) estatus = "PROX_90";
  return { estatus, dias, fecha: fechaStr, lote };
}

// ==================== PWA INSTALL & SERVICE WORKER ====================
function initPWA() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (isStandalone) return;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const triggerInstall = async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    $("install-banner").classList.add("hidden");
    $("emp-install-banner").classList.add("hidden");
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    $("install-banner-text").textContent = "📲 Instala SIVEN Móvil como App en tu Android.";
    $("btn-install-pwa").classList.remove("hidden");
    $("install-banner").classList.remove("hidden");
    $("emp-install-text").textContent = "📲 Instala SIVEN Móvil como App para escanear más rápido.";
    $("btn-emp-install-pwa").classList.remove("hidden");
    $("emp-install-banner").classList.remove("hidden");
  });

  if (isIOS && !localStorage.getItem("siven_ios_banner_closed")) {
    const iosMsg = "📲 En iPhone: toca <b>Compartir (⬆)</b> en Safari y elige <b>Agregar a pantalla de inicio</b>.";
    $("install-banner-text").innerHTML = iosMsg;
    $("install-banner").classList.remove("hidden");
    $("emp-install-text").innerHTML = iosMsg;
    $("emp-install-banner").classList.remove("hidden");
  }

  $("btn-install-pwa").addEventListener("click", triggerInstall);
  $("btn-emp-install-pwa").addEventListener("click", triggerInstall);

  const dismissInstall = () => {
    localStorage.setItem("siven_ios_banner_closed", "1");
    $("install-banner").classList.add("hidden");
    $("emp-install-banner").classList.add("hidden");
  };
  $("btn-dismiss-install").addEventListener("click", dismissInstall);
  $("btn-emp-dismiss-install").addEventListener("click", dismissInstall);
}

// ==================== LOGIN Y SESIÓN (ADMIN Y EMPLEADO) ====================
function updateLinkedBusinessUI() {
  const linked = window.sivenClient.hasServerLinked();
  const box = $("linked-business-box");
  if (linked) {
    const biz = (window.sivenClient.businessName || "").trim();
    const suc = (window.sivenClient.savedBranchName || "").trim();
    const isEmp = state.loginRole === "empleado";
    const titulo = isEmp ? (suc || biz || "Sucursal SIVEN") : (biz || suc || "Sucursal SIVEN");
    let subtitulo = "🟢 Sucursal conectada";
    if (isEmp && biz && suc && biz.toLowerCase() !== suc.toLowerCase()) {
      subtitulo = `🟢 Conectado · ${biz}`;
    } else if (!isEmp && suc && biz && biz.toLowerCase() !== suc.toLowerCase()) {
      subtitulo = `🟢 Sucursal conectada: ${suc}`;
    }
    $("linked-business-name").textContent = `🏢 ${titulo}`;
    $("linked-business-host").textContent = subtitulo;
    box.classList.remove("hidden");
  } else {
    box.classList.add("hidden");
  }

  const showManualFields = !linked || state.manualServerVisible;
  $("supabase-fields-box").classList.toggle("hidden", !showManualFields);
  $("inp-sb-url").required = showManualFields;
  $("inp-sb-key").required = showManualFields;
  $("btn-toggle-manual-server").textContent = state.manualServerVisible
    ? "▲ Ocultar configuración manual"
    : "⚙ Editar servidor manualmente";
}

function updateSavedCredentialsUI() {
  const isAdmin = state.loginRole === "admin";
  const isAuth = state.authMode === "auth";

  const savedEmail = (window.sivenClient.savedAdminEmail || "").trim();
  const useSavedEmail = Boolean(savedEmail) && !state.manualAdminEmailVisible;
  if ($("saved-admin-box")) {
    $("saved-admin-email-txt").textContent = savedEmail;
    $("saved-admin-box").classList.toggle("hidden", !(isAdmin && isAuth && useSavedEmail));
  }
  if ($("admin-email-field")) {
    const showEmailInput = isAdmin && isAuth && !useSavedEmail;
    $("admin-email-field").classList.toggle("hidden", !showEmailInput);
    $("inp-email").required = showEmailInput;
  }

  const savedEmp = (window.sivenClient.savedEmpUser || "").trim();
  const useSavedEmp = Boolean(savedEmp) && !state.manualEmpUserVisible;
  if ($("saved-emp-box")) {
    $("saved-emp-user-txt").textContent = savedEmp;
    $("saved-emp-box").classList.toggle("hidden", !(!isAdmin && useSavedEmp));
  }
  if ($("emp-user-field")) {
    const showEmpInput = !isAdmin && !useSavedEmp;
    $("emp-user-field").classList.toggle("hidden", !showEmpInput);
    $("inp-emp-user").required = showEmpInput;
  }
}

function setLoginRole(role) {
  state.loginRole = role;
  state.authMode = "auth";
  const isAdmin = role === "admin";
  $("btn-role-admin").classList.toggle("active", isAdmin);
  $("btn-role-emp").classList.toggle("active", !isAdmin);
  $("emp-credentials-box").classList.toggle("hidden", isAdmin);

  updateLinkedBusinessUI();

  if (isAdmin) {
    $("inp-emp-user").required = false;
    $("inp-emp-pass").required = false;
    $("auth-credentials-box").classList.remove("hidden");
    $("inp-password").required = true;
    updateSavedCredentialsUI();
    const hasSavedEmail = Boolean(window.sivenClient.savedAdminEmail) && !state.manualAdminEmailVisible;
    $("login-hint").innerHTML =
      hasSavedEmail && window.sivenClient.hasServerLinked()
        ? "🔐 <b>Acceso rápido:</b> tu servidor y correo ya están guardados; solo escribe tu contraseña. Si cambiaste tu correo o contraseña, toca <b>Cambiar</b>."
        : "Usa tu correo y contraseña de Administrador de SIVEN. Al entrar se recordarán para pedirte solo la contraseña.";
    $("btn-login-submit").textContent = "👑 Entrar al Panel Ejecutivo";
  } else {
    $("auth-credentials-box").classList.add("hidden");
    $("inp-email").required = false;
    $("inp-password").required = false;
    $("inp-emp-pass").required = true;
    updateSavedCredentialsUI();
    const hasSavedEmp = Boolean(window.sivenClient.savedEmpUser) && !state.manualEmpUserVisible;
    $("login-hint").innerHTML = !window.sivenClient.hasServerLinked()
      ? "📱 <b>Modo Empleado:</b> primero escanea el <b>código QR de tu negocio</b> proporcionado por tu administrador (o ingresa los datos de Supabase arriba) y luego inicia sesión."
      : hasSavedEmp
        ? "📱 <b>Acceso rápido:</b> tu negocio y usuario ya están guardados; solo escribe tu contraseña. Si cambiaron tu usuario o contraseña, toca <b>Cambiar</b>."
        : "📱 <b>Modo Empleado:</b> ingresa tu usuario y contraseña de SIVEN. Solo tendrás acceso al <b>conteo ciego de mercancía</b>.";
    $("btn-login-submit").textContent = "📱 Entrar a Conteo de Mercancía";
  }
}

function showLoginScreen(opts = {}) {
  if (window.SivenConteoMovil) window.SivenConteoMovil.close();
  $("app-shell").classList.add("hidden");
  $("employee-shell").classList.add("hidden");
  $("login-screen").classList.remove("hidden");
  $("inp-sb-url").value = window.sivenClient.url || "";
  $("inp-sb-key").value = window.sivenClient.anonKey || "";
  $("inp-email").value = window.sivenClient.savedAdminEmail || "";
  $("inp-password").value = "";
  $("inp-emp-user").value = window.sivenClient.savedEmpUser || "";
  $("inp-emp-pass").value = "";

  const targetRole = opts.role || window.sivenClient.lastRole || state.loginRole || "admin";
  setLoginRole(targetRole);

  setTimeout(() => {
    if (window.sivenClient.hasServerLinked()) {
      if (state.loginRole === "admin" && state.authMode === "auth" && window.sivenClient.savedAdminEmail && !state.manualAdminEmailVisible) {
        $("inp-password").focus();
      } else if (state.loginRole === "empleado" && window.sivenClient.savedEmpUser && !state.manualEmpUserVisible) {
        $("inp-emp-pass").focus();
      }
    }
  }, 50);
}

window.sivenForceEmpRelogin = function (msg) {
  window.sivenClient.signOut();
  state.manualEmpUserVisible = true;
  showLoginScreen({ role: "empleado" });
  const errBox = $("login-error");
  errBox.textContent = `⚠ ${msg || "Tus credenciales fueron modificadas. Verifica tu usuario y nueva contraseña."}`;
  errBox.classList.remove("hidden");
};

function showAppShell() {
  $("login-screen").classList.add("hidden");
  $("employee-shell").classList.add("hidden");
  $("app-shell").classList.remove("hidden");
  const bizSub = window.sivenClient.businessName ? `${window.sivenClient.businessName} · ` : "";
  $("hdr-user-sub").textContent = `${bizSub}${window.sivenClient.userEmail || "Administrador"}`;
  setPeriodDays(0, false);
  refreshAllData();
}

function showEmployeeShell() {
  $("login-screen").classList.add("hidden");
  $("app-shell").classList.add("hidden");
  $("employee-shell").classList.remove("hidden");
  window.SivenConteoMovil.open();
}

// ==================== CONSULTA A SUPABASE ====================
async function safeSelect(table, query) {
  try {
    const res = await window.sivenClient.select(table, query);
    return Array.isArray(res) ? res : [];
  } catch (_e) {
    return [];
  }
}

async function safeSelectAll(table, query, maxRows = 15000) {
  try {
    if (window.sivenClient && typeof window.sivenClient.selectAll === "function") {
      const res = await window.sivenClient.selectAll(table, query, maxRows, 1000, false);
      return Array.isArray(res) ? res : [];
    }
    return safeSelect(table, query);
  } catch (_e) {
    return [];
  }
}

function nextDayISO(isoDate) {
  const m = String(isoDate || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function buildVentasPeriodoQuery(sid) {
  const sucFilter = sid > 0 ? `&sucursal_id=eq.${sid}` : "";
  let fIni = ($("inp-fecha-ini") && $("inp-fecha-ini").value || "").trim();
  let fFin = ($("inp-fecha-fin") && $("inp-fecha-fin").value || "").trim();
  if (fIni && fFin && fIni > fFin) {
    const tmp = fIni;
    fIni = fFin;
    fFin = tmp;
    if ($("inp-fecha-ini")) $("inp-fecha-ini").value = fIni;
    if ($("inp-fecha-fin")) $("inp-fecha-fin").value = fFin;
  }
  const fFinNext = nextDayISO(fFin);
  const dIniParam = fIni ? `&fecha=gte.${encodeURIComponent(fIni)}` : "";
  const dFinParam = fFinNext
    ? `&fecha=lt.${encodeURIComponent(fFinNext)}`
    : (fFin ? `&fecha=lte.${encodeURIComponent(fFin + " 23:59:59")}` : "");
  return `select=*&order=id.desc${sucFilter}${dIniParam}${dFinParam}`;
}

async function refreshVentasPeriodo() {
  if (!window.sivenClient || !window.sivenClient.url) {
    renderEverything();
    return;
  }
  const sid = Number(($("sel-sucursal") && $("sel-sucursal").value) || state.selectedSucursalId || 0);
  state.selectedSucursalId = sid;
  const seqV = ++state.reqSeqVentas;
  const statusEl = $("lbl-sync-status");
  if (statusEl) statusEl.textContent = "⏳ Cargando ventas del periodo...";
  try {
    const ventas = await safeSelectAll("ventas_sucursales", buildVentasPeriodoQuery(sid), 15000);
    if (seqV !== state.reqSeqVentas) return;
    state.ventas = Array.isArray(ventas) ? ventas : [];
    renderKpisAndRanking();
    renderResumenDetalle();
    if (statusEl) {
      statusEl.textContent = `🟢 En línea · ${state.ventas.length} ticket(s) en periodo · ${new Date().toLocaleTimeString("es-MX")}`;
    }
  } catch (err) {
    if (seqV !== state.reqSeqVentas) return;
    if (statusEl) statusEl.textContent = `⚠ Error: ${err.message}`;
    renderEverything();
  }
}

async function refreshAllData() {
  const statusEl = $("lbl-sync-status");
  statusEl.textContent = "⏳ Sincronizando con Supabase...";

  const sid = Number($("sel-sucursal").value || 0);
  state.selectedSucursalId = sid;
  const seqAll = ++state.reqSeqAll;
  const seqV = ++state.reqSeqVentas;
  const sucFilter = sid > 0 ? `&sucursal_id=eq.${sid}` : "";

  try {
    const [sucs, ventas, cortes, cli, emps, trasps, waConvs, conteosRaw] = await Promise.all([
      window.sivenClient.select("sucursales", "select=id,nombre,direccion,tipo_pagina,es_matriz,activa&order=id.asc"),
      safeSelectAll("ventas_sucursales", buildVentasPeriodoQuery(sid), 15000),
      safeSelect("cortes_movimientos_sucursales", `select=*&order=id.desc&limit=400${sucFilter}`),
      safeSelect("clientes_sucursales", `select=*&eliminado=eq.false&order=nombre.asc&limit=1000${sucFilter}`),
      safeSelect("usuarios_sucursales", `select=*&eliminado=eq.false&order=sucursal_id.asc,usuario.asc${sucFilter}`),
      safeSelect("traspasos_documentos", "select=*&order=id.desc&limit=200"),
      safeSelect("whatsapp_conversaciones", `select=*&order=ultimo_mensaje_ts.desc&limit=150${sucFilter}`),
      safeSelect("giros_datos_nube", `select=*&giro=eq.COMPRAS_AUDITORIA&tipo_registro=eq.AUDITORIA&eliminado=eq.false&order=id.desc&limit=200${sucFilter}`)
    ]);

    if (seqAll !== state.reqSeqAll) return;
    state.sucursales = Array.isArray(sucs) ? sucs : [];
    if (state.sucursales.length) {
      const sucSelObj = sid > 0 ? state.sucursales.find((s) => Number(s.id) === sid) : null;
      const sucNombre = sucSelObj
        ? String(sucSelObj.nombre || "").trim()
        : state.sucursales.length === 1
          ? String(state.sucursales[0].nombre || "").trim()
          : `${state.sucursales[0].nombre} (+${state.sucursales.length - 1})`;
      let changedMeta = false;
      if (sucNombre && window.sivenClient.savedBranchName !== sucNombre) {
        window.sivenClient.savedBranchName = sucNombre;
        changedMeta = true;
      }
      if (!window.sivenClient.businessName && state.sucursales[0] && state.sucursales[0].nombre) {
        window.sivenClient.businessName = String(state.sucursales[0].nombre).trim();
        changedMeta = true;
      }
      if (changedMeta) window.sivenClient.saveToStorage();
    }
    if (seqV === state.reqSeqVentas) {
      state.ventas = ventas;
    }
    state.cortes = cortes;
    state.clientes = cli;
    state.empleados = emps;
    state.traspasos = trasps;
    state.waConvs = waConvs;
    state.conteos = conteosRaw;

    populateBranchSelectors();
    const vis = applyDynamicGiroTabs();

    // Cargar tablas de giros específicos únicamente si el giro está presente (ahorra ancho de banda)
    const extraPromises = [];
    if (vis.mostrarFarmacia) {
      extraPromises.push(
        safeSelect("expedientes_farmacia_nube", `select=*&eliminado=eq.false&limit=500${sucFilter}`).then((r) => { state.expedientes = r; }),
        safeSelect("recetas_farmacia_nube", `select=*&eliminado=eq.false&order=id.desc&limit=500${sucFilter}`).then((r) => { state.recetas = r; })
      );
    } else {
      state.expedientes = [];
      state.recetas = [];
    }

    if (vis.mostrarOtros) {
      extraPromises.push(
        safeSelect("gimnasio_datos_nube", `select=*&eliminado=eq.false&limit=400${sucFilter}`).then((r) => { state.gymDatos = r; }),
        safeSelect("restaurante_datos_nube", `select=*&eliminado=eq.false&limit=400${sucFilter}`).then((r) => { state.restDatos = r; }),
        safeSelect("papeleria_datos_nube", `select=*&eliminado=eq.false&limit=400${sucFilter}`).then((r) => { state.papDatos = r; }),
        safeSelect("giros_datos_nube", `select=*&eliminado=eq.false&limit=400${sucFilter}`).then((r) => { state.girosDatos = r; })
      );
    }
    // Cargar ÚNICAMENTE 20 productos de la tabla de inventario + resumen ultraligero de KPIs
    extraPromises.push(
      fetchInventarioCloud(0, { silent: true }),
      fetchInventarioKpiSummary()
    );
    if (extraPromises.length) await Promise.all(extraPromises);
    if (seqAll !== state.reqSeqAll) return;

    renderEverything();
    if (window.sivenCajaHistorial) window.sivenCajaHistorial.refreshActive();
    await fetchActiveCountOnly(false);
    statusEl.textContent = `🟢 En línea · Actualizado ${new Date().toLocaleTimeString("es-MX")} · ${state.sucursales.length} sucursal(es)`;
  } catch (err) {
    if (seqAll !== state.reqSeqAll) return;
    statusEl.textContent = `⚠ Error: ${err.message}`;
    toast(`Error al consultar Supabase: ${err.message}`);
  }
}

function populateBranchSelectors() {
  const sel = $("sel-sucursal");
  const prev = Number(sel.value || 0);
  sel.innerHTML = `<option value="0">🌐 Todas las Sucursales (Consolidado)</option>`;
  for (const s of state.sucursales) {
    const opt = document.createElement("option");
    opt.value = String(s.id);
    opt.textContent = `${s.id} - ${s.nombre} [${s.tipo_pagina || "Página Base"}]`;
    sel.appendChild(opt);
  }
  sel.value = state.sucursales.some((s) => Number(s.id) === prev) ? String(prev) : "0";
  state.selectedSucursalId = Number(sel.value || 0);

  // Selector de sucursal en modal de Nuevo Empleado
  const neSuc = $("ne-sucursal");
  neSuc.innerHTML = "";
  for (const s of state.sucursales) {
    const opt = document.createElement("option");
    opt.value = String(s.id);
    opt.textContent = `${s.id} - ${s.nombre}`;
    neSuc.appendChild(opt);
  }

  // Selector exclusivo por sucursal en la pestaña de Conteo de Mercancía (nunca mezcla sucursales)
  const selCv = $("sel-conteo-sucursal");
  if (selCv) {
    const prevCv = Number(selCv.value || 0);
    selCv.innerHTML = "";
    for (const s of state.sucursales) {
      const opt = document.createElement("option");
      opt.value = String(s.id);
      opt.textContent = `${s.id} - ${s.nombre} [${s.tipo_pagina || "Página Base"}]`;
      selCv.appendChild(opt);
    }
    if (state.selectedSucursalId > 0 && state.sucursales.some((s) => Number(s.id) === state.selectedSucursalId)) {
      selCv.value = String(state.selectedSucursalId);
    } else if (prevCv > 0 && state.sucursales.some((s) => Number(s.id) === prevCv)) {
      selCv.value = String(prevCv);
    } else if (state.sucursales.length > 0) {
      selCv.value = String(state.sucursales[0].id);
    }
  }

  // Selector exclusivo por sucursal en la pestaña de Recibir Pedido (Resurtido)
  const selRes = $("sel-resurtido-sucursal");
  if (selRes) {
    const prevRes = Number(selRes.value || 0);
    selRes.innerHTML = "";
    for (const s of state.sucursales) {
      const opt = document.createElement("option");
      opt.value = String(s.id);
      opt.textContent = `${s.id} - ${s.nombre} [${s.tipo_pagina || "Página Base"}]`;
      selRes.appendChild(opt);
    }
    if (state.selectedSucursalId > 0 && state.sucursales.some((s) => Number(s.id) === state.selectedSucursalId)) {
      selRes.value = String(state.selectedSucursalId);
    } else if (prevRes > 0 && state.sucursales.some((s) => Number(s.id) === prevRes)) {
      selRes.value = String(prevRes);
    } else if (state.sucursales.length > 0) {
      selRes.value = String(state.sucursales[0].id);
    }
  }
}

function applyDynamicGiroTabs() {
  const sid = state.selectedSucursalId;
  const sucs = sid > 0 ? state.sucursales.filter((s) => Number(s.id) === sid) : state.sucursales;
  const giros = new Set(sucs.map((s) => s.tipo_pagina || "Página Base"));

  const mostrarFarmacia = giros.has("Farmacia");
  const mostrarAbarrotes = Array.from(giros).some((g) => GIROS_ABARROTES.has(g));
  const mostrarOtros = Array.from(giros).some((g) => GIROS_OTROS.has(g));

  $("chip-resumen").textContent = sid > 0 ? "📊 Resumen Sucursal" : "📊 Resumen & Ranking";
  $("chip-farmacia").classList.toggle("hidden", !mostrarFarmacia);
  $("chip-abarrotes").classList.toggle("hidden", !mostrarAbarrotes);
  $("chip-otros").classList.toggle("hidden", !mostrarOtros);
  $("lbl-active-giros").textContent = giros.size ? `Giro(s): ${Array.from(giros).join(", ")}` : "";

  // Si la pestaña activa quedó oculta, volver a Resumen
  const activeChip = document.querySelector(`.tab-chip[data-tab="${state.activeTab}"]`);
  if (activeChip && activeChip.classList.contains("hidden")) {
    switchTab("resumen");
  }
  return { mostrarFarmacia, mostrarAbarrotes, mostrarOtros, giros };
}

// ==================== CÁLCULOS Y RENDER ====================
function getFilteredVentas() {
  let dIni = parseDateOnly($("inp-fecha-ini").value);
  let dFin = parseDateOnly($("inp-fecha-fin").value);
  if (dIni && dFin && dIni > dFin) {
    const tmp = dIni;
    dIni = dFin;
    dFin = tmp;
  }
  return state.ventas.filter((v) => {
    const dv = parseDateOnly(v.fecha);
    if (!dv) return true;
    if (dIni && dv < dIni) return false;
    if (dFin && dv > dFin) return false;
    return true;
  });
}

function renderEverything() {
  renderKpisAndRanking();
  renderResumenDetalle();
  renderInventario();
  renderConteosAdmin();
  renderFarmacia();
  renderAbarrotes();
  renderClientes();
  renderEquipo();
  renderTraspasosYRebalanceo();
  renderOtrosGiros();
  renderWhatsApp();
}

function renderKpisAndRanking() {
  const ventasFil = getFilteredVentas();
  const stats = {};
  for (const s of state.sucursales) {
    if (state.selectedSucursalId > 0 && Number(s.id) !== state.selectedSucursalId) continue;
    stats[Number(s.id)] = {
      id: Number(s.id),
      nombre: s.nombre,
      giro: s.tipo_pagina || "Página Base",
      ventas: 0,
      costo: 0,
      utilidad: 0,
      tickets: 0,
      stockBajo: 0
    };
  }

  let totVentas = 0, totCosto = 0, totTickets = 0;
  for (const v of ventasFil) {
    const m = Number(v.total || 0);
    const c = Number(v.costo_total || 0);
    totVentas += m;
    totCosto += c;
    totTickets += 1;
    const st = stats[Number(v.sucursal_id)];
    if (st) {
      st.ventas += m;
      st.costo += c;
      st.utilidad = st.ventas - st.costo;
      st.tickets += 1;
    }
  }

  const rpcSum = state.invSummaryRpc;
  let valVenta = 0, valCosto = 0, totStockBajo = 0, totCad = 0, totProx30 = 0;
  if (rpcSum && typeof rpcSum === "object") {
    valVenta = Number(rpcSum.valor_venta || 0);
    valCosto = Number(rpcSum.valor_costo || 0);
    totStockBajo = Number(rpcSum.stock_bajo || 0);
    if (Array.isArray(rpcSum.por_sucursal)) {
      for (const ps of rpcSum.por_sucursal) {
        const st = stats[Number(ps.sucursal_id)];
        if (st) st.stockBajo = Number(ps.stock_bajo || 0);
      }
    }
  } else {
    totStockBajo = state.invAgotadosCount !== null ? Number(state.invAgotadosCount) : 0;
  }

  const utilidad = totVentas - totCosto;
  const margen = totVentas > 0 ? ((utilidad / totVentas) * 100).toFixed(1) : "0.0";
  const prom = totTickets > 0 ? totVentas / totTickets : 0;
  const activas = state.sucursales.filter((s) => s.activa !== false).length;

  $("kpi-ventas").textContent = money(totVentas);
  $("kpi-costo").textContent = `Costo: ${money(totCosto)}`;
  $("kpi-utilidad").textContent = money(utilidad);
  $("kpi-margen").textContent = `Margen: ${margen}%`;
  $("kpi-tickets").textContent = totTickets.toLocaleString("es-MX");
  $("kpi-prom").textContent = `Prom: ${money(prom)}`;
  if (rpcSum && typeof rpcSum === "object") {
    const totArt = Number(rpcSum.total_skus || 0);
    $("kpi-inv-venta").textContent = money(valVenta);
    $("kpi-inv-costo").textContent = `Costo: ${money(valCosto)} · ${totArt.toLocaleString("es-MX")} arts.`;
    $("kpi-alertas").textContent = `${totStockBajo} bajo / ${Number(rpcSum.agotados || 0)} agot.`;
    $("kpi-prox30").textContent = `Modo ligero activo (20/pág)`;
  } else {
    const totArt = state.invTotalCatalogCount !== null ? state.invTotalCatalogCount : state.invPageRows.length;
    $("kpi-inv-venta").textContent = `${Number(totArt).toLocaleString("es-MX")} arts.`;
    $("kpi-inv-costo").textContent = `Catálogo en nube (20/pág)`;
    $("kpi-alertas").textContent = state.invAgotadosCount !== null ? `${state.invAgotadosCount} agot.` : "—";
    $("kpi-prox30").textContent = `Búsqueda directa en nube`;
  }
  $("kpi-sucursales").textContent = `${activas} / ${state.sucursales.length}`;

  const ranking = Object.values(stats).sort((a, b) => b.ventas - a.ventas);
  const tbody = $("tbody-ranking");
  if (!ranking.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No hay sucursales registradas en Supabase.</td></tr>`;
    return;
  }
  tbody.innerHTML = ranking
    .map((r) => {
      const mg = r.ventas > 0 ? ((r.utilidad / r.ventas) * 100).toFixed(1) : "0.0";
      return `<tr class="clickable" data-branch-pick="${r.id}">
        <td><b>${esc(r.nombre)}</b></td>
        <td><span class="badge badge-navy">${esc(r.giro)}</span></td>
        <td class="num"><b>${money(r.ventas)}</b></td>
        <td class="num">${money(r.utilidad)}</td>
        <td class="num">${mg}%</td>
        <td class="num">${r.tickets}</td>
        <td class="num">${r.stockBajo > 0 ? `<span class="badge badge-danger">${r.stockBajo}</span>` : "0"}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("tr[data-branch-pick]").forEach((tr) => {
    tr.addEventListener("click", () => {
      $("sel-sucursal").value = tr.dataset.branchPick;
      refreshAllData();
    });
  });
}

function renderResumenDetalle() {
  const modo = $("sel-resumen-detalle").value;
  const thead = $("thead-resumen-det");
  const tbody = $("tbody-resumen-det");

  if (modo === "ventas") {
    const lista = getFilteredVentas().slice(0, 120);
    thead.innerHTML = `<tr><th>Sucursal</th><th>Folio</th><th>Fecha</th><th>Vendedor</th><th>Artículos</th><th class="num">Total</th></tr>`;
    if (!lista.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Sin ventas en el periodo seleccionado.</td></tr>`;
      return;
    }
    tbody.innerHTML = lista
      .map(
        (v) => `<tr>
          <td>${esc(sucursalName(v.sucursal_id))}</td>
          <td>#${esc(v.folio_local)}</td>
          <td>${esc(v.fecha)}</td>
          <td>${esc(v.vendedor || "—")}</td>
          <td>${esc((v.resumen_articulos || "").slice(0, 60))}</td>
          <td class="num"><b>${money(v.total)}</b></td>
        </tr>`
      )
      .join("");
  } else {
    const lista = state.cortes
      .filter((c) => {
        const fol = String(c.folio || "");
        const conc = String(c.concepto || "");
        if (fol.includes("MOV-VTA-")) return false;
        if (/^Cobro\s+(Venta\s+)?(Ticket|Nota\s+de\s+Venta|Factura|Remisi[oó]n)\s+#\d+/i.test(conc)) return false;
        return true;
      })
      .slice(0, 120);
    thead.innerHTML = `<tr><th>Sucursal</th><th>Folio</th><th>Tipo</th><th>Fecha</th><th>Usuario</th><th>Concepto</th><th class="num">Monto</th></tr>`;
    if (!lista.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Sin cortes ni movimientos de caja en nube.</td></tr>`;
      return;
    }
    tbody.innerHTML = lista
      .map(
        (c) => `<tr>
          <td>${esc(sucursalName(c.sucursal_id))}</td>
          <td>${esc(c.folio)}</td>
          <td><span class="badge ${c.tipo_registro === "CORTE" ? "badge-ok" : "badge-navy"}">${esc(c.tipo_registro)}</span></td>
          <td>${esc(c.fecha)}</td>
          <td>${esc(c.usuario || "—")}</td>
          <td>${esc(c.concepto || "")}</td>
          <td class="num"><b>${money(c.monto)}</b></td>
        </tr>`
      )
      .join("");
  }
}

function sanitizePostgrestToken(tok) {
  return String(tok || "")
    .replace(/[,()*"'%\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractProviderFromExt(datosExtRaw) {
  const ext = typeof datosExtRaw === "string" ? safeJsonParse(datosExtRaw, {}) : (datosExtRaw || {});
  if (!ext || typeof ext !== "object") return "";
  const provs = ext.proveedores;
  if (Array.isArray(provs) && provs.length) {
    for (let i = provs.length - 1; i >= 0; i--) {
      const p = provs[i];
      if (p && typeof p === "object" && String(p.proveedor || "").trim()) {
        return String(p.proveedor).trim().toUpperCase();
      }
    }
  }
  return String(ext.proveedor || "").trim().toUpperCase();
}

function mergeProviderIntoDatosExt(datosExtRaw, proveedorTxt, precioCompra = 0) {
  const ext = typeof datosExtRaw === "string" ? safeJsonParse(datosExtRaw, {}) : (datosExtRaw && typeof datosExtRaw === "object" ? { ...datosExtRaw } : {});
  const prov = String(proveedorTxt || "").trim().toUpperCase();
  const prevProvs = Array.isArray(ext.proveedores) ? ext.proveedores.filter((x) => x && typeof x === "object") : [];
  if (prov) {
    const hoy = new Date();
    const fechaStr = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;
    const pc = Number(precioCompra || 0);
    const filtrados = prevProvs.filter((x) => String(x.proveedor || "").trim().toUpperCase() !== prov);
    const existente = prevProvs.find((x) => String(x.proveedor || "").trim().toUpperCase() === prov);
    const precioFinal = pc > 0 ? pc : (existente ? Number(existente.precio || existente.ultimo_precio || 0) : 0);
    filtrados.push({
      proveedor: prov,
      clave_prov: existente ? String(existente.clave_prov || "") : "",
      precio: precioFinal,
      ultimo_precio: precioFinal,
      fecha: fechaStr
    });
    ext.proveedores = filtrados;
    ext.proveedor = prov;
  } else {
    ext.proveedores = [];
    ext.proveedor = "";
  }
  return JSON.stringify(ext);
}

function populateProviderDatalist() {
  const dl = $("ep-prov-list");
  if (!dl) return;
  const setP = new Set();
  for (const it of [...(state.invPageRows || []), ...(state.abarrotesInvCache || []), ...(state.farmaciaInvCache || [])]) {
    const pr = extractProviderFromExt(it && it.datos_extendidos);
    if (pr) setP.add(pr);
  }
  dl.innerHTML = Array.from(setP)
    .sort()
    .map((p) => `<option value="${esc(p)}"></option>`)
    .join("");
}

function buildInvSearchQueryParam(rawQuery) {
  const tokens = String(rawQuery || "")
    .trim()
    .split(/\s+/)
    .map(sanitizePostgrestToken)
    .filter(Boolean)
    .slice(0, 5);
  if (!tokens.length) return "";
  const buildOrExpr = (t) => {
    const enc = encodeURIComponent(t);
    return `codigo_barras.ilike.*${enc}*,clave_alterna.ilike.*${enc}*,nombre.ilike.*${enc}*,localizacion.ilike.*${enc}*,categoria.ilike.*${enc}*,datos_extendidos.ilike.*${enc}*`;
  };
  if (tokens.length === 1) {
    return `&or=(${buildOrExpr(tokens[0])})`;
  }
  const andParts = tokens.map((t) => `or(${buildOrExpr(t)})`).join(",");
  return `&and=(${andParts})`;
}

async function fetchInventarioKpiSummary() {
  const sid = Number(state.selectedSucursalId || 0);
  const sucFilter = sid > 0 ? `&sucursal_id=eq.${sid}` : "";
  try {
    const rpc = await window.sivenClient.callAdminRpc("siven_pwa_resumen_inventario", { p_sucursal_id: sid });
    if (rpc && rpc.ok && rpc.data) {
      state.invSummaryRpc = rpc.data;
      state.invTotalCatalogCount = Number(rpc.data.total_skus || 0);
      state.invAgotadosCount = Number(rpc.data.agotados || 0);
      return;
    }
  } catch (_e) {}

  state.invSummaryRpc = null;
  try {
    const [totRes, agRes] = await Promise.all([
      window.sivenClient.selectWithCount("inventario_sucursales", `select=id&eliminado=eq.false&limit=1${sucFilter}`),
      window.sivenClient.selectWithCount("inventario_sucursales", `select=id&eliminado=eq.false&es_servicio=eq.false&existencia=lte.0&limit=1${sucFilter}`)
    ]);
    if (totRes.total !== null) state.invTotalCatalogCount = totRes.total;
    if (agRes.total !== null) state.invAgotadosCount = agRes.total;
  } catch (_e) {}
}

async function fetchInventarioCloud(page = 0, opts = {}) {
  const reqId = ++state.invReqSeq;
  const targetPage = Math.max(0, Number(page || 0));
  const qRaw = ($("inp-busq-inv") ? $("inp-busq-inv").value : "").trim();
  const filtro = $("sel-filtro-inv") ? $("sel-filtro-inv").value : "TODOS";
  const sid = Number(state.selectedSucursalId || 0);
  const sucFilter = sid > 0 ? `&sucursal_id=eq.${sid}` : "";
  const searchParam = buildInvSearchQueryParam(qRaw);

  const stTxt = $("inv-status-text");
  if (stTxt && !opts.silent) {
    stTxt.textContent = qRaw
      ? `⏳ Buscando "${qRaw}" en Supabase...`
      : "⏳ Cargando 20 productos desde Supabase...";
  }

  try {
    let rows = [];
    let total = null;
    const offset = targetPage * INV_PAGE_SIZE;

    if (filtro === "BAJO") {
      // 1. Intentar RPC en PostgreSQL para conteo y paginación exacta de stock bajo (existencia <= stock_minimo)
      const rpcBajo = await window.sivenClient.callAdminRpc("siven_pwa_inventario_bajo", {
        p_sucursal_id: sid,
        p_query: qRaw,
        p_limit: INV_PAGE_SIZE,
        p_offset: offset
      });
      if (reqId !== state.invReqSeq) return;
      if (rpcBajo && rpcBajo.ok && rpcBajo.data && Array.isArray(rpcBajo.data.rows)) {
        rows = rpcBajo.data.rows;
        total = Number(rpcBajo.data.total || 0);
      } else {
        // 2. Respaldo limpio sin RPC: cachear los candidatos de menor existencia y paginar con exactitud sin omitir ni repetir
        const cacheKey = `${sid}|${qRaw.toLowerCase()}`;
        if (!state.invBajoCache || state.invBajoCache.key !== cacheKey || targetPage === 0) {
          const query = `select=${INV_COLS_SELECT}&eliminado=eq.false&es_servicio=eq.false&order=existencia.asc,nombre.asc&limit=400${sucFilter}${searchParam}`;
          const res = await window.sivenClient.selectWithCount("inventario_sucursales", query);
          if (reqId !== state.invReqSeq) return;
          const allLow = res.rows.filter((it) => Number(it.existencia || 0) <= Number(it.stock_minimo || 0));
          state.invBajoCache = { key: cacheKey, rows: allLow };
        }
        const allLow = state.invBajoCache.rows || [];
        total = allLow.length;
        rows = allLow.slice(offset, offset + INV_PAGE_SIZE);
      }
    } else {
      const filtroParam = filtro === "AGOTADO" ? "&es_servicio=eq.false&existencia=lte.0" : "";
      const query = `select=${INV_COLS_SELECT}&eliminado=eq.false${filtroParam}${sucFilter}${searchParam}&order=nombre.asc&limit=${INV_PAGE_SIZE}&offset=${offset}`;
      const res = await window.sivenClient.selectWithCount("inventario_sucursales", query);
      if (reqId !== state.invReqSeq) return;
      rows = res.rows.slice(0, INV_PAGE_SIZE);
      total = res.total;
      if (!qRaw && filtro === "TODOS" && total !== null) {
        state.invTotalCatalogCount = total;
      }
    }

    state.invPage = targetPage;
    state.invPageRows = rows;
    state.invTotalRows = total;
    state.inventario = rows;
    renderInventario();
  } catch (err) {
    if (reqId !== state.invReqSeq) return;
    if (stTxt) stTxt.textContent = `⚠ Error al consultar inventario: ${err.message}`;
    toast(`⚠ Error al buscar en Supabase: ${err.message}`);
  }
}

function scheduleInventarioCloudSearch() {
  clearTimeout(state.invSearchTimer);
  state.invSearchTimer = setTimeout(() => {
    fetchInventarioCloud(0);
  }, 350);
}

function findLoadedProductById(id) {
  const numId = Number(id);
  return (
    (state.invPageRows || []).find((x) => Number(x.id) === numId) ||
    (state.inventario || []).find((x) => Number(x.id) === numId) ||
    null
  );
}

function computeVisiblePageItems(curPage, totalPages) {
  const tp = Math.max(1, Number(totalPages || 1));
  const cur = Math.max(0, Math.min(tp - 1, Number(curPage || 0)));
  if (tp <= 7) {
    return Array.from({ length: tp }, (_, i) => i);
  }
  const set = new Set([0, tp - 1, cur, cur - 1, cur + 1]);
  if (cur <= 2) { set.add(1); set.add(2); set.add(3); }
  if (cur >= tp - 3) { set.add(tp - 2); set.add(tp - 3); set.add(tp - 4); }
  const sorted = Array.from(set).filter((x) => x >= 0 && x < tp).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("...");
    out.push(sorted[i]);
  }
  return out;
}

function renderPagerNumbersInto(containerEl, curPage, totalPages, onGoPage) {
  if (!containerEl) return;
  const items = computeVisiblePageItems(curPage, totalPages);
  if (totalPages <= 1) {
    containerEl.innerHTML = "";
    return;
  }
  containerEl.innerHTML = items
    .map((it) =>
      it === "..."
        ? `<span class="pager-ellipsis">…</span>`
        : `<button type="button" class="pager-num-btn${it === curPage ? " active" : ""}" data-go-page="${it}">${it + 1}</button>`
    )
    .join("");
  containerEl.querySelectorAll("button[data-go-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.goPage);
      if (target !== curPage) onGoPage(target);
    });
  });
}

function renderClientPager(barId, totalRows, curPage, onGoPage, pageSize = INV_PAGE_SIZE) {
  const bar = $(barId);
  if (!bar) return { page: 0, start: 0, end: totalRows };
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, Number(curPage || 0)));
  const start = safePage * pageSize;
  const end = Math.min(totalRows, start + pageSize);

  if (totalRows <= pageSize) {
    bar.classList.add("hidden");
    bar.innerHTML = "";
    return { page: 0, start: 0, end: totalRows };
  }

  bar.classList.remove("hidden");
  bar.innerHTML = `
    <button type="button" class="btn btn-soft btn-sm" data-cp-prev ${safePage <= 0 ? "disabled" : ""}>◀ Anterior</button>
    <div class="pager-pages" data-cp-nums></div>
    <span class="inv-pager-info">Mostrando ${start + 1}–${end} de ${totalRows.toLocaleString("es-MX")} · Pág. ${safePage + 1}/${totalPages}</span>
    <button type="button" class="btn btn-soft btn-sm" data-cp-next ${safePage >= totalPages - 1 ? "disabled" : ""}>Siguiente ▶</button>
  `;
  const btnP = bar.querySelector("[data-cp-prev]");
  const btnN = bar.querySelector("[data-cp-next]");
  const nums = bar.querySelector("[data-cp-nums]");
  if (btnP) btnP.addEventListener("click", () => { if (safePage > 0) onGoPage(safePage - 1); });
  if (btnN) btnN.addEventListener("click", () => { if (safePage < totalPages - 1) onGoPage(safePage + 1); });
  renderPagerNumbersInto(nums, safePage, totalPages, onGoPage);
  return { page: safePage, start, end };
}

function renderInventario() {
  const qRaw = ($("inp-busq-inv") ? $("inp-busq-inv").value : "").trim();
  const filtro = $("sel-filtro-inv") ? $("sel-filtro-inv").value : "TODOS";
  const rows = (state.invPageRows || []).slice(0, INV_PAGE_SIZE);
  const total = state.invTotalRows;
  const page = state.invPage || 0;
  const startIdx = rows.length ? page * INV_PAGE_SIZE + 1 : 0;
  const endIdx = page * INV_PAGE_SIZE + rows.length;

  const stTxt = $("inv-status-text");
  const btnClear = $("btn-inv-clear-search");
  if (btnClear) btnClear.classList.toggle("hidden", !qRaw && filtro === "TODOS");

  if (stTxt) {
    if (qRaw) {
      const totLabel = total !== null ? ` de ${total.toLocaleString("es-MX")} coincidencia(s)` : "";
      stTxt.textContent = rows.length
        ? `🔍 Búsqueda en nube "${qRaw}": mostrando ${startIdx}–${endIdx}${totLabel}`
        : `🔍 Sin coincidencias en Supabase para "${qRaw}"`;
    } else if (filtro === "BAJO") {
      const totLabel = total !== null ? ` de ${total.toLocaleString("es-MX")}` : "";
      stTxt.textContent = rows.length
        ? `⚠ Stock bajo en nube: mostrando ${startIdx}–${endIdx}${totLabel} (20 por vista)`
        : "⚠ Sin artículos con stock bajo en esta vista.";
    } else if (filtro === "AGOTADO") {
      const totLabel = total !== null ? ` de ${total.toLocaleString("es-MX")}` : "";
      stTxt.textContent = `🔴 Agotados en nube: mostrando ${startIdx}–${endIdx}${totLabel}`;
    } else {
      const totLabel = total !== null ? ` de ${total.toLocaleString("es-MX")}` : "";
      stTxt.textContent = rows.length
        ? `📦 Mostrando ${startIdx}–${endIdx}${totLabel} productos (20 por vista · busca cualquiera arriba)`
        : "📦 Sin productos registrados en esta sucursal.";
    }
  }

  const btnPrev = $("btn-inv-prev");
  const btnNext = $("btn-inv-next");
  const pagerInfo = $("inv-pager-info");
  const pagesBox = $("inv-pager-pages");
  const totalPages = total !== null ? Math.max(1, Math.ceil(total / INV_PAGE_SIZE)) : null;
  if (btnPrev) btnPrev.disabled = page <= 0;
  if (btnNext) {
    btnNext.disabled = total !== null ? endIdx >= total : rows.length < INV_PAGE_SIZE;
  }
  if (pagerInfo) {
    pagerInfo.textContent = totalPages !== null
      ? `Página ${page + 1} de ${totalPages.toLocaleString("es-MX")}`
      : `Página ${page + 1}`;
  }
  if (pagesBox) {
    renderPagerNumbersInto(pagesBox, page, totalPages || (page + (rows.length >= INV_PAGE_SIZE ? 2 : 1)), (pIdx) => {
      fetchInventarioCloud(pIdx);
    });
  }

  const tbody = $("tbody-inv");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state">${
      qRaw
        ? `No se encontró ningún producto para "<b>${esc(qRaw)}</b>" en Supabase.`
        : "No se encontraron productos con ese filtro."
    }</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((it) => {
      const ex = Number(it.existencia || 0);
      const smin = Number(it.stock_minimo || 0);
      const badgeCls = it.es_servicio ? "badge-navy" : ex <= 0 ? "badge-danger" : (smin > 0 && ex <= smin) ? "badge-warn" : "badge-ok";
      return `<tr>
        <td>${esc(sucursalName(it.sucursal_id))}</td>
        <td><code>${esc(it.codigo_barras)}</code></td>
        <td><b>${esc(it.nombre)}</b>${extractProviderFromExt(it.datos_extendidos) ? `<div style="font-size:11px;color:#0b5d7a;font-weight:700;">🏭 ${esc(extractProviderFromExt(it.datos_extendidos))}</div>` : ""}</td>
        <td>${esc(it.localizacion || "—")}</td>
        <td class="num"><span class="badge ${badgeCls}">${it.es_servicio ? "SRV" : ex}</span></td>
        <td class="num">${money(it.precio_compra)}</td>
        <td class="num"><b>${money(it.precio_venta)}</b></td>
        <td>
          <div class="inv-actions">
            <button type="button" class="btn btn-soft btn-xs" title="Editar producto" data-edit-prod="${it.id}">✏ Editar</button>
            <button type="button" class="btn btn-cyan btn-xs" title="Duplicar producto" data-dup-prod="${it.id}">📋 Duplicar</button>
            <button type="button" class="btn btn-danger btn-xs" title="Eliminar producto" data-del-prod="${it.id}">🗑</button>
          </div>
        </td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("button[data-edit-prod]").forEach((btn) => {
    btn.addEventListener("click", () => openEditProductModal(Number(btn.dataset.editProd)));
  });
  tbody.querySelectorAll("button[data-dup-prod]").forEach((btn) => {
    btn.addEventListener("click", () => openDuplicateProductModal(Number(btn.dataset.dupProd)));
  });
  tbody.querySelectorAll("button[data-del-prod]").forEach((btn) => {
    btn.addEventListener("click", () => deleteProductById(Number(btn.dataset.delProd)));
  });
}


// ==================== CONTEO EN VIVO POR SUCURSAL (CONSULTA ULTRA LIGERA) ====================
function getActiveCountBranchId() {
  const sel = $("sel-conteo-sucursal");
  if (sel && Number(sel.value || 0) > 0) return Number(sel.value);
  if (state.selectedSucursalId > 0) return state.selectedSucursalId;
  return state.sucursales.length ? Number(state.sucursales[0].id) : 0;
}

async function fetchActiveCountOnly(showToastMsg = false, silentStatus = false) {
  const sid = getActiveCountBranchId();
  const stLbl = $("lbl-conteo-vivo-status");
  if (!sid) {
    state.conteoVivoRows = [];
    state.conteoVivoInvMap = {};
    renderConteoVivoAdmin();
    return;
  }
  if (stLbl && !silentStatus) stLbl.textContent = "⏳ Consultando conteo...";

  try {
    // 1. Consulta ULTRA LIGERA: solo los productos contados (NUNCA descarga foto_b64 cada 5s)
    // Usa window.sivenClient.select directamente (sin tragar errores) para que el respaldo funcione
    // si este Supabase aún no tiene la columna `modo` o `tiene_foto`, o falta recargar el esquema.
    let rows = [];
    try {
      const resApl = await window.sivenClient.select(
        "conteo_activo_sucursales",
        `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion,tiene_foto,modo,aplicado&sucursal_id=eq.${sid}&or=(modo.is.null,modo.neq.RESURTIDO)&order=ultima_actualizacion.desc&limit=1000`
      );
      rows = Array.isArray(resApl) ? resApl : [];
    } catch (_eApl) {
      try {
        const resModo = await window.sivenClient.select(
          "conteo_activo_sucursales",
          `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion,tiene_foto,modo&sucursal_id=eq.${sid}&or=(modo.is.null,modo.neq.RESURTIDO)&order=ultima_actualizacion.desc&limit=1000`
        );
        rows = Array.isArray(resModo) ? resModo : [];
      } catch (_eModo) {
        try {
          const resFoto = await window.sivenClient.select(
            "conteo_activo_sucursales",
            `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion,tiene_foto&sucursal_id=eq.${sid}&order=ultima_actualizacion.desc&limit=1000`
          );
          rows = Array.isArray(resFoto) ? resFoto : [];
        } catch (_eFoto) {
          const resBase = await window.sivenClient.select(
            "conteo_activo_sucursales",
            `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion&sucursal_id=eq.${sid}&order=ultima_actualizacion.desc&limit=1000`
          );
          rows = Array.isArray(resBase) ? resBase : [];
        }
      }
    }
    state.conteoVivoRows = rows;

    // 2. Traer stock sistema y costo ÚNICAMENTE de los códigos contados (no todo el catálogo)
    const invMap = {};
    // Primero aprovechar los datos ya en memoria si coinciden con esta sucursal
    for (const it of state.inventario || []) {
      if (Number(it.sucursal_id) === sid && it.codigo_barras) {
        invMap[String(it.codigo_barras).trim().toLowerCase()] = it;
      }
    }
    if (rows.length > 0) {
      const codigosUnicos = Array.from(new Set(rows.map((r) => String(r.codigo_barras || "").trim()).filter(Boolean)));
      // Consultar en bloques pequeños de 60 códigos para tener el stock exacto al segundo
      for (let i = 0; i < codigosUnicos.length; i += 60) {
        const sliceCods = codigosUnicos.slice(i, i + 60);
        const chunk = sliceCods.map((c) => `"${c.split('"').join('')}"`).join(",");
        const fresh = await safeSelect(
          "inventario_sucursales",
          `select=id,codigo_barras,nombre,localizacion,existencia,precio_compra,precio_venta&sucursal_id=eq.${sid}&eliminado=eq.false&codigo_barras=in.(${encodeURIComponent(chunk)})`
        );
        for (const f of fresh) {
          invMap[String(f.codigo_barras || "").trim().toLowerCase()] = f;
        }
        const faltantesCi = sliceCods.filter((c) => !invMap[c.toLowerCase()] && /[a-zA-Z]/.test(c));
        for (let j = 0; j < faltantesCi.length; j += 15) {
          const orCi = faltantesCi.slice(j, j + 15).map((c) => `codigo_barras.ilike.${encodeURIComponent(escapeIlikeExact(c))}`).join(",");
          const freshCi = await safeSelect(
            "inventario_sucursales",
            `select=id,codigo_barras,nombre,localizacion,existencia,precio_compra,precio_venta&sucursal_id=eq.${sid}&eliminado=eq.false&or=(${orCi})`
          );
          for (const f of freshCi) {
            invMap[String(f.codigo_barras || "").trim().toLowerCase()] = f;
          }
        }
      }
    }
    state.conteoVivoInvMap = invMap;
    renderConteoVivoAdmin();

    if (stLbl) {
      const huboFin = rows.some((r) => String(r.notas || "").includes("[FINALIZADO]"));
      const tagFin = huboFin ? " · ✅ CONTEO FINALIZADO POR EMPLEADO" : "";
      stLbl.textContent = rows.length
        ? `🟢 ${rows.length} producto(s) contados${tagFin} · ${new Date().toLocaleTimeString("es-MX")}`
        : `⚪ Tabla vacía (escaneos aparecerán aquí automáticamente) · ${new Date().toLocaleTimeString("es-MX")}`;
    }
    if (showToastMsg) {
      toast(rows.length ? `🔄 Conteo actualizado (${rows.length} productos).` : "Tabla de conteo vacía en esta sucursal.");
    }
  } catch (err) {
    if (stLbl) stLbl.textContent = `⚠ ${err.message}`;
  }
}

function isColaRowApplied(r) {
  if (!r) return false;
  return Boolean(r.aplicado) || /\[(APLICADO|AGREGADO|APROBADO|SUMADO)\]/i.test(String(r.notas || ""));
}

async function marcarFilasColaAplicadas(rowIds, etiqueta = "[APLICADO]") {
  const ids = Array.from(new Set((rowIds || []).map((x) => Number(x)).filter((x) => x > 0)));
  if (!ids.length) return;
  const tag = String(etiqueta || "[APLICADO]").trim();
  for (let i = 0; i < ids.length; i += 60) {
    const chunk = ids.slice(i, i + 60).join(",");
    try {
      await window.sivenClient.update("conteo_activo_sucursales", `id=in.(${chunk})`, {
        aplicado: true,
        notas: tag
      });
    } catch (eUp) {
      if (/aplicado|42703/i.test(String((eUp && eUp.message) || ""))) {
        await window.sivenClient.update("conteo_activo_sucursales", `id=in.(${chunk})`, {
          notas: tag
        });
      } else {
        throw eUp;
      }
    }
  }
}

function buildConteoVivoEvaluado() {
  const rows = state.conteoVivoRows || [];
  const invMap = state.conteoVivoInvMap || {};
  let faltantes = 0, sobrantes = 0, cuadrados = 0, difCostoTot = 0, difVentaTot = 0, piezasTot = 0;

  const agrupados = new Map();
  for (const r of rows) {
    const cod = String(r.codigo_barras || "").trim();
    if (!cod) continue;
    const key = cod.toLowerCase();
    const cantRow = Math.round(Number(r.cantidad_contada || 0) * 1000) / 1000;
    if (cantRow <= 0) continue;
    const nomRow = String(r.nombre || "").trim();
    const esDescReal = nomRow && nomRow.toLowerCase() !== key && !/^(no registrado|\[sin registrar\])/i.test(nomRow);
    const usrRow = String(r.usuario || "").trim();
    const zonaRow = String(r.zona || "").trim();
    const locRow = String(r.localizacion || "").trim();
    const notaRow = String(r.notas || "").trim();
    const tsRow = String(r.ultima_actualizacion || "");
    const rowApplied = isColaRowApplied(r);

    if (!agrupados.has(key)) {
      agrupados.set(key, {
        id: r.id,
        rowIds: [r.id],
        pendingRowIds: rowApplied ? [] : [r.id],
        codigo: cod,
        nombre: nomRow || cod,
        tieneDescReal: esDescReal,
        localizacion: locRow,
        zonas: zonaRow ? [zonaRow] : [],
        contadoPendiente: rowApplied ? 0 : cantRow,
        contadoTotal: cantRow,
        allApplied: rowApplied,
        appliedTag: rowApplied ? notaRow : "",
        usuarios: usrRow ? [usrRow] : [],
        notas: notaRow ? [notaRow] : [],
        actualizado: tsRow || "—",
        tieneFoto: Boolean(r.tiene_foto),
        fotoRowId: r.tiene_foto ? r.id : 0
      });
    } else {
      const g = agrupados.get(key);
      g.rowIds.push(r.id);
      if (!rowApplied) {
        g.pendingRowIds.push(r.id);
        g.contadoPendiente = Math.round((g.contadoPendiente + cantRow) * 1000) / 1000;
        g.allApplied = false;
      }
      g.contadoTotal = Math.round((g.contadoTotal + cantRow) * 1000) / 1000;
      if (!g.tieneDescReal && esDescReal) { g.nombre = nomRow; g.tieneDescReal = true; }
      if (!g.localizacion && locRow) g.localizacion = locRow;
      if (zonaRow && !g.zonas.includes(zonaRow)) g.zonas.push(zonaRow);
      if (usrRow && !g.usuarios.includes(usrRow)) g.usuarios.push(usrRow);
      if (notaRow && !g.notas.includes(notaRow)) g.notas.push(notaRow);
      if (tsRow && tsRow > g.actualizado) g.actualizado = tsRow;
      if (r.tiene_foto && !g.fotoRowId) { g.tieneFoto = true; g.fotoRowId = r.id; }
    }
  }

  const detalle = [];
  for (const g of agrupados.values()) {
    const ref = invMap[g.codigo.toLowerCase()];
    const contado = g.allApplied ? g.contadoTotal : g.contadoPendiente;
    const sistema = ref ? Math.round(Number(ref.existencia || 0) * 1000) / 1000 : 0;
    const cu = ref ? Number(ref.precio_compra || 0) : 0;
    const pv = ref ? Number(ref.precio_venta || 0) : 0;
    const dif = (ref && !g.allApplied) ? Math.round((contado - sistema) * 1000) / 1000 : 0;
    const impC = (ref && !g.allApplied) ? Math.round(dif * cu * 100) / 100 : 0;
    const impV = (ref && !g.allApplied) ? Math.round(dif * pv * 100) / 100 : 0;

    let estatus = "CUADRADO";
    if (g.allApplied) {
      estatus = /\[AGREGADO\]/i.test(g.appliedTag) ? "AGREGADO" : "APROBADO";
    } else if (!ref) {
      estatus = "NO_EN_CATALOGO";
    } else {
      piezasTot = Math.round((piezasTot + contado) * 1000) / 1000;
      difCostoTot = Math.round((difCostoTot + impC) * 100) / 100;
      difVentaTot = Math.round((difVentaTot + impV) * 100) / 100;
      if (Math.abs(dif) < 0.001) { estatus = "CUADRADO"; cuadrados++; }
      else if (dif < 0) { estatus = "FALTANTE"; faltantes++; }
      else { estatus = "SOBRANTE"; sobrantes++; }
    }

    detalle.push({
      id: g.id,
      inv_id: ref && ref.id ? Number(ref.id) : 0,
      row_ids: g.rowIds,
      pending_row_ids: g.pendingRowIds,
      codigo: (ref && ref.codigo_barras) ? String(ref.codigo_barras).trim() : g.codigo,
      codigo_cola: g.codigo,
      nombre: (ref && ref.nombre) || g.nombre || g.codigo,
      localizacion: (ref && ref.localizacion) || g.localizacion || "",
      zona: g.zonas.join(" / ") || "Conteo General",
      contado,
      teorico: sistema,
      diferencia: dif,
      dif_costo: impC,
      dif_venta: impV,
      estatus,
      aplicado: g.allApplied,
      usuario: g.usuarios.join(", ") || "—",
      notas: g.notas.join(" | "),
      actualizado: g.actualizado,
      tiene_foto: g.tieneFoto,
      foto_row_id: g.fotoRowId
    });
  }

  return { detalle, faltantes, sobrantes, cuadrados, difCostoTot, difVentaTot, piezasTot };
}

async function openConteoFotoModal(rowId, nombre, codigo, usuario) {
  if (!rowId) return;
  $("cf-title").textContent = `📷 ${nombre || codigo}`;
  $("cf-meta").textContent = `Código: ${codigo} · Capturada por: ${usuario || "Empleado"}`;
  $("cf-img").classList.add("hidden");
  $("cf-loading").classList.remove("hidden");
  $("cf-loading").textContent = "⏳ Descargando foto ligera...";
  $("modal-conteo-foto").classList.remove("hidden");

  try {
    let b64 = state.conteoFotoCache[rowId];
    if (!b64) {
      const res = await safeSelect("conteo_activo_sucursales", `select=foto_b64&id=eq.${Number(rowId)}&limit=1`);
      b64 = res && res[0] && res[0].foto_b64 ? String(res[0].foto_b64) : "";
      if (b64) state.conteoFotoCache[rowId] = b64;
    }
    if (!b64) {
      $("cf-loading").textContent = "⚠ No se encontró la foto (es posible que el conteo ya haya sido cerrado).";
      return;
    }
    $("cf-img").src = b64;
    $("cf-loading").classList.add("hidden");
    $("cf-img").classList.remove("hidden");
  } catch (err) {
    $("cf-loading").textContent = `⚠ Error al cargar foto: ${err.message}`;
  }
}

function renderConteoVivoAdmin() {
  const tbody = $("tbody-conteo-vivo");
  if (!tbody) return;
  const ev = buildConteoVivoEvaluado();

  const pendientesConteo = ev.detalle.filter((x) => !x.aplicado && x.estatus !== "NO_EN_CATALOGO");
  $("kcv-skus").textContent = String(ev.detalle.length);
  $("kcv-dif").textContent = `${ev.faltantes} / ${ev.sobrantes}`;
  $("kcv-ok").textContent = String(ev.cuadrados);
  $("kcv-costo").textContent = `${ev.difCostoTot >= 0 ? "+" : ""}${money(ev.difCostoTot)}`;

  const chip = $("chip-conteos");
  if (chip) {
    chip.textContent = ev.detalle.length > 0 ? `📋 Conteo (${ev.detalle.length})` : "📋 Conteo de Mercancía";
  }

  const hasRows = ev.detalle.length > 0;
  $("btn-cv-aprobar").disabled = pendientesConteo.length === 0;
  $("btn-cv-aprobar-sin").disabled = pendientesConteo.length === 0;
  $("btn-cv-vaciar").disabled = !hasRows;

  if (!hasRows) {
    renderClientPager("cv-pager-bar", 0, 0, () => {});
    const sid = getActiveCountBranchId();
    const nomSuc = sid ? sucursalName(sid) : "esta sucursal";
    tbody.innerHTML = `<tr><td colspan="10" class="empty-state">⚪ La tabla de conteo de <b>${esc(nomSuc)}</b> está vacía.<br>En cuanto tus empleados escaneen productos en su celular, aparecerán aquí <b>automáticamente al instante</b> comparando Conteo vs. Sistema.</td></tr>`;
    return;
  }

  const cvPg = renderClientPager("cv-pager-bar", ev.detalle.length, state.cvPage, (p) => {
    state.cvPage = p;
    renderConteoVivoAdmin();
  });
  state.cvPage = cvPg.page;
  const cvSlice = ev.detalle.slice(cvPg.start, cvPg.end);

  const sid = getActiveCountBranchId();
  tbody.innerHTML = cvSlice
    .map((it, relIdx) => {
      const idx = cvPg.start + relIdx;
      const esNuevo = it.estatus === "NO_EN_CATALOGO";
      const esAplicado = Boolean(it.aplicado);
      const ocultarNums = esNuevo || it.estatus === "AGREGADO";
      const difCls = it.estatus === "FALTANTE" ? "dif-neg" : it.estatus === "SOBRANTE" ? "dif-pos" : "dif-ok";
      const zonaTxt = [it.zona, it.localizacion].filter(Boolean).join(" · ") || "—";
      const horaTxt = String(it.actualizado || "").slice(11, 19) || it.actualizado;
      const fotoBtnHtml = it.tiene_foto && it.foto_row_id
        ? `<button type="button" class="btn btn-cyan btn-xs" title="Ver foto enviada por empleado" data-foto-cv-idx="${idx}">📷 Foto</button>`
        : "";
      let accionHtml = "";
      if (esNuevo) {
        accionHtml = `<div class="inv-actions">${fotoBtnHtml}<button type="button" class="btn btn-accent btn-xs" data-add-cv-idx="${idx}">➕ Agregar</button></div>`;
      } else if (esAplicado) {
        const lblA = it.estatus === "AGREGADO" ? "✅ Agregado" : "✅ Aprobado";
        accionHtml = `<div class="inv-actions">${fotoBtnHtml}<span class="badge badge-ok">${lblA}</span></div>`;
      } else {
        accionHtml = `<div class="inv-actions">${fotoBtnHtml}<span style="color:#64748b;font-size:11.5px;">✔ Registrado</span></div>`;
      }
      return `<tr>
        <td><code>${esc(it.codigo)}</code></td>
        <td><b>${esc(it.nombre)}</b>${esNuevo ? ` <span class="badge badge-warn">⚠ No registrado</span>` : ""}</td>
        <td>${esc(zonaTxt)}</td>
        <td class="num">${ocultarNums ? "" : `<b>${it.contado}</b>`}</td>
        <td class="num">${ocultarNums ? "" : it.teorico}</td>
        <td class="num ${ocultarNums || esAplicado ? "" : difCls}">${ocultarNums || esAplicado ? "" : `${it.diferencia > 0 ? "+" : ""}${it.diferencia}`}</td>
        <td class="num ${ocultarNums || esAplicado ? "" : difCls}">${ocultarNums || esAplicado ? "" : `${it.dif_costo >= 0 ? "+" : ""}${money(it.dif_costo)}`}</td>
        <td>${esc(it.usuario)}</td>
        <td>${esc(horaTxt)}</td>
        <td>${accionHtml}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("button[data-foto-cv-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = ev.detalle[Number(btn.dataset.fotoCvIdx)];
      if (!it || !it.foto_row_id) return;
      openConteoFotoModal(it.foto_row_id, it.nombre, it.codigo, it.usuario);
    });
  });

  tbody.querySelectorAll("button[data-add-cv-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = ev.detalle[Number(btn.dataset.addCvIdx)];
      if (!it) return;
      const nombreSugerido = it.nombre && it.nombre !== it.codigo && !/^(no registrado|\[sin registrar\])/i.test(it.nombre) ? it.nombre : "";
      openNewProductModal({
        sucursal_id: sid,
        codigo_barras: it.codigo,
        nombre: nombreSugerido,
        existencia: Number(it.contado || 0),
        localizacion: it.localizacion || (it.zona && it.zona !== "Conteo General" ? it.zona : ""),
        fromConteo: true,
        colaRowIds: it.row_ids || []
      });
    });
  });
}

async function aprobarConteoVivo(actualizarInventario = true) {
  const sid = getActiveCountBranchId();
  if (!sid) return;
  const ev = buildConteoVivoEvaluado();
  const pendientes = ev.detalle.filter((x) => !x.aplicado && x.estatus !== "NO_EN_CATALOGO");
  if (!pendientes.length) {
    toast("No hay productos registrados pendientes por aprobar en el conteo.");
    return;
  }

  const conDiferencia = pendientes.filter(
    (x) => (x.estatus === "FALTANTE" || x.estatus === "SOBRANTE") && Math.abs(Number(x.diferencia || 0)) >= 0.001
  );
  const nomSuc = sucursalName(sid);

  const msgConfirm = actualizarInventario
    ? `¿APROBAR Y ACTUALIZAR el conteo de "${nomSuc}"?\n\n` +
      `• Productos con diferencia a actualizar: ${conDiferencia.length} (Faltantes: ${ev.faltantes} · Sobrantes: ${ev.sobrantes})\n` +
      `• Productos cuadrados (quedan INTACTOS, sin tocar BD): ${ev.cuadrados}\n` +
      `• Impacto a costo: ${ev.difCostoTot >= 0 ? "+" : ""}${money(ev.difCostoTot)}\n\n` +
      `No se borrará ningún producto de la tabla: los aprobados quedarán marcados como "✅ Aprobado" y los productos nuevos seguirán disponibles para agregar.`
    : `¿APROBAR SIN ACTUALIZAR el conteo de "${nomSuc}"?\n\n` +
      `• Productos pendientes a archivar: ${pendientes.length} (Faltantes: ${ev.faltantes} · Sobrantes: ${ev.sobrantes} · Cuadrados: ${ev.cuadrados})\n` +
      `• Impacto a costo: ${ev.difCostoTot >= 0 ? "+" : ""}${money(ev.difCostoTot)}\n\n` +
      `NO se modificará ningún stock ni se borrarán filas de la tabla; quedará archivado como auditoría y marcado como "✅ Aprobado".`;

  if (!window.confirm(msgConfirm)) return;

  const btnAct = $("btn-cv-aprobar");
  const btnSin = $("btn-cv-aprobar-sin");
  btnAct.disabled = true;
  btnSin.disabled = true;
  const targetBtn = actualizarInventario ? btnAct : btnSin;
  const prevTxt = targetBtn.textContent;
  targetBtn.textContent = actualizarInventario ? "⏳ Actualizando diferencias..." : "⏳ Guardando auditoría...";

  try {
    const ahora = nowISOFull();
    let actualizados = 0;

    if (actualizarInventario) {
      for (const it of conDiferencia) {
        const filtroUpd = it.inv_id > 0
          ? `id=eq.${it.inv_id}`
          : `sucursal_id=eq.${sid}&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(it.codigo))}`;
        await window.sivenClient.update(
          "inventario_sucursales",
          filtroUpd,
          {
            existencia: Number(it.contado || 0),
            actualizado_por_admin: true,
            ultima_actualizacion: ahora
          }
        );
        actualizados += 1;
      }
    }

    const zonas = Array.from(new Set(pendientes.map((x) => x.zona).filter(Boolean))).join(", ");
    const emps = Array.from(new Set(pendientes.map((x) => x.usuario).filter(Boolean))).join(", ");
    const notas = Array.from(new Set(pendientes.map((x) => x.notas).filter(Boolean))).join(" | ");
    const folio = `CNT-VIVO-${Date.now().toString().slice(-6)}`;

    const detalleCompacto = pendientes.map((x) => ({
      codigo: x.codigo,
      nombre: x.nombre,
      localizacion: x.localizacion || "",
      contado: x.contado,
      teorico: x.teorico,
      diferencia: x.diferencia,
      dif_costo: x.dif_costo,
      estatus: x.estatus
    }));

    const historialPayload = {
      folio,
      fecha: ahora.slice(0, 16),
      alcance: zonas || "Conteo Móvil",
      usuario: emps || "EMPLEADO",
      origen: "CONTEO_VIVO_SUCURSAL",
      estado: actualizarInventario ? "APLICADO" : "APROBADO_SIN_ACTUALIZAR",
      aprobado_por: window.sivenClient.userEmail || "ADMIN",
      fecha_aprobacion: ahora,
      notas,
      actualizados,
      intactos: actualizarInventario ? ev.cuadrados : pendientes.length,
      faltantes: ev.faltantes,
      sobrantes: ev.sobrantes,
      cuadrados: ev.cuadrados,
      dif_costo_total: ev.difCostoTot,
      dif_venta_total: ev.difVentaTot,
      total_skus: pendientes.length,
      total_piezas: ev.piezasTot,
      detalle: detalleCompacto
    };

    await window.sivenClient.insert("giros_datos_nube", {
      sucursal_id: sid,
      giro: "COMPRAS_AUDITORIA",
      tipo_registro: "AUDITORIA",
      clave_registro: folio,
      datos_json: JSON.stringify(historialPayload),
      eliminado: false,
      ultima_actualizacion: ahora
    });

    // NO BORRAR filas: marcar únicamente las filas aprobadas como aplicado = true
    const idsMarcar = pendientes.flatMap((x) => x.pending_row_ids || x.row_ids || []);
    await marcarFilasColaAplicadas(idsMarcar, "[APROBADO]");

    toast(
      actualizarInventario
        ? `✅ Conteo ${folio} aprobado: ${actualizados} producto(s) actualizados (registros conservados en tabla).`
        : `📝 Auditoría ${folio} guardada sin modificar el inventario (registros conservados en tabla).`
    );
    await refreshAllData();
  } catch (err) {
    toast(`⚠ Error al aprobar: ${err.message}`);
  } finally {
    targetBtn.textContent = prevTxt;
    renderConteoVivoAdmin();
  }
}

async function deleteConteoActivoPorModo(sid, modo = "CONTEO") {
  const m = String(modo || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";
  const filtro = m === "RESURTIDO"
    ? `sucursal_id=eq.${sid}&modo=eq.RESURTIDO`
    : `sucursal_id=eq.${sid}&or=(modo.eq.CONTEO,modo.is.null)`;
  try {
    await window.sivenClient.delete("conteo_activo_sucursales", filtro);
  } catch (err) {
    if (m === "CONTEO" && /modo|42703/i.test(String((err && err.message) || ""))) {
      await window.sivenClient.delete("conteo_activo_sucursales", `sucursal_id=eq.${sid}`);
    } else {
      throw err;
    }
  }
}

async function vaciarConteoVivo() {
  const sid = getActiveCountBranchId();
  if (!sid || !state.conteoVivoRows.length) return;
  if (!window.confirm(`¿Vaciar la tabla de conteo de "${sucursalName(sid)}" SIN modificar el inventario?`)) {
    return;
  }
  try {
    await deleteConteoActivoPorModo(sid, "CONTEO");
    state.conteoFotoCache = {};
    toast("🗑 Tabla de conteo vaciada sin alterar el inventario.");
    await fetchActiveCountOnly(false);
  } catch (err) {
    toast(`⚠ Error al vaciar: ${err.message}`);
  }
}

function exportConteoVivoCsv() {
  const sid = getActiveCountBranchId();
  const ev = buildConteoVivoEvaluado();
  if (!ev.detalle.length) {
    toast("La tabla de conteo está vacía.");
    return;
  }
  const lines = ['"Codigo","Producto","Zona / Estante","Conteo","Sistema","Diferencia","Impacto Costo","Empleado","Actualizado"'];
  for (const it of ev.detalle) {
    const row = [
      it.codigo, it.nombre, [it.zona, it.localizacion].filter(Boolean).join(" - "),
      it.estatus === "NO_EN_CATALOGO" ? "" : it.contado,
      it.estatus === "NO_EN_CATALOGO" ? "" : it.teorico,
      it.estatus === "NO_EN_CATALOGO" ? "" : it.diferencia,
      it.estatus === "NO_EN_CATALOGO" ? "" : it.dif_costo,
      it.usuario, it.actualizado
    ].map((v) => `"${String(v == null ? "" : v).split('"').join('""')}"`);
    lines.push(row.join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const safeSuc = sucursalName(sid).replace(/[^a-zA-Z0-9_-]+/g, "_");
  a.download = `SIVEN_Conteo_${safeSuc}_${todayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("📗 Tabla de conteo exportada a CSV.");
}

// ==================== CONTEOS DE MERCANCÍA (REVISIÓN Y APROBACIÓN ADMIN) ====================
// ==================== RECEPCIÓN DE PEDIDOS / RESURTIDO (ADMIN + EMPLEADOS) ====================
function getActiveResurtidoBranchId() {
  const sel = $("sel-resurtido-sucursal");
  if (sel && Number(sel.value || 0) > 0) return Number(sel.value);
  if (state.selectedSucursalId > 0) return state.selectedSucursalId;
  return state.sucursales.length ? Number(state.sucursales[0].id) : 0;
}

async function fetchResurtidoOnly(showToastMsg = false, silentStatus = false) {
  const sid = getActiveResurtidoBranchId();
  const stLbl = $("lbl-resurtido-status");
  if (!sid) {
    state.resurtidoRows = [];
    state.resurtidoInvMap = {};
    renderResurtidoAdmin();
    return;
  }
  if (stLbl && !silentStatus) stLbl.textContent = "⏳ Consultando pedidos recibidos...";
  try {
    let rows = [];
    let faltaModo = false;
    try {
      const resA = await window.sivenClient.select(
        "conteo_activo_sucursales",
        `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion,tiene_foto,modo,aplicado&sucursal_id=eq.${sid}&modo=eq.RESURTIDO&order=ultima_actualizacion.desc&limit=1000`
      );
      rows = Array.isArray(resA) ? resA : [];
    } catch (eA) {
      if (/aplicado|42703/i.test(String((eA && eA.message) || ""))) {
        try {
          const resM = await window.sivenClient.select(
            "conteo_activo_sucursales",
            `select=id,sucursal_id,codigo_barras,nombre,localizacion,zona,cantidad_contada,usuario,notas,ultima_actualizacion,tiene_foto,modo&sucursal_id=eq.${sid}&modo=eq.RESURTIDO&order=ultima_actualizacion.desc&limit=1000`
          );
          rows = Array.isArray(resM) ? resM : [];
        } catch (eM) {
          if (/modo|42703/i.test(String((eM && eM.message) || ""))) {
            faltaModo = true;
            rows = [];
          } else {
            throw eM;
          }
        }
      } else {
        throw eA;
      }
    }
    state.resurtidoRows = rows;

    const invMap = {};
    for (const it of state.inventario || []) {
      if (Number(it.sucursal_id) === sid && it.codigo_barras) {
        invMap[String(it.codigo_barras).trim().toLowerCase()] = it;
      }
    }
    if (rows.length > 0) {
      const cods = Array.from(new Set(rows.map((r) => String(r.codigo_barras || "").trim()).filter(Boolean)));
      for (let i = 0; i < cods.length; i += 60) {
        const sliceCods = cods.slice(i, i + 60);
        const chunk = sliceCods.map((c) => `"${c.split('"').join('')}"`).join(",");
        const fresh = await safeSelect(
          "inventario_sucursales",
          `select=id,codigo_barras,nombre,localizacion,existencia,precio_compra,precio_venta&sucursal_id=eq.${sid}&eliminado=eq.false&codigo_barras=in.(${encodeURIComponent(chunk)})`
        );
        for (const f of fresh) {
          invMap[String(f.codigo_barras || "").trim().toLowerCase()] = f;
        }
        const faltantesCi = sliceCods.filter((c) => !invMap[c.toLowerCase()] && /[a-zA-Z]/.test(c));
        for (let j = 0; j < faltantesCi.length; j += 15) {
          const orCi = faltantesCi.slice(j, j + 15).map((c) => `codigo_barras.ilike.${encodeURIComponent(escapeIlikeExact(c))}`).join(",");
          const freshCi = await safeSelect(
            "inventario_sucursales",
            `select=id,codigo_barras,nombre,localizacion,existencia,precio_compra,precio_venta&sucursal_id=eq.${sid}&eliminado=eq.false&or=(${orCi})`
          );
          for (const f of freshCi) {
            invMap[String(f.codigo_barras || "").trim().toLowerCase()] = f;
          }
        }
      }
    }
    state.resurtidoInvMap = invMap;
    renderResurtidoAdmin();

    if (stLbl) {
      if (faltaModo) {
        stLbl.textContent = "⚠ Abre SIVEN PC (v2.20.6+) una vez para activar automáticamente Recibir Pedido en este Supabase.";
      } else {
        const huboFin = rows.some((r) => String(r.notas || "").includes("[FINALIZADO]"));
        const tagFin = huboFin ? " · ✅ RECEPCIÓN FINALIZADA POR EMPLEADO" : "";
        stLbl.textContent = rows.length
          ? `🚚 ${rows.length} registro(s) en recepción${tagFin} · ${new Date().toLocaleTimeString("es-MX")}`
          : `⚪ Sin productos en recepción · ${new Date().toLocaleTimeString("es-MX")}`;
      }
    }
    if (showToastMsg) {
      toast(rows.length ? `🔄 Recepción actualizada (${rows.length} registros).` : "Sin productos pendientes de resurtido.");
    }
  } catch (err) {
    if (stLbl) stLbl.textContent = `⚠ ${err.message}`;
  }
}

function buildResurtidoEvaluado() {
  const rows = state.resurtidoRows || [];
  const invMap = state.resurtidoInvMap || {};
  const agrupados = new Map();

  for (const r of rows) {
    const cod = String(r.codigo_barras || "").trim();
    if (!cod) continue;
    const key = cod.toLowerCase();
    const cantRow = Math.round(Number(r.cantidad_contada || 0) * 1000) / 1000;
    if (cantRow <= 0) continue;
    const nomRow = String(r.nombre || "").trim();
    const esDescReal = nomRow && nomRow.toLowerCase() !== key && !/^(no registrado|\[sin registrar\])/i.test(nomRow);
    const usrRow = String(r.usuario || "").trim();
    const locRow = String(r.localizacion || "").trim();
    const notaRow = String(r.notas || "").trim();
    const tsRow = String(r.ultima_actualizacion || "");
    const rowApplied = isColaRowApplied(r);

    if (!agrupados.has(key)) {
      agrupados.set(key, {
        id: r.id,
        rowIds: [r.id],
        pendingRowIds: rowApplied ? [] : [r.id],
        codigo: cod,
        nombre: nomRow || cod,
        tieneDescReal: esDescReal,
        localizacion: locRow,
        llegaronPendiente: rowApplied ? 0 : cantRow,
        llegaronTotal: cantRow,
        allApplied: rowApplied,
        appliedTag: rowApplied ? notaRow : "",
        usuarios: usrRow ? [usrRow] : [],
        actualizado: tsRow || "—",
        tieneFoto: Boolean(r.tiene_foto),
        fotoRowId: r.tiene_foto ? r.id : 0
      });
    } else {
      const g = agrupados.get(key);
      g.rowIds.push(r.id);
      if (!rowApplied) {
        g.pendingRowIds.push(r.id);
        g.llegaronPendiente = Math.round((g.llegaronPendiente + cantRow) * 1000) / 1000;
        g.allApplied = false;
      }
      g.llegaronTotal = Math.round((g.llegaronTotal + cantRow) * 1000) / 1000;
      if (!g.tieneDescReal && esDescReal) { g.nombre = nomRow; g.tieneDescReal = true; }
      if (!g.localizacion && locRow) g.localizacion = locRow;
      if (usrRow && !g.usuarios.includes(usrRow)) g.usuarios.push(usrRow);
      if (tsRow && tsRow > g.actualizado) g.actualizado = tsRow;
      if (r.tiene_foto && !g.fotoRowId) { g.tieneFoto = true; g.fotoRowId = r.id; }
    }
  }

  let piezasSumar = 0;
  let nuevos = 0;
  let costoTotal = 0;
  const detalle = [];

  for (const g of agrupados.values()) {
    const ref = invMap[g.codigo.toLowerCase()];
    const esNuevo = !ref && !g.allApplied;
    const llegaron = g.allApplied ? g.llegaronTotal : g.llegaronPendiente;
    const stockActual = ref ? Math.round(Number(ref.existencia || 0) * 1000) / 1000 : 0;
    const nuevoStock = !g.allApplied ? Math.round((stockActual + llegaron) * 1000) / 1000 : stockActual;
    const cu = ref ? Number(ref.precio_compra || 0) : 0;
    const costoEntrada = (ref && !g.allApplied) ? Math.round(llegaron * cu * 100) / 100 : 0;

    if (esNuevo) {
      nuevos++;
      piezasSumar = Math.round((piezasSumar + llegaron) * 1000) / 1000;
    } else if (!g.allApplied) {
      piezasSumar = Math.round((piezasSumar + llegaron) * 1000) / 1000;
      costoTotal = Math.round((costoTotal + costoEntrada) * 100) / 100;
    }

    detalle.push({
      id: g.id,
      inv_id: ref && ref.id ? Number(ref.id) : 0,
      row_ids: g.rowIds,
      pending_row_ids: g.pendingRowIds,
      codigo: (ref && ref.codigo_barras) ? String(ref.codigo_barras).trim() : g.codigo,
      codigo_cola: g.codigo,
      nombre: (ref && ref.nombre) || g.nombre || g.codigo,
      localizacion: (ref && ref.localizacion) || g.localizacion || "",
      stock_actual: stockActual,
      llegaron,
      nuevo_stock: nuevoStock,
      costo_entrada: costoEntrada,
      es_nuevo: esNuevo,
      aplicado: g.allApplied,
      applied_tag: g.appliedTag,
      usuario: g.usuarios.join(", ") || "—",
      actualizado: g.actualizado,
      tiene_foto: g.tieneFoto,
      foto_row_id: g.fotoRowId
    });
  }
  return { detalle, piezasSumar, nuevos, costoTotal };
}

function renderResurtidoAdmin() {
  const tbody = $("tbody-resurtido-vivo");
  if (!tbody) return;
  const ev = buildResurtidoEvaluado();

  const pendientesAplicar = ev.detalle.filter((x) => !x.aplicado && Number(x.llegaron || 0) > 0);
  $("kr-skus").textContent = String(ev.detalle.length);
  $("kr-piezas").textContent = `+${ev.piezasSumar}`;
  $("kr-nuevos").textContent = String(ev.nuevos);
  $("kr-costo").textContent = money(ev.costoTotal);

  const chip = $("chip-resurtido");
  if (chip) {
    chip.textContent = ev.detalle.length > 0 ? `🚚 Recibir Pedido (${ev.detalle.length})` : "🚚 Recibir Pedido";
  }

  const hasRows = ev.detalle.length > 0;
  $("btn-res-aplicar").disabled = pendientesAplicar.length === 0;
  $("btn-res-vaciar").disabled = !hasRows;

  if (!hasRows) {
    renderClientPager("res-pager-bar", 0, 0, () => {});
    const sid = getActiveResurtidoBranchId();
    const nomSuc = sid ? sucursalName(sid) : "esta sucursal";
    tbody.innerHTML = `<tr><td colspan="9" class="empty-state">⚪ No hay mercancía en recepción para <b>${esc(nomSuc)}</b>.<br>Escanea arriba los productos que llegaron del distribuidor (o pídele a tus empleados que usen <b>🚚 Recibir Pedido</b>) y al finalizar se <b>SUMARÁN</b> al stock actual.</td></tr>`;
    return;
  }

  const resPg = renderClientPager("res-pager-bar", ev.detalle.length, state.resPage, (p) => {
    state.resPage = p;
    renderResurtidoAdmin();
  });
  state.resPage = resPg.page;
  const resSlice = ev.detalle.slice(resPg.start, resPg.end);

  const sid = getActiveResurtidoBranchId();
  tbody.innerHTML = resSlice
    .map((it, relIdx) => {
      const idx = resPg.start + relIdx;
      const horaTxt = String(it.actualizado || "").slice(11, 19) || it.actualizado;
      const fotoBtn = it.tiene_foto && it.foto_row_id
        ? `<button type="button" class="btn btn-cyan btn-xs" title="Ver foto" data-res-foto="${idx}">📷</button>`
        : "";
      const delBtn = `<button type="button" class="btn btn-soft btn-xs" title="Quitar este producto de la recepción sin sumar" data-res-del="${idx}">🗑</button>`;
      let accionHtml = "";
      if (it.es_nuevo) {
        accionHtml = `<div class="inv-actions">${fotoBtn}<button type="button" class="btn btn-accent btn-xs" data-res-add="${idx}">➕ Agregar</button>${delBtn}</div>`;
      } else if (it.aplicado) {
        const lblR = /\[AGREGADO\]/i.test(it.applied_tag) ? "✅ Agregado" : "✅ Sumado";
        accionHtml = `<div class="inv-actions">${fotoBtn}<span class="badge badge-ok">${lblR}</span>${delBtn}</div>`;
      } else {
        accionHtml = `<div class="inv-actions">${fotoBtn}<span style="color:#059669;font-size:11.5px;font-weight:700;">✔ Sumar</span>${delBtn}</div>`;
      }
      return `<tr>
        <td><code>${esc(it.codigo)}</code></td>
        <td><b>${esc(it.nombre)}</b>${it.es_nuevo ? ` <span class="badge badge-warn">✨ Nuevo (precio $0)</span>` : ""}</td>
        <td class="num">${it.stock_actual}</td>
        <td class="num ${it.aplicado ? "" : "dif-pos"}">${it.aplicado ? `${it.llegaron}` : `<b>+${it.llegaron}</b>`}</td>
        <td class="num"><b>${it.nuevo_stock}</b></td>
        <td class="num">${it.es_nuevo || it.aplicado ? "—" : money(it.costo_entrada)}</td>
        <td>${esc(it.usuario)}</td>
        <td>${esc(horaTxt)}</td>
        <td>${accionHtml}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("button[data-res-foto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = ev.detalle[Number(btn.dataset.resFoto)];
      if (it && it.foto_row_id) openConteoFotoModal(it.foto_row_id, it.nombre, it.codigo, it.usuario);
    });
  });

  tbody.querySelectorAll("button[data-res-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = ev.detalle[Number(btn.dataset.resAdd)];
      if (!it) return;
      const nomSug = it.nombre && it.nombre !== it.codigo && !/^(no registrado|\[sin registrar\])/i.test(it.nombre) ? it.nombre : "";
      openNewProductModal({
        sucursal_id: sid,
        codigo_barras: it.codigo,
        nombre: nomSug,
        existencia: Number(it.llegaron || 0),
        localizacion: it.localizacion || "",
        fromResurtido: true,
        colaRowIds: it.row_ids || []
      });
    });
  });

  tbody.querySelectorAll("button[data-res-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = ev.detalle[Number(btn.dataset.resDel)];
      if (it) quitarItemResurtidoVivo(sid, it.codigo, it.nombre, false, it.row_ids || []);
    });
  });
}

async function quitarItemResurtidoVivo(sid, codigo, nombre = "", silencioso = false, rowIds = null) {
  const cod = String(codigo || "").trim();
  if (!sid || !cod) return;
  if (!silencioso) {
    if (!window.confirm(`¿Quitar "${nombre || cod}" (${cod}) de la cola de Recepción sin sumarlo al inventario?`)) {
      return;
    }
  }
  try {
    const ids = Array.isArray(rowIds) ? rowIds.map((x) => Number(x)).filter((x) => x > 0) : [];
    if (ids.length > 0) {
      await window.sivenClient.delete("conteo_activo_sucursales", `id=in.(${ids.join(",")})`);
    } else {
      await window.sivenClient.delete(
        "conteo_activo_sucursales",
        `sucursal_id=eq.${sid}&modo=eq.RESURTIDO&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(cod))}`
      );
    }
    if (!silencioso) {
      toast(`🗑 "${nombre || cod}" retirado de la recepción.`);
      await fetchResurtidoOnly(false, true);
    }
  } catch (err) {
    if (!silencioso) toast(`⚠ Error al quitar producto: ${err.message}`);
  }
}

function updateResPickPreview() {
  const it = state.resPickItem;
  if (!it) return;
  const qty = Math.max(0, Math.round(Number($("res-pick-qty").value || 0) * 1000) / 1000);
  const actual = Math.round(Number(it.existencia || 0) * 1000) / 1000;
  const nuevo = Math.round((actual + qty) * 1000) / 1000;
  $("res-pick-preview").textContent = `Stock final al aplicar: ${actual} + ${qty} = ${nuevo}`;
}

function showAdminResurtidoPick(prod) {
  state.resPickItem = prod;
  $("res-search-results").classList.add("hidden");
  $("res-pick-name").textContent = prod.nombre || prod.codigo_barras;
  $("res-pick-meta").textContent = `Código: ${prod.codigo_barras} · Stock actual: ${Number(prod.existencia || 0)} · Ubicación: ${prod.localizacion || "—"}`;
  $("res-pick-qty").value = "1";
  updateResPickPreview();
  $("res-pick-card").classList.remove("hidden");
  setTimeout(() => {
    $("res-pick-qty").focus();
    try { $("res-pick-qty").select(); } catch (_e) {}
  }, 40);
}

function hideAdminResurtidoPick() {
  state.resPickItem = null;
  $("res-pick-card").classList.add("hidden");
}

async function searchAdminResurtidoProduct(rawQuery, autoPickExact = false) {
  const sid = getActiveResurtidoBranchId();
  const q = String(rawQuery || "").trim();
  const dd = $("res-search-results");
  if (!sid || !q) {
    dd.classList.add("hidden");
    return;
  }
  try {
    const cleanQ = q.replace(/[(),*"]/g, "").trim();
    const orExpr = `codigo_barras.ilike.*${cleanQ}*,clave_alterna.ilike.*${cleanQ}*,nombre.ilike.*${cleanQ}*`;
    const rows = await safeSelect(
      "inventario_sucursales",
      `select=codigo_barras,clave_alterna,nombre,existencia,precio_compra,precio_venta,localizacion&sucursal_id=eq.${sid}&eliminado=eq.false&or=(${encodeURIComponent(orExpr)})&order=nombre.asc&limit=12`
    );
    const exact = rows.find(
      (r) => String(r.codigo_barras || "").trim().toLowerCase() === q.toLowerCase() || String(r.clave_alterna || "").trim().toLowerCase() === q.toLowerCase()
    );
    if (autoPickExact && exact) {
      $("res-inp-scan").value = "";
      showAdminResurtidoPick(exact);
      return;
    }
    if (!rows.length) {
      dd.innerHTML = `<div class="search-result-item"><span>No se encontró "${esc(q)}" en ${esc(sucursalName(sid))}.</span></div>`;
      dd.classList.remove("hidden");
      return;
    }
    dd.innerHTML = rows
      .map(
        (r, i) => `<div class="search-result-item" data-res-sr="${i}">
          <div><b>${esc(r.nombre)}</b><div class="sub">${esc(r.codigo_barras)} · Stock actual: <b>${Number(r.existencia || 0)}</b></div></div>
          <span class="badge badge-ok">Elegir</span>
        </div>`
      )
      .join("");
    dd.classList.remove("hidden");
    dd.querySelectorAll("[data-res-sr]").forEach((el) => {
      el.addEventListener("click", () => {
        const hit = rows[Number(el.dataset.resSr)];
        if (hit) {
          $("res-inp-scan").value = "";
          showAdminResurtidoPick(hit);
        }
      });
    });
  } catch (err) {
    toast(`⚠ Error buscando producto: ${err.message}`);
  }
}

async function addAdminResurtidoPickToQueue() {
  const sid = getActiveResurtidoBranchId();
  const prod = state.resPickItem;
  if (!sid || !prod) return;
  const qty = Math.round(Number($("res-pick-qty").value || 0) * 1000) / 1000;
  if (!qty || qty <= 0) {
    toast("⚠ Ingresa una cantidad mayor a 0.");
    $("res-pick-qty").focus();
    return;
  }

  const cod = String(prod.codigo_barras || "").trim();
  const btn = $("btn-res-pick-add");
  btn.disabled = true;
  try {
    const prevAdmin = (state.resurtidoRows || []).find(
      (r) => String(r.codigo_barras || "").trim().toLowerCase() === cod.toLowerCase() && String(r.usuario || "").toUpperCase() === "ADMIN" && !isColaRowApplied(r)
    );
    const totalAdmin = prevAdmin ? Math.round((Number(prevAdmin.cantidad_contada || 0) + qty) * 1000) / 1000 : qty;
    const ahora = nowISOFull();
    const bodyRes = {
      sucursal_id: sid,
      codigo_barras: cod,
      nombre: String(prod.nombre || cod).slice(0, 220),
      localizacion: String(prod.localizacion || "").slice(0, 200),
      zona: "Recepción de Pedido",
      cantidad_contada: totalAdmin,
      usuario: "ADMIN",
      modo: "RESURTIDO",
      aplicado: false,
      notas: "",
      ultima_actualizacion: ahora
    };
    try {
      await window.sivenClient.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario,modo", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: [bodyRes]
      });
    } catch (eResApl) {
      if (/aplicado|42703/i.test(String((eResApl && eResApl.message) || ""))) {
        const { aplicado: _om, ...bodySinApl } = bodyRes;
        await window.sivenClient.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario,modo", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: [bodySinApl]
        });
      } else {
        throw eResApl;
      }
    }
    hideAdminResurtidoPick();
    toast(`✅ +${qty} ${prod.nombre} agregado a la recepción.`);
    await fetchResurtidoOnly(false, true);
  } catch (err) {
    const em = String((err && err.message) || "");
    if (/modo|42703|42P10|no unique|conflict/i.test(em)) {
      toast("⚠ Actualiza SIVEN en tu PC (v2.20.1+) y ábrelo una vez para activar automáticamente Recibir Pedido en tu Supabase.");
    } else {
      toast(`⚠ Error al agregar a recepción: ${em}`);
    }
  } finally {
    btn.disabled = false;
  }
}

function limpiarNombreResurtidoNuevo(nombreRaw, codigo) {
  const cod = String(codigo || "").trim();
  const raw = String(nombreRaw || "").trim();
  const sinPref = raw.replace(/^(\[sin registrar\]|no registrado)\s*[-:]?\s*/i, "").trim();
  return (sinPref || cod).slice(0, 200);
}

async function crearOReactivarProductoDesdeResurtido(sid, it, ahora) {
  const cod = String(it.codigo || "").trim();
  const cant = Math.round(Number(it.llegaron || 0) * 1000) / 1000;
  const nomLimpio = limpiarNombreResurtidoNuevo(it.nombre, cod);
  const loc = String(it.localizacion || "").trim().slice(0, 200);

  const existing = await safeSelect(
    "inventario_sucursales",
    `select=id,existencia,eliminado,nombre&sucursal_id=eq.${sid}&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(cod))}&limit=1`
  );
  const match = Array.isArray(existing) && existing.length ? existing[0] : null;

  if (match && !match.eliminado) {
    const nuevoStock = Math.round((Number(match.existencia || 0) + cant) * 1000) / 1000;
    await window.sivenClient.update("inventario_sucursales", `id=eq.${match.id}`, {
      existencia: nuevoStock,
      actualizado_por_admin: true,
      ultima_actualizacion: ahora
    });
    return { modo: "sumado", nuevoStock };
  }

  if (match && match.eliminado) {
    await window.sivenClient.update("inventario_sucursales", `id=eq.${match.id}`, {
      nombre: nomLimpio,
      localizacion: loc,
      existencia: cant,
      precio_compra: 0,
      precio_compra_neto: false,
      precio_compra_promedio: 0,
      precio_venta: 0,
      aplica_iva: false,
      tasa_iva: 0,
      stock_minimo: 0,
      stock_maximo: 0,
      actualizado_por_admin: true,
      eliminado: false,
      ultima_actualizacion: ahora
    });
    return { modo: "creado", nuevoStock: cant };
  }

  await window.sivenClient.insert("inventario_sucursales", {
    sucursal_id: sid,
    codigo_barras: cod,
    clave_alterna: "",
    nombre: nomLimpio,
    es_servicio: false,
    es_granel: false,
    requiere_receta: false,
    categoria: "SIN DEFINIR",
    departamento: "SIN DEFINIR",
    unidad_compra: "PZA",
    unidad_venta: "PZA",
    factor: 1,
    aplica_iva: false,
    tasa_iva: 0,
    precio_compra: 0,
    precio_compra_neto: false,
    precio_compra_promedio: 0,
    precio_venta: 0,
    precio_venta_2: 0,
    precio_venta_3: 0,
    precio_venta_4: 0,
    utilidad_1: 0,
    utilidad_2: 0,
    utilidad_3: 0,
    utilidad_4: 0,
    mayoreo_1: 0,
    mayoreo_2: 0,
    mayoreo_3: 0,
    mayoreo_4: 0,
    existencia: cant,
    stock_minimo: 0,
    stock_maximo: 0,
    localizacion: loc,
    clave_sat: "",
    datos_extendidos: "{}",
    actualizado_por_admin: true,
    eliminado: false,
    ultima_actualizacion: ahora
  });
  return { modo: "creado", nuevoStock: cant };
}

async function aplicarResurtidoVivo() {
  const sid = getActiveResurtidoBranchId();
  if (!sid) return;
  const ev = buildResurtidoEvaluado();
  const pendientes = ev.detalle.filter((x) => !x.aplicado && Number(x.llegaron || 0) > 0);
  if (!ev.detalle.length) return;
  if (!pendientes.length) {
    toast("⚠ No hay productos pendientes por aplicar (todos ya están marcados en verde).");
    return;
  }

  const registrados = pendientes.filter((x) => !x.es_nuevo);
  const nuevosPend = pendientes.filter((x) => x.es_nuevo);
  const piezasTotales = Math.round(pendientes.reduce((acc, x) => acc + Number(x.llegaron || 0), 0) * 1000) / 1000;

  const nomSuc = sucursalName(sid);
  const lineasDetalle = [];
  if (registrados.length > 0) {
    lineasDetalle.push(`• Productos existentes a SUMAR al stock actual: ${registrados.length}`);
  }
  if (nuevosPend.length > 0) {
    lineasDetalle.push(`• Productos nuevos a CREAR en Inventario (precio $0 para editar después): ${nuevosPend.length}`);
  }
  lineasDetalle.push(`• Total de piezas a ingresar: +${piezasTotales}`);
  if (ev.costoTotal > 0) {
    lineasDetalle.push(`• Costo estimado de entrada: ${money(ev.costoTotal)}`);
  }

  const msg =
    `¿FINALIZAR RECEPCIÓN Y SUMAR AL INVENTARIO de "${nomSuc}"?\n\n` +
    `${lineasDetalle.join("\n")}\n\n` +
    `Los productos nuevos se darán de alta al instante con su descripción y cantidad para que luego solo edites sus precios en Inventario.\n` +
    `No se borrará ningún producto de esta tabla (quedarán marcados en verde sin duplicarse).`;
  if (!window.confirm(msg)) return;

  const btn = $("btn-res-aplicar");
  const prevTxt = btn.textContent;
  btn.disabled = true;
  btn.textContent = "⏳ Aplicando al inventario...";

  try {
    const ahora = nowISOFull();
    let resRpc = null;
    try {
      resRpc = await window.sivenClient.applyResurtidoAtomic(sid);
    } catch (_eRpc) {
      resRpc = null;
    }

    if (resRpc && resRpc.ok && typeof resRpc.creados === "number") {
      // RPC v2.20.9+ atómico procesó existentes + nuevos de una sola vez
      const nAct = Number(resRpc.actualizados || 0);
      const nCre = Number(resRpc.creados || 0);
      toast(`✅ Resurtido ${resRpc.folio}: ${nAct} sumado(s), ${nCre} nuevo(s) creado(s) (+${resRpc.piezas_sumadas} pzas).`);
    } else if (resRpc && resRpc.ok) {
      // RPC anterior solo procesó existentes -> crear los nuevos directamente desde la PWA
      let creados = 0;
      const idsCreados = [];
      for (const it of nuevosPend) {
        await crearOReactivarProductoDesdeResurtido(sid, it, ahora);
        creados++;
        idsCreados.push(...(it.pending_row_ids || it.row_ids || []));
      }
      if (idsCreados.length) {
        await marcarFilasColaAplicadas(idsCreados, "[AGREGADO]");
      }
      toast(`✅ Resurtido ${resRpc.folio}: ${Number(resRpc.actualizados || 0)} sumado(s) y ${creados} nuevo(s) creado(s) en Inventario.`);
    } else {
      // Respaldo directo (o todos los productos son nuevos con RPC antiguo)
      let actualizados = 0;
      let creados = 0;
      const idsSumados = [];
      const idsCreados = [];
      const detalleReg = [];

      for (const it of registrados) {
        const fresh = it.inv_id > 0
          ? await safeSelect("inventario_sucursales", `select=id,existencia&id=eq.${it.inv_id}&limit=1`)
          : await safeSelect("inventario_sucursales", `select=id,existencia&sucursal_id=eq.${sid}&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(it.codigo))}&eliminado=eq.false&limit=1`);
        if (fresh && fresh[0]) {
          const nuevoStock = Math.round((Number(fresh[0].existencia || 0) + Number(it.llegaron || 0)) * 1000) / 1000;
          await window.sivenClient.update("inventario_sucursales", `id=eq.${fresh[0].id}`, {
            existencia: nuevoStock,
            actualizado_por_admin: true,
            ultima_actualizacion: ahora
          });
          actualizados++;
          idsSumados.push(...(it.pending_row_ids || it.row_ids || []));
          detalleReg.push({ ...it, stock_nuevo: nuevoStock, accion: "SUMADO" });
        }
      }

      for (const it of nuevosPend) {
        const rN = await crearOReactivarProductoDesdeResurtido(sid, it, ahora);
        if (rN.modo === "sumado") {
          actualizados++;
          idsSumados.push(...(it.pending_row_ids || it.row_ids || []));
          detalleReg.push({ ...it, stock_nuevo: rN.nuevoStock, accion: "SUMADO" });
        } else {
          creados++;
          idsCreados.push(...(it.pending_row_ids || it.row_ids || []));
          detalleReg.push({
            ...it,
            nombre: limpiarNombreResurtidoNuevo(it.nombre, it.codigo),
            stock_nuevo: rN.nuevoStock,
            accion: "CREADO"
          });
        }
      }

      const folio = `RES-MOV-${String(Date.now()).slice(-6)}`;
      await window.sivenClient.insert("giros_datos_nube", {
        sucursal_id: sid,
        giro: "COMPRAS_AUDITORIA",
        tipo_registro: "RESURTIDO",
        clave_registro: folio,
        datos_json: JSON.stringify({
          folio,
          fecha: ahora.slice(0, 16),
          origen: "RESURTIDO_PWA",
          estado: "APLICADO",
          actualizados,
          creados,
          total_piezas_sumadas: piezasTotales,
          costo_total: ev.costoTotal,
          detalle: detalleReg
        }),
        eliminado: false,
        ultima_actualizacion: ahora
      });

      if (idsSumados.length) await marcarFilasColaAplicadas(idsSumados, "[SUMADO]");
      if (idsCreados.length) await marcarFilasColaAplicadas(idsCreados, "[AGREGADO]");

      toast(`✅ Resurtido ${folio}: ${actualizados} sumado(s), ${creados} nuevo(s) creado(s) (+${piezasTotales} pzas). Ya puedes editar precios en Inventario.`);
    }

    state.invBajoCache = null;
    await Promise.all([fetchResurtidoOnly(false), fetchInventarioCloud(state.invPage), fetchInventarioKpiSummary()]);
    renderKpisAndRanking();
  } catch (err) {
    toast(`⚠ Error al aplicar resurtido: ${err.message}`);
  } finally {
    btn.textContent = prevTxt;
    renderResurtidoAdmin();
  }
}

async function vaciarResurtidoVivo() {
  const sid = getActiveResurtidoBranchId();
  if (!sid || !state.resurtidoRows.length) return;
  if (!window.confirm(`¿Descartar la recepción de pedido de "${sucursalName(sid)}" SIN sumar nada al inventario?`)) return;
  try {
    await window.sivenClient.delete("conteo_activo_sucursales", `sucursal_id=eq.${sid}&modo=eq.RESURTIDO`);
    toast("🗑 Recepción descartada sin afectar el inventario.");
    await fetchResurtidoOnly(false);
  } catch (err) {
    toast(`⚠ Error al descartar: ${err.message}`);
  }
}

function exportResurtidoCsv() {
  const ev = buildResurtidoEvaluado();
  if (!ev.detalle.length) {
    toast("No hay productos en recepción para exportar.");
    return;
  }
  const lines = ['"Codigo","Producto","Stock Actual","Llegaron","Nuevo Stock","Costo Entrada","Recibio","Hora"'];
  for (const it of ev.detalle) {
    lines.push([
      it.codigo,
      it.nombre,
      it.es_nuevo ? "" : it.stock_actual,
      it.es_nuevo ? "" : it.llegaron,
      it.es_nuevo ? "" : it.nuevo_stock,
      it.es_nuevo ? "" : it.costo_entrada,
      it.usuario,
      it.actualizado
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SIVEN_Resurtido_Sucursal_${getActiveResurtidoBranchId()}.csv`;
  a.click();
  toast("📗 Excel CSV de recepción descargado.");
}

function renderConteosAdmin() {
  const tbody = $("tbody-conteos");
  if (!tbody) return;
  const rows = state.conteos || [];

  const pendientes = rows.filter((r) => {
    const d = safeJsonParse(r.datos_json, {});
    return (d.estado || "PENDIENTE_REVISION") === "PENDIENTE_REVISION";
  }).length;
  const chip = $("chip-conteos");
  if (chip && !(state.conteoVivoRows && state.conteoVivoRows.length)) {
    chip.textContent = pendientes > 0 ? `📋 Conteos (${pendientes})` : "📋 Conteo de Mercancía";
  }

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty-state">Todavía no hay conteos enviados desde celulares ni auditorías ciegas.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((r) => {
      const d = safeJsonParse(r.datos_json, {});
      const est = d.estado || "APLICADO";
      const badgeCls = est === "APLICADO" ? "badge-ok" : (est === "APROBADO_SIN_ACTUALIZAR" ? "badge-navy" : "badge-warn");
      const estLabel = est === "APLICADO" ? "ACTUALIZADO" : (est === "APROBADO_SIN_ACTUALIZAR" ? "SIN ACTUALIZAR" : "PENDIENTE");
      const difC = Number(d.dif_costo_total || 0);
      return `<tr>
        <td>${esc(sucursalName(r.sucursal_id))}</td>
        <td><b>${esc(d.folio || r.clave_registro)}</b></td>
        <td>${esc(d.fecha || r.ultima_actualizacion || "—")}</td>
        <td>${esc(d.alcance || "General")}</td>
        <td>${esc(d.usuario || "—")}</td>
        <td class="num"><span style="color:#dc2626;font-weight:700;">${d.faltantes || 0}</span> / <span style="color:#1d4ed8;font-weight:700;">${d.sobrantes || 0}</span></td>
        <td class="num"><b>${difC >= 0 ? "+" : ""}${money(difC)}</b></td>
        <td><span class="badge ${badgeCls}">${estLabel}</span></td>
        <td><button type="button" class="btn btn-primary btn-sm" data-open-conteo="${r.id}">Ver / Aprobar</button></td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("button[data-open-conteo]").forEach((b) => {
    b.addEventListener("click", () => openConteoDetailModal(Number(b.dataset.openConteo)));
  });
}

async function openConteoDetailModal(rowId) {
  const row = state.conteos.find((x) => Number(x.id) === rowId);
  if (!row) return;
  const d = safeJsonParse(row.datos_json, {});
  state.activeConteo = { row, datos: d };

  $("cd-title").textContent = `📋 Conteo ${d.folio || row.clave_registro} — ${sucursalName(row.sucursal_id)}`;
  const est = d.estado || "APLICADO";
  $("cd-meta").innerHTML =
    `<b>Empleado:</b> ${esc(d.nombre_empleado || d.usuario || "—")} · <b>Zona:</b> ${esc(d.alcance || "General")} · <b>Fecha:</b> ${esc(d.fecha || "—")}<br>` +
    `<b>Faltantes:</b> ${d.faltantes || 0} · <b>Sobrantes:</b> ${d.sobrantes || 0} · <b>Cuadrados:</b> ${d.cuadrados || 0} · <b>Impacto Costo:</b> ${money(d.dif_costo_total || 0)}` +
    (d.notas ? `<br><b>Notas del empleado:</b> ${esc(d.notas)}` : "");

  const det = Array.isArray(d.detalle) ? d.detalle : [];
  const tbodyCd = $("tbody-cd-det");
  const sidDet = Number(row.sucursal_id);
  const invSetSuc = new Set();
  for (const itMem of state.inventario || []) {
    if (Number(itMem.sucursal_id) === sidDet) {
      if (itMem.codigo_barras) invSetSuc.add(String(itMem.codigo_barras).trim().toLowerCase());
      if (itMem.clave_alterna) invSetSuc.add(String(itMem.clave_alterna).trim().toLowerCase());
    }
  }
  const codsNoReg = Array.from(
    new Set(
      det
        .filter((x) => x.estatus === "NO_EN_CATALOGO" && x.codigo)
        .map((x) => String(x.codigo).trim())
    )
  ).filter((c) => !invSetSuc.has(c.toLowerCase()));

  if (codsNoReg.length > 0) {
    try {
      // Consultar TODOS los códigos no registrados en bloques de 60 (sin tope de 50)
      for (let i = 0; i < codsNoReg.length; i += 60) {
        const sliceCods = codsNoReg.slice(i, i + 60);
        const chunk = sliceCods.map((c) => `"${c.split('"').join("")}"`).join(",");
        const found = await safeSelect(
          "inventario_sucursales",
          `select=codigo_barras,clave_alterna&sucursal_id=eq.${sidDet}&eliminado=eq.false&codigo_barras=in.(${encodeURIComponent(chunk)})`
        );
        for (const f of found) {
          if (f.codigo_barras) invSetSuc.add(String(f.codigo_barras).trim().toLowerCase());
          if (f.clave_alterna) invSetSuc.add(String(f.clave_alterna).trim().toLowerCase());
        }
        // Revisar también clave_alterna o diferencias de mayúsculas/minúsculas en los códigos restantes
        const pendientesAlt = sliceCods.filter((c) => !invSetSuc.has(c.toLowerCase()));
        if (pendientesAlt.length > 0) {
          const chunkAlt = pendientesAlt.map((c) => `"${c.split('"').join("")}"`).join(",");
          const foundAlt = await safeSelect(
            "inventario_sucursales",
            `select=codigo_barras,clave_alterna&sucursal_id=eq.${sidDet}&eliminado=eq.false&clave_alterna=in.(${encodeURIComponent(chunkAlt)})`
          );
          for (const f of foundAlt) {
            if (f.codigo_barras) invSetSuc.add(String(f.codigo_barras).trim().toLowerCase());
            if (f.clave_alterna) invSetSuc.add(String(f.clave_alterna).trim().toLowerCase());
          }
          const faltantesCi = pendientesAlt.filter((c) => !invSetSuc.has(c.toLowerCase()) && /[a-zA-Z]/.test(c));
          for (let j = 0; j < faltantesCi.length; j += 15) {
            const orCi = faltantesCi
              .slice(j, j + 15)
              .map((c) => `codigo_barras.ilike.${encodeURIComponent(escapeIlikeExact(c))}`)
              .join(",");
            const freshCi = await safeSelect(
              "inventario_sucursales",
              `select=codigo_barras,clave_alterna&sucursal_id=eq.${sidDet}&eliminado=eq.false&or=(${orCi})`
            );
            for (const f of freshCi) {
              if (f.codigo_barras) invSetSuc.add(String(f.codigo_barras).trim().toLowerCase());
              if (f.clave_alterna) invSetSuc.add(String(f.clave_alterna).trim().toLowerCase());
            }
          }
        }
      }
    } catch (_e) {}
  }
  tbodyCd.innerHTML = det.length
    ? det
        .map((it, idx) => {
          const esNoReg = it.estatus === "NO_EN_CATALOGO";
          const yaEnInv = invSetSuc.has(String(it.codigo || "").trim().toLowerCase());
          const cls =
            it.estatus === "FALTANTE" ? "badge-danger" :
            it.estatus === "SOBRANTE" ? "badge-navy" :
            esNoReg && !yaEnInv ? "badge-warn" : "badge-ok";
          const estTexto = esNoReg ? (yaEnInv ? "✔ EN INVENTARIO" : "NO REGISTRADO") : (it.estatus || "");
          const difVal = Number(it.diferencia || 0);
          const accHtml = esNoReg && !yaEnInv
            ? `<button type="button" class="btn btn-accent btn-xs" data-add-cd-idx="${idx}">➕ Agregar</button>`
            : `<span style="color:${esNoReg && yaEnInv ? "#059669;font-weight:700;" : "#64748b;"}font-size:11px;">${esNoReg && yaEnInv ? "✔ Ya agregado" : "—"}</span>`;
          return `<tr>
            <td><b>${esc(it.nombre || it.codigo)}</b><div style="font-size:11px;color:#64748b;"><code>${esc(it.codigo)}</code>${it.localizacion ? ` · ${esc(it.localizacion)}` : ""}</div></td>
            <td class="num"><b>${Number(it.contado || 0)}</b></td>
            <td class="num">${Number(it.teorico || 0)}</td>
            <td class="num"><b>${difVal > 0 ? "+" : ""}${difVal}</b></td>
            <td class="num">${money(it.dif_costo || 0)}</td>
            <td><span class="badge ${cls}">${esc(estTexto)}</span></td>
            <td>${accHtml}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="7" class="empty-state">Este registro solo contiene resumen (sin partidas detalladas).</td></tr>`;

  tbodyCd.querySelectorAll("button[data-add-cd-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = det[Number(btn.dataset.addCdIdx)];
      if (!it) return;
      $("modal-conteo-det").classList.add("hidden");
      const nombreSugerido = it.nombre && it.nombre !== it.codigo && !/^(no registrado|\[sin registrar\])/i.test(it.nombre) ? it.nombre : "";
      openNewProductModal({
        sucursal_id: Number(row.sucursal_id),
        codigo_barras: it.codigo,
        nombre: nombreSugerido,
        existencia: Number(it.contado || 0),
        localizacion: it.localizacion || "",
        fromConteo: true
      });
    });
  });

  const btnAp = $("btn-cd-aprobar");
  const btnApSin = $("btn-cd-aprobar-sin");
  const yaCerrado = est === "APLICADO" || est === "APROBADO_SIN_ACTUALIZAR";
  const puedeAplicar = !yaCerrado && det.length > 0;
  btnAp.classList.toggle("hidden", !puedeAplicar);
  if (btnApSin) btnApSin.classList.toggle("hidden", !puedeAplicar);
  $("modal-conteo-det").classList.remove("hidden");
}

async function aprobarYAplicarConteo(actualizarInventario = true) {
  if (!state.activeConteo) return;
  const { row, datos } = state.activeConteo;
  const det = Array.isArray(datos.detalle) ? datos.detalle : [];
  const conDiferencia = det.filter(
    (x) => (x.estatus === "FALTANTE" || x.estatus === "SOBRANTE") && Math.abs(Number(x.diferencia || 0)) >= 0.001
  );
  const cuadrados = det.length - conDiferencia.length;

  const msgConfirm = actualizarInventario
    ? `¿APROBAR Y ACTUALIZAR el conteo ${datos.folio} en ${sucursalName(row.sucursal_id)}?\n\n` +
      `• Se actualizarán SOLO ${conDiferencia.length} producto(s) con diferencia.\n` +
      `• ${cuadrados} producto(s) sin diferencia quedarán intactos.`
    : `¿APROBAR SIN ACTUALIZAR el conteo ${datos.folio}?\n\n` +
      `No se modificará ningún stock; quedará archivado como registro de auditoría.`;

  if (!window.confirm(msgConfirm)) return;

  const btnAct = $("btn-cd-aprobar");
  const btnSin = $("btn-cd-aprobar-sin");
  btnAct.disabled = true;
  if (btnSin) btnSin.disabled = true;
  const targetBtn = actualizarInventario ? btnAct : btnSin;
  const prevTxt = targetBtn ? targetBtn.textContent : "";
  if (targetBtn) targetBtn.textContent = actualizarInventario ? "⏳ Actualizando..." : "⏳ Guardando...";

  try {
    const ahora = nowISOFull();
    let actualizados = 0;
    if (actualizarInventario) {
      for (const it of conDiferencia) {
        await window.sivenClient.update(
          "inventario_sucursales",
          `sucursal_id=eq.${row.sucursal_id}&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(it.codigo))}`,
          {
            existencia: Number(it.contado || 0),
            actualizado_por_admin: true,
            ultima_actualizacion: ahora
          }
        );
        actualizados += 1;
      }
    }

    datos.estado = actualizarInventario ? "APLICADO" : "APROBADO_SIN_ACTUALIZAR";
    datos.actualizados = actualizados;
    datos.aprobado_por = window.sivenClient.userEmail || "ADMIN";
    datos.fecha_aprobacion = ahora;

    await window.sivenClient.update("giros_datos_nube", `id=eq.${row.id}`, {
      datos_json: JSON.stringify(datos),
      ultima_actualizacion: ahora
    });

    $("modal-conteo-det").classList.add("hidden");
    toast(
      actualizarInventario
        ? `✅ Stock ajustado solo en ${actualizados} producto(s) con diferencia.`
        : `📝 Auditoría ${datos.folio} aprobada sin modificar el inventario.`
    );
    refreshAllData();
  } catch (err) {
    toast(`⚠ Error al aprobar: ${err.message}`);
  } finally {
    if (targetBtn) targetBtn.textContent = prevTxt;
    btnAct.disabled = false;
    if (btnSin) btnSin.disabled = false;
  }
}

function exportConteoDetailCsv() {
  if (!state.activeConteo) return;
  const { datos } = state.activeConteo;
  const det = Array.isArray(datos.detalle) ? datos.detalle : [];
  const lines = ['"Codigo","Producto","Estante","Contado","Teorico","Diferencia","Impacto Costo","Estatus"'];
  for (const it of det) {
    const row = [
      it.codigo, it.nombre, it.localizacion || "", it.contado, it.teorico, it.diferencia, it.dif_costo, it.estatus
    ].map((v) => `"${String(v == null ? "" : v).split('"').join('""')}"`);
    lines.push(row.join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SIVEN_Conteo_${datos.folio || "auditoria"}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("📗 Detalle del conteo exportado a CSV.");
}

function renderFarmacia() {
  const vista = $("sel-farm-vista").value;
  const q = $("inp-busq-farm").value.trim().toLowerCase();
  const thead = $("thead-farm");
  const tbody = $("tbody-farm");
  const itemsFarm = (state.farmaciaInvCache.length ? state.farmaciaInvCache : state.invPageRows).filter(
    (it) => sucursalGiro(it.sucursal_id) === "Farmacia"
  );

  if (vista === "vigencias") {
    thead.innerHTML = `<tr><th>Sucursal</th><th>Estante</th><th>Medicamento</th><th>Lote</th><th>Caducidad</th><th class="num">Días</th><th>Estatus</th></tr>`;
    const rows = itemsFarm
      .map((it) => ({ it, cad: clasificarCaducidad(it.datos_extendidos) }))
      .filter((x) => x.cad.estatus !== "SIN_FECHA")
      .filter((x) => !q || `${x.it.nombre} ${x.it.localizacion} ${x.cad.lote}`.toLowerCase().includes(q))
      .sort((a, b) => a.cad.dias - b.cad.dias);
    const pg = renderClientPager("farm-pager-bar", rows.length, state.farmPage, (p) => { state.farmPage = p; renderFarmacia(); });
    state.farmPage = pg.page;
    const vis = rows.slice(pg.start, pg.end);
    tbody.innerHTML = vis.length
      ? vis.map(({ it, cad }) => {
          const b = cad.estatus === "CADUCADO" ? "badge-danger" : cad.estatus === "PROX_30" ? "badge-warn" : "badge-ok";
          return `<tr><td>${esc(sucursalName(it.sucursal_id))}</td><td>${esc(it.localizacion || "—")}</td><td><b>${esc(it.nombre)}</b></td><td>${esc(cad.lote)}</td><td>${esc(cad.fecha)}</td><td class="num">${cad.dias}</td><td><span class="badge ${b}">${cad.estatus}</span></td></tr>`;
        }).join("")
      : `<tr><td colspan="7" class="empty-state">Sin lotes con fecha de caducidad registrada.</td></tr>`;
    return;
  }

  if (vista === "controlados") {
    thead.innerHTML = `<tr><th>Sucursal</th><th>Código</th><th>Medicamento Controlado</th><th>Estante</th><th class="num">Stock</th><th class="num">Precio</th></tr>`;
    const rows = itemsFarm
      .filter((it) => it.requiere_receta)
      .filter((it) => !q || `${it.nombre} ${it.codigo_barras} ${it.localizacion}`.toLowerCase().includes(q));
    const pg = renderClientPager("farm-pager-bar", rows.length, state.farmPage, (p) => { state.farmPage = p; renderFarmacia(); });
    state.farmPage = pg.page;
    const vis = rows.slice(pg.start, pg.end);
    tbody.innerHTML = vis.length
      ? vis.map((it) => `<tr><td>${esc(sucursalName(it.sucursal_id))}</td><td><code>${esc(it.codigo_barras)}</code></td><td><b>${esc(it.nombre)}</b></td><td>${esc(it.localizacion || "—")}</td><td class="num">${Number(it.existencia || 0)}</td><td class="num">${money(it.precio_venta)}</td></tr>`).join("")
      : `<tr><td colspan="6" class="empty-state">Sin medicamentos marcados con receta.</td></tr>`;
    return;
  }

  if (vista === "recetas") {
    thead.innerHTML = `<tr><th>Sucursal</th><th>Tipo</th><th>Folio</th><th>Fecha</th><th>Paciente</th><th>Médico / Cédula</th></tr>`;
    const rows = state.recetas.filter((r) => !q || `${r.folio} ${r.paciente_nombre} ${r.medico_nombre} ${r.medico_cedula}`.toLowerCase().includes(q));
    const pg = renderClientPager("farm-pager-bar", rows.length, state.farmPage, (p) => { state.farmPage = p; renderFarmacia(); });
    state.farmPage = pg.page;
    const vis = rows.slice(pg.start, pg.end);
    tbody.innerHTML = vis.length
      ? vis.map((r) => `<tr><td>${esc(sucursalName(r.sucursal_id))}</td><td><span class="badge badge-navy">${esc(r.tipo_registro)}</span></td><td><b>${esc(r.folio)}</b></td><td>${esc(String(r.fecha_iso || "").slice(0, 16))}</td><td>${esc(r.paciente_nombre || "—")}</td><td>${esc(r.medico_nombre || "—")} ${r.medico_cedula ? `(${esc(r.medico_cedula)})` : ""}</td></tr>`).join("")
      : `<tr><td colspan="6" class="empty-state">Sin recetas emitidas o bitácora COESPRIS.</td></tr>`;
    return;
  }

  thead.innerHTML = `<tr><th>Sucursal</th><th>Expediente</th><th>Paciente</th><th>Teléfono</th><th>Alergias</th></tr>`;
  const rows = state.expedientes.filter((e) => !q || `${e.expediente_id} ${e.nombre} ${e.telefono} ${e.alergias}`.toLowerCase().includes(q));
  const pg = renderClientPager("farm-pager-bar", rows.length, state.farmPage, (p) => { state.farmPage = p; renderFarmacia(); });
  state.farmPage = pg.page;
  const vis = rows.slice(pg.start, pg.end);
  tbody.innerHTML = vis.length
    ? vis.map((e) => `<tr><td>${esc(sucursalName(e.sucursal_id))}</td><td><b>${esc(e.expediente_id)}</b></td><td>${esc(e.nombre)}</td><td>${esc(e.telefono || "—")}</td><td>${e.alergias ? `<span class="badge badge-danger">${esc(e.alergias)}</span>` : "Ninguna"}</td></tr>`).join("")
    : `<tr><td colspan="5" class="empty-state">Sin expedientes clínicos registrados.</td></tr>`;
}

function renderAbarrotes() {
  const vista = $("sel-ab-vista").value;
  const q = $("inp-busq-ab").value.trim().toLowerCase();
  const thead = $("thead-ab");
  const tbody = $("tbody-ab");
  const itemsAb = (state.abarrotesInvCache.length ? state.abarrotesInvCache : state.invPageRows).filter(
    (it) => state.selectedSucursalId > 0 || GIROS_ABARROTES.has(sucursalGiro(it.sucursal_id))
  );

  if (vista === "bajo") {
    thead.innerHTML = `<tr><th>Sucursal</th><th>Producto</th><th>Pasillo / Anaquel</th><th class="num">Stock</th><th class="num">Mín.</th><th class="num">Venta</th></tr>`;
    const rows = itemsAb
      .filter((it) => !it.es_servicio && Number(it.existencia || 0) <= Number(it.stock_minimo || 0))
      .filter((it) => !q || `${it.nombre} ${it.localizacion} ${it.codigo_barras}`.toLowerCase().includes(q));
    const pg = renderClientPager("ab-pager-bar", rows.length, state.abPage, (p) => { state.abPage = p; renderAbarrotes(); });
    state.abPage = pg.page;
    const vis = rows.slice(pg.start, pg.end);
    tbody.innerHTML = vis.length
      ? vis.map((it) => `<tr><td>${esc(sucursalName(it.sucursal_id))}</td><td><b>${esc(it.nombre)}</b></td><td>${esc(it.localizacion || "—")}</td><td class="num"><span class="badge badge-danger">${Number(it.existencia || 0)}</span></td><td class="num">${Number(it.stock_minimo || 0)}</td><td class="num">${money(it.precio_venta)}</td></tr>`).join("")
      : `<tr><td colspan="6" class="empty-state">Todo el stock de abarrotes está sano.</td></tr>`;
    return;
  }

  if (vista === "fefo") {
    thead.innerHTML = `<tr><th>Sucursal</th><th>Anaquel</th><th>Producto</th><th>Lote</th><th>Caducidad</th><th class="num">Días</th><th>Estatus</th></tr>`;
    const rows = itemsAb
      .map((it) => ({ it, cad: clasificarCaducidad(it.datos_extendidos) }))
      .filter((x) => x.cad.estatus !== "SIN_FECHA")
      .filter((x) => !q || `${x.it.nombre} ${x.it.localizacion} ${x.cad.lote}`.toLowerCase().includes(q))
      .sort((a, b) => a.cad.dias - b.cad.dias);
    const pg = renderClientPager("ab-pager-bar", rows.length, state.abPage, (p) => { state.abPage = p; renderAbarrotes(); });
    state.abPage = pg.page;
    const vis = rows.slice(pg.start, pg.end);
    tbody.innerHTML = vis.length
      ? vis.map(({ it, cad }) => {
          const b = cad.estatus === "CADUCADO" ? "badge-danger" : cad.estatus === "PROX_30" ? "badge-warn" : "badge-ok";
          return `<tr><td>${esc(sucursalName(it.sucursal_id))}</td><td>${esc(it.localizacion || "—")}</td><td><b>${esc(it.nombre)}</b></td><td>${esc(cad.lote)}</td><td>${esc(cad.fecha)}</td><td class="num">${cad.dias}</td><td><span class="badge ${b}">${cad.estatus}</span></td></tr>`;
        }).join("")
      : `<tr><td colspan="7" class="empty-state">Sin productos perecederos con caducidad capturada.</td></tr>`;
    return;
  }

  thead.innerHTML = `<tr><th>Fecha</th><th>Sucursal</th><th>Folio</th><th>Vendedor</th><th class="num">Artículos</th><th class="num">Total</th></tr>`;
  const rows = getFilteredVentas().filter(
    (v) => (state.selectedSucursalId > 0 || GIROS_ABARROTES.has(sucursalGiro(v.sucursal_id))) && (!q || `${v.vendedor} ${v.folio_local} ${sucursalName(v.sucursal_id)}`.toLowerCase().includes(q))
  );
  const pg = renderClientPager("ab-pager-bar", rows.length, state.abPage, (p) => { state.abPage = p; renderAbarrotes(); });
  state.abPage = pg.page;
  const vis = rows.slice(pg.start, pg.end);
  tbody.innerHTML = vis.length
    ? vis.map((v) => `<tr><td>${esc(String(v.fecha || "").slice(0, 16))}</td><td>${esc(sucursalName(v.sucursal_id))}</td><td>#${v.folio_local}</td><td>${esc(v.vendedor || "—")}</td><td class="num">${Number(v.articulos_total || 0)}</td><td class="num"><b>${money(v.total)}</b></td></tr>`).join("")
    : `<tr><td colspan="6" class="empty-state">Sin ventas en el periodo seleccionado.</td></tr>`;
}

function renderClientes() {
  const q = $("inp-busq-cli").value.trim().toLowerCase();
  const rows = state.clientes.filter((c) => !q || `${c.nombre} ${c.rfc} ${c.telefono} ${c.celular}`.toLowerCase().includes(q));
  const tbody = $("tbody-cli");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Sin clientes registrados en la nube.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows
    .slice(0, 200)
    .map(
      (c) => `<tr>
        <td>${esc(sucursalName(c.sucursal_id))}</td>
        <td><b>${esc(c.nombre)}</b><div style="font-size:11px;color:#64748b;">${esc(c.rfc || c.grupo || "")}</div></td>
        <td>${esc(c.celular || c.telefono || "—")}</td>
        <td class="num"><b>${Number(c.puntos || 0).toFixed(2)}</b></td>
        <td class="num">${money(c.monedero)}</td>
        <td><button type="button" class="btn btn-soft btn-sm" data-edit-pts="${c.id}">🅿 Ajustar</button></td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("button[data-edit-pts]").forEach((btn) => {
    btn.addEventListener("click", () => openPuntosModal(Number(btn.dataset.editPts)));
  });
}

function renderEquipo() {
  $("tbody-sucs").innerHTML = state.sucursales.length
    ? state.sucursales
        .map(
          (s) => `<tr>
            <td><b>#${s.id}</b></td>
            <td><b>${esc(s.nombre)}</b></td>
            <td><span class="badge badge-navy">${esc(s.tipo_pagina || "Página Base")}</span></td>
            <td>${esc(s.direccion || "—")}</td>
            <td><span class="badge ${s.activa !== false ? "badge-ok" : "badge-danger"}">${s.activa !== false ? "Activa" : "Inactiva"}</span></td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="empty-state">Sin sucursales.</td></tr>`;

  const tbodyE = $("tbody-emps");
  tbodyE.innerHTML = state.empleados.length
    ? state.empleados
        .map(
          (e) => `<tr>
            <td>${esc(sucursalName(e.sucursal_id))}</td>
            <td><b>${esc(e.usuario)}</b></td>
            <td>${esc(e.nombre_completo || "—")}</td>
            <td><span class="badge badge-navy">${esc(e.rol)}</span></td>
            <td><span class="badge ${e.activo !== false ? "badge-ok" : "badge-danger"}">${e.activo !== false ? "Activo" : "Bloqueado"}</span></td>
            <td><button type="button" class="btn btn-soft btn-sm" data-toggle-emp="${e.id}">${e.activo !== false ? "Desactivar" : "Activar"}</button></td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="empty-state">Sin empleados sincronizados.</td></tr>`;

  tbodyE.querySelectorAll("button[data-toggle-emp]").forEach((btn) => {
    btn.addEventListener("click", () => toggleEmpleadoActivo(Number(btn.dataset.toggleEmp)));
  });
}

async function fetchRebalanceoCloud() {
  if (!state.sucursales || state.sucursales.length < 2) {
    state.rebalanceoRows = [];
    renderTraspasosYRebalanceo();
    return;
  }
  try {
    // 1. Intentar RPC ligero en PostgreSQL que analiza todo el catálogo en servidor (< 5 KB)
    const rpc = await window.sivenClient.callAdminRpc("siven_pwa_sugerencias_rebalanceo", {});
    if (rpc && rpc.ok && Array.isArray(rpc.data)) {
      state.rebalanceoRows = rpc.data.map((s) => ({
        cod: s.codigo_barras,
        nombre: s.nombre,
        orig_sucursal_id: Number(s.orig_sucursal_id),
        orig_existencia: Number(s.orig_existencia || 0),
        dest_sucursal_id: Number(s.dest_sucursal_id),
        dest_existencia: Number(s.dest_existencia || 0),
        cant: Number(s.sugerido || 1)
      }));
      renderTraspasosYRebalanceo();
      return;
    }

    // 2. Respaldo ligero sin RPC: consultar solo códigos con stock bajo y buscarlos en otras sucursales
    const lowRows = await safeSelect(
      "inventario_sucursales",
      "select=sucursal_id,codigo_barras,nombre,existencia,stock_minimo&eliminado=eq.false&es_servicio=eq.false&existencia=lte.5&order=existencia.asc&limit=120"
    );
    const cods = Array.from(new Set(lowRows.map((x) => String(x.codigo_barras || "").trim()).filter(Boolean))).slice(0, 80);
    if (!cods.length) {
      state.rebalanceoRows = [];
      renderTraspasosYRebalanceo();
      return;
    }
    const allMatch = [];
    for (let i = 0; i < cods.length; i += 40) {
      const chunk = cods.slice(i, i + 40).map((c) => `"${c.split('"').join("")}"`).join(",");
      const batch = await safeSelect(
        "inventario_sucursales",
        `select=sucursal_id,codigo_barras,nombre,existencia,stock_minimo&eliminado=eq.false&es_servicio=eq.false&codigo_barras=in.(${encodeURIComponent(chunk)})`
      );
      allMatch.push(...batch);
    }
    const porCodigo = {};
    for (const it of allMatch) {
      const c = String(it.codigo_barras || "").trim();
      if (!c) continue;
      if (!porCodigo[c]) porCodigo[c] = [];
      porCodigo[c].push(it);
    }
    const sugerencias = [];
    for (const [cod, arr] of Object.entries(porCodigo)) {
      if (arr.length < 2) continue;
      const sobrantes = arr.filter((x) => Number(x.existencia || 0) >= Math.max(10, Number(x.stock_minimo || 0) * 3));
      const faltantes = arr.filter((x) => Number(x.existencia || 0) <= Number(x.stock_minimo || 0));
      if (sobrantes.length && faltantes.length) {
        const orig = sobrantes.sort((a, b) => Number(b.existencia) - Number(a.existencia))[0];
        const dest = faltantes.sort((a, b) => Number(a.existencia) - Number(b.existencia))[0];
        if (Number(orig.sucursal_id) !== Number(dest.sucursal_id)) {
          const cant = Math.max(1, Math.floor((Number(orig.existencia) - Number(dest.existencia)) / 3));
          sugerencias.push({
            cod,
            nombre: orig.nombre,
            orig_sucursal_id: Number(orig.sucursal_id),
            orig_existencia: Number(orig.existencia || 0),
            dest_sucursal_id: Number(dest.sucursal_id),
            dest_existencia: Number(dest.existencia || 0),
            cant
          });
        }
      }
    }
    state.rebalanceoRows = sugerencias.slice(0, 40);
    renderTraspasosYRebalanceo();
  } catch (_e) {}
}

function renderTraspasosYRebalanceo() {
  const sugerencias = state.rebalanceoRows || [];
  $("tbody-reb").innerHTML = sugerencias.length
    ? sugerencias.slice(0, 40).map((s) => `<tr>
        <td><code>${esc(s.cod)}</code></td>
        <td><b>${esc(s.nombre)}</b></td>
        <td>${esc(sucursalName(s.orig_sucursal_id))} (${Number(s.orig_existencia)})</td>
        <td>${esc(sucursalName(s.dest_sucursal_id))} (<span style="color:#dc2626;font-weight:700;">${Number(s.dest_existencia)}</span>)</td>
        <td class="num"><span class="badge badge-ok">${s.cant} pzas</span></td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="empty-state">No hay desbalances de inventario entre sucursales por ahora.</td></tr>`;

  $("tbody-trasp").innerHTML = state.traspasos.length
    ? state.traspasos.map((t) => `<tr>
        <td><b>${esc(t.folio)}</b></td>
        <td>${esc(t.tipo)}</td>
        <td>${esc(t.sucursal_origen_nombre)} → ${esc(t.sucursal_destino_nombre)}</td>
        <td>${esc(t.fecha_envio || "—")}</td>
        <td class="num">${money(t.total)}</td>
        <td><span class="badge ${t.estado === "APLICADO" ? "badge-ok" : "badge-warn"}">${esc(t.estado)}</span></td>
      </tr>`).join("")
    : `<tr><td colspan="6" class="empty-state">Sin traspasos registrados.</td></tr>`;
}

function renderOtrosGiros() {
  const vista = $("sel-otros-vista").value;
  const fuente =
    vista === "gym" ? state.gymDatos :
    vista === "rest" ? state.restDatos :
    vista === "pap" ? state.papDatos :
    state.girosDatos;

  $("tbody-otros").innerHTML = fuente.length
    ? fuente.slice(0, 150).map((r) => {
        const dj = safeJsonParse(r.datos_json, {});
        const det = dj.nombre || dj.cliente || dj.mesa || dj.descripcion || dj.plan_nombre || JSON.stringify(dj).slice(0, 70);
        return `<tr>
          <td>${esc(sucursalName(r.sucursal_id))}</td>
          <td><span class="badge badge-navy">${esc(r.giro ? `${r.giro} · ${r.tipo_registro}` : r.tipo_registro)}</span></td>
          <td><b>${esc(r.clave_registro)}</b></td>
          <td>${esc(det)}</td>
          <td>${esc(r.ultima_actualizacion || "—")}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="5" class="empty-state">Sin registros sincronizados para esta vista.</td></tr>`;
}

function renderWhatsApp() {
  const tbody = $("tbody-wa");
  if (!state.waConvs.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No hay conversaciones de WhatsApp en Supabase todavía.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.waConvs
    .map(
      (c) => `<tr>
        <td>${esc(sucursalName(c.sucursal_id))}</td>
        <td><b>${esc(c.nombre_cliente || c.telefono)}</b><div style="font-size:11px;color:#64748b;">${esc(c.telefono)}</div></td>
        <td>${esc((c.ultimo_mensaje || "").slice(0, 60))}</td>
        <td><span class="badge ${c.modo_bot ? "badge-navy" : "badge-warn"}">${c.modo_bot ? "🤖 Bot" : "👤 Asesor"}</span></td>
        <td><button type="button" class="btn btn-soft btn-sm" data-wa-open="${c.id}">Ver Chat</button></td>
      </tr>`
    )
    .join("");

  tbody.querySelectorAll("button[data-wa-open]").forEach((btn) => {
    btn.addEventListener("click", () => openWaChatModal(Number(btn.dataset.waOpen)));
  });
}

// ==================== ACCIONES REMOTAS (ESCRITURA EN SUPABASE) ====================
function populateProductSucursalSelect(selectedSid = 0) {
  const sel = $("ep-sucursal");
  if (!sel) return;
  const sucs = state.sucursales || [];
  sel.innerHTML = sucs
    .map((s) => `<option value="${s.id}">${esc(s.nombre)} [${esc(s.tipo_pagina || "Base")}]</option>`)
    .join("");
  const target = Number(selectedSid || state.selectedSucursalId || (sucs[0] && sucs[0].id) || 0);
  if (target > 0) sel.value = String(target);
}

function getPerfilGiroPwa(tipoPagina) {
  const key = String(tipoPagina || "Página Base").trim();
  if (PERFILES_GIRO_PWA[key]) return PERFILES_GIRO_PWA[key];
  const low = key.toLowerCase();
  for (const [k, v] of Object.entries(PERFILES_GIRO_PWA)) {
    if (k.toLowerCase() === low) return v;
  }
  return PERFILES_GIRO_PWA["Página Base"];
}

function getBranchTipoPaginaById(sucId) {
  const s = (state.sucursales || []).find((x) => Number(x.id) === Number(sucId));
  return s ? String(s.tipo_pagina || "Página Base") : "Página Base";
}

function fillSelectWithOptions(selEl, customInpEl, optionsList, currentValue, defaultVal = "SIN DEFINIR", allowCustom = true) {
  if (!selEl) return;
  const valStr = String(currentValue || "").trim() || defaultVal;
  const seen = new Set();
  const cleanOpts = [];
  const pushOpt = (v) => {
    const s = String(v || "").trim();
    if (!s) return;
    const low = s.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      cleanOpts.push(s);
    }
  };
  for (const o of optionsList || []) pushOpt(o);
  pushOpt(valStr);

  selEl.innerHTML = "";
  for (const o of cleanOpts) {
    const opt = document.createElement("option");
    opt.value = o;
    opt.textContent = o;
    selEl.appendChild(opt);
  }
  if (allowCustom) {
    const optCustom = document.createElement("option");
    optCustom.value = "__OTRA__";
    optCustom.textContent = "➕ Escribir otra...";
    selEl.appendChild(optCustom);
  }
  // Seleccionar el valor actual (respetando coincidencia exacta o sin distinguir mayúsculas)
  const matchOpt = cleanOpts.find((x) => x.toLowerCase() === valStr.toLowerCase()) || cleanOpts[0] || defaultVal;
  selEl.value = matchOpt;
  if (customInpEl) {
    customInpEl.value = "";
    customInpEl.classList.add("hidden");
  }
}

function populateProductDropdownsForBranch(sucId, curCat = "SIN DEFINIR", curDep = "SIN DEFINIR", curUc = "PZA", curUv = "PZA", keepReceta = false) {
  const tipoPag = getBranchTipoPaginaById(sucId);
  const perfil = getPerfilGiroPwa(tipoPag);

  const extraCats = [];
  const extraDeps = [];
  const extraUnis = [];
  for (const it of state.inventario || []) {
    if (it.categoria) extraCats.push(it.categoria);
    if (it.departamento) extraDeps.push(it.departamento);
    if (it.unidad_compra) extraUnis.push(it.unidad_compra);
    if (it.unidad_venta) extraUnis.push(it.unidad_venta);
  }

  fillSelectWithOptions($("ep-cat"), $("ep-cat-custom"), [...perfil.categorias, ...extraCats], curCat, "SIN DEFINIR", true);
  fillSelectWithOptions($("ep-depto"), $("ep-depto-custom"), [...perfil.departamentos, ...extraDeps], curDep, "SIN DEFINIR", true);
  fillSelectWithOptions($("ep-uc"), null, [...perfil.unidades, ...extraUnis, "PZA", "KG", "LT", "MTR", "CAJA", "PAQ", "SERV"], curUc, "PZA", false);
  fillSelectWithOptions($("ep-uv"), null, [...perfil.unidades, ...extraUnis, "PZA", "KG", "LT", "MTR", "CAJA", "PAQ", "SERV"], curUv, "PZA", false);

  const recWrap = $("ep-receta-wrap");
  if (recWrap) {
    const esFarm = tipoPag.toLowerCase().includes("farmacia") || Boolean(keepReceta);
    recWrap.classList.toggle("hidden", !esFarm);
  }
}

function readProductSelectValue(selId, customId, fallbackVal) {
  const sel = $(selId);
  if (!sel) return fallbackVal;
  if (sel.value === "__OTRA__") {
    const cus = $(customId) ? $(customId).value.trim() : "";
    return cus || fallbackVal;
  }
  return sel.value.trim() || fallbackVal;
}

function syncEpIvaState() {
  const chk = $("ep-iva");
  const inp = $("ep-tasa-iva");
  if (!chk || !inp) return;
  inp.disabled = !chk.checked;
  if (chk.checked && (!inp.value || Number(inp.value) <= 0)) {
    inp.value = "16";
  }
}

function recalcEpPv1FromUtil() {
  const pc = Number($("ep-compra").value || 0);
  const u = Number($("ep-util1").value || 0);
  if (pc > 0) {
    $("ep-venta").value = String(Math.round(pc * (1 + u / 100) * 100) / 100);
  }
}

function recalcEpUtilFromPv1() {
  const pc = Number($("ep-compra").value || 0);
  const pv = Number($("ep-venta").value || 0);
  if (pc > 0 && pv > 0) {
    $("ep-util1").value = String(Math.round(((pv - pc) / pc) * 10000) / 100);
  } else if (pc <= 0) {
    $("ep-util1").value = "0";
  }
}

function openNewProductModal(prefill = null) {
  if (!state.sucursales || !state.sucursales.length) {
    toast("⚠ Primero debes tener al menos una sucursal registrada.");
    return;
  }
  const pf = prefill && typeof prefill === "object" ? prefill : {};
  const fromConteo = Boolean(pf.fromConteo);
  const fromResurtido = Boolean(pf.fromResurtido);
  $("ep-mode").value = fromResurtido ? "from_resurtido" : (fromConteo ? "from_conteo" : "create");
  state.resurtidoPendingRemoveCode = fromResurtido ? String(pf.codigo_barras || "").trim() : "";
  state.pendingMarkColaRowIds = (fromConteo || fromResurtido) && Array.isArray(pf.colaRowIds) ? pf.colaRowIds.slice() : [];
  $("ep-id").value = "";
  $("ep-orig-codigo").value = "";
  $("ep-orig-sucursal").value = "";
  $("ep-modal-title").textContent = fromResurtido
    ? "➕ Registrar Producto del Pedido"
    : (fromConteo ? "➕ Registrar Producto del Conteo" : "➕ Nuevo Producto en Nube");
  $("ep-submit-btn").textContent = "💾 Agregar Producto en Supabase";

  const targetSid = pf.sucursal_id || state.selectedSucursalId || state.sucursales[0].id;
  populateProductSucursalSelect(targetSid);
  $("ep-sucursal").disabled = fromConteo || fromResurtido;

  populateProductDropdownsForBranch(
    $("ep-sucursal").value,
    pf.categoria || "SIN DEFINIR",
    pf.departamento || "SIN DEFINIR",
    pf.unidad_compra || "PZA",
    pf.unidad_venta || "PZA",
    Boolean(pf.requiere_receta)
  );

  $("ep-codigo").value = pf.codigo_barras || "";
  $("ep-alt").value = pf.clave_alterna || "";
  $("ep-nombre").value = pf.nombre || "";
  $("ep-factor").value = pf.factor !== undefined ? Number(pf.factor) : 1;
  $("ep-ubic").value = pf.localizacion || "";
  $("ep-sat").value = pf.clave_sat || "";
  populateProviderDatalist();
  $("ep-prov").value = pf.proveedor || extractProviderFromExt(pf.datos_extendidos) || "";
  $("ep-datos-ext").value = typeof pf.datos_extendidos === "string" && pf.datos_extendidos ? pf.datos_extendidos : "{}";

  // IVA siempre desactivado por defecto en productos nuevos
  $("ep-iva").checked = Boolean(pf.aplica_iva);
  $("ep-tasa-iva").value = pf.tasa_iva !== undefined && Number(pf.tasa_iva) > 0 ? Number(pf.tasa_iva) : 16;
  syncEpIvaState();

  $("ep-granel").checked = Boolean(pf.es_granel);
  $("ep-servicio").checked = Boolean(pf.es_servicio);
  $("ep-receta").checked = Boolean(pf.requiere_receta);

  $("ep-compra").value = pf.precio_compra !== undefined ? Number(pf.precio_compra) : 0;
  $("ep-compra-neto").checked = Boolean(pf.precio_compra_neto);
  $("ep-venta").value = pf.precio_venta !== undefined ? Number(pf.precio_venta) : 0;
  $("ep-util1").value = pf.utilidad_1 !== undefined ? Number(pf.utilidad_1) : 0;
  $("ep-pv2").value = pf.precio_venta_2 !== undefined ? Number(pf.precio_venta_2) : 0;
  $("ep-m2").value = pf.mayoreo_2 !== undefined ? Number(pf.mayoreo_2) : 0;
  $("ep-pv3").value = pf.precio_venta_3 !== undefined ? Number(pf.precio_venta_3) : 0;
  $("ep-m3").value = pf.mayoreo_3 !== undefined ? Number(pf.mayoreo_3) : 0;
  $("ep-pv4").value = pf.precio_venta_4 !== undefined ? Number(pf.precio_venta_4) : 0;
  $("ep-m4").value = pf.mayoreo_4 !== undefined ? Number(pf.mayoreo_4) : 0;
  $("ep-stock").value = pf.existencia !== undefined ? Number(pf.existencia) : 0;
  $("ep-min").value = pf.stock_minimo !== undefined ? Number(pf.stock_minimo) : 0;
  $("ep-max").value = pf.stock_maximo !== undefined ? Number(pf.stock_maximo) : 0;

  $("modal-edit-prod").classList.remove("hidden");
  setTimeout(() => {
    if (!$("ep-codigo").value.trim()) $("ep-codigo").focus();
    else if (!$("ep-nombre").value.trim()) $("ep-nombre").focus();
    else $("ep-compra").focus();
  }, 40);
}

function openEditProductModal(id) {
  const it = findLoadedProductById(id);
  if (!it) return;
  $("ep-mode").value = "edit";
  state.resurtidoPendingRemoveCode = "";
  state.pendingMarkColaRowIds = [];
  $("ep-id").value = String(it.id);
  $("ep-orig-codigo").value = String(it.codigo_barras || "").trim();
  $("ep-orig-sucursal").value = String(it.sucursal_id || "");
  $("ep-modal-title").textContent = "✏ Editar Producto en Nube";
  $("ep-submit-btn").textContent = "💾 Guardar Cambios en Supabase";

  populateProductSucursalSelect(it.sucursal_id);
  $("ep-sucursal").disabled = true;

  populateProductDropdownsForBranch(
    it.sucursal_id,
    it.categoria || "SIN DEFINIR",
    it.departamento || "SIN DEFINIR",
    it.unidad_compra || "PZA",
    it.unidad_venta || "PZA",
    Boolean(it.requiere_receta)
  );

  $("ep-codigo").value = it.codigo_barras || "";
  $("ep-alt").value = it.clave_alterna || "";
  $("ep-nombre").value = it.nombre || "";
  $("ep-factor").value = it.factor != null && Number(it.factor) > 0 ? Number(it.factor) : 1;
  $("ep-ubic").value = it.localizacion || "";
  $("ep-sat").value = it.clave_sat || "";
  populateProviderDatalist();
  $("ep-prov").value = extractProviderFromExt(it.datos_extendidos) || "";
  $("ep-datos-ext").value = typeof it.datos_extendidos === "string" && it.datos_extendidos ? it.datos_extendidos : "{}";

  $("ep-iva").checked = Boolean(it.aplica_iva);
  $("ep-tasa-iva").value = it.tasa_iva != null && Number(it.tasa_iva) > 0 ? Number(it.tasa_iva) : 16;
  syncEpIvaState();

  $("ep-granel").checked = Boolean(it.es_granel);
  $("ep-servicio").checked = Boolean(it.es_servicio);
  $("ep-receta").checked = Boolean(it.requiere_receta);

  $("ep-compra").value = Number(it.precio_compra || 0);
  $("ep-compra-neto").checked = Boolean(it.precio_compra_neto);
  $("ep-venta").value = Number(it.precio_venta || 0);
  $("ep-util1").value = Number(it.utilidad_1 || 0);
  if (Number(it.utilidad_1 || 0) === 0 && Number(it.precio_compra || 0) > 0 && Number(it.precio_venta || 0) > 0) {
    recalcEpUtilFromPv1();
  }
  $("ep-pv2").value = Number(it.precio_venta_2 || 0);
  $("ep-m2").value = Number(it.mayoreo_2 || 0);
  $("ep-pv3").value = Number(it.precio_venta_3 || 0);
  $("ep-m3").value = Number(it.mayoreo_3 || 0);
  $("ep-pv4").value = Number(it.precio_venta_4 || 0);
  $("ep-m4").value = Number(it.mayoreo_4 || 0);
  $("ep-stock").value = Number(it.existencia || 0);
  $("ep-min").value = it.stock_minimo != null ? Number(it.stock_minimo) : 0;
  $("ep-max").value = it.stock_maximo != null ? Number(it.stock_maximo) : 0;

  $("modal-edit-prod").classList.remove("hidden");
}

function openDuplicateProductModal(id) {
  const it = findLoadedProductById(id);
  if (!it) return;
  $("ep-mode").value = "duplicate";
  state.resurtidoPendingRemoveCode = "";
  state.pendingMarkColaRowIds = [];
  $("ep-id").value = "";
  $("ep-orig-codigo").value = "";
  $("ep-orig-sucursal").value = "";
  $("ep-modal-title").textContent = "📋 Duplicar Producto en Nube";
  $("ep-submit-btn").textContent = "📋 Crear Copia en Supabase";

  populateProductSucursalSelect(it.sucursal_id);
  $("ep-sucursal").disabled = false;

  populateProductDropdownsForBranch(
    it.sucursal_id,
    it.categoria || "SIN DEFINIR",
    it.departamento || "SIN DEFINIR",
    it.unidad_compra || "PZA",
    it.unidad_venta || "PZA",
    Boolean(it.requiere_receta)
  );

  $("ep-codigo").value = "";
  $("ep-alt").value = it.clave_alterna || "";
  $("ep-nombre").value = it.nombre || "";
  $("ep-factor").value = it.factor != null && Number(it.factor) > 0 ? Number(it.factor) : 1;
  $("ep-ubic").value = it.localizacion || "";
  $("ep-sat").value = it.clave_sat || "";
  populateProviderDatalist();
  $("ep-prov").value = extractProviderFromExt(it.datos_extendidos) || "";
  $("ep-datos-ext").value = typeof it.datos_extendidos === "string" && it.datos_extendidos ? it.datos_extendidos : "{}";

  $("ep-iva").checked = Boolean(it.aplica_iva);
  $("ep-tasa-iva").value = it.tasa_iva != null && Number(it.tasa_iva) > 0 ? Number(it.tasa_iva) : 16;
  syncEpIvaState();

  $("ep-granel").checked = Boolean(it.es_granel);
  $("ep-servicio").checked = Boolean(it.es_servicio);
  $("ep-receta").checked = Boolean(it.requiere_receta);

  $("ep-compra").value = Number(it.precio_compra || 0);
  $("ep-compra-neto").checked = Boolean(it.precio_compra_neto);
  $("ep-venta").value = Number(it.precio_venta || 0);
  $("ep-util1").value = Number(it.utilidad_1 || 0);
  if (Number(it.utilidad_1 || 0) === 0 && Number(it.precio_compra || 0) > 0 && Number(it.precio_venta || 0) > 0) {
    recalcEpUtilFromPv1();
  }
  $("ep-pv2").value = Number(it.precio_venta_2 || 0);
  $("ep-m2").value = Number(it.mayoreo_2 || 0);
  $("ep-pv3").value = Number(it.precio_venta_3 || 0);
  $("ep-m3").value = Number(it.mayoreo_3 || 0);
  $("ep-pv4").value = Number(it.precio_venta_4 || 0);
  $("ep-m4").value = Number(it.mayoreo_4 || 0);
  $("ep-stock").value = Number(it.existencia || 0);
  $("ep-min").value = it.stock_minimo != null ? Number(it.stock_minimo) : 0;
  $("ep-max").value = it.stock_maximo != null ? Number(it.stock_maximo) : 0;

  $("modal-edit-prod").classList.remove("hidden");
  setTimeout(() => $("ep-codigo").focus(), 40);
}

async function deleteProductById(prodId) {
  const it = findLoadedProductById(prodId);
  if (!it) {
    toast("⚠ No se encontró el producto seleccionado.");
    return;
  }
  const nomSuc = sucursalName(it.sucursal_id);
  const okDel = window.confirm(
    `¿Eliminar el producto "${it.nombre || it.codigo_barras}"?\n\n` +
    `• Código: ${it.codigo_barras || "—"}\n` +
    `• Sucursal: ${nomSuc}\n` +
    `• Existencia actual: ${Number(it.existencia || 0)}\n\n` +
    `Se marcará como eliminado en Supabase y dejará de aparecer en caja en la siguiente sincronización.`
  );
  if (!okDel) return;

  const btn = document.querySelector(`#tbody-inv button[data-del-prod="${it.id}"]`);
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳";
  }
  try {
    await window.sivenClient.update("inventario_sucursales", `id=eq.${it.id}`, {
      eliminado: true,
      actualizado_por_admin: true,
      ultima_actualizacion: nowISOFull()
    });
    const nextPage = (state.inventario && state.inventario.length <= 1 && state.invPage > 1)
      ? state.invPage - 1
      : state.invPage;
    await Promise.all([fetchInventarioCloud(nextPage), fetchInventarioKpiSummary()]);
    toast(`🗑 Producto "${it.nombre || it.codigo_barras}" eliminado (bajará a caja automáticamente).`);
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🗑";
    }
    toast(`⚠ Error al eliminar: ${err.message}`);
  }
}

async function saveEditProduct(e) {
  e.preventDefault();
  const mode = $("ep-mode").value || "edit";
  const id = Number($("ep-id").value || 0);
  const origCodigo = ($("ep-orig-codigo").value || "").trim();
  const sid = Number($("ep-sucursal").value || 0);
  const codigo = $("ep-codigo").value.trim();
  const nombre = $("ep-nombre").value.trim();

  if (!sid || !codigo || !nombre) {
    toast("⚠ Completa Sucursal, Código de Barras y Descripción.");
    return;
  }

  const aplicaIva = $("ep-iva").checked;
  const tasaIva = aplicaIva ? Math.max(0, Math.round(Number($("ep-tasa-iva").value || 16) * 100) / 100) : 0;
  const factorVal = Number($("ep-factor").value || 1);

  const payloadBase = {
    clave_alterna: $("ep-alt").value.trim(),
    nombre,
    categoria: readProductSelectValue("ep-cat", "ep-cat-custom", "SIN DEFINIR"),
    departamento: readProductSelectValue("ep-depto", "ep-depto-custom", "SIN DEFINIR"),
    unidad_compra: readProductSelectValue("ep-uc", null, "PZA"),
    unidad_venta: readProductSelectValue("ep-uv", null, "PZA"),
    factor: factorVal > 0 ? Math.round(factorVal * 1000) / 1000 : 1,
    clave_sat: $("ep-sat").value.trim(),
    precio_compra: Math.round(Number($("ep-compra").value || 0) * 100) / 100,
    precio_compra_neto: $("ep-compra-neto").checked,
    precio_venta: Math.round(Number($("ep-venta").value || 0) * 100) / 100,
    utilidad_1: Math.round(Number($("ep-util1").value || 0) * 100) / 100,
    precio_venta_2: Math.round(Number($("ep-pv2").value || 0) * 100) / 100,
    mayoreo_2: Math.round(Number($("ep-m2").value || 0) * 1000) / 1000,
    precio_venta_3: Math.round(Number($("ep-pv3").value || 0) * 100) / 100,
    mayoreo_3: Math.round(Number($("ep-m3").value || 0) * 1000) / 1000,
    precio_venta_4: Math.round(Number($("ep-pv4").value || 0) * 100) / 100,
    mayoreo_4: Math.round(Number($("ep-m4").value || 0) * 1000) / 1000,
    existencia: Math.round(Number($("ep-stock").value || 0) * 1000) / 1000,
    stock_minimo: Math.round(Number($("ep-min").value || 0) * 1000) / 1000,
    stock_maximo: Math.round(Number($("ep-max").value || 0) * 1000) / 1000,
    localizacion: $("ep-ubic").value.trim(),
    datos_extendidos: mergeProviderIntoDatosExt($("ep-datos-ext").value, $("ep-prov").value, $("ep-compra").value),
    aplica_iva: aplicaIva,
    tasa_iva: tasaIva,
    es_granel: $("ep-granel").checked,
    es_servicio: $("ep-servicio").checked,
    requiere_receta: $("ep-receta").checked,
    actualizado_por_admin: true,
    eliminado: false,
    ultima_actualizacion: nowISOFull()
  };

  const btnSub = $("ep-submit-btn");
  const prevTxt = btnSub.textContent;
  btnSub.disabled = true;
  btnSub.textContent = "Guardando...";

  try {
    const esAltaONuevoCodigo = mode !== "edit" || codigo !== origCodigo;

    if (esAltaONuevoCodigo) {
      const existentes = await window.sivenClient.select(
        "inventario_sucursales",
        `select=id,codigo_barras,nombre,precio_venta,existencia,eliminado&sucursal_id=eq.${sid}&codigo_barras=ilike.${encodeURIComponent(escapeIlikeExact(codigo))}&limit=1`
      );
      const match = Array.isArray(existentes) && existentes.length ? existentes[0] : null;

      if (match && Number(match.id) !== id) {
        if (!match.eliminado) {
          toast(`⚠ Ya existe un producto activo con el código "${codigo}" en ${sucursalName(sid)} ("${match.nombre}").`);
          return;
        }
        const confirmarReactivar = window.confirm(
          `⚠ El código "${codigo}" ya existió anteriormente en ${sucursalName(sid)} y fue eliminado:\n\n` +
          `• Producto anterior: ${match.nombre || "(sin nombre)"}\n` +
          `• Precio venta anterior: ${money(match.precio_venta)}\n\n` +
          `¿Deseas REACTIVAR este código con los nuevos datos que capturaste?`
        );
        if (!confirmarReactivar) {
          toast("Reactivación cancelada. Puedes escribir otro código o cerrar.");
          return;
        }

        if (mode === "edit" && id > 0) {
          await window.sivenClient.update("inventario_sucursales", `id=eq.${id}`, {
            eliminado: true,
            actualizado_por_admin: true,
            ultima_actualizacion: nowISOFull()
          });
        }
        await window.sivenClient.update("inventario_sucursales", `id=eq.${match.id}`, payloadBase);
        $("modal-edit-prod").classList.add("hidden");
        toast(`✅ Código "${codigo}" reactivado y actualizado en Supabase (bajará a caja automáticamente).`);
      } else if (mode === "edit" && id > 0) {
        await window.sivenClient.update("inventario_sucursales", `id=eq.${id}`, {
          eliminado: true,
          actualizado_por_admin: true,
          ultima_actualizacion: nowISOFull()
        });
        await window.sivenClient.insert("inventario_sucursales", {
          sucursal_id: sid,
          codigo_barras: codigo,
          ...payloadBase
        });
        $("modal-edit-prod").classList.add("hidden");
        toast("✅ Producto y código actualizados en la nube (bajará a caja automáticamente).");
      } else {
        await window.sivenClient.insert("inventario_sucursales", {
          sucursal_id: sid,
          codigo_barras: codigo,
          ...payloadBase
        });
        $("modal-edit-prod").classList.add("hidden");
        toast(
          mode === "duplicate"
            ? "✅ Producto duplicado en la nube (bajará a caja automáticamente)."
            : "✅ Producto agregado en la nube (bajará a caja automáticamente)."
        );
      }
    } else {
      await window.sivenClient.update("inventario_sucursales", `id=eq.${id}`, payloadBase);
      $("modal-edit-prod").classList.add("hidden");
      toast("✅ Producto actualizado en la nube (bajará a caja automáticamente).");
    }

    state.invBajoCache = null;
    await Promise.all([fetchInventarioCloud(state.invPage), fetchInventarioKpiSummary()]);
    renderKpisAndRanking();
    if (mode === "from_conteo") {
      // Aplica ÚNICAMENTE a productos nuevos agregados desde Conteo: se marcan como Agregado (sin borrar ni sobrescribir al aprobar)
      if (state.pendingMarkColaRowIds && state.pendingMarkColaRowIds.length) {
        await marcarFilasColaAplicadas(state.pendingMarkColaRowIds, "[AGREGADO]");
      }
      state.pendingMarkColaRowIds = [];
      toast(`✅ Producto nuevo registrado con ${payloadBase.existencia} en stock (marcado como Agregado en Conteo sin borrarlo).`);
    }
    if (mode === "from_conteo" || state.activeTab === "conteos") {
      await fetchActiveCountOnly(false);
    }
    if (mode === "from_resurtido") {
      // Marcar como Agregado en Recepción (sin borrar el registro y sin volverlo a sumar al finalizar)
      if (state.pendingMarkColaRowIds && state.pendingMarkColaRowIds.length) {
        await marcarFilasColaAplicadas(state.pendingMarkColaRowIds, "[AGREGADO]");
      }
      state.resurtidoPendingRemoveCode = "";
      state.pendingMarkColaRowIds = [];
      toast(`✅ Producto nuevo registrado con ${payloadBase.existencia} en stock (marcado como Agregado sin duplicar).`);
    }
    if (mode === "from_resurtido" || state.activeTab === "resurtido") {
      await fetchResurtidoOnly(false);
    }
  } catch (err) {
    toast(`⚠ Error al guardar: ${err.message}`);
  } finally {
    btnSub.disabled = false;
    btnSub.textContent = prevTxt;
  }
}

async function saveMassPrice(e) {
  e.preventDefault();
  const codigo = $("mp-codigo").value.trim();
  const pv = Number($("mp-venta").value || 0);
  const pcRaw = $("mp-compra").value.trim();
  const payload = {
    precio_venta: pv,
    actualizado_por_admin: true,
    ultima_actualizacion: nowISOFull()
  };
  if (pcRaw !== "") payload.precio_compra = Number(pcRaw);

  try {
    const res = await window.sivenClient.update(
      "inventario_sucursales",
      `codigo_barras=eq.${encodeURIComponent(codigo)}&eliminado=eq.false`,
      payload
    );
    const updatedCnt = Array.isArray(res) ? res.length : 0;
    if (updatedCnt === 0) {
      toast(`⚠ No se encontró ningún producto activo con el código "${codigo}".`);
      return;
    }
    $("modal-mass-price").classList.add("hidden");
    toast(`✅ Precio actualizado en ${updatedCnt} sucursal(es).`);
    state.invBajoCache = null;
    await Promise.all([fetchInventarioCloud(state.invPage), fetchInventarioKpiSummary()]);
    renderKpisAndRanking();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

function openPuntosModal(id) {
  const c = state.clientes.find((x) => Number(x.id) === id);
  if (!c) return;
  $("pt-id").value = String(c.id);
  $("pt-suc-id").value = String(c.sucursal_id);
  $("pt-clave-sync").value = c.clave_sync || "";
  $("pt-nombre").value = c.nombre || "";
  $("pt-info").textContent = `${c.nombre} — Actual: ${Number(c.puntos || 0).toFixed(2)} pts · ${money(c.monedero)}`;
  $("pt-delta-pts").value = "0";
  $("pt-delta-mon").value = "0";
  $("pt-motivo").value = "";
  $("modal-puntos").classList.remove("hidden");
}

async function savePuntosAjuste(e) {
  e.preventDefault();
  const id = Number($("pt-id").value);
  const cli = state.clientes.find((x) => Number(x.id) === id);
  if (!cli) return;
  const dPts = Number($("pt-delta-pts").value || 0);
  const dMon = Number($("pt-delta-mon").value || 0);
  const motivo = $("pt-motivo").value.trim();
  const ahora = nowISOFull();

  try {
    await window.sivenClient.update("clientes_sucursales", `id=eq.${id}`, {
      puntos: Math.max(0, Number(cli.puntos || 0) + dPts),
      monedero: Math.max(0, Number(cli.monedero || 0) + dMon),
      ultima_actualizacion: ahora
    });
    await window.sivenClient.insert("movimientos_monedero_sucursales", {
      sucursal_id: Number(cli.sucursal_id),
      folio_sync: `PWA-${Date.now()}`,
      cliente_clave_sync: cli.clave_sync || "",
      cliente_nombre: cli.nombre || "",
      fecha: ahora,
      tipo: "AJUSTE",
      monto_compra: 0,
      puntos: dPts,
      monedero_mxn: dMon,
      forma_pago: "Ajuste Admin",
      usuario: (window.sivenClient.userEmail || "ADMIN").slice(0, 75),
      comentario: motivo,
      ultima_actualizacion: ahora
    });
    $("modal-puntos").classList.add("hidden");
    toast("✅ Puntos y monedero actualizados.");
    refreshAllData();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

async function saveNuevaSucursal(e) {
  e.preventDefault();
  try {
    await window.sivenClient.insert("sucursales", {
      nombre: $("ns-nombre").value.trim(),
      tipo_pagina: $("ns-giro").value,
      direccion: $("ns-dir").value.trim(),
      activa: true,
      es_matriz: state.sucursales.length === 0
    });
    $("modal-nueva-suc").classList.add("hidden");
    $("form-nueva-suc").reset();
    toast("✅ Sucursal creada en Supabase.");
    refreshAllData();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

async function saveNuevoEmpleado(e) {
  e.preventDefault();
  try {
    await window.sivenClient.insert("usuarios_sucursales", {
      sucursal_id: Number($("ne-sucursal").value),
      usuario: $("ne-usuario").value.trim().toLowerCase(),
      password: $("ne-pass").value.trim(),
      rol: $("ne-rol").value,
      nombre_completo: $("ne-nombre").value.trim(),
      activo: true,
      eliminado: false,
      ultima_actualizacion: nowISOFull()
    });
    $("modal-nuevo-emp").classList.add("hidden");
    $("form-nuevo-emp").reset();
    toast("✅ Empleado creado (se sincronizará a su sucursal).");
    refreshAllData();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

async function toggleEmpleadoActivo(id) {
  const emp = state.empleados.find((x) => Number(x.id) === id);
  if (!emp) return;
  try {
    await window.sivenClient.update("usuarios_sucursales", `id=eq.${id}`, {
      activo: emp.activo === false,
      ultima_actualizacion: nowISOFull()
    });
    toast(`✅ Empleado ${emp.usuario} ${emp.activo === false ? "activado" : "bloqueado"}.`);
    refreshAllData();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

async function openWaChatModal(id) {
  const c = state.waConvs.find((x) => Number(x.id) === id);
  if (!c) return;
  state.activeWaChat = c;
  $("wa-modal-title").textContent = `💬 ${c.nombre_cliente || c.telefono} (${c.telefono})`;
  $("btn-wa-toggle-bot").textContent = c.modo_bot ? "⏸ Pausar Bot (Asesor)" : "▶ Reactivar Bot";
  $("wa-chat-box").innerHTML = `<div class="empty-state">Cargando mensajes...</div>`;
  $("modal-wa-chat").classList.remove("hidden");

  const msgs = await safeSelect(
    "whatsapp_mensajes",
    `select=*&sucursal_id=eq.${c.sucursal_id}&telefono=eq.${encodeURIComponent(c.telefono)}&order=id.asc&limit=100`
  );
  $("wa-chat-box").innerHTML = msgs.length
    ? msgs
        .map(
          (m) => `<div class="wa-msg ${m.direccion === "IN" ? "in" : "out"}">
            <div style="font-size:10px;font-weight:700;color:#0b5d7a;">${esc(m.autor_nombre || m.remitente)}</div>
            <div>${esc(m.texto).replace(/\n/g, "<br>")}</div>
            <div class="meta">${esc(m.fecha_iso || "")}</div>
          </div>`
        )
        .join("")
    : `<div class="empty-state">Sin mensajes registrados.</div>`;
  $("wa-chat-box").scrollTop = $("wa-chat-box").scrollHeight;
}

async function toggleWaBotActiveChat() {
  const c = state.activeWaChat;
  if (!c) return;
  const nuevo = !c.modo_bot;
  try {
    await window.sivenClient.update("whatsapp_conversaciones", `id=eq.${c.id}`, { modo_bot: nuevo });
    c.modo_bot = nuevo;
    $("btn-wa-toggle-bot").textContent = nuevo ? "⏸ Pausar Bot (Asesor)" : "▶ Reactivar Bot";
    toast(nuevo ? "🤖 Bot reactivado en este chat." : "👤 Bot pausado (atención humana).");
    renderWhatsApp();
  } catch (err) {
    toast(`⚠ Error: ${err.message}`);
  }
}

// ==================== ESCÁNER DE CÁMARA (ANDROID + iOS SAFARI) ====================
function onAdminCameraRawDetect(rawValue, formatName = "") {
  const clean = String(rawValue || "").trim();
  if (!clean) return;
  const now = Date.now();
  const helper = window.SivenBarcodeHelper;
  const isChecksummed = helper ? helper.isSelfChecksummedFormat(formatName, clean) : false;
  const reqHits = isChecksummed ? 1 : 2;
  if (clean === state.scanCandCode && now - state.scanCandAt < 1300) {
    state.scanCandHits += 1;
  } else {
    state.scanCandCode = clean;
    state.scanCandHits = 1;
  }
  state.scanCandAt = now;
  if (state.scanCandHits < reqHits) {
    const msg = $("scanner-msg");
    if (msg) msg.textContent = `🔍 Confirmando código (${state.scanCandHits}/${reqHits})...`;
    return;
  }
  state.scanCandCode = "";
  state.scanCandHits = 0;
  handleAdminBarcodeHit(clean);
}

function handleAdminBarcodeHit(rawValue) {
  const raw = String(rawValue || "").trim();
  if (!raw) return;
  const tgt = state.scannerTarget;
  closeBarcodeScanner();
  if (tgt === "ep_codigo") {
    $("ep-codigo").value = raw;
    $("ep-nombre").focus();
  } else if (tgt === "res_scan") {
    $("res-inp-scan").value = raw;
    searchAdminResurtidoProduct(raw, true);
  } else {
    $("inp-busq-inv").value = raw;
    fetchInventarioCloud(0);
  }
  toast(`📷 Código leído: ${raw}`);
}

// ==================== MODAL CÓDIGO MANUAL (EMPLEADO + DUEÑO CONTEO / RESURTIDO) ====================
window.sivenOpenManualCodeModal = function (target = "emp", onSubmitCallback = null, empWorkMode = "CONTEO") {
  state.manualCodeCallback = typeof onSubmitCallback === "function" ? onSubmitCallback : null;
  $("mc-target").value = target;
  $("mc-code").value = "";
  $("mc-qty").value = "1";

  const qtyWrap = $("mc-qty-wrap");
  if (target === "admin_conteo") {
    $("mc-title").textContent = "⌨️ Agregar Código Manual al Conteo";
    $("mc-desc").textContent = "Escribe el código de barras exacto del producto y la cantidad contada para agregarlo a la tabla de conteo de esta sucursal.";
    $("mc-submit-btn").textContent = "✔ Agregar al Conteo";
    if (qtyWrap) qtyWrap.classList.remove("hidden");
  } else if (target === "admin_resurtido") {
    $("mc-title").textContent = "⌨️ Ingresar Código Manual (Recibir Pedido)";
    $("mc-desc").textContent = "Escribe el código de barras exacto del producto que llegó del proveedor para capturar cuántas piezas nuevas llegaron.";
    $("mc-submit-btn").textContent = "🔍 Buscar Producto";
    if (qtyWrap) qtyWrap.classList.add("hidden");
  } else {
    const esRes = String(empWorkMode || "CONTEO").toUpperCase() === "RESURTIDO";
    $("mc-title").textContent = esRes ? "⌨️ Código Manual — Recibir Pedido" : "⌨️ Código Manual — Conteo";
    $("mc-desc").textContent = esRes
      ? "Escribe el código de barras impreso en el empaque para registrar cuántas piezas nuevas llegaron."
      : "Escribe el código de barras impreso en el empaque si la cámara leyó otro número.";
    $("mc-submit-btn").textContent = "✔ Usar Código";
    if (qtyWrap) qtyWrap.classList.add("hidden");
  }

  $("modal-manual-code").classList.remove("hidden");
  setTimeout(() => $("mc-code").focus(), 40);
};

async function addAdminManualCodeToConteo(codigo, qty) {
  const sid = getActiveCountBranchId();
  if (!sid) {
    toast("⚠ Selecciona primero una sucursal.");
    return;
  }
  const cod = String(codigo || "").trim();
  const cant = Math.round(Number(qty || 0) * 1000) / 1000;
  if (!cod || !cant || cant <= 0) {
    toast("⚠ Ingresa un código válido y una cantidad mayor a 0.");
    return;
  }

  try {
    const found = await safeSelect(
      "inventario_sucursales",
      `select=codigo_barras,nombre,localizacion&sucursal_id=eq.${sid}&eliminado=eq.false&or=(codigo_barras.ilike.${encodeURIComponent(escapeIlikeExact(cod))},clave_alterna.ilike.${encodeURIComponent(escapeIlikeExact(cod))})&limit=1`
    );
    const ref = found && found[0] ? found[0] : null;
    const codFinal = ref ? String(ref.codigo_barras || cod).trim() : cod;
    const nomFinal = ref ? String(ref.nombre || codFinal).slice(0, 220) : `[Sin registrar] ${codFinal}`;
    const locFinal = ref ? String(ref.localizacion || "").slice(0, 200) : "";

    const prevAdmin = (state.conteoVivoRows || []).find(
      (r) => String(r.codigo_barras || "").trim().toLowerCase() === codFinal.toLowerCase() && String(r.usuario || "").toUpperCase() === "ADMIN" && !isColaRowApplied(r)
    );
    const totalAdmin = prevAdmin ? Math.round((Number(prevAdmin.cantidad_contada || 0) + cant) * 1000) / 1000 : cant;
    const ahora = nowISOFull();

    const bodyMan = {
      sucursal_id: sid,
      codigo_barras: codFinal,
      nombre: nomFinal,
      localizacion: locFinal,
      zona: "Ingreso Manual",
      cantidad_contada: totalAdmin,
      usuario: "ADMIN",
      modo: "CONTEO",
      aplicado: false,
      notas: "",
      ultima_actualizacion: ahora
    };
    try {
      await window.sivenClient.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario,modo", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: [bodyMan]
      });
    } catch (eIns) {
      if (/aplicado|modo|42703|42P10|conflict/i.test(String((eIns && eIns.message) || ""))) {
        const { aplicado: _om1, ...bodySinApl } = bodyMan;
        try {
          await window.sivenClient.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario,modo", {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
            body: [bodySinApl]
          });
        } catch (eIns2) {
          const { modo: _om2, ...bodyBase } = bodySinApl;
          await window.sivenClient.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario", {
            method: "POST",
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
            body: [bodyBase]
          });
        }
      } else {
        throw eIns;
      }
    }

    toast(`✅ Código manual ${codFinal} (+${cant}) agregado al conteo.`);
    await fetchActiveCountOnly(false, true);
  } catch (err) {
    toast(`⚠ Error al agregar código al conteo: ${err.message}`);
  }
}

async function openBarcodeScanner(target = "inv_search") {
  await closeBarcodeScanner();
  state.scannerTarget = typeof target === "string" ? target : "inv_search";
  state.scanCandCode = "";
  state.scanCandHits = 0;
  state.scanCandAt = 0;
  $("modal-scanner").classList.remove("hidden");
  const msg = $("scanner-msg");
  const video = $("scanner-video");
  const qrBox = $("scanner-qr-reader");
  msg.textContent = "⏳ Activando cámara trasera...";

  const helper = window.SivenBarcodeHelper;
  if ("BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      state.scannerStream = stream;
      state.scannerBusy = false;
      if (qrBox) qrBox.classList.add("hidden");
      video.classList.remove("hidden");
      video.srcObject = stream;
      await video.play();
      if (helper) {
        helper.enhanceTrackControls(stream, $("btn-admin-zoom"), $("btn-admin-torch"), $("admin-cam-controls"));
      }

      const detector = new window.BarcodeDetector({
        formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code"]
      });
      msg.textContent = "📷 Apunta al código de barras...";
      const tick = async () => {
        if (!state.scannerStream) return;
        if (!state.scannerBusy && video.readyState >= 2) {
          state.scannerBusy = true;
          try {
            const codes = await detector.detect(video);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              state.scannerBusy = false;
              onAdminCameraRawDetect(codes[0].rawValue, codes[0].format || "");
              if (!state.scannerStream) return;
            }
          } catch (_e) {}
          state.scannerBusy = false;
        }
        if (state.scannerStream) {
          state.scannerLoopId = setTimeout(tick, 160);
        }
      };
      state.scannerLoopId = setTimeout(tick, 160);
      return;
    } catch (err) {
      msg.textContent = `⚠ No se pudo abrir la cámara: ${err.message}`;
      return;
    }
  }

  // Motor Full-Frame HD + Acelerador 1D (EAN-13 / UPC-A / EAN-8) para iPhone / iPad Safari (sin rectángulo)
  if (window.Html5Qrcode && qrBox) {
    try {
      video.classList.add("hidden");
      qrBox.classList.remove("hidden");
      const onDec = (decodedText, decodedResult) => onAdminCameraRawDetect(
        decodedText,
        (decodedResult && decodedResult.result && decodedResult.result.format && decodedResult.result.format.formatName) || ""
      );
      state.scannerHtml5Qr = helper
        ? await helper.startHtml5FullFrame("scanner-qr-reader", onDec)
        : await (async () => {
            const h = new window.Html5Qrcode("scanner-qr-reader");
            await h.start({ facingMode: "environment" }, { fps: 14, disableFlip: false }, onDec, () => {});
            return h;
          })();
      msg.textContent = "📷 Cámara HD activa — apunta al código (~20 cm)...";

      const innerVid = qrBox.querySelector("video");
      if (helper && innerVid) {
        helper.enhanceTrackControls(innerVid, $("btn-admin-zoom"), $("btn-admin-torch"), $("admin-cam-controls"));
        const fastDetect = helper.createFast1DDetector();
        const boostTick = () => {
          if (!state.scannerHtml5Qr) return;
          try {
            const vNow = qrBox.querySelector("video");
            if (vNow && vNow.readyState >= 2) {
              const hit = fastDetect(vNow);
              if (hit && hit.rawValue) {
                onAdminCameraRawDetect(hit.rawValue, hit.format || "ean_13");
                if (!state.scannerHtml5Qr) return;
              }
            }
          } catch (_e) {}
          if (state.scannerHtml5Qr) {
            state.scannerBoostId = setTimeout(boostTick, 140);
          }
        };
        state.scannerBoostId = setTimeout(boostTick, 220);
      }
      return;
    } catch (err) {
      msg.textContent = `⚠ No se pudo abrir la cámara: ${err.message || err}`;
      return;
    }
  }

  msg.textContent = "⚠ Usa HTTPS en Chrome/Safari o escribe el código manualmente.";
}

async function closeBarcodeScanner() {
  state.scannerBusy = false;
  if (state.scannerLoopId) {
    clearTimeout(state.scannerLoopId);
    state.scannerLoopId = null;
  }
  if (state.scannerBoostId) {
    clearTimeout(state.scannerBoostId);
    state.scannerBoostId = null;
  }
  if ($("admin-cam-controls")) $("admin-cam-controls").classList.add("hidden");
  if (state.scannerStream) {
    state.scannerStream.getTracks().forEach((t) => t.stop());
    state.scannerStream = null;
  }
  if (state.scannerHtml5Qr) {
    try {
      await state.scannerHtml5Qr.stop();
      state.scannerHtml5Qr.clear();
    } catch (_e) {}
    state.scannerHtml5Qr = null;
  }
  $("modal-scanner").classList.add("hidden");
}

// ==================== EXPORTAR CSV (EXCEL) ====================
function exportActiveTabCsv() {
  const panel = document.querySelector(`#tab-${state.activeTab}`);
  const table = panel ? (panel.querySelector(".caja-subpanel:not(.hidden) table") || panel.querySelector("table")) : null;
  if (!table) {
    toast("No hay tabla visible para exportar.");
    return;
  }
  const rows = [];
  table.querySelectorAll("tr").forEach((tr) => {
    const cols = [];
    tr.querySelectorAll("th, td").forEach((cell) => {
      const txt = cell.innerText.replace(/\s+/g, " ").trim().split('"').join('""');
      cols.push(`"${txt}"`);
    });
    if (cols.length) rows.push(cols.join(","));
  });
  const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SIVEN_${state.activeTab}_${todayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("📗 Archivo CSV descargado (listo para Excel).");
}

// ==================== NAVEGACIÓN Y EVENTOS ====================
async function fetchOnDemandGiroInv(tabName) {
  const sid = Number(state.selectedSucursalId || 0);
  const sucFilter = sid > 0 ? `&sucursal_id=eq.${sid}` : "";
  if (tabName === "farmacia") {
    const [ctrl, cads] = await Promise.all([
      safeSelect("inventario_sucursales", `select=${INV_COLS_SELECT}&eliminado=eq.false&requiere_receta=eq.true&order=nombre.asc&limit=400${sucFilter}`),
      safeSelect("inventario_sucursales", `select=${INV_COLS_SELECT}&eliminado=eq.false&datos_extendidos=ilike.*caducidad*&order=nombre.asc&limit=100${sucFilter}`)
    ]);
    const merged = new Map();
    for (const r of [...ctrl, ...cads]) merged.set(r.id, r);
    state.farmaciaInvCache = Array.from(merged.values());
    renderFarmacia();
  } else if (tabName === "abarrotes") {
    const [bajos, cads] = await Promise.all([
      safeSelect("inventario_sucursales", `select=${INV_COLS_SELECT}&eliminado=eq.false&es_servicio=eq.false&order=existencia.asc&limit=400${sucFilter}`),
      safeSelect("inventario_sucursales", `select=${INV_COLS_SELECT}&eliminado=eq.false&es_servicio=eq.false&datos_extendidos=ilike.*caducidad*&order=nombre.asc&limit=100${sucFilter}`)
    ]);
    const merged = new Map();
    for (const r of [...bajos, ...cads]) merged.set(r.id, r);
    state.abarrotesInvCache = Array.from(merged.values());
    renderAbarrotes();
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
  const target = $(`tab-${tabName}`);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".tab-chip").forEach((c) => c.classList.toggle("active", c.dataset.tab === tabName));
  document.querySelectorAll(".bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));

  if (tabName === "farmacia" || tabName === "abarrotes") {
    fetchOnDemandGiroInv(tabName);
  } else if (tabName === "traspasos") {
    fetchRebalanceoCloud();
  }
  if (tabName === "conteos") {
    fetchActiveCountOnly(false, true);
  } else if (tabName === "resurtido") {
    fetchResurtidoOnly(false, true);
  } else if (tabName === "caja" && window.sivenCajaHistorial) {
    window.sivenCajaHistorial.onTabShown();
  }
}

function setPeriodDays(days, triggerFetch = true) {
  const fin = new Date();
  let ini = new Date(fin);
  if (days === 30) {
    ini = new Date(fin.getFullYear(), fin.getMonth(), 1);
  } else if (days > 0) {
    ini.setDate(fin.getDate() - days);
  }
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  $("inp-fecha-ini").value = fmt(ini);
  $("inp-fecha-fin").value = fmt(fin);

  document.querySelectorAll(".pill-btn").forEach((b) => b.classList.toggle("active", Number(b.dataset.days) === days));
  if (triggerFetch) refreshVentasPeriodo();
}

// ==================== QR DE ACTIVACIÓN ÚNICO PARA ESTE NEGOCIO ====================
function refreshAdminQrPreview() {
  if (!window.SivenQR) return;
  const nom = ($("qr-inp-negocio").value || "").trim() || window.sivenClient.businessName || (state.sucursales[0] && state.sucursales[0].nombre) || "Mi Negocio SIVEN";
  const url = window.sivenClient.url;
  const key = window.sivenClient.anonKey;
  if (!url || !key) return;

  // Guardar nombre amigable del negocio para mostrarlo en futuras sesiones
  if (nom && nom !== window.sivenClient.businessName) {
    window.sivenClient.businessName = nom;
    window.sivenClient.saveToStorage();
  }

  const qrRole = $("qr-sel-tipo") ? $("qr-sel-tipo").value : "empleado";
  const basePwaUrl = window.location.origin + window.location.pathname;
  const actUrl = window.SivenQR.buildActivationUrl(basePwaUrl, url, key, nom, qrRole);
  $("qr-inp-link").value = actUrl;
  const tipoTxt = qrRole === "empleado" ? "Perfil Empleado (Conteo)" : "General (Dueño y Empleados)";
  $("qr-host-caption").textContent = `${tipoTxt} · 🏢 ${nom}`;
  try {
    window.SivenQR.drawToCanvas($("qr-canvas-admin"), actUrl, { sizePx: 290, quiet: 4 });
  } catch (err) {
    toast(`⚠ No se pudo dibujar el QR: ${err.message}`);
  }
}

function openAdminQrModal() {
  const defaultName = window.sivenClient.businessName || (state.sucursales[0] && state.sucursales[0].nombre) || "Mi Negocio SIVEN";
  $("qr-inp-negocio").value = defaultName;
  refreshAdminQrPreview();
  $("modal-qr-acceso").classList.remove("hidden");
}

function bindEvents() {
  $("btn-role-admin").addEventListener("click", () => setLoginRole("admin"));
  $("btn-role-emp").addEventListener("click", () => setLoginRole("empleado"));


  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = $("login-error");
    errBox.classList.add("hidden");
    const btn = $("btn-login-submit");
    const prevTxt = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Conectando...";

    try {
      const url = $("inp-sb-url").value.trim() || window.sivenClient.url;
      const key = $("inp-sb-key").value.trim() || window.sivenClient.anonKey;

      if (state.loginRole === "empleado") {
        const useSavedEmp = Boolean(window.sivenClient.savedEmpUser) && !state.manualEmpUserVisible;
        const empUsr = useSavedEmp ? window.sivenClient.savedEmpUser : $("inp-emp-user").value.trim();
        await window.sivenClient.signInEmployee(url, key, empUsr, $("inp-emp-pass").value);
        state.manualServerVisible = false;
        state.manualEmpUserVisible = false;
        $("inp-emp-pass").value = "";
        showEmployeeShell();
      } else {
        const useSavedEmail = Boolean(window.sivenClient.savedAdminEmail) && !state.manualAdminEmailVisible;
        const admEmail = useSavedEmail ? window.sivenClient.savedAdminEmail : $("inp-email").value.trim();
        await window.sivenClient.signInAdminWithPassword(url, key, admEmail, $("inp-password").value);
        state.manualAdminEmailVisible = false;
        $("inp-password").value = "";
        state.manualServerVisible = false;
        showAppShell();
      }
    } catch (err) {
      const msg = String(err && err.message || "No se pudo iniciar sesión.");
      if (state.loginRole === "empleado") {
        if (!state.manualEmpUserVisible && window.sivenClient.savedEmpUser) {
          state.manualEmpUserVisible = true;
          $("inp-emp-user").value = window.sivenClient.savedEmpUser;
        }
        $("inp-emp-pass").value = "";
        setLoginRole("empleado");
        errBox.textContent = `⚠ ${msg} Si se modificó tu usuario o contraseña en SIVEN, actualízalos aquí y vuelve a ingresar.`;
      } else {
        if (!state.manualAdminEmailVisible && window.sivenClient.savedAdminEmail) {
          state.manualAdminEmailVisible = true;
          $("inp-email").value = window.sivenClient.savedAdminEmail;
        }
        $("inp-password").value = "";
        setLoginRole("admin");
        errBox.textContent = `⚠ ${msg} Si se modificó el correo o la contraseña, verifica/actualiza tus datos y vuelve a ingresar.`;
      }
      if (/failed to fetch|network|apikey|invalid api|404/i.test(msg)) {
        state.manualServerVisible = true;
        updateLinkedBusinessUI();
      }
      errBox.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = prevTxt;
    }
  });

  const handleLogout = () => {
    clearInterval(state.liveTimer);
    clearInterval(state.liveConteoTimer);
    if (window.SivenConteoMovil) window.SivenConteoMovil.close();
    state.manualServerVisible = false;
    state.manualAdminEmailVisible = false;
    state.manualEmpUserVisible = false;
    window.sivenClient.signOut();
    showLoginScreen();
  };
  $("btn-logout").addEventListener("click", handleLogout);
  $("btn-emp-logout").addEventListener("click", handleLogout);
  $("btn-cd-aprobar").addEventListener("click", () => aprobarYAplicarConteo(true));
  $("btn-cd-aprobar-sin").addEventListener("click", () => aprobarYAplicarConteo(false));
  $("btn-cd-csv").addEventListener("click", exportConteoDetailCsv);
  $("sel-conteo-sucursal").addEventListener("change", () => fetchActiveCountOnly(false));
  $("btn-ref-conteo-vivo").addEventListener("click", () => fetchActiveCountOnly(true));
  $("btn-cv-aprobar").addEventListener("click", () => aprobarConteoVivo(true));
  $("btn-cv-aprobar-sin").addEventListener("click", () => aprobarConteoVivo(false));
  $("btn-cv-vaciar").addEventListener("click", vaciarConteoVivo);
  $("btn-cv-csv").addEventListener("click", exportConteoVivoCsv);

  // Eventos de Recepción de Pedidos (Resurtido)
  $("sel-resurtido-sucursal").addEventListener("change", () => fetchResurtidoOnly(false));
  $("btn-ref-resurtido").addEventListener("click", () => fetchResurtidoOnly(true));
  $("chk-live-resurtido").addEventListener("change", (e) => {
    clearInterval(state.resurtidoTimer);
    if (e.target.checked) {
      fetchResurtidoOnly(false, true);
      state.resurtidoTimer = setInterval(() => {
        if (state.activeTab === "resurtido") fetchResurtidoOnly(false, true);
      }, 5000);
      toast("🚚 Resurtido en vivo activado (cada 5s · ligero).");
    } else {
      toast("Auto-refresco de resurtido detenido.");
    }
  });
  $("btn-res-scan-cam").addEventListener("click", () => openBarcodeScanner("res_scan"));
  $("btn-res-manual-code").addEventListener("click", () => {
    window.sivenOpenManualCodeModal("admin_resurtido", (codigo) => {
      $("res-inp-scan").value = codigo;
      searchAdminResurtidoProduct(codigo, true);
    });
  });
  $("btn-cv-manual-code").addEventListener("click", () => {
    window.sivenOpenManualCodeModal("admin_conteo");
  });
  $("form-manual-code").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tgt = $("mc-target").value || "emp";
    const cod = $("mc-code").value.trim();
    if (!cod) {
      toast("⚠ Escribe un código de barras.");
      $("mc-code").focus();
      return;
    }
    if (tgt === "admin_conteo") {
      const qty = Number($("mc-qty").value || 0);
      if (!qty || qty <= 0) {
        toast("⚠ Ingresa una cantidad mayor a 0.");
        $("mc-qty").focus();
        return;
      }
      $("modal-manual-code").classList.add("hidden");
      await addAdminManualCodeToConteo(cod, qty);
      return;
    }
    const cb = state.manualCodeCallback;
    state.manualCodeCallback = null;
    $("modal-manual-code").classList.add("hidden");
    if (typeof cb === "function") cb(cod);
  });
  $("btn-res-buscar").addEventListener("click", () => searchAdminResurtidoProduct($("res-inp-scan").value, true));
  $("res-inp-scan").addEventListener("input", (e) => {
    const v = e.target.value.trim();
    clearTimeout(e.target._resT);
    if (!v) { $("res-search-results").classList.add("hidden"); return; }
    e.target._resT = setTimeout(() => searchAdminResurtidoProduct(v, false), 220);
  });
  $("res-inp-scan").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      searchAdminResurtidoProduct($("res-inp-scan").value, true);
    }
  });
  $("res-pick-qty").addEventListener("input", updateResPickPreview);
  $("res-pick-qty").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addAdminResurtidoPickToQueue();
    }
  });
  $("btn-res-q1").addEventListener("click", () => { $("res-pick-qty").value = String(Math.round((Number($("res-pick-qty").value || 0) + 1) * 1000) / 1000); updateResPickPreview(); });
  $("btn-res-q5").addEventListener("click", () => { $("res-pick-qty").value = String(Math.round((Number($("res-pick-qty").value || 0) + 5) * 1000) / 1000); updateResPickPreview(); });
  $("btn-res-q10").addEventListener("click", () => { $("res-pick-qty").value = String(Math.round((Number($("res-pick-qty").value || 0) + 10) * 1000) / 1000); updateResPickPreview(); });
  $("btn-res-pick-cancel").addEventListener("click", hideAdminResurtidoPick);
  $("btn-res-pick-add").addEventListener("click", addAdminResurtidoPickToQueue);
  $("btn-res-aplicar").addEventListener("click", aplicarResurtidoVivo);
  $("btn-res-vaciar").addEventListener("click", vaciarResurtidoVivo);
  $("btn-res-csv").addEventListener("click", exportResurtidoCsv);
  $("chk-live-conteo").addEventListener("change", (e) => {
    clearInterval(state.liveConteoTimer);
    if (e.target.checked) {
      fetchActiveCountOnly(false, true);
      state.liveConteoTimer = setInterval(() => {
        if (state.activeTab === "conteos") fetchActiveCountOnly(false, true);
      }, 5000);
      toast("🟢 Conteo en vivo activado (se actualiza cada 5s).");
    }
  });

  $("btn-refresh-top").addEventListener("click", refreshAllData);
  $("btn-export-csv").addEventListener("click", exportActiveTabCsv);
  $("sel-sucursal").addEventListener("change", refreshAllData);
  $("inp-fecha-ini").addEventListener("change", refreshVentasPeriodo);
  $("inp-fecha-fin").addEventListener("change", refreshVentasPeriodo);

  document.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => setPeriodDays(Number(b.dataset.days), true));
  });

  $("chk-live").addEventListener("change", (e) => {
    clearInterval(state.liveTimer);
    if (e.target.checked) {
      state.liveTimer = setInterval(refreshAllData, 30000);
      toast("🟢 Actualización automática cada 30s activada.");
    }
  });

  document.querySelectorAll(".tab-chip, .bnav-btn").forEach((el) => {
    el.addEventListener("click", () => switchTab(el.dataset.tab));
  });

  $("sel-resumen-detalle").addEventListener("change", renderResumenDetalle);
  if ($("btn-resumen-ir-caja")) {
    $("btn-resumen-ir-caja").addEventListener("click", () => {
      const modo = $("sel-resumen-detalle") ? $("sel-resumen-detalle").value : "cortes";
      if (window.sivenCajaHistorial) window.sivenCajaHistorial.openTab(modo === "ventas" ? "movimientos" : "cortes");
      else switchTab("caja");
    });
  }
  $("inp-busq-inv").addEventListener("input", scheduleInventarioCloudSearch);
  $("inp-busq-inv").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(state.invSearchTimer);
      fetchInventarioCloud(0);
    }
  });
  $("btn-inv-buscar").addEventListener("click", () => {
    clearTimeout(state.invSearchTimer);
    fetchInventarioCloud(0);
  });
  $("btn-inv-clear-search").addEventListener("click", () => {
    $("inp-busq-inv").value = "";
    $("sel-filtro-inv").value = "TODOS";
    fetchInventarioCloud(0);
  });
  $("sel-filtro-inv").addEventListener("change", () => fetchInventarioCloud(0));
  $("btn-inv-prev").addEventListener("click", () => {
    if (state.invPage > 0) fetchInventarioCloud(state.invPage - 1);
  });
  $("btn-inv-next").addEventListener("click", () => {
    fetchInventarioCloud(state.invPage + 1);
  });
  $("sel-farm-vista").addEventListener("change", () => { state.farmPage = 0; renderFarmacia(); });
  $("inp-busq-farm").addEventListener("input", () => { state.farmPage = 0; renderFarmacia(); });
  $("sel-ab-vista").addEventListener("change", () => { state.abPage = 0; renderAbarrotes(); });
  $("inp-busq-ab").addEventListener("input", () => { state.abPage = 0; renderAbarrotes(); });
  $("inp-busq-cli").addEventListener("input", renderClientes);
  $("sel-otros-vista").addEventListener("change", renderOtrosGiros);

  $("btn-new-prod").addEventListener("click", () => openNewProductModal(null));
  $("btn-ep-scan").addEventListener("click", () => openBarcodeScanner("ep_codigo"));
  $("form-edit-prod").addEventListener("submit", saveEditProduct);
  $("ep-sucursal").addEventListener("change", () => {
    populateProductDropdownsForBranch(
      $("ep-sucursal").value,
      readProductSelectValue("ep-cat", "ep-cat-custom", "SIN DEFINIR"),
      readProductSelectValue("ep-depto", "ep-depto-custom", "SIN DEFINIR"),
      readProductSelectValue("ep-uc", null, "PZA"),
      readProductSelectValue("ep-uv", null, "PZA"),
      $("ep-receta").checked
    );
  });
  $("ep-cat").addEventListener("change", () => {
    const cus = $("ep-cat-custom");
    if (!cus) return;
    const isOtra = $("ep-cat").value === "__OTRA__";
    cus.classList.toggle("hidden", !isOtra);
    if (isOtra) cus.focus();
  });
  $("ep-depto").addEventListener("change", () => {
    const cus = $("ep-depto-custom");
    if (!cus) return;
    const isOtra = $("ep-depto").value === "__OTRA__";
    cus.classList.toggle("hidden", !isOtra);
    if (isOtra) cus.focus();
  });
  $("ep-iva").addEventListener("change", syncEpIvaState);
  $("ep-util1").addEventListener("change", recalcEpPv1FromUtil);
  $("ep-venta").addEventListener("change", recalcEpUtilFromPv1);
  $("ep-compra").addEventListener("change", recalcEpUtilFromPv1);
  $("btn-open-mass-price").addEventListener("click", () => $("modal-mass-price").classList.remove("hidden"));
  $("form-mass-price").addEventListener("submit", saveMassPrice);
  $("btn-open-scanner").addEventListener("click", () => openBarcodeScanner("inv_search"));
  $("btn-close-scanner").addEventListener("click", closeBarcodeScanner);
  $("form-puntos").addEventListener("submit", savePuntosAjuste);
  $("btn-nueva-suc").addEventListener("click", () => $("modal-nueva-suc").classList.remove("hidden"));
  $("form-nueva-suc").addEventListener("submit", saveNuevaSucursal);
  $("btn-nuevo-emp").addEventListener("click", () => $("modal-nuevo-emp").classList.remove("hidden"));
  $("form-nuevo-emp").addEventListener("submit", saveNuevoEmpleado);
  $("btn-wa-toggle-bot").addEventListener("click", toggleWaBotActiveChat);

  $("btn-unlink-business").addEventListener("click", () => {
    if (!window.confirm("¿Desvincular este celular del negocio actual para conectar otro negocio o escanear otro QR?")) {
      return;
    }
    state.manualServerVisible = false;
    state.manualAdminEmailVisible = false;
    state.manualEmpUserVisible = false;
    window.sivenClient.unlinkBusiness();
    $("activation-banner").classList.add("hidden");
    $("inp-sb-url").value = "";
    $("inp-sb-key").value = "";
    $("inp-email").value = "";
    $("inp-password").value = "";
    $("inp-emp-user").value = "";
    $("inp-emp-pass").value = "";
    setLoginRole(state.loginRole);
    toast("🔓 Negocio desvinculado. Ya puedes escanear otro QR o ingresar otro servidor.");
  });

  $("btn-toggle-manual-server").addEventListener("click", () => {
    state.manualServerVisible = !state.manualServerVisible;
    updateLinkedBusinessUI();
  });

  $("btn-edit-admin-email").addEventListener("click", () => {
    state.manualAdminEmailVisible = true;
    $("inp-email").value = window.sivenClient.savedAdminEmail || "";
    $("inp-password").value = "";
    setLoginRole("admin");
    $("inp-email").focus();
    $("inp-email").select();
  });

  $("btn-edit-emp-user").addEventListener("click", () => {
    state.manualEmpUserVisible = true;
    $("inp-emp-user").value = window.sivenClient.savedEmpUser || "";
    $("inp-emp-pass").value = "";
    setLoginRole("empleado");
    $("inp-emp-user").focus();
    $("inp-emp-user").select();
  });

  $("btn-open-qr-top").addEventListener("click", openAdminQrModal);
  $("btn-open-qr-equipo").addEventListener("click", openAdminQrModal);
  $("qr-inp-negocio").addEventListener("input", refreshAdminQrPreview);
  $("qr-sel-tipo").addEventListener("change", refreshAdminQrPreview);

  $("btn-qr-copy-link").addEventListener("click", async () => {
    const link = $("qr-inp-link").value;
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast("📋 Enlace de activación copiado (listo para pegar en WhatsApp).");
    } catch (_e) {
      $("qr-inp-link").select();
      document.execCommand("copy");
      toast("📋 Enlace copiado.");
    }
  });

  $("btn-qr-download-png").addEventListener("click", () => {
    const link = $("qr-inp-link").value;
    const nom = ($("qr-inp-negocio").value || "").trim() || "SIVEN";
    if (!link) return;
    window.SivenQR.downloadBrandedCardPng({ text: link, businessName: nom, role: $("qr-sel-tipo") ? $("qr-sel-tipo").value : "" });
    toast("⬇ Tarjeta QR descargada (lista para enviar o imprimir).");
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => $(btn.dataset.close).classList.add("hidden"));
  });
}

// ==================== AUTO-SELECCIÓN DE TEXTO AL HACER CLIC / TOCAR ====================
function initAutoSelectInputs() {
  const TYPES_OK = new Set(["text", "number", "search", "tel", "url", "email"]);

  const isEligibleInput = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const tag = (el.tagName || "").toUpperCase();
    if (tag === "TEXTAREA") return true;
    if (tag !== "INPUT") return false;
    const tp = (el.type || "text").toLowerCase();
    return TYPES_OK.has(tp);
  };

  const isAllSelected = (el) => {
    try {
      const val = String(el.value || "");
      if (!val) return false;
      const tp = (el.type || "text").toLowerCase();
      if (tp !== "number" && tp !== "email" && typeof el.selectionStart === "number" && typeof el.selectionEnd === "number") {
        return el.selectionStart === 0 && el.selectionEnd === val.length;
      }
      return el.dataset.sivenAllSel === "1";
    } catch (_e) {
      return false;
    }
  };

  const selectAllSafe = (el) => {
    if (!el || document.activeElement !== el) return;
    const val = String(el.value || "");
    if (!val) return;
    try {
      el.select();
    } catch (_e) {}
    try {
      const tp = (el.type || "text").toLowerCase();
      if (tp !== "number" && tp !== "email" && typeof el.setSelectionRange === "function") {
        el.setSelectionRange(0, val.length);
      }
    } catch (_e) {}
    el.dataset.sivenAllSel = "1";
  };

  document.addEventListener("pointerdown", (e) => {
    const el = e.target;
    if (!isEligibleInput(el)) return;
    // Si ya estaba todo seleccionado, un 2º clic/toque permite posicionar el cursor libremente
    if (document.activeElement === el && isAllSelected(el)) {
      el.dataset.sivenAutoSel = "0";
      el.dataset.sivenAllSel = "0";
    } else if (el.value) {
      el.dataset.sivenAutoSel = "1";
    }
  }, true);

  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!isEligibleInput(el) || !el.value) return;
    if (el.dataset.sivenAutoSel !== "0") {
      el.dataset.sivenAutoSel = "1";
      requestAnimationFrame(() => selectAllSafe(el));
      setTimeout(() => selectAllSafe(el), 40);
    }
  });

  document.addEventListener("mouseup", (e) => {
    const el = e.target;
    if (!isEligibleInput(el)) return;
    if (el.dataset.sivenAutoSel === "1") {
      e.preventDefault();
      delete el.dataset.sivenAutoSel;
      selectAllSafe(el);
    }
  });

  document.addEventListener("click", (e) => {
    const el = e.target;
    if (!isEligibleInput(el)) return;
    if (el.dataset.sivenAutoSel === "1") {
      delete el.dataset.sivenAutoSel;
      selectAllSafe(el);
      setTimeout(() => selectAllSafe(el), 30);
    }
  });

  document.addEventListener("touchend", (e) => {
    const el = e.target;
    if (!isEligibleInput(el)) return;
    if (el.dataset.sivenAutoSel === "1") {
      setTimeout(() => selectAllSafe(el), 35);
      setTimeout(() => selectAllSafe(el), 90);
    }
  }, { passive: true });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (isEligibleInput(el)) {
      el.dataset.sivenAllSel = "0";
    }
  });

  document.addEventListener("focusout", (e) => {
    const el = e.target;
    if (el && el.dataset) {
      delete el.dataset.sivenAutoSel;
      delete el.dataset.sivenAllSel;
    }
  });
}

// ==================== ARRANQUE ====================
document.addEventListener("DOMContentLoaded", () => {
  initAutoSelectInputs();
  initPWA();
  bindEvents();

  // Detectar activación automática desde QR (#activar=...) antes de cargar sesión
  const act = window.sivenClient.tryActivateFromCurrentUrl();
  if (act && act.activated) {
    state.manualServerVisible = false;
    state.manualAdminEmailVisible = false;
    state.manualEmpUserVisible = false;
    showLoginScreen(act.role ? { role: act.role } : {});
    const banner = $("activation-banner");
    banner.innerHTML = act.role === "empleado"
      ? `✅ <b>Negocio vinculado:</b> ${esc(act.businessName)}.<br>Ingresa tu <b>Usuario</b> y <b>Contraseña de Empleado</b> para iniciar el conteo de mercancía.`
      : `✅ <b>Negocio vinculado correctamente:</b> ${esc(act.businessName)}.<br>Elige <b>Administrador</b> o <b>Empleado</b> e inicia sesión con tus datos.`;
    banner.classList.remove("hidden");
    return;
  }
  if (act && act.error) {
    showLoginScreen();
    $("login-error").textContent = `⚠ ${act.error}`;
    $("login-error").classList.remove("hidden");
    return;
  }

  if (window.sivenClient.isAdminLoggedIn()) {
    showAppShell();
  } else if (window.sivenClient.isEmployeeLoggedIn()) {
    showEmployeeShell();
  } else {
    showLoginScreen();
  }
});
