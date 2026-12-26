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
    anchor_lang::{solana_program::bpf_loader_upgradeable, Event},
    base64::{engine::general_purpose::STANDARD, Engine},
    solwatch::{
        Alert, AlertRecorded, AuthorityRotated, LogAlertArgs, Registry, ALERT_SEED, REGISTRY_SEED,
    },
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
        self.send_all(&[ix], signer).map(|_| ())
    }

    /// Sends the instructions in one transaction and returns its logs.
    fn send_all(&mut self, ixs: &[Instruction], signer: &Keypair) -> Result<Vec<String>, String> {
        let blockhash = self.svm.latest_blockhash();
        let msg = Message::new_with_blockhash(ixs, Some(&signer.pubkey()), &blockhash);
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[signer]).unwrap();
        let res = self
            .svm
            .send_transaction(tx)
            .map(|meta| meta.logs)
            .map_err(|e| format!("{:?}", e.err));
        self.svm.expire_blockhash();
        res
    }

    fn read<T: AccountDeserialize>(&self, key: &Pubkey) -> T {
        let account = self.svm.get_account(key).expect("account missing");
        T::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    /// LiteSVM deploys programs without an upgrade authority: write one into
    /// the ProgramData header (u32 tag, u64 slot, Option<Pubkey> at byte 12).
    fn set_upgrade_authority(&mut self, program: &Pubkey, authority: Option<Pubkey>) {
        let key = program_data_address(program);
        let mut account = self.svm.get_account(&key).expect("program data missing");
        account.data[12..45].fill(0);
        if let Some(authority) = authority {
            account.data[12] = 1;
            account.data[13..45].copy_from_slice(authority.as_ref());
        }
        self.svm.set_account(key, account).unwrap();
    }

    /// A funded keypair.
    fn wallet(&mut self) -> Keypair {
        let wallet = Keypair::new();
        self.svm.airdrop(&wallet.pubkey(), 1_000_000_000).unwrap();
        wallet
    }
}

fn program_data_address(program: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[program.as_ref()], &bpf_loader_upgradeable::id()).0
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

/// `registry_owner` decides which registry is targeted, `signer` who signs.
fn record_alert_ix(signer: &Pubkey, registry_owner: &Pubkey, args: LogAlertArgs) -> Instruction {
    Instruction::new_with_bytes(
        solwatch::id(),
        &solwatch::instruction::RecordAlert { args }.data(),
        solwatch::accounts::RecordAlert {
            authority: *signer,
            registry: registry_pda(registry_owner),
        }
        .to_account_metas(None),
    )
}

/// `program_data` is a parameter so tests can pass another program's.
fn rotate_ix(admin: &Pubkey, program_data: &Pubkey, registry: &Pubkey, new_authority: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solwatch::id(),
        &solwatch::instruction::RotateAuthority { new_authority }.data(),
        solwatch::accounts::RotateAuthority {
            admin: *admin,
            program_data: *program_data,
            registry: *registry,
        }
        .to_account_metas(None),
    )
}

fn solwatch_rotate_ix(admin: &Pubkey, registry: &Pubkey, new_authority: Pubkey) -> Instruction {
    rotate_ix(admin, &program_data_address(&solwatch::id()), registry, new_authority)
}

/// Decodes every event of type E from "Program data:" log lines.
fn events<E: Event>(logs: &[String]) -> Vec<E> {
    logs.iter()
        .filter_map(|line| line.strip_prefix("Program data: "))
        .map(|b64| STANDARD.decode(b64).unwrap())
        .filter(|data| data.starts_with(E::DISCRIMINATOR))
        .map(|data| E::deserialize(&mut &data[E::DISCRIMINATOR.len()..]).unwrap())
        .collect()
}

fn recorded_events(logs: &[String]) -> Vec<AlertRecorded> {
    events(logs)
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

#[test]
fn record_alert_emits_the_hashes_without_creating_an_account() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();
    let balance_before = env.svm.get_balance(&me).unwrap();

    let logs = env.send_all(&[record_alert_ix(&me, &me, args(3, 4, 20))], &agent).unwrap();

    let events = recorded_events(&logs);
    assert_eq!(events.len(), 1);
    let event = &events[0];
    assert_eq!(event.registry, registry_pda(&me));
    assert_eq!(event.index, 0);
    assert_eq!(event.url_hash, [20; 32]);
    assert_eq!(event.content_hash, [21; 32]);
    assert_eq!(event.summary_hash, [22; 32]);
    assert_eq!(event.severity, 3);
    assert_eq!(event.category, 4);

    let registry: Registry = env.read(&registry_pda(&me));
    assert_eq!(registry.alert_count, 1);
    assert_eq!(registry.critical_count, 1);

    // Only the transaction fee is paid: no rent goes into a new account.
    assert_eq!(balance_before - env.svm.get_balance(&me).unwrap(), 5_000);
    assert!(env.svm.get_account(&alert_pda(&registry_pda(&me), 0)).is_none());
}

#[test]
fn concurrent_record_alerts_get_distinct_indexes() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();

    // Built from the same registry state, as when one page change alerts many
    // users at once: with per-alert PDAs all but one of these failed.
    let ixs: Vec<_> = (0..3).map(|i| record_alert_ix(&me, &me, args(1, 0, i * 10))).collect();
    let logs = env.send_all(&ixs, &agent).unwrap();

    let indexes: Vec<u64> = recorded_events(&logs).iter().map(|e| e.index).collect();
    assert_eq!(indexes, vec![0, 1, 2]);
}

#[test]
fn record_alert_continues_the_legacy_numbering() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();
    env.send(log_alert_ix(&me, &me, 0, args(1, 0, 1)), &agent).unwrap();

    let logs = env.send_all(&[record_alert_ix(&me, &me, args(1, 0, 2))], &agent).unwrap();
    assert_eq!(recorded_events(&logs)[0].index, 1);
}

#[test]
fn record_alert_rejects_out_of_range_severity_and_category() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let me = agent.pubkey();
    env.send(init_registry_ix(&me), &agent).unwrap();

    assert!(env.send(record_alert_ix(&me, &me, args(0, 0, 1)), &agent).is_err());
    assert!(env.send(record_alert_ix(&me, &me, args(4, 0, 1)), &agent).is_err());
    assert!(env.send(record_alert_ix(&me, &me, args(1, 7, 1)), &agent).is_err());

    let registry: Registry = env.read(&registry_pda(&me));
    assert_eq!(registry.alert_count, 0);
}

#[test]
fn record_alert_rejects_a_signer_that_does_not_own_the_registry() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();

    let intruder = Keypair::new();
    env.svm.airdrop(&intruder.pubkey(), 1_000_000_000).unwrap();
    let ix = record_alert_ix(&intruder.pubkey(), &agent.pubkey(), args(3, 4, 1));
    assert!(env.send(ix, &intruder).is_err());

    let registry: Registry = env.read(&registry_pda(&agent.pubkey()));
    assert_eq!(registry.alert_count, 0);
}

#[test]
fn rotate_authority_moves_the_registry_to_a_new_key() {
    let mut env = Env::new();
    let old = env.agent.insecure_clone();
    let registry = registry_pda(&old.pubkey());
    env.send(init_registry_ix(&old.pubkey()), &old).unwrap();
    env.send(record_alert_ix(&old.pubkey(), &old.pubkey(), args(3, 4, 1)), &old).unwrap();

    let admin = env.wallet();
    env.set_upgrade_authority(&solwatch::id(), Some(admin.pubkey()));
    let new = env.wallet();
    let logs = env
        .send_all(&[solwatch_rotate_ix(&admin.pubkey(), &registry, new.pubkey())], &admin)
        .unwrap();

    let rotated: Vec<AuthorityRotated> = events(&logs);
    assert_eq!(rotated.len(), 1);
    assert_eq!(rotated[0].registry, registry);
    assert_eq!(rotated[0].old_authority, old.pubkey());
    assert_eq!(rotated[0].new_authority, new.pubkey());

    let state: Registry = env.read(&registry);
    assert_eq!(state.authority, new.pubkey());
    assert_eq!(state.alert_count, 1);
    assert_eq!(state.critical_count, 1);

    // The old key is locked out; the new one writes to the same registry,
    // continuing the numbering. record_alert_ix targets registry_pda(old).
    assert!(env.send(record_alert_ix(&old.pubkey(), &old.pubkey(), args(1, 0, 2)), &old).is_err());
    let logs = env
        .send_all(&[record_alert_ix(&new.pubkey(), &old.pubkey(), args(1, 0, 3))], &new)
        .unwrap();
    let recorded = recorded_events(&logs);
    assert_eq!(recorded[0].registry, registry);
    assert_eq!(recorded[0].index, 1);
}

#[test]
fn rotate_authority_rejects_anyone_but_the_upgrade_authority() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let registry = registry_pda(&agent.pubkey());
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();
    let admin = env.wallet();
    env.set_upgrade_authority(&solwatch::id(), Some(admin.pubkey()));

    // Neither the agent key itself nor a stranger can move the registry.
    let intruder = env.wallet();
    for signer in [&agent, &intruder] {
        let ix = solwatch_rotate_ix(&signer.pubkey(), &registry, intruder.pubkey());
        assert!(env.send(ix, signer).is_err());
    }
    let state: Registry = env.read(&registry);
    assert_eq!(state.authority, agent.pubkey());
}

#[test]
fn rotate_authority_rejects_another_programs_upgrade_authority() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let registry = registry_pda(&agent.pubkey());
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();
    let admin = env.wallet();
    env.set_upgrade_authority(&solwatch::id(), Some(admin.pubkey()));

    // The intruder controls a program of their own and passes its ProgramData.
    let intruder = env.wallet();
    let other_program = Pubkey::new_unique();
    env.svm.add_program(other_program, PROGRAM_SO).unwrap();
    env.set_upgrade_authority(&other_program, Some(intruder.pubkey()));
    let other_data = program_data_address(&other_program);

    let ix = rotate_ix(&intruder.pubkey(), &other_data, &registry, intruder.pubkey());
    assert!(env.send(ix, &intruder).is_err());

    let state: Registry = env.read(&registry);
    assert_eq!(state.authority, agent.pubkey());
}

#[test]
fn rotate_authority_is_impossible_once_the_program_is_immutable() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let registry = registry_pda(&agent.pubkey());
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();
    env.set_upgrade_authority(&solwatch::id(), None);

    let anyone = env.wallet();
    assert!(env.send(solwatch_rotate_ix(&anyone.pubkey(), &registry, anyone.pubkey()), &anyone).is_err());
}

#[test]
fn rotate_authority_rejects_the_current_key() {
    let mut env = Env::new();
    let agent = env.agent.insecure_clone();
    let registry = registry_pda(&agent.pubkey());
    env.send(init_registry_ix(&agent.pubkey()), &agent).unwrap();
    let admin = env.wallet();
    env.set_upgrade_authority(&solwatch::id(), Some(admin.pubkey()));

    assert!(env.send(solwatch_rotate_ix(&admin.pubkey(), &registry, agent.pubkey()), &admin).is_err());
}
