"use client";

import { useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { useState } from "react";
import Link from "next/link";
import { Transaction } from "@mysten/sui/transactions";
import { useCars } from "../hooks/useCars";
import { PACKAGE_ID, MODULE_NAME } from "../constants";
import { useUserAuth } from "../hooks/useUserAuth";
import { fromB64, toB64 } from "@mysten/sui/utils";
import { SuiClient } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { getZkLoginSignature } from "@mysten/sui/zklogin";

const SUI_RPC_URL = "https://fullnode.testnet.sui.io:443";

export function MyCars() {
  const { user } = useUserAuth();
  const { cars, isLoading } = useCars(user?.address);
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  
  const [isProcessing, setIsProcessing] = useState(false);

  const executeZkTransaction = async (tx: Transaction, successMessage: string) => {
    setIsProcessing(true);
    try {
        const session = (user as any).session;
        if (!session) throw new Error("Invalid Session");

        const keypairBytes = fromB64(session.ephemeralKeyPair);
        const ephemeralKeyPair = Ed25519Keypair.fromSecretKey(keypairBytes);
        const pubKey = ephemeralKeyPair.getPublicKey();

        // ZK Proof Generation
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
        if (!zkpResponse.ok) throw new Error("ZK Proof Generation Failed");
        const zkp = await zkpResponse.json();

        tx.setSender(user!.address);

        // Shinami Sponsor
        const suiClient = new SuiClient({ url: SUI_RPC_URL });
        const txBytes = await tx.build({ client: suiClient, onlyTransactionKind: true });

        const sponsorRes = await fetch("/api/sponsor", {
            method: "POST",
            body: JSON.stringify({
                transactionBlockKindBytes: toB64(txBytes),
                sender: user!.address
            })
        });
        if (!sponsorRes.ok) throw new Error("Sponsor Failed");
        const sponsoredData = await sponsorRes.json();

        // Sign & Execute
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

        if (res.effects?.status.status === "success") {
            alert(`${successMessage}\nDigest: ${res.digest}`);
            window.location.reload();
        } else {
            throw new Error("Transaction Failed");
        }

    } catch (e) {
        console.error(e);
        alert("Action Failed: " + (e as Error).message);
    } finally {
        setIsProcessing(false);
    }
  };

  const handleTransfer = async (carId: string) => {
      const recipient = prompt("Enter Recipient Address (0x...):");
      if (!recipient) return;
      
      const tx = new Transaction();
      tx.moveCall({
          target: `${PACKAGE_ID}::${MODULE_NAME}::transfer_car`,
          arguments: [ tx.object(carId), tx.pure.address(recipient) ]
      });

      if (user?.type === "zklogin") {
          await executeZkTransaction(tx, "TRANSFER COMPLETE!");
      } else {
          tx.setSender(user!.address);
          signAndExecute({ transaction: tx }, {
            onSuccess: () => { alert("TRANSFER COMPLETE!"); window.location.reload(); },
            onError: (e) => alert("Transfer Failed: " + e.message)
          });
      }
  };

  const handleListing = async (carId: string, currentStatus: boolean) => {
    const newStatus = !currentStatus;
    let priceInMist = 0;

    if (newStatus) {
        const inputPrice = prompt("Enter Price (SUI):", "0.1");
        if (inputPrice === null) return;
        const price = parseFloat(inputPrice);
        if (isNaN(price) || price <= 0) return alert("Invalid Price");
        priceInMist = Math.floor(price * 1_000_000_000);
    }
    
    const tx = new Transaction();
    tx.moveCall({
        target: `${PACKAGE_ID}::${MODULE_NAME}::update_listing`,
        arguments: [
            tx.object(carId),
            tx.pure.bool(newStatus),
            tx.pure.u64(priceInMist) 
        ]
    });

    if (user?.type === "zklogin") {
        await executeZkTransaction(tx, newStatus ? "LISTED!" : "UNLISTED!");
    } else {
        tx.setSender(user!.address);
        signAndExecute({ transaction: tx }, {
          onSuccess: () => { alert(newStatus ? "LISTED!" : "UNLISTED!"); window.location.reload(); },
          onError: (e) => alert("Action Failed: " + e.message)
        });
    }
  };

  if (!user) return null;

  if (isLoading) return <div className="text-center p-8 text-neon-cyan font-mono animate-pulse">LOADING GARAGE DATA...</div>;

  if (cars.length === 0) {
    return (
      <div className="text-center p-12 bg-black rounded-3xl border-4 border-gray-800 border-dashed mt-8">
        <p className="text-gray-500 font-display text-xl">GARAGE EMPTY</p>
        <p className="text-sm text-gray-600 font-mono mt-2">{user.address}</p>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <div className="flex items-center gap-4 mb-6">
          <div className="h-8 w-2 bg-neon-cyan"></div>
          <h2 className="text-3xl font-display text-white uppercase tracking-wider">
            My Garage <span className="text-neon-cyan">({cars.length})</span>
          </h2>
          {isProcessing && <span className="ml-4 text-xs bg-yellow-500 text-black px-2 py-1 rounded font-bold animate-pulse">PROCESSING TX...</span>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-8">
        {cars.map((car) => (
            <div key={car.id} className="group relative bg-gray-900 rounded-[2rem] border-4 border-black shadow-retro overflow-hidden hover:-translate-y-2 hover:shadow-[8px_8px_0px_rgba(0,229,255,1)] transition-all duration-300">
              
              <Link href={`/car/${car.id}`} className="block">
                  <div className="h-56 w-full bg-black relative overflow-hidden border-b-4 border-black">
                    {car.imageUrl ? (
                      <img src={car.imageUrl} alt={car.model} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-110 transition duration-500" />
                    ) : (
                      <div className="flex items-center justify-center h-full text-gray-700 font-mono">NO IMAGE</div>
                    )}
                    
                    {/* Status Badge */}
                    <div className={`absolute top-4 right-4 px-3 py-1 rounded-full text-[10px] font-display uppercase tracking-wider border-2 border-black ${
                        car.isListed ? "bg-neon-cyan text-black shadow-[0_0_10px_rgba(0,229,255,0.6)]" : "bg-gray-800 text-gray-400"
                    }`}>
                        {car.isListed ? "FOR SALE" : "PRIVATE"}
                    </div>

                    {/* Price Tag */}
                    {car.isListed && car.price && (
                        <div className="absolute bottom-4 right-4 bg-black/80 backdrop-blur px-3 py-1 rounded-lg border border-neon-cyan/50">
                            <span className="text-neon-cyan font-mono font-bold">
                                {(Number(car.price) / 1_000_000_000).toLocaleString()} SUI
                            </span>
                        </div>
                    )}
                  </div>
                  
                  <div className="p-6 bg-gradient-to-b from-gray-900 to-black">
                    <h3 className="text-xl font-display text-white mb-1">{car.brand}</h3>
                    <p className="text-2xl font-bold text-gray-400 font-sans tracking-tight mb-4">{car.model}</p>
                    
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono text-gray-500 border-t border-gray-800 pt-4">
                        <div>YEAR: <span className="text-gray-300">{car.year}</span></div>
                        <div className="truncate">VIN: <span className="text-gray-300">{car.vin.slice(0,8)}...</span></div>
                    </div>
                  </div>
              </Link>

              {/* Action Buttons */}
              <div className="px-6 pb-6 pt-0 flex gap-3">
                  <button 
                    onClick={() => handleListing(car.id, car.isListed)}
                    disabled={isProcessing}
                    className={`flex-1 py-3 text-xs font-display uppercase tracking-wider rounded-xl border-2 transition-all ${
                        car.isListed 
                        ? "border-red-500 text-red-500 hover:bg-red-500 hover:text-white" 
                        : "border-neon-cyan text-neon-cyan hover:bg-neon-cyan hover:text-black"
                    }`}
                  >
                    {car.isListed ? "UNLIST" : "SELL"}
                  </button>
                  
                  <button 
                    onClick={() => handleTransfer(car.id)}
                    disabled={isProcessing}
                    className="flex-1 py-3 text-xs font-display uppercase tracking-wider rounded-xl bg-gray-800 text-white border-2 border-transparent hover:border-white hover:bg-gray-700 transition-all"
                  >
                    TRANSFER
                  </button>
              </div>
            </div>
        ))}
      </div>
    </div>
  );
}