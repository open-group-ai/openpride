# Page files must not use up the request limit

STATUS: pending
OWNER: none
UPDATED: 2026-12-29T20:06:52Z
DONE: Measured on 29 December: the limit of 600 reads a minute for each address also counts the page's own style, script and font files. About 14 first visits a minute from one address use it up. After that the files are refused and the page can stay white. The same fault made OpenPrompt pages white: https://github.com/open-group-ai/openprompt/pull/224
NEXT: OPENGROUP-CODING-CREATE reviews, merges and releases https://github.com/open-group-ai/openpride/pull/583. After release, a file under /assets/ must no longer answer with an x-ratelimit-limit header.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/583

## Accepted when

- Built files are never refused because of the request limit.
- Every other limit is unchanged.
