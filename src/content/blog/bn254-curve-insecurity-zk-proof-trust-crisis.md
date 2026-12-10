---
draft: false
title: "No Coins Were Stolen — And That's the Problem: The BN254 Warning and the Crisis of Cryptographic Trust"
snippet: "On 6 December 2026, Ethereum Foundation researchers Justin Drake and Antonio Sanso warned that the BN254 curve — the foundation of Tornado Cash, RAILGUN, Privacy Pools and ZKsync's final verification — should now be treated as insecure even against classical, non-quantum attackers. No proof has been forged and no funds have been stolen, but the assumed math under billions of dollars of zero-knowledge proofs can no longer be taken for granted."
image: {
    src: "https://fastly.picsum.photos/id/1060/1200/630.jpg?hmac=35UE3VSsclN_LXzPcoy21ZlwI7xnnzhUU2yv2zj42P4",
    alt: "Abstract illustration of a crack in a mathematical curve representing the BN254 elliptic curve security warning and its effect on zero-knowledge privacy protocols"
}
publishDate: "2026-12-10 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Cryptography",
    "Zero-Knowledge",
    "Ethereum",
    "BN254"
]
---

On **6 December 2026**, Ethereum Foundation researchers **Justin Drake and Antonio Sanso** published a [security warning](https://blog.ethereum.org/en/2026/12/06/bn254-security-warning) stating that the **BN254 elliptic curve** "should now be treated as insecure, including against classical, non-quantum attackers." BN254 is the pairing-friendly curve underpinning the zero-knowledge proofs of **Tornado Cash, RAILGUN, Privacy Pools**, and the final on-chain verification of **ZKsync**. The warning triggered a week of upheaval: a U.S. government advisory on **2 December**, separate disclosures on **5 December** that Anthropic and OpenAI had each found weaknesses in widely used cryptography, a wave of withdrawals from privacy protocols, and on **8 December** a proposal from **Vitalik Buterin** to deploy **EIP-8288** and **leanPCS** by June 2027.

Here is the part that makes this different from every exploit we have covered before: **no proof was forged, no keys were stolen, and no funds were taken.** The Ethereum Foundation explicitly stated that **Ethereum L1 is not at risk** and ordinary wallets need no action. This is not a post-mortem of a theft — it is a defensive account of a **loss of cryptographic confidence**, where the danger is that the mathematics securing hundreds of millions of dollars may be weaker than assumed. We did not independently reproduce any cryptanalytic result; the technical discussion below draws on the Foundation's advisory, Vitalik Buterin's public analysis, and independent reporting, and we flag clearly what was confirmed versus what remains unproven.

## TL;DR

- **Event:** Not a hack — a **cryptographic trust warning**. On 6 Dec 2026 the Ethereum Foundation said **BN254 should be treated as insecure even against classical, non-quantum attackers**.
- **Why it matters:** BN254 backs the withdrawal proofs of **Tornado Cash** (> $400M in pools), **RAILGUN**, **Privacy Pools**, and **ZKsync's final verification**. If broken, an attacker could **forge a proof and withdraw deposits that were never theirs**.
- **Security margin:** designed for 128 bits; 2016 work reduced estimates to ~100 bits; Buterin puts the effective strength near **78 bits**, possibly ~60 bits if an unconfirmed further breakthrough holds — potentially within reach of a well-resourced attacker.
- **What did NOT happen:** no forged proof, no verified theft, no compromise of Ethereum L1 or ordinary wallets. Withdrawals (~$48M from Tornado Cash in ~1,270 txs in the first ~36 hours) are **user flight, not losses**.
- **Aftermath:** Tornado Cash users told to withdraw calmly over weeks; RAILGUN/Privacy Pools told to follow project guidance; rollups and bridges told to re-examine defence in depth; Buterin proposed EIP-8288 + leanPCS targeting June 2027.
- **Unresolved:** the Foundation did not disclose what specifically changed, who found it, or whether anyone can exploit it — and no source ties this directly to the Anthropic/OpenAI disclosures.

## What Actually Happened: A Timeline

| Date (2026) | Event |
| --- | --- |
| 2 Dec | U.S. government guidance warns that AI companies found weaknesses in cryptography in current use; bitcoin slides |
| 5 Dec | Anthropic and OpenAI separately say they found weaknesses in "some of the cryptography that protects the internet," without naming it or linking it to NIST post-quantum standards |
| **6 Dec** | **Ethereum Foundation (Drake & Sanso): BN254 "should now be treated as insecure, including against classical, non-quantum attackers"**; Tornado Cash users advised to withdraw calmly; L1 and ordinary wallets declared unaffected |
| 6–7 Dec | ~$48M withdrawn from Tornado Cash in ~1,270 transactions; >$400M (~90%) still in pools; RAILGUN sees ~$12.6M out / ~$9.3M in |
| 8 Dec | Buterin: BLS12-381 moved from "comfortably safe" to "maybe within nation-state reach"; proposes EIP-8288 + leanPCS by June 2027 |
| 9–10 Dec | Reporting clarifies: no attack, no theft; Privacy Pools and RAILGUN report no unauthorized movement; ZKsync details dual-proof plan |

## Why BN254 Matters: The Proof Behind the Privacy

A Tornado Cash deposit is a secret note. To withdraw, you submit a **zero-knowledge proof** that you own one of the pool's deposits — without revealing which one. That proof is a SNARK, and BN254 is the curve on which its cryptography runs. The same pattern extends across the ecosystem: RAILGUN and Privacy Pools use BN254-based proofs, and ZKsync uses BN254 in the **final verification step** where its proofs are checked on Ethereum.

The security of all of these rests on an assumption: solving the underlying discrete-logarithm problem on BN254 is computationally infeasible. The Foundation's warning says, in effect, that this assumption can no longer be treated as safe. The consequence is subtle but severe. If BN254 can be broken, an attacker could **fabricate a validity proof** — convincing the contract that a withdrawal is authorized when it is not — and drain deposits belonging to other users. This is the same category of failure as [ZKLink Nova's forged-root exploit](/blog/zklink-nova-arbitrator-forged-root-exploit/) and [Sui Bridge's stale-withdrawal incident](/blog/sui-bridge-stale-withdrawals-cetus-attacker/): a system whose security reduces to "a proof/authorization is trustworthy" is only as strong as the thing that guarantees that proof. Here the guarantee is not a buggy contract or a stolen key — it is the math itself.

## Root Cause: An Eroding Security Margin, Not a Broken Implementation

### 1. A 128-bit design that kept shrinking

BN254 (also known as alt_bn128) was designed for roughly **128 bits** of security. But it is a **pairing-friendly curve**, a special class chosen because it supports the bilinear pairings SNARKs need — and that special structure comes with a cost. In 2016, improved algorithms (the Kim–Barbulescu line of work on the number field sieve over extension fields) reduced practical estimates to around **100 bits**. Buterin's public assessment puts the effective strength closer to **78 bits**, and notes that if a further, unconfirmed breakthrough holds, it could fall to around **60 bits** — a level at which a well-resourced, potentially state-level attacker becomes plausible. The Foundation's warning did not publish the specific new result, so the honest reading is: **the margin has been eroding for a decade, and recent AI-linked cryptanalytic progress has made the lower end of that range impossible to ignore.**

### 2. "Classical, non-quantum" is the alarming part

Most public discussion of cryptographic risk defaults to quantum computers — a future threat. The Foundation's phrase "including against classical, non-quantum attackers" inverts that: it says the curve may be breakable with ordinary computing, just a lot of it. That is why the response was immediate rather than theoretical. If the concern were purely post-quantum, users could wait for the transition; if a classical attack is feasible, the timeline compresses to "when," not "if." Reporting noted that a 21-cryptographer review group estimated even the smallest standard parameters require vastly more than 2^1000 quantum operations — reinforcing that **this is not a demonstrated break**, but the uncertainty about the classical margin is what forced action.

### 3. Immutability turns a warning into a countdown

The reason Tornado Cash users were told to withdraw — while RAILGUN and Privacy Pools users were told to follow their projects — is **upgradeability**. Some Tornado Cash pools cannot have their verification rules changed or be paused in place. When you cannot patch the trust assumption, the only mitigation is to exit. RAILGUN said it had no verified attack and a governance upgrade path; Privacy Pools said it saw no unauthorized movement but v1 could not swap its verification mechanism in place, with an upgradeable v2 in preparation. ZKsync's plan is a **dual-proof design**: keep the existing proofs but add "Airbender Prime," whose final verification is hash-based, so both proofs must pass — BN254 alone failing would no longer let an invalid batch through. The common thread: [crypto-agility](/blog/smart-contract-security-checklist/) — the ability to swap a primitive — is now a first-class security requirement, not a nice-to-have.

### 4. Confidence is itself a systemic risk

Perhaps the most important lesson is that **no theft was required to move tens of millions of dollars**. The ~$48M that left Tornado Cash in roughly a day was not stolen; it was withdrawn by users who no longer trusted the math. This is a different failure mode from the operational exploits we usually cover. A protocol can be perfectly implemented, audited, and unbreached — and still suffer a run if the foundational assumption loses credibility. Buterin's push for leanPCS and a faster transition to quantum-resistant consensus reflects a recognition that **trust in the primitive is part of the attack surface**, and that waiting for a proven exploit is too late.

## Lessons for Builders and Auditors

**Inventory every cryptographic assumption in your system.** Our [smart contract security checklist](/blog/smart-contract-security-checklist/) focuses on code, but this incident shows the review must extend one layer down: which curves, hash functions, and proof systems does your protocol trust, and what is their current security estimate? "Audited" is not the same as "the underlying math is sound."

**Design for crypto-agility from day one.** If your verification logic is hardcoded to one curve and your contracts are immutable, a primitive warning becomes an unpatchable emergency. Build upgrade paths, modular verifiers, and dual-proof fallbacks *before* you need them — the projects with governance upgrade paths had options; those without could only tell users to leave.

**Distinguish losses from outflows, and fear from facts.** The headlines said tens of millions "left" privacy protocols. That was user withdrawal, not theft. When assessing an incident, separate confirmed exploitation from defensive flight, and do not treat either as proof of the other. Conversely, do not dismiss a warning just because no theft has occurred yet — that is precisely the window in which action is cheapest.

**Pairing-friendly curves carry a structural tax.** BN254 was chosen because it enables efficient SNARK verification, and that efficiency is real. But pairing-friendly constructions have repeatedly required security downward revisions as cryptanalysis improves. When selecting a curve, weigh not just current performance but the trajectory of attacks against its special structure, and keep a migration plan.

**For users: act calmly and verify the source.** The Foundation's advice was explicit — withdraw to a wallet you control, use a fresh address each time, never share your note, and beware fake recovery services. In a trust crisis, attackers pile in with phishing and fake "recovery" sites. No one needs to hand over a withdrawal note to a third party.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Warning date | 6 December 2026 — Ethereum Foundation (Justin Drake, Antonio Sanso) |
| Source advisory | `blog.ethereum.org/en/2026/12/06/bn254-security-warning` |
| Affected primitive | BN254 (alt_bn128) pairing-friendly elliptic curve |
| Core claim | Treat BN254 as insecure "including against classical, non-quantum attackers" |
| Security estimate | Designed 128 bits; ~100 bits after 2016 work; ~78 bits (Buterin), possibly ~60 if unconfirmed breakthrough holds |
| Affected systems | Tornado Cash, RAILGUN, Privacy Pools, ZKsync final verification |
| Tornado Cash | > $400M (~90%) still in pools; ~$48M withdrawn in ~1,270 txs in first ~36 hours |
| RAILGUN | ~$12.6M out / ~$9.3M in in same window; ~$84M remaining; no verified attack |
| Not affected | Ethereum L1; ETH/tokens in ordinary wallets |
| Confirmed theft | **None** — no forged proof, no unauthorized movement reported |
| Proposed fixes | EIP-8288 + leanPCS (target June 2027); ZKsync dual-proof with hash-based Airbender Prime |
| Background | U.S. guidance 2 Dec; Anthropic/OpenAI disclosures 5 Dec (not linked to BN254 by any source) |

## Sources

- [Ethereum Foundation, "BN254 Security Warning" (6 Dec)](https://blog.ethereum.org/en/2026/12/06/bn254-security-warning): the primary advisory — BN254 should be treated as insecure including against classical attackers; L1 and ordinary wallets unaffected; withdrawal guidance for Tornado Cash, RAILGUN, Privacy Pools; rollups/bridges to re-examine defence in depth
- [PlayCISO, "Ethereum Says BN254 Curve Is Insecure: What to Do" (6 Dec)](https://playciso.com/blog/ethereum-bn254-curve-insecure-tornado-cash): precise quoted language from the advisory; explicit "confirmed vs not yet known" framing; note that no source links the Anthropic/OpenAI statement to BN254
- [Token Times, "Ethereum Foundation tells Tornado Cash users to withdraw as $400m stays in the pool"](https://www.tokenstimes.com/en/article/ethereum-foundation-tells-tornado-cash-users-to-withdraw-as-400m-stays-in-the): >$400M still in protocol; ~$48M out in ~1,270 transactions; RAILGUN and Privacy Pools details; BLS12-381 and leanPCS context
- [CryptoNews, "Ethereum Foundation warns Tornado Cash users to withdraw funds, but $400 million remains"](https://cryptonews.net/news/security/33865672): explanation of how withdrawal proofs work; ~90% of funds remaining; U.S. government guidance on 2 Dec and market reaction
- [Resonance / crypto.news, "Buterin proposes Ethereum privacy upgrade by June 2027"](https://resonance.vision/blog/news/ethereum-privacy-upgrade-proposal): EIP-8288 and leanPCS proposal; 20,000–40,000 gas STARK verification estimate; 6 Dec advisory date
- [QQ News / Odaily (9 Dec)](https://news.qq.com/rain/a/20261209A082YN00): Chinese-language reporting of Buterin's 78-bit / 60-bit security estimates, the 2016 reduction to ~100 bits, and the BLS12-381 "nation-state reach" downgrade

## Closing Thoughts

No one drained a pool. No proof was forged. No key was stolen. And yet a single advisory from the Ethereum Foundation did what many exploits could not: it made users of the most privacy-focused protocols on Ethereum line up to leave. That is the defining feature of this incident. The vulnerability is not in a line of Solidity — it is in a belief, held for years, that a certain curve was harder to break than it turns out to be.

It is tempting to file this under "no exploit, no incident." That would be a mistake. The window between "the math may be weaker than we thought" and "someone proves it" is exactly when defensive work is cheapest and most valuable. The projects with upgrade paths, dual-proof designs, and modular verifiers will navigate this transition; the ones whose trust assumptions are frozen in immutable contracts can only ask users to leave.

If your protocol depends on zero-knowledge proofs, or on any cryptographic primitive whose security margin is a moving target, now is the time to inventory those assumptions and design an exit ramp. [Talk to our team](/contact/) or review our [audit pricing](/pricing/) — because in cryptography, the most expensive moment to discover your foundation is cracked is after someone else already has.
