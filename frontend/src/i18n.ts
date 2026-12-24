import { createContext, useContext } from 'react';

export type Lang = 'ar' | 'fr' | 'en';
export const LANGS: Record<Lang, string> = { ar: 'العربية', fr: 'Français', en: 'English' };

// key: [Arabic, French, English]
const WORDS = {
  tagline: ['دفتر محلك، في هاتفك', 'Le carnet de votre boutique, dans votre téléphone', 'Your shop’s notebook, on your phone'],
  pitch: ['بِع، سجّل الكريدي، واعرف ربحك كل يوم. بلا أوراق ولا تعقيد.', 'Vendez, notez les crédits et voyez votre bénéfice chaque jour. Sans papier, sans complication.', 'Sell, note down credit and see your profit every day. No paper, no fuss.'],
  sign_in: ['دخول إلى محلك', 'Entrer dans votre boutique', 'Sign in to your shop'], sign_up: ['افتح محلك', 'Ouvrez votre boutique', 'Open your shop'],
  try_demo: ['شاهد محلًا جاهزًا', 'Visiter une boutique d’exemple', 'Look around a sample shop'],
 
  demo_readonly: ['غير متاح في النسخة التجريبية', 'Indisponible dans la démo', 'Not available in the demo'],
  sign_out: ['خروج', 'Se déconnecter', 'Sign out'],
  password: ['كلمة السر', 'Mot de passe', 'Password'],
  shop_name: ['اسم المحل', 'Nom du commerce', 'Shop name'], language: ['اللغة', 'Langue', 'Language'],
  dashboard: ['الرئيسية', 'Accueil', 'Home'], pos: ['البيع', 'Vendre', 'Sell'],
  sales: ['الفواتير', 'Factures', 'Invoices'], products: ['السلع', 'Produits', 'Products'],
  purchases: ['سلعة جديدة دخلت', 'Arrivages', 'Deliveries'], customers: ['الكريدي', 'Crédits', 'Credit'],
  settings: ['المحل والعمال', 'Boutique et équipe', 'Shop and team'], menu: ['القائمة', 'Menu', 'Menu'], pages: ['الصفحات', 'Pages', 'Pages'], page_numbers: ['أرقام الصفحات', 'Pagination', 'Page numbers'], details_table: ['جدول', 'Tableau', 'Table'], theme: ['المظهر', 'Thème', 'Theme'],
  owner: ['صاحب المحل', 'Propriétaire', 'Owner'], manager: ['مسيّر', 'Gérant', 'Manager'], cashier: ['بائع', 'Caissier', 'Cashier'],
  days: ['يوم', 'jours', 'days'], revenue: ['المبيعات', 'Ventes', 'Sales'],
  profit: ['الربح', 'Bénéfice', 'Profit'], invoices: ['فاتورة', 'factures', 'invoices'],
  basket: ['متوسط الفاتورة', 'Panier moyen', 'Average sale'], debt: ['لك عند الناس', 'On vous doit', 'People owe you'],
  stock_value: ['قيمة السلعة عندك', 'Valeur du stock', 'Value of your stock'], vs_previous: ['مقارنة بالفترة السابقة', 'vs période précédente', 'vs previous period'],
  daily: ['المبيعات والربح كل يوم', 'Ventes et bénéfice par jour', 'Sales and profit by day'],
  best: ['أكثر السلع مبيعًا', 'Meilleures ventes', 'Best sellers'], categories: ['المبيعات حسب الصنف', 'Ventes par catégorie', 'Sales by category'],
 
  restock: ['سلع قاربت على النفاد', 'Bientôt épuisés', 'Running out soon'], days_left: ['تنفد بعد', 'Rupture dans', 'Runs out in'],
  order: ['الكمية المقترحة', 'Quantité suggérée', 'Suggested order'],
  restock_note: ['الحساب على معدل مبيعات آخر 28 يومًا، والاقتراح يكفي 14 يومًا.', 'Selon les ventes des 28 derniers jours, pour couvrir 14 jours.', 'Based on the last 28 days of sales, to cover 14 days.'],
  show_table: ['عرض الجدول', 'Voir le tableau', 'Show table'], show_chart: ['عرض الرسم', 'Voir le graphique', 'Show chart'],
  search_products: ['ابحث عن سلعة أو امسح الباركود', 'Chercher ou scanner', 'Search or scan'], search: ['بحث…', 'Rechercher…', 'Search…'],
  cart: ['السلة', 'Panier', 'Cart'], empty_cart: ['اضغط على سلعة لتضيفها هنا', 'Touchez un produit pour l’ajouter', 'Tap a product to add it here'],
  subtotal: ['المجموع', 'Sous-total', 'Subtotal'], discount: ['التخفيض', 'Remise', 'Discount'], total: ['الإجمالي', 'Total', 'Total'],
  tax: ['منها TVA', 'Dont TVA', 'Including VAT'], paid: ['المدفوع', 'Payé', 'Paid'], left: ['الباقي (كريدي)', 'Reste (crédit)', 'Remaining (credit)'],
  settled: ['لا شيء عليه', 'À jour', 'Settled'],
  walk_in: ['زبون عابر', 'Client de passage', 'Walk-in customer'], customer: ['الزبون', 'Client', 'Customer'],
  charge: ['تم الدفع', 'Paiement reçu', 'Payment received'], retry: ['إعادة المحاولة', 'Réessayer', 'Try again'],
  uncertain: ['انقطع الاتصال. أعد المحاولة: لن يُسجَّل البيع مرتين.', 'Connexion perdue. Réessayez : la vente ne sera pas comptée deux fois.', 'Connection lost. Try again: the sale will not be counted twice.'],
  sale_done: ['تم البيع', 'Vente enregistrée', 'Sale completed'], invoice: ['فاتورة', 'Facture', 'Invoice'], print: ['طباعة', 'Imprimer', 'Print'],
  refund: ['إرجاع', 'Rembourser', 'Refund'], refunded: ['مُرجعة', 'Remboursée', 'Refunded'], credit: ['كريدي', 'Crédit', 'Credit'],
  confirm_refund: ['سترجع السلع إلى المخزون ويُلغى الكريدي. هل تؤكد الإرجاع؟', 'Les produits reviennent en stock et le crédit est annulé. Confirmer ?', 'Items go back to stock and the credit is cancelled. Refund this sale?'],
  from: ['من', 'Du', 'From'], to: ['إلى', 'Au', 'To'], export: ['تصدير CSV', 'Exporter CSV', 'Export CSV'],
  date: ['التاريخ', 'Date', 'Date'], seller: ['البائع', 'Vendeur', 'Seller'], status: ['الحالة', 'État', 'Status'],
  add: ['إضافة', 'Ajouter', 'Add'], edit: ['تعديل', 'Modifier', 'Edit'], save: ['حفظ', 'Enregistrer', 'Save'], close: ['إغلاق', 'Fermer', 'Close'], remove: ['حذف', 'Retirer', 'Remove'],
  name: ['الاسم', 'Nom', 'Name'], sku: ['الباركود (اختياري)', 'Code-barres (facultatif)', 'Barcode (optional)'], category: ['الصنف', 'Catégorie', 'Category'],
  cost: ['سعر الشراء (اختياري)', 'Prix d’achat (facultatif)', 'Cost price (optional)'], price: ['سعر البيع', 'Prix de vente', 'Selling price'], vat: ['TVA', 'TVA', 'VAT'],
  stock: ['المخزون', 'Stock', 'Stock'], min_stock: ['نبّهني عندما يبقى', 'M’avertir quand il reste', 'Warn me when this many are left'], active: ['ظاهرة للبيع', 'Visible à la vente', 'Shown for sale'], inactive: ['مخفية', 'Masqué', 'Hidden'],
  low_only: ['قاربت على النفاد', 'Stock bas', 'Running low'], show_inactive: ['مع المخفية', 'Avec les masqués', 'Include hidden'],
  history: ['السجل', 'Historique', 'History'],
  note: ['ملاحظة', 'Note', 'Note'], qty: ['الكمية', 'Quantité', 'Quantity'], balance: ['الرصيد', 'Solde', 'Balance'], type: ['النوع', 'Type', 'Type'],
  supplier: ['المورّد', 'Fournisseur', 'Supplier'], new_purchase: ['سجّل سلعة دخلت', 'Noter un arrivage', 'Record a delivery'], unit_cost: ['سعر شراء الواحدة', 'Prix d’achat unitaire', 'Cost each'], items: ['السلع', 'Articles', 'Items'],
  phone: ['الهاتف', 'Téléphone', 'Phone'], owes: ['عليه', 'Doit', 'Owes'], pay: ['دفع لي', 'Il m’a payé', 'They paid me'], amount: ['المبلغ', 'Montant', 'Amount'],
  shop: ['معلومات المحل', 'Informations du commerce', 'Shop details'], address: ['العنوان', 'Adresse', 'Address'], tax_id: ['الرقم الجبائي', 'NIF', 'Tax ID'],
  team: ['الفريق', 'Équipe', 'Team'], role: ['الدور', 'Rôle', 'Role'], audit: ['سجل العمليات', 'Journal d’activité', 'Activity log'], action: ['العملية', 'Action', 'Action'],
  saved: ['تم الحفظ', 'Enregistré', 'Saved'], loading: ['جارٍ التحميل…', 'Chargement…', 'Loading…'], nothing: ['لا يوجد شيء بعد', 'Rien pour le moment', 'Nothing here yet'],
  next: ['التالي', 'Suivant', 'Next'], previous: ['السابق', 'Précédent', 'Previous'],
  sale: ['بيع', 'Vente', 'Sale'], purchase: ['شراء', 'Achat', 'Purchase'], payment: ['تسديد', 'Paiement', 'Payment'],
  product_added: ['إضافة سلعة', 'Produit ajouté', 'Product added'], price_changed: ['تغيير سعر', 'Prix modifié', 'Price changed'], stock_adjusted: ['تصحيح مخزون', 'Stock corrigé', 'Stock adjusted'],
  member_added: ['إضافة عضو', 'Membre ajouté', 'Member added'], member_edited: ['تعديل عضو', 'Membre modifié', 'Member edited'], shop_edited: ['تعديل المحل', 'Commerce modifié', 'Shop edited'],
  // simple words for the first minutes
  login: ['رقم الهاتف أو البريد', 'Téléphone ou e-mail', 'Phone or email'], new_password: ['اختر كلمة سر (8 أحرف أو أرقام)', 'Choisissez un mot de passe (8 caractères)', 'Choose a password (8 characters)'],
  show_password: ['إظهار كلمة السر', 'Afficher le mot de passe', 'Show password'], shop_example: ['مثال: بقالة الحي', 'Ex. : Épicerie du quartier', 'e.g. Corner grocery'],
  sign_up_note: ['ثلاث خانات فقط، ثم تبدأ البيع.', 'Trois champs, puis vous vendez.', 'Three fields, then you can sell.'],
  password_note: ['اكتبها في ورقة: لا يمكن استرجاعها.', 'Notez-le : il ne peut pas être récupéré.', 'Write it down: it cannot be recovered.'],
  open_shop: ['افتح محلي', 'Ouvrir ma boutique', 'Open my shop'], enter: ['دخول', 'Entrer', 'Sign in'],
  have_account: ['عندي حساب من قبل', 'J’ai un compte', 'I have an account'], no_account: ['ليس عندي حساب، افتح محلًا', 'Pas de compte ? Ouvrir une boutique', 'No account? Open a shop'],
  or_as: ['أو ادخل بصفة', 'Ou entrez en tant que', 'Or enter as'],
  trial_note: ['هذا موقع للتجربة. يعمل محلك بكل الخصائص ويُحفظ في هذا المتصفح وحده: لا نسخة منه في مكان آخر، فلا تعتمد عليه في عملك.', 'Site d’essai. Votre boutique a toutes les fonctions et reste dans ce navigateur uniquement : aucune copie ailleurs, ne l’utilisez pas pour votre vrai commerce.', 'This is a trial site. Your shop has every feature and stays in this browser only: there is no copy anywhere else, so do not rely on it for real business.'],
  trial_banner: ['محل للتجربة: محفوظ في هذا المتصفح فقط.', 'Boutique d’essai : enregistrée dans ce navigateur uniquement.', 'Trial shop: saved in this browser only.'],
  preparing: ['نجهّز ميزان في متصفحك، لأول مرة فقط…', 'Préparation de Mizan dans votre navigateur, une seule fois…', 'Getting Mizan ready in your browser, first time only…'],
  point_sell: ['اضغط على السلعة، ثم «كاش» أو «كريدي»', 'Touchez le produit, puis « Espèces » ou « Crédit »', 'Tap the product, then “Cash” or “Credit”'],
  point_credit: ['من عليه؟ وكم؟ وذكّره عبر واتساب', 'Qui doit combien ? Rappel par WhatsApp', 'Who owes what, with a WhatsApp reminder'],
  point_stock: ['ينبهك قبل أن تنفد السلعة', 'Une alerte avant la rupture', 'A warning before goods run out'],
  welcome: ['مبروك المحل! باقي خطوتان', 'Félicitations ! Encore deux étapes', 'Your shop is open! Two steps left'],
  step_account: ['فتحت المحل', 'Boutique ouverte', 'Shop opened'], step_product: ['أضف سلعة', 'Ajoutez un produit', 'Add a product'],
  step_product_note: ['الاسم والسعر والكمية تكفي. أو جرّب بعشر سلع جاهزة وغيّر أسعارها لاحقًا.', 'Nom, prix et quantité suffisent. Ou essayez avec dix produits d’exemple, à modifier plus tard.', 'A name, a price and a quantity are enough. Or try ten sample products and change them later.'],
  step_sale: ['سجّل أول بيع', 'Faites une première vente', 'Make your first sale'], step_sale_note: ['اضغط على السلعة، ثم «كاش».', 'Touchez un produit, puis « Espèces ».', 'Tap a product, then “Cash”.'],
  first_product: ['أضف أول سلعة', 'Ajouter mon premier produit', 'Add my first product'], first_sale: ['ابدأ البيع', 'Commencer à vendre', 'Start selling'],
  use_examples: ['جرّب بسلع جاهزة', 'Essayer avec des exemples', 'Try with samples'], not_empty: ['عندك سلع من قبل', 'Vous avez déjà des produits', 'You already have products'],
  hello: ['أهلًا', 'Bonjour', 'Hello'], today: ['اليوم', 'Aujourd’hui', 'Today'], numbers: ['أرقام المحل', 'Les chiffres', 'The numbers'], more: ['المزيد', 'Plus', 'More'],
  new_product: ['سلعة جديدة', 'Nouveau produit', 'New product'], product_name: ['السلعة', 'Produit', 'Product'], how_many: ['كم عندك منها؟', 'Combien en avez-vous ?', 'How many do you have?'],
  more_options: ['خيارات أخرى (باركود، صنف، TVA)', 'Autres options (code-barres, catégorie, TVA)', 'More options (barcode, category, VAT)'], no_vat: ['بدون', 'Sans', 'None'],
  no_products: ['لا توجد سلع بعد', 'Aucun produit pour l’instant', 'No products yet'], no_result: ['لم نجد', 'Aucun résultat pour', 'Nothing found for'], add_it: ['أضفها الآن', 'L’ajouter maintenant', 'Add it now'],
  ask_owner: ['اطلب من صاحب المحل إضافة السلع', 'Demandez au propriétaire d’ajouter des produits', 'Ask the owner to add products'],
  everything: ['الكل', 'Tout', 'All'], only_left: ['بقي', 'Reste', 'Left:'], out: ['نفدت', 'Épuisé', 'Sold out'], in_stock: ['عندك', 'En stock', 'In stock'],
  app_says: ['المسجّل عندنا:', 'Quantité enregistrée :', 'We have recorded:'], count_help: ['إن كان على الرف أكثر، اكتب العدد الصحيح.', 'S’il y en a plus en rayon, écrivez le bon nombre.', 'If the shelf has more, enter the right number.'],
  count_now: ['كم عندك الآن؟', 'Combien en avez-vous maintenant ?', 'How many do you have now?'], counted: ['عدّ السلعة', 'Comptage', 'Counted'],
  see_cart: ['شاهد السلة', 'Voir le panier', 'View cart'], add_discount: ['+ تخفيض', '+ Remise', '+ Discount'], cash: ['كاش', 'Espèces', 'Cash'],
  payment_step: ['الدفع', 'Paiement', 'Payment'], to_pay: ['المطلوب', 'À payer', 'To pay'], given: ['كم أعطاك الزبون؟', 'Le client vous donne', 'Customer gives you'], exact: ['المبلغ بالضبط', 'Montant exact', 'Exact amount'],
  give_back: ['أرجِع له', 'À rendre', 'Give back'], missing: ['ينقص', 'Il manque', 'Short by'], rest_on_credit: ['سجّل الباقي كريدي', 'Mettre le reste à crédit', 'Put the rest on credit'],
  who: ['من الزبون؟', 'Quel client ?', 'Which customer?'], customer_name: ['اكتب اسمه', 'Son nom', 'Their name'], add_customer: ['زبون جديد:', 'Nouveau client :', 'New customer:'], other: ['تغيير', 'Changer', 'Change'],
  owes_before: ['عليه من قبل', 'Doit déjà', 'Already owes'], paid_now: ['دفع الآن جزءًا؟ (اختياري)', 'Paie une partie ? (facultatif)', 'Paying part now? (optional)'], written_on_credit: ['يُسجَّل عليه', 'Mis à crédit', 'Goes on credit'],
  charge_credit: ['سجّل الكريدي', 'Enregistrer le crédit', 'Save as credit'], new_sale: ['بيع جديد', 'Nouvelle vente', 'New sale'], see_invoice: ['الفاتورة والطباعة', 'Facture et impression', 'Invoice and printing'], unit_price: ['السعر', 'Prix', 'Price'],
  new_customer: ['زبون جديد', 'Nouveau client', 'New customer'], phone_optional: ['الهاتف (اختياري)', 'Téléphone (facultatif)', 'Phone (optional)'], owes_nothing: ['لا شيء عليه', 'Ne doit rien', 'Owes nothing'],
  add_debt: ['أخذ بالكريدي', 'Il a pris à crédit', 'They took on credit'], debt_added: ['إضافة كريدي', 'Crédit ajouté', 'Credit added'], remind: ['ذكّره عبر واتساب', 'Rappeler par WhatsApp', 'Remind on WhatsApp'],
  reminder_text: ['السلام عليكم {name}، تذكير لطيف من {shop}: المبلغ المتبقي هو {amount}. شكرًا.', 'Bonjour {name}, petit rappel de {shop} : il reste {amount} à régler. Merci.', 'Hello {name}, a friendly reminder from {shop}: {amount} is still due. Thank you.'],
  no_customers: ['لا يوجد زبائن بعد', 'Aucun client pour l’instant', 'No customers yet'], no_customers_note: ['أضف من عليه دين في دفترك القديم، أو بِع بالكريدي وسيظهر هنا.', 'Ajoutez ceux de votre ancien carnet, ou vendez à crédit : ils apparaîtront ici.', 'Add people from your old notebook, or sell on credit and they appear here.'],
  paid_full: ['مدفوعة', 'Payée', 'Paid'],
  // errors
  offline: ['لا يوجد اتصال بالخادم', 'Serveur injoignable', 'Cannot reach the server'], server_error: ['حدث خطأ في الخادم', 'Erreur du serveur', 'Server error'],
  invalid_input: ['تحقق من المعلومات التي كتبتها', 'Vérifiez les informations saisies', 'Check what you entered'], wrong_login: ['رقم الهاتف أو كلمة السر خطأ', 'Numéro ou mot de passe incorrect', 'Wrong phone, email or password'],
  too_many_attempts: ['محاولات كثيرة، انتظر 15 دقيقة', 'Trop d’essais, attendez 15 minutes', 'Too many attempts, wait 15 minutes'], email_taken: ['هذا الرقم أو البريد له محل من قبل. اضغط «عندي حساب».', 'Ce numéro a déjà une boutique. Choisissez « J’ai un compte ».', 'This phone or email already has a shop. Choose “I have an account”.'],
  signup_closed: ['التسجيل مغلق', 'Inscriptions fermées', 'Sign-up is closed'], not_signed_in: ['سجّل الدخول من جديد', 'Reconnectez-vous', 'Sign in again'], forbidden: ['ليست لديك صلاحية', 'Accès refusé', 'You do not have access'],
  not_found: ['غير موجود', 'Introuvable', 'Not found'], sku_taken: ['الباركود مستعمل من قبل', 'Code-barres déjà utilisé', 'Barcode already used'], insufficient_stock: ['المخزون لا يكفي', 'Stock insuffisant', 'Not enough stock'],
  product_inactive: ['السلعة معطّلة', 'Produit inactif', 'Product is inactive'], discount_too_big: ['التخفيض أكبر من المجموع', 'Remise supérieure au total', 'Discount is larger than the total'],
  discount_needs_manager: ['البائع لا يتجاوز تخفيض 10%', 'Remise limitée à 10 % pour un caissier', 'Cashiers can discount up to 10%'], paid_too_much: ['المدفوع أكبر من الإجمالي', 'Paiement supérieur au total', 'Paid more than the total'],
  credit_needs_customer: ['اختر زبونًا للبيع بالكريدي', 'Choisissez un client pour le crédit', 'Pick a customer to sell on credit'], already_refunded: ['الفاتورة مُرجعة من قبل', 'Déjà remboursée', 'Already refunded'],
  payment_exceeds_debt: ['المبلغ أكبر من الدين', 'Montant supérieur à la dette', 'Amount is more than the debt'], cannot_edit_self: ['لا يمكنك تعديل حسابك', 'Impossible de modifier votre compte', 'You cannot edit your own account'],
} satisfies Record<string, [string, string, string]>;

export type Key = keyof typeof WORDS;
const LOCALE: Record<Lang, string> = { ar: 'ar-DZ-u-nu-latn', fr: 'fr-DZ', en: 'en-GB' };

export function translator(lang: Lang) {
  const at = (Object.keys(LANGS) as Lang[]).indexOf(lang);
  const locale = LOCALE[lang];
  const unit = lang === 'ar' ? 'دج' : 'DA';
  const number = (n: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
  return {
    lang,
    t: (key: string) => (WORDS as Record<string, string[]>)[key]?.[at] ?? key,
    number,
    money: (cents: number) => `${new Intl.NumberFormat(locale, { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100)} ${unit}`,
    short: (cents: number) => new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100),
    time: (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)),
    day: (value: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(`${value}T12:00`)),
  };
}

export const I18n = createContext(translator('ar'));
export const useI18n = () => useContext(I18n);
