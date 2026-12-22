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
| 中国移动 | [cmcc_sign.js](cmcc_sign.js) · [重写](docs/qx/cmcc-sign.snippet) | 中国移动 App 签到有礼每日签到并领取累计任务奖励，自动获取与刷新 CK |
| B 站星榜 | [TaskHotBiliVideo.js](TaskHotBiliVideo.js) | 定时获取 B 站星榜全网热播 |

### 去广告与页面净化

#### 视频与媒体

| 项目 | 文件 | 说明 |
|---|---|---|
| 腾讯视频 | [TxvideoAD.snippet](TxvideoAD.snippet) · [Txvideoad.js](Txvideoad.js) | 去除开屏、播放前贴片、暂停广告、多余底栏入口与「我的」页广告、美化我的页面 |
| 腾讯体育 | [txsports-ad-clean.snippet](txsports-ad-clean.snippet) · [txsports-ad-clean.js](txsports-ad-clean.js) | 去除开屏、底栏会员入口、搜索热词，优化首页与我的页 |
| 哔哩哔哩 | [bili_view_ad_rewrite.snippet](bili_view_ad_rewrite.snippet) · [bili_view_ad.js](bili_view_ad.js) | gRPC 数据包净化：推荐、搜索、热门、关注页广告与会员推广 |
| YouTube | [Youtube.snippet](Youtube.snippet) · [yt-auto-header.js](yt-auto-header.js) · [yt-auto-request.js](yt-auto-request.js) · [yt-auto-response.js](yt-auto-response.js) · [yt-caption-worker.js](yt-caption-worker.js) | 去广告、自动最高画质、Shorts 与首页推荐过滤、原生简体字幕与双通道翻译（百度优先 / GLM 后台补全） |
| 瓜子影视 | [TilingSales_ad_remove.snippet](TilingSales_ad_remove.snippet) · [TilingSales_getNav.js](TilingSales_getNav.js) | 开屏、弹窗、横幅、播放前广告净化，导航与播放接口处理 |
| 黑料不打烊 | [hlwxx_remove_ads.snippet](hlwxx_remove_ads.snippet) · [hlwxx_remove_ads.js](hlwxx_remove_ads.js) | 网页净化：SSP 广告层、信息流与详情页广告、悬浮轮播、底部与首页弹窗、添加到主屏幕横幅、播放器前后贴与暂停广告 |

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
| X 网页版 | [XClean.snippet](XClean.snippet) · [XClean.js](XClean.js) | 去广告、复读水评、引流与高仿账号过滤；外文帖自动翻译（优先官方翻译按钮，无按钮时调用 Grok 翻译显示在原文下方） |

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

- `2026-12-23` 更新 [YouTube 自动增强](Youtube.snippet) 至 v1.2.0 · [前台脚本](yt-auto-response.js) · [后台任务](yt-caption-worker.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.2.0#rule/youtube)：修复字幕翻译一直提示「翻译失败」（rewrite 改写脚本在约 8 秒被客户端/QX 截止，长片 2000+ 句来不及翻完导致请求失败重试循环）。改为前台毫秒级只读缓存直接回写合法字幕 XML（不发起 LLM 请求、绝不超时），超长与首次请求自动写入任务队列；新增后台任务 `yt-caption-worker.js`（`task_local` 每分钟运行，单次约 48 秒工作预算、55 秒前必定结束），独占写入共享缓存，百度优先、502 时本轮切 GLM 兜底，翻满推送完成通知，重选字幕轨道即秒出全文。需将任务行 `* * * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/yt-caption-worker.js?v=1.0.0, tag=YouTube字幕后台翻译, enabled=true` 加入 `[task_local]`（鲸屿一键导入会自动复制）。
- `2026-12-23` 更新 [YouTube 自动增强](Youtube.snippet) 至 v1.1.0 · [字幕脚本](yt-auto-response.js) · [鲸屿导入](https://zenmofeishi.github.io/Qx/?v=1.1.0#rule/youtube)：字幕翻译只保留内置百度优先与 GLM 兜底并移除自定义接口源；百度不可用时本次运行自动切 GLM（8 条/批、并发 8、按切片预估耗时派单），去掉长字幕 >2000 条 / >1.5MB 整片拒翻限制，按批写入缓存、重播或重选字幕可续翻补齐；脚本与订阅 URL 加 `?v=1.1.0` 破缓存。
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

**YouTube 字幕翻译为什么需要多一条定时任务？**  
字幕响应改写受 rewrite 约 8 秒执行窗口限制，长视频无法在一次请求内翻完数千句。前台脚本只负责毫秒级读取缓存并回写字幕，后台任务 `yt-caption-worker.js` 负责在 rewrite 之外分批把整部片翻完并缓存。将下面一行加入配置的 `[task_local]` 后保存并重载配置即可（也可在 QX 任务列表右滑手动立即运行）：

```text
* * * * * https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/yt-caption-worker.js?v=1.0.0, tag=YouTube字幕后台翻译, enabled=true
```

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
