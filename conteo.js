/**
 * conteo.js — Terminal Portátil de Conteo Ciego de Mercancía — SIVEN Móvil (v1.8).
 *
 * Flujo ágil sin congelar la cámara:
 * - La cámara se mantiene activa y fluida en todo momento (detección regulada cada ~180 ms,
 *   sin cuadros bloqueantes `window.confirm` ni ventanas modales encima del video).
 * - Al escanear un producto, aparece el recuadro de cantidad con botones − / + / +5 / ✔ Aceptar.
 * - El producto NO se agrega a la tabla del conteo hasta pulsar "✔ Aceptar y Agregar".
 * - Al pulsar "✔ Aceptar" (o "✕ Cancelar"), el recuadro se oculta de inmediato y la cámara
 *   queda lista para leer el siguiente producto.
 * - Al pulsar "💾 Guardar Conteo", envía únicamente los cambios a `conteo_activo_sucursales`.
 */

window.SivenConteoMovil = (function () {
  const DRAFT_KEY_PREFIX = "siven_conteo_draft_v13_";

  const st = {
    catalog: [],       // [{ codigo_barras, clave_alterna, nombre, departamento, categoria, localizacion, unidad_venta, es_granel }]
    byCode: {},        // mapa normalizado codigo -> item
    counts: {},        // { codigo: { codigo, nombre, localizacion, departamento, cantidad, actualizado_en, no_en_catalogo, dirty, synced } }
    deletedCodes: [],  // códigos que estaban sincronizados y el empleado borró de su tabla
    workMode: "CONTEO", // "CONTEO" (Auditoría/Conteo) | "RESURTIDO" (Recibir Pedido nuevo)
    otherScannedMap: {}, // { codigoLower: { usuarios: [...], hora: "HH:MM:SS" } }
    otherPollTimer: null,
    scanMode: "ask",   // "ask" (Cantidad + Aceptar — por defecto) | "rapid" (+1 Directo)
    soundOn: true,
    camActive: false,
    camStream: null,
    camTimerId: null,
    camDetectBusy: false,
    camBoostTimerId: null,
    html5Qr: null,
    lastScannedRaw: "",
    lastScannedAt: 0,
    camCandidateCode: "",
    camCandidateHits: 0,
    camCandidateAt: 0,
    pendingItem: null, // Producto recién escaneado esperando pulsar "✔ Aceptar" para agregarse a la lista
    pendingPhotoB64: "", // Miniatura JPEG comprimida (~25 KB) solo para productos NO registrados
    autoSyncTimer: null,
    autoSyncInFlight: false,
    autoSyncPromise: null,
    autoSyncQueued: false,
    audioCtx: null,
    initialized: false
  };

  const $ = (id) => document.getElementById(id);

  function esc(txt) {
    return String(txt == null ? "" : txt)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function notify(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function playBeep(ok = true) {
    if (!st.soundOn) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!st.audioCtx) st.audioCtx = new AudioCtx();
      if (st.audioCtx.state === "suspended") st.audioCtx.resume();

      const osc = st.audioCtx.createOscillator();
      const gain = st.audioCtx.createGain();
      osc.connect(gain);
      gain.connect(st.audioCtx.destination);

      if (ok) {
        osc.type = "sine";
        osc.frequency.setValueAtTime(1280, st.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.18, st.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, st.audioCtx.currentTime + 0.095);
        osc.start();
        osc.stop(st.audioCtx.currentTime + 0.1);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(340, st.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.14, st.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, st.audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(st.audioCtx.currentTime + 0.22);
      }
    } catch (_e) {}

    try {
      if (navigator.vibrate) navigator.vibrate(ok ? 55 : [70, 45, 70]);
    } catch (_e) {}
  }

  function ensureVideoPlaying() {
    const video = $("emp-scanner-video");
    if (st.camActive && st.camStream && video && video.paused && video.readyState >= 2) {
      video.play().catch(() => {});
    }
  }

  function draftStorageKey(modeOverride = null) {
    const emp = window.sivenClient.empSession;
    const m = String(modeOverride || st.workMode || "CONTEO").toUpperCase();
    const suf = m === "RESURTIDO" ? "_resurtido" : "";
    if (!emp) return DRAFT_KEY_PREFIX + "tmp" + suf;
    return `${DRAFT_KEY_PREFIX}${emp.sucursal_id}_${String(emp.usuario || "").toLowerCase()}${suf}`;
  }

  async function refreshOtherScannedMap() {
    try {
      if (!window.sivenClient || !window.sivenClient.empSession) return;
      const map = await window.sivenClient.fetchOtherScannedCodes(st.workMode);
      if (map && typeof map === "object") {
        st.otherScannedMap = map;
      }
    } catch (_e) {}
  }

  function formatOtherScannedWarn(info) {
    if (!info || !Array.isArray(info.usuarios) || !info.usuarios.length) return "";
    const quienes = info.usuarios.join(", ");
    const hora = info.hora ? ` (${info.hora.slice(0, 5)})` : "";
    if (st.workMode === "RESURTIDO") {
      return `⚠ AVISO: Este producto ya fue escaneado en Resurtido por ${quienes}${hora}. Confirma si llegaron más cajas/piezas o pulsa Cancelar.`;
    }
    return `⚠ AVISO: Este producto ya fue escaneado / contado por ${quienes}${hora}. Verifica antes de volver a agregarlo o pulsa Cancelar.`;
  }

  function showOtherScannedBanner(info) {
    const box = $("emp-last-other-warn");
    if (!box) return;
    const msg = formatOtherScannedWarn(info);
    if (msg) {
      box.textContent = msg;
      box.classList.remove("hidden");
    } else {
      box.textContent = "";
      box.classList.add("hidden");
    }
  }

  async function setWorkMode(newMode) {
    const target = String(newMode || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";
    if (st.workMode === target && st.initialized) {
      applyWorkModeVisuals();
      return;
    }
    if (st.pendingItem) {
      notify("⚠ Termina o cancela el producto escaneado pendiente antes de cambiar de modo.");
      return;
    }
    const prevMode = st.workMode;
    // Guardar de inmediato el borrador actual para no perder nada aunque no haya señal
    saveDraft(prevMode);
    clearTimeout(st.autoSyncTimer);
    // Esperar a que termine cualquier envío en curso del modo anterior antes de cambiar
    if (st.autoSyncPromise) {
      try {
        await Promise.race([st.autoSyncPromise, new Promise((r) => setTimeout(r, 4000))]);
      } catch (_e) {}
    }
    try {
      await flushDeltaToCloudSilent(prevMode);
    } catch (_e) {}
    saveDraft(prevMode);

    st.workMode = target;
    st.otherScannedMap = {};
    applyWorkModeVisuals();
    loadDraft(target);
    renderCountUI();
    refreshOtherScannedMap();
    notify(
      target === "RESURTIDO"
        ? "🚚 Cambiado a RECIBIR PEDIDO (tu Conteo quedó guardado y no se pierde al volver)."
        : "📋 Cambiado a CONTEO / AUDITORÍA (tu lista de Recibir Pedido quedó guardada)."
    );
  }

  function applyWorkModeVisuals() {
    const esRes = st.workMode === "RESURTIDO";
    const bC = $("btn-emp-work-conteo");
    const bR = $("btn-emp-work-resurtido");
    if (bC) bC.classList.toggle("active", !esRes);
    if (bR) bR.classList.toggle("active", esRes);

    const hdrT = $("emp-hdr-title");
    if (hdrT) hdrT.textContent = esRes ? "RECIBIR PEDIDO (RESURTIDO)" : "CONTEO DE MERCANCÍA";

    const banner = $("emp-blind-banner");
    const bTxt = $("emp-blind-text");
    if (banner) banner.classList.toggle("is-resurtido", esRes);
    if (bTxt) {
      bTxt.innerHTML = esRes
        ? "🚚 <b>Modo Recibir Pedido (Resurtido):</b> escanea lo nuevo que llegó del distribuidor para <b>SUMARLO</b> al inventario."
        : "🔒 <b>Modo Conteo Ciego:</b> escanea y cuenta lo físico en anaquel.";
    }

    const k1 = $("emp-kpi-skus-lbl");
    const k2 = $("emp-kpi-piezas-lbl");
    const tblT = $("emp-table-title");
    if (k1) k1.textContent = esRes ? "📦 Productos Recibidos" : "📦 Productos Contados";
    if (k2) k2.textContent = esRes ? "➕ Piezas Nuevas (Llegaron)" : "🔢 Total de Piezas";
    if (tblT) {
      tblT.textContent = esRes
        ? "🚚 Tu Lista de Pedido Recibido (se sumará al stock)"
        : "📋 Tu Tabla de Conteo (editable si te equivocas)";
    }
  }

  function saveDraft(modeOverride = null) {
    try {
      const lightCounts = {};
      for (const [k, v] of Object.entries(st.counts || {})) {
        if (!v) continue;
        const { foto_b64: _omitFoto, ...rest } = v;
        lightCounts[k] = rest;
      }
      localStorage.setItem(
        draftStorageKey(modeOverride),
        JSON.stringify({
          counts: lightCounts,
          deletedCodes: st.deletedCodes,
          depto: $("emp-sel-depto") ? $("emp-sel-depto").value : "Conteo General",
          pasillo: $("emp-inp-pasillo") ? $("emp-inp-pasillo").value : "",
          notas: $("emp-notas") ? $("emp-notas").value : ""
        })
      );
    } catch (_e) {}
  }

  function loadDraft(modeOverride = null) {
    st.counts = {};
    st.deletedCodes = [];
    st.pendingItem = null;
    if ($("emp-inp-pasillo")) $("emp-inp-pasillo").value = "";
    if ($("emp-notas")) $("emp-notas").value = "";
    if ($("emp-sel-depto")) $("emp-sel-depto").value = "Conteo General";
    try {
      const raw = localStorage.getItem(draftStorageKey(modeOverride));
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && typeof d.counts === "object") st.counts = d.counts || {};
      if (d && Array.isArray(d.deletedCodes)) st.deletedCodes = d.deletedCodes;
      if (d && typeof d.pasillo === "string" && $("emp-inp-pasillo")) $("emp-inp-pasillo").value = d.pasillo;
      if (d && typeof d.notas === "string" && $("emp-notas")) $("emp-notas").value = d.notas;
      if (d && d.depto && $("emp-sel-depto")) {
        const optExists = Array.from($("emp-sel-depto").options).some((o) => o.value === d.depto);
        if (optExists) $("emp-sel-depto").value = d.depto;
      }
    } catch (_e) {}
  }

  function clearDraft(confirmFirst = true) {
    const hasItems = Object.keys(st.counts).length > 0;
    if (confirmFirst && hasItems) {
      if (!window.confirm("¿Limpiar tu lista local de conteo en este celular?\n\n(Lo que ya guardaste en la nube seguirá visible para el Administrador hasta que él cierre el conteo).")) {
        return;
      }
    }
    st.counts = {};
    st.deletedCodes = [];
    st.pendingItem = null;
    hidePendingCard();
    if ($("emp-notas")) $("emp-notas").value = "";
    if ($("emp-inp-pasillo")) $("emp-inp-pasillo").value = "";
    localStorage.removeItem(draftStorageKey());
    renderCountUI();
  }

  async function loadBlindCatalog() {
    $("emp-cat-badge").textContent = "Cargando...";
    try {
      const list = await window.sivenClient.fetchBlindCatalogForEmployee();
      st.catalog = Array.isArray(list) ? list : [];
      st.byCode = {};
      const deptos = new Set();

      for (const p of st.catalog) {
        const c1 = String(p.codigo_barras || "").trim().toLowerCase();
        const c2 = String(p.clave_alterna || "").trim().toLowerCase();
        if (c1) st.byCode[c1] = p;
        if (c2 && !st.byCode[c2]) st.byCode[c2] = p;
        const dep = String(p.departamento || "").trim();
        if (dep && dep !== "SIN DEFINIR") deptos.add(dep);
      }

      const sel = $("emp-sel-depto");
      const prevVal = sel.value;
      sel.innerHTML = `<option value="Conteo General">Todo el inventario</option>`;
      Array.from(deptos)
        .sort()
        .forEach((d) => {
          const opt = document.createElement("option");
          opt.value = d;
          opt.textContent = d;
          sel.appendChild(opt);
        });
      if (Array.from(sel.options).some((o) => o.value === prevVal)) sel.value = prevVal;

      $("emp-cat-badge").textContent = `${st.catalog.length} artículos`;
      notify(`📦 Catálogo ciego listo (${st.catalog.length} artículos).`);
    } catch (err) {
      const m = String((err && err.message) || "");
      if (/inv[aá]lid|incorrect|desactivad/i.test(m) && typeof window.sivenForceEmpRelogin === "function") {
        window.sivenForceEmpRelogin("Tus credenciales de empleado fueron modificadas. Actualiza tu usuario y contraseña para continuar.");
        return;
      }
      $("emp-cat-badge").textContent = "Error catálogo";
      notify(`⚠ Error al cargar catálogo: ${m}`);
    }
  }

  function addCountToProduct(prodObj, deltaQty, beep = true) {
    const cod = String(prodObj.codigo_barras || prodObj.codigo || "").trim();
    if (!cod) return;
    const prev = st.counts[cod];
    const nuevaCant = Math.max(0.001, Math.round(((prev ? Number(prev.cantidad) : 0) + Number(deltaQty || 1)) * 1000) / 1000);
    st.deletedCodes = st.deletedCodes.filter((c) => c !== cod);
    const fotoNueva = typeof prodObj.foto_b64 === "string" && prodObj.foto_b64 ? prodObj.foto_b64 : "";
    const fotoFinal = fotoNueva || (prev && prev.foto_b64) || "";

    st.counts[cod] = {
      codigo: cod,
      nombre: prodObj.nombre || (prev && prev.nombre) || cod,
      localizacion: prodObj.localizacion || (prev && prev.localizacion) || "",
      departamento: prodObj.departamento || (prev && prev.departamento) || "",
      es_granel: Boolean(prodObj.es_granel || (prev && prev.es_granel)),
      cantidad: nuevaCant,
      no_en_catalogo: Boolean(prodObj.no_en_catalogo || (prev && prev.no_en_catalogo)),
      tiene_foto: Boolean(fotoFinal || (prev && prev.tiene_foto)),
      foto_b64: fotoFinal,
      synced: Boolean(prev && prev.synced),
      dirty: true,
      actualizado_en: Date.now()
    };
    if (beep) playBeep(true);
    saveDraft();
    renderCountUI();
    scheduleInstantCloudSync();
  }

  function setExactCount(cod, qty, allowZeroDelete = false) {
    const item = st.counts[cod];
    if (!item) return;
    const parsed = Number(String(qty == null ? "" : qty).replace(",", "."));
    if (Number.isNaN(parsed) || parsed < 0) return;
    const n = Math.round(parsed * 1000) / 1000;

    if (n <= 0) {
      if (allowZeroDelete) {
        removeItemFromCount(cod, false);
      } else {
        removeItemFromCount(cod, true);
      }
      renderCountUI();
      return;
    }

    item.cantidad = n;
    item.dirty = true;
    item.actualizado_en = Date.now();
    saveDraft();
    renderCountUI();
    scheduleInstantCloudSync();
  }

  function removeItemFromCount(cod, askConfirm = true) {
    const item = st.counts[cod];
    if (!item) return;
    if (askConfirm && !window.confirm(`¿Quitar "${item.nombre}" de tu lista de conteo?`)) {
      return;
    }
    if (item.synced && !st.deletedCodes.includes(cod)) {
      st.deletedCodes.push(cod);
    }
    delete st.counts[cod];
    saveDraft();
    renderCountUI();
    scheduleInstantCloudSync();
  }

  // ==================== CAPTURA Y COMPRESIÓN ULTRALIGERA DE FOTO (~20-35 KB) ====================
  function compressImageElementToDataUrl(imgSource, srcW, srcH) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const encodeAt = (maxSide, quality) => {
      const scale = Math.min(1, maxSide / Math.max(srcW || 1, srcH || 1));
      const w = Math.max(1, Math.round((srcW || 1) * scale));
      const h = Math.max(1, Math.round((srcH || 1) * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(imgSource, 0, 0, w, h);
      return canvas.toDataURL("image/jpeg", quality);
    };
    let out = encodeAt(480, 0.62);
    if (out.length > 75000) out = encodeAt(380, 0.5);
    if (out.length > 90000) out = encodeAt(320, 0.42);
    return out.length <= 95000 ? out : "";
  }

  function setPendingPhotoPreview(dataUrl) {
    st.pendingPhotoB64 = dataUrl || "";
    const box = $("emp-last-photo-preview-box");
    const img = $("img-last-unreg-preview");
    const meta = $("lbl-last-unreg-photo-meta");
    const btn = $("btn-last-unreg-photo");
    if (!box || !img || !meta) return;
    if (st.pendingPhotoB64) {
      img.src = st.pendingPhotoB64;
      const kb = Math.max(1, Math.round((st.pendingPhotoB64.length * 0.75) / 1024));
      meta.textContent = `Foto comprimida lista (${kb} KB)`;
      box.classList.remove("hidden");
      if (btn) btn.textContent = "🔄 Tomar otra foto";
    } else {
      img.removeAttribute("src");
      box.classList.add("hidden");
      if (btn) btn.textContent = "📷 Tomar Foto (Opcional · ~25 KB)";
    }
  }

  function handleUnregPhotoButtonClick() {
    // Si la cámara del escáner ya está activa en vivo, capturar frame directo sin interrumpir ni reiniciar la cámara
    const vidMain = $("emp-scanner-video");
    const vidIos = $("emp-qr-reader") ? $("emp-qr-reader").querySelector("video") : null;
    const video = (vidMain && !vidMain.classList.contains("hidden") && vidMain.readyState >= 2 && vidMain.videoWidth > 0)
      ? vidMain
      : (vidIos && vidIos.readyState >= 2 && vidIos.videoWidth > 0 ? vidIos : null);
    if (st.camActive && video) {
      try {
        const dataUrl = compressImageElementToDataUrl(video, video.videoWidth, video.videoHeight);
        if (dataUrl) {
          setPendingPhotoPreview(dataUrl);
          playBeep(true);
          notify("📷 Foto capturada y comprimida.");
          ensureVideoPlaying();
          return;
        }
      } catch (_e) {}
    }
    // Respaldo: abrir cámara nativa del teléfono (iOS o si el escáner no estaba abierto)
    const inp = $("inp-last-unreg-photo");
    if (inp) {
      inp.value = "";
      inp.click();
    }
  }

  function handleUnregPhotoFileSelected(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const dataUrl = compressImageElementToDataUrl(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
          if (dataUrl) {
            setPendingPhotoPreview(dataUrl);
            notify("📷 Foto lista y comprimida.");
          } else {
            notify("⚠ No se pudo comprimir la foto.");
          }
        } catch (_e) {
          notify("⚠ Error al procesar la foto.");
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // ==================== RECUADRO INLINE DE CANTIDAD + BOTÓN ACEPTAR ====================
  function showPendingCard(prodObj) {
    st.pendingItem = prodObj;
    const card = $("emp-last-card");
    const cod = String(prodObj.codigo_barras || prodObj.codigo || "").trim();
    const prevEntry = st.counts[cod] || null;
    const prevQty = prevEntry ? Number(prevEntry.cantidad || 0) : 0;
    const esNuevo = Boolean(prodObj.no_en_catalogo);

    card.classList.toggle("is-unregistered", esNuevo);
    const esRes = st.workMode === "RESURTIDO";
    $("emp-last-label").textContent = esNuevo
      ? "⚠ PRODUCTO NO REGISTRADO — DESCRIPCIÓN, CANTIDAD Y ACEPTA"
      : esRes
        ? "🚚 RESURTIDO — INGRESA CANTIDAD NUEVA QUE LLEGÓ Y ACEPTA"
        : "📦 PRODUCTO ESCANEADO — INGRESA CANTIDAD Y ACEPTA";

    const codLow = cod.toLowerCase();
    const cachedOther = st.otherScannedMap[codLow] || null;
    if (cachedOther && cachedOther.usuarios && cachedOther.usuarios.length) {
      showOtherScannedBanner(cachedOther);
      notify(formatOtherScannedWarn(cachedOther));
    } else {
      showOtherScannedBanner(null);
    }
    if (window.sivenClient && typeof window.sivenClient.checkCodeScannedByOther === "function") {
      window.sivenClient.checkCodeScannedByOther(cod, st.workMode).then((chk) => {
        if (!chk || !chk.ya_escaneado) return;
        st.otherScannedMap[codLow] = { usuarios: chk.usuarios, hora: chk.hora };
        const curCod = st.pendingItem ? String(st.pendingItem.codigo_barras || st.pendingItem.codigo || "").trim().toLowerCase() : "";
        if (curCod === codLow) {
          showOtherScannedBanner(chk);
          if (!cachedOther) {
            playBeep(false);
            notify(formatOtherScannedWarn(chk));
          }
        }
      }).catch(() => {});
    }
    $("emp-last-name").textContent = (prevEntry && prevEntry.nombre) || prodObj.nombre || cod;

    const metaParts = [`Código: ${cod}`, `Estante: ${prodObj.localizacion || "—"}`];
    if (prevQty > 0) {
      metaParts.push(`Ya en lista: ${prevQty} (se sumará)`);
    }
    $("emp-last-meta").textContent = metaParts.join(" · ");
    $("inp-last-qty").value = "1";

    const unregWrap = $("emp-last-unreg-wrap");
    const unregInp = $("inp-last-unreg-desc");
    if (unregWrap && unregInp) {
      unregWrap.classList.toggle("hidden", !esNuevo);
      if (esNuevo) {
        const prevNom = prevEntry ? String(prevEntry.nombre || "").trim() : "";
        const tieneDescReal = prevNom && prevNom !== cod && !/^\[sin registrar\]/i.test(prevNom);
        unregInp.value = tieneDescReal ? prevNom : "";
        setPendingPhotoPreview((prevEntry && prevEntry.foto_b64) || "");
      } else {
        unregInp.value = "";
        setPendingPhotoPreview("");
    showOtherScannedBanner(null);
      }
    }

    card.classList.remove("hidden");

    const pill = $("emp-scanner-pill");
    if (pill) {
      pill.textContent = esNuevo
        ? "✏ Escribe descripción breve, cantidad y pulsa ✔ Aceptar"
        : "✏ Ingresa cantidad y pulsa ✔ Aceptar";
    }

    ensureVideoPlaying();
  }

  function hidePendingCard() {
    st.pendingItem = null;
    const card = $("emp-last-card");
    if (card) {
      card.classList.add("hidden");
      card.classList.remove("is-unregistered");
    }
    const unregWrap = $("emp-last-unreg-wrap");
    const unregInp = $("inp-last-unreg-desc");
    if (unregWrap) unregWrap.classList.add("hidden");
    if (unregInp) unregInp.value = "";
    setPendingPhotoPreview("");
    const pill = $("emp-scanner-pill");
    if (pill && st.camActive) {
      pill.textContent = "📷 Cámara activa — apunta al siguiente código";
    }
    ensureVideoPlaying();
  }

  function adjustPendingQty(delta) {
    if (!st.pendingItem) return;
    const inp = $("inp-last-qty");
    const cur = Number(String(inp.value || "0").replace(",", ".")) || 0;
    const next = Math.max(0.001, Math.round((cur + delta) * 1000) / 1000);
    // Si estaba en 1 y pulsan −, mantener mínimo 1 para piezas enteras (o 0.1 si es granel)
    if (delta < 0 && cur <= 1 && !st.pendingItem.es_granel) {
      inp.value = "1";
      return;
    }
    inp.value = String(next);
    ensureVideoPlaying();
  }

  function acceptPendingItem() {
    if (!st.pendingItem) return;
    const rawQty = String($("inp-last-qty").value || "").replace(",", ".").trim();
    const qty = Math.round(Number(rawQty) * 1000) / 1000;
    if (Number.isNaN(qty) || qty <= 0) {
      notify("⚠ Ingresa una cantidad mayor a 0.");
      $("inp-last-qty").focus();
      $("inp-last-qty").select();
      return;
    }

    const item = { ...st.pendingItem };
    const cod = String(item.codigo_barras || item.codigo || "").trim();
    if (item.no_en_catalogo) {
      const descTxt = $("inp-last-unreg-desc") ? $("inp-last-unreg-desc").value.trim() : "";
      const prevNom = st.counts[cod] ? String(st.counts[cod].nombre || "").trim() : "";
      const prevEsReal = prevNom && prevNom !== cod && !/^\[sin registrar\]/i.test(prevNom);
      if (descTxt) {
        item.nombre = descTxt;
      } else if (prevEsReal) {
        item.nombre = prevNom;
      } else {
        item.nombre = `[Sin registrar] ${cod}`;
      }
      if (st.pendingPhotoB64) {
        item.foto_b64 = st.pendingPhotoB64;
        item.tiene_foto = true;
      }
    }
    // Ocultar recuadro antes de re-renderizar y agregar a la lista
    st.pendingItem = null;
    st.lastScannedRaw = cod;
    st.lastScannedAt = Date.now();

    addCountToProduct(item, qty, false);
    playBeep(true);
    hidePendingCard();

    const totalAhora = st.counts[cod] ? st.counts[cod].cantidad : qty;
    notify(`✔ Agregado: +${qty} ${item.nombre.slice(0, 28)} (Total: ${totalAhora})`);
    ensureVideoPlaying();
  }

  function cancelPendingItem() {
    if (!st.pendingItem) return;
    const cod = String(st.pendingItem.codigo_barras || st.pendingItem.codigo || "").trim();
    st.lastScannedRaw = cod;
    st.lastScannedAt = Date.now();
    hidePendingCard();
    notify("Escaneo descartado. Apunta al siguiente producto.");
  }

  function handleScannedCode(rawCode) {
    const clean = String(rawCode || "").trim();
    if (!clean) return;

    const hit = st.byCode[clean.toLowerCase()];
    if (!hit) {
      // Sin window.confirm() para NO congelar nunca la cámara: se muestra directo en el recuadro con Aceptar/Cancelar
      playBeep(false);
      const itemExtra = {
        codigo_barras: clean,
        nombre: `[Sin registrar] ${clean}`,
        localizacion: $("emp-inp-pasillo").value.trim() || "Sin ubicación",
        departamento: $("emp-sel-depto").value || "Conteo General",
        no_en_catalogo: true,
        es_granel: false
      };
      showPendingCard(itemExtra);
      return;
    }

    const otherHit = st.otherScannedMap[String(hit.codigo_barras || clean).trim().toLowerCase()];
    if (st.scanMode === "ask" || hit.es_granel || (otherHit && otherHit.usuarios && otherHit.usuarios.length)) {
      playBeep(!(otherHit && otherHit.usuarios && otherHit.usuarios.length));
      showPendingCard(hit);
    } else {
      addCountToProduct(hit, 1, true);
      const pill = $("emp-scanner-pill");
      if (pill) pill.textContent = `✅ +1 ${hit.nombre.slice(0, 24)} (Total: ${st.counts[hit.codigo_barras].cantidad})`;
      ensureVideoPlaying();
      if (window.sivenClient && typeof window.sivenClient.checkCodeScannedByOther === "function") {
        const cCheck = String(hit.codigo_barras || clean).trim();
        window.sivenClient.checkCodeScannedByOther(cCheck, st.workMode).then((chk) => {
          if (chk && chk.ya_escaneado) {
            st.otherScannedMap[cCheck.toLowerCase()] = { usuarios: chk.usuarios, hora: chk.hora };
            playBeep(false);
            notify(formatOtherScannedWarn(chk));
          }
        }).catch(() => {});
      }
    }
  }

  function countPendingChanges() {
    let dirtyItems = 0;
    for (const it of Object.values(st.counts)) {
      if (it.dirty || !it.synced) dirtyItems++;
    }
    return dirtyItems + st.deletedCodes.length;
  }

  function renderCountUI() {
    const entries = Object.values(st.counts).sort((a, b) => (b.actualizado_en || 0) - (a.actualizado_en || 0));
    const totalSkus = entries.length;
    const totalPiezas = Math.round(entries.reduce((acc, x) => acc + Number(x.cantidad || 0), 0) * 1000) / 1000;
    const pendCount = countPendingChanges();

    $("emp-kpi-skus").textContent = String(totalSkus);
    $("emp-kpi-piezas").textContent = String(totalPiezas);

    const btnSave = $("btn-emp-submit-count");
    const syncStripTxt = $("emp-live-sync-txt");
    const esResMode = st.workMode === "RESURTIDO";
    if (syncStripTxt) {
      if (st.autoSyncInFlight) {
        syncStripTxt.textContent = esResMode
          ? "⏳ Enviando pedido recibido al Administrador en tiempo real..."
          : "⏳ Enviando escaneo al Administrador en tiempo real...";
      } else if (pendCount > 0) {
        syncStripTxt.textContent = `⏳ ${pendCount} cambio(s) en cola para envío automático...`;
      } else if (totalSkus > 0) {
        syncStripTxt.textContent = esResMode
          ? `🟢 ${totalSkus} producto(s) en Recepción ya visibles para el Administrador`
          : `🟢 ${totalSkus} producto(s) ya visibles en vivo en la pantalla del Administrador`;
      } else {
        syncStripTxt.textContent = esResMode
          ? "🟢 Recepción en vivo activa: cada producto recibido aparece al instante al Administrador"
          : "🟢 Envío en vivo activo: cada escaneo aparece al instante al Administrador";
      }
    }
    if (btnSave) {
      if (esResMode) {
        btnSave.textContent = totalSkus > 0
          ? `📦 Finalizar Recepción de Pedido (${totalSkus} producto${totalSkus === 1 ? "" : "s"})`
          : "📦 Finalizar Recepción de Pedido";
      } else {
        btnSave.textContent = totalSkus > 0
          ? `✅ Finalizar Conteo (${totalSkus} producto${totalSkus === 1 ? "" : "s"})`
          : "✅ Finalizar Conteo";
      }
      btnSave.className = "btn btn-accent btn-block";
    }

    // Mantener oculto el recuadro si NO hay un producto escaneado pendiente de aceptar
    if (!st.pendingItem) {
      const lastCard = $("emp-last-card");
      if (lastCard) lastCard.classList.add("hidden");
    }

    const tbody = $("tbody-emp-conteo");
    const emptyBox = $("emp-empty-table");
    const tableWrap = $("emp-table-wrap");

    if (!entries.length) {
      if (emptyBox) emptyBox.classList.remove("hidden");
      if (tableWrap) tableWrap.classList.add("hidden");
      if (tbody) tbody.innerHTML = "";
      return;
    }

    if (emptyBox) emptyBox.classList.add("hidden");
    if (tableWrap) tableWrap.classList.remove("hidden");

    tbody.innerHTML = entries
      .map((it) => {
        const badgeEstado = (it.dirty || !it.synced)
          ? `<span class="sync-pill-pending">Pendiente</span>`
          : `<span class="sync-pill-saved">Guardado</span>`;
        return `<tr>
          <td>
            <div style="font-weight:800;font-size:12.5px;color:#071525;">${esc(it.nombre)}</div>
            <div style="font-size:11px;color:#64748b;">
              <code>${esc(it.codigo)}</code>${it.localizacion ? ` · 📍 ${esc(it.localizacion)}` : ""}
              ${it.no_en_catalogo ? ` · <span class="badge badge-warn">Nuevo</span>` : ""}${it.tiene_foto ? ` · <span class="badge badge-navy">📷 Foto</span>` : ""}
            </div>
          </td>
          <td style="white-space:nowrap;">
            <div class="count-item-controls">
              <button type="button" class="mini-step-btn" style="background:#fee2e2;color:#991b1b;" data-c-minus="${esc(it.codigo)}">−</button>
              <input type="number" step="0.001" min="0.001" class="emp-qty-edit" data-c-input="${esc(it.codigo)}" value="${it.cantidad}" aria-label="Cantidad contada" />
              <button type="button" class="mini-step-btn" style="background:#dcfce7;color:#166534;" data-c-plus="${esc(it.codigo)}">+</button>
            </div>
          </td>
          <td>${badgeEstado}</td>
          <td style="text-align:center;">
            <button type="button" class="mini-step-btn" style="background:#f1f5f9;color:#dc2626;" title="Quitar renglón" data-c-del="${esc(it.codigo)}">🗑</button>
          </td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("button[data-c-minus]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cMinus;
        if (st.counts[c]) {
          const curQ = Number(st.counts[c].cantidad || 0);
          if (curQ <= 1) {
            removeItemFromCount(c, true);
          } else {
            setExactCount(c, Math.max(1, curQ - 1), false);
          }
        }
      });
    });

    tbody.querySelectorAll("button[data-c-plus]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cPlus;
        if (st.counts[c]) {
          setExactCount(c, Number(st.counts[c].cantidad) + 1, false);
          playBeep(true);
        }
      });
    });

    tbody.querySelectorAll("input[data-c-input]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const c = inp.dataset.cInput;
        setExactCount(c, inp.value, false);
        notify("✏ Cantidad actualizada en vivo.");
      });
    });

    tbody.querySelectorAll("button[data-c-del]").forEach((b) => {
      b.addEventListener("click", () => removeItemFromCount(b.dataset.cDel, true));
    });
  }

  function renderManualSearchResults(query) {
    const box = $("emp-search-results");
    const q = String(query || "").trim().toLowerCase();
    if (q.length < 2) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const hits = st.catalog
      .filter((p) => {
        const hay = `${p.codigo_barras || ""} ${p.clave_alterna || ""} ${p.nombre || ""} ${p.localizacion || ""}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 12);

    if (!hits.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    box.innerHTML = hits
      .map(
        (p) => `<div class="search-result-item" data-pick-cod="${esc(p.codigo_barras)}">
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:13px;color:#071525;">${esc(p.nombre)}</div>
            <div style="font-size:11px;color:#64748b;">${esc(p.codigo_barras)}${p.localizacion ? ` · 📍 ${esc(p.localizacion)}` : ""}</div>
          </div>
          <span class="badge badge-ok">+ Contar</span>
        </div>`
      )
      .join("");
    box.classList.remove("hidden");

    box.querySelectorAll(".search-result-item").forEach((el) => {
      el.addEventListener("click", () => {
        const cod = el.dataset.pickCod;
        $("emp-inp-scan").value = "";
        box.classList.add("hidden");
        handleScannedCode(cod);
      });
    });
  }

  // ==================== ESCÁNER CONTINUO DE CÁMARA (SIEMPRE FLUIDO, SIN CONGELARSE) ====================
  function onCameraCodeDetected(rawValue, formatName = "") {
    const clean = String(rawValue || "").trim();
    if (!clean) return;
    // Si hay un producto esperando que el empleado ingrese cantidad y pulse ✔ Aceptar,
    // la cámara sigue en vivo sin congelarse pero no sobreescribe el producto pendiente.
    if (st.pendingItem) return;

    const now = Date.now();
    // Evitar lectura repetida del MISMO código durante 1.1s (cualquier código diferente entra al instante)
    if (clean === st.lastScannedRaw && now - st.lastScannedAt < 1100) return;

    // Los códigos retail con dígito verificador (EAN-13, EAN-8, UPC-A/E, Code-128, QR) entran al 1er acierto;
    // solo formatos sin checksum estricto (ITF / Code-39) requieren consenso de 2 fotogramas.
    const helper = window.SivenBarcodeHelper;
    const isChecksummed = helper ? helper.isSelfChecksummedFormat(formatName, clean) : false;
    const requiredHits = isChecksummed ? 1 : 2;
    if (clean === st.camCandidateCode && now - st.camCandidateAt < 1300) {
      st.camCandidateHits += 1;
    } else {
      st.camCandidateCode = clean;
      st.camCandidateHits = 1;
    }
    st.camCandidateAt = now;

    if (st.camCandidateHits < requiredHits) {
      const pill = $("emp-scanner-pill");
      if (pill) pill.textContent = `🔍 Confirmando código (${st.camCandidateHits}/${requiredHits})...`;
      return;
    }

    st.camCandidateCode = "";
    st.camCandidateHits = 0;
    st.lastScannedRaw = clean;
    st.lastScannedAt = now;
    handleScannedCode(clean);
  }

  async function startCameraScanner() {
    if (st.camActive) return;
    $("emp-scanner-wrap").classList.remove("hidden");
    const pill = $("emp-scanner-pill");
    pill.textContent = "⏳ Activando cámara trasera...";

    const helper = window.SivenBarcodeHelper;
    if ("BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        });
        st.camStream = stream;
        st.camActive = true;
        st.camDetectBusy = false;
        const video = $("emp-scanner-video");
        video.classList.remove("hidden");
        $("emp-qr-reader").classList.add("hidden");
        $("emp-laser-line").classList.remove("hidden");
        video.srcObject = stream;
        await video.play();
        if (helper) {
          helper.enhanceTrackControls(stream, $("btn-emp-zoom"), $("btn-emp-torch"), $("emp-cam-controls"));
        }

        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code"]
        });
        pill.textContent = "📷 Cámara activa — apunta al código de barras";
        $("btn-emp-toggle-cam").textContent = "⏹ Detener Escáner";
        $("btn-emp-toggle-cam").className = "btn btn-danger";

        const tick = async () => {
          if (!st.camActive) return;
          ensureVideoPlaying();
          if (!st.camDetectBusy && !st.pendingItem && video.readyState >= 2) {
            st.camDetectBusy = true;
            try {
              const codes = await detector.detect(video);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                onCameraCodeDetected(codes[0].rawValue, codes[0].format || "");
              }
            } catch (_e) {}
            st.camDetectBusy = false;
          }
          if (st.camActive) {
            st.camTimerId = setTimeout(tick, 160);
          }
        };
        st.camTimerId = setTimeout(tick, 160);
        return;
      } catch (err) {
        pill.textContent = `⚠ Error cámara: ${err.message}`;
        stopCameraScanner();
        return;
      }
    }

    // Motor Full-Frame HD + Acelerador 1D (EAN-13 / UPC-A / EAN-8) para iPhone / iPad Safari (sin rectángulo restrictivo)
    if (window.Html5Qrcode) {
      try {
        $("emp-scanner-video").classList.add("hidden");
        $("emp-qr-reader").classList.remove("hidden");
        $("emp-laser-line").classList.remove("hidden");
        const onDec = (decodedText, decodedResult) => onCameraCodeDetected(
          decodedText,
          (decodedResult && decodedResult.result && decodedResult.result.format && decodedResult.result.format.formatName) || ""
        );
        st.html5Qr = helper
          ? await helper.startHtml5FullFrame("emp-qr-reader", onDec)
          : await (async () => {
              const h = new window.Html5Qrcode("emp-qr-reader");
              await h.start({ facingMode: "environment" }, { fps: 14, disableFlip: false }, onDec, () => {});
              return h;
            })();
        st.camActive = true;
        pill.textContent = "📷 Cámara HD activa — apunta al código (~20 cm)";
        $("btn-emp-toggle-cam").textContent = "⏹ Detener Escáner";
        $("btn-emp-toggle-cam").className = "btn btn-danger";

        const innerVid = $("emp-qr-reader") ? $("emp-qr-reader").querySelector("video") : null;
        if (helper && innerVid) {
          helper.enhanceTrackControls(innerVid, $("btn-emp-zoom"), $("btn-emp-torch"), $("emp-cam-controls"));
          const fastDetect = helper.createFast1DDetector();
          const boostTick = () => {
            if (!st.camActive) return;
            try {
              const vNow = $("emp-qr-reader") ? $("emp-qr-reader").querySelector("video") : null;
              if (!st.pendingItem && vNow && vNow.readyState >= 2) {
                const hit = fastDetect(vNow);
                if (hit && hit.rawValue) {
                  onCameraCodeDetected(hit.rawValue, hit.format || "ean_13");
                }
              }
            } catch (_e) {}
            if (st.camActive) {
              st.camBoostTimerId = setTimeout(boostTick, 140);
            }
          };
          st.camBoostTimerId = setTimeout(boostTick, 220);
        }
        return;
      } catch (err) {
        pill.textContent = `⚠ No se pudo abrir cámara: ${err.message || err}`;
        stopCameraScanner();
        return;
      }
    }

    pill.textContent = "⚠ Usa HTTPS en Chrome/Safari o escribe el código manualmente.";
  }

  async function stopCameraScanner() {
    st.camActive = false;
    st.camDetectBusy = false;
    if (st.camTimerId) {
      clearTimeout(st.camTimerId);
      st.camTimerId = null;
    }
    if (st.camBoostTimerId) {
      clearTimeout(st.camBoostTimerId);
      st.camBoostTimerId = null;
    }
    if ($("emp-cam-controls")) $("emp-cam-controls").classList.add("hidden");
    if (st.camStream) {
      st.camStream.getTracks().forEach((t) => t.stop());
      st.camStream = null;
    }
    if (st.html5Qr) {
      try {
        await st.html5Qr.stop();
        st.html5Qr.clear();
      } catch (_e) {}
      st.html5Qr = null;
    }
    $("emp-scanner-wrap").classList.add("hidden");
    $("btn-emp-toggle-cam").textContent = "📷 Iniciar Escáner de Cámara";
    $("btn-emp-toggle-cam").className = "btn btn-primary";
  }

  // ==================== ENVÍO INSTANTÁNEO POR ESCANEO + FINALIZAR CONTEO ====================
  function getCurrentZoneAndNotes(extraTag = "") {
    const depto = $("emp-sel-depto") ? ($("emp-sel-depto").value || "Conteo General") : "Conteo General";
    const pasillo = $("emp-inp-pasillo") ? $("emp-inp-pasillo").value.trim() : "";
    const zona = pasillo ? `${depto} · ${pasillo}` : depto;
    const baseNotas = $("emp-notas") ? $("emp-notas").value.trim() : "";
    const notas = extraTag ? (baseNotas ? `${baseNotas} ${extraTag}` : extraTag) : baseNotas;
    return { zona, notas };
  }

  function scheduleInstantCloudSync(delayMs = 180) {
    clearTimeout(st.autoSyncTimer);
    st.autoSyncTimer = setTimeout(() => {
      flushDeltaToCloudSilent();
    }, delayMs);
  }

  async function flushDeltaToCloudSilent(modeOverride = null) {
    if (st.autoSyncInFlight) {
      st.autoSyncQueued = true;
      return st.autoSyncPromise;
    }
    const syncMode = String(modeOverride || st.workMode || "CONTEO").toUpperCase() === "RESURTIDO" ? "RESURTIDO" : "CONTEO";
    const syncDraftKey = draftStorageKey(syncMode);
    const entries = Object.values(st.counts);
    const itemsDelta = entries.filter((x) => x.dirty || !x.synced).map((x) => ({ ...x }));
    const deletedCodes = st.deletedCodes.slice();
    if (!itemsDelta.length && !deletedCodes.length) {
      return;
    }

    st.autoSyncInFlight = true;
    st.autoSyncQueued = false;
    renderCountUI();

    const { zona, notas } = getCurrentZoneAndNotes();
    const sentQtyMap = {};
    for (const it of itemsDelta) {
      sentQtyMap[it.codigo] = Number(it.cantidad || 0);
    }

    const p = (async () => {
      try {
        await window.sivenClient.saveActiveCountIncremental(zona, notas, itemsDelta, deletedCodes, syncMode);
        if (st.workMode === syncMode) {
          for (const it of itemsDelta) {
            const cur = st.counts[it.codigo];
            if (cur) {
              if (it.foto_b64) {
                cur.tiene_foto = true;
                cur.foto_b64 = "";
              }
              if (Number(cur.cantidad || 0) === sentQtyMap[it.codigo]) {
                cur.synced = true;
                cur.dirty = false;
              }
            }
          }
          st.deletedCodes = st.deletedCodes.filter((c) => !deletedCodes.includes(c));
          saveDraft(syncMode);
        } else {
          // El empleado cambió de modo mientras subía: actualizar su borrador guardado sin tocar el modo actual
          try {
            const raw = localStorage.getItem(syncDraftKey);
            if (raw) {
              const d = JSON.parse(raw);
              if (d && d.counts) {
                for (const it of itemsDelta) {
                  const cur = d.counts[it.codigo];
                  if (cur && Number(cur.cantidad || 0) === sentQtyMap[it.codigo]) {
                    cur.synced = true;
                    cur.dirty = false;
                    if (it.foto_b64) cur.tiene_foto = true;
                  }
                }
              }
              if (d && Array.isArray(d.deletedCodes)) {
                d.deletedCodes = d.deletedCodes.filter((c) => !deletedCodes.includes(c));
              }
              localStorage.setItem(syncDraftKey, JSON.stringify(d));
            }
          } catch (_eDraft) {}
        }
      } catch (err) {
        const m = String((err && err.message) || "");
        if (/inv[aá]lid|incorrect|desactivad/i.test(m) && typeof window.sivenForceEmpRelogin === "function") {
          window.sivenForceEmpRelogin("Tu usuario o contraseña cambiaron en SIVEN. Tu conteo local sigue guardado: inicia sesión de nuevo para continuar.");
        } else {
          const strip = $("emp-live-sync-txt");
          if (strip) strip.textContent = "⚠ Sin señal: los cambios quedan en cola y se enviarán al reconectar";
        }
      } finally {
        st.autoSyncInFlight = false;
        st.autoSyncPromise = null;
        renderCountUI();
        if (st.autoSyncQueued) {
          st.autoSyncQueued = false;
          scheduleInstantCloudSync(250);
        }
      }
    })();

    st.autoSyncPromise = p;
    return p;
  }

  async function saveCountToBranchTable() {
    if (st.pendingItem) {
      notify("⚠ Tienes un producto escaneado pendiente. Pulsa '✔ Aceptar y Agregar' o '✕ Cancelar' primero.");
      return;
    }
    const entries = Object.values(st.counts);
    if (!entries.length && !st.deletedCodes.length) {
      notify("⚠ Escanea al menos un producto antes de finalizar el conteo.");
      return;
    }

    const esRes = st.workMode === "RESURTIDO";
    const okFin = window.confirm(
      esRes
        ? `¿Finalizar esta RECEPCIÓN DE PEDIDO (Resurtido)?\n\n` +
          `• Productos recibidos: ${entries.length}\n` +
          `• Todos tus escaneos ya fueron enviados al Administrador para SUMARLOS al inventario.\n\n` +
          `Al confirmar, tu lista local quedará limpia para el siguiente pedido.`
        : `¿Finalizar este conteo de mercancía?\n\n` +
          `• Productos contados: ${entries.length}\n` +
          `• Todos tus escaneos ya fueron enviados a la tabla del Administrador.\n\n` +
          `Al confirmar, se enviará el cierre con tus observaciones y tu lista local quedará limpia para iniciar un conteo nuevo.`
    );
    if (!okFin) return;

    const btn = $("btn-emp-submit-count");
    btn.disabled = true;
    btn.textContent = "⏳ Finalizando conteo...";

    try {
      clearTimeout(st.autoSyncTimer);
      // Asegurar que cualquier cambio pendiente + nota de [FINALIZADO] queden guardados en Supabase
      const { zona, notas } = getCurrentZoneAndNotes("[FINALIZADO]");
      const itemsToSend = entries.filter((x) => x.dirty || !x.synced);
      const deletedCodes = st.deletedCodes.slice();
      // Enviar cambios pendientes + marca segura [FINALIZADO] (si ya todo estaba sincronizado, manda lista vacía para sellar [FINALIZADO] sin reactivar filas ya aprobadas/sumadas)
      await window.sivenClient.saveActiveCountIncremental(zona, notas, itemsToSend, deletedCodes, st.workMode);

      await stopCameraScanner();
      clearDraft(false);
      notify(esRes ? "✅ Recepción de pedido enviada. El Administrador ya puede sumarla al inventario." : "✅ Conteo finalizado. El Administrador ya tiene tu lista completa para revisión.");
    } catch (err) {
      const m = String((err && err.message) || "");
      if (/inv[aá]lid|incorrect|desactivad/i.test(m) && typeof window.sivenForceEmpRelogin === "function") {
        window.sivenForceEmpRelogin("Tu usuario o contraseña cambiaron en SIVEN. Tu conteo local sigue guardado: inicia sesión de nuevo para finalizarlo.");
        return;
      }
      notify(`⚠ Error al finalizar conteo: ${m}`);
    } finally {
      btn.disabled = false;
      renderCountUI();
    }
  }

  function bindOnce() {
    if (st.initialized) return;
    st.initialized = true;

    $("btn-emp-work-conteo").addEventListener("click", () => setWorkMode("CONTEO"));
    $("btn-emp-work-resurtido").addEventListener("click", () => setWorkMode("RESURTIDO"));

    $("btn-scan-mode-ask").addEventListener("click", () => {
      st.scanMode = "ask";
      $("btn-scan-mode-ask").classList.add("active");
      $("btn-scan-mode-rapid").classList.remove("active");
      notify("🔢 Modo Cantidad + Aceptar: confirma cada producto antes de agregarlo.");
    });

    $("btn-scan-mode-rapid").addEventListener("click", () => {
      st.scanMode = "rapid";
      $("btn-scan-mode-rapid").classList.add("active");
      $("btn-scan-mode-ask").classList.remove("active");
      hidePendingCard();
      notify("⚡ Modo +1 Directo: cada escaneo suma 1 pieza al instante.");
    });

    $("btn-emp-toggle-cam").addEventListener("click", () => {
      if (st.camActive) stopCameraScanner();
      else startCameraScanner();
    });

    $("btn-emp-manual-code").addEventListener("click", () => {
      if (typeof window.sivenOpenManualCodeModal === "function") {
        window.sivenOpenManualCodeModal("emp", (codigo) => {
          handleScannedCode(codigo);
        }, st.workMode);
      }
    });

    $("btn-emp-beep-toggle").addEventListener("click", () => {
      st.soundOn = !st.soundOn;
      $("btn-emp-beep-toggle").textContent = st.soundOn ? "🔊" : "🔇";
      notify(st.soundOn ? "🔊 Sonido de escáner activado." : "🔇 Sonido silenciado.");
    });

    $("emp-inp-scan").addEventListener("input", (e) => renderManualSearchResults(e.target.value));
    $("emp-inp-scan").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const val = $("emp-inp-scan").value.trim();
        if (!val) return;
        $("emp-search-results").classList.add("hidden");
        $("emp-inp-scan").value = "";
        handleScannedCode(val);
      }
    });

    $("btn-emp-add-manual").addEventListener("click", () => {
      const val = $("emp-inp-scan").value.trim();
      if (!val) {
        $("emp-inp-scan").focus();
        return;
      }
      $("emp-search-results").classList.add("hidden");
      $("emp-inp-scan").value = "";
      handleScannedCode(val);
    });

    // Controles del recuadro inline de confirmación (sin agregar a lista hasta pulsar ✔ Aceptar)
    $("btn-last-minus").addEventListener("click", () => adjustPendingQty(-1));
    $("btn-last-plus").addEventListener("click", () => {
      adjustPendingQty(1);
      playBeep(true);
    });
    $("btn-last-plus5").addEventListener("click", () => {
      adjustPendingQty(5);
      playBeep(true);
    });
    $("inp-last-qty").addEventListener("focus", (e) => {
      try { e.target.select(); } catch (_e) {}
      ensureVideoPlaying();
    });
    $("inp-last-qty").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        acceptPendingItem();
      }
    });
    $("btn-last-unreg-photo").addEventListener("click", handleUnregPhotoButtonClick);
    $("inp-last-unreg-photo").addEventListener("change", (e) => {
      const f = e.target && e.target.files && e.target.files[0];
      if (f) handleUnregPhotoFileSelected(f);
    });
    $("btn-last-unreg-photo-clear").addEventListener("click", () => setPendingPhotoPreview(""));
    $("inp-last-unreg-desc").addEventListener("focus", () => ensureVideoPlaying());
    $("inp-last-unreg-desc").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        acceptPendingItem();
      }
    });
    $("btn-last-accept").addEventListener("click", acceptPendingItem);
    $("btn-last-cancel").addEventListener("click", cancelPendingItem);

    $("emp-sel-depto").addEventListener("change", saveDraft);
    $("emp-inp-pasillo").addEventListener("input", saveDraft);
    $("emp-notas").addEventListener("input", saveDraft);
    $("btn-emp-clear-draft").addEventListener("click", () => clearDraft(true));
    $("btn-emp-reload-cat").addEventListener("click", loadBlindCatalog);
    $("btn-emp-submit-count").addEventListener("click", saveCountToBranchTable);
  }

  async function open() {
    bindOnce();
    const emp = window.sivenClient.empSession;
    $("emp-hdr-sub").textContent = `${emp.sucursal_nombre} · ${emp.nombre_completo || emp.usuario}`;
    applyWorkModeVisuals();
    hidePendingCard();
    await loadBlindCatalog();
    loadDraft();
    renderCountUI();
    await refreshOtherScannedMap();
    clearInterval(st.otherPollTimer);
    st.otherPollTimer = setInterval(refreshOtherScannedMap, 20000);
  }

  function close() {
    clearInterval(st.otherPollTimer);
    st.otherPollTimer = null;
    hidePendingCard();
    stopCameraScanner();
  }

  return { open, close };
})();
