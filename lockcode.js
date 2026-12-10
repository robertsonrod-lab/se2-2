/* SE2-2 recipient lock codes. Shared by the form (index.html) and the recipient app (recipient.html).
   code = first 6 characters of HMAC-SHA256(secret, "<SHEET NO>|<ACTION>|<LOCK COUNT>"), each byte mapped onto a
   31-character alphabet with no look-alikes (no 0 O 1 I L). ACTION is FINALISE or REOPEN.
   BETA ONLY: the secret below ships inside public JavaScript, so this is a speed bump, not real security. */
(function () {
  "use strict";
  var SECRET = "SE2-2|beta-shared-secret|v1|skytraders-c212";
  var ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; /* 31 characters */

  /* Canonical sheet number: "VHA 2026-0001". Accepts vha2026-1, VHA 2026-0001, etc. */
  function canonSheetNo(s) {
    var t = String(s == null ? "" : s).toUpperCase().replace(/\s+/g, " ").trim();
    var m = t.match(/^(VH[A-Z])\s*(\d{4})\s*-\s*(\d{1,4})$/);
    if (m) return m[1] + " " + m[2] + "-" + ("0000" + m[3]).slice(-4);
    return t;
  }
  function isStandardSheetNo(s) { return /^VH[A-Z] \d{4}-\d{4}$/.test(canonSheetNo(s)); }

  /* ---- pure JS SHA-256 / HMAC fallback (used only where WebCrypto is unavailable, e.g. file://) ---- */
  var K = [], H0 = [];
  (function () {
    var primes = [], n = 2;
    while (primes.length < 64) {
      var isP = true;
      for (var i = 0; i < primes.length; i++) { if (n % primes[i] === 0) { isP = false; break; } }
      if (isP) primes.push(n);
      n++;
    }
    function frac(x) { return x - Math.floor(x); }
    for (var j = 0; j < 64; j++) K.push(Math.floor(frac(Math.pow(primes[j], 1 / 3)) * 4294967296) >>> 0);
    for (var k = 0; k < 8; k++) H0.push(Math.floor(frac(Math.sqrt(primes[k])) * 4294967296) >>> 0);
  })();
  function ror(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256(msg) {
    var h = H0.slice();
    var l = msg.length, padLen = ((l + 9 + 63) >> 6) << 6;
    var buf = new Uint8Array(padLen); buf.set(msg); buf[l] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor((l * 8) / 4294967296));
    dv.setUint32(padLen - 4, (l * 8) >>> 0);
    var w = new Uint32Array(64);
    for (var o = 0; o < padLen; o += 64) {
      var i;
      for (i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    var out = new Uint8Array(32), odv = new DataView(out.buffer);
    for (var q = 0; q < 8; q++) odv.setUint32(q * 4, h[q]);
    return out;
  }
  function hmacJs(key, msg) {
    if (key.length > 64) key = sha256(key);
    var ipad = new Uint8Array(64), opad = new Uint8Array(64);
    for (var i = 0; i < 64; i++) { var kb = i < key.length ? key[i] : 0; ipad[i] = kb ^ 0x36; opad[i] = kb ^ 0x5c; }
    var inner = new Uint8Array(64 + msg.length); inner.set(ipad); inner.set(msg, 64);
    var ih = sha256(inner);
    var outer = new Uint8Array(64 + 32); outer.set(opad); outer.set(ih, 64);
    return sha256(outer);
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  function hmac(keyStr, msgStr) {
    var key = utf8(keyStr), msg = utf8(msgStr);
    var subtle = window.crypto && window.crypto.subtle;
    if (subtle) {
      return subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
        .then(function (k) { return subtle.sign("HMAC", k, msg); })
        .then(function (sig) { return new Uint8Array(sig); })
        .catch(function () { return hmacJs(key, msg); });
    }
    return Promise.resolve(hmacJs(key, msg));
  }

  /* action: "FINALISE" or "REOPEN"; count: number of accept/re-open events the sheet already has. */
  function lockCode(sheetNo, action, count) {
    var msg = canonSheetNo(sheetNo) + "|" + String(action).toUpperCase() + "|" + (parseInt(count, 10) || 0);
    return hmac(SECRET, msg).then(function (sig) {
      var out = "";
      for (var i = 0; i < 6; i++) out += ALPHABET.charAt(sig[i] % ALPHABET.length);
      return out;
    });
  }
  /* Codes are typed by hand: tolerate spaces, dashes and lower case. */
  function cleanCode(s) {
    return String(s == null ? "" : s).toUpperCase().replace(/[\s-]/g, "");
  }
  /* Finalise happens at an even lock count (0, 2, 4...), Re-open at an odd one. */
  function actionForCount(count) { return (parseInt(count, 10) || 0) % 2 === 0 ? "FINALISE" : "REOPEN"; }

  window.SE22Lock = {
    canonSheetNo: canonSheetNo, isStandardSheetNo: isStandardSheetNo, lockCode: lockCode,
    cleanCode: cleanCode, actionForCount: actionForCount, ALPHABET: ALPHABET,
    _sha256: sha256, _hmacJs: hmacJs, _hmacRaw: hmac, SECRET_HINT: "beta shared secret (public)"
  };
})();
