---
draft: false
title: "A Forged Wormhole Message Priced SPY at $2 Billion: The Hydration Oracle Drain"
snippet: "On 3 December 2026, an unauthorized Wormhole price message published from the attacker's own Base wallet set SPY's price to $2 billion on Hydration, turning a 0.01 SPY deposit into roughly $20 million of paper collateral and enabling 19 borrows across 17 assets in about 90 seconds; approximately 1,421 ETH (~$2.23M) left the protocol."
image: {
    src: "https://fastly.picsum.photos/id/119/1200/630.jpg?hmac=TwXB0BmcbFEsXjdU9mCboBWRqS5eCqg2Y58AlGhODGA",
    alt: "Diagram of the Hydration incident: a forged Wormhole price message from Base inflates SPY to $2 billion, a 0.01 SPY deposit backs 19 borrows across 17 assets, and 1,421 ETH exits via Snowbridge to Ethereum"
}
publishDate: "2026-12-04 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "Oracle Manipulation",
    "Cross-Chain",
    "Lending Protocol"
]
---

At **03:17:45 UTC on 3 December 2026**, a price message was recorded on **Base** — published from the attacker's own wallet, not from any authorized oracle emitter. Hours later, **Hydration**, the Polkadot DeFi appchain formerly known as HydraDX, confirmed an active exploit: its lending market had accepted the forged **Wormhole** price update, which set the price of a listed asset called **SPY** to **$2 billion**. A deposit of **0.01 SPY** — collateral worth cents — now backed roughly **$20 million** of paper borrowing power, and the attacker executed **19 borrows across 17 assets in about 90 seconds**. According to CertiK's on-chain account, **361 ETH and 1.35 million apyUSD** left via Snowbridge, the apyUSD was swapped for another **~1,085 ETH**, and **~1,421 ETH (~$2.23 million)** came to rest, unmoved, in a second wallet. Sixty similar extraction attempts failed.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. CertiK's thread is the only detailed public mechanism account so far; Hydration has confirmed the exploit, the pause, the freeze, and an on-chain bounty, but has not published its own post-mortem, and the exact code-level defect in the **Frontier** EVM compatibility layer named by a Hydration team member has not been publicly disclosed.

## TL;DR

- **Target:** **Hydration** (formerly HydraDX), a Polkadot appchain running the Omnipool trading venue and a lending market that prices assets via cross-chain oracle feeds.
- **Vector:** an **unauthorized Wormhole price message** — sent from the attacker's own Base address `0x0da7a527940cddfd8c4e6abfe671f07d41769f21` — was accepted by Hydration's oracle receiver even though it did not come from the usual price emitter.
- **Loss:** **~1,421 ETH (~$2.23M)** extracted and held in a second wallet; DefimonAlerts traced roughly **1,446.8 ETH** across attack-related Ethereum addresses.
- **Root cause (team attribution):** a bug in the **Substrate EVM compatibility layer (Frontier)**. A Hydration team member noted the oracle path followed best practice — ownership keys were **renounced to `0x0…000`**, controllable by no one — "but hacker found the way." Sender verification at the EVM layer failed in a way that let a forged message through anyway.
- **Not a Wormhole compromise:** CertiK did not report any compromise of Wormhole's network; the message was forged at the application/receiver boundary.
- **Response:** operations paused, extraction path shut, remaining affected funds frozen on-chain (reclaimable), a **160 ETH (~11%) bounty** offered on-chain with a deadline of **12:00 UTC on 5 December**, and Bifrost added precautionary transfer limits. By 4 December Hydration had deployed a Frontier fix, repaid the malicious loans from rate-limiter-protected funds, and begun staged resumption of EVM, deposits and withdrawals under lower limits.

## The Attack in Four Steps

| Step | Detail | Source |
| --- | --- | --- |
| 1. Forge | An unauthorized Wormhole price message is recorded on **Base at 03:17:45 UTC, 3 December**, setting **SPY to $2 billion** | CertiK (tx-level data) |
| 2. Accept | Hydration's oracle receiver accepts the message **although it did not come from the usual price emitter**; the on-chain oracle now quotes SPY at $2B | CertiK |
| 3. Borrow | Attacker deposits **0.01 SPY** (~$20M paper value) and executes **19 borrows across 17 assets in ~90 seconds** | CertiK |
| 4. Extract | **361 ETH + 1.35M apyUSD** out via **Snowbridge**; apyUSD swapped for **~1,085 ETH**; **~1,421 ETH** unmoved in a second wallet; **60** similar attempts failed | CertiK; DefimonAlerts traced ~1,446.8 ETH |

Hydration's oracle architecture, as described in the project's own relay code, reads **Kamino Scope** oracle prices on Solana and delivers them through Wormhole to a receiver on Hydration, which forwards updates to the on-chain oracle. Every link in that chain assumes the previous one authenticated its sender. The attack broke exactly one link — the receiver's sender check — and the whole pricing chain became an attacker-controlled input.

## Root Cause: Renounced Keys Were Not Enough

The detail that makes this incident instructive is the team member's note. By best practice, the oracle path's ownership keys had been **renounced — set to `0x0…000`**. There was no admin key to steal, no privileged signer to compromise, no upgrade authority to abuse. And the attacker did not need any of them: the defect was in **Frontier, the Substrate EVM compatibility layer** that Hydration uses to run EVM code on a Substrate-based chain, and it allowed the forged message to pass sender verification that the architecture assumed was enforced.

Three failures stacked:

### 1. A verification boundary that existed in design but not in code

The design intent — only the expected price emitter's messages are accepted — was correct. The enforcement did not survive translation into the compatibility layer. This is the sharpest form of a familiar gap: the property lives in the architecture diagram and the audit report, but the binding implementation sits in infrastructure code nobody's threat model covered.

### 2. An oracle receiver with no defense in depth

Even with sender verification broken, a sane receiver should have caught the forgery on plausibility alone. A price of **$2 billion for SPY** — a token whose real-world reference is an ETF trading around several hundred dollars — should trip any sanity bound, freshness check, or deviation limit. The receiver accepted it and passed it straight to the lending market, which then priced collateral off the forged value. One broken check with no second check behind it means the security of every dollar in the lending market hung on a single line of verification logic.

### 3. Renounce-and-forget as a completed security story

Renouncing ownership keys is real and worth doing — it removes an entire compromise category, and this incident is the proof that attackers route around what is closed. But renunciation addresses what authorized parties *can* do; it says nothing about whether the permissionless paths left open do what they claim. Here the permissionless path (accepting cross-chain price messages) was itself the vulnerability. The keys nobody held were never the ones that mattered.

This puts Hydration in the same family as the [ApeChain native yield state bug that unlocked its bridge](/blog/apechain-native-yield-state-bug-bridge-drain/) the day before: in both cases the flaw was below the application contracts, in chain or compatibility-layer infrastructure, and no contract-level audit would have surfaced it. It differs from the [POTS Money governance mint drain](/blog/pots-money-governance-mint-drain/) and the [Atoshi bridge router key drain](/blog/atoshi-bridge-router-key-drain/), where privileged keys did the damage — and from the [X100 Senate flash-loan governance attack](/blog/x100-senate-governance-flash-loan-exploit/), where voting power was rented for one transaction. The common denominator across all of them is that **the check that mattered was assumed, not tested**.

## The Response: Fast Containment, and a Fix Already Shipped

The operational response was quick and, unusually, the fix landed within roughly a day. Hydration triggered all security procedures on the morning of 3 December, paused the relevant operations, shut the extraction path, and froze remaining affected funds on-chain — reclaimable by the protocol. A Withdrawal Limiter mechanism, which had capped how much could leave once rate limits tripped (that is why 60 subsequent attempts failed), protected the funds used to repay the malicious loans; by 4 December lender liquidity was restored and borrow rates were back to normal. The team has begun staged resumption of EVM, deposits and withdrawals under lower limits, deployed the Frontier fix for the root cause, and offered the attacker a **160 ETH bounty (~11% of the haul)** with a deadline of **12:00 UTC on 5 December** — framing a timely return as a white-hat action. Bifrost, a neighboring Polkadot protocol, added precautionary transfer limits on its own initiative.

One honest caveat: as of the reporting reviewed, neither Hydration nor Wormhole has published its own confirmation of the root cause, and the precise Frontier defect has not been disclosed. The mechanism narrative here is CertiK's on-chain analysis plus the team member's public attribution, and we flag it as such rather than as established fact.

## Lessons for Builders and Auditors

**EVM compatibility layers are part of your attack surface.** If your protocol runs EVM code on a non-Ethereum chain — Frontier on Substrate, custom precompiles, modified opcodes — the compatibility layer's semantics (including address derivation and message-sender verification) are security-critical code. Ask who audits it, when, and against what test suite. ApeChain and Hydration were hit on consecutive days by bugs in exactly this layer.

**Assume the sender check can fail, and price accordingly.** Every oracle consumer should enforce its own independent bounds: absolute price sanity against a reference, max deviation per update, freshness windows, and per-asset caps on borrowable value per collateral unit. The forged $2 billion SPY price should have been rejected by the second check that never existed.

**Cross-chain messages are untrusted input, even when the transport is reputable.** Wormhole delivered a validly-signed message; the forgery was at the application boundary. The November Ankr Bridge incident (forged receipts, up to $304,500) and Wormhole's own 2022 $320M breach are earlier entries in the same ledger: verify the emitter, not just the network.

**Renunciation is a beginning, not a conclusion.** Renounced keys eliminate insider and key-compromise risk on those paths — then the review moves to what the permissionless paths actually do. The question after renouncing is not "are we safe" but "which checks were we implicitly relying on authorized parties to perform?"

**Rate limiters earned their keep here.** Hydration's withdrawal limiter capped the damage mid-incident and preserved the funds used to make lenders whole. Unlike most post-incident recommendations, this one was exercised in production and visibly worked. Borrowing markets without per-block extraction caps should read this incident as the argument for them. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) treats oracle input validation and circuit breakers as first-class items.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain / protocol | Hydration (formerly HydraDX), Polkadot appchain — Omnipool + lending market |
| Vector | Unauthorized Wormhole price message accepted by the oracle receiver |
| Forged price | SPY set to $2,000,000,000 |
| Attacker address | `0x0da7a527940cddfd8c4e6abfe671f07d41769f21` (per CertiK, message origin on Base) |
| First message record | 03:17:45 UTC, 3 December 2026, on Base |
| Collateral / borrowing | 0.01 SPY deposited (~$20M paper value); 19 borrows across 17 assets in ~90 seconds |
| Extraction | 361 ETH + 1.35M apyUSD via Snowbridge; apyUSD swapped for ~1,085 ETH |
| Total loss | ~1,421 ETH (~$2.23M) unmoved in second wallet; DefimonAlerts traced ~1,446.8 ETH |
| Failed attempts | 60 similar extraction attempts blocked (rate limiters) |
| Bounty | 160 ETH (~11%), on-chain offer, deadline 12:00 UTC 5 December 2026 |
| Root cause (team attribution) | Bug in Frontier, the Substrate EVM compatibility layer; ownership keys had been renounced to `0x0…000` |
| Wormhole network | Not compromised (per CertiK; message forged at application boundary) |
| Recovery status (4 Dec) | Frontier fix deployed; malicious loans repaid from limiter-protected funds; lender liquidity restored; staged resumption of EVM/deposits/withdrawals under lower limits |

## Sources

- [The Crypto Times (3 Dec)](https://www.cryptotimes.io/2026/12/03/hydration-exploit-fake-wormhole-price-feed-lets-hacker-drain-2-23m-in-eth): CertiK mechanism account — forged message from attacker's own Base address, SPY at $2B, 0.01 SPY → ~$20M paper collateral, 19 borrows / 17 assets / ~90 seconds, 361 ETH + 1.35M apyUSD via Snowbridge, 1,421 ETH unmoved, 60 failed attempts, 160 ETH bounty; oracle relay architecture (Kamino Scope on Solana → Wormhole → Hydration receiver); Ankr Bridge November precedent
- [TSN Media (3 Dec)](https://tsnmedia.org/hydration-exploit): Hydration's 08:01 GMT confirmation (1,421 ETH left, funds frozen and reclaimable, path shut); CertiK thread at 10:08 GMT as the only detailed public mechanism account; what Hydration has and has not confirmed
- [EtherWorld (3 Dec)](https://mail.etherworld.co/hydration-defi-loses-2-23m-in-wormhole-exploit): Jakub Gregus (Hydration team) quote — Frontier bug, ownership keys renounced to 0x0…000, "hacker found the way", rate limiters stopped further withdrawals, white-hat framing; bounty deadline 5 December 12:00 UTC; Bifrost transfer limits
- [RektRadar daily brief (3 Dec)](https://www.rektradar.xyz/web3-daily-exploits-03-dec-2026-apechain-987m-hydration-223m): attacker address `0x0da7a527940cddfd8c4e6abfe671f07d41769f21`; proceeds-related address `0xde7DE3D4DF5537054a81A4933d7f6B4624A8Fb99`; DefimonAlerts traced ~1,446.8 ETH; attack type classified as oracle manipulation via unauthorized cross-chain message
- [Odaily via Tencent News (4 Dec, zh-CN)](https://news.qq.com/rain/a/20261204A05EN500): 4 December recovery update — root cause (Frontier) upgraded/fixed, malicious loans repaid with Withdrawal Limiter-protected funds, lender liquidity restored, borrow rates normalized, staged resumption of EVM, deposits and withdrawals with lower limits

## Closing Thoughts

Nothing here required a stolen key, a governance takeover, or a broken bridge network. The attacker wrote one message that Hydration's own code accepted, priced a token at two billion dollars, and borrowed real assets against it in ninety seconds. The protocol's security posture looked exemplary on paper — keys renounced to `0x0…000`, reputable cross-chain transport, best practices followed — and the money left anyway, because the sender check that everything depended on lived in a compatibility layer no one had tested, with no second line of defense behind it.

If your protocol prices assets through cross-chain messages or runs on an EVM compatibility layer, [talk to our team](/contact/) or review our [audit pricing](/pricing/) — the review that matters verifies sender authentication and sanity bounds at every hop, not just the contracts at the ends.
