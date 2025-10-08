import { Program } from "@coral-xyz/anchor";
import { Whitelisted } from "../target/types/whitelisted";
import { PublicKey } from "@solana/web3.js";

export async function fetchConfigAcc(
  program: Program<Whitelisted>,
  configPda: PublicKey
) {
  return program.account.config.fetchNullable(configPda);
}

export async function fetchWhitelistAcc(
  program: Program<Whitelisted>,
  whitelistPda: PublicKey
) {
  return program.account.whitelist.fetchNullable(whitelistPda);
}
