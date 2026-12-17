---
draft: false
title: "Drift v1 Exploit: Refund Bug Drains 540,096 USDC"
snippet: "A refund flaw in the retired Drift v1 program on Solana let one balance be claimed repeatedly, draining 540,096 USDC of unclaimed refunds on 17 December 2026."
image: {
    src: "https://picsum.photos/id/1050/1200/630.jpg",
    alt: "Illustration of the retired Drift v1 refund vault on Solana being emptied by repeated claims of one uncleared balance"
}
publishDate: "2026-12-17 22:30"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Solana",
    "DeFi Exploit",
    "Legacy Contracts",
    "Smart Contract Audit"
]
---

On **17 December 2026**, the refund vault of **Drift v1**, a Solana perpetuals program that stopped operating in May 2022, was drained of about **540,096 USDC**. The vault held refunds that former Drift v1 users never claimed. According to Ben (@bencirc), co-founder and CEO of the Solana analytics platform CircularFi, who disclosed the incident, the program let an account claim a refund without clearing the trading balance behind it, and that leftover balance could be passed to a fresh account that claimed again.

We checked the vault's history on Solana ourselves. It held **540,258.530896 USDC** before the first attempt and **162.100896 USDC** after the last withdrawal at **19:30:24 UTC** on 17 December. The difference, **540,096.43 USDC**, matches the loss reported by Ben, TokenPost and other outlets. Neither Drift nor its successor, Velocity, had published a statement on this incident when we wrote this.

## TL;DR

- **Date:** 17 December 2026. The first vault-touching transactions came at **23:58:16 UTC on 16 December**, and the last withdrawal was at **19:30:24 UTC on 17 December**.
- **Victim:** the refund vault of Drift v1 on Solana, program `dammHkt7jmytvbS3nHTxQNEcP59aE57nxwV21YdqEDN`.
- **Loss:** **540,096.43 USDC**, taking the vault from 540,258.530896 to 162.100896 USDC. The funds were unclaimed refunds owed to former v1 users.
- **Root cause (as disclosed by CircularFi's Ben):** claiming a refund did not clear the account's trading balance, and that balance could still be moved to another account, which could then claim it.
- **Status:** no official statement or recovery plan had been published at the time of writing.

## Background: A Program That Outlived Its Protocol

Drift v1 launched on Solana and shut down in May 2022 after the collapse of LUNA. Ben says every account was settled and refunded in full, but about 540,000 USDC of refunds was never claimed. That money stayed in the v1 vault for roughly four and a half years.

Drift later relaunched as Velocity, which announced on 14 December 2026 that it was winding down. A separate bug in Velocity's insurance fund was covered in our [VelocityDEX insurance fund analysis](/blog/velocitydex-insurance-fund-guardrail-exploit/). The v1 incident hit the old program, not Velocity.

The v1 program was never switched off. We checked its program account on Solana: it is still marked executable, and its upgrade authority is set to none, so the deployed code is frozen as it is. That means a bug found years later cannot be patched in place. Hours before disclosing the drain, at 16:41 UTC on 17 December, Ben publicly warned that anyone who still had funds in Drift v1 had only a few hours left to withdraw them.

## Root Cause: A Refund That Did Not Debit the Account

Ben's disclosure describes three properties of the v1 program that combined into the bug:

1. **New accounts could still be created.** Anyone could open a new v1 account, deposit USDC and settle it to get onto the refund list.
2. **Claiming did not clear the balance.** Each account could claim only once, but after the claim its trading balance stayed as it was.
3. **The leftover balance could move.** The uncleared balance could still be transferred to another account.

Ben summed up the fix in one sentence: properly debiting the account upon claim would have killed the exploit.

In accounting terms, a claim should pay out the tokens and reduce the recorded entitlement together. If the payout happens but the entitlement survives, the record can be reused.

### How the leftover balance was moved

According to Ben, the attacker moved the uncleared balance by placing roughly 1,000 orders from the old account and having a fresh account expire them. Each expiry paid a small fee to the account that triggered it, so the recorded balance passed to the new account. The new account then settled and claimed, kept its own balance uncleared, and started the next round. Ben puts each round at about $10 and estimates about 54,000 rounds.

The transactions we inspected fit that description. Early vault transactions from the wallet Ben named call `DepositCollateral`, `SettlePosition` and `ClaimCollateral`. Later transactions signed by many different accounts call `PlaceOrder` and `ExpireOrders` in long alternating runs, and claims of **9.99 USDC** each. The 0.01 USDC gap to 10 is consistent with a small fee, though we did not confirm the fee logic.

The sketch below is a **simplified illustration** of the accounting flaw, not the program's code:

```rust
// Simplified illustration of the flaw (not the real program)

fn claim_refund(user: &mut UserAccount, vault: &mut TokenAccount) {
    require!(!user.claimed, AlreadyClaimed);
    let amount = user.balance;       // entitlement recorded on the account
    transfer_from_vault(vault, user, amount);
    user.claimed = true;
    // Missing: user.balance = 0;
    // The recorded balance survives and can still be moved to another account.
}
```

A one-time claim flag stops the same account from claiming twice. It does nothing if the entitlement itself can be copied to a new account that has never claimed.

## Timeline (UTC)

Times below come from our own reads of the vault's transaction history on Solana, unless noted.

- **16 December, 23:58:16** — Three transactions from `9ZmkAjch…ggRe`, one of the wallets Ben named, call deposit, settle and claim. The vault balance does not change. Ben described these as first failed attempts.
- **17 December, 00:50:57** — The same wallet claims **0.3 USDC**. Ben called this a $0.30 test.
- **17 December, 01:53:26** — A further **0.08 USDC** is claimed.
- **17 December, 02:33:53** — The first large withdrawal we found: the vault falls from 540,258.150896 to 537,004.810896 USDC.
- **17 December, 07:13** — Ben reports that the attack moved to "full industrial mode", with up to about 190 transactions per block.
- **17 December, 16:41** — Ben warns on X that remaining Drift v1 funds should be withdrawn within hours.
- **17 December, 19:30:24** — The last withdrawal takes **9.99 USDC**, leaving **162.100896 USDC**.
- **17 December, 19:50** — Ben publishes the disclosure.

Our hourly count of vault transactions shows no activity between 03:00 and 07:00 UTC, which lines up with Ben's 07:13 start of the main phase.

## What We Verified On-Chain

- **Vault:** `6W9yiHDCW9EpropkFV8R3rPiL8LVWUHSiys3YeW6AT6S` is a USDC token account. Its balance today is 162.100896 USDC. The public RPC returned about 100,000 transactions referencing it, all between 16 December 23:58:16 and 17 December 19:32:23 UTC.
- **Program:** `dammHkt7jmytvbS3nHTxQNEcP59aE57nxwV21YdqEDN` is executable and has no upgrade authority.
- **Recipients:** In a sample of about 1,300 vault transactions, 232 of 236 outflows paid the USDC account `DBgo4UM8tmvGUA45sjV7xPH3bwXYPNpm1dmJa9eRdz6P`, owned by `7rNoUxJ8cfqV8L83fE9URPXVzUoqGC2BtokHe2AnULL1`. Early small claims went to `9ZmkAjch…ggRe`. Ben named both wallets as collectors.
- **Many signers, one destination:** Claims were signed by at least a dozen different accounts, but the sampled claims we traced paid the same `7rNo…` account. That pattern suggests one operator using many accounts, which matches the loop Ben described, though we cannot prove common ownership from public data alone.
- **Movement afterwards:** From about 13:36 UTC on 17 December, the `7rNo…` wallet swapped USDC in batches, mostly into SOL through DEX routers. We did not trace where the proceeds ended up.

## Why Retired Programs Stay Dangerous

Sunset does not mean inert. A deployed program keeps enforcing whatever rules it shipped with, for as long as it holds funds and accepts instructions. Several factors made this vault an easy target:

- **Funds remained.** Unclaimed refunds are still user funds, even if nobody has asked for them in years.
- **Old entry points stayed open.** New accounts could still be created and settled, so the attacker did not need a legacy account.
- **The code could not be patched.** With no upgrade authority, the only fixes available were operational, such as moving the funds.

Other incidents on this blog show the same pattern of old permissions or old code coming back to cause losses, such as the [PoolTogether Pod EIP-7702 drain](/blog/pooltogether-pod-eip-7702-stale-approval-drain/), where a legacy deployer account was used against old contracts.

## Lessons for Teams and Auditors

### For teams retiring a protocol

- **Treat wind-down as a security project.** Decide what happens to every remaining balance, including unclaimed refunds.
- **Close the doors you no longer need.** If a program must stay live for claims, restrict new deposits, new accounts or balance transfers where the design allows.
- **Monitor dormant vaults.** Alert on any balance change or unusual instruction volume on retired programs. The first attempts here did not move funds, which would have been a useful early warning.

### For auditors

- **Check that every payout debits its source.** For each withdrawal, claim or refund path, confirm that the recorded entitlement is reduced or cleared in the same instruction.
- **Follow entitlements across accounts.** If a balance can be transferred or moved through fees, test whether a claimed entitlement can reappear elsewhere.
- **Include legacy deployments in scope.** Audits and monitoring often stop when a version is replaced, but attackers do not.

Our [smart contract security checklist](/blog/smart-contract-security-checklist/) lists accounting and state-update checks that apply to refund and withdrawal flows on any chain.

## Key Addresses and Transactions

- **Drift v1 program:** `dammHkt7jmytvbS3nHTxQNEcP59aE57nxwV21YdqEDN`
- **Refund vault (USDC):** `6W9yiHDCW9EpropkFV8R3rPiL8LVWUHSiys3YeW6AT6S`
- **Wallets named by Ben as collecting claims:** `9ZmkAjchWmsX6gbGzHCf1uqVF47vpjAyHacsq1SsggRe`, `7rNoUxJ8cfqV8L83fE9URPXVzUoqGC2BtokHe2AnULL1`
- **First vault transactions (16 December, 23:58:16 UTC):** `cYN4X9eG7UYgqrBFo7VyvaKEs82YQ8N58VuKJwGCNDfMCQD6D2X8zLkooXhvethFhs8ZFGAE9B7gD7Cyq4Azvrb`
- **0.3 USDC test claim (17 December, 00:50:57 UTC):** `4QCzPQccLBG98X86nKfSD8zfoPG2Dk939VLZze8o63enR3RN917skhpyXHjbjNuZXwuSqNogeXHdEHNGDzF78mZ`
- **Last withdrawal (17 December, 19:30:24 UTC):** `a3AmEqHuQoFxvpKr8WJ5wt62txX5tc4VzmMbEboLqJHwa1oivPMctd77yVD9zmQJogXS3ShSnC4b5KmZsfBu76B`

## Sources

- [Ben (@bencirc) on X, 17 December 2026](https://x.com/bencirc/status/2133651105376796874): disclosure, root cause, loop description, timeline, addresses
- [Ben (@bencirc) warning on X, 17 December 16:41 UTC](https://x.com/bencirc/status/2133603439007666499): warning to remaining v1 users
- [TokenPost: Drift v1 Exploit Drains About 540,000 USDC From Refund Treasury](https://www.tokenpost.com/news/technology/77755): amount, vault balances, unclaimed refunds
- [Wu Blockchain on X, 17 December 2026](https://x.com/wublockchain12/status/2133674802905038882): amount, refund mechanism flaw
- [DegenerateNews on X, 17 December 2026](https://x.com/DegenerateNews/status/2133672460755337647): 540,096 USDC, 162 USDC left, claim window
- [Velocity on X, 14 December 2026](https://x.com/VelocityDEX/status/2132478442402902411): wind-down announcement
- [DeFiLlama hacks database](https://defillama.com/hacks): Drift v1 loss of 540,096 USDC, April 2026 Drift loss
- On-chain data from public Solana RPC endpoints, checked 18 December 2026

## Closing Thoughts

The Drift v1 drain did not need a stolen key or a new bug in live code. It used a retired program that still held money, still accepted new accounts, and recorded a refund without removing the balance behind it. Four and a half years of silence did not make that vault safe.

If your team is retiring a protocol, migrating users or maintaining older deployments that still hold funds, [contact Panda Security](/contact/) for a review of legacy programs and wind-down plans, or see our [audit pricing](/pricing/).
