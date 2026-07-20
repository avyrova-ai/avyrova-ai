# Meta WhatsApp Cloud API — Operator Setup Guide

This guide connects Avyrova to a real WhatsApp Business number.

**No secret values appear in this document.** Where a token or secret is
required, the step says where to copy it from and where to paste it. Never paste
a token into a chat message, an issue, a commit, or this file.

Roles: steps 1–9 are performed in the Meta dashboards by someone with admin
access to the Meta Business Portfolio. Steps 10–12 are performed by whoever
holds Cloudflare deploy access.

---

## Before you start

Have ready:

- A Meta Business Portfolio (business account) you administer
- A phone number that is **not** currently registered with WhatsApp Messenger or
  another WhatsApp Business account
- Your Avyrova production domain
- Cloudflare Workers deploy access for the `avyrova` worker

---

## 1. Create or select the Meta app

1. Go to <https://developers.facebook.com/apps>.
2. **Create app**, or open your existing Avyrova app.
3. Choose use case **Other**, then app type **Business**.
4. Select the Business Portfolio that owns (or will own) the WhatsApp number.

## 2. Add the WhatsApp product

1. In the app dashboard, find **WhatsApp** and choose **Set up**.
2. Meta creates a **test** WhatsApp Business Account (WABA) and a test phone
   number automatically. Use these for the first end-to-end test.

## 3. Record the test WABA and Phone Number ID

In **WhatsApp → API Setup**, note:

- **Phone number ID** — the routing key Avyrova uses to map webhooks to your
  workspace. Not the phone number itself.
- **WhatsApp Business Account ID** (WABA ID)

Both are identifiers, not secrets, but keep them with your deployment notes.

## 4. Choose a verify token

Invent a random high-entropy string (for example from a password manager). This
is a shared secret **you** choose — Meta does not issue it. You will enter the
same value in two places: the Meta webhook form (step 5) and the Cloudflare
secret `META_VERIFY_TOKEN` (step 10).

Generate one without echoing it into shell history where possible; most password
managers can create a 32+ character random string.

## 5. Configure the callback URL

In **WhatsApp → Configuration → Webhook**, choose **Edit** and enter:

- **Callback URL**

  ```
  https://<your-production-domain>/api/webhooks/whatsapp
  ```

- **Verify token** — the value from step 4

Then choose **Verify and save**.

Meta immediately sends a `GET` with `hub.challenge`. Avyrova compares the verify
token in constant time and echoes the challenge. If verification fails:

- Confirm `META_VERIFY_TOKEN` is already set in Cloudflare (do step 10 first if
  not — the endpoint cannot verify a token it does not have)
- Confirm the deployment is live and the URL has no typo or trailing slash
- The route is public by design and does not redirect to login

## 6. Subscribe to the message fields

Still under **Configuration → Webhook fields**, subscribe to:

- **messages** — this single field delivers both inbound customer messages and
  outbound delivery/read status updates

Avyrova ignores fields it does not handle, so subscribing to extras is harmless
but unnecessary.

## 7. Subscribe the app to the WABA

In **WhatsApp → Configuration**, confirm the app is subscribed to the WhatsApp
Business Account. Without this, the webhook is configured but no events are ever
sent.

## 8. Create a system user and grant permissions

A user access token expires. Production requires a **system user** token.

1. Go to **Meta Business Suite → Business Settings → Users → System users**.
2. **Add** a system user, for example `avyrova-whatsapp`, with role **Admin**.
3. **Add assets** → assign the **WhatsApp Account** (your WABA) with full
   control.
4. Also assign the **App** from step 1.

## 9. Create the production access token

1. With the system user selected, choose **Generate new token**.
2. Select the Avyrova app.
3. Grant exactly these permissions:
   - `whatsapp_business_management`
   - `whatsapp_business_messaging`
4. Set the expiry to **Never** if your policy allows; otherwise record the expiry
   date and set a renewal reminder.
5. **Copy the token now** — Meta shows it only once.

Paste it directly into the `wrangler secret put` prompt in step 10. Do not store
it in a file, a ticket, or a chat message on the way there.

## 10. Configure Cloudflare secrets

Run these from the repository root. Each command prompts for the value; nothing
is echoed to the terminal or written to shell history.

```bash
npx wrangler secret put META_WHATSAPP_TOKEN      # step 9 token
npx wrangler secret put META_APP_SECRET          # App dashboard → Settings → Basic → App secret
npx wrangler secret put META_VERIFY_TOKEN        # the step 4 value
npx wrangler secret put META_PHONE_NUMBER_ID     # step 3 phone number ID
```

Optional:

```bash
npx wrangler secret put META_WABA_ID             # step 3 WABA ID
```

`WHATSAPP_PROVIDER` is already set to `meta` as a plain variable in
`wrangler.jsonc`. It is a transport name, not a secret.

> **Production will refuse to start with `WHATSAPP_PROVIDER=meta` until the four
> required secrets above are set.** This is deliberate: it makes a silent
> fallback to the mock transport impossible.

## 11. Register and verify the production phone number

When moving off the Meta test number:

1. **WhatsApp → API Setup → Add phone number**.
2. Enter the business number and complete SMS or voice verification.
3. Set the display name and business profile; Meta reviews the display name.
4. Complete Business Verification for the portfolio if prompted — required to
   raise messaging limits beyond the trial tier.
5. Update `META_PHONE_NUMBER_ID` to the **new** number's ID and redeploy.

## 12. Configure message templates

WhatsApp allows free-form replies only within 24 hours of the customer's last
message. Outside that window Avyrova sends an approved template or nothing.

1. In **WhatsApp Manager → Message templates**, create templates for the
   purposes Avyrova uses: appointment confirmation, appointment reminder, human
   follow-up, and conversation re-engagement.
2. Wait for Meta to approve each one (usually minutes, sometimes up to 24 hours).
3. In Avyrova, open **Integrations → WhatsApp → Message templates** and record
   each approved template's **exact** name and language code, then set its
   status to **Approved**.

Avyrova never invents template names. The panel lists which purposes still lack
an approved template.

## 13. Validate the connection

In Avyrova, open **Integrations → WhatsApp**:

1. Choose **Validate connection**. This calls the Meta Graph API with the stored
   token and reports success or failure without revealing any credential.
2. Choose **Send test message** and enter a number **you control**, in E.164
   format (`+15551234567`).

The test number must have messaged your business within the last 24 hours, or
Meta will reject free-form text and only an approved template will send.

## 14. Send the first real message

From your own phone, send a WhatsApp message to the connected business number,
then confirm in Avyrova:

- The conversation appears with channel **WhatsApp**
- The customer record was created once
- Ava replied once, and the reply arrived on your phone
- Delivery status advances to delivered, then read
- **System Health** shows received/sent counts and a recent inbound timestamp
- **Audit logs** show `whatsapp.message_received` and `whatsapp.message_sent`

---

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Webhook verification fails | `META_VERIFY_TOKEN` not set in Cloudflare, or does not match the Meta form exactly |
| Events never arrive | App not subscribed to the WABA (step 7), or `messages` field not subscribed (step 6) |
| Every webhook is rejected | `META_APP_SECRET` is wrong — it is the **app secret**, not the access token |
| Messages arrive but nothing appears in Avyrova | The Phone Number ID in Integrations does not match `META_PHONE_NUMBER_ID` |
| Replies fail outside 24 hours | No approved template recorded for that purpose (step 12) |
| Token rejected after working | A user token was used instead of a system user token, and it expired (step 8) |

## Security notes

- The access token and app secret exist only as encrypted Cloudflare Worker
  secrets. They are never written to Supabase and never sent to the browser.
- The integrations UI receives a boolean availability flag and a masked phone
  number — never a credential.
- Audit metadata records categories and a two-digit phone fingerprint, never
  message bodies or full phone numbers.
- Webhook payload signatures are verified against the raw request bytes before
  the body is parsed.

## Current limitation

Credentials are per-deployment, so **one** WhatsApp business number is supported.
Per-organization encrypted credential storage is not implemented; `MetaWhatsAppConfig`
in `integrations/whatsapp/meta-whatsapp-provider.ts` is the seam for adding it.
