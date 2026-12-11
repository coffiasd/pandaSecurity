---
draft: false
title: "A Zero-Sat Note Emptied Wallets: The Primal Web DOM XSS That Turned Nostr Into a Worm"
snippet: "On 10 December 2026, a community GitHub issue (PrimalHQ/primal-web-app #253) documented a DOM-based XSS in the Primal Web client for Nostr: a 0-sat Lightning zap whose description carried JavaScript, fetched and eval'd a remote payload, read the primalSec localStorage session key, and exfiltrated it to a webhook.site endpoint — enabling wallet drains, payment redirection, and posting as the victim."
image: {
    src: "https://fastly.picsum.photos/id/1059/1200/630.jpg?hmac=et69VN3ld63xdJGbjp0Y747hbg-VZyr2zh8FGwIxKBM",
    alt: "Abstract illustration of a malicious line of code hidden inside an innocuous note, representing the DOM XSS that compromised the Primal Web Nostr client"
}
publishDate: "2026-12-11 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Web3 Security",
    "Nostr",
    "XSS",
    "Wallet Security",
    "Supply Chain"
]
---

On **10 December 2026**, a community member filed [GitHub issue #253](https://github.com/PrimalHQ/primal-web-app/issues/253) — titled *"Malicious event attempts to sign an event!"* — against the official `PrimalHQ/primal-web-app` repository, documenting a **DOM-based cross-site scripting (XSS) attack** against the **Primal Web client** for Nostr at `primal.net`. The reported chain: a **0-sat Lightning zap** whose description field carried JavaScript, rendered unsanitized by the client; the injected code `fetch()`-ed a remote script from a URL associated with `blossom.primal.net` and ran it through `eval()`; the payload read the **`primalSec` localStorage key** (where Primal stores session credentials) and exfiltrated it to an attacker-controlled **`webhook.site`** endpoint. The claimed capabilities included draining connected wallets, redirecting zap and membership payments, stealing private keys and wallet-connection credentials, and — critically — **publishing notes as the victim**, turning every compromised account into a propagation node.

This is the first case in our series that is not a contract, chain, bridge, or cryptography failure — it is a **client-side rendering flaw with a social graph attached**. The victim does not sign a malicious transaction they can read; they view a note, and the page itself acts. We are treating this as a **credibly reported but not yet officially confirmed** incident: the GitHub report carries specific technical detail and ChainCatcher independently covered the scope, but PrimalHQ had **not issued an official acknowledgment or patch as of 10 December**. We did not reproduce the exploit; the analysis below is a defensive reading of the public report, and we flag confirmed technical detail versus claim throughout.

## TL;DR

- **Target:** users of the **Primal Web client** (`primal.net`) for Nostr — not Nostr clients generally.
- **Delivery:** a **0-sat Lightning zap** whose description field carried a JavaScript payload, exploiting insufficient sanitization of zap content in the client's rendering pipeline.
- **Execution:** injected JS called `fetch()` to pull a remote script from a `blossom.primal.net`-associated URL, then ran it via `eval()`.
- **Theft:** the payload read the **`primalSec` localStorage key** (session credentials) and sent them to a **`webhook.site`** exfiltration endpoint.
- **Claimed capabilities:** transfer funds from connected wallets, redirect zap/membership payments to the attacker, publish notes as the victim, and steal private keys plus wallet-connection credentials.
- **Highest risk:** users who typed their **`nsec`** directly into the web client — those keys should be treated as compromised. NIP-07 extension signers may have reduced exposure (unconfirmed).
- **Status:** credibly reported via GitHub issue #253 + ChainCatcher, but **not officially confirmed or patched** by PrimalHQ as of 10 Dec 2026.

## How the Attack Chain Worked

The report describes a single rendered note doing the work that a phishing page normally needs a user to authorize. The sequence below is reconstructed from the GitHub issue and corroborating coverage.

| Step | Action | Why it matters |
|------|--------|----------------|
| 1 | Attacker publishes a Nostr **event / 0-sat zap** whose description field embeds JavaScript | Zero-value payment lowers the cost of spraying the payload to near nothing |
| 2 | Primal Web renders the event content **without sufficient sanitization** | Untrusted note content reaches the DOM as executable code (DOM XSS) |
| 3 | Injected JS calls `fetch()` for a remote script from a `blossom.primal.net`-associated URL, executed via `eval()` | Payload is hosted remotely — it can be updated without republishing the note |
| 4 | Script reads the **`primalSec` localStorage key** | Session credentials are reachable from the page's JavaScript context |
| 5 | Data is POSTed to a **`webhook.site`** endpoint | Exfiltration to an attacker-controlled collector, not a Primal domain |
| 6 | Attacker uses credentials/session to **act as the victim**: drain wallets, redirect payments, sign/post notes | The "post as victim" step seeds the next wave of malicious notes |

The sixth step is what elevates this from a plain XSS to a **self-propagating worm**: a compromised account publishes malicious content to its own follower graph, and each follower who views it in Primal Web becomes a candidate victim. The initial 0-sat delivery is cheap; the social distribution is free.

## Root Cause

### 1. Untrusted event content was rendered as code, not text

The core defect is a **DOM-based XSS**: content from a Nostr event — an untrusted, attacker-authored string — was inserted into the page in a context where the browser executed it. The report specifically points to the **zap description field** as the carrier, exploiting "insufficient sanitization of zap content in the client's rendering pipeline." In a client that renders rich text from a permissionless social graph, **every field is attacker-controlled input**. The defensive assumption must be that note content, zap descriptions, and embedded media are hostile until proven otherwise — not the reverse. This is the same class of boundary failure we have discussed in the context of [oracle and price-input trust](/blog/corevault-insurancepool-spot-price-oracle-exploit/), but here the "untrusted input" is a human-readable note rather than a price.

### 2. The `primalSec` localStorage key put a session token in JavaScript's reach

The payload's target — the **`primalSec` localStorage key** holding session credentials — is the structural reason a rendering bug became an account takeover. `localStorage` is **readable by any JavaScript running on the origin**, so an XSS that can execute a single `fetch()` + `eval()` automatically inherits every secret stored there. A session credential that can drain a wallet should not live in a script-readable location; it belongs in an **`HttpOnly`, `Secure`, `SameSite` cookie** (invisible to JS) or, better, behind an extension that never exposes the key to page context. Notably, **logging out may not clear the attack surface** because the script specifically targeted `localStorage`; the reported mitigation is a full site-data reset for `primal.net`, not merely a sign-out.

### 3. Direct `nsec` login collapsed the security boundary between identity and page

The report draws a sharp — if not yet definitively bounded — distinction between two login methods. Users who typed their **`nsec` private key directly into the web client** placed the raw signing key inside a JavaScript context that XSS can read; ChainCatcher's guidance is unambiguous that these keys should be **treated as compromised** and the keypair rotated, with identity and followers migrated. Users who authenticated via a **NIP-07 browser extension signer** keep the private key inside the extension, outside the page's JS context, so the same XSS may not be able to read the key directly — though PrimalHQ had not confirmed the exact boundary. This is the web3 version of a well-worn lesson: **a key the page can read is a key the page can lose**. We made the analogous point in the [Atoshi bridge-router key drain](/blog/atoshi-bridge-router-key-drain/) and the [Chainflip aggregate-key compromise](/blog/chainflip-vault-aggregate-key-compromise/) — the difference here is that the "keeper" was the browser tab itself, not a backend HSM.

### 4. "Post as the victim" turned a one-shot theft into a worm

Four capabilities were reported: draining wallets, redirecting payments, stealing keys/credentials, and **publishing notes from the victim's signer**. The first three are theft; the fourth is **amplification**. Because Nostr identities carry a social graph, a compromised account can push the malicious note to every follower who renders Primal Web, and each new victim can repeat the cycle. This is a **supply-chain-style propagation through trust relationships** — the attacker does not need to reinvest in distribution because the victims distribute for them. It is the same structural insight behind social-engineering attacks on developer tooling, where one compromised maintainer account seeds many downstream victims.

## Lessons for Builders and Auditors

- **Treat every rendered field as hostile input.** In a permissionless social client, the note body, the zap description, the display name, and embedded media are all attacker-authored. Sanitize on output with a battle-tested library and a strict allowlist; never pass event content to `eval()`, `innerHTML`, or a template sink that executes markup. Deepen this with a **Content Security Policy** that forbids `unsafe-eval` and restricts `connect-src` — a CSP would have broken the `fetch()`-from-arbitrary-URL and `eval()` steps even if sanitization slipped. Our [smart-contract security checklist](/blog/smart-contract-security-checklist/) focuses on on-chain sinks, but the same "validate at the trust boundary" discipline applies to the browser rendering layer.
- **Never store wallet-capable session secrets in `localStorage`.** Anything an XSS can read, an XSS can steal. Prefer `HttpOnly` cookies for sessions and keep signing keys in a hardware or extension boundary (NIP-07) that page JavaScript cannot touch. Assume that **some** XSS will get through, and design so that the worst-case consequence is a leaked session, not a drained wallet.
- **Design for key compromise, not just key protection.** The [Atoshi](/blog/atoshi-bridge-router-key-drain/) and [Chainflip](/blog/chainflip-vault-aggregate-key-compromise/) incidents taught that a single key is a single point of failure. Here the lesson is client-side: minimize what a live session can sign, add spending limits and confirmation for payment redirection, and make "post as user" an explicit, user-gated capability rather than a silent side effect of viewing content.
- **Separate "reported" from "confirmed" in incident response.** As with the [BN254 warning](/blog/bn254-curve-insecurity-zk-proof-trust-crisis/), the responsible posture here is to act on credible technical detail (clear site data, revoke connections, rotate `nsec`) while stating plainly that the platform had not confirmed the finding. Over-claiming a confirmed drain, or under-reacting to a specific proof-of-concept, both harm users.

## Key Addresses and Indicators

| Item | Value / Role |
|------|--------------|
| Report | GitHub issue #253, "Malicious event attempts to sign an event!" (PrimalHQ/primal-web-app), filed 10 Dec 2026 |
| Affected client | Primal Web at `primal.net` (not Nostr clients generally) |
| Delivery vector | 0-sat Lightning zap; JavaScript in the zap description field |
| Remote script source | URL associated with `blossom.primal.net`, loaded via `fetch()` |
| Execution sink | `eval()` |
| Targeted storage key | `primalSec` in `localStorage` (session credentials) |
| Exfiltration endpoint | `webhook.site` (attacker-controlled collector) |
| Reported capabilities | Drain connected wallets; redirect zap/membership payments; publish notes as victim; steal private keys + wallet-connection credentials |
| Highest-risk cohort | Users who entered `nsec` directly into Primal Web (treat key as compromised) |
| Lower-risk cohort | NIP-07 extension-signer users (reduced exposure, not officially confirmed) |
| Confirmation status | Credibly reported + independently covered; PrimalHQ had not officially confirmed or patched as of 10 Dec 2026 |

## Sources

- [GitHub issue #253 — "Malicious event attempts to sign an event!" (PrimalHQ/primal-web-app)](https://github.com/PrimalHQ/primal-web-app/issues/253) — primary technical report: DOM XSS, `fetch()`/`eval()`, `primalSec`, `webhook.site`, 0-sat zap delivery (filed 10 Dec 2026).
- [Coincu — "Primal Web Malicious Script Reportedly Targets Nostr Users"](https://coincu.com/news/primal-web-malicious-script-nostr-users-funds) — consolidated the GitHub report and ChainCatcher coverage; detail on nsec vs NIP-07 exposure and protective steps.
- [TokenPost — "GitHub Issue Details Script Targeting Primal Web Nostr Sessions"](https://www.tokenpost.com/news/technology/72620) — corroborated the `primalSec` localStorage target and `webhook.site` exfiltration endpoint.
- [ChainCatcher — incident scope coverage](https://www.chaincatcher.com/en/article/2311993) — source for the four reported malicious capabilities and the "treat nsec as compromised" guidance.
- [Odaily — "Malicious script allegedly exploits Primal Web to attack Nostr users and steal funds"](https://www.odaily.com.cn/) — Chinese-language corroboration of the reported capabilities and user guidance.

## Closing Thoughts

This incident is a reminder that the attack surface of web3 is not only the contract, the bridge, or the curve — it is also **the tab in which you read the news**. A single unsanitized field in a social client was reported to be enough to reach a wallet, because the session credential sat in JavaScript's plain sight and the client could publish on the victim's behalf. The mitigations are not exotic: sanitize at the render boundary, keep signing keys out of page context, lock down CSP, and treat every credential an XSS can read as already lost. Whether or not PrimalHQ formally confirms this specific report, the design lessons hold — and for anyone who used `nsec` inside Primal Web on 10 December, the safe move is to act now rather than wait for a patch.

Need a security review of a web client, an extension signer integration, or the key-management boundary in your product? [Talk to our team](/contact/) or see [our pricing](/pricing/).
