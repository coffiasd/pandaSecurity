---
draft: false
title: "The Vault Signed Nothing: An Arbitrary Call Turned NFTStrategy Into Its Own Seller"
snippet: "On 5 December 2026, an attacker used the buyTargetNFT() function in TokenWorks' NFTStrategy contracts to point a strategy vault at Seaport, list the vault's entire NFT inventory as its own seller at 1 wei each — skipping the marketplace signature check because the offerer was the caller — and drain ~418 NFTs across Chimpers, Quirkies and Sweeps in a single block; 343 Chimpers were recovered to the treasury within four hours via an ERC721C blacklist."
image: {
    src: "https://fastly.picsum.photos/id/48/1200/630.jpg?hmac=MiCGEe6QLBLdYF1df2B6Wh9YOL_8cWwxPfuoPjbwEaM",
    alt: "Diagram of the NFTStrategy incident: a strategy vault is pointed at Seaport through an arbitrary-call function, lists its own Chimpers, Quirkies and Sweeps inventory at 1 wei as its own seller, and the inventory is bought for dust in one block"
}
publishDate: "2026-12-05 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "NFT",
    "Arbitrary Call",
    "Smart Contract Audit",
    "Marketplace"
]
---

At **around 06:27 UTC on 5 December 2026**, an attacker pointed the `buyTargetNFT()` function of an **NFTStrategy** vault — TokenWorks' automated NFT buying pool for the **Chimpers** collection — at **Seaport**, OpenSea's marketplace protocol. In the constructed order, the strategy contract itself was the **offerer**, listing its entire NFT inventory at **1 wei** per token. Because the offerer was the caller, Seaport **skipped its normal signature check**, the vault's OpenSea conduit approvals did the rest, and the attacker filled the self-offered order, buying the inventory for dust in a **single block**. Roughly **418 NFTs** left three strategy vaults — about **366 Chimpers, 37 Quirkies and 15 Sweeps** (net tallies ~362 / 35 / 13 after transaction shuffling). Within four hours, the community had frozen the attacker's wallet via an **ERC721C blacklist** and recovered **343 Chimpers** to the Chimpers treasury; the realized loss was limited to the roughly 19–22 Chimpers and all 37 Quirkies sold before the freeze.

This is a defensive account of a public incident, not a reconstruction of how to repeat it. The mechanism narrative comes from 0xQuit's (Yuga Labs VP of blockchain) technical analysis, ChimpersHQ's official update, and Rektradar's on-chain reconstruction; we did not independently re-execute the Seaport flow, and no USD-denominated loss figure has been established, since the majority of inventory was recovered in kind.

## TL;DR

- **Target:** **NFTStrategy** contracts by TokenWorks on Ethereum (CHMPSTR and related STREETSTR / SWEEPSTR / FWOGSTR deployments) — automated pools that collect swap fees, buy the cheapest listed NFTs in a collection, relist higher, and burn strategy tokens with proceeds.
- **Vector:** `buyTargetNFT()` allowed **anyone to make the strategy contract call an arbitrary external contract**. The attacker aimed that call at Seaport, with an order whose offerer was the strategy contract itself.
- **Why the marketplace's own defenses did not fire:** Seaport verifies that an order's offerer authorized the sale — by checking a **signature**. Here the strategy contract placed the order through its own call, so the offerer matched the caller and **no signature check applied**. The vault had previously granted **OpenSea conduit approvals** over its holdings, so the sale could settle without any further permission.
- **Loss:** ~**418 NFTs** drained for dust in one block. Sold before mitigation: ~**19–22 Chimpers** and all **37 Quirkies**. **343–344 Chimpers** frozen and recovered. **340 FWOGS** in FWOGSTR were protected in time; strategies without OpenSea authorization were untouched.
- **Containment:** attacker wallet `0xe969ef90ed7b81382a7126abed9367d38c60b0b0` and the affected strategy contract `0x3ca20831ebea5c99aa6e574d83f0a7c733f7e4d0` added to the **ERC721C List 13** blacklist within ~30 minutes; **343 Chimpers recovered to the treasury at 10:13 UTC**; strategy automation paused pending assessment.
- **What did not happen:** this was **not** a wallet-approval drain of individual collectors. NFTs in users' personal wallets were untouched; the exposure was the strategy vaults' own inventory.

## The Four-Minute Forensics Window That Mattered Less Than It Should Have

| Time (UTC, 5 Dec) | Event |
| --- | --- |
| ~06:27 | Attacker exploits `buyTargetNFT()` arbitrary call; strategy contract lists its own inventory on Seaport at 1 wei as offerer; attacker fills the order in the same block — ~418 NFTs (≈366 Chimpers, 37 Quirkies, 15 Sweeps) acquired for dust |
| 06:41–06:52 | Attacker sells ~19–22 Chimpers on OpenSea |
| ~06:58 | Team identifies the exploit and blocks further transfers — attacker wallet and affected contract added to ERC721C List 13 |
| 06:58–10:13 | 340 FWOGS in FWOGSTR shielded via emergency blocks; strategies without OpenSea authorization confirmed unaffected |
| 10:13 | **343 remaining Chimpers recovered** and transferred to the Chimpers treasury (recovery tx `0xeedb1f0b…de1c8`) |

The response was fast by any standard — identification within minutes, blacklist within half an hour, majority recovery inside four hours. It still could not claw back what had been sold in the first twenty-five minutes. That asymmetry is the core operational fact of NFT incidents: unlike fungible tokens, the getaway car is a marketplace listing, and the first sales window is always faster than any response.

## Root Cause: An Arbitrary Call Meeting a Marketplace That Trusted It

### 1. `buyTargetNFT()` was a call primitive wearing a product feature

The function's job is legitimate: the strategy is *supposed* to buy NFTs from arbitrary marketplaces and sellers — that is the product. But "call whatever target the caller names" is one of the oldest and deadliest primitives in smart contract security. Any parameter that lets an external caller direct a contract's outbound call — target address, selector, calldata — converts the contract's **entire permission set** into the attacker's toolset. The vault's permissions included Seaport conduit approvals over its inventory, so the arbitrary call did not need to bypass anything; it just needed to point the vault at the one marketplace that was already authorized to move its assets. This is the same failure family as the [POTS Money governance mint drain](/blog/pots-money-governance-mint-drain/), where a privileged function's legitimate job (managing supply) made it the perfect drain path, and the [Atoshi bridge router key drain](/blog/atoshi-bridge-router-key-drain/), where upgrade authority was pointed at extraction logic. The tool that does the protocol's daily work is usually the tool that drains it.

### 2. The signature check was skipped, not broken

Seaport was not compromised, and the vault's signature verification was not defeated — it was **structurally irrelevant**. In Seaport, an order's offerer authorizes the sale by signature; when the offerer is a contract acting through its own call, the marketplace's check reduces to authenticating the caller. The strategy contract called Seaport directly, so from Seaport's perspective the legitimate owner was listing its own goods at a price it chose. A marketplace can only verify intent that is expressed to it; when a vault delegates its intent to a caller-controllable function, the marketplace cannot know the caller is not the vault's will. The defense existed at the right place and covered the wrong assumption.

### 3. Inventory at rest, priced by nobody

The vault's holdings — hundreds of NFTs — sat in a contract whose automated logic priced nothing and guarded nothing. There was no sanity bound on outbound actions (a strategy "buying" should never *sell* its whole inventory in one block), no exposure cap on marketplace approvals, no pause with latency short enough to matter. The 1-wei self-listing is the extreme case of a general gap: **contracts that hold inventory need the same outbound-authorization review as contracts that hold TVL.** The community containment that followed worked precisely because the NFTs were modern standard tokens — see below — but a protocol should not need post-hoc token-level policing as its only guardrail.

## The Response: ERC721C Enforcement as a New Containment Tool

The most interesting operational novelty is what actually stopped the bleeding. 0xQuit and Chimpers developer Catist added the attacker's wallet and the affected contract to **ERC721C List 13** — a shared transfer-rule list under the ERC-721C standard that compliant marketplaces honor. The frozen 344 Chimpers became unsellable on compliant venues and unpledgeable on NFT lending platforms such as Gondi; Catist warned users that ghost listings from the attacker wallet might still render on OpenSea but purchases would fail. This is a fundamentally different containment model from fungible-token incidents: instead of freezing USDT at the issuer or lobbying exchanges, the project's **token-level transfer policy** did the enforcement. It worked — 343 Chimpers were recovered to the treasury the same morning — but its limits are the flip side of its power: only ERC721C tokens with that policy, only on compliant venues. The 37 Quirkies (a collection without equivalent enforcement) sold out completely before the block applied, which is the cleanest possible demonstration of what the standard adds.

The pattern — 0xQuit appearing again days after the [ApeChain native yield incident](/blog/apechain-native-yield-state-bug-bridge-drain/) — also shows how small the effective Web3 incident-response community remains, and why shared infrastructure like a common blacklist pays off across unrelated projects.

## Lessons for Builders and Auditors

**Treat every caller-controllable outbound call as a full-permission handover.** Functions that take a target address, selector, or raw calldata — buy functions, swap helpers, "execute" wrappers — must be scoped: whitelist the target contracts, fix the selectors, bound the value, or route through an adapter that only performs the intended action. If `buyTargetNFT()` could only call a vetted NFT-listing adapter, the Seaport self-listing would have been impossible.

**Review a vault's outbound approvals as aggressively as its inbound funds.** A contract that holds inventory and has approved a marketplace conduit to move "its" assets has pre-authorized the worst case. Approval scope, per-collection caps, and time-bounded approvals belong in the audit checklist next to mint and upgrade authority. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) treats approval surfaces as first-class items; this incident is the NFT-native version of why.

**Sanity-bound automated behavior, not just balances.** A strategy whose documented job is "buy low" should have a hard invariant against "sell everything in one block." Behavioral bounds — max inventory outflow per block, no outbound sales without a governance trigger, price floors — convert a single compromised call into a bounded loss.

**Adopt transfer-control standards before you need them.** ERC721C blacklisting recovered 90%+ of the stolen Chimpers within hours; the unenforced collection next door sold out entirely. Issuers choosing token standards should weigh this incident as evidence: the ability to enforce transfer policy on-chain after an incident is worth more than marketplace liquidity considerations alone.

**For collectors: vaulted NFTs carry vault risk.** Depositing into an automated strategy moves your NFTs out of your wallet's signature protection and into whatever call primitives the vault exposes. Personal wallets were untouched here precisely because the vault, not the users, held the assets — which is also why only the vault's defenses mattered.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Chain / platform | Ethereum — TokenWorks NFTStrategy contracts (CHMPSTR and related strategy deployments) |
| Vulnerable function | `buyTargetNFT()` — allowed external callers to direct the strategy contract's outbound call to an arbitrary target |
| Vector | Seaport (OpenSea) order with the strategy contract as offerer, entire inventory listed at 1 wei; signature check skipped because offerer == caller; settled via existing conduit approvals |
| Exploit time | ~06:27 UTC, 5 December 2026; drain completed in a single block |
| Attacker address | `0xe969ef90ed7b81382a7126abed9367d38c60b0b0` |
| Affected strategy contract | `0x3ca20831ebea5c99aa6e574d83f0a7c733f7e4d0` |
| Assets drained | ~418 NFTs: ~366 Chimpers, 37 Quirkies, 15 Sweeps (net ~362 / 35 / 13 after shuffling) |
| Sold before freeze | ~19–22 Chimpers (06:41–06:52 UTC) and all 37 Quirkies |
| Containment | ERC721C List 13 blacklist on attacker wallet + affected contract by ~06:58 UTC; strategy automation paused |
| Recovery | 343 Chimpers recovered to Chimpers treasury at 10:13 UTC — tx `0xeedb1f0b419811eff02087635060994290aa3b956c3fb6c316ec6c3a681de1c8` |
| Protected in time | 340 FWOGS in FWOGSTR (emergency blocks); strategies without OpenSea authorization unaffected |
| Realized loss | Limited to the sold Chimpers/Quirkies; no material USD figure established (majority recovered in kind) |
| First responders | 0xQuit (Yuga Labs VP of blockchain), Catist (Chimpers developer), ChimpersHQ |

## Sources

- [Mempool Brief, "Attack on NFTStrategy contract stole 418 NFTs" (5 Dec, via TokenPost)](https://mempoolbrief.com/articles/attack-on-nftstrategy-contract-stole-418-nfts-yuga-labs-vp-says): 0xQuit's account — 418 NFTs (366 Chimpers / 37 Quirkies / 15 Sweeps); 1-wei Seaport listings in a single block; 344 Chimpers locked, 22 sold; all 37 Quirkies sold; ERC721C List 13 blacklist; 340 FWOGS unaffected; non-OpenSea-authorized strategies unaffected
- [Rektradar daily brief (5 Dec)](https://www.rektradar.xyz/web3-daily-exploits-05-dec-2026-peakdefi-34k-referral-flash): minute-level timeline (06:27 exploit; 06:41–06:52 sales; 06:58 transfer block; 10:13 recovery of 343 Chimpers); offerer == msg.sender signature-bypass mechanism; conduit approval path; attacker address `0xe969ef90ed7b81382a7126abed9367d38c60b0b0`; strategy contract `0x3ca20831ebea5c99aa6e574d83f0a7c733f7e4d0`; recovery tx `0xeedb1f0b…de1c8`; Catist/0xQuit attribution; ChimpersHQ confirmation
- [Bitcoins News (5 Dec)](https://bitcoinsnews.com/nftstrategy-vault-exploit-drains-418-nfts-leaving-344-chimpers-frozen-in-limbo-110991): NFTStrategy product mechanics (fee-funded automated buying pools); The Defiant / TokenPost mechanism breakdowns; net tallies after shuffling; market context (Chimpers floor 0.33–0.38 ETH on thin volume; Quirkies absorbing the dump); Catist's user-facing guidance (wallets untouched, ghost listings fail on purchase); Gondi lending-platform blocking via ERC721C
- [ChimpersHQ official update (5 Dec)](https://x.com/ChimpersHQ/status/2129169034016890990): recovery numbers and timeline confirmation; vulnerable route shut off
- [0xQuit technical analysis (5 Dec)](https://x.com/0xQuit/status/2129108260657762725): first-person account of the exploit mechanism and blacklist response

## Closing Thoughts

The vault was never hacked in the sense most people mean — nothing was decrypted, no key was stolen, and the marketplace's fraud defenses were never defeated. A function whose entire purpose was "buy NFTs from wherever the caller points" was pointed somewhere else, and every pre-authorization the vault had ever granted lit up at once. Four hundred NFTs changed hands for dust inside one block, and the only things that brought most of them back were a token standard with on-chain transfer policy and a response team that moved inside the hour.

If your contracts hold inventory or pre-approve marketplaces — or expose any function where callers can direct outbound calls — [talk to our team](/contact/) or review our [audit pricing](/pricing/) to have every call primitive, approval surface, and behavioral invariant enumerated and bounded before someone else points them for you.
