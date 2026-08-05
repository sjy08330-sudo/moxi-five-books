import type { Metadata } from "next";
import "@fontsource/lxgw-wenkai-tc/400.css";
import "@fontsource/noto-serif-sc/400.css";
import "@fontsource/noto-serif-sc/500.css";
import "@fontsource/noto-serif-sc/600.css";
import "@fontsource/noto-serif-sc/700.css";
import "./globals.css";
import { PostHogProvider } from "@/components/posthog-provider";

export const metadata: Metadata = {
  title: "墨戏五卷书｜AI 小说创作台",
  description: "从偏好、人物与章法出发，写一卷只属于你的故事。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body><PostHogProvider>{children}</PostHogProvider></body>
    </html>
  );
}
