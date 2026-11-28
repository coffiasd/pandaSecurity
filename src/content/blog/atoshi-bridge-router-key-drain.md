---
draft: false
title: "Atoshi Bridge Exploit: Phished Key Drains 201M ATOS"
snippet: "On 27 November 2026, a compromised Atoshi deployer key upgraded the Ethereum bridge router and swept 201.05M ATOS, later sold for 60,340.59 USDC."
image: {
    src: "https://picsum.photos/id/249/1200/630.jpg",
    alt: "Diagram of the Atoshi incident: a compromised deployer key upgrades an ERC-1967 bridge router proxy on Ethereum and sweeps 201 million ATOS"
}
publishDate: "2026-11-28 22:15"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "Proxy Upgrade",
    "Smart Contract Audit"
]
---

On **27 November 2026 at 11:57:11 UTC**, the address that created Atoshi's Ethereum bridge router called `upgradeToAndCall` on the live ERC-1967 proxy at `0xB562C02E…2Cb9`. In the same transaction, in Ethereum **block 26506387**, the new implementation emitted a `Swept` event and the proxy's entire **ATOS** balance — **201,049,927.164872467838143983** tokens — moved to a wallet with no earlier activity, `0x5347eb18…d853`. About three minutes later that wallet sold **201,272,090.226328605746752201 ATOS** through KyberSwap's Meta Aggregation Router v2 and received **60,340.589888 USDC**, then converted the USDC into the same amount of DAI. This is a defensive account of a public incident, not a reconstruction of how to repeat it. How the deployer key was obtained is not visible on-chain; Atoshi's official account later described a Telegram phishing link opened by a developer as its preliminary finding.

## What Happened

Atoshi is a public blockchain project that also issues an ERC-20 ATOS token on Ethereum. The contract at `0xB562C02E…2Cb9` is the Ethereum-side bridge router: an ERC-1967 proxy that keeps a stable address and a token balance while the logic behind it can be replaced. Before the drain, ordinary `TransferRemote` events on the same proxy show it was in use as a bridge. After the upgrade, it held no ATOS.

[Blockaid's alert](https://x.com/blockaid_/status/2126293475805012448) at **12:34:03 UTC** described an ongoing compromised-private-key incident on Ethereum. A follow-up listed the receiving wallet, an example transaction, and the victim proxy. Blockaid said a drain-only implementation had transferred the proxy's entire ATOS balance to a newly created wallet, and put realized proceeds at about **$60,300**. That dollar figure matches the **60,340.589888 USDC** in the swap receipt. It does not match explorer USD marks that can price a large transfer against a pre-sale market.

## What the Chain Shows

The example transaction Blockaid published is [`0x09551777…d913`](https://etherscan.io/tx/0x09551777f6ed0e539d989db04b424a6e9c6fe6d24c4b40411aba6900b56fd913). We independently confirmed the same receipt on a public Ethereum explorer API:

- Sender: `0xbCd29657…3926`, the address that created the router proxy (Blockscout currently labels it as an EIP-7702 delegated account)
- Target: the ERC-1967 proxy `0xB562C02E…2Cb9`
- Method: `upgradeToAndCall`
- `Upgraded` event pointing the proxy at `0x344Cc8Cb…ED1D`
- `Transfer` of **201,049,927.164872467838143983 ATOS** from the proxy to `0x5347eb18…d853` on the ATOS token at `0x4D052859…4b18` (18 decimals; total supply 100 billion)
- `Swept(address token, address to, uint256 amount)` on the proxy, with the same token and recipient

The new implementation is unverified. Blockscout lists the same deployer as its creator. Contemporaneous write-ups place that deployment 36 seconds earlier, at **11:56:35 UTC** in **block 26506384**, a timestamp we confirmed; we have not included a creation hash we did not independently lock down.

At **11:58:35 UTC**, in **block 26506394**, the same deployer sent the receiving wallet **0.08 ETH** in [`0x42a22826…1689`](https://etherscan.io/tx/0x42a2282639a6ae9b7092e4932870b825d52577e22a8565eaac35f139558f1689) and, in a second transaction in the same block, [`0x16e53da4…a843`](https://etherscan.io/tx/0x16e53da4ed9a71c6ea45aea0fd6c9e24f34bd5849853a9aabedd1d6861fda843), **222,163.061456137908608218 ATOS** from its own balance. The ETH covers later gas. The extra ATOS is why the amount sold is slightly larger than the amount taken from the router.

The pattern is the one every upgradeable proxy carries: the account that can change the implementation can also, in the same transaction, run whatever the new code exposes. The following Solidity is a simplified illustration of that shape, not Atoshi's source and not a working drain contract.

```solidity
// Simplified illustration only — not Atoshi source, and not a recipe to copy.
function upgradeToAndCall(address newImplementation, bytes calldata data)
    external
    onlyOwner
{
    _upgradeToAndCall(newImplementation, data);
}

// A replacement implementation can expose a function that forwards
// every token the proxy still holds.
function sweep(address token, address to) external onlyOwner {
    uint256 amount = IERC20(token).balanceOf(address(this));
    IERC20(token).transfer(to, amount);
}
```

## How the Tokens Were Sold

At **12:00:11 UTC**, in **block 26506402**, the receiving wallet called `swap` on KyberSwap's Meta Aggregation Router v2 at `0x6131B5fa…37b5` in [`0x6ea4e2fe…92a7`](https://etherscan.io/tx/0x6ea4e2fe6ebfbdeca917d9c3a349055a65ded207c794e59bd6e597fa384992a7). The call sold **201,272,090.226328605746752201 ATOS** — the swept balance plus the deployer's extra transfer, exactly — and returned **60,340.589888 USDC**.

The aggregator did not sell into a single pool. The ATOS left the receiving wallet in one transfer and was then split across five legs. The two largest were **117,904,709.467937262234305620 ATOS** into a Uniswap V3-style pool and **74,379,486.071044950383137790 ATOS** into Uniswap's V4 Pool Manager at `0x000000000004444c…8A90`. Three smaller legs, including ATOS-USDT pools, made up the remainder; the five amounts sum to the sale size. Nothing in the receipts points to wrongdoing by KyberSwap or Uniswap; they were the venues that cleared the tokens.

Blockaid's first public figure described about **201.05 million ATOS** sold on Kyber across about six transactions for about **$60,300**. That token count matches Atoshi's official figure and the router transfer. The sale we observed is one aggregator transaction with five pool legs, larger by the **222,163.06 ATOS** the deployer added, and the USDC matches Blockaid's dollar estimate.

At **12:02:11 UTC**, in [`0xedc929d0…cf79`](https://etherscan.io/tx/0xedc929d0d29555304b8c64d1a7239e532f39519213c5279a5c32fec7638bcf79), the same wallet called `sellGem` on MakerDAO's DssLitePsm at `0xf6e72Db5…3042` and received **60,340.589888 DAI**. When we checked later, that DAI was still in `0x5347eb18…d853`.

## What Atoshi and Investigators Say

At **19:33:48 UTC**, [@atoshiofficial](https://x.com/atoshiofficial/status/2126399106423967974) published an urgent security announcement. Users were told to pause buying, selling, trading and bridging ATOS until a further official notice. The team's preliminary findings were that a developer had opened a malicious Telegram phishing link, compromising a private key for a mainnet-bridge wallet, after which the attacker reached the Ethereum-side router and transferred approximately **201.05 million** ERC-20 ATOS. Those phishing details are Atoshi's account; the chain shows the deployer address signed the upgrade, not how that address was controlled.

On **28 November at 00:03:04 UTC**, Atoshi replied to an on-chain thread from TheMilesLab: "The possibility that the deployer's private key was compromised is consistent with our preliminary findings, but the full scope of the compromise still needs to be established." It said every administrative permission associated with the deployer should be reviewed and any compromised access revoked. In a separate reply, the project wrote that the compromised key and access to the phishing link "do not by themselves prove that a developer deliberately carried out the attack."

At **21:55:35 UTC** on 27 November — after a 21:03 UTC community note that the router still pointed at the drain implementation, held 0 ATOS, and accepted a simulated upgrade from the deployer key — the same deployer address sent [`0xa9a6c44c…4ac5`](https://etherscan.io/tx/0xa9a6c44c18828ffffad233ca7ab7abc660cd62580e0be8a4e2fdd751c3764ac5), an `execute` call to itself. The router granted the default admin role to `0x8512337a…9766`, granted another role to `0x629079dc…fddf`, and revoked those roles from the deployer. The transaction did not emit a new `Upgraded` event. A role change signed by the same key is not proof that the key is no longer in an attacker's hands, Atoshi later wrote that if the still-drainable-router report were verified, that would be grounds to withhold a security all-clear.

[0xCERT advisory 0xCERT-2026-0420](https://www.0xcert.com/advisory/0xCERT-2026-0420) summarized Blockaid's alert, recorded the about **$60,300** proceeds, and recommended avoiding the router until upgrade authority is rotated. Some secondary recaps printed a 210.5 million ATOS figure; that number does not match the receipts or Atoshi's and Blockaid's 201.05 million figure, and we do not use it.

## Lessons for Bridge Teams

**A single upgrade key is a full-control key.** The router did not have to contain a logic bug for the balance to leave. Once `upgradeToAndCall` was available to one address, that address could point the proxy at new code and move every token it still held in the same transaction. The [Reental RNT Lend drain](/blog/reental-rnt-lend-admin-upgrade-drain/) was the same class of failure: an admin upgrade replaced the code behind cash-holding proxies, and the reserves followed. Upgrade authority on a bridge router belongs behind a multisig and a timelock, not a single deployer account.

**Bridge keys keep failing in the same week.** The [Cyber bridge verifier-key mint](/blog/cyber-bridge-verifier-key-mint-exploit/) and the [Fusionist ACE bridge minter](/blog/fusionist-ace-bridge-minter-exploit/) were both accepted-message or accepted-mint failures after privileged credentials moved. Atoshi is the operational variant: the Ethereum router itself was upgraded. A pause that stops upgrades, mints and releases, plus a delay before new code can take effect, is what bounds the loss when one key is phished.

**Operational security is part of the audit surface.** A Telegram link is not a Solidity issue, but it became one the moment a key that could call `upgradeToAndCall` lived on a machine that opened it. Signing keys for upgradeable infrastructure should live on hardware or in a multisig workflow that cannot be exercised from a daily driver. Our [smart contract security checklist](/blog/smart-contract-security-checklist/) is a practical place to park review items for proxy admin paths, timelocks and key-holder procedures.

## What Users Should Know

Until Atoshi confirms on an official channel that the compromised upgrade key can no longer change the router and that the drain implementation is no longer live, users should treat bridging, trading and residual approvals as risky and revoke ATOS approvals granted to Atoshi contracts. Do not treat an explorer's USD mark on the 201 million token transfer as the loss; the sale cleared for **60,340.589888 USDC**. Whether holders are made whole is a question only Atoshi can answer.

## Key Addresses and Figures

- Ethereum block **26506387**, **11:57:11 UTC**, 27 November 2026
- Router proxy (victim): [`0xB562C02E69011b35Da88AFAdFB7dAAf44B552Cb9`](https://etherscan.io/address/0xB562C02E69011b35Da88AFAdFB7dAAf44B552Cb9)
- Deployer / upgrade sender: [`0xbCd29657cF7bbb85cbD4126e4d439DD63E983926`](https://etherscan.io/address/0xbCd29657cF7bbb85cbD4126e4d439DD63E983926)
- Drain implementation: [`0x344Cc8Cb48EFB898099Bf3172cBf2617F983ED1D`](https://etherscan.io/address/0x344Cc8Cb48EFB898099Bf3172cBf2617F983ED1D)
- Receiving wallet: [`0x5347eb180688aC203890F9E3ea49638Ad8EcD853`](https://etherscan.io/address/0x5347eb180688aC203890F9E3ea49638Ad8EcD853)
- ATOS token: [`0x4D0528598F916Fd1D8dc80e5f54a8fEEDcFd4b18`](https://etherscan.io/token/0x4D0528598F916Fd1D8dc80e5f54a8fEEDcFd4b18)
- Swept from proxy: **201,049,927.164872467838143983 ATOS**
- Added from deployer: **222,163.061456137908608218 ATOS**
- Sold on KyberSwap: **201,272,090.226328605746752201 ATOS** for **60,340.589888 USDC**, then the same amount of DAI

## Sources

- [Blockaid alert (27 Nov, 12:34:03 UTC)](https://x.com/blockaid_/status/2126293475805012448): ongoing compromised-key incident on Atoshi; drain-only implementation; about $60,300 realized
- [Blockaid follow-up](https://x.com/blockaid_/status/2126293680034103521): receiving wallet, example exploit transaction, victim proxy
- [ATOSHI official announcement (27 Nov, 19:33:48 UTC)](https://x.com/atoshiofficial/status/2126399106423967974): Telegram phishing as a preliminary finding; approximately 201.05 million ERC-20 ATOS transferred and sold; users asked to pause trading and bridging
- [ATOSHI reply on the deployer key (28 Nov, 00:03:04 UTC)](https://x.com/atoshiofficial/status/2126466872296227090): deployer-key compromise consistent with preliminary findings; full scope still to be established
- [0xCERT advisory 0xCERT-2026-0420](https://www.0xcert.com/advisory/0xCERT-2026-0420): Blockaid summary; about $60,300; advice to avoid the router until upgrade authority is rotated
- [Odaily flash (27 Nov)](https://www.odaily.news/zh-CN/newsflash/539628): Blockaid figures in Chinese, including about 201.05 million ATOS and $60,300
- [crypto.news (28 Nov)](https://crypto.news/atoshi-bridge-exploit-201-million-atos/): official announcement and Blockaid tracking
- Ethereum receipts for the upgrade, the 0.08 ETH and ATOS funding transfers, the KyberSwap sale and the DssLitePsm DAI conversion, read through a public Blockscout API

## Closing Thoughts

Atoshi did not lose this ATOS because the Ethereum proxy mis-computed a bridge transfer. It lost it because a single address could replace the router's code and, in the same transaction, empty the balance that code was supposed to guard. The later role-change, signed by the same deployer, is not yet a public all-clear.

If you are shipping a token bridge, an ERC-1967 router, or any contract whose reserves sit behind an upgradeable proxy, [talk to our team](/contact/) or check our [audit pricing](/pricing/) to have upgrade authority, timelocks and key-holder procedures reviewed before one phished signature is the first production test of those privileges.
