# Rotating the agent key

The agent key (`SOLANA_AGENT_SECRET_KEY` on Vercel) signs every alert proof. If it leaks, or as routine hygiene, hand the registry to a new key with `rotate_authority`, signed by the program upgrade authority (the Ledger, `411A…mjvF`). The registry keeps its address (`AGENT_REGISTRY`, `8os4…LaU7`), so every existing proof stays valid.

Between step 4 and step 5 alerts fail (`Unauthorized`): do them back to back.

## Before you start

- Ledger: unlocked, Solana app open, **blind signing on**, Ledger Wallet closed, USB cable.
- `~/.config/solana/id.json` (`2Jt4…`) has a little SOL: it pays the fees, the Ledger holds none.
- Rehearse on a Surfpool fork first if anything changed since the last run (see the end).

## 1. Upgrade the program (once, if `rotate_authority` is not deployed yet)

```bash
cd program && anchor build
solana program deploy "$CARGO_TARGET_DIR/deploy/solwatch.so" \
  --program-id 2C4pPTDk8JEYxEJbvFQwsZ3SwAyhxkHRyNEZW5wYKTKA \
  --upgrade-authority "usb://ledger?key=0" --url devnet
```

The CLI extends the program account when the new build is larger (about 10 KB more for this one).

## 2. Create and fund the new agent key

```bash
solana-keygen new --no-bip39-passphrase -o ~/.config/solwatch/agent-$(date +%F).json
chmod 600 ~/.config/solwatch/agent-*.json
solana transfer <new pubkey> 0.25 --allow-unfunded-recipient --url devnet
```

The agent pays the fee of every alert (5,000 lamports each).

## 3. Install the Ledger libraries (not saved in package.json)

```bash
cd app
npm i --no-save @ledgerhq/hw-transport-node-hid@6.33.5 @ledgerhq/hw-app-solana@7.13.0
```

## 4. Rotate

```bash
npx tsx scripts/rotate-agent-key.mts --new-authority <new pubkey> --ledger
```

The script checks the upgrade authority, the registry and the new key's balance, prints a summary, and sends only after you type `rotate` and approve on the Ledger. It ends by reading the registry back.

## 5. Switch Vercel to the new key, right away

```bash
cd ..   # repo root
npx vercel env rm SOLANA_AGENT_SECRET_KEY production --scope sol-watch
npx vercel env add SOLANA_AGENT_SECRET_KEY production --sensitive --scope sol-watch   # paste the JSON array
npx vercel deploy --prod --scope sol-watch
```

Then check that the next alert gets a proof (a new transaction on `8os4…` that succeeds).

## Roll back

Run step 4 again with `--new-authority` set to the previous key, and put the previous key back in Vercel. Both need the Ledger.

## Rehearsal on a Surfpool fork of devnet

1. `surfpool start --network devnet --no-deploy --ci` in an empty folder.
2. Write a test key as upgrade authority into the ProgramData account (`3SZV…RjTS`) with the `surfnet_setAccount` cheatcode: header bytes 12 = `1`, 13..45 = the test key.
3. Step 1 with `--upgrade-authority test-admin.json --url http://127.0.0.1:8899`.
4. Step 4 with `--admin-keypair test-admin.json --rpc http://127.0.0.1:8899`.
5. Record an alert with the new key: `logAlertOnchain` with `SOLANA_RPC_URL=http://127.0.0.1:8899 SOLANA_WS_URL=ws://127.0.0.1:8900`; the registry's `alert_count` goes up by one.

Last full rehearsal: 2026-12-26 (upgrade, rotation, alert with the new key in the same registry, repeat refused, wrong admin refused).
