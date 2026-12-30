SKILL EARN INDIA — PHASE 2 (SECURE BACKEND FOUNDATION)
====================================================

इस ZIP में Phase-1 learning website के साथ Cloudflare Worker + D1 database + mobile OTP login + role-protected Admin API + Razorpay subscription/webhook integration का backend foundation जोड़ा गया है। यह LIVE payment service नहीं है: Razorpay merchant account और MSG91 account अभी बनाना बाकी है। वास्तविक credentials डालकर test mode में जाँच के बाद ही public launch करें।

क्या जोड़ा गया है
-----------------
1. Mobile OTP Login: MSG91 SendOTP और VerifyOTP API; OTP browser में generate/verify नहीं होता।
2. Secure session: 7 दिन की signed session, HttpOnly + Secure + SameSite=Strict cookie.
3. Admin role: ADMIN_PHONE secret में निर्धारित नंबर को OTP verify के बाद admin role मिलता है। किसी browser/localStorage से admin नहीं बन सकता।
4. D1: users, plans, subscriptions, lessons, progress, payment_events और rate_limits.
5. Admin Panel: users list, subscription/event summary और D1 में lesson publish form.
6. Razorpay: Worker server-side subscription create करता है; webhook signature (HMAC SHA-256) verify करता है; duplicate event IDs को रोकता है; केवल webhook event से subscription status update करता है। Cancel-renewal request भी Worker से जाती है।
7. API: /api/health, /api/plans, /api/auth/send-otp, /api/auth/verify-otp, /api/auth/logout, /api/me, /api/subscription/create, /api/subscription/cancel, /api/webhooks/razorpay, /api/admin/overview, /api/admin/users, /api/admin/lessons, /api/lessons.

अभी क्या LIVE नहीं है / महत्वपूर्ण सीमाएँ
---------------------------------------
- MSG91 और Razorpay खाते/credentials ZIP में नहीं हैं। इनके बिना OTP और payment काम नहीं करेंगे।
- Existing 50 lesson library अभी data/content.json में public static learning content के रूप में है। Paid lesson protection तभी पूरी होगी जब premium content को D1 में migrate करके front-end को /api/lessons से load कराया जाए। API में D1 lessons के लिए entitlement check मौजूद है; static JSON को यह अपने-आप lock नहीं करता।
- Learning progress अभी browser localStorage में है; cross-device progress sync Phase 3 का काम है।
- Admin Panel फिलहाल students/summary देखता है और D1 lesson publish कर सकता है; refund, support tickets और detailed analytics अभी शामिल नहीं हैं।
- पहले टेस्ट mode में पूरा OTP + subscription + webhook flow जाँचें। सीधे live mode न खोलें।

DEPLOYMENT (Cloudflare)
----------------------
A. जरूरी चीजें
1. Cloudflare account.
2. Computer/Termux या किसी PC पर Node.js और Wrangler CLI (मोबाइल browser-only से full deploy कठिन होगा)।
3. MSG91 account (OTP SMS) और Razorpay merchant account (KYC/bank verification सहित)।

B. D1 Database
1. Cloudflare Dashboard → Workers & Pages → D1 SQL Database → Create database.
2. Database name: skill-earn-db
3. D1 Console में database/schema.sql की पूरी SQL चलाएँ।
4. database ID को wrangler.toml में REPLACE_WITH_YOUR_D1_DATABASE_ID की जगह रखें।
   अगर Phase-1 का पुराना D1 पहले से बना है तो पहले backup लें और database/migration_from_phase1.sql चलाएँ; schema.sql को पुराने database पर दुबारा blindly न चलाएँ।

C. MSG91 OTP Setup
1. MSG91 पर account बनाकर OTP service enable करें।
2. OTP template बनाएँ जिसमें ##OTP## variable हो और provider द्वारा approve किया गया हो।
3. MSG91 Authkey और OTP Template ID लें।
4. OTP template/SMS delivery के लिए provider के लागू नियम, DLT और balance जाँचें।

D. Razorpay Setup
1. Razorpay merchant account बनाकर KYC और bank verification पूरा करें।
2. पहले Test Mode API keys बनाएँ।
3. Dashboard में दो monthly plans बनाएँ: Starter ₹49/month और Pro ₹99/month. सही billing frequency monthly रखें।
4. दोनों Razorpay Plan IDs नोट करें (ये plan_... से शुरू होंगे)।
5. Webhook URL रखें: https://YOUR-WORKER-DOMAIN/api/webhooks/razorpay
6. Webhook secret स्वयं बनाएँ और subscription events चुनें: subscription.activated, subscription.charged, subscription.halted, subscription.cancelled, subscription.completed. Razorpay docs में उपलब्ध event list को dashboard पर verify करें।

E. Secrets (कभी frontend में न डालें)
Wrangler CLI में project folder से ये commands चलाएँ; हर command पर secret value prompt आएगी:
  npx wrangler secret put JWT_SECRET
  npx wrangler secret put ADMIN_PHONE
  npx wrangler secret put MSG91_AUTHKEY
  npx wrangler secret put MSG91_TEMPLATE_ID
  npx wrangler secret put RAZORPAY_KEY_ID
  npx wrangler secret put RAZORPAY_KEY_SECRET
  npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
  npx wrangler secret put RAZORPAY_PLAN_STARTER
  npx wrangler secret put RAZORPAY_PLAN_PRO

ADMIN_PHONE में अपना admin mobile number डालें (10 digit या 91 prefix सहित)। JWT_SECRET के लिए लंबा random secret रखें। Razorpay Key Secret, Webhook Secret, MSG91 Authkey किसी को WhatsApp/chat में न भेजें।

F. Deploy
1. wrangler.toml में D1 database ID भरें।
2. CLI से login: npx wrangler login
3. Database binding और static assets इसी project में configured हैं।
4. Deploy: npx wrangler deploy
5. Worker URL खोलकर /api/health जाँचें।
6. पहली बार ADMIN_PHONE से OTP login करें। उसके बाद Login / Account में Admin dashboard दिखाई देगा।
7. दूसरे mobile से student login test करें।

G. Payment test
1. Razorpay Test Mode plan IDs और Test API keys ही पहले डालें।
2. Webhook URL और secret सही configure करें।
3. Student login → Starter/Pro → Razorpay checkout → test payment.
4. Razorpay dashboard/webhook delivery logs में subscription.activated / subscription.charged event की पुष्टि करें।
5. /api/me से status active होने की जाँच करें। Frontend redirect या user द्वारा भेजे किसी payment-success संदेश पर भरोसा न करें।
6. Test सफल होने और KYC approval के बाद ही Live keys और Live Plan IDs लगाएँ।

Official docs
-------------
MSG91 Send OTP: https://docs.msg91.com/otp/sendotp
MSG91 Verify OTP: https://docs.msg91.com/en/otp/verify-otp
Razorpay Subscriptions: https://razorpay.com/docs/payments/subscriptions
Razorpay Subscription webhooks: https://razorpay.com/docs/webhooks/subscriptions
Razorpay Webhooks: https://razorpay.com/docs/webhooks
Cloudflare D1: https://developers.cloudflare.com/d1/
Cloudflare Workers secrets: https://developers.cloudflare.com/workers/configuration/secrets/

Plans displayed: Free ₹0, Starter ₹49/month, Pro ₹99/month. SMS and payment gateway charges may apply. Income is not guaranteed. Minors should use the service with parent/guardian guidance and consent.
