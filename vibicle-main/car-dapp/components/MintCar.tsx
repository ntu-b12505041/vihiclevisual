"use client";

import { useState, useEffect } from "react";
import { useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { fromB64, toB64 } from "@mysten/sui/utils";
import { SuiClient } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { getZkLoginSignature, computeZkLoginAddressFromSeed } from "@mysten/sui/zklogin";
import { PACKAGE_ID, MODULE_NAME, CAR_REGISTRY_ID } from "../constants";
import { useUserAuth } from "../hooks/useUserAuth";

const WALRUS_PUBLISHER = "/api/upload";
const WALRUS_AGGREGATOR = "https://aggregator.walrus-testnet.walrus.space/v1/blobs";
const SUI_RPC_URL = "https://fullnode.testnet.sui.io:443";

function generateRandomVIN(): string {
    const chars = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
    let result = "";
    for (let i = 0; i < 17; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
    return result;
}

function getIssFromJwt(jwt: string): string {
    try {
        const payload = JSON.parse(atob(jwt.split('.')[1]));
        return payload.iss;
    } catch (e) { return ""; }
}

export function MintCar() {
  const { user } = useUserAuth();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  
  const [vin, setVin] = useState("");
  const [brand, setBrand] = useState("Toyota");
  const [model, setModel] = useState("Camry");
  const [year, setYear] = useState("2023");
  const [mileage, setMileage] = useState("10000");
  const [file, setFile] = useState<File | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setVin(generateRandomVIN());
  }, []);

  const uploadToWalrus = async (file: File) => {
    setStatus("UPLOADING TO WALRUS...");
    const response = await fetch(WALRUS_PUBLISHER, { method: "PUT", body: file });
    if (!response.ok) throw new Error("Upload Failed");
    const data = await response.json();
    return data.newlyCreated?.blobObject.blobId || data.alreadyCertified?.blobId;
  };

  const handleMint = async () => {
    if (!user) return alert("LOGIN REQUIRED");
    if (!file) return alert("PHOTO REQUIRED");
    if (vin.length !== 17) return alert("VIN MUST BE 17 CHARS");
    
    setLoading(true);

    try {
      const blobId = await uploadToWalrus(file);
      const imageUrl = `${WALRUS_AGGREGATOR}/${blobId}`;

      setStatus("PREPARING TRANSACTION...");

      const tx = new Transaction();
      tx.moveCall({
        target: `${PACKAGE_ID}::${MODULE_NAME}::mint_car`,
        arguments: [
          tx.object(CAR_REGISTRY_ID),
          tx.pure.string(vin),
          tx.pure.string(brand),
          tx.pure.string(model),
          tx.pure.u16(Number(year)),
          tx.pure.string(imageUrl),
          tx.pure.u64(Number(mileage)),
        ],
      });

      if (user.type === "zklogin") {
        console.log("Starting Shinami Sponsor (Google)...");
        
        const session = (user as any).session;
        if (!session || !session.ephemeralKeyPair) throw new Error("Incomplete Session");

        const keypairBytes = fromB64(session.ephemeralKeyPair);
        const ephemeralKeyPair = Ed25519Keypair.fromSecretKey(keypairBytes);
        const pubKey = ephemeralKeyPair.getPublicKey();

        setStatus("GENERATING ZK PROOF...");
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

        if (!zkpResponse.ok) {
            const err = await zkpResponse.json();
            throw new Error(`ZK Fail: ${err.details || err.error}`);
        }
        const zkp = await zkpResponse.json();

        const trueAddress = computeZkLoginAddressFromSeed(BigInt(zkp.addressSeed), getIssFromJwt(session.jwt));
        tx.setSender(trueAddress);

        const suiClient = new SuiClient({ url: SUI_RPC_URL });
        const txBytes = await tx.build({ client: suiClient, onlyTransactionKind: true });

        setStatus("REQUESTING GAS SPONSOR...");
        const sponsorRes = await fetch("/api/sponsor", {
            method: "POST",
            body: JSON.stringify({
                transactionBlockKindBytes: toB64(txBytes),
                sender: trueAddress
            })
        });

        if (!sponsorRes.ok) throw new Error("Sponsor Failed");
        const sponsoredData = await sponsorRes.json();
        
        setStatus("SIGNING & EXECUTING...");
        const sponsoredTx = Transaction.from(fromB64(sponsoredData.bytes));
        const { signature: userSignature } = await sponsoredTx.sign({
            client: suiClient,
            signer: ephemeralKeyPair
        });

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
            const errorMsg = res.effects.status.error || "Unknown Error";
            throw new Error("Execution Failed: " + errorMsg);
        }

        if (trueAddress !== user.address) {
            const newSession = { ...session, address: trueAddress };
            window.localStorage.setItem("demo_zk_session", JSON.stringify(newSession));
        }

        alert(`🎉 MINT SUCCESS (GAS-FREE)!\nDigest: ${res.digest}`);
        window.location.reload();

      } else {
        tx.setSender(user.address);
        signAndExecute(
            { transaction: tx }, 
            {
                onSuccess: (res) => { 
                    alert(`MINT SUCCESS!\nDigest: ${res.digest}`); 
                    window.location.reload();
                },
                onError: (e) => alert("Wallet Failed: " + e.message)
            }
        );
      }

    } catch (e) {
      console.error(e);
      alert("ERROR: " + (e as Error).message);
    } finally {
      setLoading(false);
      setStatus("");
      setVin(generateRandomVIN());
    }
  };

  if (!user) return null;

  // 共用的 Input 樣式
  const inputClass = "w-full bg-black text-neon-cyan font-mono border-2 border-gray-700 rounded-lg px-4 py-2 focus:border-neon-cyan focus:shadow-[0_0_10px_rgba(0,229,255,0.5)] outline-none transition-all";
  const labelClass = "block text-xs font-bold text-gray-400 mb-1 uppercase tracking-wider";

  return (
    <div className="relative group">
      {/* 裝飾性背景 */}
      <div className="absolute -inset-1 bg-gradient-to-r from-neon-cyan to-blue-600 rounded-2xl blur opacity-25 group-hover:opacity-50 transition duration-1000"></div>
      
      <div className="relative bg-black border-4 border-gray-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6 border-b border-gray-800 pb-4">
            <h2 className="text-xl font-display text-white flex items-center gap-2">
                <span className="material-icons-round text-neon-cyan">add_circle</span>
                MINT<span className="text-neon-cyan">NFT</span>
            </h2>
            <div className="flex gap-1">
                <div className="w-3 h-3 rounded-full bg-red-500"></div>
                <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                <div className="w-3 h-3 rounded-full bg-green-500"></div>
            </div>
        </div>
        
        <div className="space-y-5">
          {/* Row 1: VIN */}
          <div>
              <label className={labelClass}>Vehicle Identity (VIN)</label>
              <div className="flex gap-2">
                  <input 
                      type="text" 
                      value={vin} 
                      onChange={(e) => setVin(e.target.value)} 
                      className={inputClass}
                      placeholder="ENTER VIN..." 
                  />
                  <button 
                      onClick={() => setVin(generateRandomVIN())}
                      className="px-4 bg-gray-800 text-white border-2 border-gray-600 rounded-lg hover:border-neon-cyan hover:text-neon-cyan transition"
                      title="Randomize"
                  >
                      🎲
                  </button>
              </div>
          </div>

          {/* Row 2: Brand & Model */}
          <div className="grid grid-cols-2 gap-4">
              <div>
                  <label className={labelClass}>Brand</label>
                  <input 
                      type="text" 
                      value={brand} 
                      onChange={(e) => setBrand(e.target.value)} 
                      className={inputClass}
                  />
              </div>
              <div>
                  <label className={labelClass}>Model</label>
                  <input 
                      type="text" 
                      value={model} 
                      onChange={(e) => setModel(e.target.value)} 
                      className={inputClass}
                  />
              </div>
          </div>

          {/* Row 3: Year & Mileage */}
          <div className="grid grid-cols-2 gap-4">
              <div>
                  <label className={labelClass}>Year</label>
                  <input 
                      type="number" 
                      value={year} 
                      onChange={(e) => setYear(e.target.value)} 
                      className={inputClass}
                  />
              </div>
              <div>
                  <label className={labelClass}>Mileage</label>
                  <input 
                      type="number" 
                      value={mileage} 
                      onChange={(e) => setMileage(e.target.value)} 
                      className={inputClass}
                  />
              </div>
          </div>

          {/* Row 4: File Upload */}
          <div>
              <label className={labelClass}>Vehicle Photo</label>
              <label className={`
                  flex flex-col items-center justify-center w-full h-32 
                  border-2 border-dashed rounded-xl cursor-pointer transition-all relative overflow-hidden
                  ${file ? "border-neon-cyan bg-neon-cyan/10" : "border-gray-700 bg-gray-900/50 hover:border-gray-500"}
              `}>
                  {file ? (
                      <div className="z-10 text-center">
                          <p className="text-neon-cyan font-bold font-mono">{file.name}</p>
                          <p className="text-xs text-gray-400 mt-1">CLICK TO REPLACE</p>
                      </div>
                  ) : (
                      <div className="z-10 flex flex-col items-center text-gray-500">
                          <span className="material-icons-round text-3xl mb-1">cloud_upload</span>
                          <span className="text-xs font-mono">UPLOAD IMAGE</span>
                      </div>
                  )}
                  <input type="file" className="hidden" onChange={(e) => e.target.files && setFile(e.target.files[0])} />
              </label>
          </div>

          {/* Submit Button */}
          <button 
              onClick={handleMint} 
              disabled={loading} 
              className={`
                  w-full py-4 rounded-xl font-display font-bold text-sm tracking-widest uppercase transition-all transform
                  border-b-4 active:border-b-0 active:translate-y-1
                  ${loading 
                      ? "bg-gray-800 text-gray-500 border-gray-900 cursor-not-allowed" 
                      : "bg-neon-cyan text-black border-blue-800 hover:brightness-110 shadow-[0_0_20px_rgba(0,229,255,0.4)]"
                  }
              `}
          >
            {loading ? (
                <span className="flex items-center justify-center gap-2">
                   <span className="animate-spin rounded-full h-4 w-4 border-2 border-black border-t-transparent"></span>
                   PROCESSING...
                </span>
            ) : status ? status : "MINT TO BLOCKCHAIN"}
          </button>
        </div>
      </div>
    </div>
  );
}