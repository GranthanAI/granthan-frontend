# GST wording follows billing's `gst_registered` (frontend)

## What changed
`/billing/plans` now says whether the seller is GST registered. Pricing page, checkout dialog, top-up dialog,
billing settings, credits settings and the admin price editor use it.

- `true`: the same text as before.
- `false`, or not yet known (plans still loading or failed): plain prices, no GST wording, no GSTIN field.
  The state is still asked for. A GSTIN saved earlier is kept while it still fits the state, otherwise cleared.

Deploy billing-service first or together: an older billing does not send the field, so no GST wording shows.

## Tests
typecheck and lint clean; vitest 902 passed (52 files). One run had a timeout in an unrelated chat test
(`chat-flow.test.ts`, a pending reply); it passed alone and in the next full run.

## Not changed
- `src/content/legal/`: the owner's values are not available. `terms.md` and `contact.md` contain
  "GSTIN [[GSTIN]]", which does not fit an unregistered seller.
- Admin screens showing stored data or gateway fees: "GSTIN <value>" on an account, and "Each payment's
  gateway fee and the GST on it are posted to the books." on settlement import.

## For the chartered accountant or lawyer to confirm
Shown to customers when not registered:
1. "All prices are in Indian rupees."
2. "State (place of supply)"
3. "Choose your state."
4. "The name on your invoices."
5. "Verify your email before paying. We use it for your invoice and payment receipts."
6. "Your payment went through. New models are unlocked now, and your invoice is under Settings → Billing."
7. Section names "Invoices" and "Credit notes", for what are bills of supply.
8. "Used on your invoices. A change applies to future invoices only; invoices already issued keep the details they were issued with."

In the legal pages:

9. "registered at [[REGISTERED_ADDRESS]] (GSTIN [[GSTIN]])" (terms) and "GSTIN: [[GSTIN]]" (contact): remove the GSTIN for an unregistered individual, and check "registered at".
10. "your GSTIN if you give one" (privacy): an unregistered seller no longer asks for it.

The document and email wording is listed in `billing-service/reports/gst-unregistered.md`.
