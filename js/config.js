/*
 * 墨戏·五卷书 — 运行配置
 *
 * 安全提示（重要）：
 * 本配置为「前端直连」模式，密钥会随页面分发到浏览器，仅适用于个人演示 / 本地使用。
 * 商业部署时必须将密钥后移至服务端代理（Node/云函数等），由服务端转发 DeepSeek API，
 * 否则密钥一旦泄露可能被他人盗用额度。详见页脚说明。
 */
const CONFIG = {
  // DeepSeek 官方 API
  BASE_URL: 'https://api.deepseek.com',
  ENDPOINT: '/chat/completions',
  MODEL: 'deepseek-v4-flash',
  API_KEY: 'sk-bfc09a25e6cb45c4b2f826fa169f8527',
  STREAM: true,
  // 基础生成参数（可按篇幅/基调在 app.js 中调整）
  TEMPERATURE: 0.9,
  // 网络与重试（V4 Flash 为推理模型，首字延迟较长，超时放宽）
  TIMEOUT_MS: 300000,
  MAX_RETRY: 2,

  // 每日生成限额（按登录用户计，跨天自动重置）
  //   dailyFree     — 每人每天免费生成篇数
  //   dailyWithPwd  — 英文+数字密码解锁后的每日上限（含免费额度）
  //   pwdMixed      — 英文+数字密码（解锁至 dailyWithPwd 篇/天）
  //   pwdChinese    — 纯中文密码（解锁为无限生成）
  // 说明：此机制为前端演示版（localStorage 记录），可被懂技术的用户绕过；
  //       生产环境应将配额与密码校验放到服务端。
  QUOTA: {
    dailyFree: 3,
    dailyWithPwd: 5,
    pwdMixed: 'YMYC10086',
    pwdChinese: '两颗心最爱看小说'
  }
};
