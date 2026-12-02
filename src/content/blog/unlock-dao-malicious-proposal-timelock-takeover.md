---
draft: false
title: "Unlock DAO Vote Handed Its Timelock Keys to an Attacker"
snippet: "A proposal pitched as an AI upgrade transferred three ProxyAdmin contracts on Base to an anonymous wallet on 1 December 2026; within minutes the timelock was rewritten and roughly $18.1K left the treasury, while UP lost about $340K in market cap."
image: {
    src: "https://picsum.photos/id/1084/1200/630.jpg",
    alt: "Diagram of the Unlock DAO incident: a governance proposal hands three ProxyAdmin contracts to an anonymous wallet, which rewrites the timelock and drains the treasury on Base"
}
publishDate: "2026-12-02 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Governance Attack",
    "Base",
    "DAO",
    "Smart Contract Audit"
]
---

At **02:28:37 UTC on 1 December 2026**, a governance proposal titled **"Unlock Protocol AI Integration & Automation Initiative Proposal"** executed on **Base**. Its three on-chain actions did not deploy any AI features. Each one transferred ownership of a **ProxyAdmin** contract — the upgrade authority behind Unlock's UP governance token, its DAO timelock and its governor — from the DAO's timelock to the proposer's wallet, **0xbFb24cC7fF41b42C371f42e299bFa7Ba0394Bc18**. Two minutes later that wallet replaced the timelock's implementation with one of its own. Within eighteen minutes, roughly **$18,100** in ETH, USDC, UP and liquidity positions had left the DAO treasury, and eleven hours after that the same wallet had pulled USDC out of four additional wallets. Unlock Protocol has publicly called the proposal malicious.

No bug was exploited. Every transaction followed the governance system exactly as written. The vote passed with only **16 unique wallets** participating, and two large holders voting late decided the outcome.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. Figures and timelines below are attributed to the outlets and on-chain write-ups that covered the event; where we did not independently re-read transactions from a public Base node, we say so.

## TL;DR

- **Target:** Unlock Protocol DAO — the governance layer of a protocol that sells memberships, tickets and subscriptions as on-chain "Locks."
- **Chain:** Base (the team stated the risk was "currently limited to Base").
- **Mechanism:** a malicious proposal, disguised as an AI/automation upgrade, whose only actions were three `transferOwnership` calls moving the **UP token proxy, timelock proxy and governor proxy** admin rights to the proposer's wallet.
- **Loss:** about **$18,100** withdrawn from the treasury across four transactions in 18 minutes — 6.43 ETH, 0.497 WETH, 2,697 USDC, a Uniswap V3 LP NFT, 26.6 million UP and 2.46 million ICHI vault tokens — plus later USDC pulls of 200, 200, 584.83 and 110.72 USDC from four user-facing wallets. The **UP token lost about $340,000 in market capitalization**, roughly 19× the direct theft.
- **The decisive step:** at 02:30:03 UTC the attacker deployed a new contract and, in the same block, installed it as the timelock's implementation. The old timelock reported a `minDelay` of 172,800 seconds (two days). The replacement does not implement that function at all — it answers `owner()`, returning the attacker's wallet. The delay that was supposed to sit between "vote passes" and "money moves" was gone.
- **Why it could not be stopped on-chain:** Unlock's own filing noted that **"the timelock has no canceller, so it cannot be stopped on-chain."** Once the vote queued, the team could warn users but not cancel execution.
- **Status:** no widespread theft from individual membership Locks was reported. Unlock told lock managers to withdraw funds and members to revoke payment approvals on roughly 64 Locks held by 130 wallets.

## The Vote That Approved a Key Handover

The proposal went up on **19 November 2026** under a benign title, promising an AI governance assistant and automation tools. The proposal page on Unlock's governance site listed its three actions as calls to the UP token's `transferOwnership` function. On-chain logs show ownership changing on **three separate contracts** — the UP token proxy, the timelock proxy, and the governor proxy. A reader skimming the description could plausibly believe they were approving a token-admin housekeeping change; the code said the DAO was signing over its entire upgrade path.

Voting closed on **29 November** with about **12.79 million UP in favor (60.8%)** against **8.25 million** opposed. Only **16 unique wallets** voted, and per contemporaneous coverage, late votes from **two wallets holding millions of UP** settled the outcome. The proposal was queued the same day.

On **29 November**, Unlock Labs filed the incident to the Revoke.cash exploit list. That filing contains the two facts that define this event:

1. The proposer's wallet was already known: Unlock named **0xbFb2…Bc18** as the proposer.
2. The wiring gap: **"The timelock has no canceller, so it cannot be stopped on-chain."** The same filing recorded that **57 Locks on Base held a non-zero USDC allowance** from at least one wallet, **34 of them unlimited**, and warned that once the admin transfer executed, every PublicLock proxy on Base could in principle be upgraded to code that pulls USDC from wallets holding recurring-membership approvals.

On **30 November**, Unlock warned users publicly: the malicious proposal had passed and would become executable on 1 December; potential loss of Timelock control could expose user funds; lock managers should withdraw, members should revoke approvals; risk limited to Base. The dashboard displayed the same instructions.

The warning was accurate and useful. It was also powerless. Governance had already spoken, and there was no canceller.

## Four Minutes From Execution to Empty

Unchained's transaction-level reconstruction, which we summarize here, is the most precise public account:

| Time (UTC, 1 Dec) | Event |
| --- | --- |
| 02:28:37 | Governor executes the proposal; three ProxyAdmin ownerships move from the timelock to `0xbFb2…Bc18` |
| 02:30:03 | Attacker deploys a contract and, in the same block, installs it as the timelock's implementation; `minDelay` (172,800 s) disappears, `owner()` returns the attacker |
| 02:32 | First withdrawal: 6.43 ETH, 0.497 WETH, 2,697 USDC and a Uniswap V3 LP NFT |
| 02:33 | Attacker empties the LP position for ~1.3 ETH and 29.7 million UP |
| 02:46 | Contract releases 26.6 million UP and 2.46 million ICHI vault tokens |
| 02:48 | ICHI tokens redeemed for ~0.3 WETH and 23.6 million UP |
| 13:14–13:45 | Attacker upgrades further contracts, including the Lock "Summit @ FarCon NYC 2025"; pulls 200 + 200 + 584.83 + 110.72 USDC from four wallets |
| Later | Swaps via OKX DEX router and CoW Protocol; deposits to the Across bridge |

By Unchained's tally, the four treasury transactions came to about **$18,100**. MiningPool's on-chain reads add two sharp details: the timelock — which was also the DAO treasury — held **26,607,937.41 UP, 6.431 ETH and 2,697.40 USDC** at the last block before execution, and all three balances now read zero; the attacker wallet, which held no UP before the vote, now holds **50,184,664.86 UP**, a little over 5% of the unchanged 1 billion supply. Treasury ETH is not in the attacker wallet itself — its own balance fell from 3.561 ETH to 0.017 over the same hours, consistent with consolidation elsewhere.

Basescan does not label the sending contract. Unchained notes that its logs show it carried out the proposal's calls and was the previous owner of all three ProxyAdmins, which fits the DAO's timelock, but no explorer label confirms it. We have not independently re-read those transactions; the reconstruction above is Unchained's and MiningPool's.

## Root Cause: Governance Without Guardrails

Three design gaps combined, and none of them is exotic.

### 1. Upgrade authority was votable, and votable all at once

The three ProxyAdmins behind the token, the timelock and the governor itself were all reachable by a single passed proposal. Whoever controls a ProxyAdmin can replace the logic behind an upgradeable contract while the user-facing address stays the same. Handing all three to one wallet in one transaction is not "decentralizing" the protocol; it is asking voters to approve the transfer of the protocol's root keys, with nothing structurally preventing that question from ever being put to a vote.

### 2. The timelock protected everyone except the timelock

The timelock enforced a two-day delay between a queued vote and execution — a real control. But the timelock was itself an upgradeable proxy whose admin could be reassigned by the very votes it delayed, and its implementation could be swapped for one with no delay at all. That is exactly what happened at 02:30. A timelock whose parameters can be rewritten by the authority it is supposed to slow down is a speed bump, not a guardrail. It also had **no canceller**, so even a team that spotted the malicious proposal before execution had no on-chain way to stop it.

### 3. Quorum measured almost nothing

16 wallets decided ownership of the protocol's infrastructure. The proposal carried a bare majority of participating votes (60.8%), with two late whales deciding the margin. There was no meaningful participation threshold, no lockup age requirement, and no review window that couldn't be outlasted by voting in the final hours. In a narrow procedural sense the vote was legitimate; that was the problem.

This is the same structural family as the [X100 Senate flash-loan governance attack](/blog/x100-senate-governance-flash-loan-exploit/), where an attacker rented voting power for one transaction — and unlike [POTS Money](/blog/pots-money-governance-mint-drain/), where the mint authority contradicted the whitepaper, here the governance path was documented and public. The attacker simply asked, and the DAO said yes. The [Atoshi bridge router key drain](/blog/atoshi-bridge-router-key-drain/) showed the same endpoint reached through a stolen upgrade key; Unlock shows it can be reached through a fully lawful vote.

## Aftermath and Scope

The direct theft is small — about **$18.1K** — but the second-order damage is not. UP lost roughly **$340,000** in market capitalization, about 19× the value taken. No widespread drain from individual membership Locks has been reported; either the revoke-your-approvals warning worked, or the attacker went after the treasury and the easiest user wallets only. Unlock stated the incident is limited to Base. As of the reporting reviewed for this post (1–2 December), no post-mortem with fixes had been published, and funds had moved through OKX's DEX router, CoW Protocol and the Across bridge.

For Unlock users, the outstanding action remains the one the team issued on 30 November: review and revoke token approvals on affected Locks. Approvals granted to contracts whose admin has changed hands are a liability until removed.

## Lessons for Builders and Auditors

**Separate "what a proposal can do" from "what a proposal says."** The title promised AI features; the payload was `transferOwnership` × 3. Governance front ends should render decoded actions — every call, every target, every argument — as prominently as the description, and treat ownership transfers of admin contracts as a special category requiring heightened quorum or multi-stage approval.

**Timelocks must protect their own administration.** If votes can reassign the timelock's ProxyAdmin or replace its implementation, the delay can be deleted by the process it delays. Guard the timelock's admin with a structure the normal vote path cannot reach, add a canceller for legitimate disputes, and treat "no canceller" as a finding, not a footnote. Unlock's own developer said it plainly in the Revoke.cash filing before execution — the gap was known and still unpatched when it mattered.

**Quorum is a security parameter, not a formality.** Sixteen wallets deciding root access is the "empty quorum" failure mode. Minimum participation thresholds, snapshot-based voting power, lockup ages, and separate higher thresholds for admin-contract actions all raise the price of buying or lobbying a majority. Compare the [X100](/blog/x100-senate-governance-flash-loan-exploit/) incident: same gap, flash loan instead of market purchases, same outcome.

**Warnings without an abort switch only move the loss from users to nobody.** The team's 30 November warning was early and specific, and it likely limited user-side damage. But the on-chain inability to cancel the queued proposal meant the treasury side was already lost. Incident response for DAOs must include an on-chain contingency — a guardian canceller, a pause on the governor, or at minimum a migration plan — rehearsed before it is needed.

**Approvals survive admin changes.** The 34 unlimited USDC allowances on Base Locks were standing liabilities the moment the admin changed hands. Users revoke; protocols should also design Locks and membership contracts so that administrative takeover cannot reach user-approved funds without a new user signature. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) keeps an item for enumerating every upgradeable proxy's admin and asking what a single malicious proposal could do to each.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain | Base |
| Protocol | Unlock Protocol DAO (Locks, UP governance token, timelock, governor) |
| Proposal | "Unlock Protocol AI Integration & Automation Initiative Proposal", submitted 19 Nov 2026 |
| Vote result | ~12.79M UP for (60.8%) vs ~8.25M against; 16 unique voting wallets |
| Execution | 1 December 2026, 02:28:37 UTC |
| Attacker wallet | `0xbFb24cC7fF41b42C371f42e299bFa7Ba0394Bc18` (named by Unlock Labs in the Revoke.cash filing) |
| Assets taken over | ProxyAdmin ownership of the UP token proxy, timelock proxy and governor proxy |
| Timelock rewrite | 02:30:03 UTC; new implementation with no `minDelay` (was 172,800 s); `owner()` returns the attacker |
| Treasury at last block before execution | 26,607,937.41 UP, 6.431 ETH, 2,697.40 USDC — all now zero |
| Direct withdrawal tally | ~$18,100 across four transactions (Unchained, 1 Dec) |
| Later pulls | 200 + 200 + 584.83 + 110.72 USDC from four wallets, 13:17–13:45 UTC |
| UP now held by attacker wallet | 50,184,664.86 UP (~5% of 1B supply); origin of part of this balance not fully attributed |
| Market-cap damage | ~$340,000 on UP (~19× the direct theft) |
| Laundering path | OKX DEX router, CoW Protocol, Across bridge deposit |
| Allowance exposure | 57 Locks on Base with non-zero USDC allowance, 34 unlimited (Unlock's Revoke.cash filing) |
| Official post-mortem | none published as of 2 December 2026 |

## Sources

- [Unchained (1 Dec)](https://unchainedcrypto.com/unlock-dao-hit-in-malicious-governance-attack-18100-withdrawn-so-far): minute-by-minute transaction reconstruction; ~$18,100 tally; proposal listed three `transferOwnership` calls; 16-wallet vote; timelock swap at 02:30; later pulls from four wallets; laundering via OKX DEX router, CoW Protocol, Across bridge
- [Crypto Briefing (1 Dec)](https://cryptobriefing.com/?p=423298): proposal timeline (submitted 19 Nov, closed 29 Nov, executed 1 Dec 02:28 UTC); 12.79M/8.25M vote; two late whale votes; ProxyAdmin explainer; ~$340K UP market-cap loss; 30 November team warning
- [MiningPool (1 Dec)](https://miningpool.co.uk/news/one-wallet-took-over-unlocks-dao-contracts-and-the-treasury-is-empty): on-chain reads; execution at 02:28:37 UTC; ownership moves to `0xbFb24cC7fF41b42C371f42e299bFa7Ba0394Bc18`; timelock implementation swap at 02:30:03 UTC; `minDelay` 172,800 s removed; treasury balances 26,607,937.41 UP / 6.431 ETH / 2,697.40 USDC now zero; attacker wallet holds 50,184,664.86 UP; "the timelock has no canceller" from Unlock's Revoke.cash filing; 57 Locks with USDC allowances, 34 unlimited
- [Chain Insider (1 Dec)](https://chaininsider.org/news/unlock-dao-loses-about-18-100-in-governance-attack-on-base): 18-minute drain list including 2.46M ICHI vault tokens and Uniswap V3 LP NFT; "Summit @ FarCon NYC 2025" Lock upgrades and per-wallet USDC pulls; sources Unchained, The Defiant, Coin Insider
- [Unlock Protocol, team warning on X (30 Nov)](https://x.com/unlock-protocol): malicious proposal targeting the treasury had passed and becomes executable 1 December; potential loss of Timelock control; revoke approvals, withdraw funds; risk limited to Base
- [The Defiant / Coin Insider](https://thedefiant.io): corroborating coverage of the vote outcome and upgrade control handover
- [RektRadar daily brief (30 Nov)](https://www.rektradar.xyz/web3-daily-exploits-30-nov-2026-eos-eyeonthesky-69k-burn-flaw): pre-execution warning context; ~130 wallets holding approvals across ~64 Locks

## Closing Thoughts

Unlock did not lose this money to a bug. It lost it because its governance system would ask any question, including "should one anonymous wallet own every upgrade key?", and because nothing in the wiring — quorum, timelock, canceller — was designed to say no to it. The treasury was emptied through the front door, with a receipt signed by 12.79 million UP. The most expensive line in the incident is not the $18.1K that moved; it is the $340K of market cap that a single malicious proposal erased from a token whose holders were never asked whether they wanted their admin contracts transferred.

If you are shipping a DAO, a governor, or any upgradeable system whose admin rights are reachable by vote, [talk to our team](/contact/) or check our [audit pricing](/pricing/) to have quorum, timelock administration and proposal payload review treated as security boundaries — before the first test of those boundaries is a live vote.
