"use client";

import { ConnectButton } from "@mysten/dapp-kit";
import { MintCar } from "../components/MintCar";
import { MyCars } from "../components/MyCars";
import { LoginSection } from "../components/LoginSection";
import Link from "next/link";
import { useCapabilities } from "../hooks/useCapabilities";

export default function Home() {
  const { isAdmin, isService, isInsurance } = useCapabilities();

  return (
    <main className="min-h-screen bg-grassdient-to-br from-slate-50 via-blue-50/30 to-purple-50/20">
      {/* Modern Header with Glass Effect */}
      <header className="glass sticky top-0 z-50 border-b border-gray-200/50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex justify-between items-center">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-all duration-300 group-hover:scale-105">
                <span className="text-white text-xl font-bold">🚗</span>
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 bg-clip-text text-transparent hidden sm:block">
                CarPassport
              </span>
            </Link>
            
            {/* Desktop Navigation */}
            <nav className="hidden lg:flex gap-2 text-sm font-medium">
              <Link 
                href="/" 
                className="px-4 py-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-lg shadow-md hover:shadow-lg transition-all duration-200 font-semibold"
              >
                我的車庫
              </Link>
              <Link 
                href="/market" 
                className="px-4 py-2 text-gray-700 hover:bg-white/60 rounded-lg transition-all duration-200 font-medium"
              >
                二手車市場
              </Link>
              <Link 
                href="/partners" 
                className="px-4 py-2 text-gray-700 hover:bg-white/60 rounded-lg transition-all duration-200 font-medium"
              >
                合作夥伴
              </Link>

              {/* Role-specific links */}
              {isService && (
                <Link 
                  href="/service" 
                  className="px-4 py-2 text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-all duration-200 font-medium flex items-center gap-2"
                >
                  <span>🔧</span>
                  <span>保養廠</span>
                </Link>
              )}
              
              {isInsurance && (
                <Link 
                  href="/insurance" 
                  className="px-4 py-2 text-green-700 bg-green-50 hover:bg-green-100 rounded-lg transition-all duration-200 font-medium flex items-center gap-2"
                >
                  <span>🛡️</span>
                  <span>保險公司</span>
                </Link>
              )}

              {isAdmin && (
                <Link 
                  href="/admin" 
                  className="px-4 py-2 text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg transition-all duration-200 font-medium flex items-center gap-2"
                >
                  <span>👮</span>
                  <span>管理員</span>
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <LoginSection />
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      <div className="lg:hidden bg-white/80 backdrop-blur-sm border-b border-gray-200 sticky top-20 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            <Link 
              href="/market" 
              className="px-4 py-2 bg-white border-2 border-gray-200 rounded-full text-sm font-medium whitespace-nowrap hover:border-blue-500 hover:text-blue-600 transition-all duration-200 shadow-sm"
            >
              🏪 市場
            </Link>
            {isService && (
              <Link 
                href="/service" 
                className="px-4 py-2 bg-blue-50 text-blue-700 rounded-full text-sm font-medium whitespace-nowrap border-2 border-blue-200 hover:bg-blue-100 transition-all duration-200"
              >
                🔧 保養
              </Link>
            )}
            {isInsurance && (
              <Link 
                href="/insurance" 
                className="px-4 py-2 bg-green-50 text-green-700 rounded-full text-sm font-medium whitespace-nowrap border-2 border-green-200 hover:bg-green-100 transition-all duration-200"
              >
                🛡️ 保險
              </Link>
            )}
            {isAdmin && (
              <Link 
                href="/admin" 
                className="px-4 py-2 bg-purple-50 text-purple-700 rounded-full text-sm font-medium whitespace-nowrap border-2 border-purple-200 hover:bg-purple-100 transition-all duration-200"
              >
                👮 管理
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        {/* Hero Section (only on first visit or when no cars) */}
        
        {/* Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 animate-fade-in">
          {/* Left Sidebar - Mint Car */}
          <div className="lg:col-span-4 order-2 lg:order-1">
            <div className="sticky top-28">
              <MintCar />
            </div>
          </div>
          
          {/* Right Content - My Cars */}
          <div className="lg:col-span-8 order-1 lg:order-2">
            <MyCars />
          </div>
        </div>
      </div>
    </main>
  );
}