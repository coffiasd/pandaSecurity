---
draft: false
title: "Butter Network Router V3 Exploit: How a Memory Corruption Bug Drained $2.8M"
snippet: "An unchecked memory offset in Butter Network's legacy Router V3 allowed malicious ERC20 return data to overwrite validated callback parameters and exploit existing token approvals."
image: {
    src: "https://picsum.photos/id/180/1200/630.jpg",
    alt: "Butter Network Router V3 exploit"
}
publishDate: "2026-12-25 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "EVM Memory"
]
---

On December 24, 2026, Butter Network's legacy Router V3 was exploited, resulting in an estimated $2.8M in losses across multiple chains.

The attacker exploited an unchecked memory offset in `SwapCall._callBack`. By overwriting Solidity's free memory pointer, a malicious ERC20 token could use its `approve()` return data to replace the router's callback target and calldata after validation had already passed.

The router subsequently executed a malicious `transferFrom()` using existing user allowances.

We analyzed the Ethereum attack transaction and reproduced the vulnerability on a Foundry fork at block **26,699,631**, one block before the exploit.

## Vulnerability

The issue is in `contracts/abstract/SwapCall.sol`:

```solidity
uint256 offset = callParam.offset;
bytes memory callPayload = callParam.data;

if (offset > 35) {
    assembly {
        mstore(add(callPayload, offset), _amount)
    }
}

_checkApprove(callParam.target, callPayload);
```

The router accepts a caller-controlled `offset`, but only checks its lower bound.

In Yul, `add()` wraps modulo \(2^{256}\). The attacker used this behavior to make the calculated memory address equal `0x40`, Solidity's free memory pointer.

The first attack call used:

```text
_amount     = 2176 = 0x880
callPayload = 0xa44

offset      = 2^256 - 0xa04
```

Therefore:

```text
0xa44 + (2^256 - 0xa04)
= 2^256 + 0x40
≡ 0x40
```

The assembly instruction effectively became:

```solidity
mstore(0x40, 0x880);
```

This moved Solidity's free memory pointer backwards, into memory already occupied by `CallbackParam` and `callPayload`.

## Exploit Flow

The attack relies on a malicious ERC20 token returning crafted data during `safeIncreaseAllowance()`.

The execution sequence is:

**1. Pass the callback validation**

Initially, the callback target is the approved 1inch V5 router:

```text
target = 0x1111111254EEB25477B68fb85Ed929f73A960582
```

The original calldata starts with `0xdeadbeef`, which is not blacklisted.

Consequently, `_checkApprove()` passes.

**2. Trigger memory corruption**

The router then executes:

```solidity
IERC20(_token).safeIncreaseAllowance(
    callParam.approveTo,
    _amount
);
```

Here, `_token` is controlled by the attacker.

During the approval operation, the malicious token returns 384 bytes of crafted data.

Because the free memory pointer now contains `0x880`, Solidity allocates the return-data buffer over the existing callback parameters and calldata.

The crafted return data overwrites:

| Memory field          | Original value    | Overwritten value       |
| --------------------- | ----------------- | ----------------------- |
| `callParam.target`    | 1inch V5          | ATH token               |
| `callParam.approveTo` | `0xbeef`          | `0`                     |
| `callParam.offset`    | Huge offset       | `0`                     |
| `callParam.receiver`  | Original receiver | Attacker                |
| `callPayload.length`  | `100`             | `100`                   |
| `callPayload.data`    | `0xdeadbeef...`   | `transferFrom` calldata |

The first return-data word is `1`, allowing SafeERC20's return-value check to succeed.

**3. Execute the overwritten callback**

After `safeIncreaseAllowance()` returns, the router continues:

```solidity
(_result, ) = callParam.target.call{
    value: callParam.extraNativeAmount
}(callPayload);
```

However, both `callParam.target` and `callPayload` have already been overwritten.

The router now executes:

```text
Target: ATH token contract

Function: transferFrom(
    victim,
    attacker,
    amount
)
```

The ATH token sees Butter Router V3 as `msg.sender`.

Since the victim had previously approved the router to spend their ATH, the transfer succeeds.

The original selector blacklist is ineffective because it was checked before the memory corruption. No second validation occurs before the final external call.

## On-chain Evidence

The Ethereum attack transaction:

`0x3cf43ecc5cf0583f81bdb8a25f7800ccdb37f14abea3393d5f2d49c9ee4d13ca`

Block: `26,699,632`

The attack helper made **207 calls** to `ButterRouterV3.swapAndCall()`.

In the first call, the router executed:

```text
ATH.transferFrom(
    0x34703D0d99b3752eDA1de4DD234b9A412Dca6856,
    0x7302D08EfB89d60815B4016EB0390AC90D011E0f,
    50145784641835151930772
)
```

The transferred amount was **50,145.784641835155 ATH**, matching the victim's entire balance.

At block `26,699,631`, immediately before the attack:

- ATH balance: `50,145.784641835155 ATH`
- Allowance to Router V3: `type(uint256).max`

We also confirmed that the attacker's fake token reported a zero router balance. The router's balance accounting therefore did not detect the ATH transfer, since it only tracked the malicious source token.

The same attack pattern was reported on BNB Chain, Arbitrum, Base and subsequently Tron. Public loss estimates later exceeded $3M, although exact totals vary between reports.

## Root Cause and Fix

The root cause is the unchecked offset used in inline assembly.

A bounds check must ensure that the entire 32-byte write remains within the allocated data buffer.

For example, following the existing offset convention:

```solidity
if (
    offset > 35 &&
    offset <= callPayload.length
) {
    assembly {
        mstore(add(callPayload, offset), _amount)
    }
}
```

The same pattern also exists in:

- `SwapCall._makeMixSwap`
- `SwapCall._makeAggFill`

All three locations require review and proper bounds validation.

Additional protections should include:

- Avoid unchecked assembly arithmetic with caller-controlled values.
- Revalidate callback targets and selectors immediately before external execution.
- Treat ERC20 return data as untrusted input.
- Restrict arbitrary callback targets and source tokens.
- Test extreme offsets and oversized token return data.

Since Router V3 is not upgradeable, the deployed implementation cannot be patched. Users who previously approved the contract should revoke their allowances.

## Conclusion

This exploit did not require compromising user wallets. It turned an existing router allowance into an arbitrary token transfer through memory corruption.

The critical mistake was allowing an unbounded offset to overwrite Solidity's free memory pointer. A malicious token then used its return data to replace callback parameters that had already passed validation.

For protocols relying on routers, aggregators or external callback execution, memory manipulation and approval flows deserve the same attention as the main business logic.

PandaSecurity provides smart contract security reviews focused on identifying these implementation-level vulnerabilities. [Contact our team](/contact/) or check our [audit pricing](/pricing/).
