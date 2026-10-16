---
draft: false
title: "Sui Bridge Claim Bot Sent $392K to the Cetus Attacker"
snippet: "A recovery bot finalized stale Sui Bridge withdrawals and paid 86 ETH, 109K USDT and 0.9 WBTC to the Cetus exploiter. What went wrong and what to fix."
image: {
    src: "https://picsum.photos/id/1067/1200/630.jpg",
    alt: "Diagram of stale Sui Bridge withdrawals being finalized on Ethereum and paid to the Cetus attacker's address"
}
publishDate: "2026-10-16 23:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Cross-Chain Bridge",
    "Incident Analysis",
    "Smart Contract Audit"
]
---

On **16 October 2026**, between 04:39 and 04:40 UTC, an automated bot finalized a batch of old, unclaimed Sui Bridge withdrawals on Ethereum. Most of them belonged to ordinary users. Eight of them did not. They had been sent from the Sui address of the **Cetus exploiter**, and finalizing them delivered **86 ETH, 109,000 USDT and 0.9 WBTC** to the attacker's Ethereum wallet, around **$392K** by the bot operator's own estimate.

No contract was broken. Nobody forged a signature. The bridge did exactly what it was built to do. That is what makes this incident worth studying: a perfectly correct, permissionless code path turned dormant attacker funds into spendable ones, because the off-chain automation around it never asked *whose* money it was moving.

## TL;DR

- **What happened:** a "rescue" bot completed stale Sui Bridge withdrawals in three Ethereum transactions. Eight of the withdrawals had the Cetus attacker's Sui address as sender and its Ethereum address as recipient.
- **Assets delivered to the attacker:** 86 ETH, 109,000 USDT and 0.9 WBTC, which the operator put at roughly $392K.
- **Root cause:** not a contract bug. `transferBridgedTokensWithSignatures()` lets anyone submit a committee-signed message, and the bot submitted every valid message it found without screening the sender or recipient.
- **Status at the time of writing:** the 109,000 USDT and 0.9 WBTC were still in the attacker's wallet, and USDT's on-chain blacklist did not yet include the address. The operator has asked for help getting the USDT frozen.

## Background: Cetus and the Leftover Withdrawals

Cetus, the largest concentrated-liquidity DEX on Sui, was drained of roughly **$220 million** on 22 May 2025 through an arithmetic overflow in its liquidity math. Sui validators froze about **$162 million** on the Sui side within the first hour, while part of the haul had already left for Ethereum. Public analyses from several research teams list the attacker's Sui address as `0xe28b50…8ff06` and the Ethereum address that received bridged funds as `0x89012a55…24919b`.

The 16 October `TokensClaimed` events, which we decoded ourselves, show that a set of Sui-to-Ethereum bridge messages from that same Sui address had been signed but **never claimed** on Ethereum. On a lock-and-claim bridge, that leaves the funds sitting in the Ethereum-side vault indefinitely. We could not find a public explanation of why they were left unclaimed, and we won't guess at one. What matters is that they were still claimable, and that claiming them pays out to the recipient fixed in the message, which here was the attacker.

## How the Sui Bridge Claim Works

The Ethereum side of Sui Bridge is open source. A transfer from Sui is finalized on Ethereum by calling `transferBridgedTokensWithSignatures()` with the message and enough committee signatures. The function checks the signatures, checks that the nonce hasn't been processed, enforces a 24-hour rate limit, and then pays the **recipient encoded in the message**. It does not care who `msg.sender` is.

The simplified sketch below is **our illustration** of that flow, condensed from the public `SuiBridge.sol`, not a verbatim copy:

```solidity
// Simplified illustration of a permissionless bridge claim (not verbatim SuiBridge code)
function transferBridgedTokensWithSignatures(
    bytes[] memory signatures,
    Message memory message
) external nonReentrant verifyMessageAndSignatures(message, signatures) {
    require(!isTransferProcessed[message.nonce], "already processed");

    TokenTransferPayload memory p = decodeTokenTransferPayload(message.payload);
    require(p.targetChain == chainID, "wrong chain");

    // Funds always go to the recipient chosen on the source chain.
    // The caller cannot redirect them, and the caller is never checked.
    _transferTokensFromVault(message.chainID, p.tokenID, p.recipientAddress, p.amount);

    isTransferProcessed[message.nonce] = true;
    emit TokensClaimed(message.chainID, message.nonce, chainID, p.tokenID,
                       p.amount, p.senderAddress, p.recipientAddress);
}
```

This is a sound, common design. Because the caller cannot change where the money goes, letting anyone relay a message is safe for the user, and it is good for liveness: a user who lost interest, or a relayer that went offline, does not leave funds stranded forever. Many bridges work the same way.

The catch is that "safe for the user" assumes the recipient *should* receive the funds. When the recipient is an exploiter, a permissionless claim is a one-way valve that anyone can open.

## What the Bot Did, Step by Step

The three claim transactions came from the same externally owned account, `0x7f2e…6671`, each one a batched `Multicall3` call that finalized many withdrawals at once. We decoded every `TokensClaimed` event emitted by the Sui Bridge contract in those transactions. The withdrawals sent to the attacker were:

| Tx | Sui nonce | Asset | Amount |
| --- | --- | --- | --- |
| `0x89ca33…dde89` | 7025, 7027, 7030 | ETH | 28 ETH each (84 ETH) |
| `0x89ca33…dde89` | 7028 | WBTC | 0.9 WBTC |
| `0x89ca33…dde89` | 7031 | USDT | 93,000 USDT |
| `0xce494e…36ac` | 7020, 7022 | USDT | 8,000 USDT each |
| `0xe63cb0…1fc8` | 7021 | ETH | 2 ETH |

Every one of these events carries the same 32-byte sender, `0xe28b50cef1d633ea43d3296a3f6b67ff0312a5f1a99f0af753c85b8b5de8ff06`, the Cetus attacker's Sui address, and the same recipient, `0x89012a55cd6b88e407c9d4ae9b3425f55924919b`. The two signals that could have stopped the claim were sitting in the event data the whole time.

The same batches also finalized legitimate withdrawals for other users, including one WBTC and two ETH withdrawals on Sui Bridge, plus pending withdrawals on other protocols' contracts. In other words, this was a general-purpose "finish what others left unfinished" bot, and the attacker's messages simply looked like more stale funds.

### The on-chain exchange that followed

About half an hour later, a user signing as **tanuki42** sent an on-chain message to the bot's address pointing out that roughly $390K had gone to "an address publicly associated with the Cetus exploit" and suggesting it screen recipients before "rescuing" funds. Defimon Alerts relayed the message on X.

The operator, signing as **lostandfound.eth**, replied on-chain at 05:38 UTC: *"you're right, our mistake. We didn't know 0x89012a…919b was the Cetus attacker when our automated run completed those Sui Bridge withdrawals."* The reply lists the three claim transactions, estimates the total at about $392K, says the 109,000 USDT had not moved, asks for the case to be routed to Tether and Cetus for a freeze, and says the bot now screens every recipient against known exploit and sanctioned addresses before claiming.

When we checked the wallet after these messages, it still held 109,000 USDT and 0.9 WBTC, and USDT's `getBlackListStatus()` for the address returned `false`. The ETH, of course, cannot be frozen by anyone.

## Why This Matters Beyond One Bot

It is tempting to file this under "operator error" and move on. We think there are three broader lessons.

### 1. Dormant is not the same as safe

After an exploit, incident response focuses on funds that are moving. Messages that were signed but never executed get far less attention, yet they are live liabilities. Anyone, at any time, can turn them into spendable assets. The same applies to queued withdrawals, unexecuted governance actions, pending limit orders and approvals that never expire. We made a similar point about stale state in our [NEAR Intents exploit analysis](/blog/1003/), where balances that looked inert turned out to be withdrawable.

### 2. Permissionless relaying moves the screening burden off-chain

When a protocol lets anyone finalize anything, the protocol itself does no screening, so whatever screening exists lives in the relayers. A careful relayer can be undone by a careless one: it takes one bot, one person running a script, or one MEV searcher looking for gas refunds to complete the transfer. Protocol teams should not assume "nobody will bother" is a control.

### 3. Recovery tooling is security-sensitive software

Tools that find stuck bridge funds have drawn a lot of attention lately, and the well-known checkers are read-only: they tell users what is claimable and leave the claim to them. A bot that *executes* claims on others' behalf is a different thing: it is a payment system with no compliance checks. It deserves the same threat model as any contract that moves value.

## Mitigations

### For bridge and protocol teams

1. **Treat unclaimed attacker messages as part of incident response.** After an exploit, list every signed-but-unexecuted outbound message from attacker addresses and decide how to handle it, whether through a governance or committee action, an emergency pause path, or coordination with token issuers, before someone else decides for you.
2. **Consider a sender and recipient hold list on the claim path.** A narrowly scoped, governance-controlled list that delays (rather than blocks forever) claims from known exploit addresses keeps permissionless relaying for everyone else. It is a trade-off against censorship resistance and must be governed transparently.
3. **Expose message provenance clearly.** Make the source-chain sender easy to read in events and explorer views so relayers and monitors can screen it.

### For relayers and recovery bots

Screen both ends of the transfer, cap what can be claimed without human review, and fail closed when a screening source is unavailable. An off-chain check is enough, but a wrapper contract makes the rule enforceable. The following is a **simplified illustration**:

```solidity
// Simplified illustration: a relayer wrapper that refuses flagged transfers
contract ScreenedClaimRelayer {
    ISuiBridge public immutable bridge;
    IScreeningList public immutable screening; // maintained off-chain, updated by a multisig
    uint256 public immutable reviewThresholdUsd;

    function claim(bytes[] calldata sigs, Message calldata m, uint256 quotedUsd) external {
        TokenTransferPayload memory p = decodeTokenTransferPayload(m.payload);

        require(!screening.isFlaggedSui(p.senderAddress), "flagged sender");
        require(!screening.isFlaggedEvm(p.recipientAddress), "flagged recipient");
        require(quotedUsd < reviewThresholdUsd, "needs manual review");

        bridge.transferBridgedTokensWithSignatures(sigs, m);
    }
}
```

### For auditors

- **Map every permissionless finalize, claim, execute or settle function** and ask what dormant inputs it can consume. If an exploit happened tomorrow, which of those inputs would belong to the attacker?
- **Check that incident runbooks cover pending messages**, not just pausing contracts. A pause that blocks new deposits but not old claims may leave the most important door open.
- **Review recovery and keeper bots** with the same rigor as on-chain code when they move user funds. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) and our overview of [top DeFi security risks](/blog/top-security-risks/) cover access control and operational risks that apply here as well.

## Key Addresses and Transactions

- Claim tx 1: [`0x89ca33e27e8a8b409a202b2c5710d6e1bb0accd505b6c34e95c24f35a14dde89`](https://etherscan.io/tx/0x89ca33e27e8a8b409a202b2c5710d6e1bb0accd505b6c34e95c24f35a14dde89)
- Claim tx 2: [`0xce494e04a3fe01292c7edb8b1be228c943926e920bdb3737786e6062670d36ac`](https://etherscan.io/tx/0xce494e04a3fe01292c7edb8b1be228c943926e920bdb3737786e6062670d36ac)
- Claim tx 3: [`0xe63cb0903e6784fd2343c1052ba190fe37c85d8b1d9442b9b54c1155b2e41fc8`](https://etherscan.io/tx/0xe63cb0903e6784fd2343c1052ba190fe37c85d8b1d9442b9b54c1155b2e41fc8)
- Claim bot (signed as lostandfound.eth): [`0x7f2ee458d58e61345ad61a70e8072511bf9f6671`](https://etherscan.io/address/0x7f2ee458d58e61345ad61a70e8072511bf9f6671)
- Cetus attacker, Ethereum: [`0x89012a55cd6b88e407c9d4ae9b3425f55924919b`](https://etherscan.io/address/0x89012a55cd6b88e407c9d4ae9b3425f55924919b)
- Cetus attacker, Sui: `0xe28b50cef1d633ea43d3296a3f6b67ff0312a5f1a99f0af753c85b8b5de8ff06`
- Sui Bridge contract on Ethereum: `0xda3bd1fe1973470312db04551b65f401bc8a92fd`

## Sources

- Ethereum transaction receipts for the three claim transactions above, decoded by our team (`TokensClaimed` events and token transfers)
- [Defimon Alerts on X: on-chain message from tanuki42](https://x.com/DefimonAlerts/status/2110961162099568834)
- [Defimon Alerts on X: on-chain reply from lostandfound.eth](https://x.com/DefimonAlerts/status/2110968667676537104)
- [Telem: bridge operator sent ~$392K USDT to the Cetus attacker](https://telem.news/security/bridge-protocol-accidentally-withdrew-392k-usdt-cetus-exploit-attacker-b75f51e1)
- [Telem: ~$390K in stale Sui Bridge withdrawals sent to a Cetus-linked address](https://telem.news/security/chain-analysis-reveals-390k-stale-sui-bridge-withdrawals-sent-b4638229)
- [SuiBridge.sol in the MystenLabs/sui repository](https://github.com/MystenLabs/sui/blob/main/bridge/evm/contracts/SuiBridge.sol)
- [OAK: Cetus Protocol concentrated-liquidity overflow](https://onchainattack.org/document/examples/2025-05-cetus/) and [Blockscope: Cetus exploit analysis](https://research.blockscope.co/cetus-protocol-exploit-analysis): background and attacker addresses

## Closing Thoughts

The Sui Bridge contract behaved correctly, and the bot operator acknowledged the mistake within about half an hour of being flagged and changed its process. Still, a well-meaning script handed an exploiter close to $400K that had been sitting unclaimed in the bridge vault. If your protocol has any function that anyone can call to finalize something, your security model has to include the question of who that something belongs to.

Running a bridge, a keeper network or a recovery tool that moves other people's funds? [Contact Panda Security](/contact/) for a design and code review, or see our [audit pricing](/pricing/).
