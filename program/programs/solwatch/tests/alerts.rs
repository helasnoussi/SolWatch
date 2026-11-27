//! LiteSVM tests for the SolWatch registry. Run `anchor build` first so the
//! compiled program exists in the target directory.

use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    solwatch::{Alert, LogAlertArgs, Registry, ALERT_SEED, REGISTRY_SEED},
};

const PROGRAM_SO: &[u8] = include_bytes!(concat!(
    env!("CARGO_TARGET_TMPDIR"),
    "/../deploy/solwatch.so"
));

struct Env {
    svm: LiteSVM,
    agent: Keypair,
}

impl Env {
    fn new() -> Self {
        let mut svm = LiteSVM::new();
        svm.add_program(solwatch::id(), PROGRAM_SO).unwrap();
        let agent = Keypair::new();
        svm.airdrop(&agent.pubkey(), 2_000_000_000).unwrap();
        Self { svm, agent }
    }

    fn send(&mut self, ix: Instruction, signer: &Keypair) -> Result<(), String> {
        let blockhash = self.svm.latest_blockhash();
        let msg = Message::new_with_blockhash(&[ix], Some(&signer.pubkey()), &blockhash);
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[signer]).unwrap();
        let res = self.svm.send_transaction(tx).map(|_| ()).map_err(|e| format!("{:?}", e.err));
        self.svm.expire_blockhash();
        res
    }

    fn read<T: AccountDeserialize>(&self, key: &Pubkey) -> T {
        let account = self.svm.get_account(key).expect("account missing");
        T::try_deserialize(&mut account.data.as_slice()).unwrap()
    }
}

fn registry_pda(authority: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[REGISTRY_SEED, authority.as_ref()], &solwatch::id()).0
}

fn alert_pda(registry: &Pubkey, index: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[ALERT_SEED, registry.as_ref(), &index.to_le_bytes()],
        &solwatch::id(),
    )
    .0
}

fn init_registry_ix(authority: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solwatch::id(),
        &solwatch::instruction::InitRegistry {}.data(),
        solwatch::accounts::InitRegistry {
            authority: *authority,
            registry: registry_pda(authority),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

/// `registry_owner` decides which registry is targeted, `signer` who signs.
fn log_alert_ix(signer: &Pubkey, registry_owner: &Pubkey, index: u64, args: LogAlertArgs) -> Instruction {
    let registry = registry_pda(registry_owner);
    Instruction::new_with_bytes(
        solwatch::id(),
        &solwatch::instruction::LogAlert { args }.data(),
        solwatch::accounts::LogAlert {
            authority: *signer,
            registry,
            alert: alert_pda(&registry, index),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn args(severity: u8, category: u8, seed: u8) -> LogAlertArgs {
    LogAlertArgs {
        url_hash: [seed; 32],
        content_hash: [seed.wrapping_add(1); 32],
        summary_hash: [seed.wrapping_add(2); 32],
        severity,
        category,
    }
}

#[test]
fn init_registry_sets_authority_and_zero_counts() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();

    let registry: Registry = env.read(&registry_pda(&agent.pubkey()));
    assert_eq!(registry.authority, agent.pubkey());
    assert_eq!(registry.alert_count, 0);
    assert_eq!(registry.critical_count, 0);

    // A second init for the same agent must fail (PDA already exists).
    assert!(env.send(init_registry_ix(&agent.pubkey()), &agent).is_err());
}

#[test]
fn log_alert_stores_hashes_and_increments_counters() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();

    env.send(log_alert_ix(&me, &me, 0, args(2, 2, 10)), &agent).unwrap();
    env.send(log_alert_ix(&me, &me, 1, args(3, 4, 20)), &agent).unwrap();

    let registry_key = registry_pda(&me);
    let registry: Registry = env.read(&registry_key);
    assert_eq!(registry.alert_count, 2);
    assert_eq!(registry.critical_count, 1);

    let second: Alert = env.read(&alert_pda(&registry_key, 1));
    assert_eq!(second.registry, registry_key);
    assert_eq!(second.index, 1);
    assert_eq!(second.url_hash, [20; 32]);
    assert_eq!(second.content_hash, [21; 32]);
    assert_eq!(second.summary_hash, [22; 32]);
    assert_eq!(second.severity, 3);
    assert_eq!(second.category, 4);
}

#[test]
fn log_alert_rejects_out_of_range_severity_and_category() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();

    assert!(env.send(log_alert_ix(&me, &me, 0, args(0, 0, 1)), &agent).is_err());
    assert!(env.send(log_alert_ix(&me, &me, 0, args(4, 0, 1)), &agent).is_err());
    assert!(env.send(log_alert_ix(&me, &me, 0, args(1, 7, 1)), &agent).is_err());

    let registry: Registry = env.read(&registry_pda(&me));
    assert_eq!(registry.alert_count, 0);
}

#[test]
fn log_alert_rejects_a_signer_that_does_not_own_the_registry() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();

    let intruder = Keypair::new();
    env.svm.airdrop(&intruder.pubkey(), 1_000_000_000).unwrap();
    let ix = log_alert_ix(&intruder.pubkey(), &agent.pubkey(), 0, args(3, 4, 1));
    assert!(env.send(ix, &intruder).is_err());

    let registry: Registry = env.read(&registry_pda(&agent.pubkey()));
    assert_eq!(registry.alert_count, 0);
}

#[test]
fn log_alert_rejects_a_skipped_index() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();

    // Index 5 does not match alert_count (0), so the PDA seeds don't match.
    assert!(env.send(log_alert_ix(&me, &me, 5, args(1, 0, 1)), &agent).is_err());
}
