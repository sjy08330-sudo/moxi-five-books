# 墨戏五卷书

面向中文网络小说创作的 Next.js 商业 MVP。应用包含水墨创作台、AI 随机设定、逐章流式生成、作品书库、收藏偏好、三种阅读字体、TXT/Markdown 导出、每日额度和预留的合规来源接入层。

## 本地运行

要求 Node.js 20.9 或更高版本。

1. 复制 `.env.example` 为 `.env.local`，填入自己的环境变量。
2. 在 Neon 数据库执行 `db/migrations/0001_initial.sql`。
3. 执行 `npm install`，再执行 `npm run dev`。
4. 打开 `http://localhost:3000/studio`。

开发演示可设置 `NEXT_PUBLIC_DEMO_MODE=true`；生产环境始终要求登录。曾粘贴到聊天或日志中的 DeepSeek Key 必须撤销后重新创建，项目不会保存或使用旧 Key。

## 环境变量

- `DEEPSEEK_API_KEY`：仅服务端读取。
- `DEEPSEEK_BASE_URL`：默认 `https://api.deepseek.com`。
- `DEEPSEEK_MODEL`：默认 `deepseek-v4-flash`。
- `DATABASE_URL`、`NEON_AUTH_BASE_URL`、`NEON_AUTH_COOKIE_SECRET`：Neon 数据库与 Auth。
- `NEXT_PUBLIC_POSTHOG_KEY`、`NEXT_PUBLIC_POSTHOG_HOST`：匿名产品事件。
- `NEXT_PUBLIC_SENTRY_DSN`、`SENTRY_AUTH_TOKEN`、`SENTRY_ORG`、`SENTRY_PROJECT`：错误监控与 sourcemap 上传。
- `ENABLE_SOURCE_IMPORT`：默认关闭；仅用于未来授权来源接入。

## 验证命令

```text
npm run lint
npm test
npm run test:neon
npm run build
npm run test:e2e
```

`test:neon` 使用固定测试用户验证真实数据库事务，并在结束时自动清理测试数据。端到端测试使用系统 Chrome；需要先在 `127.0.0.1:3100` 启动开发服务器。

## Vercel 发布

将仓库导入 Vercel，添加 `.env.example` 中除演示开关外的生产变量，保持 `ENABLE_SOURCE_IMPORT=false`，然后使用默认 Next.js 构建设置发布。发布前还需在 Neon Auth 配置生产域名、专用 OTP 邮件服务与允许的回调地址，并完成真实邮箱验证码验收。

## 内容与隐私边界

素材只转化为私有、抽象的风格特征，不在生产库保存原文，也不提供指定作者的一比一仿写。来源接入层要求域名白名单、授权状态和站点规则校验；网页可免费阅读不等同于允许抓取或商用。PostHog 与 Sentry 的清洗逻辑不发送提示词、正文、邮箱、Cookie 或密钥。
