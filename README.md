# وضعیت مرجع ARIA — 2026-11-19

> **ساختار جاری پس از تصمیم مالک در 2026-11-19:** محصولات مستقیم VAYRO عبارت‌اند از ARIA، ARIANA، LEADORA، ARMIN MARKET، DANA و ARVAND مستقل. بسته تجارت بین‌الملل از ARIA خارج می‌شود؛ هوشمندی بازار به ARMIN MARKET و بازاریابی/رشد به LEADORA منتقل می‌شوند. baseline canonical برابر 639 حفظ می‌شود. جزئیات و وضعیت واقعی انتقال در [سند تغییر مرزبندی محصولات](docs/VAYRO_PRODUCT_BOUNDARY_CHANGE_2026-11-19_FA.md) است. این تصمیم هنوز به معنی تکمیل انتقال اجرایی یا انتشار Production نیست.
>
> **موجودی بدون دوباره‌شماری:** baseline برابر 639 ماژول canonical حفظ می‌شود. overlay تاریخی 111 ورودی دارد و بدون حذف در lineage نگهداری می‌شود. پس از cutover مالکیت، API/UI عمومی ARIA تعداد 72 ورودی را نشان می‌دهد: 39 مسئله، 25 ایده، 4 کنترل و 4 حوزه داخلی. 36 شناسه به ARVAND/ARMIN MARKET/LEADORA تخصیص یافته‌اند؛ دو سرویس مشترک در ARIA باقی می‌مانند. 71 موتور در کاتالوگ عمومی ARIA طراحی شده‌اند؛ 110 موتور فقط شمارش تاریخی overlay است.
>
> **وضعیت واقعی:** PR #3 باز و Draft است. cutover عمومی کاتالوگ در commit `a13e8cb8c98fb35d7854f1fe5562a7f086b0475f` پیاده‌سازی شده و CI وب/Node/API در run 44571041001 سبز است. این CI فقط cutover کاتالوگ و API وب را تأیید می‌کند؛ build اندروید، امضای انتشار، آزمون دستگاه، اتصال سرویس‌های زنده، MFA، پرداخت و backup/restore تأییدشده همچنان گیت‌های جداگانه‌اند. بنابراین ARIA هنوز Production-ready اعلام نمی‌شود.
>
> **کاتالوگ تجربه کاربری ARIA:** [ARIA_USER_EXPERIENCE_CATALOG_2026-11-19_FA.md](docs/ARIA_USER_EXPERIENCE_CATALOG_2026-11-19_FA.md)
>
> **سند تغییر جدید مرزبندی محصولات:** [VAYRO_PRODUCT_BOUNDARY_CHANGE_2026-11-19_FA.md](docs/VAYRO_PRODUCT_BOUNDARY_CHANGE_2026-11-19_FA.md)
>
> **سند بازطراحی و معیار پذیرش:** [ARIA_MASTER_REDESIGN_OPERATIONALIZATION_2026-11-19_FA.md](docs/ARIA_MASTER_REDESIGN_OPERATIONALIZATION_2026-11-19_FA.md)
>
> **گزارش کاتالوگ و ادغام دامنه‌های قدیمی:** [ARIA_111_MODULE_CATALOG_AND_LEGACY_APP_MERGE_REPORT_FA.md](docs/ARIA_111_MODULE_CATALOG_AND_LEGACY_APP_MERGE_REPORT_FA.md)

---

# ARIA — Global AI Super App

ARIA is a general-purpose AI super-app project. It is **not an accounting/ERP product**; that product is separate as ARIANA.

## Unified app direction

ARIA is intended to be one comprehensive app. The 369-module ARIA 25 report, the 639-module ARIA 32 source archive, and the 50 ideas from the reference image are different-version/different-purpose inventories and must not be summed. Use the [unified merge plan](docs/ARIA_UNIFIED_APP_MERGE_PLAN_FA.md) to reconcile IDs, map duplicate capabilities to shared engines, and keep web and Android on one versioned registry. The full ARIA 32.0.0 Android source archive has been located in the Library (original SHA-256: 9dcbb34ef98e4f11e661bd32bbd0573d4de7a3058743f45aa126322f44264f9f). A separate candidate fixes versionCode and stale verification gates, but neither archive nor candidate has yet been imported into this canonical Git repository. Android build, signing and device verification remain blocked.

## ARIA 32 Android build input

The isolated repaired candidate is not stored in this repository yet. To run the Android build workflow, upload the exact candidate ZIP from the repair report to this branch at:

release-input/ARIA_32_RUNTIME_FIXES_RELEASE_READINESS_SOURCE.zip

Expected SHA-256: 9d1e40acdb197de22c69c64336f5e3e0f4951a227ab28de443d73fc111375284

The workflow verifies this exact checksum, extracts the source, provisions the Gradle Wrapper, runs static/contract gates, then attempts debug APK and release bundle builds. Do not substitute the original archive; its SHA-256 is 9dcbb34ef98e4f11e661bd32bbd0573d4de7a3058743f45aa126322f44264f9f and it contains the versionCode mismatch fixed in the candidate.

## Functional redesign (2026-11-19)

The current web catalogue contains 65 records and is now grouped by functional domain through additive API metadata. The catalogue distinguishes 2 foundation records, 5 prototypes and 58 planned capabilities. "Foundation" is not a production-readiness claim. The new GET /api/modules/summary endpoint exposes this breakdown and its limitations.

- [Functional product redesign and module map](docs/ARIA_FUNCTIONAL_REDESIGN_2026-11-19_FA.md)
- [Legacy source inventory and ownership matrix](docs/ARIA_LEGACY_CAPABILITY_INVENTORY_2026-11-19_FA.md)
- [ARIA 32 source repair report and exact verification](docs/ARIA_32_SOURCE_REPAIR_REPORT_FA.md)

This is a web-catalogue classification, not the full Android 32 registry. Do not add the 65 web records to the reported 369 ARIA 25 records, 639 ARIA 32 records or 50 ideas. Those inventories require source provenance and ID-level reconciliation before migration.

## Web prototype

- Web URL: https://aria-web-production-12ba.up.railway.app
- Health endpoint: https://aria-web-production-12ba.up.railway.app/health
- Repository: https://github.com/gavad54/aria-android

Current source includes a Persian RTL mobile-first web interface, a Node.js API, rule-based starter plans, an optional OpenAI-compatible chat-completions adapter, PostgreSQL-backed account and plan storage, password hashing, signed short-lived bearer tokens, and API smoke tests. GitHub Actions checks JavaScript syntax and runs Node tests.

### Implemented API routes

- `GET /health`, `GET /api/health`: service and integration configuration status.
- `GET /api/modules`: prototype module registry.
- `POST /api/plan`: creates a three-stage plan. If `OPENAI_API_KEY` is configured, the server attempts an OpenAI-compatible API call; on provider failure it returns a clearly labeled rule-based fallback. If no key is configured, the plan is rule-based.
- `POST /api/intent`: validates and acknowledges a request.
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`: email/password account flows. Passwords are hashed with bcrypt; bearer tokens are signed with `ARIA_JWT_SECRET` and expire after two hours.
- `GET /api/plans`: lists up to 50 plans belonging to the authenticated user.
- Authenticated `POST /api/plan` calls save the plan under that account; unauthenticated plans are not persisted.

### Required runtime configuration

- `DATABASE_URL`: PostgreSQL connection URL.
- `ARIA_JWT_SECRET`: strong random secret, supplied through Railway variables, never committed to Git.
- `OPENAI_API_KEY`: optional provider key to enable live AI; no key is included in source.
- `OPENAI_BASE_URL` and `OPENAI_MODEL`: optional provider/model overrides.
- `DATABASE_SSL=true`: enables PostgreSQL TLS with certificate verification (`rejectUnauthorized: true`). For a private CA, set `DATABASE_SSL_CA` to the PEM certificate through a protected hosting variable. Do not disable certificate verification in production.

The PostgreSQL service has been provisioned in the Railway project, and the web service has been configured to reference its `DATABASE_URL`. Confirm the latest deployment and `/api/health` before treating database connectivity as operational. Never enter a real provider key in source code or chat.

## Engineering readiness audit (2026-11-07)

See [the cross-functional engineering readiness audit](docs/ARIA_ENGINEERING_READINESS_AUDIT_FA.md) for the verified release state, security findings, Android blockers, Railway topology observations, and prioritized delivery backlog. The current feature branch is not a production release. Do not infer a live ARIA web deployment from the historic URL below; re-verify the current Railway service and deployed commit before launch.

## Important limitations

This is an early web prototype, not a completed global super-app. Email verification, password reset, MFA, abuse monitoring beyond basic rate limiting, full privacy/legal review, durable audit trails, payments, notifications, voice, multilingual production UX, agent orchestration, external integrations, and the Android app/release package are not yet complete. The AI adapter cannot provide live AI until a valid provider key is configured in the hosting environment. Account and saved-plan endpoints require the database and JWT secret to be configured and verified.

## ARIA 32 source-package status

Source archive: `ARIA_32_RUNTIME_FIXES_RELEASE_READINESS_SOURCE.zip`

Original Library source archive SHA-256 (verified 2026-11-09):

```
9dcbb34ef98e4f11e661bd32bbd0573d4de7a3058743f45aa126322f44264f9f
```

A repaired candidate was created from the verified source archive in an isolated workspace:

```
9d1e40acdb197de22c69c64336f5e3e0f4951a227ab28de443d73fc111375284
```

The candidate has 505 ZIP entries and 8.3 MB uncompressed. It fixes Android/Backend versionCode parity, stale project and capability verifiers, migration-sequence assertion and bounded-executor gate; the package quality-gate now runs the current 32.0.0 checks. It is not an APK/AAB and is not imported into this repository. The Android workflow pins this exact checksum and waits for the archive at release-input/ARIA_32_RUNTIME_FIXES_RELEASE_READINESS_SOURCE.zip. The binary upload remains an external prerequisite.

## Hosting status inspected 2026-10-21

Railway reports the `aria-web` service and PostgreSQL service as online, with the latest web deployment marked `SUCCESS` and no current Railway alert counts. This is infrastructure status only; the public `/api/health` endpoint could not be independently queried from the current environment, so database query success, login flow, and provider configuration are not claimed as verified.

## Static checks on the source archive (rerun 2026-10-21)

- Backend JavaScript syntax checks passed.
- 12 selected unit/contract/runtime gate scripts passed.
- Android/backend module registries reportedly match at 639 modules for version 32.0.0.
- `bash scripts/aria32_static_gate.sh` passed in the current workspace (`ARIA32_STATIC_GATE_PASS`).
- All JavaScript files under `backend/src` passed `node --check`.
- `bash RELEASE_GATE.sh` did **not** pass end-to-end: it stopped at `FAIL: missing gradle` during release preflight. The Gradle Wrapper JAR is absent, system Gradle is absent, and Android SDK/`android.jar` are not installed in this workspace.
- GitHub Actions Node.js CI passed on commit `ab343a95e72a0a068b91e8cac322876dfae593f1` after adding dependency installation and fixing the test process shutdown race.
- Static checks do not prove an Android production build, live integrations, or end-to-end behavior.

## Android release blockers

1. Import the full source archive into the repository.
2. Restore or generate the Gradle Wrapper JAR.
3. Run Android build with Java 17, Android SDK platform 36 and build-tools 35.0.0.
4. Fix compile/test failures found by the real build.
5. Configure release signing through protected CI secrets.
6. Verify database, AI provider, notifications, and external integrations in a controlled environment.

## Status

| Item | Status |
|---|---|
| Web UI and starter-plan API | Implemented in repository |
| PostgreSQL service | Provisioned; connectivity must be verified |
| Account and private plan API | Implemented in source; Railway configured; database connectivity and live account flow not independently exercised |
| Live AI | Adapter implemented; provider key not configured/verified |
| Automated Node.js tests | **Pass** on commit `ab343a95e72a0a068b91e8cac322876dfae593f1` |
| Full ARIA 32 source imported | No |
| Android APK/AAB built and tested | No |
| Signed Android release | No |
| Production-grade global super-app | Not complete |

Do not treat ARIA as release-ready until the full source is present, CI and live integration tests pass, and the Android release has been built, tested, signed, and reviewed.

> وضعیت اجرایی به‌روز Overlayها، بلوغ Handlerها، شواهد CI و موانع Production: [گزارش وضعیت اجرایی ARIA در ۲۰۲۶-۱۱-۲۰](docs/ARIA_OVERLAY_EXECUTION_STATUS_2026-11-20_FA.md). پوشش ۲۵۴/۲۵۴ Handler اختصاصی محلی به معنی Production readiness نیست؛ ۶۳۹ قرارداد canonical هنوز در سطح Workflow خانواده‌ای‌اند.

## مرکز مدیریت مالک و فرماندهی هوش مصنوعی ARIA

پنل مالک در مسیر هم‌مبدأ `/owner-center.html` ارائه می‌شود و APIهای آن در همین سرور موجودند. برای فعال شدن دسترسی:

- `ARIA_OWNER_USER_IDS`: شناسه عددی حساب‌های مالک ARIA، جداشده با ویرگول؛ ایمیل یا شناسه کاربر عادی وارد نکنید.
- `ARIA_JWT_SECRET`: همان کلید امضای نشست ARIA که توسط مسیر ورود موجود استفاده می‌شود.
- `DATABASE_URL`: پایگاه داده PostgreSQL محصول ARIA.

جدول‌های افزوده در فرایند راه‌اندازی پایگاه داده ساخته می‌شوند. توکن ورود از جریان احراز هویت موجود ARIA گرفته می‌شود و API علاوه بر اعتبار JWT، شناسه مالک را با allowlist تطبیق می‌دهد. فایل کنترل پنل به‌صورت JavaScript خارجی و هم‌مبدأ بارگذاری می‌شود تا با Content Security Policy برنامه سازگار باشد.

ماژول‌ها و موتورهای درآمدی در ابتدا پیش‌نویس هستند. فعال‌سازی از API نیازمند `owner_approved: true` است و رابط کاربری نیز تأیید صریح مالک می‌گیرد. موتورهای درآمدی در این مرحله صرفاً تعریف و ثبت می‌شوند؛ اتصال صورتحساب، پرداخت و درآمد واقعی هنوز فعال نیست.

تحلیل فعلی فرماندهی هوش مصنوعی، بررسی قاعده‌محور وابستگی ماژول‌ها و پیوند موتورهای درآمدی است؛ این قابلیت هنوز پایش کامل زیرساخت یا مدل زبانی تشخیص علت ریشه‌ای نیست و هیچ تغییری را خودکار در تولید اعمال نمی‌کند.

پیش از استقرار، متغیرهای محرمانه را فقط در Secret/Variables میزبان ثبت کنید. دسترسی مالک، اتصال PostgreSQL، بازیابی پشتیبان، آزمون انتهابه‌انتها و تطبیق نسخه تولید باید جداگانه اثبات شوند.
