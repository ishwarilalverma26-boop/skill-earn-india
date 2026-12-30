# Security and launch checklist

- [ ] Set `JWT_SECRET` to a long random value; never put it in frontend files.
- [ ] Set `ADMIN_PHONE` before the admin's first login. Admin role is assigned only after successful OTP verification.
- [ ] Configure MSG91 auth key and approved OTP template; test rate limits and expiry.
- [ ] Keep Razorpay API key secret and webhook secret in Worker secrets only.
- [ ] Verify Razorpay webhook signature against the raw request body and deduplicate using `x-razorpay-event-id`.
- [ ] Test activation, recurring charge, halt, cancellation and completion events.
- [ ] Confirm only active, non-expired subscriptions grant access to D1 paid lessons.
- [ ] Migrate any premium material out of public static JSON before selling paid access.
- [ ] Add clear subscription terms, renewal/cancellation/refund policy, privacy notice and support contact before launch.
- [ ] Obtain guardian consent and minimize collection of data from minors.
- [ ] Test from a student account and a separate admin account; verify students receive 403 on admin endpoints.
- [ ] Do not switch to live keys until test-mode verification and Razorpay merchant approval are complete.
