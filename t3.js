//2026/12/22
/*
@Name：T3打车签到与福气任务（自动获取CK/自动签到/自动领取与完成任务/自动刷新CK）
@Author：TG@ZenMoFiShi
@Version：1.0.0
[rewrite_local]
^https:\/\/passenger\.t3go\.cn\/ url script-request-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/t3.js?v=1.0.0
^https:\/\/passenger\.t3go\.cn\/cua-user-api-c\/api\/passenger\/v1\/wpn\/checkLogin url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/t3.js?v=1.0.0

[task_local]
18 9 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/t3.js?v=1.0.0, tag=T3打车签到与福气任务, require-devices=18784FD7C73A, enabled=true

[MITM]
hostname = passenger.t3go.cn
*/

const T3_NAME = "T3打车";
const T3_STATE_KEY = "t3_qx_state_v1";
const T3_HOST = "https://passenger.t3go.cn";
const T3_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x1800512d) NetType/WIFI Language/zh_CN miniProgram/wxe241a1d8464bc578";
const T3_DEFAULT_CITY = "110101";
const T3_DEFAULT_LAT = 39.9042;
const T3_DEFAULT_LNG = 116.4074;
const T3_GRAY_VERSION = "P_i_2.0.4";
const T3_AUTH_CODES = [4012, 4018, 4019, 4020, 4021, 4117];
const T3_AUTO_EVENTS = { SHARE_SOMETHING: 1, INTEREST_T3_WE_CHAT_ACCOUNT: 1, APP_OPEN_PUSH: 1, BROWSE_PAGE: 1 };
const T3_SUB_NAMES = {
    COMPLETE_FIRST_ORDER: "完成首单",
    FIRST_INPUT_START_POINT: "首次输入出发地",
    FIRST_INPUT_END_POINT: "首次输入目的地",
    FIRST_CALL: "首次呼叫",
    PAYMENT_ORDER: "支付订单",
    COMMON_ADDRESS: "添加常用地址",
    MEMBER_SHOPPING_MALL: "福利商城购物",
    EVALUATE_DRIVER: "评价司机"
};

function t3Header(headers, name) {
    const keys = Object.keys(headers || {});
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === String(name).toLowerCase()) return String(headers[keys[i]] || "");
    }
    return "";
}

function t3Log(text) {
    console.log("[T3打车] " + text);
}

function t3Error(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function t3Sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function t3Today() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function t3Load() {
    try { return JSON.parse($prefs.valueForKey(T3_STATE_KEY) || "{}") || {}; } catch (e) { return {}; }
}

function t3Save(st) {
    $prefs.setValueForKey(JSON.stringify(st), T3_STATE_KEY);
}

function t3Defaults(st) {
    if (!/^\d{6}$/.test(String(st.cityCode || ""))) st.cityCode = T3_DEFAULT_CITY;
    let lat = Number(st.lat);
    let lng = Number(st.lng);
    if (!isFinite(lat) || lat <= 3 || lat >= 54) st.lat = T3_DEFAULT_LAT;
    if (!isFinite(lng) || lng <= 73 || lng >= 136) st.lng = T3_DEFAULT_LNG;
    if (!st.grayVersion) st.grayVersion = T3_GRAY_VERSION;
    return st;
}

function t3IsAuthError(json) {
    if (!json) return false;
    const code = Number(json.code !== undefined ? json.code : json.errCode);
    const errCode = Number(json.errCode);
    if (T3_AUTH_CODES.indexOf(code) >= 0 || T3_AUTH_CODES.indexOf(errCode) >= 0) return true;
    const msg = String(json.msg || json.message || "");
    if (json.success === false && code === 500 && /(登录|过期|token)/i.test(msg)) return true;
    return false;
}

function t3IsOk(json) {
    if (!json) return false;
    if (json.success === false) return false;
    if (json.success === true) return true;
    return Number(json.code) === 200;
}

function t3Notify(subtitle, message) {
    $notify(T3_NAME, subtitle, message || "");
}

function t3ScanLocation(obj, out, depth) {
    if (!obj || typeof obj !== "object" || depth > 3) return;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = obj[k];
        if (v && typeof v === "object") {
            t3ScanLocation(v, out, depth + 1);
            continue;
        }
        const lk = k.toLowerCase();
        if (out.cityCode === undefined && (lk === "citycode" || lk === "areacode" || lk === "adcode") && /^\d{6}$/.test(String(v))) out.cityCode = String(v);
        if (out.lat === undefined && (lk === "lat" || lk === "latitude")) {
            const n = Number(v);
            if (isFinite(n) && n > 3 && n < 54) out.lat = n;
        }
        if (out.lng === undefined && (lk === "lng" || lk === "longitude")) {
            const n = Number(v);
            if (isFinite(n) && n > 73 && n < 136) out.lng = n;
        }
    }
}

function t3ApplyToken(st, token, source) {
    token = String(token || "").trim();
    if (!token || token.length < 8 || token.length > 500 || !/^[A-Za-z0-9._~+/=%:-]+$/.test(token)) return false;
    if (st.token === token) return false;
    const first = !st.token;
    st.token = token;
    st.updatedAt = Date.now();
    t3Save(st);
    t3Log("CK 已" + (first ? "获取" : "更新") + "（" + source + "）");
    try {
        if (first) t3Notify("CK 获取成功", "登录凭证已自动保存，将每日签到并完成福气任务");
        else t3Notify("CK 已更新", "登录凭证已自动更新");
    } catch (e) {}
    return true;
}

function t3CaptureRequest(req) {
    const headers = (req && req.headers) || {};
    const st = t3Defaults(t3Load());
    let changed = false;
    let token = t3Header(headers, "token").trim();
    if (!token && req && req.url) {
        const m = String(req.url).match(/[?&](?:miniToken|token)=([^&#]+)/);
        if (m) token = decodeURIComponent(m[1]);
    }
    if (token) {
        if (t3ApplyToken(st, token, "请求头")) changed = true;
    }
    const gray = t3Header(headers, "grayversion").trim();
    if (gray && st.grayVersion !== gray) { st.grayVersion = gray; changed = true; }
    if (changed) t3Save(st);
}

function t3CaptureBody(req) {
    if (!req || !req.body) return;
    let data = null;
    const raw = String(req.body);
    try { data = JSON.parse(raw); } catch (e) {
        if (raw.indexOf("=") > 0) {
            data = {};
            raw.split("&").forEach(pair => {
                const idx = pair.indexOf("=");
                if (idx > 0) {
                    const k = decodeURIComponent(pair.slice(0, idx));
                    const v = decodeURIComponent(pair.slice(idx + 1));
                    data[k] = v;
                }
            });
        }
    }
    if (!data || typeof data !== "object") return;
    const found = {};
    const top = {};
    Object.keys(data).forEach(k => {
        const lk = k.toLowerCase();
        if (lk === "citycode" || lk === "areacode" || lk === "adcode") top.cityCode = String(data[k]);
        if (lk === "lat" || lk === "latitude") { const n = Number(data[k]); if (isFinite(n)) top.lat = n; }
        if (lk === "lng" || lk === "longitude") { const n = Number(data[k]); if (isFinite(n)) top.lng = n; }
    });
    t3ScanLocation(top, found, 0);
    if (found.cityCode === undefined || found.lat === undefined || found.lng === undefined) {
        const all = {};
        t3ScanLocation(data, all, 0);
        if (found.cityCode === undefined && all.cityCode !== undefined) found.cityCode = all.cityCode;
        if (found.lat === undefined && all.lat !== undefined) found.lat = all.lat;
        if (found.lng === undefined && all.lng !== undefined) found.lng = all.lng;
    }
    const st = t3Defaults(t3Load());
    let changed = false;
    if (found.cityCode && /^\d{6}$/.test(found.cityCode) && st.cityCode !== found.cityCode) { st.cityCode = found.cityCode; changed = true; }
    if (found.lat !== undefined && isFinite(found.lat) && found.lat > 3 && found.lat < 54 && Number(st.lat) !== found.lat) { st.lat = found.lat; changed = true; }
    if (found.lng !== undefined && isFinite(found.lng) && found.lng > 73 && found.lng < 136 && Number(st.lng) !== found.lng) { st.lng = found.lng; changed = true; }
    if (changed) t3Save(st);
}

function t3CaptureResponse(resp) {
    const url = String((resp && resp.url) || "");
    if (!/wpn\/checkLogin/.test(url)) return;
    let j = null;
    try { j = JSON.parse(resp.body || ""); } catch (e) { return; }
    if (!j || j.success !== true) return;
    const d = j.data || {};
    const st = t3Defaults(t3Load());
    const token = d.token || d.accessToken || (d.data && d.data.token) || "";
    const rt = d.refreshToken || d.refresh_token || (d.data && d.data.refreshToken) || "";
    let changed = false;
    if (token) { if (t3ApplyToken(st, token, "登录响应")) changed = true; }
    if (rt && st.refreshToken !== rt) { st.refreshToken = rt; changed = true; }
    if (d.uuid && st.uuid !== d.uuid) { st.uuid = d.uuid; changed = true; }
    if (d.mobile && st.mobile !== d.mobile) { st.mobile = d.mobile; changed = true; }
    if (changed) t3Save(st);
}

function t3Http(method, url, body, headers) {
    const opt = { url: url, method: method, headers: headers || {} };
    if (body !== undefined && body !== null && method !== "GET") opt.body = typeof body === "string" ? body : JSON.stringify(body);
    return $task.fetch(opt).then(resp => {
        const status = Number((resp && resp.statusCode) || 0);
        const text = (resp && resp.body) || "";
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        return { status: status, text: text, json: json };
    });
}

async function t3Api(prefix, path, body, opt) {
    opt = opt || {};
    const st = t3Defaults(t3Load());
    const token = opt.token !== undefined ? opt.token : st.token;
    const headers = {
        "Content-Type": "application/json;charset=UTF-8",
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://static.t3go.cn",
        "Referer": "https://static.t3go.cn/t3-member/",
        "User-Agent": T3_UA,
        "grayVersion": st.grayVersion || T3_GRAY_VERSION
    };
    if (token) headers.token = token;
    if (opt.riskDeviceToken) headers.riskDeviceToken = opt.riskDeviceToken;
    if (opt.headers) Object.keys(opt.headers).forEach(k => { headers[k] = opt.headers[k]; });
    let r;
    try {
        r = await t3Http("POST", T3_HOST + prefix + path, body || {}, headers);
    } catch (e) {
        const err = new Error("网络请求失败：" + t3Error(e));
        err.t3Network = true;
        throw err;
    }
    if (!r.json) throw new Error("HTTP " + r.status + " 非 JSON 响应");
    const json = r.json;
    t3Log(path + " -> " + (json.code !== undefined ? json.code : r.status) + (json.msg ? " " + json.msg : ""));
    if (t3IsAuthError(json)) {
        const err = new Error(json.msg || json.message || "登录凭证已失效");
        err.t3NeedLogin = true;
        throw err;
    }
    return json;
}

async function t3GetRiskToken() {
    try {
        const r = await t3Http("GET", "https://dingxiang.t3go.cn:8663/udid/c1", null, { "Param": "j10086", "User-Agent": T3_UA });
        const j = r.json || {};
        const d = j.data !== undefined ? j.data : (j.result !== undefined ? j.result : j.token);
        if (typeof d === "string" && d) return d;
        if (d && typeof d === "object" && d.token) return String(d.token);
    } catch (e) {}
    return "";
}

async function t3GetAccount() {
    let data = null;
    try {
        const j = await t3Api("/member-app-api", "/api/integral/detail/queryAccount", { source: "1" });
        if (t3IsOk(j)) data = j.data || {};
    } catch (e) {
        if (e.t3NeedLogin) throw e;
    }
    if (!data || data.totalAccount === undefined) {
        try {
            const j2 = await t3Api("/member-app-api", "/api/integral/detail/available", {});
            if (t3IsOk(j2)) data = j2.data || data || {};
        } catch (e) {
            if (e.t3NeedLogin) throw e;
        }
    }
    return data || {};
}

function t3CountSignDays(infos, today) {
    let n = 0;
    (infos || []).forEach(item => {
        if (!item) return;
        if (item.isSure) n++;
        else if (String(item.signDate || "") < today) n = 0;
    });
    return n;
}

async function t3DoSign(st) {
    const today = t3Today();
    let signed = false;
    let days = 0;
    let pageData = null;
    try {
        const j = await t3Api("/member-app-api", "/api/v1/sign/pageData", {});
        if (t3IsOk(j)) {
            const d = j.data || {};
            pageData = d;
            const infos = Array.isArray(d.signInfos) ? d.signInfos : [];
            const todayItem = infos.filter(x => x && x.signDate === today)[0];
            signed = !!(todayItem && todayItem.isSure) || infos.some(x => x && x.signDate === today && x.isSure);
            days = t3CountSignDays(infos, today);
        }
    } catch (e) {
        if (e.t3NeedLogin) throw e;
    }
    if (signed) return { signed: true, already: true, days: days };
    const risk = await t3GetRiskToken();
    let j;
    try {
        j = await t3Api("/member-app-api", "/api/v1/sign/signIn", {
            cityCode: st.cityCode,
            lat: Number(st.lat),
            lng: Number(st.lng),
            source: "4"
        }, { riskDeviceToken: risk });
    } catch (e) {
        if (e.t3NeedLogin) throw e;
        return { signed: false, error: t3Error(e) };
    }
    const code = Number(j.code);
    if (code === 31000) return { signed: true, already: true, days: days, msg: j.msg || "请勿重复签到" };
    if (code === 31001) return { signed: false, ended: true, error: j.msg || "活动已结束" };
    if (t3IsOk(j)) {
        let arr = Array.isArray(j.data) ? j.data : (j.data ? [j.data] : []);
        const main = arr.filter(x => Number(x.isSureCounter) === 0)[0] || arr[0] || {};
        const extra = arr.filter(x => Number(x.isSureCounter) === 1)[0] || {};
        let reward = Number(main.rewardNum || 0);
        let coupon = 0;
        if (extra && extra.rewardNum) {
            if (String(extra.rewardTypeCode || "") === "coupon") coupon = Number(extra.rewardNum || 0);
            else reward += Number(extra.rewardNum || 0);
        }
        const newDays = Number(main.signDays || main.counterDay || main.continuousDays || days || 0);
        return { signed: true, already: false, reward: reward, coupon: coupon, days: newDays, date: main.signDate || today };
    }
    return { signed: false, error: j.msg || ("签到失败(" + code + ")") };
}

async function t3VisitReport() {
    try {
        const q = await t3Api("/member-app-api", "/api/v1/sign/queryTodayVisit", { bizType: "1" });
        const cnt = Number(q && q.data && (q.data.data !== undefined ? q.data.data : q.data)) || 0;
        if (!cnt) await t3Api("/member-app-api", "/api/v1/sign/addVisit", { bizType: "1" });
    } catch (e) {
        if (e.t3NeedLogin) throw e;
    }
}

async function t3ReceivePending(st, account) {
    const list = [];
    if (account && Array.isArray(account.receives)) account.receives.forEach(x => list.push(x));
    let count = 0;
    let amount = 0;
    let needAll = false;
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || item.isReceived || item.isExpired) continue;
        const amt = Number(item.receiveAmount || item.amount || 0);
        if (!(amt > 0)) continue;
        const jid = item.journeyId || item.orderId || item.id || "";
        if (!jid) { needAll = true; continue; }
        try {
            const j = await t3Api("/member-app-api", "/api/integral/detail/receiveScore", { journeyId: jid });
            if (t3IsOk(j)) { count++; amount += amt; }
        } catch (e) {
            if (e.t3NeedLogin) throw e;
        }
    }
    if (needAll) {
        try {
            const j = await t3Api("/member-app-api", "/api/integral/detail/receiveAllScore", {});
            if (t3IsOk(j)) count++;
        } catch (e) {
            if (e.t3NeedLogin) throw e;
        }
    }
    return { count: count, amount: amount };
}

function t3ExtractTasks(j) {
    const d = j && j.data;
    if (Array.isArray(d)) return d;
    if (d && Array.isArray(d.list)) return d.list;
    if (d && Array.isArray(d.taskList)) return d.taskList;
    if (j && Array.isArray(j.list)) return j.list;
    return [];
}

async function t3Receive(st, taskUuid, receiveType, rewardRecordUuid) {
    const body = { receiveType: receiveType, taskUuid: taskUuid, cityCode: st.cityCode };
    if (receiveType === "REWARD") body.rewardRecordUuid = rewardRecordUuid || "";
    let j;
    try {
        j = await t3Api("/member-app-api", "/api/taskCenter/receive", body);
    } catch (e) {
        if (e.t3NeedLogin) throw e;
        return { ok: false, msg: t3Error(e) };
    }
    const d = (j && j.data) || {};
    const ok = Number(j.code) === 200 && d.receiveStatus === "SUCCESS";
    return { ok: ok, msg: d.tips || j.msg || "", json: j };
}

async function t3RunTasks(st, cfgData) {
    const stats = { claimed: 0, completed: 0, rewards: 0, rewardAmount: 0, manual: [], failed: 0 };
    const tc = cfgData.taskCfg || {};
    let taskUuidList = [];
    if (Array.isArray(tc.taskList)) {
        tc.taskList.forEach(x => {
            if (!x) return;
            if (typeof x === "string" && x) taskUuidList.push(x);
            else if (typeof x === "object") {
                const u = x.taskUuid || x.uuid || x.taskId || "";
                if (u) taskUuidList.push(u);
            }
        });
    }
    if (!taskUuidList.length) return stats;
    const triedComplete = {};
    const triedReward = {};
    for (let round = 0; round < 4; round++) {
        let j;
        try {
            j = await t3Api("/member-app-api", "/api/taskCenter/findTaskOrAcquiredListForTb", {
                taskUuidList: taskUuidList,
                cityCode: st.cityCode,
                taskType: "1",
                sourceType: "H5"
            });
        } catch (e) {
            if (e.t3NeedLogin) throw e;
            break;
        }
        if (!t3IsOk(j)) break;
        const tasks = t3ExtractTasks(j);
        if (!tasks.length) break;
        let acted = false;
        for (let ti = 0; ti < tasks.length; ti++) {
            const task = tasks[ti];
            if (!task) continue;
            const status = Number(task.buttonStatus);
            const taskUuid = task.taskUuid || "";
            if (!taskUuid) continue;
            const subs = Array.isArray(task.subTaskList) ? task.subTaskList : [];
            if (status === 0) {
                const r = await t3Receive(st, taskUuid, "TASK_PACKAGE", "");
                if (r.ok) { stats.claimed++; acted = true; }
                else stats.failed++;
                continue;
            }
            if (status === 1) {
                let handled = false;
                const list = subs.length ? subs : [task];
                for (let si = 0; si < list.length; si++) {
                    const sub = list[si] || {};
                    if (Number(sub.rewardStatus) === 2) continue;
                    const type = sub.taskSubType || task.taskSubType || "";
                    if (!type) continue;
                    const key = taskUuid + ":" + type;
                    if (triedComplete[key]) { handled = true; continue; }
                    if (type === "OPEN_FOOT_PRINT") {
                        triedComplete[key] = 1;
                        try {
                            const r = await t3Api("/member-app-api", "/api/taskCenter/joinTaskEvent", { eventType: "OPEN_FOOT_PRINT" });
                            if (t3IsOk(r)) { stats.completed++; acted = true; }
                            handled = true;
                        } catch (e) { if (e.t3NeedLogin) throw e; }
                    } else if (T3_AUTO_EVENTS[type]) {
                        triedComplete[key] = 1;
                        if (type === "INTEREST_T3_WE_CHAT_ACCOUNT") {
                            try { await t3Api("/passenger-activity-api", "/api/officialAccount/queryByPassengerUuid", {}); } catch (e) { if (e.t3NeedLogin) throw e; }
                        }
                        let body;
                        if (type === "BROWSE_PAGE") body = { eventType: "BROWSE_PAGE", eventTime: Date.now(), taskUuid: taskUuid };
                        else body = { eventType: type };
                        try {
                            const r = await t3Api("/member-app-api", "/api/taskCenter/reportEvent", body);
                            if (t3IsOk(r)) { stats.completed++; acted = true; }
                            handled = true;
                        } catch (e) { if (e.t3NeedLogin) throw e; }
                    } else {
                        const nm = T3_SUB_NAMES[type] || task.taskName || type;
                        if (stats.manual.indexOf(nm) < 0) stats.manual.push(nm);
                        handled = true;
                    }
                }
                if (handled) continue;
                continue;
            }
            if (status === 2) {
                const list = subs.length ? subs : [task];
                for (let si = 0; si < list.length; si++) {
                    const sub = list[si] || {};
                    const rrid = sub.rewardRecordUuid || "";
                    if (!rrid) continue;
                    if (Number(sub.rewardStatus) === 2) continue;
                    const key = taskUuid + ":" + rrid;
                    if (triedReward[key]) continue;
                    triedReward[key] = 1;
                    const r = await t3Receive(st, taskUuid, "REWARD", rrid);
                    if (r.ok) {
                        stats.rewards++;
                        const amt = Number(sub.sendQty || sub.rewardNum || 0);
                        if (amt > 0) stats.rewardAmount += amt;
                        acted = true;
                    }
                }
                continue;
            }
        }
        if (!acted) break;
        await t3Sleep(1500);
    }
    return stats;
}

async function t3GetExchange(st) {
    try {
        const j = await t3Api("/member-app-api", "/api/v1/sm/v3/scoreExchange", {
            cityCode: st.cityCode,
            lat: Number(st.lat),
            lng: Number(st.lng)
        });
        if (t3IsOk(j)) {
            const d = j.data || {};
            let best = d.bestSpu || null;
            if (!best && Array.isArray(d.spuList) && d.spuList.length) best = d.spuList[0];
            return { best: best, raw: d };
        }
    } catch (e) {
        if (e.t3NeedLogin) throw e;
    }
    return { best: null, raw: null };
}

function t3CollectSpuCodes(obj, out) {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.spuCode === "string" && obj.spuCode && out.indexOf(obj.spuCode) < 0) out.push(obj.spuCode);
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) t3CollectSpuCodes(obj[keys[i]], out);
}

async function t3GetExchangeGoods(st) {
    try {
        const info = await t3Api("/mall-app-api", "/api/v1/page/info", { pageType: "6" }, { token: "" });
        if (!t3IsOk(info)) return [];
        const codes = [];
        t3CollectSpuCodes(info.data || {}, codes);
        if (!codes.length) return [];
        const r = await t3Api("/mall-app-api", "/api/v1/page/resource", { cityCode: st.cityCode, spuCodes: codes });
        if (!t3IsOk(r)) return [];
        const arr = Array.isArray(r.data) ? r.data : (r.data && Array.isArray(r.data.list) ? r.data.list : []);
        const out = [];
        const seen = {};
        for (let i = 0; i < arr.length; i++) {
            const x = arr[i] || {};
            const name = x.skuName || x.spuName || "";
            const cost = Number(x.skuSellIntegral || 0);
            const status = x.skuStatus === undefined ? 1 : Number(x.skuStatus);
            const availRaw = x.availableNum;
            const avail = availRaw === undefined ? 1 : Number(availRaw);
            if (!name || !(cost > 0) || status !== 1 || avail <= 0) continue;
            const key = name + "|" + cost;
            if (seen[key]) continue;
            seen[key] = 1;
            out.push({ name: name, cost: cost, avail: avail });
        }
        out.sort((a, b) => a.cost - b.cost || b.avail - a.avail);
        return out;
    } catch (e) {
        if (e.t3NeedLogin) throw e;
        return [];
    }
}

async function t3TryRefresh(st) {
    if (!st.refreshToken) return false;
    const cands = [
        { prefix: "/open-app-api", path: "/api/common/v1/account/refreshToken", useAccessToken: true },
        { prefix: "/cua-user-api-c", path: "/api/passenger/v1/wpn/refreshToken", useAccessToken: false },
        { prefix: "/cua-user-api-c", path: "/api/passenger/v1/wpn/refresh", useAccessToken: false },
        { prefix: "/member-app-api", path: "/api/passenger/v1/wpn/refreshToken", useAccessToken: false }
    ];
    for (let i = 0; i < cands.length; i++) {
        try {
            const r = await t3Http("POST", T3_HOST + cands[i].prefix + cands[i].path, { refreshToken: st.refreshToken }, {
                "Content-Type": "application/json;charset=UTF-8",
                "User-Agent": T3_UA,
                "grayVersion": st.grayVersion || T3_GRAY_VERSION,
                "token": cands[i].useAccessToken ? st.token : st.refreshToken
            });
            const j = r.json;
            if (!j || j.success === false || t3IsAuthError(j)) continue;
            const d = j.data || {};
            const nt = d.token || d.accessToken || (d.data && d.data.token) || "";
            if (nt) {
                st.token = nt;
                if (d.refreshToken) st.refreshToken = d.refreshToken;
                st.updatedAt = Date.now();
                t3Save(st);
                t3Log("CK 已自动续期");
                return true;
            }
        } catch (e) {}
    }
    return false;
}

async function t3Execute() {
    const st = t3Defaults(t3Load());
    if (!st.token) {
        t3Notify("未获取 CK", "请打开 T3 小程序「省钱中心」页一次，QX 会自动捕获登录凭证");
        return;
    }
    let cfg;
    try {
        cfg = await t3Api("/member-app-api", "/api/v1/sm/v3/pageCfg", { areaCode: st.cityCode });
    } catch (e) {
        if (e.t3NeedLogin) {
            const ok = await t3TryRefresh(st);
            if (ok) cfg = await t3Api("/member-app-api", "/api/v1/sm/v3/pageCfg", { areaCode: st.cityCode });
            else throw e;
        } else throw e;
    }
    const cfgOk = t3IsOk(cfg);
    const cfgData = (cfg && cfg.data) || {};
    if (!cfgOk && cfg && cfg.msg) t3Log("配置接口提示：" + cfg.msg);
    const signOn = String(cfgData.signOnOff !== undefined ? cfgData.signOnOff : "1") === "1";
    const taskOn = String(cfgData.taskOnOff !== undefined ? cfgData.taskOnOff : "1") === "1";

    let accountBefore = {};
    try { accountBefore = await t3GetAccount(); } catch (e) { if (e.t3NeedLogin) throw e; }

    let signRes = null;
    if (signOn) {
        try { signRes = await t3DoSign(st); } catch (e) { if (e.t3NeedLogin) throw e; signRes = { signed: false, error: t3Error(e) }; }
    }
    try { await t3VisitReport(); } catch (e) { if (e.t3NeedLogin) throw e; }

    let pending = { count: 0, amount: 0 };
    try {
        const accMid = await t3GetAccount();
        pending = await t3ReceivePending(st, accMid);
    } catch (e) { if (e.t3NeedLogin) throw e; }

    let taskStats = null;
    if (taskOn) {
        try { taskStats = await t3RunTasks(st, cfgData); } catch (e) { if (e.t3NeedLogin) throw e; t3Log("任务异常：" + t3Error(e)); }
    }

    let accountAfter = {};
    try { accountAfter = await t3GetAccount(); } catch (e) { if (e.t3NeedLogin) throw e; }
    const balance = Number(accountAfter.totalAccount !== undefined ? accountAfter.totalAccount : (accountBefore.totalAccount !== undefined ? accountBefore.totalAccount : 0)) || 0;
    const nearExpire = Number(accountAfter.nearExpireScore || 0) || 0;

    let exchange = { best: null };
    try { exchange = await t3GetExchange(st); } catch (e) { if (e.t3NeedLogin) throw e; }
    let goods = [];
    try { goods = await t3GetExchangeGoods(st); } catch (e) { if (e.t3NeedLogin) throw e; }

    const lines = [];
    if (signRes) {
        if (signRes.signed) {
            if (signRes.already) lines.push("签到：今日已签到" + (signRes.days ? "（连续 " + signRes.days + " 天）" : ""));
            else lines.push("签到：成功 +" + (signRes.reward || 0) + " 福气" + (signRes.coupon ? " +" + signRes.coupon + "元券" : "") + (signRes.days ? "（连续 " + signRes.days + " 天）" : ""));
        } else {
            lines.push("签到：" + (signRes.error || "未完成"));
        }
    } else {
        lines.push("签到：未开启");
    }
    if (taskStats) {
        const parts = [];
        if (taskStats.claimed) parts.push("领任务 " + taskStats.claimed + " 个");
        if (taskStats.completed) parts.push("完成 " + taskStats.completed + " 个");
        if (taskStats.rewards) parts.push("领奖 " + taskStats.rewards + " 笔" + (taskStats.rewardAmount ? " +" + taskStats.rewardAmount + " 福气" : ""));
        lines.push("任务：" + (parts.length ? parts.join("，") : "今日无新进展"));
        if (taskStats.manual.length) lines.push("需手动：" + taskStats.manual.join("、"));
    } else if (!taskOn && cfgData.taskOnOff !== undefined) {
        lines.push("任务：未开启");
    }
    if (pending.count) lines.push("待到账福气：领取 " + pending.count + " 笔" + (pending.amount ? " +" + pending.amount + " 福气" : ""));
    let delta = 0;
    if (accountBefore && accountBefore.totalAccount !== undefined && accountAfter && accountAfter.totalAccount !== undefined) {
        delta = Number(accountAfter.totalAccount) - Number(accountBefore.totalAccount);
    }
    lines.push("当前余额：" + balance + " 福气" + (nearExpire > 0 ? "（月底过期 " + nearExpire + "）" : "") + (delta > 0 ? "（本轮 +" + delta + "）" : ""));

    const best = exchange && exchange.best;
    const redeem = [];
    const redeemSeen = {};
    if (best) {
        const nm = best.skuName || best.spuName || best.title || "福气兑换";
        const cost = Number(best.skuSellIntegral || 0);
        const step = Number(best.stepNum || 0);
        if (cost > 0 && cost <= balance && step === 0 && !redeemSeen[nm]) {
            redeemSeen[nm] = 1;
            redeem.push({ name: nm, cost: cost });
        }
    }
    for (let i = 0; i < goods.length; i++) {
        const g = goods[i];
        if (g.cost <= balance && !redeemSeen[g.name]) {
            redeemSeen[g.name] = 1;
            redeem.push(g);
        }
    }
    redeem.sort((a, b) => a.cost - b.cost);
    if (redeem.length) {
        lines.push("可兑换：" + redeem.slice(0, 4).map(x => x.name + "(" + x.cost + "福气)").join("、"));
    } else if (goods.length) {
        const low = goods[0];
        lines.push("福气兑换：暂无可兑（最低 " + low.name + " 需 " + low.cost + " 福气" + (low.cost > balance ? "，还差 " + (low.cost - balance) : "") + "）");
    } else if (best) {
        const nm = best.skuName || best.spuName || best.title || "福气兑换";
        const cost = Number(best.skuSellIntegral || 0);
        const step = Number(best.stepNum || 0);
        let status;
        if (step === 0 && cost > 0 && balance < cost) status = "还差 " + (cost - balance) + " 福气";
        else if (step > 0) status = "还差 " + step + " 步任务";
        else status = "可兑换";
        lines.push("福气兑换：" + nm + (cost > 0 ? " 需 " + cost + " 福气" : "") + " · " + status);
    } else {
        lines.push("福气兑换：暂无可用兑换");
    }

    let gain = delta > 0 ? delta : ((signRes && signRes.signed && !signRes.already ? (signRes.reward || 0) : 0) + (taskStats ? taskStats.rewardAmount : 0) + pending.amount);
    const title = gain > 0 ? "今日 +" + gain + " 福气" : "每日任务已完成";
    const body = lines.join("\n");
    t3Log(body.replace(/\n/g, " | "));
    t3Notify(title, body);
    st.lastRun = t3Today();
    st.lastResult = title;
    t3Save(st);
}

if (typeof $response !== "undefined" && $response) {
    try { t3CaptureResponse($response); } catch (e) { t3Log("CK 保存失败：" + t3Error(e)); }
    $done({ body: $response.body });
} else if (typeof $request !== "undefined" && $request) {
    try { t3CaptureRequest($request); } catch (e) { t3Log("CK 保存失败：" + t3Error(e)); }
    try { t3CaptureBody($request); } catch (e) { t3Log("位置保存失败：" + t3Error(e)); }
    $done({});
} else if (typeof $task !== "undefined" && $task) {
    t3Execute().catch(err => {
        const msg = t3Error(err);
        t3Log("任务失败：" + msg);
        if (err && err.t3NeedLogin) {
            const st = t3Defaults(t3Load());
            if (!st.token) {
                t3Notify("未获取 CK", "请打开 T3 小程序「省钱中心」页一次，QX 会自动捕获登录凭证");
            } else if (st.lastLoginNotify !== t3Today()) {
                st.lastLoginNotify = t3Today();
                t3Save(st);
                t3Notify("CK 已失效", "请打开 T3 小程序并进入「省钱中心」页一次，QX 会自动更新 CK");
            } else {
                t3Log("CK 已失效，今日已提醒");
            }
        } else {
            t3Notify("任务失败", msg.slice(0, 160));
        }
    }).then(() => $done(), () => $done());
} else if (typeof $done === "function") {
    $done({});
}
