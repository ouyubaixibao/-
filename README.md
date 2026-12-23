Surge 模块合集

自用 Surge iOS 签到与去广告模块仓库，所有模块均支持 Surge 可视化参数配置与自动抓包。

模块列表

汽车出行

模块名称

说明

导入地址

一汽丰田丰享汇签到

微信小程序自动抓取凭证，每日定时签到并显示奖励积分、丰享值、厂家积分与经销商积分

https://raw.githubusercontent.com/ouyubaixibao/Surge/main/faw-toyota-checkin.sgmodule

游戏签到

模块名称

说明

导入地址

原神签到

每日自动签到模块

https://raw.githubusercontent.com/ouyubaixibao/Surge/main/genshin-checkin.sgmodule

使用步骤

在 Surge 中进入「模块」→「安装新模块」，粘贴上方对应的导入地址。

安装后确认模块已启用，并开启 Surge 的 MITM 与证书信任。

打开对应小程序或应用触发一次登录请求，收到抓取成功通知后即可等待定时任务自动执行。

如需修改执行时间、通知开关或手动填写凭证，点击对应模块即可在可视化表单中调整。

更新说明

如果仓库脚本有更新但 Surge 仍运行旧逻辑（默认缓存 24 小时），请在 Surge 中执行一次「更新外部资源」或点击对应模块右上角「更新模块」。

安全提醒

本仓库脚本仅在本地 Surge 环境运行并保存凭证，请勿在 Issue 或截图中公开个人 Cookie、Token 等登录信息。

各平台接口与凭证有效期由官方决定，如遇「Token 已失效」提示，重新打开对应小程序或应用刷新凭证即可。
