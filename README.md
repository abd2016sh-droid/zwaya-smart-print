# Zwaya — v0.4.1

Existing Zwaya Smart Print Studio PWA, same repository and URL. Image processing and printing remain local. New local QR generation uses vendored qrcode-generator js1.4.4 (MIT). No QR data is sent to a third-party QR service.

Google Drive upload is opt-in and requires configuring a Google Cloud web OAuth client, enabling Drive API, and authorizing JavaScript origin https://abd2016sh-droid.github.io. The owner's public web OAuth Client ID is prefilled for Google Cloud project named-dialect-516923-a9. No client secret is required or stored. The field remains editable for authorized alternative configurations. Add the owner's account as an OAuth test user if needed. Uses drive.file scope and in-memory access tokens only. Existing folders require app authorization; this draft does not implement Google Picker. With no parent ID a new order folder is created in My Drive. Sharing is off by default; inherited permissions still apply. Do not use link sharing for confidential orders. Partial failures are not automatically retried to avoid duplicates; inspect the folder first. Print handoff clears the QR order, without deleting Drive files.

v0.4.1 adds local ZIP extraction to print and Drive order selection (stored/deflate, no encrypted or ZIP64 archives). ZIP imports are bounded to 200 supported files and 256 MiB total per order, with 40 MiB per extracted file. Nested folder names are flattened; unsupported entries are skipped. No extraction to disk. New customer order button clears print and QR state while retaining preferences and in-memory Drive authorization. Software update remains a separate button. Live Drive and installed-PWA acceptance are separate from CI.

Browser regression workflow now includes this branch. Customer QR smoke test decodes the actual QR and exercises mocked Drive calls, private default, sharing, partial failure and offline use. Real Google OAuth/Drive remains a separate acceptance test.


v0.4.1.1 startup recovery: versioned script URLs and consistent cached app shell for root query-string navigation. Recovery page recover.html is an online-only escape route from older installed cache states; finish open orders and close other app windows before using. It clears Zwaya app caches and its service worker registration, not Drive or local preferences. Actual reported device failure has not been reproduced; browser regression is required before release.


v0.4.2: opt-in smart page fill reduces the default 5 mm margin to 2 mm, trims only completely white outer bands with padding and a 15% cap per edge, and always uses one uniform scale. No content stretching or automatic nonwhite cropping. Page preview is approximate because it uses the reduced-resolution processed preview; final PDF uses full-resolution pixels. Large canvases over 24 MP skip white trimming. Printer margins may require adjustment.


v0.4.2.1: third opt-in mode conservatively removes dark uniform bands (max 5.5% of shorter dimension, capped at 96 pixels), requiring a bright inner separation and rejecting uncertain/complete uniform frames and masked pages. Runs on raw crop after perspective and before enhancements; exact-white trim follows. Preview uses reduced-resolution source so its trim may vary slightly from full PDF. Real printed frames indistinguishable from scan borders may still be affected: review and switch to fit if needed. Moved preview after editing controls; scroll manual perspective selection into view. Synthetic batch tests include 21-image ZIP and timing, not direct physical printer or peak memory profiling.
