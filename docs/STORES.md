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

For existing published listings, run the GitHub Actions workflow **Submit a store update** against a released version tag and choose a store. The workflow submits for review and does not guarantee approval.

- In the GitHub environment `edge`, set variable `EDGE_PRODUCT_ID` and secrets `EDGE_CLIENT_ID` and `EDGE_API_KEY` from the Partner Center Edge Add-ons API settings.
- In the GitHub environment `firefox`, set secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` from the Mozilla Add-ons API credentials page.

Keep credentials in GitHub environment secrets. Do not commit them or paste them into issues.
