/*
 * 黑料不打烊净化（heiliao.com / hlwxx / hlcx / hlwj / 97baoliao）
 * 适配 2026-12 改版：SSP 广告层（api/ssp/config）+ PGX 广告位（html/pgx-feed.json）
 * + 底部弹窗广告（html/popup-feed.json）+ 首页广告弹窗（index/popup_gate）
 * @Author：TG@ZenMoFiShi
 * @Version：2.0.1
 * @Update：2026-12-22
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

  try {
    // 清掉旧版（qx97）与本版（qxhl）上一次的注入，保证重复改写幂等
    body = body.replace(/<style[^>]*id=["']qx97-adblock["'][^>]*>[\s\S]*?<\/style>/gi, '');
    body = body.replace(/<script[^>]*id=["']qx97-adblock-js["'][^>]*>[\s\S]*?<\/script>/gi, '');
    body = body.replace(/<style[^>]*id=["']qxhl-adblock["'][^>]*>[\s\S]*?<\/style>/gi, '');
    body = body.replace(/<script[^>]*id=["']qxhl-adblock-js["'][^>]*>[\s\S]*?<\/script>/gi, '');

    var css = '<style id="qxhl-adblock">'
      // SSP 广告位（16 个信息流横幅 + 底部横幅，兜底 legacy 内容也一并隐藏）
      + '.ssp-placement,.ssp-placement--banner,[data-ssp-slot-key],'
      // 首页弹窗广告壳
      + '.component-advertises,'
      // PGX 广告位、广告卡片、软件推荐、悬浮轮播
      + '.pgx-slot,.pgx-card,.ad-image-box,.recommend-software-title,.recommend-software-list,.slider-banners,'
      // 底部弹窗广告与旧版残留
      + '.bottom-ads,.bottom-banner,.addbox,.add-to-desktop-overlay,#adFloat,.adspop,.xqbj-component-adfloat,'
      + '.horizontal-banner,.article-ads-btn,.article-bottom-apps,.ads-title,'
      + 'article.no-mask,article.post-card-ads,.post-card-ads,.message-ad-item'
      + '{display:none!important;width:0!important;height:0!important;max-height:0!important;'
      + 'min-height:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important}'
      + '</style>';

    var js = '<script id="qxhl-adblock-js">'
      + '!function(){'
      // 动态创建、且不在 Vue 容器里的广告节点（底部弹窗等）直接摘掉；Vue 容器内的广告位只用 CSS 隐藏，避免破坏渲染
      + 'function qxhlKill(){try{var n=document.querySelectorAll(".bottom-ads,.bottom-banner,[data-ad_type],[data-ad-type]");for(var i=0;i<n.length;i++){var e=n[i];if(e&&e.parentNode)e.parentNode.removeChild(e)}}catch(e){}}'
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
