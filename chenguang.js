//2026/12/27
/*
@Name：晨光牛奶签到
@Author：TG@ZenMoFiShi
@Version：1.0.1
@Desc：晨光牛奶新鲜订（天上订小程序）每日自动签到，核对今日实得积分、连签天数与 10/20/30 天档位奖励发放记录，按日签与连签档位测算目标商品兑换缺口与预计天数（不自动补签、不扣积分）；vipId/openid 自动重解刷新并长期有效，自动捕获登录态（openid 或 vipId 任一捕获均即时通知确认，去重冷却不再锁死）
[rewrite_local]
^https:\/\/www\.tianshangding\.net\/XcxWebService\/TsdXcx\.asmx\/(?:get_vipId|GetOpenid_v2|Get_sessionKey)(?:\?|$) url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/chenguang.js?v=1.0.1
^https:\/\/www\.tianshangding\.net\/.*[?&](?:nzid|openid|vipId)= url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/chenguang.js?v=1.0.1
^https:\/\/vip\.tianshangding\.net\/api\/ url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/chenguang.js?v=1.0.1

[task_local]
16 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/chenguang.js?v=1.0.1, tag=晨光牛奶新鲜订, enabled=true

[MITM]
hostname = www.tianshangding.net, vip.tianshangding.net
*/

var CG_TITLE = "晨光牛奶新鲜订";
var CG_KEY = "chenguang_milk_qx_v1";
var CG_COM = "CGRY";
var CG_NZ = "CGRY87";
var CG_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
var CG_REF = "https://servicewechat.com/wx932ecb7b1a882869/67/page-frame.html";
var CG_WWW = "https://www.tianshangding.net";
var CG_VIP = "https://vip.tianshangding.net";
var cgFinished = false;

function cgDone(v) {
    if (cgFinished) return;
    cgFinished = true;
    if (typeof $done === "function") {
        try {
            if (v !== undefined) $done(v);
            else $done();
        } catch (e) {}
    }
}

function cgNotify(sub, body) {
    var s = sub || "";
    var m = body || "";
    try { console.log(CG_TITLE + " | " + s + "\n" + m); } catch (e) {}
    try { $notify(CG_TITLE, s, m); } catch (e2) { console.log(CG_TITLE + " 通知发送失败: " + e2); }
}

function cgReadState() {
    try {
        var raw = $prefs.valueForKey(CG_KEY);
        if (!raw) return {};
        var o = JSON.parse(raw);
        return (o && typeof o === "object" && !Array.isArray(o)) ? o : {};
    } catch (e) { console.log(CG_TITLE + " 读取本地存储异常"); return {}; }
}

function cgWriteState(st) {
    var keep = [
        "openid", "unionid", "sessionKey", "vipId", "comId", "nzid",
        "name", "telephone", "ua", "referer", "targetSpid",
        "pointsCache", "capturedAt", "lastRefreshAt",
        "lastCaptureNotifyKey", "lastCaptureNotifyAt"
    ];
    var cur = cgReadState();
    var merged = {};
    for (var i = 0; i < keep.length; i++) {
        var k = keep[i];
        if (cur[k] !== undefined && cur[k] !== null) merged[k] = cur[k];
        if (st[k] !== undefined && st[k] !== null && st[k] !== "") merged[k] = st[k];
    }
    if (st.openid === undefined || st.openid === "") {
        if (cur.openid) merged.openid = cur.openid;
    }
    if (st.vipId === undefined || st.vipId === "") {
        if (cur.vipId) merged.vipId = cur.vipId;
    }
    merged.lastCaptureNotifyAt = Math.max(st.lastCaptureNotifyAt || 0, cur.lastCaptureNotifyAt || 0);
    merged.capturedAt = Math.max(st.capturedAt || 0, cur.capturedAt || 0);
    try { $prefs.setValueForKey(JSON.stringify(merged), CG_KEY); } catch (e) { console.log(CG_TITLE + " | 写入本地存储异常: " + e); }
}

function cgHeader(h, name) {
    if (!h) return "";
    var low = name.toLowerCase();
    for (var k in h) {
        if (Object.prototype.hasOwnProperty.call(h, k) && k.toLowerCase() === low) return h[k] || "";
    }
    return "";
}

function cgParam(url, name) {
    if (!url) return "";
    var re = new RegExp("[?&]" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^&#]*)");
    var m = url.match(re);
    if (!m) return "";
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
}

function cgParse(text) {
    if (!text) return null;
    var o = null;
    try { o = JSON.parse(text); } catch (e) { return null; }
    if (o && typeof o === "object" && !Array.isArray(o) && o.d !== undefined) {
        if (typeof o.d === "string") {
            try { return JSON.parse(o.d); } catch (e2) { return o.d; }
        }
        return o.d;
    }
    return o;
}

function cgTailPhone(p) {
    p = String(p || "").replace(/\D/g, "");
    return p.length >= 4 ? p.slice(-4) : "";
}

function cgNum(v, def) {
    var n = parseFloat(v);
    return isFinite(n) ? n : (def || 0);
}

function cgFmtNum(n) {
    n = Math.round(cgNum(n, 0) * 100) / 100;
    return (n % 1 === 0) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function cgBjToday() {
    var d = new Date(Date.now() + 8 * 3600 * 1000);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    var ymd = y + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
    return { ymd: ymd, year: y, month: m };
}

function cgSleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function cgFetch(method, url, obj, st) {
    var headers = {
        "User-Agent": (st && st.ua) || CG_UA,
        "Referer": (st && st.referer) || CG_REF,
        "Accept": "*/*"
    };
    var opts = {
        url: url,
        method: method,
        headers: headers,
        opts: { hints: false, redirection: true }
    };
    if (obj !== null && obj !== undefined) {
        headers["Content-Type"] = "application/json;charset=utf-8";
        opts.body = JSON.stringify(obj);
    }
    return $task.fetch(opts).then(function (r) {
        var body = r && r.body !== undefined ? r.body : "";
        return { status: r ? r.statusCode : 0, json: cgParse(body), text: body };
    }, function (err) {
        var msg = "";
        try { msg = String((err && err.error) || err || "网络异常"); } catch (e) { msg = "网络异常"; }
        return { status: -1, json: null, text: "", error: msg.slice(0, 120) };
    });
}

function cgOk(j) {
    return !!(j && (j.success === true || j.code === 10000 || j.code === 200));
}

function cgGetVipListUrl(openid, comId) {
    return CG_WWW + "/XcxWebService/TsdXcx.asmx/get_vipId?openid=" + encodeURIComponent(openid) + "&comid=" + encodeURIComponent(comId || CG_COM);
}

function cgPickMember(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] && arr[i].oid && String(arr[i].status) === "1") return arr[i];
    }
    for (var j = 0; j < arr.length; j++) {
        if (arr[j] && arr[j].oid) return arr[j];
    }
    return null;
}

function cgApplyMember(st, m) {
    if (!m) return;
    if (m.oid) st.vipId = String(m.oid);
    if (m.com_id) st.comId = String(m.com_id);
    if (m.openid) st.openid = String(m.openid);
    if (m.name !== undefined && m.name !== null) st.name = String(m.name);
    if (m.telephone !== undefined && m.telephone !== null) st.telephone = String(m.telephone);
    if (m.points !== undefined && m.points !== null && isFinite(parseFloat(m.points))) {
        st.pointsCache = cgNum(m.points, 0);
    }
}

function cgCapture() {
    try {
        var st = cgReadState();
        var hadCk = !!(st.vipId || st.openid);
        var beforeId = st.vipId || st.openid || "";
        var url = ($request && $request.url) || "";
        var reqH = ($request && $request.headers) || {};
        var shortPath = String(url).split("?")[0].replace(/^https?:\/\/[^\/]+/i, "");

        var ua = cgHeader(reqH, "User-Agent");
        var ref = cgHeader(reqH, "Referer");
        if (ua && ua.indexOf("MicroMessenger") >= 0) st.ua = ua;
        if (ref && ref.indexOf("servicewechat.com") >= 0 && ref.indexOf("wx932ecb7b1a882869") >= 0) st.referer = ref;

        var qOpenid = cgParam(url, "openid");
        if (qOpenid && qOpenid.length >= 10) st.openid = qOpenid;
        var qNz = cgParam(url, "nzid");
        if (qNz && /^CGRY\d+$/i.test(qNz)) st.nzid = qNz;
        var qCom = cgParam(url, "comid");
        if (qCom && qCom === CG_COM) st.comId = qCom;
        var qVip = cgParam(url, "vipId");
        if (qVip && qVip.length >= 16 && qVip !== "undefined" && qVip !== "null") st.vipId = qVip;

        if (typeof $response !== "undefined" && $response) {
            var j = cgParse($response.body || "");
            if (/getopenid_v2|get_sessionkey/i.test(url)) {
                if (j && typeof j === "object") {
                    var src = j;
                    if (!src.openid && j.data && typeof j.data === "object") src = j.data;
                    if (src.openid) st.openid = String(src.openid);
                    if (src.unionid) st.unionid = String(src.unionid);
                    if (src.session_key) st.sessionKey = String(src.session_key);
                }
            } else if (/get_vipid/i.test(url)) {
                var m = cgPickMember(j);
                if (m) cgApplyMember(st, m);
            }
        } else if ($request && $request.body && url.indexOf("vip.tianshangding.net") >= 0) {
            var bj = cgParse($request.body);
            if (bj && typeof bj === "object") {
                if (!st.vipId && bj.vipId && String(bj.vipId).length >= 16) st.vipId = String(bj.vipId);
                if (bj.comId && String(bj.comId) === CG_COM) st.comId = String(bj.comId);
            }
        }

        if (!st.comId) st.comId = CG_COM;
        var spid = cgParam(url, "spid");
        if (spid && /jifen/i.test(url)) st.targetSpid = spid;

        st.capturedAt = Date.now();

        var nowId = st.vipId || "";
        var nowKey = nowId || st.openid || "";
        var didNotify = false;
        if (nowKey) {
            var latest = cgReadState();
            var lastKey = latest.lastCaptureNotifyKey || "";
            var lastAt = latest.lastCaptureNotifyAt || st.lastCaptureNotifyAt || 0;
            var now = Date.now();
            if (!lastKey || nowKey !== lastKey || (now - lastAt > 6 * 3600 * 1000)) {
                st.lastCaptureNotifyKey = nowKey;
                st.lastCaptureNotifyAt = now;
                cgWriteState(st);
                didNotify = true;
                var tail = cgTailPhone(st.telephone);
                if (nowId) {
                    cgNotify(
                        "CK 已自动" + (hadCk && nowId !== beforeId ? "更新" : "获取"),
                        "凭证：" + (st.openid ? "openid + vipId（支持自动刷新）" : "vipId 已捕获") +
                        (tail ? "\n手机号尾号：" + tail : "") +
                        "\n同一账号重复打开不再提醒"
                    );
                } else {
                    cgNotify(
                        "CK 已自动获取",
                        "已捕获 openid 登录凭证（运行任务时自动换取会员信息）" +
                        (tail ? "\n手机号尾号：" + tail : "") +
                        "\n同一账号重复打开不再提醒"
                    );
                }
            }
        }
        if (!didNotify) {
            cgWriteState(st);
            console.log(CG_TITLE + " | 捕获处理完成（" + shortPath + "，openid:" + (st.openid ? "有" : "无") + " vipId:" + (st.vipId ? "有" : "无") + "，去重或冷却中不重复通知）");
        }
    } catch (e) {
        try { console.log(CG_TITLE + " | 捕获异常已放行: " + e); } catch (e2) {}
    }
    cgDone({});
}

async function cgRefreshCk(st) {
    if (st.openid) {
        var r = await cgFetch("GET", cgGetVipListUrl(st.openid, st.comId || CG_COM), null, st);
        var m = cgPickMember(r.json);
        if (m && m.oid) {
            cgApplyMember(st, m);
            st.lastRefreshAt = Date.now();
            cgWriteState(st);
            var tail = cgTailPhone(m.telephone);
            return {
                ok: true,
                member: m,
                ckLine: "CK：已自动刷新并校验有效" + (tail ? "（尾号" + tail + "）" : "")
            };
        }
    }
    if (st.vipId) {
        var u = CG_VIP + "/api/appApi/getVipContinuousDays?vipId=" + encodeURIComponent(st.vipId);
        var r2 = await cgFetch("POST", u, { vipId: "" }, st);
        if (r2.status === 200 && cgOk(r2.json) && r2.json.data !== undefined && r2.json.data !== null && r2.json.data !== "") {
            st.lastRefreshAt = Date.now();
            cgWriteState(st);
            return {
                ok: true,
                member: null,
                contDays: cgNum(r2.json.data, 0),
                ckLine: "CK：校验有效（vipId 直连长期有效）"
            };
        }
    }
    return { ok: false };
}

function cgFetchGoods(st) {
    var nz = st.nzid || CG_NZ;
    var url = CG_WWW + "/XcxWebService/TsdXcx.asmx/get_online_jifen_sp?dnqd=WX&nzid=" + encodeURIComponent(nz) + "&first_mlid=";
    return cgFetch("GET", url, null, st).then(function (r) {
        var list = cgParseGoods(r.json);
        if (list.length || nz === CG_NZ) return list;
        var url2 = CG_WWW + "/XcxWebService/TsdXcx.asmx/get_online_jifen_sp?dnqd=WX&nzid=" + encodeURIComponent(CG_NZ) + "&first_mlid=";
        return cgFetch("GET", url2, null, st).then(function (r2) {
            return cgParseGoods(r2.json);
        });
    });
}

function cgParseGoods(j) {
    var out = [];
    var seen = {};
    if (!j || typeof j !== "object" || !j.online_sp || typeof j.online_sp !== "object") return out;
    var sp = j.online_sp;
    var keys = Object.keys(sp).sort(function (a, b) {
        if (a === "hd_jifen") return -1;
        if (b === "hd_jifen") return 1;
        return 0;
    });
    for (var i = 0; i < keys.length; i++) {
        var arr = sp[keys[i]];
        if (!Array.isArray(arr)) continue;
        for (var k = 0; k < arr.length; k++) {
            var it = arr[k];
            if (!it || !it.spid || seen[it.spid]) continue;
            var rawCost = it.price;
            if (rawCost === undefined || rawCost === null) rawCost = it.sale_price;
            if (rawCost === undefined || rawCost === null) rawCost = it.real_price;
            var cost = cgNum(rawCost, 0);
            if (cost <= 0) continue;
            seen[it.spid] = true;
            out.push({
                spid: String(it.spid),
                name: String(it.spmc || it.spid),
                cost: cost,
                stock: !(it.shouqing === true || it.xiajia === true)
            });
        }
    }
    return out;
}

function cgParseRules(j) {
    var out = [];
    if (!cgOk(j) || !Array.isArray(j.data)) return out;
    for (var i = 0; i < j.data.length; i++) {
        var d = cgNum(j.data[i] && j.data[i].continuousDays, 0);
        var p = cgNum(j.data[i] && j.data[i].rewardPoints, 0);
        if (d > 0) out.push({ d: d, p: p });
    }
    out.sort(function (a, b) { return a.d - b.d; });
    return out;
}

function cgDaysNeeded(need, streak, basePts, rules) {
    if (need <= 0) return 0;
    if (basePts <= 0 && (!rules || !rules.length)) return null;
    var acc = 0;
    var days = 0;
    var s = streak || 0;
    while (days < 200000) {
        days++;
        s++;
        var gain = basePts;
        for (var i = 0; i < rules.length; i++) {
            if (rules[i].d === s) gain += rules[i].p;
        }
        acc += gain;
        if (acc >= need) return days;
    }
    return null;
}

function cgFmtDays(days) {
    if (days === null || days === undefined) return "暂无法估算";
    if (days <= 0) return "今天即可兑换";
    if (days < 365) return "预计还需约 " + days + " 天";
    return "预计还需约 " + days + " 天（约 " + (days / 365).toFixed(1) + " 年）";
}

function cgShortGoods(g, curPoints, streak, basePts, rules) {
    var s = g.name + " 需" + cgFmtNum(g.cost) + "分";
    if (curPoints === null || curPoints === undefined) return s;
    var diff = Math.max(0, g.cost - curPoints);
    if (diff <= 0) return s + "（积分已够）";
    var d = cgDaysNeeded(diff, streak, basePts, rules);
    s += "（差" + cgFmtNum(diff) + "分";
    if (d !== null) s += "，约" + d + "天";
    return s + "）";
}

function cgGetRecords(vipId, year, month, st) {
    var u = CG_VIP + "/api/rewardManage/checkin/getUserRecords?vipId=" + encodeURIComponent(vipId) +
        "&year=" + encodeURIComponent(year) + "&month=" + encodeURIComponent(month);
    return cgFetch("POST", u, { vipId: "" }, st).then(function (r) {
        if (r.status === 200 && cgOk(r.json) && Array.isArray(r.json.data)) return r.json.data;
        return [];
    });
}

function cgGetContDays(vipId, st) {
    var u = CG_VIP + "/api/appApi/getVipContinuousDays?vipId=" + encodeURIComponent(vipId);
    return cgFetch("POST", u, { vipId: "" }, st).then(function (r) {
        if (r.status === 200 && cgOk(r.json) && r.json.data !== undefined && r.json.data !== null && r.json.data !== "") {
            return cgNum(r.json.data, 0);
        }
        return null;
    });
}

function cgFindTodayRec(list, ymd) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
        if (list[i] && String(list[i].checkinDate || "").slice(0, 10) === ymd) return list[i];
    }
    return null;
}

function cgParseTargetArg() {
    var kw = "";
    try {
        if (typeof $argument === "string" && $argument) {
            if ($argument.indexOf("=") >= 0) {
                var parts = $argument.split("&");
                for (var i = 0; i < parts.length; i++) {
                    var kv = parts[i].split("=");
                    if (kv[0].replace(/^\s+|\s+$/g, "") === "target" && kv[1]) {
                        try { kw = decodeURIComponent(kv.slice(1).join("=")); } catch (e) { kw = kv.slice(1).join("="); }
                    }
                }
            } else {
                kw = $argument;
            }
        }
        if (!kw) {
            var saved = $prefs.valueForKey("chenguang_target");
            if (saved) kw = String(saved);
        }
    } catch (e) { console.log(CG_TITLE + " 读取目标参数异常"); }
    return kw.replace(/^\s+|\s+$/g, "");
}

function cgPickTarget(goods, targetKw, st) {
    var note = "";
    if (targetKw) {
        var low = targetKw.toLowerCase();
        var matches = goods.filter(function (g) {
            return g.name.toLowerCase().indexOf(low) >= 0 ||
                g.spid.toLowerCase() === low ||
                g.spid.toLowerCase().indexOf(low) >= 0;
        });
        if (matches.length) {
            matches.sort(function (a, b) { return a.cost - b.cost; });
            return { target: matches[0], note: note };
        }
        note = "提示：未找到「" + targetKw + "」商品，已按默认目标估算";
    }
    if (st.targetSpid) {
        for (var i = 0; i < goods.length; i++) {
            if (goods[i].spid === st.targetSpid) return { target: goods[i], note: note };
        }
    }
    var pool = goods.filter(function (g) { return g.stock; });
    if (!pool.length) pool = goods;
    if (!pool.length) return { target: null, note: note };
    pool.sort(function (a, b) { return a.cost - b.cost; });
    return { target: pool[0], note: note };
}

async function cgRunTask() {
    var st = cgReadState();
    var targetKw = cgParseTargetArg();
    var ck = await cgRefreshCk(st);
    if (!ck.ok) {
        cgNotify("❌ CK 失效或未捕获", "未能用现有凭证查到会员信息。\n请用微信打开「晨光牛奶新鲜订」小程序并进入签到页停留几秒，脚本会自动重新捕获并更新 CK。");
        return;
    }

    var comId = st.comId || CG_COM;
    var vid = st.vipId;
    var today = cgBjToday();

    var prePack = await Promise.all([
        cgFetch("POST", CG_VIP + "/api/appApi/getAppContinueCheckInReward?comId=" + encodeURIComponent(comId), { vipId: "" }, st),
        cgFetch("POST", CG_VIP + "/api/appApi/getAppCheckInRule?comId=" + encodeURIComponent(comId), { comId: comId }, st),
        cgFetchGoods(st),
        cgGetRecords(vid, today.year, today.month, st),
        cgGetContDays(vid, st)
    ]);

    var rules = cgParseRules(prePack[0].json);
    var basePts = 1;
    if (cgOk(prePack[1].json) && prePack[1].json.data && prePack[1].json.data.rewardPoint !== undefined) {
        basePts = cgNum(prePack[1].json.data.rewardPoint, 1);
    }
    var goods = prePack[2] || [];
    var preRecords = prePack[3] || [];
    var preStreak = prePack[4];
    var preTodayRec = cgFindTodayRec(preRecords, today.ymd);
    var memberLast = ck.member && ck.member.last_checkin_date ? String(ck.member.last_checkin_date).slice(0, 10) : "";
    var alreadySigned = !!preTodayRec || memberLast === today.ymd;

    var signedNow = false;
    var signFailMsg = "";
    var signData = null;
    var prePoints = (ck.member && ck.member.points !== undefined && ck.member.points !== null && isFinite(parseFloat(ck.member.points))) ?
        cgNum(ck.member.points, 0) : (typeof st.pointsCache === "number" ? st.pointsCache : null);
    var memberFromPost = false;

    if (!alreadySigned) {
        var du = CG_VIP + "/api/rewardManage/checkin/doCheckIn?vipId=" + encodeURIComponent(vid);
        var dr = await cgFetch("POST", du, { vipId: "" }, st);
        var dj = dr.json;
        if (dr.status === 200 && cgOk(dj)) {
            signedNow = true;
            signData = dj.data || null;
        } else if (dj && dj.message && String(dj.message).indexOf("已签到") >= 0) {
            alreadySigned = true;
        } else {
            signFailMsg = (dj && dj.message) ? String(dj.message) : (dr.error || ("HTTP " + dr.status));
        }
        await cgSleep(500);
        var postPack = await Promise.all([
            cgGetRecords(vid, today.year, today.month, st),
            cgGetContDays(vid, st),
            st.openid ? cgFetch("GET", cgGetVipListUrl(st.openid, comId), null, st) : Promise.resolve(null)
        ]);
        var postRecs = postPack[0] || [];
        var postTodayRec = cgFindTodayRec(postRecs, today.ymd);
        var postStreak = postPack[1];
        var postMember = cgPickMember(postPack[2] ? postPack[2].json : null);
        if (postTodayRec) {
            preTodayRec = postTodayRec;
            preRecords = postRecs;
        }
        if (postStreak !== null && postStreak !== undefined) preStreak = postStreak;
        if (postMember) {
            cgApplyMember(st, postMember);
            ck.member = postMember;
            memberFromPost = true;
        }
    }

    if (!signedNow && !alreadySigned && preTodayRec) {
        alreadySigned = true;
        signFailMsg = "";
    }

    var streak = 0;
    if (preStreak !== null && preStreak !== undefined) streak = preStreak;
    else if (signData && signData.continuousDays) streak = cgNum(signData.continuousDays, 0);
    else if (ck.member && ck.member.checkin_continuous_days !== undefined) streak = cgNum(ck.member.checkin_continuous_days, 0);
    if (signedNow && streak < 1) streak = Math.max(1, cgNum(signData && signData.continuousDays, 1));

    var todayRec = preTodayRec || cgFindTodayRec(preRecords, today.ymd);
    var baseEarned = basePts;
    var contEarned = 0;
    var pointEarned = 0;
    if (todayRec) {
        baseEarned = cgNum(todayRec.basePoints, basePts);
        contEarned = cgNum(todayRec.continuousPoints, 0);
        pointEarned = cgNum(todayRec.pointEarned, baseEarned + contEarned);
    } else if (signData) {
        pointEarned = cgNum(signData.points, basePts);
        var rm = String(signData.remark || "").match(/连续签到奖励积分[：:]\s*([\d.]+)/);
        if (rm) contEarned = cgNum(rm[1], 0);
        else contEarned = Math.max(0, pointEarned - baseEarned);
        baseEarned = Math.max(0, pointEarned - contEarned);
    }

    var curPoints = null;
    if (memberFromPost && ck.member && ck.member.points !== undefined && ck.member.points !== null) {
        curPoints = cgNum(ck.member.points, 0);
    } else if (signedNow && prePoints !== null) {
        curPoints = prePoints + pointEarned;
    } else if (prePoints !== null) {
        curPoints = prePoints;
    }
    if (curPoints !== null) st.pointsCache = curPoints;
    cgWriteState(st);

    var lines = [];
    lines.push(ck.ckLine);

    var sub = "";
    if (signedNow) {
        sub = "签到成功 · 连签 " + streak + " 天";
        lines.push("签到：本次成功 +" + cgFmtNum(pointEarned) + " 积分｜连签 " + streak + " 天");
    } else if (alreadySigned || todayRec) {
        sub = "今日已签到 · 连签 " + streak + " 天";
        lines.push("签到：今日已签" + (pointEarned > 0 ? "（+" + cgFmtNum(pointEarned) + " 分）" : "") + "｜连签 " + streak + " 天");
    } else {
        sub = "签到失败";
        lines.push("签到：失败（" + (signFailMsg || "未知原因") + "）");
    }

    if (contEarned > 0) {
        var hitTier = "";
        for (var ri = 0; ri < rules.length; ri++) {
            if (rules[ri].d === streak) hitTier = "（" + rules[ri].d + "天档）";
        }
        lines.push("天数奖励：已自动领取 +" + cgFmtNum(contEarned) + " 分" + hitTier);
    } else {
        var nextRule = null;
        for (var rj = 0; rj < rules.length; rj++) {
            if (rules[rj].d > streak) { nextRule = rules[rj]; break; }
        }
        if (nextRule) {
            lines.push("天数奖励：再签 " + (nextRule.d - streak) + " 天自动得 +" + cgFmtNum(nextRule.p) + " 分（" + nextRule.d + "天档）");
        } else if (rules.length) {
            lines.push("天数奖励：已达最高 " + rules[rules.length - 1].d + " 天档，今日 +0");
        } else {
            lines.push("天数奖励：店铺未配置连签档位奖励");
        }
    }

    var picked = cgPickTarget(goods, targetKw, st);
    if (picked.note) lines.push(picked.note);
    if (!goods.length) {
        lines.push("兑换商品：积分商城暂未查到上架商品");
    } else if (picked.target) {
        var tg = picked.target;
        lines.push("目标兑换：" + tg.name + "（需 " + cgFmtNum(tg.cost) + " 积分）" + (tg.stock ? "" : " [缺货/下架]"));
        if (curPoints === null || curPoints === undefined) {
            lines.push("当前积分：暂未读取到（打开一次小程序首页可补全）");
        } else {
            var diff = tg.cost - curPoints;
            if (diff <= 0) {
                lines.push("当前 " + cgFmtNum(curPoints) + " 积分｜已够兑换（多 " + cgFmtNum(-diff) + "）");
                lines.push("预计时间：积分已够，可直接兑换");
            } else {
                lines.push("积分缺口：现有 " + cgFmtNum(curPoints) + "｜还差 " + cgFmtNum(diff) + " 积分");
                lines.push(cgFmtDays(cgDaysNeeded(diff, streak, basePts, rules)));
            }
        }
        if (!targetKw && goods.length > 1) {
            var others = goods.filter(function (g) { return g.spid !== tg.spid; });
            others.sort(function (a, b) {
                if (a.stock !== b.stock) return a.stock ? -1 : 1;
                return a.cost - b.cost;
            });
            for (var oi = 0; oi < Math.min(2, others.length); oi++) {
                lines.push("其他：" + cgShortGoods(others[oi], curPoints, streak, basePts, rules));
            }
        }
    }

    var basis = "测算口径：日签+" + cgFmtNum(basePts);
    if (rules.length) {
        var rparts = [];
        for (var bi = 0; bi < rules.length; bi++) rparts.push(rules[bi].d + "天+" + cgFmtNum(rules[bi].p));
        basis += "，连签 " + rparts.join("/");
    }
    lines.push(basis + "（不含消费/分享）");

    cgNotify(sub, lines.join("\n"));
}

if (typeof $request !== "undefined" && $request && $request.url) {
    cgCapture();
} else {
    setTimeout(function () {
        if (!cgFinished) {
            try { console.log(CG_TITLE + " 任务超时兜底结束"); } catch (e) {}
            cgDone();
        }
    }, 55000);
    var cgStartAt = Date.now();
    console.log(CG_TITLE + " 开始执行签到任务");
    Promise.resolve().then(cgRunTask).then(function () {
        console.log(CG_TITLE + " 任务结束，耗时 " + (Date.now() - cgStartAt) + " ms");
        cgDone();
    }, function (err) {
        cgNotify("脚本异常", String((err && err.message) || err).slice(0, 200));
        cgDone();
    });
}
