use anchor_lang::{prelude::*, solana_program::bpf_loader_upgradeable};

use crate::{error::SolWatchError, AuthorityRotated, Registry};

/// Hands a registry to a new agent key. Only the program's upgrade authority
/// (a hardware wallet, kept offline) can sign it, so a leaked agent key can be
/// replaced without ever using it. The registry keeps its address, so proofs
/// already recorded in it stay valid.
#[derive(Accounts)]
pub struct RotateAuthority<'info> {
    pub admin: Signer<'info>,

    /// CHECK: this program's ProgramData account (address and owner checked
    /// here); its header is read by hand in `upgrade_authority`.
    #[account(
        address = program_data_address() @ SolWatchError::NotUpgradeAuthority,
        owner = bpf_loader_upgradeable::ID @ SolWatchError::NotUpgradeAuthority,
    )]
    pub program_data: UncheckedAccount<'info>,

    #[account(mut)]
    pub registry: Account<'info, Registry>,
}

/// The ProgramData account of this program: ["<program id>"] under the
/// upgradeable loader.
fn program_data_address() -> Pubkey {
    Pubkey::find_program_address(&[crate::ID.as_ref()], &bpf_loader_upgradeable::ID).0
}

/// Upgrade authority stored in a ProgramData header: u32 tag (3 = ProgramData),
/// u64 slot, then Option<Pubkey> (1 byte, 32 bytes). Read by hand because
/// deserializing it with Anchor's `ProgramData` adds ~60 KB to the program.
fn upgrade_authority(data: &[u8]) -> Option<Pubkey> {
    const PROGRAM_DATA_TAG: [u8; 4] = 3u32.to_le_bytes();
    let header = data.get(..45)?;
    if header[..4] != PROGRAM_DATA_TAG || header[12] != 1 {
        return None;
    }
    Pubkey::try_from(&header[13..45]).ok()
}

pub fn handle_rotate_authority(ctx: Context<RotateAuthority>, new_authority: Pubkey) -> Result<()> {
    let authority = upgrade_authority(&ctx.accounts.program_data.try_borrow_data()?);
    require!(
        authority == Some(ctx.accounts.admin.key()),
        SolWatchError::NotUpgradeAuthority
    );

    let registry = &mut ctx.accounts.registry;
    let old_authority = registry.authority;
    require_keys_neq!(new_authority, old_authority, SolWatchError::SameAuthority);

    registry.authority = new_authority;
    emit!(AuthorityRotated {
        registry: registry.key(),
        old_authority,
        new_authority,
        rotated_at: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
