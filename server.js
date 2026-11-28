"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const expansionRuntime = require("./backend/aria_expansion_runtime.cjs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {Pool}=require("pg");
const {databaseSslConfig}=require("./db-config");
const {inspectRuntimeReadiness}=require("./backend/runtime-readiness.cjs");
const {initOwnerCenter,handleOwnerCenter}=require("./owner-command-center");
const {ENGINE_IDS,PLATFORM_CAPABILITIES}=require("./backend/integrations/pivand/index.cjs");
const root=__dirname;
const bridgeManifest=JSON.parse(fs.readFileSync(path.join(root,"backend/data/aria_web_catalog_bridge.json"),"utf8"));
const commercialManifest=JSON.parse(fs.readFileSync(path.join(root,"backend/data/aria_commercial_module_registry.json"),"utf8"));
const commercialById=new Map(commercialManifest.records.map(record=>[record.commercialModuleId,record]));
if(commercialManifest.records.length!==72||commercialManifest.totalProductFacingModuleCount!==711||commercialManifest.canonicalExecutionContractCount!==639)throw new Error("ARIA_COMMERCIAL_MODULE_REGISTRY_INVALID");
const bridgeByCatalogId=new Map(bridgeManifest.records.map(record=>[record.id,record]));
const port=Number(process.env.PORT||3000);
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml"};
const modules=[
 {id:"command-center",name:"مرکز فرمان هوشمند",status:"available",description:"ورودی یکپارچه برای درخواست‌ها و مسیرهای اقدام",revenueModel:"هستهٔ پلتفرم؛ اشتراک حرفه‌ای"},
 {id:"idea-to-value",name:"ایده تا ارزش",status:"prototype",description:"تبدیل ایده به مراحل اجرایی قابل پیگیری",revenueModel:"اشتراک حرفه‌ای؛ بستهٔ اعتبار"},
 {id:"opportunities",name:"رشد و فرصت‌ها",status:"prototype",description:"ثبت و اولویت‌بندی فرصت‌ها",revenueModel:"اشتراک حرفه‌ای"},
 {id:"learning-creator",name:"یادگیری و تولید",status:"prototype",description:"ساختاردهی برنامه‌های یادگیری و تولید محتوا",revenueModel:"اشتراک؛ فروش قالب"},
 {id:"workflows",name:"گردش‌کارها",status:"prototype",description:"طراحی فرایندها و نقاط تأیید",revenueModel:"اشتراک تیمی"},
 {id:"trust-control",name:"اعتماد و کنترل",status:"available",description:"اعتبارسنجی ورودی‌ها و مرزبندی اجرای امن",revenueModel:"کنترل پایه در همهٔ طرح‌ها"},
 {id:"ai-instagram",name:"ساخت کاور اینستاگرام با AI",status:"planned",description:"طراحی کاور و قالب‌های برندمحور؛ خروجی نهایی نیازمند اتصال تولید تصویر",revenueModel:"اعتبار تصویر؛ اشتراک حرفه‌ای"},
 {id:"image-editing",name:"ادیت و روتوش عکس",status:"planned",description:"ویرایش تصویر با حفظ رضایت و حقوق صاحب تصویر",revenueModel:"اعتبار تصویر"},
 {id:"profile-photo",name:"عکس پروفایل حرفه‌ای",status:"planned",description:"ساخت و آماده‌سازی عکس پروفایل برای کاربردهای حرفه‌ای",revenueModel:"پرداخت به‌ازای خروجی"},
 {id:"product-photo",name:"عکس محصول",status:"planned",description:"تصویر محصول با پس‌زمینه و قاب‌بندی تجاری",revenueModel:"اعتبار تصویر؛ بستهٔ فروشگاهی"},
 {id:"image-to-image",name:"تبدیل سبک تصویر با AI",status:"planned",description:"تغییر سبک تصویر با رعایت حقوق و محدودیت‌های محتوا",revenueModel:"اعتبار تصویر"},
 {id:"ad-banner",name:"بنر تبلیغاتی",status:"planned",description:"طراحی بنر با اندازه‌های کانال‌های تبلیغاتی",revenueModel:"اعتبار؛ اشتراک"},
 {id:"social-post-story",name:"پست و استوری",status:"planned",description:"ساخت پست و استوری با قالب‌های قابل ویرایش",revenueModel:"اشتراک؛ قالب پولی"},
 {id:"youtube-thumbnail",name:"تامبنیل یوتیوب",status:"planned",description:"تصویر بندانگشتی و نسخه‌های آزمون‌پذیر",revenueModel:"اعتبار تصویر"},
 {id:"face-reel",name:"ریلز و چهرهٔ سخنگو",status:"planned",description:"تولید ویدئوی سخنگو با افشای مصنوعی‌بودن و رضایت فرد",revenueModel:"اعتبار ویدئو"},
 {id:"avatar",name:"آواتار هوش مصنوعی",status:"planned",description:"ساخت آواتار غیرگمراه‌کننده برای کاربردهای مجاز",revenueModel:"اعتبار تصویر"},
 {id:"voice-video",name:"ویدئو ویدیویی",status:"planned",description:"تولید ویدئو از متن یا رسانهٔ مجاز",revenueModel:"اعتبار ویدئو"},
 {id:"subtitles-captions",name:"زیرنویس و کپشن",status:"planned",description:"رونویسی، زیرنویس و کپشن چندزبانه",revenueModel:"دقیقهٔ پردازش؛ اشتراک"},
 {id:"text-to-video",name:"تبدیل متن به ویدئو",status:"planned",description:"تبدیل سناریو به کلیپ با کنترل حقوق محتوا",revenueModel:"اعتبار ویدئو"},
 {id:"podcast-clips",name:"کلیپ‌سازی از پادکست",status:"planned",description:"استخراج بخش‌های کوتاه از فایل صوتی مجاز",revenueModel:"دقیقهٔ پردازش"},
 {id:"product-video-ad",name:"ویدئوی تبلیغ محصول",status:"planned",description:"ساخت سناریو و ویدئوی معرفی محصول",revenueModel:"اعتبار ویدئو؛ بستهٔ فروشگاهی"},
 {id:"logo-design",name:"طراحی لوگو با AI",status:"planned",description:"تولید ایدهٔ لوگو و خروجی قابل بازبینی؛ بررسی علامت تجاری جداگانه",revenueModel:"بستهٔ طراحی؛ اشتراک"},
 {id:"product-packaging",name:"بسته‌بندی محصول",status:"planned",description:"مفهوم بصری بسته‌بندی و ماکاپ",revenueModel:"بستهٔ طراحی"},
 {id:"professional-catalog",name:"کاتالوگ حرفه‌ای",status:"planned",description:"ساخت کاتالوگ از داده‌های تأییدشدهٔ محصول",revenueModel:"اشتراک؛ خروجی پولی"},
 {id:"mockup-maker",name:"موکاپ تبلیغاتی",status:"planned",description:"قرار دادن طرح روی موکاپ‌های کاربردی",revenueModel:"اعتبار تصویر"},
 {id:"character-design",name:"طراحی کاراکتر",status:"planned",description:"ساخت شخصیت بصری برای برند یا داستان",revenueModel:"اعتبار تصویر؛ مجوز تجاری جداگانه"},
 {id:"business-prompts",name:"پرامپت‌نویسی کسب‌وکار",status:"planned",description:"ساخت و مدیریت پرامپت‌های قابل استفادهٔ مجدد",revenueModel:"اشتراک؛ فروش قالب"},
 {id:"prompt-pack",name:"ساخت و فروش پک پرامپت",status:"planned",description:"بسته‌بندی، نسخه‌بندی و فروش پرامپت‌های اصیل",revenueModel:"کارمزد بازارگاه"},
 {id:"instagram-caption",name:"کپشن اینستاگرام",status:"planned",description:"نوشتن کپشن با لحن و هدف مشخص",revenueModel:"اشتراک؛ اعتبار متنی"},
 {id:"content-ideas",name:"ایده‌پردازی محتوایی",status:"planned",description:"تقویم ایده و بریف محتوایی",revenueModel:"اشتراک"},
 {id:"content-calendar",name:"تقویم محتوایی",status:"planned",description:"زمان‌بندی و سازمان‌دهی محتوا",revenueModel:"اشتراک تیمی"},
 {id:"content-management",name:"مدیریت محتوا با AI",status:"planned",description:"گردش‌کار تأیید، نسخه‌بندی و بازاستفادهٔ محتوا",revenueModel:"اشتراک تیمی"},
 {id:"resume-portfolio",name:"رزومه و پورتفولیو",status:"planned",description:"تولید رزومه و نمونه‌کار از اطلاعات واقعی کاربر",revenueModel:"خروجی پولی؛ اشتراک"},
 {id:"translation-localization",name:"ترجمه و بومی‌سازی",status:"planned",description:"ترجمهٔ متن و بومی‌سازی متناسب با بازار مقصد",revenueModel:"اعتبار متنی؛ طرح سازمانی"},
 {id:"pdf-summary",name:"خلاصه‌سازی PDF و مقاله",status:"planned",description:"استخراج و خلاصه‌سازی فایل‌های مجاز همراه ارجاع به بخش‌ها",revenueModel:"اعتبار سند؛ اشتراک"},
 {id:"flashcards-quizzes",name:"فلش‌کارت و آزمون",status:"planned",description:"تولید پرسش، آزمون و فلش‌کارت از منابع کاربر",revenueModel:"اشتراک آموزشی"},
 {id:"ai-tool-tutorials",name:"آموزش ابزارهای هوش مصنوعی",status:"planned",description:"راهنمای گام‌به‌گام و به‌روز ابزارها",revenueModel:"اشتراک؛ دورهٔ پولی"},
 {id:"chatbot-builder",name:"ساخت چت‌بات پاسخ‌گو",status:"planned",description:"ساخت دستیار مبتنی بر دانش تأییدشدهٔ کسب‌وکار",revenueModel:"اشتراک SaaS؛ مصرف API"},
 {id:"customer-support",name:"اتوماسیون پشتیبانی مشتری",status:"planned",description:"دسته‌بندی درخواست و پیش‌نویس پاسخ با تأیید انسانی",revenueModel:"اشتراک تیمی"},
 {id:"faq-builder",name:"ساخت FAQ هوشمند",status:"planned",description:"تولید پرسش‌های متداول از اسناد تأییدشده",revenueModel:"اشتراک؛ راه‌اندازی سازمانی"},
 {id:"data-analysis",name:"تحلیل داده با AI",status:"planned",description:"تحلیل داده‌های بارگذاری‌شده با توضیح محدودیت و منبع",revenueModel:"اشتراک؛ مصرف پردازش"},
 {id:"reports-dashboards",name:"گزارش و داشبورد",status:"planned",description:"تبدیل دادهٔ معتبر به گزارش و نمودار",revenueModel:"اشتراک حرفه‌ای"},
 {id:"data-cleaning",name:"پاکسازی و مرتب‌سازی داده",status:"planned",description:"تشخیص دادهٔ تکراری، ناهماهنگی و خطا با پیش‌نمایش قبل از تغییر",revenueModel:"پردازش؛ اشتراک"},
 {id:"no-code-site",name:"ساخت سایت بدون کدنویسی",status:"planned",description:"تولید پیش‌نویس سایت و نشر پس از تأیید کاربر",revenueModel:"اشتراک؛ میزبانی"},
 {id:"landing-page",name:"صفحه‌ساز هوشمند",status:"prototype",description:"ساخت پیش‌نویس صفحهٔ فرود فارسی، ویرایش متن و پیش‌نمایش؛ انتشار عمومی هنوز فعال نیست",revenueModel:"اشتراک حرفه‌ای؛ قالب‌های تخصصی"},
 {id:"no-code-app",name:"ساخت اپلیکیشن No-Code",status:"planned",description:"تولید نمونهٔ اولیهٔ اپ و گردش‌کار؛ انتشار نیازمند آزمون جداگانه",revenueModel:"اشتراک حرفه‌ای"},
 {id:"seo-content",name:"سئو و بهینه‌سازی محتوا",status:"planned",description:"ممیزی محتوا و پیشنهادهای قابل بررسی برای سئو",revenueModel:"اشتراک"},
 {id:"product-copy",name:"توضیحات محصول",status:"planned",description:"متن محصول با ویژگی‌های تأییدشده و بدون ادعاهای ساختگی",revenueModel:"اعتبار متنی؛ بستهٔ فروشگاهی"},
 {id:"digital-products",name:"کتاب الکترونیکی و فایل دیجیتال",status:"planned",description:"تولید و بسته‌بندی فایل دیجیتال با بررسی حقوق محتوا",revenueModel:"کارمزد بازارگاه؛ فروش قالب"},
 {id:"photo-restoration",name:"ترمیم عکس قدیمی",status:"planned",description:"ترمیم تصویر با مشخص‌کردن ماهیت بازسازی‌شده",revenueModel:"اعتبار تصویر"},
 {id:"workflow-automation",name:"طراحی گردش‌کار و اتوماسیون",status:"planned",description:"اتصال مراحل تکراری با ثبت مجوز، گزارش و تأیید انسانی",revenueModel:"اشتراک تیمی؛ راه‌اندازی سازمانی"},
 {id:"reels-script",name:"سناریونویسی ریلز","status":"planned","description":"سناریوی کوتاه با قلاب، روایت، دعوت به اقدام و کنترل ادعاها","revenueModel":"اعتبار متنی؛ اشتراک سازندگان"},
 {id:"ad-copywriting",name:"بازنویسی متن تبلیغاتی","status":"planned","description":"نسخه‌های تبلیغاتی برای کانال‌های مختلف با کنترل ادعا و مخاطب","revenueModel":"اعتبار متنی؛ اشتراک کسب‌وکار"},
 {id:"educational-content",name:"ساخت محتوای آموزشی","status":"planned","description":"طرح درس، اهداف یادگیری، مثال و ارزیابی بر پایه منابع مشخص","revenueModel":"اشتراک آموزشی؛ فروش قالب"},
 {id:"ai-sales-assistant",name:"دستیار فروش هوشمند","status":"planned","description":"پیش‌نویس پیگیری مشتری و پیشنهاد بعدی با تأیید انسان و ثبت سوابق","revenueModel":"اشتراک تیم فروش؛ هزینه راه‌اندازی"},
 {id:"ai-voiceover",name:"گویندگی و نریشن با AI","status":"planned","description":"تبدیل متن مجاز به نریشن با رضایت و مجوز صدای لازم","revenueModel":"دقیقهٔ تولید؛ اشتراک"},
 {id:"life-home-assistant",name:"دستیار خانه و زندگی",status:"planned",description:"زیرماژول‌های تعمیر و نگهداری خانه، مدیریت کارهای روزمره، نظافت، جابه‌جایی، باغبانی، نصب و تعمیرات و برنامه‌ریزی غذای سالم؛ متصل به گردش‌کارها و بازار خدمات",revenueModel:"اشتراک خانوادگی؛ کارمزد معرفی متخصص پس از احراز و رضایت؛ خدمات ممتاز"},
 {id:"smart-shopping-household",name:"خرید هوشمند و مدیریت هزینه",status:"planned",description:"مقایسه قیمت و ارزش خرید، بررسی اصالت و کیفیت، بودجه‌بندی، فهرست خرید، بازگشت کالا، هدیه و بازیافت؛ متصل به بازارگاه و موتور داده",revenueModel:"اشتراک خرید هوشمند؛ کمیسیون افشاشده همکاری در فروش؛ خدمات فروشندگان"},
 {id:"family-health-wellbeing",name:"سلامت و رفاه خانواده",status:"planned",description:"برنامه‌ریزی وعده غذایی، عادت‌های سالم، خواب، ورزش، استرس، مراقبت کودک و حیوان خانگی و یادگیری زبان؛ ابزارهای عمومی رفاهی نه تشخیص یا درمان پزشکی",revenueModel:"اشتراک خانوادگی؛ محتوای آموزشی پولی؛ ارجاع شفاف به خدمات مجاز"},
 {id:"career-learning-productivity",name:"رشد شغلی و بهره‌وری",status:"planned",description:"مسیر شغلی و مهارتی، مدیریت زمان و تمرکز، تولید محتوای حرفه‌ای، وب‌سایت، شبکه اجتماعی، گزارش و تحلیل عملکرد، دریافت وجه و پیگیری نتیجه",revenueModel:"اشتراک حرفه‌ای؛ اعتبار تولید محتوا؛ فروش قالب و خدمات تخصصی"},
 {id:"travel-leisure-planner",name:"برنامه‌ریز سفر و اوقات فراغت",status:"planned",description:"برنامه سفر، اقامت، بودجه، تجربه‌های محلی، حمل‌ونقل، مسیر، مدارک، حیوان خانگی و گروه همسفر؛ رزرو و پرداخت فقط با اتصال تأییدشده",revenueModel:"اشتراک سفر؛ کمیسیون رزرو افشاشده؛ بسته برنامه‌ریزی"},
 {id:"business-model-studio",name:"استودیو طراحی مدل کسب‌وکار",status:"planned",description:"انتخاب و ترکیب ۲۰ مدل درآمدی، تحلیل مشتری و کانال، قیمت‌گذاری، هزینه متغیر، حاشیه سود، سناریو و آزمایش بازار؛ بدون وعده درآمد قطعی",revenueModel:"اشتراک کارآفرینی؛ گزارش امکان‌سنجی پولی؛ خدمات مشاوره"},
 {id:"revenue-commerce-engine",name:"موتور درآمد، تجارت و تسویه",status:"planned",description:"پیکربندی اشتراک، فریمیوم، بازارگاه، تجارت الکترونیک، فروش مستقیم و عمده، تبلیغات، همکاری در فروش، مجوز، فرانچایز، خرده‌فروشی، توزیع، پرداخت مصرفی، اجاره و لیزینگ؛ نیازمند قرارداد، پرداخت و کنترل مالی",revenueModel:"کارمزد تراکنش شفاف؛ اشتراک فروشنده؛ هزینه راه‌اندازی؛ هزینه خدمات و تسویه"},
 {id:"creator-platform-community",name:"موتور پلتفرم، محتوا و جامعه",status:"planned",description:"خدمات حرفه‌ای، محصولات دیجیتال، جامعه مشتریان، پلتفرم چندطرفه، مدل داده‌محور، محتوای اشتراکی و ارجاع؛ همراه مدیریت سازنده، کیفیت و حقوق محتوا",revenueModel:"اشتراک سازنده؛ کارمزد بازارگاه؛ فروش محصول دیجیتال؛ خدمات حرفه‌ای"},
 {id:"on-demand-local-services",name:"بازار خدمات درخواستی و محلی",status:"planned",description:"ثبت درخواست، تطبیق متخصص، دریافت پیشنهاد، زمان‌بندی، امتیازدهی و پیگیری خدمات خانه و زندگی؛ احراز ارائه‌دهنده و رسیدگی به شکایت لازم است",revenueModel:"کارمزد سرنخ یا سفارش با افشای شفاف؛ اشتراک متخصص؛ جایگاه تبلیغاتی مشخص"},
 {id:"international-trade-studio",name:"استودیوی تجارت بین‌الملل",status:"planned",description:"تحلیل بازار و کشور مقصد، غربال فرصت‌های صادرات و واردات، چک‌لیست اسناد، مقایسه تأمین‌کننده، برآورد سناریویی هزینه و ریسک، آماده‌سازی پیش‌نویس پیشنهاد تجاری و پیگیری معامله؛ قیمت و مقررات باید از منبع معتبر و تاریخ‌دار تأیید شوند",revenueModel:"اشتراک حرفه‌ای تجارت؛ گزارش بازار پولی؛ اعتبار تحلیل؛ خدمات راه‌اندازی سازمانی"},
 {id:"market-intelligence",name:"هوشمندی بازار و کشف فرصت",status:"planned",description:"کشف نیاز و دسته‌بندی بازار، مقایسه عرضه و تقاضا، تحلیل رقبا و جایگاه‌یابی، امتیازدهی فرصت با شواهد، ساخت فهرست فروشندگان و خریداران و ارجاع کنترل‌شده به ARMIN MARKET بدون تکرار یا تصاحب بازارگاه مستقل",revenueModel:"اشتراک تحلیل بازار؛ گزارش رقابتی؛ سرنخ تجاری با رضایت و افشای منبع"},
 {id:"digital-commerce-studio",name:"استودیوی تجارت و فروشگاه دیجیتال",status:"planned",description:"ساخت کاتالوگ و صفحه محصول، مدیریت ویژگی و تنوع کالا، موجودی نمایشی، پیشنهاد قیمت و بسته، سبد و سفارش در صورت اتصال واقعی، محتوای محصول و تحلیل تبدیل؛ دفترکل، حسابداری و ERP خارج از ARIA و متعلق به ARIANA است",revenueModel:"اشتراک فروشنده؛ قالب فروشگاهی؛ هزینه راه‌اندازی؛ کارمزد شفاف سفارش در اتصال مجاز"},
 {id:"creative-media-studio",name:"استودیوی خلاقیت و رسانه",status:"planned",description:"تبدیل بریف به ایده و هویت بصری، طراحی لوگو و اقلام برند، تصویر محصول، بنر، پست، استوری، سناریوی ریلز، ویدئو و کاتالوگ؛ مدیریت نسخه‌ها، حقوق رسانه، رضایت افراد و کنترل کیفیت خروجی",revenueModel:"اعتبار تصویر و ویدئو؛ بسته طراحی؛ اشتراک سازنده؛ فروش قالب اصیل"},
 {id:"cloud-workspace-management",name:"مدیریت فضای ابری و منابع",status:"planned",description:"مدیریت فضای فایل، پروژه‌ها، سهمیه و مصرف، پایش سلامت سرویس‌های متصل، گزارش هزینه، سیاست نگهداری و درخواست پشتیبان‌گیری؛ عملیات زیرساختی حساس فقط از طریق اتصال رسمی، مجوز حداقلی، تأیید مالک و ثبت ممیزی؛ بدون دسترسی خودکار به حساب‌های ابری",revenueModel:"اشتراک فضای کاری؛ سهمیه ذخیره‌سازی؛ گزارش هزینه و مدیریت سازمانی"},
 {id:"website-page-builder",name:"سایت‌ساز و صفحه‌ساز",status:"planned",description:"تبدیل نیاز کسب‌وکار به ساختار سایت، تولید صفحه فارسی و چندزبانه، ویرایش بلوکی، قالب و مؤلفه، پیش‌نمایش موبایل، بررسی دسترس‌پذیری و SEO، نسخه‌بندی و انتشار کنترل‌شده با دامنه تأییدشده و امکان بازگشت نسخه",revenueModel:"اشتراک سایت‌ساز؛ فروش قالب؛ میزبانی و دامنه با هزینه شفاف؛ خدمات راه‌اندازی"},
 {id:"growth-marketing-engine",name:"موتور بازاریابی و رشد",status:"planned",description:"تقسیم‌بندی مخاطب با داده مجاز، طراحی کمپین، تقویم محتوا، متن و پیشنهاد، فرم جذب سرنخ، مدیریت رضایت و لغو عضویت، تحلیل قیف و گزارش عملکرد؛ ارسال یا انتشار فقط از API رسمی، با مجوز کاربر و محدودیت نرخ",revenueModel:"اشتراک بازاریابی؛ اعتبار تحلیل؛ بسته کمپین؛ خدمات مدیریت رشد با شاخص‌های قابل سنجش"}

];
const MODULE_DOMAIN_BY_ID = Object.freeze({
 "command-center":"workspace","idea-to-value":"workspace","opportunities":"workspace","workflows":"workspace",
 "trust-control":"trust",
 "learning-creator":"learning","flashcards-quizzes":"learning","ai-tool-tutorials":"learning","career-learning-productivity":"learning",
 "ai-instagram":"creative","image-editing":"creative","profile-photo":"creative","product-photo":"creative","image-to-image":"creative","ad-banner":"creative","social-post-story":"creative","youtube-thumbnail":"creative","avatar":"creative","logo-design":"creative","product-packaging":"creative","professional-catalog":"creative","mockup-maker":"creative","character-design":"creative","photo-restoration":"creative",
 "face-reel":"media","voice-video":"media","subtitles-captions":"media","text-to-video":"media","podcast-clips":"media","product-video-ad":"media",
 "business-prompts":"content","prompt-pack":"content","instagram-caption":"content","content-ideas":"content","content-calendar":"content","content-management":"content","resume-portfolio":"content","translation-localization":"content","seo-content":"content","product-copy":"content","reels-script":"content","ad-copywriting":"content","educational-content":"content",
 "pdf-summary":"knowledge","chatbot-builder":"knowledge","customer-support":"knowledge","faq-builder":"knowledge",
 "data-analysis":"data","reports-dashboards":"data","data-cleaning":"data",
 "no-code-site":"web-builder","landing-page":"web-builder","no-code-app":"web-builder",
 "workflow-automation":"automation",
 "life-home-assistant":"personal","smart-shopping-household":"personal","family-health-wellbeing":"personal","travel-leisure-planner":"personal",
 "business-model-studio":"business","revenue-commerce-engine":"business","ai-sales-assistant":"business",
"creator-platform-community":"community","on-demand-local-services":"community",
 "international-trade-studio":"business","market-intelligence":"community","digital-commerce-studio":"business",
 "creative-media-studio":"creative","cloud-workspace-management":"automation","website-page-builder":"web-builder","growth-marketing-engine":"content","digital-products":"content","ai-voiceover":"media"
});
const MODULE_DOMAIN_LABELS = Object.freeze({
 workspace:"فضای کار و فرماندهی",trust:"اعتماد و کنترل",learning:"یادگیری و رشد",
 creative:"استودیوی خلاقیت و تصویر",media:"صوت و ویدئو",content:"محتوا و بازاریابی",
 knowledge:"دانش و پشتیبانی",data:"داده و تحلیل", "web-builder":"ساخت وب و محصول",
 automation:"اتوماسیون",personal:"دستیار زندگی و امور شخصی",business:"کسب‌وکار و درآمد",
 community:"جامعه و خدمات"
});
const EXTERNAL_EXECUTION_REQUIRED = new Set(["ai-instagram","image-editing","profile-photo","product-photo","image-to-image","ad-banner","social-post-story","youtube-thumbnail","face-reel","avatar","voice-video","text-to-video","podcast-clips","product-video-ad","logo-design","product-packaging","professional-catalog","mockup-maker","character-design","prompt-pack","no-code-site","no-code-app","workflow-automation","ai-voiceover","revenue-commerce-engine","creator-platform-community","on-demand-local-services","travel-leisure-planner","cloud-workspace-management","website-page-builder","growth-marketing-engine","digital-commerce-studio","creative-media-studio"]);
// Product ownership routing is explicit: ARIA retains general workflows while specialist capabilities route to their VAYRO sibling or internal ARIA domain.
const PRODUCT_OWNERSHIP_BY_CATALOG_ID = {
 "international-trade-studio": { ownerProduct: "ARVAND", ownerDomain: "international_trade", executionBoundary: "ROUTE_TO_OWNER_PRODUCT", productRouteState: "PRODUCT_CONNECTOR_NOT_CONNECTED" },
 "market-intelligence": { ownerProduct: "ARMIN MARKET", ownerDomain: "market_intelligence", executionBoundary: "ROUTE_TO_OWNER_PRODUCT", productRouteState: "PRODUCT_CONNECTOR_NOT_CONNECTED" },
 "growth-marketing-engine": { ownerProduct: "LEADORA", ownerDomain: "marketing_growth", executionBoundary: "ROUTE_TO_OWNER_PRODUCT", productRouteState: "PRODUCT_CONNECTOR_NOT_CONNECTED" },
 "ai-sales-assistant": { ownerProduct: "LEADORA", ownerDomain: "business_operations", executionBoundary: "ROUTE_TO_OWNER_PRODUCT", productRouteState: "PRODUCT_CONNECTOR_NOT_CONNECTED" },
 "digital-commerce-studio": { ownerProduct: "ARIA", ownerDomain: "GANJINEH", executionBoundary: "ARIA_INTERNAL_DOMAIN" },
 "creative-media-studio": { ownerProduct: "ARIA", ownerDomain: "NEGAH", executionBoundary: "ARIA_INTERNAL_DOMAIN" },
 "cloud-workspace-management": { ownerProduct: "ARIA", ownerDomain: "SEPEHR", executionBoundary: "ARIA_INTERNAL_DOMAIN" },
 "website-page-builder": { ownerProduct: "ARIA", ownerDomain: "NAMA", executionBoundary: "ARIA_INTERNAL_DOMAIN" }
};
const catalogModules = modules.map((module) => {
 const alias=bridgeByCatalogId.get(module.id);
 if(!alias||!Number.isInteger(alias.catalogEntryId)||!Number.isInteger(alias.capabilityContractId))throw new Error("ARIA_CATALOG_ALIAS_MAPPING_INVALID:"+module.id);
 const ownership = PRODUCT_OWNERSHIP_BY_CATALOG_ID[module.id] || {
  ownerProduct: "ARIA",
  ownerDomain: MODULE_DOMAIN_BY_ID[module.id],
  executionBoundary: "ARIA_LOCAL_WORKFLOW"
 };
 return {
  ...module,
  ...ownership,
  catalogStatus: module.status || "planned",
  status: "active",
  product: "ARIA",
  catalogEntryId: alias.catalogEntryId,
  capabilityContractId: alias.capabilityContractId,
  aliasOfContractId: alias.capabilityContractId,
  runtimeState: "ACTIVE_LOCAL_WORKFLOW",
  externalExecutionState: EXTERNAL_EXECUTION_REQUIRED.has(module.id) ? "ADAPTER_REQUIRED_FOR_EXTERNAL_ACTIONS" : "LOCAL_WORKFLOW_ONLY",
  domain: MODULE_DOMAIN_BY_ID[module.id] || "unclassified",
  domainLabel: MODULE_DOMAIN_LABELS[MODULE_DOMAIN_BY_ID[module.id]] || "نیازمند طبقه‌بندی",
  executionState: "active_local_workflow",
  catalogMaturity: module.status === "available" ? "foundation" : module.status || "planned",
  commercialModuleId: module.id,
  revenueEngine: commercialById.get(module.id)?.revenueEngine || null,
  commercialState: commercialById.get(module.id)?.commercialState || "NOT_CONFIGURED",
  source: "aria-web-catalog-v0.6.0"
 };
});
if(catalogModules.length!==72||new Set(catalogModules.map(x=>x.catalogEntryId)).size!==72||new Set(catalogModules.map(x=>x.capabilityContractId)).size!==47)throw new Error("ARIA_CATALOG_ALIAS_COUNTS_INVALID");
const rateBuckets=new Map();
const pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,max:10,idleTimeoutMillis:30000,connectionTimeoutMillis:5000,ssl:databaseSslConfig()}):null;
let dbInitPromise=null,dbConnected=false;
async function initDb(){
 if(!pool)throw new Error("DATABASE_URL is not configured");
 if(dbConnected)return true;
 if(!dbInitPromise)dbInitPromise=(async()=>{
  await pool.query(`CREATE TABLE IF NOT EXISTS aria_users(
   id BIGSERIAL PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),disabled BOOLEAN NOT NULL DEFAULT FALSE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS aria_plans(
   id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL REFERENCES aria_users(id) ON DELETE CASCADE,intent TEXT NOT NULL,plan JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query("CREATE INDEX IF NOT EXISTS aria_plans_user_created_idx ON aria_plans(user_id,created_at DESC)");
  await pool.query(`CREATE TABLE IF NOT EXISTS aria_pages(
   id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL REFERENCES aria_users(id) ON DELETE CASCADE,prompt TEXT NOT NULL,page JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query("CREATE INDEX IF NOT EXISTS aria_pages_user_updated_idx ON aria_pages(user_id,updated_at DESC)");
  await initOwnerCenter(pool);
  dbConnected=true;return true;
 })().catch(err=>{dbInitPromise=null;dbConnected=false;throw err;});
 return dbInitPromise;
}
function json(res,status,data,extra={}){res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...extra});res.end(JSON.stringify(data));}
function securityHeaders(res){res.setHeader("x-content-type-options","nosniff");res.setHeader("referrer-policy","strict-origin-when-cross-origin");res.setHeader("x-frame-options","DENY");res.setHeader("permissions-policy","camera=(), microphone=(), geolocation=()");res.setHeader("content-security-policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");}
function rateLimited(req){
 const now=Date.now(),key=(req.headers["x-forwarded-for"]||req.socket.remoteAddress||"unknown").toString().split(",")[0].trim();
 let bucket=rateBuckets.get(key);if(!bucket||now-bucket.start>60000)bucket={start:now,count:0};
 bucket.count++;rateBuckets.set(key,bucket);
 if(rateBuckets.size>5000)for(const[k,v]of rateBuckets)if(now-v.start>60000)rateBuckets.delete(k);
 return bucket.count>60;
}
function readJson(req,res){
 return new Promise(resolve=>{let body="",done=false;
  req.on("data",chunk=>{if(done)return;body+=chunk.toString("utf8");if(Buffer.byteLength(body)>12000){done=true;json(res,413,{error:"حجم درخواست بیش از حد مجاز است."});resolve(null);req.destroy();}});
  req.on("end",()=>{if(done)return;try{resolve(JSON.parse(body||"{}"));}catch{json(res,400,{error:"بدنهٔ درخواست باید JSON معتبر باشد."});resolve(null);}});
  req.on("error",()=>{if(!done){done=true;resolve(null);}});
 });
}
function makeLocalPlan(intent){
 const cleaned=intent.trim().slice(0,2000);
 const kind=/محتوا|اینستاگرام|ویدئو|پست|آموزش/.test(cleaned)?"content":/کسب.?و.?کار|درآمد|فروش|محصول|ایده/.test(cleaned)?"business":"general";
 const phases=kind==="content"?[
  {step:1,title:"تعریف مخاطب و هدف",tasks:["مخاطب اصلی را مشخص کن","هدف محتوا و اقدام مورد انتظار را بنویس"],checkpoint:"هدف و مخاطب روشن باشد"},
  {step:2,title:"طراحی محتوا",tasks:["موضوع و پیام اصلی را تعیین کن","قالب متن، تصویر یا ویدئو را انتخاب کن"],checkpoint:"پیش‌نویس محتوا آماده باشد"},
  {step:3,title:"بازبینی و انتشار",tasks:["دقت، حقوق محتوا و حریم خصوصی را بررسی کن","زمان انتشار و معیار سنجش را ثبت کن"],checkpoint:"تأیید نهایی پیش از انتشار"}
 ]:kind==="business"?[
  {step:1,title:"تعریف مسئله و مشتری",tasks:["نیاز مشخص مشتری را تعریف کن","گروه مشتری و جایگزین‌های موجود را بررسی کن"],checkpoint:"مسئله و مشتری هدف قابل سنجش باشد"},
  {step:2,title:"آزمون کم‌هزینه",tasks:["یک نمونهٔ ساده از راه‌حل بساز","با چند مشتری بالقوه بازخورد بگیر"],checkpoint:"شواهد اولیهٔ تقاضا ثبت شود"},
  {step:3,title:"مدل درآمد و اجرا",tasks:["هزینه، قیمت و منبع درآمد را برآورد کن","مسئول، زمان‌بندی و شاخص موفقیت تعیین کن"],checkpoint:"فرضیه‌های مالی و ریسک‌ها مستند باشند"}
 ]:[
  {step:1,title:"شفاف‌سازی نتیجه",tasks:["نتیجهٔ نهایی را در یک جمله تعریف کن","محدودیت‌ها و معیار موفقیت را بنویس"],checkpoint:"نتیجه قابل بررسی باشد"},
  {step:2,title:"تقسیم به گام‌ها",tasks:["کار را به سه تا پنج اقدام کوچک تقسیم کن","برای هر اقدام مسئول و موعد تعیین کن"],checkpoint:"هر اقدام خروجی مشخص داشته باشد"},
  {step:3,title:"اجرا و ارزیابی",tasks:["اولین گام کم‌ریسک را اجرا کن","نتیجه را با معیار موفقیت مقایسه کن"],checkpoint:"تصمیم بعدی بر اساس نتیجه گرفته شود"}
 ];
 return{planId:"local-"+Date.now().toString(36),intent:cleaned,category:kind,createdAt:new Date().toISOString(),phases,source:"rule-based",disclaimer:"این برنامه با قواعد محلی ساخته شده و خروجی مدل هوش مصنوعی نیست. پیش از اقدامات حساس، انسانی آن را بررسی کنید."};
}
async function makePlan(intent){
 const apiKey=process.env.OPENAI_API_KEY;if(!apiKey)return makeLocalPlan(intent);
 const base=(process.env.OPENAI_BASE_URL||"https://api.openai.com/v1").replace(/\/$/,""),model=process.env.OPENAI_MODEL||"gpt-4.1-mini";
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(base+"/chat/completions",{method:"POST",signal:controller.signal,headers:{"authorization":"Bearer "+apiKey,"content-type":"application/json"},body:JSON.stringify({model,temperature:0.2,response_format:{type:"json_object"},messages:[
   {role:"system",content:"You are ARIA, a careful planning assistant. Produce a practical plan in Persian. Return only valid JSON with keys category, phases, disclaimer. category must be one of general, business, content. phases must contain exactly three objects, each with title, tasks (array of 2-4 short strings), checkpoint. Do not claim actions were executed. For medical, legal, financial or safety-sensitive requests, recommend qualified review. Never request secrets."},
   {role:"user",content:intent.slice(0,2000)}
  ]})});
  if(!response.ok)throw new Error("AI provider HTTP "+response.status);
  const payload=await response.json(),raw=payload.choices?.[0]?.message?.content;if(typeof raw!=="string")throw new Error("AI provider returned no content");
  const parsed=JSON.parse(raw);if(!["general","business","content"].includes(parsed.category)||!Array.isArray(parsed.phases)||parsed.phases.length!==3)throw new Error("AI schema invalid");
  const phases=parsed.phases.map((p,i)=>{if(typeof p.title!=="string"||!Array.isArray(p.tasks)||typeof p.checkpoint!=="string")throw new Error("AI phase invalid");const tasks=p.tasks.filter(t=>typeof t==="string").slice(0,4).map(t=>t.slice(0,300));if(!tasks.length)throw new Error("AI tasks invalid");return{step:i+1,title:p.title.slice(0,180),tasks,checkpoint:p.checkpoint.slice(0,300)};});
  return{planId:"ai-"+Date.now().toString(36),intent:intent.slice(0,2000),category:parsed.category,createdAt:new Date().toISOString(),phases,source:"ai",model,disclaimer:typeof parsed.disclaimer==="string"?parsed.disclaimer.slice(0,500):"این برنامه پیشنهاد اولیه است؛ پیش از اقدامات حساس آن را بررسی کنید."};
 }catch(err){console.error("ARIA AI provider error:",err.name==="AbortError"?"timeout":err.message);return{...makeLocalPlan(intent),source:"rule-based-fallback",disclaimer:"سرویس هوش مصنوعی در دسترس نبود؛ این برنامه با قواعد محلی ساخته شد. خروجی هوش مصنوعی نیست."};}
 finally{clearTimeout(timeout);}
}
async function makePageDraft(prompt){
 const fallback=()=>{
  const clean=prompt.replace(/[<>]/g,"").trim(),title=clean.length>72?clean.slice(0,72).trim():clean;
  return{title:title||"صفحه اختصاصی شما",subtitle:"راهکاری ساده و حرفه‌ای برای آشنایی با خدمات و محصولات ما؛ جزئیات را ویرایش کنید تا دقیقاً با کسب‌وکار شما هماهنگ شود.",cta:"دریافت اطلاعات بیشتر",sections:[{heading:"چرا ما؟",body:"مزیت‌ها و تفاوت‌های واقعی کسب‌وکار خود را اینجا توضیح دهید."},{heading:"خدمات و محصولات",body:"خدمات یا محصولات خود را با اطلاعات دقیق، قیمت و شرایط شفاف معرفی کنید."},{heading:"راه‌های ارتباطی",body:"روش تماس یا ثبت درخواست مورد تأیید خود را اضافه کنید."}],goal:"معرفی و جذب درخواست",audience:"مخاطبان هدف شما",source:"rule-based"};
 };
 const apiKey=process.env.OPENAI_API_KEY;if(!apiKey)return fallback();
 const base=(process.env.OPENAI_BASE_URL||"https://api.openai.com/v1").replace(/\/$/,""),model=process.env.OPENAI_MODEL||"gpt-4.1-mini";
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(base+"/chat/completions",{method:"POST",signal:controller.signal,headers:{"authorization":"Bearer "+apiKey,"content-type":"application/json"},body:JSON.stringify({model,temperature:0.35,response_format:{type:"json_object"},messages:[
   {role:"system",content:"You are ARIA PAGE AI. Create Persian landing-page copy. Return JSON only: title (max 90 chars), subtitle (max 300), cta (max 50), goal (max 100), audience (max 100), sections (3 to 5 objects with heading max 80 and body max 400). Do not invent business facts, prices, guarantees, testimonials, certifications, addresses or contact details. Use placeholders/instructions where facts are missing. No deceptive claims. Never request secrets."},
   {role:"user",content:prompt.slice(0,1600)}
  ]})});
  if(!response.ok)throw new Error("AI provider HTTP "+response.status);
  const payload=await response.json(),raw=payload.choices?.[0]?.message?.content;if(typeof raw!=="string")throw new Error("AI provider returned no content");
  const p=JSON.parse(raw);if(typeof p.title!=="string"||typeof p.subtitle!=="string"||typeof p.cta!=="string"||!Array.isArray(p.sections)||p.sections.length<3||p.sections.length>5)throw new Error("AI page schema invalid");
  const safe=(v,max)=>String(v).replace(/[<>]/g,"").trim().slice(0,max);
  return{title:safe(p.title,90),subtitle:safe(p.subtitle,300),cta:safe(p.cta,50),goal:safe(p.goal||"معرفی کسب‌وکار",100),audience:safe(p.audience||"مخاطبان هدف",100),sections:p.sections.map(x=>({heading:safe(x.heading||"بخش جدید",80),body:safe(x.body||"اطلاعات این بخش را تکمیل کنید.",400)})),source:"ai"};
 }catch(err){console.error("ARIA PAGE AI provider error:",err.name==="AbortError"?"timeout":err.message);return{...fallback(),source:"rule-based-fallback"};}
 finally{clearTimeout(timeout);}
}
function authUser(req){
 const header=req.headers.authorization||"";if(!header.startsWith("Bearer "))return null;
 const secret=process.env.ARIA_JWT_SECRET;if(!secret)return null;
 try{return jwt.verify(header.slice(7),secret,{issuer:"aria-web",audience:"aria-user"});}catch{return null;}
}
function tokenFor(user){const secret=process.env.ARIA_JWT_SECRET;if(!secret)throw new Error("Authentication secret unavailable");return jwt.sign({sub:String(user.id),email:user.email},secret,{expiresIn:"2h",issuer:"aria-web",audience:"aria-user"});}
async function requireDb(res){try{await initDb();return true;}catch(err){console.error("ARIA database unavailable:",err.message);json(res,503,{error:"پایگاه داده هنوز آماده نیست. کمی بعد دوباره تلاش کنید."});return false;}}
async function handle(req,res,url){
 if(url.pathname==="/api/ready"){
  if(req.method!=="GET")return json(res,405,{error:"روش درخواست پشتیبانی نمی‌شود."});
  const databaseRequired=process.env.NODE_ENV==="production"||process.env.DATABASE_REQUIRED==="true";
  const readiness=await inspectRuntimeReadiness({
   databaseRequired,
   databaseConfigured:Boolean(pool),
   databaseProbe:async()=>{await initDb();await pool.query("SELECT 1");},
   providers:[{
    name:"openai",
    required:process.env.ARIA_REQUIRE_OPENAI==="true",
    configured:Boolean(process.env.OPENAI_API_KEY),
    probe:async()=>{
     const response=await fetch("https://api.openai.com/v1/models",{headers:{authorization:"Bearer "+process.env.OPENAI_API_KEY},signal:AbortSignal.timeout(5000)});
     if(!response.ok)throw new Error("provider unavailable");
    }
   }]
  });
  return json(res,readiness.ready?200:503,{ok:readiness.ready,service:"aria-web",version:"0.5.0",...readiness,externalExecutionEnabled:false,productionVerified:false});
 }
 if(url.pathname==="/health"||url.pathname==="/api/health"){
  if(req.method!=="GET")return json(res,405,{error:"روش درخواست پشتیبانی نمی‌شود."});
  return json(res,200,{ok:true,service:"aria-web",version:"0.5.0",mode:process.env.OPENAI_API_KEY?"ai-enabled-prototype":"rule-based-prototype",aiConfigured:Boolean(process.env.OPENAI_API_KEY),databaseConfigured:Boolean(pool),databaseConnected:dbConnected,authenticationConfigured:Boolean(process.env.ARIA_JWT_SECRET),productionIntegrations:false,readinessEndpoint:"/api/ready"});
 }
 if(url.pathname.startsWith("/api/")&&rateLimited(req))return json(res,429,{error:"تعداد درخواست‌ها زیاد است. یک دقیقه دیگر دوباره تلاش کنید."},{"retry-after":"60"});
 if(url.pathname==="/api/modules/summary"&&req.method==="GET"){
  const counts=catalogModules.reduce((acc,module)=>{acc[module.catalogMaturity]=(acc[module.catalogMaturity]||0)+1;acc.byDomain[module.domain]=(acc.byDomain[module.domain]||0)+1;acc.runtime[module.runtimeState]=(acc.runtime[module.runtimeState]||0)+1;return acc;},{byDomain:{},runtime:{}});
  return json(res,200,{product:"ARIA",catalogVersion:"web-prototype-0.5.0",source:"639 canonical execution contracts plus 72 separately addressable commercial modules",total:catalogModules.length,linkedCatalogRecords:catalogModules.length,contractCount:639,catalogEntryCount:72,aliasCount:72,uniqueAliasTargets:47,commercialModuleCount:commercialManifest.records.length,totalProductFacingModuleCount:commercialManifest.totalProductFacingModuleCount,revenueEngineState:"DESIGNED_NOT_MONETIZED",catalogEntryIdRange:[651,722],runtimeStates:counts.runtime,executionStates:{foundation:counts.foundation||0,prototype:counts.prototype||0,planned:counts.planned||0},domains:counts.byDomain,limitations:["ACTIVE_LOCAL_WORKFLOW means structured local planning is available; it does not mean third-party publishing, media rendering, booking, payment or cloud operations are connected.","External actions remain gated until the required official provider adapter is configured, authorized and tested.","All 72 catalog entries resolve to 47 of the 639 canonical contracts; no duplicate executable contracts are added."]});
 }
 if(url.pathname==="/api/pivand/engines"&&req.method==="GET"){
  return json(res,200,{
   product:"PIVAND",
   parentProduct:"ARIA",
   integrationState:"DOMAIN_FOUNDATION_ONLY",
   liveProviderConnections:0,
   externalDeliveryEnabled:false,
   engines:ENGINE_IDS.map(id=>({id,state:"DOMAIN_ENGINE_AVAILABLE",persistentStorage:"NOT_CONNECTED"})),
   platforms:Object.entries(PLATFORM_CAPABILITIES).map(([platform,contract])=>({
    platform,adapterId:contract.adapterId,operations:[...contract.supportedOperations],
    requiredScopes:Object.fromEntries(Object.entries(contract.requiredScopes).map(([operation,scopes])=>[operation,[...scopes]])),
    adapterState:"NOT_CONFIGURED",liveConnectionVerified:false,membershipMutation:false
   })),
   limitations:["این API فقط قرارداد و وضعیت پایه را نمایش می‌دهد.","ارسال زنده، ذخیره‌سازی پایدار، پرداخت، کیف پول و اجرای کمپین فعال نیستند.","هر عملیات به رضایت کاربر و مجوزهای رسمی همان پلتفرم نیاز دارد."]
  });
 }
 if(url.pathname==="/api/modules"&&req.method==="GET")return json(res,200,{catalogVersion:"web-prototype-0.5.0",modules:catalogModules});
 if(url.pathname==="/api/revenue/catalog"&&req.method==="GET")return json(res,200,{product:"ARIA",state:"DESIGNED_NOT_MONETIZED",currency:null,pricingPolicy:"OWNER_CONFIGURED",paymentProviderState:"NOT_CONNECTED",total:commercialManifest.records.length,modules:commercialManifest.records});
 if(url.pathname==="/api/revenue/summary"&&req.method==="GET")return json(res,200,{product:"ARIA",commercialModuleCount:commercialManifest.records.length,totalProductFacingModuleCount:commercialManifest.totalProductFacingModuleCount,canonicalExecutionContractCount:commercialManifest.canonicalExecutionContractCount,billingModes:[...new Set(commercialManifest.records.flatMap(x=>x.revenueEngine.billingModes))],paymentProviderState:"NOT_CONNECTED",liveRevenueEnabled:false,limitations:["تعریف موتور درآمدی و سیاست‌های قیمت‌گذاری ثبت شده است؛ پرداخت واقعی فعال نیست.","مبلغ و ارز تا تعیین و تأیید مالک خالی می‌ماند.","ثبت درآمد فقط پس از رویداد پرداخت یا ارائه خدمت تأییدشده مجاز است."]});
  if(url.pathname.startsWith("/api/aria-expansion/")||url.pathname.startsWith("/api/aria-modules/")){
  const handled=await expansionRuntime.handle(req,res,url,{json,readJson,authUser,requireDb,pool});
  if(handled)return;
 }
 const catalogPlanMatch=url.pathname.match(new RegExp("^\/api\/modules\/(\\d+)\/plan$"));
 if(catalogPlanMatch&&req.method==="POST"){
  const module=catalogModules.find(x=>x.catalogEntryId===Number(catalogPlanMatch[1]));
  if(!module)return json(res,404,{error:"قابلیت در کاتالوگ وب پیدا نشد."});
  const data=await readJson(req,res);if(data===null)return;
  const command=typeof data.command==="string"?data.command.trim():"";
  if(command.length<4||command.length>1600)return json(res,400,{error:"شرح درخواست باید بین ۴ تا ۱۶۰۰ نویسه باشد."});
  const stepsByDomain={
   workspace:["اعتبارسنجی درخواست","ساخت برنامه اقدام","بررسی مجوز فضای کار","ارائه گام‌های بعدی"],
   learning:["تعیین هدف یادگیری","ساخت مسیر و تمرین","تعریف معیار پیشرفت"],
   trust:["ارزیابی ریسک","اعمال سیاست ایمنی","تعیین نیاز تأیید انسانی"],
   creative:["اعتبارسنجی بریف و حقوق","ساخت مسیر خلاق","تعریف مشخصات دارایی","بازبینی کیفیت"],
   media:["اعتبارسنجی ورودی و حقوق رسانه","ساخت سناریو یا طرح رسانه","تعریف مشخصات خروجی","اتصال provider برای رندر"],
   content:["اعتبارسنجی مخاطب و ادعاها","ساخت بریف محتوا","تدوین پیش‌نویس","بازبینی و سنجش"],
   knowledge:["اعتبارسنجی دسترسی منبع","ساختاردهی کار دانشی","تعریف خروجی مستند"],
   data:["اعتبارسنجی دامنه داده","تعریف روش تحلیل","کنترل کیفیت","تهیه مشخصات گزارش"],
   "web-builder":["اعتبارسنجی بریف سایت","ساخت نقشه اطلاعات","تعریف ساختار واکنش‌گرا","پیش‌نمایش و تأیید انتشار"],
   automation:["اعتبارسنجی محرک و اقدام","طراحی گردش‌کار","کنترل مجوزها","تهیه برنامه اجرا"],
   personal:["اعتبارسنجی هدف و رضایت","ساخت گردش‌کار شخصی","شناسایی وابستگی بیرونی","ارائه برنامه اقدام"],
   business:["اعتبارسنجی زمینه کسب‌وکار","ساخت گردش‌کار تجاری","کنترل هزینه و سهمیه","تأیید انسانی معاملات"],
   community:["اعتبارسنجی مشارکت‌کنندگان","تعریف جریان خدمت","کنترل صلاحیت ارائه‌دهنده","برنامه تطبیق"]
  };
  return json(res,200,{ok:true,plan:{catalogEntryId:module.catalogEntryId,capabilityContractId:module.capabilityContractId,aliasOfContractId:module.aliasOfContractId,moduleId:module.capabilityContractId,catalogModuleId:module.id,title:module.name,domain:module.domain,requestedOutcome:command,executionStatus:"COMPLETED_LOCAL_WORKFLOW",runtimeState:module.runtimeState,steps:stepsByDomain[module.domain]||[],externalExecution:{status:module.externalExecutionState,executed:false},limitations:["این endpoint فقط برنامه اجرایی محلی تولید می‌کند.","انتشار، رندر رسانه، رزرو، پرداخت، تغییر زیرساخت یا تراکنش بیرونی اجرا نمی‌شود."],createdAt:new Date().toISOString()}});
 }
 if(url.pathname==="/api/auth/register"&&req.method==="POST"){
  const data=await readJson(req,res);if(data===null)return;
  const email=typeof data.email==="string"?data.email.trim().toLowerCase():"",password=typeof data.password==="string"?data.password:"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json(res,400,{error:"ایمیل معتبر وارد کنید."});
  if(password.length<12||password.length>128)return json(res,400,{error:"رمز عبور باید بین ۱۲ تا ۱۲۸ نویسه باشد."});
  if(!process.env.ARIA_JWT_SECRET)return json(res,503,{error:"تنظیم امن احراز هویت کامل نشده است."});
  if(!await requireDb(res))return;
  try{const hash=await bcrypt.hash(password,12);const q=await pool.query("INSERT INTO aria_users(email,password_hash) VALUES($1,$2) RETURNING id,email,created_at",[email,hash]);const user=q.rows[0];return json(res,201,{user:{id:String(user.id),email:user.email,createdAt:user.created_at},token:tokenFor(user)});}
  catch(err){if(err.code==="23505")return json(res,409,{error:"برای این ایمیل قبلاً حساب ساخته شده است."});console.error("ARIA register failed:",err.message);return json(res,500,{error:"ساخت حساب انجام نشد."});}
 }
 if(url.pathname==="/api/auth/login"&&req.method==="POST"){
  const data=await readJson(req,res);if(data===null)return;
  const email=typeof data.email==="string"?data.email.trim().toLowerCase():"",password=typeof data.password==="string"?data.password:"";
  if(!email||!password)return json(res,400,{error:"ایمیل و رمز عبور الزامی است."});
  if(!process.env.ARIA_JWT_SECRET)return json(res,503,{error:"تنظیم امن احراز هویت کامل نشده است."});
  if(!await requireDb(res))return;
  try{const q=await pool.query("SELECT id,email,password_hash,disabled FROM aria_users WHERE email=$1",[email]);const user=q.rows[0];if(!user||user.disabled||!(await bcrypt.compare(password,user.password_hash)))return json(res,401,{error:"ایمیل یا رمز عبور صحیح نیست."});return json(res,200,{user:{id:String(user.id),email:user.email},token:tokenFor(user)});}
  catch(err){console.error("ARIA login failed:",err.message);return json(res,500,{error:"ورود انجام نشد."});}
 }
 if(url.pathname==="/api/auth/me"&&req.method==="GET"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای ادامه وارد حساب شوید."});
  if(!await requireDb(res))return;
  const q=await pool.query("SELECT id,email,created_at FROM aria_users WHERE id=$1 AND disabled=FALSE",[user.sub]);
  if(!q.rowCount)return json(res,401,{error:"حساب معتبر نیست."});
  return json(res,200,{user:{id:String(q.rows[0].id),email:q.rows[0].email,createdAt:q.rows[0].created_at}});
 }
 if(url.pathname==="/api/plans"&&req.method==="GET"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای مشاهدهٔ برنامه‌های ذخیره‌شده وارد حساب شوید."});
  if(!await requireDb(res))return;
  const q=await pool.query("SELECT id,plan,created_at FROM aria_plans WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50",[user.sub]);
  return json(res,200,{plans:q.rows.map(r=>({id:String(r.id),...r.plan,savedAt:r.created_at}))});
 }
 if(url.pathname==="/api/pages"&&req.method==="GET"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای مشاهدهٔ صفحات ذخیره‌شده وارد حساب شوید."});
  if(!await requireDb(res))return;
  const q=await pool.query("SELECT id,prompt,page,created_at,updated_at FROM aria_pages WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 50",[user.sub]);
  return json(res,200,{pages:q.rows.map(r=>({id:String(r.id),prompt:r.prompt,...r.page,createdAt:r.created_at,updatedAt:r.updated_at}))});
 }
 if(url.pathname==="/api/pages"&&req.method==="POST"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای ساخت و ذخیرهٔ صفحه وارد حساب شوید."});
  const data=await readJson(req,res);if(data===null)return;
  const prompt=typeof data.prompt==="string"?data.prompt.trim():"";
  if(prompt.length<8||prompt.length>1600)return json(res,400,{error:"توضیح صفحه باید بین ۸ تا ۱۶۰۰ نویسه باشد."});
  if(!await requireDb(res))return;
  const page=await makePageDraft(prompt);
  try{const q=await pool.query("INSERT INTO aria_pages(user_id,prompt,page) VALUES($1,$2,$3::jsonb) RETURNING id,created_at,updated_at",[user.sub,prompt,JSON.stringify(page)]);return json(res,201,{ok:true,page:{id:String(q.rows[0].id),prompt,...page,createdAt:q.rows[0].created_at,updatedAt:q.rows[0].updated_at}});}
  catch(err){console.error("ARIA page create failed:",err.message);return json(res,500,{error:"ذخیرهٔ صفحه انجام نشد."});}
 }
 const pageMatch=url.pathname.match(/^\/api\/pages\/(\d+)$/);
 if(pageMatch&&req.method==="PATCH"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای ویرایش صفحه وارد حساب شوید."});
  const data=await readJson(req,res);if(data===null)return;
  const safe=(v,max)=>typeof v==="string"?v.replace(/[<>]/g,"").trim().slice(0,max):null;
  const title=safe(data.title,90),subtitle=safe(data.subtitle,300),cta=safe(data.cta,50);
  if(!title||!subtitle||!cta||!Array.isArray(data.sections)||data.sections.length<3||data.sections.length>5)return json(res,400,{error:"عنوان، توضیح، دکمه و ۳ تا ۵ بخش معتبر الزامی است."});
  const sections=data.sections.map(x=>({heading:safe(x.heading,80),body:safe(x.body,400)}));
  if(sections.some(x=>!x.heading||!x.body))return json(res,400,{error:"عنوان و متن همهٔ بخش‌ها باید تکمیل شوند."});
  if(!await requireDb(res))return;
  try{const q=await pool.query("UPDATE aria_pages SET page=page || $1::jsonb,updated_at=NOW() WHERE id=$2 AND user_id=$3 RETURNING id,prompt,page,created_at,updated_at",[JSON.stringify({title,subtitle,cta,sections}),pageMatch[1],user.sub]);if(!q.rowCount)return json(res,404,{error:"صفحه پیدا نشد."});const r=q.rows[0];return json(res,200,{ok:true,page:{id:String(r.id),prompt:r.prompt,...r.page,createdAt:r.created_at,updatedAt:r.updated_at}});}
  catch(err){console.error("ARIA page update failed:",err.message);return json(res,500,{error:"ویرایش صفحه ذخیره نشد."});}
 }
 if(pageMatch&&req.method==="DELETE"){
  const user=authUser(req);if(!user)return json(res,401,{error:"برای حذف صفحه وارد حساب شوید."});
  if(!await requireDb(res))return;
  try{const q=await pool.query("DELETE FROM aria_pages WHERE id=$1 AND user_id=$2",[pageMatch[1],user.sub]);if(!q.rowCount)return json(res,404,{error:"صفحه پیدا نشد."});return json(res,200,{ok:true});}
  catch(err){console.error("ARIA page delete failed:",err.message);return json(res,500,{error:"حذف صفحه انجام نشد."});}
 }
 if((url.pathname==="/api/plan"||url.pathname==="/api/intent")&&req.method==="POST"){
  const data=await readJson(req,res);if(data===null)return;
  const intent=typeof data.intent==="string"?data.intent.trim():"";
  if(!intent)return json(res,400,{error:"لطفاً درخواست خود را بنویسید."});
  if(intent.length>2000)return json(res,400,{error:"درخواست نباید بیشتر از ۲۰۰۰ نویسه باشد."});
  if(url.pathname==="/api/intent")return json(res,200,{accepted:true,intent,status:"received",message:"درخواست دریافت شد. برای ساخت برنامه از مسیر /api/plan استفاده کنید."});
  const plan=await makePlan(intent),user=authUser(req);
  if(req.headers.authorization&&!user)return json(res,401,{error:"نشست معتبر نیست؛ دوباره وارد شوید."});
  if(user){
   if(!await requireDb(res))return;
   try{const q=await pool.query("INSERT INTO aria_plans(user_id,intent,plan) VALUES($1,$2,$3::jsonb) RETURNING id,created_at",[user.sub,intent,JSON.stringify(plan)]);plan.saved=true;plan.savedId=String(q.rows[0].id);}
   catch(err){console.error("ARIA plan save failed:",err.message);return json(res,500,{error:"برنامه ساخته شد اما ذخیره‌سازی آن ناموفق بود."});}
  }else plan.saved=false;
  return json(res,200,{ok:true,plan});
 }
 const ownerHandled=await handleOwnerCenter(req,res,url,pool,authUser(req));if(ownerHandled)return;
 if(url.pathname.startsWith("/api/"))return json(res,404,{error:"مسیر API پیدا نشد."});
 if(req.method!=="GET"&&req.method!=="HEAD")return json(res,405,{error:"روش درخواست پشتیبانی نمی‌شود."});
 let requested;try{requested=decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname);}catch{return json(res,400,{error:"مسیر نامعتبر است."});}
 const file=path.resolve(root,"."+requested);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return json(res,404,{error:"صفحه پیدا نشد."});
 res.writeHead(200,{"content-type":types[path.extname(file)]||"application/octet-stream","cache-control":path.extname(file)===".html"?"no-cache":"public, max-age=300"});
 if(req.method==="HEAD")return res.end();fs.createReadStream(file).pipe(res);
}
const server=http.createServer((req,res)=>{securityHeaders(res);let url;try{url=new URL(req.url||"/","http://localhost");}catch{return json(res,400,{error:"نشانی نامعتبر است."});}handle(req,res,url).catch(err=>{console.error("ARIA request failed:",err.message);if(!res.headersSent)json(res,500,{error:"خطای داخلی رخ داد."});else res.destroy();});});
server.listen(port,"0.0.0.0",()=>{console.log("ARIA web listening on "+port);if(pool)initDb().catch(err=>console.error("ARIA database init pending:",err.message));});
process.on("SIGTERM",async()=>{server.close();if(pool)await pool.end().catch(()=>{});process.exit(0);});
