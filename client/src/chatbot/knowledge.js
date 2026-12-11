// Rule-based FAQ for the site assistant. No API key, no network call (except one live count of available properties).
// Every answer describes something the site really does. Keywords are matched after Arabic normalisation.
export const norm = (s) => String(s || '').toLowerCase()
  .replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Places that exist in the listings. The search matches the English text of the location field.
const PLACES = [
  { words: ['طنطا', 'tanta'], q: 'Tanta' },
  { words: ['المنصوره', 'mansoura'], q: 'Mansoura' },
  { words: ['كفر الزيات', 'kafr el zayat', 'kafr elzayat'], q: 'Kafr El-Zayat' },
];
export const findPlace = (text) => {
  const n = norm(text);
  return PLACES.find((p) => p.words.some((w) => n.includes(norm(w))));
};

export const INTENTS = [
  {
    id: 'greet', words: ['مرحبا', 'اهلا', 'السلام', 'هاي', 'ازيك', 'hello', 'hi', 'hey', 'good morning'],
    ar: { text: 'أهلاً بيك! أقدر أساعدك في البحث عن عقار، وطلب الشراء، والمفضلة، والأقساط. اختار سؤال من تحت أو اكتب سؤالك.' },
    en: { text: 'Hello! I can help with searching for a property, purchase requests, favorites and installments. Pick a question below or type your own.' },
  },
  {
    id: 'search', words: ['ابحث', 'بحث', 'اعثر', 'ادور', 'دور', 'لاقي', 'عقار', 'شقه', 'search', 'find', 'looking', 'browse', 'filter', 'bedroom', 'bedrooms', 'apartment', 'house', 'home', 'flat', 'tanta', 'mansoura', 'property', 'properties', 'فلتر'],
    ar: { text: 'من صفحة "البحث" تقدر تفلتر بالموقع أو الاسم، والنوع، والسعر (من وإلى)، وعدد الغرف، وحالة العقار، وترتب النتائج بالأحدث أو بالسعر.', links: [{ to: '/search', label: 'افتح البحث' }] },
    en: { text: 'On the Search page you can filter by location or name, type, price range, bedrooms and status, and sort by newest or price.', links: [{ to: '/search', label: 'Open search' }] },
  },
  {
    id: 'request', words: ['اطلب', 'طلب شراء', 'اشتري', 'شراء', 'احجز', 'حجز', 'buy', 'purchase', 'request', 'reserve', 'book'],
    ar: { text: 'افتح صفحة العقار واضغط "اطلب شراء" (محتاج حساب عميل). الطلب بيروح للوكيل، لو قبله بيراجعه المسؤول، وتقدر تتابع كل خطوة من "طلباتي".', links: [{ to: '/requests', label: 'طلباتي' }, { to: '/search', label: 'اختار عقار' }] },
    en: { text: 'Open the property page and press "Request to buy" (you need a client account). The agent gets the request, and if accepted the admin reviews it. You can follow every step in "My Requests".', links: [{ to: '/requests', label: 'My requests' }, { to: '/search', label: 'Pick a property' }] },
  },
  {
    id: 'ask', words: ['اسال', 'سؤال', 'استفسار', 'تواصل', 'اتصل', 'رقم الوكيل', 'وكيل', 'ask', 'question', 'contact', 'agent', 'phone', 'call'],
    ar: { text: 'في صفحة كل عقار هتلاقي بيانات الوكيل (الهاتف والبريد) وحقل "اسأل الوكيل سؤال". السؤال بيوصله ويرد عليك.' },
    en: { text: 'Every property page shows the agent\'s phone and email and an "Ask the agent a question" box. Your question goes straight to the agent.' },
  },
  {
    id: 'fav', words: ['مفضله', 'المفضله', 'قلب', 'احفظ', 'favorite', 'favourite', 'favorites', 'save', 'wishlist', 'heart'],
    ar: { text: 'اضغط على القلب في أي عقار لحفظه في المفضلة (بعد تسجيل الدخول كعميل). كل المحفوظ بيظهر في صفحة "المفضلة".', links: [{ to: '/favorites', label: 'المفضلة' }] },
    en: { text: 'Press the heart on any property to save it (after logging in as a client). Everything you saved is on the Favorites page.', links: [{ to: '/favorites', label: 'Favorites' }] },
  },
  {
    id: 'pay', words: ['قسط', 'اقساط', 'تقسيط', 'دفع', 'ادفع', 'هدفع', 'مدفوعات', 'سداد', 'اسدد', 'installment', 'installments', 'payment', 'payments', 'pay', 'paying'],
    ar: { text: 'الدفع في الموقع بيتم على أقساط: بعد ما المسؤول يوافق على الشراء بيتعمل جدول بـ 4 أقساط متساوية (قسط كل 3 شهور تقريباً). من صفحة "المدفوعات" بتشوف تاريخ كل قسط ومبلغه وحالته (مستحق أو مدفوع). مفيش دفع أونلاين من الموقع: المسؤول هو اللي بيسجّل الدفعة بعد ما تدفع.', links: [{ to: '/payments', label: 'المدفوعات' }] },
    en: { text: 'Payment is by installments: once the admin approves a purchase, a plan of 4 equal installments is created (about one every 3 months). On the Payments page you see each installment\'s date, amount and status (due or paid). There is no online payment on the site: the admin records the payment after you pay.', links: [{ to: '/payments', label: 'Payments' }] },
  },
  {
    id: 'online_pay', words: ['كارت', 'فيزا', 'فودافون', 'كاش', 'انستاباي', 'بطاقه', 'تحويل', 'اونلاين', 'card', 'visa', 'mastercard', 'online', 'cash', 'transfer', 'bank'],
    ar: { text: 'الموقع مفيهوش دفع أونلاين (كارت أو محفظة أو تحويل). الدفعات بيسجلها المسؤول بعد ما تدفع، وبعدها القسط يبقى "مدفوع" في "المدفوعات". اتفق على طريقة الدفع مع الوكيل أو المسؤول.', links: [{ to: '/payments', label: 'المدفوعات' }] },
    en: { text: 'The site has no online payment (card, wallet or transfer). The admin records payments after you pay, and the installment then shows as "paid" on your Payments page. Agree the payment method with the agent or the admin.', links: [{ to: '/payments', label: 'Payments' }] },
  },
  {
    id: 'plan', words: ['كام قسط', 'عدد الاقساط', 'قيمه القسط', 'موعد القسط', 'مواعيد', 'مقدم', 'فايده', 'فوايد', 'فوائد', 'how many installments', 'down payment', 'interest', 'due date', 'schedule'],
    ar: { text: 'الخطة الحالية: 4 أقساط متساوية، قيمة كل قسط = سعر العقار ÷ 4، وميعادهم كل 91 يوم تقريباً من تاريخ موافقة المسؤول. مفيش مقدم أو فوايد في النظام حالياً. لأي ترتيب مختلف اتكلم مع الوكيل.', links: [{ to: '/payments', label: 'المدفوعات' }] },
    en: { text: 'The current plan is 4 equal installments, each one a quarter of the property price, due about every 91 days after the admin approves. The system has no down payment or interest at the moment. For any different arrangement, talk to the agent.', links: [{ to: '/payments', label: 'Payments' }] },
  },
  {
    id: 'receipt', words: ['ايصال', 'وصل', 'فاتوره', 'اثبات', 'receipt', 'invoice', 'proof'],
    ar: { text: 'لما المسؤول يسجّل دفعتك بيتولّد للدفعة رقم إيصال (RCPT-...) والقسط بيتحول "مدفوع". من صفحة "المدفوعات" اضغط "الإيصال" قدّام القسط المدفوع تفتح صفحة الإيصال (المبلغ والتاريخ والعقار والمتبقي)، وزر "طباعة / حفظ PDF" بيطبعها أو يحفظها PDF من المتصفح. الإيصال بيتعمل من النظام للدفعة اللي المسؤول سجّلها.', links: [{ to: '/payments', label: 'المدفوعات' }] },
    en: { text: 'When the admin records your payment it gets a receipt number (RCPT-...) and the installment turns "paid". On the Payments page press "Receipt" next to a paid installment to open the receipt page (amount, date, property, remaining balance). The "Print / Save as PDF" button prints it or saves it as a PDF through your browser. The receipt is generated by the system for the payment the admin recorded.', links: [{ to: '/payments', label: 'Payments' }] },
  },
  {
    id: 'overdue', words: ['متاخر', 'اتاخرت', 'تاخير', 'غرامه', 'فاتني', 'overdue', 'late', 'missed', 'penalty', 'fine'],
    ar: { text: 'صفحة "المدفوعات" بتعرض تاريخ استحقاق كل قسط وحالته. لما يفضل أقل من ٧ أيام على قسط أو يتأخر، بيظهرلك تذكير في الجرس (الإشعارات) أول ما تفتح الموقع. الموقع مبيحسبش غرامات، ولو اتأخرت كلّم الوكيل أو المسؤول.', links: [{ to: '/payments', label: 'المدفوعات' }, { to: '/notifications', label: 'الإشعارات' }] },
    en: { text: 'The Payments page shows each installment\'s due date and status. When an installment is due within 7 days or is late, a reminder appears under the bell (Notifications) as soon as you open the site. The site does not calculate penalties, so if you are late contact the agent or the admin.', links: [{ to: '/payments', label: 'Payments' }, { to: '/notifications', label: 'Notifications' }] },
  },
  {
    id: 'flow', words: ['حاله الطلب', 'طلبي', 'طلباتي', 'مراحل', 'خطوات', 'بعد الطلب', 'بيحصل ايه', 'بعد ما ابعت', 'بعد ما اطلب', 'وافق', 'اترفض', 'مرفوض', 'مقبول', 'قبل الطلب', 'رفض', 'ما حصل', 'steps', 'process', 'my request', 'my requests', 'approved', 'rejected', 'accepted', 'declined', 'pending', 'after i request'],
    ar: { text: 'مراحل الطلب: 1) تبعت "اطلب شراء" وتفضل "قيد الانتظار". 2) الوكيل يقبل أو يرفض؛ لو قبل، العقار بيتحوّل لـ "محجوز". 3) المسؤول يوافق أو يرفض الصفقة؛ لو وافق العقار بيبقى "مباع" ويتعمل عقد وجدول أقساط، ولو رفض العقار بيرجع "متاح". كل ده بتتابعه من "طلباتي".', links: [{ to: '/requests', label: 'طلباتي' }] },
    en: { text: 'Request steps: 1) You press "Request to buy" and it stays "pending". 2) The agent accepts or declines; if accepted, the property becomes "Reserved". 3) The admin approves or rejects the deal; if approved the property is "Sold" and a contract and installment plan are created, if rejected the property goes back to "Available". You follow all of it in "My Requests".', links: [{ to: '/requests', label: 'My requests' }] },
  },
  {
    id: 'contract', words: ['عقد', 'العقد', 'عقود', 'contract', 'contracts'],
    ar: { text: 'بعد موافقة المسؤول على الصفقة بيتعمل عقد بيع قياسي أوتوماتيك مع جدول الأقساط (مفيش تجهيز يدوي للعقد). والعقد هنا بيانات داخل الموقع، والتسجيل الرسمي بيتم عند الجهات المختصة. تفاصيل الصفقة بتظهر في "طلباتي" و"المدفوعات".', links: [{ to: '/requests', label: 'طلباتي' }] },
    en: { text: 'After the admin approves the deal, a standard sale contract is created automatically together with the installment plan (no manual contract preparation). The contract here is information inside the site; official registration is done by the authorities. Deal details appear in "My Requests" and "Payments".', links: [{ to: '/requests', label: 'My requests' }] },
  },
  {
    id: 'price', words: ['سعر', 'اسعار', 'الاسعار', 'تكلفه', 'بكام', 'كام سعر', 'تفاوض', 'خصم', 'اوفر', 'غالي', 'price', 'prices', 'cost', 'how much', 'negotiate', 'discount', 'offer'],
    ar: { text: 'سعر كل عقار مكتوب في صفحته بالجنيه المصري، وهو اللي بيتسجل في الصفقة. لو عايز تتفاوض أو تسأل عن خصم، استخدم "اسأل الوكيل" في صفحة العقار. وتقدر تفلتر بالسعر من صفحة البحث.', links: [{ to: '/search', label: 'افتح البحث' }] },
    en: { text: 'Each property page shows its price in Egyptian pounds, and that is the amount recorded in the deal. To negotiate or ask about a discount, use "Ask the agent" on the property page. You can also filter by price on the Search page.', links: [{ to: '/search', label: 'Open search' }] },
  },
  {
    id: 'visit', words: ['معاينه', 'زياره', 'اشوف العقار', 'موعد معاينه', 'ازور', 'اعاين', 'visit', 'viewing', 'tour', 'see the property', 'inspect'],
    ar: { text: 'تقدر تحجز معاينة: افتح صفحة العقار (لازم تكون عميل ومسجّل دخول) واضغط "احجز معاينة" واختار التاريخ والوقت (لحد ٩٠ يوم قدّام). الطلب بيبقى "قيد الانتظار" لحد ما المسؤول يوافق أو يرفض، وبيوصلك إشعار بالقرار. حالات المعاينة: قيد الانتظار، موافق عليها، مرفوضة، تمت (الوكيل بيأكد) أو ملغية. تقدر تلغيها من "معاينتي". الموقع مبيحدّش ساعات عمل للمعاينة.', links: [{ to: '/visits', label: 'معاينتي' }, { to: '/search', label: 'تصفح العقارات' }] },
    en: { text: 'You can book a visit: open the property page (you must be a logged-in client), press "Book a visit" and pick a date and time (up to 90 days ahead). The request stays "Pending" until the admin approves or rejects it, and you get a notification with the decision. Visit states: pending, approved, rejected, attended (confirmed by the agent) or cancelled. You can cancel it from "My visits". The site does not restrict visiting hours.', links: [{ to: '/visits', label: 'My visits' }, { to: '/search', label: 'Browse properties' }] },
  },
  {
    id: 'rent', words: ['ايجار', 'للايجار', 'استاجر', 'اجار', 'rent', 'rental', 'lease', 'for rent'],
    ar: { text: 'الطلبات في الموقع طلبات شراء بس. فيه حالة "مؤجر" للعقار، لكن لو عايز تستأجر اسأل الوكيل عن العقار من صفحته.' },
    en: { text: 'Requests on the site are purchase requests only. A property can have the "Rented" status, but to rent one, ask its agent from the property page.' },
  },
  {
    id: 'media', words: ['صور العقار', 'فيديو', 'معرض', 'gallery', 'video', 'pictures', 'images'],
    ar: { text: 'صفحة كل عقار فيها معرض صور وفيديو (لو الوكيل رفع) ومعلومات الغرف والمساحة والموقع وحالة العقار.' },
    en: { text: 'Each property page has a photo gallery and a video (if the agent uploaded one), plus rooms, area, location and status.' },
  },
  {
    id: 'password', words: ['باسورد', 'كلمه السر', 'كلمه المرور', 'نسيت', 'غير الباسورد', 'بروفايل', 'بياناتي', 'ملفي', 'password', 'forgot', 'profile', 'my details', 'change my'],
    ar: { text: 'من صفحة "ملفي الشخصي" تقدر تعدل بياناتك وتغيّر كلمة المرور (بعد تسجيل الدخول). لو نسيت كلمة المرور ومش قادر تدخل، كلّم المسؤول.', links: [{ to: '/profile', label: 'ملفي الشخصي' }] },
    en: { text: 'From the "Profile" page you can edit your details and change your password (after logging in). If you forgot your password and cannot log in, contact the admin.', links: [{ to: '/profile', label: 'Profile' }] },
  },
  {
    id: 'agent_work', words: ['اقبل طلب', 'ارفض طلب', 'طلبات العملاء', 'اغير الحاله', 'احدث الحاله', 'تعديل عقار', 'احذف عقار', 'استفسارات', 'accept a request', 'decline', 'customer requests', 'update status', 'edit property', 'delete property', 'inquiries'],
    ar: { text: 'لو إنت وكيل: من "الطلبات" تقبل أو ترفض طلبات الشراء على عقاراتك، ومن "الاستفسارات" ترد على أسئلة العملاء، ومن "إدارة العقارات" تعدّل العقار أو تغيّر حالته أو تحذفه.', links: [{ to: '/agent/requests', label: 'الطلبات' }, { to: '/agent/inquiries', label: 'الاستفسارات' }, { to: '/agent/properties', label: 'إدارة العقارات' }] },
    en: { text: 'If you are an agent: in "Requests" you accept or decline purchase requests on your properties, in "Inquiries" you answer client questions, and in "Manage properties" you edit a property, change its status or delete it.', links: [{ to: '/agent/requests', label: 'Requests' }, { to: '/agent/inquiries', label: 'Inquiries' }, { to: '/agent/properties', label: 'Manage properties' }] },
  },
  {
    id: 'admin_work', words: ['تقرير', 'تقارير', 'تصدير', 'المستخدمين', 'اوافق على صفقه', 'الصفقات', 'report', 'reports', 'export', 'users', 'activity log', 'transactions', 'approve a deal'],
    ar: { text: 'لو إنت مسؤول: من "الصفقات" توافق أو ترفض الصفقة، ومن "المدفوعات" تسجّل الدفعات، ومن "التقارير" تصدّر تقرير Excel أو ملف العملاء CSV، ومن "المستخدمون" تفعّل أو توقف الحسابات وتغيّر الأدوار، و"سجل النشاط" بيسجل العمليات المهمة.', links: [{ to: '/admin/transactions', label: 'الصفقات' }, { to: '/admin/reports', label: 'التقارير' }, { to: '/admin/users', label: 'المستخدمون' }] },
    en: { text: 'If you are an admin: in "Transactions" you approve or reject deals, in "Payments" you record payments, in "Reports" you export the Excel report or the clients CSV, in "Users" you enable or disable accounts and change roles, and the "Activity log" records the important actions.', links: [{ to: '/admin/transactions', label: 'Transactions' }, { to: '/admin/reports', label: 'Reports' }, { to: '/admin/users', label: 'Users' }] },
  },
  {
    id: 'help', words: ['ايه اللي تقدر', 'تقدر تعمل', 'مساعده', 'ساعدني', 'help', 'what can you do', 'menu', 'options'],
    ar: { text: 'أقدر أشرحلك: البحث عن عقار، طلب الشراء ومراحله، الأقساط والدفع والإيصالات، حجز المعاينات، الإشعارات والتذكيرات، العقد، المفضلة، التواصل مع الوكيل، الحساب وكلمة المرور، وشغل الوكيل والمسؤول. اكتب سؤالك أو اختار من تحت.' },
    en: { text: 'I can explain: searching, purchase requests and their steps, installments, payment and receipts, visit booking, notifications and reminders, the contract, favorites, contacting the agent, your account and password, and the agent and admin tools. Type your question or pick one below.' },
  },
  {
    id: 'types', words: ['نوع', 'انواع', 'دوبلكس', 'استوديو', 'فيلا', 'type', 'types', 'duplex', 'studio', 'villa'],
    ar: { text: 'الأنواع المتاحة في الموقع: شقة، دوبلكس، استوديو، فيلا.' },
    en: { text: 'The property types on the site are: apartment, duplex, studio and villa.' },
  },
  {
    id: 'status', words: ['حاله العقار', 'دوره حاله', 'status life cycle', 'حاله', 'متاح', 'محجوز', 'مباع', 'مؤجر', 'status', 'available', 'reserved', 'sold', 'rented'],
    ar: { text: 'دورة حالة العقار: متاح، وبعد ما الوكيل يقبل طلب شراء يبقى محجوز، وبعد موافقة المسؤول على الصفقة يبقى مباع. لو المسؤول رفض الصفقة يرجع متاح. والوكيل صاحب العقار يقدر يغيّر الحالة بنفسه (متاح، محجوز، مباع، مؤجر). وتقدر تتابع طلبك من "طلباتي".', links: [{ to: '/requests', label: 'طلباتي' }] },
    en: { text: 'The property status cycle: Available, then Reserved once the agent accepts a purchase request, then Sold once the admin approves the deal. If the admin rejects the deal it goes back to Available. The owning agent can also set the status by hand (Available, Reserved, Sold, Rented). Follow your request in "My Requests".', links: [{ to: '/requests', label: 'My requests' }] },
  },
  {
    id: 'account', words: ['حساب', 'تسجيل', 'سجل', 'دخول', 'دور', 'ادمن', 'account', 'sign up', 'signup', 'register', 'login', 'log in', 'role', 'admin'],
    ar: { text: 'تقدر تتصفح وتبحث من غير حساب. لإرسال طلب أو حفظ مفضلة سجّل كعميل. في الموقع 3 أدوار: عميل ووكيل ومسؤول.', links: [{ to: '/register', label: 'إنشاء حساب' }, { to: '/login', label: 'تسجيل الدخول' }] },
    en: { text: 'You can browse and search without an account. To send a request or save favorites, sign up as a client. The site has 3 roles: client, agent and admin.', links: [{ to: '/register', label: 'Sign up' }, { to: '/login', label: 'Log in' }] },
  },
  {
    id: 'lang', words: ['لغه', 'عربي', 'انجليزي', 'language', 'arabic', 'english', 'translate'],
    ar: { text: 'زرار تغيير اللغة (EN) في الشريط العلوي بيبدل الموقع بين العربي والإنجليزي.' },
    en: { text: 'The language button (عربي) in the top bar switches the whole site between English and Arabic.' },
  },
  {
    id: 'list', words: ['سجل عقار', 'اضيف عقار', 'اضافه عقار', 'نشر', 'اعلان', 'صور', 'استيراد', 'اكسل', 'excel', 'import', 'list my', 'add property', 'upload', 'photos', 'xlsx'],
    ar: { text: 'لو إنت وكيل: سجّل دخولك واختار "تسجيل عقار" (صور JPG/PNG/WebP حتى 5 ميجا، وفيديو MP4 حتى 100 ميجا). وتقدر كمان تستورد عقارات كتير من ملف Excel من صفحة "إدارة العقارات".', links: [{ to: '/agent/new', label: 'تسجيل عقار' }, { to: '/agent/properties', label: 'إدارة العقارات' }] },
    en: { text: 'If you are an agent: log in and choose "Register property" (JPG/PNG/WebP photos up to 5 MB, MP4 video up to 100 MB). You can also import many properties from an Excel file on the "Manage properties" page.', links: [{ to: '/agent/new', label: 'Register property' }, { to: '/agent/properties', label: 'Manage properties' }] },
  },
  {
    id: 'roles', words: ['صلاحيات', 'صلاحيه', 'مين يقدر', 'اقدر اشوف', 'ممنوع', 'اذن', 'دور العميل', 'دور الوكيل', 'دور المسؤول', 'permission', 'permissions', 'who can', 'access', 'allowed', 'my role'],
    ar: { text: 'الصلاحيات في الموقع: العميل يبحث ويطلب الشراء ويحفظ المفضلة ويسأل الوكيل ويشوف أقساطه وطلباته هو بس. الوكيل يضيف عقاراته ويعدّلها ويغيّر حالتها ويقبل أو يرفض الطلبات عليها ويرد على الاستفسارات. المسؤول يوافق على الصفقات ويسجّل الدفعات ويشوف التقارير وسجل النشاط ويدير الحسابات. كل صلاحية بتتراجع من السيرفر مش من الشاشة بس.' },
    en: { text: 'Permissions on the site: a client searches, requests to buy, saves favorites, asks the agent and sees only their own installments and requests. An agent adds, edits and sets the status of their own properties, accepts or declines requests on them and answers inquiries. The admin approves deals, records payments, sees reports and the activity log and manages accounts. Every permission is checked on the server, not only on the screen.' },
  },
  {
    id: 'notify', words: ['تذكير', 'تذكيرات', 'اشعار', 'اشعارات', 'تنبيه', 'تنبيهات', 'رساله', 'ايميل تاكيد', 'reminder', 'reminders', 'notification', 'notifications', 'notify', 'alert', 'alerts', 'sms'],
    ar: { text: 'فيه إشعارات جوه الموقع (أيقونة الجرس): قرار المعاينة، تسجيل دفعة وإيصالها، وتذكير بالأقساط اللي باقي على ميعادها ٧ أيام أو أقل أو المتأخرة. التذكيرات بتتولّد لما تفتح الموقع (مفيش جدولة في الخلفية)، ومفيش رسائل SMS ولا إيميل.', links: [{ to: '/notifications', label: 'الإشعارات' }, { to: '/payments', label: 'المدفوعات' }] },
    en: { text: 'There are in-site notifications (the bell icon): visit decisions, a recorded payment with its receipt, and reminders for installments due within 7 days or already late. Reminders are generated when you open the site (there is no background scheduler), and there are no SMS or email messages.', links: [{ to: '/notifications', label: 'Notifications' }, { to: '/payments', label: 'Payments' }] },
  },
  {
    id: 'audit', words: ['سجل النشاط', 'سجل التغييرات', 'تتبع', 'مين غير', 'مين عدل', 'audit', 'audit log', 'trace', 'history of changes', 'who changed'],
    ar: { text: 'فيه سجل نشاط للمسؤول بيسجل العمليات المهمة (مين عمل إيه ومتى): تسجيل الحسابات، وطلبات الشراء، وقرارات الصفقات، وتسجيل الدفعات، وتغيير حالة العقار. بيظهر للمسؤول بس.', links: [{ to: '/admin/activity', label: 'سجل النشاط' }] },
    en: { text: 'There is an activity log for the admin that records important actions (who did what and when): registrations, purchase requests, deal decisions, recorded payments and property status changes. Only the admin can see it.', links: [{ to: '/admin/activity', label: 'Activity log' }] },
  },
  {
    id: 'security', words: ['امان', 'امن', 'امنه', 'خصوصيه', 'بياناتي امنه', 'حمايه', 'تشفير', 'هاكر', 'security', 'secure', 'privacy', 'safe', 'encrypted', 'hashed', 'data protection'],
    ar: { text: 'كلمات المرور بتتخزن مشفّرة (مش بتتخزن زي ما هي)، والجلسة بتنتهي بعد 7 أيام، وكل صلاحية بتتراجع على السيرفر. العميل مبيشوفش غير طلباته وأقساطه هو. والرفع بيتراجع بمحتوى الملف مش بس امتداده.' },
    en: { text: 'Passwords are stored hashed (never as plain text), a login session expires after 7 days, and every permission is checked on the server. A client only sees their own requests and installments. Uploaded files are checked by content, not just by extension.' },
  },
  {
    id: 'backup', words: ['نسخه احتياطيه', 'باك اب', 'نسخ احتياطي', 'استرجاع', 'backup', 'backups', 'restore', 'recovery'],
    ar: { text: 'النسخ الاحتياطي بيتم على مستوى قاعدة البيانات والاستضافة، ومفيش شاشة داخل الموقع لإدارتها. اسأل المسؤول أو فريق التشغيل عن موعد النسخ.' },
    en: { text: 'Backups are handled at the database and hosting level, and there is no screen in the site to manage them. Ask the admin or the operations team about the backup schedule.' },
  },
  {
    id: 'ai', words: ['ذكاء اصطناعي', 'ذكاء', 'ترشيح', 'ترشيحات', 'توصيات', 'يرشح', 'recommend properties', 'suggest properties', 'ai', 'artificial', 'recommend', 'recommendation', 'recommendations', 'gpt', 'smart'],
    ar: { text: 'الشات بوت ده بيرد من أسئلة جاهزة عن الموقع (من غير ذكاء اصطناعي أو مفتاح API)، والأسئلة الصعبة تتحول للوكيل. ترشيح العقارات الذكي مش موجود حالياً: استخدم فلاتر البحث (الموقع والنوع والسعر والغرف) والمفضلة.', links: [{ to: '/search', label: 'افتح البحث' }] },
    en: { text: 'This chatbot answers from prepared questions about the site (no AI service or API key), and hard questions should go to the agent. Smart property recommendations do not exist yet: use the search filters (location, type, price, rooms) and favorites.', links: [{ to: '/search', label: 'Open search' }] },
  },
  {
    id: 'dupes', words: ['مكرر', 'تكرار', 'موجود قبل كده', 'الرقم القومي', 'رقم قومي', 'هويه', 'duplicate', 'already registered', 'already exists', 'national id', 'id number'],
    ar: { text: 'التسجيل بيمنع تكرار البريد الإلكتروني والرقم القومي (14 رقم): لو واحد منهم متسجل قبل كده بتظهر رسالة. والطلب المفتوح لنفس العقار منك مينفعش يتكرر. ومفيش شاشة منفصلة لبيانات العملاء بتحذّر الموظفين من التكرار.', links: [{ to: '/register', label: 'إنشاء حساب' }] },
    en: { text: 'Registration blocks a repeated email or national ID (14 digits): if one is already registered you get a message. You also cannot send a second open request for the same property. There is no separate clients screen that warns staff about duplicates.', links: [{ to: '/register', label: 'Sign up' }] },
  },
  {
    id: 'future', words: ['اوفلاين', 'بدون انترنت', 'فروع', 'فرع', 'مالك', 'المالك', 'تطبيق موبايل', 'offline', 'branch', 'branches', 'owner', 'owners', 'mobile app', 'app'],
    ar: { text: 'الموقع شغال أونلاين بس (مفيش وضع أوفلاين)، وبيتفتح على الكمبيوتر والتابلت والموبايل. مفيش فروع متعددة ولا حسابات للملّاك حالياً، وده من الإضافات المقترحة لاحقاً في تصميم النظام.' },
    en: { text: 'The site works online only (no offline mode) and adapts to desktop, tablet and mobile. There are no multiple branches or owner accounts at the moment; those are extensions suggested for later in the system design.' },
  },
  {
    id: 'count', words: ['كام عقار', 'عدد العقارات', 'كم عقار', 'how many', 'number of properties', 'count'],
    dynamic: 'count',
  },
  {
    id: 'thanks', words: ['شكرا', 'تسلم', 'ممتاز', 'thanks', 'thank you', 'great', 'bye', 'مع السلامه'],
    ar: { text: 'العفو! لو احتجت أي حاجة تانية أنا موجود.' },
    en: { text: 'You are welcome! I am here if you need anything else.' },
  },
];

export const FALLBACK = {
  ar: { text: 'مش متأكد إني فهمت سؤالك. جرّب واحد من الأسئلة السريعة، أو اكتب كلمة زي: بحث، طلب شراء، مفضلة، أقساط. ولأي تفاصيل عن عقار معين، كلّم الوكيل من صفحة العقار.', links: [{ to: '/search', label: 'ابحث عن عقار' }] },
  en: { text: 'I am not sure I understood. Try one of the quick questions, or type a word like: search, purchase request, favorites, installments. For details about a specific property, contact its agent from the property page.', links: [{ to: '/search', label: 'Search properties' }] },
};

export const QUICK = [
  { id: 'search', ar: 'إزاي أبحث عن عقار؟', en: 'How do I search?' },
  { id: 'request', ar: 'إزاي أطلب شراء؟', en: 'How do I request to buy?' },
  { id: 'pay', ar: 'الدفع بيتم ازاي؟', en: 'How does payment work?' },
  { id: 'flow', ar: 'مراحل الطلب', en: 'Request steps' },
  { id: 'roles', ar: 'مين يقدر يعمل إيه؟', en: 'Who can do what?' },
  { id: 'fav', ar: 'المفضلة', en: 'Favorites' },
  { id: 'list', ar: 'أنا وكيل: إزاي أضيف عقارات؟', en: 'I am an agent: how do I add properties?' },
];

/** Returns { intent, place } for a user message. Score = longest matching keyword wins. */
export function match(text) {
  const n = ` ${norm(text)} `;
  let best = null; let bestLen = 0;
  for (const it of INTENTS) {
    for (const w of it.words) {
      const nw = norm(w);
      if (!nw) continue;
      const hit = nw.length <= 3 ? new RegExp(`(^| )(ال|وال|بال|لل|و|ب|ل)?${nw}( |$)`).test(n.trim()) : n.includes(nw);
      if (hit && nw.length > bestLen) { best = it; bestLen = nw.length; }
    }
  }
  return { intent: best, place: findPlace(text) };
}
