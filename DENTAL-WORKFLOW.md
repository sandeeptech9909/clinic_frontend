# Dental lab desk

## Working alone

Sign in as the owner. With no other lab staff, **Work board** shows **Solo lab**. Open an item, enter materials and a deadline, then choose **Save intake**. This assigns both production and delivery to you. Run the stages and approve QC yourself before dispatch. Record handover, create the invoice and use **Accounts** with the same login.

## Adding staff

Open **Team** to create a login. Open **Work board → Roles** as owner to assign its responsibility. New logins start with reception access. The dental lab uses existing staff identities and a separate lab-scoped role. Role changes are checked per API request. Open desks refresh their menu periodically.

| Role | Daily work |
|---|---|
| Owner | Team access, pricing, production, overrides, settings and finance |
| Manager | Assign work, review claims, verify QC and dispatch |
| Reception | Clinic intake, accept incoming orders, assign staff and record trial feedback |
| Technician | Own items and scans, design, production, holds, corrections and finishing |
| Delivery | Own pickups, trials, failed trips and signed or photographed handovers |
| Accounts | Invoices, receipts, adjustments, statements and revenue |

## Process an item

1. Open the clinic order and accept it. For a manual order choose **Orders → New**.
2. Use **Production, pickup & QC**. Save an intake type, materials, deadline and team members per item. A physical pickup can be requested before verification.
3. Verify the received work. Choose CAD, production or finishing as appropriate. Pause with a reason when information is missing. Trial work moves through ready, sent and returned. Record the clinic's feedback.
4. Finish and submit for QC. The manager or owner records an approval or requests correction. For linked remakes review the fault, decision and lab cost before approving.
5. In **Deliveries**, select items for one clinic, verify the checklist and create a challan. An office pickup requires the collector's name. A shipped item needs the receiver's name. Use the work board to add a photo or signature. A failed trip requires a reason and retry date.
6. For existing items without a saved workflow, the manager or owner can use the compact dispatch confirmation. Saving assignments switches the item to tracked production.

## Accounts

- New priced items retain the rate at intake. Owners can revise an unbilled price with a reason. Older items without a saved price fall back to the available rate.
- Under **Work board → Accounts**, select the clinic. Enter its opening dues once. Set a credit limit or use zero for no limit. A limit is checked when issuing a bill.
- Record a deposit once, then use **Apply advance**. Application lowers dues without adding another cash receipt. Opening balances are separate from current-period sales.
- A credit adjustment lowers dues without recording cash. Refunds and reversals link to the original receipt. A reversal uses the full remaining amount. Refunds may be partial. These are bookkeeping entries. The app does not move funds or issue a statutory credit-note PDF.
- An issued bill may have no notification. Check the channel. A queued message is not a delivery receipt.

## Local checks

Run `node --test src/tests/dental*.test.ts` from clinic_backend and `npm run test:e2e -- dental-production` from clinic_frontend. Both use disposable data. Use LAB_DIR to save browser screenshots. Historical transactions and missing trip records are not reconstructed.
