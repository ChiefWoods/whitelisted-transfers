import { Program } from "@coral-xyz/anchor";
import { Whitelisted } from "../target/types/whitelisted";
import { PublicKey } from "@solana/web3.js";
import { WHITELISTED_PROGRAM_ID } from "./constants";

export function getWhitelistPda(program: Program<Whitelisted>) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("whitelist")],
    WHITELISTED_PROGRAM_ID
  )[0];
}
