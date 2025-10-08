import { PublicKey } from "@solana/web3.js";
import { WHITELISTED_PROGRAM_ID } from "./constants";

export function getConfigPda() {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("config")],
    WHITELISTED_PROGRAM_ID
  )[0];
}

export function getWhitelistPda(address: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("whitelist"), address.toBuffer()],
    WHITELISTED_PROGRAM_ID
  )[0];
}
