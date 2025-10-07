use anchor_lang::prelude::*;
use core::mem::size_of;

#[account]
pub struct Whitelist {
    pub bump: u8,
    pub admin: Pubkey,
    pub addresses: Vec<Pubkey>,
}

impl Whitelist {
    pub fn space(addresses: Vec<Pubkey>) -> usize {
        Whitelist::DISCRIMINATOR.len()
            + size_of::<u8>()
            + size_of::<Pubkey>()
            + 4
            + (addresses.len() * size_of::<Pubkey>())
    }
}
