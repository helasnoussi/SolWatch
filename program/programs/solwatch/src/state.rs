use anchor_lang::prelude::*;

/// One registry per agent wallet. Counts alerts so every alert gets a unique,
/// sequential PDA that anyone can enumerate.
#[account]
#[derive(InitSpace)]
pub struct Registry {
    pub authority: Pubkey,
    pub alert_count: u64,
    pub critical_count: u64,
    pub created_at: i64,
    pub bump: u8,
}

/// Timestamped proof of one alert. Only hashes are stored: the full text lives
/// off-chain, and anyone can recompute the hashes to check it was not altered.
#[account]
#[derive(InitSpace)]
pub struct Alert {
    pub registry: Pubkey,
    pub index: u64,
    /// sha256 of the watched page URL
    pub url_hash: [u8; 32],
    /// sha256 of the page content the agent analysed
    pub content_hash: [u8; 32],
    /// sha256 of the AI summary that was spoken to the user
    pub summary_hash: [u8; 32],
    pub severity: u8,
    pub category: u8,
    pub logged_at: i64,
    pub bump: u8,
}

#[event]
pub struct AlertLogged {
    pub registry: Pubkey,
    pub alert: Pubkey,
    pub index: u64,
    pub url_hash: [u8; 32],
    pub summary_hash: [u8; 32],
    pub severity: u8,
    pub category: u8,
    pub logged_at: i64,
}
