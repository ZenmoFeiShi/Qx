//2026/12/21
/*
@Name：拼多多打卡（自动获取 CK）
@Author：TG@ZenMoFiShi
@Version：1.2.0
[rewrite_local]
^https:\/\/m\.pinduoduo\.net\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js?v=1.2.0
^https:\/\/api\.pinduoduo\.com\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js?v=1.2.0
^https:\/\/mobile\.yangkeduo\.com\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js?v=1.2.0

[task_local]
18 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/pdddk.js?v=1.2.0, tag=拼多多打卡, require-devices=18784FD7C73A, enabled=true

[MITM]
hostname = m.pinduoduo.net, api.pinduoduo.com, mobile.yangkeduo.com
*/

const PDD_NAME = "拼多多打卡";
const PDD_STATE_KEY = "pdd_qx_state_v1";
const PDD_API_BASE = "https://m.pinduoduo.net/proxy/api/api";
const PDD_DEFAULT_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Model/iPhone15,3 phh_ios_version/8.35.0 phh_ios_build/202612071710 pversion/0";
const PDD_PAGE_URL = "https://m.pinduoduo.net/tandy_vase.html?__rp_name=xbrand_points_landing&_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home&anchor_module=point_sign_module";

function pddHeader(headers, name) {
    const keys = Object.keys(headers || {});
    const target = String(name).toLowerCase();
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === target) return String(headers[keys[i]] || "");
    }
    return "";
}

function pddLoad() {
    try {
        const raw = $prefs.valueForKey(PDD_STATE_KEY);
        const obj = JSON.parse(raw || "{}");
        return obj && typeof obj === "object" ? obj : {};
    } catch (e) {
        return {};
    }
}

function pddSave(state) {
    $prefs.setValueForKey(JSON.stringify(state), PDD_STATE_KEY);
}

function pddNotify(title, body) {
    $notify(PDD_NAME, title, body || "");
}

function pddLog(text) {
    console.log("[拼多多打卡] " + text);
}

function pddError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function pddSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function pddParseCookie(str) {
    const map = {};
    String(str || "").split(";").forEach(part => {
        const idx = part.indexOf("=");
        if (idx <= 0) return;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) map[key] = val;
    });
    return map;
}

function pddCookieLine(map) {
    return Object.keys(map || {}).filter(k => map[k] !== undefined && map[k] !== "").map(k => k + "=" + map[k]).join("; ");
}

function pddMergeCookies(dst, src) {
    let changed = false;
    Object.keys(src || {}).forEach(key => {
        const val = String(src[key] === undefined ? "" : src[key]);
        if (!val) return;
        if (String(dst[key] === undefined ? "" : dst[key]) !== val) {
            dst[key] = val;
            changed = true;
        }
    });
    return changed;
}

function pddNum(val, fallback) {
    const n = Number(val);
    return isFinite(n) ? n : fallback;
}

function pddVal(obj, keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (let i = 0; i < keys.length; i++) {
        const v = obj[keys[i]];
        if (v !== undefined && v !== null) return v;
    }
    return undefined;
}

function pddParseQuery(url) {
    const out = {};
    const s = String(url || "");
    const q = s.indexOf("?");
    if (q < 0) return out;
    let str = s.slice(q + 1);
    const h = str.indexOf("#");
    if (h >= 0) str = str.slice(0, h);
    str.split("&").forEach(pair => {
        const idx = pair.indexOf("=");
        if (idx <= 0) return;
        const key = pair.slice(0, idx);
        let val = pair.slice(idx + 1);
        try { val = decodeURIComponent(val.replace(/\+/g, "%20")); } catch (e) {}
        out[key] = val;
    });
    return out;
}

function pddCaptureRequest(req) {
    const url = String((req && req.url) || "");
    const headers = (req && req.headers) || {};
    const st = pddLoad();
    const isApiHost = /^https?:\/\/api\.pinduoduo\.com\//i.test(url);
    const bucketName = isApiHost ? "apiCookies" : "cookies";
    if (!st[bucketName] || typeof st[bucketName] !== "object") st[bucketName] = {};

    let dirty = false;
    const oldToken = st.token || "";

    const cookieMap = pddParseCookie(pddHeader(headers, "cookie"));
    if (Object.keys(cookieMap).length && pddMergeCookies(st[bucketName], cookieMap)) dirty = true;

    const ckEtag = cookieMap.ETag || cookieMap.etag || "";
    const hdrEtag = pddHeader(headers, "etag").trim();
    const etag = hdrEtag || ckEtag;
    if (etag && etag !== st.etag) {
        st.etag = etag;
        dirty = true;
    }

    const hdrToken = pddHeader(headers, "accesstoken").trim();
    const web = st.cookies || {};

    if (hdrToken) {
        if (hdrToken !== oldToken) {
            st.token = hdrToken;
            st.cookies = st.cookies || {};
            st.cookies.PDDAccessToken = hdrToken;
            dirty = true;
        }
    } else if (!oldToken && web.PDDAccessToken) {
        st.token = web.PDDAccessToken;
        dirty = true;
    }

    const uidMatch = url.match(/[?&]pdduid=(\d+)/);
    const uidCandidate = (uidMatch && uidMatch[1] !== "0" ? uidMatch[1] : "") || (web.pdd_user_id && web.pdd_user_id !== "0" ? web.pdd_user_id : "");
    if (uidCandidate && uidCandidate !== "0" && uidCandidate !== st.uid) {
        st.uid = uidCandidate;
        dirty = true;
    }
    if (web.pdd_user_uin && web.pdd_user_uin !== st.uin) {
        st.uin = web.pdd_user_uin;
        dirty = true;
    }

    const anti = pddHeader(headers, "anti-token").trim();
    if (anti && anti.length >= 20 && anti !== st.antiToken) {
        st.antiToken = anti;
        dirty = true;
    }

    const ua = pddHeader(headers, "user-agent").trim();
    if (ua && !isApiHost && /iPhone|iPad|Android/i.test(ua) && ua !== st.ua) {
        st.ua = ua;
        dirty = true;
    }

    const referer = pddHeader(headers, "referer").trim();
    if (referer && /xbrand_points_landing|tandy_vase/i.test(referer) && referer !== st.pageUrl) {
        st.pageUrl = referer;
        dirty = true;
    }

    const urlQuery = pddParseQuery(url);
    const refQuery = pddParseQuery(referer);
    if (urlQuery.access_from && urlQuery.access_from !== st.accessFrom) {
        st.accessFrom = urlQuery.access_from;
        dirty = true;
    }
    if (!isApiHost && /m\.pinduoduo\.net/i.test(url) && /brand_activity_subsidy\.html/i.test(url) && /[?&]home_rec_goods=/i.test(url) && url !== st.bsPageUrl) {
        st.bsPageUrl = url;
        dirty = true;
    }
    const lightByUrl = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(url);
    const lightByRef = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(referer);
    if (lightByUrl || lightByRef) {
        const encrypt = (lightByUrl && urlQuery.encrypt_access_from) || (lightByRef && refQuery.encrypt_access_from) || "";
        if (encrypt && encrypt !== st.lightEncrypt) {
            st.lightEncrypt = encrypt;
            dirty = true;
        }
        const accessFrom = (lightByUrl && urlQuery.access_from) || (lightByRef && refQuery.access_from) || "";
        if (accessFrom && accessFrom !== st.lightAccessFrom) {
            st.lightAccessFrom = accessFrom;
            dirty = true;
        }
        const now = Date.now();
        if (!st.lightPageSeenAt || now - st.lightPageSeenAt > 86400000) {
            st.lightPageSeenAt = now;
            dirty = true;
        }
    }

    const tokenChanged = !!(st.token && st.token !== oldToken);
    if (dirty) {
        st.updatedAt = Date.now();
        pddSave(st);
        if (tokenChanged) {
            pddLog("CK 已" + (oldToken ? "更新" : "获取") + "，Cookie 项数=" + Object.keys(st.cookies || {}).length + "，anti-token=" + (st.antiToken ? "有" : "无"));
            if (!oldToken) {
                pddNotify("CK 获取成功", "登录凭证已自动保存，每日自动打卡");
            } else {
                pddNotify("CK 已更新", "已捕获新的登录凭证");
            }
        }
    }
}

function pddBuildCookie(st) {
    const map = Object.assign({}, st.cookies || {});
    if (st.token) map.PDDAccessToken = st.token;
    if (st.uid) map.pdd_user_id = st.uid;
    if (st.uin) map.pdd_user_uin = st.uin;
    return pddCookieLine(map);
}

function pddEtagOf(st) {
    return st.etag || (st.cookies && (st.cookies.ETag || st.cookies.etag)) || "";
}

function pddPost(st, path, payload) {
    const url = PDD_API_BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "pdduid=" + encodeURIComponent(st.uid || "0");
    const headers = {
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "Content-Type": "application/json;charset=UTF-8",
        "Origin": "https://m.pinduoduo.net",
        "Referer": st.pageUrl || PDD_PAGE_URL,
        "User-Agent": st.ua || PDD_DEFAULT_UA,
        "Cookie": pddBuildCookie(st),
        "p-mode": "1"
    };
    if (st.antiToken) headers["anti-token"] = st.antiToken;
    const etag = pddEtagOf(st);
    if (etag) headers["ETag"] = etag;
    const opts = {
        url: url,
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload || {})
    };
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error("请求超时"));
        }, 20000);
        $task.fetch(opts).then(res => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            let json = null;
            try { json = JSON.parse((res && res.body) || ""); } catch (e) { json = null; }
            resolve({ status: res && res.statusCode, json: json, body: (res && res.body) || "" });
        }, err => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(new Error(pddError(err)));
        });
    });
}

function pddRespCode(json) {
    if (!json || typeof json !== "object") return null;
    if (json.error_code !== undefined && json.error_code !== null) return pddNum(json.error_code, null);
    if (json.errorCode !== undefined && json.errorCode !== null) return pddNum(json.errorCode, null);
    return null;
}

function pddRespMsg(json) {
    if (!json || typeof json !== "object") return "";
    return String(json.error_msg || json.errorMsg || json.message || json.toast || "");
}

function pddIsAuthFail(json) {
    const code = pddRespCode(json);
    return code === 40001 || code === 40003 || code === 43058;
}

function pddIsRisk(json) {
    const code = pddRespCode(json);
    const msg = pddRespMsg(json);
    return code === 54001 || code === 54002 || code === 54003 || code === 43042 || code === 10018 || /风控|验证|拦截|频繁|异常|anti/i.test(msg);
}

function pddAnalyzeIndex(json) {
    const root = (json && (json.result || json.data)) || {};
    const signIn = root.signIn || root.sign_in || {};
    const rawList = signIn.sevenSignItemList || signIn.seven_sign_item_list || [];
    const list = Array.isArray(rawList) ? rawList : [];
    const btn = signIn.signBtnStatus !== undefined ? pddNum(signIn.signBtnStatus, -1) : pddNum(signIn.sign_btn_status, -1);
    let today = null;
    for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it && (it.todayItem === true || it.today_item === true)) { today = it; break; }
    }
    if (!today) {
        for (let i = 0; i < list.length; i++) {
            const it = list[i];
            if (it && (pddNum(it.status, -1) === 0 || pddNum(it.status, -1) === 3)) { today = it; break; }
        }
    }
    const status = today ? pddNum(today.status, -1) : -1;
    const isDraw = !!(today && (today.isDraw === true || today.is_draw === true));
    let state = "unknown";
    if (isDraw) state = "draw";
    else if (today && status === 0) state = "can";
    else if (today && (status === 1 || status === 3)) state = "signed";
    else if (!today && btn === 0) state = "can";
    else if (!today && btn > 0) state = "signed";
    else if (status === 4) state = "notSign";
    const daysRaw = signIn.signInStatus !== undefined ? signIn.signInStatus : signIn.sign_in_status;
    const days = daysRaw !== undefined && daysRaw !== null && daysRaw !== "" && isFinite(Number(daysRaw)) ? Number(daysRaw) : null;
    const pointRaw = root.point !== undefined ? root.point : root.userPoint;
    const point = pointRaw !== undefined && pointRaw !== null && pointRaw !== "" && isFinite(Number(pointRaw)) ? Number(pointRaw) : null;
    return {
        state: state,
        status: status,
        btn: btn,
        isDraw: isDraw,
        days: days,
        point: point,
        hasSignModule: !!(root.signIn || root.sign_in)
    };
}

function pddSummary(info) {
    const parts = [];
    if (info && info.point !== null && info.point !== undefined) parts.push("积分：" + info.point);
    if (info && info.days !== null && info.days !== undefined) parts.push("连续打卡：" + info.days + " 天");
    return parts.join("\n");
}

let pddAuthFailed = false;

async function pddSignCron() {
    const st = pddLoad();
    if (!st.token && !st.uid) {
        pddNotify("未获取到 CK", "请先打开拼多多 → 百亿补贴会员页（打卡页）一次，自动获取登录凭证");
        return;
    }
    if (!st.token || !st.uid) {
        pddNotify("CK 不完整", "缺少 " + (!st.token ? "PDDAccessToken" : "pdd_user_id") + "，请打开拼多多百亿补贴会员页一次");
        return;
    }
    pddLog("开始：uid=" + st.uid + "，token 长度=" + st.token.length);

    let indexRes;
    try {
        indexRes = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
    } catch (e) {
        pddNotify("打卡失败", "网络请求失败：" + pddError(e));
        return;
    }
    pddLog("index HTTP=" + indexRes.status + " body=" + String(indexRes.body || "").slice(0, 200));

    if (pddIsAuthFail(indexRes.json)) {
        pddAuthFailed = true;
        pddNotify("拼多多 CK 已失效", "请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
        return;
    }
    if (!indexRes.json || indexRes.json.success === false) {
        const msg = pddRespMsg(indexRes.json) || ("HTTP " + indexRes.status);
        const code = pddRespCode(indexRes.json);
        pddNotify(pddIsRisk(indexRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }

    const before = pddAnalyzeIndex(indexRes.json);
    pddLog("状态=" + before.state + "，btn=" + before.btn + "，今日status=" + before.status + "，积分=" + before.point + "，连续=" + before.days);

    if (before.state === "signed") {
        pddNotify("今日已打卡", pddSummary(before) || "明日可继续打卡");
        st.lastRunDate = pddToday();
        st.lastResult = "signed";
        pddSave(st);
        return;
    }
    if (before.state === "draw") {
        pddNotify("今日为打卡抽奖日", "已跳过，不自动抽奖" + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "draw";
        pddSave(st);
        return;
    }
    if (before.state !== "can") {
        pddNotify("今日暂不可打卡", (before.hasSignModule ? "未找到可打卡状态" : "页面未返回打卡模块") + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "unknown";
        pddSave(st);
        return;
    }

    let signRes;
    try {
        signRes = await pddPost(st, "/brand-burberry/bybt_point/manual_sign", { is_draw: false, isPostRisk: true });
    } catch (e) {
        pddNotify("打卡失败", "签到请求失败：" + pddError(e));
        return;
    }
    pddLog("manual_sign HTTP=" + signRes.status + " body=" + String(signRes.body || "").slice(0, 200));

    if (pddIsAuthFail(signRes.json)) {
        pddAuthFailed = true;
        pddNotify("拼多多 CK 已失效", "请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
        return;
    }
    if (!signRes.json || signRes.json.success === false) {
        const msg = pddRespMsg(signRes.json) || ("HTTP " + signRes.status);
        const code = pddRespCode(signRes.json);
        if (/已打卡|已签到|已签|重复/.test(msg)) {
            pddNotify("今日已打卡", (pddSummary(before) ? pddSummary(before) + "\n" : "") + msg);
            return;
        }
        pddNotify(pddIsRisk(signRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }

    const signResult = (signRes.json && (signRes.json.result || {})) || {};
    const toast = String(signResult.toast || signRes.json.toast || "").trim();

    await pddSleep(1000);
    let after = before;
    try {
        const again = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
        if (again.json && again.json.success !== false && !pddIsAuthFail(again.json)) after = pddAnalyzeIndex(again.json);
    } catch (e) {
        pddLog("复查失败：" + pddError(e));
    }

    const lines = [];
    if (toast) lines.push(toast);
    if (after.point !== null && before.point !== null && after.point !== before.point) {
        lines.push("积分：" + before.point + " → " + after.point + "（+" + (after.point - before.point) + "）");
    } else if (after.point !== null) {
        lines.push("积分：" + after.point);
    }
    if (after.days !== null && after.days !== undefined) lines.push("连续打卡：" + after.days + " 天");
    pddNotify("拼多多打卡成功", lines.join("\n") || "打卡完成");

    st.lastRunDate = pddToday();
    st.lastResult = "signed";
    pddSave(st);
}

const PDD_LIGHT_INDEX = "/brand-sega/special-sale-coupon/index";
const PDD_LIGHT_START = "/brand-sega/light-up/start_task";
const PDD_LIGHT_END = "/brand-sega/light-up/end_task";
const PDD_LIGHT_MAX_WAIT = 55;
const PDD_LIGHT_STATUS_TEXT = {
    20: "可点亮",
    21: "点亮中",
    22: "今日已点亮",
    23: "可点亮",
    24: "已达标待兑换",
    25: "点亮失败",
    26: "已兑换",
    27: "已兑换",
    28: "需解锁",
    29: "需解锁",
    30: "版本不支持",
    40: "待领券",
    41: "补券中",
    99: "设备限制"
};

function pddLightEncryptOf(st) {
    return st.lightEncrypt || st.encryptAccessFrom || "";
}

function pddLightPayload(st, extra, enc) {
    const body = { isPostRisk: true };
    const af = st.lightAccessFrom || st.accessFrom;
    if (af) body.access_from = af;
    const e = enc !== undefined ? enc : pddLightEncryptOf(st);
    if (e) body.encrypt_access_from = e;
    return Object.assign(body, extra || {});
}

function pddFetchPage(url, st) {
    const headers = {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "Referer": "https://m.pinduoduo.net/index.html",
        "User-Agent": st.ua || PDD_DEFAULT_UA,
        "Cookie": pddBuildCookie(st)
    };
    const pageEtag = pddEtagOf(st);
    if (pageEtag) headers["ETag"] = pageEtag;
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error("请求超时"));
        }, 20000);
        $task.fetch({ url: url, method: "GET", headers: headers }).then(res => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve({ status: res && res.statusCode, body: (res && res.body) || "" });
        }, err => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(new Error(pddError(err)));
        });
    });
}

function pddExtractLightEncrypt(html) {
    const s = String(html || "");
    const m = s.match(/"encrypt_access_from"\s*:\s*"([^"]+)"/);
    if (m) return m[1];
    const m2 = s.match(/encrypt_access_from(?:=|%3D)([^&"'\\]+)/i);
    if (m2) {
        try { return decodeURIComponent(m2[1]); } catch (e) { return m2[1]; }
    }
    return "";
}

async function pddRefreshLightEncrypt(st) {
    if (!st.bsPageUrl) return "";
    const res = await pddFetchPage(st.bsPageUrl, st);
    if (!res || res.status !== 200) return "";
    const enc = pddExtractLightEncrypt(res.body);
    if (enc) {
        if (enc !== st.lightEncrypt) {
            st.lightEncrypt = enc;
            pddSave(st);
        }
        return enc;
    }
    return "";
}

function pddLightUnwrap(json) {
    const root = (json && (json.result || json.data)) || {};
    if (root && typeof root === "object" && root.data && typeof root.data === "object") return { outer: root, data: root.data };
    return { outer: root || {}, data: root || {} };
}

async function pddLightIndex(st, enc) {
    const res = await pddPost(st, PDD_LIGHT_INDEX, pddLightPayload(st, { access_from: st.lightAccessFrom || st.accessFrom || "home" }, enc));
    const json = res.json;
    const root = (json && (json.result || json.data)) || {};
    const lm = pddVal(root, ["light_up_module", "lightUpModule"]) || {};
    return {
        res: res,
        json: json,
        ok: !!(json && json.success !== false && !pddIsAuthFail(json)),
        auth: pddIsAuthFail(json),
        status: pddNum(pddVal(lm, ["activity_status", "activityStatus"]), -1),
        cur: pddNum(pddVal(lm, ["current_num", "currentNum"]), -1),
        target: pddNum(pddVal(lm, ["target_num", "targetNum"]), -1),
        text: String(pddVal(lm, ["narrow_style_text", "narrowStyleText"]) || "")
    };
}

async function pddLightStart(st) {
    const res = await pddPost(st, PDD_LIGHT_START, pddLightPayload(st));
    const u = pddLightUnwrap(res.json);
    return {
        res: res,
        json: res.json,
        auth: pddIsAuthFail(res.json),
        code: pddNum(pddVal(u.outer, ["code"]), null),
        msg: String(pddVal(u.outer, ["msg"]) || pddRespMsg(res.json) || ""),
        status: pddNum(pddVal(u.data, ["status"]), -1),
        toast: String(pddVal(u.data, ["toast"]) || ""),
        taskId: pddVal(u.data, ["taskId", "task_id"]),
        duration: pddNum(pddVal(u.data, ["taskDuration", "task_duration"]), NaN)
    };
}

async function pddLightEnd(st, taskId) {
    const res = await pddPost(st, PDD_LIGHT_END, pddLightPayload(st, { task_id: taskId }));
    const u = pddLightUnwrap(res.json);
    return {
        res: res,
        json: res.json,
        auth: pddIsAuthFail(res.json),
        code: pddNum(pddVal(u.outer, ["code"]), null),
        msg: String(pddVal(u.outer, ["msg"]) || pddRespMsg(res.json) || ""),
        status: pddNum(pddVal(u.data, ["status"]), -1),
        toast: String(pddVal(u.data, ["toast"]) || ""),
        allSuccess: !!(pddVal(u.data, ["allSuccess", "all_success"]) === true),
        failCode: pddVal(u.data, ["failCode", "fail_code"])
    };
}

function pddLightProgress(idx) {
    if (idx && idx.cur >= 0 && idx.target > 0) return "点亮进度：" + idx.cur + "/" + idx.target;
    return "";
}

async function pddLightUpCron() {
    const st = pddLoad();
    if (!st.token || !st.uid) return;
    let enc = pddLightEncryptOf(st);
    let encSource = st.lightEncrypt ? "页面" : (st.encryptAccessFrom ? "旧缓存" : "无");
    if (!st.lightEncrypt && st.bsPageUrl) {
        try {
            const fetched = await pddRefreshLightEncrypt(st);
            if (fetched) {
                enc = fetched;
                encSource = "自动获取";
            }
        } catch (e) {
            pddLog("点亮：获取入口参数失败：" + pddError(e));
        }
    }
    let idx;
    try {
        idx = await pddLightIndex(st, enc);
    } catch (e) {
        pddNotify("消费券点亮失败", "查询状态失败：" + pddError(e));
        return;
    }
    if (idx.ok && (idx.status === 99 || idx.status === 28 || idx.status === -1) && st.bsPageUrl) {
        let fresh = "";
        try {
            fresh = await pddRefreshLightEncrypt(st);
        } catch (e) {
            pddLog("点亮：刷新入口参数失败：" + pddError(e));
        }
        if (fresh && fresh !== enc) {
            enc = fresh;
            encSource = "自动刷新";
            try {
                idx = await pddLightIndex(st, enc);
            } catch (e) {
                pddNotify("消费券点亮失败", "查询状态失败：" + pddError(e));
                return;
            }
        }
    }
    for (let attempt = 1; attempt <= 2; attempt++) {
        if (idx.ok && idx.status === 99 && enc) {
            pddLog("点亮：设备限制（99），4 秒后重试（" + attempt + "/2）");
            await pddSleep(4000);
            try {
                idx = await pddLightIndex(st, enc);
            } catch (e) {
                pddNotify("消费券点亮失败", "查询状态失败：" + pddError(e));
                return;
            }
        } else {
            break;
        }
    }
    pddLog("点亮状态=" + idx.status + "（" + (PDD_LIGHT_STATUS_TEXT[idx.status] || "未知") + "），进度=" + idx.cur + "/" + idx.target + "，encrypt=" + (enc ? "有" : "无") + "，来源=" + encSource);
    if (idx.auth) {
        pddAuthFailed = true;
        return;
    }
    if (!idx.ok) {
        const code = pddRespCode(idx.json);
        const msg = pddRespMsg(idx.json) || ("HTTP " + (idx.res && idx.res.status));
        pddNotify("消费券查询失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }
    if (idx.status === 22) {
        pddLog("点亮：今日已点亮");
        return;
    }
    if (idx.status < 0) {
        pddLog("点亮：未返回点亮模块，body=" + String((idx.res && idx.res.body) || "").slice(0, 240));
        pddNotify("消费券点亮不可用", enc ? "接口未返回点亮模块，账号可能未参与该活动" : "未获取到点亮活动，请打开拼多多 → 百亿补贴 → 消费券页一次再运行");
        return;
    }
    if (idx.status === 99) {
        if (!enc) {
            pddNotify("消费券点亮缺少入口参数", "请打开拼多多 → 百亿补贴 → 消费券页一次，再运行任务");
        } else {
            pddLog("点亮：设备限制（99），跳过");
            pddNotify("消费券点亮未完成", "设备限制（99）：同一设备仅限一个账号，或接口临时限流，请稍后再试");
        }
        return;
    }
    if ((idx.status === 28 || idx.status === 29) && !enc) {
        pddNotify("消费券点亮缺少入口参数", "请打开拼多多 → 百亿补贴 → 消费券页一次，再运行任务");
        return;
    }
    if (idx.status !== 20 && idx.status !== 23) {
        if ([24, 26, 27, 40, 41].indexOf(idx.status) >= 0 && idx.target > 0 && idx.cur >= idx.target) {
            pddLog("点亮：已集满 " + idx.cur + "/" + idx.target + "（" + (PDD_LIGHT_STATUS_TEXT[idx.status] || "未知") + "）");
        } else {
            pddLog("点亮：当前不可点亮（" + idx.status + " " + (PDD_LIGHT_STATUS_TEXT[idx.status] || "未知") + "），跳过");
        }
        return;
    }
    if (idx.target > 0 && idx.cur >= idx.target) {
        pddLog("点亮：已集满 " + idx.cur + "/" + idx.target);
        return;
    }

    let start;
    try {
        start = await pddLightStart(st);
    } catch (e) {
        pddNotify("消费券点亮失败", "开始任务失败：" + pddError(e));
        return;
    }
    pddLog("start_task status=" + start.status + " code=" + start.code + " taskId=" + (start.taskId || "") + " duration=" + start.duration + " toast=" + start.toast + " msg=" + start.msg);
    if (start.auth) {
        pddAuthFailed = true;
        return;
    }
    if (start.status !== 0 || !start.taskId) {
        const reason = start.toast || start.msg || ("status=" + start.status);
        pddNotify("消费券点亮失败", "开始任务未成功" + (start.code !== null && start.code !== undefined ? "（" + start.code + "）" : "") + "\n" + reason);
        return;
    }
    const taskId = String(start.taskId);
    let secs = isFinite(start.duration) && start.duration > 0 ? Math.ceil(start.duration) : 0;
    if (secs > PDD_LIGHT_MAX_WAIT) {
        pddLog("点亮：任务时长 " + secs + " 秒超过上限 " + PDD_LIGHT_MAX_WAIT + " 秒，按上限等待");
        secs = PDD_LIGHT_MAX_WAIT;
    }
    if (secs > 0) {
        pddLog("点亮：浏览任务开始，等待 " + secs + " 秒后完成");
        await pddSleep((secs + 1) * 1000);
    } else {
        await pddSleep(300);
    }

    let end = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            end = await pddLightEnd(st, taskId);
        } catch (e) {
            pddLog("end_task 第 " + attempt + " 次请求异常：" + pddError(e));
            if (attempt < 3) {
                await pddSleep(2000);
                continue;
            }
            pddNotify("消费券点亮失败", "完成任务失败：" + pddError(e));
            return;
        }
        pddLog("end_task 第 " + attempt + " 次：status=" + end.status + " code=" + end.code + " allSuccess=" + end.allSuccess + " toast=" + end.toast + " msg=" + end.msg);
        if (end.auth) {
            pddAuthFailed = true;
            return;
        }
        if (end.status === 0) break;
        if (attempt < 3) await pddSleep(2000);
    }

    await pddSleep(800);
    let after = null;
    try {
        after = await pddLightIndex(st);
    } catch (e) {
        pddLog("点亮复查失败：" + pddError(e));
    }

    if (end && end.status === 0) {
        const lines = [];
        if (end.toast) lines.push(end.toast);
        lines.push("本次浏览：" + secs + " 秒");
        const prog = pddLightProgress(after);
        if (prog) lines.push(prog);
        if (end.allSuccess || (after && after.target > 0 && after.cur >= after.target)) lines.push("已集满，可到消费券页兑换");
        pddNotify("消费券点亮成功", lines.join("\n"));
    } else {
        const lines = [];
        const failCode = end ? end.code : null;
        const failMsg = (end && (end.toast || end.msg)) || "";
        if (failCode !== null && failCode !== undefined) lines.push("错误码：" + failCode);
        if (failMsg) lines.push(failMsg);
        const prog = pddLightProgress(after);
        if (prog) lines.push(prog);
        pddNotify("消费券点亮失败", lines.join("\n") || "完成任务未成功");
    }
}

async function pddCron() {
    pddAuthFailed = false;
    await pddSignCron();
    if (pddAuthFailed) return;
    try {
        await pddLightUpCron();
    } catch (e) {
        pddLog("消费券点亮异常：" + pddError(e));
        pddNotify("消费券点亮异常", pddError(e));
    }
}

function pddToday() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

const pddIsRequest = typeof $request !== "undefined" && $request !== null;

if (pddIsRequest) {
    try {
        pddCaptureRequest($request);
    } catch (e) {
        pddLog("hook 异常：" + pddError(e));
    }
    $done({});
} else {
    pddCron().catch(e => {
        pddLog("cron 异常：" + pddError(e));
        pddNotify("打卡异常", pddError(e));
    }).then(() => {
        if (typeof $done === "function") $done({});
    });
}
