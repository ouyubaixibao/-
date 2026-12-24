/*
 * 火影忍者（hyrz）QQ 小程序福利站每日自动签到脚本（Surge）
 *
 * 已实测抓取的接口（2026-12-25 实机抓包）：
 * 1. 签到状态查询：POST https://x8m8.ams.game.qq.com/ams/ame/amesvr (iActivityId=576370, iFlowId=1083547)
 * 2. 每日签到提交：POST https://x8m8.ams.game.qq.com/ams/ame/amesvr (iActivityId=576370, iFlowId=1083576)
 * 3. 福利站任务查询：POST https://ulinkact.game.qq.com/app/7335/1824be56cbeb29e7/index.php?route=Welfare/getTodayActInfo
 * 4. 领取签到积分：POST https://ulinkact.game.qq.com/app/7335/1824be56cbeb29e7/index.php?route=Index/taskLotteryNow (index=sign)
 *
 * 参数格式（通过 .sgmodule 的 #!arguments 自动传入）：
 * mode|开启通知|已签到也通知|签到执行时间|自动领签到积分|手动Cookie|手动角色信息
 */

const SCRIPT_TITLE = "火影忍者福利站签到";
const STORE_KEY = "naruto_hyrz_checkin_creds_v1";
const NOTIFY_COOLDOWN_KEY = "naruto_hyrz_capture_notify_ts_v1";
const COOLDOWN_MS = 5 * 60 * 1000;

const AMS_BASE =
  "https://x8m8.ams.game.qq.com/ams/ame/amesvr?ameVersion=0.3&sServiceType=hyrz&iActivityId=576370&game=hyrz&eas_url=http%3A%2F%2Fwechatmini.qq.com%2F-%2F-%2F&eas_refer=http%3A%2F%2Fwechatmini.qq.com%2F-%2F-%2F&e_code=0";
const AMS_ACT_ID = "576370";
const AMS_FLOW_STATUS = "1083547";
const AMS_FLOW_SIGN = "1083576";

const ULINK_BASE =
  "https://ulinkact.game.qq.com/app/7335/1824be56cbeb29e7/index.php";
const ULINK_ACT_ID = "8265";
const ULINK_APP_ID = "ULINK-AKKJ-784060";
const ULINK_COMMON_QUERY =
  "iActId=" +
  ULINK_ACT_ID +
  "&sAppId=" +
  ULINK_APP_ID +
  "&game=hyrz&eas_url=http%3A%2F%2Fwechatmini.qq.com%2F-%2F-%2F&eas_refer=http%3A%2F%2Fwechatmini.qq.com%2F-%2F-%2F&e_code=0";

const DEFAULT_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50 NetType/WIFI Language/zh_CN";
const DEFAULT_REFERER =
  "https://servicewechat.com/wxc47b57c32a7fe64b/246/page-frame.html";

function parseBool(val, fallback) {
  if (val === undefined || val === null || val === "") return fallback;
  const s = String(val).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "yes" || s === "on") return true;
  if (s === "false" || s === "0" || s === "no" || s === "off") return false;
  return fallback;
}

function isPlaceholder(val, keywords) {
  if (!val) return true;
  const s = String(val).trim();
  if (!s || s === "-" || s === "无" || s === "留空") return true;
  for (let i = 0; i < keywords.length; i++) {
    if (s.indexOf(keywords[i]) !== -1) return true;
  }
  return false;
}

function parseArguments(raw) {
  const parts = String(raw || "").split("|");
  const mode = (parts[0] || "").trim().toLowerCase();
  const notifyEnabled = parseBool(parts[1], true);
  const notifyAlready = parseBool(parts[2], true);
  const cronExp = (parts[3] || "15 8 * * *").trim();
  const claimPoints = parseBool(parts[4], true);
  const manualCookieRaw = (parts[5] || "").trim();
  const manualRoleRaw = (parts[6] || "").trim();

  const manualCookie = isPlaceholder(manualCookieRaw, ["填写Cookie", "留空"])
    ? ""
    : manualCookieRaw;
  const manualRole = isPlaceholder(manualRoleRaw, ["填写area", "留空"])
    ? ""
    : manualRoleRaw;

  return {
    mode: mode || (typeof $request !== "undefined" ? "capture" : "auto"),
    notifyEnabled,
    notifyAlready,
    cronExp,
    claimPoints,
    manualCookie,
    manualRole,
  };
}

function notify(cfg, subtitle, body) {
  console.log("[" + SCRIPT_TITLE + "] " + subtitle + " | " + body);
  if (cfg && cfg.notifyEnabled === false) return;
  if (typeof $notification !== "undefined" && $notification.post) {
    $notification.post(SCRIPT_TITLE, subtitle, body);
  }
}

function getHeader(headers, name) {
  if (!headers) return "";
  const target = name.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === target) {
      return String(headers[keys[i]] || "").trim();
    }
  }
  return "";
}

function parseFormEncoded(body) {
  const result = {};
  if (!body || typeof body !== "string") return result;
  const pairs = body.split("&");
  for (let i = 0; i < pairs.length; i++) {
    const idx = pairs[i].indexOf("=");
    if (idx <= 0) continue;
    const k = decodeURIComponent(pairs[i].slice(0, idx).replace(/\+/g, " ")).trim();
    const v = decodeURIComponent(pairs[i].slice(idx + 1).replace(/\+/g, " ")).trim();
    if (k) result[k] = v;
  }
  return result;
}

function parseCookieMap(cookieStr) {
  const map = {};
  if (!cookieStr) return map;
  const pairs = String(cookieStr).split(";");
  for (let i = 0; i < pairs.length; i++) {
    const idx = pairs[i].indexOf("=");
    if (idx <= 0) continue;
    const k = pairs[i].slice(0, idx).trim();
    const v = pairs[i].slice(idx + 1).trim();
    if (k) map[k] = v;
  }
  return map;
}

function parseManualRole(str) {
  if (!str) return null;
  if (str.indexOf("=") !== -1) {
    const obj = parseFormEncoded(str);
    const area = obj.area || obj.areaid || "";
    const platId = obj.platId || obj.platid || "";
    const partition = obj.partition || obj.partitionid || "";
    const roleId = obj.roleId || obj.roleid || "";
    if (area && platId && partition && roleId) {
      return { area, platId, partition, roleId };
    }
    return null;
  }
  const arr = str.split(/[,，/]/).map(function (s) {
    return s.trim();
  });
  if (arr.length >= 4 && arr[0] && arr[1] && arr[2] && arr[3]) {
    return { area: arr[0], platId: arr[1], partition: arr[2], roleId: arr[3] };
  }
  return null;
}

function readCreds() {
  if (typeof $persistentStore === "undefined") return {};
  const raw = $persistentStore.read(STORE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeCreds(obj) {
  if (typeof $persistentStore === "undefined") return;
  $persistentStore.write(JSON.stringify(obj), STORE_KEY);
}

function buildFingerprint(creds) {
  const cm = parseCookieMap(creds.cookie || "");
  return [
    cm.ieg_ams_session_token || "",
    cm.ieg_ams_token || "",
    cm.ieg_ams_token_v2 || "",
    cm.openid || creds.openid || "",
    creds.g_tk || "",
    creds.area || "",
    creds.platId || "",
    creds.partition || "",
    creds.roleId || "",
    creds.hostsign || "",
  ].join("|");
}

function maskId(id) {
  const s = String(id || "");
  if (s.length <= 4) return s ? "***" : "";
  return s.slice(0, 2) + "***" + s.slice(-2);
}

function encodeBody(params) {
  const keys = Object.keys(params);
  const out = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (params[k] === undefined || params[k] === null) continue;
    out.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k])));
  }
  return out.join("&");
}

function buildHeaders(creds) {
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "*/*",
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    "User-Agent": creds.ua || DEFAULT_UA,
    Referer: creds.referer || DEFAULT_REFERER,
    Cookie: creds.cookie || "",
  };
  if (creds.hostsign) {
    headers["x-wechat-hostsign"] = creds.hostsign;
  }
  return headers;
}

function httpPost(url, headers, body) {
  return new Promise(function (resolve, reject) {
    $httpClient.post(
      {
        url: url,
        headers: headers,
        body: body,
        timeout: 15,
      },
      function (error, response, data) {
        if (error) {
          reject(new Error(String(error)));
          return;
        }
        resolve({
          status: response ? response.status || response.statusCode || 0 : 0,
          headers: response ? response.headers || {} : {},
          body: data || "",
        });
      }
    );
  });
}

function safeJson(text) {
  if (!text) return null;
  if (typeof text === "object") return text;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function isAuthExpiredMessage(msg) {
  const s = String(msg || "").toLowerCase();
  if (!s) return false;
  return (
    s.indexOf("登录") !== -1 ||
    s.indexOf("登陆") !== -1 ||
    s.indexOf("过期") !== -1 ||
    s.indexOf("失效") !== -1 ||
    s.indexOf("未授权") !== -1 ||
    s.indexOf("login") !== -1 ||
    s.indexOf("session") !== -1 ||
    s.indexOf("token") !== -1 ||
    s.indexOf("auth") !== -1
  );
}

function isAmsAuthExpired(httpStatus, json) {
  if (httpStatus === 401 || httpStatus === 403) return true;
  if (!json) return false;
  const codes = [
    json.ret,
    json.iRet,
    json.flowRet ? json.flowRet.iRet : undefined,
    json.modRet ? json.modRet.iRet : undefined,
    json.modRet && json.modRet.jData ? json.modRet.jData.iRet : undefined,
  ];
  const msgs = [
    json.msg,
    json.sMsg,
    json.flowRet ? json.flowRet.sMsg : "",
    json.modRet ? json.modRet.sMsg : "",
    json.modRet && json.modRet.jData ? json.modRet.jData.sMsg : "",
  ];
  for (let i = 0; i < codes.length; i++) {
    const c = String(codes[i] !== undefined && codes[i] !== null ? codes[i] : "");
    if (c === "101" || c === "-100" || c === "1000" || c === "-10001") return true;
  }
  for (let j = 0; j < msgs.length; j++) {
    if (isAuthExpiredMessage(msgs[j])) return true;
  }
  return false;
}

function isUlinkAuthExpired(httpStatus, json) {
  if (httpStatus === 401 || httpStatus === 403) return true;
  if (!json) return false;
  const c = String(json.iRet !== undefined && json.iRet !== null ? json.iRet : "");
  if (c === "101" || c === "-100" || c === "1000" || c === "-10001") return true;
  return isAuthExpiredMessage(json.sMsg || json.msg || "");
}

function extractAmsRet(json) {
  if (!json) return { ok: false, code: "PARSE_ERR", msg: "响应不是有效 JSON" };
  const topRet = json.ret !== undefined ? String(json.ret) : "0";
  const flowRet = json.flowRet && json.flowRet.iRet !== undefined ? String(json.flowRet.iRet) : "0";
  const modRet = json.modRet && json.modRet.iRet !== undefined ? String(json.modRet.iRet) : "0";
  const jData = json.modRet && json.modRet.jData ? json.modRet.jData : null;
  const jRet = jData && jData.iRet !== undefined ? String(jData.iRet) : "0";

  const ok = topRet === "0" && flowRet === "0" && modRet === "0" && jRet === "0";
  const msg =
    (jData && jData.sMsg) ||
    (json.modRet && json.modRet.sMsg) ||
    (json.flowRet && json.flowRet.sMsg) ||
    json.msg ||
    "";
  const code = !ok
    ? jRet !== "0"
      ? jRet
      : modRet !== "0"
      ? modRet
      : flowRet !== "0"
      ? flowRet
      : topRet
    : "0";
  return { ok, code, msg, jData };
}

function formatGiftList(sPackageName) {
  if (!sPackageName) return "";
  const items = String(sPackageName)
    .split(",")
    .map(function (s) {
      return s.trim();
    })
    .filter(function (s) {
      return s && s.indexOf("月累计签到次数") === -1;
    });
  return items.length ? items.join("、") : String(sPackageName).trim();
}

function handleCapture(cfg) {
  const req = $request || {};
  const headers = req.headers || {};
  const url = String(req.url || "");
  const body = String(req.body || "");

  const cookie = getHeader(headers, "cookie");
  if (!cookie) {
    $done({});
    return;
  }
  const cookieMap = parseCookieMap(cookie);
  const hasToken =
    !!cookieMap.ieg_ams_session_token ||
    !!cookieMap.ieg_ams_token ||
    !!cookieMap.ieg_ams_token_v2;
  if (!hasToken) {
    $done({});
    return;
  }

  const form = parseFormEncoded(body);
  const prev = readCreds();
  const prevFp = buildFingerprint(prev);

  const next = {
    cookie: cookie,
    ua: getHeader(headers, "user-agent") || prev.ua || DEFAULT_UA,
    referer: getHeader(headers, "referer") || prev.referer || DEFAULT_REFERER,
    hostsign: getHeader(headers, "x-wechat-hostsign") || prev.hostsign || "",
    openid: form.sOpenid || form.openId || cookieMap.openid || prev.openid || "",
    g_tk: form.g_tk || prev.g_tk || "",
    area: form.area || form.areaid || prev.area || "",
    platId: form.platId || form.platid || prev.platId || "",
    partition: form.partition || form.partitionid || prev.partition || "",
    roleId: form.roleId || form.roleid || prev.roleId || "",
    updatedAt: Date.now(),
    source: url.indexOf("ulinkact.game.qq.com") !== -1 ? "ulinkact" : "amesvr",
  };

  if (cookieMap.ieg_ams_token_time) {
    next.tokenTime = Number(cookieMap.ieg_ams_token_time) || 0;
  } else if (prev.tokenTime) {
    next.tokenTime = prev.tokenTime;
  }

  const nextFp = buildFingerprint(next);
  if (prevFp === nextFp) {
    console.log("[" + SCRIPT_TITLE + "] 凭证未变化，跳过写入与通知");
    $done({});
    return;
  }

  writeCreds(next);

  const now = Date.now();
  const lastNotifyTs =
    typeof $persistentStore !== "undefined"
      ? Number($persistentStore.read(NOTIFY_COOLDOWN_KEY) || "0")
      : 0;

  if (now - lastNotifyTs >= COOLDOWN_MS) {
    if (typeof $persistentStore !== "undefined") {
      $persistentStore.write(String(now), NOTIFY_COOLDOWN_KEY);
    }
    const roleHint = next.roleId ? "，角色 " + maskId(next.roleId) : "（打开福利站页可补全角色信息）";
    const hostsignHint = next.hostsign ? "，含签名头" : "";
    notify(
      cfg,
      "凭证抓取成功",
      "已更新火影忍者福利站凭证" + roleHint + hostsignHint
    );
  } else {
    console.log("[" + SCRIPT_TITLE + "] 凭证已更新（5 分钟通知冷却中，静默保存）");
  }

  $done({});
}

async function runCheckin(cfg) {
  const stored = readCreds();
  const manualRole = parseManualRole(cfg.manualRole);

  const creds = {
    cookie: cfg.manualCookie || stored.cookie || "",
    ua: stored.ua || DEFAULT_UA,
    referer: stored.referer || DEFAULT_REFERER,
    hostsign: stored.hostsign || "",
    openid: stored.openid || "",
    g_tk: stored.g_tk || "",
    area: manualRole ? manualRole.area : stored.area || "",
    platId: manualRole ? manualRole.platId : stored.platId || "",
    partition: manualRole ? manualRole.partition : stored.partition || "",
    roleId: manualRole ? manualRole.roleId : stored.roleId || "",
  };

  const cookieMap = parseCookieMap(creds.cookie);
  if (!creds.openid && cookieMap.openid) {
    creds.openid = cookieMap.openid;
  }

  if (!creds.cookie) {
    notify(cfg, "未检测到凭证", "请开启 MITM 后打开一次火影忍者 QQ 小程序福利站");
    return;
  }
  if (!creds.openid) {
    notify(cfg, "凭证缺少 openid", "请重新打开火影忍者 QQ 小程序福利站完成抓取");
    return;
  }

  const headers = buildHeaders(creds);

  const queryStatusBody = encodeBody({
    iActivityId: AMS_ACT_ID,
    iFlowId: AMS_FLOW_STATUS,
    sOpenid: creds.openid,
    openId: creds.openid,
    g_tk: creds.g_tk,
  });

  // 1. 查询今日签到状态
  const statusResp = await httpPost(AMS_BASE, headers, queryStatusBody);
  const statusJson = safeJson(statusResp.body);
  if (isAmsAuthExpired(statusResp.status, statusJson)) {
    notify(cfg, "凭证已失效", "请重新打开一次火影忍者 QQ 小程序福利站自动刷新凭证");
    return;
  }
  const statusParsed = extractAmsRet(statusJson);
  if (!statusParsed.ok || !statusParsed.jData) {
    notify(
      cfg,
      "状态查询失败",
      "HTTP " + statusResp.status + " · 错误码 " + statusParsed.code + " · " + (statusParsed.msg || "未知错误")
    );
    return;
  }

  let statusData = statusParsed.jData;
  const alreadySigned = String(statusData.openid_jf_everyDay || "0") === "1";
  let didNewSign = false;
  let rewardText = "";

  // 2. 若未签到，执行真实签到提交
  if (!alreadySigned) {
    const signBody = encodeBody({
      iActivityId: AMS_ACT_ID,
      iFlowId: AMS_FLOW_SIGN,
      sOpenid: creds.openid,
      openId: creds.openid,
      g_tk: creds.g_tk,
    });
    const signResp = await httpPost(AMS_BASE, headers, signBody);
    const signJson = safeJson(signResp.body);
    if (isAmsAuthExpired(signResp.status, signJson)) {
      notify(cfg, "凭证已失效", "签到提交时鉴权过期，请重新打开一次小程序刷新");
      return;
    }
    const signParsed = extractAmsRet(signJson);
    if (signParsed.ok) {
      didNewSign = true;
      const gift = signParsed.jData && signParsed.jData.gift_list;
      rewardText = gift && gift.sPackageName ? formatGiftList(gift.sPackageName) : "";

      // 最佳努力回查最新签到次数
      try {
        const afterResp = await httpPost(AMS_BASE, headers, queryStatusBody);
        const afterParsed = extractAmsRet(safeJson(afterResp.body));
        if (afterParsed.ok && afterParsed.jData) {
          statusData = afterParsed.jData;
        }
      } catch (e) {
        console.log("[" + SCRIPT_TITLE + "] 回查签到次数跳过: " + e.message);
      }
    } else if (
      String(signParsed.msg || "").indexOf("已") !== -1 &&
      String(signParsed.msg || "").indexOf("签") !== -1
    ) {
      // 并发或服务端判定今日已签
      didNewSign = false;
    } else {
      notify(
        cfg,
        "签到失败",
        "HTTP " + signResp.status + " · 错误码 " + signParsed.code + " · " + (signParsed.msg || "未知错误")
      );
      return;
    }
  }

  // 3. 福利站「今日签到」积分任务领取（+10 情报积分）
  let pointNote = "";
  let pointAuthExpired = false;
  if (cfg.claimPoints && creds.area && creds.platId && creds.partition && creds.roleId) {
    try {
      const roleBody = encodeBody({
        area: creds.area,
        platId: creds.platId,
        partition: creds.partition,
        roleId: creds.roleId,
        iActId: ULINK_ACT_ID,
        sAppId: ULINK_APP_ID,
        g_tk: creds.g_tk,
      });
      const todayResp = await httpPost(
        ULINK_BASE + "?route=Welfare/getTodayActInfo&" + ULINK_COMMON_QUERY,
        headers,
        roleBody
      );
      const todayJson = safeJson(todayResp.body);
      if (isUlinkAuthExpired(todayResp.status, todayJson)) {
        pointAuthExpired = true;
      } else if (todayJson && String(todayJson.iRet) === "0" && todayJson.jData) {
        let actIntegral = todayJson.jData.actIntegral;
        const list = todayJson.jData.integralTaskList || [];
        let signTask = null;
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].index === "sign") {
            signTask = list[i];
            break;
          }
        }
        if (signTask && Number(signTask.curDone) >= 1 && Number(signTask.leftQual) > 0) {
          const claimBody = encodeBody({
            index: "sign",
            area: creds.area,
            platId: creds.platId,
            partition: creds.partition,
            roleId: creds.roleId,
            iActId: ULINK_ACT_ID,
            sAppId: ULINK_APP_ID,
            g_tk: creds.g_tk,
          });
          const claimResp = await httpPost(
            ULINK_BASE + "?route=Index/taskLotteryNow&" + ULINK_COMMON_QUERY,
            headers,
            claimBody
          );
          const claimJson = safeJson(claimResp.body);
          if (isUlinkAuthExpired(claimResp.status, claimJson)) {
            pointAuthExpired = true;
          } else if (claimJson && String(claimJson.iRet) === "0") {
            const added = claimJson.jData !== undefined ? Number(claimJson.jData) : 10;
            if (typeof actIntegral === "number" && !isNaN(added)) {
              actIntegral += added;
            }
            pointNote = "签到积分已领 +" + (isNaN(added) ? 10 : added) + "（当前 " + actIntegral + "）";
          } else {
            pointNote = "签到积分领取失败：" + ((claimJson && claimJson.sMsg) || "未知");
          }
        } else if (signTask && Number(signTask.leftQual) === 0) {
          pointNote = "签到积分已领（当前 " + actIntegral + "）";
        }
      }
    } catch (e) {
      pointNote = "积分任务跳过：" + e.message;
    }
  } else if (cfg.claimPoints) {
    pointNote = "未抓取到角色区服参数，已跳过积分领取";
  }

  const lines = [];
  if (didNewSign && rewardText) {
    lines.push("奖励：" + rewardText);
  }
  const monthNums = statusData.qd_nums !== undefined ? statusData.qd_nums : "";
  const weekNums =
    statusData.week_qd_roleid_everyDay !== undefined
      ? statusData.week_qd_roleid_everyDay
      : "";
  if (monthNums !== "" || weekNums !== "") {
    const statParts = [];
    if (monthNums !== "") statParts.push("本月 " + monthNums + " 次");
    if (weekNums !== "") statParts.push("本周 " + weekNums + " 次");
    lines.push("累计：" + statParts.join("，"));
  }
  if (pointAuthExpired) {
    lines.push("积分接口鉴权已过期，请重开小程序刷新");
  } else if (pointNote) {
    lines.push(pointNote);
  }

  if (didNewSign) {
    notify(cfg, "今日签到成功", lines.join("\n") || "已完成福利站签到");
  } else if (cfg.notifyAlready || pointNote.indexOf("已领 +") !== -1 || pointAuthExpired) {
    notify(cfg, "今日已签到", lines.join("\n") || "无需重复签到");
  } else {
    console.log("[" + SCRIPT_TITLE + "] 今日已签到（已按设置静默）");
  }
}

(function main() {
  const cfg = parseArguments(typeof $argument !== "undefined" ? $argument : "");
  if (cfg.mode === "capture" && typeof $request !== "undefined") {
    handleCapture(cfg);
    return;
  }
  runCheckin(cfg)
    .catch(function (err) {
      notify(cfg, "执行异常", err && err.message ? err.message : String(err));
    })
    .then(function () {
      if (typeof $done === "function") $done();
    });
})();