"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUserAuth } from "../hooks/useUserAuth";
import { useState } from "react";

export function NavBar() {
  const { user, login, logout } = useUserAuth();
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);

  // 處理複製地址功能
  const handleCopy = () => {
    if (user?.address) {
      navigator.clipboard.writeText(user.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // 檢查連結是否啟用 (Active State)
  const isActive = (path: string) => pathname === path;

  return (
    <nav className="fixed top-0 w-full z-50 bg-[#050b14]/90 backdrop-blur-md border-b border-[#112233]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          
          {/* 左側：Logo + 導航選單 */}
          <div className="flex items-center gap-8">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 group">
              <span className="material-icons-round text-neon-cyan text-3xl group-hover:drop-shadow-[0_0_8px_rgba(0,229,255,0.8)] transition-all">
                sports_esports
              </span>
              <span className="font-display text-xl text-white tracking-widest group-hover:text-neon-cyan transition-colors">
                SUI<span className="text-retro-blue">CAR</span>
              </span>
            </Link>

            {/* 選單連結 */}
            <div className="hidden md:flex items-center gap-6">
              <Link 
                href="/market" 
                className={`font-display text-xs tracking-wider transition-colors hover:text-neon-cyan ${isActive('/market') ? 'text-neon-cyan drop-shadow-[0_0_5px_rgba(0,229,255,0.5)]' : 'text-gray-400'}`}
              >
                車輛市場
              </Link>
              <Link 
                href="/partners" 
                className={`font-display text-xs tracking-wider transition-colors hover:text-neon-cyan ${isActive('/partners') ? 'text-neon-cyan drop-shadow-[0_0_5px_rgba(0,229,255,0.5)]' : 'text-gray-400'}`}
              >
                合作夥伴
              </Link>
            </div>
          </div>

          {/* 右側：登入狀態控制 */}
          <div className="flex items-center gap-4">
            {user ? (
              // 🟢 已登入狀態
              <>
                {/* 我的車庫按鈕 */}
                <Link href="/">
                  <button className="hidden md:flex items-center gap-2 px-4 py-2 bg-[#112233] hover:bg-[#1a334d] border border-retro-blue/30 rounded-lg text-xs font-display text-white transition-all hover:border-retro-blue hover:shadow-[0_0_10px_rgba(41,182,246,0.3)]">
                    <span className="material-icons-round text-sm">garage</span>
                    我的車庫
                  </button>
                </Link>

                {/* 地址顯示 + 複製功能 */}
                <div className="flex items-center gap-2 px-3 py-2 bg-black border border-[#112233] rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                  <span className="font-mono text-xs text-retro-blue truncate max-w-[100px] md:max-w-[140px]">
                    {user.address}
                  </span>
                  <button 
                    onClick={handleCopy}
                    className="ml-1 text-gray-500 hover:text-white transition-colors"
                    title="Copy Address"
                  >
                    <span className="material-icons-round text-sm">
                      {copied ? "check" : "content_copy"}
                    </span>
                  </button>
                </div>

                {/* 登出按鈕 */}
                <button 
                  onClick={logout}
                  className="p-2 text-red-400 hover:text-red-200 hover:bg-red-900/20 rounded-lg transition-all"
                  title="Logout"
                >
                  <span className="material-icons-round text-xl">logout</span>
                </button>
              </>
            ) : (
              // 🔴 未登入狀態
              <button 
                onClick={() => login()} // 假設 login 是一個函數，如果不帶參數請改成 onClick={login}
                className="px-6 py-2 bg-neon-cyan/10 hover:bg-neon-cyan text-neon-cyan hover:text-black border border-neon-cyan rounded font-display text-xs tracking-wider transition-all duration-300 shadow-[0_0_10px_rgba(0,229,255,0.2)] hover:shadow-[0_0_20px_rgba(0,229,255,0.6)]"
              >
                CONNECT WALLET
              </button>
            )}
          </div>

        </div>
      </div>
    </nav>
  );
}