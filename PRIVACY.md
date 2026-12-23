# PESUClaw privacy policy

Effective December 23, 2026 · Version 1.6.0

PESUClaw is an independent extension for saving course materials available to you in PESU Academy. It has no developer-operated account service, advertising, analytics or telemetry.

## Course data

When you open PESU Academy, the extension reads the course page to find units and add its controls. It uses the browser's existing session to request course resources from PESU Academy. Requests can include subject, class, unit and document identifiers. Downloads use the file links supplied by the course page. PESUClaw does not ask for or read your password, export authentication cookies, or submit quiz answers.

The extension processes file names, selections, documents, questions, diagrams and answer keys in your browser. It does not send these to the developer. It keeps scan results in page memory until you reload or close the page. PDFs, ZIPs and other files you save remain on your device until you delete them. The optional Office conversion helper runs separately on your computer if you choose to use it.

## Permissions and updates

The extension uses access to www.pesuacademy.com and files.pesuacademy.com to display the panel and retrieve files. A browser rule allows the Academy page to read file responses from its file server. The rule applies only to requests from the Academy site to that server.

Microsoft Edge Add-ons and Firefox Add-ons builds rely on the browser for updates. They do not poll GitHub or jsDelivr. Following an external link opens that service in your browser.

For manual GitHub installations only, the browser periodically requests public release metadata from GitHub and, if necessary, jsDelivr. Those services receive normal network information such as your IP address. The extension omits credentials, referrers and course data from these requests. It stores release version, download URL, timestamps and retry information in local extension storage. Removing the extension clears that storage.

The optional Windows updater checks the same public release metadata and downloads the Chrome and Brave ZIP from GitHub. It uses your chosen installation path locally to replace the extension files. It sends no course or browser data.

**Enable Update Button.cmd** registers an optional local helper for the current Windows user. The helper stores the installation path and unpacked extension ID on the device. The browser asks for native messaging permission on first use. The helper opens the updater for that folder and cannot run a command supplied by the browser.

## Contact

For questions or corrections, use [PESUClaw Issues](https://github.com/AAK1767/PESUClaw/issues). Do not post credentials or personal course data in a public issue. Changes to this policy will be published here.
