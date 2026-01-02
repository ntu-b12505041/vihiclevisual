"use client";

import { useState, useRef } from "react";
import { useSignAndExecuteTransaction } from "@mysten/dapp-kit"; 
import { useUserAuth } from "../../hooks/useUserAuth";
import { useCapabilities } from "../../hooks/useCapabilities";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID, MODULE_NAME, AUTH_REGISTRY_ID } from "../../constants";
import { SuiClient } from "@mysten/sui/client";
import { fromB64, toB64 } from "@mysten/sui/utils";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { getZkLoginSignature, computeZkLoginAddressFromSeed } from "@mysten/sui/zklogin";
import { EnokiClient } from "@mysten/enoki";
// 🔴 新增：引入 Link 用於導航
import Link from "next/link"; 

const WALRUS_PUBLISHER = "/api/upload";
const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space/v1/blobs";
const SUI_RPC_URL = "https://fullnode.testnet.sui.io:443";

function getIssFromJwt(jwt: string) { try { return JSON.parse(atob(jwt.split('.')[1])).iss; } catch { return ""; } }

export default function ServicePage() {
  const { user, logout } = useUserAuth();
  const { isService, serviceCapId } = useCapabilities();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction(); 
  
  const [carId, setCarId] = useState("");
  const [mileage, setMileage] = useState("");
  const [description, setDescription] = useState("");
  const [nextDueKm, setNextDueKm] = useState(""); 
  
  const [isReset, setIsReset] = useState(false); 
  const [dtcCodes, setDtcCodes] = useState(""); 
  const [batterySn, setBatterySn] = useState(""); 
  
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          const newFiles = Array.from(e.target.files);
          setSelectedFiles(prev => [...prev, ...newFiles]);
      }
  };

  const removeFile = (index: number) => {
      setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const uploadFiles = async () => {
    if (selectedFiles.length === 0) return [];
    const promises = selectedFiles.map(async (file) => {
        const res = await fetch(WALRUS_PUBLISHER, { method: "PUT", body: file });
        const data = await res.json();
        const blobId = data.newlyCreated?.blobObject.blobId || data.alreadyCertified?.blobId;
        return `${WALRUS_AGGREGATOR}/${blobId}`; 
    });
    return Promise.all(promises);
  };

  const handleSubmit = async () => {
    if (!user) return alert("請先登入");
    if (!isService || !serviceCapId) return alert("錯誤：偵測不到保養廠權限");
    if (!carId) return alert("請輸入車輛 ID");

    setLoading(true);

    try {
        const attachmentUrls = await uploadFiles();
        
        const dtcList = dtcCodes.split(",").map(s => s.trim()).filter(s => s !== "");
        const batteryOpt = batterySn.trim() === "" ? null : batterySn.trim(); 

        const tx = new Transaction();
        
        tx.moveCall({
            target: `${PACKAGE_ID}::${MODULE_NAME}::add_record`,
            arguments: [
                tx.object(serviceCapId),
                tx.object(AUTH_REGISTRY_ID),
                tx.object(carId),
                tx.pure.u8(1),
                tx.pure.string(description),
                tx.pure.u64(Number(mileage)),
                tx.pure.vector("string", attachmentUrls),
                tx.pure.bool(isReset),
                tx.pure.vector("string", dtcList),
                tx.pure.option("string", batteryOpt),
                tx.pure.u64(Number(nextDueKm) || 0),
                tx.object("0x6"),
            ]
        });

        if (user.type === "zklogin") {
            const session = (user as any).session;
            const keypairBytes = fromB64(session.ephemeralKeyPair);
            const ephemeralKeyPair = Ed25519Keypair.fromSecretKey(keypairBytes);
            const pubKey = ephemeralKeyPair.getPublicKey();

            const zkpResponse = await fetch("/api/zkp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    jwt: session.jwt,
                    ephemeralPublicKey: pubKey.toBase64(),
                    maxEpoch: session.maxEpoch,
                    randomness: session.randomness,
                    network: "testnet"
                })
            });
            const zkp = await zkpResponse.json();
            const trueAddress = computeZkLoginAddressFromSeed(BigInt(zkp.addressSeed), getIssFromJwt(session.jwt));
            tx.setSender(trueAddress);

            const suiClient = new SuiClient({ url: SUI_RPC_URL });
            const txBytes = await tx.build({ client: suiClient, onlyTransactionKind: true });
            const sponsorRes = await fetch("/api/sponsor", {
                method: "POST",
                body: JSON.stringify({ transactionBlockKindBytes: toB64(txBytes), sender: trueAddress })
            });
            const sponsoredData = await sponsorRes.json();

            const sponsoredTx = Transaction.from(fromB64(sponsoredData.bytes));
            const { signature: userSignature } = await sponsoredTx.sign({ client: suiClient, signer: ephemeralKeyPair });
            const zkSignature = getZkLoginSignature({
                inputs: { ...zkp, addressSeed: zkp.addressSeed },
                maxEpoch: session.maxEpoch,
                userSignature,
            });

            const res = await suiClient.executeTransactionBlock({
                transactionBlock: sponsoredData.bytes,
                signature: [zkSignature, sponsoredData.signature],
                options: { showEffects: true }
            });

            if (res.effects?.status.status === "failure") {
                throw new Error("鏈上拒絕: " + res.effects.status.error);
            }

            alert(`紀錄新增成功!\nDigest: ${res.digest}`);
            window.location.reload();

        } else {
            tx.setSender(user.address);
            signAndExecute(
                { transaction: tx }, 
                { 
                    onSuccess: (res) => { 
                       // 這裡簡單判斷 digest 即可，因為沒 options 拿不到 effects
                       alert("成功! Digest: " + res.digest); 
                       window.location.reload(); 
                    },
                    onError: (e) => alert("錢包錯誤: " + e.message)
                }
            );
        }

    } catch (e) {
        console.error("❌ 流程崩潰:", e);
        alert("操作失敗: " + (e as Error).message);
    } finally {
        setLoading(false);
    }
  };

  // 未登入時的 UI
  if (!user) {
      return (
          <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 p-4">
              <div className="bg-white/90 backdrop-blur-sm p-8 rounded-2xl shadow-xl border border-gray-200 text-center max-w-md w-full animate-fade-in">
                  <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span className="text-3xl">🔧</span>
                  </div>
                  <h1 className="text-2xl font-bold text-gray-800 mb-2">保養廠後台</h1>
                  <p className="text-gray-500 mb-6">此頁面僅限授權的保養廠人員存取</p>
                  
                  <Link 
                      href="/" 
                      className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-semibold transition-all duration-200 shadow-md hover:shadow-lg inline-flex items-center justify-center gap-2"
                  >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                      </svg>
                      返回首頁登入
                  </Link>
              </div>
          </div>
      );
  }

  // 已登入時的 UI 結構
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 pb-20">
        <header className="glass sticky top-0 z-50 border-b border-gray-200/50 backdrop-blur-xl">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex justify-between items-center">
                <div className="flex items-center gap-4">
                    <Link href="/" className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors font-medium">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
                        </svg>
                        <span className="hidden sm:inline">返回</span>
                    </Link>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-xl flex items-center justify-center shadow-md">
                            <span className="text-xl">🔧</span>
                        </div>
                        <h1 className="text-xl font-bold text-gray-800">保養廠作業系統</h1>
                    </div>
                </div>
                
                <div className="flex items-center gap-3">
                    <div className="hidden sm:flex items-center gap-2 bg-white/80 backdrop-blur-sm px-3 py-2 rounded-lg border border-gray-200">
                        <span className="text-xs text-gray-500 font-mono">
                            {user.address.slice(0,6)}...{user.address.slice(-4)}
                        </span>
                    </div>
                    <button 
                        onClick={logout} 
                        className="px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg text-sm font-semibold transition-all duration-200 border border-red-200 shadow-sm"
                    >
                        登出
                    </button>
                </div>
            </div>
        </header>

        <div className="max-w-4xl mx-auto p-4 md:p-8">
            <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6 md:p-8 animate-fade-in">
                {/* Header Section */}
                <div className="mb-8 pb-6 border-b border-gray-200">
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">新增保養紀錄</h2>
                    <p className="text-gray-600 text-sm">將維修資訊永久記錄於區塊鏈上</p>
                </div>

                <div className="space-y-6">
                    {/* Basic Info */}
                    <div className="grid md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                                <span>🚗</span>
                                <span>車輛 ID (Object ID)</span>
                            </label>
                            <input 
                                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl bg-white font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                                value={carId} 
                                onChange={e => setCarId(e.target.value)} 
                                placeholder="0x..." 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                                <span>📏</span>
                                <span>本次里程數 (KM)</span>
                            </label>
                            <input 
                                type="number" 
                                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                                value={mileage} 
                                onChange={e => setMileage(e.target.value)} 
                                placeholder="例如: 50000"
                            />
                        </div>
                    </div>

                    {/* Professional Data */}
                    <div className="bg-gradient-to-br from-blue-50 to-purple-50 p-6 rounded-xl border-2 border-blue-100">
                        <h3 className="text-lg font-bold text-blue-900 mb-4 flex items-center gap-2">
                            <span>🛠️</span>
                            <span>專業檢修數據</span>
                        </h3>
                        <div className="grid md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-2">下次建議保養里程 (KM)</label>
                                <input 
                                    type="number" 
                                    className="w-full px-4 py-3 border-2 border-blue-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                                    value={nextDueKm} 
                                    onChange={e => setNextDueKm(e.target.value)} 
                                    placeholder="例如: 15000" 
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-2">電瓶序號 (選填)</label>
                                <input 
                                    className="w-full px-4 py-3 border-2 border-blue-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                                    value={batterySn} 
                                    onChange={e => setBatterySn(e.target.value)} 
                                    placeholder="更換時填寫" 
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-xs font-semibold text-gray-700 mb-2">DTC 故障碼 (逗號分隔)</label>
                                <input 
                                    className="w-full px-4 py-3 border-2 border-blue-200 rounded-lg bg-white font-mono text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                                    value={dtcCodes} 
                                    onChange={e => setDtcCodes(e.target.value)} 
                                    placeholder="P0300, P0171, P0420..." 
                                />
                            </div>
                            <div className="md:col-span-2 flex items-center gap-3 p-4 bg-white rounded-lg border-2 border-blue-200">
                                <input 
                                    type="checkbox" 
                                    id="reset" 
                                    className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500" 
                                    checked={isReset} 
                                    onChange={e => setIsReset(e.target.checked)} 
                                />
                                <label htmlFor="reset" className="text-sm text-gray-700 font-medium cursor-pointer">
                                    已執行保養燈歸零 (Maintenance Reset)
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                            <span>📝</span>
                            <span>維修內容說明</span>
                        </label>
                        <textarea 
                            className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl h-32 resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm" 
                            value={description} 
                            onChange={e => setDescription(e.target.value)}
                            placeholder="請詳細描述此次保養或維修的內容..."
                        />
                    </div>

                    {/* File Upload */}
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                            <span>📎</span>
                            <span>附件 (維修單/照片)</span>
                        </label>
                        <input type="file" multiple ref={fileInputRef} className="hidden" onChange={handleFileSelect} accept="image/*,.pdf" />
                        <button 
                            onClick={() => fileInputRef.current?.click()} 
                            className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-all duration-200 border-2 border-gray-200 hover:border-gray-300 shadow-sm hover:shadow-md font-medium mb-3"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
                            </svg>
                            選擇檔案
                        </button>
                        <div className="space-y-2">
                            {selectedFiles.map((f, i) => (
                                <div key={i} className="flex justify-between items-center bg-gray-50 px-4 py-3 rounded-xl border border-gray-200 text-sm">
                                    <span className="text-gray-700 font-medium">{f.name}</span>
                                    <button 
                                        onClick={() => removeFile(i)} 
                                        className="text-red-500 hover:text-red-700 font-bold text-lg hover:bg-red-50 px-2 py-1 rounded transition-colors"
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button 
                        onClick={handleSubmit} 
                        disabled={loading} 
                        className="w-full py-4 bg-gradient-to-r from-blue-600 via-blue-600 to-purple-600 text-white font-bold rounded-xl shadow-lg hover:shadow-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        {loading ? (
                            <>
                                <div className="spinner w-5 h-5 border-white"></div>
                                <span>上鏈中...</span>
                            </>
                        ) : (
                            <>
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                </svg>
                                寫入區塊鏈
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    </div>
  );
}