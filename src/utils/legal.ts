import {
  ContractTemplateVariables,
  LegalAcceptanceRecord,
  LegalDocumentId,
  LegalDocumentRecord,
  LegalDocumentsMap,
  LineDiffEntry,
} from '../types/legal';
import {
  MarketingPlanItem,
  MarketingSiteConfig,
  SaaSClientRecord,
} from '../types/marketing';
import { normalizeEgyptianPhoneForWhatsApp } from './marketing';

export const LEGAL_DRAFT_NOTICE = 'مسودة تحتاج مراجعة قانونية قبل الاعتماد';

export const INITIAL_LEGAL_UPDATED_AT = '2026-12-20T00:00:00.000Z';

export const SAAS_CONTRACT_DEFAULT_CONTENT = `{{draftNotice}}

رقم العقد: {{contractNumber}}
تاريخ التحرير: {{contractDate}}

إنه في يوم {{contractDate}}، تم الاتفاق والتراضي بين كلٍّ من:
أولاً (مقدم الخدمة): [اسمي/شركتي] — {{providerName}}، سجل تجاري/بطاقة ضريبية: {{providerCommercialReg}}، ومقره: {{providerAddress}}، هاتف/واتساب: {{providerPhone}}، بريد إلكتروني: {{providerEmail}}.
ثانياً (العميل): {{clientStoreName}}، ويمثله: {{clientContactName}}، المحافظة: {{clientGovernorate}}، النشاط: {{clientActivity}}، هاتف: {{clientPhone}}، بريد إلكتروني: {{clientEmail}}.

وقد اتفق الطرفان على البنود التالية:

1. التعريفات
- الخدمة: تطبيق "المخزن الشامل" السحابي لإدارة المبيعات والمخزون والحسابات ونقطة البيع وما يشمله من تحديثات تشغيلية.
- العميل: المتجر أو المنشأة المتعاقدة على الاشتراك في الخدمة والواردة بياناتها أعلاه.
- المستخدمون: الموظفون أو الشركاء التابعون للعميل الذين يمنحهم العميل صلاحية الدخول إلى حسابه.
- البيانات: جميع الأصناف والفواتير والعملاء والموردين والحركات المالية والملفات التي يدخلها العميل أو مستخدموه داخل الخدمة.

2. نطاق الخدمة والباقة وحدودها
يمنح مقدم الخدمة للعميل حق استخدام باقة: ({{planName}})، وتشمل الحدود التالية:
- عدد المستخدمين المسموح به: حتى {{maxUsers}} مستخدمين.
- عدد الفروع أو المخازن المسموح به: حتى {{maxBranches}} فرع/مخزن.
- عدد الأجهزة المصرح بها: {{maxDevices}}.
- أي زيادة على حدود الباقة أو إضافات خاصة تتطلب ترقية الباقة أو ملحقاً مكتوباً متفقاً عليه بين الطرفين.

3. مدة الاشتراك والتجديد والرسوم وطريقة الدفع
- مدة الاشتراك: {{planDuration}}، تبدأ من {{startDate}} وتنتهي في {{endDate}}.
- قيمة الاشتراك: {{planPrice}} {{planCurrency}} [شامل/غير شامل ضريبة القيمة المضافة].
- طريقة الدفع: [تحويل بنكي / إنستا باي / فودافون كاش / نقداً بموجب إيصال] على الحساب المحدد من مقدم الخدمة.
- يُجدد الاشتراك باتفاق الطرفين وسداد رسوم الفترة الجديدة قبل تاريخ الانتهاء.

4. انتهاء الاشتراك وحفظ البيانات
- عند انتهاء مدة الاشتراك دون تجديد، يتحول الحساب تلقائياً إلى وضع القفل (أو وضع القراءة فقط حسب سياسة الباقة) **دون حذف أي بيانات**.
- يُعاد تشغيل الحساب بكامل بياناته فور إتمام التجديد.
- يلتزم مقدم الخدمة بحفظ بيانات العميل لمدة [90] يوماً بعد تاريخ انتهاء الاشتراك، ويُتفق خلال هذه المدة على التجديد أو تسليم نسخة من البيانات أو الحذف النهائي بعد إخطار العميل.

5. ملكية البيانات وحق الاسترداد والتصدير
- جميع البيانات المدخلة في الخدمة هي ملك خالص وكامل للعميل وحده.
- يحق للعميل في أي وقت طلب تصدير أو تنزيل نسخة كاملة من بياناته بصيغة Excel أو JSON من داخل التطبيق أو بالتنسيق مع الدعم الفني، دون مصادرة أو حجب لبياناته.

6. ملكية البرنامج والترخيص والقيود
- البرنامج وكوده المصدري وتصميماته وشعاراته وقواعد بياناته الهيكلية وجميع حقوق الملكية الفكرية المتعلقة به ملك خالص لمقدم الخدمة.
- يُمنح العميل ترخيص استخدام غير حصري، غير قابل للتحويل أو التنازل للغير، ومرتبط بمدة الاشتراك وحدود الباقة.
- يُحظر على العميل أو أي طرف تابع له نسخ البرنامج أو إعادة بيعه أو تأجيره أو إتاحته للغير أو إجراء أي هندسة عكسية أو فك تشفير أو محاولة الوصول غير المصرح به إلى بنيته البرمجية.

7. حماية الأجهزة وحسابات الدخول
- يلتزم العميل بقصر استخدام الخدمة على الأجهزة المصرح بها وفق سياسة حماية الأجهزة المفعلة على حسابه.
- يُمنع مشاركة حسابات الدخول أو كلمات المرور بين أكثر من شخص أو جهة خارجية، ويتحمل العميل كامل المسؤولية عن أي نشاط يصدر من حساباته أو أجهزته المعتمدة.

8. التزامات العميل
يلتزم العميل بما يلي:
- صحة ودقة واكتمال البيانات المدخلة في النظام.
- الحفاظ على سرية كلمات المرور وصلاحيات المستخدمين وإبلاغ مقدم الخدمة فوراً عند الاشتباه بأي اختراق.
- مسؤوليته الكاملة عن أفعال مستخدميه وموظفيه واستخدامهم للخدمة وفق القوانين السارية.
- مراجعة كافة الحسابات والتقارير المالية والضريبية واعتمادها مع محاسبه القانوني المختص قبل تقديمها لأي جهة رسمية.

9. إخلاء المسؤولية وحد التعويض
- يُعد التطبيق أداة مساعدة لإدارة الأعمال ولا يُغني بأي حال من الأحوال عن المحاسب القانوني أو المستشار الضريبي أو القانوني.
- لا يتحمل مقدم الخدمة أي مسؤولية عن الأخطاء أو الخسائر الناتجة عن إدخال بيانات خاطئة أو ناقصة من جانب العميل أو عن أي قرارات تجارية أو إقرارات ضريبية مبنية على تلك البيانات.
- مع عدم الإخلال بأحكام القانون، لا يتجاوز الحد الأقصى لإجمالي مسؤولية مقدم الخدمة عن أي مطالبة أو تعويض متعلق بهذا العقد ما يعادل قيمة اشتراك [3] أشهر من الباقة المشترك بها فعلياً.

10. مستوى الخدمة والصيانة والنسخ الاحتياطي
- يبذل مقدم الخدمة جهداً تجارياً معقولاً لإتاحة الخدمة باستمرار وإجراء نسخ احتياطي دوري للبيانات السحابية.
- قد يخضع النظام لصيانة مجدولة أو تحديثات أمنية، ويُخطَر العميل بها مسبقاً قدر الإمكان.
- نظراً لطبيعة الخدمات السحابية والإنترنت، لا يقدم مقدم الخدمة ضماناً مطلقاً لعدم الانقطاع المؤقت الناتج عن أعطال الشبكات أو مزودي السحابة العالميين.

11. الدعم الفني
- يقدم مقدم الخدمة الدعم الفني عبر الهاتف وواتساب ({{providerPhone}}) والبريد الإلكتروني ({{providerEmail}}).
- أوقات الدعم الفني الرسمية: [يومياً ما عدا الجمعة، من الساعة 10 صباحاً حتى 6 مساءً بتوقيت القاهرة].
- لا يتم دخول مقدم الخدمة إلى بيانات العميل لأغراض الدعم الفني إلا بإذن العميل أو بطلبه، مع تسجيل ذلك في سجل التدقيق.

12. الإنهاء والفسخ ورد الرسوم
- يجوز لأي من الطرفين إنهاء العقد بعد انتهاء مدته أو بإخطار كتابي مسبق مدته [30] يوماً قبل الموعد المطلوب للإنهاء.
- يحق لمقدم الخدمة الفسخ الفوري أو تعليق الحساب في حالة مخالفة العميل الجوهرية لبنود الملكية الفكرية أو محاولة اختراق النظام أو عدم سداد الرسوم المستحقة أو استخدام الخدمة في أنشطة غير مشروعة.
- عند الإنهاء، يُتاح للعميل استلام نسخة من بياناته خلال مدة معقولة قبل إغلاق الحساب نهائياً.
- سياسة رد الرسوم: [لا تُسترد الرسوم عن الفترات التي بدأ استخدامها فعلياً / أو تُرد نسبة المدة المتبقية وفق الاتفاق الكتابي المعتمد].

13. السرية وعدم الإفصاح
يلتزم الطرفان بالحفاظ على سرية كافة البيانات التجارية والمالية والفنية وعدم إفشائها لأي طرف ثالث إلا بموافقة كتابية مسبقة من الطرف الآخر أو تنفيذاً لأمر قضائي أو التزام قانوني ملزم.

14. القوة القاهرة
لا يُسأل أي من الطرفين عن التأخير أو الإخفاق في تنفيذ التزاماته متى كان ذلك ناتجاً عن قوة قاهرة خارجة عن إرادته المعقولة، كالحروب أو الكوارث الطبيعية أو انقطاع الاتصالات العام أو القرارات الحكومية المفاجئة أو أعطال مزودي البنية التحتية العالميين.

15. تعديل الشروط
يحق لمقدم الخدمة تحديث بنود هذا العقد أو شروط الخدمة عند الضرورة التشغيلية أو القانونية، مع إخطار العميل مسبقاً بمدة [15/30] يوماً عبر التطبيق أو وسائل التواصل المسجلة، ويُعد الاستمرار أو الموافقة الإلكترونية على الإصدار الجديد قبولاً للتعديلات.

16. القانون الواجب التطبيق وحل النزاعات
يخضع هذا العقد ويفسر وفقاً لأحكام القانون المصري. وفي حال نشوء أي خلاف حول تنفيذ أو تفسير أي بند، يلتزم الطرفان أولاً بالسعي لحله ودياً خلال [15] يوماً من تاريخ الإخطار بالخلاف، وإذا تعذر ذلك ينعقد الاختصاص القضائي لـ {{competentCourt}} [المحكمة المختصة].

17. بيانات الأطراف والتوقيعات
حُرر هذا العقد من نسختين بيد كل طرف نسخة للعمل بموجبها، ويجوز اعتماده بالتوقيع الخطي أو بالقبول الإلكتروني الموثق داخل النظام.

الطرف الأول (مقدم الخدمة): {{providerName}}
الاسم والصفة: [........................]
التوقيع: [........................]
التاريخ: {{contractDate}}

الطرف الثاني (العميل): {{clientStoreName}}
الاسم والصفة: {{clientContactName}}
التوقيع والختم: [........................]
التاريخ: {{contractDate}}`;

export const PRIVACY_POLICY_DEFAULT_CONTENT = `{{draftNotice}}

تاريخ السريان / آخر تحديث: 2026-12-20

نحن في "المخزن الشامل" (ويشار إلينا بـ "مقدم الخدمة" — [اسمي/شركتي]) نحترم خصوصية بياناتك وبيانات نشاطك التجاري، ونلتزم بحمايتها والالتزام بمبادئ قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020 ولائحته التنفيذية [تُراجع الصياغة النهائية مع محامٍ مختص].

1. البيانات التي نجمعها
نقوم بجمع الحد الأدنى اللازم لتشغيل الخدمة وتأمين الحسابات فقط، ويشمل ذلك:
- بيانات الحساب والتواصل: الاسم، البريد الإلكتروني، رقم الهاتف أو واتساب، الدور الوظيفي داخل المتجر، واسم المحل عند طلب الاشتراك.
- بيانات النشاط التجاري التي يدخلها العميل: الأصناف، الأسعار، المخزون، الفواتير، بيانات العملاء والموردين، وحركات الخزينة والشركاء والضرائب.
- معرّف الجهاز (Device ID) ومعلومات المتصفح الأساسية: وذلك لتطبيق سياسات حماية الأجهزة المصرح بها ومنع الدخول غير المصرح به.
- سجلات الدخول والتدقيق: وقت تسجيل الدخول والخروج، حالة المحاولات الأمنية، وتاريخ الموافقة الإلكترونية على الشروط وسياسة الخصوصية.

2. لماذا نجمع هذه البيانات؟
- تقديم وتشغيل وظائف النظام المحاسبي ونقطة البيع والمخزون.
- حماية حسابك وتقييد الدخول على الأجهزة المصرح بها ومنع الاستخدام غير المشروع.
- التواصل معك لتفعيل الحساب، التجديد، وتقديم الدعم الفني.
- حفظ سجل التدقيق وتنفيذ الالتزامات القانونية والتعاقدية.
- لا نقوم ببيع بياناتك أو تأجيرها أو مشاركتها مع أي جهة لأغراض إعلانية أو تسويقية.

3. أين تُخزن البيانات؟
تُخزن البيانات سحابياً عبر البنية التحتية لشركة Google Cloud / Firebase [المنطقة الجغرافية لقاعدة البيانات: يُحددها مقدم الخدمة عند الاعتماد]، مع إمكانية الاحتفاظ بنسخ مؤقتة داخل المتصفح لتسريع الأداء والعمل عند ضعف الاتصال.

4. من يطلع على البيانات؟
- العميل والمستخدمون الذين يمنحهم العميل صلاحيات داخل متجره فقط هم من يطلعون على بيانات نشاطهم التجاري، وتُعزل بيانات كل عميل عن الآخرين.
- لا يطلع صاحب التطبيق (مقدم الخدمة) على بيانات العميل التشغيلية إلا عند طلب الدعم الفني أو بإذن العميل الصريح، مع تسجيل عملية الدخول والسبب في سجل التدقيق.
- قد يُفصح عن البيانات فقط إذا صدر أمر قضائي أو طلب رسمي ملزم وفق القانون المصري.

5. مدة الاحتفاظ بالبيانات
- نحتفظ بالبيانات طوال مدة سريان الاشتراك.
- عند انتهاء الاشتراك، تبقى البيانات محفوظة لمدة [90] يوماً دون حذف لإتاحة التجديد أو تصدير نسخة منها، وبعد انقضاء هذه المدة يُتفق مع العميل على مصير البيانات أو حذفها بشكل آمن.
- قد تُحفظ سجلات التدقيق والموافقات القانونية لفترة إضافية [مثلاً سنة إلى ثلاث سنوات] لأغراض الإثبات القانوني.

6. حقوق العميل
بموجب هذه السياسة وقانون حماية البيانات الشخصية المصري، يحق لك:
- الاطلاع على بيانات حسابك وطلب بيان بها.
- تصحيح أو تحديث أي بيانات غير دقيقة.
- الحصول على نسخة من بيانات نشاطك التجاري بصيغة Excel أو JSON في أي وقت.
- طلب حذف بياناتك أو حسابك بعد تسوية الالتزامات التعاقدية وتأكيد الهوية.

7. إجراءات الأمان
نطبق ضوابط تقنية وتنظيمية لحماية البيانات تشمل: تشفير الاتصال (HTTPS/TLS)، تشفير كلمات مرور المالك باستخدام خوارزميات تجزئة آمنة (PBKDF2)، صلاحيات مبنية على الأدوار (RBAC)، قواعد وصول صارمة في قاعدة البيانات (Firestore Security Rules)، وقفل الحساب مؤقتاً عند تكرار المحاولات الفاشلة.

8. سياسة الإبلاغ عن اختراق البيانات
في حالة اكتشاف أي اختراق أمني أو تسريب غير مصرح به يؤثر على بياناتك الشخصية أو بيانات متجرك، يلتزم مقدم الخدمة باتخاذ إجراءات الاحتواء الفوري وإخطارك خلال [72 ساعة] من تاريخ التأكد من الواقعة، مع توضيح طبيعة الحادث والإجراءات المتخذة لحماية الحساب، وإخطار الجهات المختصة متى استوجب القانون المصري ذلك.

9. التواصل معنا
لأي استفسار أو طلب يتعلق بالخصوصية أو حقوق البيانات أو الإبلاغ عن مشكلة أمنية، يرجى التواصل مع:
- الجهة: [اسمي/شركتي] — المخزن الشامل
- الهاتف / واتساب: 01270502567
- البريد الإلكتروني: [بريد الخصوصية/الدعم الرسمي]
- العنوان: [العنوان الرسمي]

10. التعديلات على سياسة الخصوصية
قد نقوم بتحديث هذه السياسة من وقت لآخر مع نشر رقم الإصدار وتاريخ التحديث، وسُيطلب من مدير العميل إعادة الموافقة الإلكترونية داخل التطبيق عند إجراء تحديثات جوهرية.`;

export const TERMS_OF_USE_DEFAULT_CONTENT = `{{draftNotice}}

تاريخ السريان / آخر تحديث: 2026-12-20

تحكم هذه الشروط استخدامك للموقع العام وتطبيق "المخزن الشامل" المقدم من [اسمي/شركتي]. باستخدامك للصفحة العامة أو تسجيل الدخول إلى التطبيق فإنك تقر بقراءة هذه الشروط والموافقة عليها.

1. الاستخدام المقبول
- يُسمح باستخدام الموقع والتطبيق لأغراض إدارة الأنشطة التجارية المشروعة فقط (محلات مواد البناء، السباكة، الكهرباء، الدهانات، النجارة، الحدادة، وما يماثلها).
- يلتزم المستخدم بتقديم بيانات صحيحة عند طلب تجربة مجانية أو اشتراك أو عند إنشاء حسابات الموظفين.

2. حماية الحساب والمسؤولية عن الاستخدام
- أنت مسؤول عن الحفاظ على سرية بيانات الدخول والأجهزة المصرح بها لحسابك، وعن كافة العمليات التي تتم من خلالها.
- يجب إخطار الدعم الفني فوراً عند الاشتباه بأي دخول غير مصرح به أو فقدان جهاز مصرح له.
- لا يُسمح بتمرير حساب الاشتراك الواحد أو إعادة بيعه أو تأجيره لأكثر من متجر دون ترخيص صريح.

3. المحتوى والاستخدام المحظور
يُحظر تماماً القيام بأي مما يلي:
- إدخال أو تخزين بيانات غير مشروعة أو مخالفة للقانون أو تنتهك حقوق الغير.
- محاولة اختراق التطبيق أو تجاوز قواعد الصلاحيات أو اختبار الثغرات دون إذن كتابي.
- إرسال طلبات وهمية أو مزعجة أو استخدام أدوات آلية لإغراق نموذج الطلبات أو الخادم.
- نسخ النظام أو إعادة توزيعه أو إجراء هندسة عكسية لأي جزء منه.

4. حقوق الملكية الفكرية
كافة العلامات التجارية والتصاميم والواجهات والبرمجيات والنصوص الإعلانية داخل الموقع والتطبيق هي ملك لمقدم الخدمة [اسمي/شركتي]، ولا يُمنح المستخدم سوى حق استخدام محدود ومؤقت وفق باقته. وتبقى البيانات التجارية التي يدخلها العميل ملكاً خالصاً للعميل.

5. إخلاء المسؤولية
- تُقدم الخدمة "كما هي" وحسب التوافر، ويبذل مقدم الخدمة جهداً معقولاً لضمان استقرارها وأمانها، دون ضمان مطلق لخلوها من أي عطل فني مؤقت.
- النظام أداة تنظيمية ومحاسبية مساعدة ولا يُعد بديلاً عن المحاسب القانوني أو المستشار الضريبي. يتحمل العميل مسؤولية مراجعة أرقامه وإقراراته الضريبية واعتمادها قانونياً.
- الصور والأرقام المعروضة على الصفحة التسويقية العامة هي بيانات تجريبية لأغراض العرض فقط ولا تمثل أي عميل فعلي.

6. التعديلات وتحديث الشروط
يحتفظ مقدم الخدمة بحق تعديل هذه الشروط في أي وقت مع توضيح رقم الإصدار وتاريخ آخر تحديث. وعند نشر إصدار محدث، يُطلب من مدير العميل الموافقة الإلكترونية الجديدة للاستمرار في استخدام التطبيق.

7. القانون الواجب التطبيق والاختصاص
تخضع هذه الشروط وتفسر وفقاً لقوانين جمهورية مصر العربية، ويتم حل أي نزاع ودياً أولاً، فإن تعذر ذلك تختص [المحكمة المختصة] بالفصل فيه.

8. التواصل
للاستفسارات القانونية أو الدعم الفني:
- الهاتف / واتساب: 01270502567
- البريد الإلكتروني: [بريد التواصل الرسمي]`;

export const LEGAL_DOC_LABELS: Record<LegalDocumentId, string> = {
  saas_contract: 'عقد الاشتراك (SaaS)',
  privacy: 'سياسة الخصوصية',
  terms: 'شروط الاستخدام العامة',
};

export function buildDefaultLegalDocuments(): LegalDocumentsMap {
  return {
    saas_contract: {
      id: 'saas_contract',
      title: 'عقد اشتراك في خدمة برمجية (SaaS)',
      draftBanner: LEGAL_DRAFT_NOTICE,
      currentVersion: '1.0',
      content: SAAS_CONTRACT_DEFAULT_CONTENT,
      updatedAt: INITIAL_LEGAL_UPDATED_AT,
      updatedBy: 'النظام (مسودة أولية)',
      versions: [
        {
          version: '1.0',
          title: 'عقد اشتراك في خدمة برمجية (SaaS)',
          content: SAAS_CONTRACT_DEFAULT_CONTENT,
          updatedAt: INITIAL_LEGAL_UPDATED_AT,
          updatedBy: 'النظام (مسودة أولية)',
          changeNote: 'المسودة الأولى المتكاملة (17 بنداً)',
        },
      ],
    },
    privacy: {
      id: 'privacy',
      title: 'سياسة الخصوصية',
      draftBanner: LEGAL_DRAFT_NOTICE,
      currentVersion: '1.0',
      content: PRIVACY_POLICY_DEFAULT_CONTENT,
      updatedAt: INITIAL_LEGAL_UPDATED_AT,
      updatedBy: 'النظام (مسودة أولية)',
      versions: [
        {
          version: '1.0',
          title: 'سياسة الخصوصية',
          content: PRIVACY_POLICY_DEFAULT_CONTENT,
          updatedAt: INITIAL_LEGAL_UPDATED_AT,
          updatedBy: 'النظام (مسودة أولية)',
          changeNote: 'المسودة الأولى المتوافقة مبدئياً مع القانون المصري رقم 151 لسنة 2020',
        },
      ],
    },
    terms: {
      id: 'terms',
      title: 'شروط الاستخدام العامة',
      draftBanner: LEGAL_DRAFT_NOTICE,
      currentVersion: '1.0',
      content: TERMS_OF_USE_DEFAULT_CONTENT,
      updatedAt: INITIAL_LEGAL_UPDATED_AT,
      updatedBy: 'النظام (مسودة أولية)',
      versions: [
        {
          version: '1.0',
          title: 'شروط الاستخدام العامة',
          content: TERMS_OF_USE_DEFAULT_CONTENT,
          updatedAt: INITIAL_LEGAL_UPDATED_AT,
          updatedBy: 'النظام (مسودة أولية)',
          changeNote: 'المسودة الأولى لشروط الاستخدام العامة للموقع والتطبيق',
        },
      ],
    },
  };
}

export function bumpLegalVersion(current: string): string {
  const parts = String(current || '1.0')
    .trim()
    .split('.')
    .map((n) => Number.parseInt(n, 10));
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n) || n < 0)) {
    return '1.1';
  }
  const major = parts[0];
  const minor = parts[1] + 1;
  return `${major}.${minor}`;
}

export function saveLegalDocumentRevision(
  doc: LegalDocumentRecord,
  input: {
    title: string;
    content: string;
    changeNote: string;
    updatedBy: string;
    nowIso?: string;
    customVersion?: string;
  }
): LegalDocumentRecord {
  const nowIso = input.nowIso || new Date().toISOString();
  const nextTitle = input.title.trim() || doc.title;
  const nextContent = input.content.trim();
  const nextVersion = input.customVersion?.trim() || bumpLegalVersion(doc.currentVersion);
  const existingVersions = Array.isArray(doc.versions) ? [...doc.versions] : [];

  const hasCurrentSnapshot = existingVersions.some((v) => v.version === doc.currentVersion);
  if (!hasCurrentSnapshot) {
    existingVersions.push({
      version: doc.currentVersion,
      title: doc.title,
      content: doc.content,
      updatedAt: doc.updatedAt,
      updatedBy: doc.updatedBy,
      changeNote: 'نسخة سابقة',
    });
  }

  existingVersions.push({
    version: nextVersion,
    title: nextTitle,
    content: nextContent,
    updatedAt: nowIso,
    updatedBy: input.updatedBy || 'صاحب التطبيق',
    changeNote: input.changeNote.trim() || `تحديث إلى الإصدار ${nextVersion}`,
  });

  // Keep latest 20 versions so Firestore documents stay compact
  const trimmedVersions = existingVersions.slice(-20);

  return {
    ...doc,
    title: nextTitle,
    draftBanner: LEGAL_DRAFT_NOTICE,
    currentVersion: nextVersion,
    content: nextContent,
    updatedAt: nowIso,
    updatedBy: input.updatedBy || 'صاحب التطبيق',
    versions: trimmedVersions,
  };
}

export function computeLineDiff(oldText: string, newText: string): LineDiffEntry[] {
  const oldLines = String(oldText || '').split('\n');
  const newLines = String(newText || '').split('\n');
  const m = oldLines.length;
  const n = newLines.length;

  // Guard against overly large matrices
  if (m * n > 250000) {
    const out: LineDiffEntry[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      const a = oldLines[i];
      const b = newLines[i];
      if (a === b) {
        out.push({ type: 'same', text: a, oldLineNo: i + 1, newLineNo: i + 1 });
      } else {
        if (a !== undefined) out.push({ type: 'removed', text: a, oldLineNo: i + 1 });
        if (b !== undefined) out.push({ type: 'added', text: b, newLineNo: i + 1 });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: LineDiffEntry[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      result.push({ type: 'same', text: oldLines[i], oldLineNo: i + 1, newLineNo: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: oldLines[i], oldLineNo: i + 1 });
      i++;
    } else {
      result.push({ type: 'added', text: newLines[j], newLineNo: j + 1 });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: oldLines[i], oldLineNo: i + 1 });
    i++;
  }
  while (j < n) {
    result.push({ type: 'added', text: newLines[j], newLineNo: j + 1 });
    j++;
  }
  return result;
}

export function extractLegalPlaceholders(text: string): string[] {
  const matches = String(text || '').match(/\[[^\[\]\n]{2,80}\]/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const cleaned = m.trim();
    if (cleaned && !/^\[\.{3,}\]$/.test(cleaned)) {
      unique.add(cleaned);
    }
  }
  return Array.from(unique);
}

export function buildClientContractVariables(
  client: SaaSClientRecord,
  plans: MarketingPlanItem[],
  siteConfig: MarketingSiteConfig,
  overrides?: Partial<ContractTemplateVariables>
): ContractTemplateVariables {
  const matchedPlan = plans.find((p) => p.id === client.planId);
  const todayIso = new Date().toISOString().slice(0, 10);
  const baseContractNo = `CNT-${todayIso.replace(/-/g, '').slice(2)}-${client.id.slice(-4).toUpperCase()}`;

  const base: ContractTemplateVariables = {
    providerName: siteConfig.brandName || 'المخزن الشامل',
    providerCommercialReg: '[رقم السجل التجاري / البطاقة الضريبية]',
    providerAddress: siteConfig.contactAddress || '[العنوان الرسمي لمقدم الخدمة]',
    providerPhone: siteConfig.contactPhone || '01270502567',
    providerEmail: siteConfig.contactEmail || '[البريد الإلكتروني الرسمي]',
    clientStoreName: client.storeName || '[اسم المحل]',
    clientContactName: client.contactName || '[اسم المسؤول]',
    clientPhone: client.phone || '[رقم الهاتف]',
    clientEmail: client.email || '[البريد الإلكتروني للعميل]',
    clientGovernorate: client.governorate || '[المحافظة]',
    clientActivity: client.activity || 'تجارة مستلزمات البناء',
    planName: client.planName || matchedPlan?.name || 'الباقة المتفق عليها',
    planPrice: matchedPlan ? String(matchedPlan.price) : '[السعر المتفق عليه]',
    planCurrency: matchedPlan?.currency || 'ج.م',
    planDuration: matchedPlan?.durationLabel || `${client.trialDays} يوماً`,
    maxUsers: String(client.maxUsers || 1),
    maxBranches: String(client.maxBranches || 1),
    maxDevices: `[حتى ${Math.max(1, client.maxUsers || 1)} أجهزة مصرح بها]`,
    startDate: client.startDate || todayIso,
    endDate: client.endDate || '[تاريخ الانتهاء]',
    contractDate: todayIso,
    contractNumber: baseContractNo,
    competentCourt: '[المحكمة المختصة]',
  };

  return { ...base, ...(overrides || {}) };
}

export function renderContractTemplate(
  template: string,
  vars: ContractTemplateVariables
): string {
  const tokenMap: Record<string, string> = {
    draftNotice: LEGAL_DRAFT_NOTICE,
    providerName: vars.providerName,
    providerCommercialReg: vars.providerCommercialReg,
    providerAddress: vars.providerAddress,
    providerPhone: vars.providerPhone,
    providerEmail: vars.providerEmail,
    clientStoreName: vars.clientStoreName,
    clientContactName: vars.clientContactName,
    clientPhone: vars.clientPhone,
    clientEmail: vars.clientEmail,
    clientGovernorate: vars.clientGovernorate,
    clientActivity: vars.clientActivity,
    planName: vars.planName,
    planPrice: vars.planPrice,
    planCurrency: vars.planCurrency,
    planDuration: vars.planDuration,
    maxUsers: vars.maxUsers,
    maxBranches: vars.maxBranches,
    maxDevices: vars.maxDevices,
    startDate: vars.startDate,
    endDate: vars.endDate,
    contractDate: vars.contractDate,
    contractNumber: vars.contractNumber,
    competentCourt: vars.competentCourt,
  };

  return String(template || '').replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key) => {
    return Object.prototype.hasOwnProperty.call(tokenMap, key) ? tokenMap[key] : match;
  });
}

export function needsLegalReacceptance(
  latestAcceptance: LegalAcceptanceRecord | null | undefined,
  currentPrivacyVersion: string,
  currentTermsVersion: string
): boolean {
  if (!latestAcceptance) return true;
  return (
    latestAcceptance.privacyVersion !== currentPrivacyVersion ||
    latestAcceptance.termsVersion !== currentTermsVersion
  );
}

export function buildContractWhatsAppUrl(params: {
  rawPhone: string;
  clientStoreName: string;
  planName: string;
  planPrice: string;
  planCurrency: string;
  contractNumber: string;
  startDate: string;
  endDate: string;
  providerName: string;
}): string {
  const phone = normalizeEgyptianPhoneForWhatsApp(params.rawPhone);
  const message = [
    `مرحباً أستاذنا في ${params.clientStoreName}،`,
    `تم تجهيز مسودة عقد الاشتراك في نظام "${params.providerName}" (${LEGAL_DRAFT_NOTICE}):`,
    `• رقم العقد: ${params.contractNumber}`,
    `• الباقة: ${params.planName}`,
    `• القيمة: ${params.planPrice} ${params.planCurrency}`,
    `• الفترة: من ${params.startDate} إلى ${params.endDate}`,
    `يرجى مراجعة نسخة PDF المرسلة وإبلاغنا بأي ملاحظات قبل الاعتماد والتوقيع.`,
  ].join('\n');
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export const LEGAL_REVIEW_CHECKLIST: string[] = [
  '[اسمي/شركتي] — الاسم القانوني الكامل لمقدم الخدمة (شخص طبيعي أو شركة).',
  '[رقم السجل التجاري / البطاقة الضريبية] و[العنوان الرسمي لمقدم الخدمة].',
  '[شامل/غير شامل ضريبة القيمة المضافة] وطريقة الدفع المعتمدة رسمياً.',
  '[90] يوماً — مدة حفظ البيانات بعد انتهاء الاشتراك قبل الحذف النهائي أو التسليم.',
  '[3] أشهر — الحد الأقصى لقيمة التعويض في بند إخلاء المسؤولية (تحتاج مراجعة محامٍ مصري).',
  '[30] يوماً — مهلة الإخطار المسبق لإنهاء العقد، وسياسة رد الرسوم النهائية.',
  '[15/30] يوماً — مهلة الإخطار قبل تعديل الشروط والأسعار.',
  '[72 ساعة] — مهلة الإبلاغ عن أي اختراق أمني للبيانات (وفق قانون 151 لسنة 2020).',
  '[المحكمة المختصة] — مثل محكمة المنصورة الابتدائية / المحكمة الاقتصادية المختصة.',
  '[بريد الخصوصية/الدعم الرسمي] والمنطقة الجغرافية لتخزين بيانات Firebase/Google Cloud.',
  '[يومياً ما عدا الجمعة، من الساعة 10 صباحاً حتى 6 مساءً] — أوقات الدعم الفني الرسمية.',
];
