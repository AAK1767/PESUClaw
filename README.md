# <img src="src/icons/icon128.png" width="48" align="absmiddle" alt=""> PESUClaw

A browser extension for **Chrome**, **Brave**, **Edge** and **Firefox** that adds bulk downloading of course materials from [PESU Academy](https://www.pesuacademy.com/Academy/). Download slides, notes, assignments, question banks, and question answers — merge PDFs, zip everything else, or grab a whole course in one go — right from the course page.

<a href="https://microsoftedge.microsoft.com/addons/detail/aihcebollfhdodhiociimafpomlndobf"><img src="docs/assets/get-it-from-microsoft-edge.png" height="40" alt="Get it from Microsoft Edge"></a>

**[Download for Chrome or Brave](https://github.com/AAK1767/PESUClaw/releases/latest)** · [Manual install steps](#chrome-and-brave)

## Features

### Picking what to download
- **MCQs tab** — select a unit, open PESUClaw and choose MCQs. Download all available topics in one PDF with PESU's answer key at the end. Empty topics are skipped. Retry failed topics before exporting.
  - Questions and choices can include embedded images, PESU-hosted diagrams, inline SVG, MathML, tables and formatted code. The browser renders these blocks as images. Plain text stays searchable.
  - If a diagram fails to load, the exporter reports the topic and question number. Check your session and retry. External image hosts and interactive canvases without a static image are unsupported.
- **PESUClaw tab** — appears alongside your course unit tabs and inherits PESU's own tab styling, so it stays readable on light and dark pages
- **Multiple resource types at once** — toggle Slides, Notes, Assignments, QB, and QA together; each gets its own collapsible card
- **Choose your files** — every file has a checkbox, with **All / None** per card, so you only download what you tick
- **Quick filter** — a search box appears on long lists to narrow files by title or class name
- **Live file counts** — resource chips show how many files each scanned type contains
- **Caching** — switching between unit tabs and resource types is instant after the first fetch
- **Auto-detect** — the panel updates automatically when you switch unit tabs

### Downloading
- **PDF merge with bookmarks** — all PDFs combined into one file via pdf-lib, with one bookmark per source file so long merged documents are easy to navigate
- **ZIP bundling that keeps real extensions** — non-PDF files (PPTX, DOCX, XLSX, ODT, EPUB, legacy DOC/PPT/XLS, archives, etc.) go into one ZIP and keep their original extensions; file types are identified from the file contents, not just the filename
- **Originals ZIP** — save every selected source, including PDFs, in one ZIP with the same numbered filenames as individual downloads
- **Download several types together** — with more than one type selected you get a single ZIP with a folder per type, PDFs already merged inside
- **Download all units** — one button visits every unit tab and bundles the selected types per unit into one course ZIP with a folder per unit and type. You can cancel mid-run, and the tab you started on is restored afterwards
- **Individual downloads** — each row has its own download button, using the same numbered, descriptive filenames as bundled files instead of opaque server filenames
- **Course-based filenames** — names include the abbreviated subject, unit number, resource type, and abbreviated unit name. Individual files keep their position in the resource list across file formats and checkbox selections
- **Retry failed work** — see which class scans or files failed and retry those requests. Recovered downloads come in a separate ZIP with their original file numbers

### Office helper
- **Mixed-format PDF helper** — the download bundle includes `merge_office_files.py` when it contains DOC, DOCX, PPT, or PPTX files. It converts those files with LibreOffice or desktop Microsoft Office on Windows and combines them with PDFs of the same resource type in course order, with one bookmark per source
- **Separate PDFs by resource type** — the helper creates an `…_combined.pdf` for each mixed-format resource type and an `…_office_merged.pdf` for each Office-only resource type, within each unit
- **Setup helpers** — bundles also include `requirements.txt`, `run_merge_windows.bat`, and `run_merge_linux.sh` to install the Python dependencies and run the helper

### Interface
- **Dark panel, always** — the panel and toolbar popup use a consistent dark theme regardless of PESU's own theme
- **Clear states** — loading skeletons, a progress bar with Cancel during long runs, per-file result chips (for example "2 pg merged", "zipped .pptx"), plus empty and error views with a **Try again** button
- **Keyboard friendly** — `Esc` closes the panel; controls have visible focus states
- **Manual installs** use a six-hour update check with automatic retries. Open the toolbar popup and choose **Check now** to bypass the cache. If GitHub's release API is unavailable, PESUClaw checks a verified release feed on GitHub, then jsDelivr. Manual updates require replacing the extracted files and reloading the extension.
- **Store builds** rely on browser-managed updates. They do not include the GitHub update service.

## Installation

### Edge

Open [PESUClaw in Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/aihcebollfhdodhiociimafpomlndobf) and click **Get**. Edge handles updates automatically.

### Chrome and Brave

1. Open the [latest release](https://github.com/AAK1767/PESUClaw/releases/latest) and click **Download the ZIP** under **Chrome or Brave**. Extract it to a folder you’ll keep, such as `Documents/PESUClaw`. On Windows, right-click the ZIP and choose **Extract All**.
2. Paste `chrome://extensions` (Chrome) or `brave://extensions` (Brave) into the address bar. Turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`. If you see **Manifest file is missing**, open the extracted folder and select the inner folder that contains `manifest.json`.

Reload any open PESU Academy tab and open a course. The **PESUClaw** tab appears alongside the unit tabs.

### Firefox

1. Download the `PESUClaw-Firefox-vX.X.X.zip` asset from the [latest release](https://github.com/AAK1767/PESUClaw/releases/latest) and extract it.
2. Open `about:debugging` → **This Firefox** → **Load Temporary Add-on**, then select the extracted `manifest.json`.

Firefox removes temporary add-ons when it closes. Repeat step 2 after restarting.

### Updating a manual Chrome or Brave install

**Windows** · Double-click **Update PESUClaw.cmd** in your extracted PESUClaw folder and confirm the update. The helper downloads, verifies and replaces the files in that folder. Open `chrome://extensions` or `brave://extensions`, click **Reload** on the PESUClaw card, then refresh PESU Academy.

If your existing folder has no updater, download and extract the latest ZIP. Double-click the helper in that new folder, choose **Yes**, then select your original PESUClaw folder. For future updates, run the helper from the original folder.

**Enable the Update button once on Windows** · Run **Enable Update Button.cmd** in the folder you selected with **Load unpacked**. When an update is available, choose **Install update** in the PESUClaw popup and allow the browser permission on first use. Confirm the update in the Windows dialog, then reload PESUClaw. If you move the installation folder, run setup again in the new location.

**macOS and Linux**

1. Open the [latest release](https://github.com/AAK1767/PESUClaw/releases/latest) and download the single Chrome or Brave ZIP.
2. Copy the extracted files into your existing PESUClaw folder and choose **Replace** when prompted. Keep `manifest.json` at the same location.
3. Open `chrome://extensions` or `brave://extensions`, click the **Reload** icon on the PESUClaw card, then refresh PESU Academy.

### From source (developer mode)

1. Clone and build:
   ```bash
   git clone https://github.com/AAK1767/PESUClaw.git
   cd PESUClaw
   ./build.sh          # or .\build.ps1 on Windows
   ```

2. **Chrome**:
   - Open `chrome://extensions` → enable **Developer mode**
   - Click **Load unpacked** → select the `build/chrome` folder

3. **Firefox**:
   - Open `about:debugging` → **This Firefox** → **Load Temporary Add-on**
   - Select `build/firefox/manifest.json`

### Prerequisites

- Google Chrome (or a Chromium-based browser) **or** Mozilla Firefox 140+
- A valid PESU Academy student account
- *Optional, for the Office merge helper:* Python 3, plus LibreOffice (or desktop Microsoft Office on Windows)

## Usage

1. Log in to [PESU Academy](https://www.pesuacademy.com/Academy/)
2. Navigate to **My Courses → [Your Subject] → Course Units**
3. Click the **PESUClaw** tab at the end of the unit tabs
4. For a practice PDF, choose **MCQs** and click **Download MCQs + answer key (PDF)**. For course files, choose **Materials** and select **Slides**, **Notes**, **Assignments**, **QB**, or **QA**.
5. Tick the files you want (all are ticked by default) and use the filter if the list is long
6. Choose **Merge PDFs** or **Originals ZIP**, then click **Download** for the current unit or **All units** for the course.

| You selected | You get |
|--------------|---------|
| Merge PDFs, one type | `DSA_unit_1_slides_IAG.pdf` for a PDF-only selection. If the selection contains supported Office files, one `DSA_unit_1_slides_IAG_files.zip` holds the inputs and merge helper. Other file formats go into a ZIP. |
| Merge PDFs, several types | `DSA_unit_1_slides-notes_IAG.zip`, with a folder per type |
| Originals ZIP | `DSA_unit_1_slides_IAG_originals.zip`, containing each selected source file |
| **All units** | `DSA_all_units_slides-notes.zip` or `DSA_all_units_slides-notes_originals.zip`, according to the selected format |

7. Use **Cancel** to stop a long run — nothing is downloaded if you cancel.
8. To grab just one file, use the download icon at the end of its row.
9. Use **Retry failed scans** to check missing classes again. **Retry failed downloads** saves recovered originals in an `…_recovered.zip`. The first download stays available separately.

In these examples, *Data Structures and its Applications* becomes `DSA` and *Introduction to Arrays and Graphs* becomes `IAG`. A DOCX in position six keeps the prefix `6_` even when the first five files are PDF or when some files are unchecked. An individual download or ZIP entry would be named `6_DSA_unit_1_slides_IAG_Worksheet.docx`.

### About "All units"

PESUClaw reads each unit by clicking the page's own unit tabs, so you will see them change while it runs. It switches back to the tab you started on. If a unit or class scan fails, **Retry failed unit scans** revisits the affected units and keeps the successful scan results. Run **All units** again to include newly found files in the course export.

### Merging Office files

If your download includes the merge helper, extract the ZIP and run `run_merge_windows.bat` (Windows) or `./run_merge_linux.sh` (Linux/macOS). The launcher installs the packages from `requirements.txt`. The helper processes each unit and resource type separately and follows its original file order. **Merge PDFs** stores one PDF for each PDF-only resource type. A mixed-format resource type stores its PDF pages once in `files/…_pdf_sources.pdf`, which the helper uses alongside the Office files to make `…_combined.pdf`.

> **Note:** Please disable any download managers (IDM, FDM, JDownloader, etc.) or their browser extensions before using PESUClaw. They intercept file downloads and interfere with PDF merging and ZIP bundling.

## How it works

The extension injects a content script into PESU Academy pages. It reads the active unit and its class rows from the page itself, asks the academy's own endpoints (the same ones the website uses) for the download links of each class and resource type, then fetches and processes the files client-side.

| Step | What happens |
|------|-------------|
| 1 | Reads the active unit tab and waits until the page shows that unit's content |
| 2 | Collects the unit's class rows and the subject ID from the page DOM |
| 3 | For each class and selected resource type, requests the class page and extracts download links |
| 4 | Fetches each selected file and identifies its real type from its contents |
| 5 | Builds the selected format in the browser and includes the local merge helper for supported Office files |

For **All units**, PESUClaw repeats steps 1–5 for every unit tab in turn and finally switches back to the tab you started on.

All file processing happens in your browser.

## Known drawbacks

- Only PDF files can be merged directly in the browser. Everything else (PPTX, DOC, DOCX, XLSX, etc.) goes into a ZIP instead of being converted.
- Office bundles include a Python helper and launchers to merge PDFs with DOC/DOCX/PPT/PPTX. LibreOffice is preferred. Windows users can use desktop Microsoft Office. Other formats such as XLSX stay in the ZIP as source files.
- Converting Office formats to PDF inside a browser extension is not reliably possible without external conversion services, so PESUClaw does not attempt in-extension conversion.
- Bookmarks that already exist inside the original PDFs are not carried over; the merged PDF gets one bookmark per source file instead.
- Everything is held in memory until the ZIP is built, so downloading a very large course in one go can use a lot of RAM.
- A single-type **Merge PDFs** download can produce a PDF and a ZIP, so your browser may ask whether to allow multiple downloads from `pesuacademy.com`.

## Troubleshooting

| Problem | What to try |
|---------|-------------|
| Update check unavailable | Select **Check now** in the toolbar popup or use **Latest releases** in the panel. Automatic checks retry with backoff. |
| A unit shows "Something went wrong" | PESU hadn't finished loading it. Wait a moment and click **Try again** (or the rescan button in the panel header). |
| "All units" skips a unit | PESU may not have loaded it in time. Open that unit manually and rescan, or run it again. |
| A file lands in the ZIP with the wrong extension | Open the browser console and look for a `[PESUClaw] Treating as ZIP` warning, then open an issue with the file type. |
| Downloads are missing or garbled | Disable download managers such as IDM, FDM, or JDownloader. |

## Supported resource types

| Type | ID | Description |
|------|----|-------------|
| Slides | 2 | Lecture slide decks (PDF/PPTX) |
| Notes | 3 | Course notes and handouts |
| Assignments | 5 | Assignment documents |
| QB | 6 | Question bank files |
| QA | 7 | Question & answer documents |
| MCQs | 8 | Current unit's questions and answer key in one PDF |

## Build and test

Use Node.js 22 or 24. Run `node scripts/build.mjs --zip` and `node scripts/check.mjs`. Store packages are named `PESUClaw-edge.zip` and `PESUClaw-firefox-store.zip`. Open [demo/index.html](demo/index.html) locally for an offline sample course. See [review instructions](docs/REVIEW.md).

## Project structure

```
PESUClaw/
├── src/                         # Shared source (both browsers)
│   ├── content.js               # Main content script — UI + fetch + merge logic
│   ├── popup.html               # Extension popup (toolbar icon click)
│   ├── popup.js                 # Popup logic — version display and update check
│   ├── panel.css                # Styles for the download panel and tab
│   ├── lib/
│   │   ├── pdf-lib.min.js       # PDF merging library (v1.17.1)
│   │   └── jszip.min.js         # ZIP creation library (v3.10.1)
│   └── icons/
│       ├── icon16.png
│       ├── icon32.png
│       ├── icon48.png
│       ├── icon64.png
│       ├── icon128.png
│       └── icon300.png
├── platforms/
│   ├── chrome/
│   │   └── manifest.json        # Chrome Manifest V3
│   └── firefox/
│       └── manifest.json        # Firefox Manifest V3
├── build.ps1                    # Build script (Windows)
├── build.sh                     # Build script (Linux/macOS)
├── build/                       # Assembled extensions (gitignored)
│   ├── chrome/
│   └── firefox/
├── LICENSE                      # MIT License
└── docs/
    ├── CHANGELOG.md             # Release history
    ├── CODE_OF_CONDUCT.md       # Community standards
    ├── CONTRIBUTING.md          # Contribution guidelines
    ├── DEVELOPER.md             # Technical architecture docs
    └── SECURITY.md              # Security policy
```

## Tech stack

- **Chrome**: Manifest V3 — content scripts injected with `"world": "MAIN"`
- **Firefox**: Manifest V3 with MAIN-world scripts
- **pdf-lib** v1.17.1 — client-side PDF merging and bookmarks
- **JSZip** v3.10.1 — client-side ZIP creation
- **jQuery** — from PESU Academy's page (not bundled)
- **pypdf** — used only by the optional Office merge helper that ships inside ZIP bundles

## Privacy

See the [privacy policy](PRIVACY.md) for course data, network requests, local storage and how each build handles updates.

## License

This project is licensed under the [MIT License](LICENSE). See [CONTRIBUTING](docs/CONTRIBUTING.md) to get involved.

## Author

**AAK1767**

Forked from [PESUmate](https://github.com/mohitpaddhariya/PESUmate) by Mohit Paddhariya.

## Acknowledgments

- Original project [PESUmate](https://github.com/mohitpaddhariya/PESUmate) by Mohit Paddhariya
- [pdf-lib](https://pdf-lib.js.org/) by Andrew Dillon
- [JSZip](https://stuk.github.io/jszip/) by Stuart Knightley
