/*
 * 黑料不打烊净化（heiliao.com / hlwxx / hlcx / hlwj / 97baoliao）
 * 适配 2026-12 改版：SSP 广告层（api/ssp/config）+ PGX 广告位（html/pgx-feed.json）
 * + 底部弹窗广告（html/popup-feed.json）+ 首页广告弹窗（index/popup_gate）
 * + 播放器前贴/后贴（pre_ads/post_ads）与暂停广告（pause_ads）
 * + 双旦活动悬浮/弹窗（/api/shuangdan/config、.sd-float、.sd-entry）、底部 FAQ 与官方入口文案、详情页官方公告入口块
 * @Author：TG@ZenMoFiShi
 * @Version：2.2.0
 * @Update：2026-12-24
 */

(function () {
  var url = '';
  try { url = $request && $request.url ? String($request.url) : ''; } catch (e) {}
  var body = '';
  try { body = $response && typeof $response.body === 'string' ? $response.body : ''; } catch (e) {}

  function reply(payload) { $done(payload || {}); }

  // 1) SSP 广告配置：直接关闭。运行时看到 enabled=false 就不再加载 web-sdk / ad-sdk，
  //    也不会向 api-adX.adsdkX.cc 与 api-dc*-prod-*.cyou 发广告与埋点请求。
  if (/\/api\/ssp\/config(?:[?#]|$)/.test(url)) {
    var out = '{"code":200,"message":"ok","data":{"enabled":false,"reason":"adblock"}}';
    try {
      var cfg = JSON.parse(body);
      if (cfg && typeof cfg === 'object') {
        if (cfg.data && typeof cfg.data === 'object') {
          cfg.data.enabled = false;
          cfg.data.reason = 'adblock';
          delete cfg.data.encryptedConfig;
          delete cfg.data.appKey;
          delete cfg.data.appId;
          delete cfg.data.cdnDomain;
        } else {
          cfg.data = { enabled: false, reason: 'adblock' };
        }
        out = JSON.stringify(cfg);
      }
    } catch (e) {}
    reply({ body: out });
    return;
  }

  // 2) PGX 广告池：置空后所有 .pgx-slot / .pgx-card（首页信息流、悬浮轮播、详情页标签、
  //    弹窗九宫格）都拿到空列表，渲染器会自行收起并关掉空弹窗。
  if (/\/html\/pgx-feed\.json(?:[?#]|$)/.test(url)) {
    reply({ body: '{"version":"adblock","data":{}}' });
    return;
  }

  // 3) 底部弹窗广告源（IM 会话页整点弹的那种）：enabled=false 后调度器不再排期。
  if (/\/html\/popup-feed\.json(?:[?#]|$)/.test(url)) {
    reply({ body: '{"enabled":false,"version":"adblock","generated_at":0,"position":"im_bottom_popup","interval":0,"display_interval":0,"display_align":"clock","schedule":{"mode":"interval","interval_minutes":0,"interval_seconds":0,"align":"clock","display_window_seconds":1},"ads":[]}' });
    return;
  }

  // 4) 首页广告弹窗开关：固定 allow=false（服务端按 IP 20 分钟放行一次）。
  if (/\/index\/popup_gate(?:[?#]|$)/.test(url)) {
    reply({ body: '{"code":0,"data":{"allow":false},"msg":"ok"}' });
    return;
  }

  // 4b) 双旦活动开关：on=false 后 live.js 走 markOff（不给 html 加 sd-on、改为 sd-off），
  //     站点自身 CSS（html:not(.sd-on)）会隐藏 #sd-entry-float 与 #sd-entry-popup，common.js 也不会自动弹窗。
  if (/\/api\/shuangdan\/config(?:[?#]|$)/.test(url)) {
    var sdOut = '{"status":1,"data":{"on":false}}';
    try {
      var sdCfg = JSON.parse(body);
      if (sdCfg && typeof sdCfg === 'object') {
        if (!sdCfg.data || typeof sdCfg.data !== 'object') sdCfg.data = {};
        sdCfg.data.on = false;
        sdOut = JSON.stringify(sdCfg);
      }
    } catch (e) {}
    reply({ body: sdOut });
    return;
  }

  // 5) 其它非 HTML 响应、非目标站点放行
  var host = '';
  try { host = url.split('//')[1].split('/')[0].toLowerCase(); } catch (e) {}
  if (!host || !/(heiliao|hlwxx|hlwj|hlcx|97baoliao)/.test(host)) {
    reply({});
    return;
  }
  if (!body || !/(?:<!doctype\s+html|<html[\s>])/i.test(body)) {
    reply({});
    return;
  }

  // 按标签配对切除整块元素（支持内部有嵌套同名标签，例如 .sd-entry 弹窗里还有多层 div）
  function cutTagBlocks(html, openRe, tag) {
    var re = new RegExp(openRe.source, 'gi');
    var pair = new RegExp('<\\/?' + tag + '\\b[^>]*>', 'gi');
    var out = '', last = 0, m, guard = 0;
    while ((m = re.exec(html)) !== null && guard++ < 60) {
      pair.lastIndex = m.index;
      var depth = 0, end = -1, dm;
      while ((dm = pair.exec(html)) !== null) {
        if (/\/>$/.test(dm[0])) continue;
        if (dm[0].charAt(1) === '/') {
          depth--;
          if (depth === 0) { end = pair.lastIndex; break; }
        } else {
          depth++;
        }
      }
      if (end < 0) break;
      out += html.slice(last, m.index);
      last = end;
      re.lastIndex = end;
    }
    return out + html.slice(last);
  }

  try {
    // 清掉旧版（qx97）与本版（qxhl）上一次的注入，保证重复改写幂等
    body = body.replace(/<style[^>]*id=["']qx97-adblock["'][^>]*>[\s\S]*?<\/style>/gi, '');
    body = body.replace(/<script[^>]*id=["']qx97-adblock-js["'][^>]*>[\s\S]*?<\/script>/gi, '');
    body = body.replace(/<style[^>]*id=["']qxhl-adblock["'][^>]*>[\s\S]*?<\/style>/gi, '');
    body = body.replace(/<script[^>]*id=["']qxhl-adblock-js["'][^>]*>[\s\S]*?<\/script>/gi, '');

    // 播放器内嵌 config='{...}'：清空前贴/后贴/暂停广告，保留线路、预览图等正常字段
    body = body.replace(/(\sconfig\s*=\s*)(['"])([\s\S]*?)\2/gi, function (match, prefix, quote, raw) {
      try {
        var cfg = JSON.parse(raw);
        if (!cfg || typeof cfg !== 'object') return match;
        var changed = false;
        var keys = ['pre_ads', 'post_ads', 'pause_ads'];
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (Array.isArray(cfg[k]) && cfg[k].length) { cfg[k] = []; changed = true; }
        }
        if (cfg.ssp_ads && typeof cfg.ssp_ads === 'object') { cfg.ssp_ads = null; changed = true; }
        return changed ? prefix + quote + JSON.stringify(cfg) + quote : match;
      } catch (e) { return match; }
    });

    // SSP 播放器插槽（btnads_26）会让播放器走 SSP 前贴分支；SSP 已关闭时该分支不会回调，去掉此槽位回落到无广告的直接播放
    body = body.replace(/(window\.__SSP_SLOTS__\s*=\s*\{)([^}]*)(\})/g, function (match, head, inner, tail) {
      if (!/btnads_26/.test(inner)) return match;
      var parts = inner.split(','), kept = [];
      for (var i = 0; i < parts.length; i++) {
        if (!/btnads_26/.test(parts[i]) && parts[i].replace(/\s/g, '')) kept.push(parts[i]);
      }
      return head + kept.join(',') + tail;
    });

    // 1) 底部无用信息：首页「关于黑料网的常见问题」.home-faq 与底部「官方入口」文案块 .footer-desc
    body = cutTagBlocks(body, /<section\b[^>]*class=["'][^"']*\bhome-faq\b[^"']*["'][^>]*>/, 'section');
    body = cutTagBlocks(body, /<div\b[^>]*class=["'][^"']*\bfooter-desc\b[^"']*["'][^>]*>/, 'div');

    // 2) 右下角双旦活动悬浮图标与配套弹窗（HTML 先删整块，Vue 编译模板里就不再有它，common.js 也就不会给它加 fixbody）
    body = cutTagBlocks(body, /<div\b[^>]*class=["'][^"']*\bsd-float\b[^"']*["'][^>]*>/, 'div');
    body = cutTagBlocks(body, /<div\b[^>]*id=["']sd-entry-popup["'][^>]*>/, 'div');
    body = cutTagBlocks(body, /<div\b[^>]*id=["']sd-open-app["'][^>]*>/, 'div');

    // 3) 文章页入口/官方公告推荐信息：大「官方公告」blockquote、APP 下载/分享按钮条
    body = cutTagBlocks(body, /<blockquote\b[^>]*class=["'][^"']*\bdetail-blockquote\b[^"']*["'][^>]*>/, 'blockquote');
    body = cutTagBlocks(body, /<div\b[^>]*class=["'][^"']*\bdetail-promo-actions\b[^"']*["'][^>]*>/, 'div');

    // 4) 正文开头无 class 的「官网入口」引用块（黑料网最新入口 / 海外主站 / APP / 商务合作），只删命中特征文字的块
    body = body.replace(/<blockquote\b[^>]*>[\s\S]*?<\/blockquote>/gi, function (blk) {
      if (/黑料网最新入口|黑料网海外主站/.test(blk)) return '';
      return blk;
    });
    // 5) 正文里写死的 APP 下载推广小段
    body = body.replace(/<p\b[^>]*>[\s\S]*?<\/p>/gi, function (p) {
      var plain = p.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
      if (plain === '官方App下载地址') return '';
      if (plain.indexOf('视频播放缓冲慢') === 0 && plain.indexOf('下载黑料网APP') !== -1) return '';
      return p;
    });

    var css = '<style id="qxhl-adblock">'
      // SSP 广告位（16 个信息流横幅 + 底部横幅，兜底 legacy 内容也一并隐藏）
      + '.ssp-placement,.ssp-placement--banner,[data-ssp-slot-key],'
      // 首页弹窗广告壳
      + '.component-advertises,'
      // PGX 广告位、广告卡片、软件推荐、悬浮轮播
      + '.pgx-slot,.pgx-card,.ad-image-box,.recommend-software-title,.recommend-software-list,.slider-banners,'
      // 底部弹窗广告与旧版残留
      + '.bottom-ads,.bottom-banner,.ads_video,.ads_image,.addbox,.add-to-desktop-overlay,#adFloat,.adspop,.xqbj-component-adfloat,'
      + '.horizontal-banner,.article-ads-btn,.article-bottom-apps,.ads-title,'
      + 'article.no-mask,article.post-card-ads,.post-card-ads,.message-ad-item,'
      // 底部 FAQ/官方入口文案、双旦悬浮与弹窗、详情页官方公告与推广按钮条
      + '.home-faq,.footer-desc,.sd-float,.sd-entry,#sd-entry-float,#sd-entry-popup,#sd-open-app,.detail-blockquote,.detail-promo-actions'
      + '{display:none!important;width:0!important;height:0!important;max-height:0!important;'
      + 'min-height:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important}'
      + '</style>';

    var js = '<script id="qxhl-adblock-js">'
      + '!function(){'
      // 动态创建、且不在 Vue 容器里的广告节点（底部弹窗等）直接摘掉；Vue 容器内的广告位只用 CSS 隐藏，避免破坏渲染
      + 'function qxhlKill(){try{var n=document.querySelectorAll(".bottom-ads,.bottom-banner,[data-ad_type],[data-ad-type],#sd-entry-float,.sd-float,#sd-entry-popup,#sd-open-app");for(var i=0;i<n.length;i++){var e=n[i];if(e&&e.parentNode)e.parentNode.removeChild(e)}'
      + 'try{localStorage.setItem("hlw_sd_entry_popup_closed_at",String(Date.now()))}catch(e){}'
      + 'var bq=document.querySelectorAll(".editormd-preview > blockquote");for(var j=0;j<bq.length;j++){if(/黑料网最新入口|黑料网海外主站/.test(bq[j].textContent||"")&&bq[j].parentNode)bq[j].parentNode.removeChild(bq[j])}'
      + 'var ps=document.querySelectorAll(".editormd-preview > p");for(var k=0;k<ps.length;k++){var tx=(ps[k].textContent||"").replace(/\\s+/g,"");if(tx==="官方App下载地址"){var sib=ps[k].previousElementSibling;if(sib&&sib.tagName==="P"&&(sib.textContent||"").indexOf("下载黑料网APP")!==-1&&sib.parentNode)sib.parentNode.removeChild(sib);if(ps[k].parentNode)ps[k].parentNode.removeChild(ps[k])}}'
      + '}catch(e){}}'
      + 'try{window.dataLayer=window.dataLayer||[];window.tjDataLayer=window.tjDataLayer||[];window.gtag=function(){};window.ym=function(){};window.tjtag=function(){}}catch(e){}'
      + 'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",qxhlKill);else qxhlKill();'
      + 'setTimeout(qxhlKill,1000);setTimeout(qxhlKill,3000);setTimeout(qxhlKill,8000)'
      + '}();<\/script>';

    if (/<\/head>/i.test(body)) body = body.replace(/<\/head>/i, css + '</head>');
    else body = css + body;

    if (/<\/body>/i.test(body)) body = body.replace(/<\/body>/i, js + '</body>');
    else body = body + js;

    reply({ body: body });
  } catch (e) {
    reply({});
  }
})();
