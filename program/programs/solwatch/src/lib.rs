pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("2C4pPTDk8JEYxEJbvFQwsZ3SwAyhxkHRyNEZW5wYKTKA");

/// SolWatch keeps a tamper-evident, timestamped trail of the alerts its AI
/// agent raises about Solana protocol announcements.
#[program]
pub mod solwatch {
    use super::*;

    /// Creates the alert registry for the signing agent wallet.
    pub fn init_registry(ctx: Context<InitRegistry>) -> Result<()> {
        instructions::init_registry::handle_init_registry(ctx)
    }

    /// Legacy: records the hashes of one alert in a new sequential PDA.
    /// Superseded by `record_alert`; kept for the accounts it already created.
    pub fn log_alert(ctx: Context<LogAlert>, args: LogAlertArgs) -> Result<()> {
        instructions::log_alert::handle_log_alert(ctx, args)
    }

    /// Records the hashes of one alert as an `AlertRecorded` event.
    pub fn record_alert(ctx: Context<RecordAlert>, args: LogAlertArgs) -> Result<()> {
        instructions::record_alert::handle_record_alert(ctx, args)
    }

    /// Replaces the agent key of a registry. Signed by the program upgrade
    /// authority; existing proofs keep pointing at the same registry.
    pub fn rotate_authority(ctx: Context<RotateAuthority>, new_authority: Pubkey) -> Result<()> {
        instructions::rotate_authority::handle_rotate_authority(ctx, new_authority)
    }
}
