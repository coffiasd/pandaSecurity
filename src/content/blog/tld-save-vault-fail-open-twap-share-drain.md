---
draft: false
title: "TLD Save Vault Exploit: Fail-Open TWAP Drains $130K"
snippet: "A Uniswap V3 TWAP that fell back to spot price let a flash-loan attacker mint mispriced shares and drain about $130K from LifeDAO's TLD Save Vault."
image: {
    src: "https://picsum.photos/id/1067/1200/630.jpg",
    alt: "Illustration of a vault whose time-weighted price check falls back to a manipulable spot price"
}
publishDate: "2026-12-23 22:07"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "Oracle Manipulation",
    "ERC-4626",
    "Smart Contract Audit"
]
---

On **22 December 2026**, at 06:22 UTC, an attacker drained most of the **TLD Save Vault**, an ERC-4626 style savings vault run by LifeDAO on **Arbitrum**. A second transaction about 44 minutes later took what was left. The vault's reported assets fell from about **$130,361** to about **$2.56**, and the attacker's net proceeds across both transactions were about **$130,175** in USDC and USDT. In an on-chain message, the TLDSaveVault team said about **$130,400** belonging to **111 depositors** had been taken.

The vault was meant to value its Uniswap V3 liquidity position with a 30-minute time-weighted average price (TWAP). The verified strategy code, however, contains a fallback: if the TWAP query fails, it quietly uses the pool's current spot price instead. Right before the attack, the TWAP query did fail. That turned a manipulation-resistant design into one that trusted a price the attacker could move inside a single transaction.

## TL;DR

- **Protocol:** LifeDAO TLD Save Vault (`TLDSaveVault`), an ERC-4626 style vault.
- **Chain:** Arbitrum One.
- **Loss:** reported vault assets fell from 130,361.48 to 2.56; attacker net proceeds about 130,175 in stablecoins. The team reported about $130,400 taken from 111 depositors.
- **Root cause:** `SFUniswapV3Strategy._valuationSqrtPriceX96()` tried to read a 1,800-second TWAP and, in a `catch` block, fell back to `slot0()` spot price. The same price fed both share issuance on deposit and the valuation of mixed-token payouts on withdrawal.
- **Enabler:** about 380,000 USDT of flash-loaned capital from Morpho and Aave V3, used to move the USDC/USDT pool price.

## Background: How the Vault Values Its Shares

TLD Save Vault issues shares against the value of everything it holds, including a Uniswap V3 liquidity position in a USDC/USDT pool held by `SFUniswapV3Strategy`.

Because that position holds two tokens, the strategy converts both into one unit using a pool price. It has a configurable `twapWindow`. When the window is zero, it uses the spot price. When the window is nonzero, it asks the pool for tick cumulatives over that window and derives an average tick.

A TWAP is the standard defence against same-transaction price manipulation: moving a spot price for one block is cheap with borrowed capital, while moving a 30-minute average is not. The security of the share accounting therefore depended on the TWAP actually being used.

## Root Cause: A TWAP That Fails Open

The verified implementation of the strategy (implementation `0x5c1a809b482087c0ef664c9e42c04aeaeabae9bb`, confirmed as the strategy proxy's implementation at the exploit block) contains this logic. The excerpt below is shortened from the verified source:

```solidity
// Shortened excerpt from the verified SFUniswapV3Strategy source
function _valuationSqrtPriceX96() internal view returns (uint160 sqrtPriceX96_) {
    uint32 window = twapWindow;

    if (window == 0) {
        (sqrtPriceX96_,,,,,,) = pool.slot0();
        return sqrtPriceX96_;
    }

    // TWAP mode, but never revert totalAssets() if observe fails
    try pool.observe(secondsAgos) returns (int56[] memory tickCumulatives, uint160[] memory) {
        // average tick over the window, converted to a sqrt price
        ...
        return sqrtPriceX96_;
    } catch {
        (sqrtPriceX96_,,,,,,) = pool.slot0();
        return sqrtPriceX96_;
    }
}
```

The comment in the source states the design choice directly: the TWAP path should "never revert totalAssets() if observe fails". Uniswap V3's `observe()` reverts with `OLD` when the pool has not stored observations going back far enough for the requested window. Instead of refusing to price the vault in that case, the strategy treated the failure as permission to use the spot price.

On-chain reads confirm the preconditions:

- `twapWindow()` on the strategy returned **1,800** seconds before the attack, so the vault was configured for TWAP mode, not spot mode.
- A historical call to the pool's `observe([1800, 0])` at the block before the first exploit **reverted**.
- The vault's `totalAssets()` was **130,361.478030** before the first exploit.

A public analysis attributes the failure to insufficient observation history, about 1,557 seconds against the 1,800-second window. Either way, the fallback was live at the moment of the attack.

Failing open is the core mistake. An oracle that cannot produce its trusted value should stop the operation, not substitute a weaker value. Availability of `totalAssets()` was protected; correctness of `totalAssets()` was not.

### The same price drives deposits and withdrawals

The fallback price is not used in only one place. In `totalAssets()`, the strategy values its position at that price, the aggregator sums strategy values, and the vault adds idle assets. `deposit()` then mints shares with `previewDeposit()`, so an understated vault value produces too many shares.

On withdrawal, the strategy can pay out a mix of tokens. Its payout logic quotes the non-underlying token using the same `_valuationSqrtPriceX96()`. If that token is undervalued, a withdrawal recorded as a small amount can deliver a large quantity of real tokens. The vault's final check compares the **reported value** sent against the requested assets, so it passes when every number is consistent with the same wrong price.

## What Happened in the Transactions

The first exploit transaction is [`0x14ce35a2...abd96d`](https://arbiscan.io/tx/0x14ce35a216edfe50b756bab21473ef3b4ace06b98237a4187267bf3314abd96d), sent from `0xf722c805ed1888d4584a3ac92c958e281f036585` at 06:22:41 UTC in block 535,587,223. The sequence below follows the public analysis and the transaction receipt.

### 1. Borrow temporary capital

The attack contract received 100 USDC from the attacker, 100,000 USDT from Morpho and 280,000 USDT from Aave V3. Both loans were repaid within the same transaction.

### 2. Push the pool price

The attacker swapped 380,000 USDT for USDC in the USDC/USDT Uniswap V3 pool `0xbe3ad6a5669dc0b8b12febc03608860c31e2eef6`. According to the public analysis, the pool moved from tick 8 to tick 107,687, so the vault's mostly USDT position looked nearly worthless when priced in USDC.

### 3. Deposit while the vault looked small

The attack deposited **3,000 USDC**. Because the vault's reported value had collapsed, the deposit minted **31,546,717.50 shares**, against an existing supply of about **127,403 shares**. The analysis estimates that a normal deposit of the same size would have minted about 2,932 shares, so the attacker received roughly 10,760 times the fair amount and owned about 99.6% of the vault.

### 4. Partially restore the price and withdraw

A smaller swap moved the pool back part of the way, from tick 107,687 to tick 37,410, which raised the nominal value of the attacker's shares while USDT was still heavily undervalued. The attacker then redeemed the shares.

The vault recorded a withdrawal worth about **6,081 USDC**, but the tokens actually delivered included **129,428.39 USDT**, which the payout accounting valued at only about **3,072 USDC**. The liquidity for that payout came from the strategy removing its Uniswap V3 position.

### 5. Restore the price and repay

A final swap returned the pool to its original price, and the flash loans were repaid. The receipt shows the attack contract sending **109,852.485892 USDT** and **19,471.688842 USDC** to the attacker, after the attacker's 100 USDC input, for net proceeds of about **129,224 USDT/USDC-equivalent**.

The vault's `totalAssets()` read **1,032.70** at the end of that block.

### 6. A second pass

At 07:06:40 UTC, in transaction [`0xb8d012c2...d0a4`](https://arbiscan.io/tx/0xb8d012c2278e6e268d313f7c240960752ef25d793bfd2d9c45a444548402d0a4), the same attacker repeated the pattern against the remaining balance. That transaction sent about 949.97 USDT and 0.37 USDC to the attacker, and the vault's reported assets ended at **2.556531**.

## Why the Accounting Could Not See the Loss

Three design choices lined up:

1. **The oracle failed open.** A missing TWAP silently became a spot price.
2. **Share issuance trusted that price.** A deposit during the manipulated moment bought a claim on other depositors' assets.
3. **Withdrawals valued payouts with the same price.** Tokens leaving the vault were counted at the manipulated value, so the vault's own balance check could not detect that real value was leaving.

Each check was internally consistent with the others, but none asked whether the price source was currently trustworthy.

This pattern is closely related to other share-pricing incidents. In the [Bancor LM fund share accounting exploit](/blog/bancor-lm-fund-share-accounting-exploit/), a deposit was priced from a distorted valuation and received almost all of a fund's shares. The [CoreVault insurance pool spot price oracle exploit](/blog/corevault-insurancepool-spot-price-oracle-exploit/) shows the same underlying risk when a vault reads a spot price directly. For background on how borrowed capital makes these moves possible, see our overview of [flash loan attacks](/blog/flash-loan-attack/).

## Impact and Response

- Reported vault assets dropped from **130,361.478030** to **2.556531**, a reduction of about 99.998%.
- Combined attacker proceeds were about **130,175** in USDC and USDT, before gas and later bridging costs.
- The TLDSaveVault team posted an on-chain message on 22 December 2026 saying about **$130,400** belonging to **111 depositors** had been taken. It offered a **10% bounty**, about $13,000, for the return of **117,400 DAI**, with a reply deadline of **24 December 2026, 12:00 UTC**.

## Lessons for Vault Developers and Auditors

### For developers

- **Fail closed on oracle errors.** If a TWAP cannot be computed, deposits, withdrawals and any pricing-dependent action should revert. Do not substitute spot price.
- **Monitor oracle readiness.** A pool's observation history can be shorter than the configured window, for example after deployment or after cardinality changes. Check that `observe()` succeeds for the configured window before relying on it, and alert if it starts failing.
- **Value withdrawals by what actually leaves.** Where payouts can be made in several tokens, compare the economic value delivered against the shares burned, using a manipulation-resistant reference.

### For auditors

- **Read every `catch` block.** A `try/catch` around an oracle call is a common place for fail-open behaviour to hide.
- **Test the failure path, not just the happy path.** Simulate `observe()` reverting and check whether pricing continues with a weaker source.
- **Trace one price through the whole system.** Check whether the same valuation function feeds `totalAssets()`, share minting and withdrawal payouts.

## Key Addresses and Transactions

| Role | Address |
|---|---|
| TLD Save Vault proxy | [`0x6d1bd94cd572e51aa018ae6bf909ba61f8f8d4f9`](https://arbiscan.io/address/0x6d1bd94cd572e51aa018ae6bf909ba61f8f8d4f9) |
| Uniswap V3 strategy proxy | [`0x2e9db0a46ab897d0e1e08cca9157d06b61f8112e`](https://arbiscan.io/address/0x2e9db0a46ab897d0e1e08cca9157d06b61f8112e) |
| Strategy implementation | [`0x5c1a809b482087c0ef664c9e42c04aeaeabae9bb`](https://arbiscan.io/address/0x5c1a809b482087c0ef664c9e42c04aeaeabae9bb) |
| USDC/USDT Uniswap V3 pool | [`0xbe3ad6a5669dc0b8b12febc03608860c31e2eef6`](https://arbiscan.io/address/0xbe3ad6a5669dc0b8b12febc03608860c31e2eef6) |
| Attacker | [`0xf722c805ed1888d4584a3ac92c958e281f036585`](https://arbiscan.io/address/0xf722c805ed1888d4584a3ac92c958e281f036585) |
| First exploit transaction | [`0x14ce35a216edfe50b756bab21473ef3b4ace06b98237a4187267bf3314abd96d`](https://arbiscan.io/tx/0x14ce35a216edfe50b756bab21473ef3b4ace06b98237a4187267bf3314abd96d) |
| Second exploit transaction | [`0xb8d012c2278e6e268d313f7c240960752ef25d793bfd2d9c45a444548402d0a4`](https://arbiscan.io/tx/0xb8d012c2278e6e268d313f7c240960752ef25d793bfd2d9c45a444548402d0a4) |

## Sources

- [TLDSaveVault team on-chain message, relayed by DefimonAlerts on X](https://x.com/DefimonAlerts/status/2135311009539568117) (22 December 2026, 09:46 UTC): about $130,400 taken from 111 depositors, 10% bounty for 117,400 DAI, deadline
- [Public exploit report (GitHub gist)](https://gist.github.com/saulcapital/84208391c7870587c4a1d74908fdf8ff): root cause, transaction sequence, share amounts, ticks and contract addresses
- [RektRadar: Web3 Daily Exploits, 23 Dec 2026](https://rektradar.xyz/web3-daily-exploits-23-dec-2026-paribu-13-6m-looputo-438k-tldsave/): incident summary, loss and team bounty
- [Crypto hacks digest on X, 23 December 2026](https://x.com/officer_secret/status/2135790169563308529): Arbitrum, flash-loan Uniswap V3 price manipulation and fail-open TWAP fallback
- Arbitrum transaction receipts, vault `totalAssets()` at the surrounding blocks, strategy `twapWindow()`, the strategy proxy's implementation slot, the pool's `observe()` result, and the verified strategy source on Sourcify, checked 24 December 2026 (Asia/Shanghai)

## Closing Thoughts

The TLD Save Vault was configured to use a TWAP, which is the right choice on paper. The weakness was the branch that ran when the TWAP was unavailable, and that branch also decided the price for minting shares and paying out assets.

If you build vaults, strategies or any contract that prices shares from an oracle, [contact Panda Security](/contact/) for a review of your oracle failure paths and share accounting, or see our [audit pricing](/pricing/).
