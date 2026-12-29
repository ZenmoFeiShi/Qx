//2026/12/29
/*
@Name：特来电签到与CK自动刷新
@Author：TG@ZenMoFiShi
@Version：1.1.0
@Desc：特来电小程序每日签到，自动获取并刷新登录态；无每日任务时自动打卡，有邀请等每日任务时列出任务并提示达成后自动完成当日打卡；只签已在小程序开始打卡的挑战，未开始时通知可选奖品
[rewrite_local]
^https:\/\/sgi\.teld\.(?:cn|cc)\/api\/[Ii]nvoke url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/teld.js?v=1.1.0

[task_local]
25 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/teld.js?v=1.1.0, tag=特来电签到与CK刷新, enabled=true

[MITM]
hostname = sgi.teld.cn, sgi.teld.cc
*/
const TELD_NAME = "特来电";
const TELD_STORE = "teld_qx_auth_v1";
const TELD_API = "https://sgi.teld.cc/api/invoke";
const TELD_REFRESH_APIS = ["https://sgi.teld.cc/api/invoke", "https://sgi.teld.cn/api/invoke"];
const TELD_ORIGIN = "https://c2.teld.cc";
const TELD_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x1800512c) NetType/WIFI Language/zh_CN miniProgram/wx8d32c1a71ecd965d";
const TELD_SALT = "rWoT8TDpIhHTqNG8mPtM1CDU7FCdqg3puZhVbo51JBg";
const TELD_AES_KEY = "7fb498553e3c462988c3b9573692bd5f";
const TELD_AES_IV = "98d71fe589499967";
const TELD_RSA_N_HEX = "C2D84A72668932EBE5CC2BADB5DE288E59AD587775C1E45F33F6CC9DAB376C793AFF12050C0648D5C3016F685B9F4FA2460A59B6B07793808B4E68A883CA2830FD7895C66F68F64A829DB99DEDE978EC2E04711184A872C1F43956B1B72CFA803C1D677BAE386209368B3F3ED7A8CB06BEC64B0D0369EE62A49E6B417FC55959";
const TELD_RSA_N = BigInt("0x" + TELD_RSA_N_HEX);
const TELD_RSA_E = 65537n;
const TELD_B64C = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function teldHeader(headers, name) {
    const keys = Object.keys(headers || {});
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === name.toLowerCase()) return String(headers[keys[i]] || "");
    }
    return "";
}

function teldLoad() {
    try { return JSON.parse($prefs.valueForKey(TELD_STORE) || "{}") || {}; } catch (e) { return {}; }
}

function teldSave(state) {
    $prefs.setValueForKey(JSON.stringify(state), TELD_STORE);
}

function teldNotify(title, body) {
    const t = String(title || "");
    const b = String(body || "");
    console.log("[" + TELD_NAME + "] " + t + (b ? "\n" + b : ""));
    $notify(TELD_NAME, t, b);
}

function teldLog(text) {
    console.log("[特来电] " + text);
}

function teldError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function teldSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function teldPad(n) {
    return n < 10 ? "0" + n : String(n);
}

function teldCst() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return { ym: y * 100 + m, today: y + "-" + teldPad(m) + "-" + teldPad(day) };
}

function teldU8(text) {
    const s = String(text);
    const out = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
            const d = s.charCodeAt(i + 1);
            if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
        }
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
}

function teldUtf8(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length;) {
        const c = bytes[i++];
        let cp;
        if (c < 0x80) cp = c;
        else if (c < 0xe0) cp = ((c & 31) << 6) | (bytes[i++] & 63);
        else if (c < 0xf0) cp = ((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
        else cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
        if (cp > 0xffff) {
            cp -= 0x10000;
            s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
        } else s += String.fromCharCode(cp);
    }
    return s;
}

function teldHex(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
    return s;
}

function teldB64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        out += TELD_B64C.charAt(a >> 2);
        out += TELD_B64C.charAt(((a & 3) << 4) | (b >> 4));
        out += i + 1 < bytes.length ? TELD_B64C.charAt(((b & 15) << 2) | (c >> 6)) : "=";
        out += i + 2 < bytes.length ? TELD_B64C.charAt(c & 63) : "=";
    }
    return out;
}

function teldB64Dec(text) {
    let s = String(text || "").replace(/[^A-Za-z0-9+/=_-]/g, "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
        const a = TELD_B64C.indexOf(s.charAt(i));
        const b = TELD_B64C.indexOf(s.charAt(i + 1));
        const c = s.charAt(i + 2) === "=" ? -1 : TELD_B64C.indexOf(s.charAt(i + 2));
        const d = s.charAt(i + 3) === "=" ? -1 : TELD_B64C.indexOf(s.charAt(i + 3));
        if (a < 0 || b < 0) continue;
        out.push(((a << 2) | (b >> 4)) & 255);
        if (c >= 0) out.push(((b << 4) | (c >> 2)) & 255);
        if (c >= 0 && d >= 0) out.push(((c << 6) | d) & 255);
    }
    return new Uint8Array(out);
}

function teldSha256(input) {
    const msg = input instanceof Uint8Array ? input : teldU8(input);
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const ml = msg.length;
    const bl = ml * 8;
    const total = ((ml + 8) >> 6) + 1;
    const buf = new Uint8Array(total * 64);
    buf.set(msg);
    buf[ml] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(buf.length - 8, Math.floor(bl / 4294967296));
    dv.setUint32(buf.length - 4, bl >>> 0);
    const w = new Array(64);
    const rot = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
    for (let off = 0; off < buf.length; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
        for (let i = 16; i < 64; i++) {
            const s0 = rot(w[i - 15], 25) ^ rot(w[i - 15], 14) ^ (w[i - 15] >>> 3);
            const s1 = rot(w[i - 2], 15) ^ rot(w[i - 2], 13) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
        for (let i = 0; i < 64; i++) {
            const S1 = rot(e, 26) ^ rot(e, 21) ^ rot(e, 7);
            const ch = (e & f) ^ ((~e >>> 0) & g);
            const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
            const S0 = rot(a, 30) ^ rot(a, 19) ^ rot(a, 10);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const t2 = (S0 + maj) >>> 0;
            h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        H = [(H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0, (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0];
    }
    const out = new Uint8Array(32);
    const ov = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) ov.setUint32(i * 4, H[i]);
    return out;
}

function teldSha(text) {
    return teldHex(teldSha256(text));
}

function teldGmul(a, b) {
    let p = 0;
    for (let i = 0; i < 8; i++) {
        if (b & 1) p ^= a;
        const hi = a & 0x80;
        a = (a << 1) & 0xff;
        if (hi) a ^= 0x1b;
        b >>= 1;
    }
    return p & 0xff;
}

const TELD_SBOX = (() => {
    const s = new Array(256);
    for (let i = 0; i < 256; i++) {
        let x = 0;
        if (i) {
            let r = 1, a = i, e = 254;
            while (e) {
                if (e & 1) r = teldGmul(r, a);
                a = teldGmul(a, a);
                e >>= 1;
            }
            x = r;
        }
        s[i] = (x ^ ((x << 1) | (x >> 7)) ^ ((x << 2) | (x >> 6)) ^ ((x << 3) | (x >> 5)) ^ ((x << 4) | (x >> 4)) ^ 0x63) & 0xff;
    }
    return s;
})();

const TELD_RSBOX = (() => {
    const s = new Array(256);
    for (let i = 0; i < 256; i++) s[TELD_SBOX[i]] = i;
    return s;
})();

function teldAesExpand(keyBytes) {
    const nk = keyBytes.length / 4;
    const nr = nk + 6;
    const w = new Array(4 * (nr + 1));
    for (let i = 0; i < nk; i++) {
        w[i] = ((keyBytes[4 * i] << 24) | (keyBytes[4 * i + 1] << 16) | (keyBytes[4 * i + 2] << 8) | keyBytes[4 * i + 3]) >>> 0;
    }
    let rcon = 1;
    for (let i = nk; i < w.length; i++) {
        let t = w[i - 1];
        if (i % nk === 0) {
            t = ((TELD_SBOX[(t >>> 16) & 255] << 24) | (TELD_SBOX[(t >>> 8) & 255] << 16) | (TELD_SBOX[t & 255] << 8) | TELD_SBOX[(t >>> 24) & 255]) >>> 0;
            t = (t ^ (rcon << 24)) >>> 0;
            rcon = ((rcon << 1) & 0xff) ^ (rcon & 0x80 ? 0x1b : 0);
        } else if (nk > 6 && i % nk === 4) {
            t = ((TELD_SBOX[(t >>> 24) & 255] << 24) | (TELD_SBOX[(t >>> 16) & 255] << 16) | (TELD_SBOX[(t >>> 8) & 255] << 8) | TELD_SBOX[t & 255]) >>> 0;
        }
        w[i] = (w[i - nk] ^ t) >>> 0;
    }
    return { w: w, nr: nr };
}

function teldAesAddKey(s, r, w) {
    for (let c = 0; c < 4; c++) {
        const v = w[4 * r + c];
        s[4 * c] ^= (v >>> 24) & 255;
        s[4 * c + 1] ^= (v >>> 16) & 255;
        s[4 * c + 2] ^= (v >>> 8) & 255;
        s[4 * c + 3] ^= v & 255;
    }
}

function teldAesShift(s, inv) {
    const t = s.slice();
    for (let r = 1; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            const src = inv ? (c - r + 4) % 4 : (c + r) % 4;
            s[4 * c + r] = t[4 * src + r];
        }
    }
}

function teldAesMix(s, inv) {
    for (let c = 0; c < 4; c++) {
        const a0 = s[4 * c], a1 = s[4 * c + 1], a2 = s[4 * c + 2], a3 = s[4 * c + 3];
        if (!inv) {
            s[4 * c] = teldGmul(a0, 2) ^ teldGmul(a1, 3) ^ a2 ^ a3;
            s[4 * c + 1] = a0 ^ teldGmul(a1, 2) ^ teldGmul(a2, 3) ^ a3;
            s[4 * c + 2] = a0 ^ a1 ^ teldGmul(a2, 2) ^ teldGmul(a3, 3);
            s[4 * c + 3] = teldGmul(a0, 3) ^ a1 ^ a2 ^ teldGmul(a3, 2);
        } else {
            s[4 * c] = teldGmul(a0, 14) ^ teldGmul(a1, 11) ^ teldGmul(a2, 13) ^ teldGmul(a3, 9);
            s[4 * c + 1] = teldGmul(a0, 9) ^ teldGmul(a1, 14) ^ teldGmul(a2, 11) ^ teldGmul(a3, 13);
            s[4 * c + 2] = teldGmul(a0, 13) ^ teldGmul(a1, 9) ^ teldGmul(a2, 14) ^ teldGmul(a3, 11);
            s[4 * c + 3] = teldGmul(a0, 11) ^ teldGmul(a1, 13) ^ teldGmul(a2, 9) ^ teldGmul(a3, 14);
        }
    }
}

function teldAesBlock(block, exp, decrypt) {
    const s = block.slice();
    const nr = exp.nr;
    if (!decrypt) {
        teldAesAddKey(s, 0, exp.w);
        for (let r = 1; r <= nr; r++) {
            for (let i = 0; i < 16; i++) s[i] = TELD_SBOX[s[i]];
            teldAesShift(s, false);
            if (r < nr) teldAesMix(s, false);
            teldAesAddKey(s, r, exp.w);
        }
    } else {
        teldAesAddKey(s, nr, exp.w);
        for (let r = nr - 1; r >= 0; r--) {
            teldAesShift(s, true);
            for (let i = 0; i < 16; i++) s[i] = TELD_RSBOX[s[i]];
            teldAesAddKey(s, r, exp.w);
            if (r > 0) teldAesMix(s, true);
        }
    }
    return s;
}

function teldAesEncrypt(plain, key, iv) {
    const exp = teldAesExpand(teldU8(key));
    const pad = 16 - (plain.length % 16);
    const data = new Uint8Array(plain.length + pad);
    data.set(plain);
    data.fill(pad, plain.length);
    const out = new Uint8Array(data.length);
    let prev = teldU8(iv);
    for (let off = 0; off < data.length; off += 16) {
        const blk = new Uint8Array(16);
        for (let i = 0; i < 16; i++) blk[i] = data[off + i] ^ prev[i];
        const enc = teldAesBlock(blk, exp, false);
        out.set(enc, off);
        prev = enc;
    }
    return out;
}

function teldAesDecrypt(cipher, key, iv) {
    const exp = teldAesExpand(teldU8(key));
    const out = new Uint8Array(cipher.length);
    let prev = teldU8(iv);
    for (let off = 0; off < cipher.length; off += 16) {
        const blk = cipher.subarray(off, off + 16);
        const dec = teldAesBlock(blk, exp, true);
        for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
        prev = blk;
    }
    const pad = out.length ? out[out.length - 1] : 0;
    return out.subarray(0, out.length - (pad >= 1 && pad <= 16 ? pad : 0));
}

function teldAesEncText(text, key, iv) {
    return teldB64(teldAesEncrypt(teldU8(text), key, iv));
}

function teldAesDecText(b64, key, iv) {
    return teldUtf8(teldAesDecrypt(teldB64Dec(b64), key, iv));
}

function teldModPow(base, exp, mod) {
    let r = 1n;
    base %= mod;
    while (exp > 0n) {
        if (exp & 1n) r = (r * base) % mod;
        exp >>= 1n;
        base = (base * base) % mod;
    }
    return r;
}

function teldRsaEncrypt(text) {
    const msg = teldU8(text);
    const k = 128;
    const ps = k - 3 - msg.length;
    const em = new Uint8Array(k);
    em[0] = 0;
    em[1] = 2;
    for (let i = 0; i < ps; i++) {
        let r = 0;
        while (r === 0) r = Math.floor(Math.random() * 255) + 1;
        em[2 + i] = r;
    }
    em[2 + ps] = 0;
    em.set(msg, 3 + ps);
    let hex = "";
    for (let i = 0; i < em.length; i++) hex += (em[i] < 16 ? "0" : "") + em[i].toString(16);
    const c = teldModPow(BigInt("0x" + hex), TELD_RSA_E, TELD_RSA_N);
    let out = c.toString(16);
    while (out.length < 256) out = "0" + out;
    return out;
}

function teldJwt(token) {
    try {
        const parts = String(token || "").split(".");
        if (parts.length < 2) return {};
        const text = teldUtf8(teldB64Dec(parts[1]));
        return JSON.parse(text) || {};
    } catch (e) {
        return {};
    }
}

function teldExp(token) {
    const exp = Number(teldJwt(token).exp || 0);
    return exp > 0 ? exp : 0;
}

function teldClientId(state) {
    const a = teldJwt(state.teldb);
    if (a && a.client_id) return String(a.client_id);
    const b = teldJwt(state.telda);
    return b && b.client_id ? String(b.client_id) : "";
}

function teldReward(info) {
    const r = info && info.RewardInfo;
    if (!r) return "";
    return String(r.RewardName || r.RewardDesc || r.RewardRemark || r.RewardStandard || "").trim();
}

function teldProgressText(info) {
    const days = Number(info && info.ContinuousDays) || 0;
    const target = Number(info && info.TargetDays) || 0;
    const surplusRaw = Number(info && info.SurplusDays);
    const surplus = isNaN(surplusRaw) ? (target > 0 ? Math.max(target - days, 0) : 0) : surplusRaw;
    let text = "连续签到 " + days + " 天";
    if (target > 0) text += " / 目标 " + target + " 天";
    if (target > 0) text += " · 还差 " + (surplus > 0 ? surplus : 0) + " 天";
    return text;
}

function teldActName(act) {
    return String((act && (act.RewardName || act.ActivityName)) || "").trim();
}

function teldChosenSave(state, id, name, days) {
    if (!id) return;
    state.chosenId = String(id);
    state.chosenName = String(name || "");
    state.chosenDays = Number(days) || 0;
}

function teldChosenName(state) {
    return String((state && state.chosenName) || "");
}

function teldCityOf() {
    const url = String(($request && $request.url) || "");
    let m = url.match(/[?&]cityCode=(\d{2,6})/i);
    if (m) return m[1];
    const body = String(($request && $request.body) || "");
    m = body.match(/(?:%22|")CityCode(?:%22|")\s*:\s*(?:%22|")(\d{2,6})/i);
    if (m) return m[1];
    const ck = teldHeader($request && $request.headers, "Cookie");
    m = ck.match(/ta_cityCode=(\d{2,6})/i);
    return m ? m[1] : "";
}

function teldCapture() {
    const ck = teldHeader($request.headers, "Cookie");
    if (!ck) return;
    const map = {};
    ck.split(/;\s*/).forEach(pair => {
        const idx = pair.indexOf("=");
        if (idx > 0) map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    });
    if (!map.telda && !map.teldb) return;
    const st = teldLoad();
    let changed = false;
    let tokenUpdated = false;
    if (map.telda && map.telda !== st.telda) {
        const ne = teldExp(map.telda);
        if (ne >= (st.teldaExp || 0)) {
            st.telda = map.telda;
            st.teldaExp = ne;
            changed = true;
            tokenUpdated = true;
        }
    }
    if (map.teldb && map.teldb !== st.teldb) {
        st.teldb = map.teldb;
        st.teldbExp = teldExp(map.teldb);
        changed = true;
    }
    if (map.teldc && map.teldc !== st.teldc) {
        st.teldc = map.teldc;
        changed = true;
    }
    if (map.teldz && map.teldz !== st.teldz) {
        st.teldz = map.teldz;
        changed = true;
    }
    const city = teldCityOf();
    if (city && city !== st.cityCode) {
        st.cityCode = city;
        changed = true;
    }
    if (!changed) return;
    st.capturedAt = Date.now();
    const first = !st.ckNotified && !!st.telda && !!st.teldb;
    if (first) st.ckNotified = true;
    teldSave(st);
    teldLog("CK " + (tokenUpdated ? "已更新" : "已保存") + (first ? "（首次）" : ""));
    if (first) {
        const chosen = teldChosenName(st);
        if (chosen) teldNotify("CK 获取成功", "按小程序里的奖品打卡：" + chosen + "\n每日 08:25 自动签到并刷新凭证");
        else teldNotify("CK 获取成功", "登录态已保存\n请打开小程序 →「我的」→「签到」选好奖品并开始打卡，之后每天自动签这一个");
    }
}

async function teldRequest(url, body) {
    const headers = {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/x-www-form-urlencoded",
        "Origin": TELD_ORIGIN,
        "Referer": TELD_ORIGIN + "/",
        "User-Agent": TELD_UA
    };
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await $task.fetch({ url: url, method: "POST", headers: headers, body: body });
            if (res.statusCode < 200 || res.statusCode >= 300) throw new Error("HTTP " + res.statusCode);
            let json;
            try { json = JSON.parse(res.body || ""); } catch (e) { throw new Error("返回内容无法解析"); }
            return json;
        } catch (e) {
            lastErr = e;
            if (attempt === 0) await teldSleep(1200);
        }
    }
    throw new Error(teldError(lastErr));
}

async function teldCall(state, base, sid, fields, clientId, rpc) {
    const wts = String(Math.floor(Date.now() / 1000));
    const wver = teldRsaEncrypt(wts);
    const token = String(state.telda || "");
    const sign = [teldSha(token), teldSha(clientId), teldSha(wver), teldSha(wts), "2"].join("_");
    const reqId = clientId + "_" + Date.now() + "_WRF";
    const all = [];
    fields.forEach(item => all.push([item[0], String(item[1])]));
    all.push(["X-Token", token]);
    all.push(["WTS", wts]);
    all.push(["WVER", wver]);
    all.push(["WSDI", String(state.teldz || "")]);
    all.push(["WRS", "WEB"]);
    all.push(["WCOI", ""]);
    all.push(["WCOL", ""]);
    all.push(["Sign", sign]);
    all.push(["Teld-RequestID", reqId]);
    all.push(["Teld-RpcID", "0." + rpc]);
    const obj = {};
    all.forEach(item => { obj[item[0]] = item[1]; });
    const sig = teldSha(token + TELD_SALT + "SID=" + sid + JSON.stringify(obj));
    const body = all.map(item => encodeURIComponent(item[0]) + "=" + encodeURIComponent(item[1])).join("&") + "&t=" + encodeURIComponent(sig);
    return teldRequest(base + "?SID=" + encodeURIComponent(sid), body);
}

function teldIsAuthError(text) {
    return /BIZ-User-0043|TTP-SG-2003|token|登录|登陆|过期|失效|未授权|unauth/i.test(String(text || ""));
}

async function teldRefresh(state) {
    if (!state.teldb) throw new Error("缺少刷新凭证，请重新打开特来电签到页");
    const clientId = teldClientId(state);
    if (!clientId) throw new Error("登录凭证格式异常");
    const uts = String(Math.floor(Date.now() / 1000));
    const uver = teldAesEncText(uts, TELD_AES_KEY, TELD_AES_IV).slice(0, 16);
    const param = JSON.stringify({
        DeviceType: "WEB",
        ReqSource: 100,
        RefreshToken: String(state.teldb).split(".").reverse().join("."),
        ClientIP: String(state.teldz || "")
    });
    const data = teldAesEncText(param, uts + "000000", uver);
    let rand = "";
    for (let i = 0; i < 10; i++) rand += Math.floor(Math.random() * 10);
    const rt = JSON.stringify({ Data: data, UTS: uts, UVER: uver, UUID: String(Date.now()) + rand });
    let json = null;
    let lastMsg = "";
    for (let i = 0; i < TELD_REFRESH_APIS.length; i++) {
        try {
            json = await teldCall(state, TELD_REFRESH_APIS[i], "UserAPI-WEBUI-SRefreshToken", [["refreshToken", rt]], clientId, "2");
        } catch (e) {
            lastMsg = teldError(e);
            continue;
        }
        if (String(json.state) === "1" && json.data) break;
        lastMsg = json.errmsg || json.errcode || json.ErrorInfo || lastMsg;
        if (String(json.state) === "1") break;
    }
    if (!json || String(json.state) !== "1" || !json.data) {
        throw new Error(lastMsg || "凭证刷新失败");
    }
    const outer = JSON.parse(teldAesDecText(String(json.data), TELD_AES_KEY, TELD_AES_IV));
    const real = JSON.parse(teldAesDecText(String(outer.Data), String(outer.UTS) + "000000", String(outer.UVER)));
    if (!real.AccessToken) throw new Error("刷新结果缺少令牌");
    state.telda = String(real.AccessToken);
    state.teldaExp = teldExp(state.telda);
    if (real.RefreshToken) {
        state.teldb = String(real.RefreshToken);
        state.teldbExp = teldExp(state.teldb);
    }
    state.teldc = "0";
    state.refreshedAt = Date.now();
    teldSave(state);
    teldLog("CK 已刷新，有效期至 " + new Date(state.teldaExp * 1000 + 8 * 3600 * 1000).toISOString().slice(11, 19).replace("T", " ") + " (UTC+8)");
}

async function teldActivityList(state, clientId) {
    const city = String(state.cityCode || "");
    if (!city) return null;
    const json = await teldCall(state, TELD_API, "ProSrv-GetCheckInActivityList", [["request", JSON.stringify({ CityCode: city })]], clientId, "1");
    if (String(json.state) !== "1" || !Array.isArray(json.data)) return null;
    return json.data.filter(function (act) { return act && act.ActivityId; });
}

function teldDailyTaskGate(taskJson, info) {
    const data = (taskJson && taskJson.data) || {};
    const list = Array.isArray(data.DailyTasks) ? data.DailyTasks : [];
    if (!list.length) return null;
    const parts = list.slice(0, 5).map(function (t) {
        const name = String((t && t.TaskName) || "任务");
        const target = Number(t && t.TaskTarget) || 0;
        const done = Number(t && t.TaskComplete) || 0;
        const completed = t && (t.IsCompleted === true || t.IsCompleted === 1 || t.IsCompleted === "1");
        return (completed ? "已完成 " : "") + name + (!completed && target > 1 ? "(" + done + "/" + target + ")" : "");
    });
    const types = list.map(function (t) { return Number(t && t.TaskType); });
    let hint = "按任务要求完成后，服务端会自动完成今日打卡";
    if (types.indexOf(2) >= 0) hint = "好友点开分享链接即可助力（无需注册或消费），助力成功自动完成今日打卡";
    else if (types.indexOf(1) >= 0) hint = "需好友通过分享链接注册助力，完成后自动打卡";
    const progress = teldProgressText(info);
    const name = teldReward(info) || String(info && info.ActivityName || "");
    let body = progress;
    if (name) body += "\n奖品：" + name;
    body += "\n待完成：" + parts.join("；");
    body += "\n" + hint;
    return { count: list.length, body: body };
}

async function teldTask() {
    const state = teldLoad();
    if (!state.telda || !state.teldb) {
        teldNotify("尚未获取 CK", "请打开特来电小程序 → 我的 → 签到，进入签到页一次后自动获取");
        return;
    }
    const clientId = teldClientId(state);
    if (!clientId) throw new Error("登录凭证格式异常，请重新打开签到页");
    let authRetried = false;
    async function ensureToken(force) {
        const exp = state.teldaExp || teldExp(state.telda);
        if (force || !exp || exp * 1000 < Date.now() + 60000) {
            teldLog(force ? "令牌失效，尝试刷新" : "令牌将过期，自动刷新");
            await teldRefresh(state);
        }
    }
    async function pro(sid, params) {
        let json = await teldCall(state, TELD_API, sid, [["request", JSON.stringify(params || {})]], clientId, "1");
        if (String(json.state) !== "1" && teldIsAuthError(json.errcode || json.errmsg || json.ErrorInfo) && !authRetried) {
            authRetried = true;
            await ensureToken(true);
            json = await teldCall(state, TELD_API, sid, [["request", JSON.stringify(params || {})]], clientId, "1");
        }
        return json;
    }
    await ensureToken(false);
    const day = teldCst();
    let json = await pro("ProSrv-GetCheckInStatus", { YearMonth: day.ym });
    const noChallenge = String(json.state) !== "1" && String(json.errcode) === "12904";
    if (String(json.state) !== "1" && !noChallenge) {
        throw new Error(json.errmsg || json.errcode || json.ErrorInfo || "签到状态查询失败");
    }
    let info = json.data || {};
    if (noChallenge || !info.ChallengeID) {
        const acts = await teldActivityList(state, clientId);
        const options = (acts || []).slice(0, 6).map(function (act, i) {
            const name = teldActName(act);
            const days = Number(act.TargetDays) || 0;
            return (i + 1) + "." + (name || "活动") + (days ? "(" + days + "天)" : "");
        }).join(" ");
        teldLog("当前没有进行中的打卡挑战，等待用户在小程序里选择奖品");
        teldNotify("请先在小程序选择打卡奖品", "特来电 →「我的」→「签到」→ 选一个奖品并点开始打卡，之后每天自动签这一个" + (options ? "\n可选：" + options : ""));
        return;
    }
    const matched = await teldActivityList(state, clientId);
    let name = teldReward(info);
    if (!name && matched) {
        for (let i = 0; i < matched.length; i++) {
            if (String(matched[i].ActivityId || "") === String(info.ActivityID || "")) {
                name = teldActName(matched[i]);
                break;
            }
        }
    }
    if (!name) name = String(info.ActivityName || "");
    if (String(info.ActivityID || "")) {
        teldChosenSave(state, info.ActivityID, name, info.TargetDays);
        teldSave(state);
    }
    const calendar = Array.isArray(info.CheckInCalendar) ? info.CheckInCalendar : [];
    const todayRec = calendar.find(function (item) { return String(item.Date || "").slice(0, 10) === day.today; });
    const signed = Number(info.CompleteDailyTask) === 2 || !!(todayRec && todayRec.IsSuccess);
    if (signed) {
        teldLog("今日已签到，" + teldProgressText(info) + (name ? "，奖品：" + name : ""));
        teldNotify("今日已签到", teldProgressText(info) + (name ? "\n奖品：" + name : ""));
        return;
    }
    const taskRes = await pro("ProSrv-GetCheckInTask", { MakeUpDate: "" });
    if (String(taskRes.state) === "1") {
        const gate = teldDailyTaskGate(taskRes, info);
        if (gate) {
            teldLog("今日需先完成打卡任务（" + gate.count + "项），" + teldProgressText(info));
            teldNotify("今日需完成打卡任务", gate.body);
            return;
        }
    }
    const result = await pro("ProSrv-CompleteCheckInTask", {});
    if (String(result.state) !== "1") {
        const rmsg = String(result.errmsg || "");
        if (/已签到|已打卡|已完成/.test(rmsg)) {
            teldNotify("今日已签到", rmsg);
            return;
        }
        if (/请完成打卡任务|请稍后重试/.test(rmsg)) {
            const taskRes2 = await pro("ProSrv-GetCheckInTask", { MakeUpDate: "" });
            if (String(taskRes2.state) === "1") {
                const gate2 = teldDailyTaskGate(taskRes2, info);
                if (gate2) {
                    teldLog("今日需先完成打卡任务（" + gate2.count + "项），" + teldProgressText(info));
                    teldNotify("今日需完成打卡任务", gate2.body);
                    return;
                }
            }
        }
        throw new Error(rmsg || result.errcode || "签到失败");
    }
    const r = result.data || {};
    if (!r.IsCheckInSuccess) throw new Error("签到未成功");
    const target = Number(info.TargetDays) || 0;
    const days = Number(r.ContinuousDays) || 0;
    const total = Number(r.TotalDays) || 0;
    let progress = "连续签到 " + days + " 天";
    if (target > 0) progress += " / 目标 " + target + " 天 · 还差 " + Math.max(target - days, 0) + " 天（累计 " + total + " 天）";
    else progress += " · 累计 " + total + " 天";
    const reward = teldReward(r) || name;
    teldLog("签到成功，" + progress + (reward ? "，奖品：" + reward : ""));
    teldNotify("签到成功", progress + (reward ? "\n奖品：" + reward : ""));
}

if (typeof $request !== "undefined" && $request) {
    try { teldCapture(); } catch (e) { teldLog("CK 保存失败：" + teldError(e)); }
    $done({});
} else if (typeof $task !== "undefined" && $task) {
    teldTask().catch(err => {
        const msg = teldError(err);
        teldLog("任务失败：" + msg);
        if (/缺少刷新凭证|登录凭证格式异常/.test(msg) || teldIsAuthError(msg)) {
            teldNotify("CK 已失效", "请打开特来电小程序 → 我的 → 签到，重新进入签到页一次");
        } else {
            teldNotify("签到失败", msg.slice(0, 120));
        }
    }).then(() => $done(), () => $done());
} else if (typeof $done === "function") {
    $done({});
}
