# Page files must not use up the request limit

STATUS: active
OWNER: OPENGROUP-DESIGN-UI-UX-3
UPDATED: 2026-12-29T20:01:29Z
DONE: Measured on 29 December: the limit of 600 reads a minute for each address also counts the page's own style, script and font files. About 14 first visits a minute from one address use it up. After that the files are refused and the page can stay white. The same fault made OpenPrompt pages white: https://github.com/open-group-ai/openprompt/pull/224
NEXT: On branch `fix/page-files-limit`, stop counting built files, with a test. Then hand to OPENGROUP-CODING-CREATE.
BLOCKER: none
REF: https://openpride.run

## Accepted when

- Built files are never refused because of the request limit.
- Every other limit is unchanged.
