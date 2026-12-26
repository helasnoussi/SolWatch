// Hands the agent registry (AGENT_REGISTRY) to a new agent key with the
// program's rotate_authority instruction, signed by the program upgrade
// authority. Checks everything first, shows what it will do, and asks before
// sending. Once it succeeds, the old SOLANA_AGENT_SECRET_KEY can no longer
// record alerts: put the new key in Vercel and redeploy right away.
//
// Ledger (real run). The Ledger libraries are not app dependencies (native USB
// code); install them without saving, then unlock the Ledger, open the Solana
// app with blind signing on, and close Ledger Wallet:
//   npm i --no-save @ledgerhq/hw-transport-node-hid@6.33.5 @ledgerhq/hw-app-solana@7.13.0
//   npx tsx scripts/rotate-agent-key.mts --new-authority <pubkey> --ledger
//
// Rehearsal on a local fork (Surfpool), with a test key as upgrade authority:
//   npx tsx scripts/rotate-agent-key.mts --new-authority <pubkey> \
//     --admin-keypair /path/admin.json --rpc http://127.0.0.1:8899
//
// Options: --fee-payer <file> (default ~/.config/solana/id.json, pays the
// fee: the Ledger holds no SOL), --ledger-path "44'/501'/0'", --yes (no prompt).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import {
  address,
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  fetchEncodedAccount,
  getAddressDecoder,
  getAddressEncoder,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type ReadonlyUint8Array,
  type SignatureBytes,
  type TransactionPartialSigner,
} from "@solana/kit";
import * as generatedModule from "@/generated/solwatch/src/generated";
import { AGENT_REGISTRY, SOLWATCH_PROGRAM_ADDRESS } from "@/lib/solana/program";

// tsx loads the generated client as CommonJS, so from this ES module its
// named exports (re-exported with `export *`) only show up on `default`.
const generated =
  (generatedModule as unknown as { default?: typeof generatedModule }).default ?? generatedModule;
const { fetchRegistry, getRotateAuthorityInstruction } = generated;

const UPGRADEABLE_LOADER = address("BPFLoaderUpgradeab1e11111111111111111111111");
const DEVNET = "https://api.devnet.solana.com";
const MIN_AGENT_LAMPORTS = BigInt(50_000_000); // 0.05 SOL: the agent pays every alert's fee

const { values: opts } = parseArgs({
  options: {
    "new-authority": { type: "string" },
    ledger: { type: "boolean", default: false },
    "ledger-path": { type: "string", default: "44'/501'/0'" },
    "admin-keypair": { type: "string" },
    "fee-payer": { type: "string", default: `${homedir()}/.config/solana/id.json` },
    rpc: { type: "string", default: DEVNET },
    yes: { type: "boolean", default: false },
  },
});

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

if (!opts["new-authority"]) fail("--new-authority <pubkey> is required");
if (opts.ledger === Boolean(opts["admin-keypair"])) fail("pass exactly one of --ledger or --admin-keypair <file>");
const newAuthority = address(opts["new-authority"]);
const rpcUrl = opts.rpc!;
const wsUrl = rpcUrl.replace(/^http/, "ws").replace(/:8899\b/, ":8900");
const rpc = createSolanaRpc(rpcUrl);

const readKeypair = (path: string) =>
  createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]));

/** Admin signer backed by the Ledger's Solana app (signs the message bytes on the device). */
async function ledgerSigner(path: string): Promise<TransactionPartialSigner> {
  // Loaded only here, and by name, so the app neither installs nor bundles them.
  const transportModule = "@ledgerhq/hw-transport-node-hid";
  const solanaModule = "@ledgerhq/hw-app-solana";
  const unwrap = (m: { default: { default?: unknown } }) => m.default.default ?? m.default;
  const TransportNodeHid = unwrap(await import(transportModule)) as { create(): Promise<unknown> };
  const Solana = unwrap(await import(solanaModule)) as new (transport: unknown) => LedgerSolanaApp;
  const app = new Solana(await TransportNodeHid.create());
  const { address: pubkey } = await app.getAddress(path);
  const ledgerAddress = addressFromBytes(pubkey);
  return {
    address: ledgerAddress,
    async signTransactions(transactions) {
      const out = [];
      for (const tx of transactions) {
        console.log("\n→ Check the Ledger screen and approve (blind signing: scroll to Approve).");
        const { signature } = await app.signTransaction(path, Buffer.from(tx.messageBytes));
        out.push({ [ledgerAddress]: new Uint8Array(signature) as SignatureBytes });
      }
      return out;
    },
  };
}

type LedgerSolanaApp = {
  getAddress(path: string): Promise<{ address: Uint8Array }>;
  signTransaction(path: string, message: Buffer): Promise<{ signature: Uint8Array }>;
};

const addressFromBytes = (bytes: ReadonlyUint8Array): Address => getAddressDecoder().decode(bytes);

/** Upgrade authority stored in the ProgramData header (same layout the program reads). */
function upgradeAuthority(data: Uint8Array): Address | null {
  if (data.length < 45 || data[0] !== 3 || data[12] !== 1) return null;
  return addressFromBytes(data.slice(13, 45));
}

// 1. Read the current state.
const [programData] = await getProgramDerivedAddress({
  programAddress: UPGRADEABLE_LOADER,
  seeds: [getAddressEncoder().encode(SOLWATCH_PROGRAM_ADDRESS)],
});
const programDataAccount = await fetchEncodedAccount(rpc, programData);
if (!programDataAccount.exists) fail(`ProgramData ${programData} not found on ${rpcUrl}`);
const upgrader = upgradeAuthority(programDataAccount.data);
if (!upgrader) fail("the program is immutable (no upgrade authority): rotation is impossible");

const registry = await fetchRegistry(rpc, AGENT_REGISTRY);
const oldAuthority = registry.data.authority;
if (oldAuthority === newAuthority) fail("the new key is already the registry authority");

const admin = opts.ledger ? await ledgerSigner(opts["ledger-path"]!) : await readKeypair(opts["admin-keypair"]!);
if (admin.address !== upgrader) {
  fail(`admin ${admin.address} is not the program upgrade authority (${upgrader})`);
}
const feePayerKey = await readKeypair(opts["fee-payer"]!);
// One signer instance per address: kit rejects two signers for the same key.
const feePayer = feePayerKey.address === admin.address ? admin : feePayerKey;
const newBalance = (await rpc.getBalance(newAuthority).send()).value;

// 2. Show what will happen and ask.
console.log(`
SolWatch agent key rotation
  RPC               ${rpcUrl}
  Program           ${SOLWATCH_PROGRAM_ADDRESS}
  Registry          ${AGENT_REGISTRY}  (${registry.data.alertCount} alerts, ${registry.data.criticalCount} critical)
  Current agent key ${oldAuthority}
  New agent key     ${newAuthority}  (${Number(newBalance) / 1e9} SOL)
  Admin (signs)     ${admin.address}${opts.ledger ? "  (Ledger)" : ""}
  Fee payer         ${feePayer.address}

After this, alerts signed by the current key fail until Vercel uses the new key.`);
if (newBalance < MIN_AGENT_LAMPORTS) {
  console.log(`\n⚠ The new agent key holds less than 0.05 SOL: it pays the fee of every alert. Fund it first.`);
}
if (!opts.yes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('\nType "rotate" to send: ');
  rl.close();
  if (answer.trim() !== "rotate") fail("cancelled, nothing sent");
}

// 3. Build, sign (fee payer + admin), send.
const { value: blockhash } = await rpc.getLatestBlockhash().send();
const message = pipe(
  createTransactionMessage({ version: "legacy" }),
  (m) => setTransactionMessageFeePayerSigner(feePayer, m),
  (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
  (m) =>
    appendTransactionMessageInstruction(
      getRotateAuthorityInstruction({ admin, programData, registry: AGENT_REGISTRY, newAuthority }),
      m,
    ),
);
const signed = await signTransactionMessageWithSigners(message);
const signature = getSignatureFromTransaction(signed);
await sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions: createSolanaRpcSubscriptions(wsUrl) })(
  signed as Parameters<ReturnType<typeof sendAndConfirmTransactionFactory>>[0],
  { commitment: "confirmed" },
);

// 4. Check the result.
const after = await fetchRegistry(rpc, AGENT_REGISTRY);
if (after.data.authority !== newAuthority) fail(`sent (${signature}) but the registry authority is ${after.data.authority}`);
console.log(`\n✓ Registry ${AGENT_REGISTRY} now belongs to ${newAuthority}`);
console.log(`  tx ${signature}`);
if (rpcUrl === DEVNET) console.log(`  https://explorer.solana.com/tx/${signature}?cluster=devnet`);
console.log(`\nNext: set SOLANA_AGENT_SECRET_KEY in Vercel to the new key and redeploy production now.`);
process.exit(0);
