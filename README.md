# 个人 Surge 模块仓库

> 仅存放开源脚本与模块配置，不包含任何个人 Cookie、Token 或密码。

## 去广告净化

### 肯德基去广告
针对肯德基 iOS App 6.41.0 抓包制作，使用 Map Local 返回空 JSON（200 {}）拦截开屏、弹窗、信息流、促销专区、点餐页广告与广告路由，并阻止追踪上报，同时保留点餐、导航图标、门店选择与支付功能。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/kfc-adblock.sgmodule

## 汽车出行

### 一汽丰田丰享汇签到
自动抓取微信小程序凭证，每日定时签到并推送今日获得积分、丰享值、厂家积分与经销商积分（含 5 分钟抓包去重冷却）。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/faw-toyota-checkin.sgmodule
- 脚本地址：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/faw-toyota-checkin.js

## 游戏签到

### 米游社 · 原神（国服）签到
自动抓取米游社 Cookie，每日定时签到并推送奖励详情（支持滑块风控提醒、Cookie 失效提醒与 5 分钟抓包去重冷却）。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/genshin-checkin.sgmodule
- 脚本地址：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/genshin-checkin.js

### 火影忍者福利站（QQ 区）签到
自动抓取火影忍者 QQ 小程序福利站凭证，每日定时完成签到并领取今日签到情报积分，推送具体礼包与积分明细（含 5 分钟抓包去重冷却与凭证失效提醒）。

- Surge 模块导入链接：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/naruto-checkin.sgmodule
- 脚本地址：https://raw.githubusercontent.com/ouyubaixibao/Surge/main/naruto-checkin.js