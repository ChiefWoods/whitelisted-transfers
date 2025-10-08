import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  Signer,
} from "@solana/web3.js";
import { AccountInfoBytes, LiteSVM } from "litesvm";
import { fromWorkspace, LiteSVMProvider } from "anchor-litesvm";
import { AnchorError, Idl, Program } from "@coral-xyz/anchor";
import { Whitelisted } from "../target/types/whitelisted";
import idl from "../target/idl/whitelisted.json";
import { expect } from "bun:test";
import {
  ACCOUNT_SIZE,
  ACCOUNT_TYPE_SIZE,
  AccountLayout,
  AccountType,
  ExtensionType,
  getAssociatedTokenAddressSync,
  LENGTH_SIZE,
  MINT_SIZE,
  MintLayout,
  TOKEN_2022_PROGRAM_ID,
  TRANSFER_HOOK_ACCOUNT_SIZE,
  TRANSFER_HOOK_SIZE,
  TransferHookAccountLayout,
  TransferHookLayout,
  TYPE_SIZE,
} from "@solana/spl-token";

export async function getSetup(
  accounts: { pubkey: PublicKey; account: AccountInfoBytes }[] = []
) {
  const litesvm = fromWorkspace("./");
  litesvm.withLogBytesLimit(null);

  for (const { pubkey, account } of accounts) {
    litesvm.setAccount(new PublicKey(pubkey), {
      data: account.data,
      executable: account.executable,
      lamports: account.lamports,
      owner: account.owner,
    });
  }

  const provider = new LiteSVMProvider(litesvm);
  const program = new Program<Whitelisted>(idl, provider);

  return { litesvm, program };
}

export function fundedSystemAccountInfo(
  lamports: number = LAMPORTS_PER_SOL
): AccountInfoBytes {
  return {
    lamports,
    data: Buffer.alloc(0),
    owner: SystemProgram.programId,
    executable: false,
  };
}

export async function expectAnchorError(error: Error, code: string) {
  expect(error).toBeInstanceOf(AnchorError);
  const { errorCode } = (error as AnchorError).error;
  expect(errorCode.code).toBe(code);
}

export function sendTransaction(
  litesvm: LiteSVM,
  ixs: TransactionInstruction[],
  payer: PublicKey,
  signers: Signer[]
) {
  const tx = new Transaction().add(...ixs);
  tx.recentBlockhash = litesvm.latestBlockhash();
  tx.feePayer = payer;
  tx.sign(...signers);
  litesvm.sendTransaction(tx);
}

export async function initMintWithTransferHook<T extends Idl>(
  litesvm: LiteSVM,
  program: Program<T>,
  decimals: number = 6,
  supply: bigint = 0n
) {
  const mintData = Buffer.alloc(MINT_SIZE);
  MintLayout.encode(
    {
      mintAuthority: PublicKey.default,
      mintAuthorityOption: 0,
      supply: supply * BigInt(10 ** decimals),
      decimals,
      isInitialized: true,
      freezeAuthority: PublicKey.default,
      freezeAuthorityOption: 0,
    },
    mintData
  );

  const accountTypeBuffer = Buffer.alloc(ACCOUNT_TYPE_SIZE);
  accountTypeBuffer.writeUint8(AccountType.Mint);

  const extensionTypeBuffer = Buffer.alloc(TYPE_SIZE);
  extensionTypeBuffer.writeUint16LE(ExtensionType.TransferHook);

  const extensionLengthBuffer = Buffer.alloc(LENGTH_SIZE);
  extensionLengthBuffer.writeUint16LE(TRANSFER_HOOK_SIZE);

  const transferHookData = Buffer.alloc(TRANSFER_HOOK_SIZE);
  TransferHookLayout.encode(
    {
      authority: PublicKey.default,
      programId: program.programId,
    },
    transferHookData
  );

  const mint = Keypair.generate().publicKey;

  litesvm.setAccount(mint, {
    data: Buffer.concat([
      mintData,
      Buffer.alloc(-mintData.length + ACCOUNT_SIZE),
      accountTypeBuffer,
      extensionTypeBuffer,
      extensionLengthBuffer,
      transferHookData,
    ]),
    executable: false,
    lamports: LAMPORTS_PER_SOL,
    owner: TOKEN_2022_PROGRAM_ID,
  });

  return mint;
}

export async function initAtaWithTransferHook(
  litesvm: LiteSVM,
  mint: PublicKey,
  owner: PublicKey,
  amount: bigint = 0n
) {
  const ataData = Buffer.alloc(ACCOUNT_SIZE);
  AccountLayout.encode(
    {
      amount: BigInt(amount),
      closeAuthority: owner,
      closeAuthorityOption: 1,
      delegate: PublicKey.default,
      delegatedAmount: 0n,
      delegateOption: 0,
      isNative: 0n,
      isNativeOption: 0,
      mint,
      owner,
      state: 1,
    },
    ataData
  );

  const accountTypeBuffer = Buffer.alloc(ACCOUNT_TYPE_SIZE);
  accountTypeBuffer.writeUint8(AccountType.Account);

  const extensionTypeBuffer = Buffer.alloc(TYPE_SIZE);
  extensionTypeBuffer.writeUint16LE(ExtensionType.TransferHookAccount);

  const extensionLengthBuffer = Buffer.alloc(LENGTH_SIZE);
  extensionLengthBuffer.writeUint16LE(TRANSFER_HOOK_ACCOUNT_SIZE);

  const transferHookAtaData = Buffer.alloc(TRANSFER_HOOK_ACCOUNT_SIZE);
  TransferHookAccountLayout.encode(
    {
      transferring: false,
    },
    transferHookAtaData
  );

  const tokenProgram = litesvm.getAccount(mint).owner;

  const ata = getAssociatedTokenAddressSync(
    mint,
    owner,
    !PublicKey.isOnCurve(owner),
    tokenProgram
  );

  litesvm.setAccount(ata, {
    data: Buffer.concat([
      ataData,
      accountTypeBuffer,
      extensionTypeBuffer,
      extensionLengthBuffer,
      transferHookAtaData,
    ]),
    executable: false,
    lamports: LAMPORTS_PER_SOL,
    owner: tokenProgram,
  });

  return ata;
}
