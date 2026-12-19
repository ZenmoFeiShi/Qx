//2026/12/19
/*
@Name：QQ音乐 签到与金币领奖
@Author：TG@ZenMoFiShi
@Version：2.0.1
@使用：进入 QQ 音乐金币签到页更新本机登录状态。任务需在客户端完成，只领取已可领的奖励。每轮启动和每次签到、领奖、抽奖前等待 2 秒。
[rewrite_local]
^https:\/\/u6\.y\.qq\.com\/cgi-bin\/musics\.fcg\?(?:[^&]*&)*_webcgikey=GetSignInSummary(?:_[A-Za-z0-9_]+)?(?:&|$) url script-request-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/qqmusic.js?v=2.0.1

[task_local]
0,5,10,15,20,25,30,35,40,45,50,55 * * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/qqmusic.js?v=2.0.1, tag=QQ音乐全部任务, enabled=true

[mitm]
hostname = u6.y.qq.com
*/
const VERSION = '2.0.1';
const INTERVAL = 2000;
const WINDOW_MS = 50000;
const LOCK = 'qqmusic_qx_lock';
const QK = 'qqmusic_qx_data';
const QLOG = 'qqmusic_qx_logs';
let started = 0, lease = '', day = '';
const MINI = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const APP = 'https://u6.y.qq.com/cgi-bin/musics.fcg';

function businessDay() {
    return new Date(Date.now() + 28800000).toISOString().slice(0, 10);
}

function text(value) {
    return String(value || '').replace(/https?:\/\/[^\s]+/gi, '[链接]').replace(/(?:cookie|authst|authorization|token|musickey|qm_keyst|refresh_key|uin|openid|sign=|bearer)[\s\S]*/gi, '[已隐藏]').replace(/[a-zA-Z0-9_=-]{19,}|\d{7,}/g, '…').replace(/[\r\n\t]+/g, ' ').slice(0, 96);
}

function qlog(stage, msg) {
    const line = new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ') + ' [' + stage + '] ' + msg;
    console.log('[QQMusic] ' + line);
    try {
        const old = read(QLOG, []);
        write(QLOG, (Array.isArray(old) ? old.slice(-199) : []).concat(line));
    } catch (_) {}
}

function number(x) {
    if (typeof x === 'number' && Number.isFinite(x)) return x;
    return typeof x === 'string' && /^-?\d+$/.test(x) && Number.isFinite(Number(x)) ? Number(x) : null;
}

function problem(message, kind) {
    const e = new Error(message);
    e.qq = true;
    e.kind = kind || 'failed';
    return e;
}

function errText(e) {
    return e && e.qq ? e.message : '运行异常，未确认结果';
}

function decode(response, business) {
    const req = response && response.req_0;
    const value = req && req.data;
    const top = number(response && response.code), code = number(req && req.code);
    const ret = number(value && (value.retCode !== undefined ? value.retCode : value.RetCode !== undefined ? value.RetCode : value.ret));
    if (top !== 0 || code !== 0 || !value || typeof value !== 'object' || (ret !== null && ret !== 0) || (business && ret !== 0)) {
        const msg = text(value && (value.retMsg || value.RetMsg) || req && req.msg);
        const detail = [top,code,ret].map(n => n === null ? '缺失' : n).join('/');
        throw problem('接口返回 ' + detail + (msg ? ' ' + msg : ''));
    }
    return value;
}

function remaining() { return WINDOW_MS - (Date.now() - started); }

function guard(data) {
    if (String($prefs.valueForKey(LOCK)) !== lease || businessDay() !== day) throw problem('运行锁变化或已跨日，留到下轮', 'stop');
    const current = read(QK, null);
    if (!current || String(current.uin) !== String(data.uin) || current.authst !== data.authst) throw problem('登录状态发生变化，请重新运行', 'stop');
}

async function pause(label) {
    if (typeof setTimeout !== 'function') throw problem('运行环境不支持定时器，已停止', 'stop');
    if (remaining() < INTERVAL + 2500) throw problem('本轮时间预算已用完，未处理项下轮重新查询', 'later');
    qlog('等待', label + ' · 2 秒');
    await new Promise(resolve => setTimeout(resolve, INTERVAL));
}

function fetchJSON(url, body, cookie) {
    if (remaining() < 1000) throw problem('未请求，时间不足，留到下轮', 'later');
    const headers = { 'Content-Type':'application/x-www-form-urlencoded', 'User-Agent':UA, 'Accept':'application/json' };
    if (cookie) headers.Cookie = cookie;
    return new Promise((resolve,reject) => {
        let settled = false;
        const timer = setTimeout(() => finish(problem('请求超时，结果待核对', 'network')), Math.min(9000, remaining()));
        function finish(error, result) {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === 'function') clearTimeout(timer);
            if (error) reject(error); else resolve(result);
        }
        $task.fetch({url,method:'POST',headers,body:typeof body === 'string' ? body : JSON.stringify(body),opts:{hints:false,redirection:false}}).then(r => {
            const code = number(r && r.statusCode);
            if (!code || code < 200 || code >= 300) {
                const halt = [401,403,429].includes(code);
                finish(problem('HTTP ' + (code || '未知'), halt ? 'stop' : 'network'));
                return;
            }
            try { finish(null,JSON.parse(r.body)); } catch (_) { finish(problem('响应不是有效 JSON', 'network')); }
        }, () => finish(problem('网络异常，结果待核对', 'network')));
    });
}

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
    const url = String($request.url || '');
    if (!url.startsWith(APP + '?') || !/[?&]_webcgikey=GetSignInSummary(?:_[A-Za-z0-9_]+)?(?:&|$)/.test(url)) return;
    const cookie = cookieMap($request.headers);
    const parts = requestParts($request.body);
    const authst = cookie.qm_keyst || cookie.qqmusic_key || "";
    const uin = String(cookie.uin || cookie.wxuin || "").replace(/^o/, "");
    if (!parts.some(x => x.method === 'GetSignInSummary')) return;
    const state = read(QK, {}) || {};
    const old = String(state.uin || '') === uin ? state : {};
    if (authst && /^\d+$/.test(uin)) {
        const summary = parts.find(x => x.method === "GetSignInSummary");
        const taskList = parts.find(x => x.method === "GetSignInTaskList");
        const data = {
            uin,
            authst,
            refresh_key: cookie.refresh_key || old.refresh_key || "",
            login_type: cookie.tmeLoginType || old.login_type || "1",
            act_id: summary && summary.param && summary.param.ActID || old.act_id || "Z25hHGi",
            scene_id: taskList && taskList.param && taskList.param.ScenesID || old.scene_id || "2",
            updated_at: Date.now()
        };
        for (const field of ['last_daily','last_refresh_day','lottery_daily','lottery_sign']) if (old[field]) data[field] = old[field];
        const changed = old.authst !== data.authst || old.refresh_key !== data.refresh_key;
        if (write(QK, data) === false) throw problem('登录状态保存失败');
        qlog("凭证", changed ? "登录材料已更新" : "登录材料已校验");
        qlog("凭证", data.refresh_key ? "自动续期材料完整" : "缺少 refresh_key");
    }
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

async function appPost(data, method, requests, options) {
    if (MUTATIONS[method]) await pause(MUTATIONS[method]);
    guard(data);
    const list = Array.isArray(requests) ? requests : [requests];
    const opts = options || {};
    const payload = { comm: appComm(data, opts.ct, opts.cv, opts.mesh) };
    list.forEach((req, index) => payload["req_" + index] = req);
    const body = JSON.stringify(payload);
    const url = APP + "?_webcgikey=" + encodeURIComponent(method) + "&_=" + Date.now() + "&sign=" + zzcSign(body);
    return fetchJSON(url, body, "uin=o" + data.uin + "; qm_keyst=" + data.authst);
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
        guard(data);
        data.authst = result.musickey;
        if (result.refresh_key) data.refresh_key = result.refresh_key;
        data.updated_at = Date.now();
        const state = {};
        for (const key of ['uin','authst','refresh_key','login_type','act_id','scene_id','updated_at','last_daily','lottery_daily','lottery_sign','last_refresh_day']) {
            if (data[key] !== undefined) state[key] = data[key];
        }
        if (write(QK, state) === false) throw problem('续期成功但本机未保存','stop');
        const days = Math.round(Number(result.keyExpiresIn || 0) / 86400);
        qlog("续期", "成功，约 " + days + " 天有效");
        return { ok: true, days };
    }
    const message = '续期被拒绝 code=' + number(req && req.code !== undefined ? req.code : response.code);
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
    if (response.code !== 0 || !summary || summary.code !== 0 || !tasks || tasks.code !== 0) throw problem('签到查询失败：' + [number(response.code),number(summary && summary.code),number(tasks && tasks.code)].join('/'));
    const summaryData = summary.data || {};
    const taskData = tasks.data || {};
    if (summaryData.retCode !== 0 || taskData.retCode !== 0) throw problem('签到状态异常：' + number(summaryData.retCode || taskData.retCode));
    const list = (taskData.TaskListInfo || {}).TaskList || {};
    return {
        info: taskData.Info || summaryData.Info || {},
        tasks: Object.assign({}, list.ContinueTaskList || {}, list.MonthTaskList || {}, list.WeekTaskList || {}, list.YearTaskList || {}, list.AccTaskList || {}, list.ByDayTaskList || {})
    };
}

const MUTATIONS = {SignIn:'签到', AwardPrize:'领取签到奖励', UserCoinLottery:'抽奖'};

function storeDay(data, field) {
    guard(data);
    const state = read(QK, {});
    data[field] = state[field] = day;
    if (write(QK, state) === false) throw problem('签到记录保存失败，请检查本机存储', 'stop');
}

async function dailySign(data, actID) {
    const activity = actID || data.act_id || 'Z25hHGi';
    let state = await signState(data, activity), signed = false, count = 0;
    const signedFlag = state.info.IsSignIn;
    if (![true,false,0,1,'0','1'].includes(signedFlag)) throw problem('签到状态不明，未提交');
    if (!Number(signedFlag)) {
        const response = await appPost(data, 'SignIn', {
            module:'music.actCenter.ActCenterSignNewSvr', method:'SignIn',
            param:{ActID:activity, ScenesID:data.scene_id || '2'}
        });
        const result = decode(response, true);
        if (!result.Info || Number(result.Info.IsSignIn) !== 1) throw problem('签到回执未确认');
        signed = true;
        state = await signState(data, activity);
    }
    const seen = new Set();
    for (const task of Object.values(state.tasks)) {
        if (!task || number(task.State) !== 2 || !task.ID || seen.has(String(task.ID))) continue;
        seen.add(String(task.ID));
        const response = await appPost(data, 'AwardPrize', {
            module:'music.actCenter.ActCenterSignNewSvr', method:'AwardPrize',
            param:{ActID:activity,TaskID:task.ID}
        });
        const item = response && response.req_0;
        if (item && item.data && number(item.data.retCode) === 100004) {
            const fresh = await signState(data,activity);
            const same = Object.values(fresh.tasks).find(x => x && String(x.ID) === String(task.ID));
            if (!same || number(same.State) !== 1) throw problem('签到奖励状态待核对（100004）');
            continue;
        }
        decode(response, true);
        count++;
        qlog('签到', '奖励已领取：' + (text(task.Name) || '签到奖励'));
    }
    return (signed ? '签到成功' : '今日已签到') + (count ? '，领取签到奖励 ' + count + ' 次' : '');
}

async function lottery(data, stats) {
    const play = { Param:1, Playid:'PR-Lottery-20240408-33489273491' };
    if (data.act_id !== 'Z156KEu' && !today(data.lottery_sign)) {
        stats.daily.push('抽奖活动：' + await dailySign(data, 'Z156KEu'));
        storeDay(data, 'lottery_sign');
    }
    let prior = Infinity;
    while (true) {
        const response = await appPost(data, 'GetCoinUserInfo', {
            module:'music.actCenter.CoinLotterySvr',method:'GetCoinUserInfo',param:play
        }, {mesh:'DevopsLiaoyu'});
        const result = decode(response, false);
        const left = number(result.lotteryRemain);
        if (left === null || left < 0 || !Number.isInteger(left)) throw problem('抽奖剩余次数未知');
        if (!left) break;
        if (left >= prior) throw problem('抽奖剩余次数未减少，暂停处理');
        prior = left;
        const raw = await appPost(data,'UserCoinLottery',{
            module:'music.actCenter.CoinLotterySvr',method:'UserCoinLottery',param:play
        },{mesh:'DevopsLiaoyu'});
        const gift = decode(raw,false);
        if (number(gift.ret) !== 0) throw problem('抽奖结果未确认');
        stats.draws++;
        try {
            const g = typeof gift.lotteryGift === 'string' ? JSON.parse(gift.lotteryGift) : gift.lotteryGift;
            for (const row of g && Array.isArray(g.results) ? g.results : []) {
                const name = text(row && row.info && row.info.prizeName);
                if (name) stats.gifts.push(name + '×' + (number(row.num) || 1));
            }
        } catch (_) { qlog('抽奖','回执成功，奖品详情不可读'); }
    }
    storeDay(data, 'lottery_daily');
    qlog('抽奖', '剩余 0 次，本轮抽取 ' + stats.draws + ' 次');
}

function excludedTask(task) {
    const text = (task.Name || "") + " " + (task.TaskActTypID || "");
    return /红包雨|集卡|RedPacket/i.test(text);
}

function sources() {
    const list = [];
    function add(label, act, module, method, param, options) {
        list.push({label,act,request:{module,method,param},options});
    }
    const floorIds = [193,71,161,123,144,104,347,77];
    for (const id of floorIds) {
        add(id === 193 ? '日常任务' : id === 71 ? '视频进度' : '任务列表' + id, 'Z1NRf2o', 'music.activeCenter.FloorManagerSvr', 'GetFloors', {
            Release:1, PageID:'18NtBy', PersonalityMode:1, FloorIDs:[id]
        },{ct:1,cv:200305,mesh:'DevopsCoinCenter3'});
    }
    const modules = [['定时宝箱','Z1NRf2o','ZGp4ja'],['音响力','1nsAQf','Z1jtHy7']];
    modules.forEach(([label,act,id]) => add(label, act, 'music.activeCenter.ActTaskNewSvr', 'GetTaskModules', {actID:act,taskModuleIDs:[id]}));
    for (const method of ['EatMainPage','SleepMainPage']) add(method === 'EatMainPage' ? '吃饭页' : '睡觉页','GHs5y','music.actCenter.CoinsActiveSvr',method,{PageID:''});
    return list;
}

function taskKey(t) { return String(t._actID) + ':' + String(t.ID); }
function taskTitle(t) { return text(t.Name) || '未命名任务'; }
function video(t) {
    if ([1003,1004].includes(number(t.Type)) || /视频|看广告|翻倍广告/.test(t.Name || '')) return true;
    try {
        let ext = t.Ext && t.Ext.ActExt;
        if (typeof ext === 'string') ext = JSON.parse(ext);
        return !!(ext && ext.adPos && ext.adPos.ios);
    } catch (_) { return false; }
}
function tier(t) { return /^积分中心看视频广告得金币任务/.test(t.Name || ''); }
function classify(t) {
    if (excludedTask(t)) return 'excluded';
    const s = number(t.State);
    if (s === 2) return 'ready';
    if (s === 3 || (number(t.TaskMaxTimes) > 0 && number(t.TaskFinishTime) >= number(t.TaskMaxTimes))) return 'done';
    if (s !== 1) return 'inactive';
    if (tier(t)) return 'tier';
    if (video(t)) return 'video';
    if (number(t.Type) === 600) return 'timer';
    return 'pending';
}

function collect(root,source) {
    const map = new Map();
    let nodes = 0;
    function visit(v,act,depth) {
        if (depth > 30 || ++nodes > 80000) throw problem('任务数据过大，已跳过该组');
        if (typeof v === 'string') {
            if (!/^\s*[\[{]/.test(v)) return;
            try { v = JSON.parse(v); } catch (_) { return; }
        }
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v)) { for (const x of v) visit(x,act,depth+1); return; }
        const current = v.ActID || v.actID || act;
        if (v.ID && current && v.Type !== undefined && v.State !== undefined && Array.isArray(v.PrizeList)) {
            const task = Object.assign({}, v, {_actID:current,_src:source});
            const k = taskKey(task);
            if (!map.has(k) || number(task.State) === 3 || (number(task.State) === 2 && number(map.get(k).State) !== 3)) map.set(k,task);
        }
        for (const k of Object.keys(v)) if (typeof v[k] === 'object' || typeof v[k] === 'string') visit(v[k], current, depth+1);
    }
    visit(root,source.act,0);
    return map;
}

function problemAt(stats,stage,e) {
    if (e && (e.kind === 'stop' || e.kind === 'later')) throw e;
    const msg = stage + '：' + errText(e);
    stats.issues.push(msg);
    qlog('异常',msg);
}

async function scan(data,src,stats) {
    const r = await appPost(data,src.request.method,src.request,src.options);
    const value = decode(r,false);
    const group = collect(value,src);
    for (const [key,t] of stats.tasks) if (t._src === src && !group.has(key)) stats.tasks.delete(key);
    for (const [key,t] of group) stats.tasks.set(key,t);
    return group;
}

async function queryTasks(data,stats) {
    const list = sources();
    let failures = 0;
    for (const src of list) {
        try { await scan(data,src,stats); failures = 0; }
        catch (e) {
            problemAt(stats,src.label,e);
            if (e.kind === 'network' && ++failures >= 2) throw problem('网络连续异常，本轮停止','stop');
        }
    }
    if (!stats.tasks.size) throw problem('本轮未取得有效任务列表');
    const ordinary = list[0];
    const pending = Array.from(stats.tasks.values()).some(t => t._src === ordinary && classify(t) === 'pending');
    if (pending && remaining() > 12000) {
        qlog('复查','重新核对普通任务进度');
        try { await scan(data,ordinary,stats); } catch (e) { problemAt(stats,'复查日常进度',e); }
    }
}

async function completeAllTasks(data,stats) {
    await queryTasks(data,stats);
    const priority = t => video(t) ? 2 : number(t.Type) === 600 ? 1 : 0;
    const queue = Array.from(stats.tasks.values()).filter(t => classify(t) === 'ready').sort((a,b) => priority(a)-priority(b));
    qlog('任务', '去重后 ' + stats.tasks.size + ' 项，可领取 ' + queue.length + ' 项');
    const touched = new Set(), unavailable = new Set();
    for (const initial of queue) {
        const key = taskKey(initial);
        const task = stats.tasks.get(key);
        if (!task || classify(task) !== 'ready' || stats.tried.has(key) || unavailable.has(task._src)) continue;
        const label = taskTitle(task);
        await pause('领奖：' + label);
        let latest;
        try { latest = (await scan(data,task._src,stats)).get(key); }
        catch (e) {
            unavailable.add(task._src);
            problemAt(stats,'领奖前复查 ' + task._src.label,e);
            continue;
        }
        if (!latest || classify(latest) !== 'ready') {
            qlog('跳过',label + '：当前已非可领状态');
            continue;
        }
        if (remaining() < 3200) throw problem('时间不足，剩余可领项下轮继续','later');
        stats.tried.add(key);
        touched.add(latest._src);
        let reply;
        try {
            reply = await appPost(data,'AwardTaskPrize',{
                module:'music.activeCenter.ActTaskNewSvr',method:'AwardTaskPrize',
                param:{actID:latest._actID,TaskID:latest.ID}
            });
        } catch (e) {
            if (e.kind === 'stop' || e.kind === 'later') throw e;
            stats.unknown.add(key);
            qlog('待核实', label + '：' + errText(e) + '，本轮不重试');
            continue;
        }
        let result;
        try { result = decode(reply,true); }
        catch (e) { problemAt(stats,'领奖 ' + label,e); continue; }
        const status = result.taskStatusInfo || {};
        const amount = number(result.awardValue);
        const advanced = number(status.State) === 3 || (number(status.TaskFinishTime) !== null && number(latest.TaskFinishTime) !== null && number(status.TaskFinishTime) > number(latest.TaskFinishTime));
        if (!(amount > 0 || result.bAwardPrize === true || advanced)) {
            stats.unknown.add(key);
            qlog('待核实',label + '：回执未确认发奖，本轮不重试');
            continue;
        }
        stats.paid.add(key);
        if (amount > 0) stats.coins += amount;
        if (amount === null) stats.noAmount++;
        Object.assign(latest,status);
        qlog('领奖',label + (amount > 0 ? '：回执 +' + amount + ' 金币' : '：已确认领取，未计金币'));
    }
    for (const src of touched) {
        if (remaining() < 4500) break;
        try {
            const group = await scan(data,src,stats);
            for (const [k,t] of group) {
                if (stats.unknown.has(k) && classify(t) === 'done') {
                    stats.unknown.delete(k); stats.reconciled++;
                    qlog('核对',taskTitle(t) + '：已是完成状态，无金额回执，不计入本轮金币');
                }
            }
        } catch (e) { problemAt(stats,'领奖后复查 ' + src.label,e); }
    }
}

async function coinBalance(data) {
    const result = decode(await appPost(data,'QueryWithdrawTierInfo',{
        module:'music.adsEarning.PointWithdrawSvr',method:'QueryWithdrawTierInfo',param:{placeholder:''}
    }), false);
    const balance = number(result.pointBalance);
    if (balance === null || balance < 0) throw problem('余额字段缺失');
    return balance;
}

function summarize(stats) {
    const counts = {ready:0,pending:0,inactive:0,done:0,video:0,timer:0,excluded:0,tier:0};
    const tiers = new Map();
    for (const [k,t] of stats.tasks) {
        const kind = stats.paid.has(k) ? 'done' : classify(t);
        if (tier(t)) {
            const group = tiers.get(t._actID) || {progress:null,total:null};
            const progress = number(t.Progress), target = number(t.TargetNum);
            if (Number.isSafeInteger(progress) && progress >= 0 && (group.progress === null || progress > group.progress)) group.progress = progress;
            if (Number.isSafeInteger(target) && target > 0 && (group.total === null || target > group.total)) group.total = target;
            tiers.set(t._actID,group);
            if (kind !== 'ready') continue;
        }
        if (kind === 'ready' && stats.tried.has(k)) continue;
        counts[kind]++;
    }
    const parts = ['任务领奖 ' + stats.paid.size + ' 次，回执 +' + stats.coins + ' 金币'];
    if (stats.noAmount) parts.push('其中 ' + stats.noAmount + ' 次未提供金额');
    if (stats.balance !== null) parts.push('余额 ' + stats.balance);
    if (stats.tasks.size) {
        parts.push('待完成 ' + counts.pending + ' · 待计时 ' + counts.timer + ' · 其他视频 ' + counts.video);
        if (!tiers.size) parts.push('累计视频 进度未知');
        for (const g of tiers.values()) {
            if (g.progress === null) parts.push('累计视频 进度未知' + (g.total === null ? '' : '（共 ' + g.total + ' 档）'));
            else parts.push('累计视频 ' + g.progress + '/' + (g.total === null ? '未知' : g.total));
        }
        qlog('状态', '已完成/已领（不含累计视频）' + counts.done + ' · 未开放或状态未知 ' + counts.inactive + ' · 已排除 ' + counts.excluded);
    }
    if (counts.ready) parts.push('留待下轮复查 ' + counts.ready + ' 项');
    if (stats.reconciled) parts.push('另 ' + stats.reconciled + ' 项已完成，未计金额');
    if (stats.unknown.size) parts.push('发奖待核实 ' + stats.unknown.size + ' 项');
    if (stats.draws) parts.push('抽奖 ' + stats.draws + ' 次 ' + stats.gifts.slice(0,4).join('、'));
    parts.push(...stats.daily);
    if (stats.later) parts.push(stats.later);
    if (stats.issues.length) parts.push('异常 ' + stats.issues.length + ' 项：' + stats.issues.slice(0,3).join('；'));
    qlog('汇总',parts.join(' ｜ '));
    if (stats.first || stats.paid.size || stats.draws || stats.daily.length || stats.issues.length || stats.unknown.size || stats.reconciled || stats.later) {
        $notify('QQ音乐 · ' + VERSION, parts[0], parts.slice(1).join('\n'));
    }
}

function today(value) {
    if (value === day) return true;
    const now = new Date();
    return now.getTimezoneOffset() === -480 && value === now.toDateString();
}

async function run() {
    const data = read(QK, null);
    if (!data || !data.uin || !data.authst) {
        $notify('QQ音乐 · ' + VERSION,'没有本机登录状态','更新并开启 QQ 音乐重写，重开 App 进入金币签到页一次');
        return;
    }
    started = Date.now(); day = businessDay();
    const since = started - Number($prefs.valueForKey(LOCK) || 0);
    if (since >= 0 && since < 120000) { qlog('跳过','上一轮还在运行'); return; }
    lease = String(started);
    if ($prefs.setValueForKey(lease,LOCK) === false) throw problem('无法保存运行锁');
    const stats = {first:!today(data.last_daily),daily:[],tasks:new Map(),tried:new Set(),paid:new Set(),unknown:new Set(),coins:0,noAmount:0,draws:0,gifts:[],issues:[],reconciled:0,balance:null,later:''};
    try {
        qlog('运行','v' + VERSION + ' · 只领取可领任务 · 间隔 2 秒');
        await pause('本轮启动');
        guard(data);
        if (stats.first && !today(data.last_refresh_day)) {
            try {
                const renew = await refreshKey(data);
                if (!renew.ok) stats.daily.push('续期未完成，使用当前登录状态查询');
                else storeDay(data,'last_refresh_day');
            } catch (e) { problemAt(stats,'续期',e); }
        }
        if (stats.first) {
            try {
                stats.daily.push(await dailySign(data));
                storeDay(data,'last_daily');
            } catch (e) { problemAt(stats,'签到',e); }
        }
        try { await completeAllTasks(data,stats); }
        catch (e) { problemAt(stats,'任务列表',e); }
        if (!today(data.lottery_daily)) {
            try { await lottery(data,stats); }
            catch (e) { problemAt(stats,'抽奖',e); }
        }
        if (remaining() > 1800) {
            try { stats.balance = await coinBalance(data); }
            catch (e) { problemAt(stats,'余额',e); }
        }
    } catch (e) {
        if (e.kind === 'later') stats.later = errText(e);
        else { stats.issues.push(errText(e)); qlog('停止',errText(e)); }
    } finally {
        try { summarize(stats); qlog('运行','任务结束'); }
        finally { if (String($prefs.valueForKey(LOCK)) === lease) $prefs.removeValueForKey(LOCK); }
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

if (typeof $request !== 'undefined') {
    capture().catch(() => console.log('[QQMusic] 本机登录状态未更新')).finally(() => $done({}));
} else {
    run().catch(e => {
        qlog('异常',errText(e));
        $notify('QQ音乐 · ' + VERSION, '本轮中止', errText(e));
    }).finally(() => $done());
}
