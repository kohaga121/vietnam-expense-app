import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vietnam Trip Expenses 🇻🇳 | บันทึกรายจ่ายเที่ยวเวียดนาม",
  description:
    "เว็บแอปบันทึกรายจ่ายเที่ยวเวียดนาม เชื่อมต่อ Telegram แปลง VND ↔ THB สรุปรายวันและงบคงเหลืออัตโนมัติ",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#C8322B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-[#FAF7F2] text-stone-900 min-h-dvh">
        {children}
      </body>
    </html>
  );
}
