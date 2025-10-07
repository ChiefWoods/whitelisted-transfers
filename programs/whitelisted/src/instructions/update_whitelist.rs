use anchor_lang::{
    prelude::*,
    system_program::{transfer, Transfer},
};
use std::mem::size_of;

use crate::{error::WhitelistedError, Whitelist, WHITELIST_SEED};

#[derive(Accounts)]
#[instruction(addresses: Vec<Pubkey>, is_add: bool)]
pub struct UpdateWhitelist<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        mut,
        seeds = [WHITELIST_SEED],
        bump = whitelist.bump,
        has_one = admin @ WhitelistedError::InvalidAdmin,
    )]
    pub whitelist: Account<'info, Whitelist>,
    pub system_program: Program<'info, System>,
}

impl<'info> UpdateWhitelist<'info> {
    pub fn handler(
        ctx: Context<UpdateWhitelist>,
        addresses: Vec<Pubkey>,
        is_add: bool,
    ) -> Result<()> {
        let UpdateWhitelist {
            admin, whitelist, ..
        } = ctx.accounts;

        let current_size = whitelist.to_account_info().data_len();

        if is_add {
            let new_size = current_size + size_of::<Pubkey>() * addresses.len();
            let rent_diff =
                Rent::get()?.minimum_balance(new_size) - whitelist.to_account_info().get_lamports();

            transfer(
                CpiContext::new(
                    ctx.accounts.system_program.to_account_info(),
                    Transfer {
                        from: admin.to_account_info(),
                        to: whitelist.to_account_info(),
                    },
                ),
                rent_diff,
            )?;

            whitelist.to_account_info().resize(new_size)?;

            for address in addresses {
                if !whitelist.addresses.contains(&address) {
                    whitelist.addresses.push(address);
                }
            }
        } else {
            let new_size = current_size - size_of::<Pubkey>() * addresses.len();

            for address in addresses {
                if let Some(pos) = whitelist.addresses.iter().position(|x| *x == address) {
                    whitelist.addresses.remove(pos);
                }
            }

            let rent_diff =
                whitelist.to_account_info().lamports() - Rent::get()?.minimum_balance(new_size);

            whitelist.to_account_info().sub_lamports(rent_diff)?;
            admin.to_account_info().add_lamports(rent_diff)?;

            whitelist.to_account_info().resize(new_size)?;
        }

        Ok(())
    }
}
