"use client";

import { useUserAuth } from "../hooks/useUserAuth";
import { ConnectButton } from "@mysten/dapp-kit";
import { useState } from "react";

export function LoginSection() {
  const { user, login, logout, isLoading } = useUserAuth();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (user?.address) {
      await navigator.clipboard.writeText(user.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-400">
        <div className="spinner w-4 h-4"></div>
        <span>載入中...</span>
      </div>
    );
  }

  // 1. zkLogin 登入狀態
  if (user?.type === "zklogin") {
    return (
      <div className="flex items-center gap-3">
        <div className="hidden sm:flex items-center gap-3 bg-white/80 backdrop-blur-sm px-4 py-2 rounded-xl border border-gray-200 shadow-sm">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
            <span className="text-white text-xs font-bold">G</span>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500 font-medium">Google 帳號</p>
            <button 
              onClick={handleCopy}
              className="group flex items-center gap-2 text-sm font-semibold text-gray-800 hover:text-blue-600 transition-colors"
              title={user.address}
            >
              <span className="font-mono text-xs">
                {user.address.slice(0, 6)}...{user.address.slice(-4)}
              </span>
              {copied ? (
                <span className="text-xs text-green-600 font-medium bg-green-100 px-2 py-0.5 rounded-full">✓ 已複製</span>
              ) : (
                <svg className="w-4 h-4 text-gray-400 group-hover:text-blue-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
                </svg>
              )}
            </button>
          </div>
        </div>
        
        {/* Mobile view */}
        <div className="sm:hidden flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
            <span className="text-white text-xs font-bold">G</span>
          </div>
          <button 
            onClick={handleCopy}
            className="text-xs font-mono text-gray-700 font-semibold"
            title={user.address}
          >
            {copied ? "✓" : user.address.slice(0, 4)}...
          </button>
        </div>

        <button 
          onClick={logout} 
          className="px-4 py-2 bg-red-50 text-red-600 rounded-lg text-sm font-semibold hover:bg-red-100 transition-all duration-200 border border-red-200 shadow-sm hover:shadow-md"
        >
          登出
        </button>
      </div>
    );
  }

  // 2. 傳統錢包狀態 (Sui Wallet)
  if (user?.type === "wallet") {
    return (
      <div className="[&_button]:bg-gradient-to-r [&_button]:from-blue-500 [&_button]:to-blue-600 [&_button]:text-white [&_button]:px-4 [&_button]:py-2 [&_button]:rounded-lg [&_button]:font-semibold [&_button]:shadow-md [&_button]:hover:shadow-lg [&_button]:transition-all">
        <ConnectButton />
      </div>
    );
  }

  // 3. 未登入
  return (
    <div className="flex items-center gap-3">
      <button 
        onClick={login} 
        className="flex items-center gap-2 bg-white text-gray-700 border-2 border-gray-200 px-4 py-2 rounded-lg font-semibold hover:bg-gray-50 hover:border-blue-300 transition-all duration-200 shadow-sm hover:shadow-md"
      >
        <img src="https://www.svgrepo.com/show/475656/google-color.svg" className="w-5 h-5" alt="Google" />
        <span className="hidden sm:inline">Google 登入</span>
        <span className="sm:hidden">登入</span>
      </button>
      
      <span className="hidden sm:inline text-gray-400 text-sm font-medium">或</span>
      
      <div className="[&_button]:bg-gradient-to-r [&_button]:from-purple-500 [&_button]:to-blue-500 [&_button]:text-white [&_button]:px-4 [&_button]:py-2 [&_button]:rounded-lg [&_button]:font-semibold [&_button]:shadow-md [&_button]:hover:shadow-lg [&_button]:transition-all">
        <ConnectButton connectText="錢包" />
      </div>
    </div>
  );
}