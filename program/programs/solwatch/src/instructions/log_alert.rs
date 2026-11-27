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
    require!(
        (MIN_SEVERITY..=MAX_SEVERITY).contains(&args.severity),
        SolWatchError::InvalidSeverity
    );
    require!(args.category < CATEGORY_COUNT, SolWatchError::InvalidCategory);

    let now = Clock::get()?.unix_timestamp;
    let registry = &mut ctx.accounts.registry;
    let index = registry.alert_count;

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

    registry.alert_count = index
        .checked_add(1)
        .ok_or(SolWatchError::CounterOverflow)?;
    if args.severity == MAX_SEVERITY {
        registry.critical_count = registry
            .critical_count
            .checked_add(1)
            .ok_or(SolWatchError::CounterOverflow)?;
    }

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
