# PESUClaw reviewer instructions

PESUClaw is an independent course-material downloader for PESU Academy users. It has no affiliation with the university. The production service requires an institution-issued account. We do not have a shareable reviewer account. The offline demonstration uses synthetic data and exercises the packaged application code. It does not provide access to the institution or test its authentication.

## Reproduce the submitted package

Use Windows, Linux or macOS. Install Node.js 22 or 24 from https://nodejs.org/en/download and ensure node is on PATH. Extract the source ZIP. With Node.js 22 or 24, run `node scripts/build.mjs --zip` from its root. No installation, network, transpilation or minification is required. Compare the extracted files in build/firefox-store or build/edge with the submitted ZIP. The build embeds the packaged 64px icon in panel.css. The other two build directories are for manual GitHub installations only.

The bundled third-party distributions are pdf-lib 1.17.1 and JSZip 3.10.1. To verify them, run `npm install --prefix tmp/check --ignore-scripts --no-save pdf-lib@1.17.1 jszip@3.10.1` and compare each package's dist/*.min.js with the corresponding file under src/lib after normalizing CRLF to LF. The packaged JSZip includes a legacy setImmediate fallback. PESUClaw supplies no strings to it for execution.

## Test without an account

Open demo/index.html from the extracted review package in a desktop browser. The fixture supplies jQuery and simulated course responses. It loads the same content.js, libraries and panel.css as the submitted extension. The demo files are excluded from store builds.

1. Click PESUClaw beside the unit tab. Check that three slide files appear in course order.
2. Download the selected slides. The merged PDF has three pages. Choose Notes as well to test ZIP packaging.
3. Choose MCQs. Two topics contain questions and the third has none. Export the PDF and check the answer key on the last page.
4. Close and reopen the panel to check the cached results.

## Test with an authorized PESU account

Sign in at https://www.pesuacademy.com/Academy/ and open My Courses. Choose a course with materials and a unit. Use the same steps as above. Counts depend on the unit. The extension reads only course content available in that session. It does not submit MCQs.

Both store packages declare a MAIN-world script to use the Academy page's jQuery and course markup. The scoped response-header rule permits www.pesuacademy.com to read resources on files.pesuacademy.com. Store builds contain no update service or telemetry.
The three dynamic HTML parsing sites in content.js use detached template elements. Course response HTML is never mounted in the live document. Diagram rendering copies only supported elements into an isolated layout container. The demo includes an unmodified jQuery 3.7.1 distribution for its sample page only.
