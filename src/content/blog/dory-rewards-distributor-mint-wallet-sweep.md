---
draft: false
title: "2,250 Wallets in One Sweep: Dory's Rewards Distributor Minted and the Sweepers Sold"
snippet: "On 6 December 2026, an attacker drained DORY tokens from roughly 2,250 user wallets on Arbitrum and minted 1 million unbacked DORY through the project's rewards distributor, then sold everything for USDC across ~140 transactions — about $2.31 million in total. The mint alone was 77% of the token's pre-exploit supply; DORY fell 99.9%. The DORY token is an ERC-1967 upgradeable proxy with no public audit, and neither Blockaid nor the team has disclosed the specific defect."
image: {
    src: "https://fastly.picsum.photos/id/1025/1200/630.jpg?hmac=PONQL5rbKQTBDycUnON1ZkC52grVs0-IuvyAevuSJfQ",
    alt: "Diagram of the Dory incident: an attacker sweeps DORY tokens from thousands of user wallets in batched transactions, mints 1 million unbacked DORY through a rewards distributor contract, and sells the supply on Uniswap within one minute"
}
publishDate: "2026-12-07 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Arbitrum",
    "Rewards Distributor",
    "Upgradeable Proxy",
    "Smart Contract Audit"
]
---

On **6 December 2026**, blockchain security firm **Blockaid** flagged an exploit of **Dory**, a token project on **Arbitrum**, that combined two extraction paths in one campaign: a sweep of **DORY tokens from roughly 2,250 user wallets**, and an **unauthorized mint of 1 million unbacked DORY** through the project's **rewards distributor**. The attacker moved the stolen and minted supply across roughly **140 transactions**, selling everything for **USDC**. Blockaid valued the total DORY involved at approximately **$2.31 million**; on-chain records show **~2,314,164 USDC** in proceeds from **14 Uniswap transactions** at an average of **~$2.24 per DORY**. The mint inflated total supply from roughly **298,555 to 1,298,621 DORY** — the new tokens representing about **77%** of all recorded supply — and DORY's price collapsed **99.9%**. The critical mint transaction was timestamped **6:36 a.m. ET**; roughly **one minute later** the attacker sold the 1 million freshly minted DORY on Uniswap for **~460,364 USDC**. The exploiter is an **EOA** (`0xDD4e…DaF39` per Arbiscan, holding ~$2.313M at last check, 145 transactions). Dory's team has since confirmed the breach and said it is tracing the assets, but as of writing **neither Blockaid nor the team has disclosed the specific defect** — how the attacker moved tokens out of thousands of wallets, or how the rewards distributor came to mint without authorization.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. The mechanism narrative comes from Blockaid's alerts, on-chain records via Arbiscan, and secondary reporting (Mempool Brief, CoinPost, The Crypto Times, KuCoin); we did not independently re-execute the attack flow, and key facts — the wallet-sweep mechanism and the mint authorization path — remain officially undisclosed, so the analysis below distinguishes confirmed facts from structural inference.

## TL;DR

- **Target:** **Dory (DORY)** token ecosystem on Arbitrum — an ERC-1967 **upgradeable proxy** token with a **rewards distributor** contract; **no security audit** submitted on Arbiscan.
- **Loss:** ~**$2.31M** total (swept user DORY + 1M unbacked minted DORY), realized as **~2.31M USDC**; supply inflated **+77%** in one attack; price **-99.9%**.
- **Vectors:** ① sweep of **~2,250 user wallets** in ~140 batched transactions; ② **1M unbacked DORY minted** via the rewards distributor at 6:36 a.m. ET, **sold on Uniswap ~1 minute later** for ~460,364 USDC.
- **Specific defect: undisclosed.** Blockaid has not named the vulnerability; the team has not published a root cause. Structural evidence points at **prior user approvals** for the sweep (2,250 wallets cannot plausibly mean 2,250 compromised keys) and a **compromised or mis-permissioned distributor** for the mint.
- **Aftermath:** attacker EOA holds ~$2.31M in USDC-related assets; team confirmed the breach and is tracing funds; DORY holders advised to revoke active token permissions via Arbiscan's approval checker.
- **The unresolved question is the more important one:** this is the second incident this month (after [PeakDeFi](/blog/peakdefi-flash-loan-referral-commission-drain/)) centered on a **reward distribution contract**, and the first this year whose headline number is mostly *users' own wallets*, not protocol TVL.

## The Attack in Two Tracks

| Track | Action | Detail |
| --- | --- | --- |
| 1 — Wallet sweep | DORY moved from ~**2,250 user wallets** to one attacker address | executed across ~**140 batched transactions**; on-chain explorers show the same single-destination batch pattern |
| 2 — Unbacked mint | **1,000,000 DORY minted** via Dory's **rewards distributor** | single transaction at **6:36 a.m. ET, 6 Dec**; minted supply = **77%** of all recorded DORY |
| Cash-out | Sold swept + minted DORY for **USDC** | ~**140 transactions** total; Uniswap sale of the 1M mint came **~1 minute** after the mint — **~460,364 USDC** in one step; on-chain total **~2,314,164 USDC** across 14 Uniswap txs at avg **$2.24/DORY** |
| Aftermath | DORY price **-99.9%**; supply **298,555 → 1,298,621** | attacker EOA `0xDD4e…DaF39` holds ~**$2.313M**; team confirms breach, tracing funds |

## Root Cause: What the Evidence Constrains, Before Any Disclosure

### 1. A 2,250-wallet sweep is an approval story, not a key-compromise story

The attacker emptied roughly **2,250 independent user wallets** using about **140 transactions** — batched, same-destination transfers visible in on-chain records. No plausible campaign compromises 2,250 private keys; a coordinated sweep at this scale requires the tokens to have been *pre-authorized for movement* — almost certainly **ERC-20 allowances or prior signature-based approvals** granted to a contract the attacker could activate (Dory's own reward-claim surface being the obvious candidate). If so, every user who ever approved the reward contract to pull DORY was exposed, and the exploit was simply the day that authorization was pointed at everyone at once. This is the user-side mirror of the [NFTStrategy vault drain](/blog/nftstrategy-seaport-arbitrary-call-drain/): there, a vault's pre-approved conduit did the moving; here, the suspected enabler is approvals granted by users themselves. The remedy Blockaid and press pointed users to — revoke active permissions via Arbiscan's token approval checker — is itself the tell that approvals are the suspected surface.

### 2. The rewards distributor minted 77% of the supply — with nobody stopping it

A rewards distributor's entire job is to pay out tokens over time, bounded by earned rewards. One transaction minting **1 million DORY — more than three times the entire pre-exploit circulating supply** — means the mint path had no cap tied to accrued rewards, or the authority to call it was not held securely. Combined with track 1, the distributor is the shared root: the same reward infrastructure that plausibly held user approvals also held a mint path. Whether that authority was taken (compromised key or upgrade) or was always callable (missing access control) is **not yet disclosed** — and honesty requires leaving that fork open. What can be said structurally: a mint capability uncoupled from reward accounting converts any single authorization failure into total supply failure, the same unbacked-mint family as [POTS Money](/blog/pots-money-governance-mint-drain/) and the [Fusionist Endurance bridge](/blog/fusionist-ace-bridge-minter-exploit/), just executed by an EOA against a reward contract instead of by a governance key.

### 3. ERC-1967 upgradeable proxy + no public audit: the surface was already flagged

Arbiscan lists the DORY token as an **ERC-1967 proxy** — logic replaceable behind a stable address — with **no security audit submitted**. Upgradeability is not a defect, but it widens the attack surface: every privileged path (proxy admin, distributor owner, minter role) is a live key that must be managed, and none of it was independently reviewed. The [Unlock DAO timelock takeover](/blog/unlock-dao-malicious-proposal-timelock-takeover/) showed what unmanaged upgrade authority costs a governance token; Dory shows the retail-token version. An unaudited upgradeable reward system holding both user approvals and mint authority concentrated every failure mode of the year into one small contract cluster.

### 4. One-minute mint-to-sell: speed was designed in, response was not

The 1M DORY was sold **~60 seconds** after minting, in a single Uniswap step. Nothing about that timing was luck — the attacker sold into the same pool that defined DORY's price, at the moment the pool's liquidity was most mispriced relative to the incoming supply. The pattern is the same response asymmetry documented in the NFTStrategy incident: the first sales window is always faster than any responder. For reward-token economies, the implication is that mint authorities must be constrained **structurally** (caps, vesting, rate limits), because operational response will always arrive after the Uniswap block.

## Lessons for Builders and Auditors

**Reward contracts are privileged infrastructure, not marketing plugins.** The Dory cluster held user approvals, a mint path, and upgradeable logic. Any contract that both *pulls from users* and *mints supply* deserves the same audit depth as a bridge: it can lose both custody and monetary integrity in one transaction. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) treats reward surfaces as first-class audit targets for exactly this reason.

**Bound every mint to accounting that cannot be bypassed.** A distributor should be able to mint at most the rewards actually accrued by the protocol's own accounting, enforced in the token or the distributor — never by off-chain discipline. Uncapped or owner-uncapped mint paths are the recurring killer of small-cap tokens in 2026.

**Treat user-facing approvals as protocol liability.** If your flow asks users to `approve` or `permit` the reward contract, your contract's compromise converts into a mass wallet drain — the exposure is collectively yours to defend. Minimize allowance scope, prefer per-claim signatures over standing allowances, and give users an in-product revocation path.

**Ship audited or don't ship upgradeable.** An ERC-1967 proxy with no submitted audit asks users to trust every future admin key. If upgradeability is required, publish the audit, time-lock upgrades, and enumerate the roles — or accept that marketplaces, screens, and security firms will (correctly) display your token as unreviewed.

**For users: approvals outlive the projects that asked for them.** A claim page from months ago leaves a standing allowance. Periodic approval revocation — Arbiscan's token approval checker on Arbitrum, Revoke.cash elsewhere — is the only defense that works when the project's own contract turns hostile.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain / protocol | Arbitrum — Dory (DORY) token ecosystem |
| Incident date | 6 December 2026 (Blockaid alert); mint tx timestamped 6:36 a.m. ET |
| Loss (Blockaid estimate) | ~$2.31M (swept user DORY + 1M minted DORY), realized in USDC |
| On-chain proceeds | ~2,314,164 USDC across 14 Uniswap txs, avg ~$2.24 per DORY |
| Unbacked mint | 1,000,000 DORY via the rewards distributor — 77% of all recorded supply |
| Supply before → after | ~298,555 → 1,298,621 DORY |
| Wallets affected | ~2,250 user wallets swept across ~140 batched transactions |
| Mint-to-sale latency | ~1 minute (1M DORY → ~460,364 USDC on Uniswap) |
| Attacker | EOA `0xDD4e…DaF39` (per Arbiscan via Blockaid), ~$2.313M held, 145 txs |
| Token design | ERC-1967 upgradeable proxy; no security audit submitted on Arbiscan |
| Price impact | DORY -99.9% |
| Root cause disclosure | Not disclosed by Blockaid or the team at cutoff; team confirms breach and is tracing funds |
| User guidance | Revoke active token permissions via Arbiscan approval checker |

## Sources

- [Blockaid alert and follow-up (6 Dec)](https://x.com/Blockaid_): ~2,250 wallets swept, 1M unbacked DORY minted via rewards distributor, ~$2.31M total, ~140 transactions, USDC cash-out; follow-up reply published exploiter EOA, sample exploit tx, DORY token contract, and targeted contract on Arbiscan; vulnerability itself not disclosed
- [Mempool Brief, "Dory Protocol Drained for $2.31 Million in Arbitrum Token Exploit" (6 Dec)](https://mempoolbrief.com/articles/dory-protocol-drained-for-2-31-million-in-arbitrum-token-exploit): mint tx timestamp 6:36 a.m. ET; 1-minute mint-to-Uniswap-sale latency (~460,364 USDC); batch-sweep pattern across ~2,250 wallets; recovery and Circle-freeze considerations
- [The Crypto Times, "Dory Exploit on Arbitrum" (6 Dec)](https://www.cryptotimes.io/2026/12/06/dory-exploit-on-arbitrum-attacker-sweeps-2250-wallets-mints-1m-dory-in-2-31m-attack): ERC-1967 proxy classification; no audit submitted on Arbiscan; supply figures (1,298,621 total, 30,146 holders, ~298,600 pre-exploit); exploiter EOA balance $2,313,311.68 and 145 txs; approval-revocation guidance; Arbitrum ecosystem context
- [CoinPost Terminal (6 Dec)](https://coinpost.ai/en/topics/336687): on-chain proceeds ~2,314,164 USDC from 14 Uniswap txs at avg $2.24; earlier $2.23M estimate; supply 298,555 → 1,298,621 (+77% minted); price -99.9%; vulnerability undisclosed
- [KuCoin News flash (6 Dec)](https://www.kucoin.com/news/flash/arbitrum-project-dory-suffers-security-attack-loses-2-31m): Dory team confirmed the breach and asset-tracing efforts
- [CoinByte (6 Dec)](https://coinbyte.com.au/en/news/29223): attacker address partial `0xDD4e…DaF39` with ~$2.313M held as of 19:53 Dec 6 Arbiscan snapshot
- [DefiLlama hacks dashboard](https://defillama.com/hacks): Dory entry dated 6 Dec 2026, $2.31M, classification "Protocol Logic," technique undisclosed

## Closing Thoughts

Dory lost $2.31M in two moves that took minutes: sweep the wallets that had ever trusted the reward contract, mint what the reward contract was allowed to mint, and sell into the pool before anyone could read the block. The precise defect is still undisclosed, but the structure was visible to anyone who looked — an unaudited upgradeable token whose reward system could pull from users and push new supply, with no bound between the two. Two thousand wallets did not lose their keys; they lost the assumption that the contract they approved would stay the contract they approved.

If your token has a rewards distributor — or any contract that holds user approvals and mint authority behind upgradeable logic — [talk to our team](/contact/) or review our [audit pricing](/pricing/) to have those privileges enumerated, bounded, and audited before one transaction spends them all at once.
