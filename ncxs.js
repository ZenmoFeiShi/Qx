//2026/12/29
/*
@Name：奶茶先生
@Author：TG@ZenMoFiShi
@Version：1.0.1
@Desc：奶茶先生小程序每日自动签到，累计天数奖励随签到由服务端自动发放并核对下一档进度；通过 x-user 自动换取新 token 刷新短效 CK（约2小时有效 JWT 免 wx.login code 自动续期）；自动捕获登录凭证、自动恢复 cardId 与按月轮换的活动 ID（打开奶茶先生小程序一次即可获取或恢复登录态）
@Params：任务 URL 的 ?v=1.0.1 后可追加参数。示例：#force=1（每次运行都请求刷新，日常可不填）。
[rewrite_local]
^https?:\/\/(?:pos|rms)\.meituan\.com\/(?:api\/v1\/crm\/|api\/v1\/rmsmina\/|diancan\/api\/) url script-request-header https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/ncxs.js?v=1.0.1
^https?:\/\/pos\.meituan\.com\/api\/v1\/adapters\/crm\/member\/(?:login|register) url script-response-body https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/ncxs.js?v=1.0.1

[task_local]
35 7 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/ncxs.js?v=1.0.1, tag=奶茶先生, enabled=true

[MITM]
hostname = pos.meituan.com, rms.meituan.com
*/
var NCXS_PREF_KEY = "ncxs_qx_state_v1";
var NCXS_APP_ID = "wx824d634dc642de75";
var NCXS_TENANT_ID = "11750547";
var NCXS_ORG_ID = "2102753";
var NCXS_DEF_CAMPAIGN_ID = "1013425466";
var NCXS_BASE = "https://pos.meituan.com";
var NCXS_QS = "?yodaReady=wx&csecappid=wx824d634dc642de75&csecplatform=3&csecversionname=130.44.000&csecversion=1.4.0";
var NCXS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005131) NetType/WIFI Language/zh_CN";
var NCXS_REFERER = "https://servicewechat.com/" + NCXS_APP_ID + "/119/page-frame.html";
var NCXS_REFRESH_HDR_KEYS = ["app-id", "x-appid", "tenantid", "orgid", "poiid", "poitype", "businessline", "appcode", "user-agent", "referer"];
var NCXS_CTX_KEYS = ["app-id", "x-appid", "tenantid", "orgid", "poiid", "poitype", "businessline", "appcode", "cardid", "x-cardid", "x-openid", "x-unionid", "app-version", "versioncode", "app-platform", "app-type", "app-template", "app-container", "x-platform", "user-agent", "referer"];
var NCXS_IS_TASK = (typeof $request === "undefined") && (typeof $response === "undefined");
var NCXS_IS_RESP = (typeof $response !== "undefined");
var NCXS_FINISHED = false;

function ncxsLowerHeaders(obj) {
  var out = {}, k;
  if (!obj) return out;
  for (k in obj) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) out[String(k).toLowerCase()] = obj[k];
  }
  return out;
}

function ncxsDefHeaders() {
  return {
    "app-id": NCXS_APP_ID,
    "x-appid": NCXS_APP_ID,
    "tenantid": NCXS_TENANT_ID,
    "orgid": NCXS_ORG_ID,
    "poiid": "0",
    "poitype": "1",
    "businessline": "600",
    "appcode": "50",
    "app-version": "6.31.10",
    "versioncode": "6311000",
    "app-platform": "1",
    "app-type": "1",
    "app-template": "2",
    "app-container": "1",
    "x-platform": "71",
    "user-agent": NCXS_UA,
    "referer": NCXS_REFERER,
    "content-type": "application/json"
  };
}

function ncxsIsGoodVal(v) {
  return typeof v === "string" && v.length > 0 && v !== "undefined" && v !== "null" && v !== "null,null";
}

function ncxsB64Bytes(str) {
  var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var s = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  var out = [], i, c1, c2, c3, c4, L = s.length;
  for (i = 0; i < L; i += 4) {
    c1 = chars.indexOf(s.charAt(i));
    c2 = chars.indexOf(s.charAt(i + 1));
    c3 = chars.indexOf(s.charAt(i + 2));
    c4 = chars.indexOf(s.charAt(i + 3));
    if (c1 < 0 || c2 < 0) break;
    out.push(String.fromCharCode(((c1 << 2) | (c2 >> 4)) & 255));
    if (s.charAt(i + 2) !== "=" && c3 >= 0) {
      out.push(String.fromCharCode((((c2 & 15) << 4) | (c3 >> 2)) & 255));
      if (s.charAt(i + 3) !== "=" && c4 >= 0) {
        out.push(String.fromCharCode((((c3 & 3) << 6) | c4) & 255));
      }
    }
  }
  return out.join("");
}

function ncxsJwtRaw(token) {
  var s = String(token || "");
  var idx = s.indexOf(":");
  if (s.indexOf("UNI-TOKEN-") === 0 && idx > 0) s = s.slice(idx + 1);
  var parts = s.split(".");
  return parts.length >= 2 ? parts[1] : "";
}

function ncxsJwtPayload(token) {
  try {
    var seg = ncxsJwtRaw(token);
    if (!seg) return {};
    var jsonStr = ncxsB64Bytes(seg);
    try {
      return JSON.parse(decodeURIComponent(jsonStr.split("").map(function(ch) {
        var h = ch.charCodeAt(0).toString(16);
        return "%" + (h.length === 1 ? "0" + h : h);
      }).join(""))) || {};
    } catch (e2) {
      return JSON.parse(jsonStr) || {};
    }
  } catch (e) {
    return {};
  }
}

function ncxsNormalizeToken(raw, tenantid) {
  if (!ncxsIsGoodVal(raw)) return "";
  var s = raw.replace(/^\s+|\s+$/g, "");
  if (s.indexOf("UNI-TOKEN-") === 0) {
    var p = s.split(":");
    if (p.length < 2 || p[1].indexOf(".") < 0) return "";
    return s;
  }
  if (s.indexOf("eyJ") !== 0 || s.split(".").length < 3) return "";
  var tid = tenantid || NCXS_TENANT_ID;
  return "UNI-TOKEN-" + tid + ":" + s;
}

function ncxsReadState() {
  var st = { xuser: "", token: "", exp: 0, headers: {}, campaignId: NCXS_DEF_CAMPAIGN_ID, cardId: "", memberId: "" };
  try {
    var raw = $prefs.valueForKey(NCXS_PREF_KEY);
    if (raw) {
      var j = JSON.parse(raw);
      if (j && typeof j === "object") {
        for (var k in j) {
          if (Object.prototype.hasOwnProperty.call(j, k)) st[k] = j[k];
        }
      }
    }
  } catch (e) {}
  if (!st.headers || typeof st.headers !== "object") st.headers = {};
  return st;
}

function ncxsSaveState(st) {
  try {
    $prefs.setValueForKey(JSON.stringify(st), NCXS_PREF_KEY);
  } catch (e) {}
}

function ncxsMergeCtxHeaders(st, h) {
  var changed = false, i, k, v;
  for (i = 0; i < NCXS_CTX_KEYS.length; i++) {
    k = NCXS_CTX_KEYS[i];
    v = h[k];
    if (!ncxsIsGoodVal(v)) continue;
    if ((k === "cardid" || k === "x-cardid") && String(v) === "0") continue;
    if (st.headers[k] !== v) {
      st.headers[k] = v;
      changed = true;
    }
  }
  return changed;
}

function ncxsBuildBizHeaders(st, token) {
  var h = ncxsDefHeaders(), i, k, v;
  for (i = 0; i < NCXS_CTX_KEYS.length; i++) {
    k = NCXS_CTX_KEYS[i];
    v = st.headers && st.headers[k];
    if (ncxsIsGoodVal(v)) h[k] = v;
  }
  if (st.xuser) h["x-user"] = st.xuser;
  if (token) h["x-token"] = token;
  if (st.cardId && String(st.cardId) !== "0") {
    h["cardid"] = String(st.cardId);
    h["x-cardid"] = String(st.cardId);
  }
  h["content-type"] = "application/json";
  return h;
}

function ncxsBuildRefreshHeaders(st) {
  var d = ncxsDefHeaders(), h = { "content-type": "application/json" }, i, k;
  for (i = 0; i < NCXS_REFRESH_HDR_KEYS.length; i++) {
    k = NCXS_REFRESH_HDR_KEYS[i];
    if (st.headers && ncxsIsGoodVal(st.headers[k])) h[k] = st.headers[k];
    else if (ncxsIsGoodVal(d[k])) h[k] = d[k];
  }
  h["x-user"] = st.xuser;
  return h;
}

function ncxsPad2(n) {
  return n < 10 ? "0" + n : String(n);
}

function ncxsTodayStr() {
  var d = new Date();
  return d.getFullYear() + "-" + ncxsPad2(d.getMonth() + 1) + "-" + ncxsPad2(d.getDate());
}

function ncxsShortTitle(s) {
  var t = String(s || "").replace(/^\s+|\s+$/g, "").replace(/^【[^】]*】\s*/, "");
  return t || String(s || "");
}

function ncxsMsgOf(j, fallback) {
  if (j) {
    if (j.msg) return String(j.msg);
    if (j.message) return String(j.message);
    if (j.status && j.status.msg) return String(j.status.msg);
  }
  return String(fallback || "未知错误");
}

function ncxsFetchJson(method, url, headers, bodyObj, policy, timeoutMs) {
  return new Promise(function(resolve) {
    var settled = false;
    var timer = setTimeout(function() {
      if (settled) return;
      settled = true;
      resolve({ ok: false, networkError: true, msg: "请求超时" });
    }, timeoutMs || 20000);
    var opts = { hints: false };
    if (policy) opts.policy = policy;
    var req = { url: url, method: method, headers: headers, opts: opts };
    if (bodyObj !== null && bodyObj !== undefined) {
      req.body = JSON.stringify(bodyObj);
      if (!req.headers["content-type"]) req.headers["content-type"] = "application/json";
    }
    try {
      $task.fetch(req).then(function(resp) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        var body = resp && typeof resp.body === "string" ? resp.body : "";
        var j = null;
        try { j = JSON.parse(body); } catch (e) {}
        resolve({ ok: true, statusCode: resp ? resp.statusCode : 0, json: j, raw: body.slice(0, 200) });
      }, function(err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        var m = "网络请求异常";
        try {
          if (err) m = String(err.error || err.message || err);
        } catch (e) {}
        resolve({ ok: false, networkError: true, msg: m.slice(0, 120) });
      });
    } catch (e) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, networkError: true, msg: String(e).slice(0, 120) });
    }
  });
}

function ncxsCheckToken(state, token, policy) {
  return ncxsFetchJson("GET", NCXS_BASE + "/api/v1/crm/frontend/customer/member/queryMemberId" + NCXS_QS, ncxsBuildBizHeaders(state, token), null, policy, 18000).then(function(r) {
    var j = r.json || {};
    var code = j.code;
    var valid = !!(r.ok && j && Number(code) === 0 && j.data !== null && j.data !== undefined);
    return { valid: valid, memberId: j ? j.data : null, code: code, msg: ncxsMsgOf(j, r.msg) };
  });
}

function ncxsRefreshViaXuser(state, policy) {
  if (!state.xuser) {
    return Promise.resolve({ ok: false, msg: "未捕获到 x-user（userTokenStr）凭证" });
  }
  return ncxsFetchJson("POST", NCXS_BASE + "/api/v1/adapters/crm/member/login", ncxsBuildRefreshHeaders(state), { verifyType: 9 }, policy, 20000).then(function(r) {
    var j = r.json || {};
    var rawTok = j && j.data && j.data.token ? String(j.data.token) : "";
    if (!r.ok || !j || Number(j.code) !== 0 || !rawTok) {
      return { ok: false, msg: ncxsMsgOf(j, r.msg || ("HTTP " + r.statusCode)) };
    }
    var tid = (state.headers && state.headers.tenantid) || NCXS_TENANT_ID;
    var norm = ncxsNormalizeToken(rawTok, tid);
    if (!norm) return { ok: false, msg: "刷新返回的 token 格式异常" };
    var exp = Number(ncxsJwtPayload(norm).exp || 0);
    return ncxsCheckToken(state, norm, policy).then(function(c) {
      if (!c.valid) return { ok: false, msg: "新 token 校验未通过：" + (c.msg || c.code) };
      return { ok: true, token: norm, exp: exp, memberId: c.memberId };
    });
  });
}

function ncxsEnsureToken(state, policy, forceRefresh) {
  var tok = state.token || "";
  var exp = tok ? Number(ncxsJwtPayload(tok).exp || state.exp || 0) : 0;
  function tryRefresh() {
    return ncxsRefreshViaXuser(state, policy).then(function(r) {
      if (r.ok) {
        if (state.memberId && r.memberId && String(state.memberId) !== String(r.memberId)) {
          return { ok: false, mismatch: true, msg: "刷新后的会员与原账号不一致" };
        }
        state.token = r.token;
        state.exp = r.exp || Number(ncxsJwtPayload(r.token).exp || 0);
        if (r.memberId) state.memberId = r.memberId;
        ncxsSaveState(state);
        return { ok: true, token: r.token, refreshed: true, memberId: r.memberId };
      }
      if (tok) {
        return ncxsCheckToken(state, tok, policy).then(function(c) {
          if (c.valid && (!state.memberId || String(state.memberId) === String(c.memberId))) {
            return { ok: true, token: tok, refreshed: false, memberId: c.memberId };
          }
          return { ok: false, msg: r.msg || "CK 已失效" };
        });
      }
      return { ok: false, msg: r.msg || "CK 已失效" };
    });
  }
  if (tok && exp * 1000 - Date.now() > 600000 && !forceRefresh) {
    return ncxsCheckToken(state, tok, policy).then(function(c) {
      if (c.valid) {
        if (state.memberId && c.memberId && String(state.memberId) !== String(c.memberId)) {
          return { ok: false, mismatch: true, msg: "当前 token 与原账号不一致" };
        }
        if (c.memberId) state.memberId = c.memberId;
        state.exp = exp;
        ncxsSaveState(state);
        return { ok: true, token: tok, refreshed: false, memberId: c.memberId };
      }
      return tryRefresh();
    });
  }
  return tryRefresh();
}

function ncxsIncentiveLabels(list) {
  var out = [];
  for (var i = 0; i < (list || []).length; i++) {
    var it = list[i] || {};
    var amt = Number(it.amount) || 0;
    var t = Number(it.incentiveType);
    if (t === 3) {
      out.push((amt || 1) + "积分");
    } else if (t === 1) {
      var title = it.simpleCouponTemplateTO && it.simpleCouponTemplateTO.title ? it.simpleCouponTemplateTO.title : (it.incentiveName || "优惠券");
      title = ncxsShortTitle(title);
      out.push(title + (amt > 1 ? "×" + amt : ""));
    } else if (t === 7) {
      out.push(it.incentiveName || "勋章");
    } else if (it.incentiveName) {
      out.push(String(it.incentiveName) + (amt > 1 ? "×" + amt : ""));
    }
  }
  return out;
}

function ncxsParseRules(data) {
  var groups = (data && data.incentiveRuleGroups) || [];
  var milestones = [], dailyLabels = [];
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi] || {};
    var rules = g.incentiveRules || [];
    if (Number(g.ruleGroupCode) === 1) {
      for (var ri = 0; ri < rules.length; ri++) {
        var r = rules[ri] || {}, attrs = r.attributes || [], days = 0;
        for (var ai = 0; ai < attrs.length; ai++) {
          var ak = attrs[ai] && attrs[ai].attributeKey;
          var av = attrs[ai] && attrs[ai].attributeValue;
          if (ak === "CAMPAIGN_STEP_AMOUNT_THRESHOLD") days = parseInt(av, 10) || 0;
          if (ak === "INTERACTIVE_TASK_PROGRESS_CONFIG" && !days) {
            try { days = parseInt(JSON.parse(av).targetAmount, 10) || 0; } catch (e) {}
          }
        }
        var labels = ncxsIncentiveLabels(r.incentives || []);
        if (days > 0 && labels.length) milestones.push({ days: days, label: labels.join(" + ") });
      }
    } else if (Number(g.ruleGroupCode) === 0) {
      for (var di = 0; di < rules.length; di++) {
        dailyLabels = dailyLabels.concat(ncxsIncentiveLabels((rules[di] || {}).incentives || []));
      }
    }
  }
  milestones.sort(function(a, b) { return a.days - b.days; });
  return { milestones: milestones, dailyLabels: dailyLabels };
}

function ncxsCouponTitlesFromIssued(arr) {
  var out = [];
  for (var i = 0; i < (arr || []).length; i++) {
    var it = arr[i] || {};
    var cand = it.couponTitle || it.title || (it.data && (it.data.name || it.data.couponTitle)) || (it.displayData && it.displayData.title) || (it.originData && it.originData.title) || (it.couponTemplate && it.couponTemplate.title) || "";
    if (cand) out.push(ncxsShortTitle(cand));
  }
  return out;
}

function ncxsStripTags(s) {
  return String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
}

function ncxsFinish() {
  if (NCXS_FINISHED) return;
  NCXS_FINISHED = true;
  try { $done(); } catch (e) {}
}

function ncxsRunTask() {
  var vars = typeof $environment !== "undefined" && $environment && $environment.variables || {};
  var args = Object.create(null);
  ["policy", "force", "manual", "campaignId"].forEach(function (k) {
    if (Object.prototype.hasOwnProperty.call(vars, k) && typeof vars[k] === "string") {
      args[k] = vars[k].trim();
    }
  });
  var policy = args.policy || "";
  var forceRefresh = /^(1|true)$/i.test(args.force || "");
  var state = ncxsReadState();
  var defH = ncxsDefHeaders(), hk;
  for (hk in defH) {
    if (!ncxsIsGoodVal(state.headers[hk])) state.headers[hk] = defH[hk];
  }
  if (state.cardId && String(state.cardId) !== "0") {
    state.headers.cardid = String(state.cardId);
    state.headers["x-cardid"] = String(state.cardId);
  }
  var campaignId = String(args.campaignId || state.campaignId || NCXS_DEF_CAMPAIGN_ID);
  var timeoutGuard = setTimeout(function() { ncxsFinish(); }, 48000);

  function notifyOnceDaily(subtitle, body, forceNotify) {
    var t = ncxsTodayStr();
    if (!forceNotify && state.lastFailNotifyDate === t) return;
    state.lastFailNotifyDate = t;
    try { $notify("奶茶先生", subtitle, body); } catch (e) {}
  }

  function apiPost(path, bodyObj, token) {
    return ncxsFetchJson("POST", NCXS_BASE + path + NCXS_QS, ncxsBuildBizHeaders(state, token), bodyObj, policy, 20000);
  }

  ncxsEnsureToken(state, policy, forceRefresh).then(function(ens) {
    if (!ens.ok) {
      var why = ens.mismatch ? "刷新出的会员与已记录账号不一致，已停止以防串号" : ("自动刷新失败：" + (ens.msg || "未知原因"));
      var bodyTxt = why + "\n当前 token 有效期约 2 小时，脚本平时靠已捕获的 x-user 自动换新 token。若 x-user 也已过期，请在 QX 开启抓包后打开一次「奶茶先生」小程序（首页或签到页停留几秒），抓到后下次运行会自动签到并发放天数奖励。";
      state.lastRun = { at: Date.now(), ok: false, text: "CK 失效\n" + bodyTxt };
      ncxsSaveState(state);
      notifyOnceDaily("CK 失效，待重新抓取", bodyTxt, forceRefresh || args.manual === "1");
      console.log("奶茶先生: CK 失效 " + why);
      clearTimeout(timeoutGuard);
      ncxsFinish();
      return;
    }
    var token = ens.token;
    var refreshed = ens.refreshed;

    apiPost("/api/v1/crm/frontend/campaign/display", { campaignId: String(campaignId) }, token).then(function(dispR) {
      var dj = dispR.json || {};
      if (!dispR.ok || !dj || Number(dj.code) !== 0 || !dj.data || !dj.data.campaignInfo) {
        var em = ncxsMsgOf(dj, dispR.msg || ("code " + (dj.code || dispR.statusCode)));
        state.lastRun = { at: Date.now(), ok: false, text: "活动信息获取失败：" + em };
        ncxsSaveState(state);
        try { $notify("奶茶先生", "活动查询失败", state.lastRun.text); } catch (e) {}
        clearTimeout(timeoutGuard);
        ncxsFinish();
        return;
      }
      var d = dj.data;
      var ci = d.campaignInfo || {};
      var cardInfo = (d.userInfo && d.userInfo.cardInfo) || {};
      var nowMs = Date.now();
      if (cardInfo.memberId && state.memberId && String(cardInfo.memberId) !== String(state.memberId)) {
        var mm = "会员卡所属会员与当前 token 不一致，已停止以防串号";
        state.lastRun = { at: Date.now(), ok: false, text: mm };
        ncxsSaveState(state);
        try { $notify("奶茶先生", "账号校验不一致", mm); } catch (e2) {}
        clearTimeout(timeoutGuard);
        ncxsFinish();
        return;
      }
      var cardId = cardInfo.cardId || state.cardId || state.headers.cardid || "";
      if (cardId && String(cardId) !== "0") {
        state.cardId = String(cardId);
        state.headers.cardid = String(cardId);
        state.headers["x-cardid"] = String(cardId);
      }
      state.campaignId = String(campaignId);
      var rulesInfo = ncxsParseRules(d);
      var actName = ci.name || "签到送好礼";
      var attrName = "";
      var ciAttrs = ci.attributes || [];
      for (var ai = 0; ai < ciAttrs.length; ai++) {
        if (ciAttrs[ai].attributeKey === "REGISTER_CARD_TYPE_NAME") attrName = ciAttrs[ai].attributeValue || "";
      }

      if ((ci.startTime && nowMs < ci.startTime) || (ci.endTime && nowMs > ci.endTime)) {
        var endTxt = ci.endTime ? new Date(ci.endTime) : null;
        var endStr = endTxt ? (endTxt.getFullYear() + "-" + ncxsPad2(endTxt.getMonth() + 1) + "-" + ncxsPad2(endTxt.getDate())) : "";
        var campMsg = "当前活动「" + actName + "」" + (ci.endTime && nowMs > ci.endTime ? ("已于 " + endStr + " 结束") : "尚未开始") + "。请打开一次小程序「签到」页面，抓到新一期活动 ID 后会自动继续签到。";
        state.lastRun = { at: Date.now(), ok: false, text: campMsg };
        ncxsSaveState(state);
        notifyOnceDaily("签到活动未在进行中", campMsg, forceRefresh);
        clearTimeout(timeoutGuard);
        ncxsFinish();
        return;
      }

      if (!cardId || String(cardId) === "0") {
        var ncMsg = "未获取到会员卡 cardId，请打开一次小程序「签到」页面完成抓取";
        state.lastRun = { at: Date.now(), ok: false, text: ncMsg };
        ncxsSaveState(state);
        notifyOnceDaily("缺少会员卡信息", ncMsg, forceRefresh);
        clearTimeout(timeoutGuard);
        ncxsFinish();
        return;
      }

      var startMs = ci.startTime || (nowMs - 45 * 86400000);
      var endMs = ci.endTime || (nowMs + 45 * 86400000);
      function getRecords() {
        return apiPost("/api/v1/crm/frontend/campaign/sign-in/records-and-incentives", { startTime: startMs, endTime: endMs, queryOnlySignInRecordInRange: false, campaignId: String(campaignId) }, token);
      }

      getRecords().then(function(rec1R) {
        var rec1 = rec1R.json || {};
        if (!rec1R.ok || !rec1 || Number(rec1.code) !== 0) {
          var rm = "查询签到状态失败：" + ncxsMsgOf(rec1, rec1R.msg || ("HTTP " + rec1R.statusCode));
          state.lastRun = { at: Date.now(), ok: false, text: rm };
          ncxsSaveState(state);
          try { $notify("奶茶先生", "签到状态查询失败", rm); } catch (e3) {}
          clearTimeout(timeoutGuard);
          ncxsFinish();
          return;
        }
        ncxsSaveState(state);

        var signedBefore = rec1.alreadySignedInToday === true;
        var partPromise;
        if (signedBefore) {
          partPromise = Promise.resolve({ skipped: true, code: 0 });
        } else {
          var cidNum = Number(cardId);
          var bodyCard = isNaN(cidNum) ? String(cardId) : cidNum;
          partPromise = apiPost("/api/v1/crm/frontend/campaign/sign-in/participate", { campaignId: String(campaignId), cardId: bodyCard, couponDisplayScene: 44, styleVersion: 2 }, token).then(function(pr) {
            var pj = pr.json || {};
            if (!pr.ok) return { networkError: true, msg: pr.msg || "签到请求网络异常" };
            if (pj && Number(pj.code) === 0) return { ok: true, code: 0, raw: pj };
            var pmsg = ncxsMsgOf(pj, "签到返回异常");
            if (Number(pj && pj.code) === 90600 || pmsg.indexOf("已签到") >= 0) return { ok: true, already: true, code: pj.code, raw: pj };
            return { ok: false, code: pj && pj.code, msg: pmsg, raw: pj };
          });
        }

        partPromise.then(function(partRes) {
          getRecords().then(function(rec2R) {
            var rec = (rec2R.ok && rec2R.json && Number(rec2R.json.code) === 0) ? rec2R.json : rec1;
            var trs = rec.totalSignInRecords || {};
            var inRange = rec.signInRecordsInRange || [];
            var totalCount = (trs.totalSignInCount !== null && trs.totalSignInCount !== undefined && !isNaN(Number(trs.totalSignInCount))) ? Number(trs.totalSignInCount) : inRange.length;
            var totalPoint = Number(trs.totalIssuedPointAmount) || 0;
            var totalCoupon = Number(trs.totalIssuedCouponNum) || 0;
            var signedNow = rec.alreadySignedInToday === true || signedBefore || (partRes && (partRes.ok === true));

            var issueParts = [];
            if (partRes && partRes.ok && partRes.raw) {
              var praw = partRes.raw;
              var pPoint = Number(praw.issuedPointAmount) || 0;
              var pCoupon = Number(praw.issuedCouponNum) || 0;
              var pMedal = Number(praw.issuedMedalNum) || 0;
              if (pPoint > 0) issueParts.push(pPoint + "积分");
              var ctitles = ncxsCouponTitlesFromIssued(praw.issuedCouponDisplayInfos);
              if (ctitles.length) {
                issueParts = issueParts.concat(ctitles);
              } else if (pCoupon > 0) {
                var hitM = null;
                for (var mi = 0; mi < rulesInfo.milestones.length; mi++) {
                  if (rulesInfo.milestones[mi].days === totalCount) hitM = rulesInfo.milestones[mi];
                }
                if (hitM) issueParts.push(hitM.label);
                else issueParts.push("优惠券×" + pCoupon);
              }
              if (pMedal > 0) issueParts.push("勋章×" + pMedal);
            }

            var reached = [], nextM = null;
            for (var i = 0; i < rulesInfo.milestones.length; i++) {
              var m = rulesInfo.milestones[i];
              if (m.days <= totalCount) reached.push(m);
              else if (!nextM) nextM = m;
            }

            var lines = [];
            lines.push("活动：" + actName + (attrName ? "（" + attrName + "）" : ""));
            var statusText = "签到成功";
            if (partRes && partRes.skipped) statusText = "今日已签到";
            else if (partRes && partRes.already) statusText = "今日已签到";
            else if (partRes && partRes.ok) statusText = "签到成功";
            else if (partRes && !partRes.ok) statusText = "签到失败（" + (partRes.msg || "未知原因") + "）";
            lines.push("签到状态：" + statusText);

            if (issueParts.length) {
              lines.push("本次获得：" + issueParts.join(" + "));
            } else if (partRes && partRes.ok && !partRes.skipped && !partRes.already && rulesInfo.dailyLabels.length) {
              lines.push("今日奖励：" + rulesInfo.dailyLabels.join(" + ") + "（签到自动发放）");
            }

            lines.push("累计签到：" + totalCount + " 天");
            if (rulesInfo.milestones.length) {
              var mLine = "天数奖励（签到自动发放）：已达成 " + reached.length + "/" + rulesInfo.milestones.length + " 档";
              lines.push(mLine);
              if (nextM) {
                lines.push("下一档：再签 " + (nextM.days - totalCount) + " 天（满 " + nextM.days + " 天）得 " + nextM.label);
              } else {
                lines.push("天数奖励：" + rulesInfo.milestones.length + " 档已全部达成");
              }
            } else {
              var nsText = rec.nextStepIncentives && rec.nextStepIncentives.nextStepIncentivesContent ? ncxsStripTags(rec.nextStepIncentives.nextStepIncentivesContent) : "";
              lines.push("天数奖励：签到达标自动发放" + (nsText ? " · " + nsText : ""));
            }
            lines.push("累计已发：积分 " + totalPoint + (totalCoupon > 0 ? " · 券 " + totalCoupon + " 张" : ""));
            lines.push("凭证：" + (refreshed ? "已自动刷新 CK" : "当前 CK 有效"));

            var isFail = !!(partRes && partRes.ok === false);
            var subtitle = isFail ? "签到失败" : (partRes && (partRes.skipped || partRes.already) && !issueParts.length ? "今日已签到" : (signedNow ? "签到成功" : "已执行签到"));
            state.lastSignDate = ncxsTodayStr();
            state.lastSignOk = !isFail;
            state.lastRun = { at: Date.now(), ok: !isFail, text: lines.join("\n") };
            ncxsSaveState(state);
            try { $notify("奶茶先生", subtitle, lines.join("\n")); } catch (e4) {}
            console.log("奶茶先生: " + subtitle + "，累计 " + totalCount + " 天，凭证" + (refreshed ? "已自动刷新" : "复用"));
            clearTimeout(timeoutGuard);
            ncxsFinish();
          });
        });
      });
    });
  }).catch(function(err) {
    var em = "脚本异常：" + String(err && err.message ? err.message : err).slice(0, 100);
    try { console.log("奶茶先生: " + em); } catch (e5) {}
    try { $notify("奶茶先生", "运行异常", em); } catch (e6) {}
    clearTimeout(timeoutGuard);
    ncxsFinish();
  });
}

function ncxsCaptureFromHeaders(st, h) {
  var changed = false;
  var hadXuser = !!st.xuser;
  var xuChanged = false;
  if (ncxsIsGoodVal(h["x-user"]) && String(h["x-user"]).length >= 10) {
    if (st.xuser !== h["x-user"]) {
      st.xuser = String(h["x-user"]);
      st.memberId = "";
      changed = true;
      xuChanged = true;
    }
  }
  if (ncxsMergeCtxHeaders(st, h)) changed = true;
  var xtok = ncxsNormalizeToken(h["x-token"], st.headers.tenantid);
  if (xtok) {
    var pl = ncxsJwtPayload(xtok);
    var newExp = Number(pl.exp || 0);
    var oldExp = Number(st.exp || 0);
    if (xtok !== st.token && newExp >= oldExp - 60) {
      st.token = xtok;
      st.exp = newExp || oldExp;
      changed = true;
    }
  }
  var cid = h["cardid"] || h["x-cardid"];
  if (ncxsIsGoodVal(cid) && String(cid) !== "0") {
    if (String(st.cardId) !== String(cid)) { st.cardId = String(cid); changed = true; }
    st.headers.cardid = String(cid);
    st.headers["x-cardid"] = String(cid);
  }
  if (h["campaigntype"] === "87" && ncxsIsGoodVal(h["campaignid"])) {
    if (String(st.campaignId) !== String(h["campaignid"])) {
      st.campaignId = String(h["campaignid"]);
      changed = true;
    }
  }
  var url = typeof $request !== "undefined" && $request ? String($request.url || "") : "";
  var m = url.match(/[?&]campaignId=([0-9]{5,20})/);
  if (m && (url.indexOf("sign-in") >= 0 || (h["campaigntype"] === "87"))) {
    if (String(st.campaignId) !== String(m[1])) { st.campaignId = String(m[1]); changed = true; }
  }
  return { changed: changed, firstCapture: !hadXuser && !!st.xuser, xuChanged: xuChanged };
}

function ncxsHandleRequest() {
  try {
    var h = ncxsLowerHeaders($request && $request.headers);
    if (!ncxsIsGoodVal(h["x-user"]) && !ncxsIsGoodVal(h["x-token"])) {
      $done({});
      return;
    }
    var st = ncxsReadState();
    var r = ncxsCaptureFromHeaders(st, h);
    if (r.changed) {
      st.updatedAt = Date.now();
      ncxsSaveState(st);
      var now = Date.now();
      if (r.firstCapture) {
        st.lastCkNotifyAt = now;
        ncxsSaveState(st);
        $notify("奶茶先生", "CK 已获取", "已捕获登录凭证，后续将自动刷新 CK、签到并发放累计天数奖励");
      } else if (r.xuChanged && (!st.lastCkNotifyAt || now - st.lastCkNotifyAt > 86400000)) {
        st.lastCkNotifyAt = now;
        ncxsSaveState(st);
        $notify("奶茶先生", "CK 已自动更新", "检测到新的登录凭证，已自动保存");
      }
    }
  } catch (e) {
    try { console.log("奶茶先生抓 CK 异常: " + String(e)); } catch (e2) {}
  }
  try { $done({}); } catch (e3) {}
}

function ncxsHandleResponse() {
  try {
    var body = $response && $response.body ? String($response.body) : "";
    if (body && body.indexOf('"token"') >= 0) {
      var j = JSON.parse(body);
      if (j && Number(j.code) === 0 && j.data && j.data.token) {
        var reqH = ncxsLowerHeaders(typeof $request !== "undefined" && $request ? $request.headers : {});
        var st = ncxsReadState();
        var r = ncxsCaptureFromHeaders(st, reqH);
        var changed = r.changed, first = r.firstCapture;
        var tid = st.headers.tenantid || NCXS_TENANT_ID;
        var norm = ncxsNormalizeToken(String(j.data.token), tid);
        if (norm) {
          var exp = Number(ncxsJwtPayload(norm).exp || 0);
          if (exp >= Number(st.exp || 0) - 60) {
            if (st.token !== norm) { st.token = norm; changed = true; }
            if (exp) st.exp = exp;
          }
        }
        if (j.data.cardId && String(j.data.cardId) !== "0") {
          st.cardId = String(j.data.cardId);
          st.headers.cardid = String(j.data.cardId);
          st.headers["x-cardid"] = String(j.data.cardId);
          changed = true;
        }
        if (changed) {
          st.updatedAt = Date.now();
          ncxsSaveState(st);
          if (first) {
            st.lastCkNotifyAt = Date.now();
            ncxsSaveState(st);
            $notify("奶茶先生", "CK 已获取", "登录/注册成功，新 CK 已保存");
          }
        }
      }
    }
  } catch (e) {
    try { console.log("奶茶先生响应抓 CK 异常: " + String(e)); } catch (e2) {}
  }
  try { $done({}); } catch (e3) {}
}

if (NCXS_IS_TASK) {
  ncxsRunTask();
} else if (NCXS_IS_RESP) {
  ncxsHandleResponse();
} else {
  ncxsHandleRequest();
}
