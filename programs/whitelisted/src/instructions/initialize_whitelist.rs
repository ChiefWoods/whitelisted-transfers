use anchor_lang::prelude::*;

use crate::{Whitelist, WHITELIST_SEED};

#[derive(Accounts)]
#[instruction(addresses: Vec<Pubkey>)]
pub struct InitializeWhitelist<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = Whitelist::space(addresses),
        seeds = [WHITELIST_SEED],
        bump
    )]
    pub whitelist: Account<'info, Whitelist>,
    pub system_program: Program<'info, System>,
}

impl<'info> InitializeWhitelist<'info> {
    pub fn handler(ctx: Context<InitializeWhitelist>, addresses: Vec<Pubkey>) -> Result<()> {
        let InitializeWhitelist {
            admin, whitelist, ..
        } = ctx.accounts;

        whitelist.set_inner(Whitelist {
            addresses,
            admin: admin.key(),
            bump: ctx.bumps.whitelist,
        });

        Ok(())
    }
}
