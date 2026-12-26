use anchor_lang::prelude::*;

use crate::{
    error::SolWatchError, Alert, AlertLogged, Registry, ALERT_SEED, CATEGORY_COUNT, MAX_SEVERITY,
    MIN_SEVERITY, REGISTRY_SEED,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct LogAlertArgs {
    pub url_hash: [u8; 32],
    pub content_hash: [u8; 32],
    pub summary_hash: [u8; 32],
    pub severity: u8,
    pub category: u8,
}

impl LogAlertArgs {
    pub fn validate(&self) -> Result<()> {
        require!(
            (MIN_SEVERITY..=MAX_SEVERITY).contains(&self.severity),
            SolWatchError::InvalidSeverity
        );
        require!(self.category < CATEGORY_COUNT, SolWatchError::InvalidCategory);
        Ok(())
    }
}

/// Legacy: one Alert account per alert. Kept so the accounts created before
/// `record_alert` stay decodable from the IDL; the app no longer calls it.
/// Its seeds use the signer, so it stops working on a rotated registry.
#[derive(Accounts)]
pub struct LogAlert<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [REGISTRY_SEED, authority.key().as_ref()],
        bump = registry.bump,
        has_one = authority @ SolWatchError::Unauthorized,
    )]
    pub registry: Account<'info, Registry>,

    #[account(
        init,
        payer = authority,
        space = 8 + Alert::INIT_SPACE,
        seeds = [ALERT_SEED, registry.key().as_ref(), &registry.alert_count.to_le_bytes()],
        bump,
    )]
    pub alert: Account<'info, Alert>,

    pub system_program: Program<'info, System>,
}

pub fn handle_log_alert(ctx: Context<LogAlert>, args: LogAlertArgs) -> Result<()> {
    args.validate()?;

    let now = Clock::get()?.unix_timestamp;
    let registry = &mut ctx.accounts.registry;
    let index = registry.record(args.severity)?;

    let alert = &mut ctx.accounts.alert;
    alert.registry = registry.key();
    alert.index = index;
    alert.url_hash = args.url_hash;
    alert.content_hash = args.content_hash;
    alert.summary_hash = args.summary_hash;
    alert.severity = args.severity;
    alert.category = args.category;
    alert.logged_at = now;
    alert.bump = ctx.bumps.alert;

    emit!(AlertLogged {
        registry: registry.key(),
        alert: alert.key(),
        index,
        url_hash: args.url_hash,
        summary_hash: args.summary_hash,
        severity: args.severity,
        category: args.category,
        logged_at: now,
    });
    Ok(())
}
