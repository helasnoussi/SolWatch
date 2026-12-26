use anchor_lang::prelude::*;

/// Created at ["registry", first agent key]. Counts alerts so every alert gets
/// a unique, sequential index. `authority` can later be rotated by the program
/// upgrade authority, so the address does not always match the current key.
#[account]
#[derive(InitSpace)]
pub struct Registry {
    pub authority: Pubkey,
    pub alert_count: u64,
    pub critical_count: u64,
    pub created_at: i64,
    pub bump: u8,
}

impl Registry {
    /// Counts one more alert and returns its index.
    pub fn record(&mut self, severity: u8) -> Result<u64> {
        let index = self.alert_count;
        self.alert_count = index
            .checked_add(1)
            .ok_or(crate::error::SolWatchError::CounterOverflow)?;
        if severity == crate::MAX_SEVERITY {
            self.critical_count = self
                .critical_count
                .checked_add(1)
                .ok_or(crate::error::SolWatchError::CounterOverflow)?;
        }
        Ok(index)
    }
}

/// Legacy timestamped proof of one alert. Only hashes are stored: the full text lives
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

/// Emitted by `record_alert`: the whole proof lives in the transaction.
#[event]
pub struct AlertRecorded {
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
}

/// Emitted by `rotate_authority`: the on-chain history of agent keys.
#[event]
pub struct AuthorityRotated {
    pub registry: Pubkey,
    pub old_authority: Pubkey,
    pub new_authority: Pubkey,
    pub rotated_at: i64,
}

/// Emitted by the legacy `log_alert`.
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
