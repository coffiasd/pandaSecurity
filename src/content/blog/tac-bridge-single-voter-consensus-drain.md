---
draft: false
title: "TAC Bridge Exploit: One Voter Consensus Drains $4.97M"
snippet: "TAC's cross-chain layer released about $4.97M after a single voter approved the message roots behind bridge withdrawals that paid one wallet."
image: {
    src: "https://picsum.photos/id/1048/1200/630.jpg",
    alt: "Illustration of a cross-chain bridge whose message approvals depend on a single voter key"
}
publishDate: "2026-12-21 22:17"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Bridge Security",
    "Consensus",
    "DeFi Exploit",
    "Smart Contract Audit"
]
---

On **20 and 21 December 2026**, the cross-chain layer of **TAC** (TON Application Chain), the EVM network that connects The Open Network (TON) to Ethereum-style applications, released a series of large transfers to a single address. SlowMist, PeckShield and CertiK estimated the loss at about **$4.97 million** (CertiK said about $4.9 million). TAC confirmed a "critical security incident affecting the TON<>TAC bridge" at 05:17 UTC on 21 December and paused the bridge and all cross-chain routes.

The transfers were not the result of a broken Merkle proof check. Each message carried a proof that verified against a root the bridge's consensus contract had approved. The problem was who could approve those roots. SlowMist and CertiK reported that the consensus ran as a **1-of-1 voter** setup, and the on-chain record shows one address approving each root used in the withdrawals, seconds before the matching message was delivered.

## TL;DR

- **Date:** 20 December 2026, 22:46:31 UTC, to 21 December 2026, 00:31:09 UTC, on TAC mainnet.
- **Victim:** the TAC `CrossChainLayer` proxy `0x9fee01e948353E0897968A3ea955815aaA49f58d`.
- **Loss:** about $4.97M estimated by SlowMist and PeckShield, citing on-chain investigator Specter. On-chain, the receiving address collected about 4.27 billion TAC, 439,047.68 USDT, 5.55 cbBTC, 107.21 WETH, 156,246.11 MRE7YIELD and 130,129.43 Re7USDTv2.
- **Mechanism:** `receiveMessage` releases the tokens named in an incoming message once its Merkle proof matches a root approved by the `Consensus` contract. Roots were approved by a single voter, `0x8f1B53B1Bf9b24BAa2054Bd2d8C0b7923ABff9df`.
- **Unknown:** whether the voter's private key leaked or its signing service was breached. SlowMist said the exact cause remains under investigation, and TAC had not published a postmortem at the time of writing.

## Background: How TAC Accepts a Message From TON

When assets move from TON to TAC, the message is recorded on the TON side and later delivered on TAC by calling `receiveMessage` on the `CrossChainLayer`. The verified source shows the signature:

~~~solidity
function receiveMessage(
    uint256 messageVersion,
    bytes calldata encodedMessage,
    bytes32[] calldata merkleProof,
    address feeReceiver,
    bytes calldata extraData
) external
~~~

Anyone can submit a delivery; trust comes from the proof. The messages collected for an epoch are placed in a Merkle tree, and voters approve the root of that tree. A delivered message is accepted if its proof leads to a root the consensus contract still considers valid.

The simplified flow below is illustrative, not the verbatim source:

~~~solidity
// Simplified illustration of the verification path
messageHash = keccak256(bytes.concat(keccak256(encodedMessage)));
root = MerkleProof.processProof(merkleProof, messageHash);
require(consensus.checkMerkleRoot(root), "InvalidMerkleProof");
// then unlock or mint the tokens listed in the message for message.target
~~~

In this incident, the consensus contract sat behind the proxy `0xAe635dE674cFE4aFD179CDE441aBBE6504A20A98`, whose implementation is the verified `Consensus` contract `0xA216fB1456901d04F2D51fE04bCBb8878f5B41D9`. Its `vote` function is restricted to registered voters, and a root becomes current once enough votes are counted against the configured thresholds.

## What Happened, Step by Step

All times below are UTC. The withdrawals were delivered by the address `0x455d18882b5227F153D2802fE401D6C00Aa5a5B8`, which SlowMist lists as the attacker. That address had also delivered many ordinary-looking `receiveMessage` calls in the days before, receiving small TON fee payments each time, which is the pattern of a message relayer. We therefore call it the delivering address and do not infer from it who controlled the voter key.

Every withdrawal named the same target, `0x549B26D06079Db077a47a17f32Fb58E85b584A8C`.

### 1. A small WETH withdrawal came first

At **22:46:26** on 20 December, `0x8f1B53B1...` called `vote` and the consensus contract recorded the root `0x53aac59c...4fe4`. Five seconds later, at **22:46:31**, transaction [`0xd9bf778de71194312f725cecd627d1ba1849a6b4abf7df0a4b28cae8ba12847c`](https://explorer.tac.build/tx/0xd9bf778de71194312f725cecd627d1ba1849a6b4abf7df0a4b28cae8ba12847c) delivered a message that sent **0.01 WETH** to the target address. We recomputed the Merkle root from that message and its proof, and it matches the root approved five seconds earlier. It may have been a test, but that is not confirmed.

### 2. WETH, cbBTC and USDT followed within minutes

At **22:51:30**, the same voter approved root `0xaffd810e...dcdc`. At **22:51:33**, two deliveries paid **107.1985 WETH** ([`0x8aad4b03...`](https://explorer.tac.build/tx/0x8aad4b03db4a1b7c3dd5beea31ffb24f0fee786bb8f7f0d3d31e50fa2f7a3a00)) and **5.5543 cbBTC** ([`0x8c5f9f56...`](https://explorer.tac.build/tx/0x8c5f9f562371788794114de69e28742a0b81c648d8c4d9f96cd1a617292bb316)) to the same target. Both proofs resolve to that root.

At **22:56:43**, the voter approved root `0x273ceeb2...735c`, and at **22:56:46** a message minted **439,047.68 USDT** to the target ([`0xbf083a8a...`](https://explorer.tac.build/tx/0xbf083a8a83c8da26c4a76c9a79e480efe30014a1073be5404eec472912674b1f)).

### 3. Vault tokens were withdrawn about an hour later

At **23:54:15**, the voter approved root `0x78304fba...7b0d`. At **23:54:20**, two messages released **156,246.11 MRE7YIELD** ([`0x369ac667...`](https://explorer.tac.build/tx/0x369ac667ecefba199a24536246f10448cf4a9471f16bd4fa08304202be7ee307)) and **130,129.43 Re7USDTv2** ([`0xe9546988...`](https://explorer.tac.build/tx/0xe9546988b05761e482c7e592accdce9d5bab842b874d593ed918816bd4b7f34b)).

### 4. The largest transfer was native TAC

At **00:31:04** on 21 December, the voter approved root `0x4c986d3b444e3b56953aae14ed5ccd5c6a6d63a31504646af96c8ee16103bbf4`, the root SlowMist named in its alert. Five seconds later, at **00:31:09**, transaction [`0x6dda86b2e91295b697ac7beac4dc2e3f00e789c20cbb4bdcdaf7407cb7e3e7c2`](https://explorer.tac.build/tx/0x6dda86b2e91295b697ac7beac4dc2e3f00e789c20cbb4bdcdaf7407cb7e3e7c2) delivered a message that sent **4,265,519,077.40 TAC** from the `CrossChainLayer` to the target. PeckShield's figure of 4.3 billion TAC matches this transfer rounded up.

For each of these seven deliveries, the root was approved by the same voter address, and the delivery landed three to five seconds after the approval.

## Why a Single Voter Was Enough

SlowMist reported that the message root was approved by a "1-of-1 voter consensus (totalVoters=1; sole voter 0x8f1b53b1bf9b24baa2054bd2d8c0b7923abff9df)". CertiK independently described the cause as a single-voter consensus approving messages and crediting the attacker.

The verified `Consensus` source explains why the number of voters matters. A group reaches consensus when its votes meet a threshold proportional to the number of voters in that group, and overall consensus depends on how many groups agree. With one voter in total, a single `vote` call is enough to make a root valid. Once a root is valid, any message included in that tree passes the Merkle proof check, and `receiveMessage` releases whatever tokens the message describes.

So the proof check did its job. It confirmed that a message belonged to an approved root. It could not tell whether the approval itself was legitimate. If the only key that can approve roots is controlled by an attacker, every message that key approves looks valid on-chain.

What we cannot say is how that key came to approve these roots. SlowMist said it is suspected that the voter's private key was compromised or that the signing service was breached, and that the exact cause remains under investigation. We keep that distinction: the single-voter design is confirmed by two security firms and matches the on-chain votes, while the way the approvals were produced is not yet established.

## Where the Funds Went

The target address moved assets soon afterwards:

- At 22:58:02 on 20 December, it sent 439,047.68 USDT back to the `CrossChainLayer`.
- At 23:21:08, it sent 5.5543 cbBTC to the cbBTC token contract, and at 23:35:17 it sent 107.2085 WETH to a proxy contract, consistent with unwrapping or bridging.
- Around 00:12 on 21 December, it redeemed the Re7USDTv2 for about 131,935 USDT and sent that USDT to the `CrossChainLayer`.
- At 02:20:52 on 21 December, it supplied 156,246.11 MRE7YIELD as collateral on Morpho and borrowed 167.94 USDT.

PeckShield reported that the attacker swapped and bridged 698.2 ETH to Ethereum. CertiK tracked about 698 ETH consolidated at `0x1c1c883c4B8db5C9a7DAf6EDfbbf2444351e2989`. When we checked on 21 December, that address held about 698.21 ETH and had sent no outgoing transactions.

## Impact and Response

- **Loss estimate:** about $4.97M across chains, according to SlowMist and PeckShield. TAC has not confirmed an official figure.
- **Bridge status:** TAC paused the TON-TAC bridge and cross-chain routes and told users not to bridge to or from TAC until further notice. It warned that it will never send direct messages and that no refund or claim links exist.
- **Bounty offer:** TAC offered the attacker a white-hat bounty of about 69.8 ETH, 10% of the ETH held in the consolidation wallet, in exchange for returning at least 628.3 ETH and the remaining TAC tokens by 23 December 2026, 12:00 UTC.
- **History:** this is TAC's third reported security incident of 2026, after a bridge exploit in May and a staking-related breach in August.

## Lessons for Bridge Teams and Auditors

### For bridge operators

- **Count independent approvals, not just valid proofs.** A Merkle proof only shows membership in an approved root. The security of withdrawals depends on how many independent parties must approve that root.
- **Avoid one-of-one consensus in production.** A single voter key, or a single signing service, is a single point of failure for every asset the bridge holds.
- **Monitor root approvals.** Treat every newly approved root as a privileged action and compare its messages with activity on the source chain.
- **Add limits and delays.** Per-epoch or per-asset withdrawal caps, and a delay before large releases, give operators time to pause before a drain completes.

### For auditors

- **Review configuration, not only code.** The verification logic can be correct while the deployed voter set and thresholds make it trivial to satisfy. Check `totalVoters`, group membership and threshold settings on-chain.
- **Trace the full trust path.** For each message type, document who can create, approve and deliver it, and what happens if each of those parties is compromised.
- **Alert on large releases.** In this incident, approvals and deliveries were seconds apart, so alerts on unusual roots or large releases can shorten response time.

Our [Ankr bridge forged receipts analysis](/blog/ankr-bridge-forged-receipts-signer-exploit/) and [zkLink Nova forged root analysis](/blog/zklink-nova-arbitrator-forged-root-exploit/) cover other bridges where message verification trusted too few parties. The [smart contract security checklist](/blog/smart-contract-security-checklist/) lists access-control and configuration checks worth including in a bridge review.

## Key Addresses and Transactions

- **TAC CrossChainLayer proxy:** [`0x9fee01e948353E0897968A3ea955815aaA49f58d`](https://explorer.tac.build/address/0x9fee01e948353E0897968A3ea955815aaA49f58d)
- **Consensus proxy:** [`0xAe635dE674cFE4aFD179CDE441aBBE6504A20A98`](https://explorer.tac.build/address/0xAe635dE674cFE4aFD179CDE441aBBE6504A20A98)
- **Sole voter reported by SlowMist:** [`0x8f1B53B1Bf9b24BAa2054Bd2d8C0b7923ABff9df`](https://explorer.tac.build/address/0x8f1B53B1Bf9b24BAa2054Bd2d8C0b7923ABff9df)
- **Delivering address listed by SlowMist as attacker:** [`0x455d18882b5227F153D2802fE401D6C00Aa5a5B8`](https://explorer.tac.build/address/0x455d18882b5227F153D2802fE401D6C00Aa5a5B8)
- **Receiving address named in the messages:** [`0x549B26D06079Db077a47a17f32Fb58E85b584A8C`](https://explorer.tac.build/address/0x549B26D06079Db077a47a17f32Fb58E85b584A8C)
- **Ethereum consolidation address:** [`0x1c1c883c4B8db5C9a7DAf6EDfbbf2444351e2989`](https://etherscan.io/address/0x1c1c883c4B8db5C9a7DAf6EDfbbf2444351e2989)
- **First withdrawal, 0.01 WETH (20 Dec, 22:46:31):** `0xd9bf778de71194312f725cecd627d1ba1849a6b4abf7df0a4b28cae8ba12847c`
- **Native TAC withdrawal (21 Dec, 00:31:09):** `0x6dda86b2e91295b697ac7beac4dc2e3f00e789c20cbb4bdcdaf7407cb7e3e7c2`
- **Vote approving the root for the TAC withdrawal (21 Dec, 00:31:04):** `0xeb56cd5ad635db59c8814dc8f20d2e3166bb87bc9e5fbed394db176aa8d1a71d`

## Sources

- [SlowMist alert, republished by AiCoin](https://www.aicoin.com/en/news-flash/3254615) (21 Dec 2026, 14:47 UTC+8): root cause, 1-of-1 voter consensus, attacker, victim contract and transaction
- [Odaily: SlowMist alert on the TAC bridge attack](http://www.odaily.news/zh-CN/newsflash/549333) (21 Dec 2026, 14:48 UTC+8): same SlowMist findings
- [PANews: CertiK on the TAC Bridge single-voter consensus](https://www.panews.io/articles/01a296be-057b-7744-a63f-e61c4d55fad6): single-voter cause, about $4.9M, 698 ETH consolidated
- [Cointelegraph: TAC bridge suffers 3rd security breach of 2026](https://cointelegraph.com/news/tac-bridge-suffers-3rd-security-breach-2026-token-plunges): loss estimate, asset breakdown, pause and bounty
- [CryptoMode: TAC Bridge Exploit Drains $4.97M As Team Pauses TON Bridge](https://cryptomode.com/news/tac-bridge-exploit-ton-pause): block 30665337, delivering address, voter address, TAC statement
- [Cryptopolitan: TAC offers bridge attacker 10% bounty again](https://www.cryptopolitan.com/tac-offers-bounty-again-after-exploit/): bounty terms and deadline
- TAC block explorer records for the `CrossChainLayer`, `Consensus` votes and token transfers, the verified `CrossChainLayer` and `Consensus` source, and Ethereum RPC balance data, checked 22 December 2026 (Asia/Shanghai)

## Closing Thoughts

The TAC bridge released funds because the roots behind the message proofs had been approved, and one voter could approve a root. Bridge reviews should cover that approval layer as carefully as verification code.

If you operate a bridge or any system that releases funds based on signed or voted approvals, [contact Panda Security](/contact/) for a review of your consensus configuration and key management, or see our [audit pricing](/pricing/).
