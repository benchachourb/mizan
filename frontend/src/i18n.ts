import { createContext, useContext } from 'react';

export type Lang = 'ar' | 'fr' | 'en';
export const LANGS: Record<Lang, string> = { ar: 'العربية', fr: 'Français', en: 'English' };

// key: [Arabic, French, English]
const WORDS = {
  tagline: ['محلك كله في شاشة واحدة', 'Votre commerce sur un seul écran', 'Your whole shop on one screen'],
  pitch: ['البيع والمخزون والكريدي والأرباح، بدون دفاتر.', 'Ventes, stock, crédits et bénéfices, sans carnets.', 'Sales, stock, customer credit and profit, without notebooks.'],
  sign_in: ['دخول', 'Se connecter', 'Sign in'], sign_up: ['إنشاء محل', 'Créer un commerce', 'Create a shop'],
  try_demo: ['جرّب ميزان بنقرة واحدة', 'Essayer en un clic', 'Try it in one click'],
  demo_note: ['محل تجريبي عام ببيانات مولّدة. تُمحى تعديلاتك تلقائيًا، فلا تكتب معلومات حقيقية.', 'Démo publique avec des données générées. Vos modifications sont effacées automatiquement : n’écrivez rien de réel.', 'A public demo with generated data. Changes are erased automatically, so do not enter real information.'],
  demo_readonly: ['غير متاح في النسخة التجريبية', 'Indisponible dans la démo', 'Not available in the demo'],
  sign_out: ['خروج', 'Se déconnecter', 'Sign out'], email: ['البريد الإلكتروني', 'E-mail', 'Email'],
  password: ['كلمة السر', 'Mot de passe', 'Password'], your_name: ['اسمك', 'Votre nom', 'Your name'],
  shop_name: ['اسم المحل', 'Nom du commerce', 'Shop name'], language: ['اللغة', 'Langue', 'Language'],
  dashboard: ['لوحة القيادة', 'Tableau de bord', 'Dashboard'], pos: ['نقطة البيع', 'Caisse', 'Point of sale'],
  sales: ['المبيعات', 'Ventes', 'Sales'], products: ['السلع', 'Produits', 'Products'],
  purchases: ['المشتريات', 'Achats', 'Purchases'], customers: ['الزبائن', 'Clients', 'Customers'],
  settings: ['الإدارة', 'Gestion', 'Admin'], menu: ['القائمة', 'Menu', 'Menu'], theme: ['المظهر', 'Thème', 'Theme'],
  owner: ['مالك', 'Propriétaire', 'Owner'], manager: ['مسيّر', 'Gérant', 'Manager'], cashier: ['بائع', 'Caissier', 'Cashier'],
  days: ['يوم', 'jours', 'days'], revenue: ['المداخيل', 'Chiffre d’affaires', 'Revenue'],
  profit: ['الربح الخام', 'Marge brute', 'Gross profit'], invoices: ['عدد الفواتير', 'Factures', 'Invoices'],
  basket: ['متوسط الفاتورة', 'Panier moyen', 'Average sale'], debt: ['ديون الزبائن', 'Crédits clients', 'Customer debt'],
  stock_value: ['قيمة المخزون', 'Valeur du stock', 'Stock value'], vs_previous: ['مقارنة بالفترة السابقة', 'vs période précédente', 'vs previous period'],
  daily: ['المداخيل والأرباح يوميًا', 'Chiffre d’affaires et marge par jour', 'Revenue and profit by day'],
  best: ['أكثر السلع مبيعًا', 'Meilleures ventes', 'Best sellers'], categories: ['المبيعات حسب الصنف', 'Ventes par catégorie', 'Sales by category'],
  before_discount: ['قبل التخفيضات', 'Avant remises', 'Before discounts'],
  restock: ['سلع يجب طلبها', 'À réapprovisionner', 'Time to reorder'], days_left: ['تنفد بعد', 'Rupture dans', 'Runs out in'],
  order: ['الكمية المقترحة', 'Quantité suggérée', 'Suggested order'],
  restock_note: ['الحساب على معدل مبيعات آخر 28 يومًا، والاقتراح يكفي 14 يومًا.', 'Selon les ventes des 28 derniers jours, pour couvrir 14 jours.', 'Based on the last 28 days of sales, to cover 14 days.'],
  show_table: ['عرض الجدول', 'Voir le tableau', 'Show table'], show_chart: ['عرض الرسم', 'Voir le graphique', 'Show chart'],
  search_products: ['ابحث أو امسح الباركود…', 'Rechercher ou scanner…', 'Search or scan a barcode…'], search: ['بحث…', 'Rechercher…', 'Search…'],
  cart: ['السلة', 'Panier', 'Cart'], empty_cart: ['اختر سلعة للبدء', 'Choisissez un produit', 'Pick a product to start'],
  subtotal: ['المجموع', 'Sous-total', 'Subtotal'], discount: ['التخفيض', 'Remise', 'Discount'], total: ['الإجمالي', 'Total', 'Total'],
  tax: ['منها TVA', 'Dont TVA', 'Including VAT'], paid: ['المدفوع', 'Payé', 'Paid'], left: ['الباقي (كريدي)', 'Reste (crédit)', 'Remaining (credit)'],
  settled: ['مدفوعة', 'Payée', 'Paid'],
  walk_in: ['زبون عابر', 'Client de passage', 'Walk-in customer'], customer: ['الزبون', 'Client', 'Customer'],
  charge: ['تأكيد البيع', 'Encaisser', 'Complete sale'], retry: ['إعادة المحاولة', 'Réessayer', 'Try again'],
  uncertain: ['انقطع الاتصال. أعد المحاولة: لن يُسجَّل البيع مرتين.', 'Connexion perdue. Réessayez : la vente ne sera pas comptée deux fois.', 'Connection lost. Try again: the sale will not be counted twice.'],
  sale_done: ['تم البيع', 'Vente enregistrée', 'Sale completed'], invoice: ['فاتورة', 'Facture', 'Invoice'], print: ['طباعة', 'Imprimer', 'Print'],
  refund: ['إرجاع', 'Rembourser', 'Refund'], refunded: ['مُرجعة', 'Remboursée', 'Refunded'], credit: ['كريدي', 'Crédit', 'Credit'],
  confirm_refund: ['سترجع السلع إلى المخزون ويُلغى الكريدي. هل تؤكد الإرجاع؟', 'Les produits reviennent en stock et le crédit est annulé. Confirmer ?', 'Items go back to stock and the credit is cancelled. Refund this sale?'],
  from: ['من', 'Du', 'From'], to: ['إلى', 'Au', 'To'], export: ['تصدير CSV', 'Exporter CSV', 'Export CSV'],
  date: ['التاريخ', 'Date', 'Date'], seller: ['البائع', 'Vendeur', 'Seller'], status: ['الحالة', 'État', 'Status'],
  add: ['إضافة', 'Ajouter', 'Add'], edit: ['تعديل', 'Modifier', 'Edit'], save: ['حفظ', 'Enregistrer', 'Save'], close: ['إغلاق', 'Fermer', 'Close'], remove: ['حذف', 'Retirer', 'Remove'],
  name: ['الاسم', 'Nom', 'Name'], sku: ['الباركود', 'Code-barres', 'Barcode'], category: ['الصنف', 'Catégorie', 'Category'],
  cost: ['التكلفة (HT)', 'Coût (HT)', 'Cost (excl. VAT)'], price: ['سعر البيع (TTC)', 'Prix (TTC)', 'Price (incl. VAT)'], vat: ['TVA', 'TVA', 'VAT'],
  stock: ['المخزون', 'Stock', 'Stock'], min_stock: ['حد التنبيه', 'Seuil d’alerte', 'Alert level'], active: ['مفعّل', 'Actif', 'Active'], inactive: ['معطّل', 'Inactif', 'Inactive'],
  low_only: ['المخزون المنخفض فقط', 'Stock bas seulement', 'Low stock only'], show_inactive: ['إظهار المعطّلة', 'Afficher les inactifs', 'Show inactive'],
  history: ['السجل', 'Historique', 'History'], adjust: ['تصحيح المخزون', 'Corriger le stock', 'Adjust stock'], change: ['التغيير (+/−)', 'Variation (+/−)', 'Change (+/−)'],
  note: ['ملاحظة', 'Note', 'Note'], qty: ['الكمية', 'Quantité', 'Quantity'], balance: ['الرصيد', 'Solde', 'Balance'], type: ['النوع', 'Type', 'Type'],
  supplier: ['المورّد', 'Fournisseur', 'Supplier'], new_purchase: ['شراء جديد', 'Nouvel achat', 'New purchase'], unit_cost: ['سعر الوحدة', 'Coût unitaire', 'Unit cost'], items: ['السلع', 'Articles', 'Items'],
  phone: ['الهاتف', 'Téléphone', 'Phone'], owes: ['عليه', 'Doit', 'Owes'], pay: ['تسديد', 'Encaisser un paiement', 'Record payment'], amount: ['المبلغ', 'Montant', 'Amount'],
  shop: ['معلومات المحل', 'Informations du commerce', 'Shop details'], address: ['العنوان', 'Adresse', 'Address'], tax_id: ['الرقم الجبائي', 'NIF', 'Tax ID'],
  team: ['الفريق', 'Équipe', 'Team'], role: ['الدور', 'Rôle', 'Role'], audit: ['سجل العمليات', 'Journal d’activité', 'Activity log'], action: ['العملية', 'Action', 'Action'],
  saved: ['تم الحفظ', 'Enregistré', 'Saved'], loading: ['جارٍ التحميل…', 'Chargement…', 'Loading…'], nothing: ['لا يوجد شيء بعد', 'Rien pour le moment', 'Nothing here yet'],
  next: ['التالي', 'Suivant', 'Next'], previous: ['السابق', 'Précédent', 'Previous'],
  sale: ['بيع', 'Vente', 'Sale'], purchase: ['شراء', 'Achat', 'Purchase'], payment: ['تسديد', 'Paiement', 'Payment'],
  product_added: ['إضافة سلعة', 'Produit ajouté', 'Product added'], price_changed: ['تغيير سعر', 'Prix modifié', 'Price changed'], stock_adjusted: ['تصحيح مخزون', 'Stock corrigé', 'Stock adjusted'],
  member_added: ['إضافة عضو', 'Membre ajouté', 'Member added'], member_edited: ['تعديل عضو', 'Membre modifié', 'Member edited'], shop_edited: ['تعديل المحل', 'Commerce modifié', 'Shop edited'],
  // errors
  offline: ['لا يوجد اتصال بالخادم', 'Serveur injoignable', 'Cannot reach the server'], server_error: ['حدث خطأ في الخادم', 'Erreur du serveur', 'Server error'],
  invalid_input: ['تحقق من المعلومات المدخلة', 'Vérifiez les informations saisies', 'Check what you entered'], wrong_login: ['البريد أو كلمة السر خطأ', 'E-mail ou mot de passe incorrect', 'Wrong email or password'],
  too_many_attempts: ['محاولات كثيرة، انتظر 15 دقيقة', 'Trop d’essais, attendez 15 minutes', 'Too many attempts, wait 15 minutes'], email_taken: ['البريد مستعمل من قبل', 'E-mail déjà utilisé', 'Email already used'],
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
