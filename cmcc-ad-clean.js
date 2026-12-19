//2026/12/19
/*
@Name：中国移动 App 净化
@Author：TG@ZenMoFiShi
@Version：1.0.0
[rewrite_local]
^https:\/\/client\.app\.coc\.10086\.cn\/biz-orange\/(DN\/init\/getNavigation|DN\/bottomNavigationService\/getNavigationInfo|DN\/homePage\/getTopAreaList|DN\/multipleInterfaces\/aggregationData|DN\/myPageNew\/getMyPageNew|DN\/mypage\/getMyPageWaterFall|SHS\/codeTable\/getHomeCodeTableList|SHS\/codeTable\/getPointConfiqUration|DH\/toast\/august\/getToast|DH\/message_query\/index\/getLatestPushMsg|DH\/msg\/ph\/unReadTotal|DN\/searchWord\/getSearchWordInfo)(\?|$) url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/cmcc-ad-clean.js?v=1.0.0
^https:\/\/res\.app\.coc\.10086\.cn\/zmfs\/blank\.png url reject-img
^https:\/\/res\.app\.coc\.10086\.cn\/zmfs\/blank\.html url reject-200
^https?:\/\/client\.app\.coc\.10086\.cn\/biz-orange\/DN\/init\/startInit url reject

[MITM]
hostname = client.app.coc.10086.cn, res.app.coc.10086.cn
*/

var CM_KEYS = { "14": ["52595630684356316c5632354b59564a", "566a465351315a74566b517852546c51"], "2": ["47533756656c6b4a6c35495431757751", "39373931303237333431373131383139"] };
var CM_BLANK_IMG = "https://res.app.coc.10086.cn/zmfs/blank.png";
var CM_BLANK_URL = "https://res.app.coc.10086.cn/zmfs/blank.html";

function cmHex(s) {
  var o = new Uint8Array(s.length / 2);
  for (var i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16);
  return o;
}

var CM_AES = (function () {
  var S = new Uint8Array(256), I = new Uint8Array(256), d = new Uint8Array(256);
  var i, x = 0, xi = 0;
  for (i = 0; i < 256; i++) d[i] = i < 128 ? i << 1 : (i << 1) ^ 0x11b;
  for (i = 0; i < 256; i++) {
    var s = xi ^ (xi << 1) ^ (xi << 2) ^ (xi << 3) ^ (xi << 4);
    s = (s >>> 8) ^ (s & 255) ^ 0x63;
    S[x] = s;
    I[s] = x;
    var x2 = d[x], x4 = d[x2], x8 = d[x4];
    if (!x) { x = xi = 1; } else { x = x2 ^ d[d[d[x8 ^ x2]]]; xi ^= d[d[xi]]; }
  }
  var T = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  var U = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (i = 0; i < 256; i++) {
    var a = S[i], a2 = d[a], a3 = a2 ^ a;
    var t = ((a2 << 24) | (a << 16) | (a << 8) | a3) >>> 0;
    T[0][i] = t; T[1][i] = ((t >>> 8) | (t << 24)) >>> 0; T[2][i] = ((t >>> 16) | (t << 16)) >>> 0; T[3][i] = ((t >>> 24) | (t << 8)) >>> 0;
    var b = I[i], b2 = d[b], b4 = d[b2], b8 = d[b4];
    var m9 = b8 ^ b, mb = b8 ^ b2 ^ b, md = b8 ^ b4 ^ b, me = b8 ^ b4 ^ b2;
    var u = ((me << 24) | (m9 << 16) | (md << 8) | mb) >>> 0;
    U[0][i] = u; U[1][i] = ((u >>> 8) | (u << 24)) >>> 0; U[2][i] = ((u >>> 16) | (u << 16)) >>> 0; U[3][i] = ((u >>> 24) | (u << 8)) >>> 0;
  }
  function expand(k) {
    var w = new Uint32Array(44), r = 1;
    for (var n = 0; n < 4; n++) w[n] = ((k[n * 4] << 24) | (k[n * 4 + 1] << 16) | (k[n * 4 + 2] << 8) | k[n * 4 + 3]) >>> 0;
    for (n = 4; n < 44; n++) {
      var v = w[n - 1];
      if (n % 4 === 0) {
        v = ((S[(v >>> 16) & 255] << 24) | (S[(v >>> 8) & 255] << 16) | (S[v & 255] << 8) | S[v >>> 24]) ^ (r << 24);
        r = d[r] & 255;
      }
      w[n] = (w[n - 4] ^ v) >>> 0;
    }
    return w;
  }
  function invExpand(w) {
    var o = new Uint32Array(44);
    for (var r = 0; r <= 10; r++) {
      for (var c = 0; c < 4; c++) {
        var v = w[(10 - r) * 4 + c];
        o[r * 4 + c] = (r === 0 || r === 10) ? v : (U[0][S[v >>> 24]] ^ U[1][S[(v >>> 16) & 255]] ^ U[2][S[(v >>> 8) & 255]] ^ U[3][S[v & 255]]) >>> 0;
      }
    }
    return o;
  }
  function be(b, p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; }
  function put(b, p, v) { b[p] = v >>> 24; b[p + 1] = (v >>> 16) & 255; b[p + 2] = (v >>> 8) & 255; b[p + 3] = v & 255; }
  function encrypt(pt, key, iv) {
    var w = expand(key), pad = 16 - (pt.length % 16), n = pt.length + pad, out = new Uint8Array(n);
    out.set(pt);
    for (var i = pt.length; i < n; i++) out[i] = pad;
    var c0 = be(iv, 0), c1 = be(iv, 4), c2 = be(iv, 8), c3 = be(iv, 12);
    var T0 = T[0], T1 = T[1], T2 = T[2], T3 = T[3];
    for (var p = 0; p < n; p += 16) {
      var a = (be(out, p) ^ c0 ^ w[0]) >>> 0, b = (be(out, p + 4) ^ c1 ^ w[1]) >>> 0, c = (be(out, p + 8) ^ c2 ^ w[2]) >>> 0, e = (be(out, p + 12) ^ c3 ^ w[3]) >>> 0;
      var k = 4;
      for (var r = 1; r < 10; r++) {
        var a1 = T0[a >>> 24] ^ T1[(b >>> 16) & 255] ^ T2[(c >>> 8) & 255] ^ T3[e & 255] ^ w[k++];
        var b1 = T0[b >>> 24] ^ T1[(c >>> 16) & 255] ^ T2[(e >>> 8) & 255] ^ T3[a & 255] ^ w[k++];
        var c1x = T0[c >>> 24] ^ T1[(e >>> 16) & 255] ^ T2[(a >>> 8) & 255] ^ T3[b & 255] ^ w[k++];
        var e1 = T0[e >>> 24] ^ T1[(a >>> 16) & 255] ^ T2[(b >>> 8) & 255] ^ T3[c & 255] ^ w[k++];
        a = a1 >>> 0; b = b1 >>> 0; c = c1x >>> 0; e = e1 >>> 0;
      }
      c0 = (((S[a >>> 24] << 24) | (S[(b >>> 16) & 255] << 16) | (S[(c >>> 8) & 255] << 8) | S[e & 255]) ^ w[k++]) >>> 0;
      c1 = (((S[b >>> 24] << 24) | (S[(c >>> 16) & 255] << 16) | (S[(e >>> 8) & 255] << 8) | S[a & 255]) ^ w[k++]) >>> 0;
      c2 = (((S[c >>> 24] << 24) | (S[(e >>> 16) & 255] << 16) | (S[(a >>> 8) & 255] << 8) | S[b & 255]) ^ w[k++]) >>> 0;
      c3 = (((S[e >>> 24] << 24) | (S[(a >>> 16) & 255] << 16) | (S[(b >>> 8) & 255] << 8) | S[c & 255]) ^ w[k++]) >>> 0;
      put(out, p, c0); put(out, p + 4, c1); put(out, p + 8, c2); put(out, p + 12, c3);
    }
    return out;
  }
  function decrypt(ct, key, iv) {
    if (!ct.length || ct.length % 16) return null;
    var w = invExpand(expand(key)), out = new Uint8Array(ct.length);
    var c0 = be(iv, 0), c1 = be(iv, 4), c2 = be(iv, 8), c3 = be(iv, 12);
    var U0 = U[0], U1 = U[1], U2 = U[2], U3 = U[3];
    for (var p = 0; p < ct.length; p += 16) {
      var n0 = be(ct, p), n1 = be(ct, p + 4), n2 = be(ct, p + 8), n3 = be(ct, p + 12);
      var a = (n0 ^ w[0]) >>> 0, b = (n1 ^ w[1]) >>> 0, c = (n2 ^ w[2]) >>> 0, e = (n3 ^ w[3]) >>> 0;
      var k = 4;
      for (var r = 1; r < 10; r++) {
        var a1 = U0[a >>> 24] ^ U1[(e >>> 16) & 255] ^ U2[(c >>> 8) & 255] ^ U3[b & 255] ^ w[k++];
        var b1 = U0[b >>> 24] ^ U1[(a >>> 16) & 255] ^ U2[(e >>> 8) & 255] ^ U3[c & 255] ^ w[k++];
        var c1x = U0[c >>> 24] ^ U1[(b >>> 16) & 255] ^ U2[(a >>> 8) & 255] ^ U3[e & 255] ^ w[k++];
        var e1 = U0[e >>> 24] ^ U1[(c >>> 16) & 255] ^ U2[(b >>> 8) & 255] ^ U3[a & 255] ^ w[k++];
        a = a1 >>> 0; b = b1 >>> 0; c = c1x >>> 0; e = e1 >>> 0;
      }
      var o0 = ((I[a >>> 24] << 24) | (I[(e >>> 16) & 255] << 16) | (I[(c >>> 8) & 255] << 8) | I[b & 255]) ^ w[k++];
      var o1 = ((I[b >>> 24] << 24) | (I[(a >>> 16) & 255] << 16) | (I[(e >>> 8) & 255] << 8) | I[c & 255]) ^ w[k++];
      var o2 = ((I[c >>> 24] << 24) | (I[(b >>> 16) & 255] << 16) | (I[(a >>> 8) & 255] << 8) | I[e & 255]) ^ w[k++];
      var o3 = ((I[e >>> 24] << 24) | (I[(c >>> 16) & 255] << 16) | (I[(b >>> 8) & 255] << 8) | I[a & 255]) ^ w[k++];
      put(out, p, (o0 ^ c0) >>> 0); put(out, p + 4, (o1 ^ c1) >>> 0); put(out, p + 8, (o2 ^ c2) >>> 0); put(out, p + 12, (o3 ^ c3) >>> 0);
      c0 = n0; c1 = n1; c2 = n2; c3 = n3;
    }
    var pad = out[out.length - 1];
    if (pad < 1 || pad > 16) return null;
    for (var q = out.length - pad; q < out.length; q++) if (out[q] !== pad) return null;
    return out.subarray(0, out.length - pad);
  }
  return { encrypt: encrypt, decrypt: decrypt };
})();

var CM_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function cmB64Dec(s) {
  s = s.replace(/\s+/g, "");
  if (!s.length || s.length % 4 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(s)) return null;
  var map = cmB64Dec.m;
  if (!map) { map = cmB64Dec.m = new Uint8Array(256); for (var i = 0; i < 64; i++) map[CM_B64.charCodeAt(i)] = i; }
  var pad = s.charAt(s.length - 1) === "=" ? (s.charAt(s.length - 2) === "=" ? 2 : 1) : 0;
  var n = s.length / 4 * 3 - pad, o = new Uint8Array(n), p = 0;
  for (var j = 0; j < s.length; j += 4) {
    var v = (map[s.charCodeAt(j)] << 18) | (map[s.charCodeAt(j + 1)] << 12) | (map[s.charCodeAt(j + 2)] << 6) | map[s.charCodeAt(j + 3)];
    if (p < n) o[p++] = v >>> 16;
    if (p < n) o[p++] = (v >>> 8) & 255;
    if (p < n) o[p++] = v & 255;
  }
  return o;
}
function cmB64Enc(b) {
  var parts = [], cur = [], n = b.length;
  for (var i = 0; i < n; i += 3) {
    var a = b[i], c = i + 1 < n ? b[i + 1] : 0, e = i + 2 < n ? b[i + 2] : 0;
    cur.push(CM_B64.charAt(a >>> 2), CM_B64.charAt(((a & 3) << 4) | (c >>> 4)), i + 1 < n ? CM_B64.charAt(((c & 15) << 2) | (e >>> 6)) : "=", i + 2 < n ? CM_B64.charAt(e & 63) : "=");
    if (cur.length >= 8192) { parts.push(cur.join("")); cur = []; }
  }
  parts.push(cur.join(""));
  return parts.join("");
}
function cmUtf8Dec(b) {
  var parts = [], cur = [], i = 0, n = b.length;
  while (i < n) {
    var c = b[i++], u;
    if (c < 0x80) u = c;
    else if (c < 0xe0) u = ((c & 31) << 6) | (b[i++] & 63);
    else if (c < 0xf0) u = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else u = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    if (u > 0xffff) { u -= 0x10000; cur.push(0xd800 + (u >> 10), 0xdc00 + (u & 1023)); } else cur.push(u);
    if (cur.length >= 4096) { parts.push(String.fromCharCode.apply(null, cur)); cur = []; }
  }
  parts.push(String.fromCharCode.apply(null, cur));
  return parts.join("");
}
function cmUtf8Enc(s) {
  var n = s.length, o = new Uint8Array(n * 3), p = 0;
  for (var i = 0; i < n; i++) {
    var c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < n) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
    if (c < 0x80) o[p++] = c;
    else if (c < 0x800) { o[p++] = 0xc0 | (c >> 6); o[p++] = 0x80 | (c & 63); }
    else if (c < 0x10000) { o[p++] = 0xe0 | (c >> 12); o[p++] = 0x80 | ((c >> 6) & 63); o[p++] = 0x80 | (c & 63); }
    else { o[p++] = 0xf0 | (c >> 18); o[p++] = 0x80 | ((c >> 12) & 63); o[p++] = 0x80 | ((c >> 6) & 63); o[p++] = 0x80 | (c & 63); }
  }
  return o.subarray(0, p);
}
function cmMd5(str) {
  var b = cmUtf8Enc(str), n = b.length, words = ((n + 8) >>> 6) + 1, X = new Int32Array(words * 16), i;
  for (i = 0; i < n; i++) X[i >> 2] |= b[i] << ((i % 4) * 8);
  X[n >> 2] |= 0x80 << ((n % 4) * 8);
  X[words * 16 - 2] = n * 8;
  var K = cmMd5.K;
  if (!K) { K = cmMd5.K = new Int32Array(64); for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0; }
  var R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  var A = 0x67452301, B = 0xefcdab89 | 0, C = 0x98badcfe | 0, D = 0x10325476;
  for (var o = 0; o < X.length; o += 16) {
    var a = A, c1 = B, c = C, d = D;
    for (i = 0; i < 64; i++) {
      var f, g, q = i >> 4;
      if (q === 0) { f = (c1 & c) | (~c1 & d); g = i; }
      else if (q === 1) { f = (d & c1) | (~d & c); g = (5 * i + 1) % 16; }
      else if (q === 2) { f = c1 ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (c1 | ~d); g = (7 * i) % 16; }
      var s = R[q * 4 + (i % 4)], t = (a + f + K[i] + X[o + g]) | 0, tmp = d;
      d = c; c = c1; c1 = (c1 + ((t << s) | (t >>> (32 - s)))) | 0; a = tmp;
    }
    A = (A + a) | 0; B = (B + c1) | 0; C = (C + c) | 0; D = (D + d) | 0;
  }
  var out = "", arr = [A, B, C, D];
  for (i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var v = (arr[i] >>> (j * 8)) & 255; out += (v < 16 ? "0" : "") + v.toString(16); }
  return out;
}

function cmClearBubble(n) {
  n.bubble = "0"; n.bubbleShow = "0";
  n.bubbleText1 = ""; n.bubbleText2 = ""; n.bubbleText3 = ""; n.bubbleText4 = ""; n.bubbleText5 = "";
}
function cmTabs(list) {
  if (!Array.isArray(list)) return false;
  var out = [], changed = false;
  for (var i = 0; i < list.length; i++) {
    var n = list[i], ic = String(n && n.iconType);
    if (ic === "6" || ic === "7") { changed = true; continue; }
    if (ic === "3") {
      if (n.lingxiFlag !== "0" || n.lingxiPicture || n.lingxiPictureGlobal || n.bubble !== "0") changed = true;
      n.lingxiFlag = "0"; n.lingxiPicture = ""; n.lingxiPictureGlobal = "";
      cmClearBubble(n);
    } else if (ic === "2" || ic === "4") {
      if (n.imgSelected !== CM_BLANK_IMG) changed = true;
      n.navigationName = ""; n.navigationTitle = "";
      n.imgSelected = CM_BLANK_IMG; n.imgUnSelected = CM_BLANK_IMG;
      n.filePath = ""; n.mobileFileUrl = ""; n.uploadType = "";
      n.navigationType = "1"; n.nativeFunc = ""; n.sdkType = "";
      n.navigationUrl = CM_BLANK_URL; n.isSso = 0; n.ssoUrlAddr = ""; n.loginType = 0;
      cmClearBubble(n);
    } else {
      if (n.bubble !== "0" || n.bubbleShow !== "0") changed = true;
      cmClearBubble(n);
    }
    out.push(n);
  }
  list.length = 0;
  for (i = 0; i < out.length; i++) list.push(out[i]);
  return changed;
}
function cmNoCorner(o, depth) {
  if (!o || typeof o !== "object" || depth > 12) return;
  if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) cmNoCorner(o[i], depth + 1); return; }
  if (o.cornerIsShow === "1") {
    o.cornerIsShow = "2";
    if ("cornerMarkType" in o) o.cornerMarkType = "0";
    if ("cornerMarkShow" in o) o.cornerMarkShow = "0";
    if ("cornerMarkShowType" in o) o.cornerMarkShowType = "";
    if ("cornerMark" in o) o.cornerMark = "";
    if ("isCorner" in o) o.isCorner = "0";
  }
  for (var k in o) if (typeof o[k] === "object") cmNoCorner(o[k], depth + 1);
}

var CM_RULES = {
  "DN/init/getNavigation": function (b) {
    if (!b.bnavigationService || !Array.isArray(b.bnavigationService.navigationList)) return false;
    var c = cmTabs(b.bnavigationService.navigationList);
    if (b.labelList && Array.isArray(b.labelList.topTabList) && b.labelList.topTabList.length > 1) {
      b.labelList.topTabList = b.labelList.topTabList.slice(0, 1);
      c = true;
    }
    return c;
  },
  "DN/bottomNavigationService/getNavigationInfo": function (b) {
    if (!Array.isArray(b.configProvinceList)) return false;
    var c = false;
    for (var i = 0; i < b.configProvinceList.length; i++) if (cmTabs(b.configProvinceList[i].navigationList)) c = true;
    return c;
  },
  "DN/homePage/getTopAreaList": function (b) {
    if (!Array.isArray(b.areaList)) return false;
    var keep = b.areaList.filter(function (a) {
      return (a.moduleList || []).some(function (m) { return m.moduleId === "XBMB01" || m.moduleId === "XBZB01"; });
    });
    if (!keep.length) return false;
    var c = keep.length !== b.areaList.length || b.lastPage !== true;
    b.areaList = keep;
    b.lastPage = true;
    b.lastAreaId = keep[keep.length - 1].areaId;
    return c;
  },
  "DN/multipleInterfaces/aggregationData": function (b) {
    var c = false;
    ["popUpList", "drawerOpens"].forEach(function (k) {
      if (Array.isArray(b[k]) && b[k].length) { b[k] = []; c = true; }
    });
    ["systematicNotification", "englishPop", "esimPopup", "topPullSecond", "lingxiEpiphany", "cardPopup", "cardReminderPopup", "iopBridalGiftPopup", "iopBirthdayPopup", "userLocationPop", "clipboardPop"].forEach(function (k) {
      if (b[k] && typeof b[k] === "object" && Object.keys(b[k]).length) { b[k] = {}; c = true; }
    });
    var s = b.suspensionAdver;
    if (s && typeof s === "object") {
      ["pageList", "suspensionList", "liveSuspensionList", "lingXiPageList", "floatingWindow"].forEach(function (k) {
        if (Array.isArray(s[k]) && s[k].length) { s[k] = []; c = true; }
        else if (s[k] && typeof s[k] === "object" && !Array.isArray(s[k]) && Object.keys(s[k]).length) { s[k] = {}; c = true; }
      });
    }
    if (b.cardAdvers && Array.isArray(b.cardAdvers.dataList) && b.cardAdvers.dataList.length) { b.cardAdvers.dataList = []; c = true; }
    return c;
  },
  "DN/myPageNew/getMyPageNew": function (b) {
    if (!Array.isArray(b.areaList)) return false;
    var svc = function (a) { return /我的服务/.test(String(a.areaName)); };
    if (!b.areaList.some(svc)) return false;
    var before = JSON.stringify(b);
    b.areaList = b.areaList.filter(function (a) { return svc(a) || String(a.areaName) === "标题栏服务入口"; });
    if (Array.isArray(b.cubeList)) b.cubeList = b.cubeList.filter(svc);
    b.areaList.filter(svc).forEach(function (a) { cmNoCorner(a, 0); });
    (b.cubeList || []).forEach(function (a) { cmNoCorner(a, 0); });
    return JSON.stringify(b) !== before;
  },
  "SHS/codeTable/getHomeCodeTableList": function (b) {
    if (!Array.isArray(b)) return false;
    var c = false;
    b.forEach(function (i) { if (i && i.labe) { i.labe = null; i.labelState = "1"; c = true; } });
    return c;
  },
  "SHS/codeTable/getPointConfiqUration": function (b) {
    if (!b || !Array.isArray(b.myPageDatas)) return false;
    var c = false;
    b.myPageDatas.forEach(function (g) {
      (g || []).forEach(function (i) {
        if (i && (i.showCornerMark || i.cornerMark)) { i.showCornerMark = null; i.cornerMark = null; i.cornerMarkType = null; c = true; }
      });
    });
    return c;
  },
  "DH/toast/august/getToast": function (b) {
    var c = (b.activity && b.activity.length) || (b.service && b.service.length);
    if (!c) return false;
    b.activity = []; b.service = [];
    return true;
  },
  "DH/message_query/index/getLatestPushMsg": function (b) {
    if (!Array.isArray(b.msgList) || !b.msgList.length) return false;
    b.msgList = [];
    return true;
  },
  "DH/msg/ph/unReadTotal": function (b) {
    if (!b || typeof b !== "object" || (!b.msgunread && !b.actunread)) return false;
    b.msgunread = 0; b.actunread = 0;
    return true;
  },
  "DN/searchWord/getSearchWordInfo": function (b) {
    if (!b || !Array.isArray(b.searchWordList) || !b.searchWordList.length) return false;
    b.searchWordList = [];
    return true;
  }
};

function cmHeader(h, name) {
  for (var k in h) if (k.toLowerCase() === name) return k;
  return null;
}
function cmMain() {
  var m = /\/biz-orange\/([^?#]+)/.exec($request.url);
  var rule = m && CM_RULES[m[1]];
  var empty = m && m[1] === "DN/mypage/getMyPageWaterFall";
  if (!rule && !empty) return null;
  var rh = $response.headers || {}, qh = $request.headers || {};
  var penKey = cmHeader(rh, "x-pen");
  var pair = penKey && CM_KEYS[String(rh[penKey])];
  if (!pair || cmHeader(rh, "xd")) return null;
  var body = $response.body;
  if (typeof body !== "string" || !body.length) return null;
  var ct = cmB64Dec(body);
  if (!ct) return null;
  var key = cmHex(pair[0]), iv = cmHex(pair[1]);
  var pt = CM_AES.decrypt(ct, key, iv);
  if (!pt) return null;
  var obj = JSON.parse(cmUtf8Dec(pt));
  if (!obj || obj.retCode !== "000000" || obj.rspBody === undefined || obj.rspBody === null) return null;
  if (empty) {
    if (Array.isArray(obj.rspBody) && !obj.rspBody.length) return null;
    obj.rspBody = [];
  } else if (!rule(obj.rspBody)) return null;
  var out = cmB64Enc(CM_AES.encrypt(cmUtf8Enc(JSON.stringify(obj)), key, iv));
  var headers = {};
  for (var k in rh) headers[k] = rh[k];
  var tk = cmHeader(rh, "r-token"), nk = cmHeader(qh, "x-nonce");
  if (tk) {
    if (!nk) return null;
    headers[tk] = cmMd5(String(qh[nk]) + "+" + out);
  }
  var cl = cmHeader(rh, "content-length");
  if (cl) headers[cl] = String(out.length);
  return { body: out, headers: headers };
}
var cmResult = null;
try { cmResult = cmMain(); } catch (e) { cmResult = null; }
$done(cmResult || {});
