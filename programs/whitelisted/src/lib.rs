pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

use spl_discriminator::discriminator::SplDiscriminate;
use spl_transfer_hook_interface::instruction::{
    ExecuteInstruction, InitializeExtraAccountMetaListInstruction,
};

declare_id!("72qbVVJmknSGm7xhKccuP4PVhJCX8YnLPoe6Jau7LcFo");

#[program]
pub mod whitelisted {

    use super::*;

    pub fn initialize_whitelist(
        ctx: Context<InitializeWhitelist>,
        addresses: Vec<Pubkey>,
    ) -> Result<()> {
        InitializeWhitelist::handler(ctx, addresses)
    }

    pub fn update_whitelist(
        ctx: Context<UpdateWhitelist>,
        addresses: Vec<Pubkey>,
        is_add: bool,
    ) -> Result<()> {
        UpdateWhitelist::handler(ctx, addresses, is_add)
    }

    #[instruction(discriminator = InitializeExtraAccountMetaListInstruction::SPL_DISCRIMINATOR_SLICE)]
    pub fn initialize_extra_account_meta_list(
        ctx: Context<InitializeExtraAccountMetaList>,
    ) -> Result<()> {
        InitializeExtraAccountMetaList::handler(ctx)
    }

    #[instruction(discriminator = ExecuteInstruction::SPL_DISCRIMINATOR_SLICE)]
    pub fn transfer_hook(ctx: Context<TransferHook>, amount: u64) -> Result<()> {
        TransferHook::handler(ctx, amount)
    }
}
