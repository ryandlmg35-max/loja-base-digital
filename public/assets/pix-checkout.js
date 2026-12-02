/*
 * Dead Presidents Brasil — Pagamento Exclusivo via PIX (EMV BR Code + QR Code)
 * Chave PIX: 9a4409c4-3183-4e1d-afa1-7542285221a9
 */
(function () {
  "use strict";

  var PIX_KEY = "9a4409c4-3183-4e1d-afa1-7542285221a9";
  var MERCHANT_NAME = "DEAD PRESIDENTS";
  var MERCHANT_CITY = "SAO PAULO";
  var CART_STORAGE_KEY = "dp_pix_cart_v1";
  var ADDRESS_STORAGE_KEY = "dp_shipping_v1";

  var UF_LIST = [
    "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG",
    "PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"
  ];

  /* -------------------------------------------------------------------------- */
  /*  1. BR Code / EMVCo PIX Payload + CRC16-CCITT (0x1021, init 0xFFFF)        */
  /* -------------------------------------------------------------------------- */
  function tlv(id, value) {
    var s = String(value);
    var len = (s.length < 10 ? "0" : "") + s.length;
    return id + len + s;
  }

  function crc16ccitt(str) {
    var crc = 0xffff;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) {
        if ((crc & 0x8000) !== 0) {
          crc = ((crc << 1) ^ 0x1021) & 0xffff;
        } else {
          crc = (crc << 1) & 0xffff;
        }
      }
    }
    return ("0000" + crc.toString(16).toUpperCase()).slice(-4);
  }

  function buildPixEmv(amount) {
    var gui = tlv("00", "br.gov.bcb.pix");
    var key = tlv("01", PIX_KEY);
    var merchantAccount = tlv("26", gui + key);

    var payload =
      tlv("00", "01") +
      merchantAccount +
      tlv("52", "0000") +
      tlv("53", "986");

    var num = Number(amount);
    if (isFinite(num) && num > 0) {
      payload += tlv("54", num.toFixed(2));
    }

    payload +=
      tlv("58", "BR") +
      tlv("59", MERCHANT_NAME) +
      tlv("60", MERCHANT_CITY) +
      tlv("62", tlv("05", "***")) +
      "6304";

    return payload + crc16ccitt(payload);
  }

  /* -------------------------------------------------------------------------- */
  /*  2. Minimal ISO/IEC 18004 QR Code Encoder (Byte Mode, ECC Level L, v1-v12) */
  /* -------------------------------------------------------------------------- */
  var QR = (function () {
    // [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] for ECC Level L
    var VERSIONS_L = [
      null,
      [26, 7, 1, 19, 0, 0],
      [44, 10, 1, 34, 0, 0],
      [70, 15, 1, 55, 0, 0],
      [100, 20, 1, 80, 0, 0],
      [134, 26, 1, 108, 0, 0],
      [172, 18, 2, 68, 0, 0],
      [196, 20, 2, 78, 0, 0],
      [242, 24, 2, 97, 0, 0],
      [292, 30, 2, 116, 0, 0],
      [346, 18, 2, 68, 2, 69],
      [404, 20, 4, 81, 0, 0],
      [466, 24, 2, 92, 2, 93],
    ];

    var ALIGN_POS = [
      null,
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
    ];

    // GF(256) tables (primitive poly 0x11d)
    var EXP = new Array(512);
    var LOG = new Array(256);
    (function () {
      var x = 1;
      for (var i = 0; i < 255; i++) {
        EXP[i] = x;
        LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
    })();

    function gfMul(a, b) {
      return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
    }

    function rsGenPoly(deg) {
      var poly = [1];
      for (var i = 0; i < deg; i++) {
        var next = new Array(poly.length + 1).fill(0);
        for (var j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], EXP[i]);
        }
        poly = next;
      }
      return poly;
    }

    function rsRemainder(data, ecLen) {
      var gen = rsGenPoly(ecLen);
      var msg = data.slice();
      for (var k = 0; k < ecLen; k++) msg.push(0);
      for (var i = 0; i < data.length; i++) {
        var coef = msg[i];
        if (coef !== 0) {
          for (var j = 0; j < gen.length; j++) {
            msg[i + j] ^= gfMul(gen[j], coef);
          }
        }
      }
      return msg.slice(data.length);
    }

    function toUtf8Bytes(str) {
      var bytes = [];
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) {
          bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        } else {
          bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
      }
      return bytes;
    }

    function chooseVersion(byteLen) {
      for (var v = 1; v < VERSIONS_L.length; v++) {
        var spec = VERSIONS_L[v];
        var dataCap = spec[2] * spec[3] + spec[4] * spec[5];
        var headerBits = 4 + (v < 10 ? 8 : 16);
        if (headerBits + byteLen * 8 <= dataCap * 8) return v;
      }
      return 12;
    }

    function buildCodewords(bytes, version) {
      var spec = VERSIONS_L[version];
      var ecPerBlock = spec[1];
      var g1Blocks = spec[2], g1Data = spec[3];
      var g2Blocks = spec[4], g2Data = spec[5];
      var totalData = g1Blocks * g1Data + g2Blocks * g2Data;

      var bits = [];
      function pushBits(val, len) {
        for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
      }

      // Mode: Byte (0100)
      pushBits(4, 4);
      pushBits(bytes.length, version < 10 ? 8 : 16);
      for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

      var maxBits = totalData * 8;
      var term = Math.min(4, maxBits - bits.length);
      for (var t = 0; t < term; t++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);

      var dataCW = [];
      for (var b = 0; b < bits.length; b += 8) {
        var byteVal = 0;
        for (var k = 0; k < 8; k++) byteVal = (byteVal << 1) | bits[b + k];
        dataCW.push(byteVal);
      }
      var padBytes = [0xec, 0x11];
      var pIdx = 0;
      while (dataCW.length < totalData) {
        dataCW.push(padBytes[pIdx % 2]);
        pIdx++;
      }

      // Split into blocks and compute RS ECC
      var dataBlocks = [];
      var ecBlocks = [];
      var offset = 0;
      for (var b1 = 0; b1 < g1Blocks; b1++) {
        var blk1 = dataCW.slice(offset, offset + g1Data);
        offset += g1Data;
        dataBlocks.push(blk1);
        ecBlocks.push(rsRemainder(blk1, ecPerBlock));
      }
      for (var b2 = 0; b2 < g2Blocks; b2++) {
        var blk2 = dataCW.slice(offset, offset + g2Data);
        offset += g2Data;
        dataBlocks.push(blk2);
        ecBlocks.push(rsRemainder(blk2, ecPerBlock));
      }

      // Interleave data codewords, then EC codewords
      var result = [];
      var maxDataLen = Math.max(g1Data, g2Data);
      for (var c = 0; c < maxDataLen; c++) {
        for (var d = 0; d < dataBlocks.length; d++) {
          if (c < dataBlocks[d].length) result.push(dataBlocks[d][c]);
        }
      }
      for (var e = 0; e < ecPerBlock; e++) {
        for (var f = 0; f < ecBlocks.length; f++) {
          result.push(ecBlocks[f][e]);
        }
      }
      return result;
    }

    function formatBits(mask) {
      // ECC Level L = 01
      var data = (1 << 3) | mask;
      var rem = data << 10;
      var poly = 0x537;
      for (var i = 14; i >= 10; i--) {
        if ((rem >> i) & 1) rem ^= poly << (i - 10);
      }
      return ((data << 10) | rem) ^ 0x5412;
    }

    function versionBits(version) {
      var rem = version << 12;
      var poly = 0x1f25;
      for (var i = 17; i >= 12; i--) {
        if ((rem >> i) & 1) rem ^= poly << (i - 12);
      }
      return (version << 12) | rem;
    }

    function encode(text) {
      var bytes = toUtf8Bytes(text);
      var version = chooseVersion(bytes.length);
      var size = version * 4 + 17;
      var codewords = buildCodewords(bytes, version);

      // Initialize matrix (-1 = empty, 0 = white, 1 = black) and isFunc flags
      var mat = [];
      var isFunc = [];
      for (var r = 0; r < size; r++) {
        mat.push(new Array(size).fill(-1));
        isFunc.push(new Array(size).fill(false));
      }

      function setFunc(r, c, val) {
        if (r >= 0 && r < size && c >= 0 && c < size) {
          mat[r][c] = val ? 1 : 0;
          isFunc[r][c] = true;
        }
      }

      // Finder patterns + separators
      function drawFinder(tr, tc) {
        for (var dr = -1; dr <= 7; dr++) {
          for (var dc = -1; dc <= 7; dc++) {
            var rr = tr + dr, cc = tc + dc;
            if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
            var inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            var border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
            var center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
            setFunc(rr, cc, inside && (border || center));
          }
        }
      }
      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      // Alignment patterns
      var aligns = ALIGN_POS[version];
      for (var ai = 0; ai < aligns.length; ai++) {
        for (var aj = 0; aj < aligns.length; aj++) {
          var ar = aligns[ai], ac = aligns[aj];
          if (isFunc[ar][ac]) continue;
          for (var dr = -2; dr <= 2; dr++) {
            for (var dc = -2; dc <= 2; dc++) {
              var on = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
              setFunc(ar + dr, ac + dc, on);
            }
          }
        }
      }

      // Timing patterns
      for (var i = 8; i < size - 8; i++) {
        if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
        if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
      }

      // Dark module
      setFunc(size - 8, 8, true);

      // Reserve format info areas
      for (var f = 0; f < 9; f++) {
        if (!isFunc[8][f]) setFunc(8, f, false);
        if (!isFunc[f][8]) setFunc(f, 8, false);
      }
      for (var f2 = 0; f2 < 8; f2++) {
        if (!isFunc[8][size - 1 - f2]) setFunc(8, size - 1 - f2, false);
        if (!isFunc[size - 1 - f2][8]) setFunc(size - 1 - f2, 8, false);
      }

      // Version info (version >= 7)
      if (version >= 7) {
        var vBits = versionBits(version);
        for (var vi = 0; vi < 18; vi++) {
          var bit = (vBits >> vi) & 1;
          var vr = Math.floor(vi / 3);
          var vc = size - 11 + (vi % 3);
          setFunc(vr, vc, bit);
          setFunc(vc, vr, bit);
        }
      }

      // Place data bits (zigzag right-to-left)
      var bitIdx = 0;
      var totalBits = codewords.length * 8;
      var upward = true;
      for (var col = size - 1; col >= 1; col -= 2) {
        if (col === 6) col = 5;
        for (var step = 0; step < size; step++) {
          var row = upward ? size - 1 - step : step;
          for (var dx = 0; dx < 2; dx++) {
            var cc = col - dx;
            if (!isFunc[row][cc]) {
              var bitVal = 0;
              if (bitIdx < totalBits) {
                bitVal = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
                bitIdx++;
              }
              mat[row][cc] = bitVal;
            }
          }
        }
        upward = !upward;
      }

      // Apply mask 0 ((r + c) % 2 === 0) and write format info
      var bestMask = 0;
      var bestScore = Infinity;
      var bestMat = null;

      for (var mask = 0; mask < 8; mask++) {
        var copy = mat.map(function (rowArr) { return rowArr.slice(); });
        for (var r = 0; r < size; r++) {
          for (var c = 0; c < size; c++) {
            if (isFunc[r][c]) continue;
            var flip = false;
            if (mask === 0) flip = (r + c) % 2 === 0;
            else if (mask === 1) flip = r % 2 === 0;
            else if (mask === 2) flip = c % 3 === 0;
            else if (mask === 3) flip = (r + c) % 3 === 0;
            else if (mask === 4) flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
            else if (mask === 5) flip = ((r * c) % 2) + ((r * c) % 3) === 0;
            else if (mask === 6) flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
            else if (mask === 7) flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
            if (flip) copy[r][c] ^= 1;
          }
        }

        // Write format bits
        var fb = formatBits(mask);
        for (var k = 0; k < 6; k++) copy[8][k] = (fb >> (14 - k)) & 1;
        copy[8][7] = (fb >> 8) & 1;
        copy[8][8] = (fb >> 7) & 1;
        copy[7][8] = (fb >> 6) & 1;
        for (var k2 = 0; k2 < 6; k2++) copy[5 - k2][8] = (fb >> (5 - k2)) & 1;

        for (var k3 = 0; k3 < 8; k3++) copy[8][size - 1 - k3] = (fb >> k3) & 1;
        for (var k4 = 0; k4 < 7; k4++) copy[size - 1 - k4][8] = (fb >> (14 - k4)) & 1;

        // Simple penalty: balance + adjacent runs
        var score = 0;
        var dark = 0;
        for (var pr = 0; pr < size; pr++) {
          var runR = 1, runC = 1;
          for (var pc = 0; pc < size; pc++) {
            if (copy[pr][pc]) dark++;
            if (pc > 0) {
              if (copy[pr][pc] === copy[pr][pc - 1]) {
                runR++;
                if (runR === 5) score += 3;
                else if (runR > 5) score += 1;
              } else runR = 1;
              if (copy[pc][pr] === copy[pc - 1][pr]) {
                runC++;
                if (runC === 5) score += 3;
                else if (runC > 5) score += 1;
              } else runC = 1;
            }
          }
        }
        var pct = Math.abs((dark * 100) / (size * size) - 50);
        score += Math.floor(pct / 5) * 10;

        if (score < bestScore) {
          bestScore = score;
          bestMask = mask;
          bestMat = copy;
        }
      }

      return { size: size, modules: bestMat, mask: bestMask, version: version };
    }

    function renderToCanvas(canvas, text, pxSize) {
      var qr = encode(text);
      var quiet = 4;
      var total = qr.size + quiet * 2;
      var scale = Math.max(2, Math.floor((pxSize || 220) / total));
      var dim = total * scale;
      canvas.width = dim;
      canvas.height = dim;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, dim, dim);
      ctx.fillStyle = "#111827";
      for (var r = 0; r < qr.size; r++) {
        for (var c = 0; c < qr.size; c++) {
          if (qr.modules[r][c]) {
            ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
          }
        }
      }
    }

    return { encode: encode, renderToCanvas: renderToCanvas };
  })();

  /* -------------------------------------------------------------------------- */
  /*  3. BRL Formatting & Cart Storage                                          */
  /* -------------------------------------------------------------------------- */
  function parseBRL(str) {
    if (!str) return 0;
    var m = String(str).replace(/\./g, "").replace(",", ".").match(/([0-9]+(?:\.[0-9]+)?)/);
    return m ? parseFloat(m[1]) : 0;
  }

  function formatBRL(val) {
    var num = Number(val) || 0;
    return "R$ " + num.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function loadCart() {
    try {
      var raw = window.localStorage.getItem(CART_STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveCart(items) {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      // ignore storage errors
    }
  }

  function addToCart(item) {
    var cart = loadCart();
    var found = false;
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].id === item.id && cart[i].shipLabel === item.shipLabel) {
        cart[i].qty += item.qty;
        found = true;
        break;
      }
    }
    if (!found) cart.push(item);
    saveCart(cart);
    return cart;
  }

  function loadAddress() {
    try {
      var raw = window.localStorage.getItem(ADDRESS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveAddress(addr) {
    try {
      window.localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addr));
    } catch (e) {
      // ignore storage errors
    }
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* -------------------------------------------------------------------------- */
  /*  4. 2-Step Checkout Renderer: (1) Endereço de Entrega -> (2) PIX EMV + QR  */
  /* -------------------------------------------------------------------------- */
  var PIX_ICON_SVG =
    '<svg width="20" height="20" viewBox="0 0 512 512" fill="none" style="vertical-align:middle;flex-shrink:0;" aria-hidden="true">' +
    '<path d="M377.4 377.4c-25.2 25.2-66.2 25.2-91.4 0l-30-30-30 30c-25.2 25.2-66.2 25.2-91.4 0L66.3 309.1c-25.2-25.2-25.2-66.2 0-91.4l68.3-68.3c25.2-25.2 66.2-25.2 91.4 0l30 30 30-30c25.2-25.2 66.2-25.2 91.4 0l68.3 68.3c25.2 25.2 25.2 66.2 0 91.4l-68.3 68.3z" fill="#32BCAD"/>' +
    "</svg>";

  function copyText(text, btn, defaultLabel) {
    function done() {
      btn.textContent = "Copiado!";
      btn.style.background = "#16a34a";
      btn.style.color = "#ffffff";
      btn.style.borderColor = "#16a34a";
      setTimeout(function () {
        btn.textContent = defaultLabel;
        btn.style.background = "";
        btn.style.color = "";
        btn.style.borderColor = "";
      }, 2200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function stepHeaderHtml(activeStep) {
    var s1Bg = activeStep === 1 ? "#170E21" : "#16a34a";
    var s2Bg = activeStep === 2 ? "#009688" : "#cbd5e1";
    var s2Col = activeStep === 2 ? "#ffffff" : "#475569";
    return (
      '<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:18px;font-size:12.5px;font-weight:700;">' +
      '  <span style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:' + s1Bg + ';color:#ffffff;">' +
      (activeStep === 2 ? "&#10003; " : "1. ") + "Endereço" +
      "  </span>" +
      '  <span style="color:#94a3b8;">&#8594;</span>' +
      '  <span style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:' + s2Bg + ";color:" + s2Col + ';">2. Pagamento PIX</span>' +
      "</div>"
    );
  }

  function renderAddressStep(container, amount) {
    var saved = loadAddress();
    var ufOptions = '<option value="">UF</option>' + UF_LIST.map(function (uf) {
      return '<option value="' + uf + '"' + (saved.uf === uf ? " selected" : "") + ">" + uf + "</option>";
    }).join("");

    var inpStyle =
      "width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;color:#0f172a;background:#ffffff;box-sizing:border-box;";
    var lblStyle =
      "display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:4px;text-align:left;";

    container.innerHTML =
      '<div style="background:#ffffff;border:2px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 12px 32px rgba(0,0,0,0.1);max-width:540px;margin:20px auto;font-family:system-ui,-apple-system,sans-serif;text-align:left;">' +
      stepHeaderHtml(1) +
      '  <div style="text-align:center;margin-bottom:18px;">' +
      '    <h3 style="margin:0 0 4px;font-size:20px;font-weight:800;color:#0f172a;">Endereço de Entrega</h3>' +
      '    <div style="font-size:13px;color:#64748b;">Preencha os dados para envio discreto e rastreável • Total: <strong style="color:#16a34a;">' + formatBRL(amount) + "</strong></div>" +
      "  </div>" +
      '  <form class="dp-address-form" novalidate>' +
      '    <div style="margin-bottom:12px;">' +
      '      <label style="' + lblStyle + '">Nome completo *</label>' +
      '      <input type="text" name="nome" required placeholder="Ex: João Silva" value="' + escHtml(saved.nome) + '" style="' + inpStyle + '">' +
      "    </div>" +
      '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">' +
      "      <div>" +
      '        <label style="' + lblStyle + '">WhatsApp ou Telegram *</label>' +
      '        <input type="text" name="contato" required placeholder="(11) 99999-9999 ou @user" value="' + escHtml(saved.contato) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "      <div>" +
      '        <label style="' + lblStyle + '">CEP *</label>' +
      '        <input type="text" name="cep" required maxlength="9" placeholder="00000-000" value="' + escHtml(saved.cep) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "    </div>" +
      '    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-bottom:12px;">' +
      "      <div>" +
      '        <label style="' + lblStyle + '">Rua / Logradouro *</label>' +
      '        <input type="text" name="rua" required placeholder="Nome da rua ou avenida" value="' + escHtml(saved.rua) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "      <div>" +
      '        <label style="' + lblStyle + '">Número *</label>' +
      '        <input type="text" name="numero" required placeholder="123" value="' + escHtml(saved.numero) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "    </div>" +
      '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">' +
      "      <div>" +
      '        <label style="' + lblStyle + '">Complemento</label>' +
      '        <input type="text" name="complemento" placeholder="Apto, bloco, ref. (opcional)" value="' + escHtml(saved.complemento) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "      <div>" +
      '        <label style="' + lblStyle + '">Bairro *</label>' +
      '        <input type="text" name="bairro" required placeholder="Seu bairro" value="' + escHtml(saved.bairro) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "    </div>" +
      '    <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-bottom:16px;">' +
      "      <div>" +
      '        <label style="' + lblStyle + '">Cidade *</label>' +
      '        <input type="text" name="cidade" required placeholder="Sua cidade" value="' + escHtml(saved.cidade) + '" style="' + inpStyle + '">' +
      "      </div>" +
      "      <div>" +
      '        <label style="' + lblStyle + '">Estado (UF) *</label>' +
      '        <select name="uf" required style="' + inpStyle + '">' + ufOptions + "</select>" +
      "      </div>" +
      "    </div>" +
      '    <div class="dp-addr-err" style="display:none;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;padding:8px 12px;font-size:13px;margin-bottom:12px;font-weight:600;"></div>' +
      '    <button type="submit" style="width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#009688;color:#ffffff;border:none;border-radius:12px;padding:14px 20px;font-weight:800;font-size:15px;cursor:pointer;box-shadow:0 8px 20px rgba(0,150,136,0.28);">' +
      PIX_ICON_SVG +
      "      <span>Continuar para Pagamento PIX</span>" +
      "    </button>" +
      "  </form>" +
      "</div>";

    var form = container.querySelector(".dp-address-form");
    var cepInput = form.querySelector('input[name="cep"]');
    var ruaInput = form.querySelector('input[name="rua"]');
    var bairroInput = form.querySelector('input[name="bairro"]');
    var cidadeInput = form.querySelector('input[name="cidade"]');
    var ufSelect = form.querySelector('select[name="uf"]');
    var errBox = form.querySelector(".dp-addr-err");

    // Mask CEP + auto-lookup via ViaCEP
    cepInput.addEventListener("input", function () {
      var digits = cepInput.value.replace(/\D/g, "").slice(0, 8);
      cepInput.value = digits.length > 5 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
      if (digits.length === 8 && typeof fetch === "function") {
        fetch("https://viacep.com.br/ws/" + digits + "/json/")
          .then(function (r) { return r.json(); })
          .then(function (data) {
            if (!data || data.erro) return;
            if (data.logradouro && !ruaInput.value) ruaInput.value = data.logradouro;
            if (data.bairro && !bairroInput.value) bairroInput.value = data.bairro;
            if (data.localidade && !cidadeInput.value) cidadeInput.value = data.localidade;
            if (data.uf && !ufSelect.value) ufSelect.value = data.uf;
          })
          .catch(function () {});
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var addr = {
        nome: form.querySelector('input[name="nome"]').value.trim(),
        contato: form.querySelector('input[name="contato"]').value.trim(),
        cep: cepInput.value.trim(),
        rua: ruaInput.value.trim(),
        numero: form.querySelector('input[name="numero"]').value.trim(),
        complemento: form.querySelector('input[name="complemento"]').value.trim(),
        bairro: bairroInput.value.trim(),
        cidade: cidadeInput.value.trim(),
        uf: ufSelect.value.trim(),
      };

      var cepDigits = addr.cep.replace(/\D/g, "");
      if (!addr.nome || !addr.contato || cepDigits.length !== 8 || !addr.rua || !addr.numero || !addr.bairro || !addr.cidade || !addr.uf) {
        errBox.textContent = "Preencha todos os campos obrigatórios (*) e informe um CEP válido com 8 dígitos.";
        errBox.style.display = "block";
        return;
      }

      errBox.style.display = "none";
      saveAddress(addr);
      renderPixPanel(container, amount, addr);
    });
  }

  function renderPixPanel(container, amount, addr) {
    var address = addr || loadAddress();
    var emv = buildPixEmv(amount);
    var addrLine =
      escHtml(address.rua || "") + ", " + escHtml(address.numero || "") +
      (address.complemento ? " (" + escHtml(address.complemento) + ")" : "") +
      " — " + escHtml(address.bairro || "") + ", " + escHtml(address.cidade || "") + "/" + escHtml(address.uf || "") +
      " • CEP " + escHtml(address.cep || "");

    container.innerHTML =
      '<div style="background:#ffffff;border:2px solid #32bcad;border-radius:16px;padding:24px;box-shadow:0 10px 30px rgba(0,0,0,0.08);max-width:540px;margin:20px auto;text-align:center;font-family:system-ui,-apple-system,sans-serif;">' +
      stepHeaderHtml(2) +
      '  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 14px;margin-bottom:16px;text-align:left;font-size:12.5px;color:#334155;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">' +
      "    <div>" +
      '      <div style="font-weight:700;color:#0f172a;margin-bottom:2px;">Entrega para: ' + escHtml(address.nome || "Cliente") + "</div>" +
      "      <div>" + addrLine + "</div>" +
      "    </div>" +
      '    <button type="button" class="dp-btn-edit-addr" style="flex-shrink:0;background:#ffffff;border:1px solid #cbd5e1;color:#0f172a;border-radius:8px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">Editar</button>' +
      "  </div>" +
      '  <div style="display:inline-flex;align-items:center;gap:8px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:6px 14px;border-radius:999px;font-weight:700;font-size:13px;margin-bottom:12px;">' +
      PIX_ICON_SVG +
      "    <span>Pagamento Exclusivo via PIX</span>" +
      "  </div>" +
      '  <div style="font-size:13px;color:#64748b;margin-bottom:4px;">Valor total do pedido</div>' +
      '  <div style="font-size:28px;font-weight:800;color:#0f172a;margin-bottom:14px;">' + formatBRL(amount) + "</div>" +
      '  <div style="display:inline-block;padding:12px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:14px;">' +
      '    <canvas class="dp-pix-qr" style="display:block;margin:0 auto;"></canvas>' +
      "  </div>" +
      '  <div style="font-size:12.5px;color:#475569;margin-bottom:10px;">Escaneie o QR Code acima com o app do seu banco ou copie o código PIX Copia e Cola abaixo:</div>' +
      '  <textarea readonly class="dp-pix-emv" rows="3" style="width:100%;font-family:monospace;font-size:11.5px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;color:#0f172a;resize:none;word-break:break-all;margin-bottom:12px;box-sizing:border-box;">' + emv + "</textarea>" +
      '  <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-bottom:16px;">' +
      '    <button type="button" class="dp-btn-copy-emv" style="background:#009688;color:#ffffff;border:none;border-radius:10px;padding:12px 22px;font-weight:700;font-size:14px;cursor:pointer;">Copiar Código PIX (EMV)</button>' +
      '    <button type="button" class="dp-btn-copy-key" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:10px;padding:12px 16px;font-weight:700;font-size:13px;cursor:pointer;">Copiar Chave PIX</button>' +
      "  </div>" +
      '  <div style="font-size:12px;color:#64748b;background:#f8fafc;border-radius:8px;padding:10px 12px;text-align:left;">' +
      '    <div><strong>Chave Aleatória:</strong> <span style="font-family:monospace;word-break:break-all;">' + PIX_KEY + "</span></div>" +
      '    <div style="margin-top:4px;">Após o pagamento, envie o comprovante no nosso <a href="/support" style="color:#0088cc;font-weight:700;">Suporte Oficial (@yuminnk)</a> para liberação imediata.</div>' +
      "  </div>" +
      "</div>";

    var canvas = container.querySelector(".dp-pix-qr");
    if (canvas) QR.renderToCanvas(canvas, emv, 220);

    var btnEdit = container.querySelector(".dp-btn-edit-addr");
    if (btnEdit) {
      btnEdit.addEventListener("click", function () {
        renderAddressStep(container, amount);
      });
    }

    var btnEmv = container.querySelector(".dp-btn-copy-emv");
    if (btnEmv) {
      btnEmv.addEventListener("click", function () {
        copyText(emv, btnEmv, "Copiar Código PIX (EMV)");
      });
    }
    var btnKey = container.querySelector(".dp-btn-copy-key");
    if (btnKey) {
      btnKey.addEventListener("click", function () {
        copyText(PIX_KEY, btnKey, "Copiar Chave PIX");
      });
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  5. Product Page Integration                                               */
  /* -------------------------------------------------------------------------- */
  function openPixModal(amount, productName) {
    var existing = document.getElementById("dp-pix-modal");
    if (existing) existing.remove();

    var overlay = document.createElement("div");
    overlay.id = "dp-pix-modal";
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;";

    var box = document.createElement("div");
    box.style.cssText = "position:relative;width:100%;max-width:540px;";

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.innerHTML = "&times;";
    closeBtn.style.cssText =
      "position:absolute;top:28px;right:16px;z-index:2;width:34px;height:34px;border-radius:50%;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-size:22px;line-height:1;cursor:pointer;";
    closeBtn.addEventListener("click", function () { overlay.remove(); });

    var panelHost = document.createElement("div");
    box.appendChild(closeBtn);
    box.appendChild(panelHost);
    overlay.appendChild(box);
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) overlay.remove();
    });
    document.body.appendChild(overlay);

    renderAddressStep(panelHost, amount);

    if (productName) {
      var note = document.createElement("div");
      note.style.cssText = "text-align:center;margin-top:-10px;margin-bottom:10px;";
      note.innerHTML =
        '<a href="/cart" style="display:inline-block;color:#ffffff;font-size:13px;font-weight:600;text-decoration:underline;">Ver carrinho completo</a>';
      box.appendChild(note);
    }
  }

  function initProductPage() {
    var form = document.getElementById("product-form");
    if (!form) return;

    var priceEl = form.querySelector('[data-field="base-price"]');
    var totalEl = form.querySelector('[data-field="total-price-fiat"]');
    var qtyInput = form.querySelector('input[name="qty"]');
    var submitBtn = form.querySelector(".cart-add");

    if (submitBtn) {
      submitBtn.removeAttribute("disabled");
      submitBtn.innerHTML = PIX_ICON_SVG + ' <span style="margin-left:6px;">Pagar com PIX</span>';
    }

    function getCurrentTotal() {
      var t = parseBRL(totalEl ? totalEl.textContent : "");
      if (t > 0) return t;
      var base = parseBRL(priceEl ? priceEl.textContent : "");
      var qty = Math.max(1, parseInt(qtyInput && qtyInput.value ? qtyInput.value : "1", 10) || 1);
      return base * qty;
    }

    // Intercept submit in capture phase so it overrides any legacy redirect to /auth
    form.addEventListener(
      "submit",
      function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();

        var total = getCurrentTotal();
        var qty = Math.max(1, parseInt(qtyInput && qtyInput.value ? qtyInput.value : "1", 10) || 1);
        var base = parseBRL(priceEl ? priceEl.textContent : "");
        var h1 = document.querySelector("h1");
        var name = h1 ? h1.textContent.trim() : document.title;
        var imgEl = document.querySelector(".product-image img, .product-gallery img");
        var img = imgEl ? imgEl.getAttribute("src") : "/assets/images/logo_tm.png?v=2";

        var shipExtra = 0;
        var shipLabel = "Entrega padrão";
        form.querySelectorAll('input[type="radio"]:checked').forEach(function (r) {
          var lbl = form.querySelector('label[for="' + r.id + '"]');
          if (lbl && lbl.textContent.indexOf("Entrega") !== -1 || (lbl && lbl.textContent.indexOf("Armário") !== -1)) {
            shipLabel = lbl.textContent.trim();
            if (lbl.textContent.indexOf("+R$") !== -1) {
              shipExtra = parseBRL(lbl.textContent.split("+R$")[1]);
            }
          }
        });

        addToCart({
          id: window.location.pathname,
          name: name,
          image: img,
          unitPrice: base || total / qty,
          shipExtra: shipExtra,
          shipLabel: shipLabel,
          qty: qty,
        });

        window.location.href = "/cart";
      },
      true
    );
  }

  /* -------------------------------------------------------------------------- */
  /*  6. Cart / Checkout Page Integration (/cart)                               */
  /* -------------------------------------------------------------------------- */
  function initCartPage() {
    var cartFull = document.getElementById("cart-full");
    if (!cartFull) return;

    function renderCart() {
      var items = loadCart();
      if (!items.length) {
        cartFull.innerHTML =
          '<div class="row align-items-center"><div class="col tx-center pt-5 pb-5">' +
          '<p class="muted">Seu carrinho está vazio. <a href="/" style="color:#009688;font-weight:700;">Voltar para a loja</a>.</p>' +
          "</div></div>";
        var oldPix = document.getElementById("dp-cart-pix-host");
        if (oldPix) oldPix.innerHTML = "";
        return;
      }

      var grandTotal = 0;
      var html = "";
      items.forEach(function (item, idx) {
        var lineTotal = item.unitPrice * item.qty + (item.shipExtra || 0);
        grandTotal += lineTotal;
        html +=
          '<div class="row align-items-center py-3" style="border-bottom:1px solid #e5e7eb;">' +
          '  <div class="col-md-1 col-4"><img src="' + (item.image || "/assets/images/logo_tm.png?v=2") + '" style="width:56px;height:56px;object-fit:cover;border-radius:8px;"></div>' +
          '  <div class="col-md-3 col-8"><strong>' + item.name + '</strong><div style="font-size:12px;color:#64748b;">' + (item.shipLabel || "") + "</div></div>" +
          '  <div class="col-md-2 col-4 mt-2 mt-md-0">' + formatBRL(item.unitPrice) + "</div>" +
          '  <div class="col-md-2 col-4 mt-2 mt-md-0">' +
          '    <button type="button" class="dp-qty-dec" data-idx="' + idx + '" style="width:28px;height:28px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;cursor:pointer;">-</button>' +
          '    <span style="margin:0 10px;font-weight:700;">' + item.qty + "</span>" +
          '    <button type="button" class="dp-qty-inc" data-idx="' + idx + '" style="width:28px;height:28px;border:1px solid #cbd5e1;background:#fff;border-radius:6px;cursor:pointer;">+</button>' +
          "  </div>" +
          '  <div class="col-md-2 col-4 mt-2 mt-md-0" style="font-weight:800;color:#16a34a;">' + formatBRL(lineTotal) + "</div>" +
          '  <div class="col-md-2 col-12 text-right mt-2 mt-md-0"><button type="button" class="dp-item-rm" data-idx="' + idx + '" style="border:none;background:#fee2e2;color:#b91c1c;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;">Remover</button></div>' +
          "</div>";
      });

      cartFull.innerHTML = html;

      cartFull.querySelectorAll(".dp-qty-dec").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = parseInt(btn.getAttribute("data-idx"), 10);
          var c = loadCart();
          if (c[i]) {
            c[i].qty = Math.max(1, c[i].qty - 1);
            saveCart(c);
            renderCart();
          }
        });
      });
      cartFull.querySelectorAll(".dp-qty-inc").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = parseInt(btn.getAttribute("data-idx"), 10);
          var c = loadCart();
          if (c[i]) {
            c[i].qty = Math.min(20, c[i].qty + 1);
            saveCart(c);
            renderCart();
          }
        });
      });
      cartFull.querySelectorAll(".dp-item-rm").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = parseInt(btn.getAttribute("data-idx"), 10);
          var c = loadCart();
          c.splice(i, 1);
          saveCart(c);
          renderCart();
        });
      });

      var pixHost = document.getElementById("dp-cart-pix-host");
      if (!pixHost) {
        pixHost = document.createElement("div");
        pixHost.id = "dp-cart-pix-host";
        cartFull.parentNode.appendChild(pixHost);
      }
      renderAddressStep(pixHost, grandTotal);
    }

    renderCart();
  }

  /* -------------------------------------------------------------------------- */
  /*  7. Header Cart Badge + Boot + Expose for testing                          */
  /* -------------------------------------------------------------------------- */
  function updateCartBadge() {
    var inner = document.querySelector("header .cart-container .cart-inner");
    if (!inner) return;
    var items = loadCart();
    var total = 0;
    for (var i = 0; i < items.length; i++) total += items[i].qty || 1;
    var badge = inner.querySelector(".dp-cart-badge");
    if (total > 0) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "dp-cart-badge";
        badge.style.cssText =
          "display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#16a34a;color:#ffffff;font-size:11px;font-weight:800;margin-left:6px;line-height:1;";
        inner.appendChild(badge);
      }
      badge.textContent = String(total);
    } else if (badge) {
      badge.remove();
    }
  }

  function boot() {
    updateCartBadge();
    initProductPage();
    initCartPage();
  }

  if (typeof window !== "undefined") {
    window.DP_PIX = {
      PIX_KEY: PIX_KEY,
      buildPixEmv: buildPixEmv,
      crc16ccitt: crc16ccitt,
      encodeQr: QR.encode,
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  } else if (typeof module !== "undefined") {
    module.exports = { buildPixEmv: buildPixEmv, crc16ccitt: crc16ccitt, encodeQr: QR.encode };
  }
})();
