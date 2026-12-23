/*
 * 米游社 · 原神（国服 hk4e_cn）每日自动签到脚本（Surge 版）
 *
 * 功能说明：
 * 1. 自动抓取 api-takumi.mihoyo.com 请求头中的 Cookie（支持手动参数覆盖）
 * 2. 仅在核心登录凭据实际变化时推送抓取成功通知，并带 5 分钟防刷屏冷却
 * 3. 自动获取绑定的国服原神角色（兼容官服 cn_gf01 与 B服 cn_qd01）
 * 4. 查询本月签到状态（info）与奖励列表（home），签到成功后精确展示今日奖励名称与数量
 * 5. 显式识别人机滑块验证（is_risk / gt / risk_code: 375 / retcode: 1034）与 Cookie 失效（-100）
 *
 * 参数顺序（与 .sgmodule 中 argument= 一致）：
 * [0] 保留/占位（如 "genshin"）
 * [1] 开启通知（true / false）
 * [2] 已签到也通知（true / false）
 * [3] 签到执行时间（Cron 表达式，仅用于展示/记录）
 * [4] 手动 Cookie（留空或保留默认占位文字时使用自动抓取的 Cookie）
 *
 * 接口参考：Womsxd/MihoyoBBSTools（act_id=e202311201442471，event/luna 接口）
 * 纯 Surge JS，无外部依赖，内置 MD5 实现。
 */

const CONFIG = {
  NAME: "米游社原神签到",
  ACT_ID: "e202311201442471",
  GAME_BIZ: "hk4e_cn",
  APP_VERSION: "2.67.1",
  CLIENT_TYPE: "5",
  // 与 APP_VERSION 2.67.1 对应的 LK2 (Web) Salt（来源：Womsxd/MihoyoBBSTools / Fenlyin/mihoyo）
  SALT_WEB: "LyD1rXqMv2GJhnwdvCBjFOKGiKuLY3aO",
  ORIGIN: "https://act.mihoyo.com",
  REFERER: "https://act.mihoyo.com/",
  USER_AGENT:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) miHoYoBBS/2.67.1",
  URL_ROLES:
    "https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie?game_biz=hk4e_cn",
  URL_HOME: "https://api-takumi.mihoyo.com/event/luna/home",
  URL_INFO: "https://api-takumi.mihoyo.com/event/luna/info",
  URL_SIGN: "https://api-takumi.mihoyo.com/event/luna/sign",
  STORAGE_COOKIE: "genshin_mihoyo_cookie",
  STORAGE_COOKIE_FP: "genshin_mihoyo_cookie_fp",
  STORAGE_LAST_NOTIFY: "genshin_mihoyo_capture_last_notify",
  STORAGE_DEVICE_ID: "genshin_mihoyo_device_id",
  NOTIFY_COOLDOWN_MS: 5 * 60 * 1000,
  REQUEST_TIMEOUT_MS: 15000,
};

const CORE_COOKIE_KEYS = [
  "cookie_token_v2",
  "cookie_token",
  "ltoken_v2",
  "ltoken",
  "ltuid_v2",
  "ltuid",
  "account_id_v2",
  "account_id",
];

const LOGIN_TOKEN_KEYS = [
  "cookie_token_v2",
  "cookie_token",
  "ltoken_v2",
  "ltoken",
];

// ============ 纯 JS MD5 实现（零外部依赖，兼容 Surge JS） ============

function md5(input) {
  const str = utf8Encode(String(input));
  const x = convertToWordArray(str);
  let a = 0x67452301;
  let b = 0xefcdab89;
  let c = 0x98badcfe;
  let d = 0x10325476;

  const S11 = 7, S12 = 12, S13 = 17, S14 = 22;
  const S21 = 5, S22 = 9, S23 = 14, S24 = 20;
  const S31 = 4, S32 = 11, S33 = 16, S34 = 23;
  const S41 = 6, S42 = 10, S43 = 15, S44 = 21;

  for (let k = 0; k < x.length; k += 16) {
    const AA = a, BB = b, CC = c, DD = d;

    a = ff(a, b, c, d, x[k + 0], S11, 0xd76aa478);
    d = ff(d, a, b, c, x[k + 1], S12, 0xe8c7b756);
    c = ff(c, d, a, b, x[k + 2], S13, 0x242070db);
    b = ff(b, c, d, a, x[k + 3], S14, 0xc1bdceee);
    a = ff(a, b, c, d, x[k + 4], S11, 0xf57c0faf);
    d = ff(d, a, b, c, x[k + 5], S12, 0x4787c62a);
    c = ff(c, d, a, b, x[k + 6], S13, 0xa8304613);
    b = ff(b, c, d, a, x[k + 7], S14, 0xfd469501);
    a = ff(a, b, c, d, x[k + 8], S11, 0x698098d8);
    d = ff(d, a, b, c, x[k + 9], S12, 0x8b44f7af);
    c = ff(c, d, a, b, x[k + 10], S13, 0xffff5bb1);
    b = ff(b, c, d, a, x[k + 11], S14, 0x895cd7be);
    a = ff(a, b, c, d, x[k + 12], S11, 0x6b901122);
    d = ff(d, a, b, c, x[k + 13], S12, 0xfd987193);
    c = ff(c, d, a, b, x[k + 14], S13, 0xa679438e);
    b = ff(b, c, d, a, x[k + 15], S14, 0x49b40821);

    a = gg(a, b, c, d, x[k + 1], S21, 0xf61e2562);
    d = gg(d, a, b, c, x[k + 6], S22, 0xc040b340);
    c = gg(c, d, a, b, x[k + 11], S23, 0x265e5a51);
    b = gg(b, c, d, a, x[k + 0], S24, 0xe9b6c7aa);
    a = gg(a, b, c, d, x[k + 5], S21, 0xd62f105d);
    d = gg(d, a, b, c, x[k + 10], S22, 0x02441453);
    c = gg(c, d, a, b, x[k + 15], S23, 0xd8a1e681);
    b = gg(b, c, d, a, x[k + 4], S24, 0xe7d3fbc8);
    a = gg(a, b, c, d, x[k + 9], S21, 0x21e1cde6);
    d = gg(d, a, b, c, x[k + 14], S22, 0xc33707d6);
    c = gg(c, d, a, b, x[k + 3], S23, 0xf4d50d87);
    b = gg(b, c, d, a, x[k + 8], S24, 0x455a14ed);
    a = gg(a, b, c, d, x[k + 13], S21, 0xa9e3e905);
    d = gg(d, a, b, c, x[k + 2], S22, 0xfcefa3f8);
    c = gg(c, d, a, b, x[k + 7], S23, 0x676f02d9);
    b = gg(b, c, d, a, x[k + 12], S24, 0x8d2a4c8a);

    a = hh(a, b, c, d, x[k + 5], S31, 0xfffa3942);
    d = hh(d, a, b, c, x[k + 8], S32, 0x8771f681);
    c = hh(c, d, a, b, x[k + 11], S33, 0x6d9d6122);
    b = hh(b, c, d, a, x[k + 14], S34, 0xfde5380c);
    a = hh(a, b, c, d, x[k + 1], S31, 0xa4beea44);
    d = hh(d, a, b, c, x[k + 4], S32, 0x4bdecfa9);
    c = hh(c, d, a, b, x[k + 7], S33, 0xf6bb4b60);
    b = hh(b, c, d, a, x[k + 10], S34, 0xbebfbc70);
    a = hh(a, b, c, d, x[k + 13], S31, 0x289b7ec6);
    d = hh(d, a, b, c, x[k + 0], S32, 0xeaa127fa);
    c = hh(c, d, a, b, x[k + 3], S33, 0xd4ef3085);
    b = hh(b, c, d, a, x[k + 6], S34, 0x04881d05);
    a = hh(a, b, c, d, x[k + 9], S31, 0xd9d4d039);
    d = hh(d, a, b, c, x[k + 12], S32, 0xe6db99e5);
    c = hh(c, d, a, b, x[k + 15], S33, 0x1fa27cf8);
    b = hh(b, c, d, a, x[k + 2], S34, 0xc4ac5665);

    a = ii(a, b, c, d, x[k + 0], S41, 0xf4292244);
    d = ii(d, a, b, c, x[k + 7], S42, 0x432aff97);
    c = ii(c, d, a, b, x[k + 14], S43, 0xab9423a7);
    b = ii(b, c, d, a, x[k + 5], S44, 0xfc93a039);
    a = ii(a, b, c, d, x[k + 12], S41, 0x655b59c3);
    d = ii(d, a, b, c, x[k + 3], S42, 0x8f0ccc92);
    c = ii(c, d, a, b, x[k + 10], S43, 0xffeff47d);
    b = ii(b, c, d, a, x[k + 1], S44, 0x85845dd1);
    a = ii(a, b, c, d, x[k + 8], S41, 0x6fa87e4f);
    d = ii(d, a, b, c, x[k + 15], S42, 0xfe2ce6e0);
    c = ii(c, d, a, b, x[k + 6], S43, 0xa3014314);
    b = ii(b, c, d, a, x[k + 13], S44, 0x4e0811a1);
    a = ii(a, b, c, d, x[k + 4], S41, 0xf7537e82);
    d = ii(d, a, b, c, x[k + 11], S42, 0xbd3af235);
    c = ii(c, d, a, b, x[k + 2], S43, 0x2ad7d2bb);
    b = ii(b, c, d, a, x[k + 9], S44, 0xeb86d391);

    a = addUnsigned(a, AA);
    b = addUnsigned(b, BB);
    c = addUnsigned(c, CC);
    d = addUnsigned(d, DD);
  }

  return (wordToHex(a) + wordToHex(b) + wordToHex(c) + wordToHex(d)).toLowerCase();
}

function rotateLeft(val, shift) {
  return (val << shift) | (val >>> (32 - shift));
}

function addUnsigned(x, y) {
  const x8 = x & 0x80000000;
  const y8 = y & 0x80000000;
  const x4 = x & 0x40000000;
  const y4 = y & 0x40000000;
  const result = (x & 0x3fffffff) + (y & 0x3fffffff);
  if (x4 & y4) return result ^ 0x80000000 ^ x8 ^ y8;
  if (x4 | y4) {
    if (result & 0x40000000) return result ^ 0xc0000000 ^ x8 ^ y8;
    return result ^ 0x40000000 ^ x8 ^ y8;
  }
  return result ^ x8 ^ y8;
}

function f(x, y, z) { return (x & y) | (~x & z); }
function g(x, y, z) { return (x & z) | (y & ~z); }
function h(x, y, z) { return x ^ y ^ z; }
function iFunc(x, y, z) { return y ^ (x | ~z); }

function ff(a, b, c, d, x, s, ac) {
  a = addUnsigned(a, addUnsigned(addUnsigned(f(b, c, d), x), ac));
  return addUnsigned(rotateLeft(a, s), b);
}
function gg(a, b, c, d, x, s, ac) {
  a = addUnsigned(a, addUnsigned(addUnsigned(g(b, c, d), x), ac));
  return addUnsigned(rotateLeft(a, s), b);
}
function hh(a, b, c, d, x, s, ac) {
  a = addUnsigned(a, addUnsigned(addUnsigned(h(b, c, d), x), ac));
  return addUnsigned(rotateLeft(a, s), b);
}
function ii(a, b, c, d, x, s, ac) {
  a = addUnsigned(a, addUnsigned(addUnsigned(iFunc(b, c, d), x), ac));
  return addUnsigned(rotateLeft(a, s), b);
}

function convertToWordArray(str) {
  const len = str.length;
  const numWordsTemp1 = len + 8;
  const numWordsTemp2 = (numWordsTemp1 - (numWordsTemp1 % 64)) / 64;
  const numWords = (numWordsTemp2 + 1) * 16;
  const wordArray = new Array(numWords - 1).fill(0);
  let bytePos = 0;
  let byteCount = 0;
  while (byteCount < len) {
    const wordCount = (byteCount - (byteCount % 4)) / 4;
    bytePos = (byteCount % 4) * 8;
    wordArray[wordCount] = wordArray[wordCount] | (str.charCodeAt(byteCount) << bytePos);
    byteCount++;
  }
  const wordCount = (byteCount - (byteCount % 4)) / 4;
  bytePos = (byteCount % 4) * 8;
  wordArray[wordCount] = wordArray[wordCount] | (0x80 << bytePos);
  wordArray[numWords - 2] = len << 3;
  wordArray[numWords - 1] = len >>> 29;
  return wordArray;
}

function wordToHex(val) {
  let out = "";
  for (let c = 0; c <= 3; c++) {
    const byte = (val >>> (c * 8)) & 255;
    const temp = "0" + byte.toString(16);
    out += temp.substr(temp.length - 2, 2);
  }
  return out;
}

function utf8Encode(str) {
  str = str.replace(/\r\n/g, "\n");
  let utftext = "";
  for (let n = 0; n < str.length; n++) {
    const c = str.charCodeAt(n);
    if (c < 128) {
      utftext += String.fromCharCode(c);
    } else if (c > 127 && c < 2048) {
      utftext += String.fromCharCode((c >> 6) | 192);
      utftext += String.fromCharCode((c & 63) | 128);
    } else {
      utftext += String.fromCharCode((c >> 12) | 224);
      utftext += String.fromCharCode(((c >> 6) & 63) | 128);
      utftext += String.fromCharCode((c & 63) | 128);
    }
  }
  return utftext;
}

// ============ 通用工具 ============

function parseArgs(rawArg) {
  const parts = String(rawArg || "")
    .split("&")
    .map((s) => s.trim());
  const toBool = (val, fallback) => {
    if (val === undefined || val === "") return fallback;
    const lower = val.toLowerCase();
    if (lower === "false" || lower === "0" || lower === "no" || lower === "off") return false;
    if (lower === "true" || lower === "1" || lower === "yes" || lower === "on") return true;
    return fallback;
  };
  return {
    enableNotify: toBool(parts[1], true),
    notifyWhenSigned: toBool(parts[2], true),
    cronExp: parts[3] || "10 8 * * *",
    manualCookie: cleanManualCookie(parts.slice(4).join("&")),
  };
}

function cleanManualCookie(val) {
  const trimmed = String(val || "").trim();
  if (!trimmed) return "";
  if (/填写|留空|自动抓取|示例|placeholder/i.test(trimmed)) return "";
  return trimmed;
}

function getHeaderCaseInsensitive(headers, name) {
  if (!headers) return "";
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      return String(headers[key] || "");
    }
  }
  return "";
}

function parseCookieMap(cookieStr) {
  const map = {};
  if (!cookieStr) return map;
  const pairs = String(cookieStr).split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key && val) map[key] = val;
  }
  return map;
}

function hasLoginToken(cookieMap) {
  return LOGIN_TOKEN_KEYS.some((k) => Boolean(cookieMap[k]));
}

function getCoreCookieFingerprint(cookieStr) {
  const map = parseCookieMap(cookieStr);
  const parts = [];
  for (const k of CORE_COOKIE_KEYS) {
    if (map[k]) parts.push(`${k}=${map[k]}`);
  }
  return parts.join(";");
}

function randomString(len) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function generateUUID() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16).toUpperCase();
  });
}

function getDeviceId() {
  let id = $persistentStore.read(CONFIG.STORAGE_DEVICE_ID);
  if (!id) {
    id = generateUUID();
    $persistentStore.write(id, CONFIG.STORAGE_DEVICE_ID);
  }
  return id;
}

function getDS() {
  const t = Math.floor(Date.now() / 1000);
  const r = randomString(6);
  const c = md5(`salt=${CONFIG.SALT_WEB}&t=${t}&r=${r}`);
  return `${t},${r},${c}`;
}

function buildHeaders(cookie, extra) {
  return Object.assign(
    {
      Accept: "application/json, text/plain, */*",
      "User-Agent": CONFIG.USER_AGENT,
      Origin: CONFIG.ORIGIN,
      Referer: CONFIG.REFERER,
      "x-rpc-app_version": CONFIG.APP_VERSION,
      "x-rpc-client_type": CONFIG.CLIENT_TYPE,
      "x-rpc-device_id": getDeviceId(),
      "x-rpc-signgame": "hk4e",
      DS: getDS(),
      Cookie: cookie,
    },
    extra || {}
  );
}

function notify(args, subtitle, body) {
  if (!args.enableNotify) {
    console.log(`[静默跳过通知] ${CONFIG.NAME} | ${subtitle} | ${body}`);
    return;
  }
  $notification.post(CONFIG.NAME, subtitle, body);
}

function httpGet(url, headers) {
  return new Promise((resolve, reject) => {
    $httpClient.get(
      { url, headers, timeout: CONFIG.REQUEST_TIMEOUT_MS },
      (error, response, data) => {
        if (error) return reject(new Error(String(error)));
        resolve({ status: response ? response.status : 0, data });
      }
    );
  });
}

function httpPost(url, headers, bodyObj) {
  return new Promise((resolve, reject) => {
    $httpClient.post(
      {
        url,
        headers: Object.assign({ "Content-Type": "application/json;charset=UTF-8" }, headers),
        body: JSON.stringify(bodyObj),
        timeout: CONFIG.REQUEST_TIMEOUT_MS,
      },
      (error, response, data) => {
        if (error) return reject(new Error(String(error)));
        resolve({ status: response ? response.status : 0, data });
      }
    );
  });
}

function parseJsonSafe(raw, label) {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`${label} 返回非 JSON：${String(raw || "").slice(0, 120)}`);
  }
}

function isRiskChallenge(resp) {
  if (!resp || typeof resp !== "object") return false;
  if (resp.retcode === 1034 || resp.retcode === 375) return true;
  const data = resp.data;
  if (!data || typeof data !== "object") return false;
  if (data.is_risk === true) return true;
  if (data.risk_code === 375) return true;
  if (data.gt && String(data.gt).trim() !== "") return true;
  if (data.challenge && String(data.challenge).trim() !== "") return true;
  return false;
}

function regionDisplayName(region) {
  if (region === "cn_gf01") return "官服";
  if (region === "cn_qd01") return "B服";
  return region || "国服";
}

function getAwardText(homeData, totalSignDay) {
  const awards = homeData && Array.isArray(homeData.awards) ? homeData.awards : [];
  if (!awards.length || !totalSignDay || totalSignDay < 1) return "";
  const award = awards[totalSignDay - 1];
  if (!award) return "";
  const name = award.name || "奖励";
  const cnt = award.cnt !== undefined && award.cnt !== null ? award.cnt : "";
  return cnt !== "" ? `${name} x${cnt}` : name;
}

// ============ Cookie 自动抓取逻辑 ============

function handleCookieCapture(args) {
  const reqHeaders = ($request && $request.headers) || {};
  const cookie = getHeaderCaseInsensitive(reqHeaders, "Cookie");
  if (!cookie) {
    $done({});
    return;
  }

  const cookieMap = parseCookieMap(cookie);
  if (!hasLoginToken(cookieMap)) {
    $done({});
    return;
  }

  const deviceId = getHeaderCaseInsensitive(reqHeaders, "x-rpc-device_id");
  if (deviceId) {
    $persistentStore.write(deviceId, CONFIG.STORAGE_DEVICE_ID);
  }

  const newFp = getCoreCookieFingerprint(cookie);
  const oldFp = $persistentStore.read(CONFIG.STORAGE_COOKIE_FP) || "";
  const now = Date.now();
  const lastNotify = Number($persistentStore.read(CONFIG.STORAGE_LAST_NOTIFY) || 0);

  $persistentStore.write(cookie, CONFIG.STORAGE_COOKIE);

  if (newFp !== oldFp) {
    $persistentStore.write(newFp, CONFIG.STORAGE_COOKIE_FP);
    if (now - lastNotify >= CONFIG.NOTIFY_COOLDOWN_MS) {
      $persistentStore.write(String(now), CONFIG.STORAGE_LAST_NOTIFY);
      const uid = cookieMap.ltuid_v2 || cookieMap.ltuid || cookieMap.account_id_v2 || cookieMap.account_id || "";
      const tip = uid ? `已更新米游社账号（ID: ${uid}）的签到 Cookie` : "已更新米游社签到 Cookie";
      notify(args, "Cookie 抓取成功", tip);
    } else {
      console.log(`[Cookie 已更新，但处于 5 分钟通知冷却期内]`);
    }
  } else {
    console.log(`[Cookie 未变化，忽略重复通知]`);
  }

  $done({});
}

// ============ 每日签到主流程 ============

async function handleCheckin(args) {
  const cookie = args.manualCookie || $persistentStore.read(CONFIG.STORAGE_COOKIE) || "";
  if (!cookie) {
    notify(args, "未检测到 Cookie", "请先打开米游社 → 原神签到页面，或在模块参数中填写手动 Cookie");
    $done();
    return;
  }

  if (args.manualCookie) {
    console.log("[使用模块参数中的手动 Cookie]");
  }

  // 1. 获取国服原神绑定角色
  const rolesRes = await httpGet(CONFIG.URL_ROLES, buildHeaders(cookie));
  const rolesJson = parseJsonSafe(rolesRes.data, "获取角色列表");
  console.log(`[roles] retcode=${rolesJson.retcode} message=${rolesJson.message}`);

  if (rolesJson.retcode === -100) {
    notify(args, "Cookie 已失效", "请重新打开米游社原神签到页面以刷新登录态");
    $done();
    return;
  }
  if (rolesJson.retcode !== 0) {
    notify(args, "获取角色失败", rolesJson.message || `错误码：${rolesJson.retcode}`);
    $done();
    return;
  }

  const allRoles = (rolesJson.data && rolesJson.data.list) || [];
  const roles = allRoles.filter(
    (r) => r && (r.game_biz === CONFIG.GAME_BIZ || r.region === "cn_gf01" || r.region === "cn_qd01")
  );
  if (!roles.length) {
    notify(args, "未找到国服原神角色", "当前米游社账号未绑定国服（官服/B服）原神角色，已跳过签到");
    $done();
    return;
  }

  // 2. 获取本月奖励列表（home）
  let homeData = null;
  try {
    const homeUrl = `${CONFIG.URL_HOME}?lang=zh-cn&act_id=${CONFIG.ACT_ID}`;
    const homeRes = await httpGet(homeUrl, buildHeaders(cookie));
    const homeJson = parseJsonSafe(homeRes.data, "获取奖励列表");
    if (homeJson.retcode === 0 && homeJson.data) {
      homeData = homeJson.data;
    } else {
      console.log(`[home] 获取奖励列表非 0: retcode=${homeJson.retcode} message=${homeJson.message}`);
    }
  } catch (e) {
    console.log(`[home] 获取奖励列表失败（继续签到）: ${e.message}`);
  }

  // 3. 遍历每个绑定角色执行签到
  const messages = [];
  let hasActionOrAlert = false;
  let hasRisk = false;
  let hasExpired = false;

  for (const role of roles) {
    const region = role.region;
    const uid = role.game_uid;
    const nickname = role.nickname || uid;
    const serverLabel = regionDisplayName(region);
    const prefix = roles.length > 1 ? `[${serverLabel} ${nickname}] ` : "";

    const infoUrl = `${CONFIG.URL_INFO}?lang=zh-cn&act_id=${CONFIG.ACT_ID}&region=${encodeURIComponent(
      region
    )}&uid=${encodeURIComponent(uid)}`;
    const infoRes = await httpGet(infoUrl, buildHeaders(cookie));
    const infoJson = parseJsonSafe(infoRes.data, "查询签到状态");
    console.log(`[info:${uid}] ${JSON.stringify(infoJson)}`);

    if (infoJson.retcode === -100) {
      hasExpired = true;
      hasActionOrAlert = true;
      messages.push(`${prefix}Cookie 已失效，请重新打开米游社原神签到页刷新`);
      break;
    }
    if (infoJson.retcode !== 0 || !infoJson.data) {
      hasActionOrAlert = true;
      messages.push(`${prefix}查询状态失败：${infoJson.message || infoJson.retcode}`);
      continue;
    }

    const totalSignDay = Number(infoJson.data.total_sign_day || 0);
    if (infoJson.data.is_sign) {
      const awardText = getAwardText(homeData, totalSignDay);
      const tail = awardText ? `（本月第 ${totalSignDay} 天，今日：${awardText}）` : `（本月第 ${totalSignDay} 天）`;
      messages.push(`${prefix}今日已签到${tail}`);
      continue;
    }

    // 发起签到
    const signRes = await httpPost(CONFIG.URL_SIGN, buildHeaders(cookie), {
      act_id: CONFIG.ACT_ID,
      region,
      uid,
      lang: "zh-cn",
    });
    const signJson = parseJsonSafe(signRes.data, "执行签到");
    console.log(`[sign:${uid}] ${JSON.stringify(signJson)}`);

    if (isRiskChallenge(signJson)) {
      hasRisk = true;
      hasActionOrAlert = true;
      const riskCode = (signJson.data && signJson.data.risk_code) || signJson.retcode;
      messages.push(
        `${prefix}触发人机滑块验证（代码 ${riskCode}），请手动打开米游社原神签到页面完成验证`
      );
      continue;
    }

    if (signJson.retcode === -100) {
      hasExpired = true;
      hasActionOrAlert = true;
      messages.push(`${prefix}Cookie 已失效，请重新打开米游社原神签到页刷新`);
      break;
    }

    if (signJson.retcode === -5003) {
      const awardText = getAwardText(homeData, totalSignDay);
      const tail = awardText ? `（本月第 ${totalSignDay} 天，今日：${awardText}）` : `（本月第 ${totalSignDay} 天）`;
      messages.push(`${prefix}今日已签到${tail}`);
      continue;
    }

    if (signJson.retcode === 0) {
      hasActionOrAlert = true;
      const newDay = totalSignDay + 1;
      const awardText = getAwardText(homeData, newDay);
      if (awardText) {
        messages.push(`${prefix}今日签到成功：${awardText}（本月第 ${newDay} 天）`);
      } else {
        messages.push(`${prefix}今日签到成功（本月第 ${newDay} 天）`);
      }
      continue;
    }

    hasActionOrAlert = true;
    messages.push(`${prefix}签到失败：${signJson.message || `错误码 ${signJson.retcode}`}`);
  }

  let subtitle = "签到结果";
  if (hasExpired) subtitle = "Cookie 已失效";
  else if (hasRisk) subtitle = "需要人机验证";
  else if (hasActionOrAlert) subtitle = "签到完成";
  else subtitle = "今日已签到";

  if (!hasActionOrAlert && !args.notifyWhenSigned) {
    console.log(`[今日已签到，按配置跳过通知] ${messages.join("；")}`);
  } else {
    notify(args, subtitle, messages.join("\n"));
  }

  $done();
}

// ============ 入口 ============

(async () => {
  const args = parseArgs(typeof $argument !== "undefined" ? $argument : "");
  try {
    if (typeof $request !== "undefined") {
      handleCookieCapture(args);
    } else {
      await handleCheckin(args);
    }
  } catch (err) {
    console.log(`[异常] ${err && err.stack ? err.stack : err}`);
    notify(args, "执行异常", String(err && err.message ? err.message : err));
    $done(typeof $request !== "undefined" ? {} : undefined);
  }
})();
