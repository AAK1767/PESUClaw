# PESUClaw store submission

## Listing

**Name** PESUClaw

**Category** Productivity

**Summary** Download PESU Academy course files, merge PDFs and export unit MCQs with answer keys.

**Description**

Spend less time opening individual course topics. Sign in to PESU Academy, open a course and select PESUClaw beside the unit tabs.

- Select slides, notes, assignments, question banks and question answers by topic.
- Merge PDF files in order, keep originals in a ZIP or download materials across units.
- Create a practice PDF from available MCQs in one unit, with the answer key at the end.
- Retry failed scans and downloads without starting the whole selection again.

An authorized PESU Academy account is required. Content availability depends on the course. PESUClaw processes your files locally and does not submit quiz answers. This is an independent project with no university affiliation. Screenshots show PESU Academy with personal details hidden.

**Homepage** https://github.com/AAK1767/PESUClaw

**Support** https://github.com/AAK1767/PESUClaw/issues

**Privacy** https://github.com/AAK1767/PESUClaw/blob/master/PRIVACY.md

## Permission explanations

- Single purpose — download and organize course materials available in the user's own PESU Academy account.
- Host access — read the Academy course tabs and file links, then retrieve the selected files from the Academy and its file host.
- declarativeNetRequestWithHostAccess — allow the Academy page to read the file server's responses when assembling PDFs and archives. The static rule is limited to Academy-initiated requests to the file server.
- No remote extension code, developer analytics or advertising. The course page supplies its own jQuery. Browser-managed updates only.

## Reviewer notes

PESU Academy requires a university-issued account. We do not have an authorized demo account to share. Please download https://github.com/AAK1767/PESUClaw/releases/download/v1.6.1/PESUClaw-Review-v1.6.1.zip and open demo/index.html after extraction. It runs the submitted content script on simulated course data. Select PESUClaw, download the three sample slides, then choose MCQs to save two questions with an answer key. The demonstration does not test production authentication. See docs/REVIEW.md in the ZIP for reproducible build instructions.

## Future updates

After a new version tag publishes a GitHub release, **Build & Release** can submit that same version to each enabled store for review. Store installations receive the update after the store publishes it.

The Firefox job finishes once Mozilla receives the version and its source. Track review and publication in the Firefox Developer Hub.

1. In the [Edge GitHub environment](https://github.com/AAK1767/PESUClaw/settings/environments), set `EDGE_PRODUCT_ID` to the Partner Center Product ID and add the `EDGE_CLIENT_ID` and `EDGE_API_KEY` secrets from the [Edge Publish API settings](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api).
2. In the `firefox` GitHub environment, add `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` from the [Mozilla API credentials page](https://addons.mozilla.org/en-US/developers/addon/api/key/).
3. In [Actions repository variables](https://github.com/AAK1767/PESUClaw/settings/variables/actions), set `AUTO_SUBMIT_EDGE` or `AUTO_SUBMIT_FIREFOX` to `true` after configuring the corresponding credentials.

To submit an existing version or retry a store separately, run **Submit a store update** against the released tag and choose the store. Check for an existing pending submission before retrying. Rebuilding a GitHub release via **Run workflow** leaves store submission to this manual workflow.
