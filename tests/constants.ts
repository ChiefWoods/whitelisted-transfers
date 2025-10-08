import { PublicKey } from "@solana/web3.js";
import idl from "../target/idl/whitelisted.json";

export const WHITELISTED_PROGRAM_ID = new PublicKey(idl.address);
export const MINT_DECIMALS = 6;
