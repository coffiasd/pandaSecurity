---
draft: false
title: "POTS Money Governance Mint Drains $5.71M in 62 Seconds"
snippet: "On 29 November 2026, an account with POTS Money's privileged RBS mint authority issued 1 billion IBS against a circulating supply of roughly 871,020 tokens, and two mint-and-sell rounds took 5,724,519 USDT out of the PancakeSwap pool."
image: {
    src: "https://picsum.photos/id/1084/1200/630.jpg",
    alt: "Diagram of the POTS Money incident: a privileged governance account mints 1 billion IBS and sells it into the PancakeSwap pool, taking the USDT collateral side"
}
publishDate: "2026-12-01 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "Key Compromise",
    "Governance",
    "Smart Contract Audit"
]
---

At **04:47 UTC on 29 November 2026**, an account holding one of **POTS Money**'s privileged mint authorities minted **1 billion IBS** tokens on **BNB Smart Chain** and sold them into the IBS/USDT PancakeSwap V2 pool, taking **5,710,306.09 USDT**. Sixty-two seconds later, a second mint of **100 billion IBS** extracted another **14,212.91 USDT**, leaving about **76 USDT** in the pool. Total extraction: **5,724,519 USDT**, roughly **$5.71–5.72 million**. IBS, which traded around **$4.40** against a circulating supply of roughly **871,020 tokens**, fell to fractions of a cent and effectively went to zero.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. The figures below are attributed to the alert desks and newsrooms that covered the event in real time. We did not independently re-read the attack transactions from a public BSC node before publication, and no security firm has established how the privileged account came to be used — external compromise and insider action both remain open.

## TL;DR

- **Target:** POTS Money, a self-described "algorithmic, collateral-backed" modular DeFi protocol on BNB Chain, and its governance token **IBS** (Intelligent Bonding System).
- **Chain:** BNB Smart Chain; the drain ran through the IBS/USDT pool on **PancakeSwap V2**.
- **Loss:** **5,724,519 USDT** across two mint-and-sell rounds, about **62 seconds** apart. PeckShield traced the proceeds to a wallet it abbreviated **0x25D21c…ccceD2**; the funds had not moved as of 30 November reporting.
- **Root cause:** a **privileged mint authority** — identified by Blockaid as the account matching POTS Money's documented **Range Bounded Stability (RBS) executor**, the component that "manages market capitalization" — issued 1 billion IBS in one step, about **1,148 times** the entire pre-incident circulating supply, and sold it into the pool that was supposed to be the collateral backing every outstanding IBS.
- **Why "locked liquidity" did not help:** the LP tokens were locked, but locking LP tokens only blocks withdrawals of pool share. It does not block trading against the pool, and the extraction was a swap, not a withdrawal.
- **Unresolved:** whether the governance key was stolen from the team or used by the team. POTS Money has published no announcement, no post-mortem, and no compensation plan, and its social accounts have stayed silent.

## What the Protocol Claimed, and What the Keys Could Actually Do

POTS Money's documentation made unusually strong claims. Admin rights were said to be renounced and open governance was called a core principle. New IBS, the docs said, would only ever come into existence when a user locked assets into the protocol — "there will never be unjustified issuance" — and "no single actor can compromise the protocol." Every circulating IBS was described as backed by at least **$1 of LP collateral**, because bond purchases in USDT were split roughly **50/50 into USDT and IBS** and added permanently to the IBS/USDT pool.

The exploit is a direct measurement of the gap between that story and the deployed permissions. One account, without a timelock, without a multisig ceremony, without any issuance cap that held, created supply equal to about 1,148 times everything IBS holders had accumulated, then converted the pool's USDT side into its own wallet. Nothing in the described "permanently locked" liquidity objected, because the liquidity was never withdrawn — it was traded against.

The safety marketing did not stop at documentation. The project's security page listed audits by **CertiK** and **BitsLab** and pointed to two **$1 million bug bounty** programs. NewsBTC reported that CertiK listed the POTS Money audit as **in progress, with findings under remediation**; crypto.news cited an unconfirmed figure of 99% completion. Neither outlet stated whether minting permissions were among the flagged items, and neither audit firm had published a statement on the incident at the time of the reporting we reviewed. There is also no evidence any remediation covered the issue that actually failed: the unconstrained reach of a single privileged account.

## The Two Transactions

Blockaid detected the activity at **04:59 UTC on 29 November**, about twelve minutes after the first mint, and described the mechanism in its alert: a privileged governance account minted 1 billion IBS into the IBS/USDT pool and swapped them for USDT, emptying the pool.

The desk-level numbers, from the secondary coverage we reviewed, are consistent across outlets:

| Step | Detail | Source |
| --- | --- | --- |
| First mint-and-sell | 04:47 UTC; 1 billion IBS minted; **5,710,306.09 USDT** extracted | ShareDot / MaxBit timeline citing on-chain data |
| Second mint-and-sell | 62 seconds later; 100 billion IBS minted; **14,212.91 USDT** extracted | ShareDot / MaxBit timeline |
| Pool remainder | about **76 USDT**; PeckShield later reported roughly **7.4 billion IBS against 1,119 USDT**, TVL about **$2,200** | ShareDot; PeckShield |
| Total extraction | **5,724,519 USDT** (~$5.71–5.72M) | Odaily citing Blockaid; Lookonchain independently ~$5.71M |
| Detection | **04:59 UTC**, ~12 minutes after the first mint | Blockaid |
| Proceeds wallet | **0x25D21c…ccceD2** (abbreviated as published); no movement reported as of 30 November | PeckShield |
| Pre-exploit supply / price | ~871,020 IBS circulating; ~$4.40 | Odaily; Cointelegraph |
| Post-exploit price | ~$0.00000015 (DEX Screener) to ~$0.00000008 (NewsBTC at 05:48 UTC) — different snapshots, same conclusion | DEX Screener; NewsBTC |

Blockaid also published the addresses it linked to the exploit together with an example transaction. One of those addresses, the firm reported, matches the account listed in POTS Money's own contract documentation as the **RBS executor**, and the affected contract matches the documented **RBS stabilizer**. We reproduce only the abbreviated proceeds wallet here because no outlet we reviewed published the full attack addresses in a form we could cross-check; readers should treat the fuller address set as Blockaid's attribution, not ours.

## Root Cause: Issuance Authority Without Issuance Discipline

Three failures stacked into one 62-second drain. None of them involves a flash loan, reentrancy, or an AMM bug.

### 1. A single account could mint without an effective cap

The RBS executor existed to manage market capitalization — a legitimate job in an algorithmic design. But the authority attached to it was a raw mint large enough to create 1,148 times the circulating supply in one call. The project's own economic thesis, that every IBS is backed by $1 of pool collateral, implies an invariant: **total IBS supply must never exceed the collateral that backs it.** A mint path that can blow through that invariant in one transaction is a backdoor, whatever the whitepaper says about renounced admin rights. Whether that account was part of the intended design or a hidden privilege, the visible outcome is the same — the mint power was live on mainnet and usable.

### 2. No timelock, no threshold, no observable issuance process

Safety Treasury funds required **25 of 50 multisig** approvals before deployment, per the project's documentation — a real control, just attached to the wrong asset. The account that could create new IBS apparently needed none of that. Legitimate issuance through a stabilized design should look boring: a proposal, a delay, an emission schedule, observable caps. This issuance looked like a transfer of the entire collateral pool, and it succeeded anyway.

### 3. Locked LP tokens were treated by holders as if they prevented extraction

LP locking is a common reassurance in token launches. It is real protection against one thing only: the team pulling its own liquidity. It does nothing against an authorized minter selling new supply into the pool, which is exactly the path used here. The "permanently locked" claim, repeated in the project's collateral story, may have made holders weight this risk lower than the risk that mattered.

This is the same family of failure as the [Fusionist ACE bridge minter exploit](/blog/fusionist-ace-bridge-minter-exploit/) and the [Cyber bridge verifier key mint exploit](/blog/cyber-bridge-verifier-key-mint-exploit/), where mint or verifier authorities were used to create unbacked supply — and closer to home, the [Atoshi bridge router key drain](/blog/atoshi-bridge-router-key-drain/) showed an upgrade authority replacing trusted logic with extraction logic. The difference is that POTS Money's documentation claimed those authorities did not exist. The [X100 Senate governance attack](/blog/x100-senate-governance-flash-loan-exploit/) is a useful contrast: there the attacker rented voting power for one transaction. Here the power was already standing; the open question is only who picked it up.

## Insider or Intrusion: What Can and Cannot Be Determined

As of the reporting reviewed for this post, no security firm or protocol representative has determined whether the RBS executor's signing authority was stolen or exercised by someone who already held it legitimately. The distinction matters for victims — a compromised-key narrative sometimes leads to refunds and industry freezes; insider action does not — but the on-chain evidence alone cannot distinguish them. PeckShield reported the stolen USDT sitting unmoved in the proceeds wallet, and no freeze has been announced.

The project's silence is itself signal. An externally compromised team typically posts within hours, rotates keys, pauses contracts, and names its forensic partners. POTS Money has published nothing, and secondary reporting assembled a picture of a project with no public fundraising, no named team, an X account registered only in November with fewer than 100 followers, and documentation last updated six months before the incident. Odaily's write-up concluded the project fits the pattern of a fraudulent "ground-promotion" scheme. Our own conclusion is narrower and sufficient for builders: **the protocol's privileged surface contradicted its published guarantees, and no control the project advertised — renounced admin, locked liquidity, audits, bounties — stopped a single-key drain of the entire collateral pool.**

## Lessons for Builders and Auditors

**Match mint authority to the supply invariant, and test the invariant, not the actor.** If the protocol's safety story is "supply ≤ collateral," then the mint function itself must enforce that bound on every path. A cap that a governance or executor role can bypass is not a cap; it is decoration.

**Privileged operations need friction proportional to reach.** A mint that can create 1,148× circulating supply in one call should sit behind a timelock, a multisig, and an issuance schedule — the same 25-of-50 discipline the project applied to its treasury. Reach without friction is the common denominator across this incident, the [Atoshi router key drain](/blog/atoshi-bridge-router-key-drain/), and most of the key-compromise losses CertiK says overtook smart-contract bugs as the leading loss category in November.

**Do not let LP locking stand in for supply-side review.** Locked liquidity answers one question (can the team withdraw the pool?) and leaves the dangerous one open (who can add sellable supply?). Token diligence should weight the second question more heavily.

**Treat audit badges as a starting point, not a floor.** Two named audits and a $2M bounty program did not surface or stop a standing mint backdoor. An audit in progress with findings under remediation tells you reviews were happening; it does not tell you the privileged surface matches the whitepaper. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) reserves a specific item for enumerating every address that can mint, burn, or upgrade, and testing each against the protocol's core invariant.

**For holders, "no single actor can compromise the protocol" is a claim to verify, not a property to trust.** The verification is short: find the mint function, find who can call it, find what stops a single call from breaking the collateral invariant. If any of those three steps has no answer, the claim is false regardless of how well it is written.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain | BNB Smart Chain |
| Protocol | POTS Money (modular DeFi, algorithmic collateral-backed IBS token) |
| Token | IBS — Intelligent Bonding System, POTS Money governance token |
| Venue | IBS/USDT pool on PancakeSwap V2 |
| Privileged account | Matches the documented **RBS (Range Bounded Stability) executor** per Blockaid; full address not republished here |
| First mint-and-sell | 29 November 2026, 04:47 UTC; 1 billion IBS minted; 5,710,306.09 USDT extracted |
| Second mint-and-sell | ~62 seconds later; 100 billion IBS minted; 14,212.91 USDT extracted |
| Total extraction | 5,724,519 USDT (~$5.71–5.72M) |
| Detection | 04:59 UTC, 29 November 2026 (Blockaid) |
| Pre-incident circulating supply | ~871,020 IBS at ~$4.40 |
| First mint vs. circulating supply | ~1,148× |
| Pool remainder | ~76 USDT; later reported as ~7.4 billion IBS vs 1,119 USDT, TVL ~$2,200 (PeckShield) |
| Post-exploit price | ~$0.00000015 (DEX Screener) / ~$0.00000008 (NewsBTC, 05:48 UTC) |
| Proceeds wallet | 0x25D21c…ccceD2 (abbreviated as published by PeckShield); no reported movement as of 30 November |
| Audit status at incident | CertiK listed as in progress with findings under remediation (NewsBTC); BitsLab report referenced by the project |
| Official post-mortem | none published; team silent as of 30 November reporting |

## Sources

- [Odaily (30 Nov, zh-CN)](https://www.odaily.news/zh-CN/post/5214176): Blockaid monitoring; privileged governance account minted 1 billion IBS; two mint-and-dump rounds took 5,724,519 USDT in 62 seconds; pool left with ~76 USDT; circulating supply ~871,020; price $4.40 → ~$0; team silent; whitepaper claimed renounced admin and $1 collateral backing; CertiK/BitsLab audits and $2M bounties cited
- [Blockaid alert, via Mempool Brief (29 Nov)](https://mempoolbrief.com/articles/attacker-drains-5-71m-from-pots-money-using-privileged-mint-account): detection at 04:59 UTC; mint-and-sell mechanism; exploit addresses match the documented RBS executor and RBS stabilizer; LP lock does not block swaps; CertiK audit status; pool remainder ~7.4B IBS vs 1,119 USDT
- [PeckShield (29 Nov)](https://x.com/PeckShieldAlert): stolen funds sitting in 0x25D21c…ccceD2; IBS dropped 100%; post-exploit pool readings
- [ShareDot (29 Nov)](https://sharedot.com/story/uitm_12b94c1b50604e488ed2d12d342adf6b/pots-money-governance-mint-empties-5-72m-pool): 04:47 UTC first mint of 1 billion IBS taking 5,710,306.09 USDT; second mint of 100 billion taking 14,212.91 USDT 62 seconds later; ~76 USDT left; $1-floor marketing and "no single actor" claim
- [MaxBit / Cointelegraph relay (29 Nov)](https://maxbit.cc/pots-money-exploit-drains-ibs-usdt-liquidity-pool-and-crashes-token-value-15788.html): transaction-level timeline figures; no flash loans or reentrancy; existing administrative permissions used
- [Cointelegraph via The Crypto Basic (29 Nov)](https://thecryptobasic.com/2026/11/29/tcb-daily-edition-what-happened-in-crypto-on-november-29-2026): ~$5.71M drain; governance-permissioned account minted 1 billion IBS; no recovery plan disclosed
- [NewsBTC, via CoinArticle (29–30 Nov)](https://www.coinarticle.com/article/pots-money-exploit-drains-ibs-pool-token-near-zero): CertiK audit listed in progress with remediation; IBS at ~$0.00000008 at 05:48 UTC; DEX Screener ~$0.0000001511; Lookonchain ~$5.71M; Safety Treasury 25-of-50 multisig; secondary stabilization reserve did not arrest the fall
- [PhishDestroy Hall of Hacks (updated 30 Nov)](http://phishdestroy.io/hack-wallet): POTS Money, 29 Nov 2026, BNB Chain, classified as private-key compromise, $5.72M, returned funds not reported
- Context: [CertiK November 2026 tally, via TrustsCrypto](https://trustscrypto.com/security-us-session-roundup-2026-11-30): ~$265.8M gross losses across 62–63 incidents in November, with wallet compromises and key leaks overtaking smart-contract exploits as the leading attack method

## Closing Thoughts

POTS Money did not lose this USDT to a swap bug, a flash loan, or an oracle. It lost it because an account with the power to create unbacked supply existed on mainnet, and one day at 04:47 UTC that power was used. Whether the hand on the key belonged to an intruder or to the team is a question for investigators; the structural finding does not depend on the answer. The protocol's most repeated safety claims — renounced admin rights, permanently locked liquidity, named audits — each described a control that did not cover the one path that mattered.

If you are shipping a protocol whose safety story depends on how supply is created, [talk to our team](/contact/) or check our [audit pricing](/pricing/) to have every mint, burn and upgrade authority enumerated and tested against your core collateral invariant — before the first test of that invariant is a 62-second drain.
