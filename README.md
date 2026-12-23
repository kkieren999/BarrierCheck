# BarrierCheck

BarrierCheck is the production pool-safety inspection web app for Queensland inspectors.

## Active architecture

- **Public website:** root `index.html` plus `contact/`, `privacy/`, `refunds/` and `terms/`.
- **App entry point:** `/app/`, which frames `BarrierCheck_APP/app/index.html`.
- **Inspection runtime:** `BarrierCheck_APP/app/script.js` is now stored locally in this repository. The streamlined inspection/question/report layers in the same directory are loaded directly by the app.
- **Authentication/data:** Firebase Authentication, Firestore and Storage in project `barriercheck-32290`.
- **Server-side access controls:** root `functions/`, `firestore.rules` and `storage.rules`.
- **Deployment:** GitHub Pages deploys the static site from `main`; Firebase functions/rules are deployed separately.

## Important deployment order

When backend access logic changes, deploy Firebase Functions before stricter Firestore/Storage rules.

```bash
firebase use barriercheck-32290
cd functions && npm install && npm run lint && cd ..
firebase deploy --only functions --project barriercheck-32290
firebase deploy --only firestore:rules,storage --project barriercheck-32290
```

The legacy duplicate Firebase backend and the isolated workflow preview have been removed from the active tree so there is one production source of truth.

## Ask BarrierAI

During an open inspection, use **Ask AI** beside Safety. The app loads legislative field notes and direct links once with the page. These remain searchable if reception drops. Starting an inspection and following external links still require a connection. Questions and answers stay out of saved inspections and customer reports. The tab clears on job or account changes. It cannot sign off work.

- The public register in [ask-sources.js](functions/ask-sources.js) contains original summaries of selected in-force provisions with attribution. It does not contain licensed standards, private case files or client records. [Search](functions/ask-search.js) identifies relevant sections and QDC page links. It cannot infer compliance from a measurement.
- The Sydney callable uses Firebase Authentication, an approved inspector profile and subscription or trial access, App Check and atomic usage counters. The API selects up to two complete, registered answers or asks a limited clarification. The server supplies the text and source IDs. It does not accept model-authored rules, limits, URLs or pass/fail decisions. The limits are 6 provider attempts per minute and 40 per day per inspector, 500 per day total, with days in Brisbane time.
- The default release operates in **on-device reference mode**. An inspector should review each answer against the linked provision, including its exceptions and commencement. Check the synthetic cases in [ask-search.test.js](functions/ask-search.test.js) and add field scenarios before enabling provider requests. Test a pilot account, access denial, poor reception, job switching and the customer report. Record the reviewer and source edition in the change review. These tests do not constitute an inspector sign-off.

### Enable cloud answers

1. In [App Check](https://console.firebase.google.com/project/barriercheck-32290/appcheck), register the BarrierCheck web app with reCAPTCHA v3 for the production domain. Keep its secret in Firebase. App Check enforcement is scoped to the new callable.
2. From an authorised terminal, run `firebase functions:secrets:set OPENAI_API_KEY --project barriercheck-32290` and enter the provider key at the secure prompt. Ensure the project has API billing and access to the model in [ask-handler.js](functions/ask-handler.js). Never commit a private credential or put one in browser settings.
3. Review and deploy the protected profile fields in [firestore.rules](firestore.rules) using `firebase deploy --only firestore:rules --project barriercheck-32290` after reconciling any console edits. Check that a user cannot add, delete or change their own privileges.
4. In [ask-config.js](functions/ask-config.js) set only the **public** site key and change enabled to true. Merge that change to main. Confirm both [Ask BarrierAI](.github/workflows/ask-barrier-ai.yml) and Pages finish, reload the app and test a signed-in question about CPR sign placement. Check the citation and verify it says AI-selected guidance. Set enabled back to false and redeploy to disable calls. A changed secret also requires redeploying the callable.

### Maintain and test

Run `node --test functions/ask-*.test.js BarrierCheck_APP/app/tests/*.cjs` at the repository root. CI also exercises Chrome with a synthetic session using `node .github/ask-mobile.cjs`. Before a source update, check the publisher, edition, commencement, reuse terms, all exceptions, links and diagrams. Keep link-only content outside the provider corpus. Update the version, tests and cache identifiers. Use Git history for prior versions and rollback. The current search covers selected topics only and is not a historical legislation service.
