# Queensland inspection updates

The rule set is pending inspector review. This is a customer guide and record-keeping aid. An inspector remains responsible for assessing the property, documenting reasons and issuing the appropriate official documents.

## Running the tests

Run these commands from `BarrierCheck_APP/app` with Node.js 22 or later. The suite uses the built-in test runner, simulated forms and storage, and no production credentials.

```sh
node rules/sync-bank.cjs --check
node --test tests/*.cjs
```

Edit the JSON in `rules/qld-pool-safety-2024.json` and bump its version when changing requirements. Run `node rules/sync-bank.cjs` to regenerate the offline copy in `script.js`. Commit both changes. The 2024 filename is retained for compatibility. The rule version in the file and on each snapshot identifies the checks used.

## What changed

| Review entries | Behaviour and files |
| --- | --- |
| 01–04, 07–08 | `qld-physical.js`, the rule bank, `inspection-question-rules.js` and templates check related measurements together. Verify mesh restraints and aperture, linked boundary height and side, water barrier continuity and width, alternate releases, changed NCZ answers, holding tank protection and designated access. |
| 05–06 | `inspection-streamline.js` preserves enclosure and building checks. Every selected component needs its own assessment. Removal records a reason with the old answers and evidence. |
| 09–12 | `qld-workflow.js` reconciles scope, completion, CPR, failed checks and outcome. `script.js` tracks progress separately. Administrative responses and referrals appear separately. A proposed Pass is never sufficient on its own. |
| 13–14 | `customer-report-v2.js` and `report-logic-bank.js` keep structure identity, measurements and evidence with findings. The app checks the current record again before final printing. Browser print outside the final print action produces a draft guide. |
| 15–16 | `script.js` captures upload ownership before compression and keeps separate save queues. Wait for confirmation before closing the page. Failed writes can be retried while the tab remains open. |
| 17–19 | Details records property scope, approvals and other pools. Safety records outcome reasons, urgent council action, official references and follow-up. Confirm public holidays and local dates manually. Reminders are shown in the app. They do not send notices or issue Form 23 or Form 26. |
| 20 | Open Records on a saved job for private attachments and export. The final print action stores a versioned guide and checklist. Confirm an independent archive before deletion. The acknowledgement does not impose a server-side retention lock. |

## Review workflow update

Review Summary links to the relevant saved record and visible control, expanding
collapsed groups. Counts describe applicable assessment and consistency checks,
not the compliance result; a recorded Fail counts as an assessed check.
A missing CPR sign remains a failure, with subsidiary questions hidden and
excluded from findings. Previously recorded answers, evidence and archived
reports are retained. If the inspector changes the sign from absent/unanswered
to present, its attributes require a fresh assessment. Other branch-specific
questions retain substantive prior entries for explicit review rather than
silently discarding evidence. The stored inspection schema and rule-bank content
are unchanged. A saved job is revalidated when opened; no bulk migration occurs.

Run the synthetic Chrome review regression with `node .github/review-mobile.cjs`
from the repository root (Google Chrome required). It runs without Firebase
credentials or requests, tests 320/390/768/1200 px embedded viewports, and
checks links to a second gate, restored CPR answers, visibility and progress.
The Pages workflow now requires the rule-bank, regression and browser checks
before deployment.

## Release checks

1. Review the adopted editions of AS 1926.1 and AS 1926.2, including the applicable amendments and Queensland modifications, with a licensed Queensland inspector. Test any approved exceptions separately. Recording an approval cannot cancel a measured failure automatically.
2. Use a test account and isolated data to run single and multiple pool inspections, an older record with missing fields, a direct outdoor door, a qualifying indoor doorset, a boundary fence at 1,799 and 1,800 mm, 13 and 14 mm mesh openings, and a permanent water barrier at 300 and 301 mm. Inspectors must verify all other applicable conditions.
3. Save, close and reopen. Switch NCZ sides, leave a selected window blank, fail one gate, then add a second failing gate with the same name. Verify both records after removing a different gate. Try a missing CPR sign, a specialist referral, a changed outcome and a manual report item. Confirm incomplete and inconsistent guides stay in draft.
4. Test slow and interrupted uploads across two jobs. Verify sign-out, retry, print preview, native printing, report history, ZIP extraction and both deletion prompts using disposable records. Confirm the Storage bucket permits authenticated listing, writes and browser downloads from the deployed origin, including CORS for GET. Keep access private. A partial export marked INCOMPLETE needs the missing files before it can be relied on.
5. Review existing records for earlier omissions, wrong photos or previously merged findings. New validation cannot recover missing historical evidence. Original data is assessed when a job is opened. New assessment fields must be completed manually. No bulk migration or Firebase backend changes are included.
6. Merging to main publishes the static site. Test desktop and mobile browsers first. Preserve exports before rolling back because an older build does not understand the new record fields.

## References

- [Building Act 1975](https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-1975-011), especially ss 246AA–246AD, 246AW and 246BF
- [Building Regulation 2021](https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2021-0126), s 13
- [QDC MP 3.4](https://www.housing.qld.gov.au/__data/assets/pdf_file/0015/4812/qdcmp3.4swimmingpoolbarriers.pdf), P1, A1 and Schedule 1
- [Guideline for pool safety inspectors](https://www.housing.qld.gov.au/__data/assets/pdf_file/0035/58985/guideline-pool-safety-inspsecter-swimming-pool-safety.pdf)
- [QBCC Code of Conduct](https://qbcc.qld.gov.au/sites/default/files/2021-09/publication-pool-safety-inspector-code-conduct.pdf) and [record keeping](https://www.qbcc.qld.gov.au/sites/default/files/documents/guide-psi-record-keeping.pdf)

### Smart report findings / owner-friendly guidance (2026-12-29)

- On a synthetic saved job with a 145 mm rear-fence bottom opening and a fixed foothold, seven failed fence/NCZ checks should produce two report items, retaining the exact measurements, failed checks, requirements, source references and original photo/notes ownership.
- A report links fence and NCZ only via a unique existing layout run and unambiguous section record IDs. Duplicate or missing identities must never merge based on location text. Independent defect causes remain distinct; ambiguous shared NCZ/opening assessments remain visible.
- Confirm the practical guidance is editable, alternative suggestions are site-dependent, and fixes cannot change the rule engine or formal outcome. Split an item into individual checks; the other report items and their edits remain untouched. Reset restores automatic grouping. The print/archive boundary must still validate the current inspection and the exact generated group keys.
- No migration or change to inspection fields/records, rules, Firestore, or previously saved report snapshots. A regenerated guide uses the current report generator. Existing archived guides retain their stored HTML and styles.

Guidance sources: Queensland Government pool safety tips and QBCC pool fence, inspection/certification, CPR sign and pool safety guidance (verified 2026-12-29). Specific site suitability remains the inspector's assessment.

### Inspector-controlled report merge (2026-12-29)

- Select two or more generated finding cards in the preview and choose **Merge selected**. Confirm the report summary/card numbering updates, the combined heading and suggested fixes are editable, and each source check, limit, source reference, inspector note and original evidence identity remains represented once.
- Merge after splitting, merge multiple cards at once, or merge an already merged card with another. Card groups may be combined only within the same current preview, with exact known non-overlapping source keys; stale or overlapping partitions cannot be printed as final guides.
- Verify that unrelated cards and their edits are untouched, exact duplicate repair suggestions and photographic references are removed, and a photo excluded from every selected card is not silently reintroduced. Separate merged cards to restore the original cards and their pre-merge edits/exclusions. Edits made only to the combined card reset on separation.
- Selection and grouping are preview-only; Reset Preview or closing/reopening restores automatic grouping. Manually-added draft items remain independent. No compliance choices, saved inspection fields, photo records or prior snapshots are changed. Selection controls must be absent in print and saved report HTML.
