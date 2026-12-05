# Zwaya — v0.4.0 (draft)

Existing Zwaya Smart Print Studio PWA, same repository and URL. Image processing and printing remain local. New local QR generation uses vendored qrcode-generator js1.4.4 (MIT). No QR data is sent to a third-party QR service.

Google Drive upload is opt-in and requires configuring a Google Cloud web OAuth client, enabling Drive API, and authorizing JavaScript origin https://abd2016sh-droid.github.io. The owner's public web OAuth Client ID is prefilled for Google Cloud project named-dialect-516923-a9. No client secret is required or stored. The field remains editable for authorized alternative configurations. Add the owner's account as an OAuth test user if needed. Uses drive.file scope and in-memory access tokens only. Existing folders require app authorization; this draft does not implement Google Picker. With no parent ID a new order folder is created in My Drive. Sharing is off by default; inherited permissions still apply. Do not use link sharing for confidential orders. Partial failures are not automatically retried to avoid duplicates; inspect the folder first. Print handoff clears the QR order, without deleting Drive files.

Pending: CI/browser checks, live OAuth setup, upload/share tests with non-sensitive files, installed-PWA update verification. Do not publish until these checks pass.

Browser regression workflow now includes this branch. Customer QR smoke test decodes the actual QR and exercises mocked Drive calls, private default, sharing, partial failure and offline use. Real Google OAuth/Drive remains a separate acceptance test.
