---
draft: false
title: "Six Bits Was Enough: How a Nonce Bias Turned Public Signatures Into Ledger Private Keys"
snippet: "On 15 December 2026, SlowMist disclosed that older Ledger Bitcoin apps (<2.6.0) and the Ledger Secure SDK generated Schnorr nonces with a 6-bit deterministic bias. Combined with BIP-340's even-Y normalization, ~52-60 signatures from one address let an attacker recover the private key via a lattice attack — using only public on-chain data. Cobo/Unlost white-hats rescued ~$40M before scavengers could."
image: {
    src: "https://fastly.picsum.photos/id/1071/1200/630.jpg?hmac=rgrt2iWTwGOQkKlZZ-2cdniVPVQlPZWcr3rfnJgnENE",
    alt: "Abstract illustration of a lattice of points converging on a hidden secret, representing the lattice attack that recovered Ledger private keys from biased signature nonces"
}
publishDate: "2026-12-15 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Hardware Wallet",
    "Cryptography",
    "Bitcoin",
    "Lattice Attack"
]
---

On **15 December 2026**, SlowMist published a cryptographic analysis of a flaw that had been draining Ledger users' Bitcoin since early December: older versions of the **Ledger Bitcoin App (< 2.6.0)** and the underlying **Ledger Secure SDK** generated Schnorr signature nonces with a **6-bit deterministic bias**. Combined with BIP-340's mandatory **even-Y normalization** of the nonce point, an attacker who collects roughly **52 to 60 signatures from the same address** can recover the private key with a **lattice attack** — using **only public on-chain data**, with no physical access to the device and no seed phrase. The victims: users whose **Taproot (`bc1p...`)** addresses held BTC, Ordinals, and Runes, while Native SegWit (`bc1q...`), Legacy (`1...`) addresses and the 24-word mnemonic itself were untouched — because those use RFC 6979 deterministic ECDSA, not the affected Schnorr path. In a race against scavenger bots, Cobo/Unlost's automated white-hat rescue moved **over $37M in KAS plus 1+ BTC (nearly $40M total)** to cold storage.

This is the most technically consequential case in our series — a flaw not in a contract, bridge, or chain, but in the **randomness of a hardware wallet's signature**, the layer every user is told is the safest. It follows our [BN254 warning](/blog/bn254-curve-insecurity-zk-proof-trust-crisis/) into cryptographic territory, but unlike that unproven warning this one was **analysed, mathematically reduced, and reproduced in tests**. This is a defensive account based on SlowMist's published analysis, Ledger's advisory, and corroborating reports; we did not independently run the lattice reduction, and we mark confirmed mechanics versus claims.

## TL;DR

- **Flaw:** a **6-bit deterministic bias** in Schnorr signature nonces from Ledger Bitcoin App **< 2.6.0** and the **Ledger Secure SDK** (e.g. `cx_ecschnorr.c`); 5 low bits forced to zero + top bit forced to zero.
- **Amplifier:** BIP-340's **even-Y normalization** flips ~50% of nonces to `n − k_raw`, making the observed nonces symmetrically distributed — a detail attackers must model or the lattice attack fails.
- **Threshold:** ~**52–60 signatures** from one address (information-theoretic floor 43) suffice to recover the key via a **Hidden Number Problem → Kannan embedding → LLL/BKZ lattice attack**; seconds to tens of seconds on a consumer CPU.
- **Access:** **public on-chain data only**. No device access, no phishing, no mnemonic. Verification (`d·G == P`) is deterministic and zero-false-positive.
- **Scope:** Bitcoin **Taproot `bc1p...`** outputs only; also Kaspa, Qtum, Acre, Babylon Vault, Core, Hashi, Solar, Decred. Devices: Nano S, Nano X, Nano S Plus, Stax, Flex. ECDSA addresses and the seed phrase itself are **not** affected.
- **Aftermath:** Ledger shipped v2.6.0 with a BIP-340-compliant synthetic nonce; Cobo/Unlost white-hats rescued **~$40M**; **upgrading is not enough** — historical signatures remain exposed, so funds must move to fresh addresses.

## How a Signature Leaks Its Key

Schnorr signatures have a clean linear structure. For a Taproot output, an attacker can reconstruct from public chain data the x-only public key `Px`, the signature `(Rx_i, s_i)`, and — per BIP-340/341 — the message digest `m_i` and challenge `e_i = SHA256(tag || tag || Rx_i || Px || m_i) mod n`. Each signature is then one public linear equation in two unknowns: the private key `d` and the per-signature nonce `k_i`:

`s_i ≡ k_i + e_i · d (mod n)`

If every `k_i` were close to a uniform, independent 256-bit random value, even thousands of signatures would not reveal `d` — that would be equivalent to breaking the discrete log problem. But Ledger's affected path produced nonces with a fixed structure.

| Root cause | What the code did | Consequence |
|-----------|-------------------|-------------|
| 5-bit low bias | bits 1–5 of `k_raw` always 0 → `k_raw mod 64 ∈ {0,1}` | `k_raw = 64q + b0`, `b0 ∈ {0,1}`, `q < 2^249` |
| 1-bit high bias | bit 255 always 0 → `k_raw < 2^255` | bounds `q`, shrinking the search space |
| BIP-340 even-Y fold | if `R = k_raw·G` has odd y, SDK sets `k = n − k_raw` (~50% of signatures) | observed `k_i` sits symmetrically near 0 and near n — must be modelled or the attack misses |
| HNP reduction | multiply each equation by `2^(−6) mod n` (`n ≡ 1 mod 64`) | all four fold/b0 cases land in a small interval `|k'_i| ≤ 2^250` |
| Lattice solve | Kannan embedding → SVP → LLL/BKZ-20 | recovers `d` from ~52–60 signatures in seconds |

The information-theoretic floor is `ceil(256/6) = 43` signatures. SlowMist's fpylll/BKZ-20 calibration put the practical threshold at **~52–60**, with **≥64** giving stable second-level recovery.

## Root Cause

### 1. Non-random randomness in the signing path

The flaw was not a physical break of Ledger's Secure Element, nor a problem with the 24-word mnemonic. It was in the **software randomness handling** of the Secure SDK's Schnorr path (`cx_ecschnorr.c` and related TRNG conversion interfaces): instead of BIP-340's recommended **synthetic deterministic nonce** (auxiliary entropy mixed in), the affected apps used a nonce with a fixed bit pattern — 5 low bits and the top bit forced to zero. In signature schemes, **a biased nonce is a key leak by definition**: each signature quietly publishes a few bits about the secret. We made the same point structurally in [BN254](/blog/bn254-curve-insecurity-zk-proof-trust-crisis/) — when a cryptographic primitive's assumption weakens, everything built on it inherit the risk — but here the weakened assumption was concrete and exploitable.

### 2. A protocol detail that breaks naive attacks

BIP-340 requires the nonce point `R = k·G` to have an even y-coordinate; the SDK obeys by negating the nonce (`k = n − k_raw`) whenever y is odd — roughly half the time. This **folding** means an attacker who applies a standard one-sided MSB-bias centering (as in textbook ECDSA attacks) will get wrong answers. SlowMist's key insight was to use a **folding-safe symmetric lattice model** that absorbs all four (folded/unfolded × b0∈{0,1}) cases into the same small interval. This is why the attack is more subtle than "6 bits is 6 bits": correctly modelling the protocol is as important as the bias itself.

### 3. Address reuse turned a subtle bias into a harvestable key

The bias per signature is small, but it **accumulates with signatures from the same public key**. That is precisely why **Ordinals and Runes users were the first victims**: mainstream Bitcoin wallets derive a fresh address per transaction, naturally preventing signature accumulation, whereas NFT/rune ecosystems commonly reuse one `bc1p...` address for minting, listing, and transfers — quietly crossing the 52–60 signature threshold. The same dynamic we saw in the [Atoshi router key drain](/blog/atoshi-bridge-router-key-drain/) and [Chainflip aggregate-key compromise](/blog/chainflip-vault-aggregate-key-compromise/) applies: **key exposure is a function of how often you reuse the signing identity**, and high-frequency reuse converts a statistical weakness into a deterministic loss.

### 4. Shared SDK blast radius and irreversible historical exposure

Because the defect lives in a **shared SDK**, it propagated well beyond Bitcoin: Kaspa, Qtum, Acre, Babylon Vault, Core, Hashi, Solar and Decred all use the same randomness path, and account-model/staking chains with inherently high per-address signing volume are especially exposed. Crucially, **patching does not undo the leak**: the blockchain is permanent, so any address that signed enough transactions with the old app has already published the information needed to reconstruct its key. An attacker can download historical blocks offline and solve at leisure. This "historical debt" is the defining property of a cryptographic key leak and is why SlowMist insists on **migrating funds**, not just upgrading — a lesson with no analogue in the reversible world of [smart-contract logic bugs](/blog/smart-contract-security-checklist/).

## Lessons for Builders and Auditors

- **Never truncate, mask, or transform hardware TRNG output without statistical validation.** Per-bit frequency, chi-square, run tests, and specifically lattice-resistance checks belong in the sign-off for any randomness path. Prefer **BIP-340 synthetic nonces** or **RFC 6979** — standards that were designed to make nonce bias structurally impossible.
- **Treat a shared SDK primitive as a single point of failure across every consumer.** When a core crypto library is fixed, enumerate all dependent apps and chains, disclose the full blast radius, and commission cryptographic red-team testing before deployment — not after funds are gone.
- **Avoid address reuse as a default security control.** In ecosystems that support derivation, rotate signing addresses; in those that don't, recognise that every additional signature from one key is additional information. This is defence in depth against exactly this class of side-channel.
- **Design for the "historical exposure" scenario.** Because past signatures cannot be recalled, incident response must include a fund-migration plan. The [Cobo/Unlost rescue](/blog/primal-web-dom-xss-nostr-wallet-drain/) — AI-agent-driven, "on-chain notice + off-chain claim", no mnemonic required — is a preview of how the industry may recover assets when a cryptographic perimeter fails, a rehearsal for larger key-failure events.

## Key Addresses and Figures

| Item | Value / Role |
|------|--------------|
| Disclosure | SlowMist cryptographic analysis, 15 Dec 2026 (original WeChat post 14 Dec 2026) |
| Attack type | Biased-nonce / Hidden Number Problem **lattice attack** (Kannan embedding, LLL/BKZ-20) |
| Root cause | 6-bit deterministic nonce bias (5 low bits + top bit zero) in Ledger Secure SDK Schnorr path (`cx_ecschnorr.c`) |
| Affected app | Ledger Bitcoin App **< 2.6.0** (fixed in v2.6.0 with BIP-340 synthetic nonce) |
| Amplifier | BIP-340 even-Y normalization → `k = n − k_raw` on ~50% of signatures |
| Signature threshold | Information-theoretic floor 43; practical **~52–60**; ≥64 for stable seconds-level recovery |
| Data required | Public on-chain data only — no device access, no mnemonic, no phishing |
| Affected chains | Bitcoin (Taproot `bc1p...` spends), Kaspa, Qtum, Acre, Babylon Vault, Core, Hashi, Solar, Decred |
| Affected devices | Ledger Nano S, Nano X, Nano S Plus, Stax, Flex |
| Unaffected | ECDSA addresses (Legacy `1...`, SegWit `bc1q...`), receive-only addresses, 24-word seed phrase |
| White-hat rescue | Cobo / Unlost (unlost.money), AI-agent driven: **> $37M KAS + 1+ BTC (~$40M)** moved to cold storage |
| Fix status | v2.6.0 + app/OS patches released; historical signatures still exposed → funds must migrate |

## Sources

- [SlowMist — "Ledger hardware wallet sudden private key crack vulnerability; white-hat rescue stages a 'post-quantum drill'" (original WeChat analysis, 14 Dec 2026)](http://mp.weixin.qq.com/s/6DIiY0Blfz7hKaAjyQqbqw) — primary cryptographic analysis: nonce bias structure, BIP-340 folding, HNP lattice reduction, signature thresholds, and mitigations.
- [CN-SEC — full reproduction of SlowMist's analysis](https://cn-sec.com/archives/5667888.html) — detailed mechanics: equations, Kannan embedding matrix, calibration table, affected chains/devices, and the Cobo/Unlost rescue.
- [Odaily — "SlowMist: Legacy Ledger Bitcoin app has a 6-bit deterministic nonce bias"](https://www.odaily.com.cn/en/newsflash/547033) — confirmation of the 52–60 signature threshold and public-data-only attack; mitigation guidance.
- [BlockBeats — "SlowMist: Ledger's old Bitcoin app has a 6-bit deterministic nonce bias"](https://en.theblockbeats.news/flash/382942) — confirmation of affected versions, the Ledger Security SDK, and the full list of impacted apps.
- [Ledger — advisory on X](https://x.com/Ledger/status/2131323321278943706) — vendor acknowledgement of the flaw and the v2.6.0 fix.
- [Cobo / Unlost — white-hat rescue announcement](https://x.com/bitfish/status/2131722551672062046) — the ~$40M automated rescue and claim process.

## Closing Thoughts

This incident lands where abstract cryptography meets real losses: a **six-bit** statistical quirk in a signature nonce, amplified by a protocol normalization rule and a lattice solver, became a master key for tens of millions of dollars — with no phishing, no malware, no device theft. It is a direct rebuttal to the idea that hardware-wallet isolation makes key compromise impossible: the Secure Element did its job; the software that prepared its randomness did not. The fixes are known — standards-compliant synthetic nonces, statistically validated RNG paths, full SDK blast-radius disclosure, and address hygiene — but the hard truth is that **the signatures already on-chain cannot be recalled**. If you used a pre-2.6.0 Ledger app to sign from a Taproot or other affected address, treat that key as exposed and move the funds. Need a cryptographic review of a signing implementation or help mapping SDK blast radius? [Talk to our team](/contact/) or see [our pricing](/pricing/).
