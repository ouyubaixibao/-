# 个人 Surge 签到模块仓库

> 仅存放开源脚本与模块配置，不包含任何个人 Cookie、Token 或密码。

---

## 汽车出行

### 一汽丰田丰享汇签到
自动抓取微信小程序凭证，每日定时签到并推送「今日获得积分 / 丰享值 / 厂家积分 / 经销商积分」。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/-/main/faw-toyota-checkin.sgmodule
- 对应脚本：faw-toyota-checkin.js
- 抓取方式：启用模块并信任 MITM 证书后，打开微信「一汽丰田丰享汇」小程序即可自动抓取 Token。

---

## 游戏签到

### 米游社 · 原神（国服）签到
自动抓取米游社 Cookie，每日定时签到并推送当日奖励（如原石、摩拉等）与本月累计天数；触发滑块风控或 Cookie 失效时自动提醒。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/-/main/genshin-checkin.sgmodule
- 对应脚本：genshin-checkin.js
- 抓取方式：启用模块并信任 MITM 证书后，打开米游社「原神签到」页面即可自动抓取 Cookie。

---

## 常用提示

- 定时时间（Cron 格式）：五段空格分隔，格式为 分钟 小时 * * *（例如 0 8 * * * 为每天早上 8:00）。
- 更新脚本后未生效：因为设置了 24 小时缓存，修改 .js 文件后请在 Surge 中手动点一次「更新外部资源」。
- 安全说明：本仓库公开可见但仅本人可修改，请勿将真实 Token / Cookie 写入仓库文件。