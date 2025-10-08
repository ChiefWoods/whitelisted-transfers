import { Program } from "@coral-xyz/anchor";
import { beforeAll, describe, expect, test } from "bun:test";
import { LiteSVM } from "litesvm";
import { Whitelisted } from "../target/types/whitelisted";
import { Keypair, PublicKey, AccountInfo } from "@solana/web3.js";
import {
  expectAnchorError,
  fundedSystemAccountInfo,
  getSetup,
  initAtaWithTransferHook,
  initMintWithTransferHook,
  sendTransaction,
} from "./setup";
import { getWhitelistPda } from "./pda";
import { fetchWhitelistAcc } from "./accounts";
import {
  createTransferCheckedWithTransferHookInstruction,
  getAccount,
  getExtraAccountMetaAddress,
  getExtraAccountMetas,
  TOKEN_2022_PROGRAM_ID,
} from "@solana/spl-token";
import { MINT_DECIMALS } from "./constants";
import { BN } from "bn.js";

describe("whitelisted", () => {
  let { litesvm, program } = {} as {
    litesvm: LiteSVM;
    program: Program<Whitelisted>;
  };

  let whitelistPda: PublicKey;
  let mint: PublicKey;
  let ata1: PublicKey;
  let ata2: PublicKey;

  const admin = Keypair.generate();
  const [address1, address2, address3] = Array.from({ length: 3 }, () =>
    Keypair.generate()
  );

  beforeAll(async () => {
    ({ litesvm, program } = await getSetup([
      ...[admin, address1, address2, address3].map((kp) => {
        return {
          pubkey: kp.publicKey,
          account: fundedSystemAccountInfo(),
        };
      }),
    ]));

    mint = await initMintWithTransferHook(
      litesvm,
      program,
      MINT_DECIMALS,
      100n
    );
    ata1 = await initAtaWithTransferHook(
      litesvm,
      mint,
      address1.publicKey,
      10n
    );
    ata2 = await initAtaWithTransferHook(litesvm, mint, address2.publicKey, 0n);

    whitelistPda = getWhitelistPda(program);
  });

  test("initialize whitelist", async () => {
    const addresses = [
      address1.publicKey,
      address2.publicKey,
      address3.publicKey,
    ];

    await program.methods
      .initializeWhitelist(addresses)
      .accounts({
        admin: admin.publicKey,
      })
      .signers([admin])
      .rpc();

    const whitelistAcc = await fetchWhitelistAcc(program, whitelistPda);

    expect(whitelistAcc.admin).toStrictEqual(admin.publicKey);
    expect(whitelistAcc.addresses).toStrictEqual(addresses);
  });

  test("add to whitelist", async () => {
    const address4 = Keypair.generate();
    const isAdd = true;

    await program.methods
      .updateWhitelist([address4.publicKey], isAdd)
      .accounts({
        admin: admin.publicKey,
      })
      .signers([admin])
      .rpc();

    const whitelistAcc = await fetchWhitelistAcc(program, whitelistPda);

    expect(whitelistAcc.addresses).toContainEqual(address4.publicKey);
  });

  test("remove from whitelist", async () => {
    const addressToRemove = address3.publicKey;
    const isAdd = false;

    await program.methods
      .updateWhitelist([addressToRemove], isAdd)
      .accounts({
        admin: admin.publicKey,
      })
      .signers([admin])
      .rpc();

    const whitelistAcc = await fetchWhitelistAcc(program, whitelistPda);

    expect(whitelistAcc.addresses).not.toContainEqual(addressToRemove);
  });

  test("initialize extra account meta list", async () => {
    await program.methods
      .initializeExtraAccountMetaList()
      .accounts({
        mint,
        payer: admin.publicKey,
      })
      .signers([admin])
      .rpc();

    const extraAccountMetaPda = getExtraAccountMetaAddress(
      mint,
      program.programId
    );
    const extraAccountMetaAcc = litesvm.getAccount(extraAccountMetaPda);
    const extraAccountMeta = getExtraAccountMetas(
      extraAccountMetaAcc as AccountInfo<Buffer>
    );
    const cfg = extraAccountMeta[0].addressConfig;
    // 1 byte for discriminator
    // 1 byte for length
    // rest is data
    const seedLength = cfg[1];
    const seed = Buffer.from(cfg.slice(2, 2 + seedLength)).toString("utf8");
    expect(seed).toEqual("whitelist");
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
      mint,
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
          mint,
          owner: address1.publicKey,
          sourceToken: ata1,
        })
        .instruction();

      sendTransaction(litesvm, [ix], address1.publicKey, [address1]);
    } catch (err) {
      expectAnchorError(err, "NotTransferring");
    }
  });
});
