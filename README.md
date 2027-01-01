<div align="center">

# ZenmoFeiShi / Qx

**Quantumult X 脚本与重写规则合集**

签到打卡 · 去广告净化 · 会员解锁 · 视频增强

[![Stars](https://img.shields.io/github/stars/ZenmoFeiShi/Qx?style=flat-square)](https://github.com/ZenmoFeiShi/Qx/stargazers)
[![Forks](https://img.shields.io/github/forks/ZenmoFeiShi/Qx?style=flat-square)](https://github.com/ZenmoFeiShi/Qx/network/members)
[![Last Commit](https://img.shields.io/github/last-commit/ZenmoFeiShi/Qx?style=flat-square&label=last%20commit)](https://github.com/ZenmoFeiShi/Qx/commits/main)
[![License](https://img.shields.io/badge/license-Personal%20Use-lightgrey?style=flat-square)](#说明)

[使用方式](#使用方式) · [脚本目录](#脚本目录) · [近期更新](#近期更新) · [常见问题](#常见问题)

</div>

---

## 简介

这里收录了一套自用的 Quantumult X 脚本与重写规则，覆盖每日签到、App 去广告与页面净化、会员功能解锁以及 YouTube 增强等场景。

规则以实际使用为目标持续维护。脚本文件头部通常自带 `[rewrite_local]`、`[task_local]`、`[mitm]` 说明，既可以直接复制使用，也可以作为远程资源引入。

⚡ **在线一键导入**：<https://zenmofeishi.github.io/Qx/> —— 选规则点「一键导入 QX」即可自动添加远程重写与 MITM；带定时任务的脚本会自动复制任务行。

## 使用方式

1. **安装证书**：Quantumult X → 配置 → 证书，安装并信任 MitM 证书。
2. **开启重写与 MitM**：确认重写总开关与 MitM 均已开启。
3. **导入规则**：`.snippet` 文件可添加到「配置 → 重写 → 引用」，或将其中的规则粘贴到配置文件对应段落。
4. **首次授权**：签到类脚本先按文件注释打开一次对应的 App 或小程序，捕获 Cookie / Token 后即可交由定时任务自动运行。

远程引用示例：

```ini
[rewrite_remote]
https://raw.githubusercontent.com/ZenmoFeiShi/Qx/main/TxvideoAD.snippet, tag=腾讯视频净化, enabled=true

[task_local]
40 8 * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/main/NIO.js, tag=蔚来签到与惊喜商城, enabled=true
```

> 部分脚本依赖抓取登录态，首次使用请先完成一次手动访问；App 升级后接口可能变化，失效时以最新抓包结果为准。

**一点点、奶茶先生、晨光牛奶的可选参数**：加在 `[task_local]` 的远程 JS 地址末尾、逗号前，不是重写订阅地址。版本用 `?v=`，脚本参数用 `#` 开头，多个参数用 `&` 连接。不填沿用原默认值。按本地文件名引用时，QX 的 `$environment.variables` 为空。

- 一点点：`alittle_sign.js?v=1.0.1#autoProfile=false&autoResign=false&shareTask=false` 关闭自动完善资料、补签和分享。三个开关默认开启；`shareCap` 默认 100。
- 奶茶先生：`ncxs.js?v=1.0.1#force=1` 强制刷新，`policy` 可指定已有策略；`campaignId` 可指定活动编号，`manual=1` 可强制提醒登录失效。
- 晨光牛奶：`chenguang.js?v=1.0.2#target=保鲜盒` 按商品名或 spid 测算。未提供有效关键词时依次使用 `$prefs` 中的 `chenguang_target` 和默认目标。

## 脚本目录

### 签到与自动化

| 项目 | 文件 | 说明 |
|---|---|---|
| CalShot | [CalShot.js](CalShot.js) | CalShot 每日自动打卡 |
| 洪泽论坛 | [hongze.js](hongze.js) | 每日签到，支持多账号 |
| NodeSeek | [Nodeseek_NsCheckin.js](Nodeseek_NsCheckin.js) | NS 论坛每日签到 |
| 一点万象 | [mixc_signin.js](mixc_signin.js) | App 自动签到 |
| PingMe | [pingme.js](pingme.js) | 每日签到 + 5 次视频奖励，自动获取 CK |
| WeTalk | [wetalk.js](wetalk.js) | 每日签到 + 5 次视频奖励，自动获取 CK |
| QQ 音乐 | [qqmusic.js](qqmusic.js) · [qqmusic.snippet](docs/qx/qqmusic.snippet) | 每日签到、续期、抽奖；复查并领取已达标奖励。听歌、收藏、看视频等需在客户端完成，累计视频合并显示进度 |
| 老百姓大药房 | [LKXDYF.js](LKXDYF.js) | 小程序每日签到 |
| 随乐游 | [SLY.js](SLY.js) | 公众号每日签到 |
| 莱充 | [LaiChong.js](LaiChong.js) | 小程序签到 + 视频任务 + 分享任务，自动获取与刷新登录态 |
| 锅圈食汇 | [GQSH.js](GQSH.js) | 每日签到与积分任务，加密接口自动处理 |
| 蔚来 | [NIO.js](NIO.js) | 签到 + 惊喜商城浏览任务 |
| 皖小能 / 芜湖充换电 | [wxnwhchd.js](wxnwhchd.js) | 双小程序自动签到，自动获取与刷新 CK |
| 星星充电 | [XXCD.js](XXCD.js) | 星积分每日签到、自动领取任务与奖励，自动获取与刷新 CK |
| 芜优停车 | [wytc.js](wytc.js) | 芜优停车小程序每日签到与积分任务，自动获取与刷新 CK |
| 老娘舅中式快餐 | [laoniangjiu.js](laoniangjiu.js) | 小程序每日签到与积分商城查询，自动获取 CK |
| 拼多多 | [pdddk.js](pdddk.js) · [重写](docs/qx/pdddk.snippet) | 每日打卡与消费券自动点亮，自动获取与刷新 CK |
| 美的服务 | [midea.js](midea.js) · [重写](docs/qx/midea.snippet) | 美的服务小程序每日签到，自动获取与刷新 CK |
| 悦马星空 | [ymxk.js](ymxk.js) · [重写](docs/qx/ymxk.snippet) | 悦马星空（长安马自达）小程序签到，自动获取与刷新 CK |
| T3 打车 | [t3.js](t3.js) · [重写](docs/qx/t3cx.snippet) | T3 打车小程序每日签到、领取与完成任务、领奖，自动获取与刷新 CK，提示福气余额与可兑商品 |
| 中国移动 | [cmcc_sign.js](cmcc_sign.js) · [重写](docs/qx/cmcc-sign.snippet) | 中国移动 App 签到有礼：每日先用已保存 CK 签到，CK 失效才刷新并重试，自动领取累计任务奖励 |
| 特来电 | [teld.js](teld.js) · [重写](docs/qx/teld.snippet) | 特来电小程序每日签到，自动获取与刷新 CK；漏签优先用免费补签卡补回，邀请任务先试补签卡（当天不可预补且有免费卡时次日自动补），视频与评论任务自动完成；免费卡耗尽或需开会员/买券/充电等其他任务时明确通知手动处理 |
| 一点点奶茶签到 | [alittle_sign.js](alittle_sign.js) · [重写](docs/qx/alittle.snippet) | 小程序每日签到与连签天数奖励核对、自动补签（默认开启）、订阅保持50积分领取与分享积分任务（周上限100积分），自动获取并刷新 CK；支持关闭自动完善资料、补签和分享，`shareCap` 可设周上限 |
| 茉莉奶白 | [mlnb.js](mlnb.js) · [重写](docs/qx/mlnb.snippet) | 茉莉奶白小程序每日签到，天数阶梯奖励自动发放并核对进度，活动 ID 按月自动更新，自动获取与刷新 CK（打开小程序一次即可获取） |
| 奶茶先生 | [ncxs.js](ncxs.js) · [重写](docs/qx/ncxs.snippet) | 奶茶先生小程序每日签到，累计天数奖励自动发放并核对下一档进度，通过 x-user 自动换取新 token 刷新短效 CK，自动获取与更新登录态（打开小程序一次即可获取）；可用 `policy` 指定策略，`force=1` 强制刷新 |
| 卫岗牛奶 | [weigang.js](weigang.js) · [重写](docs/qx/weigang.snippet) | 卫岗牛奶小程序每日签到，核对连签天数与累计档位奖励发放，login_ticket 自动滚动续期，按店铺隔离凭证（打开小程序一次即可获取） |
| 白帝订奶 | [baidi.js](baidi.js) · [重写](docs/qx/baidi.snippet) | 白帝订奶官方商城（有赞）小程序每日签到，核对连签天数与 30 天档位奖励发放状态，KDTWEAPPSESSIONID 自动滚动续期，按店铺隔离凭证；覆盖店铺专属 H5 签到域，首次/更新/已存凭证确认均有通知（打开小程序一次即可获取） |
| 晨光牛奶 | [chenguang.js](chenguang.js) · [重写](docs/qx/chenguang.snippet) | 晨光牛奶新鲜订（天上订）小程序每日签到，核对今日实得积分与 10/20/30 天连签奖励，测算目标商品兑换缺口与预计天数，vipId/openid 自动刷新；openid 或 vipId 任一捕获均即时通知确认（打开小程序签到页一次即可获取）；可用 `target` 指定测算目标 |
| 活力伊利 | [hlyl.js](hlyl.js) · [重写](docs/qx/hlyl.snippet) | 微信「伊利之家」小程序每日 08:23 自动签到，复查今日记录，显示日签与连签奖励、本月签到天数、积分和成长值。首次使用或登录失效时，打开小程序进入首页即可更新本机登录态 |
| 无忧行 | [wuyouxing.js](wuyouxing.js) · [重写](docs/qx/wuyouxing.snippet) | 无忧行 App 每日签到、浏览/点赞/评论任务与待领奖励领取，自动获取 CK、密码登录凭据自动重登与 autoLogin 保活（开启重写和 MitM 后打开 App「我的」或任务中心一次即可捕获） |
| B 站星榜 | [TaskHotBiliVideo.js](TaskHotBiliVideo.js) | 定时获取 B 站星榜全网热播 |

### 去广告与页面净化

#### 视频与媒体

| 项目 | 文件 | 说明 |
|---|---|---|
| 腾讯视频 | [TxvideoAD.snippet](TxvideoAD.snippet) · [Txvideoad.js](Txvideoad.js) | 去除开屏、播放前贴片、暂停广告、多余底栏入口与「我的」页广告、美化我的页面 |
| 腾讯体育 | [txsports-ad-clean.snippet](txsports-ad-clean.snippet) · [txsports-ad-clean.js](txsports-ad-clean.js) | 去除开屏、底栏会员入口、搜索热词，优化首页与我的页 |
| 哔哩哔哩 | [bili_view_ad_rewrite.snippet](bili_view_ad_rewrite.snippet) · [bili_view_ad.js](bili_view_ad.js) | gRPC 数据包净化：推荐、搜索、热门、关注页广告与会员推广 |
| YouTube | [Youtube.snippet](Youtube.snippet) · [yt-auto-header.js](yt-auto-header.js) · [yt-auto-request.js](yt-auto-request.js) · [yt-auto-response.js](yt-auto-response.js) | 去广告、自动最高画质、Shorts 与首页推荐过滤、原生简体字幕与独立翻译 |
| 瓜子影视 | [TilingSales_ad_remove.snippet](TilingSales_ad_remove.snippet) · [TilingSales_getNav.js](TilingSales_getNav.js) | 开屏、弹窗、横幅、播放前广告净化，导航与播放接口处理 |
| 黑料不打烊 | [hlwxx_remove_ads.snippet](hlwxx_remove_ads.snippet) · [hlwxx_remove_ads.js](hlwxx_remove_ads.js) | 网页净化：SSP/PGX 广告、底部与首页弹窗、双旦右下角悬浮与弹窗、添加到主屏幕横幅、播放器前后贴与暂停广告、底部 FAQ 与官方入口文案、文章页官网入口推荐块 |

#### 购物与生活

| 项目 | 文件 | 说明 |
|---|---|---|
| 美团 App 12.67.403 | [MT.snippet](MT.snippet) · [MT.js](MT.js) | 隐藏底栏「视频 / 小团」，净化购物车推荐流与横幅、开屏图与搜索热词 |
| 拼多多 8.29.0 | [Pinduoduo.snippet](Pinduoduo.snippet) · [Pinduoduo.js](Pinduoduo.js) | 底栏精简为首页 / 聊天 / 我的，净化弹窗与推荐 |
| 今日水印相机 | [xhey-ad-clean.snippet](xhey-ad-clean.snippet) · [xhey-ad-clean.js](xhey-ad-clean.js) | 3.0.186 广告开关关闭 + TopOn / 百度 / 快手等广告请求拦截 |
| 中国移动 App | [cmcc-ad-clean.snippet](cmcc-ad-clean.snippet) · [cmcc-ad-clean.js](cmcc-ad-clean.js) | 去除开屏广告、首页弹窗与悬浮广告、推荐区块，精简底部导航与我的页，清除红点角标、推送、Toast 与搜索热词 |
| 什么值得买 | [Smzdm.snippet](Smzdm.snippet) | 广告拦截、开屏 loading、好价列表横幅与挂件净化 |
| 顺丰 | [SF.snippet](SF.snippet) | 视频标签、积分商城推荐、信息流广告与推荐净化 |
| 途虎养车 | [TH.snippet](TH.snippet) | 营销弹窗、横幅、超级会员、推荐与搜索热词净化 |
| 哈啰 | [helloobike.snippet](helloobike.snippet) · [easybike-ad.js](easybike-ad.js) | 净化弹窗、首页推荐、借钱入口、会员横条，精简我的页与车主接单列表推广 |
| 滴滴出行 | [Didichuxing.snippet](Didichuxing.snippet) | 广告与运营域名、接口拦截 |
| T3 出行 | [T3.snippet](T3.snippet) | 广告弹窗、推送、负一屏、活动与资源位净化 |
| Keep | [Keep.snippet](Keep.snippet) | 广告、未读消息、搜索热词净化 |
| 微信小程序合集 | [WxPureDominion.snippet](WxPureDominion.snippet) · [MeiTuanNoAd.js](MeiTuanNoAd.js) | 小桔充电、云快充、美团小程序等页面净化 |

#### 社交与社区

| 项目 | 文件 | 说明 |
|---|---|---|
| 微博 | [WB.snippet](WB.snippet) | 开屏、信息流、热搜等净化 |
| 贴吧 | [TB.snippet](TB.snippet) | 广告分流、聊天订阅、搜索发现与直播 Feed 净化 |
| 虎扑 | [HP.snippet](HP.snippet) | 图库、红点、热搜标签与排行榜净化 |
| Soul | [Soul.snippet](Soul.snippet) | 广告、开屏与聊天菜单、礼物列表净化 |
| 酷安 | [KuAn.snippet](KuAn.snippet) | 首页、搜索、话题、我的页卡片净化与资料展示增强 |
| X 网页版 | [XClean.snippet](XClean.snippet) · [XClean.js](XClean.js) | 去广告（含首页推荐与评论区）、复读水评、引流与高仿账号过滤；外文帖自动翻译（优先官方翻译按钮，无按钮时调用 Grok 翻译显示在原文下方） |

### 会员与功能解锁

| 项目 | 文件 | 说明 |
|---|---|---|
| 表盘专辑 | [BPZJ.js](BPZJ.js) | iTunes 收据解锁会员，打开重写后进软件恢复购买 |
| 磨题帮 | [MTB.js](MTB.js) | 解锁会员，退出登录后重新登录生效 |
| 芒果 TV | [mgtv_vip.snippet](mgtv_vip.snippet) · [mgtv_vip.js](mgtv_vip.js) | 解锁会员 |
| 咪咕视频 | [migu_vip_share.snippet](migu_vip_share.snippet) · [migu_vip.js](migu_vip.js) | 解锁会员 |
| GyrfalconVPN | [gyrfalcon_unlock.js](gyrfalcon_unlock.js) | 解锁全部 VIP 节点 |
| X 字幕 | [xzimu-unlock.snippet](xzimu-unlock.snippet) · [xzimu-unlock.js](xzimu-unlock.js) | 无限翻译次数 |
| 畅玩空间 | [Cwkj.snippet](Cwkj.snippet) | 修改等级 / VIP 展示 |
| xTerm256 | [xTerm256.snippet](xTerm256.snippet) | 调试解锁会员，打开重写后恢复购买 |

## 近期更新

- `2027-01-01` 新增 [无忧行签到与每日任务](wuyouxing.js) v1.0.0 · [重写](docs/qx/wuyouxing.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/wuyouxing)：无忧行 App 每日签到、浏览/点赞/评论任务与待领气泡奖励领取，自动获取 CK，支持密码登录凭据自动重登与 autoLogin 保活。默认每天 07:37 运行，首次开启重写和 MitM 后打开无忧行 App「我的」或任务中心一次即可捕获登录态。
- `2026-12-30` 更新 [XClean.snippet](XClean.snippet) 与 [XClean.js](XClean.js) 至 1.3.1 · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.3.1#rule/xclean)：修复 X 网页版首页推荐和评论区再次出现广告的问题，兼容 `api.x.com/graphql` 和原来的 `x.com/i/api/graphql`。请更新 XClean 重写资源，单独更新 JS 不会匹配新域名。
- `2026-12-29` 新增 [活力伊利签到](hlyl.js) v1.0.0 · [重写](docs/qx/hlyl.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/hlyl)：按北京时间核对每日签到记录，已签则跳过，签到后分别显示日签与连签奖励。登录失效时每天提醒一次，请重新打开「伊利之家」小程序。
- `2026-12-29` 更新 [一点点奶茶签到](alittle_sign.js) 至 v1.0.1 · [重写](docs/qx/alittle.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/alittle)：修复自动完善资料、补签、分享开关及分享上限传参。示例：`#autoProfile=false&autoResign=false&shareTask=false`。
- `2026-12-29` 更新 [奶茶先生](ncxs.js) 至 v1.0.1 · [重写](docs/qx/ncxs.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/ncxs)：修复指定策略、强制刷新、活动编号与提醒参数。示例：`#force=1`（每次运行都请求刷新，日常可不填）。
- `2026-12-29` 更新 [晨光牛奶签到](chenguang.js) 至 v1.0.2 · [重写](docs/qx/chenguang.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.2#rule/chenguang)：修复兑换目标传参。示例：`#target=保鲜盒`；未指定时仍可读取本地 chenguang_target。
- `2026-12-29` 更新 [特来电签到](teld.js) 至 v1.2.0 · [重写](docs/qx/teld.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.2.0#rule/teld)：按任务类型自动分流——漏签日优先自动用免费补签卡（`MakeUpType=1`）补回并接着打今日卡；邀请类任务先试免费补卡，因「当天无漏签日不能预补」导致当日不可补时，有免费补签卡则跳过今日邀请并在次日自动补卡（免费卡为 0 时立即通知手动助力，不盲目漏签）；视频广告任务（`TaskType=6`）按前端流程缓存任务类型并模拟观看后自动上报；评论任务（`TaskType=5`）自动筛选近 7 天可评价的已完成充电订单、查重后按 5 分标签发表评价并核对进度（无近 7 天可评订单时明确说明）；开会员/买券包/充电订单等其他脚本做不了的任务，以及自动处理后仍未完成的任务，均通知具体任务清单回报手动处理。视频与评论任务分支已按官方前端参数逐项对齐并通过只读接口实测，待真实对应任务日自动触发验证。
- `2026-12-29` 更新 [特来电签到](teld.js) 至 v1.1.0 · [重写](docs/qx/teld.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.1.0#rule/teld)：适配「邀请好友助力」等每日任务门禁——签到前先查询 GetCheckInTask，有每日任务时列出任务内容并提示「好友助力/任务达成后服务端自动完成当日打卡」，不再盲调 CompleteCheckInTask 误报签到失败；无每日任务时照常自动打卡，已签状态同时核对 CompleteDailyTask 与日历记录，任务查询后接口仍返回任务门禁时也会复查并转为明确提示。
- `2026-12-27` 更新 [白帝订奶签到](baidi.js) 至 v1.0.1 · [重写](docs/qx/baidi.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/baidi)：修复部分用户获取 CK 不弹窗或签到页抓不到的问题——纳入店铺专属 H5 域（`shop19400645.m.youzan.com` 等）正则与 MitM，兼容 `Extra-Data.sid` 为 `null` 时回退 Cookie 提取；首次获取、更新及本地已有相同凭证（60 秒冷却）均弹确认通知，补充并发写存储合并保护；签到与续期主体不变
- `2026-12-27` 更新 [晨光牛奶签到](chenguang.js) 至 v1.0.1 · [重写](docs/qx/chenguang.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/chenguang)：修复抓到 `openid` 但未拿 `vipId` 时不弹窗、以及同账号去重条件导致后续永久不再提醒的问题——`openid` 或 `vipId` 任一捕获均即时通知确认，放宽请求规则提前捕获 URL 中的 `openid`/`vipId`，兼容 `data.openid` 响应结构，隔离非晨光 `comid`/`nzid` 并加并发写合并保护；签到与刷新主体不变
- `2026-12-27` 新增 [白帝订奶签到](baidi.js) v1.0.0 · [重写](docs/qx/baidi.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/baidi)：白帝订奶官方商城（有赞）小程序每日自动签到，核对连签天数与 30 天档位奖励发放状态（已领取 / 本次到账 / 发放失败 / 进度），`KDTWEAPPSESSIONID` 自动滚动续期并采纳换发新 sid；按 appId 与 kdt_id 严格隔离店铺凭证（打开白帝订奶官方商城小程序进入首页或签到页一次即可捕获）
- `2026-12-27` 新增 [晨光牛奶签到](chenguang.js) v1.0.0 · [重写](docs/qx/chenguang.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/chenguang)：晨光牛奶新鲜订（天上订）小程序每日自动签到，核对今日实得积分与 10/20/30 天连签档位发放记录，按当前积分测算目标商品缺口与预计天数（不自动补签、不扣积分，可用 `$prefs` 键 `chenguang_target` 指定目标）；vipId/openid 自动重解刷新（打开晨光牛奶新鲜订小程序签到页一次即可捕获）
- `2026-12-27` 更新 [卫岗牛奶签到](weigang.js) 至 v1.0.1 · [重写](docs/qx/weigang.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/weigang)：将 `h5.youzan.com` 捕获正则收窄为带卫岗 `kdt_id`/`app_id` 的请求，避免与白帝订奶等有赞店铺脚本同时启用时互相抢占重写规则；签到与续期逻辑不变
- `2026-12-26` 新增 [卫岗牛奶签到](weigang.js) v1.0.0 · [重写](docs/qx/weigang.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/weigang)：卫岗牛奶微信小程序每日自动签到，核对连签天数与累计签到档位奖励（已发放 / 发放异常 / 还差天数），通过 login_ticket 自动滚动续期会话；按 appId 与 kdt_id 严格隔离店铺凭证，避免与其他有赞小程序串号（打开卫岗牛奶小程序进入「我的」或签到页一次即可捕获）
- `2026-12-25` 新增 [奶茶先生](ncxs.js) v1.0.0 · [重写](docs/qx/ncxs.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/ncxs)：奶茶先生小程序每日自动签到，累计天数奖励（3/5/7/10/14 天）随签到由服务端自动发放并汇报下一档进度；发现 `verifyType:9` 免 wx.login code 续期通道，用长效 `x-user` 自动换取约 2 小时有效的新 token，自动恢复 `cardId` 与活动 ID；支持请求头与登录响应双通道自动捕获登录态（打开奶茶先生小程序一次即可获取或恢复 CK）
- `2026-12-25` 新增 [茉莉奶白](mlnb.js) v1.0.0 · [重写](docs/qx/mlnb.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/mlnb)：茉莉奶白小程序每日自动签到，天数阶梯奖励随签到由服务端自动发放并核对「今日已领」与下一档进度；活动 ID 从个人中心配置按月自动获取，跨月轮换不失效；自动捕获登录态并定时校验 CK、发现新 token 自动切换（打开茉莉奶白小程序一次即可自动获取或恢复 CK）。
- `2026-12-24` 更新 [黑料不打烊净化](hlwxx_remove_ads.snippet) 至 v2.2.0 · [脚本](hlwxx_remove_ads.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=2.2.0#rule/heiliao)：新增清除首页底部「常见问题」FAQ 与「官方入口」文案块，去除右下角双旦活动礼盒浮标（`.sd-float`）及配套弹窗（`/api/shuangdan/config` 返回 `on:false` 关闭活动开关），清除文章页入口推荐引用块、「完整精彩内容尽在APP / 分享给朋友」按钮条、底部「官方公告」大卡片与 APP 下载推广小段。
- `2026-12-24` 新增 [一点点奶茶签到](alittle_sign.js) v1.0.0 · [重写](docs/qx/alittle.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/alittle)：小程序每日签到与连签天数奖励核对、自动补签（默认开启，仅消耗已有补签次数、不自动下单）、订阅保持 50 积分自动领取、分享积分任务自动完成并领奖（周上限 100 积分）；自动捕获并用 openid+unionid 自动刷新 token（无需 wx.login code，先在「1点点 alittleTea+」小程序我的/签到页打开一次完成凭证捕获）。
- `2026-12-24` 新增 [特来电签到](teld.js) · [重写](docs/qx/teld.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/teld)：特来电小程序每日签到，自动获取并刷新登录态（20 分钟访问令牌自动续期）；只签当前已开始的打卡挑战，未开始挑战时通知可选奖品，不自动加入（先在特来电小程序「我的 → 签到」选择奖品开始打卡，并进入签到页一次完成凭证捕获）。
- `2026-12-23` 更新 [中国移动签到](cmcc_sign.js) v1.0.1 · [重写](docs/qx/cmcc-sign.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/cmcc-sign)：改为每日先用已保存的活动 CK 直接查询并签到，只有查询/签到判定 CK 失效时才刷新 CK 并重试一次，避免每天都走 appTokenLogin/autoLogin 触发风控；签到成功后会同步更新活动会话 Cookie。
- `2026-12-23` 回退 [Youtube.snippet](Youtube.snippet) 与 [yt-auto-response.js](yt-auto-response.js) 至 `2026-12-16` 稳定版：撤销字幕翻译 1.1.0 / 1.2.0 改动与 `yt-caption-worker.js`，移除「YouTube字幕后台翻译」定时任务，恢复原有原生简体字幕与独立翻译行为。
- `2026-12-23` 新增 [中国移动签到](cmcc_sign.js) · [重写](docs/qx/cmcc-sign.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/cmcc-sign)：中国移动 App 签到有礼每日自动签到并领取累计任务奖励，自动获取与刷新 App CK（打开中国移动 App → 我的 → 签到有礼 进入签到页一次即可捕获）
- `2026-12-22` 更新 [黑料不打烊净化](hlwxx_remove_ads.snippet) 至 v2.1.0 · [脚本](hlwxx_remove_ads.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=2.1.0#rule/heiliao)：清空播放器内嵌 `config` 里的 `pre_ads` / `post_ads` / `pause_ads`（去掉播放前贴片倒计时与暂停广告），去掉 SSP 播放器前贴插槽 `btnads_26`，线路、预览图和弹幕设置保留。
- `2026-12-22` 更新 [黑料不打烊净化](hlwxx_remove_ads.snippet) 至 v2.0.1 · [脚本](hlwxx_remove_ads.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=2.0.1#rule/heiliao)：一并隐藏主屏幕底部「添加到主屏幕」横幅及其引导遮罩（`.addbox` / `.add-to-desktop-overlay`）。
- `2026-12-22` 更新 [黑料不打烊净化](hlwxx_remove_ads.snippet) · [脚本](hlwxx_remove_ads.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=2.0.0#rule/heiliao)：适配 heiliao.com 2026-12 改版。新版广告走 SSP 广告层（`api/ssp/config` + `ad-sdk`）与 PGX 广告池（`html/pgx-feed.json`），旧脚本只认旧版 class 因此失效。现在直接关闭 SSP 配置、清空 PGX 广告池、关闭底部弹窗 `html/popup-feed.json` 与首页广告弹窗开关，并隐藏信息流/详情页广告位、悬浮轮播与弹窗壳，同时屏蔽广告 SDK 与统计埋点。
- `2026-12-22` 更新 [PingMe](pingme.js) 与 [WeTalk](wetalk.js) 至 1.0.1 · [PingMe 重写](docs/qx/pingme.snippet) · [WeTalk 重写](docs/qx/wetalk.snippet)：修复未配置作者本机策略组时签到请求全部超时（`Attempt to connect to host timed out`）的问题，改用 QX 默认路由，服务器返回 100008 时仍自动回退直连；网络失败不再误提示更新 CK；同一账号重复捕获 CK 改为静默保存。
- `2026-12-22` 更新 [美的服务签到](midea.js) v1.0.2 · [重写](docs/qx/midea.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.2#rule/midea)：修复把今日 signStatus=1（今天待签）误判为已签到、从不发送签到请求的问题（只有 3 表示已签到）；签到后复查积分与签到天数，通知显示本次获得的积分。
- `2026-12-22` 新增 [T3 打车签到与福气任务](t3.js) · [重写](docs/qx/t3cx.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/t3cx)：T3 打车小程序每日签到、领取与完成任务、领奖，自动获取与刷新 CK；结束后提示当前福气余额与可兑换商品（自动完成分享、浏览、关注公众号、开启推送与足迹任务）。
- `2026-12-21` 更新 [拼多多打卡](pdddk.js) v1.2.0 · [重写](docs/qx/pdddk.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.2.0#rule/pdddk)：消费券自动点亮修复：接口补上 ETag 设备头（缺失会被判「设备限制 99」），只从消费券页捕获入口参数，打开过百亿补贴页即可自动获取；未返回点亮模块或缺少参数时会明确通知。
- `2026-12-21` 新增 [悦马星空](ymxk.js) · [重写](docs/qx/ymxk.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/ymxk)：悦马星空（长安马自达）小程序每日签到，自动获取 CK 并在失效时自动刷新。
- `2026-12-20` 更新 [美的服务签到](midea.js) · [重写](docs/qx/midea.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.1#rule/midea) 至 1.0.1：移除 CK 到期提醒，CK 更新改为静默捕获；签到前自动尝试用可用刷新凭证续期。
- `2026-12-20` 新增 [美的服务签到](midea.js) · [重写](docs/qx/midea.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/midea)：美的服务小程序每日自动签到，进入会员中心一次自动获取或刷新 CK。
- `2026-12-19` 新增 [拼多多打卡](pdddk.js) · [重写](docs/qx/pdddk.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.0.0#rule/pdddk)：每日自动打卡，进入百亿补贴会员打卡页一次自动获取或刷新 CK。
- `2026-12-19` 新增 [cmcc-ad-clean.snippet](cmcc-ad-clean.snippet) 与 [cmcc-ad-clean.js](cmcc-ad-clean.js)，中国移动 App 净化：去除开屏广告、首页弹窗与悬浮广告、推荐区块，精简底部导航与我的页，清除红点角标、推送、Toast 与搜索热词
- `2026-12-19` 更新 [QQ 音乐 2.0.1](qqmusic.js) · [重写](docs/qx/qqmusic.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=2.0.1#rule/qqmusic)：移除引发 `100002` 的两组无效活动查询。累计视频进度缺失时显示「未知」，不再当作 0；保留 2 秒间隔。
- `2026-12-19` 更新 [QQ 音乐 2.0.0](qqmusic.js) · [重写](docs/qx/qqmusic.snippet) · [鲸屿导入](https://zenmofeishi.github.io/Qx/#rule/qqmusic)：每轮启动和每次签到、领奖、抽奖前等待 2 秒。只领可领取的奖励，未达标不再报错；同轮去重，累计视频合并展示。旧用户请同时更新重写与定时任务地址，勿重复添加。
- `2026-12-18` 更新 [XClean.js](XClean.js) 至 1.3.0，X 自动翻译恢复：无原生翻译按钮的帖子复用当前页面请求头调用官方 Grok 翻译，译文显示在原文下方（仅内存复用，只发往 X 官方接口）
- `2026-12-18` 新增 [XClean.snippet](XClean.snippet) 与 [XClean.js](XClean.js)，X 网页版去广告与自动翻译：净化广告、复读水评、引流、币圈与高仿账号，外文帖优先点按官方翻译按钮
- `2026-12-18` 修复 [wxnwhchd.js](wxnwhchd.js)，适配皖小能 / 芜湖充换电新接口域名与路径
- `2026-12-17` 新增 [laoniangjiu.js](laoniangjiu.js)，老娘舅中式快餐签到与积分商城，自动获取 CK
- `2026-12-17` 修复 [Didichuxing.snippet](Didichuxing.snippet)，首页 fast/slow 改为字段级净化，修复滴滴搜索页报错
- `2026-12-17` 更新 [wetalk.js](wetalk.js) 与 [pingme.js](pingme.js)，WeTalk / PingMe 每日签到与 5 次视频奖励，自动获取 CK
- `2026-12-17` 更新 [qqmusic.js](qqmusic.js)，QQ音乐签到与全部金币任务，自动获取与刷新 Cookie
- `2026-12-17` 新增 [wytc.js](wytc.js)，芜优停车签到与积分任务，自动获取与刷新 CK
- `2026-12-16` 新增 [XXCD.js](XXCD.js)，星星充电签到与任务，自动获取与刷新 CK
- `2026-12-16` 更新 [Youtube.snippet](Youtube.snippet) 与 yt-auto 三脚本，替换旧版 YouTube 去广告与字幕规则
- `2026-12-15` 新增 [wxnwhchd.js](wxnwhchd.js)，皖小能 / 芜湖充换电自动签到，支持自动获取与刷新 CK
- `2026-12-15` 新增 [LaiChong.js](LaiChong.js)，莱充签到 + 视频 + 分享任务
- `2026-12-14` 新增 [NIO.js](NIO.js)，蔚来签到与惊喜商城
- `2026-12-13` 新增 [GQSH.js](GQSH.js)，锅圈食汇签到与积分任务

## 订阅示例

将 `<文件名>` 替换为上表中的实际文件名：

```text
https://raw.githubusercontent.com/ZenmoFeiShi/Qx/main/CalShot.js
https://raw.githubusercontent.com/ZenmoFeiShi/Qx/main/TxvideoAD.snippet
```

## 常见问题

**规则不生效？**  
检查 Quantumult X 的 MitM 证书、重写开关以及对应主机名是否已启用；部分 App 使用私有通道或 HTTPDNS，需要配合对应的域名拦截规则。

**签到提示未获取到登录态？**  
首次使用时先关闭再打开对应的 App 或小程序，进入脚本注释指定的页面触发请求即可捕获；成功后凭证保存在本机，之后可关闭抓包。

**更新 App 后脚本失效？**  
App 接口或字段变更可能导致规则失效，以仓库最新版本为准，必要时重新抓包更新。

**会上传账号信息吗？**  
脚本仅在本机 Quantumult X 内运行，登录态保存在本地持久化存储中，不会发送给脚本作者。

## 说明

- 仅供学习与自用，请勿用于商业用途或传播
- 接口变更可能导致脚本失效，失效时以最新抓包结果为准
- 使用前请确认 Quantumult X 已正确配置 MitM、重写与任务

## 相关仓库

- [Reject-AD](https://github.com/ZenmoFeiShi/Reject-AD) — 通用广告拦截规则
- [Forward](https://github.com/ZenmoFeiShi/Forward) — Forward 播放器榜单组件

## Author

[@ZenmoFeiShi](https://github.com/ZenmoFeiShi)
