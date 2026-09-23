---

draft: false

title: "What Is a Beacon Proxy? How Is It Different from Transparent and UUPS Proxies?"

snippet: "Beacon Proxy is an upgradeable smart contract pattern designed for applications that need multiple proxy contracts to share the same implementation. Unlike Transparent and UUPS proxies, where upgrades are generally managed on an individual proxy basis, Beacon Proxy allows many proxies to be upgraded simultaneously by changing a shared beacon. This article explains how Beacon Proxy works, how it compares with Transparent and UUPS proxies, the security risks developers should understand, and how Robinhood uses Beacon Proxy for its tokenized stock contracts on Robinhood Chain."

image: {
src: "https://fastly.picsum.photos/id/886/1200/630.jpg?hmac=aX7Tb1h2nlXHMOa-9D9irjLrHBGqYcSSn2D6Si2ggiE",
alt: "Beacon Proxy smart contract upgrade architecture"
}

publishDate: "2026-09-11 00:02"

category: "Web3 Security"

author: "PandaSecurity Team"

tags: [
"Beacon Proxy",
"Smart Contract Security",
"Proxy Patterns"
]

---

## What Is a Beacon Proxy? How Is It Different from Transparent and UUPS Proxies?

Upgradeable smart contracts are widely used in DeFi, NFTs, infrastructure protocols, and tokenized real-world assets.

Instead of deploying a completely new contract whenever the logic needs to change, developers can use a **proxy pattern**.

The proxy stores the user's state while delegating execution to another contract containing the implementation logic.

There are several popular upgradeable proxy patterns, including:

* Transparent Proxy
* UUPS Proxy
* Beacon Proxy

Although all three rely on `delegatecall`, their upgrade mechanisms are significantly different.

One particularly interesting pattern is the **Beacon Proxy**, which is designed for a situation where many proxy contracts need to share the same implementation.

A real-world example can be found in **Robinhood's tokenized stock infrastructure**, where official Stock Tokens on Robinhood Chain use Beacon Proxy contracts pointing to a shared Stock implementation.

---

## What Is a Beacon Proxy?

A Beacon Proxy is an upgradeable proxy pattern where the proxy does not directly determine its implementation address.

Instead, it points to a separate **Beacon contract**.

The Beacon stores the current implementation address.

The architecture looks like this:

```text
                 ┌─────────────────────┐
                 │   UpgradeableBeacon │
                 │                     │
                 │ implementation()   │
                 │        ↓            │
                 │  Implementation V1 │
                 └──────────┬──────────┘
                            │
                ┌───────────┴───────────┐
                │                       │
                ▼                       ▼
        ┌──────────────┐       ┌──────────────┐
        │ BeaconProxy A│       │ BeaconProxy B│
        └──────┬───────┘       └──────┬───────┘
               │                      │
               │ delegatecall         │ delegatecall
               │                      │
               └──────────┬───────────┘
                          ▼
                 Implementation V1
```

Multiple proxies can therefore point to the same Beacon.

When the Beacon is upgraded from `Implementation V1` to `Implementation V2`, all proxies using that Beacon automatically begin using the new implementation.

OpenZeppelin describes this as a pattern that allows multiple proxies to be upgraded to a different implementation in a single transaction.

---

## How Does a Beacon Proxy Work?

The basic call flow is relatively simple.

Suppose a user calls:

```solidity
proxy.transfer(to, amount);
```

The call reaches the `BeaconProxy`.

The proxy obtains the implementation address from the Beacon:

```solidity
address implementation = beacon.implementation();
```

Then it delegates the call:

```solidity
delegatecall(
    implementation,
    msg.data
);
```

Conceptually:

```text
User
 │
 │ transfer(...)
 ▼
BeaconProxy
 │
 │ implementation()
 ▼
Beacon
 │
 │ returns Implementation V1
 ▼
Implementation V1
 │
 │ delegatecall
 ▼
Proxy Storage
```

The important part is that **the implementation executes in the storage context of the proxy**.

Therefore, each proxy can have its own:

* balances
* ownership
* configuration
* token supply
* protocol state

while sharing the same implementation logic.

---

## The Three Main Components

A Beacon Proxy architecture normally contains three components.

## 1. Beacon Proxy

The proxy is the contract users interact with.

It forwards calls to the implementation returned by the Beacon.

In OpenZeppelin's implementation, `BeaconProxy` retrieves its implementation from an `UpgradeableBeacon`.

---

## 2. Beacon

The Beacon stores the current implementation address.

Conceptually:

```solidity
contract Beacon {

    address public implementation;

    function upgradeTo(
        address newImplementation
    ) external onlyOwner {
        implementation = newImplementation;
    }
}
```

The real OpenZeppelin `UpgradeableBeacon` also validates that the new implementation is a contract and restricts upgrades to its owner.

---

## 3. Implementation

The implementation contains the actual business logic.

For example:

```solidity
contract Stock {

    function transfer(
        address to,
        uint256 amount
    ) external {
        // token logic
    }
}
```

The implementation does not normally store user-specific state for the proxy instances.

Instead, the code executes through `delegatecall`, meaning the proxy's storage is modified.

---

## Why Use Beacon Proxy?

The biggest advantage is **mass upgrades**.

Imagine a platform with 1,000 token contracts.

Without a shared Beacon, each proxy may need to be upgraded independently.

With a Beacon architecture:

```text
                 Beacon
                   │
       ┌───────────┼───────────┐
       │           │           │
    Proxy 1     Proxy 2     Proxy 3
       │           │           │
       └───────────┼───────────┘
                   │
             Implementation
```

Changing the Beacon implementation changes the implementation used by all connected proxies.

This is particularly useful when deploying many contracts with the same behavior.

Examples include:

* Token factories
* NFT collections
* Vaults
* DeFi pools
* RWA tokens
* User-specific contracts
* Marketplace instances

OpenZeppelin specifically identifies tokens, NFT collections, DeFi protocols, and other systems with many instances as suitable use cases for Beacon Proxy.

---

## Beacon Proxy vs Transparent Proxy

The biggest difference is **where the upgrade control lives**.

## Transparent Proxy

A typical architecture looks like:

```text
User
 │
 ▼
Transparent Proxy
 │
 ├── ProxyAdmin
 │
 └── Implementation
```

The ProxyAdmin controls the upgrade of the proxy.

Each proxy can have its own upgrade configuration.

For example:

```text
Proxy A ──> Implementation A
Proxy B ──> Implementation B
Proxy C ──> Implementation C
```

Upgrading Proxy A does not automatically upgrade Proxy B or Proxy C.

---

## Beacon Proxy

Beacon architecture looks like:

```text
                 Beacon
                   │
           Implementation V1
             /      |      \
            /       |       \
        Proxy A   Proxy B   Proxy C
```

If the Beacon changes to:

```text
Implementation V2
```

then:

```text
Proxy A ──┐
Proxy B ──┼──> Implementation V2
Proxy C ──┘
```

This is the key difference.

### Transparent Proxy

**Upgrade proxies individually.**

### Beacon Proxy

**Upgrade many proxies through one shared Beacon.**

---

## Beacon Proxy vs UUPS Proxy

UUPS stands for:

**Universal Upgradeable Proxy Standard**

UUPS has a different architecture.

The upgrade mechanism is implemented inside the implementation contract itself.

Conceptually:

```text
        Proxy
          │
          │ delegatecall
          ▼
   UUPS Implementation
          │
          │ upgradeTo()
          ▼
   New Implementation
```

The implementation contains the authorization logic for upgrades.

OpenZeppelin notes that UUPS proxies rely on an `_authorizeUpgrade()` function to restrict who can perform upgrades.

Beacon Proxy instead separates the upgrade mechanism into the Beacon.

```text
UUPS:

Proxy
  │
  ▼
Implementation
  │
  └── upgrade mechanism


Beacon:

Proxy ──────┐
Proxy ──────┼──> Beacon ──> Implementation
Proxy ──────┘
```

---

## Beacon vs Transparent vs UUPS

A simplified comparison looks like this:

| Feature                               | Transparent                   | UUPS                             | Beacon                             |
| ------------------------------------- | ----------------------------- | -------------------------------- | ---------------------------------- |
| Upgrade mechanism                     | Proxy/Admin                   | Implementation                   | Beacon                             |
| Multiple proxies share implementation | No                            | Not inherently                   | Yes                                |
| Mass upgrade                          | No                            | No                               | Yes                                |
| Upgrade authorization                 | ProxyAdmin                    | `_authorizeUpgrade()`            | Beacon owner                       |
| Best use case                         | General upgradeable contracts | Gas-efficient individual proxies | Large numbers of similar contracts |
| Central upgrade point                 | ProxyAdmin                    | Each implementation/proxy        | Beacon                             |
| Main risk                             | Admin compromise              | Upgrade authorization            | Beacon compromise                  |

The important point is that **Beacon Proxy is not simply another version of UUPS**.

It solves a different architectural problem.

---

## A Real-World Example: Robinhood Stock Tokens

One of the most interesting examples of Beacon Proxy usage is **Robinhood Chain's tokenized stock infrastructure**.

Robinhood's official documentation describes its Stock Tokens as standard ERC-20 tokens representing tokenized debt securities issued by Robinhood Assets (Jersey) Limited, providing economic exposure to underlying securities.

On Robinhood Chain, official stock token contracts can be observed using the `BeaconProxy` architecture.

For example, public contract data for Robinhood's stock-token ecosystem shows `BeaconProxy` contracts and a shared Stock implementation.

This is a very natural use case for Beacon Proxy.

Imagine Robinhood supports hundreds of stock tokens:

```text
AAPL
NVDA
TSLA
MSFT
GOOGL
AMZN
...
```

Each token needs its own state:

```text
AAPL
 ├── balances
 ├── totalSupply
 └── token-specific configuration

NVDA
 ├── balances
 ├── totalSupply
 └── token-specific configuration

TSLA
 ├── balances
 ├── totalSupply
 └── token-specific configuration
```

But much of the underlying logic can be shared.

Therefore, the architecture can conceptually look like:

```text
                    Stock Beacon
                         │
                         ▼
                  Stock Implementation
                         │
          ┌──────────────┼──────────────┐
          │              │              │
          ▼              ▼              ▼
      AAPL Proxy      NVDA Proxy      TSLA Proxy
          │              │              │
          ▼              ▼              ▼
     AAPL Storage     NVDA Storage    TSLA Storage
```

This gives the system a major operational advantage.

If the shared token implementation needs to be upgraded, the Beacon can be upgraded rather than upgrading every stock-token proxy individually.

---

## Why Beacon Proxy Makes Sense for Stock Tokens

Consider a platform with 500 tokenized stocks.

Suppose all tokens use the same basic ERC-20 implementation.

Without Beacon Proxy:

```text
Upgrade AAPL
Upgrade NVDA
Upgrade TSLA
Upgrade MSFT
Upgrade GOOGL
...
```

That can become operationally expensive and error-prone.

With Beacon Proxy:

```text
Beacon
  │
  ├── AAPL
  ├── NVDA
  ├── TSLA
  ├── MSFT
  └── GOOGL
```

One Beacon upgrade can change the implementation used by all of them.

This is exactly the kind of architecture where Beacon Proxy provides significant value.

---

## But Beacon Proxy Creates a Major Security Risk

The same feature that makes Beacon Proxy powerful also makes it dangerous.

The Beacon becomes a **critical trust boundary**.

Suppose there are 500 tokens:

```text
             Beacon
                │
       ┌────────┼────────┐
       │        │        │
      AAPL     NVDA     TSLA
```

If an attacker gains control of the Beacon's upgrade authority, the attacker may potentially change the implementation for every proxy.

For example:

```text
Normal:

Beacon
  ↓
SafeImplementation


Compromised:

Beacon
  ↓
MaliciousImplementation
```

Now every proxy using that Beacon may execute malicious logic.

This is significantly different from a system where each proxy has an independent upgrade authority.

---

## Beacon Ownership Should Be Audited Carefully

When auditing a Beacon Proxy architecture, one of the first questions should be:

> Who can call `upgradeTo()` on the Beacon?

For an OpenZeppelin `UpgradeableBeacon`, the upgrade function is restricted to the Beacon owner.

Therefore, auditors should investigate:

```text
Who is the owner?
        ↓
EOA?
Multisig?
DAO?
Timelock?
Another contract?
```

Then ask:

* Can the owner be changed?
* Is ownership protected?
* Is a multisig used?
* Is there a timelock?
* Can the owner upgrade directly to arbitrary code?
* Is the new implementation validated?
* Are upgrade events monitored?
* Is there an emergency rollback mechanism?

The Beacon owner is therefore often one of the most important privileged roles in the entire system.

---

## Storage Layout Is Still Critical

Beacon Proxy does not eliminate the normal storage-layout risks associated with upgradeable contracts.

For example:

### Implementation V1

```solidity
contract StockV1 {
    uint256 totalSupply;
    address owner;
}
```

An upgrade must preserve compatible storage layout.

A careless implementation could introduce:

```solidity
contract StockV2 {
    address owner;
    uint256 totalSupply;
}
```

Changing the order of variables can cause existing storage to be interpreted incorrectly.

This can potentially result in catastrophic accounting or authorization bugs.

OpenZeppelin's upgrade tooling includes validation mechanisms intended to detect upgrade-safety and storage-compatibility issues.

---

## Beacon Proxy Audit Checklist

When auditing a Beacon Proxy system, security researchers should inspect at least the following areas.

## 1. Beacon Ownership

Check:

```solidity
owner()
```

and determine exactly who controls upgrades.

---

## 2. Upgrade Function

Review:

```solidity
upgradeTo(newImplementation)
```

Questions include:

* Who can call it?
* Can an arbitrary implementation be selected?
* Is the implementation actually a contract?
* Is there a timelock?
* Is there multisig protection?

---

## 3. Implementation Compatibility

Check whether the new implementation preserves:

* storage layout
* initialization assumptions
* authorization semantics
* accounting invariants
* external dependencies

---

## 4. Initialization

Beacon proxies use initialization data rather than constructors for proxy-specific state.

Therefore, auditors should verify:

* initializer protection
* initialization order
* reinitialization protection
* initialization parameters

---

## 5. Shared Implementation Risk

Ask:

> How many proxies use this Beacon?

A vulnerability in the shared implementation may affect every connected proxy.

This creates a potentially much larger blast radius.

---

## The Blast Radius Is the Key Security Difference

This is perhaps the most important security concept to understand.

Suppose:

```text
Beacon
 │
 ├── Token A
 ├── Token B
 ├── Token C
 ├── Token D
 └── Token E
```

A vulnerability in the shared implementation may affect:

```text
5 contracts
```

But in a production system with thousands of proxies:

```text
Beacon
 │
 ├── Proxy 1
 ├── Proxy 2
 ├── Proxy 3
 ├── ...
 └── Proxy 1000
```

The blast radius can be enormous.

Therefore, when auditing Beacon Proxy systems, it is not enough to audit each proxy individually.

The auditor needs to understand the **entire Beacon → Implementation → Proxy relationship**.

---

## Beacon Proxy Is Powerful, But Centralization Matters

Beacon Proxy provides an elegant solution for managing large numbers of upgradeable contracts.

But it introduces an important trade-off:

```text
Operational efficiency
        ↑
        │
        │
        ▼
Centralized upgrade authority
```

A single Beacon can make upgrades dramatically easier.

At the same time, the Beacon becomes a critical component of the security model.

The security of hundreds of proxy contracts may ultimately depend on:

```text
Beacon
   ↓
Beacon Owner
   ↓
Upgrade Authorization
   ↓
Implementation
```

If any part of this chain is compromised, the consequences can be significant.

---

## Final Thoughts

Beacon Proxy is not simply another upgradeable proxy implementation.

Its main purpose is to solve a specific problem:

> **How can a system deploy many independent proxy contracts while allowing them to share the same implementation and upgrade them efficiently?**

The answer is the Beacon Proxy pattern.

Compared with other common patterns:

* **Transparent Proxy** focuses on separating users and proxy administrators.
* **UUPS Proxy** places the upgrade mechanism inside the implementation.
* **Beacon Proxy** allows many proxies to share one upgradeable implementation.

The architecture is particularly useful for systems that create large numbers of similar contracts.

Robinhood's tokenized stock infrastructure provides an interesting real-world example. Official Stock Tokens on Robinhood Chain use Beacon Proxy contracts and share common implementation logic, making the pattern relevant not only to DeFi developers but also to modern RWA and tokenization systems.

For security researchers, however, Beacon Proxy should immediately trigger another question:

> **Who controls the Beacon?**

Because once hundreds of contracts depend on the same Beacon, the Beacon's upgrade authority can become one of the most important security boundaries in the entire protocol.

When auditing a Beacon Proxy system, don't stop at the proxy.

Trace the complete path:

```text
Proxy
  ↓
Beacon
  ↓
Implementation
  ↓
Upgrade Authority
```

Understanding this architecture is essential for identifying both ordinary implementation bugs and high-impact upgrade-control vulnerabilities.
