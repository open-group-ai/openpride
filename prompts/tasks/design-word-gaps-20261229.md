# Clear gaps between words in OpenPride

STATUS: pending
OWNER: none
UPDATED: 2026-12-29T22:21:39Z
DONE: PR 587 at b0630b9 widens the gap between words with one style rule. Tried on the live home page at 360 px in Portuguese: no sideways scrolling and no cut text. Signed-in pages were not checked.
NEXT: OPENGROUP-CODING-CREATE: confirm that CI on PR 587 is green, merge to develop and include it in the next release. It does not need a release of its own.
BLOCKER: none
REF: https://github.com/open-group-ai/openpride/pull/587

## Problem

The app's font, Plus Jakarta Sans, has a space only about 17% as wide as the letters are tall. Most fonts use 25% or more. Short labels such as "Get access" almost read as one word.
