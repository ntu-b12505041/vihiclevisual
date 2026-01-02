"use client";

import { useSuiClient, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { LoginSection } from "../../../components/LoginSection";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { fontBase64 } from "./chineseFont"; // 記得確認你有建立這個檔案
import { Transaction } from "@mysten/sui/transactions";
import { fromB64, toB64 } from "@mysten/sui/utils";
import { EnokiClient } from "@mysten/enoki";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { getZkLoginSignature, computeZkLoginAddressFromSeed } from "@mysten/sui/zklogin";
import { PACKAGE_ID, MODULE_NAME } from "../../../constants";
import { useUserAuth } from "../../../hooks/useUserAuth";
import { SuiClient } from "@mysten/sui/client";

const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space/v1/blobs";
const SUI_RPC_URL = "https://fullnode.testnet.sui.io:443";

function getImageUrl(rawUrl: any) {
    if (!rawUrl) return null;
    const urlStr = String(rawUrl);
    if (urlStr.startsWith("http")) return urlStr;
    return `${WALRUS_AGGREGATOR}/${urlStr}`;
}

function getIssFromJwt(jwt: string) { try { return JSON.parse(atob(jwt.split('.')[1])).iss; } catch { return ""; } }

type RecordData = {
    id: string;
    type: number;
    provider: string;
    description: string;
    mileage: number;
    timestamp: number;
    attachments: string[];
};

type CommentData = {
    sender: string;
    message: string;
    timestamp: number;
};

export default function CarDetailPage() {
  const params = useParams();
  const carId = params.id as string;
  const suiClient = useSuiClient();
  const { user } = useUserAuth();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();

  const [car, setCar] = useState<any>(null);
  const [records, setRecords] = useState<RecordData[]>([]);
  const [comments, setComments] = useState<CommentData[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [sendingComment, setSendingComment] = useState(false);

  // 1. 讀取資料
  useEffect(() => {
    const fetchData = async () => {
      if (!carId) return;
      try {
        // A. 抓車
        const carObj = await suiClient.getObject({
            id: carId,
            options: { showContent: true, showDisplay: true }
        });

        if (carObj.error || !carObj.data) throw new Error("車輛不存在");

        const fields = (carObj.data?.content as any)?.fields;
        const display = carObj.data?.display?.data;
        let rawImg = display?.image_url || display?.url || fields?.image_url;
        if (typeof rawImg === 'object') rawImg = undefined;

        setCar({
            id: carId,
            vin: fields.vin,
            brand: fields.brand,
            model: fields.model,
            year: fields.year,
            mileage: fields.current_mileage,
            owner: fields.owner,
            imageUrl: getImageUrl(rawImg),
        });

        // B. 抓履歷 (從 Passport)
        const passportId = fields.passport?.fields?.id?.id;
        if (passportId) {
            const dfRes = await suiClient.getDynamicFields({ parentId: passportId });
            const recordIds = dfRes.data.map(df => df.objectId);
            if (recordIds.length > 0) {
                const recordsObjs = await suiClient.multiGetObjects({ ids: recordIds, options: { showContent: true } });
                const parsedRecords = recordsObjs.map((r) => {
                    const rf = (r.data?.content as any)?.fields;
                    if (!rf) return null;
                    return {
                        id: r.data?.objectId,
                        type: Number(rf.record_type),
                        provider: rf.provider,
                        description: rf.description,
                        mileage: Number(rf.mileage),
                        timestamp: Number(rf.timestamp),
                        attachments: (rf.attachments || []).map((a: string) => getImageUrl(a))
                    };
                }).filter(r => r !== null) as RecordData[];
                parsedRecords.sort((a, b) => b.timestamp - a.timestamp);
                setRecords(parsedRecords);
            }
        }

        // C. 抓留言 (從 CarNFT 下的 Dynamic Field)
        // 注意：我們在合約裡是用 df::add(&mut car.id, count, comment)
        // 所以留言是直接掛在 CarNFT 上的
        const carFieldsRes = await suiClient.getDynamicFields({ parentId: carId });
        const commentFieldIds = carFieldsRes.data.map(df => df.objectId);
        
        if (commentFieldIds.length > 0) {
             const fieldObjs = await suiClient.multiGetObjects({ ids: commentFieldIds, options: { showContent: true } });
             const parsedComments = fieldObjs.map(obj => {
                 const content = obj.data?.content as any;
                 // 檢查結構是否為 Comment
                 // 結構通常是 { name: count, value: { sender, message, timestamp } }
                 const value = content?.fields?.value;
                 if (value && value.fields && value.fields.message) {
                     const c = value.fields;
                     return {
                         sender: c.sender,
                         message: c.message,
                         timestamp: Number(c.timestamp)
                     };
                 }
                 return null;
             }).filter(c => c !== null) as CommentData[];
             
             parsedComments.sort((a, b) => b.timestamp - a.timestamp);
             setComments(parsedComments);
        }

      } catch (e) {
        console.error("Fetch details failed:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [carId, suiClient]);

  // 2. 發表留言功能
  const handlePostComment = async () => {
      if (!user) return alert("請先登入");
      if (!newComment.trim()) return;
      
      setSendingComment(true);

      try {
          const tx = new Transaction();
          tx.moveCall({
              target: `${PACKAGE_ID}::${MODULE_NAME}::post_comment`,
              arguments: [
                  tx.object(carId),
                  tx.pure.string(newComment),
                  tx.object("0x6") // Clock
              ]
          });

          // === zkLogin + Shinami 流程 ===
          if (user.type === "zklogin") {
              const session = (user as any).session;
              if (!session) throw new Error("Session Invalid");
              
              const keypairBytes = fromB64(session.ephemeralKeyPair);
              const ephemeralKeyPair = Ed25519Keypair.fromSecretKey(keypairBytes);
              const pubKey = ephemeralKeyPair.getPublicKey();

              // ZKP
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
              
              // Address
              const trueAddress = computeZkLoginAddressFromSeed(BigInt(zkp.addressSeed), getIssFromJwt(session.jwt));
              tx.setSender(trueAddress);

              // Sponsor
              const suiClient = new SuiClient({ url: SUI_RPC_URL });
              const txBytes = await tx.build({ client: suiClient, onlyTransactionKind: true });
              const sponsorRes = await fetch("/api/sponsor", {
                  method: "POST",
                  body: JSON.stringify({ transactionBlockKindBytes: toB64(txBytes), sender: trueAddress })
              });
              const sponsoredData = await sponsorRes.json();

              // Sign
              const sponsoredTx = Transaction.from(fromB64(sponsoredData.bytes));
              const { signature: userSignature } = await sponsoredTx.sign({ client: suiClient, signer: ephemeralKeyPair });
              const zkSignature = getZkLoginSignature({
                  inputs: { ...zkp, addressSeed: zkp.addressSeed },
                  maxEpoch: session.maxEpoch,
                  userSignature,
              });

              // Execute
              await suiClient.executeTransactionBlock({
                  transactionBlock: sponsoredData.bytes,
                  signature: [zkSignature, sponsoredData.signature],
                  options: { showEffects: true }
              });
              
              alert("留言成功！");
              setNewComment("");
              window.location.reload();

          } else {
              // Wallet
              tx.setSender(user.address);
              signAndExecute({ transaction: tx }, {
                onSuccess: () => { alert("留言成功！"); setNewComment(""); window.location.reload(); },
                onError: (e) => alert("失敗: " + e.message)
              });
          }

      } catch (e) {
          console.error(e);
          alert("留言失敗: " + (e as Error).message);
      } finally {
          setSendingComment(false);
      }
  };

  // 3. 匯出 PDF
  const handleExportPDF = () => {
      if (!car) return;
      const doc = new jsPDF();
      
      // 註冊中文字體
      const fontFileName = "NotoSansTC-Regular.ttf";
      doc.addFileToVFS(fontFileName, fontBase64);
      doc.addFont(fontFileName, "NotoSansTC", "normal");
      doc.setFont("NotoSansTC");

      doc.setFontSize(20);
      doc.text("Vibicle - 車輛履歷報告", 14, 22);

      doc.setFontSize(12);
      doc.text(`品牌/型號: ${car.brand} ${car.model}`, 14, 40);
      doc.text(`年份: ${car.year}`, 14, 48);
      doc.text(`車身號碼 (VIN): ${car.vin}`, 14, 56);
      doc.text(`當前里程: ${Number(car.mileage).toLocaleString()} km`, 14, 64);
      doc.text(`車主地址: ${car.owner}`, 14, 72);
      doc.text(`報告產出日期: ${new Date().toLocaleDateString()}`, 14, 80);

      const tableData = records.map(rec => [
          new Date(rec.timestamp).toLocaleDateString(),
          rec.type === 1 ? "定期保養" : "事故/理賠",
          rec.provider,
          `${rec.mileage.toLocaleString()} km`,
          rec.description
      ]);

      autoTable(doc, {
          head: [['日期', '類型', '執行機構', '里程', '詳細說明']],
          body: tableData,
          startY: 90,
          styles: { font: "NotoSansTC", fontStyle: "normal" }
      });

      doc.setFontSize(10);
      doc.text(`Powered by Sui Blockchain - Vibicle`, 14, doc.internal.pageSize.height - 10);
      doc.save(`${car.vin}_Report.pdf`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="spinner w-12 h-12"></div>
          <p className="text-gray-600 font-medium">載入車輛資料中...</p>
        </div>
      </div>
    );
  }
  
  if (!car) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 flex items-center justify-center">
        <div className="text-center">
          <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-4xl">🚫</span>
          </div>
          <p className="text-gray-700 font-semibold text-lg mb-2">找不到車輛</p>
          <Link href="/" className="text-blue-600 hover:text-blue-700 font-medium">返回首頁</Link>
        </div>
      </div>
    );
  }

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
            <span className="text-gray-300 hidden md:block">/</span>
            <h1 className="font-bold text-lg text-gray-800">車輛詳情</h1>
          </div>
          <LoginSection />
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-4 md:p-8">
        {/* Vehicle Card */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 overflow-hidden mb-8 animate-fade-in">
          <div className="flex flex-col lg:flex-row">
            <div className="w-full lg:w-2/5 h-80 lg:h-auto bg-gradient-to-br from-gray-100 to-gray-200 relative overflow-hidden">
              {car.imageUrl ? (
                <img src={car.imageUrl} className="w-full h-full object-cover" alt={`${car.brand} ${car.model}`} />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <span className="text-6xl block mb-2">🚗</span>
                    <span className="text-gray-400">無圖片</span>
                  </div>
                </div>
              )}
              {car.isListed && car.price && (
                <div className="absolute bottom-4 right-4 bg-white/95 backdrop-blur-sm px-5 py-3 rounded-xl shadow-xl border border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">售價</p>
                  <p className="text-2xl font-bold text-green-600">
                    {(Number(car.price) / 1_000_000_000).toLocaleString()} SUI
                  </p>
                </div>
              )}
            </div>
            <div className="p-6 lg:p-8 flex-1 flex flex-col">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 mb-2">
                    {car.brand} {car.model}
                  </h2>
                </div>
                <span className="bg-gradient-to-r from-blue-500 to-purple-500 text-white px-4 py-2 rounded-xl text-sm font-bold font-mono shadow-md">
                  {car.year}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-auto">
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs text-gray-500 mb-1">VIN</p>
                  <p className="font-mono text-gray-800 font-semibold">{car.vin}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs text-gray-500 mb-1">車主</p>
                  <p className="font-mono text-gray-800 font-semibold">{car.owner.slice(0,6)}...{car.owner.slice(-4)}</p>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl p-4 sm:col-span-2">
                  <p className="text-xs text-gray-500 mb-1">當前里程</p>
                  <p className="text-3xl font-bold text-blue-600">{Number(car.mileage).toLocaleString()} km</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Records Section */}
        <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-xl flex items-center justify-center shadow-md">
              <span className="text-xl">📋</span>
            </div>
            <h3 className="text-2xl font-bold text-gray-900">履歷紀錄</h3>
          </div>
          <button 
            onClick={handleExportPDF} 
            className="px-6 py-3 bg-gradient-to-r from-gray-800 to-gray-900 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-200 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
            </svg>
            匯出 PDF
          </button>
        </div>
        
        <div className="space-y-4 mb-12">
          {records.length === 0 ? (
            <div className="bg-white/80 backdrop-blur-sm rounded-xl border-2 border-dashed border-gray-300 p-12 text-center">
              <span className="text-4xl block mb-2">📝</span>
              <p className="text-gray-500 font-medium">尚無履歷紀錄</p>
            </div>
          ) : (
            records.map(rec => (
              <div key={rec.id} className="bg-white/90 backdrop-blur-sm p-6 rounded-xl shadow-md border border-gray-200 card-hover">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-3 h-3 rounded-full ${rec.type === 1 ? "bg-blue-500" : "bg-red-500"} shadow-sm`}></div>
                    <span className="font-bold text-gray-900 text-lg">{rec.provider}</span>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      rec.type === 1 ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
                    }`}>
                      {rec.type === 1 ? "定期保養" : "事故/理賠"}
                    </span>
                  </div>
                  <span className="text-gray-500 text-sm font-medium">
                    {new Date(rec.timestamp).toLocaleDateString('zh-TW', { 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </span>
                </div>
                <p className="text-gray-700 mb-4 leading-relaxed">{rec.description}</p>
                {rec.attachments.length > 0 && (
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {rec.attachments.map((url, i) => (
                      <a 
                        key={i} 
                        href={url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="block w-20 h-20 rounded-xl border-2 border-gray-200 overflow-hidden hover:border-blue-400 transition-all duration-200 shadow-sm hover:shadow-md shrink-0"
                      >
                        <img src={url} className="w-full h-full object-cover" alt={`附件 ${i + 1}`} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Comments Section */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6 md:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center shadow-md">
              <span className="text-xl">💬</span>
            </div>
            <h3 className="text-2xl font-bold text-gray-900">留言板</h3>
          </div>
          
          <div className="space-y-4 mb-8 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
            {comments.length === 0 ? (
              <div className="text-center py-12">
                <span className="text-4xl block mb-2">💭</span>
                <p className="text-gray-400 italic">尚無留言，成為第一個留言的人吧！</p>
              </div>
            ) : (
              comments.map((comment, index) => (
                <div key={index} className="flex gap-4 animate-slide-in">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-bold shadow-md shrink-0">
                    {comment.sender.slice(2, 4).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm font-bold text-gray-900 font-mono">
                        {comment.sender.slice(0, 6)}...{comment.sender.slice(-4)}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(comment.timestamp).toLocaleString('zh-TW')}
                      </span>
                    </div>
                    <p className="text-gray-700 bg-gray-50 p-4 rounded-xl rounded-tl-none text-sm leading-relaxed border border-gray-100">
                      {comment.message}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {user ? (
            <div className="flex gap-3">
              <input 
                type="text" 
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="輸入留言..."
                className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all shadow-sm"
                onKeyPress={(e) => e.key === 'Enter' && handlePostComment()}
              />
              <button 
                onClick={handlePostComment}
                disabled={sendingComment || !newComment.trim()}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-md"
              >
                {sendingComment ? (
                  <div className="flex items-center gap-2">
                    <div className="spinner w-5 h-5 border-white"></div>
                    送出中...
                  </div>
                ) : "送出"}
              </button>
            </div>
          ) : (
            <div className="text-center p-6 bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-gray-500 text-sm mb-3">請先登入以發表留言</p>
              <LoginSection />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}