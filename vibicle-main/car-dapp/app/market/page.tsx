"use client";

import React from "react";
import Link from "next/link"; // 🟢 引入 Link 元件

export default function MarketPage() {
  return (
    <main className="min-h-screen bg-[#050b14] text-white font-body selection:bg-neon-cyan selection:text-black pb-20 relative">
      
      {/* 背景格線特效 */}
      <div 
        className="fixed inset-0 pointer-events-none z-0 opacity-20"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(41, 182, 246, 0.1) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(41, 182, 246, 0.1) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
          maskImage: 'radial-gradient(circle at center, black 40%, transparent 100%)'
        }}
      ></div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 py-10 flex flex-col gap-8">
        
        {/* 標題區 */}
        <div className="flex flex-col items-center justify-center pb-6">
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl text-center text-transparent bg-clip-text bg-gradient-to-b from-white to-retro-blue drop-shadow-[0_0_10px_rgba(0,229,255,0.5)] mb-2">
             MARKETPLACE
          </h1>
          <div className="h-1 w-24 bg-neon-cyan shadow-[0_0_10px_rgba(0,229,255,0.8)] rounded-full mt-4"></div>
        </div>

        {/* 搜尋與篩選器 (Search Console) - 維持原本設計 */}
        <section className="w-full bg-[#0a161f] border-2 border-[#112233] rounded-xl p-6 shadow-lg relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-neon-cyan"></div>
          <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-neon-cyan"></div>
          <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-neon-cyan"></div>
          <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-neon-cyan"></div>

          <div className="flex flex-col lg:flex-row gap-4 items-end">
            <label className="flex flex-col flex-[2] w-full gap-2">
              <span className="text-xs text-neon-cyan font-bold tracking-widest uppercase ml-1">Vehicle Identifier</span>
              <div className="relative">
                <span className="material-icons-round absolute left-4 top-1/2 -translate-y-1/2 text-retro-blue text-lg">search</span>
                <input 
                  className="w-full rounded-lg border-2 border-[#112233] bg-[#050b14] text-white focus:border-neon-cyan focus:ring-0 focus:shadow-[0_0_5px_rgba(0,229,255,0.5)] placeholder:text-gray-600 h-12 pl-12 pr-4 font-mono text-sm transition-all outline-none" 
                  placeholder="Search Make, Model, or VIN..."
                />
              </div>
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-[3] w-full">
               {/* 簡化範例，這裡省略 select 選單以節省長度，請保留你原本的 select 結構 */}
               <div className="h-12 border-2 border-[#112233] rounded-lg bg-[#050b14] flex items-center px-4 text-gray-500">Price Filter</div>
               <div className="h-12 border-2 border-[#112233] rounded-lg bg-[#050b14] flex items-center px-4 text-gray-500">Year Filter</div>
               <div className="h-12 border-2 border-[#112233] rounded-lg bg-[#050b14] flex items-center px-4 text-gray-500">Type Filter</div>
            </div>
            <button className="w-full lg:w-auto min-w-[140px] h-12 bg-neon-cyan text-black font-display text-xs flex items-center justify-center gap-2 hover:bg-white hover:shadow-[0_0_15px_rgba(0,229,255,0.8)] transition-all duration-200 rounded-lg lg:ml-2 mt-4 lg:mt-0">
              <span className="material-icons-round text-lg">radar</span>
              SCAN
            </button>
          </div>
        </section>

        {/* 車輛列表 (Car Grid) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          
          {/* Card 1: 🟢 這裡加入了 Link 包覆整張卡片 */}
          <Link href="/car/1" className="block">
            <article className="group relative bg-[#0a161f] border border-[#112233] hover:border-neon-cyan rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_0_10px_rgba(0,229,255,0.3)] flex flex-col h-full cursor-pointer">
              <div className="relative h-48 w-full overflow-hidden bg-black">
                <div className="absolute top-3 right-3 z-10 bg-neon-cyan/90 text-black font-display text-[10px] px-2 py-1 rounded shadow-lg border border-white">
                  FOR SALE
                </div>
                <img 
                  alt="Tesla Cybertruck" 
                  className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-transform duration-500" 
                  src="https://images.unsplash.com/photo-1699393393028-d367746599cc?q=80&w=1000&auto=format&fit=crop" 
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a161f] via-transparent to-transparent"></div>
              </div>
              <div className="p-5 flex flex-col flex-grow relative">
                <div className="absolute top-0 left-5 right-5 h-[1px] bg-gradient-to-r from-transparent via-neon-cyan/50 to-transparent"></div>
                <div className="mb-4">
                  <h3 className="text-white text-lg font-bold font-body tracking-wide mb-1 group-hover:text-neon-cyan transition-colors">TESLA CYBERTRUCK</h3>
                  <div className="flex items-center gap-3 text-sm text-gray-400 font-mono">
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">calendar_today</span> 2024</span>
                    <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">speed</span> 1,240 mi</span>
                  </div>
                </div>
                <div className="mt-auto flex items-end justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase text-retro-blue tracking-widest mb-1">Current Price</span>
                    <span className="font-display text-neon-cyan text-sm lg:text-base">45,000 SUI</span>
                  </div>
                  <button className="bg-neon-cyan/10 border border-neon-cyan text-neon-cyan hover:bg-neon-cyan hover:text-black font-bold py-2 px-4 rounded text-xs font-display transition-all duration-300">
                    BUY NOW
                  </button>
                </div>
              </div>
            </article>
          </Link>

          {/* Card 2: DeLorean */}
          <Link href="/car/2" className="block">
            <article className="group relative bg-[#0a161f] border border-[#112233] hover:border-neon-cyan rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_0_10px_rgba(0,229,255,0.3)] flex flex-col h-full cursor-pointer">
              <div className="relative h-48 w-full overflow-hidden bg-black">
                <div className="absolute top-3 right-3 z-10 bg-retro-blue/90 text-white font-display text-[10px] px-2 py-1 rounded shadow-lg border border-white">
                  RARE FIND
                </div>
                <img 
                  alt="DMC DeLorean" 
                  className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-transform duration-500" 
                  src="https://images.unsplash.com/photo-1550607328-918987034c46?q=80&w=1000&auto=format&fit=crop" 
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a161f] via-transparent to-transparent"></div>
              </div>
              <div className="p-5 flex flex-col flex-grow relative">
                <div className="absolute top-0 left-5 right-5 h-[1px] bg-gradient-to-r from-transparent via-neon-cyan/50 to-transparent"></div>
                <div className="mb-4">
                  <h3 className="text-white text-lg font-bold font-body tracking-wide mb-1 group-hover:text-neon-cyan transition-colors">DMC DELOREAN</h3>
                  <div className="flex items-center gap-3 text-sm text-gray-400 font-mono">
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">calendar_today</span> 1982</span>
                    <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">speed</span> 88,000 mi</span>
                  </div>
                </div>
                <div className="mt-auto flex items-end justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase text-retro-blue tracking-widest mb-1">Current Price</span>
                    <span className="font-display text-neon-cyan text-sm lg:text-base">120,000 SUI</span>
                  </div>
                  <button className="bg-neon-cyan/10 border border-neon-cyan text-neon-cyan hover:bg-neon-cyan hover:text-black font-bold py-2 px-4 rounded text-xs font-display transition-all duration-300">
                    BUY NOW
                  </button>
                </div>
              </div>
            </article>
          </Link>

           {/* Card 3: Tesla Model 3 */}
           <Link href="/car/3" className="block">
            <article className="group relative bg-[#0a161f] border border-[#112233] hover:border-neon-cyan rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_0_10px_rgba(0,229,255,0.3)] flex flex-col h-full cursor-pointer">
              <div className="relative h-48 w-full overflow-hidden bg-black">
                <div className="absolute top-3 right-3 z-10 bg-neon-cyan/90 text-black font-display text-[10px] px-2 py-1 rounded shadow-lg border border-white">
                  FOR SALE
                </div>
                <img 
                  alt="Tesla Model 3" 
                  className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-transform duration-500" 
                  src="https://images.unsplash.com/photo-1560958089-b8a1929cea89?q=80&w=1000&auto=format&fit=crop" 
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a161f] via-transparent to-transparent"></div>
              </div>
              <div className="p-5 flex flex-col flex-grow relative">
                <div className="absolute top-0 left-5 right-5 h-[1px] bg-gradient-to-r from-transparent via-neon-cyan/50 to-transparent"></div>
                <div className="mb-4">
                  <h3 className="text-white text-lg font-bold font-body tracking-wide mb-1 group-hover:text-neon-cyan transition-colors">TESLA MODEL 3</h3>
                  <div className="flex items-center gap-3 text-sm text-gray-400 font-mono">
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">calendar_today</span> 2023</span>
                    <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                    <span className="flex items-center gap-1"><span className="material-icons-round text-[14px]">speed</span> 12,050 mi</span>
                  </div>
                </div>
                <div className="mt-auto flex items-end justify-between">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase text-retro-blue tracking-widest mb-1">Current Price</span>
                    <span className="font-display text-neon-cyan text-sm lg:text-base">25,500 SUI</span>
                  </div>
                  <button className="bg-neon-cyan/10 border border-neon-cyan text-neon-cyan hover:bg-neon-cyan hover:text-black font-bold py-2 px-4 rounded text-xs font-display transition-all duration-300">
                    BUY NOW
                  </button>
                </div>
              </div>
            </article>
           </Link>

        </div>
      </div>
    </main>
  );
}