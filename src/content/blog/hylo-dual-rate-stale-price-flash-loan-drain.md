---
draft: false
title: "The Audit Said 'Low Risk': How a 13% Rate Gap Cost Hylo $5.19M in 12 Seconds"
snippet: "On 12 December 2026, an attacker exploited a structural gap between Hylo's live hyloSOL exchange rate and its epoch-refreshed stored rate on Solana — inflating the live rate ~13% with a 25,000 SOL 'gift', then running 11 flash-loan transactions in 12 seconds to burn 9.86M hyUSD and net $5.19M. A July audit had flagged the exact flaw; Hylo acknowledged it and did not fix it, citing 'low intra-epoch value differentials'."
image: {
    src: "https://fastly.picsum.photos/id/1063/1200/630.jpg?hmac=s2CJ-UEFialO3_nHZLs54QNThMZVtpV30kni6KEtPyQ",
    alt: "Abstract illustration of two diverging exchange-rate lines separating by 13 percent, representing the stale-price gap exploited in the Hylo flash-loan attack"
}
publishDate: "2026-12-14 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Solana",
    "Flash Loan",
    "Oracle",
    "DeFi"
]
---

On **12 December 2026 at 5:16 p.m. ET**, an attacker exploited the SolanaDeFi protocol **Hylo** in an **11-transaction, 12-second flash-loan attack**. The target was a structural gap between two prices Hylo uses to value its liquid staking token **hyloSOL**: a **live stake-pool rate** that updates continuously, and a **stored rate** that refreshes only once per Solana epoch (roughly every two days). By "gifting" **25,000 SOL** directly into the stake pool without minting tokens and calling a public function to refresh the pool balance, the attacker pushed the live rate from ~1.09 to ~1.23 SOL per hyloSOL — a **13% gap** — while the stored rate stayed put. Across the next transactions the attacker borrowed ~**322,000 SOL (~$18M)** from Kamino and Solend, bought hyloSOL cheap and sold it to Hylo at the inflated rate, and **burned 9,863,670 hyUSD** from the Earn Pool, netting ~**$5.19 million**.

The detail that makes this case required reading: **a July audit by Accretion had identified the exact two flaws** — stored prices going stale within an epoch, and the swap mechanism pricing hyloSOL directly from the live pool balance. Hylo **acknowledged both findings but declined to remediate them**, citing "low intra-epoch value differentials." This is an defensive account of an exploit whose root cause was known, documented, and consciously accepted months before it was used. We did not independently re-execute the attack; the mechanism below draws on Hylo's own incident statement, The Block's reconstruction, GoPlus Security's analysis, and corroborating coverage, and we separate confirmed facts from claims.

## TL;DR

- **Target:** Hylo's **hyUSD Earn Pool** on Solana; the **hyloSOL** liquid-staking token's dual-rate valuation.
- **Root cause:** a **live rate** (continuous) and a **stored rate** (epoch-refreshed, ~2 days) coexisted with no circuit breaker; a **public function** let anyone refresh the live balance after a raw SOL "gift."
- **Attack:** 25,000 SOL gifted → live rate 1.09 → 1.23 (+13%) → ~322,000 SOL flash-borrowed from Kamino/Solend → **11 transactions in 12 seconds**.
- **Loss:** **9,863,670 hyUSD burned**; attacker net **~$5.19M**; ~$2.68M stayed as protocol fees, ~$1.61M accrued to hyloSOL holders, ~$380K to costs — i.e. most of the "loss" was socialized, not stolen.
- **Aftermath:** emergency pause at 5:29 p.m. ET (13 min late); eHYUSD fell ~78%, hyUSD depegged to ~$0.72–0.84; funds bridged to Ethereum and swapped into ~2.08M USDS; a **10% white-hat bounty** with a 48-hour deadline was offered.
- **The unforgivable part:** a **July audit flagged both flaws by name**; the team acknowledged them and chose not to fix them.

## How the Attack Worked

The exploit is a textbook case of arbitraging two inconsistent views of the same asset, with flash loans supplying unlimited size. The sequence below follows The Block's reconstruction and Hylo's own accounting.

| Step | Action | Effect |
|------|--------|--------|
| 0 | Attacker deployed a custom Solana program ~4 hours earlier and bridged ~$875K from Ethereum | Preparation and capital staging |
| 1 | Flash-borrowed ~322,000 SOL (~$18M) from **Kamino** and **Solend** | Near-zero-cost, same-transaction capital |
| 2 | "Gifted" **25,000 SOL** straight into the hyloSOL stake pool **without minting** hyloSOL, then called a **public function** to refresh the pool balance | Live rate jumped ~1.09 → ~1.23 SOL per hyloSOL (+13%); stored rate unchanged |
| 3 | Bought hyloSOL from the stake pool at the **live rate** (cheap, pre-refresh economics) | Acquired tokens at the favorable side of the gap |
| 4 | Sold hyloSOL to Hylo for USDC, credited at the **stored rate** (~$70 vs ~$62 per hyloSOL) | Captured the ~13% differential on a large notional |
| 5 | Redeemed hyloSOL via the leveraged token **xSOL** at the lower stored rate, re-converted to SOL at the live rate | Repeated the spread across remaining transactions |
| 6 | Repaid flash loans, kept the spread | 11 transactions, **12 seconds**, ~$5.19M net |
| 7 | Hylo charged the credited difference to the Earn Pool, **burning hyUSD** | 9.86M hyUSD destroyed; peg broke |

The critical asymmetry: Hylo **credited incoming hyloSOL at the stale stored rate** but valued the attacker's outbound at the live rate. Every loop harvested the gap, and the Earn Pool absorbed the difference.

## Root Cause

### 1. Two exchange rates for one asset, with no circuit breaker

The protocol simultaneously maintained a continuously updated **live stake-pool rate** and a **stored rate refreshed only at each epoch boundary**. Any design that prices the same asset two ways invites the obvious question: which one does the accounting use on each side of a trade? The attacker answered it by buying on the cheap side and selling on the expensive side. This is the same category of failure as the [Core Vault spot-price oracle exploit](/blog/corevault-insurancepool-spot-price-oracle-exploit/) and the [Sui Bridge stale-withdrawal incident](/blog/sui-bridge-stale-withdrawals-cetus-attacker/) — a **stale or lagging price** becomes a liability the moment an attacker can force large volume through it. A circuit breaker that pauses when the two rates diverge beyond a threshold would have converted a $5M drain into a halted transaction.

### 2. A public function turned a raw donation into a price oracle update

The first exploit transaction "gifted" 25,000 SOL into the stake pool **without minting hyloSOL**, then called a **public function** to refresh the pool balance. Donating assets without issuing shares is a classic way to inflate a pool's token value — normally harmless, because no one can claim the donation. Here, a permissionless state-update function let the attacker **make the protocol recognize the inflated rate on demand**. This is the same "anyone can write protocol state" surface we documented in the [MSTFinance reserve-reset attack](/blog/mstfinance-flash-loan-reserve-reset-drain/): if a public function recomputes a value that other modules price against, that function is part of the trust boundary and must be guarded against manipulation, not left open.

### 3. Flash loans made a 13% discrepancy economically decisive

The gap alone was not the whole story — **capital scale** was. The attacker borrowed ~322,000 SOL (~$18M) from Kamino and Solend, repeating the arbitrage until the Earn Pool was drained. Flash loans turn any small, repeatable pricing error into a full-balance extraction within one transaction, with no capital requirement. We have covered this amplifier repeatedly — [PeakDeFi](/blog/peakdefi-flash-loan-referral-commission-drain/), MSTFinance, and the [X100 governance flash-loan attack](/blog/x100-senate-governance-flash-loan-exploit/). The defensive implication is constant: **assume any exploitable price gap will be attacked with borrowed money at the maximum size the pool can absorb**, and bound per-transaction impact accordingly.

### 4. The known-but-unfixed audit finding — the real root cause

The most important cause is not technical but organizational. Accretion's **July audit of Hylo V2 flagged both** the stale stored-price risk and the live-balance pricing mechanism. Hylo **confirmed the findings but declined to fix them**, judging "intra-epoch value differentials" too low to matter. That judgment is exactly what the attacker monetized: the differential was small per unit and enormous at flash-loan scale. Treating an audit finding as "low severity" because the current value is small ignores the **state-dependent, adversarially scalable** nature of DeFi risk. This is the mirror image of the [BN254 warning](/blog/bn254-curve-insecurity-zk-proof-trust-crisis/): in both cases a known weakness was consciously accepted until the cost of ignoring it was realized. Audits are only worth their follow-through.

## Lessons for Builders and Auditors

- **Never price one asset with two live-and-lagged sources without explicit reconciliation.** If a stored/epoch rate is required for stability, define exactly where it is used and add a **max divergence circuit breaker**: if live and stored rates separate beyond a threshold, freeze swaps until they converge. Review every public function that can change a rate or balance — see our [smart-contract security checklist](/blog/smart-contract-security-checklist/) for the state-boundary review pattern.
- **Re-read every "low severity" finding as an adversary would.** Ask not "how much can be lost today?" but "how much can be lost if an attacker controls size and timing?" A 13% gap is low severity only until someone flash-borrows $18M against it. Attack findings should be re-priced against **maximum exploitable notional**, not current TVL differentials.
- **Donations without shares are a price manipulation primitive.** Any "gift" that increases a pool balance without minting claims can reprice a share. Guard balance-recompute functions, and value shares using a source that cannot be moved by a single same-block donation.
- **Plan for the 13-minute gap.** Hylo paused 13 minutes after the attack began — too late to matter in a 12-second exploit. On-chain monitoring and automatic pausing must operate faster than human response; the [GMX Solana timing exploit](/blog/gmx-solana-order-cancellation-timing-arbitrage/) and the [ApeChain state bug](/blog/apechain-native-yield-state-bug-bridge-drain/) show that delays measured in minutes are measured in millions.

## Key Addresses and Figures

| Item | Value / Role |
|------|--------------|
| Chain | Solana; proceeds bridged to Ethereum via 36 transactions |
| Protocol / pool | Hylo — hyUSD Earn Pool; hyloSOL liquid-staking token; xSOL leveraged token |
| Attack window | 12 Dec 2026, 5:16 p.m. ET start; 11 txs in ~12 seconds |
| Live rate manipulation | 25,000 SOL gifted (no mint) → live rate ~1.09 → ~1.23 SOL per hyloSOL (+13%) |
| Flash-loan sources | ~322,000 SOL (~$18M) from **Kamino** and **Solend** |
| hyUSD burned | 9,863,670 |
| Attacker net | ~$5.19M |
| Loss allocation | ~$2.68M protocol fees; ~$1.61M to hyloSOL holders; ~$380K costs/price impact |
| Fund flow | Bridged to Ethereum; 1,428 ETH swapped for ~2.08M USDS via ParaSwap; original wallet kept ~2,741 ETH (~$4M) |
| Emergency pause | 5:29 p.m. ET (13 min after start); eHYUSD −78%, hyUSD ~$0.72–0.84 |
| Bounty offer | 10% white-hat, 48-hour deadline (10:39 p.m. ET message); attacker replied "gg no re see you on x.com" |
| Audit | Accretion, July 2026 — flagged stale stored price + live-balance pricing; acknowledged, not remediated |

## Sources

- [The Block — "gg no re: Hacker nets $5.2 million from Solana protocol Hylo in 12 seconds"](https://www.theblock.co/news/defi/2026-12-12-gg-no-re-hacker-nets-5-2-million-from-solana-protocol-hylo-in-12-seconds-455033) — primary reconstruction: dual-rate mechanism, step-by-step exploit, fund flow, audit history.
- [GazeWire — "Hylo Loses $5.2M in 12-Second Flash Loan Exploit on Solana"](https://gazewire.com/economy/fintech-and-crypto/hylo-loses-5-2m-in-12-second-flash-loan-exploit-on-solana) — detailed breakdown of the "gift" + public function, Kamino/Solend loans, loss allocation, and the unfixed July audit.
- [Cointelegraph / TradingView — "Solana DeFi Protocol Hylo Suffers $9.86 Million Hack, Offers Attacker 10% Bounty"](https://www.tradingview.com/news/bloomingbit:6fbadcaf8094b:0-solana-defi-protocol-hylo-suffers-9-86-million-hack-offers-attacker-10-bounty/) — GoPlus Security's rate-gap finding and the 10% white-hat offer.
- [TechFlow — "Hylo attack results in $9.86M loss; prior audit had warned"](https://www.techflowpost.com/en-US/newsletter/149550/hylo-attack-986m-hyusd-loss-audit-warning) — confirmation that a July audit flagged the stale-price risk and the team confirmed but did not fix it.
- [ForkLog — "Hacker Extracts $5.2M from Hylo in 12 Seconds"](https://forklog.com/en/hacker-extracts-5-2m-from-hylo-defi-protocol-in-12-seconds/) — corroboration of the 322,000 SOL flash loan and 13% rate discrepancy.

## Closing Thoughts

Hylo is a painful reminder that the most expensive bugs are often the ones already written down. The protocol knew, in July, that a stored rate could go stale and that a public function priced hyloSOL off a live balance; it decided the differential was too small to matter. Twelve seconds and $18 million of borrowed SOL later, that differential cost the Earn Pool 9.86 million hyUSD. The technical fixes — one source of truth, a divergence circuit breaker, guarded rate updates — are straightforward. The harder fix is cultural: treating a confirmed audit finding as a deadline, not a severity label. Need a second pair of eyes on a pricing design or help re-prioritizing an audit report? [Talk to our team](/contact/) or see [our pricing](/pricing/).
