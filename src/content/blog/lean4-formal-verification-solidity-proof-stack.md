---
draft: false
title: "Proofs Over Probability: Where Lean 4 Formal Verification Fits in a Solidity Security Stack"
snippet: "Fuzzing and SMT solvers sample or bound the inputs they check. Lean 4 goes further: executable EVM/Yul semantics plus a tiny type-checking kernel let you prove a property for every valid input, with tactics and AI agents kept outside the trust boundary. Here is how the proof kernel works, how it stacks up against audits, Foundry fuzzing and Halmos, and a realistic three-tier way to adopt it on a Solidity codebase — plus the four ways a green build can still mislead you."
image: {
    src: "https://fastly.picsum.photos/id/1080/1200/630.jpg?hmac=j3e3c3tayP0IpnINkVS39J8VkzTuE-LNN9znRyY8jd0",
    alt: "Abstract geometric composition representing machine-checked proofs and a small trusted verification kernel"
}
publishDate: "2026-12-24 00:00"
category: "Web3 Security"
author: "PandaSecurity Team"
tags: [
    "Formal Verification",
    "Lean 4",
    "Solidity",
    "Smart Contracts",
    "Security Tooling"
]
---

Every defense most Solidity teams rely on is, at bottom, a statement about *samples*. A manual audit reasons over a snapshot in time. Foundry fuzzing throws random call sequences at a handful of invariants. Halmos and Kontrol ask a solver whether it can locate a single violating input within a bounded search. None of these, on its own, establishes that a property holds for **all** inputs.

**Lean 4** is the outlier. It is a compiled functional programming language and interactive theorem prover grounded in dependent type theory: you encode a protocol's arithmetic or state transitions as executable definitions, write the invariants you care about as theorems, and produce a proof that those theorems hold universally — not for the inputs a test happened to hit, but for every valid input in the domain. The practical question for an Ethereum team is no longer "is this possible?" but "where does it sit next to the tools we already run, and what does a passing build actually buy us?" This is a defensive, methodology-focused explainer from the PandaSecurity Team; it summarizes publicly documented formal-verification practice and does not re-execute any specific proof artifact.

## Why the Trust Boundary Is the Whole Point

The security value of Lean 4 does not come from its expressive power alone. It comes from a deliberately narrow **trust boundary**.

Everything that helps you *find* a proof is treated as untrusted: the tactic scripts, the editor, the language server, and any coding agent drafting boilerplate. Their only job is to search for a valid proof term. A compact core kernel then type-checks every individual logical step and refuses to accept a gap — no skipped case, no appeal to an unstated lemma, no "trust me on this branch."

That boundary is also auditable in practice, with two concrete checks:

- Run `#print axioms` on your theorem and confirm the only axioms in its dependency closure are Lean's built-in `propext`, `Classical.choice`, and `Quot.sound` — with **zero** `sorryAx`, `native_decide`, or custom axioms smuggled in.
- Replay the compiled `.olean` artifacts through **`lean4checker`**, an independent checker that validates the exported proof objects rather than trusting the build that produced them.

In other words, you do not have to take the proof-producing toolchain on faith. The certificate it emits can be verified separately by a small, well-studied program. For an industry where "audited" is often a PDF and a point-in-time opinion, that shift — from trusting people and tooling to checking a machine-verifiable certificate — is the substantive difference. It complements the verification mindset we discuss in [our smart-contract security checklist](/blog/smart-contract-security-checklist/) and [our overview of top Web3 risks](/blog/top-security-risks/).

## Why This Became Practical for Solidity Only Recently

Interactive theorem proving has existed for decades, yet it stayed largely inside academia: writing proofs by hand for a real system could consume months of specialist effort. Two developments changed the economics for Ethereum security.

**First, faithful executable semantics now exist.** Open-source efforts provide runnable models of the EVM and Yul that are tested against the official Ethereum conformance suites, along with tooling across the stack:

| Project | Role in the Lean 4 ecosystem |
|---------|------------------------------|
| **EVMYulLean** | Executable EVM and Yul semantics validated against official conformance tests |
| **Clear** | Verification tooling for Yul |
| **Verity** | Compilers from Lean into Yul / EVM |
| **solidity-lean** | Executable semantics for Solidity |

That means the object of reasoning can be tied to actual bytecode-level behavior rather than an informal sketch of what a contract is supposed to do.

**Second, coding agents are unusually effective against a strict type checker.** Generating Solidity is treacherous because a plausible-looking contract can pass its unit tests while concealing a subtle edge-case bug: the tests only cover what someone thought to write. A Lean proof offers no such refuge — every step is mechanically validated, so an agent cannot "approximate" its way to a green build. Agents can grind through the repetitive tactic work while security engineers spend their attention where it is scarce: threat modeling, defining what the protocol *should* do, and reviewing the specifications. If you are tracking how automation is reshaping this field, see [our piece on AI and Web3 security](/blog/AI-Is-Changing-Web3-Security/).

## How It Compares to Audits, Fuzzing, and Halmos

Lean 4 is not a replacement for any of the established layers. Each answers a different question, and each has a characteristic blind spot:

| Layer | Question it answers | Where it shines | Hard limit |
|-------|---------------------|-----------------|------------|
| Manual review | Does the design survive a real adversary? | Business logic, economic incentives, faulty assumptions | Point-in-time; bounded by human attention |
| Fuzzing (Foundry, Echidna, Medusa) | Can some random call sequence break an invariant? | Fast, native to the toolchain, easy to keep as a permanent CI gate | Only explores sampled paths |
| SMT / symbolic (Halmos, Kontrol) | Can a solver synthesize an input that violates the property? | High automation; returns concrete counterexamples | Loop unrolling bounds; timeouts on non-linear arithmetic |
| Interactive proving (Lean 4) | Does the property hold for **every** input? | Unbounded induction, non-linear math, executable specifications | Demands clean specs and accurate modeling |

The practical dividing line between Halmos and Lean 4 is *boundedness*. Halmos fits naturally inside Foundry syntax for bounded symbolic testing: give it a concrete bound and it will either find a counterexample or report "no violation within this bound." Lean 4 is the tool you reach for when the bound itself is the problem — **unbounded induction** and **heavy non-linear arithmetic** that make solvers stall or time out. That is exactly the profile of AMM pricing curves, lending interest accrual, vault share rounding, and the core accounting invariants that underpin a protocol. For the economic attack surface that proofs cannot model on their own, [our AMM security audit guide](/blog/AMM-Security-Audit/) covers the complementary review work.

## Three Depths of Adoption — You Don't Need to Boil the Ocean

Formal verification in Lean 4 is not an all-or-nothing switch. A team can adopt it at increasing levels of commitment, getting value at each step.

**Tier 01 — An independent clean-room specification.** Write a short specification of the core math and state transitions in plain English and in Lean 4, *independent of the Solidity implementation*, and prove that the specification is internally consistent. Even without touching compiled bytecode, this forces the team to state precisely what the protocol claims — a discipline that alone surfaces ambiguities the code was quietly hiding.

**Tier 02 — Differential CI between Foundry and Lean.** Compile the Lean model with `lake build`, then replay it against the untouched Solidity contracts through Foundry using `vm.ffi` or batch replay. Strictly speaking this is empirical differential testing, not a bytecode-level proof — but it catches arithmetic discrepancies quickly, yields concrete Foundry proof-of-concept tests when the two diverge, and lives in CI like any other check. It is the highest return-on-effort tier for most teams.

**Tier 03 — Proofs about the compiled code.** Once the core contracts have frozen, bridge the compiled Yul or EVM semantics to the abstract Lean specification — for example through single-call refinement bridges — and discharge the obligation under independent kernel checking. This is the strongest guarantee and the most expensive to maintain, so it belongs on the small set of invariants whose failure would be catastrophic.

### Why the Spec Must Be Independent

There is one mistake that invalidates the entire exercise: deriving your Lean model by transliterating the Solidity line by line. Port a Newton–Raphson integer square-root loop statement for statement, and you faithfully copy its off-by-one bug straight into your "formal" model — the proof then certifies a replica of the flaw.

Instead, assert only the mathematical contract the function must satisfy. For a floor integer square root over natural numbers:

```lean
/-- Independent specification of floor integer square root over Nat. -/
def IsFloorSqrt (n r : Nat) : Prop :=
  r * r ≤ n ∧ n < (r + 1) * (r + 1)
```

Prove that a simple, obviously-correct binary search meets `IsFloorSqrt`, then run that model differentially against the optimized Solidity helper in Foundry. The moment the production helper disagrees with the clean model, you have an immediately reproducible failing test case — without having to trust either implementation by itself.

## What a Green Lean 4 Build Does *Not* Guarantee

The kernel verifies one thing only: that your **proof** follows from your **specification**. It has no visibility into whether that specification captures your protocol's intended economics, or whether it corresponds to the bytecode actually deployed on-chain. Four failure modes can turn a compiling proof set into a comforting illusion:

1. **Circular specifications.** If the "model" is just Solidity math rewritten in Lean, the theorem proves the code matches a copy of itself. Nothing external was checked.
2. **Vacuous preconditions.** In logic, `P x → Q x` is trivially true when no reachable state ever satisfies `P x`. A theorem with an unsatisfiable guard proves nothing about the live system while looking impeccable in the build output.
3. **Hidden axioms or shortcuts.** A leftover `sorry` (`sorryAx`), a `native_decide` escape hatch, or an unreviewed custom axiom silently enlarges the set of things you must trust *outside* the kernel. This is why `#print axioms` belongs in CI, not in a one-off check.
4. **Unreadable models.** If a lead engineer cannot read the spec and confirm it matches business intent within roughly ten minutes, then nobody can verify the one link the kernel cannot check for you — spec-to-intent alignment.

Treat these four as a review checklist every time a proof lands. A proof that is correct but about the wrong property is worse than no proof, because it manufactures false confidence.

## Lessons for Builders and Auditors

- **Start from the invariant, not the implementation.** State the property in plain language first, then encode it. If you cannot express what "correct" means without reading the code, you are setting yourself up for a circular spec.
- **Make the axiom boundary a CI gate.** Automate `#print axioms` and `lean4checker` so a single `sorry` or custom axiom fails the build instead of slipping into a release.
- **Spend Tier 03 effort where the blast radius is largest.** Not every function deserves a compiled-code proof. Reserve the deepest verification for core accounting, share math, and pricing invariants — and reinforce the rest with fuzzing and manual review, as laid out in [our smart-contract security checklist](/blog/smart-contract-security-checklist/).
- **Pair proofs with adversarial thinking.** Machine-checked math rules out implementation deviations from the spec; it does not rule out a spec that a cunning economist can exploit. Manual review remains the layer that asks whether the spec was the right thing to want in the first place.

## Key Concepts and Figures

| Item | Value / Role |
|------|--------------|
| Underlying theory | Dependent type theory; interactive theorem proving |
| Trust anchor | Small core kernel that type-checks every logical step |
| Untrusted components | Tactics, editor, coding agents — proof search only |
| Axiom boundary check | `#print axioms` → `propext`, `Classical.choice`, `Quot.sound`, zero `sorryAx` / `native_decide` / custom axioms |
| Independent certificate check | `lean4checker` replaying `.olean` artifacts |
| EVM / Yul semantics | EVMYulLean (conformance-tested), Clear (Yul), Verity (Lean→Yul/EVM), solidity-lean |
| Best-fit properties | Unbounded induction, non-linear math: AMM curves, interest accrual, vault rounding, accounting invariants |
| Adoption tiers | 01 clean-room spec → 02 Foundry-to-Lean differential CI → 03 compiled-code refinement proofs |
| Core caveat | Kernel checks proof ↔ spec, never spec ↔ protocol economics or deployed bytecode |

## Sources

- [The Lean 4 language and theorem prover — official site](https://lean-lang.org/) — dependent type theory, tactic language, kernel architecture, and `#print axioms`.
- [leanprover/lean4 — official repository](https://github.com/leanprover/lean4) — core kernel, standard axioms, and build tooling (`lake`).
- EVMYulLean, Clear, Verity, and solidity-lean — the open-source executable EVM/Yul/Solidity semantics and Lean-to-Yul compilers referenced in the ecosystem discussion; named here as project identifiers without implying a specific release or audit status.
- Foundry, Echidna, Medusa, Halmos, and Kontrol — the fuzzing and symbolic-execution tools used in the comparative layer table.

*This explainer was written independently by the PandaSecurity Team to document formal-verification methodology for Solidity engineers. Where tooling is named, we describe its documented role rather than vouching for a particular version.*

## Closing Thoughts

Lean 4 gives Solidity engineers something fuzzing and bounded solvers structurally cannot: **machine-checked guarantees over unbounded math and state transitions**, certified by a kernel small enough to audit and independent enough to re-verify proofs produced by untrusted automation. Its value is highest not as a replacement for manual reviews and Foundry invariant suites, but as a rigorous layer beside them — covering the arithmetic and accounting properties where "probably no bug found" is not a strong enough answer. Keep specifications short, independent of the code, and readable in ten minutes; make the axiom boundary an automated gate; and scale proof depth to the actual risk of each contract. Want help deciding which invariants in your codebase merit formal verification, or building a differential CI pipeline? [Talk to our team](/contact/) or review [our pricing](/pricing/).
