use anchor_lang::prelude::*;

use crate::{error::SolWatchError, AlertRecorded, LogAlertArgs, Registry};

#[derive(Accounts)]
pub struct RecordAlert<'info> {
    pub authority: Signer<'info>,

    /// Checked by its stored authority, not by its seeds: after
    /// `rotate_authority` the address still derives from the first agent key.
    #[account(mut, has_one = authority @ SolWatchError::Unauthorized)]
    pub registry: Account<'info, Registry>,
}

/// Proves one alert with an `AlertRecorded` event instead of a new account:
/// costs only the transaction fee, and concurrent alerts cannot collide since
/// no address depends on the counter. The proof is the transaction signature.
pub fn handle_record_alert(ctx: Context<RecordAlert>, args: LogAlertArgs) -> Result<()> {
    args.validate()?;
    let registry = &mut ctx.accounts.registry;
    let index = registry.record(args.severity)?;

    emit!(AlertRecorded {
        registry: registry.key(),
        index,
        url_hash: args.url_hash,
        content_hash: args.content_hash,
        summary_hash: args.summary_hash,
        severity: args.severity,
        category: args.category,
        logged_at: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
