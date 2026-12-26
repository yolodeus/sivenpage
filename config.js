/**
 * config.js — Conexión segura de SIVEN Móvil PWA con Supabase (Admin + Empleado Conteo).
 *
 * MODOS DE SESIÓN:
 * 1) ADMINISTRADOR ("admin"):
 *    - Usa Supabase Auth (correo + contraseña) o modo Anon rápido.
 *    - Accede a todo el Panel Ejecutivo Multisucursal y a la revisión/aprobación de conteos.
 *
 * 2) EMPLEADO ("empleado"):
 *    - Inicia sesión con su usuario y contraseña de `usuarios_sucursales` (los mismos de SIVEN).
 *    - Usa funciones RPC seguras (`SECURITY DEFINER`) en Supabase para:
 *        a) Validar acceso sin exponer contraseñas.
 *        b) Descargar ÚNICAMENTE el catálogo ciego de su sucursal (SIN stock teórico ni precios).
 *        c) Enviar su conteo físico al dueño sin ver diferencias ni dinero.
 *    - Si aún no has ejecutado `supabase_seguridad_pwa.sql`, hace respaldo automático por REST
 *      manteniendo la pantalla 100% ciega para el empleado.
 */

const STORAGE_KEY_CFG = "siven_movil_pwa_cfg_v1_1";

// Opcional: si publicas la PWA solo para tu negocio, prellena tu URL y Anon Key aquí.
// Así tus empleados NO verán ni tendrán que escribir claves técnicas: solo su usuario y contraseña.
window.SIVEN_PWA_DEFAULTS = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};

class SivenSupabaseClient {
  constructor() {
    this.url = "";
    this.anonKey = "";
    this.businessName = "";
    this.savedBranchName = "";
    this.sessionType = ""; // "admin" | "empleado" | ""
    this.authMode = "auth"; // "auth" | "anon" (para admin)
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "";
    this.savedAdminEmail = "";
    this.savedEmpUser = "";
    this.lastRole = "admin"; // "admin" | "empleado"
    this.empSession = null; // { usuario, password, nombre_completo, rol, sucursal_id, sucursal_nombre, tipo_pagina, viaRpc }
    this.loadFromStorage();
  }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CFG);
      if (raw) {
        const d = JSON.parse(raw);
        this.url = (d.url || "").trim().replace(/\/+$/, "");
        this.anonKey = (d.anonKey || "").trim();
        this.businessName = (d.businessName || "").trim();
        this.savedBranchName = (d.savedBranchName || "").trim();
        this.sessionType = d.sessionType || "";
        this.authMode = d.authMode || "auth";
        this.accessToken = d.accessToken || "";
        this.refreshToken = d.refreshToken || "";
        this.userEmail = d.userEmail || "";
        this.savedAdminEmail = (d.savedAdminEmail || "").trim();
        this.savedEmpUser = (d.savedEmpUser || "").trim();
        this.lastRole = d.lastRole === "empleado" ? "empleado" : "admin";
        this.empSession = d.empSession || null;
      }
    } catch (_e) {}

    if (!this.url && window.SIVEN_PWA_DEFAULTS.supabaseUrl) {
      this.url = window.SIVEN_PWA_DEFAULTS.supabaseUrl.trim().replace(/\/+$/, "");
    }
    if (!this.anonKey && window.SIVEN_PWA_DEFAULTS.supabaseAnonKey) {
      this.anonKey = window.SIVEN_PWA_DEFAULTS.supabaseAnonKey.trim();
    }
  }

  saveToStorage() {
    localStorage.setItem(
      STORAGE_KEY_CFG,
      JSON.stringify({
        url: this.url,
        anonKey: this.anonKey,
        businessName: this.businessName,
        savedBranchName: this.savedBranchName,
        sessionType: this.sessionType,
        authMode: this.authMode,
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        userEmail: this.userEmail,
        savedAdminEmail: this.savedAdminEmail,
        savedEmpUser: this.savedEmpUser,
        lastRole: this.lastRole,
        empSession: this.empSession
      })
    );
  }

  hasDefaults() {
    return Boolean(
      (window.SIVEN_PWA_DEFAULTS.supabaseUrl || "").trim() &&
      (window.SIVEN_PWA_DEFAULTS.supabaseAnonKey || "").trim()
    );
  }

  hasServerLinked() {
    return Boolean((this.url || "").trim() && (this.anonKey || "").trim());
  }

  getServerHostLabel() {
    try {
      return new URL(this.url).hostname;
    } catch (_e) {
      return this.url || "";
    }
  }

  linkBusiness(url, anonKey, businessName = "") {
    const cleanUrl = String(url || "").trim().replace(/\/+$/, "");
    const cleanKey = String(anonKey || "").trim();
    const cleanNom = String(businessName || "").trim();
    if (!cleanUrl || !cleanKey) {
      throw new Error("Datos de servidor incompletos.");
    }
    const changed = this.url !== cleanUrl || this.anonKey !== cleanKey;
    this.url = cleanUrl;
    this.anonKey = cleanKey;
    if (cleanNom) this.businessName = cleanNom;
    else if (changed) this.businessName = "";
    if (changed) {
      // Al cambiar de negocio, cerrar sesión del negocio anterior para evitar cruces
      this.sessionType = "";
      this.accessToken = "";
      this.refreshToken = "";
      this.userEmail = "";
      this.savedBranchName = "";
      this.savedAdminEmail = "";
      this.savedEmpUser = "";
      this.empSession = null;
    }
    this.saveToStorage();
    return { changed, businessName: this.businessName };
  }

  unlinkBusiness() {
    this.url = (window.SIVEN_PWA_DEFAULTS.supabaseUrl || "").trim().replace(/\/+$/, "");
    this.anonKey = (window.SIVEN_PWA_DEFAULTS.supabaseAnonKey || "").trim();
    this.businessName = "";
    this.savedBranchName = "";
    this.sessionType = "";
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "";
    this.savedAdminEmail = "";
    this.savedEmpUser = "";
    this.lastRole = "admin";
    this.empSession = null;
    this.saveToStorage();
  }

  tryActivateFromCurrentUrl() {
    if (!window.SivenQR || typeof window.SivenQR.decodeActivationPayload !== "function") {
      return { activated: false };
    }
    let token = "";
    const hash = String(window.location.hash || "");
    const mHash = hash.match(/activar=([A-Za-z0-9_-]+)/);
    if (mHash && mHash[1]) {
      token = mHash[1];
    } else {
      const params = new URLSearchParams(window.location.search || "");
      token = params.get("activar") || "";
    }
    if (!token) return { activated: false };

    const decoded = window.SivenQR.decodeActivationPayload(token);
    // Limpiar de inmediato la barra de dirección para no dejar el token visible en el navegador/historial
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch (_e) {}

    if (!decoded) {
      return { activated: false, error: "El código QR o enlace de activación no es válido." };
    }
    this.linkBusiness(decoded.u, decoded.k, decoded.n);
    if (decoded.r === "empleado" || decoded.r === "admin") {
      this.lastRole = decoded.r;
      this.saveToStorage();
    }
    return {
      activated: true,
      businessName: decoded.n || "Sucursal SIVEN",
      url: decoded.u,
      role: decoded.r || ""
    };
  }

  isAdminLoggedIn() {
    if (!this.url || !this.anonKey || this.sessionType !== "admin") return false;
    return Boolean(this.accessToken);
  }

  isEmployeeLoggedIn() {
    return Boolean(this.url && this.anonKey && this.sessionType === "empleado" && this.empSession && this.empSession.usuario);
  }

  getHeaders(extra = {}, forceAnon = false) {
    const bearer =
      !forceAnon && this.sessionType === "admin" && this.authMode === "auth" && this.accessToken
        ? this.accessToken
        : this.anonKey;
    return Object.assign(
      {
        apikey: this.anonKey,
        Authorization: `Bearer ${bearer}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      extra
    );
  }

  // ==================== LOGIN ADMINISTRADOR ====================
  async signInAdminWithPassword(url, anonKey, email, password) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    const cleanKey = (anonKey || "").trim();
    if (!cleanUrl || !cleanKey) throw new Error("Ingresa la URL de Supabase y la Anon Key.");
    if (!email || !password) throw new Error("Ingresa el correo y la contraseña del Administrador.");

    const res = await fetch(`${cleanUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: cleanKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || data.message || `Error de autenticación (${res.status})`);
    }

    this.url = cleanUrl;
    this.anonKey = cleanKey;
    this.sessionType = "admin";
    this.authMode = "auth";
    this.accessToken = data.access_token || "";
    this.refreshToken = data.refresh_token || "";
    this.userEmail = (data.user && data.user.email) || email.trim();
    this.savedAdminEmail = this.userEmail;
    this.lastRole = "admin";
    this.empSession = null;
    this.saveToStorage();
    return data;
  }

  async connectAdminAnon(url, anonKey) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    const cleanKey = (anonKey || "").trim();
    if (!cleanUrl || !cleanKey) throw new Error("Ingresa la URL de Supabase y la Anon Key.");

    this.url = cleanUrl;
    this.anonKey = cleanKey;
    this.sessionType = "admin";
    this.authMode = "anon";
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "Admin (Modo Rápido)";
    this.lastRole = "admin";
    this.empSession = null;

    await this.select("sucursales", "select=id,nombre&limit=1");
    this.saveToStorage();
    return true;
  }

  // ==================== LOGIN EMPLEADO (CONTEO DE MERCANCÍA SIVEN) ====================
  async signInEmployee(url, anonKey, usuario, password) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    const cleanKey = (anonKey || "").trim();
    const usr = (usuario || "").trim();
    const pwd = (password || "").trim();
    if (!cleanUrl || !cleanKey) throw new Error("Falta la URL de Supabase o la Anon Key.");
    if (!usr || !pwd) throw new Error("Ingresa tu usuario y contraseña de empleado.");

    this.url = cleanUrl;
    this.anonKey = cleanKey;

    // 1. Intentar primero mediante función RPC segura (funciona con RLS activado)
    try {
      const resRpc = await fetch(`${cleanUrl}/rest/v1/rpc/siven_pwa_login_empleado`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({ p_usuario: usr, p_password: pwd })
      });
      if (resRpc.ok) {
        const data = await resRpc.json();
        if (!data || !data.ok) {
          throw new Error((data && data.mensaje) || "Usuario o contraseña incorrectos.");
        }
        this.sessionType = "empleado";
        this.accessToken = "";
        this.refreshToken = "";
        this.empSession = {
          usuario: data.usuario,
          password: pwd,
          nombre_completo: data.nombre_completo || data.usuario,
          rol: data.rol || "EMPLEADO",
          sucursal_id: Number(data.sucursal_id),
          sucursal_nombre: data.sucursal_nombre || `Sucursal #${data.sucursal_id}`,
          tipo_pagina: data.tipo_pagina || "Página Base",
          viaRpc: true
        };
        this.savedEmpUser = String(data.usuario || usr).trim();
        if (this.empSession.sucursal_nombre) {
          this.savedBranchName = String(this.empSession.sucursal_nombre).trim();
          if (!this.businessName) this.businessName = this.savedBranchName;
        }
        this.lastRole = "empleado";
        this.saveToStorage();
        return this.empSession;
      }
      // Si el error NO es 404 (ej. 401/403), continuar al fallback o propagar
      if (resRpc.status !== 404) {
        const errJ = await resRpc.json().catch(() => ({}));
        if (errJ.code && errJ.code !== "PGRST202") {
          throw new Error(errJ.message || `Error HTTP ${resRpc.status}`);
        }
      }
    } catch (e) {
      if (e.message && !e.message.includes("PGRST202") && !e.message.includes("404") && e.message.includes("incorrectos")) {
        throw e;
      }
    }

    // 2. Respaldo directo (si aún no se ejecuta supabase_seguridad_pwa.sql)
    const rows = await this.request(
      `usuarios_sucursales?select=id,sucursal_id,usuario,password,rol,nombre_completo,activo,eliminado&usuario=ilike.${encodeURIComponent(usr)}&eliminado=eq.false`,
      { method: "GET", forceAnon: true }
    );
    const match = (rows || []).find(
      (r) => String(r.usuario || "").trim().toLowerCase() === usr.toLowerCase() && String(r.password || "") === pwd && r.activo !== false
    );
    if (!match) {
      throw new Error("Usuario o contraseña incorrectos, o empleado desactivado.");
    }
    const sucs = await this.request(
      `sucursales?select=id,nombre,tipo_pagina&id=eq.${match.sucursal_id}`,
      { method: "GET", forceAnon: true }
    );
    const suc = (sucs && sucs[0]) || { id: match.sucursal_id, nombre: `Sucursal #${match.sucursal_id}`, tipo_pagina: "Página Base" };

    this.sessionType = "empleado";
    this.accessToken = "";
    this.refreshToken = "";
    this.empSession = {
      usuario: match.usuario,
      password: pwd,
      nombre_completo: match.nombre_completo || match.usuario,
      rol: match.rol || "EMPLEADO",
      sucursal_id: Number(match.sucursal_id),
      sucursal_nombre: suc.nombre,
      tipo_pagina: suc.tipo_pagina || "Página Base",
      viaRpc: false
    };
    this.savedEmpUser = String(match.usuario || usr).trim();
    if (this.empSession.sucursal_nombre) {
      this.savedBranchName = String(this.empSession.sucursal_nombre).trim();
      if (!this.businessName) this.businessName = this.savedBranchName;
    }
    this.lastRole = "empleado";
    this.saveToStorage();
    return this.empSession;
  }

  async fetchBlindCatalogForEmployee() {
    if (!this.empSession) throw new Error("Sesión de empleado no activa.");
    const emp = this.empSession;
    if (emp.viaRpc) {
      const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_catalogo_conteo`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({ p_usuario: emp.usuario, p_password: emp.password })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Error HTTP ${res.status} al descargar catálogo.`);
      }
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }

    // Respaldo directo paginado (supera el tope de 1,000 filas de PostgREST): campos ciegos únicamente
    return this.selectAll(
      "inventario_sucursales",
      `select=codigo_barras,clave_alterna,nombre,departamento,categoria,localizacion,unidad_venta,es_granel&sucursal_id=eq.${emp.sucursal_id}&eliminado=eq.false&es_servicio=eq.false&order=nombre.asc,id.asc`,
      20000,
      1000,
      true
    );
  }

  async submitBlindCountFromEmployee(alcance, notas, itemsContados) {
    if (!this.empSession) throw new Error("Sesión de empleado no activa.");
    const emp = this.empSession;

    if (emp.viaRpc) {
      const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_enviar_conteo`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({
          p_usuario: emp.usuario,
          p_password: emp.password,
          p_alcance: alcance || "Conteo General",
          p_notas: notas || "",
          p_items: itemsContados
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Error HTTP ${res.status} al enviar conteo.`);
      }
      const data = await res.json();
      if (!data || !data.ok) throw new Error((data && data.mensaje) || "No se pudo guardar el conteo.");
      return data;
    }

    // Respaldo directo paginado (sin RPC): calcula diferencias de forma oculta y guarda en giros_datos_nube
    const invRows = await this.selectAll(
      "inventario_sucursales",
      `select=codigo_barras,nombre,localizacion,existencia,precio_compra,precio_venta&sucursal_id=eq.${emp.sucursal_id}&eliminado=eq.false&order=id.asc`,
      20000,
      1000,
      true
    );
    const invMap = {};
    for (const r of invRows || []) {
      invMap[String(r.codigo_barras || "").trim().toLowerCase()] = r;
    }

    let faltantes = 0, sobrantes = 0, cuadrados = 0, difCosto = 0, difVenta = 0, totalPiezas = 0;
    const detalle = [];

    for (const it of itemsContados) {
      const cod = String(it.codigo || "").trim();
      const contado = Math.round(Number(it.cantidad || 0) * 1000) / 1000;
      totalPiezas += contado;
      const ref = invMap[cod.toLowerCase()];
      const teorico = ref ? Number(ref.existencia || 0) : 0;
      const cu = ref ? Number(ref.precio_compra || 0) : 0;
      const pv = ref ? Number(ref.precio_venta || 0) : 0;
      const dif = Math.round((contado - teorico) * 1000) / 1000;
      const impC = Math.round(dif * cu * 100) / 100;
      const impV = Math.round(dif * pv * 100) / 100;
      difCosto = Math.round((difCosto + impC) * 100) / 100;
      difVenta = Math.round((difVenta + impV) * 100) / 100;

      let estatus = "CUADRADO";
      if (!ref) estatus = "NO_EN_CATALOGO";
      else if (Math.abs(dif) < 0.001) { estatus = "CUADRADO"; cuadrados++; }
      else if (dif < 0) { estatus = "FALTANTE"; faltantes++; }
      else { estatus = "SOBRANTE"; sobrantes++; }

      detalle.push({
        codigo: cod,
        nombre: (ref && ref.nombre) || it.nombre || cod,
        localizacion: (ref && ref.localizacion) || it.localizacion || "",
        contado,
        teorico,
        diferencia: dif,
        dif_costo: impC,
        dif_venta: impV,
        estatus
      });
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const fechaIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const folio = `CNT-MOV-${now.getTime().toString().slice(-6)}`;

    const payloadJson = {
      folio,
      fecha: fechaIso.slice(0, 16),
      alcance: alcance || "Conteo Móvil",
      usuario: String(emp.usuario || "EMPLEADO").toUpperCase(),
      nombre_empleado: emp.nombre_completo || emp.usuario,
      origen: "PWA_MOVIL",
      estado: "PENDIENTE_REVISION",
      notas: notas || "",
      faltantes,
      sobrantes,
      cuadrados,
      dif_costo_total: difCosto,
      dif_venta_total: difVenta,
      total_skus: detalle.length,
      total_piezas: Math.round(totalPiezas * 1000) / 1000,
      detalle
    };

    await this.request("giros_datos_nube?on_conflict=sucursal_id,giro,tipo_registro,clave_registro", {
      method: "POST",
      forceAnon: true,
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: {
        sucursal_id: emp.sucursal_id,
        giro: "COMPRAS_AUDITORIA",
        tipo_registro: "AUDITORIA",
        clave_registro: folio,
        datos_json: JSON.stringify(payloadJson),
        eliminado: false,
        ultima_actualizacion: fechaIso
      }
    });

    return { ok: true, folio, total_skus: detalle.length, total_piezas: payloadJson.total_piezas };
  }

  // ==================== CONTEO ACTIVO INCREMENTAL (BAJO CONSUMO DE MEGAS) ====================
  async saveActiveCountIncremental(zona, notas, itemsDelta, deletedCodes = [], modo = "CONTEO") {
    if (!this.empSession) throw new Error("Sesión de empleado no activa.");
    const emp = this.empSession;

    const modoNormRpc = String(modo || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";

    // 1. Vía RPC segura (funciona con RLS activado)
    if (emp.viaRpc) {
      const payloadBase = {
        p_usuario: emp.usuario,
        p_password: emp.password,
        p_zona: zona || "Conteo General",
        p_notas: notas || "",
        p_items: itemsDelta || [],
        p_eliminados: deletedCodes || []
      };
      const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_guardar_conteo_activo`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({ ...payloadBase, p_modo: modoNormRpc })
      });
      if (res.ok) {
        const data = await res.json();
        if (!data || !data.ok) throw new Error((data && data.mensaje) || "No se pudo guardar el conteo.");
        return data;
      }
      const errJ = await res.json().catch(() => ({}));
      if (res.status !== 404 && errJ.code !== "PGRST202") {
        throw new Error(errJ.message || `Error HTTP ${res.status} al guardar conteo.`);
      }
      // Retrocompatibilidad: si este dueño aún no actualiza SIVEN PC (v2.20.1+)
      if (modoNormRpc === "RESURTIDO") {
        throw new Error("Actualiza SIVEN en la PC del negocio (v2.20.1+) y ábrelo una vez para activar automáticamente Recibir Pedido (Resurtido).");
      }
      // Para CONTEO normal, reintentar con la firma anterior de 6 parámetros sin interrumpir a los empleados
      const resOld = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_guardar_conteo_activo`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify(payloadBase)
      });
      if (resOld.ok) {
        const dataOld = await resOld.json();
        if (!dataOld || !dataOld.ok) throw new Error((dataOld && dataOld.mensaje) || "No se pudo guardar el conteo.");
        return dataOld;
      }
      const errOld = await resOld.json().catch(() => ({}));
      if (resOld.status !== 404 && errOld.code !== "PGRST202") {
        throw new Error(errOld.message || `Error HTTP ${resOld.status} al guardar conteo.`);
      }
      throw new Error("Actualiza SIVEN en la PC del negocio (v2.20.1+) y ábrelo una vez para activar el Conteo Activo en tu Supabase.");
    }

    // 2. Respaldo directo (modo pruebas sin RLS): solo envía los renglones modificados (delta)
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const ahora = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const empUsrUpper = String(emp.usuario || "EMPLEADO").trim().toUpperCase().slice(0, 80);
    const modoNorm = String(modo || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";

    if (Array.isArray(deletedCodes) && deletedCodes.length > 0) {
      for (const codDel of deletedCodes) {
        try {
          await this.request(
            `conteo_activo_sucursales?sucursal_id=eq.${emp.sucursal_id}&codigo_barras=eq.${encodeURIComponent(codDel)}&usuario=eq.${encodeURIComponent(empUsrUpper)}&modo=eq.${modoNorm}`,
            { method: "DELETE", forceAnon: true }
          );
        } catch (errDel) {
          if (modoNorm === "CONTEO" && /modo|42703/i.test(String(errDel && errDel.message))) {
            await this.request(
              `conteo_activo_sucursales?sucursal_id=eq.${emp.sucursal_id}&codigo_barras=eq.${encodeURIComponent(codDel)}&usuario=eq.${encodeURIComponent(empUsrUpper)}`,
              { method: "DELETE", forceAnon: true }
            );
          } else {
            throw errDel;
          }
        }
      }
    }

    if (Array.isArray(itemsDelta) && itemsDelta.length > 0) {
      const rows = itemsDelta
        .filter((it) => Number(it.cantidad || 0) > 0)
        .map((it) => {
          const fotoClean = typeof it.foto_b64 === "string" && it.foto_b64.length <= 95000 ? it.foto_b64 : "";
          const rowObj = {
            sucursal_id: emp.sucursal_id,
            codigo_barras: String(it.codigo || "").trim(),
            nombre: String(it.nombre || it.codigo || "").slice(0, 220),
            localizacion: String(it.localizacion || "").slice(0, 200),
            zona: String(zona || "Conteo General").slice(0, 150),
            cantidad_contada: Math.round(Number(it.cantidad || 0) * 1000) / 1000,
            usuario: empUsrUpper,
            modo: modoNorm,
            aplicado: false,
            notas: String(notas || "").slice(0, 400),
            ultima_actualizacion: ahora
          };
          if (fotoClean) {
            rowObj.foto_b64 = fotoClean;
            rowObj.tiene_foto = true;
          }
          return rowObj;
        });
      if (rows.length > 0) {
        try {
          await this.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario,modo", {
            method: "POST",
            forceAnon: true,
            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
            body: rows
          });
        } catch (errUp) {
          const msgUp = String((errUp && errUp.message) || "");
          if (/modo|42703|42P10|no unique|conflict/i.test(msgUp)) {
            if (modoNorm === "RESURTIDO") {
              throw new Error("Actualiza SIVEN en la PC del negocio (v2.20.1+) y ábrelo una vez para activar automáticamente Recibir Pedido (Resurtido).");
            }
            const legacyRows = rows.map(({ modo: _m, foto_b64: _f, tiene_foto: _tf, ...rest }) => rest);
            try {
              await this.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras,usuario", {
                method: "POST",
                forceAnon: true,
                headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
                body: legacyRows
              });
            } catch (_errUp2) {
              await this.request("conteo_activo_sucursales?on_conflict=sucursal_id,codigo_barras", {
                method: "POST",
                forceAnon: true,
                headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
                body: legacyRows
              });
            }
          } else {
            throw errUp;
          }
        }
      }
    }

    if ((!itemsDelta || itemsDelta.length === 0) && /\[FINALIZADO\]/i.test(String(notas || ""))) {
      try {
        const ult = await this.request(
          `conteo_activo_sucursales?select=id,notas&sucursal_id=eq.${emp.sucursal_id}&usuario=eq.${encodeURIComponent(empUsrUpper)}&modo=eq.${modoNorm}&order=ultima_actualizacion.desc&limit=1`,
          { method: "GET", forceAnon: true }
        );
        if (Array.isArray(ult) && ult[0] && ult[0].id) {
          const prevN = String(ult[0].notas || "").trim();
          const newN = /\[FINALIZADO\]/i.test(prevN) ? prevN : `${prevN} [FINALIZADO]`.trim().slice(0, 400);
          await this.request(`conteo_activo_sucursales?id=eq.${ult[0].id}`, {
            method: "PATCH",
            forceAnon: true,
            headers: { Prefer: "return=minimal" },
            body: { notas: newN }
          });
        }
      } catch (_eFin) {}
    }

    return {
      ok: true,
      guardados: (itemsDelta || []).length,
      eliminados: (deletedCodes || []).length,
      hora: ahora.slice(11, 19)
    };
  }

  async fetchOtherScannedCodes(modo = "CONTEO") {
    if (!this.empSession) return {};
    const emp = this.empSession;
    const modoNorm = String(modo || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";
    try {
      const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_codigos_escaneados_otros`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({
          p_usuario: emp.usuario,
          p_password: emp.password,
          p_modo: modoNorm
        })
      });
      if (!res.ok) return {};
      const data = await res.json();
      const map = {};
      if (Array.isArray(data)) {
        for (const it of data) {
          const k = String((it && it.codigo_barras) || "").trim().toLowerCase();
          if (k) {
            map[k] = {
              usuarios: Array.isArray(it.usuarios) ? it.usuarios : [],
              hora: String(it.hora || "")
            };
          }
        }
      }
      return map;
    } catch (_e) {
      return {};
    }
  }

  async checkCodeScannedByOther(codigo, modo = "CONTEO") {
    if (!this.empSession || !codigo) return { ya_escaneado: false, usuarios: [], hora: "" };
    const emp = this.empSession;
    const modoNorm = String(modo || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";
    try {
      const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_verificar_escaneo_otro`, {
        method: "POST",
        headers: this.getHeaders({}, true),
        body: JSON.stringify({
          p_usuario: emp.usuario,
          p_password: emp.password,
          p_codigo: String(codigo).trim(),
          p_modo: modoNorm
        })
      });
      if (!res.ok) return { ya_escaneado: false, usuarios: [], hora: "" };
      const data = await res.json();
      if (data && data.ok) {
        return {
          ya_escaneado: Boolean(data.ya_escaneado),
          usuarios: Array.isArray(data.usuarios) ? data.usuarios : [],
          hora: String(data.hora || "")
        };
      }
      return { ya_escaneado: false, usuarios: [], hora: "" };
    } catch (_e) {
      return { ya_escaneado: false, usuarios: [], hora: "" };
    }
  }

  async applyResurtidoAtomic(sucursalId, retried = false) {
    const sid = Number(sucursalId || 0);
    if (!sid) throw new Error("Sucursal inválida.");
    const res = await fetch(`${this.url}/rest/v1/rpc/siven_pwa_aplicar_resurtido`, {
      method: "POST",
      headers: this.getHeaders({}),
      body: JSON.stringify({ p_sucursal_id: sid })
    });
    if (res.status === 401 && !retried && this.sessionType === "admin" && this.authMode === "auth" && this.refreshToken) {
      const ok = await this.refreshSessionIfNeeded();
      if (ok) return this.applyResurtidoAtomic(sid, true);
    }
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === "object") return data;
      return null;
    }
    const errJ = await res.json().catch(() => ({}));
    if (res.status === 404 || errJ.code === "PGRST202") {
      return null;
    }
    throw new Error(errJ.message || `Error HTTP ${res.status} al aplicar resurtido.`);
  }

  async delete(table, filterQuery) {
    return this.request(`${table}?${filterQuery}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" }
    });
  }

  // ==================== REFRESH / LOGOUT / REST ====================
  async refreshSessionIfNeeded() {
    if (this.sessionType !== "admin" || this.authMode !== "auth" || !this.refreshToken) return false;
    const res = await fetch(`${this.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: this.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: this.refreshToken })
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    if (data.access_token) {
      this.accessToken = data.access_token;
      if (data.refresh_token) this.refreshToken = data.refresh_token;
      this.saveToStorage();
      return true;
    }
    return false;
  }

  signOut() {
    this.sessionType = "";
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "";
    this.empSession = null;
    this.saveToStorage();
  }

  async request(path, options = {}, retried = false) {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers: this.getHeaders(options.headers || {}, Boolean(options.forceAnon)),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    if (res.status === 401 && !retried && this.sessionType === "admin" && this.authMode === "auth" && this.refreshToken) {
      const ok = await this.refreshSessionIfNeeded();
      if (ok) return this.request(path, options, true);
    }

    if (!res.ok) {
      let msg = `Error HTTP ${res.status}`;
      try {
        const err = await res.json();
        msg = err.message || err.hint || err.details || msg;
      } catch (_e) {}
      throw new Error(msg);
    }

    if (res.status === 204) return null;
    const text = await res.text();
    return this._parseJsonSeguro(text, []);
  }

  _parseJsonSeguro(text, fallback = null) {
    if (!text) return fallback;
    try {
      return JSON.parse(text);
    } catch (_err) {
      throw new Error("Respuesta inválida del servidor (revisa tu conexión a internet o red Wi-Fi).");
    }
  }

  select(table, query = "select=*") {
    return this.request(`${table}?${query}`, { method: "GET" });
  }

  async selectAll(table, query = "select=*", maxRows = 15000, pageSize = 1000, forceAnon = false) {
    const cleanQ = String(query || "select=*")
      .split("&")
      .filter((p) => p && !/^limit=/i.test(p) && !/^offset=/i.test(p))
      .join("&");
    const step = Math.max(100, Math.min(Number(pageSize) || 1000, 1000));
    const cap = Math.max(step, Number(maxRows) || 15000);
    const out = [];
    const seenKeys = new Set();
    for (let offset = 0; offset < cap; offset += step) {
      const lim = Math.min(step, cap - offset);
      const qPag = `${cleanQ}${cleanQ ? "&" : ""}limit=${lim}&offset=${offset}`;
      const chunk = await this.request(`${table}?${qPag}`, { method: "GET", forceAnon: Boolean(forceAnon) });
      if (!Array.isArray(chunk) || !chunk.length) break;
      for (const row of chunk) {
        if (row && row.id !== undefined && row.id !== null) {
          const k = `id:${row.id}`;
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
        } else if (row && row.codigo_barras !== undefined && row.codigo_barras !== null) {
          const k = `cb:${row.sucursal_id || ""}:${String(row.codigo_barras).trim().toLowerCase()}`;
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
        }
        out.push(row);
      }
      if (chunk.length < lim) break;
    }
    return out;
  }

  async selectWithCount(table, query = "select=*", retried = false) {
    const res = await fetch(`${this.url}/rest/v1/${table}?${query}`, {
      method: "GET",
      headers: this.getHeaders({ Prefer: "count=exact" }, false)
    });

    if (res.status === 401 && !retried && this.sessionType === "admin" && this.authMode === "auth" && this.refreshToken) {
      const ok = await this.refreshSessionIfNeeded();
      if (ok) return this.selectWithCount(table, query, true);
    }

    if (!res.ok) {
      let msg = `Error HTTP ${res.status}`;
      try {
        const err = await res.json();
        msg = err.message || err.hint || err.details || msg;
      } catch (_e) {}
      throw new Error(msg);
    }

    let total = null;
    const cr = res.headers.get("Content-Range") || res.headers.get("content-range") || "";
    const m = cr.match(/\/(\d+)$/);
    if (m) total = Number(m[1]);

    const text = await res.text();
    const rows = this._parseJsonSeguro(text, []);
    return { rows: Array.isArray(rows) ? rows : [], total };
  }

  async callAdminRpc(fnName, body = {}, retried = false) {
    const res = await fetch(`${this.url}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: this.getHeaders({}, false),
      body: JSON.stringify(body || {})
    });

    if (res.status === 401 && !retried && this.sessionType === "admin" && this.authMode === "auth" && this.refreshToken) {
      const ok = await this.refreshSessionIfNeeded();
      if (ok) return this.callAdminRpc(fnName, body, true);
    }

    if (res.status === 404) return { ok: false, notFound: true, data: null };
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (err && err.code === "PGRST202") return { ok: false, notFound: true, data: null };
      return { ok: false, notFound: false, data: null, error: (err && err.message) || `Error HTTP ${res.status}` };
    }
    const text = await res.text();
    try {
      return { ok: true, notFound: false, data: this._parseJsonSeguro(text, null) };
    } catch (parseErr) {
      return { ok: false, notFound: false, data: null, error: parseErr.message };
    }
  }

  insert(table, payload) {
    return this.request(table, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: payload
    });
  }

  update(table, filterQuery, payload) {
    return this.request(`${table}?${filterQuery}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: payload
    });
  }
}

window.sivenClient = new SivenSupabaseClient();
