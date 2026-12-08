---
draft: false
title: "The Subscription That Emptied a Pool: Flash-Loan Reserve Reset Drains MST Finance for $2.6M"
snippet: "On 7 December 2026, an attacker used flash loans of ~43,900 WBNB and 1.48M USDT on BNB Chain to trigger MST Finance's subscribe flow, pulling ~686 million MST from the PancakeSwap MST/USDT pool and resetting its reserves before swapping against the distorted price — extracting ~$2.6M in a single transaction and leaving the pool with just 4,176 USDT."
image: {
    src: "https://fastly.picsum.photos/id/180/1200/630.jpg?hmac=0vBlnkjijc9-aEkXCIDYcrStjYXvEjs5q7nuLM-QuI4",
    alt: "Diagram of the MST Finance incident: a flash loan triggers a subscription contract that pulls 686 million MST from a PancakeSwap pool, resets its reserves, and swaps against the distorted price to extract 2.6 million dollars"
}
publishDate: "2026-12-08 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Flash Loan",
    "PancakeSwap",
    "BNB Chain",
    "Smart Contract Audit"
]
---

On **7 December 2026**, blockchain security firm **Blockaid** flagged an exploit of **MST Finance** on **BNB Chain** that drained approximately **$2.6 million** from its PancakeSwap **MST/USDT** liquidity pool in a single transaction. The attacker flash-borrowed roughly **43,900 WBNB and 1.48 million USDT**, used the capital to trigger the protocol's **subscribe** flow, and exploited a flaw in that flow that pulled nearly **686 million MST** out of the pool and **reset its reserves**. With the pool's price now distorted, the attacker swapped against it, extracted the USDT, and repaid the flash loans. By **14:22 UTC** the pool's USDT balance had fallen to **4,176 USDT** — and was still there at 15:00 UTC. Transaction records show a wallet that received about **1.19 million USDT** splitting it across three addresses in five transfers between **14:18 and 14:21 UTC**; those destinations remain unidentified. Blockaid published two attacker addresses (`0x4916…a26f`, `0x6F3e…fa16d`), an example exploit transaction, the affected contract, and the pool. MST Finance had issued **no public statement** at the time of writing.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. The mechanism narrative comes from Blockaid's alert, on-chain data via BscScan, and reporting by CoinPedia, CoinPost and The Crypto Times; we did not independently re-execute the transaction flow, and the exact code-level defect in the subscribe path has not been disclosed by the protocol.

## TL;DR

- **Target:** **MST Finance's subscription contract** (`0x46d4…62CFA`) and the **PancakeSwap MST/USDT pool** (`0xa6EF…BC7FA`) on BNB Chain — not the chain itself.
- **Loss:** ~**$2.6M** extracted in **one transaction**; the pool's USDT balance collapsed to **4,176 USDT** (14:22 UTC onward), leaving LPs and MST sellers exposed.
- **Vector:** flash loans of **~43,900 WBNB + ~1.48M USDT** → trigger `subscribe` → pull **~686M MST** from the pool and **reset reserves** → swap against the distorted pool → extract USDT → repay loans.
- **Fund movement:** a wallet receiving **~1.19M USDT** split it into three addresses via five transfers in three minutes (14:18–14:21 UTC); flagged account also showed net outflows of **~1.37M BSC-USD** and **~686M MST**, plus **~184K BSC-USD** in two further transactions, with **~1.2M MST** left in the pool.
- **Detection:** Blockaid flagged the exploit in real time and disclosed addresses at **~14:35 UTC**; **no official response** from MST Finance at cutoff.
- **Context:** the incident followed Mobius's **5 December** announcement upgrading its token from **MS to MST**; whether the new token/subscription design introduced the flaw has not been established.

## The Transaction, Reconstructed From Public Traces

| Step | Action |
| --- | --- |
| 1 | Flash-borrow **~43,900 WBNB** and **~1.48M USDT** on BNB Chain |
| 2 | Use the borrowed capital to trigger **MST Finance's subscribe flow** through the affected contract (`0x46d4…62CFA`) |
| 3 | A flaw in `subscribe` pulls **~686M MST** out of the PancakeSwap MST/USDT pool and **resets the pool's reserves** — the pool's pricing now reflects an attacker-chosen state |
| 4 | Swap against the distorted pool, extracting USDT before the AMM can reprice; **~$2.6M** net extracted in a single transaction |
| 5 | Repay the flash loans; remaining proceeds consolidated and split: **~1.19M USDT** → three addresses in five transfers, 14:18–14:21 UTC |
| 14:22 UTC | Pool USDT balance observed at **4,176 USDT**; unchanged at 15:00 UTC; ~1.2M MST left in the pool |

## Root Cause: A Protocol Function With Write Access to a Pool's Reality

### 1. The subscribe flow treated pool reserves as an implementation detail

The defining feature of an AMM pool is that its reserves are **the price**. Any protocol function that can move a large token balance out of a pool *and* cause the pool's reserves to be re-read or re-synced at that moment effectively gets to write the price before trading. Blockaid's description — `subscribe` pulled MST from the pool and **reset its reserves**, after which the attacker swapped against the distorted pool — points to exactly that: a protocol action with unfettered side effects on an external AMM's state. This is not a token bug or a bridge bug; it is the [SVT deflationary LP burn exploit](/blog/svt-deflationary-lp-burn-exploit/) pattern again, where a protocol-level action on pool reserves (there, burning into the LP and syncing) made the price a function of attacker-controlled state. A subscription product has no business holding that much write access to a marketplace's reality.

### 2. Flash loans made the distorted state free to occupy

The attacker needed **no capital** beyond gas: ~43,900 WBNB and 1.48M USDT were rented within the same transaction, the reserve reset was triggered with them, the profitable swap executed, and the loans were repaid before the transaction ended. Every invariant that can be satisfied with borrowed capital inside one transaction must be assumed to be violated at zero cost — a lesson repeated by [PeakDeFi](/blog/peakdefi-flash-loan-referral-commission-drain/) two days earlier against reward state and by [POTS Money](/blog/pots-money-governance-mint-drain/) against a mint path. Here the borrowed capital did not buy tokens to hold; it bought the ability to set the pool's state at a chosen instant.

### 3. A subscribe function should never be a reserve-manipulation primitive

The protocol's feature — users "subscribe," presumably by acquiring/holding MST — was implemented in a way that let caller-supplied capital drive a large pool transfer. The missing controls are structural, not cosmetic: the function should not be callable with arbitrary third-party capital routed through a flash-loan callback; it should not perform pool-level token movements that a caller can scale to 686M tokens; and its post-conditions should include an AMM invariant check (reserves and price within expected bounds) before returning. This is the same "call primitive wearing a product feature" failure as [NFTStrategy's `buyTargetNFT()`](/blog/nftstrategy-seaport-arbitrary-call-drain/): the legitimate job of the function became the drain path because nothing bounded what the caller could make it do.

### 4. Thin liquidity converted a code flaw into a near-total pool loss

The pool was left with **4,176 USDT** — essentially drained. Low-liquidity pools are not merely more profitable targets; they are structurally more fragile because the protocol's own flows can dominate reserves. An AMM pool that a single protocol function can move by hundreds of millions of tokens has no meaningful price discovery left. Secondary reporting noted the incident came two days after Mobius announced the **MS → MST** upgrade; without a post-mortem it would be speculative to blame the token migration, but new token plus new subscription flow plus thin pool is precisely the combination that deserves adversarial testing before launch.

## Lessons for Builders and Auditors

**Treat any function that touches an AMM pool as price-writing code.** If your contract can move tokens out of a pool and trigger a sync, reserve update, or rebalance, it can set the price others trade against. Audit these paths with the same rigor as oracles: what happens if a flash loan supplies the capital and the caller controls the timing? Our [smart contract security checklist](/blog/smart-contract-security-checklist/) treats protocol–AMM interactions as a dedicated review category for this reason.

**Bound the protocol's blast radius on external pools.** Cap the token amounts a subscription or reward function can move per call and per block; enforce post-condition invariant checks on the pool's reserves after the call; consider route contracts that never hold pool-level permissions at all. A max of a few thousand MST per call would have turned this $2.6M incident into a failed transaction.

**Simulate flash-loan adversaries against every profitable path.** For each function that exchanges value with the outside world, ask: "can the entire input be borrowed within this transaction?" If yes, the function's invariants must hold with zero net capital at risk — including reserve resets and price distortions.

**New token migrations are high-risk windows.** The MS → MST upgrade two days before the exploit is a reminder that migration contracts, new pool deployments, and legacy subscription flows deserve a fresh audit, not a reuse of old assumptions. Users and LPs should treat recently migrated pools with thin liquidity as elevated-risk until an audit of the new flow is published.

**For LPs: a protocol function can be the counterparty that breaks your pool.** Liquidity provision risk is not limited to impermanent loss and generic smart-contract bugs; a connected protocol's privileged function can rewrite your pool's state in one transaction. Check whether the protocols using your pool have pool-touching functions, and whether those functions are bounded.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain / protocol | BNB Chain — MSTFinance (subscription contract) and PancakeSwap MST/USDT pool |
| Incident date | 7 December 2026; Blockaid alert ~14:35 UTC |
| Example exploit transaction | `0x3ac3…2318ea` (as published by Blockaid) |
| Affected contract | `0x46d4…62CFA` (MSTFinance subscription contract) |
| Affected pool | `0xa6EF…BC7FA` (PancakeSwap MST/USDT) |
| Attacker addresses | `0x49161494f91837a5c5F90eCBFB7Cc2009900a26f`; `0x6F3eb9447E45C5Cd510C50bA22891E3A44fa16d2` |
| Flash loan | ~43,900 WBNB + ~1.48M USDT |
| Pool tokens pulled | ~686M MST via the subscribe flow; reserves reset before swaps |
| Extraction | ~$2.6M in one transaction (Blockaid); flagged account: ~1.37M BSC-USD + ~686M MST net outflow, then ~184K BSC-USD in two more txs |
| Pool after exploit | **4,176 USDT** at 14:22 UTC and 15:00 UTC; ~1.2M MST remaining |
| Fund splitting | ~1.19M USDT → three addresses in five transfers, 14:18–14:21 UTC; destinations unidentified |
| Official response | None from MSTFinance at cutoff; BNB Chain itself unaffected |
| Context | Mobius announced MS → MST token upgrade on 5 December; link to exploit unestablished |

## Sources

- [Blockaid alert and address disclosure (7 Dec)](https://x.com/blockaid_/status/2129947414970970210): detection of the ongoing exploit; flash loan → subscribe → MST pulled from PancakeSwap pool → reserve reset → swaps against distorted pool; ~$2.6M extracted in one transaction; two attacker addresses, example tx, victim contract, and pool
- [CoinPedia, "MST Finance Exploit Drains $2.6M From PancakeSwap Pool on BNB Chain" (7 Dec)](https://coinpedia.org/news/mst-finance-exploit-drains-2-6m-from-pancakeswap-pool-on-bnb-chain/): flash loan sizes (~43,900 WBNB, 1.48M USDT); ~686M MST pulled; pool USDT down to 4,176 by 14:22 UTC and 15:00 UTC; ~1.19M USDT split across three addresses in five transfers 14:18–14:21 UTC; LP and seller impact
- [CoinPost Terminal, "MSTFinance loses about $2.6M in exploit on BNB Chain" (7 Dec)](https://coinpost.ai/en/topics/338559): net outflows ~1.37M BSC-USD and ~686M MST in the flagged tx, ~184K BSC-USD in two additional txs, ~1.2M MST left in pool; MS → MST upgrade context on 5 December; no indication BNB Chain itself compromised
- [The Crypto Times, "MSTFinance Reportedly Loses $2.6M in Flash Loan Attack on BNB Chain" (7 Dec)](https://www.cryptotimes.io/2026/12/07/mstfinance-reportedly-loses-2-6m-in-flash-loan-attack-on-bnb-chain/): full attacker addresses `0x4916…a26f` / `0x6F3e…fa16d`; one-transaction extraction; alert timing; no official statement at reporting
- [EconoTimes (7 Dec)](https://econotimes.com/Blockaid-Lists-Addresses-Contract-and-Pool-Tied-to-About-2-6-Million-MSTFinance-Attack-1784201): disclosure timestamp ~9:35 a.m. ET (14:35 UTC) and the on-chain identifiers released by Blockaid
- [Odaily / QQ News (7 Dec)](https://news.qq.com/rain/a/20261207A0EI6300): Chinese-language confirmation of the same addresses, example tx, victim contract, and pool from Blockaid

## Closing Thoughts

MST Finance did not lose $2.6M to a stolen key or a broken chain. It lost it to a subscription function that could reach into a pool, move 686 million tokens, leave the reserves describing a different market, and let a flash-loan-funded caller trade against that story. The pool was left with 4,176 USDT — not a reserve, a receipt. Two days earlier we wrote about a reward contract that paid commissions on capital that existed for one block; this is the same lesson in a different register: in DeFi, a function's side effects on shared state are part of its security surface, whether the state is a commission weight or an AMM reserve.

If your protocol has functions that touch external pools — or you are shipping a token migration with new subscription flows — [talk to our team](/contact/) or review our [audit pricing](/pricing/) to have every pool-writing path bounded and flash-loan-tested before someone else sets the price for you.
