import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { NavBar } from "../components/NavBar"; // 🟢 1. 引入 NavBar 元件

export const metadata: Metadata = {
  title: "Neon Motors Marketplace",
  description: "Cyberpunk Web3 Car Marketplace",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* 字體設定 */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Space+Grotesk:wght@300;400;500;700&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/icon?family=Material+Icons+Round" rel="stylesheet" />
      </head>
      <body>
        <Providers>
          {/* 🟢 2. 在這裡放入 NavBar */}
          <NavBar />
          
          {/* 🟢 3. 加上 pt-24 (padding-top) 避免內容被固定的 NavBar 擋住 */}
          <div className="pt-24 min-h-screen">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}