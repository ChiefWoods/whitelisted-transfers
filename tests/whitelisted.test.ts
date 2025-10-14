import { Program } from "@coral-xyz/anchor";
import { beforeAll, describe, expect, test } from "bun:test";
import { FailedTransactionMetadata, LiteSVM } from "litesvm";
import { Whitelisted } from "../target/types/whitelisted";
import {
  Keypair,
  PublicKey,
  AccountInfo,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  expectAnchorError,
  getSetup,
  initAtaWithTransferHook,
  sendTransaction,
} from "./setup";
import { getConfigPda, getWhitelistPda } from "./pda";
import { fetchConfigAcc, fetchWhitelistAcc } from "./accounts";
import {
  createTransferCheckedWithTransferHookInstruction,
  ExtensionType,
  getAccount,
  getExtensionTypes,
  getExtraAccountMetaAddress,
  getExtraAccountMetas,
  getMint,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import { MINT_DECIMALS } from "./constants";
import { BN } from "bn.js";

describe("whitelisted", () => {
  let { litesvm, program } = {} as {
    litesvm: LiteSVM;
    program: Program<Whitelisted>;
  };

  const configPda = getConfigPda();

  let ata1: PublicKey;
  let ata2: PublicKey;
  let whitelist1Pda: PublicKey;
  let whitelist2Pda: PublicKey;

  const admin = Keypair.generate();
  const mint: Keypair = Keypair.generate();
  const [address1, address2] = Array.from({ length: 2 }, () =>
    Keypair.generate()
  );

  beforeAll(async () => {
    ({ litesvm, program } = await getSetup());

    [admin, address1, address2].forEach((kp) => {
      litesvm.airdrop(kp.publicKey, BigInt(LAMPORTS_PER_SOL));
    });

    whitelist1Pda = getWhitelistPda(address1.publicKey);
    whitelist2Pda = getWhitelistPda(address2.publicKey);
  });

  test("initialize config", async () => {
    await program.methods
      .initializeConfig()
      .accounts({
        admin: admin.publicKey,
      })
      .signers([admin])
      .rpc();

    const configAcc = await fetchConfigAcc(program, configPda);

    expect(configAcc.admin).toStrictEqual(admin.publicKey);
  });

  test("initialize whitelist", async () => {
    await Promise.all(
      [address1, address2].map(async (addr) => {
        await program.methods
          .initializeWhitelist()
          .accounts({
            payer: admin.publicKey,
            whitelistedAddress: addr.publicKey,
          })
          .signers([admin])
          .rpc();
      })
    );

    const whitelistAcc = await fetchWhitelistAcc(program, whitelist1Pda);

    expect(whitelistAcc.address).toStrictEqual(address1.publicKey);
  });

  test("initialize mint", async () => {
    await program.methods
      .initializeMint()
      .accounts({
        mint: mint.publicKey,
        payer: admin.publicKey,
      })
      .signers([admin, mint])
      .rpc();

    const mintAcc = await getMint(
      program.provider.connection,
      mint.publicKey,
      null,
      TOKEN_2022_PROGRAM_ID
    );

    expect(mintAcc.mintAuthority).toStrictEqual(admin.publicKey);

    const [extensions] = getExtensionTypes(mintAcc.tlvData);

    expect(extensions).toBe(ExtensionType.TransferHook);

    ata1 = await initAtaWithTransferHook(
      litesvm,
      mint.publicKey,
      address1.publicKey,
      10n
    );
    ata2 = await initAtaWithTransferHook(
      litesvm,
      mint.publicKey,
      address2.publicKey,
      0n
    );
  });

  test("initialize extra account meta list", async () => {
    await program.methods
      .initializeExtraAccountMetaList()
      .accounts({
        mint: mint.publicKey,
        payer: admin.publicKey,
        whitelistedAddress: address1.publicKey,
      })
      .signers([admin])
      .rpc();

    const extraAccountMetaPda = getExtraAccountMetaAddress(
      mint.publicKey,
      program.programId
    );
    const extraAccountMetaAcc = litesvm.getAccount(extraAccountMetaPda);
    const extraAccountMetas = getExtraAccountMetas(
      extraAccountMetaAcc as AccountInfo<Buffer>
    );

    expect(new PublicKey(extraAccountMetas[0].addressConfig)).toStrictEqual(
      whitelist1Pda
    );
    expect(new PublicKey(extraAccountMetas[1].addressConfig)).toStrictEqual(
      address1.publicKey
    );
  });

  test("block whitelist", async () => {
    const address = address1.publicKey;

    // block address
    await program.methods
      .updateWhitelist(true)
      .accountsPartial({
        admin: admin.publicKey,
        whitelistedAddress: address,
      })
      .signers([admin])
      .rpc();

    const whitelistAcc = await fetchWhitelistAcc(program, whitelist1Pda);

    expect(whitelistAcc.isBlocked).toBeTrue();

    // transfer hook should fail
    const ix = await createTransferCheckedWithTransferHookInstruction(
      program.provider.connection,
      ata1,
      mint.publicKey,
      ata2,
      address1.publicKey,
      2n,
      MINT_DECIMALS,
      [],
      null,
      TOKEN_2022_PROGRAM_ID
    );

    const txMeta = sendTransaction(litesvm, [ix], address1.publicKey, [
      address1,
    ]);

    expect(txMeta).toBeInstanceOf(FailedTransactionMetadata);

    // unblock address
    await program.methods
      .updateWhitelist(false)
      .accountsPartial({
        admin: admin.publicKey,
        whitelistedAddress: address,
      })
      .signers([admin])
      .rpc();
  });

  test("trigger transfer hook", async () => {
    let ata1Acc = await getAccount(
      program.provider.connection,
      ata1,
      null,
      TOKEN_2022_PROGRAM_ID
    );
    const preAta1Bal = ata1Acc.amount;

    let ata2Acc = await getAccount(
      program.provider.connection,
      ata2,
      null,
      TOKEN_2022_PROGRAM_ID
    );
    const preAta2Bal = ata2Acc.amount;

    const amount = 3n;

    const ix = await createTransferCheckedWithTransferHookInstruction(
      program.provider.connection,
      ata1,
      mint.publicKey,
      ata2,
      address1.publicKey,
      amount,
      MINT_DECIMALS,
      [],
      null,
      TOKEN_2022_PROGRAM_ID
    );

    sendTransaction(litesvm, [ix], address1.publicKey, [address1]);

    ata1Acc = await getAccount(
      program.provider.connection,
      ata1,
      null,
      TOKEN_2022_PROGRAM_ID
    );
    const postAta1Bal = ata1Acc.amount;

    expect(preAta1Bal).toBe(postAta1Bal + amount);

    ata2Acc = await getAccount(
      program.provider.connection,
      ata2,
      null,
      TOKEN_2022_PROGRAM_ID
    );
    const postAta2Bal = ata2Acc.amount;

    expect(preAta2Bal).toBe(postAta2Bal - amount);
  });

  test("throws if directly invoking transfer hook instruction", async () => {
    try {
      const ix = await program.methods
        .transferHook(new BN(3))
        .accounts({
          destinationToken: ata2,
          mint: mint.publicKey,
          owner: address1.publicKey,
          sourceToken: ata1,
          whitelistedAddress: address1.publicKey,
        })
        .instruction();

      sendTransaction(litesvm, [ix], address1.publicKey, [address1]);
    } catch (err) {
      expectAnchorError(err, "NotTransferring");
    }
  });
});
