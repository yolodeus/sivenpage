/**
 * config.js — Conexión segura de SIVEN Admin PWA con Supabase (Auth + REST API).
 *
 * IMPORTANTE DE SEGURIDAD:
 * - Nunca guardes aquí la URI de PostgreSQL ni la clave service_role.
 * - Usa únicamente la URL del proyecto (https://xxxx.supabase.co) y la Publishable / Anon Key,
 *   junto con inicio de sesión de usuario (Supabase Auth) + RLS activado con supabase_seguridad_pwa.sql.
 */

const STORAGE_KEY_CFG = "siven_admin_pwa_cfg_v1";

// Opcional: si publicas la PWA solo para tu negocio, puedes prellenar URL y Anon Key aquí
// para no escribirlos en cada celular (el dueño solo pondrá su correo y contraseña).
window.SIVEN_PWA_DEFAULTS = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};

class SivenSupabaseClient {
  constructor() {
    this.url = "";
    this.anonKey = "";
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "";
    this.authMode = "auth"; // "auth" (recomendado) | "anon" (pruebas sin RLS)
    this.loadFromStorage();
  }

  loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CFG);
      if (raw) {
        const d = JSON.parse(raw);
        this.url = (d.url || "").trim().replace(/\/+$/, "");
        this.anonKey = (d.anonKey || "").trim();
        this.accessToken = d.accessToken || "";
        this.refreshToken = d.refreshToken || "";
        this.userEmail = d.userEmail || "";
        this.authMode = d.authMode || "auth";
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
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        userEmail: this.userEmail,
        authMode: this.authMode
      })
    );
  }

  isConfigured() {
    if (!this.url || !this.anonKey) return false;
    if (this.authMode === "auth") {
      return Boolean(this.accessToken);
    }
    return true;
  }

  getHeaders(extra = {}) {
    const bearer = this.authMode === "auth" && this.accessToken ? this.accessToken : this.anonKey;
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

  async signInWithPassword(url, anonKey, email, password) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    const cleanKey = (anonKey || "").trim();
    if (!cleanUrl || !cleanKey) throw new Error("Ingresa la URL de Supabase y la Anon Key.");
    if (!email || !password) throw new Error("Ingresa el correo y la contraseña del Administrador.");

    const res = await fetch(`${cleanUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: cleanKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email: email.trim(), password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || data.message || `Error de autenticación (${res.status})`);
    }

    this.url = cleanUrl;
    this.anonKey = cleanKey;
    this.accessToken = data.access_token || "";
    this.refreshToken = data.refresh_token || "";
    this.userEmail = (data.user && data.user.email) || email.trim();
    this.authMode = "auth";
    this.saveToStorage();
    return data;
  }

  async connectWithAnonOnly(url, anonKey) {
    const cleanUrl = (url || "").trim().replace(/\/+$/, "");
    const cleanKey = (anonKey || "").trim();
    if (!cleanUrl || !cleanKey) throw new Error("Ingresa la URL de Supabase y la Anon Key.");

    this.url = cleanUrl;
    this.anonKey = cleanKey;
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "Modo Anon (Sin Auth)";
    this.authMode = "anon";

    // Validar conexión consultando sucursales
    await this.select("sucursales", "select=id,nombre&limit=1");
    this.saveToStorage();
    return true;
  }

  async refreshSessionIfNeeded() {
    if (this.authMode !== "auth" || !this.refreshToken) return false;
    const res = await fetch(`${this.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: this.anonKey,
        "Content-Type": "application/json"
      },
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
    this.accessToken = "";
    this.refreshToken = "";
    this.userEmail = "";
    this.saveToStorage();
  }

  async request(path, options = {}, retried = false) {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      method: options.method || "GET",
      headers: this.getHeaders(options.headers || {}),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    if (res.status === 401 && !retried && this.authMode === "auth" && this.refreshToken) {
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
    return text ? JSON.parse(text) : [];
  }

  select(table, query = "select=*") {
    return this.request(`${table}?${query}`, { method: "GET" });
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

  upsert(table, payload, onConflict = "") {
    const q = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
    return this.request(`${table}${q}`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: payload
    });
  }
}

window.sivenClient = new SivenSupabaseClient();
