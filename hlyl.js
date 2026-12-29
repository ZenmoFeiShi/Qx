//2026/12/29
/*
@Name：活力伊利签到
@Author：TG@ZenMoFiShi
@Version：1.0.0
@Desc：微信「伊利之家」小程序每日签到，按北京时间复查签到记录，显示日签和连签奖励、本月签到天数、积分与成长值。首次使用或登录失效时，开启重写和 MitM 后打开小程序首页。登录态保存在本机，脚本不能独立续期。
[rewrite_local]
^https?:\/\/msmarket\.msx\.digitalyili\.com\/gateway\/api\/.* url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/hlyl.js?v=1.0.0
^https?:\/\/msmarket\.msx\.digitalyili\.com\/gateway\/api\/auth\/.* url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/hlyl.js?v=1.0.0

[task_local]
23 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/hlyl.js?v=1.0.0, tag=活力伊利, enabled=true

[mitm]
hostname = msmarket.msx.digitalyili.com
*/
const HLYL_NAME = "活力伊利";
const HLYL_KEY = "hlyl_qx_state_v1";
const HLYL_HOST = "https://msmarket.msx.digitalyili.com";
const HLYL_API = HLYL_HOST + "/gateway/api";
const HLYL_TENANT = "1559474730809618433";
const HLYL_APPID = "wx06af0ef532292cd3";
const HLYL_DEFAULT_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
const HLYL_CAP_NOTIFY_GAP = 10 * 60 * 1000;
let hlylDoneCalled = false;

function hlylDone(v) {
    if (hlylDoneCalled) return;
    hlylDoneCalled = true;
    if (typeof $done !== "function") return;
    if (v !== undefined) $done(v);
    else $done();
}

function hlylSleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
}

function hlylLoad() {
    try {
        const raw = $prefs.valueForKey(HLYL_KEY);
        const o = raw ? JSON.parse(raw) : {};
        return (o && typeof o === "object") ? o : {};
    } catch (e) {
        return {};
    }
}

function hlylSave(st) {
    try {
        const clean = {
            token: st.token || "",
            tenantId: st.tenantId || HLYL_TENANT,
            ua: st.ua || "",
            referer: st.referer || "",
            mobile: st.mobile || "",
            updatedAt: st.updatedAt || Date.now(),
            lastCaptureNotifyAt: st.lastCaptureNotifyAt || 0,
            lastAuthNotifyDate: st.lastAuthNotifyDate || ""
        };
        $prefs.setValueForKey(JSON.stringify(clean), HLYL_KEY);
    } catch (e) {}
}

function hlylNotify(sub, body) {
    try { $notify(HLYL_NAME, sub || "", body || ""); } catch (e) {}
}

function hlylHdr(h, name) {
    if (!h) return "";
    const keys = Object.keys(h);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === name.toLowerCase()) return String(h[keys[i]] || "");
    }
    return "";
}

function hlylMaskMobile(m) {
    const s = String(m || "").trim();
    const mt = s.match(/^(\d{3})\d{4}(\d{4})$/);
    return mt ? (mt[1] + "****" + mt[2]) : (s ? s.slice(0, 3) + "****" : "");
}

function hlylSafeText(e, tok) {
    let s = String((e && (e.message || e.error)) || e || "未知错误");
    if (tok && s.indexOf(tok) !== -1) s = s.split(tok).join("***");
    return s.length > 180 ? s.slice(0, 180) : s;
}

function hlylStoreToken(token, extra) {
    let tok = String(token || "").trim();
    if (tok.indexOf("Bearer ") === 0) tok = tok.slice(7).trim();
    if (tok.length < 20) return;
    const st = hlylLoad();
    const had = !!st.token;
    const changed = tok !== st.token;
    if (extra) {
        if (extra.tenantId) st.tenantId = extra.tenantId;
        if (extra.ua) st.ua = extra.ua;
        if (extra.referer) st.referer = extra.referer;
        if (extra.mobile) st.mobile = hlylMaskMobile(extra.mobile) || extra.mobile;
    }
    if (changed) {
        st.token = tok;
        st.updatedAt = Date.now();
        st.lastAuthNotifyDate = "";
    }
    const now = Date.now();
    if (changed && now - Number(st.lastCaptureNotifyAt || 0) > HLYL_CAP_NOTIFY_GAP) {
        st.lastCaptureNotifyAt = now;
        hlylSave(st);
        hlylNotify(had ? "CK 已自动刷新" : "CK 已自动获取", (st.mobile ? st.mobile + " · " : "") + "登录态已自动保存");
    } else {
        hlylSave(st);
    }
    console.log("[" + HLYL_NAME + "] CK " + (changed ? "已更新" : "未变化") + "（长度 " + tok.length + "）");
}

function hlylCaptureRequest() {
    const url = String(($request && $request.url) || "");
    if (url.indexOf("msmarket.msx.digitalyili.com") === -1 || url.indexOf("/gateway/api/") === -1) return;
    const headers = $request.headers || {};
    const tok = hlylHdr(headers, "access-token");
    if (tok) {
        hlylStoreToken(tok, {
            tenantId: hlylHdr(headers, "tenant-id") || undefined,
            ua: hlylHdr(headers, "User-Agent") || undefined,
            referer: hlylHdr(headers, "Referer") || undefined
        });
    }
}

function hlylCaptureResponse() {
    let j = null;
    try { j = JSON.parse(String(($response && $response.body) || "")); } catch (e) { return; }
    if (!j || typeof j !== "object" || j.status === false) return;
    const d = j.data && typeof j.data === "object" ? j.data : null;
    if (!d) return;
    const tok = d.accessToken || d.access_token || d.token || (typeof d.loginToken === "string" ? d.loginToken : "");
    if (!tok) return;
    const ui = d.userInfo && typeof d.userInfo === "object" ? d.userInfo : {};
    hlylStoreToken(tok, { mobile: d.mobile || ui.mobile || undefined });
}

function hlylIsAuthErr(j) {
    return !!(j && j.status === false && j.error && Number(j.error.code) === 401);
}

function hlylDayStartMs(tsMs) {
    const d = new Date(Number(tsMs) + 8 * 3600 * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 8 * 3600 * 1000;
}

function hlylDateStr(tsMs) {
    return new Date(Number(tsMs) + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

async function hlylFetch(st, method, pathOrUrl, bodyObj) {
    const url = pathOrUrl.indexOf("http") === 0 ? pathOrUrl : (HLYL_API + pathOrUrl);
    const headers = {
        "content-type": "application/json",
        "tenant-id": String(st.tenantId || HLYL_TENANT),
        "access-token": String(st.token || ""),
        "scene": "1106",
        "User-Agent": st.ua || HLYL_DEFAULT_UA,
        "Referer": st.referer || ("https://servicewechat.com/" + HLYL_APPID + "/944/page-frame.html")
    };
    const opts = { url: url, method: method, headers: headers };
    if (method !== "GET") opts.body = JSON.stringify(bodyObj !== undefined && bodyObj !== null ? bodyObj : {});
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await $task.fetch(opts);
            if (!res || Number(res.statusCode) !== 200) throw new Error("HTTP " + (res && res.statusCode));
            const j = JSON.parse(String(res.body || ""));
            return j;
        } catch (e) {
            lastErr = e;
            if (attempt === 0) await hlylSleep(1000);
        }
    }
    throw lastErr || new Error("请求失败");
}

async function hlylAuthCall(st, method, pathOrUrl, bodyObj) {
    let cur = st;
    for (let round = 0; round < 2; round++) {
        const j = await hlylFetch(cur, method, pathOrUrl, bodyObj);
        if (!hlylIsAuthErr(j)) return { st: cur, j: j };
        const fresh = hlylLoad();
        if (round === 0 && fresh.token && fresh.token !== cur.token) {
            cur = fresh;
            continue;
        }
        const err = new Error((j.error && j.error.msg) ? String(j.error.msg) : "登录态失效");
        err.authFail = true;
        throw err;
    }
    throw new Error("登录态校验失败");
}

function hlylAuthFailNotify(st) {
    const fresh = hlylLoad();
    const day = hlylDateStr(Date.now());
    const useSt = fresh.token ? fresh : st;
    if (useSt.lastAuthNotifyDate === day) {
        console.log("[" + HLYL_NAME + "] CK 仍失效（今日已提醒）");
        return;
    }
    useSt.lastAuthNotifyDate = day;
    hlylSave(useSt);
    hlylNotify("CK 已失效", "登录态已过期或在其他端重新登录。打开伊利之家小程序进入首页一次即可自动恢复（无需手动复制）");
}

async function hlylFetchSignMap(st, todayTs, backDays) {
    const dates = [];
    for (let i = backDays; i >= 0; i--) dates.push(todayTs - i * 86400000);
    const r = await hlylAuthCall(st, "POST", "/member//sign/list", { signDates: dates, useNewLogic: true });
    const j = r.j;
    if (!j || j.status !== true || !Array.isArray(j.data)) {
        const msg = (j && j.error && j.error.msg) ? String(j.error.msg) : "签到状态查询失败";
        throw new Error(msg);
    }
    const map = {};
    j.data.forEach(function (it) {
        if (it && it.signDate !== undefined && it.signDate !== null) map[String(Number(it.signDate))] = it;
    });
    return { map: map, raw: j.data, st: r.st };
}

function hlylStreak(map, todayTs, todaySigned) {
    let cur = todaySigned ? todayTs : (todayTs - 86400000);
    let n = 0;
    while (n < 400) {
        const it = map[String(cur)];
        if (!it || it.signed !== true) break;
        n++;
        cur -= 86400000;
    }
    return n;
}

function hlylRewardParts(obj, pKey, gKey) {
    const out = [];
    const p = Number(obj && obj[pKey] || 0);
    const g = Number(obj && obj[gKey] || 0);
    if (isFinite(p) && p > 0) out.push("+" + p + "积分");
    if (isFinite(g) && g > 0) out.push("+" + g + "成长值");
    return out;
}

async function hlylSafeGet(st, path, fallbackPath) {
    try {
        const r = await hlylAuthCall(st, "GET", path, null);
        return r.j && r.j.status === true ? r.j.data : null;
    } catch (e) {
        if (fallbackPath) {
            try {
                const r2 = await hlylAuthCall(st, "GET", fallbackPath, null);
                return r2.j && r2.j.status === true ? r2.j.data : null;
            } catch (e2) { return null; }
        }
        return null;
    }
}

async function hlylRunTask() {
    let st = hlylLoad();
    if (!st.token) {
        hlylNotify("未获取 CK", "打开伊利之家小程序进入首页一次即可自动获取登录态（无需手动复制）");
        return;
    }
    try {
        const ui = await hlylSafeGet(st, "/auth/account/user/info", null);
        if (ui && typeof ui === "object") {
            if (ui.mobile) st.mobile = hlylMaskMobile(ui.mobile);
            if (ui.expiredFlag === true) {
                hlylAuthFailNotify(st);
                return;
            }
            hlylSave(st);
        }

        const todayTs = hlylDayStartMs(Date.now());
        let ctx = await hlylFetchSignMap(st, todayTs, 62);
        st = ctx.st || st;
        let map = ctx.map;
        let todayItem = map[String(todayTs)];
        let todaySigned = !!(todayItem && todayItem.signed === true);
        const lines = [];
        let sub = "";

        let cfg = null;
        try {
            const cr = await hlylAuthCall(st, "GET", "/member/sign/config", null);
            cfg = cr.j && cr.j.status === true ? cr.j.data : null;
        } catch (e) { cfg = null; }

        if (!todaySigned) {
            const sr = await hlylAuthCall(st, "POST", "/member//daily/sign?isUseNewLogic=1", {});
            const sj = sr.j || {};
            st = sr.st || st;
            ctx = await hlylFetchSignMap(st, todayTs, 62);
            map = ctx.map;
            todayItem = map[String(todayTs)];
            const confirmed = !!(todayItem && todayItem.signed === true);

            if (confirmed) {
                sub = sj.status === true ? "签到成功" : "今日已签到";
                const dayParts = hlylRewardParts(sj.data && sj.data.dailySign, "bonusPoint", "bonusGrowth");
                const contParts = hlylRewardParts(sj.data && sj.data.continuationSign, "bonusPoint", "bonusGrowth");
                if (dayParts.length) lines.push("签到奖励：" + dayParts.join("、"));
                if (contParts.length) lines.push("连续天数奖励：" + contParts.join("、"));
                if (!dayParts.length && !contParts.length) {
                    const recParts = hlylRewardParts(todayItem, "bonusPoints", "bonusGrowths");
                    if (recParts.length) lines.push("今日奖励记录：" + recParts.join("、"));
                }
            } else if (sj.status === false && sj.error) {
                sub = "签到未完成";
                lines.push("原因：" + String(sj.error.msg || ("code " + sj.error.code)));
            } else {
                sub = "签到结果待确认";
                lines.push("签到接口已返回，但状态复核仍未显示今日已签");
            }
        } else {
            sub = "今日已签到";
            const recParts = hlylRewardParts(todayItem, "bonusPoints", "bonusGrowths");
            if (recParts.length) lines.push("今日奖励：" + recParts.join("、"));
        }

        const streak = hlylStreak(map, todayTs, !!(map[String(todayTs)] && map[String(todayTs)].signed === true));
        const ym = hlylDateStr(todayTs).slice(0, 7);
        let monthCount = 0;
        Object.keys(map).forEach(function (k) {
            const it = map[k];
            if (it && it.signed === true && hlylDateStr(Number(it.signDate)).slice(0, 7) === ym) monthCount++;
        });

        let condText = "";
        if (cfg && cfg.dailySignConfig && Number(cfg.dailySignConfig.condition) > 0) {
            condText = " · 连续周期 " + Number(cfg.dailySignConfig.condition) + " 天";
        }
        lines.push("连续签到 " + streak + " 天 · 本月已签 " + monthCount + " 天" + condText);

        const pt = await hlylSafeGet(st, "/member//point/info", null);
        const lv = await hlylSafeGet(st, "/member//level/info", null);
        const tail = [];
        if (pt && pt.totalPoint !== undefined && pt.totalPoint !== null) tail.push("积分 " + pt.totalPoint);
        if (lv && lv.currentLevel !== undefined && lv.currentLevel !== null) tail.push("L" + lv.currentLevel + "（成长 " + (lv.totalGrowth || 0) + "）");
        tail.push("CK 正常");
        lines.push(tail.join(" · "));

        hlylNotify(sub, lines.join("\n"));
        console.log("[" + HLYL_NAME + "] " + sub + " 连续" + streak + "天");
    } catch (e) {
        if (e && e.authFail) {
            hlylAuthFailNotify(st);
        } else {
            hlylNotify("执行异常", hlylSafeText(e, st.token));
            console.log("[" + HLYL_NAME + "] 异常：" + hlylSafeText(e, st.token));
        }
    }
}

if (typeof $response !== "undefined" && $response) {
    try { hlylCaptureResponse(); } catch (e) { console.log("[" + HLYL_NAME + "] 响应捕获异常：" + hlylSafeText(e, "")); }
    hlylDone({});
} else if (typeof $request !== "undefined" && $request) {
    try { hlylCaptureRequest(); } catch (e) { console.log("[" + HLYL_NAME + "] 请求捕获异常：" + hlylSafeText(e, "")); }
    hlylDone({});
} else {
    hlylRunTask().then(function () {
        hlylDone();
    }, function (e) {
        try { hlylNotify("签到异常", hlylSafeText(e, "")); } catch (e2) {}
        hlylDone();
    });
}
