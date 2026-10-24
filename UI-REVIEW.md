# Clinic UI review

Scope: clinic only. Existing brand colors, API contracts and role permissions retained.

## Routes reviewed in browser
- [x] Owner: dashboard, queue, appointments, Doctor Desk, patients, doctors, settings, messages, inbox, support locked state.
- [x] Reception: dashboard, queue, appointments, Doctor Desk, patients, messages, inbox, support locked state. Settings redirects to dashboard.
- [x] Doctor: dashboard, queue, Doctor Desk; patient directory redirects to dashboard.
- [x] Doctor creation and existing doctor editor.
- [x] Login, registration, forgot password, missing-token reset password.

## Responsive validation
- [x] Loaded Owner routes: 320, 375, 390, 640, 768, 900, 1024, 1280, 1440px. 90 settled checks, no page/container horizontal overflow.
- [x] Auth and doctor editors: seven requested widths, 42 checks.
- [x] Reception/Doctor route viewport smoke checks and visible navigation verification.
- [x] Booking modal at seven widths; 320px patient form, vitals, billing, Rx, receipt and plans inspected.
- [x] Mobile shared filters now use a right side drawer with large controls and Show results action.

## Components and interactions
- [x] Tailwind PostCSS pipeline repaired; conflicting workspace stylesheet removed.
- [x] Shared page spacing, panels, typography, navigation and labelled mobile table cards.
- [x] Modal Escape, focus restoration, scroll locking and bounded scrolling.
- [x] Calendar keyboard date selection; queue details opened with Enter.
- [x] Registration, booking, reschedule and cancellation dialogs inspected without submission.
- [x] Queue walk-in, vitals, billing, prescription and thermal receipt previews inspected.
- [x] Doctor delay broadcast dialog inspected without sending.
- [x] Plan comparison and Pro support lock inspected.
- [x] Form accessible names, selected states, error alerts, loading announcements and reduced-motion adjustments.
- [x] Receipt toolbar mobile clipping and duplicate doctor prefix fixed.

## Unverified states / constraints
- [ ] Enterprise ticket list, compose/reply and Starter-only feature states require matching plan accounts; current clinic is Pro.
- [ ] Seat downgrade enforcement requires an over-limit clinic.
- [ ] Active consultation/discharge requires a serving patient; no patient workflow was changed for visual testing.
- [ ] Real save/delete, WhatsApp delivery, checkout, password reset and printing were not submitted.
- [ ] Large synthetic datasets, hardware mobile keyboard and physical-device touch/drag testing were not performed.
- [ ] This is not certification that every role × plan × data-state combination has been tested.

## Repeatable checks
Run `npm run lint`, `npm run typecheck`, `npm run build -- --webpack`, then `npm run verify:css`.
The CSS regression check rejects uncompiled Tailwind directives and missing utility/mobile table output.
