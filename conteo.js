/**
 * conteo.js — Terminal Portátil de Conteo Ciego de Mercancía — SIVEN Móvil (v1.5).
 *
 * Ahorro máximo de megas en Supabase (Diseño Incremental):
 * - Descarga el catálogo ciego 1 sola vez al iniciar sesión (SIN stock teórico ni precios).
 * - Mientras el empleado escanea o edita cantidades en su tabla, todo ocurre localmente (0 KB de red).
 * - Al presionar "💾 Guardar Conteo", envía ÚNICAMENTE los renglones nuevos, editados o eliminados
 *   a la tabla activa de su sucursal (`conteo_activo_sucursales`) en una sola petición compacta.
 * - Si se equivoca en una cantidad (incluso después de guardar), edita el número directo en la tabla
 *   y vuelve a presionar "💾 Guardar Conteo" para corregir ese renglón en la pantalla del dueño.
 */

window.SivenConteoMovil = (function () {
  const DRAFT_KEY_PREFIX = "siven_conteo_draft_v13_";

  const st = {
    catalog: [],       // [{ codigo_barras, clave_alterna, nombre, departamento, categoria, localizacion, unidad_venta, es_granel }]
    byCode: {},        // mapa normalizado codigo -> item
    counts: {},        // { codigo: { codigo, nombre, localizacion, departamento, cantidad, actualizado_en, no_en_catalogo, dirty, synced } }
    deletedCodes: [],  // códigos que estaban sincronizados y el empleado borró de su tabla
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
    el._t = setTimeout(() => el.classList.add("hidden"), 3000);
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
          deletedCodes: st.deletedCodes,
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
    st.deletedCodes = [];
    st.lastCode = "";
    try {
      const raw = localStorage.getItem(draftStorageKey());
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && typeof d.counts === "object") st.counts = d.counts || {};
      if (d && Array.isArray(d.deletedCodes)) st.deletedCodes = d.deletedCodes;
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
    const hasItems = Object.keys(st.counts).length > 0;
    if (confirmFirst && hasItems) {
      if (!window.confirm("¿Limpiar tu lista local de conteo en este celular?\n\n(Lo que ya guardaste en la nube seguirá visible para el Administrador hasta que él cierre el conteo).")) {
        return;
      }
    }
    st.counts = {};
    st.deletedCodes = [];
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
      notify(`📦 Catálogo ciego listo (${st.catalog.length} artículos).`);
    } catch (err) {
      const m = String(err && err.message || "");
      if (/inv[aá]lid|incorrect|desactivad/i.test(m) && typeof window.sivenForceEmpRelogin === "function") {
        window.sivenForceEmpRelogin("Tus credenciales de empleado fueron modificadas. Actualiza tu usuario y contraseña para continuar.");
        return;
      }
      $("emp-cat-badge").textContent = "Error catálogo";
      notify(`⚠ Error al cargar catálogo: ${m}`);
    }
  }

  function addCountToProduct(prodObj, deltaQty) {
    const cod = String(prodObj.codigo_barras || prodObj.codigo || "").trim();
    if (!cod) return;
    const prev = st.counts[cod];
    const nuevaCant = Math.max(0, Math.round(((prev ? Number(prev.cantidad) : 0) + Number(deltaQty || 1)) * 1000) / 1000);
    // Si estaba marcado para eliminar, quitarlo de deletedCodes
    st.deletedCodes = st.deletedCodes.filter((c) => c !== cod);

    st.counts[cod] = {
      codigo: cod,
      nombre: prodObj.nombre || (prev && prev.nombre) || cod,
      localizacion: prodObj.localizacion || (prev && prev.localizacion) || "",
      departamento: prodObj.departamento || (prev && prev.departamento) || "",
      cantidad: nuevaCant,
      no_en_catalogo: Boolean(prodObj.no_en_catalogo || (prev && prev.no_en_catalogo)),
      synced: Boolean(prev && prev.synced),
      dirty: true,
      actualizado_en: Date.now()
    };
    st.lastCode = cod;
    playBeep(true);
    saveDraft();
    renderCountUI();
  }

  function setExactCount(cod, qty, allowZeroDelete = false) {
    const item = st.counts[cod];
    if (!item) return;
    const parsed = Number(String(qty == null ? "" : qty).replace(",", "."));
    if (Number.isNaN(parsed) || parsed < 0) return;
    const n = Math.round(parsed * 1000) / 1000;

    if (n <= 0 && allowZeroDelete) {
      removeItemFromCount(cod, false);
      return;
    }

    item.cantidad = n;
    item.dirty = true;
    item.actualizado_en = Date.now();
    saveDraft();
    renderCountUI();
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
    if (st.lastCode === cod) {
      st.lastCode = Object.keys(st.counts)[0] || "";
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

    // Actualizar texto y color del botón principal Guardar Conteo
    const btnSave = $("btn-emp-submit-count");
    if (btnSave) {
      if (pendCount > 0) {
        btnSave.textContent = `💾 Guardar Conteo (${pendCount} cambio${pendCount === 1 ? "" : "s"} pendiente${pendCount === 1 ? "" : "s"})`;
        btnSave.className = "btn btn-accent btn-block";
      } else if (totalSkus > 0) {
        btnSave.textContent = "✅ Conteo Guardado en la Nube (sin cambios pendientes)";
        btnSave.className = "btn btn-primary btn-block";
      } else {
        btnSave.textContent = "💾 Guardar Conteo";
        btnSave.className = "btn btn-accent btn-block";
      }
    }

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

    // Tabla editable de productos contados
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
              ${it.no_en_catalogo ? ` · <span class="badge badge-warn">Nuevo</span>` : ""}
            </div>
          </td>
          <td style="white-space:nowrap;">
            <div class="count-item-controls">
              <button type="button" class="mini-step-btn" style="background:#fee2e2;color:#991b1b;" data-c-minus="${esc(it.codigo)}">−</button>
              <input type="number" step="0.001" min="0" class="emp-qty-edit" data-c-input="${esc(it.codigo)}" value="${it.cantidad}" aria-label="Cantidad contada" />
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
          st.lastCode = c;
          setExactCount(c, Math.max(0, Number(st.counts[c].cantidad) - 1), false);
        }
      });
    });

    tbody.querySelectorAll("button[data-c-plus]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.cPlus;
        if (st.counts[c]) {
          st.lastCode = c;
          setExactCount(c, Number(st.counts[c].cantidad) + 1, false);
          playBeep(true);
        }
      });
    });

    tbody.querySelectorAll("input[data-c-input]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const c = inp.dataset.cInput;
        st.lastCode = c;
        setExactCount(c, inp.value, false);
        notify("✏ Cantidad editada. Pulsa 'Guardar Conteo' para actualizarla.");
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

  // ==================== ESCÁNER CONTINUO DE CÁMARA ====================
  function onCameraCodeDetected(rawValue) {
    const now = Date.now();
    if (rawValue === st.lastScannedRaw && now - st.lastScannedAt < 1300) return;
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

  // ==================== GUARDAR CONTEO INCREMENTAL EN SUPABASE ====================
  async function saveCountToBranchTable() {
    const entries = Object.values(st.counts);
    const itemsDelta = entries.filter((x) => x.dirty || !x.synced);
    const deletedCodes = st.deletedCodes.slice();

    if (!itemsDelta.length && !deletedCodes.length) {
      if (!entries.length) {
        notify("⚠ Escanea al menos un producto antes de guardar.");
      } else {
        notify("✅ Todos los productos de tu tabla ya están guardados.");
      }
      return;
    }

    const depto = $("emp-sel-depto").value || "Conteo General";
    const pasillo = $("emp-inp-pasillo").value.trim();
    const zona = pasillo ? `${depto} · ${pasillo}` : depto;
    const notas = $("emp-notas").value.trim();

    const btn = $("btn-emp-submit-count");
    btn.disabled = true;
    btn.textContent = "⏳ Guardando cambios en Supabase...";

    try {
      const res = await window.sivenClient.saveActiveCountIncremental(zona, notas, itemsDelta, deletedCodes);
      // Marcar como guardados los renglones enviados (sin borrar la tabla para que pueda seguir editando si se equivocó!)
      for (const it of itemsDelta) {
        if (st.counts[it.codigo]) {
          st.counts[it.codigo].synced = true;
          st.counts[it.codigo].dirty = false;
        }
      }
      st.deletedCodes = [];
      saveDraft();
      renderCountUI();
      notify(`✅ Guardado en la tabla de tu sucursal (${res.guardados || itemsDelta.length} actualizado(s)).`);
    } catch (err) {
      const m = String(err && err.message || "");
      if (/inv[aá]lid|incorrect|desactivad/i.test(m) && typeof window.sivenForceEmpRelogin === "function") {
        window.sivenForceEmpRelogin("Tu usuario o contraseña cambiaron en SIVEN. Tu conteo local sigue guardado: inicia sesión de nuevo para enviarlo.");
        return;
      }
      notify(`⚠ Error al guardar: ${m}`);
    } finally {
      btn.disabled = false;
      renderCountUI();
    }
  }

  function bindOnce() {
    if (st.initialized) return;
    st.initialized = true;

    $("btn-scan-mode-rapid").addEventListener("click", () => {
      st.scanMode = "rapid";
      $("btn-scan-mode-rapid").classList.add("active");
      $("btn-scan-mode-ask").classList.remove("active");
      notify("⚡ Modo rápido: cada escaneo suma +1.");
    });

    $("btn-scan-mode-ask").addEventListener("click", () => {
      st.scanMode = "ask";
      $("btn-scan-mode-ask").classList.add("active");
      $("btn-scan-mode-rapid").classList.remove("active");
      notify("🔢 Modo cantidad: pregunta cuántas piezas al escanear.");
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
        setExactCount(st.lastCode, Math.max(0, Number(st.counts[st.lastCode].cantidad) - 1), false);
      }
    });
    $("btn-last-plus").addEventListener("click", () => {
      if (st.lastCode && st.counts[st.lastCode]) {
        setExactCount(st.lastCode, Number(st.counts[st.lastCode].cantidad) + 1, false);
        playBeep(true);
      }
    });
    $("btn-last-plus5").addEventListener("click", () => {
      if (st.lastCode && st.counts[st.lastCode]) {
        setExactCount(st.lastCode, Number(st.counts[st.lastCode].cantidad) + 5, false);
        playBeep(true);
      }
    });
    $("inp-last-qty").addEventListener("change", (e) => {
      if (st.lastCode) setExactCount(st.lastCode, e.target.value, false);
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
    $("btn-emp-submit-count").addEventListener("click", saveCountToBranchTable);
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
