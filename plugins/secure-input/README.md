# Secure Input
An agent creates an immutable HTTPS GET request with jg__secure_input__request__request and calls jg__secure_input__request__inline with the returned request id to show the form directly in the transcript. Only a Pi owner with edit access can submit, reuse, or forget credentials. The destination (including path), Basic username, status and saved flag are public to readers. Never put secrets in these fields. Empty username selects Bearer. No redirects, query strings, response bodies, shell, or automatic retries.

Verify the full address before every approval: the destination will receive the credential. Use a trusted Pi page, device, server and plugins. Not a sandbox against malicious plugins or compromised hosts. One-time by default; optional storage via pi.secrets after HTTP 2xx (not proof of authentication). Reopen the same request to reuse; remove via the view. Deleting the thing retires its secrets. Backups may retain encrypted copies.

## Use
1. Create a request with `request({url, username})`, then call `inline({request})` with its id. Only the id is passed to the transcript card. If the card is unavailable, open the Secure Input thing beside the conversation.
2. Enter the secret in the masked field, never in the message composer. Optionally select Pi Vault. Confirm only for trusted destinations.
3. Check `status({request})` for the HTTP status and saved flag. The Vault settings list things with saved secrets, not their plaintext. A failed connection saves nothing.

## Local test and receipts
The exact reserved destination `https://demo.invalid/` is a local-only test. Use dummy data. Storage is preselected and clearly labelled for this test only. The test bypasses HTTP. Choose Manage to verify decryption or delete the test entry. No plaintext is displayed.

On submission the form collapses to a result. The signed-in owner's session receives a follow-up with only the result and saved flag, never a password, token, username or URL. This requires Send in the home session. A notification failure is marked separately and does not undo storage.

## Manage a saved credential
Open Settings → Vault and follow the arrow next to the named request. The **Thing** column is the request name, **Kind** is Secure Input. Rename using the Settings title. New requests accept an optional public `label`; the default uses the host and authentication type. Do not rely on a label as proof of destination.

The owner who saved the secret can show it for 15 seconds, copy it, replace it locally (not at the provider) or delete it. Reveal and copy use explicit person-only calls and expose plaintext to the owner's browser, never the chat tools. Use a trusted browser without screen sharing; clipboard managers may retain copies. Changing a credential in Pi does not rotate it at the provider.
