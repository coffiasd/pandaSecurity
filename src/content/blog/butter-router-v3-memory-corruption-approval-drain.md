---
draft: false
title: "Butter Network Router V3 Exploit: A Wrapped Offset Drains $2.8M in Approvals"
snippet: "A caller-controlled memory offset in Butter Network's legacy Router V3 let a malicious token's return data overwrite the router's validated callback target and calldata, turning old user approvals into a multi-million-dollar drain."
image: {
    src: "https://picsum.photos/id/180/1200/630.jpg",
    alt: "Illustration of the Butter Network Router V3 exploit: a wrapped memory offset rewinds Solidity's free memory pointer so a malicious token's return data overwrites the validated callback target and calldata"
}
publishDate: "2026-12-25 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "DeFi Exploit",
    "EVM Memory",
    "Token Approvals",
    "Smart Contract Audit"
]
---

On **24 December 2026**, starting at **10:26:35 UTC**, an attacker drained tokens from wallets that had approved **Butter Network's legacy Router V3** on Ethereum. Nobody in those wallets signed a transaction that day. The attacker used old ERC20 allowances to the router and exploited a memory-corruption bug in its `swapAndCall` path.

The vulnerable contract is `ButterRouterV3` at `0xEE030ec6F4307411607E55aCD08e628Ae6655B86`. Public estimates from SlowMist and Blockaid put the initial loss at about **$2.8 million** across Ethereum, BNB Chain, Arbitrum and Base, with the same pattern later reported on Tron. The same router address had been deployed on several chains.

At the center of the incident is one missing upper-bound check. In `SwapCall._callBack`, a caller-supplied `offset` is used in inline assembly to write `_amount` into memory:

```solidity
if (offset > 35) {
    assembly {
        mstore(add(callPayload, offset), _amount)
    }
}
```

Because `add` in assembly wraps modulo 2^256, an attacker can choose an `offset` that turns `callPayload + offset` into `0x40` — Solidity's free memory pointer. Rewinding that pointer lets a malicious token's `approve()` return data overwrite the callback struct and calldata after `_checkApprove()` has already passed. The router then calls `transferFrom(victim, attacker, amount)` with itself as `msg.sender`, spending approvals users had given to the router.

We verified the mechanism against the real Ethereum attack transaction, decoded the trace and calldata, and reproduced the drain in a local Foundry fork at block **26,699,631**, one block before the exploit. This article is a defensive post-mortem; it explains the bug from first principles and shows what builders can change.

## TL;DR

- **Target:** `ButterRouterV3` at `0xEE030ec6F4307411607E55aCD08e628Ae6655B86` on Ethereum and other chains.
- **When:** 24 December 2026, from 10:26:35 UTC; attack transaction in Ethereum block **26,699,632**.
- **Loss:** public reports put the initial multi-chain loss at about **$2.8M**; one Ethereum transaction alone configured **207** `swapAndCall` calls. A single first call drained **50,145.78 ATH** from one wallet.
- **Root cause:** `SwapCall._callBack()` used a caller-supplied `offset` in `mstore(add(callPayload, offset), _amount)` without checking an upper bound. Assembly `add` wrapped, overwriting the free memory pointer at `0x40`.
- **Impact:** a fake ERC20's `approve()` returned 384 crafted bytes; Solidity copied them into the rewound memory, overwriting `CallbackParam.target`, `receiver`, `callPayload` length and data after `_checkApprove()` passed. The router then executed token `transferFrom(victim, attacker, amount)`.
- **Who was affected:** any wallet that had a live token allowance to the router. No victim signature or transaction was required.
- **Fix direction:** bound `offset` to the calldata length (at all three `mstore` sites), re-validate target and selector immediately before the call, stop treating arbitrary ERC20 return data as trustworthy, and move away from selector blacklists.

## What Happened

On 24 December 2026, a wallet `0x7302D08EfB89d60815B4016EB0390AC90D011E0f` deployed an attack contract at `0x2b6a19d435893a8d9fc049fa466f7d32ad697286` in transaction `0xd5789097...a71ab06`. It then called that helper in transaction `0x3cf43ecc5cf0583f81bdb8a25f7800ccdb37f14abea3393d5f2d49c9ee4d13ca` (block 26,699,632, 10:26:35 UTC). A second transaction `0x45b0a356...483e1` followed in the same block.

The helper's call trace contains **207 calls** to `ButterRouterV3.swapAndCall(...)`. Before each one, the helper configured a malicious token at `0xa775CFDb11DFa6Aa53bF0aa639Ad08Bed095c4dC` with a victim's token address, victim address and amount. In the first router call, the router ended up calling Aethir's ATH token:

```text
0xbe0Ed4138121EcFC5c0E56B40517da27E6C5226B::transferFrom(
    0x34703D0d99b3752eDA1de4DD234b9A412Dca6856,
    0x7302D08EfB89d60815B4016EB0390AC90D011E0f,
    50145784641835151930772
) => true
```

That was the victim's entire ATH balance: **50,145.784641835155 ATH**. The victim had approved Router V3 for an unlimited amount.

The same behavior was reported on other chains. Blockaid and SlowMist flagged the exploit on Ethereum, BNB Chain, Arbitrum and Base, and later alerts said the pattern reached Tron. Public loss estimates started around **$2.8M** and rose above **$3M** as more chains were counted. The exact totals are still reported ranges; the Ethereum transaction above is what we inspected directly.

### Timeline

- **24 Dec 2026, 10:26:35 UTC** — Ethereum attack transaction lands in block 26,699,632; helper makes 207 `swapAndCall` calls.
- **24 Dec 2026, morning UTC** — Blockaid and SlowMist publish alerts; Butter Network tells users to revoke approvals to `0xEE030ec6F4307411607E55aCD08e628Ae6655B86` on every chain.
- **After the alerts** — Copycat transactions continue against the same legacy router. Because the contract is not upgradeable, the code cannot be patched; the only safe action for users is to revoke approvals.

## What You Need to Know First

This bug is a stack of EVM and Solidity details. You do not need to write Solidity, but five ideas make the rest of the article much easier to follow.

### 1. Memory is a temporary scratchpad

Every contract call gets a fresh **memory** area: a flat array of bytes, addressed `0x00`, `0x01`, `0x02`, ... It is not persistent storage and it is not shared between calls. When the router calls a token contract, the token gets its own memory; the router keeps its own.

### 2. A `bytes` value in memory has a length word and data

A `bytes memory callPayload` is represented by a pointer to a block of memory that starts with a 32-byte length:

```text
address A          : 32-byte length = 100
address A + 0x20   : the 100 bytes of data
```

In the exploit, `callPayload` pointed at `0xa44`. So the length was at `0xa44`, and the data started at `0xa64`.

### 3. Address `0x40` holds Solidity's free memory pointer

EVM itself does not attach a special meaning to `0x40`; it is a Solidity compiler convention. At the start of execution, the compiler writes `0x80` into the 32-byte slot at `0x40`:

```text
0x00 ~ 0x3f : scratch space
0x40 ~ 0x5f : free memory pointer  <-- the next free memory address
0x60 ~ 0x7f : zero slot
0x80 ...    : dynamic memory starts here
```

Whenever Solidity allocates new dynamic memory — for a `new bytes`, an `abi.encode`, or the return data of an external call — it reads `mload(0x40)`, uses that address, and then writes a larger address back to `0x40`. In correct execution, this pointer only moves forward. Memory has no allocation table and no per-object bounds metadata; the compiler simply trusts the number in `0x40`.

### 4. External call return data is copied into newly allocated memory

When Solidity code says:

```solidity
(bool success, bytes memory returndata) = target.call(data);
```

the compiler must place the raw bytes returned by `target` somewhere. After the EVM `CALL` returns, the generated code reads the return-data size, allocates a `bytes` buffer using the current free memory pointer at `0x40`, and copies the return data there. The library then checks whether that buffer is empty or decodes its first 32 bytes as `true`.

### 5. Function selectors and token approvals

Every Solidity function call starts with a 4-byte **selector**. For example:

- `transferFrom(address,address,uint256)` → `0x23b872dd`
- `approve(address,uint256)` → `0x095ea7b3`

Router V3 has a `funcBlackList` that includes `transferFrom`'s selector, and `_checkApprove()` rejects calls to non-allowlisted targets or blacklisted selectors. At the same time, many users had granted the router an ERC20 **allowance**: permission for the router to call `transferFrom` on their tokens. That allowance is the asset the attacker ultimately spent.

## The Bug in Plain English

### The vulnerable function

The bug lives in `contracts/abstract/SwapCall.sol`, in the internal `_callBack` function used by `swapAndCall` and `onReceived`:

```solidity
function _callBack(
    uint256 _amount,
    address _token,
    CallbackParam memory callParam
) internal returns (uint256 _callAmount) {
    _callAmount = _getBalance(_token, address(this));

    uint256 offset = callParam.offset;          // caller-controlled
    bytes memory callPayload = callParam.data;  // caller-controlled bytes

    if (offset > 35) {                          // lower bound only
        //32 length + 4 funcSig
        assembly {
            mstore(add(callPayload, offset), _amount)
        }
    }

    _checkApprove(callParam.target, callPayload); // allowlist + selector blacklist

    ...
    if (_amount != 0) IERC20(_token).safeIncreaseAllowance(callParam.approveTo, _amount);
    (_result, ) = callParam.target.call{value: callParam.extraNativeAmount}(callPayload);
    ...
}
```

`_checkApprove()` is:

```solidity
function _checkApprove(address _callTo, bytes memory _calldata) private view {
    address wTokenAddr = wToken;
    if (_callTo != wTokenAddr && (!approved[_callTo])) revert Errors.NO_APPROVE();

    bytes4 sig = _getFirst4Bytes(_calldata);
    if (funcBlackList[sig]) revert Errors.CALL_FUNC_BLACK_LIST();
    ...
}
```

The function is trying to do something reasonable: let a caller specify a callback target and calldata, let the caller patch an amount into the calldata at a chosen offset, then verify the target is allowlisted and the selector is safe before calling it.

The problem is that the amount-patching step accepts an offset from the caller and only checks that the offset is not too **small**. It never checks that the offset is not too **large**.

### Step 1: a huge offset wraps to `0x40`

In the real attack, the calldata for the first `swapAndCall` used:

```text
_amount     = 2176 = 0x880
offset      = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff5fc
            = 2^256 - 0xa04
callPayload = 0xa44
```

The inline assembly computes `add(callPayload, offset)`. Unlike normal Solidity 0.8 arithmetic, Yul `add` does not revert on overflow; it wraps modulo 2^256:

```text
0xa44 + (2^256 - 0xa04)
= 2^256 + 0x40
≡ 0x40  (mod 2^256)
```

So the code that looked like "write the amount into the calldata buffer" actually became:

```solidity
mstore(0x40, 0x880)
```

It overwrote the free memory pointer.

### Step 2: Solidity's allocator is now pointed backwards

In this call layout, the router had already decoded the callback data into memory. `CallbackParam` started at `0x984`, and `callPayload` was at `0xa44`:

```text
0x0984  CallbackParam.target            = 1inch V5 (allowlisted)
0x09a4  CallbackParam.approveTo         = 0x000...bEEF
0x09c4  CallbackParam.offset            = 2^256 - 0xa04
0x09e4  CallbackParam.extraNativeAmount = 0
0x0a04  CallbackParam.receiver          = attacker
0x0a24  CallbackParam.data pointer      = 0xa44
0x0a44  callPayload length              = 100
0x0a64  callPayload data                = 0xdeadbeef followed by zeros
```

Before the `mstore`, the free memory pointer at `0x40` would have pointed *above* all of this, so any new allocation would land in untouched memory.

After `mstore(0x40, 0x880)`, the allocator believes the next free block starts at `0x880` — **before** the `CallbackParam` and `callPayload` shown above. From Solidity's point of view, `0x880` onward is free space. In reality, `0x984` through `0xae4` already contains live data.

### Step 3: the validation check passes on the old data

Next, the code runs:

```solidity
_checkApprove(callParam.target, callPayload);
```

At this moment, memory has not been overwritten yet. `callParam.target` is the allowlisted 1inch router, and `callPayload` starts with `0xdeadbeef`, which is not on the blacklist. The check passes.

Nothing in `_checkApprove` knows that the free memory pointer is now pointing backwards. It only reads the fields it is given.

### Step 4: `safeIncreaseAllowance` calls the attacker's token

After the check, `_callBack` executes:

```solidity
IERC20(_token).safeIncreaseAllowance(callParam.approveTo, _amount);
```

Here `_token` is the attacker's fake ERC20. OpenZeppelin's `SafeERC20` does two things:

```solidity
uint256 oldAllowance = token.allowance(address(this), spender);
_callOptionalReturn(token, abi.encodeWithSelector(token.approve.selector, spender, oldAllowance + value));
```

and `_callOptionalReturn` calls `Address.functionCall`, which eventually executes:

```solidity
(bool success, bytes memory returndata) = target.call{value: value}(data);
```

That `bytes memory returndata` is the crucial allocation. The compiler needs memory for the token's return data. It loads the free memory pointer from `0x40`, which is now `0x880`, and starts allocating from there.

The attacker's token's `approve(0xbeef, 2176)` returns **384 bytes** of crafted data:

| Return word | Value | What it overwrites |
| --- | --- | --- |
| word0 | `1` | Makes SafeERC20's `abi.decode(returndata, (bool))` succeed |
| word1 | ATH token address | `CallbackParam.target` |
| word2 | `0` | `CallbackParam.approveTo` |
| word3 | `0` | `CallbackParam.offset` |
| word4 | `0` | `CallbackParam.extraNativeAmount` |
| word5 | attacker address | `CallbackParam.receiver` |
| word6 | `0` | `CallbackParam.data` pointer field |
| word7 | `0x64` (100) | `callPayload.length` |
| word8-11 | `transferFrom(victim, attacker, amount)` padded to 128 bytes | `callPayload` contents |

Because the free memory pointer had been rewound to `0x880`, the compiler's normal allocation for `returndata` is placed in memory that overlaps the old `CallbackParam` and `callPayload`. After the small allocations for `allowance()` and the `approve` call data, the 384-byte return buffer lands around `0x964`–`0xae4`, covering:

```text
0x0964  return-data word0 (1)
0x0984  CallbackParam.target             <- word1 (ATH token)
0x09a4  CallbackParam.approveTo          <- word2 (0)
0x09c4  CallbackParam.offset             <- word3 (0)
0x09e4  CallbackParam.extraNativeAmount  <- word4 (0)
0x0a04  CallbackParam.receiver           <- word5 (attacker)
0x0a24  CallbackParam.data pointer       <- word6 (0)
0x0a44  callPayload.length (0x64)        <- word7
0x0a64  callPayload.data (100 bytes)     <- word8..11 (transferFrom calldata)
0x0ae4  end of 384-byte return data
```

The important point: this is not the return value being "written into calldata" by design. It is written to what Solidity believes is fresh memory because `0x40` was changed to a lower address. Memory has no guard rails; overlapping allocations silently corrupt old objects.

### Step 5: the callback call uses the overwritten fields

After `safeIncreaseAllowance` returns, `_callBack` runs:

```solidity
(_result, ) = callParam.target.call{value: callParam.extraNativeAmount}(callPayload);
```

But `callParam.target` is no longer 1inch. It is now the ATH token contract. And `callPayload` — although the local variable still points at `0xa44` — now has length 100 and data `transferFrom(victim, attacker, amount)`.

So the router makes this call:

```text
msg.sender = ButterRouterV3
target     = ATH token contract
calldata   = transferFrom(victim, attacker, amount)
```

The ATH contract checks its own allowance table. The victim had approved ButterRouterV3 for an unlimited amount, so ATH accepts the call and moves the victim's tokens to the attacker.

The blacklist never catches `transferFrom`'s selector (`0x23b872dd`): `_checkApprove` ran on the original `0xdeadbeef` payload before the overwrite, and there is no second check after the external call. The malicious token's extra return data is ignored by SafeERC20's `abi.decode(returndata, (bool))` after the first word is read, but the full 384 bytes have already been copied into memory.

### Why the router's accounting still passed

The attacker's fake token always reported a router balance of 0. `_callBack` only measures the balance change of `_token` (the fake token), so it computed `callAmount = 0`; the native-balance check only verifies that ETH did not decrease. The ATH transfer was invisible to both checks. The transaction completed normally.

### The one-line bug

At the center of all this is a single missing upper bound:

```solidity
// Vulnerable: only checks the lower bound
if (offset > 35) { ... }

// Safer: also require the write to stay inside the bytes data
if (offset > 35 && offset <= callPayload.length) {
    assembly {
        mstore(add(callPayload, offset), _amount)
    }
}
```

The same unchecked pattern exists in two other functions in the same file:

- `SwapCall._makeMixSwap` (`mstore(add(callData, offset), _amount)`)
- `SwapCall._makeAggFill` (`mstore(add(callData, offset), _amount)`)

All three need bounds checks and should avoid unchecked assembly arithmetic on caller-controlled values.

## What the Attack Transaction Shows

We fetched the Ethereum transaction with a public RPC and traced it with a `callTracer`. The raw data confirms each step:

- The first `swapAndCall` input is 772 bytes.
- `_srcToken` = `0xa775CFDb...095c4dC` (attacker-deployed fake token).
- `_amount` = `2176` (`0x880`).
- `_swapData` is empty.
- `_callbackData` decodes to:
  - `target` = `0x1111111254EEB25477B68fb85Ed929f73A960582` (1inch V5; `approved == true` at the time)
  - `approveTo` = `0x000...bEEF`
  - `offset` = `2^256 - 0xa04`
  - `extraNativeAmount` = 0
  - `receiver` = attacker address
  - `data` = `0xdeadbeef` plus 96 zero bytes (length 100)
- `_permitData` and `_feeData` are empty.
- The router's `getFeeDetail` call at the time returned zero fees: `routerFeeRate == 0` and `routerFixedFee == 0`.
- The fake token's `approve(0xbeef, 2176)` returned a 384-byte payload with the word layout shown above.
- Immediately after, the router called `0xbe0Ed413...` (ATH) with `transferFrom(victim, attacker, 50145784641835151930772)`, which returned `true`.

At block **26,699,631** — one block before the attack — the victim's ATH balance was `50,145.784641835155 ATH` and its allowance to the router was `type(uint256).max`. The drained amount matched the entire balance. The router's `feeManager` was `0x0`, `feeReceiver` was `0x51C700e5bE790C91F14D42F85ca90aed9f2D142e`, `routerFeeRate` and `routerFixedFee` were 0, and 1inch V5 was approved.

## The Fork Proof

To make sure the mechanism was understood and not just repeated from an alert, we reproduced it on an Ethereum mainnet fork at block **26,699,631**, one block before the real exploit.

The test deploys a fake ERC20 whose:

- `balanceOf` returns 0,
- `transferFrom` and `transfer` return empty data (matching the real malicious token),
- `approve(0xbeef, ...)` returns the 384-byte crafted returndata,
- other `approve` calls return empty data.

It then calls `ButterRouterV3.swapAndCall` with the same shape of parameters as the real attack: `transferId = 0`, fake token as `_srcToken`, `_amount = 2176`, empty swap data, callback target 1inch V5, `approveTo = 0xbeef`, `offset = 2^256 - 0xa04`, 100-byte dummy data starting with `0xdeadbeef`, empty permit and fee data.

The result:

```text
[PASS] testExploitDrainsVictimApprovedTokens()

victim ATH before: 50145784641835151930772
victim ATH after : 49145784641835151930772
drained ATH      : 1000000000000000000000
```

The trace shows the fake token's `approve(0xbeef, 2176)` returning 384 bytes, followed by:

```text
0xbe0Ed413...::transferFrom(victim, 0xBEEFCAFE, 1000e18)
  emit Transfer(from: victim, to: 0xBEEFCAFE, amount: 1000e18)
  => true
```

One detail from the reproduction is worth noting. The first version of the PoC failed with `CALL_BACK_FAIL`: the fake token returned 32 bytes from `transferFrom` instead of empty data, which shifted the memory allocator by 0x20 bytes and made the 384-byte returndata miss the `target` field. Once the fake token matched the real trace's return-data sizes, the overwrite aligned and the drain succeeded. That sensitivity is itself part of the lesson: the exploit depends on exact memory layout after the free memory pointer is rewound.

## Why Leftover Approvals Make This Worse

The router did not need to hold user funds for the attack to work. The value was in the **allowances** users had granted to the router's address. A user who once swapped through Butter Router V3 and left an unlimited approval had effectively authorized the router to move their tokens at any future time. The vulnerability turned that authorization into an arbitrary-call primitive.

This is the same pattern seen in other approval-drain incidents:

- [Pennysia Settlement exploit](/blog/pennysia-settlement-arbitrary-call-approval-drain/), where an arbitrary external call spent leftover user approvals.
- [Avalanche Safe stale approval exploit](/blog/avalanche-safe-stale-approval-createcall-exploit/), where approvals to a contract address became a wallet drain after the address was claimed.
- [PoolTogether Pod EIP-7702 stale approval drain](/blog/pooltogether-pod-eip-7702-stale-approval-drain/), where old proxy approvals outlived the product.

The Butter case adds a new twist: the attacker did not need the router to expose an obvious "call anything" API. It used a memory-corruption bug to turn a supposedly allowlisted call into an arbitrary call. The blast radius is the same, because the router is the spender on every approval its users ever gave it.

The attacker also made the exploit batchable: in the first Ethereum transaction, 207 `swapAndCall` calls were configured in a loop, each able to target a different victim or token. A single transaction can therefore sweep many approvals. Public trackers counted hundreds of victim wallets in the first hours, with follow-up transactions from copycats.

## Lessons for Builders

**Bound every caller-controlled offset, not just one side.** `if (offset > 35)` is a lower bound, not a safe bounds check. Require `offset <= data.length` before the `mstore` (and make sure the 32-byte write fits inside the data area). If the offset is meant to point at an ABI word, also require correct alignment. Apply the fix to every `mstore` site: `_callBack`, `_makeMixSwap` and `_makeAggFill`.

**Do not use unchecked assembly arithmetic on untrusted input.** Yul `add` wraps modulo 2^256. Normal Solidity 0.8 arithmetic would have reverted on overflow; inline assembly silently produced `0x40`. If assembly is unavoidable, validate the range before doing address arithmetic, and never allow writes outside the intended buffer.

**Put the validation immediately before the use.** `_checkApprove()` ran before `safeIncreaseAllowance()`. That external call is where the attacker's fake token returned crafted data and rewrote memory. A check that is separated from the call it guards by an attacker-influenced external call is not a guarantee. Re-check the final target and selector right before `.call`, or restructure the flow so the checked data cannot be mutated in between.

**Treat ERC20 return data as hostile.** A token contract can return 0 bytes, 32 bytes, 384 bytes, or megabytes. Do not assume a return value is a single `bool`. Prefer safer call patterns, validate length, and remember that any returndata copy into memory can interact badly with a corrupted allocator.

**Do not trust caller-supplied tokens or caller-supplied call targets.** The fake token was accepted as `_srcToken` without any allowlist. The target was allowlisted, but only before memory corruption. Defense in depth means allowlisting known tokens where possible, restricting `(target, selector)` pairs rather than relying on a selector blacklist, and rejecting calldata that can move third-party funds.

**Infrastructure contracts that hold approvals need the same scrutiny as vaults.** Butter Router V3 held no user balances, which may have made it feel lower risk. In practice, its allowance surface was worth more than a vault's TVL. Audit the **outbound call surface** and the **approval surface** as first-class assets.

**Fuzz memory boundaries and memory layout.** Add tests for `offset = 35`, `36`, `data.length`, `data.length + 1`, `type(uint256).max`, and for hostile tokens returning empty, 32-byte, 384-byte, and oversized returndata. Invariant tests should assert that no call can move tokens from an address other than `msg.sender`, and that no user allowance to the router can be spent by an arbitrary caller.

**Assume upgrades are not available.** This router is not upgradeable. Once deployed, the buggy bytecode is permanent. Changing configuration can disable paths, but it cannot repair the check. Teams need a revocation and migration plan for immutable contracts, and users should not leave infinite approvals to old deployments.

## What Users Should Know

If you have **ever** approved `0xEE030ec6F4307411607E55aCD08e628Ae6655B86` for any token — on Ethereum, BNB Chain, Arbitrum, Base, Optimism, or any other chain where the same deployment exists — revoke that approval now using your wallet's approvals page or a revocation tool. Revoking stops future use of the allowance; it cannot recover tokens that have already been transferred. Prefer exact-amount approvals or expiring Permit2 signatures where available, and review old approvals periodically.

This article is technical commentary based on public incident reports, verified contract source and our own on-chain checks, not financial advice.

## Key Addresses and Figures

| Item | Value |
| --- | --- |
| Vulnerable contract | `ButterRouterV3` — `0xEE030ec6F4307411607E55aCD08e628Ae6655B86` |
| Chain / block | Ethereum mainnet, block `26,699,632` (24 Dec 2026, 10:26:35 UTC) |
| Attack transaction | `0x3cf43ecc5cf0583f81bdb8a25f7800ccdb37f14abea3393d5f2d49c9ee4d13ca` |
| Follow-up transaction | `0x45b0a35628c7aef98dd48489eebc3f5c9a34b39e992ee79ddd7d5324539483e1` |
| Attacker EOA | `0x7302D08EfB89d60815B4016EB0390AC90D011E0f` |
| Attack helper contract | `0x2b6a19d435893a8d9fc049fa466f7d32ad697286` |
| Malicious token | `0xa775CFDb11DFa6Aa53bF0aa639Ad08Bed095c4dC` |
| First victim example | `0x34703D0d99b3752eDA1de4DD234b9A412Dca6856` |
| First token drained | ATH — `0xbe0Ed4138121EcFC5c0E56B40517da27E6C5226B` |
| First victim loss | 50,145.784641835155 ATH (entire balance) |
| First transaction router calls | 207 `swapAndCall` calls |
| Public initial loss estimate | About $2.8M across Ethereum, BNB Chain, Arbitrum and Base; later reports added Tron and raised the total above $3M |

## Sources

- [SlowMist alert on X (24 Dec 2026)](https://x.com/SlowMist_Team/status/2136090508745126333): root cause summary — missing upper bound on `callParam.offset`, wrapped `mstore`, free memory pointer overwrite, malicious token `approve` returndata overwriting `callParam.target` and `callPayload` after `_checkApprove`.
- [Etherscan: ButterRouterV3 source code](https://etherscan.io/address/0xEE030ec6F4307411607E55aCD08e628Ae6655B86#code): verified `ButterRouterV3` and `SwapCall` source; contract deployed at block 20,388,370.
- [Etherscan: first Ethereum exploit transaction](https://etherscan.io/tx/0x3cf43ecc5cf0583f81bdb8a25f7800ccdb37f14abea3393d5f2d49c9ee4d13ca): 207 `swapAndCall` calls, first ATH `transferFrom`.
- [Etherscan: attack helper deployment](https://etherscan.io/tx/0xd5789097c579ffde5f2140068b0fe7da0529a8d26b03d0a2e9dafa317a71ab06): deployment of `0x2b6a19...7286`.
- [Etherscan: follow-up exploit transaction](https://etherscan.io/tx/0x45b0a35628c7aef98dd48489eebc3f5c9a34b39e992ee79ddd7d5324539483e1): second exploit call in the same block.
- [Stalkchain: Butter Network Router V3 exploit analysis](https://stalkchain.com/news/butter-network-router-v3-exploit-3-million-approval-drain): public timeline and loss counts.
- [Nominis: live Butter Network incident notes](https://www.nominis.io/insights/live-butter-network-hack-leaves-2-82m-in-one-wallet): initial wallet and loss tracking.

## Closing Thoughts

The Butter Router V3 exploit is a reminder that memory-safety bugs did not stay in the 2016 era of smart contract history. A single missing upper bound in inline assembly turned an allowlisted callback into an arbitrary `transferFrom`, and the only thing the attacker needed was other people's old approvals.

If you are building a router, aggregator, bridge receiver or any contract that receives user allowances, [talk to our team](/contact/) or check our [audit pricing](/pricing/) to have your outbound calls, memory manipulation and approval surface reviewed before someone maps them for you.
