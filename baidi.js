//2026/12/27
/*
@Name：白帝订奶签到
@Author：TG@ZenMoFiShi
@Version：1.0.1
@Desc：白帝订奶官方商城（有赞）微信小程序每日自动签到，核对连签天数与 30 天档位奖励发放状态（已领取 / 本次到账 / 发放失败 / 进度），通过 KDTWEAPPSESSIONID 自动滚动续期会话（30 天）并采纳换发的新 sid，按 appId 与 kdt_id 严格隔离店铺凭证（覆盖店铺专属 H5 签到域；首次/更新/已存凭证确认均可见通知，同状态按冷却去重）
[rewrite_local]
^https:\/\/(?:h5(?:\.m)?\.youzan\.com\/.*[?&](?:(?:kdt_id|kdtId)=19208477|(?:app_id|appId)=wxa1dd37e8fb080d9a)(?:&|$)|shop19400645(?:\.m)?\.youzan\.com\/) url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/baidi.js?v=1.0.1

[task_local]
12 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/baidi.js?v=1.0.1, tag=白帝订奶签到, enabled=true

[MITM]
hostname = h5.youzan.com, h5.m.youzan.com, shop19400645.m.youzan.com, shop19400645.youzan.com
*/

var BD_TITLE = "白帝订奶官方商城";
var BD_STORE_KEY = "baidi_milk_qx_v1";
var BD_KDT_ID = "19208477";
var BD_APP_ID = "wxa1dd37e8fb080d9a";
var BD_DEFAULT_CID = "3145151";
var BD_H5 = "https://h5.youzan.com";
var BD_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
var BD_REFERER = "https://servicewechat.com/" + BD_APP_ID + "/204/page-frame.html";
var bdDoneCalled = false;

function bdDone(v) {
    if (bdDoneCalled) return;
    bdDoneCalled = true;
    if (typeof $done === "function") {
        if (v !== undefined) $done(v);
        else $done();
    }
}

function bdNotify(sub, body) {
    var s = sub || "";
    var m = body || "";
    try { console.log(BD_TITLE + " | " + s + "\n" + m); } catch (e) {}
    try { $notify(BD_TITLE, s, m); } catch (e2) { console.log(BD_TITLE + " notify failed: " + e2); }
}

function bdReadState() {
    try {
        var s = $prefs.valueForKey(BD_STORE_KEY);
        if (!s) return {};
        var o = JSON.parse(s);
        return (o && typeof o === "object") ? o : {};
    } catch (e) { console.log(BD_TITLE + " 读取本地存储异常"); return {}; }
}

function bdWriteState(st) {
    try {
        var cur = bdReadState();
        var clean = {
            sid: st.sid || cur.sid || "",
            expiresAt: st.expiresAt || 0,
            nickname: st.nickname || cur.nickname || "",
            checkinId: st.checkinId || cur.checkinId || "",
            capturedAt: st.capturedAt || cur.capturedAt || 0,
            lastRefreshAt: st.lastRefreshAt || cur.lastRefreshAt || 0,
            lastCaptureNotifyAt: Math.max(st.lastCaptureNotifyAt || 0, cur.lastCaptureNotifyAt || 0)
        };
        $prefs.setValueForKey(JSON.stringify(clean), BD_STORE_KEY);
    } catch (e) { console.log(BD_TITLE + " | 写入本地存储异常: " + e); }
}

function bdHeader(headers, name) {
    if (!headers) return null;
    var keys = Object.keys(headers);
    var low = name.toLowerCase();
    for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low) return headers[keys[i]];
    }
    return null;
}

function bdCookieList(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(function (x) { return String(x || ""); });
    return String(raw).split(/,(?=\s*[A-Za-z][A-Za-z0-9_\-]*=)/);
}

function bdParseSetCookieSid(headers) {
    var list = bdCookieList(bdHeader(headers, "set-cookie"));
    for (var i = 0; i < list.length; i++) {
        var sc = String(list[i] || "");
        if (!/(?:^|;\s*)KDTWEAPPSESSIONID=/i.test(sc)) continue;
        var m = sc.match(/(?:^|;\s*)KDTWEAPPSESSIONID=([^;]+)/i);
        if (!m) continue;
        var sid = m[1].trim();
        var expMs = 0;
        var em = sc.match(/(?:^|;\s*)expires=([^;]+)/i);
        if (em) {
            var t = Date.parse(em[1].trim());
            if (!isNaN(t)) expMs = t;
        }
        return { sid: sid, expiresAt: expMs };
    }
    return null;
}

function bdApplyRenewal(headers, st, allowNewSid) {
    var sc = bdParseSetCookieSid(headers);
    if (!sc || !sc.sid) return false;
    var changed = false;
    if (allowNewSid && sc.sid !== st.sid) {
        st.sid = sc.sid;
        changed = true;
    }
    if (sc.expiresAt && sc.expiresAt !== st.expiresAt && (allowNewSid || sc.sid === st.sid)) {
        st.expiresAt = sc.expiresAt;
        st.lastRefreshAt = Date.now();
        changed = true;
    }
    return changed;
}

function bdQuery(params) {
    var arr = [];
    for (var k in params) {
        if (Object.prototype.hasOwnProperty.call(params, k) && params[k] !== undefined && params[k] !== null) {
            arr.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k])));
        }
    }
    return arr.length ? "?" + arr.join("&") : "";
}

function bdFetchJson(path, params, st, allowNewSid) {
    var base = { app_id: BD_APP_ID, kdt_id: BD_KDT_ID };
    if (params) {
        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) base[k] = params[k];
        }
    }
    var headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/plain, */*",
        "User-Agent": BD_UA,
        "Referer": BD_REFERER,
        "Extra-Data": JSON.stringify({
            is_weapp: 1,
            sid: st.sid || "",
            version: "2.251.7.101",
            client: "weapp",
            bizEnv: "wsc"
        }),
        "Cookie": "KDTWEAPPSESSIONID=" + (st.sid || "") + "; _kdt_id_=" + BD_KDT_ID
    };
    var req = { url: BD_H5 + path + bdQuery(base), method: "GET", headers: headers };
    var timer = null;
    var timeoutP = new Promise(function (resolve) {
        timer = setTimeout(function () { resolve(null); }, 15000);
    });
    var fetchP = $task.fetch(req).then(function (r) {
        var j = null;
        try { j = JSON.parse((r && r.body) || ""); } catch (e) {}
        return { statusCode: r ? r.statusCode : 0, headers: r ? r.headers : null, json: j };
    }, function () { return null; });
    return Promise.race([fetchP, timeoutP]).then(function (out) {
        if (timer) clearTimeout(timer);
        if (out && out.headers) bdApplyRenewal(out.headers, st, !!allowNewSid);
        return out;
    });
}

function bdSleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function bdCheckSession(st) {
    return bdFetchJson("/wscaccount/api/authorize/data.json", {
        appId: BD_APP_ID,
        kdtId: BD_KDT_ID,
        secure: "1"
    }, st, false).then(function (res) {
        if (!res || !res.json) return { netFail: true, hasLogin: false };
        var ui = res.json.data && res.json.data.userInfo;
        var ok = !!(ui && ui.hasLogin === true);
        if (ok) {
            bdApplyRenewal(res.headers, st, true);
            if (ui.nickname) st.nickname = String(ui.nickname);
        }
        return { netFail: false, hasLogin: ok };
    });
}

function bdPrizeText(prize) {
    if (!Array.isArray(prize) || !prize.length) return "奖励";
    var out = [];
    for (var i = 0; i < prize.length; i++) {
        var p = prize[i] || {};
        var d = p.desc;
        var s = "";
        if (d && typeof d === "object") {
            if (p.type === "bonus") {
                s = (d.left || "") + (d.right || "");
            } else {
                s = (d.left || "") + (d.middle !== undefined && d.middle !== null ? String(d.middle) : "") + (d.right || "");
            }
        } else if (typeof d === "string") {
            s = d;
        }
        if (!s && p.descText) s = String(p.descText);
        if (s) out.push(s);
    }
    return out.length ? out.join("、") : "奖励";
}

function bdIsGranted(r) {
    if (!r) return false;
    return r.fetched === true || (!!r.receivedMark && r.receivedMark !== "0") || r.fetched === 1 || r.fetched === "1";
}

function bdFormatDay(ts) {
    if (!ts) return "";
    try {
        return new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10);
    } catch (e) { return ""; }
}

function bdRewardLines(before, after) {
    var lines = [];
    var bList = (before && before.rewards) || [];
    var aList = (after && after.rewards) || [];
    var days = (after && typeof after.continuesDay === "number") ? after.continuesDay : 0;
    if (!aList.length) {
        lines.push("连签天数奖励：未配置档位");
        return lines;
    }
    for (var i = 0; i < aList.length; i++) {
        var r = aList[i] || {};
        var dur = Number(r.duration) || 0;
        var pt = bdPrizeText(r.prize);
        var bR = null;
        for (var j = 0; j < bList.length; j++) {
            if (String(bList[j].duration) === String(r.duration)) { bR = bList[j]; break; }
        }
        var grantedNow = bdIsGranted(r);
        var grantedBefore = bdIsGranted(bR);
        var tag = "连签" + dur + "天档";
        if (r.sendFailInfo) {
            lines.push("连签奖励[" + tag + "]：发放失败 ⚠️ " + r.sendFailInfo + "（" + pt + "）");
        } else if (grantedNow && !grantedBefore) {
            lines.push("连签奖励[" + tag + "]：本次已自动领取到账 ✅ " + pt);
        } else if (grantedNow) {
            lines.push("连签奖励[" + tag + "]：已领取 ✅ " + pt);
        } else if (days >= dur && dur > 0) {
            lines.push("连签奖励[" + tag + "]：已达连签天数，待系统发放确认（" + pt + "）");
        } else {
            lines.push("连签奖励[" + tag + "]：进度 " + days + "/" + dur + " 天，满 " + dur + " 天自动发 " + pt);
        }
    }
    return lines;
}

function bdValidSid(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(/^\s+|\s+$/g, "");
    if (s.length < 10) return "";
    var low = s.toLowerCase();
    if (low === "null" || low === "undefined") return "";
    return s;
}

function bdIsOurShop(url, headers) {
    try {
        var u = String(url || "");
        var hostMatch = u.match(/^https?:\/\/([^\/:?#]+)/i);
        var host = hostMatch ? hostMatch[1].toLowerCase() : "";
        var q = {};
        var qs = u.split("?")[1] || "";
        qs.split("&").forEach(function (kv) {
            if (!kv) return;
            var i = kv.indexOf("=");
            var k = i >= 0 ? kv.slice(0, i) : kv;
            var v = i >= 0 ? kv.slice(i + 1) : "";
            var dk = k, dv = v;
            try { dk = decodeURIComponent(k); dv = decodeURIComponent(v); } catch (e) {}
            q[dk] = dv;
        });
        var ref = String(bdHeader(headers, "Referer") || "");
        var mRef = ref.match(/servicewechat\.com\/([^\/]+)\//i);
        var refApp = mRef ? mRef[1] : "";
        if (refApp && refApp !== BD_APP_ID) return false;

        var kdtQ = String(q.kdt_id || q.kdtId || q.KDT_ID || "");
        var appQ = String(q.app_id || q.appId || q.APP_ID || "");
        if (kdtQ && kdtQ !== BD_KDT_ID && appQ !== BD_APP_ID) return false;
        if (appQ && appQ !== BD_APP_ID && kdtQ !== BD_KDT_ID) return false;

        if (host.indexOf("shop19400645.") === 0) return true;
        if (refApp === BD_APP_ID || kdtQ === BD_KDT_ID || appQ === BD_APP_ID) return true;

        var ck = String(bdHeader(headers, "cookie") || "");
        var mK = ck.match(/(?:^|;\s*)_kdt_id_=(\d+)/);
        if (mK && mK[1] === BD_KDT_ID) return true;
        return false;
    } catch (e) {
        console.log(BD_TITLE + " | 店铺归属判断异常，已忽略本次捕获");
        return false;
    }
}

function bdCapture() {
    try {
        var reqH = ($request && $request.headers) || {};
        var url = String(($request && $request.url) || "");
        var shortPath = url.split("?")[0].replace(/^https?:\/\/[^\/]+/i, "");
        if (!bdIsOurShop(url, reqH)) {
            console.log(BD_TITLE + " | 捕获忽略：非白帝店铺归属 " + shortPath);
            bdDone({});
            return;
        }
        var sid = "";
        var rawExtra = bdHeader(reqH, "extra-data");
        if (rawExtra) {
            try {
                var ed = typeof rawExtra === "string" ? JSON.parse(rawExtra) : rawExtra;
                if (ed && ed.sid !== undefined && ed.sid !== null) sid = bdValidSid(ed.sid);
            } catch (e) {
                console.log(BD_TITLE + " | Extra-Data 解析失败，回退 Cookie 读取");
            }
        }
        if (!sid) {
            var ck = bdHeader(reqH, "cookie");
            if (ck) {
                var m = String(ck).match(/(?:^|;\s*)KDTWEAPPSESSIONID=([^;]+)/i);
                if (m) sid = bdValidSid(m[1]);
            }
        }
        if (!sid) {
            console.log(BD_TITLE + " | 命中规则但未提取到有效 sid（" + shortPath + "），已透传");
            bdDone({});
            return;
        }

        var st = bdReadState();
        var now = Date.now();
        var hadOld = !!bdValidSid(st.sid);
        var oldSid = st.sid || "";

        if (!hadOld) {
            st.sid = sid;
            st.capturedAt = now;
            st.expiresAt = 0;
            st.lastCaptureNotifyAt = now;
            bdWriteState(st);
            console.log(BD_TITLE + " | 首次捕获 sid 成功（尾号 " + sid.slice(-4) + "），已保存");
            bdNotify("✅ CK 获取成功", "已保存登录凭证\n每日定时签到会自动执行，CK 随每次运行自动续期");
        } else if (oldSid !== sid) {
            st.sid = sid;
            st.capturedAt = now;
            st.expiresAt = 0;
            if (now - (st.lastCaptureNotifyAt || 0) > 30000) {
                st.lastCaptureNotifyAt = now;
                bdWriteState(st);
                console.log(BD_TITLE + " | 捕获到新 sid（尾号 " + sid.slice(-4) + "），已替换并通知");
                bdNotify("🔄 CK 已自动更新", "检测到新的登录凭证，已自动替换本地 CK");
            } else {
                bdWriteState(st);
                console.log(BD_TITLE + " | 30 秒内连续轮换 sid，最新 sid 已静默保存");
            }
        } else {
            if (now - (st.lastCaptureNotifyAt || 0) > 60000) {
                var latest = bdReadState();
                if (now - (latest.lastCaptureNotifyAt || 0) > 60000) {
                    st.lastCaptureNotifyAt = now;
                    bdWriteState(st);
                    console.log(BD_TITLE + " | 确认本地 sid 一致有效，已发送已就绪确认");
                    bdNotify("✅ CK 已就绪", "本地已保存相同登录凭证，无需重复抓取\n直接运行签到任务即可，CK 每日自动续期");
                } else {
                    console.log(BD_TITLE + " | 并发确认去重，本次静默透传");
                }
            } else {
                console.log(BD_TITLE + " | 相同 sid 60 秒冷却内，静默透传");
            }
        }
    } catch (e) {
        console.log(BD_TITLE + " | 捕获异常: " + e);
    }
    bdDone({});
}

async function bdRun() {
    var st = bdReadState();
    if (!st.sid) {
        bdNotify("🚫 未获取 CK", "请确认重写与 MitM 已生效，然后打开「白帝订奶官方商城」小程序进入首页或签到页一次，即可自动抓取 CK");
        return;
    }
    var sess = await bdCheckSession(st);
    if (sess.netFail) {
        bdWriteState(st);
        bdNotify("⚠️ 网络异常", "登录状态查询超时或失败，请稍后手动运行一次或等下次定时执行");
        return;
    }
    if (!sess.hasLogin) {
        bdWriteState(st);
        bdNotify("🚫 CK 已失效", "打开「白帝订奶官方商城」小程序进入首页或签到页一次即可自动恢复\n（QX 无法自行获取 wx.login code，平时 CK 会随每日任务自动续期 30 天）");
        return;
    }

    var infoRes = await bdFetchJson("/wscump/checkin/check-in-info.json", {}, st, true);
    var checkinId = (infoRes && infoRes.json && infoRes.json.data && (infoRes.json.data.checkInId || infoRes.json.data.checkinId)) || st.checkinId || BD_DEFAULT_CID;
    st.checkinId = String(checkinId);

    var bRes = await bdFetchJson("/wscump/checkin/get_activity_by_yzuid_v2.json", { checkinId: checkinId }, st, true);
    if (!bRes || !bRes.json) {
        bdWriteState(st);
        bdNotify("⚠️ 状态查询失败", "签到活动查询网络异常，请稍后重试");
        return;
    }
    if (bRes.json.code !== 0 || !bRes.json.data) {
        bdWriteState(st);
        var bCode = bRes.json.code;
        var bMsg = bRes.json.msg || "";
        if (bCode === 1000000002 || /userId|登录|授权/.test(String(bMsg))) {
            bdNotify("🚫 登录状态异常", "查询签到返回 " + (bMsg || bCode) + "\n请重新进入小程序签到页一次以刷新 CK");
        } else {
            bdNotify("❌ 状态查询失败", (bMsg || ("code=" + bCode)));
        }
        return;
    }

    var before = bRes.json.data;
    if (before.isOpen === false) {
        bdWriteState(st);
        bdNotify("ℹ️ 签到活动未开放", "当前店铺签到活动已关闭或未开始");
        return;
    }

    var already = !!before.isCheckin;
    var signedNow = false;
    var failText = "";
    var gains = [];

    if (!already) {
        await bdSleep(600);
        var cRes = await bdFetchJson("/wscump/checkin/checkinV2.json", {
            checkinId: checkinId,
            kdt_id: BD_KDT_ID,
            utcOffsetMinutes: -480
        }, st, true);
        if (!cRes || !cRes.json) {
            failText = "签到请求网络异常，未确认结果";
        } else {
            var cj = cRes.json;
            var cd = cj.data || {};
            var cmsg = String(cj.msg || cd.desc || "");
            if (cj.code === 0 && cd.success === true) {
                signedNow = true;
                var list = Array.isArray(cd.list) ? cd.list : [];
                for (var i = 0; i < list.length; i++) {
                    var it = list[i] || {};
                    var infos = it.infos || {};
                    var t = infos.title || infos.copyWriting || "";
                    if (t && it.isSuccess !== false) {
                        if (it.times && Number(it.times) > 1) t += "×" + it.times;
                        gains.push(String(t));
                    }
                }
            } else if (cj.code === 1000030071 || /已签|已经签|签到过|重复/.test(cmsg)) {
                already = true;
            } else {
                if (cj.code === 1000000002 || /userId must be/i.test(cmsg)) {
                    var recheck = await bdCheckSession(st);
                    if (!recheck.netFail && !recheck.hasLogin) {
                        bdWriteState(st);
                        bdNotify("🚫 CK 已失效", "签到时服务端判定未登录，请重新打开小程序签到页一次自动恢复");
                        return;
                    }
                    failText = /未授权|未注册|绑定手机|手机号/.test(cmsg) ? cmsg : "未注册会员或未授权手机号（请在小程序内授权一次）";
                } else {
                    failText = cmsg || ("签到返回异常 code=" + cj.code + (cd.desc ? " " + cd.desc : ""));
                }
            }
        }
    }

    await bdSleep(800);
    var aRes = await bdFetchJson("/wscump/checkin/get_activity_by_yzuid_v2.json", { checkinId: checkinId }, st, true);
    var after = (aRes && aRes.json && aRes.json.code === 0 && aRes.json.data) ? aRes.json.data : null;
    if (!after) after = before;

    bdWriteState(st);

    var days = (typeof after.continuesDay === "number") ? after.continuesDay : null;
    var sub = "";
    if (signedNow) sub = "✅ 签到成功" + (days !== null ? " · 连签 " + days + " 天" : "");
    else if (already) sub = "✨ 今日已签到" + (days !== null ? " · 连签 " + days + " 天" : "");
    else sub = "❌ 签到失败";

    var lines = [];
    lines.push("账号：" + (st.nickname || "有赞会员"));
    if (failText) lines.push("签到结果：" + failText);
    else if (signedNow) lines.push("签到奖励：" + (gains.length ? gains.join("、") : "已发放"));
    else lines.push("签到奖励：今日已领取");

    var rLines = bdRewardLines(before, after);
    for (var k = 0; k < rLines.length; k++) lines.push(rLines[k]);

    if (st.expiresAt) lines.push("CK 续期：已自动刷新，有效期至 " + bdFormatDay(st.expiresAt));
    else lines.push("CK 状态：有效（已自动续期保持）");

    bdNotify(sub, lines.join("\n"));
}

if (typeof $request !== "undefined" && $request && $request.url) {
    bdCapture();
} else {
    var bdStartAt = Date.now();
    console.log(BD_TITLE + " 开始执行签到任务");
    Promise.resolve().then(bdRun).then(function () {
        console.log(BD_TITLE + " 任务结束，耗时 " + (Date.now() - bdStartAt) + " ms");
        bdDone();
    }, function (err) {
        bdNotify("❌ 脚本异常", String((err && err.message) || err).slice(0, 200));
        bdDone();
    });
}
