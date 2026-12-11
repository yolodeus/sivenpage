/**
 * qr.js — Generador local de Códigos QR (ISO/IEC 18004, Versiones 1–20, Nivel L)
 * y codificador de enlaces de activación `#activar=...` para SIVEN Móvil PWA.
 *
 * 100% local en el navegador: jamás envía claves ni enlaces a servidores externos.
 */

window.SivenQR = (function () {
  const RS_BLOCKS_L = {
    1:  [[1, 26, 19]],
    2:  [[1, 44, 34]],
    3:  [[1, 70, 55]],
    4:  [[1, 100, 80]],
    5:  [[1, 134, 108]],
    6:  [[2, 86, 68]],
    7:  [[2, 98, 78]],
    8:  [[2, 121, 97]],
    9:  [[2, 146, 116]],
    10: [[2, 86, 68], [2, 87, 69]],
    11: [[4, 101, 81]],
    12: [[2, 116, 92], [2, 117, 93]],
    13: [[4, 133, 107]],
    14: [[3, 145, 115], [1, 146, 116]],
    15: [[5, 109, 87], [1, 110, 88]],
    16: [[5, 122, 98], [1, 123, 99]],
    17: [[1, 135, 107], [5, 136, 108]],
    18: [[5, 150, 120], [1, 151, 121]],
    19: [[3, 141, 113], [4, 142, 114]],
    20: [[3, 135, 107], [5, 136, 108]]
  };

  const ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
    11: [6, 30, 54],
    12: [6, 32, 58],
    13: [6, 34, 62],
    14: [6, 26, 46, 66],
    15: [6, 26, 48, 70],
    16: [6, 26, 50, 74],
    17: [6, 30, 54, 78],
    18: [6, 30, 56, 82],
    19: [6, 30, 58, 86],
    20: [6, 34, 62, 90]
  };

  // Tablas GF(256) con polinomio primitivo 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const nxt = new Array(poly.length + 1).fill(0);
      const a = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        nxt[j] ^= poly[j];
        nxt[j + 1] ^= gfMul(poly[j], a);
      }
      poly = nxt;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = rem[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          rem[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return rem.slice(data.length);
  }

  function getBchFormat(data) {
    let d = data << 10;
    for (let i = 4; i >= 0; i--) {
      if (d & (1 << (i + 10))) d ^= 0x537 << i;
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function getBchVersion(ver) {
    let d = ver << 12;
    for (let i = 5; i >= 0; i--) {
      if (d & (1 << (i + 12))) d ^= 0x1f25 << i;
    }
    return (ver << 12) | d;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const enc = unescape(encodeURIComponent(str));
    const out = [];
    for (let i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
    return out;
  }

  function makeMatrix(text) {
    const raw = utf8Bytes(String(text || ""));
    const nBytes = raw.length;

    let version = 0;
    for (let v = 1; v <= 20; v++) {
      const totDataCw = RS_BLOCKS_L[v].reduce((acc, b) => acc + b[0] * b[2], 0);
      const ccBits = v < 10 ? 8 : 16;
      if (4 + ccBits + 8 * nBytes <= 8 * totDataCw) {
        version = v;
        break;
      }
    }
    if (!version) {
      throw new Error(`El texto es demasiado largo para un QR estándar (${nBytes} bytes).`);
    }

    const totDataCw = RS_BLOCKS_L[version].reduce((acc, b) => acc + b[0] * b[2], 0);
    const ccBits = version < 10 ? 8 : 16;
    const bits = [];
    const putBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    putBits(0b0100, 4); // Modo Byte
    putBits(nBytes, ccBits);
    for (let i = 0; i < nBytes; i++) putBits(raw[i], 8);

    const maxBits = totDataCw * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const padBytes = [0xec, 0x11];
    let pi = 0;
    while (bits.length < maxBits) {
      putBits(padBytes[pi % 2], 8);
      pi++;
    }

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }

    const blocksData = [];
    const blocksEc = [];
    let offset = 0;
    for (const [cnt, tcw, dcw] of RS_BLOCKS_L[version]) {
      const ecLen = tcw - dcw;
      for (let c = 0; c < cnt; c++) {
        const bd = dataCw.slice(offset, offset + dcw);
        offset += dcw;
        blocksData.push(bd);
        blocksEc.push(rsEncode(bd, ecLen));
      }
    }

    const finalCw = [];
    const maxD = Math.max(...blocksData.map((b) => b.length));
    for (let i = 0; i < maxD; i++) {
      for (const b of blocksData) if (i < b.length) finalCw.push(b[i]);
    }
    const maxE = Math.max(...blocksEc.map((b) => b.length));
    for (let i = 0; i < maxE; i++) {
      for (const b of blocksEc) if (i < b.length) finalCw.push(b[i]);
    }

    const size = version * 4 + 17;
    const mat = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const setFunc = (r, c, dark) => {
      mat[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r >= 0 && r < size && c >= 0 && c < size) {
            const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFunc(r, c, dark);
          }
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    const apos = ALIGN_POS[version];
    for (const r0 of apos) {
      for (const c0 of apos) {
        if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(r0 + dr, c0 + dc, dark);
          }
        }
      }
    }

    setFunc(size - 8, 8, true);

    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
      if (!isFunc[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
    }

    if (version >= 7) {
      const vbits = getBchVersion(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vbits >> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFunc(r, c, bit);
        setFunc(c, r, bit);
      }
    }

    const bitStream = [];
    for (const cw of finalCw) {
      for (let i = 7; i >= 0; i--) bitStream.push((cw >> i) & 1);
    }

    let bi = 0;
    let up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      for (let step = 0; step < size; step++) {
        const row = up ? size - 1 - step : step;
        for (let dx = 0; dx >= -1; dx--) {
          const c = col + dx;
          if (!isFunc[row][c]) {
            mat[row][c] = bi < bitStream.length ? bitStream[bi] : 0;
            bi++;
          }
        }
      }
      up = !up;
    }

    const maskCond = (m, r, c) => {
      if (m === 0) return (r + c) % 2 === 0;
      if (m === 1) return r % 2 === 0;
      if (m === 2) return c % 3 === 0;
      if (m === 3) return (r + c) % 3 === 0;
      if (m === 4) return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      if (m === 5) return ((r * c) % 2) + ((r * c) % 3) === 0;
      if (m === 6) return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    };

    const tl = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    const br = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
    ];

    let bestGrid = null;
    let bestPen = 1e9;
    for (let m = 0; m < 8; m++) {
      const g = mat.map((row) => new Uint8Array(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskCond(m, r, c)) g[r][c] ^= 1;
        }
      }
      const fbits = getBchFormat((0b01 << 3) | m);
      for (let idx = 0; idx < 15; idx++) {
        const bit = (fbits >> (14 - idx)) & 1;
        g[tl[idx][0]][tl[idx][1]] = bit;
        g[br[idx][0]][br[idx][1]] = bit;
      }

      let pen = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
          if (g[r][c] === g[r][c - 1]) {
            run++;
            if (run === 5) pen += 3;
            else if (run > 5) pen += 1;
          } else run = 1;
        }
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === g[r - 1][c]) {
            run++;
            if (run === 5) pen += 3;
            else if (run > 5) pen += 1;
          } else run = 1;
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const s = g[r][c] + g[r][c + 1] + g[r + 1][c] + g[r + 1][c + 1];
          if (s === 0 || s === 4) pen += 3;
        }
      }
      let darkCnt = 0;
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) darkCnt += g[r][c];
      pen += Math.floor(Math.abs(Math.floor((darkCnt * 100) / (size * size)) - 50) / 5) * 10;

      if (pen < bestPen) {
        bestPen = pen;
        bestGrid = g;
      }
    }
    return { version, size, grid: bestGrid };
  }

  function drawToCanvas(canvas, text, opts = {}) {
    const { size, grid } = makeMatrix(text);
    const quiet = opts.quiet != null ? opts.quiet : 4;
    const targetPx = opts.sizePx || 320;
    const totalMods = size + quiet * 2;
    const scale = Math.max(2, Math.floor(targetPx / totalMods));
    const finalPx = totalMods * scale;

    canvas.width = finalPx;
    canvas.height = finalPx;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.light || "#ffffff";
    ctx.fillRect(0, 0, finalPx, finalPx);
    ctx.fillStyle = opts.dark || "#071525";

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return { size, finalPx };
  }

  // ==================== CODIFICADOR #activar=... (URL-Safe Base64 UTF-8) ====================
  function toUrlSafeBase64(str) {
    const bytes = utf8Bytes(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromUrlSafeBase64(b64) {
    let s = String(b64 || "").trim().replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4 !== 0) s += "=";
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
    return decodeURIComponent(escape(bin));
  }

  function encodeActivationPayload(supabaseUrl, anonKey, businessName, role = "") {
    const payload = {
      u: String(supabaseUrl || "").trim().replace(/\/+$/, ""),
      k: String(anonKey || "").trim(),
      n: String(businessName || "").trim()
    };
    if (role === "empleado" || role === "admin") {
      payload.r = role;
    }
    return toUrlSafeBase64(JSON.stringify(payload));
  }

  function decodeActivationPayload(token) {
    try {
      const jsonStr = fromUrlSafeBase64(token);
      const obj = JSON.parse(jsonStr);
      if (!obj || typeof obj !== "object") return null;
      const u = String(obj.u || "").trim().replace(/\/+$/, "");
      const k = String(obj.k || "").trim();
      const n = String(obj.n || "").trim();
      const r = obj.r === "empleado" ? "empleado" : (obj.r === "admin" ? "admin" : "");
      if (!/^https:\/\/[a-z0-9.-]+/i.test(u) || k.length < 20) return null;
      return { u, k, n, r };
    } catch (_e) {
      return null;
    }
  }

  function buildActivationUrl(pwaBaseUrl, supabaseUrl, anonKey, businessName, role = "") {
    let base = String(pwaBaseUrl || "").trim();
    if (!base) {
      base = window.location.origin + window.location.pathname;
    }
    base = base.split("#")[0].split("?")[0];
    const token = encodeActivationPayload(supabaseUrl, anonKey, businessName, role);
    return `${base}#activar=${token}`;
  }

  function downloadBrandedCardPng({ text, businessName, role = "", filename }) {
    const card = document.createElement("canvas");
    const W = 900;
    const H = 1180;
    card.width = W;
    card.height = H;
    const ctx = card.getContext("2d");

    // Fondo blanco limpio
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Encabezado marino SIVEN
    ctx.fillStyle = "#071525";
    ctx.fillRect(0, 0, W, 210);

    // Franja acento menta
    ctx.fillStyle = "#2ee59d";
    ctx.fillRect(0, 202, W, 8);

    ctx.fillStyle = "#2ee59d";
    ctx.font = "bold 46px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SIVEN MÓVIL", W / 2, 86);

    ctx.fillStyle = "#e2f8f1";
    ctx.font = "600 24px Segoe UI, Arial, sans-serif";
    ctx.fillText(role === "empleado" ? "ACCESO PARA EMPLEADOS · CONTEO DE MERCANCÍA" : "ACCESO INSTANTÁNEO POR CÓDIGO QR", W / 2, 134);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 30px Segoe UI, Arial, sans-serif";
    const nomMostrar = String(businessName || "Mi Negocio SIVEN").slice(0, 36);
    ctx.fillText(nomMostrar, W / 2, 182);

    // Dibujar QR grande y nítido en el centro
    const qrCanvas = document.createElement("canvas");
    drawToCanvas(qrCanvas, text, { sizePx: 620, quiet: 4, dark: "#071525", light: "#ffffff" });
    const qx = Math.floor((W - qrCanvas.width) / 2);
    const qy = 250;

    // Marco suave alrededor del QR
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    ctx.strokeRect(qx - 18, qy - 18, qrCanvas.width + 36, qrCanvas.height + 36);
    ctx.drawImage(qrCanvas, qx, qy);

    // Instrucciones breves abajo
    const yTxt = qy + qrCanvas.height + 64;
    ctx.fillStyle = "#071525";
    ctx.font = "bold 25px Segoe UI, Arial, sans-serif";
    ctx.fillText("1. Escanea este QR con la cámara de tu celular (solo 1 vez)", W / 2, yTxt);

    ctx.fillStyle = "#334155";
    ctx.font = "22px Segoe UI, Arial, sans-serif";
    ctx.fillText(role === "empleado" ? "2. Inicia sesión con tu Usuario y Contraseña de Empleado SIVEN" : "2. Inicia sesión como Administrador o Empleado (Conteo)", W / 2, yTxt + 42);
    ctx.fillText("3. Android: 'Instalar App' · iPhone Safari: Compartir → Inicio", W / 2, yTxt + 82);

    ctx.fillStyle = "#64748b";
    ctx.font = "600 18px Segoe UI, Arial, sans-serif";
    ctx.fillText("Sistema Punto de Venta SIVEN V3 · Conexión Segura Multisucursal", W / 2, H - 34);

    const a = document.createElement("a");
    a.href = card.toDataURL("image/png");
    const safeName = (businessName || "SIVEN").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 30);
    a.download = filename || `QR_Acceso_SIVEN_${safeName}.png`;
    a.click();
  }

  return {
    makeMatrix,
    drawToCanvas,
    encodeActivationPayload,
    decodeActivationPayload,
    buildActivationUrl,
    downloadBrandedCardPng
  };
})();
