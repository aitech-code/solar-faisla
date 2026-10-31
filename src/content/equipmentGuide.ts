/*
  Equipment guide content (English + Urdu). General guidance only: no brands are
  recommended (independence policy, decision D10). Rules quoted from the NEPRA
  (Prosumer) Regulations 2026 give the regulation number. A test checks that both
  languages have the same sections and points.
*/
import type { Language } from '../i18n/translations'

export interface GuidePoint {
  heading: string
  text: string
}
export interface GuideSection {
  id: string
  icon: string
  title: string
  points: GuidePoint[]
}

const en: GuideSection[] = [
  {
    id: 'panels',
    icon: '▦',
    title: 'Solar panels',
    points: [
      { heading: 'Watts (W)', text: 'The rating measured in standard test conditions. Real output is lower in heat and dust. Compare quotations by price per watt, not price per panel.' },
      { heading: 'P-type and N-type cells', text: 'N-type panels (such as TOPCon or HJT) generally lose less power with age and heat than older P-type (PERC) panels. On the datasheet, check the "temperature coefficient of Pmax": closer to zero is better for hot summers.' },
      { heading: 'Bifacial panels', text: 'They also collect some light on the back. The extra depends on the height above the roof and how light the surface is. Treat any "extra %" promise as a question to ask.' },
      { heading: 'Two different warranties', text: 'Product warranty covers manufacturing defects; performance warranty promises a minimum power after a number of years. Ask who honours them in Pakistan, and make sure the model number is on your invoice.' },
      { heading: '"Tier 1"', text: 'Tier 1 is a list about a manufacturer\'s financial bankability, not a quality certificate for a panel. Ask for the datasheet and the IEC 61215 / IEC 61730 certificates instead.' },
    ],
  },
  {
    id: 'inverters',
    icon: '⚡',
    title: 'Inverters',
    points: [
      { heading: 'On-grid', text: 'Works only while grid supply is on — it switches off during load-shedding for safety. This is the type used for net billing.' },
      { heading: 'Hybrid', text: 'Works with the grid and a battery, and can give backup during outages. Ask whether the exact model is accepted for net billing.' },
      { heading: 'Off-grid', text: 'Runs from panels and batteries without selling to the grid.' },
      { heading: 'Single-phase or three-phase', text: 'The inverter must match your connection. Under the 2026 regulations only three-phase (400 V) or 11 kV consumers can apply for net billing (regulation 2(1)(v)).' },
      { heading: 'Size', text: 'Panels are often somewhat larger than the inverter rating. Ask for the datasheet\'s maximum PV input and how much output may be clipped at midday.' },
      { heading: 'Required standard', text: 'NEPRA regulation 9(5): grid-connected inverters must comply with UL 1741. Ask for the certificate.' },
    ],
  },
  {
    id: 'batteries',
    icon: '🔋',
    title: 'Batteries',
    points: [
      { heading: 'Lithium (LiFePO4)', text: 'Longer life and more of the capacity can be used, but a higher price.' },
      { heading: 'Lead-acid / tubular', text: 'Cheaper and heavier. Usually only about half the capacity should be used regularly, and flooded types need water topping-up.' },
      { heading: 'kWh, not Ah', text: 'Compare batteries in kWh: kWh = volts × Ah ÷ 1000. For example, 51.2 V × 100 Ah = 5.12 kWh.' },
      { heading: 'Cycle claims', text: 'A figure like "6,000 cycles" depends on how deeply the battery is discharged and on temperature. Ask for those conditions and for the warranty in years.' },
      { heading: 'Is a battery worth it now?', text: 'Under the 2026 rules, units you send to the grid earn much less than units you buy cost, so storing midday solar for the evening saves more than before. Batteries are still expensive: compare payback on the Savings page.' },
    ],
  },
  {
    id: 'structure',
    icon: '🔩',
    title: 'Structure, wiring and safety',
    points: [
      { heading: 'Structure', text: 'Ask for the material (hot-dip galvanised steel or aluminium), thickness and height. It should allow cleaning and airflow and be fixed without causing roof leaks.' },
      { heading: 'Cables', text: 'Use solar DC cable (UV-resistant, double insulated) of the correct size. Lengths and brand should be written in the quotation.' },
      { heading: 'Protection', text: 'A DC isolator or breaker, surge protection (SPD) on the DC and AC sides, and an AC breaker. Ask for brands and ratings.' },
      { heading: 'Earthing and lightning', text: 'Proper earth pits with a measured earth resistance, and a lightning arrestor where needed.' },
      { heading: 'Manual disconnect', text: 'NEPRA regulation 9(4): the system must have a manual disconnect device with a visible break.' },
      { heading: 'Cleaning', text: 'Dust lowers output. Plan safe roof access and regular cleaning.' },
    ],
  },
  {
    id: 'checklist',
    icon: '✔',
    title: 'Before you sign',
    points: [
      { heading: 'Exact equipment', text: 'Brand and model number of every panel, inverter and battery — no "or equivalent".' },
      { heading: 'Documents', text: 'Datasheets, warranty documents and a single-line diagram (also needed for the net-billing application).' },
      { heading: 'Net billing', text: 'Who prepares the application to the electricity company, who pays the fees and meter, and the expected time.' },
      { heading: 'Price and payment', text: 'A fixed price with a validity date, and payments in stages linked to delivery and installation.' },
      { heading: 'After installation', text: 'Workmanship warranty, free service period and the cost of service after that — in writing.' },
    ],
  },
]

const ur: GuideSection[] = [
  {
    id: 'panels',
    icon: '▦',
    title: 'سولر پینلز',
    points: [
      { heading: 'واٹ (W)', text: 'معیاری ٹیسٹ حالات میں ناپی گئی ریٹنگ۔ گرمی اور گرد میں اصل پیداوار کم ہوتی ہے۔ کوٹیشنز کا موازنہ فی پینل نہیں بلکہ فی واٹ قیمت سے کریں۔' },
      { heading: 'پی ٹائپ اور این ٹائپ سیلز', text: 'این ٹائپ پینلز (جیسے TOPCon یا HJT) عموماً پرانے پی ٹائپ (PERC) پینلز کے مقابلے میں عمر اور گرمی سے کم طاقت کھوتے ہیں۔ ڈیٹا شیٹ پر "temperature coefficient of Pmax" دیکھیں: صفر کے جتنا قریب ہو، گرم گرمیوں کے لیے اتنا بہتر۔' },
      { heading: 'بائی فیشل پینلز', text: 'یہ پچھلی طرف سے بھی کچھ روشنی لیتے ہیں۔ اضافہ چھت سے اونچائی اور سطح کے رنگ پر منحصر ہے۔ "اضافی فیصد" کے ہر وعدے کو سوال سمجھیں۔' },
      { heading: 'دو مختلف وارنٹیاں', text: 'پروڈکٹ وارنٹی بنانے کی خرابیوں کے لیے ہے؛ کارکردگی وارنٹی چند سال بعد کم از کم طاقت کا وعدہ ہے۔ پوچھیں پاکستان میں یہ کون پوری کرے گا، اور ماڈل نمبر اپنی رسید پر لکھوائیں۔' },
      { heading: '"ٹیئر 1"', text: 'ٹیئر 1 کمپنی کی مالی ساکھ کی فہرست ہے، پینل کے معیار کا سرٹیفکیٹ نہیں۔ اس کے بجائے ڈیٹا شیٹ اور IEC 61215 / IEC 61730 سرٹیفکیٹ مانگیں۔' },
    ],
  },
  {
    id: 'inverters',
    icon: '⚡',
    title: 'انورٹرز',
    points: [
      { heading: 'آن گرڈ', text: 'صرف گرڈ کی بجلی موجود ہونے پر کام کرتا ہے — حفاظت کے لیے لوڈشیڈنگ میں بند ہو جاتا ہے۔ نیٹ بلنگ کے لیے یہی قسم استعمال ہوتی ہے۔' },
      { heading: 'ہائبرڈ', text: 'گرڈ اور بیٹری دونوں کے ساتھ کام کرتا ہے اور بجلی جانے پر بیک اپ دے سکتا ہے۔ پوچھیں کہ یہ ماڈل نیٹ بلنگ کے لیے قابلِ قبول ہے یا نہیں۔' },
      { heading: 'آف گرڈ', text: 'پینلز اور بیٹریوں سے چلتا ہے، گرڈ کو بجلی نہیں بیچتا۔' },
      { heading: 'سنگل فیز یا تھری فیز', text: 'انورٹر آپ کے کنکشن کے مطابق ہونا چاہیے۔ 2026 کے ضوابط کے تحت صرف تھری فیز (400 وولٹ) یا 11 کے وی صارفین نیٹ بلنگ کی درخواست دے سکتے ہیں (ضابطہ 2(1)(v))۔' },
      { heading: 'سائز', text: 'پینلز اکثر انورٹر کی ریٹنگ سے کچھ زیادہ ہوتے ہیں۔ ڈیٹا شیٹ کا زیادہ سے زیادہ پی وی ان پٹ پوچھیں، اور یہ کہ دوپہر کو کتنی پیداوار کٹ سکتی ہے۔' },
      { heading: 'لازمی معیار', text: 'نیپرا ضابطہ 9(5): گرڈ سے منسلک انورٹرز کا UL 1741 کے مطابق ہونا لازمی ہے۔ سرٹیفکیٹ مانگیں۔' },
    ],
  },
  {
    id: 'batteries',
    icon: '🔋',
    title: 'بیٹریاں',
    points: [
      { heading: 'لیتھیم (LiFePO4)', text: 'لمبی عمر اور گنجائش کا زیادہ حصہ استعمال ہو سکتا ہے، مگر قیمت زیادہ۔' },
      { heading: 'لیڈ ایسڈ / ٹیوبلر', text: 'سستی اور بھاری۔ عموماً باقاعدہ صرف تقریباً آدھی گنجائش استعمال کرنی چاہیے، اور پانی والی بیٹریوں میں پانی ڈالنا پڑتا ہے۔' },
      { heading: 'Ah نہیں، kWh', text: 'بیٹریوں کا موازنہ kWh میں کریں: kWh = وولٹ × Ah ÷ 1000۔ مثلاً 51.2 وولٹ × 100 Ah = 5.12 kWh۔' },
      { heading: 'سائیکل کے دعوے', text: '"6,000 سائیکل" جیسا عدد اس پر منحصر ہے کہ بیٹری کتنی گہرائی تک خالی ہو اور درجہ حرارت کیا ہو۔ یہ شرائط اور وارنٹی سالوں میں پوچھیں۔' },
      { heading: 'کیا اب بیٹری فائدہ مند ہے؟', text: '2026 کے قوانین میں گرڈ کو بھیجے یونٹس کی ادائیگی خریدے یونٹس کی قیمت سے بہت کم ہے، اس لیے دوپہر کی سولر بجلی شام کے لیے محفوظ کرنا پہلے سے زیادہ بچت دیتا ہے۔ بیٹریاں پھر بھی مہنگی ہیں: بچت کے صفحے پر سرمایہ واپسی کا موازنہ کریں۔' },
    ],
  },
  {
    id: 'structure',
    icon: '🔩',
    title: 'اسٹرکچر، وائرنگ اور حفاظت',
    points: [
      { heading: 'اسٹرکچر', text: 'میٹیریل (ہاٹ ڈِپ گیلوانائزڈ اسٹیل یا ایلومینیم)، موٹائی اور اونچائی پوچھیں۔ صفائی اور ہوا کی گنجائش ہو اور چھت میں رساؤ کے بغیر لگایا جائے۔' },
      { heading: 'تاریں', text: 'درست سائز کی سولر ڈی سی تار (دھوپ سے محفوظ، ڈبل انسولیٹڈ) استعمال ہو۔ لمبائی اور برانڈ کوٹیشن میں لکھا ہو۔' },
      { heading: 'حفاظتی آلات', text: 'ڈی سی آئسولیٹر یا بریکر، ڈی سی اور اے سی دونوں طرف سرج پروٹیکشن (ایس پی ڈی)، اور اے سی بریکر۔ برانڈ اور ریٹنگ پوچھیں۔' },
      { heading: 'ارتھنگ اور آسمانی بجلی', text: 'ناپی گئی ارتھ ریزسٹنس کے ساتھ درست ارتھ پٹس، اور جہاں ضرورت ہو لائٹننگ اریسٹر۔' },
      { heading: 'دستی منقطع سوئچ', text: 'نیپرا ضابطہ 9(4): سسٹم میں نظر آنے والے وقفے کے ساتھ دستی منقطع کرنے کا آلہ لازمی ہے۔' },
      { heading: 'صفائی', text: 'گرد پیداوار کم کرتی ہے۔ چھت تک محفوظ رسائی اور باقاعدہ صفائی کا انتظام کریں۔' },
    ],
  },
  {
    id: 'checklist',
    icon: '✔',
    title: 'دستخط سے پہلے',
    points: [
      { heading: 'درست آلات', text: 'ہر پینل، انورٹر اور بیٹری کا برانڈ اور ماڈل نمبر — "یا اس کے برابر" نہیں۔' },
      { heading: 'دستاویزات', text: 'ڈیٹا شیٹس، وارنٹی کے کاغذات اور سنگل لائن ڈایاگرام (جو نیٹ بلنگ کی درخواست کے لیے بھی ضروری ہے)۔' },
      { heading: 'نیٹ بلنگ', text: 'بجلی کمپنی کو درخواست کون تیار کرے گا، فیس اور میٹر کون دے گا، اور کتنا وقت لگے گا۔' },
      { heading: 'قیمت اور ادائیگی', text: 'تاریخ کے ساتھ طے شدہ قیمت، اور ترسیل و تنصیب کے مطابق قسطوں میں ادائیگی۔' },
      { heading: 'تنصیب کے بعد', text: 'کاریگری کی وارنٹی، مفت سروس کی مدت اور اس کے بعد سروس کا خرچ — تحریری طور پر۔' },
    ],
  },
]

export const EQUIPMENT_GUIDE: Record<Language, GuideSection[]> = { en, ur }
