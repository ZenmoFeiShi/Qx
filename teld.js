//2026/12/29
/*
@Name：特来电签到与CK自动刷新
@Author：TG@ZenMoFiShi
@Version：1.2.0
@Desc：特来电小程序每日签到与 CK 自动刷新；漏签优先自动用免费补签卡补回；邀请任务先试免费补卡、当天不可预补且有免费卡时留待次日自动补签；视频广告任务模拟观看自动上报；电站评论任务自动筛选近7天可评订单发表评价；免费卡耗尽或脚本做不了的任务明确通知手动处理
[rewrite_local]
^https:\/\/sgi\.teld\.(?:cn|cc)\/api\/[Ii]nvoke url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/teld.js?v=1.2.0

[task_local]
25 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/teld.js?v=1.2.0, tag=特来电签到与CK刷新, enabled=true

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

function teldTaskIsDone(t) {
    if (!t) return false;
    if (t.IsCompleted === true || t.IsCompleted === 1 || t.IsCompleted === "1") return true;
    const target = Number(t.TaskTarget) || 0;
    const done = Number(t.TaskComplete) || 0;
    return target > 0 && done >= target;
}

function teldTaskLabel(t) {
    const name = String((t && t.TaskName) || "任务");
    const target = Number(t && t.TaskTarget) || 0;
    const done = Number(t && t.TaskComplete) || 0;
    return teldTaskIsDone(t) ? name + "(已完成)" : name + (target > 1 ? "(" + done + "/" + target + ")" : "");
}

function teldTaskKind(t) {
    const type = Number(t && t.TaskType);
    if (type === 6) return "video";
    if (type === 5) return "comment";
    if (type === 1 || type === 2 || type === 8) return "invite";
    return "manual";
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
    async function rawCall(sid, fields) {
        let json = await teldCall(state, TELD_API, sid, fields, clientId, "1");
        if (String(json.state) !== "1" && teldIsAuthError(json.errcode || json.errmsg || json.ErrorInfo) && !authRetried) {
            authRetried = true;
            await ensureToken(true);
            json = await teldCall(state, TELD_API, sid, fields, clientId, "1");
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
    async function refreshStatus() {
        const s = await pro("ProSrv-GetCheckInStatus", { YearMonth: teldCst().ym });
        if (String(s.state) === "1" && s.data) info = s.data;
        return s;
    }
    async function refreshTasks(fallback) {
        const t = await pro("ProSrv-GetCheckInTask", { MakeUpDate: "" });
        if (t && String(t.state) === "1" && t.data && Array.isArray(t.data.DailyTasks)) return t.data.DailyTasks;
        return fallback || [];
    }
    function todaySigned() {
        const cal = Array.isArray(info.CheckInCalendar) ? info.CheckInCalendar : [];
        const rec = cal.find(function (x) { return String(x.Date || "").slice(0, 10) === teldCst().today; });
        return Number(info.CompleteDailyTask) === 2 || !!(rec && rec.IsSuccess);
    }
    function progressLine() {
        const base = teldProgressText(info);
        return info.TotalDays != null ? base + "（累计 " + info.TotalDays + " 天）" : base;
    }
    function makeupSuffix(madeDates, extraNote) {
        let s = "";
        if (madeDates.length) s += "\n补卡记录：已用免费补签卡补 " + madeDates.join("、") + "（剩免费补签 " + (Number(info.FreeMakeUpCount) || 0) + " 张）";
        if (extraNote) s += "\n" + extraNote;
        return s;
    }

    const madeDates = [];
    let leftMissDays = 0;
    {
        for (let m = 0; m < 5; m++) {
            const mk = await pro("ProSrv-GetCheckInMakeUpData", { ChallengeID: info.ChallengeID });
            const md = (mk && mk.data) || {};
            const list = Array.isArray(md.MissDaysList) ? md.MissDaysList : [];
            leftMissDays = Number(md.TotalMissDays != null ? md.TotalMissDays : list.length) || 0;
            if (!list.length || leftMissDays <= 0) { leftMissDays = 0; break; }
            if ((Number(info.FreeMakeUpCount) || 0) <= 0) break;
            const mr = await pro("ProSrv-MakeUpCheckIn", { MakeUpType: 1 });
            if (String(mr && mr.state) === "1" && mr.data && mr.data.IsMakeUpSuccess) {
                const dstr = String(mr.data.MakeUpDate || list[0] || "").slice(0, 10).slice(5);
                madeDates.push(dstr || "漏签日");
                teldLog("免费补签卡补卡成功：" + (dstr || ""));
                await refreshStatus();
                await teldSleep(600);
            } else {
                teldLog("免费补签未完成：" + String((mr && mr.errmsg) || (mr && mr.errcode) || "未知原因"));
                break;
            }
        }
        if (madeDates.length) {
            const mkAfter = await pro("ProSrv-GetCheckInMakeUpData", { ChallengeID: info.ChallengeID });
            const ma = (mkAfter && mkAfter.data) || {};
            leftMissDays = Number(ma.TotalMissDays != null ? ma.TotalMissDays : (Array.isArray(ma.MissDaysList) ? ma.MissDaysList.length : 0)) || 0;
        }
    }
    await refreshStatus();
    const extraMissNote = leftMissDays > 0 ? ("仍有 " + leftMissDays + " 天漏签未补（免费补签卡不足）") : "";
    if (todaySigned()) {
        const msg = progressLine() + (name ? "\n奖品：" + name : "") + makeupSuffix(madeDates, extraMissNote);
        teldLog("今日已签到，" + progressLine() + (madeDates.length ? "，已补 " + madeDates.join("、") : ""));
        teldNotify("今日已签到", msg);
        return;
    }

    async function completeDirect() {
        const result = await pro("ProSrv-CompleteCheckInTask", {});
        if (String(result.state) !== "1") {
            const rmsg = String(result.errmsg || "");
            if (/已签到|已打卡|已完成/.test(rmsg)) {
                await refreshStatus();
                teldNotify("今日已签到", rmsg + makeupSuffix(madeDates, extraMissNote));
                return true;
            }
            return false;
        }
        const r = result.data || {};
        if (!r.IsCheckInSuccess) throw new Error("签到未成功");
        await refreshStatus();
        const target = Number(info.TargetDays) || 0;
        const days = Number(r.ContinuousDays) || Number(info.ContinuousDays) || 0;
        const total = Number(r.TotalDays) || Number(info.TotalDays) || 0;
        let progress = "连续签到 " + days + " 天";
        if (target > 0) progress += " / 目标 " + target + " 天 · 还差 " + Math.max(target - days, 0) + " 天（累计 " + total + " 天）";
        else progress += " · 累计 " + total + " 天";
        const reward = teldReward(r) || name;
        teldLog("签到成功，" + progress + (reward ? "，奖品：" + reward : ""));
        teldNotify("签到成功", progress + (reward ? "\n奖品：" + reward : "") + makeupSuffix(madeDates, extraMissNote));
        return true;
    }

    let tkRes = await pro("ProSrv-GetCheckInTask", { MakeUpDate: "" });
    let daily = (tkRes && tkRes.data && Array.isArray(tkRes.data.DailyTasks)) ? tkRes.data.DailyTasks : [];
    if (String(tkRes.state) !== "1" || !daily.length) {
        const ok0 = await completeDirect();
        if (!ok0) throw new Error("签到失败");
        return;
    }

    let runNote = "";
    for (let round = 0; round < 4; round++) {
        const pendingVideo = daily.filter(function (t) { return teldTaskKind(t) === "video" && !teldTaskIsDone(t); });
        if (!pendingVideo.length) break;
        teldLog("开始处理视频广告任务");
        const cacheRes = await pro("ProSrv-SetCheckInTaskTypeCache", { ChallengeID: info.ChallengeID, TaskType: 6, CheckInType: 4 });
        if (String(cacheRes && cacheRes.state) !== "1") {
            runNote = "视频任务缓存失败：" + String((cacheRes && cacheRes.errmsg) || "");
            teldLog(runNote);
            break;
        }
        await teldSleep(15000);
        let upRes = await pro("ProSrv-CheckInTaskUpForApp", { ChallengeID: info.ChallengeID, TaskType: 6 });
        let upMsg = String((upRes && upRes.errmsg) || "");
        if (String(upRes && upRes.state) !== "1" && /稍后|频繁|时长|时间|过快/.test(upMsg)) {
            await teldSleep(15000);
            upRes = await pro("ProSrv-CheckInTaskUpForApp", { ChallengeID: info.ChallengeID, TaskType: 6 });
            upMsg = String((upRes && upRes.errmsg) || "");
        }
        teldLog("视频任务上报结果：state=" + (upRes && upRes.state) + (upMsg ? "，" + upMsg : ""));
        daily = await refreshTasks(daily);
        await refreshStatus();
        if (todaySigned()) break;
        if (String(upRes && upRes.state) !== "1") {
            runNote = "视频任务上报未通过：" + (upMsg || "请稍后查看");
            break;
        }
        await teldSleep(1000);
    }

    daily = await refreshTasks(daily);
    await refreshStatus();
    const commentTask0 = daily.filter(function (t) { return teldTaskKind(t) === "comment" && !teldTaskIsDone(t); })[0];
    if (commentTask0 && !todaySigned()) {
        const need = Math.min(Math.max((Number(commentTask0.TaskTarget) || 1) - (Number(commentTask0.TaskComplete) || 0), 1), 5);
        const cacheC = await pro("ProSrv-SetCheckInTaskTypeCache", { ChallengeID: info.ChallengeID, TaskType: 5, CheckInType: 4 });
        if (String(cacheC && cacheC.state) !== "1") teldLog("评论任务缓存返回：" + String((cacheC && cacheC.errmsg) || cacheC.state));

        let tagIds = [];
        try {
            const tg = await rawCall("SMSSG-GetImpressionTagOptions", [["AppId", ""]]);
            const groups = (tg && Array.isArray(tg.data)) ? tg.data : [];
            const g5 = groups.filter(function (x) { return String(x.Score) === "5"; })[0];
            const arr = (g5 && Array.isArray(g5.Tags)) ? g5.Tags : [];
            tagIds = arr.slice(0, 2).map(function (x) { return x.TagId; }).filter(function (x) { return !!x; });
        } catch (e) { teldLog("拉取评论标签异常：" + teldError(e)); }
        if (!tagIds.length) tagIds = ["a8e00001-0000-4000-8000-000000000001"];

        const ordFilter = JSON.stringify({ isAgentList: "0", orderNotContainIds: [], chargeStartTime: "", chargeEndTime: "", orderStartTime: "", orderCount: 20, orderTab: "00", orderType: "00" });
        const ordRes = await rawCall("OCRSG-GetOrderListForApp", [["filter", ordFilter]]);
        const charges = (ordRes && ordRes.data && Array.isArray(ordRes.data.charges)) ? ordRes.data.charges : [];
        const nowMs = Date.now();
        const candidates = charges.filter(function (o) {
            if (!o || String(o.orderStateCode) !== "04" || o.commented) return false;
            if (Number(o.orderType) === 8 || String(o.agentCharge || "") === "1" || o.refundOrder) return false;
            if (!o.stationID || !o.orderID) return false;
            const ts = new Date(String(o.chargeDate || "").replace(/-/g, "/")).getTime();
            return !isNaN(ts) && (nowMs - ts) >= 0 && (nowMs - ts) <= 604800000;
        });
        teldLog("评论任务：候选订单 " + candidates.length + " 个，需评论 " + need + " 条");
        const texts = [
            "充电很顺利，设备状态好，体验不错",
            "充电速度快，场地好找，整体很满意",
            "桩很好使，即插即充很顺畅，推荐",
            "充电体验不错，现场环境整洁方便",
            "充电稳定顺利，操作简单，好评"
        ];
        let cmtDone = 0;
        let lastCmtErr = "";
        for (let i = 0; i < candidates.length && cmtDone < need && i < 8; i++) {
            const o = candidates[i];
            const ic = await rawCall("SMS-IsCommented", [["orderId", String(o.orderID)]]);
            if (ic && String(ic.state) === "1" && (ic.data === true || ic.data === "true" || ic.data === 1)) {
                teldLog("跳过已评价订单");
                continue;
            }
            const sr = await pro("SMSSG-AddStationImpression", {
                Score: "5",
                Content: texts[(cmtDone + i) % texts.length],
                StaID: String(o.stationID),
                imgbase: [],
                Tags: tagIds,
                OrderId: o.orderID
            });
            if (sr && String(sr.state) === "1" && sr.data && sr.data.Id) {
                cmtDone++;
                teldLog("电站评论发表成功（" + cmtDone + "/" + need + "）");
                await teldSleep(2000);
            } else {
                lastCmtErr = String((sr && sr.errmsg) || (sr && sr.data && sr.data.Msg) || (sr && sr.errcode) || "提交失败");
                teldLog("电站评论提交未通过：" + lastCmtErr);
                await teldSleep(1000);
            }
        }
        await teldSleep(1500);
        await refreshStatus();
        daily = await refreshTasks(daily);
        const cmtStill = daily.filter(function (t) { return teldTaskKind(t) === "comment" && !teldTaskIsDone(t); });
        if (cmtDone === 0) {
            runNote = (runNote ? runNote + "；" : "") + (candidates.length ? ("评论提交未成功：" + (lastCmtErr || "接口未返回成功")) : "当前没有 7 天内可评价的已完成充电订单，无法自动评论");
        } else if (cmtStill.length) {
            runNote = (runNote ? runNote + "；" : "") + "已发表 " + cmtDone + " 条评论，但评论任务进度暂未更新";
        } else {
            teldLog("评论任务已完成（发表 " + cmtDone + " 条）");
        }
    }

    await refreshStatus();
    if (todaySigned()) {
        const msg = progressLine() + (name ? "\n奖品：" + name : "") + makeupSuffix(madeDates, extraMissNote);
        teldLog("今日任务完成，已自动打卡，" + progressLine());
        teldNotify("签到成功", msg);
        return;
    }
    const pending = daily.filter(function (t) { return !teldTaskIsDone(t); });
    if (!pending.length) {
        const ok = await completeDirect();
        if (!ok) {
            await refreshStatus();
            teldNotify("任务完成待确认打卡", progressLine() + (name ? "\n奖品：" + name : "") + "\n任务已上报完成，请在小程序查看今日打卡状态" + makeupSuffix(madeDates, extraMissNote));
        }
        return;
    }

    const manualList = pending.filter(function (t) { return teldTaskKind(t) === "manual"; });
    const inviteList = pending.filter(function (t) { return teldTaskKind(t) === "invite"; });
    const videoLeft = pending.filter(function (t) { return teldTaskKind(t) === "video"; });
    const commentLeft = pending.filter(function (t) { return teldTaskKind(t) === "comment"; });
    if (manualList.length || videoLeft.length || commentLeft.length) {
        const parts = manualList.map(teldTaskLabel).concat(videoLeft.map(teldTaskLabel), commentLeft.map(teldTaskLabel));
        if (inviteList.length) parts.push(...inviteList.map(teldTaskLabel));
        const body = progressLine() + (name ? "\n奖品：" + name : "") +
            "\n需手动完成：" + parts.join("；") +
            (runNote ? "\n原因：" + runNote : "") +
            "\n请在小程序手动处理（完成后自动打卡），避免漏签耗补卡" +
            makeupSuffix(madeDates, extraMissNote);
        teldLog("今日打卡含脚本做不了的任务：" + parts.join("、") + (runNote ? "（" + runNote + "）" : ""));
        teldNotify("今日打卡需你手动处理", body);
        return;
    }

    if (inviteList.length) {
        const mrNow = await pro("ProSrv-MakeUpCheckIn", { MakeUpType: 1 });
        if (String(mrNow && mrNow.state) === "1" && mrNow.data && mrNow.data.IsMakeUpSuccess) {
            madeDates.push(String(mrNow.data.MakeUpDate || teldCst().today).slice(0, 10).slice(5));
            await refreshStatus();
            if (todaySigned()) {
                teldNotify("签到成功（免费补签抵扣）", progressLine() + (name ? "\n奖品：" + name : "") + makeupSuffix(madeDates, extraMissNote));
                return;
            }
        }
        await refreshStatus();
        const freeLeft = Number(info.FreeMakeUpCount) || 0;
        const inviteNames = inviteList.map(teldTaskLabel).join("；");
        if (freeLeft > 0) {
            const body = progressLine() + (name ? "\n奖品：" + name : "") +
                "\n今日任务：" + inviteNames +
                "\n当天未产生漏签日不能预补，已先跳过今日邀请打卡；明日 08:25 自动用 1 张免费补签卡补上今天" +
                "\n当前剩余免费补签卡：" + freeLeft + " 张" +
                "\n若不想耗卡：今日 24 点前让好友点开分享链接助力，助力成功即自动完成今日打卡" +
                makeupSuffix(madeDates, extraMissNote);
            teldLog("今日邀请任务跳过待明日免费补签，剩余免费补签卡 " + freeLeft);
            teldNotify("邀请任务先跳过，明日自动补签", body);
            return;
        }
        const body = progressLine() + (name ? "\n奖品：" + name : "") +
            "\n需手动完成：" + inviteNames +
            "\n免费补签卡已用完（剩 0 张），脚本无法替你处理" +
            "\n请今日内让好友点开分享链接助力（助力成功自动打卡），否则明天会漏签" +
            makeupSuffix(madeDates, extraMissNote);
        teldLog("今日邀请任务且免费补签卡已用完，需用户手动处理");
        teldNotify("脚本做不了：邀请任务（无补签卡）", body);
        return;
    }

    const ok2 = await completeDirect();
    if (!ok2) throw new Error("签到失败");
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
