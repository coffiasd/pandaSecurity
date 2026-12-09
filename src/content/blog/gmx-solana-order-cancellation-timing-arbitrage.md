---
draft: false
title: "The Cancel That Came Too Late: How an Execution Timing Gap Cost GMX Solana LPs $420K"
snippet: "Between 5 and 6 December 2026, 105 attacker addresses exploited the time gap between order execution and cancellation on GMX's Solana deployment, costing liquidity pools $832,735.96 gross and $420,067.30 net after trading fees. GMX disclosed the incident on 9 December, disabled market-order cancellations on Solana, and reallocated 408,541.97 USDC to affected LPs."
image: {
    src: "https://fastly.picsum.photos/id/1067/1200/630.jpg?hmac=QpqJ4R82uniNaa0qh_ToTAF0sDvbSurUUTJ77g3GyA0",
    alt: "Diagram of the GMX Solana incident: 105 attacker addresses exploit the delay between order execution and cancellation to extract 420,000 dollars from BTC, ETH and SOL liquidity pools"
}
publishDate: "2026-12-09 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "GMX",
    "Solana",
    "Market Manipulation",
    "Smart Contract Audit"
]
---

On **9 December 2026**, **GMX** disclosed that between **5 and 6 December (UTC)** its **Solana** deployment suffered "abnormal arbitrage activity" in which attackers exploited the **time gap between order execution and cancellation** to extract value from liquidity pools. The affected markets were **BTC/USD, ETH/USD and SOL/USD**; **105 attacker addresses** were identified. Pools lost **$832,735.96** in gross terms, collected **$412,668.66** in trading fees over the same window, and ended at a **net loss of $420,067.30**. GMX stressed that **no private keys were compromised and no unauthorized asset transfers occurred** — this was a market-structure failure, not a custody breach. The protocol disabled market-order cancellation on Solana, added execution safeguards to limit orders across Solana and all EVM deployments, and reallocated **408,541.97 USDC** (99% of related treasury trading fees) to the affected pools.

This is a defensive account of a public, self-disclosed incident. The figures and remediation come from GMX's own disclosure and independent reporting; we did not independently re-execute the trades. GMX did not publish transaction hashes or on-chain identifiers for the 105 addresses at the time of writing, so the mechanism narrative below separates what the protocol confirmed (the timing gap, the markets, the amounts) from what is a structural inference based on GMX V2's publicly documented asynchronous order architecture.

## TL;DR

- **Target:** GMX's **Solana deployment** — the BTC/USD, ETH/USD and SOL/USD perpetual markets — not user wallets and not the chain itself.
- **Loss:** **$832,735.96 gross**, **$412,668.66** in fees, **$420,067.30 net** across 5–6 December (UTC).
- **Vector:** attackers exploited the **time gap between order execution and cancellation**, capturing value that should have accrued to liquidity providers; **105 addresses** implicated.
- **Not a hack in the usual sense:** **no key compromise, no unauthorized transfers** — every action was a permitted order operation, which is what makes the incident instructive.
- **Blast radius:** investigation found the **same latent risk in EVM deployments**; limit orders, not just market orders, carried similar arbitrage exposure.
- **Remediation:** market-order cancellation disabled on Solana; limit-order execution hardened on Solana and all EVM chains; **408,541.97 USDC** reallocated to LPs; frozen attacker GT to be airdropped as further compensation.

## The Incident, As GMX Disclosed It

| When / Step | Event |
| --- | --- |
| 5–6 Dec 2026 (UTC) | Anomalous arbitrage on GMX Solana across BTC/USD, ETH/USD and SOL/USD |
| During window | **105 attacker addresses** identified; pools lose **$832,735.96 gross**, earn **$412,668.66** in fees, net **$420,067.30** |
| Investigation | Same latent risk found in **EVM deployments**; **limit orders** also carried similar arbitrage exposure |
| Containment | Affected Solana markets suspended; **market-order cancellation disabled**, then markets reopened |
| Hardening | Execution safeguards added to limit orders on **Solana and all EVM deployments**; some new limit orders may not execute immediately |
| 9 Dec 2026 | GMX publishes disclosure; **408,541.97 USDC** reallocated to affected pools; attacker GT frozen for LP airdrop |

## Root Cause: An Order That Can Be Cancelled Is a Free Option

### 1. A cancellable order priced asynchronously is a one-way bet

GMX V2 does not execute trades synchronously. Users **create an order on-chain**; a centralized **keeper** monitors pending orders and executes them later when conditions are met, settling against a low-latency oracle price. That design means there is a window between order creation and execution in which the market — and the oracle price the order will settle against — can move. If a participant can **cancel an order after seeing how that window resolved** while keeping the wins and discarding the losses, the order book becomes a free option paid for by liquidity providers. GMX's own description — attackers exploited the **time gap between order execution and cancellation** — is consistent with exactly this: the right to walk away after the price outcome is known.

### 2. Keeper latency was the window, and GMX named it

The clearest evidence of the mechanism is the remediation. GMX said it will "**optimize the Keeper execution mechanism to reduce execution delays**." When the fix for an incident is to compress the delay between intent and execution, the delay *was* the vulnerability. Every additional block of latency is more time for an attacker to observe the price outcome and decide whether to keep or cancel an order. This is the same class of problem as [Hydration's forged oracle message](/blog/hydration-wormhole-oracle-forgery-drain/) and [Core Vault's spot-price oracle exploit](/blog/corevault-insurancepool-spot-price-oracle-exploit/) in that the attacker profits from a price the protocol trusts at the wrong moment — except here the stale signal is an order's pending state, not a forged message.

### 3. Market structure, not custody: everyone followed the rules

The detail that makes this incident worth studying is what did *not* happen. There was **no stolen key**, **no bridge exploit**, **no unauthorized transfer**. Each attacker action was an permitted order operation. The loss emerged from how a set of individually legitimate behaviors — place order, wait, cancel or execute — composed into a value-extraction strategy against LPs. This is structurally the same lesson as [PeakDeFi](/blog/peakdefi-flash-loan-referral-commission-drain/), where every step "followed the rules" and the flaw was in the incentive model itself: when a protocol hands participants a timing or pricing advantage, adversarial capital will treat it as a yield source. Calling it "arbitrage" rather than "theft" does not change who absorbed the loss.

### 4. A fresh deployment and 105 coordinated addresses

Solana is GMX's newer deployment, and the attackers concentrated on its three flagship markets with **105 addresses** — a pattern that suggests monitoring of fresh execution seams rather than an opportunistic one-off. Notably, GMX's **EVM deployments were immune to the market-order variant** because market orders there cannot be cancelled before expiry. That contrast is diagnostic: the presence or absence of a single feature — cancellability — determined which chain lost money. It is a reminder that [new deployments and migrations are high-risk windows](/blog/mstfinance-flash-loan-reserve-reset-drain/) where execution assumptions must be re-tested, not inherited from a battle-hardened deployment on another chain.

## Lessons for Builders and Auditors

**Treat the order lifecycle as a security surface, not just the trade.** Audits usually focus on whether a single transaction is correct. Here the exploit lived *between* transactions — in the state of a pending order and what a user could do to it before execution. Map every state an order can occupy (created, pending, executable, executed, cancelled) and ask what an adversary can learn or do at each transition.

**Cancellability plus asynchronous execution is a dangerous pair.** If orders settle against a price that moves between creation and execution, allowing cancellation after the price outcome is observable hands users a free option. Either settlement price must be locked at intent time, or cancellation must be constrained so it cannot be exercised selectively on unfavorable outcomes. GMX's blunt fix — disabling market-order cancellation — worked because it removed the pairing; the durable fix is a surgical one.

**Design for the cross-deployment case.** The same latent risk existed in EVM deployments and in limit orders. When a flaw is found in one deployment, audit the entire product surface for the same structural pattern — including order types and chains that were not the victim. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) treats asynchronous execution and keeper design as a dedicated review category for this reason.

**"No key compromise" is not a complete defense.** Custody being intact is necessary, not sufficient. Market-structure and mechanism-design failures can drain LPs just as effectively as a stolen key, and they are harder to detect because every individual action looks legitimate. Monitor for behavioral patterns — many addresses, repeated cancel/execute timing, concentrated PnL against pools — not just for unauthorized calls.

**For LPs: understand the execution model behind the pool.** Perpetual liquidity is exposed to more than impermanent loss and funding; the protocol's order-routing and keeper architecture determines whether informed flow can pick off your capital. Before providing liquidity to a new deployment, ask how orders are priced, how long they stay pending, and whether they can be cancelled after the price moves.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain / protocol | Solana — GMX perpetual deployment |
| Incident window | 5–6 December 2026 (UTC); disclosed 9 December 2026 |
| Affected markets | BTC/USD, ETH/USD, SOL/USD |
| Attacker addresses | **105** identified by GMX (individual addresses not published at cutoff) |
| Gross pool loss | **$832,735.96** |
| Trading fees collected | **$412,668.66** |
| Net loss | **$420,067.30** |
| Vector | Time gap between order execution and cancellation |
| Key compromise | None — no private key leak, no unauthorized asset transfers |
| Cross-chain finding | Same latent risk in EVM deployments; limit orders also exposed |
| Immediate fix | Market-order cancellation disabled on Solana; markets suspended then reopened |
| Ongoing fix | Keeper latency reduction; limit-order execution safeguards on Solana + all EVM chains; contract upgrade to restrict arbitrage |
| LP compensation | **408,541.97 USDC** (99% of related treasury trading fees) reallocated; frozen attacker GT to be airdropped; 5 Dec GT-sale proceeds withheld for later redistribution |

## Sources

- [Odaily, "Net loss of $420,100, GMX Discloses Abnormal Arbitrage Incident on Solana" (9 Dec)](https://www.odaily.com.cn/en/newsflash/544439): primary disclosure of the 5–6 Dec window, 105 addresses, $832,700 gross / $412,700 fees / $420,100 net, cancellation-timing vector, no key compromise, and full remediation list
- [KuCoin News, "GMX Reports $420,100 Net Loss from Solana Arbitrage Incident" (9 Dec)](https://www.kucoin.com/news/flash/gmx-reports-420-100-net-loss-from-solana-arbitrage-incident): confirmation of figures, affected markets, cross-chain finding, and the 408,500 USDC fee reallocation plus GT airdrop plan
- [Mempool Brief, "GMX Solana Hit by $420,000 Arbitrage Attack" (9 Dec)](https://mempoolbrief.com/articles/gmx-solana-hit-by-420-000-arbitrage-attack): analysis of the timing gap as a market-structure issue, keeper/cancellation fix, frozen GT rewards, and multichain context
- [Coincamps, "GMX: Solana deployment hit by arbitrage attack, net loss about $420,000" (9 Dec)](https://coincamps.ai/flash/n17526): precise figures ($832,735.96 / $412,668.66 / $420,067.30; 408,541.97 USDC), Beijing-time window, and mitigation details
- [QQ News / Odaily Chinese (9 Dec)](https://news.qq.com/rain/a/20261209A00B5R00): Chinese-language confirmation of the same figures, markets, and remediation measures
- [Foresight News, "Inside GMX V2: Trading and Contracts"](https://foresightnews.pro/article/detail/85820): background on GMX V2's two-step order model (on-chain order creation, centralized keeper execution) and the roles of router, vault, keeper and handler — used for the structural mechanism discussion, not as a claim about this specific exploit

## Closing Thoughts

GMX did not lose $420,000 to a broken chain or a stolen key. It lost it to an order that could be cancelled after the market had spoken — a timing window that turned a legitimate order operation into a one-way bet against liquidity providers. The most telling detail is the contrast: EVM market orders were immune because they cannot be cancelled before expiry. One feature, one chain, $420,000.

Whether you call it arbitrage or exploitation, the lesson is the same as the reward and reserve cases we covered earlier this week: in DeFi, the danger is rarely a single bad function. It is a set of individually reasonable rules — place, wait, cancel, execute — that compose into a way to extract value from everyone who did not have the same timing advantage.

If your protocol runs asynchronous orders, keepers, or cancellable intents — or you are about to ship a new deployment on a fresh chain — [talk to our team](/contact/) or review our [audit pricing](/pricing/) to have the full order lifecycle and execution timing modeled adversarially before the window is found for you.
