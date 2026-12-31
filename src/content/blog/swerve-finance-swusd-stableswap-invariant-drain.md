---
draft: false
title: "Swerve Finance swUSD Pool Exploit: How a Collapsed StableSwap Invariant Minted 64 Million LP Tokens"
snippet: "On December 28, 2026, the Swerve Finance swUSD pool was drained after repeated swaps pushed its stored USDC balance down to 1 unit. The StableSwap invariant D fell to about 236,033 while the pool still held about 53.16 million in other stablecoins, and a 7 million USDC deposit then minted about 64.02 million swUSD."
image: {
    src: "https://fastly.picsum.photos/id/180/1200/630.jpg?hmac=0vBlnkjijc9-aEkXCIDYcrStjYXvEjs5q7nuLM-QuI4",
    alt: "Swerve Finance swUSD pool exploit"
}
publishDate: "2026-12-31 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "StableSwap",
    "Curve"
]
---

On December 28, 2026, the swUSD pool on Swerve Finance was drained. It is the DAI/USDC/USDT/TUSD pool on Ethereum, and it runs Curve's old y pool code through a delegatecall.

The first attacker used flash loans and kept swapping DAI, USDT and TUSD into USDC, until the pool's stored USDC balance was 1, which is 0.000001 USDC. The pool still held about 53.16 million of the other stablecoins. The invariant D, which this pool uses to price LP shares, had fallen to about 236,033. Before the attack it was about 301,184.

The attacker then deposited 7 million USDC. `add_liquidity` minted about 64.02 million swUSD, 99.56% of the LP supply. Those shares were burned with `remove_liquidity_imbalance`, which paid out DAI, USDC, USDT and TUSD that were already in the pool. The first attack turned the proceeds into about 37.75 ETH.

Other addresses repeated the same path. Later estimates put the total loss at about $301,200, and the pool was left with almost nothing. The owner is the zero address, and `kill_me` could only be called during the first 60 days after deployment, so the pool could not be paused.

## The Share Calculation

The share calculation is the part that broke.

`get_D` solves the StableSwap invariant from the balances in the pool at that moment. `add_liquidity` does not mint from the dollar value of the deposit. It mints from the change in D:

```vyper
def get_D(xp: uint256[N_COINS]) -> uint256:
    ...
    for _i in range(255):
        D_P: uint256 = D
        for _x in xp:
            D_P = D_P * D / (_x * N_COINS + 1)
        Dprev = D
        D = (Ann * S + D_P * N_COINS) * D / ((Ann - 1) * D + (N_COINS + 1) * D_P)
        ...
    return D

# add_liquidity prices the new shares from the change in D
mint_amount = token_supply * (D2 - D0) / D0
```

That works while D stays close to the tokens sitting in the pool. It stopped working once USDC was down to its smallest unit.

Just before the deposit, the stored balances were about 33.83 million DAI, 0.000001 USDC, 19.12 million USDT and 209,039 TUSD. Added together, that is about 53.16 million. D was about 236,033, less than half a percent of those balances.

StableSwap defines D through the product of the balances. When one of them is almost zero, that product pulls D far below the tokens the pool actually holds. The mint formula still uses this D as the base.

Adding 7 million USDC filled the missing side back in, and D rose to about 55.07 million. Measured against a D0 of about 236,033, that increase was huge. The existing LP supply was about 281,176, and the deposit minted about 64.02 million swUSD.

`remove_liquidity_imbalance` lets the caller choose which coins to withdraw. The amount of swUSD burned is again based on D, so a share of 99.56% could take most of each balance, including assets deposited by earlier liquidity providers. The flash loans were repaid from that withdrawal.

## How to Prevent the Same Problem

A pool that copies this calculation needs a guard for the case where one balance is almost empty.

One guard is a minimum balance for each coin, checked after swaps and liquidity changes. The last swaps here pushed USDC down to 1 unit, and a minimum would have stopped them.

Another guard is to compare the LP minted by a deposit with the value that was deposited. Here 7 million USDC minted about 64.02 million swUSD. A deposit that receives far more LP than the value it added should revert.

D can also be checked against the sum of the balances. In a stablecoin pool those two numbers should stay in the same range. A D of about 236,033 next to balances of about 53.16 million is a reason to reject the transaction.

Teams that fork an old Curve pool should test that copied code with one reserve pushed close to zero, including the deposit and the imbalanced withdrawal that follow. It is also worth keeping an owner that can pause the pool. This pool had already given that up.

If you have an audit question, you can find us at [https://www.panda-security.xyz](https://www.panda-security.xyz).
