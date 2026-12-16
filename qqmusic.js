//2026/12/17  01:38
/*
@Name：QQ音乐签到与全部金币任务
@Author：TG@ZenMoFiShi
[rewrite_local]
^https:\/\/u6\.y\.qq\.com\/cgi-bin\/musics\.fcg\?.*_webcgikey=(?:GetSignInSummary|TaskActDataReport).* url script-request-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/qqmusic.js
^https:\/\/tmead\.y\.qq\.com\/maproxy\/getInfo url script-request-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/qqmusic.js

[task_local]
0,5,10,15,20,25,30,35,40,45,50,55 * * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/qqmusic.js, tag=QQ音乐全部任务, require-devices=18784FD7C73A, enabled=true

[MITM]
hostname = u6.y.qq.com, tmead.y.qq.com

*/
const QK = "qqmusic_qx_data";
const QLOG = "qqmusic_qx_logs";
const QV = "qqmusic_qx_video_queue";
const QA = "qqmusic_qx_ad_template";
const AD = "https://tmead.y.qq.com/maproxy/getInfo";
const MINI = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const APP = "https://u6.y.qq.com/cgi-bin/musics.fcg";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) MicroMessenger/8.0 miniProgram";

function read(key, fallback) {
    try {
        const value = $prefs.valueForKey(key);
        return value ? JSON.parse(value) : fallback;
    } catch (e) {
        return fallback;
    }
}

function write(key, value) {
    return $prefs.setValueForKey(JSON.stringify(value), key);
}

function qlog(stage, message) {
    const time = new Date().toLocaleString("zh-CN", { hour12: false });
    const line = time + " [" + stage + "] " + message;
    console.log("[QQMusic] " + line);
    const logs = read(QLOG, []);
    logs.push(line);
    write(QLOG, logs.slice(-200));
}

function cookieMap(headers) {
    const result = {};
    const names = Object.keys(headers || {});
    for (const name of names) {
        if (name.toLowerCase() !== "cookie") continue;
        const parts = String(headers[name] || "").replace(/cookie\s*:\s*/gi, "").split(";");
        for (const part of parts) {
            const index = part.indexOf("=");
            if (index > 0) result[part.slice(0, index).trim()] = part.slice(index + 1).trim();
        }
    }
    return result;
}

function requestParts(body) {
    try {
        const data = JSON.parse(body || "{}");
        return Object.keys(data).filter(k => /^req_?\d+$/.test(k)).map(k => data[k]).filter(Boolean);
    } catch (e) {
        return [];
    }
}

async function capture() {
    const cookie = cookieMap($request.headers);
    const parts = requestParts($request.body);
    const authst = cookie.qm_keyst || cookie.qqmusic_key || "";
    const uin = String(cookie.uin || cookie.wxuin || "").replace(/^o/, "");
    const old = read(QK, {});
    if (authst && uin) {
        const summary = parts.find(x => x.method === "GetSignInSummary");
        const taskList = parts.find(x => x.method === "GetSignInTaskList");
        const data = Object.assign({}, old, {
            uin,
            authst,
            refresh_key: cookie.refresh_key || old.refresh_key || "",
            login_type: cookie.tmeLoginType || old.login_type || "1",
            cookie: Object.keys(cookie).length ? Object.keys(cookie).map(k => k + "=" + cookie[k]).join("; ") : old.cookie || "",
            act_id: summary && summary.param && summary.param.ActID || old.act_id || "Z25hHGi",
            scene_id: taskList && taskList.param && taskList.param.ScenesID || old.scene_id || "2",
            updated_at: Date.now()
        });
        const changed = old.authst !== data.authst || old.refresh_key !== data.refresh_key;
        write(QK, data);
        qlog("凭证", changed ? "登录材料已更新" : "登录材料已校验");
        qlog("凭证", data.refresh_key ? "自动续期材料完整" : "缺少 refresh_key");
    }
    if ($request.url.indexOf("tmead.y.qq.com/maproxy/getInfo") !== -1) {
        try {
            const template = JSON.parse($request.body || "{}");
            if (template.msg_ad_req_info && template.msg_phone_info) {
                const headers = {};
                for (const key of Object.keys($request.headers || {})) {
                    if (!/^(host|content-length|accept-encoding|cookie)$/i.test(key)) headers[key] = $request.headers[key];
                }
                write(QA, { body: template, headers, saved_at: Date.now() });
                qlog("广告", "请求模板已保存");
            }
        } catch (e) {}
    }
    const video = parts.find(x => x.module === "music.activeCenter.ActTaskNewSvr" && x.method === "TaskActDataReport" && x.param && x.param.actDataExt && (x.param.actDataExt.AdToken || x.param.actDataExt.EcpmToken));
    if (video) {
        const queue = read(QV, []);
        const item = {
            module: video.module,
            method: video.method,
            param: video.param,
            captured_at: Date.now()
        };
        const encoded = JSON.stringify(item.param);
        if (!queue.some(x => JSON.stringify(x.param) === encoded)) {
            queue.push(item);
            write(QV, queue.slice(-30));
            console.log("[QQMusic] 已缓存一个视频完成回调");
        }
    }
}

function errText(error) {
    let value = error;
    if (error && error.error) value = error.error;
    else if (error && error.message) value = error.message;
    if (typeof value === "string") return value.slice(0, 600);
    try {
        return JSON.stringify(value, (key, item) => /cookie|token|authst|musickey|refresh|openid|uin|sign/i.test(key) ? "<hidden>" : item).slice(0, 600);
    } catch (e) {
        return Object.prototype.toString.call(value);
    }
}

function fetchJSON(url, body, cookie, extraHeaders) {
    const headers = {
        "Content-Type": url === AD ? "application/json;charset=UTF-8" : "application/x-www-form-urlencoded",
        "User-Agent": url === AD ? "QQ%E9%9F%B3%E4%B9%90/21261 CFNetwork/3896.200.61 Darwin/27.2.0" : UA,
        "Accept": "application/json"
    };
    if (extraHeaders) {
        for (const key of Object.keys(extraHeaders)) {
            if (!/^(host|content-length|accept-encoding|cookie)$/i.test(key)) headers[key] = extraHeaders[key];
        }
    }
    if (cookie) headers.Cookie = cookie;
    return $task.fetch({
        url,
        method: "POST",
        headers,
        body: typeof body === "string" ? body : JSON.stringify(body),
        opts: { hints: false, redirection: true }
    }).then(response => {
        if (!response || response.statusCode < 200 || response.statusCode >= 300) throw new Error("HTTP " + (response && response.statusCode || "未知"));
        try {
            return JSON.parse(response.body);
        } catch (e) {
            throw new Error("接口返回非 JSON");
        }
    }, error => {
        throw new Error(errText(error));
    });
}

function miniComm(data) {
    return {
        uin: Number(data.uin),
        authst: data.authst,
        mina: 1,
        appid: "wxada7aab80ba27074",
        ct: 29,
        cv: 0,
        format: "json"
    };
}

function appComm(data, ct, cv, mesh) {
    return {
        g_tk: hash33(data.authst),
        uin: Number(data.uin),
        format: "json",
        inCharset: "utf-8",
        outCharset: "utf-8",
        notice: 0,
        platform: "h5",
        needNewCode: 1,
        ct: ct === undefined ? 23 : ct,
        cv: cv === undefined ? 0 : cv,
        mesh_devops: mesh || "DevopsBase"
    };
}

function appPost(data, method, requests, options) {
    const list = Array.isArray(requests) ? requests : [requests];
    const opts = options || {};
    const payload = { comm: appComm(data, opts.ct, opts.cv, opts.mesh) };
    list.forEach((req, index) => payload["req_" + index] = req);
    const body = JSON.stringify(payload);
    const url = APP + "?_webcgikey=" + encodeURIComponent(method) + "&_=" + Date.now() + "&sign=" + zzcSign(body);
    return fetchJSON(url, body, "uin=o" + data.uin + "; qm_keyst=" + data.authst);
}

function syncSession(data) {
    if (data.cookie) data.cookie = data.cookie.replace(/(qm_keyst|qqmusic_key|p_lskey)=([^;]*)/g, "$1=" + data.authst);
    const template = read(QA, null);
    if (template && template.body) {
        if (typeof template.body.cookie === "string") template.body.cookie = template.body.cookie.replace(/(qm_keyst|qqmusic_key|p_lskey)=([^;]*)/g, "$1=" + data.authst);
        write(QA, template);
    }
}

async function refreshKey(data) {
    if (!data.refresh_key) return { ok: false, message: "缺少 refresh_key" };
    qlog("续期", "开始刷新 musickey");
    const response = await fetchJSON(MINI, {
        comm: {
            ct: 24,
            cv: 0,
            format: "json",
            tmeAppID: "qqmusic",
            tmeLoginType: data.login_type || "1",
            uin: Number(data.uin),
            authst: data.authst
        },
        req1: {
            module: "music.login.LoginServer",
            method: "Login",
            param: {
                str_musicid: data.uin,
                musicid: Number(data.uin),
                musickey: data.authst,
                refresh_key: data.refresh_key,
                loginMode: 2
            }
        }
    });
    const req = response.req1 || response.req_0;
    const result = req && req.data;
    if (response.code === 0 && req && req.code === 0 && result && result.musickey) {
        data.authst = result.musickey;
        if (result.refresh_key) data.refresh_key = result.refresh_key;
        data.updated_at = Date.now();
        syncSession(data);
        write(QK, data);
        const days = Math.round(Number(result.keyExpiresIn || 0) / 86400);
        qlog("续期", "成功，约 " + days + " 天有效");
        return { ok: true, days };
    }
    const message = "续期被拒绝 code=" + (req && req.code !== undefined ? req.code : response.code);
    qlog("续期", message);
    return { ok: false, message };
}

async function signState(data, actID) {
    const activity = actID || data.act_id || "Z25hHGi";
    const response = await appPost(data, "GetSignInSummary_GetSignInTaskList", [{
        module: "music.actCenter.ActCenterSignNewSvr",
        method: "GetSignInSummary",
        param: { ActID: activity }
    }, {
        module: "music.actCenter.ActCenterSignNewSvr",
        method: "GetSignInTaskList",
        param: { ActID: activity, ScenesID: data.scene_id || "2" }
    }]);
    const summary = response.req_0;
    const tasks = response.req_1;
    if (response.code !== 0 || !summary || summary.code !== 0 || !tasks || tasks.code !== 0) throw new Error("签到状态无效 top=" + response.code + " summary=" + (summary ? summary.code : "缺字段") + " tasks=" + (tasks ? tasks.code : "缺字段"));
    const summaryData = summary.data || {};
    const taskData = tasks.data || {};
    if (summaryData.retCode !== 0 || taskData.retCode !== 0) throw new Error("签到状态 retCode=" + (summaryData.retCode || taskData.retCode));
    const list = (taskData.TaskListInfo || {}).TaskList || {};
    return {
        info: taskData.Info || summaryData.Info || {},
        tasks: Object.assign({}, list.ContinueTaskList || {}, list.MonthTaskList || {}, list.WeekTaskList || {}, list.YearTaskList || {}, list.AccTaskList || {}, list.ByDayTaskList || {})
    };
}

async function dailySign(data, actID) {
    const activity = actID || data.act_id || "Z25hHGi";
    qlog("签到", "查询今日签到状态");
    let state = await signState(data, activity);
    let signedNow = false;
    if (!state.info.IsSignIn) {
        const response = await appPost(data, "SignIn", {
            module: "music.actCenter.ActCenterSignNewSvr",
            method: "SignIn",
            param: { ActID: activity, ScenesID: data.scene_id || "2" }
        });
        const result = response.req_0 && response.req_0.data;
        if (response.code !== 0 || !response.req_0 || response.req_0.code !== 0 || !result || result.retCode !== 0 || !result.Info || !result.Info.IsSignIn) throw new Error("签到接口未确认成功");
        signedNow = true;
        qlog("签到", "今日签到成功");
        state = await signState(data, activity);
    }
    const ready = Object.values(state.tasks).filter(x => x && x.State === 2);
    const names = [];
    for (const task of ready) {
        const response = await appPost(data, "AwardPrize", {
            module: "music.actCenter.ActCenterSignNewSvr",
            method: "AwardPrize",
            param: { ActID: activity, TaskID: task.ID }
        });
        const result = response.req_0 && response.req_0.data;
        if (response.code !== 0 || !response.req_0 || response.req_0.code !== 0 || !result || ![0, 100004].includes(result.retCode)) throw new Error("已签到，但领奖失败");
        const prize = Array.isArray(task.PrizeList) ? task.PrizeList[0] : null;
        names.push(prize && (prize.Name || prize.Value) ? prize.Name || "+" + prize.Value + "金币" : task.Name || task.ID);
        qlog("签到", "奖励领取成功：" + (task.Name || task.ID));
    }
    if (names.length) return (signedNow ? "签到成功，" : "签到奖励补领成功，") + names.join("、");
    if (!signedNow) qlog("签到", "今日已签到，无需重复操作");
    return signedNow ? "签到成功，奖励状态待刷新" : "今日已签到";
}

function excludedTask(task) {
    const text = (task.Name || "") + " " + (task.TaskActTypID || "");
    return /红包雨|集卡|RedPacket/i.test(text);
}

function taskDone(task) {
    return Number(task.State) === 3 || Number(task.TaskMaxTimes || 0) > 0 && Number(task.TaskFinishTime || 0) >= Number(task.TaskMaxTimes);
}

function collectTasks(value, actID, output) {
    if (Array.isArray(value)) {
        for (const item of value) collectTasks(item, actID, output);
        return;
    }
    if (!value || typeof value !== "object") {
        if (typeof value === "string" && value.charAt(0) === "{") {
            try { collectTasks(JSON.parse(value), actID, output); } catch (e) {}
        }
        return;
    }
    const currentAct = value.ActID || value.actID || actID;
    if (value.ID && value.Type !== undefined && value.State !== undefined && Array.isArray(value.PrizeList)) output.push(Object.assign({}, value, { _actID: currentAct || "Z1NRf2o" }));
    for (const key of Object.keys(value)) collectTasks(value[key], currentAct, output);
}

function uniqueTaskList(tasks) {
    const seen = {};
    return tasks.filter(task => {
        const key = task._actID + ":" + task.ID;
        if (!task.ID || seen[key]) return false;
        seen[key] = true;
        return true;
    });
}

async function queryTasks(data) {
    const tasks = [];
    for (const floorID of [161, 71, 193, 123, 144, 104, 347, 77]) {
        const response = await appPost(data, "GetFloors", {
            module: "music.activeCenter.FloorManagerSvr",
            method: "GetFloors",
            param: { Release: 1, PageID: "18NtBy", PersonalityMode: 1, FloorIDs: [floorID] }
        }, { ct: 1, cv: 200305, mesh: "DevopsCoinCenter3" });
        if (response.req_0 && response.req_0.code === 0) collectTasks(response.req_0.data, "Z1NRf2o", tasks);
    }
    const moduleQueries = [
        ["Z1NRf2o", "ZGp4ja"],
        ["1nsAQf", "Z1jtHy7"],
        ["BwSXf", "Z2nBCLV"],
        ["VdPm8", "Z2nBCLV"]
    ];
    for (const query of moduleQueries) {
        const response = await appPost(data, "GetTaskModules", {
            module: "music.activeCenter.ActTaskNewSvr",
            method: "GetTaskModules",
            param: { actID: query[0], taskModuleIDs: [query[1]] }
        });
        if (response.req_0 && response.req_0.code === 0) collectTasks(response.req_0.data, query[0], tasks);
    }
    for (const method of ["EatMainPage", "SleepMainPage"]) {
        const response = await appPost(data, method, { module: "music.actCenter.CoinsActiveSvr", method, param: { PageID: "" } });
        if (response.req_0 && response.req_0.code === 0) collectTasks(response.req_0.data, "GHs5y", tasks);
    }
    const initial = uniqueTaskList(tasks);
    for (const task of initial) {
        if (!adConfig(task) || taskDone(task)) continue;
        const response = await appPost(data, "GetTaskDoubleTasks", {
            module: "music.activeCenter.ActTaskNewSvr",
            method: "GetTaskDoubleTasks",
            param: { actID: task._actID, taskIDs: [task.ID] }
        });
        if (response.req_0 && response.req_0.code === 0) collectTasks(response.req_0.data, task._actID, tasks);
    }
    const result = uniqueTaskList(tasks);
    qlog("任务", "查询到 " + result.length + " 项任务");
    return result;
}

function adConfig(task) {
    try {
        const ext = JSON.parse(task.Ext && task.Ext.ActExt || "{}");
        let pos = ext.adPos && ext.adPos.ios;
        if (pos && typeof pos === "object") pos = pos.dynamicAdId || pos.id;
        if (!pos) return null;
        return { channel: String(pos).slice(0, 6), source: ext.source_id, ecpm: String(task.Ext && task.Ext.Ecpm || "") === "1" };
    } catch (e) {
        return null;
    }
}

async function getAdToken(data, config) {
    const saved = read(QA, null);
    if (!saved || !saved.body) throw new Error("缺少广告模板，请先打开一次视频任务页");
    const body = saved.body;
    body.last_pull_time = body.time || Date.now();
    body.time = Date.now();
    body.seq = Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
    if (body.user_info) body.user_info.id = String(data.uin);
    body.msg_ad_req_info.ad_channel_id = Number(config.channel);
    const defaultSources = { "302004": 10010, "302017": 4001101, "302035": 10010, "302055": 3001101 };
    const source = config.source || defaultSources[config.channel] || null;
    body.msg_ad_req_info.custom_param = JSON.stringify({ ad_purchase_info: "", source_id: source });
    const response = await fetchJSON(AD, body, data.cookie || "", saved.headers);
    qlog("广告", "请求身份：" + (saved.headers ? "已捕获原生头" : "内置原生头") + "，广告位 " + config.channel);
    if (response.cookie) {
        saved.body.cookie = response.cookie;
        write(QA, saved);
    }
    const positions = response.rpt_msg_pos_ad_info || [];
    for (const position of positions) {
        for (const ad of position.rpt_msg_ad_info || []) {
            const token = ad.base && ad.base.verify_str;
            if (!token) continue;
            let custom = ad.custom_param || {};
            if (typeof custom === "string") {
                try { custom = JSON.parse(custom); } catch (e) { custom = {}; }
            }
            const gold = custom.vip_earning_gold || ad.ui && ad.ui.vip_earning_gold || 0;
            qlog("广告", "取牌成功，广告位 " + config.channel + (gold ? "，奖励 " + gold : ""));
            return { token, gold };
        }
    }
    const detail = positions.map(p => "pos=" + (p.pos_id || "?") + ",ret=" + (p.ret === undefined ? "?" : p.ret) + ",ads=" + (p.rpt_msg_ad_info || []).length + (p.msg ? ",msg=" + p.msg : "")).join("|") || "ret=" + response.ret + ",msg=" + (response.msg || "无广告位");
    qlog("广告", "空填充：" + detail);
    throw new Error("广告位未返回有效令牌：" + detail);
}

function taskResult(response) {
    const req = response && response.req_0;
    const result = req && req.data;
    if (!response || response.code !== 0 || !req || req.code !== 0 || !result || result.retCode !== 0) throw new Error("任务接口 code=" + (req ? req.code : response && response.code) + " ret=" + (result && result.retCode));
    return result;
}

function mergeTask(task, result) {
    if (result.taskStatusInfo) Object.assign(task, result.taskStatusInfo);
    return Array.isArray(result.adTaskList) ? result.adTaskList : [];
}

async function reportTask(data, task, actDataExt, actData) {
    const param = { actID: task._actID || "Z1NRf2o", taskID: task.ID, actData: actData || 1, fromID: "points" };
    if (actDataExt) param.actDataExt = actDataExt;
    const result = taskResult(await appPost(data, "TaskActDataReport", {
        module: "music.activeCenter.ActTaskNewSvr",
        method: "TaskActDataReport",
        param
    }));
    return { result, chained: mergeTask(task, result) };
}

async function awardTask(data, task) {
    qlog("领奖", "开始领取：" + (task.Name || task.ID));
    const result = taskResult(await appPost(data, "AwardTaskPrize", {
        module: "music.activeCenter.ActTaskNewSvr",
        method: "AwardTaskPrize",
        param: { actID: task._actID || "Z1NRf2o", TaskID: task.ID }
    }));
    qlog("领奖", (task.Name || task.ID) + " 领取成功，+" + Number(result.awardValue || 0));
    return { result, chained: mergeTask(task, result) };
}

async function runVideo(data, task) {
    const config = adConfig(task);
    if (!config) throw new Error("未下发广告位");
    const ad = await getAdToken(data, config);
    const extra = {};
    if (config.ecpm) {
        extra.EcpmToken = ad.token;
        extra.RewardGold = String(ad.gold || task.PrizeList && task.PrizeList[0] && task.PrizeList[0].Value || 0);
    } else {
        extra.AdToken = ad.token;
        if (Number(task.Type) === 1003) extra.AdRewardType = "0";
        if (ad.gold) extra.RewardGold = String(ad.gold);
    }
    const outcome = await reportTask(data, task, extra);
    qlog("广告", (task.Name || task.ID) + " 上报成功" + (outcome.result.bAwardPrize ? "，自动发奖 " + Number(outcome.result.awardValue || 0) : ""));
    return outcome;
}

async function favoriteSong(data, add, song) {
    return fetchJSON(MINI, {
        comm: miniComm(data),
        req_0: {
            module: "music.musicasset.PlaylistDetailWrite",
            method: add ? "AddSonglist" : "DelSonglist",
            param: { dirId: 201, tid: 0, bFmtUtf8: true, v_songInfo: [song] }
        }
    });
}

async function prepareFavoriteSong(data) {
    const top = await fetchJSON(MINI, {
        comm: miniComm(data),
        req_0: { module: "musicToplist.Toplist", method: "GetDetail", param: { topId: 26, offset: 0, num: 1, withTags: true } }
    });
    const list = top.req_0 && top.req_0.data && top.req_0.data.data && top.req_0.data.data.song || [];
    if (!list.length) throw new Error("未找到可收藏歌曲");
    const song = { songId: Number(list[0].songId), songType: Number(list[0].songType || 0) };
    await favoriteSong(data, true, song);
    return () => favoriteSong(data, false, song);
}

async function favoritePlaylist(data, add) {
    return appPost(data, add ? "FavPlaylist" : "CancelFavPlaylist", {
        module: "music.musicasset.PlaylistFavWrite",
        method: add ? "FavPlaylist" : "CancelFavPlaylist",
        param: { v_playlistId: [9611383852] }
    }, { ct: 1, cv: 200605, mesh: "DevopsBase" });
}

async function followSinger(data, add) {
    return appPost(data, "cgi_concern_user_v2", {
        module: "music.concern.ConcernSystem",
        method: "cgi_concern_user_v2",
        param: { bussinesstype: "", source: 137, opertype: add ? 0 : 1, bussinessid: "", userinfo: { userid: "0039zms40xSD5K", usertype: 1 } }
    });
}

async function favoriteAudiobook(data, add) {
    return appPost(data, "do_favor", {
        module: "music.favorSystemWrite.FavorSystem",
        method: "do_favor",
        param: { reqtype: add ? 1 : 2, fav_type: 1, vec_id: ["93654004"] }
    });
}

async function runOrdinary(data, task) {
    if (Number(task.Type) === 600) return { waiting: true, chained: [] };
    if (/午睡晚睡/.test(task.Name || "")) {
        const response = await appPost(data, "DoSleep", { module: "music.actCenter.CoinsActiveSvr", method: "DoSleep", param: { type: 2 } });
        const result = response.req_0 && response.req_0.data;
        if (!result || result.RetCode !== 0) throw new Error("睡觉打卡未完成");
        return { waiting: true, chained: [] };
    }
    let cleanup = null;
    if (Number(task.Type) === 8) cleanup = await prepareFavoriteSong(data);
    if (Number(task.Type) === 9) {
        await favoritePlaylist(data, true);
        cleanup = () => favoritePlaylist(data, false);
    }
    if (Number(task.Type) === 13) {
        await followSinger(data, true);
        cleanup = () => followSinger(data, false);
    }
    if (Number(task.Type) === 36) {
        await favoriteAudiobook(data, true);
        cleanup = () => favoriteAudiobook(data, false);
    }
    try {
        const amount = [1, 5, 32].includes(Number(task.Type)) ? Math.max(1, Number(task.TargetNum || 1) - Number(task.Progress || 0)) : 1;
        const result = await reportTask(data, task, null, amount);
        return { result: result.result, chained: result.chained };
    } finally {
        if (cleanup) {
            try { await cleanup(); } catch (e) { console.log("[QQMusic] 临时收藏清理失败"); }
        }
    }
}

async function completeAllTasks(data) {
    if (data.ad_retry_version !== "native-headers-v2") {
        data.ad_attempted = {};
        data.ad_retry_version = "native-headers-v2";
    }
    const queue = await queryTasks(data);
    const stats = { reports: 0, awards: 0, videos: 0, coins: 0, failed: [], waiting: 0, skipped: 0 };
    const queued = {};
    for (const task of queue) queued[task._actID + ":" + task.ID] = true;
    let steps = 0;
    for (let index = 0; index < queue.length && steps < 5000; index++) {
        const task = queue[index];
        if (!task || taskDone(task)) continue;
        if (excludedTask(task)) {
            stats.skipped++;
            continue;
        }
        if (Number(task.State) === 2) {
            try {
                const awarded = await awardTask(data, task);
                stats.awards++;
                stats.coins += Number(awarded.result.awardValue || 0);
                for (const next of awarded.chained) {
                    next._actID = task._actID;
                    const key = next._actID + ":" + next.ID;
                    if (!queued[key]) { queued[key] = true; queue.push(next); }
                }
            } catch (e) {
                stats.failed.push((task.Name || task.ID) + " 领奖失败");
            }
            steps++;
            continue;
        }
        const config = adConfig(task);
        if (Number(task.Type) === 600 && !config) {
            stats.waiting++;
            continue;
        }
        const attemptKey = new Date().toDateString() + ":" + task._actID + ":" + task.ID;
        data.attempted = data.attempted || {};
        data.ad_attempted = data.ad_attempted || {};
        if (!config && data.attempted[attemptKey]) continue;
        if (config && Date.now() - Number(data.ad_attempted[attemptKey] || 0) < 30 * 60000) continue;
        const before = [task.State, task.Progress, task.TaskFinishTime].join(":");
        try {
            const outcome = config ? await runVideo(data, task) : await runOrdinary(data, task);
            if (outcome.waiting) {
                stats.waiting++;
                if (!config && Number(task.Type) !== 600) data.attempted[attemptKey] = true;
                continue;
            }
            stats.reports++;
            delete data.ad_attempted[attemptKey];
            if (config) stats.videos++;
            stats.coins += Number(outcome.result && outcome.result.awardValue || 0);
            for (const next of outcome.chained || []) {
                next._actID = task._actID;
                const key = next._actID + ":" + next.ID;
                if (!queued[key]) { queued[key] = true; queue.push(next); }
            }
            const after = [task.State, task.Progress, task.TaskFinishTime].join(":");
            if (before === after && !(outcome.result && outcome.result.bAwardPrize)) {
                stats.failed.push((task.Name || task.ID) + " 进度未变化");
                if (!config) data.attempted[attemptKey] = true;
            }
        } catch (e) {
            stats.failed.push((task.Name || task.ID) + "：" + errText(e));
            qlog("失败", (task.Name || task.ID) + "：" + errText(e));
            if (!config) data.attempted[attemptKey] = true;
            else data.ad_attempted[attemptKey] = Date.now();
        }
        steps++;
    }
    if (steps >= 5000) stats.failed.push("达到单次执行保护上限，请再运行一次");
    return stats;
}

async function claimVideos(data) {
    const queue = read(QV, []);
    if (!queue.length) return "视频：暂无待处理回调";
    const remaining = [];
    let claimed = 0;
    let completed = 0;
    let failed = 0;
    const expireBefore = Date.now() - 7 * 86400000;
    for (const item of queue) {
        if (!item.captured_at || item.captured_at < expireBefore) continue;
        try {
            const response = await appPost(data, "TaskActDataReport", {
                module: item.module,
                method: item.method,
                param: item.param
            });
            const req = response.req_0;
            const result = req && req.data;
            if (response.code === 0 && req && req.code === 0 && result && result.retCode === 0) {
                completed++;
                if (result.bAwardPrize) claimed += Number(result.awardValue || 0);
            } else {
                failed++;
                remaining.push(item);
            }
        } catch (e) {
            failed++;
            remaining.push(item);
        }
    }
    write(QV, remaining.slice(-30));
    return "视频：处理 " + completed + " 条" + (claimed ? "，补领 " + claimed + " 金币" : "，原奖励已入账") + (failed ? "，保留 " + failed + " 条待重试" : "");
}

async function runLottery(data) {
    const play = { Param: 1, Playid: "PR-Lottery-20240408-33489273491" };
    const signText = await dailySign(data, "Z156KEu");
    let draws = 0, coins = 0;
    const prizes = [];
    for (let i = 0; i < 100; i++) {
        const info = await appPost(data, "GetCoinUserInfo", {
            module: "music.actCenter.CoinLotterySvr",
            method: "GetCoinUserInfo",
            param: play
        }, { mesh: "DevopsLiaoyu" });
        const remain = Number(info.req_0 && info.req_0.data && info.req_0.data.lotteryRemain || 0);
        qlog("抽奖", "剩余次数 " + remain);
        if (!remain) break;
        const response = await appPost(data, "UserCoinLottery", {
            module: "music.actCenter.CoinLotterySvr",
            method: "UserCoinLottery",
            param: play
        }, { mesh: "DevopsLiaoyu" });
        const result = response.req_0 && response.req_0.data;
        if (!result || result.ret !== 0) throw new Error("抽奖接口未确认成功");
        draws++;
        try {
            const gift = JSON.parse(result.lotteryGift || "{}");
            for (const item of gift.results || []) {
                const name = item.info && item.info.prizeName || "未知奖励";
                const num = Number(item.num || 1);
                prizes.push(name + "×" + num);
                qlog("抽奖", "获得 " + name + "×" + num);
                if (/金币/.test(name)) {
                    const value = Number((name.match(/\d+/) || [])[0] || item.info && item.info.prizeNum || 0);
                    coins += value * num;
                }
            }
        } catch (e) {
            qlog("抽奖", "奖品解析失败，但服务端已接受本次抽取");
        }
    }
    return { draws, coins, text: "抽奖：" + signText + "，抽取 " + draws + " 次" + (prizes.length ? "，" + prizes.slice(0, 5).join("、") : "") };
}

async function coinBalance(data) {
    try {
        const response = await appPost(data, "QueryWithdrawTierInfo", {
            module: "music.adsEarning.PointWithdrawSvr",
            method: "QueryWithdrawTierInfo",
            param: { placeholder: "" }
        });
        const balance = response.req_0 && response.req_0.data && response.req_0.data.pointBalance;
        if (typeof balance === "number") return balance;
    } catch (e) {
        qlog("余额", "查询失败：" + errText(e));
    }
    return null;
}

async function run() {
    const data = read(QK, null);
    if (!data || !data.uin || !data.authst) {
        $notify("QQ音乐", "尚未获取凭证", "重新加载重写后，打开一次金币签到页");
        return;
    }
    const lock = Number($prefs.valueForKey("qqmusic_qx_lock") || 0);
    if (Date.now() - lock < 25 * 60000) return;
    $prefs.setValueForKey(String(Date.now()), "qqmusic_qx_lock");
    qlog("运行", "任务启动");
    const messages = [];
    const today = new Date().toDateString();
    const first = data.last_daily !== today;
    let lottery = null;
    try {
        if (first) {
            const renewal = await refreshKey(data);
            messages.push(renewal.ok ? "续期成功" + (renewal.days ? "，约 " + renewal.days + " 天有效" : "") : "续期未完成：" + renewal.message);
            if (!renewal.ok && /1000|1044/.test(renewal.message)) throw new Error("续期材料已失效，请重开签到页");
            messages.push(await dailySign(data));
            data.last_daily = today;
            data.attempted = {};
        }
        if (first || data.lottery_daily !== today) {
            lottery = await runLottery(data);
            messages.push(lottery.text);
            data.lottery_daily = today;
        }
        const stats = await completeAllTasks(data);
        if (lottery) stats.coins += lottery.coins;
        const balance = await coinBalance(data);
        write(QK, data);
        messages.push("任务：视频 " + stats.videos + " 条，领奖 " + stats.awards + " 次，+" + stats.coins + " 金币");
        if (stats.waiting) messages.push("定时等待 " + stats.waiting + " 项");
        if (stats.failed.length) messages.push("未完成：" + stats.failed.slice(0, 8).join("；") + (stats.failed.length > 8 ? "；另 " + (stats.failed.length - 8) + " 项" : ""));
        if (!stats.failed.length) messages.push("本轮任务已处理");
        qlog("汇总", "视频 " + stats.videos + " 条，领奖 " + stats.awards + " 次，金币 +" + stats.coins + "，余额 " + (balance === null ? "未知" : balance) + "，失败 " + stats.failed.length + " 项");
        if (first || lottery || stats.reports || stats.awards || stats.failed.length) $notify("QQ音乐", "本轮 +" + stats.coins + " 金币｜视频 " + stats.videos + " 条", "当前余额：" + (balance === null ? "查询失败" : balance + " 金币") + "\n" + messages.join("\n"));
    } catch (e) {
        qlog("失败", errText(e));
        throw new Error(messages.join("；") + "；" + errText(e));
    } finally {
        qlog("运行", "任务结束");
        $prefs.removeValueForKey("qqmusic_qx_lock");
    }
}

function hash33(text) {
    let hash = 5381;
    for (let i = 0; i < text.length; i++) hash = (hash + (hash << 5) + text.charCodeAt(i)) & 0x7fffffff;
    return hash;
}

function rotateLeft(value, bits) {
    return value << bits | value >>> (32 - bits);
}

function sha1Hex(text) {
    const input = unescape(encodeURIComponent(text));
    const words = [];
    for (let i = 0; i < input.length; i++) words[i >> 2] = (words[i >> 2] || 0) | input.charCodeAt(i) << (24 - i % 4 * 8);
    words[input.length >> 2] = (words[input.length >> 2] || 0) | 0x80 << (24 - input.length % 4 * 8);
    words[((input.length + 8 >> 6) + 1) * 16 - 1] = input.length * 8;
    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    let h4 = 0xc3d2e1f0;
    const w = new Array(80);
    for (let offset = 0; offset < words.length; offset += 16) {
        for (let i = 0; i < 80; i++) w[i] = i < 16 ? words[offset + i] || 0 : rotateLeft(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        let a = h0, b = h1, c = h2, d = h3, e = h4;
        for (let i = 0; i < 80; i++) {
            let f, k;
            if (i < 20) {
                f = b & c | ~b & d;
                k = 0x5a827999;
            } else if (i < 40) {
                f = b ^ c ^ d;
                k = 0x6ed9eba1;
            } else if (i < 60) {
                f = b & c | b & d | c & d;
                k = 0x8f1bbcdc;
            } else {
                f = b ^ c ^ d;
                k = 0xca62c1d6;
            }
            const temp = (rotateLeft(a, 5) + f + e + k + w[i]) | 0;
            e = d;
            d = c;
            c = rotateLeft(b, 30);
            b = a;
            a = temp;
        }
        h0 = h0 + a | 0;
        h1 = h1 + b | 0;
        h2 = h2 + c | 0;
        h3 = h3 + d | 0;
        h4 = h4 + e | 0;
    }
    return [h0, h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

function bytesToBase64(bytes) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let output = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const value = a << 16 | b << 8 | c;
        output += chars[value >>> 18 & 63] + chars[value >>> 12 & 63];
        output += i + 1 < bytes.length ? chars[value >>> 6 & 63] : "=";
        output += i + 2 < bytes.length ? chars[value & 63] : "=";
    }
    return output;
}

function zzcSign(payload) {
    const hash = sha1Hex(payload).toUpperCase();
    const one = [23, 14, 6, 36, 16, 7, 19].map(i => hash[i]).join("");
    const two = [16, 1, 32, 12, 19, 27, 8, 5].map(i => hash[i]).join("");
    const scramble = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179];
    const bytes = scramble.map((value, i) => value ^ parseInt(hash.slice(i * 2, i * 2 + 2), 16));
    return ("zzc" + one + bytesToBase64(bytes).replace(/[\\/+=]/g, "") + two).toLowerCase();
}

if (typeof $request !== "undefined") {
    capture().catch(e => console.log("[QQMusic] capture error: " + e)).finally(() => $done({}));
} else {
    run().catch(e => {
        console.log("[QQMusic] task error: " + e);
        qlog("失败", errText(e));
        $notify("QQ音乐", "任务未完成", errText(e));
    }).finally(() => $done());
}
