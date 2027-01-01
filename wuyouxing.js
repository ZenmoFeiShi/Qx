//2027/01/01
/*
@Name：无忧行签到与每日任务
@Author：TG@ZenMoFiShi
@Version：1.0.0
@Desc：无忧行 App（JegoTrip 8.9.8）每日签到、浏览/点赞/评论任务与待领奖励领取，自动获取 CK 并支持密码凭据自动重登与 autoLogin 保活（开启重写和 MitM 后打开无忧行 App「我的」或任务中心一次即可捕获）
[rewrite_local]
^https:\/\/app3\.jegotrip\.com\.cn\/api\/userCenter\/v3\/signIn(\?.*)?$ url script-request-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/wuyouxing.js?v=1.0.0
^https:\/\/app3?\.jegotrip\.com\.cn\/.* url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/wuyouxing.js?v=1.0.0

[task_local]
37 7 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/wuyouxing.js?v=1.0.0, tag=无忧行, enabled=true

[mitm]
hostname = app.jegotrip.com.cn, app3.jegotrip.com.cn
*/
function utf8Bytes(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      var c2 = s.charCodeAt(++i);
      var u = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
      out.push(0xf0 | (u >> 18), 0x80 | ((u >> 12) & 0x3f), 0x80 | ((u >> 6) & 0x3f), 0x80 | (u & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return out;
}

function utf8FromBytes(b) {
  var s = '', i = 0;
  while (i < b.length) {
    var c = b[i++];
    if (c < 0x80) {
      s += String.fromCharCode(c);
    } else if ((c & 0xe0) === 0xc0 && i < b.length) {
      s += String.fromCharCode(((c & 0x1f) << 6) | (b[i++] & 0x3f));
    } else if ((c & 0xf0) === 0xe0 && i + 1 < b.length) {
      s += String.fromCharCode(((c & 0x0f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f));
    } else if ((c & 0xf8) === 0xf0 && i + 2 < b.length) {
      var u = ((c & 7) << 18) | ((b[i++] & 0x3f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f);
      u -= 0x10000;
      s += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff));
    }
  }
  return s;
}

var B64CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64Encode(b) {
  var out = '', i = 0;
  while (i < b.length) {
    var c1 = b[i++], c2 = i < b.length ? b[i++] : -1, c3 = i < b.length ? b[i++] : -1;
    out += B64CH[c1 >> 2];
    out += B64CH[((c1 & 3) << 4) | (c2 >= 0 ? (c2 >> 4) : 0)];
    out += c2 < 0 ? '=' : B64CH[((c2 & 15) << 2) | (c3 >= 0 ? (c3 >> 6) : 0)];
    out += c3 < 0 ? '=' : B64CH[c3 & 63];
  }
  return out;
}

function b64Decode(str) {
  var clean = String(str || '').replace(/[\r\n\t ]/g, '').replace(/-/g, '+').replace(/_/g, '/');
  var out = [], i = 0;
  while (i < clean.length) {
    var v1 = B64CH.indexOf(clean[i++]);
    var v2 = i < clean.length ? B64CH.indexOf(clean[i++]) : -1;
    var ch3 = i < clean.length ? clean[i++] : '=';
    var ch4 = i < clean.length ? clean[i++] : '=';
    var v3 = ch3 === '=' ? -1 : B64CH.indexOf(ch3);
    var v4 = ch4 === '=' ? -1 : B64CH.indexOf(ch4);
    if (v1 < 0 || v2 < 0) break;
    out.push((v1 << 2) | (v2 >> 4));
    if (v3 >= 0) out.push(((v2 & 15) << 4) | (v3 >> 2));
    if (v4 >= 0 && v3 >= 0) out.push(((v3 & 3) << 6) | v4);
  }
  return out;
}

function md5Hex(input) {
  var msg = Array.isArray(input) ? input.slice() : utf8Bytes(String(input));
  var bitLen = msg.length * 8;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  var lo = bitLen >>> 0;
  var hi = Math.floor(bitLen / 4294967296) >>> 0;
  for (var q1 = 0; q1 < 4; q1++) { msg.push((lo >>> (8 * q1)) & 255); }
  for (var q2 = 0; q2 < 4; q2++) { msg.push((hi >>> (8 * q2)) & 255); }

  var S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  var K = [];
  for (var k = 0; k < 64; k++) K[k] = Math.floor(Math.abs(Math.sin(k + 1)) * 4294967296);
  var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;

  for (var off = 0; off < msg.length; off += 64) {
    var M = [];
    for (var j = 0; j < 16; j++) {
      var p = off + j * 4;
      M[j] = (msg[p] | (msg[p+1] << 8) | (msg[p+2] << 16) | (msg[p+3] << 24)) >>> 0;
    }
    var A = a0, B = b0, C = c0, D = d0;
    for (var i = 0; i < 64; i++) {
      var F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) | 0;
      A = D;
      D = C;
      C = B;
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) | 0;
    }
    a0 = (a0 + A) | 0;
    b0 = (b0 + B) | 0;
    c0 = (c0 + C) | 0;
    d0 = (d0 + D) | 0;
  }
  var out = '';
  var words = [a0, b0, c0, d0];
  for (var w = 0; w < 4; w++) {
    for (var b = 0; b < 4; b++) {
      var v = (words[w] >>> (b * 8)) & 255;
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
  }
  return out;
}

function sha1Hex(bytes) {
  var msg = bytes.slice();
  var bitLen = msg.length * 8;
  var hi = Math.floor(bitLen / 4294967296) >>> 0;
  var lo = bitLen >>> 0;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  msg.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  msg.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  var h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  for (var off = 0; off < msg.length; off += 64) {
    var w = new Array(80);
    for (var t = 0; t < 16; t++) {
      var p = off + t * 4;
      w[t] = ((msg[p] << 24) | (msg[p+1] << 16) | (msg[p+2] << 8) | msg[p+3]) >>> 0;
    }
    for (t = 16; t < 80; t++) {
      var v = w[t-3] ^ w[t-8] ^ w[t-14] ^ w[t-16];
      w[t] = ((v << 1) | (v >>> 31)) >>> 0;
    }
    var a = h0, b = h1, c = h2, d = h3, e = h4;
    for (t = 0; t < 80; t++) {
      var f, k;
      if (t < 20) { f = (b & c) | ((~b) & d); k = 0x5a827999; }
      else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
      else { f = b ^ c ^ d; k = 0xca62c1d6; }
      var tmp = (((a << 5) | (a >>> 27)) + f + e + k + w[t]) | 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = tmp;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  var hex = '';
  [h0, h1, h2, h3, h4].forEach(function (x) {
    var s = (x >>> 0).toString(16);
    hex += '00000000'.slice(0, 8 - s.length) + s;
  });
  return hex;
}

var AES_SBOX = null, AES_INV = null, AES_RCON = null;
function initAesTables() {
  if (AES_SBOX) return;
  var sbox = new Array(256), inv = new Array(256);
  function gmul(a, b) {
    var r = 0;
    for (var i = 0; i < 8; i++) {
      if (b & 1) r ^= a;
      var hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1b;
      b >>= 1;
    }
    return r;
  }
  function rotl8(x, s) { return ((x << s) | (x >> (8 - s))) & 0xff; }
  for (var i = 0; i < 256; i++) {
    var x = 0;
    if (i !== 0) {
      for (var y = 1; y < 256; y++) { if (gmul(i, y) === 1) { x = y; break; } }
    }
    var s = (x ^ rotl8(x, 1) ^ rotl8(x, 2) ^ rotl8(x, 3) ^ rotl8(x, 4) ^ 0x63) & 0xff;
    sbox[i] = s;
    inv[s] = i;
  }
  AES_SBOX = sbox;
  AES_INV = inv;
  AES_RCON = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
}

function aesExpandKey(key) {
  initAesTables();
  var w = new Array(176);
  for (var i = 0; i < 16; i++) w[i] = key[i];
  for (var word = 4; word < 44; word++) {
    var pos = word * 4, prev = pos - 4;
    var t0 = w[prev], t1 = w[prev+1], t2 = w[prev+2], t3 = w[prev+3];
    if (word % 4 === 0) {
      var x0 = AES_SBOX[t1] ^ AES_RCON[word / 4];
      var x1 = AES_SBOX[t2], x2 = AES_SBOX[t3], x3 = AES_SBOX[t0];
      t0 = x0; t1 = x1; t2 = x2; t3 = x3;
    }
    w[pos] = w[pos - 16] ^ t0;
    w[pos+1] = w[pos - 15] ^ t1;
    w[pos+2] = w[pos - 14] ^ t2;
    w[pos+3] = w[pos - 13] ^ t3;
  }
  return w;
}

function gmulFast(a, b) {
  var r = 0;
  for (var i = 0; i < 8; i++) {
    if (b & 1) r ^= a;
    var hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return r;
}

function aesEncryptBlock(b, w) {
  var s = [];
  for (var i = 0; i < 16; i++) s[i] = b[i] ^ w[i];
  for (var round = 1; round <= 10; round++) {
    for (i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
    var t;
    t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; var t2 = s[6]; s[2] = s[10]; s[6] = s[14]; s[10] = t; s[14] = t2;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    if (round < 10) {
      for (var c = 0; c < 16; c += 4) {
        var a0 = s[c], a1 = s[c+1], a2 = s[c+2], a3 = s[c+3];
        var sum = a0 ^ a1 ^ a2 ^ a3;
        s[c] = a0 ^ sum ^ gmulFast(a0 ^ a1, 2);
        s[c+1] = a1 ^ sum ^ gmulFast(a1 ^ a2, 2);
        s[c+2] = a2 ^ sum ^ gmulFast(a2 ^ a3, 2);
        s[c+3] = a3 ^ sum ^ gmulFast(a3 ^ a0, 2);
      }
    }
    var rk = round * 16;
    for (i = 0; i < 16; i++) s[i] ^= w[rk + i];
  }
  return s;
}

function aesDecryptBlock(b, w) {
  var s = [];
  for (var i = 0; i < 16; i++) s[i] = b[i] ^ w[160 + i];
  for (var round = 9; round >= 0; round--) {
    var t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[2]; var t2 = s[6]; s[2] = s[10]; s[6] = s[14]; s[10] = t; s[14] = t2;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
    for (var i = 0; i < 16; i++) s[i] = AES_INV[s[i]];
    var rk = round * 16;
    for (i = 0; i < 16; i++) s[i] ^= w[rk + i];
    if (round > 0) {
      for (var c = 0; c < 16; c += 4) {
        var a0 = s[c], a1 = s[c+1], a2 = s[c+2], a3 = s[c+3];
        s[c] = gmulFast(a0,14) ^ gmulFast(a1,11) ^ gmulFast(a2,13) ^ gmulFast(a3,9);
        s[c+1] = gmulFast(a0,9) ^ gmulFast(a1,14) ^ gmulFast(a2,11) ^ gmulFast(a3,13);
        s[c+2] = gmulFast(a0,13) ^ gmulFast(a1,9) ^ gmulFast(a2,14) ^ gmulFast(a3,11);
        s[c+3] = gmulFast(a0,11) ^ gmulFast(a1,13) ^ gmulFast(a2,9) ^ gmulFast(a3,14);
      }
    }
  }
  return s;
}

function aes128EcbEncrypt(plain, key) {
  initAesTables();
  var w = aesExpandKey(key);
  var data = plain.slice();
  var pad = 16 - (data.length % 16);
  for (var i = 0; i < pad; i++) data.push(pad);
  var out = [];
  for (var off = 0; off < data.length; off += 16) {
    out = out.concat(aesEncryptBlock(data.slice(off, off + 16), w));
  }
  return out;
}

function aes128EcbDecrypt(cipher, key) {
  initAesTables();
  var w = aesExpandKey(key);
  var out = [];
  for (var off = 0; off < cipher.length; off += 16) {
    if (off + 16 > cipher.length) break;
    out = out.concat(aesDecryptBlock(cipher.slice(off, off + 16), w));
  }
  if (!out.length) return out;
  var pad = out[out.length - 1];
  if (pad < 1 || pad > 16) return out;
  for (var i = 0; i < pad; i++) {
    if (out[out.length - 1 - i] !== pad) return out;
  }
  return out.slice(0, out.length - pad);
}

function asciiBytes(s) {
  var b = [];
  for (var i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0xff);
  return b;
}

function jegoSign(ts) {
  var raw = asciiBytes('jt97&^%!');
  var salt = [];
  for (var i = 0; i < 8; i++) salt.push((raw[i] + i) & 0xff);
  var tb = new Array(8);
  var v = Math.floor(ts);
  for (var k = 7; k >= 0; k--) { tb[k] = v % 256; v = Math.floor(v / 256); }
  return sha1Hex(salt.concat(tb));
}

function nativeTs() {
  return Math.floor((Date.now() / 1000 + 28800) * 1000);
}

function h5Key(salt) {
  return md5Hex('93EFE107DDE6DE51' + salt).toLowerCase().slice(8, 24);
}

function h5Encrypt(obj) {
  var salt = String(Date.now()) + String(Math.floor(900 * Math.random() + 100));
  var key = h5Key(salt);
  var sec = b64Encode(utf8Bytes('online_jego_h5;' + salt + ';01'));
  var body = b64Encode(aes128EcbEncrypt(utf8Bytes(JSON.stringify(obj)), asciiBytes(key)));
  return { sec: sec, body: body };
}

function h5Decrypt(sec, bodyB64) {
  var plainSec = utf8FromBytes(b64Decode(sec));
  var parts = plainSec.split(';');
  if (parts.length < 2) return null;
  var key = h5Key(parts[1]);
  var dec = utf8FromBytes(aes128EcbDecrypt(b64Decode(bodyB64), asciiBytes(key)));
  try { return JSON.parse(dec); } catch (e) { return dec; }
}

var STORE_KEY = 'wuyouxing_qx_state_v1';
var APP_NAME = '无忧行';
var DEFAULT_UA = 'Roam/2026112701 CFNetwork/3896.200.61 Darwin/27.2.0';
var COMMENT_POOL = [
  '内容很实用，感谢分享！',
  '写得很好，学到了不少，收藏备用！',
  '风景真美，攻略很详细，感谢整理！',
  '很实用，正计划去，感谢楼主分享！',
  '感谢分享，已收藏慢慢看！'
];

var finished = false;
function finishOnce(result) {
  if (finished) return;
  finished = true;
  try {
    if (result === undefined) $done();
    else $done(result);
  } catch (e) {}
}

function sanitize(s) {
  var t = String(s === undefined || s === null ? '' : s);
  t = t.replace(/\b1\d{10}\b/g, function (m) { return m.slice(0, 3) + '****' + m.slice(7); });
  t = t.replace(/([?&]token=)[0-9a-zA-Z]+/gi, '$1<masked>');
  t = t.replace(/\b[0-9a-f]{32}\b/gi, '<32hex>');
  return t;
}

function notifyUnified(title, subtitle, body, traceText) {
  var t = sanitize(title), s = sanitize(subtitle), b = sanitize(body);
  var tr = traceText ? ('\n' + sanitize(traceText)) : '';
  try { console.log(t + ' | ' + s + '\n' + b + tr); } catch (e) {}
  try { $notify(t, s, b); } catch (e) {}
}

function loadState() {
  try {
    var raw = $prefs.valueForKey(STORE_KEY);
    if (!raw) return {};
    var o = JSON.parse(raw);
    return (o && typeof o === 'object') ? o : {};
  } catch (e) { return {}; }
}

function saveState(st) {
  try { return $prefs.setValueForKey(JSON.stringify(st || {}), STORE_KEY); }
  catch (e) { return false; }
}

function getParams() {
  var out = {};
  try {
    var v = $environment && $environment.variables;
    if (v && typeof v === 'object') {
      Object.keys(v).forEach(function (k) { out[k] = String(v[k]); });
    }
    var sp = ($environment && $environment.sourcePath) ? String($environment.sourcePath) : '';
    var h = sp.indexOf('#');
    if (h >= 0) {
      sp.slice(h + 1).split('&').forEach(function (pair) {
        if (!pair) return;
        var idx = pair.indexOf('=');
        var k = idx >= 0 ? pair.slice(0, idx) : pair;
        var val = idx >= 0 ? pair.slice(idx + 1) : '';
        try { k = decodeURIComponent(k); val = decodeURIComponent(val); } catch (e) {}
        if (!(k in out)) out[k] = val;
      });
    }
  } catch (e) {}
  return out;
}

function todayBj() {
  var d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

function sleepMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function nativeKey(salt) {
  return md5Hex('03F0B33929245A16' + salt).toLowerCase().slice(8, 24);
}

function randomDigits(n) {
  var s = '';
  for (var i = 0; i < n; i++) s += String(Math.floor(Math.random() * 10));
  return s;
}

function nativeEncrypt(obj) {
  var salt = String(Math.floor(Date.now() / 1000 + 28800)) + randomDigits(6);
  var key = nativeKey(salt);
  return {
    sec: b64Encode(utf8Bytes('online_jego_app;' + salt + ';01')),
    body: b64Encode(aes128EcbEncrypt(utf8Bytes(JSON.stringify(obj)), asciiBytes(key)))
  };
}

function nativeDecrypt(sec, bodyB64) {
  var plainSec = utf8FromBytes(b64Decode(sec));
  var parts = plainSec.split(';');
  if (parts.length < 2 || !parts[1]) throw new Error('bad sec');
  var key = nativeKey(parts[1]);
  var dec = utf8FromBytes(aes128EcbDecrypt(b64Decode(bodyB64), asciiBytes(key)));
  try { return JSON.parse(dec); } catch (e) { return dec; }
}

function rawFetch(opts) {
  return new Promise(function (resolve) {
    $task.fetch(opts).then(function (resp) {
      var raw = (resp && resp.body) ? resp.body : '';
      var j = null;
      try { j = JSON.parse(raw); } catch (e) { j = null; }
      resolve({ http: resp ? resp.statusCode : -1, json: j, raw: raw });
    }, function (err) {
      resolve({ http: -1, json: null, raw: '', error: String(err && err.error !== undefined ? err.error : err) });
    });
  });
}

async function httpJson(opts, retryOnce) {
  var r = await rawFetch(opts);
  if (r.http === -1 && retryOnce !== false) {
    await sleepMs(1500);
    r = await rawFetch(opts);
  }
  return r;
}

async function callApp(path, plainObj, encrypt, token) {
  var url = 'https://app.jegotrip.com.cn' + path + '?token=' + encodeURIComponent(token || '') + '&lang=zh_CN';
  var body = encrypt ? h5Encrypt(plainObj || {}) : (plainObj || {});
  var r = await httpJson({
    url: url,
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'User-Agent': DEFAULT_UA },
    body: JSON.stringify(body),
    opts: { 'redirection': true, 'skip-cert-verify': false, 'auto-cookie': false }
  });
  return normalizeApiResp(r);
}

async function callApp3(path, plainObj, token, encryptNative, useNToken, nTokenVal) {
  var ts = nativeTs();
  var sign = jegoSign(ts);
  var q = '';
  if (useNToken) {
    q = '?n_token=' + encodeURIComponent(nTokenVal || '') + '&timestamp=' + ts + '&sign=' + sign + '&lang=zh_CN';
  } else if (token) {
    q = '?token=' + encodeURIComponent(token) + '&timestamp=' + ts + '&sign=' + sign + '&lang=zh_CN';
  } else {
    q = '?n_token=&timestamp=' + ts + '&sign=' + sign + '&lang=zh_CN';
  }
  var body = encryptNative ? nativeEncrypt(plainObj || {}) : (plainObj || {});
  var r = await httpJson({
    url: 'https://app3.jegotrip.com.cn' + path + q,
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'User-Agent': DEFAULT_UA },
    body: JSON.stringify(body),
    opts: { 'redirection': true, 'skip-cert-verify': true, 'auto-cookie': false }
  });
  return normalizeApiResp(r, encryptNative ? 'native' : 'h5');
}

function normalizeApiResp(r, decKind) {
  var out = { http: r.http, code: null, msg: '', body: null, error: r.error || null };
  var j = r.json;
  if (!j) {
    out.rawHead = (r.raw || '').slice(0, 120);
    return out;
  }
  out.code = j.code !== undefined && j.code !== null ? String(j.code) : null;
  out.msg = j.msg !== undefined && j.msg !== null ? String(j.msg) : '';
  var b = j.body;
  if (j.sec && typeof j.body === 'string' && j.body.length > 0) {
    var secPrefix = '';
    try { secPrefix = utf8FromBytes(b64Decode(j.sec)); } catch (e0) {}
    var order = secPrefix.indexOf('online_jego_app') === 0 ? ['native', 'h5'] : (secPrefix.indexOf('online_jego_h5') === 0 ? ['h5', 'native'] : [decKind === 'native' ? 'native' : 'h5']);
    for (var di = 0; di < order.length; di++) {
      try {
        b = order[di] === 'native' ? nativeDecrypt(j.sec, j.body) : h5Decrypt(j.sec, j.body);
        if (b !== null && b !== undefined) break;
      } catch (e) {}
    }
  }
  out.body = b;
  if (j.secAuthInfo || (b && typeof b === 'object' && b.secAuthInfo)) out.hasSecAuth = true;
  return out;
}

function isTokenInvalidCode(code) {
  return String(code) === '429' || String(code) === '444';
}

function okCode(code) {
  return String(code) === '0' || String(code) === '200';
}

function handleCaptureHeader(reqUrl) {
  var st = loadState();
  var qIdx = reqUrl.indexOf('?');
  var pathOnly = qIdx >= 0 ? reqUrl.slice(0, qIdx) : reqUrl;
  if (/\/signIn|\/signInByCode|\/phoneCodeLogin|\/oneKeyLogin|\/ssoLogin|\/thirdOneKeyLogin/.test(pathOnly)) {
    finishOnce({});
    return;
  }
  var m = /[?&]token=([^&#]+)/.exec(reqUrl);
  var tk = m ? decodeURIComponent(m[1]) : '';
  if (!/^[0-9a-fA-F]{24,64}$/.test(tk)) {
    finishOnce({});
    return;
  }
  var hadToken = !!st.token;
  var prevToken = st.token;
  st.token = tk;
  st.tokenUpdatedAt = Date.now();
  var nm = /[?&]n_token=([^&#]+)/.exec(reqUrl);
  if (nm && nm[1] && nm[1] !== '(null)') {
    var nt = decodeURIComponent(nm[1]);
    if (/^[0-9a-fA-F]{16,64}$/.test(nt)) st.nToken = nt;
  }
  if (!hadToken) {
    st.ckNotified = true;
    saveState(st);
    notifyUnified(APP_NAME, 'CK 已获取', '已自动保存登录态，后续自动签到、任务与保活');
  } else {
    saveState(st);
  }
  finishOnce({});
}

function handleCaptureBody(url, bodyStr) {
  if (!bodyStr) { finishOnce({}); return; }
  try {
    var obj = JSON.parse(bodyStr);
    if (obj && obj.sec && obj.body && /\/api\/userCenter\/v3\/signIn(?:\?|$)/.test(url)) {
      var inner = nativeDecrypt(obj.sec, obj.body);
      if (inner && typeof inner === 'object') {
        var st = loadState();
        if (inner.loginName) st.loginName = String(inner.loginName);
        if (typeof inner.password === 'string' && /^[0-9a-fA-F]{32}$/.test(inner.password)) st.pwdMd5 = inner.password.toLowerCase();
        if (inner.countryCode !== undefined && inner.countryCode !== null) st.countryCode = String(inner.countryCode);
        st.site = inner.site !== undefined ? inner.site : 1;
        st.userType = inner.userType !== undefined ? inner.userType : 0;
        st.credUpdatedAt = Date.now();
        saveState(st);
      }
    }
  } catch (e) {}
  finishOnce({});
}

async function learnLoginNameFromUser(token) {
  try {
    var r = await callApp3('/api/service/user/v1/getUser', {}, token, true, false);
    if (r.http === 200 && okCode(r.code) && r.body && typeof r.body === 'object') {
      var st = loadState();
      var un = r.body.user_name ? String(r.body.user_name) : '';
      var mb = r.body.mobile ? String(r.body.mobile) : '';
      var cc = r.body.country_code ? String(r.body.country_code).replace(/^\+/, '') : '86';
      var loginName = mb || (un.indexOf('86') === 0 && un.length === 13 ? un.slice(2) : un);
      if (loginName) {
        st.loginName = loginName;
        if (cc) st.countryCode = cc;
        saveState(st);
      }
    }
  } catch (e) {}
}

async function refreshTokenByPwd(st) {
  if (!st.loginName || !st.pwdMd5) return { ok: false, reason: 'no_cred' };
  var inner = {
    loginName: String(st.loginName).replace(/\s+/g, ''),
    password: String(st.pwdMd5).toLowerCase(),
    site: st.site !== undefined ? st.site : 1,
    userType: st.userType !== undefined ? st.userType : 0
  };
  if (st.countryCode) inner.countryCode = String(st.countryCode).replace(/^\+/, '');
  var nt = st.nToken || '';
  var r = await callApp3('/api/userCenter/v3/signIn', inner, '', true, true, nt);
  if (r.http === 200 && okCode(r.code) && r.body && typeof r.body === 'object' && r.body.token) {
    st.token = String(r.body.token);
    st.tokenUpdatedAt = Date.now();
    st.lastRefreshAt = Date.now();
    st.lastRefreshStatus = 'ok';
    if (r.body.expiredAt) st.expiredAt = String(r.body.expiredAt);
    saveState(st);
    return { ok: true };
  }
  var msg = r.msg || '';
  if (r.body && typeof r.body === 'object') {
    if (r.body.msg) msg = r.body.msg;
    if (r.body.errMsg) msg = r.body.errMsg;
    if (r.body.secAuthInfo || r.hasSecAuth) msg = '触发安全二次验证';
  }
  st.lastRefreshStatus = 'fail';
  st.lastRefreshAt = Date.now();
  saveState(st);
  return { ok: false, reason: msg || ('code=' + r.code) };
}

async function keepAliveToken(token) {
  try {
    var r = await callApp3('/api/service/user/v1/autoLogin', {}, token, false, false);
    return { code: r.code, msg: r.msg, http: r.http };
  } catch (e) { return { code: null, error: String(e) }; }
}

function parseSignList(list) {
  var arr = Array.isArray(list) ? list.slice() : [];
  arr.sort(function (a, b) { return Number(a.completeNumber || 0) - Number(b.completeNumber || 0); });
  var continu = 0, target = null, signedToday = false;
  for (var i = 0; i < arr.length; i++) {
    var s = Number(arr[i].isSign);
    if (s === 1 || s === 3) {
      continu++;
      if (s === 3) { signedToday = true; break; }
      continue;
    }
    if (s === 2 || s === 4) { target = arr[i]; break; }
  }
  if (signedToday) continu = Math.max(continu, 0);
  return { arr: arr, target: target, signedToday: signedToday, continu: continu };
}

function pickRandom(arr, seed) {
  if (!arr.length) return '';
  var idx = Math.abs(Number(seed) || 0) % arr.length;
  return arr[idx];
}

function extractParam(url, key) {
  if (!url) return '';
  var m = new RegExp('[?&]' + key + '=([^&#]+)').exec(String(url));
  return m ? m[1] : '';
}

async function withTokenGuard(st, doCall, summary, label) {
  var r = await doCall(st.token);
  if (r && isTokenInvalidCode(r.code)) {
    summary.logs.push(label + ' 触发 token 失效（code=' + r.code + '），尝试刷新 CK');
    var rf = await refreshTokenByPwd(st);
    if (rf.ok) {
      summary.refreshed = true;
      summary.logs.push('已通过保存凭据自动刷新 CK');
      r = await doCall(st.token);
    } else {
      st.needAppLogin = true;
      saveState(st);
      return { __fatalToken: true, result: r, reason: rf.reason };
    }
  }
  return r;
}

async function doSign(st, summary) {
  var qs = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/sign/querySign', {}, false, tk); }, summary, '查询签到');
  if (qs.__fatalToken) { summary.aborted = true; summary.abortReason = qs.reason ? (qs.reason.reason || qs.reason || '') : ''; return { abort: true }; }
  if (qs.http !== 200 || !okCode(qs.code)) {
    summary.signLine = '签到查询失败：' + (qs.msg || qs.error || ('HTTP ' + qs.http));
    summary.logs.push(summary.signLine);
    return { abort: false };
  }
  var p = parseSignList(qs.body);
  if (p.signedToday || !p.target) {
    summary.signLine = '今日已签到（连续/周期第 ' + Math.max(p.continu, 1) + ' 天）';
    summary.logs.push(summary.signLine);
    return { abort: false };
  }
  var dayNum = p.target.completeNumber || (p.continu + 1);
  var rewardCoin = p.target.rewardCoin || '';
  var us = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/sign/userSign', { signConfigId: p.target.id }, true, tk); }, summary, '签到提交');
  if (us.__fatalToken) { summary.aborted = true; summary.abortReason = us.reason ? (us.reason.reason || us.reason || '') : ''; return { abort: true }; }
  summary.logs.push('userSign 返回 code=' + us.code + ' body=' + JSON.stringify(us.body));
  if (us.http === 200 && okCode(us.code)) {
    var b = (us.body && typeof us.body === 'object') ? us.body : {};
    if (b.bizCode !== undefined && Number(b.bizCode) !== 0) {
      if (Number(b.bizCode) === 88101) summary.signLine = '签到风控拦截：当前网络环境存在安全风险（88101）';
      else if (Number(b.bizCode) === 88001) summary.signLine = '签到需二次安全验证（88001），请进 App 任务中心操作一次';
      else summary.signLine = '签到未成功：' + (b.bizMsg || b.rpcMsg || ('bizCode=' + b.bizCode));
      summary.logs.push(summary.signLine);
      return { abort: false };
    }
    await sleepMs(800);
    var qs2 = await callApp('/api/service/v1/mission/sign/querySign', {}, false, st.token);
    var p2 = parseSignList(qs2 && qs2.body);
    if (p2.signedToday) {
      summary.signLine = '签到成功（第 ' + dayNum + ' 天' + (rewardCoin ? '，+' + rewardCoin + ' 无忧币' : '') + '）';
      var extra = [];
      if (b.rewardQuantity && b.rewardType) extra.push('额外奖励 ' + (b.rewardName || b.rewardType) + ' ×' + b.rewardQuantity);
      if (extra.length) summary.signLine += '，' + extra.join('；');
    } else {
      summary.signLine = '签到结果待确认（接口返回成功但状态未翻转）';
    }
  } else if (String(us.code) === '24005') {
    var ro = (us.body && us.body.riskOperate !== undefined) ? String(us.body.riskOperate) : '';
    summary.signLine = '签到触发风控：' + (ro === '2' ? '需绑定微信' : '需滑块验证') + '，请进 App 操作';
  } else {
    summary.signLine = '签到失败：' + (us.msg || (us.body && us.body.bizMsg) || us.error || ('HTTP ' + us.http));
  }
  summary.logs.push(summary.signLine);
  return { abort: false };
}

async function claimUnclaimed(st, summary) {
  try {
    var uq = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/task/unclaimed', {}, false, tk); }, summary, '查询待领奖励');
    if (uq.__fatalToken) return;
    var arr = Array.isArray(uq.body) ? uq.body : [];
    if (!arr.length) {
      summary.claimLine = '无待领取气泡奖励';
      return;
    }
    var claimed = 0;
    var all = await callApp('/api/service/v1/mission/task/receiveReward', {}, false, st.token);
    summary.logs.push('receiveReward 一键领取 code=' + all.code + ' msg=' + all.msg);
    if (all.http === 200 && okCode(all.code)) claimed += arr.length;
    await sleepMs(1200);
    var uq2 = await callApp('/api/service/v1/mission/task/unclaimed', {}, false, st.token);
    var rest = Array.isArray(uq2.body) ? uq2.body : [];
    for (var i = 0; i < rest.length && i < 10; i++) {
      var it = rest[i] || {};
      if (it.id === undefined && it.mongoId === undefined) continue;
      var rr = await callApp('/api/service/v1/mission/task/receiveReward', { rewardId: it.id, mongoId: it.mongoId }, false, st.token);
      summary.logs.push('逐个领取 rewardId=' + it.id + ' code=' + rr.code + ' msg=' + rr.msg);
      if (rr.http === 200 && okCode(rr.code)) claimed++;
      await sleepMs(1200);
    }
    summary.claimLine = claimed > 0 ? ('领取待领奖励完成（处理 ' + Math.min(arr.length, Math.max(claimed, 1)) + ' 项）') : ('有待领奖励 ' + arr.length + ' 项，领取返回失败');
  } catch (e) {
    summary.logs.push('领奖异常：' + String(e));
    summary.claimLine = '领奖异常已跳过';
  }
}

async function ensureTaskReceived(st, task, summary) {
  var name = task.taskName || ('任务' + task.id);
  var ca = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/task/checkAuth', { taskId: task.id, taskCode: task.taskCode }, true, tk); }, summary, name + ' checkAuth');
  if (ca.__fatalToken) return { abort: true, ok: false };
  if (ca.http !== 200 || !okCode(ca.code)) {
    return { ok: false, reason: name + ' 资格校验未通过（' + (ca.msg || ca.code) + '，可能需绑定微信或人工验证）' };
  }
  if (Number(task.status) === 0) {
    var rt = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/task/receiveTask', { taskId: task.id, taskType: task.taskType, eventCode: task.eventCode, restrictType: task.restrictType, taskCode: task.taskCode }, true, tk); }, summary, name + ' receiveTask');
    if (rt.__fatalToken) return { abort: true, ok: false };
    if (rt.http !== 200 || !okCode(rt.code)) {
      return { ok: false, reason: name + ' 领取任务失败（' + (rt.msg || rt.code) + '）' };
    }
    summary.logs.push(name + ' receiveTask 成功');
    await sleepMs(1200);
  }
  return { ok: true };
}

function getBalanceBody(r) {
  return (r && r.body && typeof r.body === 'object') ? r.body : {};
}

async function doTasks(st, params, summary) {
  var version = params.version || '898';
  var scopes = String(params.scope || 'daily').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var listApis = [];
  if (scopes.indexOf('daily') >= 0) listApis.push({ name: '每日任务', path: '/api/service/v1/mission/task/queryEveryDataTask' });
  if (scopes.indexOf('weal') >= 0) listApis.push({ name: '福利任务', path: '/api/service/v1/mission/task/queryWealTask' });
  if (scopes.indexOf('special') >= 0 || scopes.indexOf('specialtask') >= 0) listApis.push({ name: '推荐任务', path: '/api/service/v1/mission/task/querySpecialTask' });
  if (!listApis.length) listApis.push({ name: '每日任务', path: '/api/service/v1/mission/task/queryEveryDataTask' });

  var maxPraise = parseInt(params.maxPraise || '3', 10);
  if (!(maxPraise >= 1)) maxPraise = 3;
  if (maxPraise > 10) maxPraise = 10;

  var commentEnabled = !(params.comment === '0' || params.comment === 'false' || params.comment === 'no');
  var customComments = params.comments ? String(params.comments).split('|').filter(Boolean) : [];
  var today = todayBj();

  var commentLog = (st.commentLog && st.commentLog.date === today && Array.isArray(st.commentLog.ids)) ? st.commentLog : { date: today, ids: [] };
  var praiseLog = (st.praiseLog && st.praiseLog.date === today && typeof st.praiseLog.count === 'number') ? st.praiseLog : { date: today, count: 0 };
  st.commentLog = commentLog;
  st.praiseLog = praiseLog;
  saveState(st);

  var results = [];
  for (var li = 0; li < listApis.length; li++) {
    var lapi = listApis[li];
    var dl = await withTokenGuard(st, function (tk) { return callApp(lapi.path, { version: version }, false, tk); }, summary, '查询' + lapi.name);
    if (dl.__fatalToken) { summary.aborted = true; return { abort: true, lines: results }; }
    var tasks = Array.isArray(dl.body) ? dl.body : [];
    summary.logs.push(lapi.name + ' 返回 ' + tasks.length + ' 项');
    for (var ti = 0; ti < tasks.length; ti++) {
      var task = tasks[ti] || {};
      var name = task.taskName || ('任务' + task.id);
      var ec = String(task.eventCode || '');
      var stNum = Number(task.status);
      var cnt = Number(task.count || 0);
      var comp = Number(task.completeNumber || 1);
      if (stNum === 2 || (cnt >= comp && comp > 0 && stNum !== 1)) {
        results.push(name + '：已完成（' + cnt + '/' + comp + '）');
        continue;
      }
      if (stNum === 4) {
        results.push(name + '：名额已满，跳过');
        continue;
      }
      if (stNum === 3 || (stNum !== 0 && stNum !== 1)) {
        results.push(name + '：状态 ' + stNum + ' 暂不可执行，跳过');
        continue;
      }

      if (ec === '1015' || ec === '1016') {
        var pre = await ensureTaskReceived(st, task, summary);
        if (pre.abort) { summary.aborted = true; return { abort: true, lines: results }; }
        if (!pre.ok) { results.push(pre.reason); continue; }
        var et = ec === '1015' ? 3 : 4;
        var se = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/task/sendEvent', { eventType: et, remark: '' }, false, tk); }, summary, name + ' sendEvent');
        if (se.__fatalToken) { summary.aborted = true; return { abort: true, lines: results }; }
        summary.logs.push(name + ' sendEvent code=' + se.code + ' msg=' + se.msg);
        var cid = extractParam(task.url, 'contentId');
        if (cid) {
          var qd = await callApp3('/api/content/v1/pub/queryDetail', { contentId: cid, oldTargetType: '', osVersion: '8.3.4', errTip: false }, st.token, false, false);
          summary.logs.push(name + ' 浏览详情 queryDetail code=' + qd.code);
        }
        await sleepMs(4500);
        var chk = await callApp(lapi.path, { version: version }, false, st.token);
        var updated = findTaskById(chk.body, task.id);
        if (updated && (Number(updated.status) === 2 || Number(updated.count || 0) >= comp)) {
          results.push(name + '：已完成（' + (updated.count || comp) + '/' + comp + '）');
        } else {
          results.push(name + '：已上报浏览事件，当前进度 ' + (updated ? (updated.count || 0) : cnt) + '/' + comp + (se.msg ? '（' + se.msg + '）' : ''));
        }
      } else if (ec === '1001') {
        var preL = await ensureTaskReceived(st, task, summary);
        if (preL.abort) { summary.aborted = true; return { abort: true, lines: results }; }
        if (!preL.ok) { results.push(preL.reason); continue; }
        var candidates = [];
        var cidL = extractParam(task.url, 'contentId');
        var topicId = extractParam(task.url, 'topicId');
        if (cidL) {
          candidates.push({ id: cidL, targetType: 1 });
        } else if (topicId) {
          var tl = await callApp3('/api/socialcontact/v1/evaluate/getEvaluateByParams', { pageNum: 1, pageSize: 20, type: 1, isHot: 'true', topicId: topicId }, st.token, false, false);
          var items = tl.body && Array.isArray(tl.body.items) ? tl.body.items : [];
          for (var ii = 0; ii < items.length; ii++) {
            var itm = items[ii];
            if (itm && itm.id !== undefined) candidates.push({ id: String(itm.id), targetType: Number(itm.contentType) === 1 ? 1 : 6 });
          }
        }
        if (!candidates.length) {
          results.push(name + '：未获取到可点赞目标，跳过');
          continue;
        }
        var doneL = false, lastMsg = '';
        for (var ci = 0; ci < candidates.length && praiseLog.count < maxPraise; ci++) {
          var cand = candidates[ci];
          if (cand.targetType === 1) {
            var dq = await callApp3('/api/content/v1/pub/queryDetail', { contentId: cand.id, oldTargetType: '', osVersion: '8.3.4', errTip: false }, st.token, false, false);
            if (dq.body && Number(dq.body.likeUserStatus) === 1) {
              summary.logs.push(name + ' 目标 ' + cand.id + ' 已赞过，换下一个');
              continue;
            }
          }
          praiseLog.count++;
          st.praiseLog = praiseLog;
          saveState(st);
          var pr = await callApp3('/api/service/socialcontact/v1/comment/praise', { targetId: cand.id, targetType: cand.targetType, type: 0, source: 2, synDynamic: 0 }, st.token, false, false);
          lastMsg = pr.msg || ('code=' + pr.code);
          summary.logs.push(name + ' praise type=0 第' + praiseLog.count + '次 code=' + pr.code + ' msg=' + pr.msg);
          await sleepMs(2500);
          var chkL = await callApp(lapi.path, { version: version }, false, st.token);
          var upL = findTaskById(chkL.body, task.id);
          if (upL && (Number(upL.status) === 2 || Number(upL.count || 0) >= comp)) {
            doneL = true;
            results.push(name + '：已完成（' + (upL.count || comp) + '/' + comp + '）');
            break;
          }
        }
        if (!doneL) results.push(name + '：已执行点赞尝试但未确认达标' + (lastMsg ? '（' + lastMsg + '）' : '') + '，今日已用 ' + praiseLog.count + '/' + maxPraise + ' 次额度');
      } else if (ec === '1002') {
        var preC = await ensureTaskReceived(st, task, summary);
        if (preC.abort) { summary.aborted = true; return { abort: true, lines: results }; }
        if (!preC.ok) { results.push(preC.reason); continue; }
        var cidC = extractParam(task.url, 'contentId');
        if (!commentEnabled) {
          results.push(name + '：已领取任务，自动评论已关闭（#comment=0）');
        } else if (!cidC) {
          results.push(name + '：任务链接无 contentId，无法自动评论');
        } else if (commentLog.ids.indexOf(task.id) >= 0 || commentLog.ids.indexOf(String(task.id)) >= 0) {
          results.push(name + '：今日已提交过评论，待审核（T+1 发放奖励）');
        } else {
          await callApp3('/api/content/v1/pub/queryDetail', { contentId: cidC, oldTargetType: '', osVersion: '8.3.4', errTip: false }, st.token, false, false);
          var pool = customComments.length ? customComments : COMMENT_POOL;
          var dayNum = parseInt(todayBj().replace(/-/g, ''), 10) || 1;
          var text = pickRandom(pool, dayNum + Number(task.id || 0));
          var addR = await callApp3('/api/service/socialcontact/v1/comment/add', { targetId: String(cidC), targetType: 1, content: text, imgUrl: '', source: 2, parent: '', contentType: 1, parentCommentId: '', oldTargetType: '' }, st.token, false, false);
          summary.logs.push(name + ' comment/add code=' + addR.code + ' msg=' + addR.msg);
          if (addR.http === 200 && okCode(addR.code)) {
            commentLog.ids.push(task.id);
            st.commentLog = commentLog;
            saveState(st);
            results.push(name + '：评论已提交，待审核（T+1 发放奖励）');
          } else {
            results.push(name + '：评论提交失败（' + (addR.msg || addR.code) + '）');
          }
        }
      } else {
        results.push(name + '：暂不支持自动完成该事件类型（eventCode=' + ec + '）');
      }
      await sleepMs(1200);
    }
  }
  return { abort: false, lines: results };
}

function findTaskById(body, id) {
  if (!Array.isArray(body)) return null;
  for (var i = 0; i < body.length; i++) if (Number(body[i].id) === Number(id)) return body[i];
  return null;
}

async function runMainTask() {
  var t0 = Date.now();
  var params = getParams();
  var st = loadState();

  if (params.login) st.loginName = String(params.login);
  if (params.pwdmd5 && /^[0-9a-fA-F]{32}$/.test(params.pwdmd5)) st.pwdMd5 = params.pwdmd5.toLowerCase();
  if (params.pwd) st.pwdMd5 = md5Hex('20150727*' + String(params.pwd)).toLowerCase();
  if (params.login || params.pwd || params.pwdmd5) saveState(st);

  if (!st.token) {
    notifyUnified(APP_NAME, 'CK 未获取', '请打开无忧行 App 进入「我的/任务中心」（MitM 与重写需生效），脚本会自动抓取 CK；无需手动填 CK');
    return;
  }

  var summary = { logs: [], refreshed: false };
  summary.logs.push('开始执行，CK 更新时间=' + (st.tokenUpdatedAt ? new Date(Number(st.tokenUpdatedAt)).toISOString() : '未知'));

  var ka = await keepAliveToken(st.token);
  summary.logs.push('autoLogin 保活返回 code=' + ka.code + ' msg=' + (ka.msg || ''));

  var probe = await withTokenGuard(st, function (tk) { return callApp('/api/service/v1/mission/sign/querySign', {}, false, tk); }, summary, 'CK 有效性探测');
  if (probe.__fatalToken) {
    var rfReason = probe.reason ? String(probe.reason.reason || probe.reason) : '';
    notifyUnified(APP_NAME, 'CK 已失效', 'token 已过期且' + (st.loginName && st.pwdMd5 ? '自动重登未通过（' + rfReason + '）' : '尚未学习到密码凭据（非密码登录方式）') + '，请打开无忧行 App 登录/进入任务中心，QX 会自动更新 CK', summary.logs.join('\n'));
    return;
  }
  summary.logs.push('CK 探测通过，querySign code=' + probe.code);
  if (params.login && params.pwd) {
    summary.logs.push('已按 URL 参数生成加盐密码 MD5 凭据');
  }
  if (params.refresh !== '0' && st.loginName && st.pwdMd5 && (!st.lastRefreshAt || Date.now() - Number(st.lastRefreshAt) > 5 * 86400 * 1000)) {
    var stNow = loadState();
    var proRf = await refreshTokenByPwd(stNow);
    if (proRf.ok) { st.token = stNow.token; summary.refreshed = true; summary.logs.push('周期性主动刷新 CK 成功'); }
    else summary.logs.push('周期性主动刷新未成功，继续使用当前有效 token');
  }

  var bal0 = await callApp('/api/service/member/v1/expireRewardQuery', {}, false, st.token);
  var coin0 = getBalanceBody(bal0).tripcoins;
  if (typeof coin0 === 'number') summary.logs.push('开始无忧币=' + coin0);

  var signRes = await doSign(st, summary);
  var taskRes = { abort: false, lines: [] };
  if (!signRes.abort) taskRes = await doTasks(st, params, summary);

  if (!taskRes.abort) await claimUnclaimed(st, summary);

  var bal1 = await callApp('/api/service/member/v1/expireRewardQuery', {}, false, st.token);
  var coin1 = getBalanceBody(bal1).tripcoins;
  var lines = [];
  lines.push(summary.signLine || '签到未执行');
  if (taskRes.lines && taskRes.lines.length) lines = lines.concat(taskRes.lines);
  if (summary.claimLine) lines.push(summary.claimLine);
  if (typeof coin1 === 'number') {
    var delta = (typeof coin0 === 'number') ? (coin1 - coin0) : null;
    lines.push('无忧币余额：' + coin1 + (delta !== null ? '（本次' + (delta >= 0 ? '+' : '') + delta + '）' : ''));
  }
  if (summary.refreshed) lines.push('CK 已自动刷新');
  summary.logs.push(lines.join('；'));
  summary.logs.push('总耗时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  var detailStr = summary.logs.join('\n');
  notifyUnified(APP_NAME, (summary.aborted || taskRes.abort) ? '部分完成（CK 失效）' : '每日任务执行完成', lines.join('\n'), detailStr);
}


(function () {
  try {
    var url = (typeof $request !== 'undefined' && $request && $request.url) ? String($request.url) : '';
    if (url) {
      if (/\/api\/userCenter\/v3\/signIn(?:\?|$)/.test(url) && $request.body !== undefined) {
        handleCaptureBody(url, $request.body);
      } else {
        handleCaptureHeader(url);
      }
      return;
    }
    runMainTask().then(function () {
      finishOnce();
    }, function (err) {
      try { notifyUnified(APP_NAME, '执行异常', String(err && err.message || err)); } catch (e) {}
      finishOnce();
    });
  } catch (e) {
    try { notifyUnified(APP_NAME, '执行异常', String(e && e.message || e)); } catch (e2) {}
    finishOnce();
  }
})();
