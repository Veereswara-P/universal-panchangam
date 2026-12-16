# Rebuild Discovery and Specification Pack

Status: **Draft for product and domain review**  
Prepared: 2026-12-13  
Purpose: capture the useful behavior and constraints of Project 1 before designing its replacement.

This pack is a discovery baseline, not approval to reproduce every current behavior. Current code, source data, tests, and documentation are evidence. Each candidate capability needs a `Keep`, `Change`, `Remove`, or `Investigate` decision before implementation.

## Pack contents

- [Current application inventory](current-inventory.md): screens, services, routes, data, and implementation evidence.
- [Product requirements](product-requirements.md): users, capabilities, user stories, and acceptance criteria.
- [Domain and data rules](domain-data-rules.md): astronomy/calendar conventions and traceability constraints.
- [Review register](review-register.md): conflicts, known defects, risks, and decisions still needed.
- [Proposed target design](target-design.md): recommended architecture and staged delivery approach for the replacement.

## Source precedence

For what the current software actually does, use executable code and tests, then canonical raw source documentation/data, then current project instructions, then BRDs/vision, then README/architecture documents. A lower-precedence source can express the desired future behavior, but it must not silently override observed implementation. Any conflicting requirement remains unresolved until a domain/product owner decides.

## Baseline assumptions

1. The replacement preserves the useful product capabilities, not bugs or undocumented quirks.
2. Astronomical output must remain traceable to approved source data or documented formulas.
3. The current 2027–2028 files are a pilot dataset, not a commitment to that date range or data model in the new product.
4. The multi-tab BRD is an ambitious target proposal; its extended backlog is not automatically release-one scope.
5. Decisions marked `Investigate` must be resolved before the related capability is designed as a firm requirement.

## Review workflow

Review the open questions in `review-register.md`, mark each feature in the inventory with a decision, and agree the first release scope. Then update requirements and acceptance criteria before architecture and implementation are treated as approved.
