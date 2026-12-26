/**
 * caja_historial.js — Historial detallado de Cortes de Caja y Movimientos con auditoría "Ver cómo se hizo"
 * Integrado directamente en SIVEN Móvil PWA (solo Administrador) y conectado a los RPCs de SIVEN PC v2.20.33.
 */
(function () {
  "use strict";

  const CAJA_MOV_PAGE = 60;

  const cajaState = {
    subtab: "cortes", // "cortes" | "movimientos"
    cortes: [],
    movs: [],
    movsOffset: 0,
    movsHasMore: false,
    initialized: false,
    loadedCortesSid: null,
    loadedMovsKey: null,
    reqSeqCortes: 0,
    reqSeqMovs: 0,
    busqTimerCortes: null,
    busqTimerMovs: null
  };

  function el(id) {
    return document.getElementById(id);
  }

  function escTxt(v) {
    if (typeof esc === "function") return esc(v);
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtMxn(val, signed) {
    const n = Number(val || 0);
    const absTxt = Math.abs(n).toLocaleString("es-MX", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (signed) {
      return (n >= 0 ? "+" : "-") + "$" + absTxt;
    }
    return (n < 0 ? "-" : "") + "$" + absTxt;
  }

  function todayLocalISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function shiftDateISO(isoStr, deltaDays) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(isoStr || "")) ? String(isoStr) : todayLocalISO();
    const parts = base.split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2] + Number(deltaDays || 0));
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function extractDateISO(txt) {
    const s = String(txt || "").trim();
    if (!s) return "";
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
    const mMx = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (mMx) return `${mMx[3]}-${mMx[2]}-${mMx[1]}`;
    return "";
  }

  function formatDateHuman(isoStr) {
    const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(isoStr || "");
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function syncMovDatePills(fechaDia) {
    const hoy = todayLocalISO();
    const ayer = shiftDateISO(hoy, -1);
    const btnHoy = el("btn-caja-dia-hoy");
    const btnAyer = el("btn-caja-dia-ayer");
    if (btnHoy) {
      btnHoy.classList.toggle("btn-accent", fechaDia === hoy);
      btnHoy.classList.toggle("btn-soft", fechaDia !== hoy);
    }
    if (btnAyer) {
      btnAyer.classList.toggle("btn-accent", fechaDia === ayer);
      btnAyer.classList.toggle("btn-soft", fechaDia !== ayer);
    }
  }

  function setMovDateAndReload(isoStr) {
    const inp = el("caja-inp-fecha-mov");
    if (inp) inp.value = isoStr || "";
    syncMovDatePills(isoStr || "");
    fetchCajaMovimientos(true);
  }

  function activeBranchId() {
    const sel = el("sel-sucursal");
    if (sel) return Number(sel.value || 0);
    return Number((typeof state !== "undefined" && state.selectedSucursalId) || 0);
  }

  function setBanner(msg, kind) {
    const box = el("caja-banner");
    if (!box) return;
    if (!msg) {
      box.textContent = "";
      box.className = "caja-banner hidden";
      return;
    }
    box.textContent = msg;
    box.className = "caja-banner" + (kind ? " is-" + kind : "");
  }

  function syncCajaSubtabUi(subtab) {
    cajaState.subtab = subtab === "movimientos" ? "movimientos" : "cortes";
    const isCortes = cajaState.subtab === "cortes";

    const btnC = el("btn-caja-sub-cortes");
    const btnM = el("btn-caja-sub-movs");
    const panC = el("caja-sub-cortes");
    const panM = el("caja-sub-movs");

    if (btnC) {
      btnC.classList.toggle("active", isCortes);
      btnC.setAttribute("aria-selected", String(isCortes));
    }
    if (btnM) {
      btnM.classList.toggle("active", !isCortes);
      btnM.setAttribute("aria-selected", String(!isCortes));
    }
    if (panC) panC.classList.toggle("hidden", !isCortes);
    if (panM) panM.classList.toggle("hidden", isCortes);
    return isCortes;
  }

  function switchCajaSubtab(subtab, forceFetch) {
    const isCortes = syncCajaSubtabUi(subtab);
    if (isCortes) {
      fetchCajaCortes(Boolean(forceFetch));
    } else {
      fetchCajaMovimientos(true);
    }
  }

  // ==================== CARGA DE CORTES ====================
  async function fetchCajaCortes(force) {
    if (!window.sivenClient || !window.sivenClient.url) return;
    const sid = activeBranchId();
    const lim = Number((el("caja-sel-lim-cortes") && el("caja-sel-lim-cortes").value) || 100);
    const busq = String((el("caja-inp-busq-cortes") && el("caja-inp-busq-cortes").value) || "").trim();
    const cacheKey = `${sid}|${lim}|${busq}`;
    if (!force && cajaState.loadedCortesSid === cacheKey && cajaState.cortes.length) {
      renderCajaCortes();
      return;
    }

    const seq = ++cajaState.reqSeqCortes;
    const tbody = el("tbody-caja-cortes");
    setBanner("", "");
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="10" class="empty-state">⏳ Cargando historial de cortes...</td></tr>`;
    }

    try {
      const rpc = await window.sivenClient.callAdminRpc("siven_pwa_historial_cortes", {
        p_sucursal_id: sid,
        p_limite: lim,
        p_busqueda: busq
      });
      if (seq !== cajaState.reqSeqCortes) return;

      if (!rpc.ok) {
        if (rpc.notFound) {
          setBanner(
            "Aún no están instalados los RPCs de auditoría detallada en Supabase. Abre SIVEN PC v2.20.47+ y sincroniza una vez (o ejecuta el SQL en Supabase) para activarlos. Mostrando vista básica previa:",
            "warn"
          );
          cajaState.cortes = buildFallbackCortes(sid, busq);
          cajaState.loadedCortesSid = null;
          renderCajaCortes();
          return;
        }
        setBanner(rpc.error || "No se pudo consultar el historial de cortes.", "error");
        cajaState.cortes = [];
        renderCajaCortes();
        return;
      }

      cajaState.cortes = Array.isArray(rpc.data) ? rpc.data : [];
      cajaState.loadedCortesSid = cacheKey;
      renderCajaCortes();
    } catch (err) {
      if (seq !== cajaState.reqSeqCortes) return;
      setBanner(String((err && err.message) || "Error de conexión al consultar cortes."), "error");
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="10" class="empty-state">⚠ Error al cargar cortes.</td></tr>`;
      }
    }
  }

  function buildFallbackCortes(sid, busq) {
    const raw = (typeof state !== "undefined" && Array.isArray(state.cortes)) ? state.cortes : [];
    const q = String(busq || "").toLowerCase();
    return raw
      .filter((c) => String(c.tipo_registro || "").toUpperCase() === "CORTE")
      .filter((c) => sid === 0 || Number(c.sucursal_id) === sid)
      .filter((c) => !q || `${c.folio || ""} ${c.fecha || ""} ${c.usuario || ""} ${c.concepto || ""}`.toLowerCase().includes(q))
      .map((c) => ({
        sucursal_id: Number(c.sucursal_id || 0),
        sucursal_nombre: typeof sucursalName === "function" ? sucursalName(c.sucursal_id) : `Sucursal ${c.sucursal_id || ""}`,
        clave_registro: String(c.folio || ""),
        folio: String(c.folio || ""),
        fecha_iso: String(c.fecha || ""),
        fecha_cierre: String(c.fecha || ""),
        caja: String(c.subtipo || "Caja 1"),
        usuario: String(c.usuario || "ADMIN"),
        num_tickets: 0,
        total_ventas: Number(c.monto || 0),
        efectivo_esperado: 0,
        efectivo_contado: 0,
        diferencia: 0,
        concepto: String(c.concepto || ""),
        tiene_detalle: false
      }));
  }

  function renderCajaCortes() {
    const list = cajaState.cortes || [];
    const sumVentas = list.reduce((acc, c) => acc + Number(c.total_ventas || 0), 0);
    const sumDif = list.reduce((acc, c) => acc + Number(c.diferencia || 0), 0);

    const kCnt = el("caja-kpi-cortes-cnt");
    const kVta = el("caja-kpi-cortes-vta");
    const kDif = el("caja-kpi-cortes-dif");
    if (kCnt) kCnt.textContent = String(list.length);
    if (kVta) kVta.textContent = fmtMxn(sumVentas, false);
    if (kDif) {
      kDif.textContent = fmtMxn(sumDif, true);
      kDif.className = "caja-kpi-val " + (Math.abs(sumDif) < 0.01 ? "caja-pos" : sumDif > 0 ? "caja-info" : "caja-neg");
    }

    const tbody = el("tbody-caja-cortes");
    if (!tbody) return;
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="empty-state">Sin cortes de caja registrados para este filtro.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((c, idx) => {
      const dif = Number(c.diferencia || 0);
      const difCls = Math.abs(dif) < 0.01 ? "caja-pos" : dif > 0 ? "caja-info" : "caja-neg";
      const hasDet = Boolean(c.tiene_detalle);
      const btnHtml = hasDet
        ? `<button type="button" class="btn btn-sm btn-accent" data-caja-open-corte="${idx}">🔍 Cómo se hizo</button>`
        : `<span class="badge badge-navy">Resumido</span>`;
      return `<tr class="${hasDet ? "clickable" : ""}" ${hasDet ? `data-caja-row-corte="${idx}"` : ""}>
        <td>${escTxt(c.sucursal_nombre || "")}</td>
        <td><strong>${escTxt(c.folio || "")}</strong></td>
        <td>${escTxt(c.fecha_cierre || c.fecha_iso || "")}</td>
        <td>${escTxt(c.caja || "Caja 1")} · ${escTxt(c.usuario || "ADMIN")}</td>
        <td class="num">${Number(c.num_tickets || 0)}</td>
        <td class="num"><strong>${fmtMxn(c.total_ventas, false)}</strong></td>
        <td class="num">${hasDet ? fmtMxn(c.efectivo_esperado, false) : "—"}</td>
        <td class="num">${hasDet ? fmtMxn(c.efectivo_contado, false) : "—"}</td>
        <td class="num"><strong class="${difCls}">${hasDet ? fmtMxn(dif, true) : "—"}</strong></td>
        <td>${btnHtml}</td>
      </tr>`;
    }).join("");
  }

  // ==================== CARGA DE MOVIMIENTOS POR DÍA ====================
  async function fetchCajaMovimientos(reset) {
    if (!window.sivenClient || !window.sivenClient.url) return;
    const sid = activeBranchId();
    const tipo = String((el("caja-sel-tipo-mov") && el("caja-sel-tipo-mov").value) || "");
    const fp = String((el("caja-sel-fp-mov") && el("caja-sel-fp-mov").value) || "");
    const busq = String((el("caja-inp-busq-movs") && el("caja-inp-busq-movs").value) || "").trim();
    const corteFol = String((el("caja-inp-corte-mov") && el("caja-inp-corte-mov").value) || "").trim();
    const inpFecha = el("caja-inp-fecha-mov");
    if (inpFecha && !inpFecha.value) {
      inpFecha.value = todayLocalISO();
    }
    const fechaDia = String((inpFecha && inpFecha.value) || todayLocalISO()).trim();
    syncMovDatePills(fechaDia);

    const seq = ++cajaState.reqSeqMovs;
    const tbody = el("tbody-caja-movs");
    const btnMas = el("btn-caja-mas-movs");
    const wrapMas = el("wrap-caja-mas-movs");

    setBanner("", "");
    if (reset) {
      cajaState.movs = [];
      cajaState.movsOffset = 0;
      cajaState.movsHasMore = false;
      if (wrapMas) wrapMas.classList.add("hidden");
      if (tbody) {
        const msgCarga = corteFol
          ? `⏳ Buscando movimientos del corte ${escTxt(corteFol.toUpperCase())}...`
          : `⏳ Cargando movimientos del ${escTxt(formatDateHuman(fechaDia))}...`;
        tbody.innerHTML = `<tr><td colspan="10" class="empty-state">${msgCarga}</td></tr>`;
      }
    } else if (btnMas) {
      btnMas.disabled = true;
      btnMas.textContent = "⏳ Cargando...";
    }

    try {
      // Si se busca por Folio de corte específico, omitir filtro de día para encontrar cortes de cualquier fecha
      const fechaFiltroRpc = corteFol ? "" : fechaDia;
      let rpc = await window.sivenClient.callAdminRpc("siven_pwa_historial_movimientos", {
        p_sucursal_id: sid,
        p_tipo: tipo,
        p_forma_pago: fp,
        p_busqueda: busq,
        p_corte_folio: corteFol,
        p_limite: CAJA_MOV_PAGE,
        p_offset: cajaState.movsOffset,
        p_fecha_ini: fechaFiltroRpc,
        p_fecha_fin: fechaFiltroRpc
      });
      if (seq !== cajaState.reqSeqMovs) return;

      let usoRpcSinFecha = false;
      if (!rpc.ok && rpc.notFound) {
        // Compatibilidad si Supabase aún tiene la firma de 7 parámetros (v2.20.45/46)
        const rpcLegacy = await window.sivenClient.callAdminRpc("siven_pwa_historial_movimientos", {
          p_sucursal_id: sid,
          p_tipo: tipo,
          p_forma_pago: fp,
          p_busqueda: busq,
          p_corte_folio: corteFol,
          p_limite: 300,
          p_offset: 0
        });
        if (seq !== cajaState.reqSeqMovs) return;
        if (rpcLegacy.ok) {
          rpc = rpcLegacy;
          usoRpcSinFecha = true;
        }
      }

      if (!rpc.ok) {
        if (rpc.notFound) {
          setBanner(
            "Aún no están instalados los RPCs de movimientos detallados en Supabase. Abre SIVEN PC v2.20.47+ y sincroniza una vez (o ejecuta el SQL en Supabase) para activarlos. Mostrando vista básica por día:",
            "warn"
          );
          cajaState.movs = buildFallbackMovs(sid, busq, tipo, fp, fechaDia);
          cajaState.movsHasMore = false;
          renderCajaMovimientos();
          return;
        }
        setBanner(rpc.error || "No se pudo consultar el historial de movimientos.", "error");
        if (reset) {
          cajaState.movs = [];
          renderCajaMovimientos();
        }
        return;
      }

      let lote = Array.isArray(rpc.data) ? rpc.data : [];
      if (usoRpcSinFecha && fechaDia && !corteFol) {
        lote = lote.filter((m) => extractDateISO(m.fecha_iso || m.fecha_str) === fechaDia);
      }
      cajaState.movs = reset ? lote : cajaState.movs.concat(lote);
      cajaState.movsOffset += lote.length;
      cajaState.movsHasMore = (!usoRpcSinFecha) && lote.length >= CAJA_MOV_PAGE;
      renderCajaMovimientos();
    } catch (err) {
      if (seq !== cajaState.reqSeqMovs) return;
      setBanner(String((err && err.message) || "Error de conexión al consultar movimientos."), "error");
      if (reset && tbody) {
        tbody.innerHTML = `<tr><td colspan="10" class="empty-state">⚠ Error al cargar movimientos.</td></tr>`;
      }
    } finally {
      if (btnMas) {
        btnMas.disabled = false;
        btnMas.textContent = "⬇ Cargar más movimientos";
      }
    }
  }

  function buildFallbackMovs(sid, busq, tipo, fp, fechaDia) {
    const raw = (typeof state !== "undefined" && Array.isArray(state.cortes)) ? state.cortes : [];
    const q = String(busq || "").toLowerCase();
    const tLow = String(tipo || "").toLowerCase();
    const fpLow = String(fp || "").toLowerCase();
    const diaObj = String(fechaDia || "").trim();
    return raw
      .filter((c) => String(c.tipo_registro || "").toUpperCase() === "MOVIMIENTO")
      .filter((c) => sid === 0 || Number(c.sucursal_id) === sid)
      .filter((c) => !/^Cobro\s+(Venta\s+)?(Ticket|Nota\s+de\s+Venta|Factura|Remisi[oó]n)\s+#\d+/i.test(String(c.concepto || "")))
      .filter((c) => !diaObj || extractDateISO(c.fecha) === diaObj)
      .filter((c) => !tLow || tLow === "todos" || String(c.subtipo || "").toLowerCase().includes(tLow.replace(/s$/, "")))
      .filter((c) => !fpLow || fpLow === "todas" || fpLow === "efectivo")
      .filter((c) => !q || `${c.folio || ""} ${c.fecha || ""} ${c.usuario || ""} ${c.concepto || ""}`.toLowerCase().includes(q))
      .map((c) => {
        const sub = String(c.subtipo || "Entrada");
        const mAbs = Math.abs(Number(c.monto || 0));
        return {
          sucursal_id: Number(c.sucursal_id || 0),
          sucursal_nombre: typeof sucursalName === "function" ? sucursalName(c.sucursal_id) : `Sucursal ${c.sucursal_id || ""}`,
          clave_registro: String(c.folio || ""),
          folio: String(c.folio || ""),
          corte_folio: "Sin vincular",
          tipo: sub,
          forma_pago: "Efectivo",
          origen: "Histórico previo",
          caja: "Caja 1",
          usuario: String(c.usuario || "ADMIN"),
          fecha_iso: extractDateISO(c.fecha) || String(c.fecha || ""),
          fecha_str: String(c.fecha || ""),
          concepto: String(c.concepto || ""),
          monto: sub.toLowerCase().includes("salida") ? -mAbs : mAbs,
          tiene_detalle: false
        };
      });
  }

  function renderCajaMovimientos() {
    const list = cajaState.movs || [];
    const balance = list.reduce((acc, m) => acc + Number(m.monto || 0), 0);
    const fechaDia = String((el("caja-inp-fecha-mov") && el("caja-inp-fecha-mov").value) || todayLocalISO()).trim();
    const corteFol = String((el("caja-inp-corte-mov") && el("caja-inp-corte-mov").value) || "").trim();
    const strip = el("caja-strip-movs");
    if (strip) {
      strip.textContent = corteFol
        ? `✂ Corte ${corteFol.toUpperCase()} · Movimientos: ${list.length} · Balance: ${fmtMxn(balance, true)} MXN`
        : `📅 ${formatDateHuman(fechaDia)} · Movimientos del día: ${list.length} · Balance del día: ${fmtMxn(balance, true)} MXN`;
    }

    const tbody = el("tbody-caja-movs");
    const wrapMas = el("wrap-caja-mas-movs");
    if (wrapMas) wrapMas.classList.toggle("hidden", !cajaState.movsHasMore);
    if (!tbody) return;

    if (!list.length) {
      const msgVacio = corteFol
        ? `Sin movimientos registrados para el folio de corte ${escTxt(corteFol.toUpperCase())}.`
        : `Sin movimientos registrados el ${escTxt(formatDateHuman(fechaDia))}. Cambia la fecha arriba para consultar días anteriores.`;
      tbody.innerHTML = `<tr><td colspan="10" class="empty-state">${msgVacio}</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((m, idx) => {
      const mto = Number(m.monto || 0);
      const mtoCls = mto >= 0 ? "caja-pos" : "caja-neg";
      const tpLow = String(m.tipo || "").toLowerCase();
      const badgeTp = tpLow.includes("venta") ? "badge-navy" : (mto < 0 ? "badge-danger" : "badge-ok");
      const corteFol = String(m.corte_folio || "Abierto");
      const badgeCorte = corteFol === "Abierto" ? "badge-warn" : "badge-ok";
      const hasDet = Boolean(m.tiene_detalle);
      const btnHtml = hasDet
        ? `<button type="button" class="btn btn-sm btn-soft" data-caja-open-mov="${idx}">🔍 Cómo se hizo</button>`
        : `<span class="badge badge-navy">Básico</span>`;

      return `<tr class="${hasDet ? "clickable" : ""}" ${hasDet ? `data-caja-row-mov="${idx}"` : ""}>
        <td>${escTxt(m.fecha_iso || m.fecha_str || "")}</td>
        <td><strong>${escTxt(m.folio || "")}</strong></td>
        <td><span class="badge ${badgeCorte}">${escTxt(corteFol)}</span></td>
        <td>${escTxt(m.sucursal_nombre || "")}</td>
        <td><span class="badge ${badgeTp}">${escTxt(m.tipo || "")}</span></td>
        <td>${escTxt(m.forma_pago || "Efectivo")}</td>
        <td>${escTxt(m.usuario || "ADMIN")}</td>
        <td>${escTxt(m.concepto || "")}</td>
        <td class="num"><strong class="${mtoCls}">${fmtMxn(mto, true)}</strong></td>
        <td>${btnHtml}</td>
      </tr>`;
    }).join("");
  }

  // ==================== MODAL AUDITORÍA: VER CÓMO SE HIZO ====================
  function openAudModal(title, subtitle, bodyHtml) {
    const backdrop = el("modal-caja-auditoria");
    if (!backdrop) return;
    const tEl = el("ca-modal-title");
    const sEl = el("ca-modal-sub");
    const bEl = el("ca-modal-body");
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = subtitle || "";
    if (bEl) bEl.innerHTML = bodyHtml;
    backdrop.classList.remove("hidden");
  }

  async function openDetalleCorte(corteResumen) {
    openAudModal(
      `🔍 Auditoría — ${corteResumen.folio || "CORTE"}`,
      `${corteResumen.sucursal_nombre || ""} · Cierre: ${corteResumen.fecha_cierre || ""}`,
      `<div class="caja-loading">⏳ Descargando fórmula, tickets y movimientos del corte...</div>`
    );

    try {
      const rpc = await window.sivenClient.callAdminRpc("siven_pwa_detalle_corte", {
        p_sucursal_id: Number(corteResumen.sucursal_id),
        p_clave_registro: String(corteResumen.clave_registro)
      });
      if (!rpc.ok || !rpc.data || !rpc.data.ok) {
        const msg = (rpc.data && rpc.data.mensaje) || rpc.error || "No se encontró detalle para este corte.";
        el("ca-modal-body").innerHTML = `<div class="caja-banner is-warn">${escTxt(msg)}</div>`;
        return;
      }
      renderModalCorte(rpc.data, rpc.data.detalle || {});
    } catch (err) {
      el("ca-modal-body").innerHTML = `<div class="caja-banner is-error">${escTxt((err && err.message) || "Error al descargar detalle.")}</div>`;
    }
  }

  function renderModalCorte(meta, det) {
    const aud = det.auditoria_corte || {};
    const vMet = det.ventas_por_metodo || {};
    const cMet = det.compras_por_metodo || {};
    const arq = det.arqueo_formas || {};
    const movs = Array.isArray(det.movimientos_detalle) ? det.movimientos_detalle : [];
    const tickets = movs.filter((m) => String(m.tipo || "").toLowerCase().includes("venta"));
    const noVentas = movs.filter((m) => !String(m.tipo || "").toLowerCase().includes("venta"));

    const fIni = Number(det.fondo_inicial || 0);
    const vEf = Number(vMet.Efectivo || 0);
    const abEf = Number(det.abonos_clientes || 0);
    const entEf = Number(det.entradas_extra || 0);
    const salEf = Number(det.salidas_extra || 0);
    const cmpEf = Number(cMet.Efectivo || 0);
    const efEsp = Number(det.efectivo_esperado || 0);
    const efCnt = Number(det.efectivo_contado || 0);
    const dif = Number(det.diferencia != null ? det.diferencia : (efCnt - efEsp));
    const difCls = Math.abs(dif) < 0.01 ? "caja-pos" : dif > 0 ? "caja-info" : "caja-neg";
    const etqDif = Math.abs(dif) < 0.01 ? "CUADRADO EXACTO" : dif > 0 ? "SOBRANTE" : "FALTANTE";

    const formasOrden = ["Efectivo", "Tarjeta", "Vales", "Cheque", "Transferencia"];
    const filasArq = formasOrden.map((fm) => {
      const info = arq[fm] || {};
      const c = Number(info.contado || 0);
      const ca = Number(info.calculado || 0);
      const d = Number(info.diferencia != null ? info.diferencia : (c - ca));
      const r = Number(info.retiro || 0);
      const dCls = Math.abs(d) < 0.01 ? "caja-pos" : d > 0 ? "caja-info" : "caja-neg";
      return `<tr>
        <td><strong>${escTxt(fm)}</strong></td>
        <td class="num">${fmtMxn(c, false)}</td>
        <td class="num">${fmtMxn(ca, false)}</td>
        <td class="num"><strong class="${dCls}">${fmtMxn(d, true)}</strong></td>
        <td class="num">${fmtMxn(r, false)}</td>
      </tr>`;
    }).join("");

    const htmlFormula = `
      <div class="aud-kv-grid">
        <div class="aud-kv"><span>Periodo exacto</span><strong>${escTxt(det.fecha_inicio_iso || det.fecha_inicio_str || "")} → ${escTxt(det.fecha_fin_iso || det.fecha_fin_str || meta.fecha_cierre || "")}</strong></div>
        <div class="aud-kv"><span>Sucursal / Caja</span><strong>${escTxt(meta.sucursal_nombre || "")} · ${escTxt(aud.equipo_pc || meta.caja || "Caja 1")}</strong></div>
        <div class="aud-kv"><span>Responsable</span><strong>${escTxt(meta.usuario || det.usuario || "ADMIN")}</strong></div>
        <div class="aud-kv"><span>SIVEN / Anti-duplicado</span><strong>v${escTxt(String(aud.version_siven || "2.20.33").replace(/^v+/i, ""))} · ${Number(aud.cobros_venta_excluidos_cnt || 0)} cobro(s) excluidos</strong></div>
      </div>

      <h4 class="aud-sec-title">📐 Fórmula exacta aplicada al Efectivo en Cajón</h4>
      <div class="table-wrap">
        <table class="siven-table aud-table">
          <thead><tr><th>Concepto</th><th class="num">Monto</th><th>Origen / Regla</th></tr></thead>
          <tbody>
            <tr><td>(+) Fondo Inicial</td><td class="num">${fmtMxn(fIni, false)}</td><td>Fondo al abrir el turno</td></tr>
            <tr><td>(+) Ventas en Efectivo</td><td class="num">${fmtMxn(vEf, false)}</td><td>Tabla ventas (+ desglose neto mixto)</td></tr>
            <tr><td>(+) Abonos Clientes (Efec.)</td><td class="num">${fmtMxn(abEf, false)}</td><td>Abonos cobrados en efectivo</td></tr>
            <tr><td>(+) Otras Entradas Manuales</td><td class="num">${fmtMxn(entEf, false)}</td><td>M.Caja (Alt+M) en efectivo</td></tr>
            <tr><td>(-) Otras Salidas Manuales</td><td class="num caja-neg">-${fmtMxn(salEf, false)}</td><td>M.Caja (Alt+M) en efectivo</td></tr>
            <tr><td>(-) Compras en Efectivo</td><td class="num caja-neg">-${fmtMxn(cmpEf, false)}</td><td>Compras del periodo en efectivo</td></tr>
            <tr class="aud-row-total"><td>(=) EFECTIVO ESPERADO</td><td class="num">${fmtMxn(efEsp, false)}</td><td>Calculado por el sistema</td></tr>
            <tr><td><strong>Efectivo Físico Contado</strong></td><td class="num"><strong>${fmtMxn(efCnt, false)}</strong></td><td>Capturado al cerrar con F3</td></tr>
            <tr class="aud-row-total"><td>Diferencia (${etqDif})</td><td class="num ${difCls}">${fmtMxn(dif, true)}</td><td>Fondo sig. turno: ${fmtMxn(det.fondo_siguiente || 0, false)}</td></tr>
          </tbody>
        </table>
      </div>

      <h4 class="aud-sec-title">💳 Arqueo por Forma de Pago</h4>
      <div class="table-wrap">
        <table class="siven-table aud-table">
          <thead><tr><th>Forma</th><th class="num">Contado</th><th class="num">Calculado</th><th class="num">Diferencia</th><th class="num">Retiro</th></tr></thead>
          <tbody>${filasArq}</tbody>
        </table>
      </div>`;

    const htmlTickets = tickets.length
      ? `<p class="aud-hint">Toca cualquier ticket para ver sus artículos vendidos y desglose de pago:</p>
         <div class="table-wrap">
           <table class="siven-table aud-table">
             <thead><tr><th>Fecha / Hora</th><th>Folio</th><th>Pago</th><th class="num">Total</th></tr></thead>
             <tbody>
               ${tickets.map((t, i) => `
                 <tr class="clickable" data-aud-sub-ticket="${i}">
                   <td>${escTxt(t.fecha || t.fecha_iso || "")}</td>
                   <td><strong>${escTxt(t.folio || "")}</strong></td>
                   <td>${escTxt(t.forma_pago || "")}</td>
                   <td class="num caja-pos"><strong>${fmtMxn(t.monto, false)}</strong></td>
                 </tr>`).join("")}
             </tbody>
           </table>
         </div>`
      : `<div class="empty-state">Este corte no tiene tickets guardados en su foto de detalle.</div>`;

    const htmlNoVentas = noVentas.length
      ? `<p class="aud-hint">Toca cualquier movimiento para ver quién lo registró y su motivo exacto:</p>
         <div class="table-wrap">
           <table class="siven-table aud-table">
             <thead><tr><th>Fecha / Hora</th><th>Folio</th><th>Tipo</th><th>Motivo</th><th class="num">Monto</th></tr></thead>
             <tbody>
               ${noVentas.map((mv, i) => {
                 const val = Number(mv.monto || 0);
                 return `
                   <tr class="clickable" data-aud-sub-mov="${i}">
                     <td>${escTxt(mv.fecha || mv.fecha_iso || "")}</td>
                     <td><strong>${escTxt(mv.folio || "")}</strong></td>
                     <td>${escTxt(mv.tipo || "")}</td>
                     <td>${escTxt(mv.comentario || mv.concepto || "")}</td>
                     <td class="num"><strong class="${val >= 0 ? "caja-pos" : "caja-neg"}">${fmtMxn(val, true)}</strong></td>
                   </tr>`;
               }).join("")}
             </tbody>
           </table>
         </div>`
      : `<div class="empty-state">No hubo entradas/salidas manuales, compras ni abonos en este corte.</div>`;

    const bodyEl = el("ca-modal-body");
    el("ca-modal-title").textContent = `🔍 Auditoría — ${meta.folio || det.folio || "CORTE"}`;
    el("ca-modal-sub").textContent = `${meta.sucursal_nombre || ""} · Cierre: ${meta.fecha_cierre || det.fecha_cierre || ""}`;
    bodyEl.innerHTML = `
      <div class="aud-subtabs">
        <button type="button" class="aud-subtab-btn active" data-aud-panel="aud-pan-formula">📐 Fórmula y Arqueo</button>
        <button type="button" class="aud-subtab-btn" data-aud-panel="aud-pan-tickets">🧾 Tickets (${tickets.length})</button>
        <button type="button" class="aud-subtab-btn" data-aud-panel="aud-pan-movs">💱 Movimientos (${noVentas.length})</button>
      </div>
      <div id="aud-pan-formula">${htmlFormula}</div>
      <div id="aud-pan-tickets" class="hidden">${htmlTickets}</div>
      <div id="aud-pan-movs" class="hidden">${htmlNoVentas}</div>
    `;

    bodyEl.querySelectorAll(".aud-subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        bodyEl.querySelectorAll(".aud-subtab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const target = btn.getAttribute("data-aud-panel");
        ["aud-pan-formula", "aud-pan-tickets", "aud-pan-movs"].forEach((pid) => {
          const p = el(pid);
          if (p) p.classList.toggle("hidden", pid !== target);
        });
      });
    });

    bodyEl.querySelectorAll("[data-aud-sub-ticket]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const tk = tickets[Number(tr.getAttribute("data-aud-sub-ticket"))];
        if (tk) renderModalMovimiento(tk, meta.sucursal_nombre, () => renderModalCorte(meta, det));
      });
    });

    bodyEl.querySelectorAll("[data-aud-sub-mov]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const mv = noVentas[Number(tr.getAttribute("data-aud-sub-mov"))];
        if (mv) renderModalMovimiento(mv, meta.sucursal_nombre, () => renderModalCorte(meta, det));
      });
    });
  }

  async function openDetalleMovimiento(movResumen) {
    openAudModal(
      `🔍 Cómo se hizo — ${movResumen.folio || "MOV"}`,
      `${movResumen.sucursal_nombre || ""} · ${movResumen.fecha_iso || movResumen.fecha_str || ""}`,
      `<div class="caja-loading">⏳ Descargando detalle exacto del movimiento...</div>`
    );

    try {
      const rpc = await window.sivenClient.callAdminRpc("siven_pwa_detalle_movimiento", {
        p_sucursal_id: Number(movResumen.sucursal_id),
        p_clave_registro: String(movResumen.clave_registro)
      });
      if (!rpc.ok || !rpc.data || !rpc.data.ok) {
        const msg = (rpc.data && rpc.data.mensaje) || rpc.error || "No se encontró detalle para este movimiento.";
        el("ca-modal-body").innerHTML = `<div class="caja-banner is-warn">${escTxt(msg)}</div>`;
        return;
      }
      const det = Object.assign({}, rpc.data, rpc.data.detalle || {});
      renderModalMovimiento(det, rpc.data.sucursal_nombre, null);
    } catch (err) {
      el("ca-modal-body").innerHTML = `<div class="caja-banner is-error">${escTxt((err && err.message) || "Error al descargar detalle.")}</div>`;
    }
  }

  function buildPasosMovimiento(mov) {
    const pasos = [];
    const tipo = String(mov.tipo || "");
    const mto = Number(mov.monto || 0);
    const fp = String(mov.forma_pago || "Efectivo");
    const dg = mov.desglose_pagos && typeof mov.desglose_pagos === "object" ? mov.desglose_pagos : {};

    if (mov.detalle_operacion) {
      pasos.push(escTxt(mov.detalle_operacion));
    }
    if (tipo.toLowerCase().includes("venta")) {
      const entries = Object.entries(dg);
      if (entries.length > 1) {
        const des = entries.map(([k, v]) => `<strong>${escTxt(k)}</strong>: ${fmtMxn(v, false)}`).join(", ");
        pasos.push(`Pago mixto desglosado en: ${des}.`);
      } else {
        pasos.push(`Cobrado con <strong>${escTxt(fp)}</strong>.`);
      }
      if (mov.recibido != null && Number(mov.recibido) > 0) {
        pasos.push(`Recibido: <strong>${fmtMxn(mov.recibido, false)}</strong> · Cambio entregado: <strong>${fmtMxn(mov.cambio || 0, false)}</strong>.`);
      }
      if (mov.cliente) {
        pasos.push(`Cliente: <strong>${escTxt(mov.cliente)}</strong>.`);
      }
      pasos.push("El cobro automático en memoria se excluye de Otras Entradas para evitar doble conteo.");
    } else if (tipo.toLowerCase().includes("fondo")) {
      pasos.push(`Fondo inicial autorizado por <strong>${escTxt(mov.autorizado_por || "ADMIN")}</strong>; vuelve a $0.00 al cerrar el corte.`);
    } else if (tipo.toLowerCase().includes("compra")) {
      pasos.push(`Compra registrada desde Corte de Caja en <strong>${escTxt(fp)}</strong>.`);
    } else if (tipo.toLowerCase().includes("abono")) {
      pasos.push(`Abono de cliente registrado en <strong>${escTxt(fp)}</strong>.`);
    } else {
      pasos.push(`Movimiento manual (Alt+M) de tipo <strong>${escTxt(tipo)}</strong> en <strong>${escTxt(fp)}</strong>.`);
    }

    const lowFp = fp.toLowerCase();
    if (lowFp.includes("efectivo") && !lowFp.includes("mixto")) {
      pasos.push(`${mto >= 0 ? "Sumó" : "Restó"} <strong>${fmtMxn(Math.abs(mto), false)}</strong> al Efectivo Esperado en cajón.`);
    } else if (!lowFp.includes("mixto")) {
      pasos.push(`Afectó la columna <strong>${escTxt(fp)}</strong> (no modifica el efectivo físico en cajón).`);
    }
    return pasos;
  }

  function renderModalMovimiento(mov, sucursalNombre, onBack) {
    el("ca-modal-title").textContent = `🔍 Cómo se hizo — ${mov.folio || "MOV"}`;
    el("ca-modal-sub").textContent = `${sucursalNombre || ""} · ${mov.tipo || ""} · Corte: ${mov.corte_folio || "Abierto"}`;

    const mto = Number(mov.monto || 0);
    const mtoCls = mto >= 0 ? "caja-pos" : "caja-neg";
    const pasos = buildPasosMovimiento(mov);
    const arts = Array.isArray(mov.articulos) ? mov.articulos : [];

    const htmlArts = arts.length
      ? `<h4 class="aud-sec-title">🛒 Artículos incluidos (${arts.length})</h4>
         <div class="table-wrap">
           <table class="siven-table aud-table">
             <thead><tr><th>Cant.</th><th>Código</th><th>Descripción</th><th class="num">P. Unit.</th><th class="num">Importe</th></tr></thead>
             <tbody>
               ${arts.map((a) => `
                 <tr>
                   <td>${Number(a.cant || 0)}</td>
                   <td>${escTxt(a.cod || "")}</td>
                   <td>${escTxt(a.desc || "")}</td>
                   <td class="num">${fmtMxn(a.pu || 0, false)}</td>
                   <td class="num"><strong>${fmtMxn(a.imp || 0, false)}</strong></td>
                 </tr>`).join("")}
             </tbody>
           </table>
         </div>`
      : "";

    const bodyEl = el("ca-modal-body");
    bodyEl.innerHTML = `
      ${onBack ? `<div class="aud-back-wrap"><button type="button" class="btn btn-sm btn-soft" id="btn-aud-volver-corte">← Volver al Corte</button></div>` : ""}
      <div class="aud-kv-grid">
        <div class="aud-kv"><span>Folio / Corte</span><strong>${escTxt(mov.folio || "")} · ${escTxt(mov.corte_folio || "Abierto")}</strong></div>
        <div class="aud-kv"><span>Fecha / Hora exacta</span><strong>${escTxt(mov.fecha_iso || mov.fecha_str || mov.fecha || "")}</strong></div>
        <div class="aud-kv"><span>Tipo / Origen</span><strong>${escTxt(mov.tipo || "")} · ${escTxt(mov.origen || "Caja")}</strong></div>
        <div class="aud-kv"><span>Forma de Pago</span><strong>${escTxt(mov.forma_pago || "Efectivo")}</strong></div>
        <div class="aud-kv"><span>Usuario / Caja</span><strong>${escTxt(mov.usuario || "ADMIN")} · ${escTxt(mov.caja || "Caja 1")}</strong></div>
        <div class="aud-kv"><span>Monto</span><strong class="${mtoCls}">${fmtMxn(mto, true)} MXN</strong></div>
      </div>
      <div class="aud-kv aud-kv-full">
        <span>Motivo / Concepto${mov.referencia ? ` (Ref: ${escTxt(mov.referencia)})` : ""}</span>
        <strong>${escTxt(mov.comentario || mov.concepto || "—")}</strong>
      </div>
      <div class="aud-explain">
        <strong>Cómo se registró y cómo afectó al Corte de Caja</strong>
        <ul>${pasos.map((p) => `<li>${p}</li>`).join("")}</ul>
      </div>
      ${htmlArts}
    `;

    if (onBack && el("btn-aud-volver-corte")) {
      el("btn-aud-volver-corte").addEventListener("click", onBack);
    }
  }

  // ==================== EVENTOS ====================
  function initCajaBindings() {
    if (cajaState.initialized) return;
    cajaState.initialized = true;

    const btnSubC = el("btn-caja-sub-cortes");
    const btnSubM = el("btn-caja-sub-movs");
    if (btnSubC) btnSubC.addEventListener("click", () => switchCajaSubtab("cortes", false));
    if (btnSubM) btnSubM.addEventListener("click", () => switchCajaSubtab("movimientos", false));

    const btnRefC = el("btn-caja-ref-cortes");
    if (btnRefC) btnRefC.addEventListener("click", () => fetchCajaCortes(true));
    const selLimC = el("caja-sel-lim-cortes");
    if (selLimC) selLimC.addEventListener("change", () => fetchCajaCortes(true));
    const inpBusqC = el("caja-inp-busq-cortes");
    if (inpBusqC) {
      inpBusqC.addEventListener("input", () => {
        clearTimeout(cajaState.busqTimerCortes);
        cajaState.busqTimerCortes = setTimeout(() => fetchCajaCortes(true), 320);
      });
    }

    const inpFechaM = el("caja-inp-fecha-mov");
    if (inpFechaM) {
      if (!inpFechaM.value) inpFechaM.value = todayLocalISO();
      syncMovDatePills(inpFechaM.value);
      inpFechaM.addEventListener("change", () => {
        if (!inpFechaM.value) inpFechaM.value = todayLocalISO();
        syncMovDatePills(inpFechaM.value);
        fetchCajaMovimientos(true);
      });
    }
    const btnDiaAnt = el("btn-caja-dia-ant");
    if (btnDiaAnt) {
      btnDiaAnt.addEventListener("click", () => {
        const cur = (inpFechaM && inpFechaM.value) || todayLocalISO();
        setMovDateAndReload(shiftDateISO(cur, -1));
      });
    }
    const btnDiaSig = el("btn-caja-dia-sig");
    if (btnDiaSig) {
      btnDiaSig.addEventListener("click", () => {
        const cur = (inpFechaM && inpFechaM.value) || todayLocalISO();
        setMovDateAndReload(shiftDateISO(cur, 1));
      });
    }
    const btnDiaHoy = el("btn-caja-dia-hoy");
    if (btnDiaHoy) {
      btnDiaHoy.addEventListener("click", () => setMovDateAndReload(todayLocalISO()));
    }
    const btnDiaAyer = el("btn-caja-dia-ayer");
    if (btnDiaAyer) {
      btnDiaAyer.addEventListener("click", () => setMovDateAndReload(shiftDateISO(todayLocalISO(), -1)));
    }

    const btnRefM = el("btn-caja-ref-movs");
    if (btnRefM) btnRefM.addEventListener("click", () => fetchCajaMovimientos(true));
    const btnMasM = el("btn-caja-mas-movs");
    if (btnMasM) btnMasM.addEventListener("click", () => fetchCajaMovimientos(false));
    ["caja-sel-tipo-mov", "caja-sel-fp-mov"].forEach((id) => {
      const s = el(id);
      if (s) s.addEventListener("change", () => fetchCajaMovimientos(true));
    });
    ["caja-inp-busq-movs", "caja-inp-corte-mov"].forEach((id) => {
      const inp = el(id);
      if (inp) {
        inp.addEventListener("input", () => {
          clearTimeout(cajaState.busqTimerMovs);
          cajaState.busqTimerMovs = setTimeout(() => fetchCajaMovimientos(true), 320);
        });
      }
    });

    const tbCortes = el("tbody-caja-cortes");
    if (tbCortes) {
      tbCortes.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-caja-open-corte]");
        const tr = e.target.closest("[data-caja-row-corte]");
        const rawIdx = btn ? btn.getAttribute("data-caja-open-corte") : (tr ? tr.getAttribute("data-caja-row-corte") : null);
        if (rawIdx == null) return;
        const item = cajaState.cortes[Number(rawIdx)];
        if (item && item.tiene_detalle) openDetalleCorte(item);
      });
    }

    const tbMovs = el("tbody-caja-movs");
    if (tbMovs) {
      tbMovs.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-caja-open-mov]");
        const tr = e.target.closest("[data-caja-row-mov]");
        const rawIdx = btn ? btn.getAttribute("data-caja-open-mov") : (tr ? tr.getAttribute("data-caja-row-mov") : null);
        if (rawIdx == null) return;
        const item = cajaState.movs[Number(rawIdx)];
        if (item && item.tiene_detalle) openDetalleMovimiento(item);
      });
    }

    const backdrop = el("modal-caja-auditoria");
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.add("hidden");
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !backdrop.classList.contains("hidden")) {
          backdrop.classList.add("hidden");
        }
      });
    }
  }

  window.sivenCajaHistorial = {
    init: initCajaBindings,
    onTabShown: function () {
      initCajaBindings();
      if (cajaState.subtab === "cortes") {
        fetchCajaCortes(true);
      } else {
        fetchCajaMovimientos(true);
      }
    },
    refreshActive: function () {
      cajaState.loadedCortesSid = null;
      if (typeof state !== "undefined" && state.activeTab === "caja") {
        this.onTabShown();
      }
    },
    openTab: function (subtab) {
      initCajaBindings();
      syncCajaSubtabUi(subtab);
      if (typeof switchTab === "function") {
        switchTab("caja");
      } else {
        this.onTabShown();
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCajaBindings);
  } else {
    initCajaBindings();
  }
})();
