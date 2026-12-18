---
draft: false
title: "stBNB Exploit: Public sync() Mints Unbacked Tokens on BSC"
snippet: "On 18 December 2026, a public sync() on stBNB rewrote its PancakeSwap pool's token balance to match a flash-loan-inflated WBNB reserve, draining 99.88 BNB."
image: {
    src: "https://picsum.photos/id/1048/1200/630.jpg",
    alt: "Illustration of a flash loan inflating a PancakeSwap pool's WBNB reserve while a public sync function rewrites the pool's stBNB balance to match"
}
publishDate: "2026-12-18 22:05"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "BNB Chain",
    "DeFi Exploit",
    "Flash Loan",
    "Smart Contract Audit"
]
---

On **18 December 2026 at 03:44:42 UTC**, a single transaction on BNB Smart Chain drained **99.88 BNB** from the stBNB/WBNB pool on PancakeSwap. The attacker borrowed about **204,109.85 WBNB** through a flash loan, pushed most of it into the pool, and called a public `sync()` function on the stBNB token. That function rewrote the pool's stBNB balance so that it matched the WBNB sitting there at that moment, creating roughly **204,108.85 stBNB** that no deposit had paid for. The attacker then turned those tokens back into WBNB and left the pool with about **0.135 WBNB**.

SlowMist flagged the incident on 18 December and put the loss at about **$43,166**. We read the transaction receipt and its logs from a public BSC node ourselves, and the figures below match SlowMist's alert and later reconstructions. We found no public statement from the team behind stBNB at the time of writing.

## TL;DR

- **Date:** 18 December 2026, 03:44:42 UTC (block 139,995,378 on BNB Smart Chain).
- **Victim:** the stBNB token and its stBNB/WBNB PancakeSwap V2 pool, `0x05cee9d44f641586f0c8b2328b8ee52d14a22bc1`.
- **Loss:** **99.8818 BNB** unwrapped from WBNB and sent to `0xe75f78995d8d139f7d327127e3e4aa85f1aab405`, worth about $43,166 according to SlowMist.
- **Root cause:** a publicly callable `sync()` that set the pool's stBNB balance (and, per SlowMist, supply) from the pool's live WBNB reserve, with no check that the tokens were backed and no restriction on who could call it.
- **Enabler:** a flash loan of 204,109.852754 WBNB from the Moolah lending contract.

## Background: A Token That Mirrored Its Own Pool

stBNB is a small token on BNB Chain. Olympix reports that it launched on 4 August 2026 and that other BNB staking products use similar tickers, with no link found to this contract.

According to Olympix's reconstruction, the token was built around a one-to-one relationship with BNB. A deposit wrapped the caller's BNB and moved the WBNB into the PancakeSwap pool, and the token also adjusted the pool's own stBNB balance so that the two sides of the pool matched. Withdrawals ran the other way: the user's stBNB went into the pool and was swapped for WBNB, after which the pool's stBNB was trimmed until it equaled the WBNB that remained.

The rule underneath both paths was simple: the pool's stBNB should equal its WBNB. Because stBNB uses **12 decimals** (we confirmed this on-chain) and WBNB uses 18, the calculation divides the WBNB reserve by 10^6, which is how SlowMist describes it. Olympix reports that the pool sat at around 100 tokens on each side.

A pool balance is not private state: anyone can change it for the length of one transaction.

## Root Cause: A Public Function That Trusted a Pool Balance

SlowMist describes the flaw directly: the `sync()` function (selector `0xfff6cae9`) let anyone reset the pair's stBNB balance and supply to a manipulable spot WBNB reserve divided by 1e6, and it lacked independent backing checks and caller restrictions. Olympix reports that it simulated a call to `sync()` from an unrelated address and that the call went through. The token's source code is not verified, according to Olympix, so the analysis rests on the contract's observable behavior.

The design assumed that the WBNB in the pool represented real deposits. Borrowed WBNB looks exactly like deposited WBNB while the transaction is running.

SlowMist also notes that `sync()` shared an internal mint and burn path with `withdraw()`, so restricting `sync()` alone would not necessarily close every route that rewrites the pool's stBNB balance.

The sketch below is a **simplified illustration** of the flaw, not the token's code:

```solidity
// Simplified illustration of the flaw (not the real contract)

function sync() external {
    // Anyone can call this. No backing check, no access control.
    uint256 wbnbReserve = pair.reserveOf(WBNB);
    uint256 target = wbnbReserve / 1e6;   // 18 decimals -> 12 decimals
    // Rewrites the pool's stBNB balance to match whatever WBNB is there now,
    // even if that WBNB was borrowed for this transaction only.
    setPairBalance(pair, target);
}
```

## How the Drain Unfolded

The whole attack ran inside one transaction, sent from `0xe7222d84393499ccc2e06932cc3c5b7cdadf20b3`, which created the contract `0x75a148d6ec91b5a2e523aa11914ce68a2fcf2742`. The steps below follow the event logs and Olympix's description.

1. **Borrow.** A flash loan moved **204,109.852754 WBNB** from Moolah (`0x8f73b65b4caaf64fba2af91cc5d4a2a1318e5d8c`) to `0x1ecb6dfc8c5b09036255ca549927446332c48f4e`.
2. **Buy the scarce side.** About **4,424.85 WBNB** was swapped into the pool for **97.80 stBNB**, nearly all of the roughly 100 stBNB the pool held.
3. **Become the main liquidity provider.** The 97.80 stBNB went back into the pool together with about **199,684 WBNB**. With stBNB now scarce, the deposit earned most of the pool's liquidity tokens. After this, the pool's recorded reserves were **100.02 stBNB** and **204,208.87 WBNB**.
4. **Trigger the mirror.** The pool's recorded stBNB reserve jumped from **100.02** to **204,208.87**, matching its WBNB. No stBNB transfer accompanied that change, which fits tokens being credited to the pool rather than moved into it.
5. **Redeem liquidity.** The liquidity position was burned and returned about **137,199.29 WBNB** and **137,199.29 stBNB**. The WBNB was largely the attacker's own borrowed money. The stBNB was newly created, and the pool still held about **67,009.58 WBNB**.
6. **Sell in slices.** The newly created stBNB was sold back to the pool in **64** separate withdrawals. After each one, the pool's stBNB reserve was reset to equal its WBNB reserve, so the next slice sold near the one-to-one price again. 
7. **Repay and keep the rest.** The flash loan of 204,109.852754 WBNB was repaid, and **99.881779 WBNB** was unwrapped and sent as BNB to `0xe75f…b405`.

### Why the sales were split

Olympix notes that one large sale would have suffered heavy price impact. Because each withdrawal reset the pool toward one to one, repeated smaller sales took out WBNB at close to full value. The logic that kept the peg steady in normal use made the exit efficient.

## What We Verified On-Chain

- **Transaction:** `0xf0d74f840fb8e7b4688613673f16c0bc445617ab50a76d056e46e50d1e579a44` succeeded in block **139,995,378**, timestamped **03:44:42 UTC** on 18 December 2026.
- **Flash loan:** the first log is the loan of 204,109.852754 WBNB from `0x8f73…5d8c`, and the loan was returned in full near the end of the transaction.
- **Unbacked increase:** the pool's recorded stBNB reserve rose from 100.020202 to 204,208.869750, an increase of about **204,108.85 stBNB**, while its WBNB reserve stayed at 204,208.869750.
- **Sales:** the pool sent WBNB out 65 times: once for the liquidity redemption and 64 times for sales.
- **Profit:** the WBNB withdrawal event at the end shows **99.881779 WBNB**, and the created contract logged the same amount to `0xe75f78995d8d139f7d327127e3e4aa85f1aab405`.
- **Pool after the attack:** the last recorded reserves show **0.135217 WBNB** left in the pool.
- **Token:** `0x00000000000a2940ef2c7422030825133d8836fc` is a proxy whose implementation slot points to `0x84156a38d1eb757fd80f97593c1e05e70c0bd7f1`, and it reports 12 decimals.

## Why Pool Balances Are Not a Source of Truth

The risk starts when a contract treats a pool balance as proof that value was deposited. Flash loans make large, temporary balances cheap, so accounting that mints, burns or prices from a live reserve has to ask where that reserve came from.

Two choices made this worse. The function that applied the mirror rule was open to everyone, so the attacker chose the moment when the pool held borrowed WBNB. And the withdrawal logic kept restoring the one-to-one ratio, which let the unbacked tokens be cashed out with little slippage.

Similar patterns have appeared on this blog before. In the [MST Finance flash-loan reserve reset](/blog/mstfinance-flash-loan-reserve-reset-drain/), borrowed funds and a protocol flow reset a PancakeSwap pool's reserves before a swap. In the [TENDRIL sell-hook burn-sync drain](/blog/tendril-sell-hook-burn-sync-usdt-drain/), a token's own logic burned tokens held by the pair and synced its reserves. In each case, code outside the pool decided what its balances meant.

## Lessons for Teams and Auditors

### For teams building pegged or pool-linked tokens

- **Keep your own ledger.** Track deposits and withdrawals in the token's storage instead of deriving supply or balances from a pool reserve that outsiders can move.
- **Restrict maintenance functions.** Functions that rewrite balances or sync state should not be callable by arbitrary addresses unless they are provably harmless whoever calls them.
- **Assume flash-loaned balances.** Test every path that reads a reserve with reserves inflated by a temporary deposit within the same transaction.
- **Review shared internal logic.** If a privileged adjustment and a user-facing function share the same mint or burn path, a fix on one entry point may leave the other open.

### For auditors

- **List every function that writes token balances directly.** Check who can call each one and what inputs it trusts.
- **Check invariants across sequences.** An invariant such as "no caller can withdraw more value than was deposited" should be tested against flash loans, liquidity additions and repeated withdrawals.
- **Look at exit mechanics.** A mechanism that restores a price after every trade can turn a small accounting error into a near-total drain.

Our [smart contract security checklist](/blog/smart-contract-security-checklist/) covers access control and accounting checks that apply to tokens that interact with their own liquidity pools, and our [flash loan attack overview](/blog/flash-loan-attack/) explains why temporary capital changes the threat model.

## Key Addresses and Transactions

- **Exploit transaction (18 December 2026, 03:44:42 UTC):** `0xf0d74f840fb8e7b4688613673f16c0bc445617ab50a76d056e46e50d1e579a44`
- **Sender:** `0xe7222d84393499ccc2e06932cc3c5b7cdadf20b3`
- **Contract created by the transaction:** `0x75a148d6ec91b5a2e523aa11914ce68a2fcf2742`
- **Address that received the flash loan:** `0x1ecb6dfc8c5b09036255ca549927446332c48f4e`
- **Address that received the BNB:** `0xe75f78995d8d139f7d327127e3e4aa85f1aab405`
- **stBNB token (proxy):** `0x00000000000a2940ef2c7422030825133d8836fc`
- **stBNB implementation:** `0x84156a38d1eb757fd80f97593c1e05e70c0bd7f1`
- **stBNB/WBNB PancakeSwap V2 pair:** `0x05cee9d44f641586f0c8b2328b8ee52d14a22bc1`
- **Flash loan source (Moolah):** `0x8f73b65b4caaf64fba2af91cc5d4a2a1318e5d8c`

## Sources

- [SlowMist Hacked database](https://hacked.slowmist.io/en/): stBNB entry dated 18 December 2026, loss $43,166, root cause in the public `sync()`
- [SlowMist alert on X](https://x.com/slowmist_team/status/2133816293187059848): disclosure of the stBNB exploit
- [BlockBeats: SlowMist, stBNB contract attacked, loss of approximately 99.88 BNB](https://en.theblockbeats.news/flash/383568): loss, flash loan size, `sync()` behavior
- [PANews: SlowMist, stBNB suffers attack, losses around $43,200](https://www.panews.io/articles/01a287ed-5cad-7532-8cc4-a7192cc343c7): loss and attack flow
- [ChainCatcher: SlowMist, stBNB contract attacked](https://www.chaincatcher.com/en/article/2313995): loss, missing backing checks and caller restrictions
- [DefiEdge: SlowMist discloses stBNB exploit draining 99.88 BNB on BSC](https://defiedge.com/security/slowmist-discloses-stbnb-exploit-draining-99-88-bnb-on-b-f694cead): transaction hash, shared mint and burn path
- [Olympix: stBNB Hack, how $43.2K was lost](https://olympix.security/exploits/stbnb-hack-how-olympix-would-have-prevented-the-43-2k-loss): time, reconstruction, addresses, pool left with 0.135 WBNB
- [DeFiLlama hacks database](https://defillama.com/hacks): stBNB on BSC, 18 December 2026, $43,166, unbacked mint
- On-chain data from a public BNB Smart Chain RPC endpoint, checked 19 December 2026

## Closing Thoughts

The stBNB drain needed no stolen key and no bug in PancakeSwap. The token decided how many of its own tokens the pool should hold from the WBNB present at that instant, and anyone could trigger that decision at the worst moment. A flash loan supplied the WBNB, and the token supplied the stBNB to match it.

If your token mints, burns or rebalances against a liquidity pool, or you want an independent review of accounting that depends on reserves, [contact Panda Security](/contact/) for an audit, or see our [audit pricing](/pricing/).
