# راهنمای اجرای آزمایشی Worker مستقل ARIA

## مرزهای اجرا
- این Worker فقط متعلق به ARIA است و فقط به دیتابیس مستقل ARIA متصل می‌شود.
- Worker جدا از فرایند وب اجرا می‌شود؛ راه‌اندازی API به‌تنهایی Worker را فعال نمی‌کند.
- تنها handler فعلی `diagnostic.ping` است. این Worker هنوز عملیات تجاری یا تغییر داده‌های محصول انجام نمی‌دهد.
- این راهنما برای محیط توسعه/آزمایش است، نه Production.

## پیش‌نیاز
- Node.js مطابق نسخه ثبت‌شده در `package.json`.
- PostgreSQL اختصاصی ARIA.
- حساب دیتابیس مجزا با حداقل مجوزهای لازم برای جدول‌های صف و heartbeat؛ از حساب superuser استفاده نکنید.
- `WORKER_DATABASE_URL`: اتصال runtime با نقش اختصاصی Worker و حداقل مجوز؛ حساب API یا superuser نباشد.
- `MIGRATION_DATABASE_URL`: اتصال موقت مسئول دیتابیس برای اجرای migration توسعه پس از تأیید مالک.

## آماده‌سازی دستی دیتابیس توسعه
پس از بازبینی SQL و تأیید مالک برای دیتابیس توسعه ARIA، از ریشه مخزن اجرا کنید:

```bash
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/workers/migrations/001_aria_worker_queue.sql
```

پس از ایجاد نقش runtime با secret manager، فقط این مجوزها را بدهید:

```sql
GRANT USAGE ON SCHEMA public TO aria_worker_runtime;
GRANT SELECT, INSERT, UPDATE ON aria_worker_jobs TO aria_worker_runtime;
GRANT SELECT, INSERT, UPDATE ON aria_worker_instances TO aria_worker_runtime;
```

این migration در startup خودکار اجرا نمی‌شود. روی Production اجرا نکنید.

## اجرای مستقل
از ریشه مخزن:

```bash
ARIA_WORKER_ENABLED=true npm run worker:aria
```

متغیرهای لازم:
- `WORKER_DATABASE_URL`: اتصال دیتابیس اختصاصی ARIA.
- `ARIA_WORKER_ENABLED=true`: فعال‌سازی صریح Worker.
- `ARIA_WORKER_ID`: شناسه اختیاری و یکتای نمونه Worker.

برای توقف کنترل‌شده از SIGTERM یا SIGINT استفاده می‌شود. در حال حاضر هیچ سرویس supervisor، زمان‌بند میزبان یا استقرار دائمی در این PR ساخته نشده است؛ برای اجرای مداوم باید یک سرویس مستقل تحت process supervisor میزبان تعریف و سپس restart/recovery آن جداگانه آزموده شود.

## آزمون
CI شامل آزمون واحد و آزمون PostgreSQL مستقل برای dedupe، claim هم‌زمان، lease reclaim، retry، DLQ و heartbeat است. نتیجه فقط به SHA همان اجرای CI مربوط است.
