/// Seed for the per-agent registry PDA: ["registry", authority].
pub const REGISTRY_SEED: &[u8] = b"registry";

/// Seed for each alert PDA: ["alert", registry, index (u64 LE)].
pub const ALERT_SEED: &[u8] = b"alert";

/// Severity scale used by the agent: 1 = info, 2 = notable, 3 = critical.
pub const MIN_SEVERITY: u8 = 1;
pub const MAX_SEVERITY: u8 = 3;

/// Number of alert categories the agent can assign (0..CATEGORY_COUNT).
/// 0 pool_launch, 1 token_launch, 2 protocol_update, 3 governance,
/// 4 security, 5 partnership, 6 other.
pub const CATEGORY_COUNT: u8 = 7;
