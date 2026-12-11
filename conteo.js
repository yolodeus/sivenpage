/**
 * conteo.js — Terminal Portátil de Conteo Ciego de Mercancía (estilo handheld OXXO).
 *
 * Características:
 * - Solo disponible para la sesión de Empleado (sin acceso a ventas, dinero ni panel admin).
 * - Conteo 100% ciego: nunca muestra existencias teóricas ni precios.
 * - Escáner continuo con cámara trasera:
 *     * Usa BarcodeDetector nativo (ultrarrápido en Android Chrome).
 *     * Respaldo automático con Html5Qrcode para iPhone Safari.
 * - También compatible con escáner Bluetooth/USB o búsqueda manual por nombre/código.
 * - Pitido (Beep) estilo caja/OXXO vía Web Audio API + vibración táctil en Android.
 * - Dos modos: "Escaneo +1 (Rápido)" y "Preguntar Cantidad" (ideal para cajas/paquetes).
 * - Autoguardado local en el celular para no perder el conteo si se apaga la pantalla.
 */

window.SivenConteoMovil = (function () {
  const DRAFT_KEY_PREFIX = "siven_conteo_draft_v1_";

  const st = {
    catalog: [],       // [{ codigo_barras, clave_alterna, nombre, departamento, categoria, localizacion, unidad_venta, es_granel }]
    byCode: {},        // mapa normalizado codigo -> item
    counts: {},        // { codigo: { codigo, nombre, localizacion, departamento, cantidad, actualizado_en, no_en_catalogo } }
    lastCode: "",
    scanMode: "rapid", // "rapid" (+1) | "ask" (preguntar cantidad)
    soundOn: true,
    camActive: false,
    camStream: null,
    camLoopId: null,
    html5Qr: null,
    lastScannedRaw: "",
    lastScannedAt: 0,
    pendingAskItem: null,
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
        osc.frequency.setValueAtTime(320, st.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.16, st.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, st.audioCtx.currentTime + 0.22);
        osc.start();
        osc.stop(st.audioCtx.currentTime + 0.24);
      }
    } catch (_e) {}

    try {
      if (navigator.vibrate) navigator.vibrate(ok ? 55 : [80, 50, 80]);
    } catch (_e) {}
  }

  function draftStorageKey() {
    const emp = window.sivenClient.empSession;
    if (!emp) return DRAFT_KEY_PREFIX + "tmp";
    return `${DRAFT_KEY_PREFIX}${emp.sucursal_id}_${String(emp.usuario || "").toLowerCase()}`;
  }

  function saveDraft() {
    try {
      localStorage.setItem(
        draftStorageKey(),
        JSON.stringify({
          counts: st.counts,
          lastCode: st.lastCode,
          depto: $("emp-sel-depto") ? $("emp-sel-depto").value : "Conteo General",
          pasillo: $("emp-inp-pasillo") ? $("emp-inp-pasillo").value : "",
          notas: $("emp-notas") ? $("emp-notas").value : ""
        })
      );
    } catch (_e) {}
  }

  function loadDraft() {
    st.counts = {};
    st.lastCode = "";
    try {
      const raw = localStorage.getItem(draftStorageKey());
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && typeof d.counts === "object") st.counts = d.counts || {};
      if (d && d.lastCode) st.lastCode = d.lastCode;
      if (d && d.pasillo && $("emp-inp-pasillo")) $("emp-inp-pasillo").value = d.pasillo;
      if (d && d.notas && $("emp-notas")) $("emp-notas").value = d.notas;
      if (d && d.depto && $("emp-sel-depto")) {
        const optExists = Array.from($("emp-sel-depto").options).some((o) => o.value === d.depto);
        if (optExists) $("emp-sel-depto").value = d.depto;
      }
    } catch (_e) {}
  }

  function clearDraft(confirmFirst = true) {
    if (confirmFirst && Object.keys(st.counts).length > 0) {
      if (!window.confirm("¿Seguro que deseas borrar todo el conteo actual sin enviarlo?")) return;
    }
    st.counts = {};
    st.lastCode = "";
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
      notify(`📦 Catálogo listo (${st.catalog.length} artículos).`);
    } catch (err) {
      $("emp-cat-badge").textContent = "Error catálogo";
      notify(`⚠ Error al cargar catálogo: ${err.message}`);
    }
  }

  function addCountToProduct(prodObj, deltaQty) {
    const cod = String(prodObj.codigo_barras || prodObj.codigo || "").trim();
    if (!cod) return;
    const prev = st.counts[cod];
    const nuevaCant = Math.max(0, Math.round(((prev ? Number(prev.cantidad) : 0) + Number(deltaQty || 1)) * 1000) / 1000);
    st.counts[cod] = {
      codigo: cod,
      nombre: prodObj.nombre || cod,
      localizacion: prodObj.localizacion || "",
      departamento: prodObj.departamento || "",
      cantidad: nuevaCant,
      no_en_catalogo: Boolean(prodObj.no_en_catalogo),
      actualizado_en: Date.now()
    };
    st.lastCode = cod;
    playBeep(true);
    saveDraft();
    renderCountUI();
  }

  function setExactCount(cod, qty) {
    if (!st.counts[cod]) return;
    const n = Math.max(0, Math.round(Number(qty || 0) * 1000) / 1000);
    if (n <= 0) {
      delete st.counts[cod];
      if (st.lastCode === cod) st.lastCode = Object.keys(st.counts)[0] || "";
    } else {
      st.counts[cod].cantidad = n;
      st.counts[cod].actualizado_en = Date.now();
    }
    saveDraft();
    renderCountUI();
  }

  function handleScannedCode(rawCode) {
    const clean = String(rawCode || "").trim();
    if (!clean) return;

    const hit = st.byCode[clean.toLowerCase()];
    if (!hit) {
      playBeep(false);
      const registrar = window.confirm(
        `El código "${clean}" no apareció en el catálogo de esta sucursal.\n\n¿Deseas contarlo de todas formas para reportarlo al Administrador?`
      );
      if (!registrar) return;
      const itemExtra = {
        codigo_barras: clean,
        nombre: `[Sin registrar] ${clean}`,
        localizacion: $("emp-inp-pasillo").value.trim() || "Sin ubicación",
        departamento: $("emp-sel-depto").value || "Conteo General",
        no_en_catalogo: true
      };
      if (st.scanMode === "ask") {
        openAskQtyModal(itemExtra);
      } else {
        addCountToProduct(itemExtra, 1);
      }
      return;
    }

    if (st.scanMode === "ask" || hit.es_granel) {
      playBeep(true);
      openAskQtyModal(hit);
    } else {
      addCountToProduct(hit, 1);
      const pill = $("emp-scanner-pill");
      if (pill) pill.textContent = `✅ +1 ${hit.nombre.slice(0, 26)} (Total: ${st.counts[hit.codigo_barras].cantidad})`;
    }
  }

  function openAskQtyModal(prodObj) {
    st.pendingAskItem = prodObj;
    $("eq-prod-name").textContent = prodObj.nombre || prodObj.codigo_barras;
    const prevQty = st.counts[prodObj.codigo_barras] ? st.counts[prodObj.codigo_barras].cantidad : 0;
    $("eq-prod-code").textContent = `Código: ${prodObj.codigo_barras} · Ya contadas: ${prevQty}`;
    $("eq-inp-qty").value = "1";
    $("modal-emp-qty").classList.remove("hidden");
    setTimeout(() => {
      $("eq-inp-qty").focus();
      $("eq-inp-qty").select();
    }, 60);
  }

  function renderCountUI() {
    const entries = Object.values(st.counts).sort((a, b) => (b.actualizado_en || 0) - (a.actualizado_en || 0));
    const totalSkus = entries.length;
    const totalPiezas = Math.round(entries.reduce((acc, x) => acc + Number(x.cantidad || 0), 0) * 1000) / 1000;

    $("emp-kpi-skus").textContent = String(totalSkus);
    $("emp-kpi-piezas").textContent = String(totalPiezas);

    // Tarjeta del último artículo escaneado
    const lastCard = $("emp-last-card");
    const lastItem = st.lastCode ? st.counts[st.lastCode] : entries[0];
    if (lastItem) {
      st.lastCode = lastItem.codigo;
      lastCard.classList.remove("hidden");
      $("emp-last-name").textContent = lastItem.nombre;
      $("emp-last-meta").textContent = `Código: ${lastItem.codigo} · Estante: ${lastItem.localizacion || "—"}`;
      $("inp-last-qty").value = String(lastItem.cantidad);
    } else {
      lastCard.classList.add("hidden");
    }

    // Lista de artículos contados
    const listEl = $("emp-count-list");
    if (!entries.length) {
      listEl.innerHTML = `<div class="empty-state">Todavía no has escaneado ningún artículo. Presiona <b>Iniciar Escáner</b> o escribe un código arriba.</div>`;
      return;
    }

    listEl.innerHTML = entries
      .map(
        (it) => `<div class="count-item-row">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:800;font-size:13px;color:#071525;">${esc(it.nombre)}</div>
            <div style="font-size:11px;color:#64748b;">
              <code>${esc(it.codigo)}</code>${it.localizacion ? ` · 📍 ${esc(it.localizacion)}` : ""}
              ${it.no_en_catalogo ? ` · <span class="badge badge-warn">Nuevo</span>` : ""}
            </div>
          </div>
          <div class="count-item-controls">
            <button type="button" class="mini-step-btn" style="background:#fee2e2;color:#991b1b;" data-c-minus="${esc(it.codigo)}">−</button>
            <span style="min-width:36px;text-align:center;font-weight:800;font-size:15px;color:#071525;">${it.cantidad}</span>
            <button type="button" class="mini-step-btn" style="background:#dcfce7;color:#166534;" data-c-plus="${esc(it.codigo)}">+</button>
          </div>
        </div>`
      )
      .join("");

    listEl.querySelectorAll("button[data-c-minus]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cMinus;
        if (st.counts[c]) setExactCount(c, Number(st.counts[c].cantidad) - 1);
      });
    });
    listEl.querySelectorAll("button[data-c-plus]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cPlus;
        if (st.counts[c]) {
          st.lastCode = c;
          setExactCount(c, Number(st.counts[c].cantidad) + 1);
          playBeep(true);
        }
      });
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

  // ==================== ESCÁNER CONTINUO DE CÁMARA (ANDROID + IPHONE) ====================
  function onCameraCodeDetected(rawValue) {
    const now = Date.now();
    // Pausa de seguridad de 1.3s para no contar el mismo código 10 veces por segundo
    if (rawValue === st.lastScannedRaw && now - st.lastScannedAt < 1300) return;
    // No escanear mientras esté abierto el modal de captura de cantidad
    if (!$("modal-emp-qty").classList.contains("hidden")) return;

    st.lastScannedRaw = rawValue;
    st.lastScannedAt = now;
    handleScannedCode(rawValue);
  }

  async function startCameraScanner() {
    if (st.camActive) return;
    $("emp-scanner-wrap").classList.remove("hidden");
    const pill = $("emp-scanner-pill");
    pill.textContent = "⏳ Activando cámara trasera...";

    // 1. Motor preferido: BarcodeDetector nativo (Android Chrome — rapidísimo y liviano)
    if ("BarcodeDetector" in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        st.camStream = stream;
        st.camActive = true;
        $("emp-scanner-video").classList.remove("hidden");
        $("emp-qr-reader").classList.add("hidden");
        $("emp-laser-line").classList.remove("hidden");
        $("emp-scanner-video").srcObject = stream;
        await $("emp-scanner-video").play();

        const detector = new window.BarcodeDetector({
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code"]
        });
        pill.textContent = "📷 Listo — pasa el código de barras";
        $("btn-emp-toggle-cam").textContent = "⏹ Detener Escáner";
        $("btn-emp-toggle-cam").className = "btn btn-danger";

        const loop = async () => {
          if (!st.camActive) return;
          try {
            const codes = await detector.detect($("emp-scanner-video"));
            if (codes && codes.length > 0 && codes[0].rawValue) {
              onCameraCodeDetected(codes[0].rawValue);
            }
          } catch (_e) {}
          st.camLoopId = requestAnimationFrame(loop);
        };
        loop();
        return;
      } catch (err) {
        pill.textContent = `⚠ Error cámara: ${err.message}`;
        stopCameraScanner();
        return;
      }
    }

    // 2. Respaldo para iPhone Safari / Firefox: Html5Qrcode
    if (window.Html5Qrcode) {
      try {
        $("emp-scanner-video").classList.add("hidden");
        $("emp-laser-line").classList.add("hidden");
        $("emp-qr-reader").classList.remove("hidden");
        st.html5Qr = new window.Html5Qrcode("emp-qr-reader");
        await st.html5Qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 130 } },
          (decodedText) => onCameraCodeDetected(decodedText),
          () => {}
        );
        st.camActive = true;
        pill.textContent = "📷 Listo (iOS) — pasa el código";
        $("btn-emp-toggle-cam").textContent = "⏹ Detener Escáner";
        $("btn-emp-toggle-cam").className = "btn btn-danger";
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
    if (st.camLoopId) {
      cancelAnimationFrame(st.camLoopId);
      st.camLoopId = null;
    }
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

  // ==================== ENVÍO FINAL AL ADMINISTRADOR ====================
  async function submitCountToAdmin() {
    const entries = Object.values(st.counts);
    if (!entries.length) {
      notify("⚠ Escanea al menos un producto antes de enviar el conteo.");
      return;
    }
    const totalPiezas = Math.round(entries.reduce((a, x) => a + Number(x.cantidad || 0), 0) * 1000) / 1000;
    const depto = $("emp-sel-depto").value || "Conteo General";
    const pasillo = $("emp-inp-pasillo").value.trim();
    const alcance = pasillo ? `${depto} · ${pasillo}` : depto;
    const notas = $("emp-notas").value.trim();

    if (
      !window.confirm(
        `¿Enviar conteo al Administrador?\n\n• Zona: ${alcance}\n• Artículos distintos: ${entries.length}\n• Total de piezas contadas: ${totalPiezas}\n\nDespués de enviarlo, el dueño revisará las diferencias y aplicará los ajustes.`
      )
    ) {
      return;
    }

    const btn = $("btn-emp-submit-count");
    btn.disabled = true;
    btn.textContent = "⏳ Enviando conteo a Supabase...";

    try {
      await stopCameraScanner();
      const res = await window.sivenClient.submitBlindCountFromEmployee(alcance, notas, entries);
      clearDraft(false);
      window.alert(
        `✅ ¡Conteo enviado correctamente!\n\n• Folio: ${res.folio}\n• Productos contados: ${res.total_skus}\n• Total piezas: ${res.total_piezas}\n\nEl Administrador ya puede revisarlo desde su Panel.`
      );
    } catch (err) {
      notify(`⚠ Error al enviar: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "✅ Finalizar y Enviar Conteo al Administrador";
    }
  }

  function bindOnce() {
    if (st.initialized) return;
    st.initialized = true;

    $("btn-scan-mode-rapid").addEventListener("click", () => {
      st.scanMode = "rapid";
      $("btn-scan-mode-rapid").classList.add("active");
      $("btn-scan-mode-ask").classList.remove("active");
      notify("⚡ Modo rápido: cada escaneo suma +1 automáticamente.");
    });

    $("btn-scan-mode-ask").addEventListener("click", () => {
      st.scanMode = "ask";
      $("btn-scan-mode-ask").classList.add("active");
      $("btn-scan-mode-rapid").classList.remove("active");
      notify("🔢 Modo cantidad: te preguntará cuántas piezas al escanear.");
    });

    $("btn-emp-toggle-cam").addEventListener("click", () => {
      if (st.camActive) stopCameraScanner();
      else startCameraScanner();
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

    $("btn-last-minus").addEventListener("click", () => {
      if (st.lastCode && st.counts[st.lastCode]) {
        setExactCount(st.lastCode, Number(st.counts[st.lastCode].cantidad) - 1);
      }
    });
    $("btn-last-plus").addEventListener("click", () => {
      if (st.lastCode && st.counts[st.lastCode]) {
        setExactCount(st.lastCode, Number(st.counts[st.lastCode].cantidad) + 1);
        playBeep(true);
      }
    });
    $("btn-last-plus5").addEventListener("click", () => {
      if (st.lastCode && st.counts[st.lastCode]) {
        setExactCount(st.lastCode, Number(st.counts[st.lastCode].cantidad) + 5);
        playBeep(true);
      }
    });
    $("inp-last-qty").addEventListener("change", (e) => {
      if (st.lastCode) setExactCount(st.lastCode, e.target.value);
    });

    $("form-emp-qty").addEventListener("submit", (e) => {
      e.preventDefault();
      const qty = Number($("eq-inp-qty").value || 0);
      if (st.pendingAskItem && qty > 0) {
        addCountToProduct(st.pendingAskItem, qty);
      }
      st.pendingAskItem = null;
      $("modal-emp-qty").classList.add("hidden");
    });

    $("emp-sel-depto").addEventListener("change", saveDraft);
    $("emp-inp-pasillo").addEventListener("input", saveDraft);
    $("emp-notas").addEventListener("input", saveDraft);
    $("btn-emp-clear-draft").addEventListener("click", () => clearDraft(true));
    $("btn-emp-reload-cat").addEventListener("click", loadBlindCatalog);
    $("btn-emp-submit-count").addEventListener("click", submitCountToAdmin);
  }

  async function open() {
    bindOnce();
    const emp = window.sivenClient.empSession;
    $("emp-hdr-sub").textContent = `${emp.sucursal_nombre} · ${emp.nombre_completo || emp.usuario}`;
    await loadBlindCatalog();
    loadDraft();
    renderCountUI();
  }

  function close() {
    stopCameraScanner();
  }

  return { open, close };
})();
