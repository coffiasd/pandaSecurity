---
draft: false
title: "DexFi Exploit: Safe-Signed Beacon Upgrades Drain LP Vaults"
snippet: "DexFi user vaults on Base, Arbitrum and Robinhood Chain were switched via a 2-of-3 Safe to attacker code that withdrew about $1.2M in LP positions."
image: {
    src: "https://picsum.photos/id/1067/1200/630.jpg",
    alt: "Illustration of beacon-proxy vaults whose shared implementation is swapped for attacker code through a multisig"
}
publishDate: "2026-12-20 22:15"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Beacon Proxy",
    "Multisig",
    "DeFi Exploit",
    "Smart Contract Audit"
]
---

On **20 December 2026**, user vaults of **DexFinance (DexFi)** were drained on **Base**, **Arbitrum** and **Robinhood Chain**. Blockaid, which flagged the attack at 21:12 UTC, said the beacon behind the DexFi user vaults "was upgraded to attacker code on each chain," and that this code "emergency-withdrew users' Uniswap V3 and Aerodrome LP positions to one attacker wallet." Blockaid estimated that **about $1.2 million or more** in user LP positions had been withdrawn and said the attack was still ongoing.

We traced the Base and Arbitrum side of the incident on-chain. The upgrades were not the result of a bug that let an outsider seize the beacon. They were ordinary admin calls, executed through the **2-of-3 Safe multisig** that owns the vault factory, and each one carried valid signatures from the same two Safe owners.

## TL;DR

- **Date:** 20 December 2026. On Base, the first malicious beacon upgrade landed at 20:47:17 UTC; on Arbitrum, at 20:49:47 UTC.
- **Victim:** DexFi user vaults, deployed as beacon proxies, on Base, Arbitrum and Robinhood Chain.
- **Loss:** about $1.2M or more in user Uniswap V3 and Aerodrome LP positions, according to Blockaid. This is a preliminary figure reported while the attack was ongoing.
- **Mechanism:** the Safe that owns the vault factory called `updateVaultConfig`, which upgrades the shared vault beacon. The new implementations exposed sweep and arbitrary-call functions instead of vault logic.
- **Authorization:** every Safe transaction we examined, on both Base and Arbitrum, was signed by the same two owners, `0x21f4dD6c491E04874f19F6Bc4fc1a3d0e661Ca39` and `0x776E9df67667cB568F0e7951F74347FD985d615b`. How those signatures were obtained has not been publicly established.

## Background: One Beacon Controls Every Vault

DexFi lets users create and deposit into vaults that manage concentrated-liquidity positions on Uniswap V3 and Aerodrome. The verified source of `DexFiVaultFactory` on Base shows that each vault is a **beacon proxy**:

~~~solidity
// From the verified DexFiVaultFactory source on Base
vault = address(new BeaconProxy(_vaultConfig.vaultImplementation, ""));
~~~

A beacon proxy does not store its own implementation address. On every call it asks a shared **beacon** contract which implementation to use, then delegatecalls into it. That makes upgrades cheap, because one beacon update changes the logic of every vault at once. It also means the beacon is a single point of control over all user funds held by those vaults.

In this design the beacon is owned by the factory. The factory's `updateVaultConfig` function, restricted to the owner, upgrades it:

~~~solidity
// Simplified excerpt of DexFiVaultFactory._updateVaultConfig
address previousVaultImplementation = _vaultConfig.vaultImplementation;
if (previousVaultImplementation != address(0)) {
    UpgradeableBeacon(previousVaultImplementation).upgradeTo(config.vaultImplementation);
    config.vaultImplementation = previousVaultImplementation;
}
~~~

Despite the field name, once the beacon exists, `_vaultConfig.vaultImplementation` holds the **beacon** address, and the call replaces the implementation that beacon points to. On Base, the beacon is `0x991872559f227337e300382077f0045ae9e50da2`, and its owner is the factory `0xcb34f261a5284554bb9fea8aa12a0578c4ba3fc6`. The factory's owner is the Safe `0x76e1736ea8cda4d0ed4923b8e119586716c5725f`.

## What Happened, Step by Step

### 1. The Safe redirected fees and added a keeper

The attacker's transactions did not start with the upgrade. On Base at 20:33:03 UTC, the attacker address `0xfa959bbbf772fd5cbe56d840e68ab64820ea1d9f` executed a Safe transaction that called `updateFeeReceivers` on the DexFi treasury, setting `0x4c14fe74cf97dce6d5e3b0a3508588c60d1a98bc` as the single receiver with a 100% share. Two seconds later, another Safe transaction called `addSubs` on the DexFi keeper contract, adding the attacker address `0xfa959b...` as a sub-account. The keeper lets its sub-accounts call other contracts and withdraw its balances.

The same two steps appeared on Arbitrum at 20:37:15 and 20:37:39 UTC, against that chain's treasury and keeper. The treasury, the keeper and the small contract used later for token recovery are all owned by the same Safe.

### 2. The vault beacon was pointed at attacker code

At **20:47:17 UTC** on Base, the attacker executed Safe transaction [`0x31e5a23307bb663c7e8da2da416cbba65c71659b793cf68a376ed0600f574fb4`](https://basescan.org/tx/0x31e5a23307bb663c7e8da2da416cbba65c71659b793cf68a376ed0600f574fb4). It called `updateVaultConfig` on the factory, and the beacon emitted an `Upgraded` event naming `0x9Bd3fd4Ec268854a4Bbc15845c804e7dCACd7A01`, one of the exploiter addresses Blockaid published. Before that transaction, the beacon pointed to `0x092b74ead1bd3cf25ecb885c4dd4d659e77b4923`.

The new implementation is small, about 2.8 KB, compared with about 23 KB for the previous one. Its dispatcher exposes functions whose selectors match `sweepToken(address,address)`, `batchSweepToken(address[],address,address)` and `exec(address,bytes)`, plus the selector `0xf780533f`. Because every vault reads its implementation from the beacon, every vault on that beacon now ran this code.

On Arbitrum, the beacon `0x34cc57c7f1ce05e4be4b3e3f24b6c128f007089a` was upgraded at 20:49:47 UTC to `0x5a7ddd9fe2c4182cdb5532ac6df22fb41f2a4457`, whose bytecode is the same size and exposes the same selectors as the first Base implementation.

### 3. Vault positions were withdrawn to one wallet

Blockaid published [`0x471688e5fd9eba8fce53f3d012dc05d6213e5a7af0403ff6bb0a0fdc83d84487`](https://basescan.org/tx/0x471688e5fd9eba8fce53f3d012dc05d6213e5a7af0403ff6bb0a0fdc83d84487) as an example exploit transaction. It was mined on Base at 20:54:38 UTC, sent by `0xfa959b...` to the new implementation `0x9bd3fd...`, and called selector `0xf780533f` with a list of 12 vault addresses. The first of them, `0xb621adc44f5535ae8ae264b576d5293badc94db0`, is a beacon proxy whose beacon slot points to `0x991872...50da2`.

In that single transaction, the receipt shows about **17.07 WETH** arriving at `0x4c14fe...`, along with other tokens such as VIRTUAL, CLANKER and DRB. Uniswap V3 position manager events show liquidity being decreased and collected, which matches Blockaid's description of LP positions being withdrawn. The 17.07 WETH is only what this one transaction delivered, not the total loss.

### 4. More upgrades and admin changes followed

The beacon kept changing, each time through a Safe transaction sent by the same attacker address:

- **Base, 20:57:33 UTC:** upgraded to `0xa05f71e1bbb73448222979a940b408840f61760d`.
- **Arbitrum, 21:02:40 UTC:** upgraded to `0x67da604477ff6df431b9b19a0bac30d291dbef5b`.
- **Base, 21:48 UTC:** two `recover` calls on `0xb242c2c7c864041cb1fbf99b25776cd1c59b9eb6` sent about 0.206 WETH and about 0.80 USDC to `0x4c14fe...`.
- **Base, 22:25:58 UTC:** upgraded to `0xf3e01349e682a6943c23325ef7b28cba1153cbf8`, which is still the implementation at the time of writing.
- **Base, 23:03:17 UTC, and Arbitrum, 23:09:25 UTC:** `updateProfitConfig` on each factory upgraded a second beacon, the one used for profit storage.

We have not determined what each later implementation does, so we do not describe them beyond their selectors.

## Who Authorized the Upgrades

The Safe is a **2-of-3** with owners `0x6668a6c1309075eb513b6c555be95e8679d875b9`, `0x21f4dD6c491E04874f19F6Bc4fc1a3d0e661Ca39` and `0x776E9df67667cB568F0e7951F74347FD985d615b`. The same Safe address and the same three owners exist on Base, Arbitrum and Ethereum.

For each Safe transaction listed above, we took the Safe transaction hash recorded in its `ExecutionSuccess` event and recovered the signers from the attached signatures. In every case, the two signatures belonged to `0x21f4dD6c...` and `0x776E9df6...`. The third owner did not sign any of them.

This tells us the upgrades were authorized by two valid owner signatures. It does **not** tell us how the attacker obtained them. The keys may have been compromised, or the owners may have signed transactions they did not understand. Neither DexFinance nor Blockaid had published an explanation of how the signatures were obtained at the time of writing, and DexFinance had not posted a statement about the incident on X.

One more on-chain detail is worth noting without reading too much into it: the third owner, `0x6668a6c1...`, carries an EIP-7702 delegation to the MetaMask `EIP7702StatelessDeleGator` contract, and so does the receiving wallet `0x4c14fe...`. The third owner did not sign the malicious transactions, so this delegation is not evidence of how the attack was authorized.

## Impact

- **Users:** LP positions held in DexFi vaults on Base, Arbitrum and Robinhood Chain were withdrawn to the attacker's wallet. Blockaid's estimate of $1.2M or more was preliminary.
- **Protocol control:** the same Safe also controls the treasury fee receivers, the keeper and the profit storage beacon, and the attacker used several of those powers.
- **Proceeds:** the on-chain analyst account tracefast reported that proceeds were pooling at `0x4c14fe...` on Ethereum, about 736.3 ETH at 21:13 UTC. At the time we checked, that address held about 10.94 ETH on Ethereum, so most of the reported balance had moved on.

## Lessons for Teams and Auditors

### For teams running upgradeable vaults

- **Treat upgrade authority as custody.** Whoever can change a beacon can change what every vault does with user funds. That authority deserves stronger protection than day-to-day admin settings.
- **Separate powers.** Fee routing, keeper management and implementation upgrades were all controlled by one Safe. Splitting them limits what a single compromised signer set can do.
- **Add delay to upgrades.** A timelock on beacon upgrades gives users and monitors time to react before new logic touches their positions.
- **Watch for unexpected upgrades.** An `Upgraded` event from a vault beacon, or a change to fee receivers, should page the team immediately.

### For multisig operators

- **A threshold only helps if the signers are independent.** Two of three owners signed every malicious transaction here. If two keys live in the same environment or are approved by the same process, the threshold adds little.
- **Verify what you sign.** Signers should decode upgrade and configuration calls on a separate device and confirm the new implementation before approving.
- **Plan rotation.** If signer keys may be exposed, rotate owners and move upgrade authority before an attacker can use the remaining admin functions.

Our [Reental RNT Lend admin upgrade drain analysis](/blog/reental-rnt-lend-admin-upgrade-drain/) covers another case where upgrade authority was used against users, and our [Avalanche Safe stale approval analysis](/blog/avalanche-safe-stale-approval-createcall-exploit/) looks at risks around Safe wallets. The [smart contract security checklist](/blog/smart-contract-security-checklist/) lists upgrade and access-control checks.

## Key Addresses and Transactions

- **Safe (2-of-3, owner of the factories, treasury and keeper):** [`0x76e1736ea8cda4d0ed4923b8e119586716c5725f`](https://basescan.org/address/0x76e1736ea8cda4d0ed4923b8e119586716c5725f)
- **Base vault factory:** [`0xcb34f261a5284554bb9fea8aa12a0578c4ba3fc6`](https://basescan.org/address/0xcb34f261a5284554bb9fea8aa12a0578c4ba3fc6)
- **Base vault beacon:** [`0x991872559f227337e300382077f0045ae9e50da2`](https://basescan.org/address/0x991872559f227337e300382077f0045ae9e50da2)
- **Arbitrum vault beacon:** [`0x34cc57c7f1ce05e4be4b3e3f24b6c128f007089a`](https://arbiscan.io/address/0x34cc57c7f1ce05e4be4b3e3f24b6c128f007089a)
- **Attacker sender:** [`0xfa959bbbf772fd5cbe56d840e68ab64820ea1d9f`](https://basescan.org/address/0xfa959bbbf772fd5cbe56d840e68ab64820ea1d9f)
- **First malicious Base implementation:** [`0x9Bd3fd4Ec268854a4Bbc15845c804e7dCACd7A01`](https://basescan.org/address/0x9Bd3fd4Ec268854a4Bbc15845c804e7dCACd7A01)
- **Receiving wallet:** [`0x4C14FE74CF97dce6d5E3b0A3508588C60D1A98BC`](https://basescan.org/address/0x4C14FE74CF97dce6d5E3b0A3508588C60D1A98BC)
- **Base beacon upgrade (20:47:17 UTC):** `0x31e5a23307bb663c7e8da2da416cbba65c71659b793cf68a376ed0600f574fb4`
- **Example drain transaction (20:54:38 UTC):** `0x471688e5fd9eba8fce53f3d012dc05d6213e5a7af0403ff6bb0a0fdc83d84487`

## Sources

- [Blockaid alert on X](https://x.com/blockaid_/status/2134758938729906301) (20 Dec 2026, 21:12 UTC): chains, beacon upgrade to attacker code, LP withdrawals, $1.2M+ estimate
- [Blockaid follow-up on X](https://x.com/blockaid_/status/2134758995306938637): exploiter addresses, example transaction, victim contracts
- [TokenPost: DexFinance Attack Moves $1.2 Million in LP Positions Across Three Chains](https://www.tokenpost.com/news/technology/79201): loss estimate and ongoing status
- [TokenPost: Blockaid Identifies Three Base Addresses Tied to DexFinance Attack](https://www.tokenpost.com/news/technology/79200): addresses and example transaction hash
- [Odaily: DexFinance was attacked on Base, Arbitrum, and Robinhood Chain](https://www.odaily.news/en/newsflash/549193): independent report of the same Blockaid findings
- [tracefast on X](https://x.com/tracefast_xyz/status/2134759336857767960): Safe transaction observation and proceeds on Ethereum
- Base and Arbitrum RPC data for the Safe, factory and beacon contracts, and the verified `DexFiVaultFactory` source on Base, checked 21 December 2026 (Asia/Shanghai)

## Closing Thoughts

The DexFi vaults did what their beacon told them to do. The beacon changed because the multisig that controls it approved the change with two valid owner signatures. For beacon-proxy systems, the security of user funds is only as strong as the process that approves upgrades, and that process includes the people and keys behind the multisig, not just the contract code.

If you run upgradeable vaults or beacon proxies controlled by a multisig, [contact Panda Security](/contact/) for a review of your upgrade authority and admin controls, or see our [audit pricing](/pricing/).
