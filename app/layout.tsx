import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "手影教学 Demo",
  description: "Hand gesture shadow puppet feasibility demo",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh">
      <body>{children}</body>
    </html>
  );
}
