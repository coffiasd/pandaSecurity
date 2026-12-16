---
draft: false
title: "PoolTogether Pod Exploit: EIP-7702 Delegation Drains $165K"
snippet: "How an EIP-7702 delegation of PoolTogether's old deployer let attackers upgrade its 2020 Pods and drain about $165K through stale USDC and DAI approvals."
image: {
    src: "https://picsum.photos/id/180/1200/630.jpg",
    alt: "Illustration of an old upgradeable contract still holding years-old token approvals, representing the PoolTogether Pod exploit on Ethereum"
}
publishDate: "2026-12-16 08:45"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "EIP-7702",
    "Token Approvals",
    "Proxy Upgrade",
    "Smart Contract Audit"
]
---

On **15 December 2026**, attackers drained roughly **$165K** on Ethereum from users who had approved old **PoolTogether Pod** contracts years earlier. No Pod user signed anything that day. The opening was an **EIP-7702 authorization** signed by PoolTogether's old **2019–2020 deployer account**, which delegated that account to **Multicall3**, a public contract anyone can call. Because the deployer still owned the admin contract of the two Pod proxies, anyone could now act as the deployer, upgrade the Pods to Multicall3, and use them to spend the USDC and DAI that users had left approved.

The loss came from a combination that is easy to forget: an **abandoned admin key**, **upgradeable proxies that were never retired**, and **approvals that outlived the product they were granted for**. This defensive analysis is based on public reports and on-chain data we checked ourselves.

## TL;DR

- **Date:** 15 December 2026, Ethereum mainnet.
- **Victims:** wallets with leftover USDC or DAI approvals to two PoolTogether v2 Pod proxies deployed in 2020.
- **Loss:** about **$165K** in total. That includes about **$8K** held by the Pods themselves and about **$157K** pulled from **478 wallets** through stale approvals (142,387.92 USDC from 55 wallets, plus 10,755.30 DAI and 3,899.98 DAI from 133 and 308 wallets).
- **Root cause:** an EIP-7702 authorization signed with the old deployer's key delegated that externally owned account (EOA) to Multicall3. Multicall3 has no access control, so anyone could execute calls as the deployer, which still owned the Pods' `ProxyAdmin`.
- **Mechanism:** the Pods were upgraded to Multicall3. Through `delegatecall`, Multicall3's batching functions ran arbitrary calls in the Pods' own context, including `transferFrom` against users' old allowances.
- **Still open:** Revoke.cash reports that about **1,460 approvals** from **1,345 wallets** to eight old PoolTogether contracts are still active.

## Background: What the Pods Were

According to Revoke.cash, PoolTogether launched **Pods** on Ethereum in **April 2020**. Pods let a group of users join the PoolTogether v2 DAI and USDC pools together and share prizes. To deposit, a user approved the Pod contract to spend their DAI or USDC.

The two Pods were deployed behind **AdminUpgradeabilityProxy** contracts, the older OpenZeppelin proxy design. Their upgrade admin was a `ProxyAdmin` created by the deployer account. When PoolTogether moved on to newer versions, the Pods stayed on-chain, the deployer kept its admin rights, and many users never revoked their approvals. Revoke.cash counted more than 1,500 wallets that still had approvals to the Pods before the attack.

## Root Cause: A Delegated Deployer That Still Owned the Admin

### 1. An old EOA still controlled upgrades

The deployer `0x567f…4CaE` created the Pods' `ProxyAdmin` back in 2020 and, as the security write-ups describe it, still owned it six years later. Whoever controls that EOA controls the code behind the Pod addresses.

### 2. EIP-7702 lets an EOA borrow contract code

Since the Pectra upgrade, EIP-7702 allows an EOA to sign an authorization that points it at a contract. After that, calls to the EOA run that contract's code. On 15 December at **12:55:59 UTC**, a type-4 transaction carried an authorization from the deployer delegating it to the canonical **Multicall3** (`0xcA11…CA11`). We confirmed on Blockscout that the authorization's authority is the deployer and its target is Multicall3, and that the deployer now shows Multicall3 as its delegated implementation.

Multicall3's batching functions execute whatever calls they are given, with no owner check. Once an EOA delegates to it, **anyone** can call the EOA and have Multicall3 run calls **as that EOA**. The deployer's admin rights became public property.

Who signed the authorization, and why, is not known. POPA Recon notes that the holder of the key is unknown, and it reports that the transaction that applied the delegation was sent by a frontrunner reusing a signed authorization from another sender. We have not independently established who created the signature.

### 3. The proxies kept their addresses, so approvals still pointed at them

A proxy upgrade replaces the logic but not the address. Users had approved the Pod **proxy** addresses. After the upgrade, those same addresses ran Multicall3, and Multicall3 ran through `delegatecall`, so its batched calls executed as the Pod. From the tokens' point of view, `transferFrom` was being called by the spender the user had approved in 2020.

The sketch below is a **simplified illustration** of the pattern, not the attackers' code:

```solidity
// Simplified illustration of the vulnerable pattern (not attack code)
contract AdminUpgradeabilityProxy {
    // admin can replace the logic at this address
    function upgradeTo(address newImplementation) external {
        require(msg.sender == _admin(), "only admin");
        _setImplementation(newImplementation);
    }
    fallback() external payable {
        _delegate(_implementation()); // runs logic in the proxy's context
    }
}

// After delegation, anyone can reach the deployer's calls through Multicall3,
// and the deployer owns the ProxyAdmin:
//   anyone -> deployer (delegated to Multicall3) -> ProxyAdmin.upgrade(pod, Multicall3)
// After the upgrade, the Pod runs Multicall3's batching code as itself:
//   pod.aggregate([... transferFrom(user, attacker, amount) ...])
```

## Timeline (UTC, 15 December 2026)

- **12:55:59** — A type-4 transaction from `0x9255…7C1B` applies the deployer's authorization to Multicall3. In the same transaction, both Pods emit an `Upgraded` event pointing to Multicall3, and the Pods' own holdings are withdrawn: about **6,873 DAI** and **1,326 USDC**, roughly **$8K**, which is swapped to about **5.82 WETH**.
- **12:56 and 13:05** — Another address, `0x8C27…d536`, calls the delegated deployer with Multicall3's `aggregate3`.
- **14:47:11** — Transaction `0x9337…8688` pulls **142,387.92 USDC** from **55 wallets** through the USDC Pod and swaps it into **102.2772 WETH**.
- **14:51:11** — Transaction `0xbd4b…f5c4` pulls **10,755.30 DAI** from **133 wallets**.
- **14:51:47** — Transaction `0xf844…e369` pulls **3,899.98 DAI** from **308 wallets**.
- **15:14–15:25** — Address `0xcccc…3447` uses the same opening to take over the deployer's admin contracts. At about 15:19 it upgrades both Pods to a contract it deployed, and later upgrades them again to another contract it deployed. Revoke.cash says this address is not a known security team and has tested that it can still move tokens through the approvals.

The three sweeps came from three different senders.

## Reconciling the Loss Figures

Reports range from about $142K to about $165K, mostly because they count different parts of the incident.

- **Defimon Alerts (via Tozvan and Aped):** about **$142.18K**, the USDC sweep alone.
- **POPA Recon and Leviathan News:** about **$146K** from **349 wallets** (142.4K USDC and 3.9K DAI), leaving out the 10,755 DAI sweep.
- **TokenPost:** about **$157,000** from **478 wallets**, and about **$165,200** overall.
- **Revoke.cash:** **$165K**, with 142,388 USDC from 55 wallets and 14,655 DAI from 441 wallets.

On-chain, the three sweeps moved 142,387.92 USDC, 10,755.30 DAI and 3,899.98 DAI from **478 distinct wallets** (18 lost both USDC and DAI). With the roughly $8K taken from the Pods themselves, the total is close to **$165K**.

## Why Deprecated Contracts Are Still a Live Risk

A retired upgradeable contract keeps three things alive:

- **Its address.** Approvals are granted to an address, and the address does not change when the logic does.
- **Its admin.** If the admin key still exists, whoever holds it can change what the address does.
- **Its users' memory.** People rarely revoke approvals to products they stopped using.

We have written about related failures before. In the [Binance EIP-7702 hot wallet incident](/blog/binance-eip-7702-hot-wallet-delegation-exploit/), signed delegations turned a wallet into code chosen by an attacker. In [Pennysia's settlement drain](/blog/pennysia-settlement-arbitrary-call-approval-drain/) and the [Avalanche Safe stale approval case](/blog/avalanche-safe-stale-approval-createcall-exploit/), old allowances were the asset attackers actually cashed in. The PoolTogether Pod case joins all three: a delegation handed over admin rights, an upgrade turned a trusted spender into an arbitrary caller, and stale approvals paid the bill.

## What Affected Users Should Do

Revoke.cash advises anyone with an approval to the affected contracts to revoke it, even if the wallet holds none of those tokens today. Any DAI or USDC that arrives later can still be pulled. POPA Recon counted 1,344 wallets with live approvals to the Pods, 186 of them unlimited USDC approvals. Leviathan News lists the Pod addresses to revoke:

- DAI Pod: `0x9f4c5d8d9be360df36e67f52ae55c1b137b4d0c4`
- USDC Pod: `0x6f5587e191c8b222f634c78111f97c4851663ba4`

Revoke.cash also warns that six other old PoolTogether contracts from 2019 and 2020 are controlled through admin contracts taken over the same way. Check approvals with a revocation tool rather than assuming only the two Pods matter.

## Lessons for Teams and Auditors

### For protocol teams

1. **Retire admin rights with the contract.** Move a legacy proxy's admin to a monitored multisig or timelock, or remove upgradeability where the design allows.
2. **Treat deployer keys as production keys.** Inventory every EOA that still holds admin, owner or upgrade rights on any contract you ever deployed.
3. **Watch for EIP-7702 delegations on privileged EOAs.** Alert on type-4 transactions whose authorization list names an admin account as the authority.
4. **Help users revoke** when a product is deprecated.

### For auditors

- **Include legacy deployments in scope.** List every contract the team deployed and check who can upgrade each one.
- **Review privileged EOAs under EIP-7702.** After Pectra, an EOA is not limited to transactions it sends itself.
- **Flag arbitrary-call surfaces behind approved spenders.** If an outsider can make an approved contract call `transferFrom`, they effectively hold the approval.

Our [smart contract security checklist](/blog/smart-contract-security-checklist/) covers access control and upgrade authority checks that apply directly here.

## Key Addresses and Transactions

- Deployer (delegated to Multicall3): [`0x567fb0238d73fcF4DB40C3BD83433b9a39284CaE`](https://etherscan.io/address/0x567fb0238d73fcf4db40c3bd83433b9a39284cae)
- USDC Pod proxy: [`0x6F5587E191C8b222F634C78111F97c4851663ba4`](https://etherscan.io/address/0x6f5587e191c8b222f634c78111f97c4851663ba4)
- DAI Pod proxy: [`0x9F4C5D8d9BE360DF36E67F52aE55C1B137B4d0C4`](https://etherscan.io/address/0x9f4c5d8d9be360df36e67f52ae55c1b137b4d0c4)
- Pods' ProxyAdmin: [`0xE8309a662C45CEaF5e9f52610B87A03d3A3C4C24`](https://etherscan.io/address/0xe8309a662c45ceaf5e9f52610b87a03d3a3c4c24)
- Delegation and upgrade transaction: [`0x01c089b5a5f4927e39f47ed2da586a2a9538d2d7435e6cf62b84b902cbcebf35`](https://etherscan.io/tx/0x01c089b5a5f4927e39f47ed2da586a2a9538d2d7435e6cf62b84b902cbcebf35)
- USDC sweep: [`0x93373cfa8ae9908176cb2509ccd481abd9601a6eb50a478ef332c3eda5778688`](https://etherscan.io/tx/0x93373cfa8ae9908176cb2509ccd481abd9601a6eb50a478ef332c3eda5778688)
- DAI sweep (133 wallets): [`0xbd4be619ca5f8939b10fabaeaa4b28dd08f509ac795613b5fad3b9abdfeaf5c4`](https://etherscan.io/tx/0xbd4be619ca5f8939b10fabaeaa4b28dd08f509ac795613b5fad3b9abdfeaf5c4)
- DAI sweep (308 wallets): [`0xf84442a9c1c73621c6cf83341c7f219713db52e076d3ac5e3cbde24d87d6e369`](https://etherscan.io/tx/0xf84442a9c1c73621c6cf83341c7f219713db52e076d3ac5e3cbde24d87d6e369)
- USDC sweep sender: [`0x1e7Bd709fb53ef70F6B6f9C04b1bd2e77d0dE29A`](https://etherscan.io/address/0x1e7bd709fb53ef70f6b6f9c04b1bd2e77d0de29a)
- Later admin takeover address: [`0xcccc640018f8c2b00fa45F456017AD2378Eb3447`](https://etherscan.io/address/0xcccc640018f8c2b00fa45f456017ad2378eb3447)

## Sources

- [Revoke.cash: PoolTogether Pod Hack](https://revoke.cash/exploits/pooltogether): background, timeline, total loss and remaining approvals
- [POPA Recon: About $146k swept on Dec 15](https://poparecon.com/news/54997): delegation details, timeline and later takeover
- [Leviathan News](https://leviathannews.xyz/347247/old-pooltogether-pod-contracts-drained-of-about-146k-from-349-wallets-via-an-eip-7702-delegation-exploit): Pod addresses to revoke and remaining approvals
- [TokenPost: PoolTogether Pod Attack Drains About $157,000 From 478 Wallets](https://www.tokenpost.com/news/technology/76469): per-sweep amounts and wallet counts
- [Tozvan, citing Defimon Alerts (Decurity)](https://tozvan.com/hacks/pooltogether-usdc-theft-proxy-upgrade) and [Aped](https://aped.fi/app/news/pooltogether-proxy-exploit-drains-about-142-000-in-usdc-evt_7e659ba7eba7cb9fe5f595f741d5d111): USDC sweep, Multicall3 upgrade and transaction hash
- [EthSecurity report via TG.ME](https://tg.me/web3_aggregator/428334): root cause summary
- On-chain data from Ethereum Blockscout and a public Ethereum RPC, checked 16 December 2026

## Closing Thoughts

The Pods date from 2020, but what survived was the dangerous part: an address that many wallets still trusted to spend their tokens, and an admin key that could change what that address did. EIP-7702 let anyone use that admin authority without the deployer itself sending a transaction.

If your team has legacy proxies, old deployers or deprecated contracts with user approvals, [contact Panda Security](/contact/) for a review of who can still upgrade them, or see our [audit pricing](/pricing/).
