//2026/12/27
/*
@Name：卫岗牛奶签到
@Author：TG@ZenMoFiShi
@Version：1.0.1
@Desc：卫岗牛奶微信小程序每日自动签到，核对连签天数与累计签到档位奖励（已发放/发放异常/还差天数），通过 login_ticket 滚动续期会话（30 天），按 appId 与 kdt_id 严格隔离店铺凭证；自动捕获登录态（打开卫岗牛奶小程序进入「我的」或签到页一次即可获取或恢复 CK）
[rewrite_local]
^https:\/\/uic\.youzan\.com\/passport\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/weigang.js?v=1.0.1
^https:\/\/uic\.youzan\.com\/passport\/general\/auth\.json url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/weigang.js?v=1.0.1
^https:\/\/h5\.youzan\.com\/.*[?&](?:(?:kdt_id|kdtId)=93047526|(?:app_id|appId)=wx4aecbcde2d174feb)(?:&|$) url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/weigang.js?v=1.0.1

[task_local]
12 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/weigang.js?v=1.0.1, tag=卫岗牛奶, enabled=true

[MITM]
hostname = uic.youzan.com, h5.youzan.com
*/
const WG_NAME = "卫岗牛奶";
const WG_KEY = "weigang_qx_auth_v1";
const WG_SEEN_KEY = "weigang_qx_seen_v1";
const WG_META_KEY = "weigang_qx_meta_v1";
const WG_APPID = "wx4aecbcde2d174feb";
const WG_KDT = "93047526";
const WG_CHECKIN_FALLBACK = "2889270";
const WG_MP_VER = "2.256.7";
const WG_UIC = "https://uic.youzan.com";
const WG_H5 = "https://h5.youzan.com";
const WG_UA_UIC = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
const WG_UA_H5 = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN miniProgram/" + WG_APPID;

function wgLoad(key) {
    try {
        const raw = $prefs.valueForKey(key);
        return raw ? JSON.parse(raw) || {} : {};
    } catch (e) {
        wgLog("读取存储失败：" + key + " -> " + wgErrText(e));
        return {};
    }
}

function wgSave(key, obj) {
    try {
        return $prefs.setValueForKey(JSON.stringify(obj || {}), key);
    } catch (e) {
        wgLog("写入存储失败：" + key + " -> " + wgErrText(e));
        return false;
    }
}

function wgHdr(headers, name) {
    const h = headers || {};
    const keys = Object.keys(h);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === name.toLowerCase()) return h[keys[i]];
    }
    return undefined;
}

function wgErrText(e) {
    if (!e) return "未知错误";
    if (typeof e === "string") return e;
    return String(e.message || e.error || "请求异常").slice(0, 120);
}

function wgSafeText(s) {
    let out = String(s === undefined || s === null ? "" : s);
    out = out.replace(/YZ[0-9A-Za-z]{20,}/g, "YZ***");
    out = out.replace(/\b[0-9a-fA-F]{28,40}\b/g, "<hex>");
    out = out.replace(/1[3-9]\d{9}/g, m => m.slice(0, 3) + "****" + m.slice(7));
    out = out.replace(/([?&](?:access_token|accessToken|login_ticket|ticket|sid)=)[^&#\s]+/gi, "$1***");
    return out;
}

function wgLog(msg) {
    try { console.log("[" + WG_NAME + "] " + wgSafeText(msg)); } catch (e) { return; }
}

function wgNotify(title, subtitle, body, options) {
    wgLog("弹窗通知｜标题=" + title + "｜副标题=" + subtitle);
    wgLog("弹窗正文：\n" + (body || ""));
    try { $notify(title, subtitle, body || "", options || {}); }
    catch (e) { wgLog("弹窗发送失败：" + wgErrText(e)); }
}

function wgPathOf(url) {
    try {
        const m = String(url || "").match(/^https?:\/\/([^\/]+)(\/[^?#]*)?/i);
        return m ? m[1] + (m[2] || "/") : String(url || "").split("?")[0];
    } catch (e) {
        return "unknown";
    }
}

function wgTail(v) {
    const s = String(v || "");
    return s ? ("尾号" + s.slice(-4)) : "无";
}

function wgCookieNamesText(cookieStr) {
    const obj = wgCkParse(cookieStr || "");
    return Object.keys(obj).join(",") || "无";
}

function wgSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function wgCkParse(str) {
    const out = {};
    String(str || "").split(";").forEach(part => {
        const p = part.trim();
        const i = p.indexOf("=");
        if (i > 0) {
            const k = p.slice(0, i).trim();
            if (k) out[k] = p.slice(i + 1).trim();
        }
    });
    return out;
}

function wgCkStr(obj) {
    return Object.keys(obj || {}).map(k => k + "=" + obj[k]).join("; ");
}

function wgSetCookieList(headers) {
    const raw = wgHdr(headers, "Set-Cookie");
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(x => String(x)).filter(Boolean);
    const s = String(raw);
    return s.split(/,\s*(?=[A-Za-z0-9_][A-Za-z0-9_.-]*=)/).map(x => x.trim()).filter(Boolean);
}

function wgMergeSetCookies(cookieStr, headers) {
    const obj = wgCkParse(cookieStr);
    wgSetCookieList(headers).forEach(line => {
        const semi = line.indexOf(";");
        const kv = (semi >= 0 ? line.slice(0, semi) : line).trim();
        const eq = kv.indexOf("=");
        if (eq <= 0) return;
        const k = kv.slice(0, eq).trim();
        const v = kv.slice(eq + 1);
        if ((v === "" && /Max-Age\s*=\s*0|1970/i.test(line)) || k === "guide-relation-params-order") delete obj[k];
        else obj[k] = v;
    });
    return obj;
}

function wgPinSessionCookie(cookieObj, sid) {
    const out = {};
    Object.keys(cookieObj || {}).forEach(k => { out[k] = cookieObj[k]; });
    if (sid) out["KDTWEAPPSESSIONID"] = sid;
    return out;
}

function wgDropSessionCookies(cookieObj) {
    const out = {};
    Object.keys(cookieObj || {}).forEach(k => {
        if (["KDTSESSIONID", "nobody_sign", "KDTWEAPPSESSIONID"].indexOf(k) < 0) out[k] = cookieObj[k];
    });
    return out;
}

function wgQuery(url) {
    const out = {};
    const i = String(url || "").indexOf("?");
    if (i < 0) return out;
    const qs = String(url).slice(i + 1).split("#")[0];
    qs.split("&").forEach(kv => {
        if (!kv) return;
        const eq = kv.indexOf("=");
        const k = eq >= 0 ? kv.slice(0, eq) : kv;
        const v = eq >= 0 ? kv.slice(eq + 1) : "";
        try { out[decodeURIComponent(k.replace(/\+/g, " "))] = decodeURIComponent(v.replace(/\+/g, " ")); }
        catch (e) { out[k] = v; }
    });
    return out;
}

function wgBuildQs(params) {
    return Object.keys(params || {}).filter(k => params[k] !== undefined && params[k] !== null && params[k] !== "").map(k => encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k]))).join("&");
}

function wgParseJson(s) {
    try { return JSON.parse(String(s || "")); }
    catch (e) {
        wgLog("JSON 解析失败：" + wgErrText(e) + "，文本长度=" + String(s || "").length);
        return null;
    }
}

function wgMaskMobile(m) {
    const s = String(m || "");
    if (/^\d{11}$/.test(s)) return s.slice(0, 3) + "****" + s.slice(7);
    if (s.length >= 7) return s.slice(0, 2) + "****" + s.slice(-2);
    return "";
}

function wgExtraDataObj(st, bizEnv) {
    const base = st.extraData && typeof st.extraData === "object" ? st.extraData : {};
    const ed = {
        sid: st.sid || "",
        version: st.version || base.version || WG_MP_VER,
        clientType: "weapp-miniprogram",
        client: "weapp",
        bizEnv: bizEnv !== undefined ? bizEnv : (base.bizEnv || "wsc"),
        ftime: Date.now()
    };
    if (base.uuid) ed.uuid = base.uuid;
    return ed;
}

function wgPinKdtCookie(cookieStr) {
    const obj = wgCkParse(cookieStr || "");
    obj["_kdt_id_"] = WG_KDT;
    return wgCkStr(obj);
}

function wgBodyParams(body) {
    if (!body) return {};
    if (typeof body === "object") return body;
    const str = String(body);
    try {
        const o = JSON.parse(str);
        if (o && typeof o === "object") return o;
    } catch (e) {}
    const out = {};
    str.split("&").forEach(kv => {
        const i = kv.indexOf("=");
        if (i > 0) {
            try { out[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); }
            catch (e) { out[kv.slice(0, i)] = kv.slice(i + 1); }
        }
    });
    return out;
}

function wgRefererAppId(headers) {
    const ref = String(wgHdr(headers, "Referer") || "");
    const m = ref.match(/servicewechat\.com\/([^\/]+)\//i);
    return m ? m[1] : "";
}

function wgIsOurShop(url, headers, body, respData, ed) {
    const q = wgQuery(url);
    const bp = wgBodyParams(body);
    const reqCkObj = wgCkParse(String(wgHdr(headers, "Cookie") || ""));
    const refApp = wgRefererAppId(headers);
    if (refApp && refApp !== WG_APPID) return false;
    const appCandidates = [refApp, q.app_id, q.appId, bp.app_id, bp.appId, ed && ed.app_id, ed && ed.appId, respData && respData.app_id, respData && respData.appId].map(x => String(x || "")).filter(Boolean);
    const kdtCandidates = [q.kdt_id, q.kdtId, bp.kdt_id, bp.kdtId, ed && ed.kdt_id, ed && ed.kdtId, respData && respData.kdtId, respData && respData.kdt_id, reqCkObj._kdt_id_].map(x => String(x || "")).filter(Boolean);
    if (appCandidates.indexOf(WG_APPID) >= 0) return true;
    if (kdtCandidates.indexOf(WG_KDT) >= 0) return true;
    return false;
}

function wgBaseParams(st) {
    const p = {
        app_id: WG_APPID,
        kdt_id: WG_KDT,
        appId: WG_APPID,
        kdtId: WG_KDT
    };
    if (st.accessToken) p.access_token = st.accessToken;
    return p;
}

function wgHeaders(st, isH5, useCookie, withEd, bizEnv) {
    const appId = st.appId || WG_APPID;
    const h = {
        "User-Agent": isH5 ? WG_UA_H5 : WG_UA_UIC,
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://servicewechat.com/" + appId + "/107/page-frame.html"
    };
    if (withEd !== false && st.sid) h["Extra-Data"] = JSON.stringify(wgExtraDataObj(st, bizEnv));
    if (useCookie && st.cookie) h["Cookie"] = wgPinKdtCookie(st.cookie);
    return h;
}

function wgHttp(url, method, headers, body, redirection) {
    const req = {
        url: url,
        method: method || "GET",
        headers: headers || {},
        opts: { hints: false, redirection: !!redirection, "auto-cookie": false }
    };
    if (body !== undefined && body !== null) req.body = typeof body === "string" ? body : JSON.stringify(body);
    const label = (req.method || "GET") + " " + wgPathOf(url);
    return $task.fetch(req).then(r => {
        const stCode = r && r.statusCode || 0;
        const bodyText = r && r.body || "";
        wgLog("网络请求完成：" + label + " -> HTTP " + stCode + "，返回长度=" + bodyText.length);
        return { status: stCode, headers: r && r.headers || {}, body: bodyText };
    }, err => {
        wgLog("网络请求异常：" + label + " -> " + wgErrText(err));
        throw new Error(wgErrText(err));
    });
}

async function wgGetJson(url, headers, redirection) {
    const r = await wgHttp(url, "GET", headers, undefined, redirection);
    const obj = wgParseJson(r.body);
    return { status: r.status, headers: r.headers, obj: obj, raw: r.body };
}

function wgMergeIntoJar(st, headers) {
    const merged = wgMergeSetCookies(st.cookie || "", headers);
    st.cookie = wgCkStr(wgPinSessionCookie(merged, st.sid));
}

function wgIsAuthMsg(code, msg) {
    const m = String(msg || "");
    if (Number(code) === 1000000002 || /已达最大参与次数|已签|已经签/i.test(m)) return false;
    return /token.*(?:invalid|expired|error)|未登录|请先登录|登录失效|登录过期|session.*(?:invalid|expired)|invalid.*session|未授权|授权过期/i.test(m);
}

function wgHttpUrlOk(u) {
    return /^https:\/\/h5\.youzan\.com\//i.test(String(u || ""));
}

function wgHttpResolve(base, loc) {
    try {
        if (!loc) return "";
        if (/^https:\/\//i.test(loc)) return loc;
        if (loc.indexOf("//") === 0) return "https:" + loc;
        const b = String(base).match(/^(https:\/\/[^\/]+)/);
        if (loc.charAt(0) === "/" && b) return b[1] + loc;
        const path = String(base).split("?")[0].split("#")[0];
        const dir = path.slice(0, path.lastIndexOf("/") + 1);
        return dir + loc;
    } catch (e) {
        return "";
    }
}

function wgShouldNotifySid(meta, sid, field, cooldownMs) {
    const now = Date.now();
    const lastSid = meta[field + "Sid"] || "";
    const lastAt = Number(meta[field + "At"] || 0);
    if (sid && lastSid === sid) return false;
    if (now - lastAt < (cooldownMs || 60000)) return false;
    meta[field + "Sid"] = sid || "";
    meta[field + "At"] = now;
    return true;
}

function wgCapture() {
    if (typeof $request === "undefined" || !$request) return;
    if (String($request.method || "GET").toUpperCase() === "OPTIONS") return;
    const url = String($request.url || "");
    const hostMatch = url.match(/^https?:\/\/([^\/]+)/i);
    const host = hostMatch ? hostMatch[1].toLowerCase() : "";
    const path = url.split("?")[0].replace(/^https?:\/\/[^\/]+/i, "") || "/";
    const q = wgQuery(url);
    const reqHeaders = $request.headers || {};
    const reqCk = String(wgHdr(reqHeaders, "Cookie") || "");
    const reqCkObj = wgCkParse(reqCk);
    let ed = {};
    const edRaw = wgHdr(reqHeaders, "Extra-Data");
    if (edRaw) {
        const parsed = typeof edRaw === "string" ? wgParseJson(edRaw) : edRaw;
        if (parsed && typeof parsed === "object") ed = parsed;
    }

    const state = wgLoad(WG_KEY);
    const meta = wgLoad(WG_META_KEY);
    const isResp = typeof $response !== "undefined" && $response;
    wgLog("捕获命中：" + (isResp ? "response" : "request") + " " + String($request.method || "GET").toUpperCase() + " " + wgPathOf(url));

    if (host === "uic.youzan.com" && path.indexOf("/passport/") === 0) {
        if (typeof $response !== "undefined" && $response && $response.body) {
            const obj = wgParseJson($response.body);
            const d = obj && Number(obj.code) === 0 ? obj.data : null;
            if (!wgIsOurShop(url, reqHeaders, $request && $request.body, d, ed)) {
                wgLog("auth 响应非卫岗店铺（appId/kdtId 不匹配），已忽略以防串店");
                return;
            }
            wgLog("auth 接口响应：code=" + (obj && obj.code) + "，含 sessionId=" + Boolean(d && d.sessionId) + "，含 accessToken=" + Boolean(d && d.accessToken));
            if (d && d.sessionId && d.accessToken) {
                const sid = String(d.sessionId);
                wgLog("捕获到登录态：sessionId=" + wgTail(sid) + "，手机号=" + (wgMaskMobile(d.mobile) || "未返回") + "，较原存储是否变化=" + (state.sid !== sid));
                let jarObj = {};
                if (state.sid && state.sid !== sid) jarObj = wgDropSessionCookies(wgCkParse(state.cookie || ""));
                else jarObj = wgCkParse(state.cookie || "");
                jarObj = wgMergeSetCookies(wgCkStr(jarObj), $response.headers || {});
                jarObj["KDTWEAPPSESSIONID"] = sid;
                const next = {
                    sid: sid,
                    accessToken: String(d.accessToken || ""),
                    refreshToken: d.refreshToken ? String(d.refreshToken) : (state.refreshToken || ""),
                    appId: q.app_id || q.appId || state.appId || WG_APPID,
                    kdtId: String(d.kdtId || q.kdt_id || q.kdtId || state.kdtId || WG_KDT),
                    version: ed.version || state.version || WG_MP_VER,
                    extraData: ed.sid !== undefined ? ed : (state.extraData || {}),
                    cookie: wgCkStr(jarObj),
                    mobile: d.mobile || state.mobile || "",
                    nickname: d.nickName || d.nickname || state.nickname || "",
                    userId: d.userId || state.userId || "",
                    checkInId: state.checkInId || "",
                    updatedAt: Date.now(),
                    source: "auth"
                };
                wgSave(WG_KEY, next);
                wgSave(WG_SEEN_KEY, next);
                if (!state.sid || state.sid !== sid) {
                    if (wgShouldNotifySid(meta, sid, "ckNotify", 5 * 60 * 1000)) {
                        wgSave(WG_META_KEY, meta);
                        const phone = wgMaskMobile(next.mobile);
                        wgNotify(WG_NAME, "登录凭证已自动获取", (phone ? "账号 " + phone + "\n" : "") + "已自动保存并开启会话续期");
                    } else {
                        wgLog("新 sid 已保存，但距上次通知不足冷却时间，本次只更新存储与日志、不重复弹窗");
                    }
                } else {
                    wgLog("同一 sessionId 再次登录响应，已静默刷新 accessToken/Cookie 到主存储（不重复弹窗）");
                }
            }
            return;
        }

        if (!wgIsOurShop(url, reqHeaders, $request.body, null, ed)) {
            wgLog("UIC 请求非卫岗店铺（appId/kdtId 不匹配），忽略凭证捕获");
            return;
        }
        const at = String(q.access_token || q.accessToken || "");
        const sid = String(ed.sid || reqCkObj.KDTWEAPPSESSIONID || "");
        wgLog("UIC 请求解析：sid=" + wgTail(sid) + "，accessToken长度=" + at.length + "，请求Cookie键=[" + wgCookieNamesText(reqCk) + "]");
        if (!sid || sid.length < 20) {
            wgLog("未携带有效 sid，已原样放行，不改动存储");
            return;
        }
        const seenJar = wgCkStr(wgPinSessionCookie(reqCkObj, sid));
        const seen = {
            sid: sid,
            accessToken: at || (state.sid === sid ? state.accessToken || "" : ""),
            appId: q.app_id || q.appId || WG_APPID,
            kdtId: String(q.kdt_id || q.kdtId || state.kdtId || WG_KDT),
            version: ed.version || state.version || WG_MP_VER,
            extraData: ed,
            cookie: seenJar,
            checkInId: state.checkInId || "",
            capturedAt: Date.now()
        };
        wgSave(WG_SEEN_KEY, seen);
        if (!state.sid) {
            const initState = Object.assign({}, seen, { mobile: "", nickname: "", userId: "", updatedAt: Date.now(), source: "header" });
            wgSave(WG_KEY, initState);
            if (wgShouldNotifySid(meta, sid, "ckNotify", 5 * 60 * 1000)) {
                wgSave(WG_META_KEY, meta);
                wgNotify(WG_NAME, "登录凭证已自动获取", "已自动保存，每日自动签到与续期");
            }
        } else if (state.sid === sid) {
            const mergedCk = {};
            const a = wgCkParse(state.cookie || "");
            const b = reqCkObj;
            Object.keys(a).forEach(k => { mergedCk[k] = a[k]; });
            Object.keys(b).forEach(k => { if (b[k] !== "") mergedCk[k] = b[k]; });
            const next = Object.assign({}, state, {
                accessToken: at || state.accessToken || "",
                cookie: wgCkStr(wgPinSessionCookie(mergedCk, sid)),
                version: ed.version || state.version || WG_MP_VER,
                extraData: Object.keys(ed).length ? ed : state.extraData || {},
                updatedAt: Date.now()
            });
            wgSave(WG_KEY, next);
            wgLog("UIC 同 sid 请求：已合并最新 Cookie/Token 到主存储");
        } else {
            wgLog("UIC 新 sid 与当前主存储不同：已存为候选（不直接覆盖主存储，待任务校验 hasLogin 后自动切换）");
        }
        return;
    }

    if (host === "h5.youzan.com") {
        if (!wgIsOurShop(url, reqHeaders, $request.body, null, ed)) return;
        const at = String(q.accessToken || q.access_token || "");
        const sid = String(ed.sid || reqCkObj.KDTWEAPPSESSIONID || "");
        const cid = q.checkinId || q.checkin_id || "";
        if (!sid || sid.length < 20) {
            if (cid && state.sid) {
                wgSave(WG_KEY, Object.assign({}, state, { checkInId: String(cid) }));
                wgLog("H5 请求无 sid，但更新到 checkInId=" + cid);
            } else {
                wgLog("H5 请求无有效 sid，已忽略凭证更新");
            }
            return;
        }
        const seen = {
            sid: sid,
            accessToken: at.length >= 20 ? at : (state.sid === sid ? state.accessToken || "" : ""),
            appId: q.app_id || q.appId || WG_APPID,
            kdtId: String(q.kdt_id || q.kdtId || reqCkObj._kdt_id_ || state.kdtId || WG_KDT),
            version: ed.version || state.version || WG_MP_VER,
            extraData: Object.keys(ed).length ? ed : state.extraData || {},
            cookie: wgCkStr(wgPinSessionCookie(reqCkObj, sid)),
            checkInId: String(cid || state.checkInId || ""),
            capturedAt: Date.now()
        };
        wgSave(WG_SEEN_KEY, seen);
        if (!state.sid) {
            wgSave(WG_KEY, Object.assign({}, seen, { mobile: "", nickname: "", userId: "", updatedAt: Date.now(), source: "h5" }));
            if (wgShouldNotifySid(meta, sid, "ckNotify", 5 * 60 * 1000)) {
                wgSave(WG_META_KEY, meta);
                wgNotify(WG_NAME, "登录凭证已自动获取", "已自动保存，每日自动签到与续期");
            }
        } else if (state.sid === sid) {
            const mergedCk = wgCkParse(state.cookie || "");
            Object.keys(reqCkObj).forEach(k => {
                if (["KDTSESSIONID", "KDTWEAPPSESSIONID", "nobody_sign", "_kdt_id_", "acw_tc"].indexOf(k) >= 0 || mergedCk[k] === undefined) mergedCk[k] = reqCkObj[k];
            });
            wgSave(WG_KEY, Object.assign({}, state, {
                accessToken: at.length >= 20 ? at : state.accessToken || "",
                cookie: wgCkStr(wgPinSessionCookie(mergedCk, sid)),
                checkInId: String(cid || state.checkInId || ""),
                updatedAt: Date.now()
            }));
            wgLog("H5 同 sid 请求：已合并最新会话 Cookie 到主存储（Cookie键=" + wgCookieNamesText(reqCk) + "）");
        } else {
            wgLog("H5 新 sid 与当前主存储不同：已存为候选 sid=" + wgTail(sid) + "，主存储保持不变");
        }
    }
}

async function wgCheckLogin(st, useCookie) {
    try {
        const u = WG_H5 + "/wscaccount/api/authorize/data.json?" + wgBuildQs(wgBaseParams(st));
        const r = await wgGetJson(u, wgHeaders(st, true, useCookie !== false && !!st.cookie, true, "wsc"), false);
        if (r.obj && r.headers) {
            const objCk = wgCkParse(st.cookie || "");
            const hasWeappCk = objCk.KDTWEAPPSESSIONID === st.sid;
            wgMergeIntoJar(st, r.headers);
            if (st.sid && !hasWeappCk) st.cookie = wgCkStr(wgPinSessionCookie(wgCkParse(st.cookie), st.sid));
        }
        const ui = r.obj && Number(r.obj.code) === 0 && r.obj.data ? r.obj.data.userInfo : null;
        if (ui && ui.hasLogin === true) {
            st.mobile = ui.mobile || st.mobile || "";
            st.nickname = ui.nickname || st.nickname || "";
            st.userId = ui.userId || st.userId || "";
            wgLog("登录态校验通过 hasLogin=true：账号=" + (wgMaskMobile(st.mobile) || "已登录") + "，sid=" + wgTail(st.sid));
            return { ok: true, user: ui };
        }
        wgLog("登录态校验未通过：code=" + (r.obj && r.obj.code) + "，hasLogin=" + (ui ? ui.hasLogin : "无") + "，msg=" + ((r.obj && r.obj.msg) || ("HTTP " + r.status)));
        return { ok: false, msg: (r.obj && r.obj.msg) || ("HTTP " + r.status) };
    } catch (e) {
        wgLog("登录态校验异常：" + wgErrText(e));
        return { ok: false, netError: true, msg: wgErrText(e) };
    }
}

async function wgRefreshCk(st) {
    wgLog("开始 CK 自动续期：sid=" + wgTail(st.sid) + "，Cookie键=[" + wgCookieNamesText(st.cookie) + "]");
    let ticket = "";
    try {
        const u = WG_UIC + "/passport/api/get-webview-ticket?" + wgBuildQs({
            app_id: st.appId || WG_APPID,
            kdt_id: st.kdtId || WG_KDT,
            access_token: st.accessToken || ""
        });
        const r = await wgGetJson(u, wgHeaders(st, false, true, true, ""), false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        if (r.obj && Number(r.obj.code) === 0 && r.obj.data && r.obj.data.ticket) {
            ticket = String(r.obj.data.ticket);
            wgLog("get-webview-ticket 成功：已获取新 login_ticket（服务端同时滚动续 30 天 KDTWEAPPSESSIONID）");
        } else {
            wgLog("get-webview-ticket 未返回票据：code=" + (r.obj && r.obj.code) + "，msg=" + ((r.obj && r.obj.msg) || "空返回"));
        }
    } catch (e) {
        wgLog("get-webview-ticket 请求失败：" + wgErrText(e));
    }

    if (ticket) {
        wgLog("使用 login_ticket 刷新 H5 会话 Cookie");
        try {
            const params = {
                login_ticket: ticket,
                weappType: "share",
                weappVersion: st.version || WG_MP_VER,
                mpVersion: st.version || WG_MP_VER,
                bizEnv: "wsc",
                accessToken: st.accessToken || "",
                kdt_id: st.kdtId || WG_KDT,
                isWeapp: 1
            };
            if (!st.accessToken && st.sid) params.sid = st.sid;
            let cur = WG_H5 + "/wscuser/scrm/missioncenter?" + wgBuildQs(params);
            for (let hop = 0; hop < 3; hop++) {
                if (!wgHttpUrlOk(cur)) {
                    wgLog("H5 续期地址非 h5.youzan.com，停止跟随");
                    break;
                }
                const r = await wgHttp(cur, "GET", wgHeaders(st, true, true, true, "wsc"), undefined, false);
                if (r.headers) wgMergeIntoJar(st, r.headers);
                const scNames = (wgSetCookieList(r.headers) || []).map(x => String(x).split("=")[0]).join(",");
                const loc = wgHdr(r.headers, "Location") || wgHdr(r.headers, "location") || "";
                wgLog("H5 续期 hop" + (hop + 1) + "：HTTP " + r.status + "，Set-Cookie键=[" + scNames + "]");
                if (r.status >= 301 && r.status <= 308 && loc) {
                    const next = wgHttpResolve(cur, String(loc));
                    if (!next || next.indexOf(WG_H5 + "/") !== 0) {
                        wgLog("跳转目标非 h5.youzan.com，停止跟随（会话已由 Extra-Data.sid 保证）");
                        break;
                    }
                    cur = next;
                    wgLog("继续跟随本域跳转：" + wgPathOf(cur));
                    continue;
                }
                break;
            }
        } catch (e) {
            wgLog("H5 login_ticket 续期异常（不影响 Extra-Data.sid 鉴权）：" + wgErrText(e));
        }
    } else {
        wgLog("未取得 login_ticket，跳过 H5 票据跳转，直接用现有 Cookie/sid 校验登录态");
    }
    const chk = await wgCheckLogin(st, true);
    wgLog("本轮 CK 续期校验结果：ok=" + chk.ok + (chk.ok ? "" : "，原因=" + (chk.msg || "")));
    return chk;
}

function wgPersistTaskState(st, startAt) {
    try {
        const cur = wgLoad(WG_KEY);
        if (cur.sid && st.sid && cur.sid !== st.sid && Number(cur.updatedAt || 0) > Number(startAt || 0)) {
            cur.checkInId = cur.checkInId || st.checkInId || "";
            wgSave(WG_KEY, cur);
            wgLog("任务执行期间捕获到更新的 sid，保留新凭证不被本次旧 sid 覆盖");
            return;
        }
        const next = Object.assign({}, cur, {
            sid: st.sid || cur.sid || "",
            accessToken: st.accessToken || cur.accessToken || "",
            refreshToken: st.refreshToken || cur.refreshToken || "",
            appId: st.appId || cur.appId || WG_APPID,
            kdtId: st.kdtId || cur.kdtId || WG_KDT,
            version: st.version || cur.version || WG_MP_VER,
            extraData: st.extraData || cur.extraData || {},
            cookie: st.cookie || cur.cookie || "",
            mobile: st.mobile || cur.mobile || "",
            nickname: st.nickname || cur.nickname || "",
            userId: st.userId || cur.userId || "",
            checkInId: st.checkInId || cur.checkInId || "",
            lastRefreshAt: st.lastRefreshAt || cur.lastRefreshAt || 0,
            updatedAt: Date.now()
        });
        wgSave(WG_KEY, next);
        if (next.sid) {
            const seen = wgLoad(WG_SEEN_KEY);
            if (!seen.sid || seen.sid === next.sid) wgSave(WG_SEEN_KEY, next);
        }
    } catch (e) {
        wgLog("保存任务状态异常：" + wgErrText(e));
    }
}

async function wgEnsureCk(st, seen) {
    if (st.sid || (st.cookie && st.cookie.indexOf("KDTSESSIONID=") >= 0)) {
        const r = await wgRefreshCk(st);
        if (r.ok) {
            st.lastRefreshAt = Date.now();
            return { ok: true, ckStatus: "已自动续期" };
        }
        if (!r.netError) {
            wgLog("票据续期校验未通过，尝试用现有凭证直接校验登录态");
            const direct = await wgCheckLogin(st, true);
            if (direct.ok) {
                st.lastRefreshAt = Date.now();
                return { ok: true, ckStatus: "会话有效" };
            }
        } else {
            wgLog("CK 校验遇到网络错误，本轮不判定为凭证失效");
            return { ok: false, network: true, msg: r.msg || "网络请求失败" };
        }
    } else {
        wgLog("本地无主 sid 且无 KDTSESSIONID，进入候选凭证检查");
    }

    const candidates = [];
    if (seen && seen.sid && seen.sid !== st.sid) candidates.push(seen);
    for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (c.kdtId && String(c.kdtId) !== WG_KDT) {
            wgLog("跳过非卫岗店铺的候选 sid（候选 kdtId 不匹配）");
            continue;
        }
        const cand = Object.assign({}, st, {
            sid: c.sid,
            accessToken: c.accessToken || "",
            appId: WG_APPID,
            kdtId: WG_KDT,
            cookie: wgPinKdtCookie(c.cookie || ""),
            version: c.version || st.version || WG_MP_VER,
            extraData: c.extraData || {}
        });
        wgLog("尝试候选 sid " + wgTail(c.sid) + " 自动续期并切换");
        const r = await wgRefreshCk(cand);
        if (r.ok) {
            st.sid = cand.sid;
            st.accessToken = cand.accessToken;
            st.cookie = cand.cookie;
            st.version = cand.version;
            st.extraData = cand.extraData;
            st.mobile = cand.mobile || st.mobile || "";
            st.nickname = cand.nickname || st.nickname || "";
            st.userId = cand.userId || st.userId || "";
            st.lastRefreshAt = Date.now();
            wgLog("候选 sid 通过续期与登录校验，已切换保存");
            return { ok: true, ckStatus: "已自动更新登录凭证", switched: true };
        }
        const chk = await wgCheckLogin(cand, true);
        if (chk.ok) {
            st.sid = cand.sid;
            st.accessToken = cand.accessToken;
            st.cookie = cand.cookie;
            st.version = cand.version;
            st.extraData = cand.extraData;
            wgLog("候选 sid 通过直接登录校验，已切换保存");
            return { ok: true, ckStatus: "已自动更新登录凭证", switched: true };
        }
        wgLog("候选 sid 直接校验结果：ok=" + chk.ok);
    }
    wgLog("主凭证与所有候选凭证均未通过 hasLogin 校验");
    return { ok: false, network: false, msg: "登录态已失效" };
}

async function wgFetchCheckinId(st) {
    try {
        const u = WG_H5 + "/wscump/checkin/check-in-info.json?" + wgBuildQs(wgBaseParams(st));
        const r = await wgGetJson(u, wgHeaders(st, true, true, true, "wsc"), false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        if (r.obj && Number(r.obj.code) === 0 && r.obj.data && r.obj.data.checkInId) {
            const cid = String(r.obj.data.checkInId);
            wgLog("动态获取 checkInId 成功：" + cid);
            return cid;
        }
        wgLog("动态获取 checkInId 未成功：code=" + (r.obj && r.obj.code));
    } catch (e) {
        wgLog("获取 checkInId 异常：" + wgErrText(e));
    }
    return "";
}

async function wgFetchActivity(st, cid) {
    try {
        const p = Object.assign({}, wgBaseParams(st), { checkinId: cid });
        const u = WG_H5 + "/wscump/checkin/get_activity_by_yzuid_v2.json?" + wgBuildQs(p);
        const r = await wgGetJson(u, wgHeaders(st, true, true, true, "wsc"), false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        if (r.obj) { r.obj._httpStatus = r.status; return r.obj; }
        return { code: -999, _httpStatus: r.status, msg: r.status ? "HTTP " + r.status : "网络返回为空" };
    } catch (e) {
        wgLog("查询签到状态异常：" + wgErrText(e));
        return { code: -1, _httpStatus: 0, msg: "网络异常：" + wgErrText(e) };
    }
}

async function wgSubmitCheckin(st, cid) {
    try {
        wgLog("提交签到请求：GET checkinV2.json，checkInId=" + cid);
        const p = Object.assign({}, wgBaseParams(st), { checkinId: cid });
        const u = WG_H5 + "/wscump/checkin/checkinV2.json?" + wgBuildQs(p);
        const r = await wgHttp(u, "GET", wgHeaders(st, true, true, true, "wsc"), undefined, false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        const o = wgParseJson(r.body);
        if (o) { o._httpStatus = r.status; return o; }
        return { code: -999, _httpStatus: r.status, msg: r.status ? "HTTP " + r.status : "网络返回为空" };
    } catch (e) {
        wgLog("签到请求网络异常：" + wgErrText(e) + "，稍后回读服务端签到状态确认");
        return { code: -1, _networkError: true, _httpStatus: 0, msg: "网络异常：" + wgErrText(e) };
    }
}

async function wgFetchMonth(st, cid) {
    try {
        const now = new Date(Date.now() + 8 * 3600 * 1000);
        const p = Object.assign({}, wgBaseParams(st), {
            checkin_id: cid,
            year: now.getUTCFullYear(),
            month: now.getUTCMonth() + 1
        });
        const u = WG_H5 + "/wscump/checkin/find_checkin_info_by_month.json?" + wgBuildQs(p);
        const r = await wgGetJson(u, wgHeaders(st, true, true, true, "wsc"), false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        if (r.obj && Number(r.obj.code) === 0 && r.obj.data) return r.obj.data;
        wgLog("月历查询未返回成功数据：code=" + (r.obj && r.obj.code));
    } catch (e) {
        wgLog("月历查询异常：" + wgErrText(e));
    }
    return null;
}

async function wgFetchPoints(st) {
    try {
        const u = WG_H5 + "/wscump/integral/user_points.json?" + wgBuildQs(wgBaseParams(st));
        const r = await wgGetJson(u, wgHeaders(st, true, true, true, "wsc"), false);
        if (r.headers) wgMergeIntoJar(st, r.headers);
        if (r.obj && Number(r.obj.code) === 0 && r.obj.data) {
            const d = r.obj.data;
            if (d.current_points !== undefined && d.current_points !== null) return Number(d.current_points);
            if (d.real_points !== undefined && d.real_points !== null) return Number(d.real_points);
        }
        wgLog("积分查询未返回成功数据：code=" + (r.obj && r.obj.code));
    } catch (e) {
        wgLog("积分查询异常：" + wgErrText(e));
    }
    return null;
}

function wgPrizeText(prizes) {
    if (!Array.isArray(prizes) || !prizes.length) return "";
    const parts = [];
    prizes.forEach(p => {
        if (!p || typeof p !== "object") return;
        const d = p.desc;
        if (d && typeof d === "object") {
            const mid = d.middle !== undefined ? d.middle : (d.amount !== undefined ? d.amount : "");
            const s = String(d.left || "") + String(mid) + String(d.right || "");
            if (s.trim()) parts.push(s.trim());
        } else if (typeof d === "string" && d.trim()) parts.push(d.trim());
        else {
            const s = p.title || p.name || "";
            if (s) parts.push(String(s));
        }
    });
    return parts.join("、");
}

function wgItemLabel(item) {
    if (!item || typeof item !== "object") return "";
    const infos = item.infos && typeof item.infos === "object" ? item.infos : {};
    const kind = typeof item.type === "string" ? item.type : "";
    let label = "";
    const title = typeof infos.title === "string" && infos.title.trim() ? infos.title.trim() : (typeof item.title === "string" ? item.title.trim() : (typeof item.desc === "string" ? item.desc.trim() : ""));
    const amount = infos.amount !== undefined && infos.amount !== null && infos.amount !== "" ? infos.amount : (item.amount !== undefined ? item.amount : "");
    const unit = infos.copyWriting || infos.unit || (kind === "credit" ? "积分" : "");

    if (title) {
        if (/^\d+(?:\.\d+)?$/.test(title) && unit) label = title + unit;
        else label = title;
    } else if (amount !== "") {
        label = String(amount) + String(unit || "");
    } else if (item.points !== undefined && item.points !== null) {
        label = String(item.points) + "积分";
    } else {
        label = kind === "credit" ? "积分" : kind === "coupon" ? "优惠券" : kind === "bonus" ? "赠品" : "奖励";
    }

    if (item.isSuccess === false) {
        const why = String(item.msg || item.failMsg || item.sendFailInfo || "").slice(0, 30);
        label += why ? "（发放失败：" + why + "）" : "（发放失败）";
    }
    return label;
}

function wgExtractEarned(d) {
    const out = [];
    if (!d || typeof d !== "object") return out;
    if (Array.isArray(d.list)) {
        d.list.forEach(item => {
            const s = wgItemLabel(item);
            if (s) out.push(s);
        });
    }
    if (!out.length && Array.isArray(d.prizes)) {
        d.prizes.forEach(p => {
            if (p && p.points !== undefined) out.push(String(p.points) + "积分");
            else {
                const s = wgItemLabel(p || {});
                if (s) out.push(s);
            }
        });
    }
    if (!out.length && (d.point || d.points)) out.push("+" + String(d.point || d.points) + "积分");
    return out;
}

function wgMilestoneLines(act) {
    const lines = [];
    const list = act && Array.isArray(act.rewards) ? act.rewards.slice() : [];
    list.sort((a, b) => (Number(a.duration) || 0) - (Number(b.duration) || 0));
    const days = act && typeof act.continuesDay === "number" && !isNaN(act.continuesDay) ? act.continuesDay : null;
    list.slice(0, 6).forEach(r => {
        const dur = Number(r.duration) || 0;
        const pt = wgPrizeText(r.prize) || r.name || r.title || "";
        const head = dur + "天" + (pt ? " " + pt : "");
        let stTxt = "";
        const fail = typeof r.sendFailInfo === "string" ? r.sendFailInfo.trim() : "";
        if (fail) stTxt = "发放异常（" + fail.slice(0, 24) + "）";
        else if (r.fetched === true || (r.receivedMark && !fail)) stTxt = "已发放";
        else if (days !== null && days >= dur) stTxt = "已达门槛";
        else if (days !== null) stTxt = "差 " + Math.max(0, dur - days) + " 天";
        lines.push(stTxt ? head + "：" + stTxt : head);
    });
    return lines;
}

async function wgRunTask() {
    const t0 = Date.now();
    wgLog("======== 开始执行「卫岗牛奶」签到任务 ========");
    try {
        await wgRunTaskInner();
    } catch (e) {
        wgLog("任务抛出未捕获异常：" + wgErrText(e));
        wgNotify(WG_NAME, "执行异常", wgErrText(e));
    } finally {
        wgLog("======== 签到任务结束，总耗时 " + (Date.now() - t0) + " ms ========");
    }
}

async function wgRunTaskInner() {
    const startAt = Date.now();
    const saved = wgLoad(WG_KEY);
    const seen = wgLoad(WG_SEEN_KEY);
    const st = Object.assign({
        sid: saved.sid || "",
        accessToken: saved.accessToken || "",
        cookie: saved.cookie || "",
        appId: saved.appId || WG_APPID,
        kdtId: saved.kdtId || WG_KDT,
        version: saved.version || WG_MP_VER,
        extraData: saved.extraData || {},
        mobile: saved.mobile || "",
        nickname: saved.nickname || "",
        userId: saved.userId || "",
        checkInId: saved.checkInId || ""
    });
    st.appId = WG_APPID;
    st.kdtId = WG_KDT;
    st.cookie = wgPinKdtCookie(st.cookie);

    if (!st.sid && seen.sid && (!seen.kdtId || String(seen.kdtId) === WG_KDT)) {
        st.sid = seen.sid;
        st.accessToken = seen.accessToken || st.accessToken;
        st.cookie = seen.cookie || st.cookie;
        st.extraData = seen.extraData || st.extraData;
        wgLog("主存储无 sid，先用捕获缓存中的候选 sid 启动");
    }
    wgLog("本地凭证概况：sid=" + wgTail(st.sid) + "，accessToken=" + (st.accessToken ? "已存" : "无") + "，Cookie长度=" + (st.cookie || "").length + "，候选sid=" + wgTail(seen.sid));

    wgLog("【步骤1】检查并自动续期 CK");
    const ck = await wgEnsureCk(st, seen);
    wgLog("CK 阶段结论：ok=" + ck.ok + "，状态=" + (ck.ckStatus || ck.msg || ""));
    if (!ck.ok) {
        wgPersistTaskState(st, startAt);
        if (ck.network) {
            wgNotify(WG_NAME, "网络请求失败", "登录态校验暂时无法连接服务器：" + (ck.msg || "") + "\n请稍后手动重跑任务");
        } else if (!st.sid) {
            wgNotify(WG_NAME, "未获取到登录凭证", "打开「卫岗牛奶」微信小程序进入「我的」或签到页，脚本会自动捕获凭证。", { "open-url": "weixin://" });
        } else {
            wgNotify(WG_NAME, "登录凭证已失效", "已尝试自动续期与新凭证切换均未通过校验。\n请打开「卫岗牛奶」微信小程序进入「我的」或签到页，脚本会自动获取新凭证。", { "open-url": "weixin://" });
        }
        return;
    }

    wgLog("【步骤2】获取签到活动 ID 与当前签到状态");
    let cid = await wgFetchCheckinId(st);
    if (cid) st.checkInId = cid;
    else {
        cid = st.checkInId || WG_CHECKIN_FALLBACK;
        wgLog("动态 checkInId 不可用，使用" + (st.checkInId ? "缓存" : "内置默认") + "值：" + cid);
    }
    st.checkInId = cid;
    wgLog("本次使用 checkInId=" + cid);

    let actRes = await wgFetchActivity(st, cid);
    if (Number(actRes.code) === 160540418) {
        wgLog("状态查询返回 160540418，刷新 checkInId 后重查一次");
        cid = (await wgFetchCheckinId(st)) || cid;
        st.checkInId = cid;
        actRes = await wgFetchActivity(st, cid);
    }
    if (actRes && Number(actRes.code) !== 0 && (wgIsAuthMsg(actRes.code, actRes.msg) || actRes._httpStatus === 401 || actRes._httpStatus === 403)) {
        wgLog("状态查询提示登录态异常，重新刷新 CK 后重查一次");
        await wgRefreshCk(st);
        actRes = await wgFetchActivity(st, cid);
    }
    wgLog("活动状态返回：code=" + (actRes && actRes.code) + "，msg=" + ((actRes && actRes.msg) || ""));
    if (actRes && actRes.data) {
        wgLog("活动字段：isOpen=" + actRes.data.isOpen + "，isCheckin=" + actRes.data.isCheckin + "，continuesDay(连签)=" + actRes.data.continuesDay + "，cycleTimes(周期)=" + actRes.data.cycleTimes + "，天数档位数量=" + (Array.isArray(actRes.data.rewards) ? actRes.data.rewards.length : 0));
    }

    if (!actRes || Number(actRes.code) !== 0 || !actRes.data) {
        wgPersistTaskState(st, startAt);
        wgNotify(WG_NAME, "获取签到信息失败", (actRes && actRes.msg ? actRes.msg : "未知返回") + (actRes ? "（code=" + actRes.code + "）" : ""));
        return;
    }

    let act = actRes.data;
    let signLine = "";
    let signedBefore = false;
    let earned = [];

    wgLog("【步骤3】执行签到与天数奖励发放核对");
    if (act.isOpen === false) {
        wgLog("活动 isOpen=false，跳过签到");
        signLine = "签到活动未开启或已结束";
    } else if (act.isCheckin === true) {
        wgLog("服务端 isCheckin=true，今日已签，跳过重复提交");
        signedBefore = true;
        signLine = "今日已签到";
    } else {
        wgLog("服务端 isCheckin=false，开始执行签到");
        let res = await wgSubmitCheckin(st, cid);
        if (res && res._networkError) {
            wgLog("签到请求网络异常，800ms 后回读 isCheckin 确认是否已提交成功");
            await wgSleep(800);
            const chk = await wgFetchActivity(st, cid);
            if (chk && Number(chk.code) === 0 && chk.data) {
                act = chk.data;
                if (act.isCheckin === true) {
                    res = { code: 0, data: { success: true, list: [] } };
                    wgLog("回读确认服务端已签到成功（网络异常实际已生效）");
                }
            }
        }

        if (res && Number(res.code) === 160540418) {
            wgLog("签到返回 160540418，刷新 checkInId 并重试一次");
            cid = (await wgFetchCheckinId(st)) || cid;
            st.checkInId = cid;
            actRes = await wgFetchActivity(st, cid);
            if (actRes && Number(actRes.code) === 0 && actRes.data) {
                act = actRes.data;
                if (act.isCheckin === true) {
                    signedBefore = true;
                    signLine = "今日已签到";
                }
            }
            if (!signLine) {
                res = await wgSubmitCheckin(st, cid);
            }
        }

        if (res && Number(res.code) !== 0 && (wgIsAuthMsg(res.code, res.msg) || res._httpStatus === 401 || res._httpStatus === 403)) {
            wgLog("签到返回登录态异常，刷新 CK 后重试一次");
            await wgRefreshCk(st);
            res = await wgSubmitCheckin(st, cid);
        }
        wgLog("签到结果：code=" + (res && res.code) + "，success=" + (res && res.data ? res.data.success : "无") + "，msg=" + ((res && (res.msg || res.message)) || "") + "，list条数=" + (res && res.data && Array.isArray(res.data.list) ? res.data.list.length : 0));

        if (signLine) {
            earned = [];
        } else if (res && Number(res.code) === 0) {
            const d = res.data || {};
            earned = wgExtractEarned(d);
            await wgSleep(500);
            try {
                const after = await wgFetchActivity(st, cid);
                if (after && Number(after.code) === 0 && after.data) {
                    act = after.data;
                    if (d.success === false && act.isCheckin !== true) signLine = "签到未生效（" + (res.msg || "请稍后重试") + "）";
                    else {
                        signLine = "签到成功";
                        if (!earned.length && Array.isArray(act.dailyRewards) && act.dailyRewards[0] && act.dailyRewards[0].desc) earned.push(String(act.dailyRewards[0].desc).replace(/^\+/, ""));
                    }
                } else if (d.success !== false) {
                    signLine = "签到成功";
                } else {
                    signLine = "签到未成功：" + (d.msg || res.msg || "服务端未确认");
                }
            } catch (e) {
                wgLog("签到后即时复核异常：" + wgErrText(e));
                signLine = d.success !== false ? "签到成功" : "签到未成功";
            }
        } else {
            const msg = (res && (res.msg || res.message)) || ("code=" + (res ? res.code : -1));
            if (/已签|已经签|签到过|已达最大参与次数|重复签到/i.test(String(msg))) {
                signedBefore = true;
                signLine = "今日已签到";
            } else if (Number(res && res.code) === 1000000002 || /userId must be|未注册|注册会员|开通会员/i.test(String(msg))) {
                signLine = "当前账号未开通该店会员（请先在小程序开通）";
            } else {
                signLine = "签到失败：" + String(msg).slice(0, 60);
            }
        }
    }

    const extra = await Promise.all([
        wgFetchActivity(st, cid).catch(() => null),
        wgFetchMonth(st, cid),
        wgFetchPoints(st)
    ]);
    const freshAct = extra[0] && Number(extra[0].code) === 0 && extra[0].data ? extra[0].data : null;
    const finalAct = freshAct || act;
    const month = extra[1];
    const points = extra[2];

    wgPersistTaskState(st, startAt);
    wgLog("【步骤4】汇总核对结果并写回存储");
    wgLog("天数奖励档位明细：" + (wgMilestoneLines(finalAct).join("；") || "无"));
    if (month && Array.isArray(month.checkin_date)) wgLog("本月已签天数：" + month.checkin_date.length);
    else wgLog("本月日历数据未获取到，通知中省略该项");
    wgLog("当前积分：" + (points !== null ? points : "未获取到"));
    wgLog("签到结论：" + signLine + "；本次获得：" + (earned.join("、") || "无明细"));

    const cont = finalAct && typeof finalAct.continuesDay === "number" && !isNaN(finalAct.continuesDay) ? finalAct.continuesDay : null;
    const signOk = /签到成功|今日已签到/.test(signLine);
    let sub = signOk ? (signLine.indexOf("签到成功") === 0 ? "签到成功" : "今日已签到") : "签到未完成";
    if (cont !== null) sub += " · 连签 " + cont + " 天";

    const lines = [];
    lines.push("签到：" + signLine.replace(/^签到：/, ""));
    if (earned.length) lines.push("本次获得：" + earned.slice(0, 6).join("、"));

    const ms = wgMilestoneLines(finalAct);
    if (ms.length) lines.push("天数奖励：" + ms.join("；"));

    const tail = [];
    if (month && Array.isArray(month.checkin_date)) tail.push("本月已签 " + month.checkin_date.length + " 天");
    if (typeof points === "number" && !isNaN(points)) tail.push("当前积分 " + points);
    if (tail.length) lines.push(tail.join(" · "));
    lines.push("CK：" + ck.ckStatus);

    wgNotify(WG_NAME, sub, lines.join("\n"));
}

if (typeof $request !== "undefined" && $request) {
    try { wgCapture(); } catch (e) { wgLog("捕获脚本处理异常：" + wgErrText(e)); }
    $done({});
} else {
    wgRunTask().catch(function (e) {
        wgLog("任务兜底异常：" + wgErrText(e));
        wgNotify(WG_NAME, "执行异常", wgErrText(e));
    }).then(function () {
        try { $done(); } catch (e) { wgLog("结束回调异常：" + wgErrText(e)); }
    });
}
