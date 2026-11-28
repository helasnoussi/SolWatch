// An outside AI agent buying SolWatch's verified alert feed with x402 (devnet USDC).
// It calls the endpoint, gets "402 Payment Required", signs a USDC transfer,
// retries with the payment, and prints the alerts plus the settlement transaction.
//
// Run: X402_PAYER_KEYPAIR=/path/to/payer.json node scripts/paying-agent.mts [url]
// The payer wallet needs devnet USDC (https://faucet.circle.com, Solana Devnet). No SOL is
// needed: the x402 facilitator pays the transaction fee.
import { readFileSync } from "node:fs";
import { createKeyPairSignerFromBytes } from "@solana/kit";
import { x402Client, wrapFetchWithPayment, decodePaymentResponseHeader } from "@x402/fetch";
import { ExactSvmScheme } from "@x402/svm/exact/client";

const url = process.argv[2] ?? "https://sol-watch-phi.vercel.app/api/x402/alerts?limit=3";
const keypairPath = process.env.X402_PAYER_KEYPAIR;
if (!keypairPath) throw new Error("Set X402_PAYER_KEYPAIR to a solana-keygen JSON file");

const payer = await createKeyPairSignerFromBytes(
  Uint8Array.from(JSON.parse(readFileSync(keypairPath, "utf8")) as number[]),
);
console.log(`Agent wallet: ${payer.address}`);

const unpaid = await fetch(url);
console.log(`\n1. GET without payment → ${unpaid.status} ${unpaid.statusText}`);
const required = unpaid.headers.get("payment-required");
if (required) {
  const offer = JSON.parse(Buffer.from(required, "base64").toString()).accepts[0];
  console.log(`   Price: ${Number(offer.amount) / 1e6} USDC on ${offer.network}, pay to ${offer.payTo}`);
}

const client = new x402Client().register("solana:*", new ExactSvmScheme(payer));
const paidFetch = wrapFetchWithPayment(fetch, client);

console.log("\n2. Paying and retrying…");
const res = await paidFetch(url);
console.log(`   → ${res.status} ${res.statusText}`);

const receipt = res.headers.get("payment-response") ?? res.headers.get("x-payment-response");
if (receipt) {
  const settle = decodePaymentResponseHeader(receipt);
  console.log(`   Settled: ${settle.success} · tx ${settle.transaction}`);
  console.log(`   https://explorer.solana.com/tx/${settle.transaction}?cluster=devnet`);
}

const body = await res.json();
if (!res.ok) {
  console.log(body);
  process.exit(1);
}
console.log(`\n3. ${body.alerts.length} verified alert(s):`);
for (const a of body.alerts) {
  console.log(`\n   [sev ${a.severity} · ${a.category}] ${a.title}`);
  console.log(`   ${a.summary}`);
  console.log(`   source ${a.source}`);
  console.log(`   proof  ${a.onchain.verify_url}`);
}
