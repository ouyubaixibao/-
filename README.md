/*
 * 一汽丰田丰享汇签到 (Surge 脚本)
 * 适用范围：一汽丰田丰享汇微信小程序 (AppID: wxdc0171c19d8ff575)
 *
 * 接口参考（均来自公开开源仓库，无额外签名/加密）：
 * - 域名：https://fxh.ftms.com.cn
 * - 签到：POST /fxh-bff/app/membership/signIn   (JSON body: {})
 * - 积分：GET/POST /fxh-bff/app/membership/pointsSum (部分时期可能返回 404，已做非致命跳过)
 * - 鉴权请求头：Authorization: <raw token> 及 sessionKey: <raw token>（无 Bearer 前缀）
 *
 * Surge argument 格式（使用 | 分隔）：
 *   auto|true|true|0 8 * * *|填写Authorization(留空则用抓取)|填写sessionKey(留空则同Authorization)
 *   capture|true|true|0 8 * * *|填写Authorization(留空则用抓取)|填写sessionKey(留空则同Authorization)
 *
 * 参数说明：
 *   0: 运行模式 (auto | capture)
 *   1: 是否开启通知 (true | false)
 *   2: 今日已签时是否也发通知 (true | false)
 *   3: 定时表达式展示文案（实际生效以模块 cronexp 为准）
 *   4: 手动填写 Authorization（留空或保留默认提示文案则使用自动抓取的值）
 *   5: 手动填写 sessionKey（留空或保留默认提示文案则复用 Authorization）
 */

const SCRIPT_NAME = "一汽丰田丰享汇签到";
const BASE_URL = "https://fxh.ftms.com.cn";
const SIGN_IN_PATH = "/fxh-bff/app/membership/signIn";
const POINTS_PATH = "/fxh-bff/app/membership/pointsSum";

const DEFAULT_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.48(0x18003036) NetType/WIFI Language/zh_CN";
const DEFAULT_REFERER =
  "https://servicewechat.com/wxdc0171c19d8ff575/0/page-frame.html";

const STORE_KEY = "faw_toyota_fxh_credentials_v1";

const ALREADY_SIGNED_RE = /已签|已经签|签到过|重复|already/i;
const TOKEN_EXPIRED_RE = /登录|token|未授权|失效|过期|重新|401/i;

function parseArgs(rawArg) {
  const parts = typeof rawArg === "string" && rawArg.length > 0 ? rawArg.split("|") : [];
  const trimPart = (i) => (parts[i] !== undefined ? String(parts[i]).trim() : "");
  const toBool = (val, fallback) => {
    if (val === "") return fallback;
    if (/^(false|0|no|off)$/i.test(val)) return false;
    if (/^(true|1|yes|on)$/i.test(val)) return true;
    return fallback;
  };
  const cleanPlaceholder = (val, keyword) => {
    if (!val || val.indexOf(keyword) !== -1) return "";
    return val;
  };

  return {
    mode: trimPart(0).toLowerCase() || (typeof $request !== "undefined" ? "capture" : "auto"),
    notifyEnabled: toBool(trimPart(1), true),
    notifyOnAlreadySigned: toBool(trimPart(2), true),
    cronLabel: trimPart(3) || "0 8 * * *",
    manualAuth: cleanPlaceholder(trimPart(4), "填写Authorization"),
    manualSessionKey: cleanPlaceholder(trimPart(5), "填写sessionKey"),
  };
}

function getHeader(headers, targetName) {
  if (!headers || typeof headers !== "object") return "";
  const lower = targetName.toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === lower) {
      return String(headers[keys[i]] || "").trim();
    }
  }
  return "";
}

function loadStore() {
  const raw = $persistentStore.read(STORE_KEY);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : {};
  } catch (e) {
    return {};
  }
}

function saveStore(data) {
  $persistentStore.write(JSON.stringify(data), STORE_KEY);
}

function notify(cfg, subtitle, body) {
  if (!cfg.notifyEnabled) return;
  $notification.post(SCRIPT_NAME, subtitle, body);
}

function safeJsonParse(text) {
  if (!text || typeof text !== "string") return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function shortText(val, maxLen) {
  const limit = maxLen || 120;
  let str = "";
  if (typeof val === "string") {
    str = val;
  } else {
    try {
      str = JSON.stringify(val);
    } catch (e) {
      str = String(val);
    }
  }
  return str.length > limit ? str.slice(0, limit) + "..." : str;
}

function httpRequest(method, options) {
  return new Promise((resolve, reject) => {
    const fn = method.toUpperCase() === "GET" ? $httpClient.get : $httpClient.post;
    fn(options, (error, response, data) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({
        status: response && typeof response.status === "number" ? response.status : 0,
        headers: (response && response.headers) || {},
        body: data,
      });
    });
  });
}

function handleCapture(cfg) {
  if (typeof $request === "undefined" || !$request || !$request.headers) {
    console.log(`[${SCRIPT_NAME}] 未检测到 $request，跳过抓取`);
    $done({});
    return;
  }

  const reqHeaders = $request.headers;
  const authorization = getHeader(reqHeaders, "Authorization");
  const sessionKey = getHeader(reqHeaders, "sessionKey");
  const userAgent = getHeader(reqHeaders, "User-Agent");
  const referer = getHeader(reqHeaders, "Referer");

  const token = authorization || sessionKey;
  if (!token) {
    console.log(`[${SCRIPT_NAME}] 请求不含 Authorization/sessionKey，忽略`);
    $done({});
    return;
  }

  const prev = loadStore();
  const next = {
    authorization: authorization || token,
    sessionKey: sessionKey || authorization || token,
    userAgent: userAgent || prev.userAgent || DEFAULT_UA,
    referer: referer || prev.referer || DEFAULT_REFERER,
    updatedAt: new Date().toISOString(),
  };

  const changed =
    prev.authorization !== next.authorization || prev.sessionKey !== next.sessionKey;

  saveStore(next);

  if (changed) {
    console.log(`[${SCRIPT_NAME}] 凭证已更新（来源：${$request.url || "fxh.ftms.com.cn"}）`);
    notify(
      cfg,
      "Token 抓取成功",
      "已保存最新丰享汇登录凭证，后续将按定时任务自动签到。"
    );
  } else {
    console.log(`[${SCRIPT_NAME}] 凭证未变化，已跳过重复通知`);
  }

  $done({});
}

function buildHeaders(creds) {
  return {
    "Content-Type": "application/json",
    Authorization: creds.authorization,
    sessionKey: creds.sessionKey || creds.authorization,
    "User-Agent": creds.userAgent || DEFAULT_UA,
    Referer: creds.referer || DEFAULT_REFERER,
  };
}

function extractPoints(json) {
  if (!json || typeof json !== "object") return null;
  const d = json.data;
  if (d !== null && typeof d === "object") {
    if (d.totalPoints !== undefined && d.totalPoints !== null) return d.totalPoints;
    if (d.pointsSum !== undefined && d.pointsSum !== null) return d.pointsSum;
    if (d.points !== undefined && d.points !== null) return d.points;
    if (d.total !== undefined && d.total !== null) return d.total;
    return null;
  }
  if (typeof d === "number" || (typeof d === "string" && d.trim() !== "")) {
    return d;
  }
  return null;
}

async function queryPoints(headers) {
  const url = `${BASE_URL}${POINTS_PATH}`;
  // 开源脚本中存在 GET 与 POST 两种调用记录，且服务端可能返回 404（非致命）
  try {
    let res = await httpRequest("GET", {
      url,
      headers,
      timeout: 10,
    });
    if (res.status === 405 || res.status === 404) {
      const postRes = await httpRequest("POST", {
        url,
        headers,
        body: JSON.stringify({}),
        timeout: 10,
      });
      res = postRes;
    }
    if (res.status !== 200) {
      console.log(`[${SCRIPT_NAME}] 积分查询跳过（HTTP ${res.status}）`);
      return null;
    }
    const json = safeJsonParse(res.body);
    if (!json) return null;
    if (Number(json.code) === 200 || json.success === true) {
      return extractPoints(json);
    }
    console.log(`[${SCRIPT_NAME}] 积分查询返回非成功：${shortText(json)}`);
    return null;
  } catch (err) {
    console.log(`[${SCRIPT_NAME}] 积分查询异常（已忽略）：${err}`);
    return null;
  }
}

async function handleAutoCheckin(cfg) {
  const stored = loadStore();
  let creds;

  if (cfg.manualAuth) {
    creds = {
      authorization: cfg.manualAuth,
      sessionKey: cfg.manualSessionKey || cfg.manualAuth,
      userAgent: stored.userAgent || DEFAULT_UA,
      referer: stored.referer || DEFAULT_REFERER,
    };
  } else if (stored.authorization) {
    creds = stored;
  } else {
    const msg = "未找到登录凭证，请开启 MITM 后打开「一汽丰田丰享汇」微信小程序抓取 Token。";
    console.log(`[${SCRIPT_NAME}] ${msg}`);
    notify(cfg, "缺少 Token", msg);
    $done();
    return;
  }

  const headers = buildHeaders(creds);

  try {
    const res = await httpRequest("POST", {
      url: `${BASE_URL}${SIGN_IN_PATH}`,
      headers,
      body: JSON.stringify({}),
      timeout: 20,
    });

    console.log(`[${SCRIPT_NAME}] 签到 HTTP ${res.status}，响应：${shortText(res.body, 300)}`);

    if (res.status === 401 || res.status === 403) {
      notify(
        cfg,
        "Token 已失效",
        `签到返回 HTTP ${res.status}，请重新打开「一汽丰田丰享汇」微信小程序刷新凭证。`
      );
      $done();
      return;
    }

    if (res.status !== 200) {
      notify(cfg, "签到失败", `接口返回 HTTP ${res.status}：${shortText(res.body, 120)}`);
      $done();
      return;
    }

    const json = safeJsonParse(res.body);
    if (!json) {
      notify(cfg, "签到响应异常", `无法解析返回内容：${shortText(res.body, 120)}`);
      $done();
      return;
    }

    const codeNum = Number(json.code);
    const isOk = codeNum === 200 || json.success === true;
    const msg = String(json.message || json.msg || "").trim();
    const reachLimit = Boolean(json.data && json.data.reachLimitTimes);

    if (isOk) {
      const points = await queryPoints(headers);
      const pointsSuffix = points !== null ? `，当前积分：${points}` : "";

      if (reachLimit || ALREADY_SIGNED_RE.test(msg)) {
        const text = `今日已签到${pointsSuffix}`;
        console.log(`[${SCRIPT_NAME}] ${text}`);
        if (cfg.notifyOnAlreadySigned) {
          notify(cfg, "今日已签到", text);
        }
      } else {
        const text = `${msg || "签到成功"}${pointsSuffix}`;
        console.log(`[${SCRIPT_NAME}] ${text}`);
        notify(cfg, "签到成功", text);
      }
      $done();
      return;
    }

    if (ALREADY_SIGNED_RE.test(msg)) {
      const points = await queryPoints(headers);
      const pointsSuffix = points !== null ? `，当前积分：${points}` : "";
      const text = `${msg || "今日已签到"}${pointsSuffix}`;
      console.log(`[${SCRIPT_NAME}] ${text}`);
      if (cfg.notifyOnAlreadySigned) {
        notify(cfg, "今日已签到", text);
      }
      $done();
      return;
    }

    if (TOKEN_EXPIRED_RE.test(msg)) {
      notify(
        cfg,
        "Token 已失效",
        `${msg || "登录状态已过期"}，请重新打开「一汽丰田丰享汇」微信小程序刷新凭证。`
      );
      $done();
      return;
    }

    notify(cfg, "签到失败", `${msg || shortText(json, 120)} (code=${json.code})`);
    $done();
  } catch (err) {
    console.log(`[${SCRIPT_NAME}] 请求异常：${err}`);
    notify(cfg, "签到请求失败", String(err));
    $done();
  }
}

const config = parseArgs(typeof $argument !== "undefined" ? $argument : "");
if (config.mode === "capture") {
  handleCapture(config);
} else {
  handleAutoCheckin(config);
}