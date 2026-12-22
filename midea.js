//2026/12/22  09:20
/*
@Name：美的服务签到（自动获取与刷新 CK）
@Author：TG@ZenMoFiShi
@Version：1.0.2
[rewrite_local]
^https:\/\/mcsp\.midea\.com\/api\/cms_bff\/mcsp-uc-mvip-bff\/app\/login\/wx\/mini\/getLoginInfo\.do url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.2
^https:\/\/mcsp\.midea\.com\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.2
^https:\/\/mcsp-api\.midea\.com\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.2

[task_local]
10 9 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/midea.js?v=1.0.2, tag=美的服务签到, require-devices=18784FD7C73A, enabled=true

[MITM]
hostname = mcsp.midea.com, mcsp-api.midea.com
*/

const MD_NAME = "美的服务签到";
const MD_STATE_KEY = "midea_service_qx_v1";
const MD_APIKEY = "b6db9d5cf2d449538d3a0dd5d77b2e35";
const MD_APPID = "ee07f27990db48109efcccd322d3a873";
const MD_APPSECRET = "2646746f07bb46199aff49002e6dce81";
const MD_MINI_VERSION = "3.0.383";
const MD_WX_APPID = "wx49a622805968d156";
const MD_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005130) NetType/WIFI Language/zh_CN";
const MD_INIT_URL = "https://mcsp-api.midea.com/api/cms_api/activity-center-im-service/im-svr/cmimp/activity/initData?apikey=" + MD_APIKEY;
const MD_SIGN_URL = "https://mcsp-api.midea.com/api/cms_api/activity-center-im-service/im-svr/im/game/page/sign?apikey=" + MD_APIKEY;
const MD_ACTV_ID = "401670810827462661";
const MD_GAME_ID = "28";
const MD_ROOT_CODE = "DJ";
const MD_APP_CODE = "DJ_WX";
const MD_TEMPLATE_ID = "2";
const MD_CHANNEL_ID = "401670810907154451";

function mdHeader(headers, name) {
    const keys = Object.keys(headers || {});
    const target = String(name).toLowerCase();
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === target) return String(headers[keys[i]] || "");
    }
    return "";
}

function mdJson(text) {
    try { return JSON.parse(text || "{}") || {}; } catch (e) { return {}; }
}

function mdLoad() {
    let st = {};
    try { st = JSON.parse($prefs.valueForKey(MD_STATE_KEY) || "{}") || {}; } catch (e) { st = {}; }
    if (typeof st !== "object" || Array.isArray(st)) st = {};
    return st;
}

function mdSave(st) {
    $prefs.setValueForKey(JSON.stringify(st), MD_STATE_KEY);
}

function mdLog(text) {
    console.log("[美的服务签到] " + text);
}

function mdNotify(title, body) {
    $notify(MD_NAME, title, body || "");
}

function mdError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function mdSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function mdDateKey(ts) {
    const d = new Date((ts || Date.now()) + 28800000);
    return String(d.getUTCFullYear()) + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
}

function mdDayText(ts) {
    const d = new Date((ts || Date.now()) + 28800000);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}

function mdCode(json) {
    if (!json || typeof json !== "object") return "";
    const c = json.code !== undefined ? json.code : json.errorCode;
    return c === undefined || c === null ? "" : String(c);
}

function mdMsg(json) {
    if (!json || typeof json !== "object") return "";
    return String(json.message || json.msg || json.msgTemp || "");
}

function mdAuthFail(json) {
    const code = mdCode(json);
    const msg = mdMsg(json);
    return code === "40302" || code === "401" || /登录.*(过期|失效)|未登录|重新登录|请登录/.test(msg);
}

function mdCaptureLogin() {
    const url = String(($request && $request.url) || ($response && $response.url) || "");
    if (url && url.indexOf("/app/login/wx/mini/getLoginInfo.do") < 0) return;
    const raw = $response && typeof $response.body === "string" ? $response.body : "";
    if (!raw) return;
    const json = mdJson(raw);
    const data = (json && json.data) || {};
    const token = String(data.ucAccessToken || "").trim();
    if (!token) return;
    const st = mdLoad();
    const old = String(st.token || "");
    const expRaw = Number(data.ucAccessTokenExpireTime);
    st.token = token;
    if (data.openId) st.openId = String(data.openId);
    if (data.unionId) st.unionId = String(data.unionId);
    if (data.uid) st.uid = String(data.uid);
    if (data.c4aUid) st.c4aUid = String(data.c4aUid);
    if (data.sukey) st.sukey = String(data.sukey);
    if (data.ucRefreshToken) st.refreshToken = String(data.ucRefreshToken);
    if (data.ucRefreshTokenExpireTime) {
        const rexp = Number(data.ucRefreshTokenExpireTime);
        if (isFinite(rexp) && rexp > 0) st.refreshExpireAt = rexp > 1e12 ? rexp : rexp * 1000;
    }
    if (isFinite(expRaw) && expRaw > 0) st.expireAt = expRaw > 1e12 ? expRaw : expRaw * 1000;
    st.updatedAt = Date.now();
    mdSave(st);
    if (token !== old) {
        mdLog((old ? "CK 已自动刷新" : "CK 获取成功") + "（" + token.length + " 位）");
        if (!old) mdNotify("CK 获取成功", "登录态已保存，每日自动签到");
    }
}

function mdCaptureRequest(req) {
    const url = String((req && req.url) || "");
    if (!/^https?:\/\/(?:mcsp|mcsp-api)\.midea\.com\//i.test(url)) return;
    const headers = (req && req.headers) || {};
    const token = (mdHeader(headers, "ucAccessToken") || mdHeader(headers, "userKey")).trim();
    if (!token || token.length < 16) return;
    const st = mdLoad();
    if (token === st.token) return;
    const old = String(st.token || "");
    st.token = token;
    st.updatedAt = Date.now();
    st.expireAt = 0;
    mdSave(st);
    mdLog((old ? "CK 已自动刷新" : "CK 获取成功") + "（" + token.length + " 位）");
    if (!old) mdNotify("CK 获取成功", "登录态已保存，每日自动签到");
}

function mdPost(url, payload, st) {
    const headers = {
        "Content-Type": "application/json",
        "apikey": MD_APIKEY,
        "ucAccessToken": st.token,
        "userKey": st.token,
        "appId": MD_APPID,
        "appsecret": MD_APPSECRET,
        "miniAppVersion": MD_MINI_VERSION,
        "Referer": "https://servicewechat.com/" + MD_WX_APPID + "/588/page-frame.html",
        "User-Agent": MD_UA
    };
    const opts = { url: url, method: "POST", headers: headers, body: JSON.stringify(payload || {}) };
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
            const body = (res && res.body) || "";
            let json = null;
            try { json = JSON.parse(body); } catch (e) { json = null; }
            resolve({ status: res && res.statusCode, json: json, body: body });
        }, err => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(new Error(mdError(err)));
        });
    });
}

function mdInitPayload(st) {
    const rest = {
        actvId: MD_ACTV_ID,
        rootCode: MD_ROOT_CODE,
        appCode: MD_APP_CODE,
        userType: 1,
        templateId: MD_TEMPLATE_ID,
        channelId: MD_CHANNEL_ID,
        wasLogin: true
    };
    if (st.openId) rest.openId = String(st.openId);
    return { restParams: rest };
}

function mdParseInit(json) {
    const root = json && json.data;
    const arr = Array.isArray(root) ? root : (root ? [root] : []);
    let item = null;
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] && String(arr[i].playId) === MD_GAME_ID) { item = arr[i]; break; }
    }
    if (!item) {
        for (let i = 0; i < arr.length; i++) {
            if (arr[i] && Array.isArray(arr[i].rollSignList) && arr[i].rollSignList.length) { item = arr[i]; break; }
        }
    }
    if (!item) item = arr[0] || {};
    const list = Array.isArray(item.rollSignList) ? item.rollSignList : [];
    const day = mdDateKey();
    let today = null;
    for (let i = 0; i < list.length; i++) {
        const it = list[i] || {};
        if (it.isToday === true || String(it.signDate) === day) {
            if (!today || it.isToday === true) today = it;
            if (it.isToday === true) break;
        }
    }
    const status = today ? String(today.signStatus === undefined || today.signStatus === null ? "0" : today.signStatus) : "0";
    const totalRaw = item.totalScore;
    const total = totalRaw !== undefined && totalRaw !== null && totalRaw !== "" && isFinite(Number(totalRaw)) ? Number(totalRaw) : null;
    const detail = item.signStyleContentDetail && typeof item.signStyleContentDetail === "object" ? item.signStyleContentDetail : {};
    const daysRaw = detail.signedDays;
    const days = daysRaw !== undefined && daysRaw !== null && daysRaw !== "" && isFinite(Number(daysRaw)) ? Number(daysRaw) : null;
    const dayPrize = detail.daySignPrize && typeof detail.daySignPrize === "object" ? detail.daySignPrize : {};
    const prize = String(dayPrize.prizeName || dayPrize.points || "").trim();
    return {
        hasData: arr.length > 0,
        isLoad: item.isLoad !== false && arr.length > 0,
        signed: status === "3",
        status: status,
        total: total,
        days: days,
        prize: prize
    };
}

function mdSummary(info) {
    const lines = [];
    if (info && info.total !== null) lines.push("当前积分：" + info.total);
    if (info && info.days !== null) lines.push("已签到：" + info.days + " 天");
    return lines.join("\n");
}

async function mdRefreshToken(st) {
    const uid = String(st.uid || st.c4aUid || "");
    const key = String(st.refreshToken || st.sukey || "");
    if (!uid || !key) return false;
    try {
        const res = await mdPost("https://mcsp.midea.com/api/cms_bff/mcsp-uc-mvip-bff/app/login/refreshUcToken.do", {
            uid: uid,
            suKey: key,
            platformType: st.platformType || "WX_MVIP_MINI"
        }, st);
        const data = (res.json && res.json.data) || {};
        const token = String(data.ucAccessToken || "").trim();
        if (!token) return false;
        st.token = token;
        if (data.uid) st.uid = String(data.uid);
        if (data.sukey) st.sukey = String(data.sukey);
        if (data.ucRefreshToken) st.refreshToken = String(data.ucRefreshToken);
        const exp = Number(data.ucAccessTokenExpireTime);
        if (isFinite(exp) && exp > 0) st.expireAt = exp > 1e12 ? exp : exp * 1000;
        st.updatedAt = Date.now();
        mdSave(st);
        mdLog("CK 已自动刷新");
        return true;
    } catch (e) {
        mdLog("CK 自动刷新失败：" + mdError(e));
        return false;
    }
}

function mdHandleExpired(st) {
    st.lastRunDate = mdDateKey();
    st.lastResult = "expired";
    mdSave(st);
}

async function mdTask() {
    const st = mdLoad();
    if (!st.token) {
        mdLog("未获取到 CK，等待小程序登录后自动捕获");
        return;
    }
    const day = mdDateKey();
    mdLog("开始：token 长度=" + String(st.token).length);

    let initRes = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            initRes = await mdPost(MD_INIT_URL, mdInitPayload(st), st);
        } catch (e) {
            mdNotify("签到失败", "网络请求失败：" + mdError(e));
            return;
        }
        mdLog("initData HTTP=" + initRes.status + " body=" + String(initRes.body || "").slice(0, 200));
        if (mdAuthFail(initRes.json)) {
            if (attempt === 0 && await mdRefreshToken(st)) continue;
            mdLog("CK 已失效，自动刷新不可用");
            mdHandleExpired(st);
            return;
        }
        if (!initRes.json || mdCode(initRes.json) !== "000000") {
            mdNotify("签到失败", (mdCode(initRes.json) ? "错误码：" + mdCode(initRes.json) + "\n" : "") + (mdMsg(initRes.json) || ("HTTP " + initRes.status)));
            return;
        }
        if (!mdParseInit(initRes.json).isLoad) {
            if (attempt === 0 && await mdRefreshToken(st)) continue;
            mdLog("CK 已失效，自动刷新不可用");
            mdHandleExpired(st);
            return;
        }
        break;
    }

    const before = mdParseInit(initRes.json);
    mdLog("状态：isLoad=" + before.isLoad + "，今日 signStatus=" + before.status + (before.signed ? "（已签到）" : "（未签到）") + "，积分=" + before.total + "，已签到=" + before.days + " 天");
    if (before.signed) {
        mdNotify("今日已签到", mdSummary(before) || "明日可继续签到");
        st.lastRunDate = day;
        st.lastResult = "signed";
        mdSave(st);
        return;
    }

    let signRes;
    try {
        signRes = await mdPost(MD_SIGN_URL, {
            restParams: { gameId: MD_GAME_ID, actvId: MD_ACTV_ID, rootCode: MD_ROOT_CODE, appCode: MD_APP_CODE }
        }, st);
    } catch (e) {
        mdNotify("签到失败", "签到请求失败：" + mdError(e));
        return;
    }
    mdLog("sign HTTP=" + signRes.status + " body=" + String(signRes.body || "").slice(0, 200));

    if (mdAuthFail(signRes.json)) {
        if (await mdRefreshToken(st)) {
            try {
                signRes = await mdPost(MD_SIGN_URL, {
                    restParams: { gameId: MD_GAME_ID, actvId: MD_ACTV_ID, rootCode: MD_ROOT_CODE, appCode: MD_APP_CODE }
                }, st);
            } catch (e) {
                mdNotify("签到失败", "签到请求失败：" + mdError(e));
                return;
            }
        } else {
            mdLog("CK 已失效，自动刷新不可用");
            mdHandleExpired(st);
            return;
        }
    }
    if (!signRes.json || mdCode(signRes.json) !== "000000") {
        mdNotify("签到失败", (mdCode(signRes.json) ? "错误码：" + mdCode(signRes.json) + "\n" : "") + (mdMsg(signRes.json) || ("HTTP " + signRes.status)));
        return;
    }
    const sd = signRes.json.data && typeof signRes.json.data === "object" ? signRes.json.data : {};
    if (sd.result !== true) {
        const tip = String(sd.tips || mdMsg(signRes.json) || "").trim();
        mdNotify("今日未签到成功", tip ? "服务器返回：" + tip : "服务器未返回成功，请稍后再试");
        st.lastRunDate = day;
        st.lastResult = "fail";
        mdSave(st);
        return;
    }

    const reward = sd.dailyRewardInfo && typeof sd.dailyRewardInfo === "object" ? sd.dailyRewardInfo : {};
    const rewardTitle = String(reward.name || reward.prizeName || "").trim();
    const rewardPoints = reward.points !== undefined && reward.points !== null ? String(reward.points).trim() : "";
    let rewardName = rewardTitle;
    if (rewardPoints && rewardName.indexOf(rewardPoints) < 0) rewardName = rewardName ? rewardName + "（+" + rewardPoints + "积分）" : "+" + rewardPoints + "积分";
    let after = null;
    for (let i = 0; i < 3; i++) {
        try {
            await mdSleep(i === 0 ? 800 : 700);
            const recheck = await mdPost(MD_INIT_URL, mdInitPayload(st), st);
            if (recheck.json && mdCode(recheck.json) === "000000") {
                after = mdParseInit(recheck.json);
                if (after && after.signed) break;
            }
        } catch (e) {
            mdLog("复查失败：" + mdError(e));
        }
    }

    const lines = [];
    if (rewardName) lines.push("获得：" + rewardName);
    if (sd.consecutiveDays !== undefined && sd.consecutiveDays !== null) lines.push("连续签到：" + sd.consecutiveDays + " 天");
    if (after && after.total !== null) lines.push("当前积分：" + after.total);
    if (after && after.days !== null) lines.push("已签到：" + after.days + " 天");
    mdNotify("签到成功", lines.join("\n") || "签到完成");

    st.lastRunDate = day;
    st.lastSignDate = day;
    st.lastResult = "signed";
    st.lastReward = rewardName;
    mdSave(st);
}

if (typeof $response !== "undefined" && $response) {
    try { mdCaptureLogin(); } catch (e) { mdLog("登录响应保存失败：" + mdError(e)); }
    $done({});
} else if (typeof $request !== "undefined" && $request) {
    try { mdCaptureRequest($request); } catch (e) { mdLog("请求保存失败：" + mdError(e)); }
    $done({});
} else if (typeof $task !== "undefined" && $task) {
    mdTask().catch(e => {
        mdLog("任务异常：" + mdError(e));
        mdNotify("签到异常", mdError(e));
    }).then(() => {
        if (typeof $done === "function") $done({});
    });
} else if (typeof $done === "function") {
    $done({});
}
