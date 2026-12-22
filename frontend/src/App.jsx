import React, { useEffect, useRef, useState } from 'react';
import { supabase, hasSupabase } from './supabaseClient';
import FinancialManagement from './FinancialManagement.jsx';
import BusinessIntelligence from './BusinessIntelligence.jsx';
import DocumentArchive from './DocumentArchive.jsx';
import PropertyDocumentVault from './PropertyDocumentVault.jsx';
import PropertyPassport from './PropertyPassport.jsx';
import PropertyOperations from './PropertyOperations.jsx';
import FormerTenantPortal from './FormerTenantPortal.jsx';
import FormerTenantRequests from './FormerTenantRequests.jsx';
import TenantHandoverPortal from './TenantHandoverPortal.jsx';
import ApprovalRequests from './ApprovalRequests.jsx';
import ManagerDailyPlanner from './ManagerDailyPlanner.jsx';
import PropertyInspections from './PropertyInspections.jsx';
import MaintenancePerformanceTracker from './MaintenancePerformanceTracker.jsx';
import OccupancyVacancyManagement from './OccupancyVacancyManagement.jsx';
import DocumentBrandingSettings from './DocumentBrandingSettings.jsx';
import ManagerStampSettings from './ManagerStampSettings.jsx';
import QRCode from 'qrcode';
import LeaseSigning from './LeaseSigning.jsx';
import LeaseDocumentEditor from './LeaseDocumentEditor.jsx';
import TenantQrShare from './TenantQrShare.jsx';
import { LEASE_AGREEMENT_CLAUSES, LEASE_RENEWAL_STATEMENT, getLeaseAdditionalNotes, isLeaseRenewal } from '../../shared/leaseAgreementClauses.js';

const shareViaWhatsApp = (message, phone = '') => {
  const reviewedMessage = window.prompt('Review or edit this WhatsApp message before continuing:', String(message || ''));
  if (reviewedMessage === null) return;
  const digits = String(phone || '').trim().startsWith('+')
    ? String(phone).replace(/\D/g, '')
    : '';
  const recipient = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  window.open(`${recipient}?text=${encodeURIComponent(reviewedMessage)}`, '_blank', 'noopener,noreferrer');
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatDateTime = (value) => {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};


const todayIso = () => new Date().toISOString().slice(0, 10);

const emptyUnitForm = {
  unitNumber: '',
  floor: '1',
  bedrooms: '2',
  bathrooms: '2',
  rent: '',
  status: 'occupied',
  occupancy: 'Occupied',
};

const emptyTenantForm = {
  name: '',
  email: '',
  phone: '',
  unitId: '',
  unitNumber: '',
  moveInDate: '',
  status: 'Active',
};

const emptyLeaseForm = {
  tenantId: '',
  unitId: '',
  unitNumber: '',
  startDate: todayIso(),
  endDate: '',
  monthlyRent: '',
  securityDeposit: '',
  status: 'Active',
  language: 'en',
  notes: '',
  notesTranslations: {},
  agreementClauses: LEASE_AGREEMENT_CLAUSES.map((clause) => ({ ...clause })),
};

const emptyPaymentForm = {
  tenantId: '',
  unitId: '',
  unitNumber: '',
  amount: '',
  paidAmount: '',
  dueDate: new Date().toISOString().slice(0, 10),
  paidDate: '',
  status: 'Outstanding',
  method: 'Cash',
  notes: '',
};

const emptyMaintenanceForm = {
  unitNumber: '',
  title: '',
  description: '',
  priority: 'Medium',
  status: 'Pending',
  assignedTechnician: '',
  requestDate: todayIso(),
  dueDate: '',
  completionDate: '',
  reminderAt: '',
  notes: '',
};

const qrLanguageOptions = ['en', 'so', 'ar'];

const qrTranslations = {
  en: {
    residentPortal: "RESIDENT PORTAL",
    welcomeHome: "Welcome home",
    servicesSubtitle: "Your apartment services, all in one place.",
    yourApartment: "YOUR APARTMENT",
    active: "ACTIVE",
    securePortal: "Secure portal",
    tenantAccess: "Tenant access",
    whatNeed: "WHAT DO YOU NEED?",
    apartmentServices: "Apartment services",
    serviceCount: "05 SERVICES",
    quickReminder: "A quick reminder",
    paymentReminder: "Payment notifications are reviewed by property management before being verified.",
    tenantProfile: "Tenant profile",
    profilePhotoAlt: "Tenant profile photo",
    noPhoto: "No profile photo",
    servicesNav: "Services",
    homeNav: "Home",
    leaseNav: "Lease",
    reviewSignLease: "Review & Sign Lease",
    leaseDescription: "Review your agreement or continue to the signing process.",
    reviewLease: "Review Lease",
    reviewLeaseDescription: "Read the agreement and its clauses",
    signLease: "Sign Lease",
    signLeaseDescription: "Continue to the signing process",
    maintenanceDescription: "Report a repair or an issue in your apartment.",
    maintenanceTag: "Photo · Video · Voice",
    paymentDescription: "Let management know about a payment you have made.",
    paymentTag: "Manager review required",
    moveOutDescriptionCard: "Send your requested move-out date to management.",
    moveOutTag: "Request only",
    handoverDescription: "View your available handover records and property history.",
    handoverTag: "Records",
    backToHome: "Back to services",
    languageLabel: 'Language',
    languageEnglish: 'English',
    languageSomali: 'Somali',
    languageArabic: 'Arabic',
    addToHomeTitle: 'Add Unit {unitNumber} to your Home Screen',
    addToHomeIos: 'On iPhone or iPad: tap Share in Safari, then choose Add to Home Screen while this Unit page is open.',
    addToHomeAndroid: 'On Android: use the Install button when it appears, or open the browser menu and choose Install app or Add to Home screen.',
    installApp: 'Install Unit {unitNumber}',
    unitLabel: 'Unit',
    welcome: 'Welcome to Riiroow apartment services for Unit {unitNumber}.',
    maintenance: 'Maintenance',
    paymentNotification: 'Payment Notification',
    moveOutRequest: 'Move-out Request',
    handoverRecords: 'Handover & Property History',
    backToServices: 'Back to Services',
    verifiedMessage: 'Tenant identity verified. You can now access the available tenant services; private payment and lease records remain protected.',
    verificationTitle: 'Tenant Verification',
    tenantIdLabel: 'Tenant ID',
    tenantIdHint: 'Enter the Tenant ID provided by property management.',
    pinLabel: 'Tenant PIN',
    verifyPin: 'Verify identity',
    pinHint: 'Your Tenant ID identifies your tenancy. Your PIN confirms access.',
    maintenanceSuccessTitle: 'Submitted Successfully!',
    maintenanceSuccessMessage: 'Your maintenance request for Unit {unitNumber} has been submitted. The management team can now review it.',
    paymentSuccessTitle: 'Payment Notification Submitted Successfully!',
    paymentSuccessMessage: 'Your payment notification has been sent to the property manager for review.',
    paymentSuccessNote: 'This is a notification, not a receipt or confirmation that the payment has been recorded.',
    notifyPaymentTitle: 'Notify Manager of a Payment',
    notifyPaymentDescription: 'Tell the manager about a payment you have made. The manager must review it before it is treated as verified.',
    amountPaid: 'Amount paid',
    paymentMethod: 'Payment method',
    transactionReference: 'Transaction reference',
    optional: '(optional)',
    submitting: 'Submitting...',
    notifyManager: 'Notify Manager',
    moveOutSuccessTitle: 'Move-out Request Submitted Successfully!',
    moveOutSuccessMessage: 'Your requested move-out date has been sent to the property manager for review.',
    moveOutSuccessNote: 'Submitting a request does not terminate your lease. The manager must review your request.',
    moveOutTitle: 'Request to Move Out',
    moveOutDescription: 'Choose your requested move-out date. Your lease remains active unless it is separately terminated.',
    requestedMoveOutDate: 'Requested move-out date',
    reason: 'Reason',
    submitMoveOutRequest: 'Submit Move-out Request',
    maintenanceTitle: 'Report a maintenance problem',
    problemLabel: 'What is the problem?',
    exampleProblem: 'Example: Water leak',
    detailsLabel: 'Details',
    descriptionPlaceholder: 'Describe what is happening...',
    priority: 'Priority',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    emergency: 'Emergency',
    voiceReport: 'Voice report',
    recordVoice: 'Record Voice',
    recordAgain: 'Record Again',
    stopRecording: 'Stop Recording',
    discardRecording: 'Discard Recording',
    voiceRecordingUnsupported: 'Voice recording is not supported by this browser.',
    voiceRecordingFailed: 'Unable to record the voice report.',
    microphonePermissionDenied: 'Microphone permission was denied. Please allow microphone access and try again.',
    microphoneUnavailable: 'Unable to access the microphone.',
    photo: 'Photo',
    video: 'Video',
    submitRequest: 'Submit Request',
    genericFallback: 'Unable to complete this request. Please try again.',
    localeName: 'English',
    pinErrorEnter: 'Enter your tenant PIN.',
    pinRequired: 'Verify your tenant PIN before submitting a maintenance request.',
    maintenanceValidation: 'Describe the problem or attach a voice recording, photo, or video.',
    paymentPinRequired: 'Verify your tenant PIN before submitting.',
    paymentAmountInvalid: 'Enter a valid payment amount greater than zero.',
    paymentSecureUnavailable: 'Secure submission is unavailable in this browser. Please try a current browser.',
    moveOutPinRequired: 'Verify your tenant PIN before submitting.',
    moveOutDateRequired: 'Choose your requested move-out date.',
    paymentMethodMobile: 'Mobile Money',
    paymentMethodBank: 'Bank Transfer',
    paymentMethodCash: 'Cash',
    paymentMethodOther: 'Other',
    tenantIdAria: 'Six-digit Tenant ID',
  },
  so: {
    residentPortal: "BOGGA KIRAYSTAHA",
    welcomeHome: "Ku soo dhawoow gurigaaga",
    servicesSubtitle: "Adeegyada gurigaaga hal meel ayay ku wada jiraan.",
    yourApartment: "GURIGAAGA",
    active: "FIRFIRCOON",
    securePortal: "Bog ammaan ah",
    tenantAccess: "Gelitaanka kiraystaha",
    whatNeed: "MAXAAD U BAAHAN TAHAY?",
    apartmentServices: "Adeegyada guriga",
    serviceCount: "5 ADEEG",
    quickReminder: "Xusuusin muhiim ah",
    paymentReminder: "Ogeysiisyada lacag-bixinta waxaa dib u eegaya maamulka ka hor inta aan la xaqiijin.",
    tenantProfile: "Astaanta kiraystaha",
    profilePhotoAlt: "Sawirka astaanta kiraystaha",
    noPhoto: "Sawir astaan lama hayo",
    servicesNav: "Adeegyada",
    homeNav: "Bogga hore",
    leaseNav: "Heshiiska",
    reviewSignLease: "Dib u eeg oo saxiix heshiiska",
    leaseDescription: "Dib u eeg heshiiskaaga ama sii wad habka saxiixa.",
    reviewLease: "Dib u eeg heshiiska",
    reviewLeaseDescription: "Akhri heshiiska iyo qodobadiisa",
    signLease: "Saxiix heshiiska",
    signLeaseDescription: "Sii wad habka saxiixa",
    maintenanceDescription: "Soo sheeg cilad ama wax u baahan dayactir gurigaaga.",
    maintenanceTag: "Sawir · Muuqaal · Cod",
    paymentDescription: "Maamulka ogeysii lacag aad bixisay.",
    paymentTag: "Maamulaha ayaa dib u eegaya",
    moveOutDescriptionCard: "Maamulka u dir taariikhda aad codsanayso inaad ka guurto.",
    moveOutTag: "Codsi keliya",
    handoverDescription: "Eeg diiwaannada wareejinta iyo taariikhda gurigaaga.",
    handoverTag: "Diiwaanno",
    backToHome: "Ku laabo adeegyada",
    languageLabel: 'Luqadda',
    languageEnglish: 'Ingiriis',
    languageSomali: 'Soomaaliga',
    languageArabic: 'Carabi',
    addToHomeTitle: 'Ku dar Unugga {unitNumber} shaashadda hore',
    addToHomeIos: 'iPhone ama iPad: Safari ka taabo Share, kadib dooro Add to Home Screen adigoo boggan Unugga ku jira.',
    addToHomeAndroid: 'Android: isticmaal badhanka Rakib marka uu soo baxo, ama menu-ga biraawsarka ka dooro Install app ama Add to Home screen.',
    installApp: 'Rakib Unugga {unitNumber}',
    unitLabel: 'Unug',
    welcome: 'Ku soo dhawoow adeegyada guryaha Riiroow ee Unugga {unitNumber}.',
    maintenance: 'Dayactirka',
    paymentNotification: 'Ogaysiis Lacag',
    moveOutRequest: 'Codsiga Ka Bixitaan',
    handoverRecords: 'Diiwaanka Wareejinta iyo Taariikhda Guriga',
    backToServices: 'Ku Laabo Adeegyada',
    verifiedMessage: 'Aqoonsiga kiraystaha waa la xaqiijiyey. Hadda waxaad geli kartaa adeegyada kiraystaha; diiwaannada lacag-bixinta iyo heshiiska gaarka ah weli waa la ilaaliyey.',
    verificationTitle: 'Xaqiijinta Kiraystaha',
    tenantIdLabel: 'Aqoonsiga Kiraystaha',
    tenantIdHint: 'Geli aqoonsiga kiraystaha ee maamulka ku siiyey.',
    pinLabel: 'PIN-ka Kiraystaha',
    verifyPin: 'Xaqiiji aqoonsiga',
    pinHint: 'Aqoonsiga kiraystuhu wuxuu tilmaamayaa heshiiskaaga; PIN-kuna wuxuu xaqiijiyaa gelitaanka.',
    maintenanceSuccessTitle: 'Si guul leh baa loo gudbiyey!',
    maintenanceSuccessMessage: 'Codsigaaga dayactirka ee Unug {unitNumber} waa la gudbiyey. Kooxda maareynta waxay hadda dib u eegi doontaa.',
    paymentSuccessTitle: 'Ogeysiiska lacagta ayaa si guul leh loo gudbiyey!',
    paymentSuccessMessage: 'Ogeysiiska lacagtaada ayaa loo diray maareeyaha guryaha si dib loo eeggo.',
    paymentSuccessNote: 'Tani waa ogeysiis, ma aha rasiid ama xaqiijin ah in lacagta la duubay.',
    notifyPaymentTitle: 'U ogeysiiso Maareeyaha Lacag',
    notifyPaymentDescription: 'U sheeg maareeyaha lacag aad bixisay. Maareeyuhu waa inuu dib u eegaa ka hor intaan loo tixgelin xaqiijin.',
    amountPaid: 'Lacagta la bixiyay',
    paymentMethod: 'Habka lacag-bixinta',
    transactionReference: 'Tixraaca ganacsiga',
    optional: '(ikhtiyaar)',
    submitting: 'La soo gudbinayaa...',
    notifyManager: 'U Ogeysiiso Maareeyaha',
    moveOutSuccessTitle: 'Codsiga ka bixitaan ayaa si guul leh loo gudbiyey!',
    moveOutSuccessMessage: 'Taariikhda ka bixitaan ee aad codsatay ayaa loo diray maareeyaha guryaha si dib loo eeggo.',
    moveOutSuccessNote: 'Codsiga gudbinta ma joojiyo kiraysigaaga. Maareeyuhu waa inuu dib u eegaa codsigaaga.',
    moveOutTitle: 'Codsiga Ka Bixitaan',
    moveOutDescription: 'Dooro taariikhda aad rabto inaad ka bixisid. Kireysigaagu wali wuu firfircoon yahay illaa haddii si gaar ah loo joojiyo.',
    requestedMoveOutDate: 'Taariikhda la codsaday ee ka bixitaan',
    reason: 'Sababta',
    submitMoveOutRequest: 'Gudbi Codsiga Ka Bixitaan',
    maintenanceTitle: 'Warbixin ka bixi dhibaato dayactir',
    problemLabel: 'Waa maxay dhibaatada?',
    exampleProblem: 'Tusaale: Dhibaatada biyaha',
    detailsLabel: 'Faahfaahinta',
    descriptionPlaceholder: 'Sharax waxa dhacay...',
    priority: 'Mudnaanta',
    low: 'Hoose',
    medium: 'Dhexdhexaad',
    high: 'Weyn',
    emergency: 'Degdeg',
    voiceReport: 'Warbixinta codka',
    recordVoice: 'Duub Cod',
    recordAgain: 'Dib u Duub',
    stopRecording: 'Jooji Duubista',
    discardRecording: 'Tirtir Duubista',
    voiceRecordingUnsupported: 'Duubista codka lagama taageero biraawsarkan.',
    voiceRecordingFailed: 'Lama duubi karo warbixinta codka.',
    microphonePermissionDenied: 'Ogolaanshaha makarafoonka waa la diiday. Fadlan oggolow isticmaalka makarafoonka oo mar kale isku day.',
    microphoneUnavailable: 'Lama heli karo makarafoonka.',
    photo: 'Sawir',
    video: 'Video',
    submitRequest: 'Gudbi Codsiga',
    genericFallback: 'Ma awoodin in la dhamaystiro codsigan. Fadlan mar kale isku day.',
    localeName: 'Soomaali',
    pinErrorEnter: 'Gali PIN-gaaga kiraystaha.',
    pinRequired: 'Xaqiiji PIN-ga kiraystaha ka hor intaadan gudbin dayactirka.',
    maintenanceValidation: 'Sharax dhibaatada ama ku dar qoraal cod, sawir, ama video.',
    paymentPinRequired: 'Xaqiiji PIN-ga kiraystaha ka hor intaadan gudbin.',
    paymentAmountInvalid: 'Gali lacag sax ah oo ka weyn eber.',
    paymentSecureUnavailable: 'Gudbinta amniga ma diyaar garoayso browser-kan. Fadlan isticmaal browser cusub.',
    moveOutPinRequired: 'Xaqiiji PIN-ga kiraystaha ka hor intaadan gudbin.',
    moveOutDateRequired: 'Dooro taariikhda ka bixitaan ee la codsaday.',
    paymentMethodMobile: 'Mobile Money',
    paymentMethodBank: 'Wareejinta Bangiga',
    paymentMethodCash: 'Lacag Cad',
    paymentMethodOther: 'Kale',
    tenantIdAria: 'Aqoonsiga kiraystaha oo lix lambar ah',
  },
  ar: {
    residentPortal: "بوابة السكان",
    welcomeHome: "مرحبًا بعودتك إلى منزلك",
    servicesSubtitle: "خدمات شقتك كلها في مكان واحد.",
    yourApartment: "شقتك",
    active: "نشطة",
    securePortal: "بوابة آمنة",
    tenantAccess: "دخول المستأجر",
    whatNeed: "ما الذي تحتاج إليه؟",
    apartmentServices: "خدمات الشقة",
    serviceCount: "٥ خدمات",
    quickReminder: "تذكير سريع",
    paymentReminder: "تراجع إدارة العقار إشعارات الدفع قبل اعتمادها.",
    tenantProfile: "ملف المستأجر",
    profilePhotoAlt: "الصورة الشخصية للمستأجر",
    noPhoto: "لا توجد صورة شخصية",
    servicesNav: "الخدمات",
    homeNav: "الرئيسية",
    leaseNav: "عقد الإيجار",
    reviewSignLease: "مراجعة عقد الإيجار وتوقيعه",
    leaseDescription: "راجع اتفاقيتك أو تابع إلى عملية التوقيع.",
    reviewLease: "مراجعة العقد",
    reviewLeaseDescription: "اقرأ الاتفاقية وبنودها",
    signLease: "توقيع العقد",
    signLeaseDescription: "المتابعة إلى عملية التوقيع",
    maintenanceDescription: "أبلغ عن إصلاح أو مشكلة في شقتك.",
    maintenanceTag: "صورة · فيديو · صوت",
    paymentDescription: "أبلغ الإدارة عن دفعة قمت بها.",
    paymentTag: "تتطلب مراجعة الإدارة",
    moveOutDescriptionCard: "أرسل إلى الإدارة تاريخ المغادرة الذي تطلبه.",
    moveOutTag: "طلب فقط",
    handoverDescription: "اطلع على سجلات التسليم وسجل العقار المتاحة لك.",
    handoverTag: "السجلات",
    backToHome: "العودة إلى الخدمات",
    languageLabel: 'اللغة',
    languageEnglish: 'الإنجليزية',
    languageSomali: 'الصومالية',
    languageArabic: 'العربية',
    addToHomeTitle: 'إضافة الوحدة {unitNumber} إلى الشاشة الرئيسية',
    addToHomeIos: 'على iPhone أو iPad: اضغط على مشاركة في Safari ثم اختر إضافة إلى الشاشة الرئيسية أثناء فتح صفحة هذه الوحدة.',
    addToHomeAndroid: 'على Android: استخدم زر التثبيت عند ظهوره، أو افتح قائمة المتصفح واختر تثبيت التطبيق أو الإضافة إلى الشاشة الرئيسية.',
    installApp: 'تثبيت الوحدة {unitNumber}',
    unitLabel: 'الوحدة',
    welcome: 'مرحبًا بك في خدمات ريرو للأبنية الخاصة بوحدة {unitNumber}.',
    maintenance: 'الصيانة',
    paymentNotification: 'إشعار الدفع',
    moveOutRequest: 'طلب الخروج',
    handoverRecords: 'سجل تسليم الشقة وتاريخها',
    backToServices: 'العودة إلى الخدمات',
    verifiedMessage: 'تم التحقق من هوية المستأجر. يمكنك الآن الوصول إلى خدمات المستأجر المتاحة، مع بقاء سجلات الدفع وعقد الإيجار الخاصة محمية.',
    verificationTitle: 'التحقق من هوية المستأجر',
    tenantIdLabel: 'معرّف المستأجر',
    tenantIdHint: 'أدخل معرّف المستأجر الذي قدمته لك الإدارة.',
    pinLabel: 'الرقم السري للمستأجر',
    verifyPin: 'تحقق من الهوية',
    pinHint: 'يحدد معرّف المستأجر عقدك، ويؤكد الرقم السري صلاحية الدخول.',
    maintenanceSuccessTitle: 'تم الإرسال بنجاح!',
    maintenanceSuccessMessage: 'تم إرسال طلب الصيانة الخاص بوحدة {unitNumber}. يمكن لفريق الإدارة الآن مراجعته.',
    paymentSuccessTitle: 'تم إرسال إشعار الدفع بنجاح!',
    paymentSuccessMessage: 'تم إرسال إشعار الدفع إلى مدير العقار للمراجعة.',
    paymentSuccessNote: 'هذا إشعار فقط، وليس إيصالًا أو تأكيدًا بأنه تم تسجيل الدفع.',
    notifyPaymentTitle: 'إشعار مدير العقار بالدفع',
    notifyPaymentDescription: 'أخبر المدير عن الدفعة التي قمت بها. يجب على المدير مراجعتها قبل اعتبارها مؤكدة.',
    amountPaid: 'المبلغ المدفوع',
    paymentMethod: 'طريقة الدفع',
    transactionReference: 'مرجع المعاملة',
    optional: '(اختياري)',
    submitting: 'جارٍ الإرسال...',
    notifyManager: 'إشعار المدير',
    moveOutSuccessTitle: 'تم إرسال طلب الخروج بنجاح!',
    moveOutSuccessMessage: 'تم إرسال تاريخ الخروج المطلوب إلى مدير العقار للمراجعة.',
    moveOutSuccessNote: 'إرسال الطلب لا يوقف عقد الإيجار. يجب على المدير مراجعة طلبك.',
    moveOutTitle: 'طلب الخروج',
    moveOutDescription: 'اختر تاريخ الخروج المطلوب. يبقى عقد الإيجار نشطًا ما لم يتم إنهاؤه بشكل منفصل.',
    requestedMoveOutDate: 'تاريخ الخروج المطلوب',
    reason: 'السبب',
    submitMoveOutRequest: 'إرسال طلب الخروج',
    maintenanceTitle: 'الإبلاغ عن مشكلة صيانة',
    problemLabel: 'ما هي المشكلة؟',
    exampleProblem: 'مثال: تسرب المياه',
    detailsLabel: 'التفاصيل',
    descriptionPlaceholder: 'صف ما يحدث...',
    priority: 'الأولوية',
    low: 'منخفض',
    medium: 'متوسط',
    high: 'عالي',
    emergency: 'طارئ',
    voiceReport: 'تقرير صوتي',
    recordVoice: 'تسجيل الصوت',
    recordAgain: 'تسجيل مرة أخرى',
    stopRecording: 'إيقاف التسجيل',
    discardRecording: 'إلغاء التسجيل',
    voiceRecordingUnsupported: 'هذا المتصفح لا يدعم تسجيل الصوت.',
    voiceRecordingFailed: 'تعذّر تسجيل البلاغ الصوتي.',
    microphonePermissionDenied: 'تم رفض إذن استخدام الميكروفون. يُرجى السماح بالوصول إلى الميكروفون ثم المحاولة مرة أخرى.',
    microphoneUnavailable: 'تعذّر الوصول إلى الميكروفون.',
    photo: 'صورة',
    video: 'فيديو',
    submitRequest: 'إرسال الطلب',
    genericFallback: 'تعذر إكمال هذا الطلب. يُرجى المحاولة مرة أخرى.',
    localeName: 'العربية',
    pinErrorEnter: 'أدخل PIN المستأجر.',
    pinRequired: 'تحقق من PIN المستأجر قبل إرسال طلب الصيانة.',
    maintenanceValidation: 'صف المشكلة أو أرفق تسجيلًا صوتيًا أو صورة أو فيديو.',
    paymentPinRequired: 'تحقق من PIN المستأجر قبل الإرسال.',
    paymentAmountInvalid: 'أدخل مبلغًا صحيحًا أكبر من صفر.',
    paymentSecureUnavailable: 'الإرسال الآمن غير متاح في هذا المتصفح. يرجى استخدام متصفح حديث.',
    moveOutPinRequired: 'تحقق من PIN المستأجر قبل الإرسال.',
    moveOutDateRequired: 'اختر تاريخ الخروج المطلوب.',
    paymentMethodMobile: 'الدفع عبر الهاتف',
    paymentMethodBank: 'حوالة بنكية',
    paymentMethodCash: 'نقدًا',
    paymentMethodOther: 'أخرى',
    tenantIdAria: 'معرّف المستأجر المكوّن من ستة أرقام',
  },
};

const getInitialQrLanguage = () => {
  if (typeof window === 'undefined') {
    return 'en';
  }

  try {
    const stored = window.localStorage.getItem('riiroow-qr-language');
    return qrLanguageOptions.includes(stored) ? stored : 'en';
  } catch {
    return 'en';
  }
};

const localizeQrError = (rawMessage, language) => {
  const text = String(rawMessage || '').trim();
  const lower = text.toLowerCase();
  const locale = qrTranslations[language] || qrTranslations.en;

  if (!text) {
    return locale.genericFallback;
  }

  const handlers = [
    ['verify your tenant pin before submitting a maintenance request', locale.pinRequired],
    ['describe the problem or attach a voice recording, photo, or video', locale.maintenanceValidation],
    ['verify your tenant pin before submitting', locale.paymentPinRequired],
    ['enter your tenant pin', locale.pinErrorEnter],
    ['enter a valid payment amount greater than zero', locale.paymentAmountInvalid],
    ['secure submission is unavailable in this browser', locale.paymentSecureUnavailable],
    ['choose your requested move-out date', locale.moveOutDateRequired],
    ['verification did not return a tenant session', locale.genericFallback],
  ];

  for (const [needle, value] of handlers) {
    if (lower.includes(needle)) {
      return value;
    }
  }

  return locale.genericFallback;
};

const getStatusClass = (status = '') => {
    
  const value = String(status).trim().toLowerCase();

  if (!value) return 'neutral';
  if (value.includes('occupied')) return 'occupied';
  if (value.includes('vacant')) return 'vacant';
  if (value.includes('paid')) return 'paid';
  if (value.includes('overdue')) return 'overdue';
  if (value.includes('outstanding')) return 'overdue';
  if (value.includes('maintenance') || value.includes('emergency')) return 'maintenance';
  if (value.includes('in progress')) return 'in-progress';
  if (value.includes('scheduled')) return 'scheduled';
  if (value.includes('completed') || value.includes('resolved')) return 'resolved';
  if (value.includes('active')) return 'active';
  if (value.includes('inactive')) return 'inactive';
  if (value.includes('pending')) return 'pending';

  return 'neutral';
};

const getLeaseExpirationLabel = (endDate, status = '') => {
  const normalizedStatus = String(status).trim().toLowerCase();

  if (normalizedStatus === 'terminated') return 'Terminated';
  if (normalizedStatus === 'expired') return 'Expired';
  if (!endDate) return 'No end date';

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(end.getTime())) return '—';

  const difference = Math.ceil((end - today) / (1000 * 60 * 60 * 24));

  if (difference < 0) return 'Expired';
  if (difference === 0) return 'Expires today';
  if (difference === 1) return '1 day';
  return `${difference} days`;
};

function DashboardLoading() {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <div className="loading-spinner" aria-hidden="true" />
      <div>
        <strong>Loading dashboard</strong>
        <p>Gathering occupancy, rent, and maintenance details…</p>
      </div>
    </div>
  );
}

function EmptyState({ title, message }) {
  return (
    <div className="empty-state" role="status" aria-live="polite">
      <h4>{title}</h4>
      <p>{message}</p>
    </div>
  );
}



class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('Riiroow React render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>
          <h2>Riiroow encountered a display error</h2>
          <p>{this.state.error?.message || 'Unknown React error'}</p>
          <button onClick={() => window.location.reload()}>
            Reload Riiroow
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}


function LeaseDocumentsPublicPage({ accessToken }) {
  const [documents, setDocuments] = useState([]);
  const [unitNumber, setUnitNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setUnitNumber('');
    const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const endpoint = `${apiBaseUrl}/api/public/lease-documents/${encodeURIComponent(accessToken)}`;

    fetch(endpoint, {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      referrerPolicy: 'no-referrer',
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'This document link is invalid or unavailable.');
        return data;
      })
      .then((data) => {
        if (!active) return;
        setDocuments(Array.isArray(data.documents) ? data.documents : []);
        setUnitNumber(data.unitNumber ? String(data.unitNumber) : '');
        setError('');
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message || 'Unable to load lease documents.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  const formatSize = (bytes) => {
    const value = Number(bytes || 0);
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="auth-shell">
      <main className="auth-card" style={{ maxWidth: '760px', width: '100%' }}>
        <div className="brand-header">
          <div className="brand-mark">
            <img src={`${import.meta.env.BASE_URL}riiroow-logo.png`} alt="Riiroow Apartments logo" />
          </div>
          <div className="brand-copy">
            <p className="eyebrow">Riiroow Apartments</p>
            <h1>Lease Documents</h1>
          </div>
        </div>
        <div className="auth-intro">
          Your signed lease and supporting documents shared for this lease.
        </div>

        {loading ? <p role="status">Loading documents…</p> : null}
        {error ? <p className="error-text" role="alert">{error}</p> : null}

        {!loading && !error && documents.length === 0 ? (
          <p>No documents have been added to this lease yet.</p>
        ) : null}

        {!loading && !error && documents.length ? (
          <div className="stacked-sections">
            {documents.some((document) => document.documentType === 'signed_lease') ? (
              <>
                <h3>Automatically generated signed lease</h3>
                {documents.filter((document) => document.documentType === 'signed_lease').map((document) => (
                  <section className="panel" key={document.id}>
                    <strong>{document.originalName}</strong>
                    <p className="muted">Signed lease agreement · {formatSize(document.fileSize)}</p>
                    <p className="muted">{document.createdAt ? `Added ${new Date(document.createdAt).toLocaleDateString()}` : ''}</p>
                    <div className="form-actions">
                      <a className="small-btn" href={(import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + document.previewUrl} target="_blank" rel="noopener noreferrer">Open / Print</a>
                      <a className="small-btn" href={(import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + document.downloadUrl} target="_blank" rel="noopener noreferrer">Download PDF</a>
                    </div>
                  </section>
                ))}
              </>
            ) : null}
            {documents.some((document) => document.documentType !== 'signed_lease') ? (
              <>
                <h3>Other lease documents</h3>
                {documents.filter((document) => document.documentType !== 'signed_lease').map((document) => (
                  <section className="panel" key={document.id}>
                    <strong>{document.originalName}</strong>
                    <p className="muted">
                      {document.mimeType} · {formatSize(document.fileSize)}
                      {document.createdAt ? ` · Added ${new Date(document.createdAt).toLocaleDateString()}` : ''}
                    </p>
                    <div className="form-actions">
                      {document.mimeType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? <a className="small-btn" href={document.previewUrl} target="_blank" rel="noopener noreferrer">Open / Print</a> : null}
                      <a className="small-btn" href={document.downloadUrl} target="_blank" rel="noopener noreferrer">{document.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? 'Download Word' : 'Download'}</a>
                    </div>
                  </section>
                ))}
              </>
            ) : null}
          </div>
        ) : null}

        {unitNumber && !documents.some((document) => document.documentType === 'signed_lease') ? (
          <section className="panel" style={{ marginTop: '20px' }}>
            <h3>Need to sign this lease?</h3>
            <p className="muted">Open the tenant portal and verify your PIN to review and sign this lease using Apple Pencil or your finger.</p>
            <a className="primary-btn" href={`${import.meta.env.BASE_URL}qr/${encodeURIComponent(unitNumber)}`}>
              Review &amp; Sign Lease
            </a>
          </section>
        ) : null}

        <p className="muted" style={{ marginTop: '20px' }}>
          Anyone with this QR code or link can view these documents until property management revokes or regenerates the link.
        </p>
      </main>
    </div>
  );
}

function App() {
const [user, setUser] = useState(null);
  const [token, setToken] = useState('');
  const [managedUsers, setManagedUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userPasswordDrafts, setUserPasswordDrafts] = useState({});
  const [userPasswordBusyId, setUserPasswordBusyId] = useState('');
  const [userManagementError, setUserManagementError] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [qrLanguage, setQrLanguage] = useState(getInitialQrLanguage);
  const [activeTab, setActiveTab] = useState('overview');
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [editingTenantId, setEditingTenantId] = useState(null);
  const [editingLeaseId, setEditingLeaseId] = useState(null);
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [pendingReceiptDraft, setPendingReceiptDraft] = useState(null);
  const [editingMaintenanceId, setEditingMaintenanceId] = useState(null);
  const [selectedTenantPayments, setSelectedTenantPayments] = useState(null);
  const [unitForm, setUnitForm] = useState(emptyUnitForm);
  const [tenantForm, setTenantForm] = useState(emptyTenantForm);
  const [tenantPhotoFile, setTenantPhotoFile] = useState(null);
  const [failedTenantPhotoUrls, setFailedTenantPhotoUrls] = useState({});
  const [leaseForm, setLeaseForm] = useState(emptyLeaseForm);
  const [paymentForm, setPaymentForm] = useState(emptyPaymentForm);
  const [maintenanceForm, setMaintenanceForm] = useState(emptyMaintenanceForm);
  const [managerPaymentNotifications, setManagerPaymentNotifications] = useState([]);
  const [paymentNotificationsLoading, setPaymentNotificationsLoading] = useState(false);
  const [paymentNotificationsError, setPaymentNotificationsError] = useState('');
  const [paymentReviewBusyId, setPaymentReviewBusyId] = useState('');
  const [paymentReviewNote, setPaymentReviewNote] = useState({});
  const [managerMoveOutRequests, setManagerMoveOutRequests] = useState([]);
  const [moveOutRequestsLoading, setMoveOutRequestsLoading] = useState(false);
  const [moveOutRequestsError, setMoveOutRequestsError] = useState('');
  const [moveOutReviewBusyId, setMoveOutReviewBusyId] = useState('');
  const [moveOutReviewNote, setMoveOutReviewNote] = useState({});
  const [depositOverview, setDepositOverview] = useState({ agreedDeposit: 0, depositReceived: 0, outstandingDeposit: 0, availableDeposit: 0, transactions: [], loaded: false });
  const [selectedDepositLeaseId, setSelectedDepositLeaseId] = useState('');
  const [depositSummary, setDepositSummary] = useState(null);
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositForm, setDepositForm] = useState({
    type: 'payment',
    amount: '',
    transactionDate: todayIso(),
    notes: '',
  });
  const [selectedLeaseForDocuments, setSelectedLeaseForDocuments] = useState(null);
  const [leaseDocuments, setLeaseDocuments] = useState([]);
  const [leaseDocumentsLoading, setLeaseDocumentsLoading] = useState(false);
  const [leaseDocumentsError, setLeaseDocumentsError] = useState('');
  const [leaseDocumentFiles, setLeaseDocumentFiles] = useState([]);
  const [leaseDocumentsUploading, setLeaseDocumentsUploading] = useState(false);
  const [signedLeaseRegenerating, setSignedLeaseRegenerating] = useState(false);
  const [editingLeaseDocument, setEditingLeaseDocument] = useState(null);
  const [leaseDocumentAccessStatus, setLeaseDocumentAccessStatus] = useState({ enabled: false, revokedAt: null });
  const [leaseDocumentAccessUrl, setLeaseDocumentAccessUrl] = useState('');
  const [leaseDocumentQrDataUrl, setLeaseDocumentQrDataUrl] = useState('');
  const [leaseDocumentAccessBusy, setLeaseDocumentAccessBusy] = useState(false);

  const [deferredTenantInstallPrompt, setDeferredTenantInstallPrompt] = useState(null);
  const [qrMaintenanceOpen, setQrMaintenanceOpen] = useState(false);
  const [qrMaintenanceSuccess, setQrMaintenanceSuccess] = useState(false);
  const [qrMaintenanceSubmitting, setQrMaintenanceSubmitting] = useState(false);

  const [qrPaymentTenantId, setQrPaymentTenantId] = useState('');
  const [qrPaymentPin, setQrPaymentPin] = useState('');
  const [qrPaymentPinError, setQrPaymentPinError] = useState('');
  const [qrPaymentVerified, setQrPaymentVerified] = useState(false);
  const [qrTenantToken, setQrTenantToken] = useState('');
  const [qrTenantProfile, setQrTenantProfile] = useState(null);
  const [qrActiveService, setQrActiveService] = useState('');
  const [qrPaymentNotificationForm, setQrPaymentNotificationForm] = useState({
    amount: '',
    paymentMethod: 'Mobile Money',
    transactionReference: '',
  });
  const [qrPaymentNotificationSubmitting, setQrPaymentNotificationSubmitting] = useState(false);
  const [qrPaymentNotificationError, setQrPaymentNotificationError] = useState('');
  const [qrPaymentNotificationSuccess, setQrPaymentNotificationSuccess] = useState(false);
  const [qrPaymentIdempotencyKey, setQrPaymentIdempotencyKey] = useState('');

  const [qrMoveOutForm, setQrMoveOutForm] = useState({
    requestedMoveOutDate: '',
    reason: '',
  });
  const [qrMoveOutSubmitting, setQrMoveOutSubmitting] = useState(false);
  const [qrMoveOutError, setQrMoveOutError] = useState('');
  const [qrMoveOutSuccess, setQrMoveOutSuccess] = useState(false);
  const [qrMaintenanceForm, setQrMaintenanceForm] = useState({
    title: '',
    description: '',
    priority: 'Medium',
  });
  const [qrRecording, setQrRecording] = useState(false);
  const [qrAudioBlob, setQrAudioBlob] = useState(null);
  const [qrAudioUrl, setQrAudioUrl] = useState('');
  const [qrMediaError, setQrMediaError] = useState('');
  const qrMediaRecorderRef = useRef(null);
  const qrAudioChunksRef = useRef([]);
  const qrT = qrTranslations[qrLanguage] || qrTranslations.en;
  const tenantHostMode = import.meta.env.VITE_TENANT_PORTAL_MODE === 'true';
  const qrPathMatch = tenantHostMode
    ? window.location.pathname.match(/^\/(?:qr\/)?([^/]+)\/?$/i)
    : window.location.pathname.match(/\/qr\/([^/]+)/i);
  const qrUnitNumber = qrPathMatch ? decodeURIComponent(qrPathMatch[1]) : '';

  useEffect(() => {
    if (!qrUnitNumber || typeof document === 'undefined') return undefined;

    const manifestLink = document.querySelector('link[rel="manifest"]');
    const previousManifestHref = manifestLink?.getAttribute('href') || '';
    const previousTitle = document.title;
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    const previousAppleTitle = appleTitle?.getAttribute('content') || '';
    const unitTitle = `Riiroow Unit ${qrUnitNumber}`;
    const manifestUrl = `${window.location.origin}/unit-manifest/${encodeURIComponent(qrUnitNumber)}.webmanifest`;
    if (manifestLink) manifestLink.href = manifestUrl;
    document.title = unitTitle;
    if (appleTitle) appleTitle.content = unitTitle;

    return () => {
      if (manifestLink && previousManifestHref) manifestLink.setAttribute('href', previousManifestHref);
      document.title = previousTitle;
      if (appleTitle) appleTitle.content = previousAppleTitle;
    };
  }, [qrUnitNumber]);

  useEffect(() => {
    if (!qrUnitNumber) return undefined;
    const captureInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredTenantInstallPrompt(event);
    };
    const clearInstallPrompt = () => setDeferredTenantInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', clearInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', clearInstallPrompt);
    };
  }, [qrUnitNumber]);

  useEffect(() => {
    try {
      window.localStorage.setItem('riiroow-qr-language', qrLanguage);
    } catch {
      // Continue if browser storage is unavailable.
    }

    if (!qrUnitNumber || typeof document === 'undefined') {
      return undefined;
    }

    const root = document.documentElement;
    const previousLang = root.lang;
    const previousDir = root.dir;

    root.lang = qrLanguage;
    root.dir = qrLanguage === 'ar' ? 'rtl' : 'ltr';

    return () => {
      root.lang = previousLang;
      root.dir = previousDir;
    };
  }, [qrLanguage, qrUnitNumber]);

  const startQrVoiceRecording = async () => {
    setQrMediaError('');

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setQrMediaError(qrT.voiceRecordingUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const supportedMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];

      const mimeType = supportedMimeTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      qrAudioChunksRef.current = [];
      qrMediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          qrAudioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const actualMimeType = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(qrAudioChunksRef.current, {
          type: actualMimeType,
        });

        const audioUrl = URL.createObjectURL(audioBlob);

        setQrAudioBlob(audioBlob);
        setQrAudioUrl((previousUrl) => {
          if (previousUrl) URL.revokeObjectURL(previousUrl);
          return audioUrl;
        });
        setQrRecording(false);

        stream.getTracks().forEach((track) => track.stop());
        qrMediaRecorderRef.current = null;
        qrAudioChunksRef.current = [];
      };

      recorder.onerror = () => {
        setQrMediaError(qrT.voiceRecordingFailed);
        setQrRecording(false);
        stream.getTracks().forEach((track) => track.stop());
        qrMediaRecorderRef.current = null;
      };

      recorder.start();
      setQrRecording(true);
    } catch (error) {
      console.error('QR voice recording error:', error);
      setQrMediaError(
        error?.name === 'NotAllowedError'
          ? qrT.microphonePermissionDenied
          : qrT.microphoneUnavailable
      );
      setQrRecording(false);
    }
  };

  const stopQrVoiceRecording = () => {
    const recorder = qrMediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const discardQrVoiceRecording = () => {
    if (qrMediaRecorderRef.current) {
      if (qrMediaRecorderRef.current.state !== 'inactive') {
        qrMediaRecorderRef.current.stop();
      }
      qrMediaRecorderRef.current = null;
    }

    if (qrAudioUrl) {
      URL.revokeObjectURL(qrAudioUrl);
    }

    setQrAudioUrl('');
    setQrAudioBlob(null);
    setQrRecording(false);
    setQrMediaError('');
    qrAudioChunksRef.current = [];
  };
  const leaseDocumentsPathMatch = window.location.pathname.match(/\/lease-documents\/([^/]+)\/?$/i);
  const leaseDocumentsToken = leaseDocumentsPathMatch ? leaseDocumentsPathMatch[1] : '';


  const requestJson = async (path, options = {}) => {
    const { method = 'GET', body, headers = {} } = options;
    const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

    const response = await fetch(`${apiBaseUrl}${path}`, {
      method,
      headers: {
        ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body
        ? { body: isFormData ? body : JSON.stringify(body) }
        : {}),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const isTenantQrAction = /^\/api\/public\/qr\/[^/]+\/(maintenance|payment-notification|move-out-request|lease-signing)(?:\/|$)/.test(path)
        || /^\/api\/(handovers|tenant-history)\/tenant\/[^/]+/.test(path);
      if ((response.status === 401 || response.status === 403) && isTenantQrAction) {
        setQrTenantToken('');
        setQrPaymentVerified(false);
        setQrMaintenanceOpen(false);
        setQrActiveService('');
        setQrPaymentPin('');
        setQrPaymentPinError(data.error || 'Your tenant session is no longer valid. Verify your PIN again.');
      }
      if (response.status === 401 && data.code === 'SESSION_INVALID' && token) {
        setUser(null);
        setToken('');
        setDashboard(null);
        setActiveTab('overview');
      }
      throw new Error(data.error || 'Request failed.');
    }

    return data;
  };

  const requestPdf = async (path, body) => {
    const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const response = await fetch(`${apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body || {}),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Unable to prepare the PDF preview.');
    }
    const blob = await response.blob();
    if (!blob.type.includes('application/pdf')) {
      throw new Error('The server did not return a PDF preview.');
    }
    return blob;
  };

  const requestDocumentDownload = async (path) => {
    const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const response = await fetch(apiBaseUrl + path, {
      method: 'GET',
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Unable to download the lease document.');
    }
    return response.blob();
  };
  const openLeaseDocumentFile = async (document, download = false) => {
    if (!document) return;
    const previewTab = download ? null : window.open('about:blank', '_blank');
    try {
      const blob = await requestDocumentDownload(download ? document.downloadUrl : document.previewUrl);
      if (!(blob instanceof Blob) || !blob.size) throw new Error('The document returned an empty file.');
      const objectUrl = URL.createObjectURL(blob);
      if (download) {
        const link = window.document.createElement('a');
        link.href = objectUrl;
        link.download = document.originalName || 'lease-document';
        window.document.body.appendChild(link);
        link.click();
        link.remove();
      } else if (previewTab) {
        previewTab.location.href = objectUrl;
      } else {
        const link = window.document.createElement('a');
        link.href = objectUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (fileError) {
      if (previewTab) previewTab.close();
      setLeaseDocumentsError(fileError.message || 'Unable to open this lease document.');
    }
  };
  const refreshLeaseDocuments = async (leaseId) => {
    const data = await requestJson(`/api/leases/${encodeURIComponent(leaseId)}/documents`);
    setLeaseDocuments(Array.isArray(data.documents) ? data.documents : []);
    setLeaseDocumentAccessStatus(data.access || { enabled: false, revokedAt: null });
    return data;
  };

  const openLeaseDocuments = async (lease) => {
    setSelectedLeaseForDocuments(lease);
    setEditingLeaseDocument(null);
    setLeaseDocuments([]);
    setLeaseDocumentFiles([]);
    setLeaseDocumentsError('');
    setLeaseDocumentAccessStatus({ enabled: false, revokedAt: null });
    setLeaseDocumentAccessUrl('');
    setLeaseDocumentQrDataUrl('');
    setLeaseDocumentsLoading(true);
    try {
      await refreshLeaseDocuments(lease.id);
    } catch (documentError) {
      setLeaseDocumentsError(documentError.message || 'Unable to load lease documents.');
    } finally {
      setLeaseDocumentsLoading(false);
    }
  };

  const handleLeaseDocumentsUpload = async (event) => {
    event.preventDefault();
    if (!selectedLeaseForDocuments || !leaseDocumentFiles.length) return;

    const formElement = event.currentTarget;
    setLeaseDocumentsError('');
    setLeaseDocumentsUploading(true);
    try {
      const formData = new FormData();
      leaseDocumentFiles.forEach((file) => formData.append('documents', file));
      await requestJson(`/api/leases/${encodeURIComponent(selectedLeaseForDocuments.id)}/documents`, {
        method: 'POST',
        body: formData,
      });
      setLeaseDocumentFiles([]);
      formElement.reset();
      setInfoMessage('Lease documents uploaded successfully.');
      try {
        await refreshLeaseDocuments(selectedLeaseForDocuments.id);
      } catch {
        setLeaseDocumentsError('The upload succeeded, but the document list could not be refreshed. Close and reopen this lease to reload it.');
      }
    } catch (uploadError) {
      setLeaseDocumentsError(uploadError.message || 'Unable to upload lease documents.');
    } finally {
      setLeaseDocumentsUploading(false);
    }
  };

  const deleteLeaseDocument = async (document) => {
    if (!selectedLeaseForDocuments || !document?.id) return;
    const isSigned = document.documentType === 'signed_lease';
    const warning = isSigned
      ? `Permanently delete the archived SIGNED lease PDF “${document.originalName}”? This removes the signed PDF from the tenant QR archive and private storage. The signing history is retained, but the PDF itself cannot be recovered unless it is regenerated from retained signature records.`
      : `Permanently delete “${document.originalName}” from this lease and its tenant QR archive?`;
    if (!window.confirm(warning)) return;

    setLeaseDocumentsLoading(true);
    setLeaseDocumentsError('');
    try {
      const leaseId = encodeURIComponent(selectedLeaseForDocuments.id);
      await requestJson(`/api/leases/${leaseId}/documents/${encodeURIComponent(document.id)}/file`, {
        method: 'DELETE',
      });
      await refreshLeaseDocuments(selectedLeaseForDocuments.id);
      setInfoMessage(isSigned
        ? 'Signed lease PDF deleted. The signature history and other lease records remain.'
        : 'Uploaded lease document deleted.');
    } catch (deleteError) {
      setLeaseDocumentsError(deleteError.message || 'Unable to delete this lease document.');
    } finally {
      setLeaseDocumentsLoading(false);
    }
  };

  const regenerateCorrectedSignedLease = async () => {
    if (!selectedLeaseForDocuments || signedLeaseRegenerating) return;
    setSignedLeaseRegenerating(true);
    setLeaseDocumentsError('');
    try {
      const leaseId = encodeURIComponent(selectedLeaseForDocuments.id);
      const signingStatus = await requestJson(`/api/leases/${leaseId}/signing`);
      const session = signingStatus?.session;
      if (!session || session.status !== 'signed' || !session.documentReady) {
        throw new Error('This lease does not have a completed signing record.');
      }
      if (!session.canRegeneratePdf || !session.id) {
        throw new Error('The original signature images are unavailable. The existing signed PDF has been preserved and cannot be rebuilt automatically.');
      }
      const result = await requestJson(
        `/api/leases/${leaseId}/signing/${encodeURIComponent(session.id)}/regenerate-pdf`,
        { method: 'POST', body: {} }
      );
      await refreshLeaseDocuments(selectedLeaseForDocuments.id);
      setInfoMessage(result.message || 'A corrected signed lease copy was added. The original signed PDF remains unchanged.');
    } catch (regenerateError) {
      setLeaseDocumentsError(regenerateError.message || 'Unable to generate the corrected signed lease copy.');
    } finally {
      setSignedLeaseRegenerating(false);
    }
  };

  const prepareLeaseDocumentAccess = async (regenerate = false) => {
    if (!selectedLeaseForDocuments) return;
    if (regenerate && !window.confirm('Regenerate this lease document link? The previous QR code and every previously printed copy will stop working.')) {
      return;
    }

    setLeaseDocumentAccessBusy(true);
    setLeaseDocumentsError('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(selectedLeaseForDocuments.id)}/documents/access`,
        {
          method: 'POST',
          body: regenerate ? { regenerate: true } : {},
        }
      );
      const url = new URL(`${import.meta.env.BASE_URL}lease-documents/${data.token}`, window.location.origin).toString();
      const qrDataUrl = await QRCode.toDataURL(url, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      setLeaseDocumentAccessUrl(url);
      setLeaseDocumentQrDataUrl(qrDataUrl);
      setLeaseDocumentAccessStatus({ enabled: true, revokedAt: null });
    } catch (accessError) {
      setLeaseDocumentsError(accessError.message || 'Unable to prepare the lease document link.');
    } finally {
      setLeaseDocumentAccessBusy(false);
    }
  };

  const revokeLeaseDocumentAccess = async () => {
    if (!selectedLeaseForDocuments) return;
    if (!window.confirm('Revoke this lease document link? Anyone using the old QR code will lose access.')) return;

    setLeaseDocumentAccessBusy(true);
    setLeaseDocumentsError('');
    try {
      await requestJson(
        `/api/leases/${encodeURIComponent(selectedLeaseForDocuments.id)}/documents/access`,
        { method: 'DELETE' }
      );
      setLeaseDocumentAccessStatus({ enabled: false, revokedAt: new Date().toISOString() });
      setLeaseDocumentAccessUrl('');
      setLeaseDocumentQrDataUrl('');
      setInfoMessage('Lease document link revoked.');
    } catch (accessError) {
      setLeaseDocumentsError(accessError.message || 'Unable to revoke the lease document link.');
    } finally {
      setLeaseDocumentAccessBusy(false);
    }
  };

  const copyLeaseDocumentLink = async () => {
    if (!leaseDocumentAccessUrl) return;
    try {
      await navigator.clipboard.writeText(leaseDocumentAccessUrl);
      setInfoMessage('Lease document link copied.');
    } catch {
      setLeaseDocumentsError('Copy was blocked by the browser. Select and copy the link shown above.');
    }
  };

  const viewMaintenanceEvidence = async (item) => {
    const popup = window.open('', '_blank');

    if (!popup) {
      setError('Please allow pop-ups to view maintenance attachments.');
      return;
    }

    popup.document.title = 'Maintenance attachments';
    popup.document.body.innerHTML =
      '<p style="font-family:Arial;padding:24px">Loading attachments...</p>';

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[char]);

    try {
      const result = await requestJson(
        `/api/maintenance/${encodeURIComponent(item.id)}/evidence`
      );
      const files = result.evidence || [];

      if (!files.length) {
        popup.document.body.innerHTML =
          '<p style="font-family:Arial;padding:24px">No attachments were found for this maintenance request.</p>';
        return;
      }

      const requestLabel = item.title || item.description || item.id;

      const cards = files.map((file, index) => {
        const name = escapeHtml(file.originalName || file.fileType || 'Attachment');
        const downloadUrl = escapeHtml(file.downloadUrl || file.url || '');
        const url = escapeHtml(file.url || '');
        const type = String(file.mimeType || '').toLowerCase();

        let media = '';

        if (type.startsWith('image/')) {
          media = `<img src="${url}" alt="${name}" style="max-width:100%;max-height:70vh;object-fit:contain">`;
        } else if (type.startsWith('audio/')) {
          media = `<audio controls preload="metadata" src="${url}" style="width:100%"></audio>`;
        } else if (type.startsWith('video/')) {
          media = `<video controls preload="metadata" src="${url}" style="max-width:100%;max-height:70vh"></video>`;
        } else {
          media = `<a href="${url}" target="_blank" rel="noopener noreferrer">Open attachment</a>`;
        }

        const size = Number(file.fileSize) > 0
          ? `<p>${(Number(file.fileSize) / 1024).toFixed(1)} KB</p>`
          : '';

        return `<section style="border:1px solid #ddd;border-radius:10px;padding:16px;margin:16px 0;overflow-wrap:anywhere">
          <h3>${name}</h3>
          ${media}${size}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
            <button type="button" data-action="whatsapp" data-index="${index}" data-url="${url}" data-name="${name}">Share via WhatsApp</button>
            <button type="button" data-action="email" data-url="${url}" data-name="${name}">Share via Email</button>
            <button type="button" data-action="copy" data-url="${url}">Copy Link</button>
            <button type="button" data-action="download" data-url="${downloadUrl}" data-name="${name}">Download</button>
            <button type="button" data-action="share" data-url="${url}" data-name="${name}">Share</button>
          </div>
        </section>`;
      }).join('');

      popup.document.open();
      popup.document.write(
        `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Maintenance attachments</title><style>body{font-family:Arial,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#222}button{padding:10px 12px;border:1px solid #bbb;border-radius:7px;background:#f7f7f7;cursor:pointer}button:hover{background:#eaeaea}</style></head><body><h1>Maintenance attachments</h1><p>Request: ${escapeHtml(requestLabel)}</p><button type="button" id="share-all">Share all via WhatsApp</button>
<button type="button" id="email-all">Email all attachments</button>${cards}<p style="color:#666">Secure attachment links expire after 10 minutes. Recipients may need access before the links expire.</p><p id="share-status" role="status" aria-live="polite"></p></body></html>`
      );
      popup.document.close();

      const status = popup.document.getElementById('share-status');
      const setStatus = (message) => {
        if (status) status.textContent = message;
      };

      const copyText = async (text) => {
        try {
          await popup.navigator.clipboard.writeText(text);
          setStatus('Link copied.');
        } catch {
          popup.prompt('Copy this attachment link:', text);
        }
      };

      popup.document.getElementById('email-all')?.addEventListener('click', () => {
        const links = files.map((file) =>
          `${file.originalName || file.fileType || 'Attachment'}: ${file.url || ''}`
        ).join('\n');

        const subject = `Maintenance attachments: ${requestLabel}`;
        const body = `Maintenance request: ${requestLabel}\n\nAttachments:\n${links}\n\nNote: secure attachment links expire after 10 minutes.`;
        popup.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      });

      popup.document.getElementById('share-all')?.addEventListener('click', () => {
        const links = files.map((file) =>
          `${file.originalName || file.fileType || 'Attachment'}: ${file.url || ''}`
        ).join('\n');

        const message = `Maintenance request: ${requestLabel}\n\nAttachments:\n${links}\n\nNote: secure links expire after 10 minutes.`;
        shareViaWhatsApp(message);
      });

      popup.document.querySelectorAll('[data-action]').forEach((button) => {
        button.addEventListener('click', async () => {
          const url = button.getAttribute('data-url') || '';
          const name = button.getAttribute('data-name') || 'Attachment';
          const action = button.getAttribute('data-action');
          const message = `Maintenance request: ${requestLabel}\nAttachment: ${name}\nSecure link (expires in 10 minutes): ${url}`;

          if (!url) {
            setStatus('No attachment link is available.');
            return;
          }

          if (action === 'email') {
            const subject = `Maintenance attachment: ${name}`;
            popup.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
            return;
          }

          if (action === 'whatsapp') {
            shareViaWhatsApp(message);
            return;
          }

          if (action === 'copy') {
            await copyText(url);
            return;
          }

          if (action === 'download') {
            const link = popup.document.createElement('a');
            link.href = url;
            link.download = name;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            popup.document.body.appendChild(link);
            link.click();
            link.remove();
            setStatus('The attachment was opened. Use your browser controls to save it if needed.');
            return;
          }

          if (action === 'share') {
            try {
              if (typeof popup.navigator.share === 'function') {
                await popup.navigator.share({
                  title: name,
                  text: `Maintenance request: ${requestLabel}`,
                  url,
                });
              } else {
                await copyText(url);
                setStatus('Native sharing is unavailable. The attachment link was copied instead.');
              }
            } catch (err) {
              if (err?.name !== 'AbortError') {
                await copyText(url);
                setStatus('Sharing was unavailable. You can copy the link instead.');
              }
            }
          }
        });
      });
    } catch (err) {
      popup.document.body.innerHTML = '';
      const message = popup.document.createElement('p');
      message.style.cssText = 'font-family:Arial;padding:24px';
      message.textContent = err.message || 'Unable to load maintenance attachments.';
      popup.document.body.appendChild(message);
    }
  };
const printUnitQRCodes = async () => {
    if (!units.length) {
      window.alert('No units are available to print QR codes.');
      return;
    }

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    if (!printWindow) {
      window.alert('Please allow pop-ups for Riiroow to print QR codes.');
      return;
    }

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Riiroow Unit QR Codes</title>
          <style>
            @page {
              size: A4;
              margin: 12mm;
            }

            * {
              box-sizing: border-box;
            }

            body {
              margin: 0;
              font-family: Arial, sans-serif;
              background: #fff;
              color: #171717;
            }

            .qr-page {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 12mm;
            }

            .qr-card {
              border: 2px solid #171717;
              border-radius: 12px;
              min-height: 115mm;
              padding: 10mm;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .brand {
              font-size: 20px;
              font-weight: 800;
              letter-spacing: 2px;
              margin-bottom: 5mm;
            }

            .qr-label {
              font-size: 28px;
              font-weight: 800;
              margin-bottom: 2mm;
            }

            .unit-label {
              font-size: 18px;
              font-weight: 600;
              margin-bottom: 6mm;
            }

            .qr-image {
              width: 58mm;
              height: 58mm;
              image-rendering: pixelated;
            }

            .pin-label {
              font-size: 24px;
              font-weight: 900;
              margin-top: 5mm;
              padding: 3mm 5mm;
              border: 2px dashed #171717;
            }

            .instructions {
              margin-top: 6mm;
              font-size: 11px;
              line-height: 1.4;
              max-width: 65mm;
            }

            @media print {
              .qr-card {
                box-shadow: none;
              }
            }
          </style>
        </head>
        <body>
          <div class="qr-page" id="qr-page"></div>
        </body>
      </html>
    `);
    printWindow.document.close();

    const page = printWindow.document.getElementById('qr-page');

    for (const unit of units) {
      const unitNumber = String(unit.unitNumber ?? unit.unit_number ?? '').trim();
      if (!unitNumber) {
        window.alert('A unit is missing its unit number. No QR code was generated for that record.');
        continue;
      }
      const tenantPortalBaseUrl = String(import.meta.env.VITE_TENANT_PORTAL_URL || 'https://riiroow-qr.up.railway.app').trim().replace(/\/+$/, '');
      const qrData = `${tenantPortalBaseUrl}/${encodeURIComponent(unitNumber)}`;

      const qrDataUrl = await QRCode.toDataURL(qrData, {
        width: 500,
        margin: 2,
        errorCorrectionLevel: 'H',
      });

      const card = printWindow.document.createElement('div');
      card.className = 'qr-card';
      card.innerHTML = `
        <div class="brand">RIIROOW</div>
        <div class="qr-label">QR ${unitNumber}</div>
        <div class="unit-label">UNIT ${unitNumber}</div>
        <img class="qr-image" src="${qrDataUrl}" alt="QR code for unit ${unitNumber}" />
        <div class="pin-label">TENANT PIN: ${String(unitNumber).padStart(4, '0')}</div>
        <div class="instructions">
          Scan this code for Riiroow apartment services.
        </div>
      `;

      page.appendChild(card);
    }

    printWindow.focus();
    setTimeout(() => printWindow.print(), 300);
  };

  const loadSecurityDeposit = async (leaseId) => {
    if (!leaseId) {
      setDepositSummary(null);
      return;
    }

    setDepositLoading(true);
    setError('');

    try {
      const summary = await requestJson(
        `/api/leases/${encodeURIComponent(leaseId)}/security-deposits`
      );
      setDepositSummary(summary);
    } catch (err) {
      setError(err.message || 'Unable to load security-deposit records.');
    } finally {
      setDepositLoading(false);
    }
  };

  const handleDepositSubmit = async (event) => {
    event.preventDefault();

    if (!selectedDepositLeaseId) {
      setError('Please select a lease first.');
      return;
    }

    const amount = Number(depositForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }

    if (depositForm.type === 'refund' && String(user?.role || '').toLowerCase() === 'manager') {
      const lease = (dashboard?.leases || []).find((item) => String(item.id) === String(selectedDepositLeaseId));
      const reason = window.prompt(`Explain why a ${formatCurrency(amount)} security-deposit refund should be issued for Unit ${lease?.unitNumber || '—'}:`);
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setError('Enter a reason of at least 3 characters for the refund request.');
        return;
      }
      setDepositLoading(true);
      setError('');
      setInfoMessage('');
      try {
        await submitManagerApprovalRequest({
          requestType: 'security_deposit_refund',
          title: `Security-deposit refund — Unit ${lease?.unitNumber || '—'}`,
          reason: reason.trim(),
          details: { leaseId: selectedDepositLeaseId, unitNumber: lease?.unitNumber || null, amount, transactionDate: depositForm.transactionDate, notes: depositForm.notes },
        });
        setInfoMessage('Security-deposit refund request submitted to Admin. No refund has been recorded.');
      } catch (requestError) {
        setError(requestError.message || 'Unable to submit the security-deposit refund request.');
      } finally {
        setDepositLoading(false);
      }
      return;
    }

    setDepositLoading(true);
    setError('');
    setInfoMessage('');

    try {
      await requestJson(
        `/api/leases/${encodeURIComponent(selectedDepositLeaseId)}/security-deposits`,
        {
          method: 'POST',
          body: {
            transactionType: depositForm.type,
            amount,
            transactionDate: depositForm.transactionDate,
            notes: depositForm.notes,
          },
        }
      );

      const summary = await requestJson(
        `/api/leases/${encodeURIComponent(selectedDepositLeaseId)}/security-deposits`
      );
      setDepositSummary(summary);
      setDepositForm({
        type: 'payment',
        amount: '',
        transactionDate: todayIso(),
        notes: '',
      });
      setInfoMessage('Security-deposit transaction recorded successfully.');

      // Refresh dashboard totals without changing existing records.
      await fetchDashboard();
    } catch (err) {
      setError(err.message || 'Unable to record the security-deposit transaction.');
    } finally {
      setDepositLoading(false);
    }
  };
  const handleQrMaintenanceSubmit = async (event) => {
    event.preventDefault();

    if (!qrTenantToken) {
      setError(localizeQrError('Verify your tenant PIN before submitting a maintenance request.', qrLanguage));
      return;
    }

    const form = event.currentTarget;
    const payload = new FormData(form);
    const title = String(payload.get('title') || '').trim();
    const description = String(payload.get('description') || '').trim();

    if (qrAudioBlob) {
      const audioExtension = qrAudioBlob.type.includes('ogg') ? 'ogg' : 'webm';
      payload.append('audio', qrAudioBlob, 'voice-report.' + audioExtension);
    }

    const hasMedia = ['audio', 'photo', 'video'].some((field) => {
      const file = payload.get(field);
      return file && typeof file === 'object' && file.size > 0;
    });

    if (!title && !description && !hasMedia) {
      setError(localizeQrError('Describe the problem or attach a voice recording, photo, or video.', qrLanguage));
      return;
    }

    setError('');
    setInfoMessage('');
    setQrMaintenanceSubmitting(true);

    try {
      const response = await requestJson(
        `/api/public/qr/${encodeURIComponent(qrUnitNumber)}/maintenance`,
        {
          method: 'POST',
          body: payload,
          headers: { Authorization: `Bearer ${qrTenantToken}` },
        }
      );

      setInfoMessage(
        response.message || 'Maintenance request submitted successfully.'
      );
      setQrMaintenanceSuccess(true);

      setQrMaintenanceForm({
        title: '',
        description: '',
        priority: 'Medium',
      });

      form.reset();

      if (qrAudioUrl) {
        URL.revokeObjectURL(qrAudioUrl);
      }

      setQrAudioUrl('');
      setQrAudioBlob(null);
      setQrMediaError('');
      setQrMaintenanceOpen(false);
    } catch (requestError) {
      setError(
        localizeQrError(requestError.message || 'Unable to submit the maintenance request.', qrLanguage)
      );
    } finally {
      setQrMaintenanceSubmitting(false);
    }
  };

  const handleQrPaymentPinSubmit = async (event) => {
    event.preventDefault();

    const enteredTenantId = qrPaymentTenantId.trim().toUpperCase();
    const enteredPin = qrPaymentPin.trim();
    const tenantIdPattern = /^\d{6}$/;

    if (!tenantIdPattern.test(enteredTenantId)) {
      setQrPaymentPinError(localizeQrError('Enter the Tenant ID provided by property management.', qrLanguage));
      setQrPaymentVerified(false);
      setQrTenantToken('');
      return;
    }

    if (!/^\d{4}$/.test(enteredPin)) {
      setQrPaymentPinError(localizeQrError('Enter your four-digit tenant PIN.', qrLanguage));
      setQrPaymentVerified(false);
      setQrTenantToken('');
      return;
    }

    setQrPaymentPinError('');
    setQrPaymentVerified(false);
    setQrTenantToken('');

    try {
      const response = await requestJson(
        `/api/public/qr/${encodeURIComponent(qrUnitNumber)}/verify-pin`,
        {
          method: 'POST',
          body: { tenantId: enteredTenantId, pin: enteredPin },
          headers: { Authorization: '' },
        }
      );

      if (!response.token) {
        throw new Error('Verification did not return a tenant session. Please try again.');
      }

      setQrTenantToken(response.token);
      setQrPaymentTenantId('');
      setQrPaymentPin('');
      setQrPaymentPinError('');
      setQrPaymentVerified(true);
    } catch (requestError) {
      setQrPaymentPinError(
        localizeQrError(requestError.message || 'Unable to verify your tenant ID and PIN. Please try again.', qrLanguage)
      );
      setQrPaymentVerified(false);
      setQrTenantToken('');
    }
  };

  const handleQrPaymentNotificationSubmit = async (event) => {
    event.preventDefault();

    if (!qrTenantToken) {
      setQrPaymentNotificationError(localizeQrError('Verify your tenant PIN before submitting.', qrLanguage));
      return;
    }

    const amount = Number(qrPaymentNotificationForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setQrPaymentNotificationError(localizeQrError('Enter a valid payment amount greater than zero.', qrLanguage));
      return;
    }

    let idempotencyKey = qrPaymentIdempotencyKey;
    if (!idempotencyKey) {
      if (!globalThis.crypto?.randomUUID) {
        setQrPaymentNotificationError(localizeQrError('Secure submission is unavailable in this browser. Please try a current browser.', qrLanguage));
        return;
      }
      idempotencyKey = globalThis.crypto.randomUUID();
      setQrPaymentIdempotencyKey(idempotencyKey);
    }

    setQrPaymentNotificationError('');
    setQrPaymentNotificationSubmitting(true);

    try {
      await requestJson(
        `/api/public/qr/${encodeURIComponent(qrUnitNumber)}/payment-notification`,
        {
          method: 'POST',
          body: {
            amount,
            paymentMethod: qrPaymentNotificationForm.paymentMethod,
            transactionReference: qrPaymentNotificationForm.transactionReference.trim(),
          },
          headers: {
            Authorization: `Bearer ${qrTenantToken}`,
            'Idempotency-Key': idempotencyKey,
          },
        }
      );

      setQrPaymentNotificationForm({
        amount: '',
        paymentMethod: 'Mobile Money',
        transactionReference: '',
      });
      setQrPaymentIdempotencyKey('');
      setQrPaymentNotificationSuccess(true);
    } catch (requestError) {
      setQrPaymentNotificationError(
        localizeQrError(requestError.message || 'Unable to submit the payment notification. Please try again.', qrLanguage)
      );
    } finally {
      setQrPaymentNotificationSubmitting(false);
    }
  };

  const handleQrMoveOutSubmit = async (event) => {
    event.preventDefault();

    if (!qrTenantToken) {
      setQrMoveOutError(localizeQrError('Verify your tenant PIN before submitting.', qrLanguage));
      return;
    }

    if (!qrMoveOutForm.requestedMoveOutDate) {
      setQrMoveOutError(localizeQrError('Choose your requested move-out date.', qrLanguage));
      return;
    }

    setQrMoveOutError('');
    setQrMoveOutSubmitting(true);

    try {
      await requestJson(
        `/api/public/qr/${encodeURIComponent(qrUnitNumber)}/move-out-request`,
        {
          method: 'POST',
          body: {
            requestedMoveOutDate: qrMoveOutForm.requestedMoveOutDate,
            reason: qrMoveOutForm.reason.trim(),
          },
          headers: { Authorization: `Bearer ${qrTenantToken}` },
        }
      );

      setQrMoveOutForm({ requestedMoveOutDate: '', reason: '' });
      setQrMoveOutSuccess(true);
    } catch (requestError) {
      setQrMoveOutError(
        localizeQrError(requestError.message || 'Unable to submit your move-out request. Please try again.', qrLanguage)
      );
    } finally {
      setQrMoveOutSubmitting(false);
    }
  };
  const fetchDashboard = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await requestJson('/api/dashboard');
      setDashboard(data);

      // Load deposit summaries in the background so a slower connection or a
      // large lease portfolio does not hold the entire management page open.
      void (async () => {
        const leaseList = Array.isArray(data?.leases) ? data.leases : [];
        const depositResults = await Promise.all(
          leaseList.filter((lease) => lease?.id).map(async (lease) => {
            try {
              const summary = await requestJson(
                `/api/leases/${encodeURIComponent(lease.id)}/security-deposits`
              );
              return { lease, summary };
            } catch (depositError) {
              console.error(
                `Unable to load security deposit summary for lease ${lease.id}:`,
                depositError.message
              );
              return null;
            }
          })
        );

        const validDeposits = depositResults.filter(Boolean);
        const depositTotal = (field) => validDeposits.reduce(
          (total, item) => total + (Number(item.summary?.[field]) || 0),
          0
        );
        const depositTransactions = validDeposits.flatMap(({ lease, summary }) =>
          (Array.isArray(summary.transactions) ? summary.transactions : []).map((transaction) => ({
            ...transaction,
            leaseId: lease.id,
            unitNumber: lease.unitNumber ?? lease.unit_number ?? '',
            tenantName: lease.tenantName ?? lease.tenant_name ?? '',
          }))
        );

        setDepositOverview({
          agreedDeposit: depositTotal('agreedDeposit'),
          depositReceived: depositTotal('depositReceived'),
          outstandingDeposit: depositTotal('outstandingDeposit'),
          availableDeposit: depositTotal('availableDeposit'),
          transactions: depositTransactions,
          loaded: true,
        });
      })();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const exportReportsToExcel = async () => {
    if (!dashboard) return;

    setError('');
    setInfoMessage('');

    try {
      const { createReportWorkbook } = await import('./reportExport.js');
      const workbook = await createReportWorkbook(dashboard);
      const blob = new Blob([workbook], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement('a');
      downloadLink.href = downloadUrl;
      downloadLink.download = `riiroow-report-${todayIso()}.xlsx`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setInfoMessage('Excel report downloaded.');
    } catch {
      setError('Unable to export the report. Please try again.');
    }
  };

  const exportPaymentsToExcel = async () => {
    if (!dashboard) return;

    setError('');
    setInfoMessage('');

    try {
      const { createPaymentLedgerWorkbook } = await import('./reportExport.js');
      const workbook = await createPaymentLedgerWorkbook(dashboard);
      const blob = new Blob([workbook], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const downloadUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement('a');
      downloadLink.href = downloadUrl;
      downloadLink.download = `riiroow-payment-ledger-${todayIso()}.xlsx`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setInfoMessage('Payment ledger downloaded.');
    } catch {
      setError('Unable to export the payment ledger. Please try again.');
    }
  };

  useEffect(() => {
    if (token) {
      fetchDashboard();
    } else {
      setLoading(false);
    }
  }, [token]);



const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const formData = new FormData(event.currentTarget);
      const email = String(formData.get('email') || '').trim().toLowerCase();
      const password = String(formData.get('password') || '').trim();

      const data = await requestJson('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });

      setUser(data.user);
      setToken(data.token);
      setActiveTab('overview');
    } catch (err) {
      setError(err.message);
    }
  };

  const submitManagerApprovalRequest = async ({ requestType, title, reason, details }) => {
    await requestJson('/api/approval-requests', {
      method: 'POST',
      body: { requestType, title, reason, details },
    });
  };

  const handleUnitSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const payload = {
        unitNumber: Number(unitForm.unitNumber),
        floor: Number(unitForm.floor),
        bedrooms: Number(unitForm.bedrooms),
        bathrooms: Number(unitForm.bathrooms || 1),
        rent: Number(unitForm.rent),
        status: unitForm.status,
        occupancy: unitForm.occupancy,
      };

      if (!payload.unitNumber || !payload.rent) {
        throw new Error('Unit number and rent are required.');
      }

      if (editingUnitId && String(user?.role || '').toLowerCase() === 'manager') {
        const existingUnit = (dashboard?.units || []).find((unit) => String(unit.id) === String(editingUnitId));
        if (existingUnit && Number(existingUnit.rent) !== payload.rent) {
          const reason = window.prompt(`Explain why Unit ${payload.unitNumber} rent should change from ${formatCurrency(existingUnit.rent)} to ${formatCurrency(payload.rent)}:`);
          if (reason === null) return;
          if (reason.trim().length < 3) throw new Error('Enter a reason of at least 3 characters for the rent-change request.');
          await submitManagerApprovalRequest({
            requestType: 'rent_change',
            title: `Change rent for Unit ${payload.unitNumber}`,
            reason: reason.trim(),
            details: { target: 'unit', unitId: editingUnitId, unitNumber: payload.unitNumber, currentRent: existingUnit.rent, requestedRent: payload.rent },
          });
          setInfoMessage('Rent-change request submitted to Admin. The unit rent has not been changed.');
          return;
        }
      }

      if (editingUnitId) {
        await requestJson(`/api/units/${editingUnitId}`, {
          method: 'PATCH',
          body: payload,
        });
        setInfoMessage('Unit updated successfully.');
      } else {
        await requestJson('/api/units', {
          method: 'POST',
          body: payload,
        });
        setInfoMessage('Unit added successfully.');
      }

      setUnitForm(emptyUnitForm);
      setEditingUnitId(null);
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleTenantSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const payload = {
        name: tenantForm.name,
        email: tenantForm.email,
        phone: tenantForm.phone,
        unitId: tenantForm.unitId,
        unitNumber: Number(tenantForm.unitNumber),
        moveInDate: tenantForm.moveInDate || todayIso(),
        status: tenantForm.status,
      };

      if (!payload.name || !payload.unitId || !payload.unitNumber) {
        throw new Error('Tenant name and unit are required.');
      }

      if (tenantPhotoFile) {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(tenantPhotoFile.type)) {
          throw new Error('Choose a JPEG, PNG, or WebP photo.');
        }
        if (tenantPhotoFile.size > 5 * 1024 * 1024) {
          throw new Error('Tenant photo must not exceed 5 MB.');
        }
      }

      let savedTenant;
      let tenantId = editingTenantId;

      if (editingTenantId) {
        savedTenant = await requestJson(`/api/tenants/${editingTenantId}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        savedTenant = await requestJson('/api/tenants', {
          method: 'POST',
          body: payload,
        });
        tenantId = savedTenant?.id;
      }

      if (tenantPhotoFile) {
        if (!tenantId) {
          throw new Error('Tenant was saved, but its ID could not be identified for photo upload.');
        }

        const formData = new FormData();
        formData.append('photo', tenantPhotoFile);

        try {
          await requestJson(`/api/tenants/${tenantId}/photo`, {
            method: 'POST',
            body: formData,
          });
        } catch (photoError) {
          setEditingTenantId(tenantId);
          await fetchDashboard();
          setInfoMessage('Tenant details were saved, but the photo upload failed. You can retry.');
          setError(photoError.message);
          return;
        }
      }

      setTenantForm(emptyTenantForm);
      setTenantPhotoFile(null);
      setEditingTenantId(null);
      setInfoMessage(editingTenantId ? 'Tenant updated successfully.' : 'Tenant added successfully.');
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLeaseSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const body = {
        tenantId: leaseForm.tenantId,
        unitId: leaseForm.unitId || null,
        unitNumber: Number(leaseForm.unitNumber),
        startDate: leaseForm.startDate,
        endDate: leaseForm.endDate || null,
        monthlyRent: Number(leaseForm.monthlyRent || 0),
        securityDeposit: Number(leaseForm.securityDeposit || 0),
        status: leaseForm.status,
        documentLanguage: leaseForm.language || 'en',
        notes: leaseForm.notes,
        agreementClauses: leaseForm.agreementClauses,
      };

      // Translate free-text lease notes as well as custom clauses, retaining English originals.
      if (body.documentLanguage !== 'en') {
        if (body.notes?.trim()) {
          const existingNotesTranslation = leaseForm.notesTranslations?.[body.documentLanguage];
          if (existingNotesTranslation?.sourceNotes !== body.notes) {
            setInfoMessage('Translating lease notes before saving…');
            const noteResult = await requestJson('/api/document-translation/translate', {
              method: 'POST', body: { texts: [body.notes], targetLanguage: body.documentLanguage },
            });
            if (!Array.isArray(noteResult.translations) || noteResult.translations.length !== 1 || !noteResult.translations[0]?.trim()) {
              throw new Error('Lease note translation was incomplete. The lease has not been saved.');
            }
            body.notesTranslations = {
              ...(leaseForm.notesTranslations || {}),
              [body.documentLanguage]: { sourceNotes: body.notes, notes: noteResult.translations[0] },
            };
          } else {
            body.notesTranslations = leaseForm.notesTranslations;
          }
        } else {
          body.notesTranslations = leaseForm.notesTranslations || {};
        }
        const clauses = body.agreementClauses.map((clause) => ({
          ...clause, translations: { ...(clause.translations || {}) },
        }));
        const pending = [];
        clauses.forEach((clause, index) => {
          const cached = clause.translations[body.documentLanguage];
          if (cached?.sourceTitle === clause.title && cached?.sourceBody === clause.body) return;
          const titleIndex = clause.title?.trim() ? pending.push({ index, field: 'title', text: clause.title }) - 1 : -1;
          const bodyIndex = clause.body?.trim() ? pending.push({ index, field: 'body', text: clause.body }) - 1 : -1;
          clause._translationIndexes = { titleIndex, bodyIndex };
        });
        if (pending.length) {
          setInfoMessage(`Translating lease clauses into ${body.documentLanguage === 'so' ? 'Somali' : 'Arabic'} before saving…`);
          const translated = await requestJson('/api/document-translation/translate', {
            method: 'POST', body: { texts: pending.map((item) => item.text), targetLanguage: body.documentLanguage },
          });
          if (!Array.isArray(translated.translations) || translated.translations.length !== pending.length) {
            throw new Error('Translation was incomplete. The lease has not been saved.');
          }
          clauses.forEach((clause) => {
            const indexes = clause._translationIndexes;
            if (!indexes) return;
            clause.translations[body.documentLanguage] = {
              title: indexes.titleIndex >= 0 ? translated.translations[indexes.titleIndex] : clause.title,
              body: indexes.bodyIndex >= 0 ? translated.translations[indexes.bodyIndex] : clause.body,
              sourceTitle: clause.title, sourceBody: clause.body,
            };
            delete clause._translationIndexes;
          });
        }
        body.agreementClauses = clauses;
        setLeaseForm((previous) => ({ ...previous, agreementClauses: clauses, notesTranslations: body.notesTranslations || previous.notesTranslations }));
      }

      if (editingLeaseId && String(user?.role || '').toLowerCase() === 'manager') {
        const existingLease = (dashboard?.leases || []).find((lease) => String(lease.id) === String(editingLeaseId));
        if (existingLease && ['terminated', 'expired'].includes(String(body.status || '').trim().toLowerCase()) && !['terminated', 'expired'].includes(String(existingLease.status || '').trim().toLowerCase())) {
          const reason = window.prompt(`Explain why the lease for Unit ${body.unitNumber} should be ended:`);
          if (reason === null) return;
          if (reason.trim().length < 3) throw new Error('Enter a reason of at least 3 characters for the lease-ending request.');
          await submitManagerApprovalRequest({
            requestType: 'lease_termination',
            title: `End lease for Unit ${body.unitNumber}`,
            reason: reason.trim(),
            details: { leaseId: editingLeaseId, unitNumber: body.unitNumber, tenantId: body.tenantId, requestedStatus: body.status },
          });
          setInfoMessage('Lease-ending request submitted to Admin. The lease status has not been changed.');
          return;
        }
        if (existingLease && Number(existingLease.monthlyRent) !== body.monthlyRent) {
          const reason = window.prompt(`Explain why Unit ${body.unitNumber} monthly rent should change from ${formatCurrency(existingLease.monthlyRent)} to ${formatCurrency(body.monthlyRent)}:`);
          if (reason === null) return;
          if (reason.trim().length < 3) throw new Error('Enter a reason of at least 3 characters for the rent-change request.');
          await submitManagerApprovalRequest({
            requestType: 'rent_change',
            title: `Change lease rent for Unit ${body.unitNumber}`,
            reason: reason.trim(),
            details: { target: 'lease', leaseId: editingLeaseId, unitNumber: body.unitNumber, currentRent: existingLease.monthlyRent, requestedRent: body.monthlyRent },
          });
          setInfoMessage('Rent-change request submitted to Admin. The lease rent has not been changed.');
          return;
        }
      }

      if (editingLeaseId) {
        await requestJson(`/api/leases/${editingLeaseId}`, {
          method: 'PATCH',
          body,
        });
        setInfoMessage('Lease updated successfully.');
      } else {
        await requestJson('/api/leases', {
          method: 'POST',
          body,
        });
        setInfoMessage('Lease created successfully.');
      }

      setLeaseForm(emptyLeaseForm);
      setEditingLeaseId(null);
      await fetchDashboard();
    } catch (submitError) {
      setError(submitError.message);
    }
  };

  const handleGenerateTenantPin = async (lease) => {
    if (String(lease.status).toLowerCase() !== 'active') {
      window.alert('A tenant PIN can only be generated for an active lease.');
      return;
    }

    const typedUnitNumber = window.prompt(
      `Safety check: type ${lease.unitNumber} to confirm the correct unit.`,
      ''
    );

    if (typedUnitNumber === null) return;

    if (typedUnitNumber.trim() !== String(lease.unitNumber).trim()) {
      window.alert('Unit number did not match. No PIN was changed.');
      return;
    }

    const confirmed = window.confirm(
      `FINAL CONFIRMATION: Generate or reset the PIN for Unit ${lease.unitNumber}? Existing PIN access will be reset.`
    );

    if (!confirmed) return;

    setError('');
    setInfoMessage('');

    try {
      const response = await requestJson(
        `/api/manager/leases/${encodeURIComponent(lease.id)}/tenant-pin`,
        {
          method: 'POST',
          body: { expectedUnitNumber: typedUnitNumber.trim() },
        }
      );

      if (
        String(response.unitNumber) !== typedUnitNumber.trim() ||
        !/^TN-\d{6}$/.test(String(response.tenantId || '')) ||
        String(response.pin || '') !== String(lease.unitNumber).padStart(4, '0') ||
        !/^\d{4}$/.test(String(response.pin || ''))
      ) {
        throw new Error(
          'Safety check failed: the server returned a different tenant or unit. Do not share these credentials.'
        );
      }

      window.alert(
        `NEW TENANT CREDENTIALS — UNIT ${lease.unitNumber}\n\n` +
        `Tenant ID: ${response.tenantId}\n` +
        `PIN: ${response.pin}\n\n` +
        'Give both credentials directly to the tenant named on this lease. ' +
        'They will not be shown again. Do not share them publicly.'
      );

      setInfoMessage(
        `Tenant ID and PIN generated for Unit ${lease.unitNumber}. Share both privately with the authorized tenant.`
      );
    } catch (requestError) {
      setError(requestError.message || 'Unable to generate the tenant PIN.');
    }
  };

  const handleTerminateLease = async (lease) => {
    if (String(user?.role || '').toLowerCase() === 'manager') {
      const reason = window.prompt(`Explain why the lease for Unit ${lease.unitNumber} should be terminated:`);
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setError('Enter a reason of at least 3 characters for the lease-termination request.');
        return;
      }
      try {
        await submitManagerApprovalRequest({
          requestType: 'lease_termination',
          title: `Terminate lease for Unit ${lease.unitNumber}`,
          reason: reason.trim(),
          details: { leaseId: lease.id, unitNumber: lease.unitNumber, tenantId: lease.tenantId, tenantName: lease.tenantName || '' },
        });
        setInfoMessage('Lease-termination request submitted to Admin. The lease remains active until Admin takes action.');
      } catch (requestError) {
        setError(requestError.message || 'Unable to submit the lease-termination request.');
      }
      return;
    }

    const confirmed = window.confirm(
      `Terminate lease ${lease.id} for unit ${lease.unitNumber}?`
    );

    if (!confirmed) return;

    setError('');
    setInfoMessage('');

    try {
      await requestJson(`/api/leases/${lease.id}`, {
        method: 'DELETE',
        body: { notes: 'Lease terminated from Lease Management.' },
      });

      setInfoMessage('Lease terminated successfully.');
      setLeaseForm(emptyLeaseForm);
      setEditingLeaseId(null);
      await fetchDashboard();
    } catch (terminateError) {
      setError(terminateError.message);
    }
  };

  const handleDeleteLease = async (lease) => {
    if (String(user?.role || '').toLowerCase() !== 'admin') {
      setError('Only Admin can permanently delete lease records.');
      return;
    }
    if (String(lease?.status || '').toLowerCase() !== 'terminated') {
      setError('Terminate the lease before deleting its record.');
      return;
    }
    const confirmed = window.confirm(
      `Permanently delete the terminated lease for Unit ${lease.unitNumber}? This cannot be undone.`
    );
    if (!confirmed) return;

    setError('');
    setInfoMessage('');
    try {
      await requestJson(`/api/leases/${encodeURIComponent(lease.id)}/permanent`, {
        method: 'DELETE',
      });
      setInfoMessage('Terminated lease record deleted successfully.');
      await fetchDashboard();
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete the lease record.');
    }
  };

  const printPaymentReceipt = (payment) => {
    const tenant = tenants.find(
      (item) => String(item.id) === String(payment.tenantId)
    );

    const tenantName = tenant?.name || payment.tenantName || '—';
    const tenantPhone = tenant?.phone || '—';
    const logoUrl = `${window.location.origin}/riiroow-logo.png`;

    const printWindow = window.open('', '_blank', 'width=420,height=800');

    if (!printWindow) {
      setError('Please allow pop-ups to print the payment receipt.');
      return;
    }

    const safe = (value) =>
      String(value ?? '—')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const amountDue = formatCurrency(payment.amount);
    const amountPaid = formatCurrency(payment.paidAmount);
    const remaining = formatCurrency(payment.remainingAmount);

    printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Riiroow Payment Receipt - ${safe(payment.id)}</title>
  <style>
    * { box-sizing: border-box; }
    @page { size: 80mm auto; margin: 3mm; }
    html, body {
      width: 74mm;
      margin: 0 auto;
      padding: 0;
      background: #fff;
      color: #000;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .receipt { width: 100%; padding: 1mm 0 2mm; }
    .header { text-align: center; padding: 0 0 3mm; border-bottom: 1px dashed #000; }
    .logo {
      display: block;
      width: 38mm;
      max-width: 100%;
      max-height: 20mm;
      object-fit: contain;
      margin: 0 auto 2mm;
    }
    .brand { font-size: 14px; font-weight: 800; letter-spacing: .5px; }
    .subtitle { margin-top: 1mm; font-size: 9px; text-transform: uppercase; letter-spacing: .7px; }
    .receipt-title { margin-top: 3mm; font-size: 13px; font-weight: 800; letter-spacing: .5px; }
    .receipt-id { margin-top: 1mm; font-size: 8px; overflow-wrap: anywhere; }
    .section { margin-top: 3mm; }
    .section-title {
      margin: 0 0 1.5mm;
      padding-bottom: 1mm;
      border-bottom: 1px solid #000;
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: .4px;
    }
    .line {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 3mm;
      padding: .7mm 0;
    }
    .line span:first-child { color: #333; }
    .line strong { text-align: right; overflow-wrap: anywhere; }
    .amounts { margin-top: 3mm; padding: 2mm 2.5mm; border: 1px solid #000; }
    .amounts .line { padding: 1.2mm 0; }
    .amounts .paid { font-size: 12px; font-weight: 800; border-top: 1px dashed #000; margin-top: 1mm; padding-top: 2mm; }
    .amounts .paid strong { font-size: 14px; }
    .balance { font-weight: 700; }
    .notes { margin-top: 3mm; overflow-wrap: anywhere; white-space: pre-wrap; }
    .footer { margin-top: 4mm; padding-top: 2mm; border-top: 1px dashed #000; text-align: center; font-size: 8px; }
    .thank-you { margin-top: 2mm; font-weight: 700; font-size: 9px; }
    @media screen {
      body { padding: 4mm 0; }
      .receipt { margin: 0 auto; }
    }
    @media print {
      html, body { width: 74mm; margin: 0; }
      .receipt { padding: 0; }
    }
  </style>
</head>
<body>
  <main class="receipt">
    <header class="header">
      <img class="logo" src="${safe(logoUrl)}" alt="Riiroow Apartments logo" onerror="this.style.display='none'" />
      <div class="brand">RIIROOW APARTMENTS</div>
      <div class="subtitle">Property Management</div>
      <div class="receipt-title">PAYMENT RECEIPT</div>
      <div class="receipt-id">Receipt ID: ${safe(payment.id)}</div>
    </header>

    <section class="section">
      <h2 class="section-title">Tenant Details</h2>
      <div class="line"><span>Tenant</span><strong>${safe(tenantName)}</strong></div>
      <div class="line"><span>Unit</span><strong>${safe(payment.unitNumber ? `Unit ${payment.unitNumber}` : '—')}</strong></div>
      <div class="line"><span>Phone</span><strong>${safe(tenantPhone)}</strong></div>
    </section>

    <section class="section">
      <h2 class="section-title">Payment Details</h2>
      <div class="line"><span>Due date</span><strong>${safe(payment.dueDate)}</strong></div>
      <div class="line"><span>Paid date</span><strong>${safe(payment.paidDate || '—')}</strong></div>
      <div class="line"><span>Method</span><strong>${safe(payment.method || '—')}</strong></div>
      <div class="line"><span>Status</span><strong>${safe(payment.status || '—')}</strong></div>
    </section>

    <section class="amounts">
      <div class="line"><span>Amount due</span><strong>${safe(amountDue)}</strong></div>
      <div class="line paid"><span>AMOUNT PAID</span><strong>${safe(amountPaid)}</strong></div>
      <div class="line balance"><span>Remaining balance</span><strong>${safe(remaining)}</strong></div>
    </section>

    ${payment.notes ? `<section class="notes"><strong>Note:</strong> ${safe(payment.notes)}</section>` : ''}

    <footer class="footer">
      <div>Thank you for your payment.</div>
      <div class="thank-you">RIIROOW APARTMENTS MANAGEMENT</div>
      <div>Computer-generated payment receipt</div>
    </footer>
  </main>
</body>
</html>`);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
    }, 600);
  };

  const printLease = async (lease) => {
    const printWindow = window.open('', '_blank', 'width=900,height=1000');

    if (!printWindow) {
      setError('Please allow pop-ups to print the lease document.');
      return;
    }

    let tenant = tenants.find(
      (item) => String(item.id) === String(lease.tenantId)
    );

    try {
      const latestTenants = await requestJson('/api/tenants');
      if (Array.isArray(latestTenants)) {
        const refreshedTenant = latestTenants.find(
          (item) => String(item.id) === String(lease.tenantId)
        );
        if (refreshedTenant) tenant = refreshedTenant;
      }
    } catch {
      // Use the tenant data already loaded in the dashboard.
    }

    let leaseDocumentsQrDataUrl = '';
    let leaseDocumentsQrUnavailableReason = '';
    const leaseIdIsUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(lease.id || ''));
    if (leaseIdIsUuid) {
      try {
        const access = await requestJson(`/api/leases/${encodeURIComponent(lease.id)}/documents/access`, {
          method: 'POST',
          body: {},
        });
        const publicDocumentUrl = new URL(`${import.meta.env.BASE_URL}lease-documents/${access.token}`, window.location.origin).toString();
        leaseDocumentsQrDataUrl = await QRCode.toDataURL(publicDocumentUrl, {
          width: 220,
          margin: 2,
          errorCorrectionLevel: 'M',
        });
      } catch (accessError) {
        leaseDocumentsQrUnavailableReason = 'The lease document QR could not be generated. Management must check the migration, private Storage setup, and link status before printing a QR-enabled copy.';
        setError(accessError.message || 'Unable to prepare the lease document QR code. Please check the migration and try again.');
      }
    } else {
      leaseDocumentsQrUnavailableReason = 'The lease document QR is unavailable for local-only records. Use a Supabase-backed lease to create a permanent document archive.';
    }

    const tenantPhotoUrl = tenant?.photoUrl || '';
    const tenantName = tenant?.name || lease.tenantId || '—';
    const tenantEmail = tenant?.email || '—';
    const tenantPhone = tenant?.phone || '—';

    const safe = (value) =>
      String(value ?? '—')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

    const monthlyRent = formatCurrency(lease.monthlyRent);
    const securityDeposit = formatCurrency(lease.securityDeposit);
    const formatLeaseDate = (value) => {
      if (!value) return '—';
      const raw = String(value);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? new Date(`${raw}T12:00:00+03:00`)
        : new Date(raw);
      return Number.isNaN(date.getTime())
        ? raw
        : new Intl.DateTimeFormat('en-GB', {
            dateStyle: 'long',
            timeZone: 'Africa/Mogadishu',
          }).format(date);
    };

    let signingSession = null;
    let signingStatusVerified = false;
    try {
      const signingStatus = await requestJson(
        `/api/leases/${encodeURIComponent(lease.id)}/signing`
      );
      signingSession = signingStatus?.session || null;
      signingStatusVerified = true;
    } catch {
      // Fail closed: never print blank signature lines when execution status is unknown.
    }
    const isExecutedLease = signingStatusVerified &&
      signingSession?.status === 'signed' &&
      signingSession?.documentReady === true;
    const isSigningInProgress = signingStatusVerified &&
      signingSession &&
      !isExecutedLease;

    printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Riiroow Apartments Residential Lease Agreement - ${safe(lease.id)}</title>
  <style>
    @page {
      size: A4;
      margin: 18mm;
    }

    * {
      box-sizing: border-box;
    }

    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #222;
      max-width: 850px;
      margin: 0 auto;
      padding: 0;
      line-height: 1.5;
      font-size: 13px;
    }

    .header {
      text-align: center;
      border-bottom: 3px solid #222;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }

    .brand-logo {
      width: 180px;
      height: 78px;
      margin: 0 auto 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .brand-logo img {
      display: block;
      width: auto;
      height: auto;
      max-width: 180px;
      max-height: 78px;
      object-fit: contain;
    }

    .brand {
      font-size: 22px;
      font-weight: 800;
      letter-spacing: 1px;
      margin: 0;
    }

    .subtitle {
      font-size: 18px;
      margin: 5px 0;
      font-weight: 600;
    }

    .lease-id {
      font-size: 12px;
      color: #666;
      margin-top: 8px;
    }

    h2 {
      font-size: 17px;
      margin-top: 25px;
      margin-bottom: 12px;
      padding-bottom: 6px;
      border-bottom: 1px solid #bbb;
    }

    .tenant-photo-wrap {
      margin: 0 0 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .tenant-photo {
      display: block;
      width: 104px;
      height: 124px;
      object-fit: cover;
      object-position: center;
      border: 1px solid #ddd;
      border-radius: 6px;
    }
    .details {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0 35px;
    }

    .detail {
      padding: 8px 0;
      border-bottom: 1px solid #eee;
    }

    .label {
      font-weight: 700;
    }

    .clause {
      margin: 10px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .agreement-clauses > h2 {
      break-after: avoid;
      page-break-after: avoid;
    }

    .execution-record {
      margin: 30px 0;
      padding: 14px;
      border: 1px solid #999;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .execution-record h2 {
      margin-top: 0;
    }

    .renewal-note {
      margin: 10px 0 0;
      font-weight: 700;
      text-align: center;
    }

    .notes {
      min-height: 70px;
      border: 1px solid #ccc;
      padding: 12px;
      white-space: pre-wrap;
    }

    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 30px;
      margin-top: 55px;
      align-items: end;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .signature {
      position: relative;
      border-top: 1px solid #222;
      height: 75pt;
      min-height: 75pt;
      padding: 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .signature-title {
      position: absolute;
      top: 6pt;
      left: 0;
      right: 0;
      line-height: 12pt;
    }

    .signature-mark-space {
      position: absolute;
      top: 17pt;
      left: 0;
      width: 100%;
      height: 24pt;
    }

    .signature-name {
      position: absolute;
      top: 44pt;
      left: 0;
      right: 0;
      line-height: 12pt;
    }

    .signature-date {
      position: absolute;
      top: 62pt;
      left: 0;
      right: 0;
      line-height: 10pt;
      font-size: 11px;
    }

    .lease-signature-image {
      display: block;
      width: 260px;
      max-width: 100%;
      height: 85px;
      object-fit: contain;
      object-position: left center;
      margin: -8px 0 0;
    }

    .footer {
      margin-top: 45px;
      padding-top: 12px;
      border-top: 1px solid #ccc;
      text-align: center;
      font-size: 11px;
      color: #666;
    }

    .status {
      font-weight: 700;
    }

    .lease-documents-qr {
      margin-top: 28px;
      padding-top: 18px;
      border-top: 1px solid #ccc;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .lease-documents-qr img {
      width: 170px;
      height: 170px;
      object-fit: contain;
      margin: 10px auto;
    }

    .lease-documents-qr p {
      max-width: 520px;
      margin: 6px auto;
      font-size: 11px;
      color: #555;
    }

    @media print {
      body {
        padding: 0;
        margin: 0;
        max-width: none;
      }

      .brand-logo {
        width: 180px;
        height: 78px;
      }

      .brand-logo img {
        max-width: 180px;
        max-height: 78px;
      }

      .header,
      h2,
      .details,
      .notes,
      .signatures {
        break-inside: avoid;
      }

      .no-print {
        display: none;
      }
    }
  </style>
</head>

<body>
  <div class="header">
    <div class="brand-logo">
      <img src="${window.location.origin}${import.meta.env.BASE_URL}riiroow-logo.png" alt="Riiroow Apartments">
    </div>
    <h1 class="brand">RIIROOW APARTMENTS</h1>
    <div class="subtitle">RESIDENTIAL LEASE AGREEMENT</div>
    ${isLeaseRenewal(lease) ? `<p class="renewal-note">${safe(LEASE_RENEWAL_STATEMENT)}</p>` : ''}
    <div class="lease-id">Lease ID: ${safe(lease.id)}</div>
  </div>

  <h2>1. Tenant Information</h2>
  ${tenantPhotoUrl ? '<div class="tenant-photo-wrap"><img class="tenant-photo" src="' + safe(tenantPhotoUrl) + '" alt="Tenant photo"></div>' : ''}
  <div class="details">
    <div class="detail">
      <span class="label">Tenant Name:</span> ${safe(tenantName)}
    </div>
    <div class="detail">
      <span class="label">Phone:</span> ${safe(tenantPhone)}
    </div>
    <div class="detail">
      <span class="label">Email:</span> ${safe(tenantEmail)}
    </div>
    <div class="detail">
      <span class="label">Unit Number:</span> ${safe(lease.unitNumber)}
    </div>
  </div>

  <h2>2. Lease Term</h2>
  <div class="details">
    <div class="detail">
      <span class="label">Start Date:</span> ${safe(formatLeaseDate(lease.startDate))}
    </div>
    <div class="detail">
      <span class="label">End Date:</span> ${safe(lease.endDate ? formatLeaseDate(lease.endDate) : 'Not specified')}
    </div>
    <div class="detail">
      <span class="label">Lease Status:</span>
      <span class="status">${safe(lease.status)}</span>
    </div>
  </div>

  <h2>3. Rent and Security Deposit</h2>
  <div class="details">
    <div class="detail">
      <span class="label">Monthly Rent:</span> ${safe(monthlyRent)}
    </div>
    <div class="detail">
      <span class="label">Security Deposit:</span> ${safe(securityDeposit)}
    </div>
  </div>

  <h2>Additional Notes</h2>
  <div class="notes">${safe(getLeaseAdditionalNotes(lease) || 'No additional notes.')}</div>

  <section class="agreement-clauses">
    <h2>4. Agreement Clauses</h2>
    ${(Array.isArray(lease.agreementClauses) && lease.agreementClauses.length ? lease.agreementClauses : LEASE_AGREEMENT_CLAUSES).map((clause) => `
      <div class="clause">
        <strong>${safe(clause.title)}</strong>
        <p>${safe(clause.body)}</p>
      </div>
    `).join('')}
  </section>

  ${isExecutedLease ? `
    <section class="execution-record">
      <h2>Execution Record</h2>
      <p><strong>EXECUTED LEASE.</strong> Both parties completed the electronic signing process.</p>
      <p>Tenant: ${safe(signingSession.tenantName || tenantName)} — ${safe(formatLeaseDate(signingSession.tenantSignedAt))} ${safe(signingSession.tenantSignedAt ? new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'Africa/Mogadishu' }).format(new Date(signingSession.tenantSignedAt)) + ' EAT' : '')}</p>
      <p>Manager: ${safe(signingSession.managerName || 'Riiroow Apartments Management')} — ${safe(formatLeaseDate(signingSession.managerSignedAt))} ${safe(signingSession.managerSignedAt ? new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'Africa/Mogadishu' }).format(new Date(signingSession.managerSignedAt)) + ' EAT' : '')}</p>
      <p>The executed PDF with signature images is available in the Lease Document Archive below. This printout is a lease copy, not a replacement for that signed PDF.</p>
    </section>
  ` : isSigningInProgress ? `
    <section class="execution-record">
      <h2>Signing Status</h2>
      <p><strong>${signingSession.status === 'signed' ? 'SIGNING RECORD INCOMPLETE — VERIFY BEFORE RELYING ON THIS COPY.' : 'SIGNING IN PROGRESS — NOT AN EXECUTED LEASE.'}</strong></p>
      <p>Tenant signed: ${signingSession.tenantSignedAt ? safe(formatLeaseDate(signingSession.tenantSignedAt)) : 'Not yet signed'}</p>
      <p>Manager signed: ${signingSession.managerSignedAt ? safe(formatLeaseDate(signingSession.managerSignedAt)) : 'Not yet signed'}</p>
      <p>This document is not the final executed lease.</p>
    </section>
  ` : signingStatusVerified ? `
    <h2>Signatures and Acknowledgement</h2>
    <p>The parties confirm that they have read, understood and agreed to the terms and conditions of this lease agreement.</p>
    <div class="signatures">
      <div class="signature">
        <strong class="signature-title">Tenant Signature</strong>
        <div class="signature-mark-space"></div>
        <div class="signature-name">Name: ${safe(tenantName)}</div>
        <div class="signature-date">Date: ____________________</div>
      </div>
      <div class="signature">
        <strong class="signature-title">Riiroow Apartments Management</strong>
        <div class="signature-mark-space"></div>
        <div class="signature-name">Name: ____________________</div>
        <div class="signature-date">Date: ____________________</div>
      </div>
    </div>
  ` : `
    <section class="execution-record">
      <h2>Signing Status Not Verified</h2>
      <p><strong>DO NOT TREAT THIS COPY AS PROOF THAT THE LEASE IS UNSIGNED.</strong> The signing status could not be checked. Verify the signing record before using this document for execution.</p>
    </section>
  `}

  <div class="footer">
    Riiroow Apartments Management — Residential Lease Agreement
  </div>

  <section class="lease-documents-qr">
    <h2>Lease Document Archive</h2>
    ${leaseDocumentsQrDataUrl
      ? `<img src="${safe(leaseDocumentsQrDataUrl)}" alt="QR code to this lease's scanned documents">
         <p>Scan this code to view scanned documents attached to this specific lease.</p>
         <p>Anyone with this QR code or link can access these documents until management revokes or regenerates the link.</p>`
      : `<p>${safe(leaseDocumentsQrUnavailableReason)}</p>`}
  </section>
</body>
</html>`);

    printWindow.document.close();
    printWindow.focus();

    const imageLoads = Array.from(printWindow.document.images).map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    });

    await Promise.race([
      Promise.all(imageLoads),
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);

    if (!printWindow.closed) {
      printWindow.focus();
      printWindow.print();
    }
  };

  const beginEditLease = (lease) => {
    setEditingLeaseId(lease.id);
    setLeaseForm({
      tenantId: lease.tenantId ?? '',
      unitId: lease.unitId ?? '',
      unitNumber: lease.unitNumber ?? '',
      startDate: lease.startDate ?? todayIso(),
      endDate: lease.endDate ?? '',
      monthlyRent: lease.monthlyRent ?? '',
      securityDeposit: lease.securityDeposit ?? '',
      status: lease.status ?? 'Active',
      language: lease.documentLanguage ?? lease.document_language ?? 'en',
      notes: lease.notes ?? '',
      notesTranslations: lease.notesTranslations || {},
      agreementClauses: Array.isArray(lease.agreementClauses) && lease.agreementClauses.length ? lease.agreementClauses.map((clause) => ({ title: clause.title || '', body: clause.body || '', translations: clause.translations || {} })) : LEASE_AGREEMENT_CLAUSES.map((clause) => ({ ...clause })),
    });
    setActiveTab('leases');
  };

  const cancelEditLease = () => {
    setEditingLeaseId(null);
    setLeaseForm(emptyLeaseForm);
  };

  const handleRenewLease = (lease) => {
    const currentEndDate = lease.endDate ? String(lease.endDate).slice(0, 10) : '';

    setEditingLeaseId(lease.id);
    setLeaseForm({
      tenantId: lease.tenantId ?? '',
      unitId: lease.unitId ?? '',
      unitNumber: lease.unitNumber ?? '',
      startDate: currentEndDate || todayIso(),
      endDate: '',
      monthlyRent: lease.monthlyRent ?? '',
      securityDeposit: lease.securityDeposit ?? '',
      status: 'Active',
      language: lease.documentLanguage ?? lease.document_language ?? 'en',
      notes: `${lease.notes ? `${lease.notes} ` : ''}Lease renewed from ${currentEndDate || 'previous term'}.`,
      notesTranslations: {},
      agreementClauses: Array.isArray(lease.agreementClauses) && lease.agreementClauses.length ? lease.agreementClauses.map((clause) => ({ title: clause.title || '', body: clause.body || '', translations: clause.translations || {} })) : LEASE_AGREEMENT_CLAUSES.map((clause) => ({ ...clause })),
    });
    setActiveTab('leases');
    setInfoMessage(`Renewing lease ${lease.id}. Enter the new end date and save.`);
  };


  const handlePaymentSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const paidAmount = Number(paymentForm.paidAmount || 0);
      const payload = {
        tenantId: paymentForm.tenantId,
        unitId: paymentForm.unitId,
        unitNumber: Number(paymentForm.unitNumber),
        amount: Number(paymentForm.amount),
        paidAmount: 0,
        dueDate: paymentForm.dueDate,
        paidDate: null,
        status: paymentForm.status,
        method: paymentForm.method,
        notes: paymentForm.notes,
      };

      if (!payload.tenantId || !payload.unitId || !payload.unitNumber || !payload.amount) {
        throw new Error('Tenant, unit, and amount are required.');
      }
      if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > payload.amount) {
        throw new Error('Amount paid must be between zero and the amount due.');
      }
      if (paidAmount > 0 && !paymentForm.paidDate) {
        throw new Error('Enter the actual date the payment was received.');
      }
      if (paidAmount > 0 && !paymentForm.method) {
        throw new Error('Select the payment method used.');
      }

      if (editingPaymentId) {
        await requestJson(`/api/payments/${editingPaymentId}`, {
          method: 'PATCH',
          body: { ...payload, paidAmount: Number(paymentForm.paidAmount || 0), paidDate: paymentForm.paidDate || null },
        });
        setInfoMessage('Payment updated successfully.');
      } else {
        // Retry the exact original receipt after a failed submission. This avoids
        // duplicate obligations and prevents edited form values from changing it.
        let receiptDraft = pendingReceiptDraft;

        if (!receiptDraft) {
          let receiptKey = null;
          if (paidAmount > 0) {
            if (!globalThis.crypto?.randomUUID) {
              throw new Error('Secure receipt submission is unavailable in this browser. Please use a current browser.');
            }
            receiptKey = globalThis.crypto.randomUUID();
          }

          const createdPayment = await requestJson('/api/payments', {
            method: 'POST',
            body: payload,
          });
          const paymentId = createdPayment?.id;
          if (!paymentId) {
            throw new Error('The rent obligation was created, but its payment ID was not returned. Refresh the payment list before recording the receipt.');
          }

          if (paidAmount > 0) {
            const selectedUnit = (dashboard?.units || []).find(
              (unit) => String(unit.id) === String(paymentForm.unitId)
            );
            const propertyId = createdPayment?.property_id ??
              createdPayment?.propertyId ??
              selectedUnit?.propertyId ??
              selectedUnit?.property_id;
            if (!propertyId) {
              throw new Error('The rent obligation was created, but its property could not be identified. The receipt has not been recorded; contact an administrator before retrying.');
            }

            receiptDraft = {
              paymentId,
              idempotencyKey: receiptKey,
              tenantId: paymentForm.tenantId,
              propertyId,
              amount: paidAmount,
              receivedOn: paymentForm.paidDate,
              paymentMethod: paymentForm.method,
            };
            setPendingReceiptDraft(receiptDraft);
          }
        }

        if (receiptDraft) {
          await requestJson('/api/financial/receipts', {
            method: 'POST',
            headers: { 'Idempotency-Key': receiptDraft.idempotencyKey },
            body: {
              tenantId: receiptDraft.tenantId,
              propertyId: receiptDraft.propertyId,
              amount: receiptDraft.amount,
              receivedOn: receiptDraft.receivedOn,
              paymentMethod: receiptDraft.paymentMethod,
              idempotencyKey: receiptDraft.idempotencyKey,
              allocations: [{ paymentId: receiptDraft.paymentId, amount: receiptDraft.amount }],
              reviewNote: 'Receipt recorded directly from Add Payment.',
            },
          });
          setInfoMessage('Payment and receipt recorded successfully.');
        } else {
          setInfoMessage('Payment entry created successfully.');
        }
      }

      setPaymentForm(emptyPaymentForm);
      setEditingPaymentId(null);
      setPendingReceiptDraft(null);
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteUnit = async (unitId) => {
    if (!window.confirm('Delete this unit?')) return;
    try {
      await requestJson(`/api/units/${unitId}`, { method: 'DELETE' });
      setInfoMessage('Unit deleted.');
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteTenant = async (tenantId) => {
    if (String(user?.role || '').toLowerCase() === 'manager') {
      const tenant = (dashboard?.tenants || []).find((item) => String(item.id) === String(tenantId));
      if (!tenant) return;
      const reason = window.prompt(`Explain why tenant ${tenant.name} (Unit ${tenant.unitNumber}) should be deleted:`);
      if (reason === null) return;
      if (reason.trim().length < 3) {
        setError('Enter a reason of at least 3 characters for the tenant-deletion request.');
        return;
      }
      try {
        await submitManagerApprovalRequest({
          requestType: 'tenant_deletion',
          title: `Delete tenant ${tenant.name} — Unit ${tenant.unitNumber}`,
          reason: reason.trim(),
          details: { tenantId: tenant.id, tenantName: tenant.name, unitNumber: tenant.unitNumber },
        });
        setInfoMessage('Tenant-deletion request submitted to Admin. The tenant record has not been deleted.');
      } catch (requestError) {
        setError(requestError.message || 'Unable to submit the tenant-deletion request.');
      }
      return;
    }
    if (!window.confirm('Delete this tenant?')) return;
    try {
      await requestJson(`/api/tenants/${tenantId}`, { method: 'DELETE' });
      setInfoMessage('Tenant deleted.');
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const viewTenantPayments = async (tenant) => {
    try {
      setError('');
      setInfoMessage('');
      const data = await requestJson(`/api/tenants/${tenant.id}/payments`);
      setSelectedTenantPayments(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const deletePayment = async (paymentId) => {
    if (!window.confirm('Delete this payment record?')) return;
    try {
      await requestJson(`/api/payments/${paymentId}`, { method: 'DELETE' });
      setInfoMessage('Payment record deleted.');
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMaintenanceSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setInfoMessage('');

    try {
      const payload = {
        unitNumber: Number(maintenanceForm.unitNumber),
        title: maintenanceForm.title,
        description: maintenanceForm.description,
        priority: maintenanceForm.priority,
        status: maintenanceForm.status,
        assignedTechnician: maintenanceForm.assignedTechnician,
        requestDate: maintenanceForm.requestDate || todayIso(),
        dueDate: maintenanceForm.dueDate || null,
        completionDate: maintenanceForm.completionDate || null,
        reminderAt: maintenanceForm.reminderAt || null,
        notes: maintenanceForm.notes,
      };

      if (!payload.unitNumber || !payload.title) {
        throw new Error('Unit number and request title are required.');
      }

      if (editingMaintenanceId) {
        await requestJson(`/api/maintenance/${editingMaintenanceId}`, {
          method: 'PATCH',
          body: payload,
        });
        setInfoMessage('Maintenance request updated successfully.');
      } else {
        await requestJson('/api/maintenance', {
          method: 'POST',
          body: payload,
        });
        setInfoMessage('Maintenance request created successfully.');
      }

      setMaintenanceForm(emptyMaintenanceForm);
      setEditingMaintenanceId(null);
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateMaintenanceStatus = async (item, status) => {
    try {
      await requestJson(`/api/maintenance/${item.id}`, {
        method: 'PATCH',
        body: {
          unitNumber: Number(item.unitNumber),
          title: item.title,
          description: item.description || '',
          priority: item.priority,
          status,
          assignedTechnician: item.assignedTechnician || '',
          requestDate: item.requestDate || todayIso(),
          dueDate: item.dueDate || null,
          completionDate: status === 'Completed' ? (item.completionDate || todayIso()) : (item.completionDate || null),
          reminderAt: item.reminderAt || null,
          notes: item.notes || '',
        },
      });
      setInfoMessage(`Maintenance request marked ${status.toLowerCase()}.`);
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteMaintenance = async (maintenanceId) => {
    if (!window.confirm('Delete this maintenance request?')) return;
    try {
      await requestJson(`/api/maintenance/${maintenanceId}`, { method: 'DELETE' });
      setInfoMessage('Maintenance request deleted.');
      await fetchDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!qrUnitNumber || !qrTenantToken) {
      setQrTenantProfile(null);
      return undefined;
    }
    let active = true;
    requestJson(`/api/public/qr/${encodeURIComponent(qrUnitNumber)}/profile`, {
      headers: { Authorization: `Bearer ${qrTenantToken}` },
    })
      .then((profile) => { if (active) setQrTenantProfile(profile); })
      .catch((error) => {
        console.warn('Tenant QR profile could not be loaded:', error?.message || error);
        if (active) setQrTenantProfile(null);
      });
    return () => { active = false; };
  }, [qrUnitNumber, qrTenantToken]);

  if (qrUnitNumber) {
    const qrPageDir = qrLanguage === 'ar' ? 'rtl' : 'ltr';
    const paymentMethodOptions = [
      { value: 'Mobile Money', label: qrT.paymentMethodMobile },
      { value: 'Bank Transfer', label: qrT.paymentMethodBank },
      { value: 'Cash', label: qrT.paymentMethodCash },
      { value: 'Other', label: qrT.paymentMethodOther },
    ];
    const priorityOptions = [
      { value: 'Low', label: qrT.low },
      { value: 'Medium', label: qrT.medium },
      { value: 'High', label: qrT.high },
      { value: 'Emergency', label: qrT.emergency },
    ];

    return (
      <div className="auth-shell qr-tenant-page" dir={qrPageDir} lang={qrLanguage}>
        <div className="auth-card">
          <div className="qr-language-picker">
            <label htmlFor="qr-language-select">{qrT.languageLabel}</label>
            <select
              id="qr-language-select"
              value={qrLanguage}
              onChange={(event) => setQrLanguage(event.target.value)}
              aria-label={qrT.languageLabel}
            >
              <option value="en">{qrT.languageEnglish}</option>
              <option value="so">{qrT.languageSomali}</option>
              <option value="ar">{qrT.languageArabic}</option>
            </select>
          </div>

          <div className="brand-header">
            <div className="brand-mark">
              <img src={import.meta.env.BASE_URL + 'riiroow-logo.png'} alt="Riiroow Apartments logo" />
            </div>
            <div className="brand-copy">
              <p className="eyebrow">Riiroow Apartments</p>
              <h1>{qrT.unitLabel} {qrUnitNumber}</h1>
            </div>
          </div>

          <div className="auth-intro">
            {qrT.welcome.replace('{unitNumber}', qrUnitNumber)}
          </div>

          <section className="panel" style={{ marginTop: '14px', padding: '14px 16px' }}>
            <strong>{qrT.addToHomeTitle.replace('{unitNumber}', qrUnitNumber)}</strong>
            <p className="muted" style={{ margin: '8px 0 0' }}>{qrT.addToHomeIos}</p>
            <p className="muted" style={{ margin: '6px 0 0' }}>{qrT.addToHomeAndroid}</p>
            {deferredTenantInstallPrompt ? (
              <button
                type="button"
                className="primary-btn"
                style={{ marginTop: '12px' }}
                onClick={async () => {
                  await deferredTenantInstallPrompt.prompt();
                  await deferredTenantInstallPrompt.userChoice;
                  setDeferredTenantInstallPrompt(null);
                }}
              >
                {qrT.installApp.replace('{unitNumber}', qrUnitNumber)}
              </button>
            ) : null}
          </section>

          {qrTenantToken && !qrActiveService ? (
            <section className="qr-portal-home">
              <div className="qr-portal-profile">
                <div className="qr-portal-avatar">
                  {qrTenantProfile?.photoUrl ? <img src={qrTenantProfile.photoUrl} alt={qrT.profilePhotoAlt} /> : <span>{(qrTenantProfile?.name || 'T').trim().charAt(0).toUpperCase()}</span>}
                </div>
                <div className="qr-portal-profile-copy">
                  <small>{qrT.tenantProfile}</small>
                  <strong>{qrTenantProfile?.name || qrT.tenantAccess}</strong>
                  <span>{qrT.unitLabel} {qrUnitNumber}</span>
                </div>
                <span className="qr-portal-secure-dot" aria-label={qrT.securePortal} />
              </div>
              <section className="qr-portal-unit-card">
                <div className="qr-portal-unit-top"><span>{qrT.yourApartment}</span><b>● {qrT.active}</b></div>
                <strong>{qrUnitNumber}</strong>
                <div className="qr-portal-unit-bottom"><span>Riiroow Apartments</span><span>{qrT.tenantAccess}</span></div>
              </section>
              <div className="qr-portal-section-heading">
                <div><small>{qrT.whatNeed}</small><h2>{qrT.apartmentServices}</h2></div><span>{qrT.serviceCount}</span>
              </div>
              <div className="qr-portal-services">
                <button type="button" className="qr-portal-service" onClick={() => { setQrMaintenanceSuccess(false); setQrMaintenanceOpen(true); setQrActiveService('maintenance'); }}>
                  <span className="qr-portal-service-icon">⌁</span><span><strong>{qrT.maintenance}</strong><small>{qrT.maintenanceDescription}</small><em>{qrT.maintenanceTag}</em></span><b>›</b>
                </button>
                <button type="button" className="qr-portal-service" onClick={() => { setQrPaymentNotificationSuccess(false); setQrPaymentNotificationError(''); setQrActiveService('payment'); }}>
                  <span className="qr-portal-service-icon">＄</span><span><strong>{qrT.paymentNotification}</strong><small>{qrT.paymentDescription}</small><em>{qrT.paymentTag}</em></span><b>›</b>
                </button>
                <button type="button" className="qr-portal-service" onClick={() => { setQrMoveOutSuccess(false); setQrMoveOutError(''); setQrActiveService('moveout'); }}>
                  <span className="qr-portal-service-icon">↗</span><span><strong>{qrT.moveOutRequest}</strong><small>{qrT.moveOutDescriptionCard}</small><em>{qrT.moveOutTag}</em></span><b>›</b>
                </button>
                <button type="button" className="qr-portal-service" onClick={() => setQrActiveService('handover-history')}>
                  <span className="qr-portal-service-icon">▤</span><span><strong>{qrT.handoverRecords}</strong><small>{qrT.handoverDescription}</small><em>{qrT.handoverTag}</em></span><b>›</b>
                </button>
                <button type="button" className="qr-portal-service" onClick={() => setQrActiveService('lease-signing')}>
                  <span className="qr-portal-service-icon">▧</span><span><strong>{qrT.reviewSignLease}</strong><small>{qrT.leaseDescription}</small><em>{qrT.leaseNav}</em></span><b>›</b>
                </button>
              </div>
              <div className="qr-portal-reminder"><span>i</span><div><strong>{qrT.quickReminder}</strong><small>{qrT.paymentReminder}</small></div></div>
              <nav className="qr-portal-bottom-nav" aria-label={qrT.servicesNav}>
                <button type="button" className="active" onClick={() => setQrActiveService('')}><span>⌂</span><small>{qrT.homeNav}</small></button>
                <button type="button" onClick={() => { setQrMaintenanceSuccess(false); setQrMaintenanceOpen(true); setQrActiveService('maintenance'); }}><span>▦</span><small>{qrT.servicesNav}</small></button>
                <button type="button" onClick={() => setQrActiveService('lease-signing')}><span>▤</span><small>{qrT.leaseNav}</small></button>
              </nav>
            </section>
          ) : null}

          {qrTenantToken && qrActiveService === 'lease-signing' ? (
            <section className="panel" style={{ marginTop: '16px' }}>
              <div className="panel-header">
                <h3>{qrT.reviewSignLease}</h3>
                <button className="small-btn" type="button" onClick={() => setQrActiveService('')}>{qrT.backToServices}</button>
              </div>
              <LeaseSigning
                requestJson={requestJson}
                tenantAccessToken={qrTenantToken}
                unitNumber={qrUnitNumber}
                language={qrLanguage}
              />
            </section>
          ) : null}

          {qrTenantToken && qrActiveService === 'handover-history' ? (
            <TenantHandoverPortal
              requestJson={requestJson}
              token={qrTenantToken}
              unitNumber={qrUnitNumber}
              language={qrLanguage}
              backLabel={qrT.backToServices}
              onBack={() => setQrActiveService('')}
            />
          ) : null}

          {qrTenantToken && qrActiveService === 'maintenance' && qrMaintenanceSuccess ? (
            <section className="panel qr-form-panel" role="status" style={{ marginTop: '16px', padding: '28px 20px', textAlign: 'center' }}>
              <div aria-hidden="true" style={{ width: '88px', height: '88px', margin: '0 auto 16px', borderRadius: '50%', background: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '60px', fontWeight: 700 }}>
                ✓
              </div>
              <h2 style={{ color: '#15803d' }}>{qrT.maintenanceSuccessTitle}</h2>
              <p>{qrT.maintenanceSuccessMessage.replace('{unitNumber}', qrUnitNumber)}</p>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  setQrMaintenanceSuccess(false);
                  setQrMaintenanceOpen(false);
                  setQrActiveService('');
                }}
              >
                {qrT.backToServices}
              </button>
            </section>
          ) : null}

          {!qrTenantToken ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px' }}>
              <div className="panel-header">
                <h3>{qrT.verificationTitle}</h3>
              </div>
              <form className="crud-form" onSubmit={handleQrPaymentPinSubmit}>
                <label>
                  {qrT.tenantIdLabel}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span aria-hidden="true" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>TN-</span>
                    <input
                      type="text"
                      name="tenantId"
                      inputMode="numeric"
                      value={qrPaymentTenantId}
                      onChange={(event) => {
                        setQrPaymentTenantId(event.target.value.replace(/\D/g, '').slice(0, 6));
                        setQrPaymentPinError('');
                        setQrPaymentVerified(false);
                        setQrTenantToken('');
                      }}
                      autoComplete="off"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      aria-label={qrT.tenantIdAria}
                      aria-describedby="qr-payment-tenant-id-note"
                    />
                  </div>
                </label>
                <p id="qr-payment-tenant-id-note">{qrT.tenantIdHint}</p>
                <label>
                  {qrT.pinLabel}
                  <input
                    type="password"
                    name="pin"
                    inputMode="numeric"
                    value={qrPaymentPin}
                    onChange={(event) => {
                      setQrPaymentPin(event.target.value.replace(/\D/g, '').slice(0, 4));
                      setQrPaymentPinError('');
                      setQrPaymentVerified(false);
                      setQrTenantToken('');
                    }}
                    autoComplete="off"
                    maxLength={4}
                    aria-describedby="qr-payment-pin-note"
                  />
                </label>
                {qrPaymentPinError ? <p className="error-text" role="alert">{qrPaymentPinError}</p> : null}
                {qrPaymentVerified ? (
                  <p className="success-text" role="status">
                    {qrT.verifiedMessage}
                  </p>
                ) : null}
                <p id="qr-payment-pin-note">
                  {qrT.pinHint}
                </p>
                <div className="form-actions">
                  <button type="submit" className="primary-btn">{qrT.verifyPin}</button>
                </div>
              </form>
            </section>
          ) : null}

          {qrTenantToken && qrPaymentVerified && qrActiveService === 'payment' && qrPaymentNotificationSuccess ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px', textAlign: 'center' }}>
              <div style={{ color: '#15803d', fontSize: '56px', fontWeight: 700 }} aria-hidden="true">✓</div>
              <h3>{qrT.paymentSuccessTitle}</h3>
              <p>{qrT.paymentSuccessMessage}</p>
              <p>{qrT.paymentSuccessNote}</p>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setQrPaymentNotificationSuccess(false);
                  setQrPaymentNotificationError('');
                  setQrActiveService('');
                }}
              >
                {qrT.backToServices}
              </button>
            </section>
          ) : null}

          {qrTenantToken && qrPaymentVerified && qrActiveService === 'payment' && !qrPaymentNotificationSuccess ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px' }}>
              <div className="panel-header">
                <h3>{qrT.notifyPaymentTitle}</h3>
              </div>
              <p>{qrT.notifyPaymentDescription}</p>
              <form className="crud-form" onSubmit={handleQrPaymentNotificationSubmit}>
                <label>
                  {qrT.amountPaid}
                  <input
                    type="number"
                    name="amount"
                    min="0.01"
                    step="0.01"
                    required
                    value={qrPaymentNotificationForm.amount}
                    onChange={(event) => setQrPaymentNotificationForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))}
                  />
                </label>

                <label>
                  {qrT.paymentMethod}
                  <select
                    name="paymentMethod"
                    value={qrPaymentNotificationForm.paymentMethod}
                    onChange={(event) => setQrPaymentNotificationForm((current) => ({
                      ...current,
                      paymentMethod: event.target.value,
                    }))}
                  >
                    {paymentMethodOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <label>
                  {qrT.transactionReference} <span style={{ fontWeight: 400 }}>{qrT.optional}</span>
                  <input
                    type="text"
                    name="transactionReference"
                    maxLength={200}
                    value={qrPaymentNotificationForm.transactionReference}
                    onChange={(event) => setQrPaymentNotificationForm((current) => ({
                      ...current,
                      transactionReference: event.target.value,
                    }))}
                  />
                </label>

                {qrPaymentNotificationError ? (
                  <p className="error-text" role="alert">{qrPaymentNotificationError}</p>
                ) : null}

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      setQrPaymentNotificationError('');
                      setQrActiveService('');
                    }}
                  >
                    {qrT.backToServices}
                  </button>
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={qrPaymentNotificationSubmitting}
                  >
                    {qrPaymentNotificationSubmitting ? qrT.submitting : qrT.notifyManager}
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {qrTenantToken && qrPaymentVerified && qrActiveService === 'moveout' && qrMoveOutSuccess ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px', textAlign: 'center' }}>
              <div style={{ color: '#15803d', fontSize: '56px', fontWeight: 700 }} aria-hidden="true">✓</div>
              <h3>{qrT.moveOutSuccessTitle}</h3>
              <p>{qrT.moveOutSuccessMessage}</p>
              <p>{qrT.moveOutSuccessNote}</p>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setQrMoveOutSuccess(false);
                  setQrMoveOutError('');
                  setQrActiveService('');
                }}
              >
                {qrT.backToServices}
              </button>
            </section>
          ) : null}

          {qrTenantToken && qrPaymentVerified && qrActiveService === 'moveout' && !qrMoveOutSuccess ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px' }}>
              <div className="panel-header">
                <h3>{qrT.moveOutTitle}</h3>
              </div>
              <p>{qrT.moveOutDescription}</p>
              <form className="crud-form" onSubmit={handleQrMoveOutSubmit}>
                <label>
                  {qrT.requestedMoveOutDate}
                  <input
                    type="date"
                    name="requestedMoveOutDate"
                    required
                    value={qrMoveOutForm.requestedMoveOutDate}
                    onChange={(event) => setQrMoveOutForm((current) => ({
                      ...current,
                      requestedMoveOutDate: event.target.value,
                    }))}
                  />
                </label>

                <label>
                  {qrT.reason} <span style={{ fontWeight: 400 }}>{qrT.optional}</span>
                  <textarea
                    name="reason"
                    rows={3}
                    maxLength={1000}
                    value={qrMoveOutForm.reason}
                    onChange={(event) => setQrMoveOutForm((current) => ({
                      ...current,
                      reason: event.target.value,
                    }))}
                  />
                </label>

                {qrMoveOutError ? (
                  <p className="error-text" role="alert">{qrMoveOutError}</p>
                ) : null}

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      setQrMoveOutError('');
                      setQrActiveService('');
                    }}
                  >
                    {qrT.backToServices}
                  </button>
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={qrMoveOutSubmitting}
                  >
                    {qrMoveOutSubmitting ? qrT.submitting : qrT.submitMoveOutRequest}
                  </button>
                </div>
              </form>
            </section>
          ) : null}
          {qrTenantToken && qrActiveService === 'maintenance' && qrMaintenanceOpen ? (
            <section className="panel qr-form-panel" style={{ marginTop: '16px' }}>
              <div className="panel-header">
                <h3>{qrT.maintenanceTitle}</h3>
              </div>

              <form className="crud-form" onSubmit={handleQrMaintenanceSubmit}>
                <label>
                  {qrT.problemLabel}
                  <input
                    type="text"
                    name="title"
                    value={qrMaintenanceForm.title}
                    onChange={(e) =>
                      setQrMaintenanceForm((current) => ({
                        ...current,
                        title: e.target.value,
                      }))
                    }
                    placeholder={qrT.exampleProblem}
                    maxLength={200}
                  />
                </label>

                <label>
                  {qrT.detailsLabel} <span style={{ fontWeight: 400 }}>{qrT.optional}</span>
                  <textarea
                    name="description"
                    value={qrMaintenanceForm.description}
                    onChange={(e) =>
                      setQrMaintenanceForm((current) => ({
                        ...current,
                        description: e.target.value,
                      }))
                    }
                    placeholder={qrT.descriptionPlaceholder}
                    maxLength={5000}
                    rows={5}
                  />
                </label>

                <label>
                  {qrT.priority}
                  <select
                    name="priority"
                    value={qrMaintenanceForm.priority}
                    onChange={(e) =>
                      setQrMaintenanceForm((current) => ({
                        ...current,
                        priority: e.target.value,
                      }))
                    }
                  >
                    {priorityOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'grid', gap: '12px', marginTop: '8px' }}>
                  <div>
                    <strong>{qrT.voiceReport}</strong>
                    <div style={{ marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {!qrRecording ? (
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={startQrVoiceRecording}
                        >
                          {qrAudioBlob ? qrT.recordAgain : qrT.recordVoice}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={stopQrVoiceRecording}
                        >
                          {qrT.stopRecording}
                        </button>
                      )}

                      {qrAudioBlob ? (
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={discardQrVoiceRecording}
                        >
                          {qrT.discardRecording}
                        </button>
                      ) : null}
                    </div>

                    {qrAudioUrl ? (
                      <audio
                        controls
                        src={qrAudioUrl}
                        style={{ width: '100%', marginTop: '8px' }}
                      />
                    ) : null}
                  </div>

                  <label>
                    {qrT.photo} <span style={{ fontWeight: 400 }}>{qrT.optional}</span>
                    <input
                      type="file"
                      name="photo"
                      accept="image/*"
                    />
                  </label>

                  <label>
                    {qrT.video} <span style={{ fontWeight: 400 }}>{qrT.optional}</span>
                    <input
                      type="file"
                      name="video"
                      accept="video/*"
                    />
                  </label>

                  {qrMediaError ? (
                    <div style={{ color: '#b42318', fontSize: '14px' }}>
                      {qrMediaError}
                    </div>
                  ) : null}
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      setQrMaintenanceOpen(false);
                      setQrActiveService('');
                    }}
                  >
                    {qrT.backToServices}
                  </button>
                  <button type="submit" className="primary-btn">
                    {qrT.submitRequest}
                  </button>
                </div>
              </form>
            </section>
          ) : null}
        </div>
      </div>
    );
  }


  if (leaseDocumentsToken) {
    return <FormerTenantPortal accessToken={leaseDocumentsToken} />;
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand-header">
            <div className="brand-mark"><img src={`${import.meta.env.BASE_URL}riiroow-logo.png`} alt="Riiroow Apartments logo" /></div>
            <div className="brand-copy">
              <p className="eyebrow">Property Management</p>
              <h1>Riiroow Apartments</h1>
            </div>
          </div>

          <div className="auth-intro">
            Welcome back. Access your apartment operations dashboard.
          </div>

          <form onSubmit={handleLogin} className="auth-form" aria-live="polite" autoComplete="off">
            <label>
              Email
              <input name="email" type="email" autoComplete="off" placeholder="Enter your email" required />
            </label>
            <label>
              Password
              <input name="password" type="password" autoComplete="off" placeholder="Enter your password" required />
            </label>
            {error ? <p className="error-text" role="alert">{error}</p> : null}
            <button type="submit" className="primary-btn">Sign in to dashboard</button>
</form>

        </div>
      </div>
    );
  }

  const stats = dashboard?.stats || {};
  const units = dashboard?.units || [];
  const tenants = dashboard?.tenants || [];
  const leases = dashboard?.leases || [];
  const payments = dashboard?.payments || [];
  const maintenance = dashboard?.maintenance || [];
  const role = String(user?.role || '').toLowerCase();

  const navItems = [
    ['overview', 'Overview'],
    ['units', 'Units'],
    ['tenants', 'Tenants'],
    ['leases', 'Leases'],
    ['deposits', 'Security Deposits'],
    ['payments', 'Payments'],
    ['financial', 'Financial Management'],
    ['businessIntelligence', 'Business Intelligence'],
    ['propertyPassport', 'Property Passport'],
    ['propertyOperations', 'Handover & Tenant History'],
    ['documents', 'Document & Records'],
    ['propertyDocumentVault', 'Property Document Vault'],
    ['paymentNotifications', 'Payment Notifications'],
    ['moveOutRequests', 'Move-out Requests'],
    ['formerTenantRequests', 'Former Tenant Requests'],
    ['approvalRequests', 'Approval Requests'],
    ['managerTasks', 'Manager Workspace'],
    ['propertyInspections', 'Property Inspections'],
    ['occupancyVacancy', 'Occupancy & Vacancy'],
    ['maintenancePerformance', 'Maintenance Performance'],
    ['maintenance', 'Maintenance'],
    ['reports', 'Reports'],
    ['userManagement', 'User Management'],
    ['documentBranding', 'Document Branding'],
  ].filter(([key]) => {
    if (role === 'admin') return true;
    if (role === 'manager') return ['overview', 'units', 'tenants', 'leases', 'deposits', 'payments', 'propertyOperations', 'documents', 'paymentNotifications', 'moveOutRequests', 'formerTenantRequests', 'maintenance', 'maintenancePerformance', 'approvalRequests', 'managerTasks', 'propertyInspections', 'occupancyVacancy', 'documentBranding'].includes(key);
    if (role === 'accountant') return ['overview', 'payments', 'financial', 'leases', 'deposits', 'reports'].includes(key);
    if (role === 'maintenance') return ['overview', 'units', 'maintenance', 'propertyPassport'].includes(key);
    return false;
  });

  const beginEditUnit = (unit) => {
    setEditingUnitId(unit.id);
    setUnitForm({
      unitNumber: String(unit.unitNumber),
      floor: String(unit.floor),
      bedrooms: String(unit.bedrooms),
      bathrooms: String(unit.bathrooms || 2),
      rent: String(unit.rent),
      status: unit.status,
      occupancy: unit.occupancy,
    });
    setActiveTab('units');
  };

  const beginEditTenant = (tenant) => {
    setTenantPhotoFile(null);
    setEditingTenantId(tenant.id);
    setTenantForm({
      name: tenant.name,
      email: tenant.email || '',
      phone: tenant.phone || '',
      unitId: tenant.unitId || units.find((unit) => Number(unit.unitNumber) === Number(tenant.unitNumber))?.id || '',
      unitNumber: String(tenant.unitNumber || ''),
      moveInDate: tenant.moveInDate || '',
      status: tenant.status,
    });
    setActiveTab('tenants');
  };

  const beginEditPayment = (payment) => {
    const selectedTenant = tenants.find((tenant) => String(tenant.id) === String(payment.tenantId));
    const selectedUnit = units.find((unit) => (
      (payment.unitId && String(unit.id) === String(payment.unitId))
      || Number(unit.unitNumber) === Number(payment.unitNumber)
    ));
    setEditingPaymentId(payment.id);
    setPaymentForm({
      tenantId: payment.tenantId || '',
      unitId: payment.unitId || selectedTenant?.unitId || selectedUnit?.id || '',
      unitNumber: String(payment.unitNumber || ''),
      amount: String(payment.amount || ''),
      paidAmount: String(payment.paidAmount ?? ''),
      dueDate: payment.dueDate || todayIso(),
      paidDate: payment.paidDate || '',
      status: payment.status,
      method: payment.method || 'ACH',
      notes: payment.notes || '',
    });
    setActiveTab('payments');
  };

  const beginEditMaintenance = (item) => {
    setEditingMaintenanceId(item.id);
    setMaintenanceForm({
      unitNumber: String(item.unitNumber || ''),
      title: item.title || '',
      description: item.description || '',
      priority: item.priority || 'Medium',
      status: item.status || 'Pending',
      assignedTechnician: item.assignedTechnician || '',
      requestDate: item.requestDate || item.createdAt || todayIso(),
      dueDate: item.dueDate || '',
      completionDate: item.completionDate || '',
      reminderAt: item.reminderAt || '',
      notes: item.notes || '',
    });
    setActiveTab('maintenance');
  };

  const setUnitValue = (field, value) => setUnitForm((prev) => ({ ...prev, [field]: value }));
  const setTenantValue = (field, value) => setTenantForm((prev) => ({ ...prev, [field]: value }));
  const setPaymentValue = (field, value) => setPaymentForm((prev) => ({ ...prev, [field]: value }));
  const loadManagerPaymentNotifications = async () => {
    setPaymentNotificationsLoading(true);
    setPaymentNotificationsError('');
    try {
      const result = await requestJson('/api/manager/payment-notifications');
      setManagerPaymentNotifications(Array.isArray(result) ? result : []);
    } catch (err) {
      setPaymentNotificationsError(err.message || 'Unable to load payment notifications.');
    } finally {
      setPaymentNotificationsLoading(false);
    }
  };

  const handlePaymentNotificationReview = async (notification, action) => {
    const notificationId = String(notification.id || '');
    if (!notificationId) return;

    const actionLabels = { Rejected: 'reject this payment notification' };
    if (!window.confirm(`Are you sure you want to ${actionLabels[action] || 'review this notification'}?`)) {
      return;
    }

    setPaymentReviewBusyId(notificationId);
    setPaymentNotificationsError('');
    try {
      await requestJson(`/api/manager/payment-notifications/${encodeURIComponent(notificationId)}`, {
        method: 'PATCH',
        body: {
          action,
          reviewNote: paymentReviewNote[notificationId] || '',
        },
      });
      await loadManagerPaymentNotifications();
      setInfoMessage('Payment notification reviewed successfully.');
    } catch (err) {
      setPaymentNotificationsError(err.message || 'Unable to review this payment notification.');
    } finally {
      setPaymentReviewBusyId('');
    }
  };

  const handleManagerRecordNotification = async (notification) => {
    const notificationId = String(notification?.id || '');
    if (!notificationId) return;
    const receivedOn = window.prompt('Confirm the actual date the payment was received (YYYY-MM-DD):', todayIso());
    if (receivedOn === null) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) {
      setPaymentNotificationsError('Enter the actual receipt date in YYYY-MM-DD format.');
      return;
    }
    const paymentMethod = window.prompt('Confirm the actual payment method:', notification.payment_method || 'Mobile Money');
    if (paymentMethod === null) return;
    if (!['Mobile Money', 'Bank Transfer', 'Cash', 'Other'].includes(paymentMethod.trim())) {
      setPaymentNotificationsError('Choose Mobile Money, Bank Transfer, Cash, or Other.');
      return;
    }
    const idempotencyKey = globalThis.crypto?.randomUUID?.();
    if (!idempotencyKey) {
      setPaymentNotificationsError('Secure receipt recording is unavailable in this browser.');
      return;
    }
    setPaymentReviewBusyId(notificationId);
    setPaymentNotificationsError('');
    try {
      await requestJson(`/api/manager/payment-notifications/${encodeURIComponent(notificationId)}/record-receipt`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          amount: notification.amount,
          receivedOn,
          paymentMethod: paymentMethod.trim(),
          transactionReference: notification.transaction_reference || '',
          reviewNote: paymentReviewNote[notificationId] || '',
          idempotencyKey,
        },
      });
      await loadManagerPaymentNotifications();
      setInfoMessage('Actual receipt confirmed and recorded from the tenant notification.');
    } catch (recordError) {
      setPaymentNotificationsError(recordError.message || 'Unable to record the confirmed receipt.');
    } finally {
      setPaymentReviewBusyId('');
    }
  };

  const loadManagerMoveOutRequests = async () => {
    setMoveOutRequestsLoading(true);
    setMoveOutRequestsError('');
    try {
      const result = await requestJson('/api/manager/move-out-requests');
      setManagerMoveOutRequests(Array.isArray(result?.requests) ? result.requests : []);
    } catch (err) {
      setMoveOutRequestsError(err.message || 'Unable to load move-out requests.');
    } finally {
      setMoveOutRequestsLoading(false);
    }
  };

  const handleMoveOutRequestReview = async (request, action) => {
    const requestId = String(request.id || '');
    if (!requestId) return;

    const actionLabel = action === 'Approved' ? 'approve' : 'reject';
    if (!window.confirm(`Are you sure you want to ${actionLabel} this move-out request? This will not terminate the lease.`)) {
      return;
    }

    setMoveOutReviewBusyId(requestId);
    setMoveOutRequestsError('');
    try {
      await requestJson(`/api/manager/move-out-requests/${encodeURIComponent(requestId)}`, {
        method: 'PATCH',
        body: {
          action,
          reviewNote: moveOutReviewNote[requestId] || '',
        },
      });
      await loadManagerMoveOutRequests();
      setInfoMessage(`Move-out request ${action.toLowerCase()}. The lease has not been terminated.`);
    } catch (err) {
      setMoveOutRequestsError(err.message || 'Unable to review this move-out request.');
    } finally {
      setMoveOutReviewBusyId('');
    }
  };
  const setMaintenanceValue = (field, value) => setMaintenanceForm((prev) => ({ ...prev, [field]: value }));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark"><img src={`${import.meta.env.BASE_URL}riiroow-logo.png`} alt="Riiroow Apartments logo" /></div>
          <div>
            <p className="eyebrow">Apartment</p>
            <h2>Riiroow</h2>
          </div>
        </div>

        <nav className="nav">
          {navItems.map(([key, label]) => (
            <button
              key={key}
              className={activeTab === key ? 'nav-btn active' : 'nav-btn'}
              onClick={() => {
                setActiveTab(key);
                if (key === 'paymentNotifications') void loadManagerPaymentNotifications();
                if (key === 'moveOutRequests') void loadManagerMoveOutRequests();
                if (key === 'userManagement') {
                  setUsersLoading(true);
                  setUserManagementError('');
                  void requestJson('/api/users')
                    .then((rows) => setManagedUsers(Array.isArray(rows) ? rows : []))
                    .catch((loadError) => setUserManagementError(loadError.message || 'Unable to load users.'))
                    .finally(() => setUsersLoading(false));
                }
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="user-card">
          <p>Signed in as</p>
          <strong>{user.name}</strong>
          <span>{user.role}</span>
          <button
            className="ghost-btn"
            onClick={() => {
              setUser(null);
              setToken('');
              setDashboard(null);
              setError('');
              setInfoMessage('');
            }}
          >
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Dashboard</p>
            <h1>Apartment Management System</h1>
          </div>
          <div className="header-actions">
            <span className="status-pill">{stats.totalUnits ?? 0} Units · {stats.occupiedUnits ?? 0} Occupied</span>
            <button type="button" className="secondary-btn" onClick={() => shareViaWhatsApp('Hello, I would like to contact Riiroow Apartments management.')}>
              Contact via WhatsApp
            </button>
          </div>
        </header>

        {error ? <div className="notice error" role="alert">{error}</div> : null}
        {infoMessage ? <div className="notice success" role="status">{infoMessage}</div> : null}

        {loading ? <DashboardLoading /> : (
          <>
            {activeTab === 'managerTasks' ? <ManagerDailyPlanner requestJson={requestJson} dashboard={dashboard} user={user} /> : null}
            {activeTab === 'propertyInspections' && ['admin', 'manager'].includes(role) ? <PropertyInspections requestJson={requestJson} requestDocumentDownload={requestDocumentDownload} units={units} tenants={tenants} leases={leases} user={user} /> : null}
            {activeTab === 'maintenancePerformance' && ['admin', 'manager'].includes(role) ? <MaintenancePerformanceTracker maintenance={maintenance} /> : null}
            {activeTab === 'occupancyVacancy' && ['admin', 'manager'].includes(role) ? <OccupancyVacancyManagement units={units} tenants={tenants} leases={leases} requestJson={requestJson} role={role} /> : null}

            {activeTab === 'documentBranding' && role === 'admin' ? <DocumentBrandingSettings requestJson={requestJson} /> : null}
            {activeTab === 'documentBranding' && role === 'manager' ? <ManagerStampSettings requestJson={requestJson} /> : null}

            {activeTab === 'userManagement' && role === 'admin' ? (
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Administration</p>
                    <h2>User Management</h2>
                    <p className="muted">View staff accounts and securely reset account passwords.</p>
                  </div>
                  <button type="button" className="secondary-btn" onClick={() => {
                    setUsersLoading(true);
                    setUserManagementError('');
                    void requestJson('/api/users')
                      .then((rows) => setManagedUsers(Array.isArray(rows) ? rows : []))
                      .catch((loadError) => setUserManagementError(loadError.message || 'Unable to load users.'))
                      .finally(() => setUsersLoading(false));
                  }} disabled={usersLoading}>Refresh</button>
                </div>
                {userManagementError ? <div className="notice error" role="alert">{userManagementError}</div> : null}
                {usersLoading ? <p>Loading user accounts...</p> : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>New password</th><th>Action</th></tr></thead>
                      <tbody>
                        {managedUsers.map((managedUser) => (
                          <tr key={managedUser.id}>
                            <td>{managedUser.name || '—'}</td>
                            <td>{managedUser.email || '—'}</td>
                            <td>{managedUser.role || '—'}</td>
                            <td>{managedUser.is_active === false ? 'Inactive' : 'Active'}</td>
                            <td>
                              <input
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={128}
                                value={userPasswordDrafts[managedUser.id] || ''}
                                onChange={(event) => setUserPasswordDrafts((current) => ({ ...current, [managedUser.id]: event.target.value }))}
                                placeholder="At least 8 characters"
                                aria-label={`New password for ${managedUser.email || managedUser.name}`}
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="small-btn"
                                disabled={userPasswordBusyId === managedUser.id || (userPasswordDrafts[managedUser.id] || '').length < 8}
                                onClick={async () => {
                                  const newPassword = userPasswordDrafts[managedUser.id] || '';
                                  if (!window.confirm(`Change the password for ${managedUser.email}?`)) return;
                                  setUserPasswordBusyId(managedUser.id);
                                  setUserManagementError('');
                                  try {
                                    await requestJson(`/api/users/${encodeURIComponent(managedUser.id)}/password`, { method: 'PUT', body: { password: newPassword } });
                                    setUserPasswordDrafts((current) => ({ ...current, [managedUser.id]: '' }));
                                    setInfoMessage(`Password updated for ${managedUser.email}.`);
                                  } catch (updateError) {
                                    setUserManagementError(updateError.message || 'Unable to update password.');
                                  } finally {
                                    setUserPasswordBusyId('');
                                  }
                                }}
                              >{userPasswordBusyId === managedUser.id ? 'Saving...' : 'Change password'}</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ) : null}

            {activeTab === 'overview' ? (
              <>
                <section className="stats-grid">
                  <StatCard label="Occupancy" value={`${stats.occupancyRate ?? 0}%`} detail={`${stats.occupiedUnits ?? 0} of ${stats.totalUnits ?? 0} units occupied`} tone="blue" />
                  <StatCard label="Monthly Rent" value={formatCurrency(stats.totalMonthlyRent)} detail="Gross scheduled rent" tone="green" />
                  <StatCard label="Outstanding" value={formatCurrency(stats.overduePayments)} detail="Due or overdue balances" tone="amber" />
                  <StatCard label="Open Maintenance" value={String(stats.openMaintenance ?? 0)} detail="Active service requests" tone="red" />

                </section>

                <section className="stats-grid">
                  <StatCard
                    label="Security Deposits Agreed"
                    value={depositOverview.loaded ? formatCurrency(depositOverview.agreedDeposit) : 'Loading...'}
                    detail="Total required under recorded leases"
                    tone="blue"
                  />
                  <StatCard
                    label="Security Deposits Received"
                    value={depositOverview.loaded ? formatCurrency(depositOverview.depositReceived) : 'Loading...'}
                    detail="Recorded deposit payments only"
                    tone="green"
                  />
                  <StatCard
                    label="Outstanding Deposits"
                    value={depositOverview.loaded ? formatCurrency(depositOverview.outstandingDeposit) : 'Loading...'}
                    detail="Agreed deposits not yet received"
                    tone="amber"
                  />
                  <StatCard
                    label="Available Deposits"
                    value={depositOverview.loaded ? formatCurrency(depositOverview.availableDeposit) : 'Loading...'}
                    detail="Received deposits less deductions and refunds"
                    tone="red"
                  />
                </section>

                <section className="panel-grid two-col">
                  <div className="panel">
                    <div className="panel-header">
                      <h3>Property snapshot</h3>
                    </div>
                    <div className="mini-list">
                      <div><span>Units</span><strong>{stats.totalUnits ?? 0}</strong></div>
                      <div><span>Vacant</span><strong>{stats.vacantUnits ?? 0}</strong></div>
                      {role !== 'admin' && role !== 'manager' && (
                        <div><span>Collected this month</span><strong>{formatCurrency(stats.collectedThisMonth ?? 0)}</strong></div>
                      )}
                      {role !== 'manager' && (
                        <div><span>Collected this year</span><strong>{formatCurrency(stats.collectedThisYear ?? 0)}</strong></div>
                      )}
                      <div><span>Current month rent paid</span><strong>{formatCurrency(stats.currentMonthRentPaid ?? 0)}</strong></div>
                      <div><span>Outstanding rent</span><strong>{formatCurrency(stats.overduePayments)}</strong></div>
                    </div>
                  </div>

                  <div className="panel">
                    <div className="panel-header">
                      <h3>Recent payment status</h3>
                    </div>
                    <ul className="list-slim">
                      {payments.length ? payments.slice(0, 4).map((payment) => (
                        <li key={payment.id}>
                          <span>Unit {payment.unitNumber}</span>
                          <span className={`tag ${getStatusClass(payment.status)}`}>{payment.status}</span>
                        </li>
                      )) : (
                        <li>
                          <span>No payment activity yet</span>
                        </li>
                      )}
                    </ul>
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Unit overview</h3>
                  </div>
                  <div className="table-wrap">
                    {units.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Unit</th>
                            <th>Floor</th>
                            <th>Bedrooms</th>
                            <th>Rent</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {units.map((unit) => (
                            <tr key={unit.id}>
                              <td>{unit.unitNumber}</td>
                              <td>{unit.floor}</td>
                              <td>{unit.bedrooms}</td>
                              <td>{formatCurrency(unit.rent)}</td>
                              <td><span className={`tag ${getStatusClass(unit.status)}`}>{unit.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState title="No units found" message="Add a unit to start tracking occupancy, rent, and maintenance." />
                    )}
                  </div>
                </section>
              </>
            ) : null}

            {activeTab === 'units' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <h3>{editingUnitId ? 'Edit unit' : 'Add unit'}</h3>
                  </div>
                  <form className="crud-form" onSubmit={handleUnitSubmit}>
                    <div className="form-grid">
                      <label>
                        Unit number
                        <input value={unitForm.unitNumber} onChange={(e) => setUnitValue('unitNumber', e.target.value)} required />
                      </label>
                      <label>
                        Floor
                        <input type="number" min="1" max="5" value={unitForm.floor} onChange={(e) => setUnitValue('floor', e.target.value)} required />
                      </label>
                      <label>
                        Bedrooms
                        <input type="number" min="1" value={unitForm.bedrooms} onChange={(e) => setUnitValue('bedrooms', e.target.value)} required />
                      </label>
                      <label>
                        Bathrooms
                        <input type="number" min="1" value={unitForm.bathrooms} onChange={(e) => setUnitValue('bathrooms', e.target.value)} required />
                      </label>
                      <label>
                        Monthly rent
                        <input type="number" min="0" value={unitForm.rent} onChange={(e) => setUnitValue('rent', e.target.value)} required />
                      </label>
                      <label>
                        Status
                        <select value={unitForm.status} onChange={(e) => setUnitValue('status', e.target.value)}>
                          <option value="occupied">Occupied</option>
                          <option value="vacant">Vacant</option>
                          <option value="maintenance">Maintenance</option>
                        </select>
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="primary-btn">{editingUnitId ? 'Save unit' : 'Add unit'}</button>
                      {editingUnitId ? (
                        <button type="button" className="secondary-btn" onClick={() => { setEditingUnitId(null); setUnitForm(emptyUnitForm); }}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </form>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Unit list</h3>
                    <button type="button" className="small-btn" onClick={printUnitQRCodes}>
                      Export QR Codes
                    </button>
                  </div>
                  <div className="table-wrap">
                    {units.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Unit</th>
                            <th>Floor</th>
                            <th>Bedrooms</th>
                            <th>Rent</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {units.map((unit) => (
                            <tr key={unit.id}>
                              <td>{unit.unitNumber}</td>
                              <td>{unit.floor}</td>
                              <td>{unit.bedrooms}</td>
                              <td>{formatCurrency(unit.rent)}</td>
                              <td><span className={`tag ${getStatusClass(unit.status)}`}>{unit.status}</span></td>
                              <td className="action-cell">
                                <button className="small-btn" onClick={() => beginEditUnit(unit)}>Edit</button>
                                {role === 'admin' ? <button className="small-btn danger" onClick={() => deleteUnit(unit.id)}>Delete</button> : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState title="No units available" message="Create a new apartment record to populate this list." />
                    )}
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === 'tenants' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <h3>{editingTenantId ? 'Edit tenant' : 'Add tenant'}</h3>
                  </div>
                  <form className="crud-form" onSubmit={handleTenantSubmit}>
                    <div className="form-grid">
                      <label>
                        Full name
                        <input value={tenantForm.name} onChange={(e) => setTenantValue('name', e.target.value)} required />
                      </label>
                      <label>
                        Apartment unit
                        <select
                          value={tenantForm.unitId}
                          onChange={(e) => {
                            const selectedUnit = units.find((unit) => String(unit.id) === e.target.value);
                            setTenantForm((prev) => ({
                              ...prev,
                              unitId: e.target.value,
                              unitNumber: selectedUnit ? String(selectedUnit.unitNumber) : '',
                            }));
                          }}
                          required
                        >
                          <option value="">Select a unit</option>
                          {units.map((unit) => {
                            const occupiedByAnotherTenant = tenants.some((tenant) => (
                              tenant.id !== editingTenantId
                              && tenant.status === 'Active'
                              && Number(tenant.unitNumber) === Number(unit.unitNumber)
                            ));
                            return (
                              <option key={unit.id} value={unit.id} disabled={occupiedByAnotherTenant}>
                                Unit {unit.unitNumber}{occupiedByAnotherTenant ? ' (Occupied)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <label>
                        Email
                        <input type="email" value={tenantForm.email} onChange={(e) => setTenantValue('email', e.target.value)} />
                      </label>
                      <label>
                        Phone
                        <input value={tenantForm.phone} onChange={(e) => setTenantValue('phone', e.target.value)} />
                      </label>
                      <label>
                        Move-in date
                        <input type="date" value={tenantForm.moveInDate} onChange={(e) => setTenantValue('moveInDate', e.target.value)} />
                      </label>
                      <label>
                        Status
                        <select value={tenantForm.status} onChange={(e) => setTenantValue('status', e.target.value)}>
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                          <option value="Pending">Pending</option>
                        </select>
                      </label>
                      <label>
                        Tenant photo (JPEG, PNG or WebP; max 5 MB)
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => setTenantPhotoFile(e.target.files?.[0] || null)}
                        />
                        {tenantPhotoFile ? <small>Selected: {tenantPhotoFile.name}</small> : null}
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="primary-btn">{editingTenantId ? 'Save tenant' : 'Add tenant'}</button>
                      {editingTenantId ? (
                        <button type="button" className="secondary-btn" onClick={() => { setEditingTenantId(null); setTenantForm(emptyTenantForm); setTenantPhotoFile(null); }}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </form>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Tenant roster</h3>
                  </div>
                  <div className="table-wrap">
                    {tenants.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Photo</th>
                            <th>Name</th>
                            <th>Unit</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tenants.map((tenant) => (
                            <tr key={tenant.id}>
                              <td>
                                {tenant.photoUrl && failedTenantPhotoUrls[tenant.id] !== tenant.photoUrl ? (
                                  <img
                                    src={tenant.photoUrl}
                                    alt={`${tenant.name} tenant`}
                                    width="44"
                                    height="44"
                                    style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "50%" }}
                                    onError={() => setFailedTenantPhotoUrls((previous) => ({
                                      ...previous,
                                      [tenant.id]: tenant.photoUrl,
                                    }))}
                                  />
                                ) : '?'}
                              </td>
                              <td>{tenant.name}</td>
                              <td>{tenant.unitNumber}</td>
                              <td>{tenant.email}</td>
                              <td>{tenant.phone}</td>
                              <td><span className={`tag ${getStatusClass(tenant.status)}`}>{tenant.status}</span></td>
                              <td className="action-cell">
                                <button className="small-btn" onClick={() => viewTenantPayments(tenant)}>Payments</button>
                                <button className="small-btn" onClick={() => shareViaWhatsApp(`Hello ${tenant.name}, this is Riiroow Apartments management regarding Unit ${tenant.unitNumber}.`, tenant.phone)}>WhatsApp</button>
                                <button className="small-btn" onClick={() => beginEditTenant(tenant)}>Edit</button>
                                <button className="small-btn danger" onClick={() => deleteTenant(tenant.id)}>{role === 'manager' ? 'Request deletion' : 'Delete'}</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState title="No tenants yet" message="Add a resident to begin managing occupancy records." />
                    )}
                  </div>
                </section>

                {selectedTenantPayments ? (
                  <section className="panel">
                    <div className="panel-header">
                      <h3>{selectedTenantPayments.tenant.name} payment history</h3>
                      <button className="secondary-btn" onClick={() => setSelectedTenantPayments(null)}>Close</button>
                    </div>
                    <div className="stats-grid">
                      <StatCard label="Total due" value={formatCurrency(selectedTenantPayments.totals.totalRentDue)} detail="Total rent due" tone="blue" />
                      <StatCard label="Total paid" value={formatCurrency(selectedTenantPayments.totals.totalPaid)} detail="Amount paid" tone="green" />
                      <StatCard label="Remaining" value={formatCurrency(selectedTenantPayments.totals.totalRemaining)} detail="Unpaid balance" tone="amber" />
                      <StatCard label="Outstanding" value={formatCurrency(selectedTenantPayments.totals.totalOutstanding)} detail="Outstanding payments" tone="amber" />
                      <StatCard label="Overdue" value={formatCurrency(selectedTenantPayments.totals.totalOverdue)} detail="Overdue payments" tone="red" />
                    </div>
                    <div className="table-wrap">
                      {selectedTenantPayments.payments.length ? (
                        <table>
                          <thead>
                            <tr>
                              <th>Amount Due</th>
                              <th>Amount Paid</th>
                              <th>Remaining</th>
                              <th>Due date</th>
                              <th>Paid date</th><th>Recorded</th>
                              <th>Status</th>
                              <th>Method</th>
                              <th>Unit</th>
                              <th>Notes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedTenantPayments.payments.map((payment) => (
                              <tr key={payment.id}>
                                <td>{formatCurrency(payment.amount)}</td>
                                <td>{formatCurrency(payment.paidAmount)}</td>
                                <td>{formatCurrency(payment.remainingAmount)}</td>
                                <td>{payment.dueDate || 'Ã¯Â¿Â½'}</td>
                                <td>{payment.paidDate || 'Ã¯Â¿Â½'}</td><td>{formatDateTime(payment.createdAt)}</td>
                                <td><span className={`tag ${getStatusClass(payment.status)}`}>{payment.status}</span></td>
                                <td>{payment.method || 'Ã¯Â¿Â½'}</td>
                                <td>{payment.unitNumber || 'Ã¯Â¿Â½'}</td>
                                <td>{payment.notes || 'Ã¯Â¿Â½'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <EmptyState title="No payments found" message="This tenant has no payment records yet." />
                      )}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : null}

            {activeTab === 'leases' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <h3>{editingLeaseId ? 'Edit lease' : 'Add lease'}</h3>
                  </div>
                  <form className="crud-form" onSubmit={handleLeaseSubmit}>
                    <div className="form-grid">
                      <label>
                        Tenant
                        <select
                          value={leaseForm.tenantId}
                          onChange={(e) => {
                            const selectedTenant = tenants.find(
                              (tenant) => String(tenant.id) === e.target.value
                            );

                            const selectedUnit = units.find((unit) =>
                              (selectedTenant?.unitId && String(unit.id) === String(selectedTenant.unitId))
                              || Number(unit.unitNumber) === Number(selectedTenant?.unitNumber)
                            );

                            setLeaseForm((prev) => ({
                              ...prev,
                              tenantId: e.target.value,
                              unitId: selectedUnit?.id || '',
                              unitNumber: selectedUnit ? String(selectedUnit.unitNumber) : '',
                              monthlyRent: selectedUnit?.rent ?? prev.monthlyRent,
                            }));
                          }}
                          required
                        >
                          <option value="">Select a tenant</option>
                          {tenants.map((tenant) => (
                            <option key={tenant.id} value={tenant.id}>
                              {tenant.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Unit
                        <select
                          value={leaseForm.unitId}
                          onChange={(e) => {
                            const selectedUnit = units.find(
                              (unit) => String(unit.id) === e.target.value
                            );

                            setLeaseForm((prev) => ({
                              ...prev,
                              unitId: e.target.value,
                              unitNumber: selectedUnit ? String(selectedUnit.unitNumber) : '',
                              monthlyRent: selectedUnit?.rent ?? prev.monthlyRent,
                            }));
                          }}
                          required
                        >
                          <option value="">Select a unit</option>
                          {units.map((unit) => (
                            <option key={unit.id} value={unit.id}>
                              {unit.unitNumber}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Start date
                        <input
                          type="date"
                          value={leaseForm.startDate}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            startDate: e.target.value,
                          }))}
                          required
                        />
                      </label>
                      <label>
                        Lease document language
                        <select value={leaseForm.language || 'en'} onChange={(e) => setLeaseForm((prev) => ({ ...prev, language: e.target.value }))}>
                          <option value="en">English</option>
                          <option value="so">Somali (Soomaali)</option>
                          <option value="ar">Arabic (العربية)</option>
                        </select>
                      </label>

                      <label>
                        End date
                        <input
                          type="date"
                          value={leaseForm.endDate}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            endDate: e.target.value,
                          }))}
                        />
                      </label>

                      <label>
                        Monthly rent
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={leaseForm.monthlyRent}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            monthlyRent: e.target.value,
                          }))}
                          required
                        />
                      </label>

                      <label>
                        Security deposit
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={leaseForm.securityDeposit}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            securityDeposit: e.target.value,
                          }))}
                        />
                      </label>

                      <label>
                        Status
                        <select
                          value={leaseForm.status}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            status: e.target.value,
                          }))}
                        >
                          <option value="Active">Active</option>
                          <option value="Pending">Pending</option>
                          <option value="Expired">Expired</option>
                          <option value="Terminated">Terminated</option>
                        </select>
                      </label>

                      <label>
                        Notes
                        <textarea
                          value={leaseForm.notes}
                          onChange={(e) => setLeaseForm((prev) => ({
                            ...prev,
                            notes: e.target.value,
                          }))}
                          rows="3"
                          placeholder="Optional lease notes"
                        />
                      </label>

                      <div className="lease-clause-editor">
                        <h4>Agreement Clauses (editable for this lease)</h4>
                        <p className="muted">Edit clause titles and wording before preparing the lease for signing. Press Enter in a title field to add the next clause.</p>
                        {leaseForm.agreementClauses.map((clause, index) => (
                          <div className="lease-clause-row" key={`lease-clause-${index}`}>
                            <label>Clause {index + 1} title
                              <input value={clause.title} onChange={(event) => setLeaseForm((prev) => ({ ...prev, agreementClauses: prev.agreementClauses.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item) }))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); setLeaseForm((prev) => ({ ...prev, agreementClauses: [...prev.agreementClauses, { title: `CLAUSE ${prev.agreementClauses.length + 1}`, body: '' }] })); } }} />
                            </label>
                            <label>Clause wording (English source)
                              <textarea rows="3" value={clause.body} onChange={(event) => setLeaseForm((prev) => ({ ...prev, agreementClauses: prev.agreementClauses.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item) }))} />
                            </label>
                            {leaseForm.language !== 'en' && clause.translations?.[leaseForm.language]?.sourceBody === clause.body ? (
                              <p className="muted"><strong>{leaseForm.language === 'so' ? 'Somali translation' : 'Arabic translation'}:</strong> {clause.translations[leaseForm.language].body}</p>
                            ) : null}
                            <button className="secondary-btn" type="button" onClick={() => setLeaseForm((prev) => ({ ...prev, agreementClauses: prev.agreementClauses.filter((_, itemIndex) => itemIndex !== index) }))}>Remove clause</button>
                          </div>
                        ))}
                        <button className="secondary-btn" type="button" onClick={() => setLeaseForm((prev) => ({ ...prev, agreementClauses: [...prev.agreementClauses, { title: `CLAUSE ${prev.agreementClauses.length + 1}`, body: '' }] }))}>+ Add clause</button>
                      </div>
                    </div>

                    <div className="form-actions">
                      <button className="primary-btn" type="submit">
                        {editingLeaseId ? 'Update lease' : 'Create lease'}
                      </button>


                      {editingLeaseId ? (
                        <button
                          className="secondary-btn"
                          type="button"
                          onClick={cancelEditLease}
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </form>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Lease overview</h3>
                  </div>

                  <div className="stats-grid">
                    {(() => {
                      const leases = dashboard?.leases || [];
                      const activeLeases = leases.filter(
                        (lease) => String(lease.status).toLowerCase() === 'active'
                      );
                      const expiredLeases = leases.filter(
                        (lease) => String(lease.status).toLowerCase() === 'expired'
                      );
                      const terminatedLeases = leases.filter(
                        (lease) => String(lease.status).toLowerCase() === 'terminated'
                      );
                      const expiringSoon = activeLeases.filter((lease) => {
                        const label = getLeaseExpirationLabel(lease.endDate, lease.status);
                        const match = label.match(/^(\d+) days?$/);
                        return match && Number(match[1]) <= 30;
                      });

                      return (
                        <>
                          <div className="stat-card">
                            <span>Total Leases</span>
                            <strong>{leases.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Active</span>
                            <strong>{activeLeases.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Expiring Soon</span>
                            <strong>{expiringSoon.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Expired</span>
                            <strong>{expiredLeases.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Terminated</span>
                            <strong>{terminatedLeases.length}</strong>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Lease records</h3>
                  </div>

                  <div className="table-wrap">
                    {(dashboard?.leases || []).length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Lease</th>
                            <th>Tenant</th>
                            <th>Unit</th>
                            <th>Start</th>
                            <th>End</th>
                            <th>Expires In</th>
                            <th>Rent</th>
                            <th>Deposit</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(dashboard?.leases || []).map((lease) => {
                            const tenant = tenants.find(
                              (item) => String(item.id) === String(lease.tenantId)
                            );

                            return (
                              <tr key={lease.id}>
                                <td>Lease #{String(lease.id).split('-').pop() || '—'}</td>
                                <td>{tenant?.name || lease.tenantId || '—'}</td>
                                <td>{lease.unitNumber}</td>
                                <td>{lease.startDate || '—'}</td>
                                <td>{lease.endDate || '—'}</td>
                                <td>
                                  <span className={`tag ${getStatusClass(getLeaseExpirationLabel(lease.endDate, lease.status))}`}>
                                    {getLeaseExpirationLabel(lease.endDate, lease.status)}
                                  </span>
                                </td>
                                <td>{formatCurrency(lease.monthlyRent)}</td>
                                <td>{formatCurrency(lease.securityDeposit)}</td>
                                <td>

  {(() => {
    const displayStatus =
      getLeaseExpirationLabel(lease.endDate, lease.status);

    return (
      <span className={`tag ${getStatusClass(displayStatus)}`}>
        {displayStatus}
      </span>
    );
  })()}
</td>
                                <td>
                                  <div className="form-actions">
                                    <button
                                      className="small-btn"
                                      type="button"
                                      onClick={() => beginEditLease(lease)}
                                    >
                                      Edit
                                    </button>

                                                                        {['admin', 'manager'].includes(role) &&
                                    String(lease.status).toLowerCase() === 'active' ? (
                                      <button
                                        className="small-btn"
                                        type="button"
                                        onClick={() => handleGenerateTenantPin(lease)}
                                      >
                                        Generate / Reset Tenant PIN
                                      </button>
                                    ) : null}
                                    <button
                                      className="small-btn"
                                      type="button"
                                      onClick={() => printLease(lease)}
                                    >
                                      Print Lease
                                    </button>
                                    <button
                                      className="small-btn"
                                      type="button"
                                      onClick={() => shareViaWhatsApp(`Hello ${tenant?.name || 'Tenant'}, please review your Riiroow Apartments lease details for Unit ${lease.unitNumber}.\nLease start: ${lease.startDate || '—'}\nLease end: ${lease.endDate || '—'}\nMonthly rent: ${formatCurrency(lease.monthlyRent)}\nSecurity deposit: ${formatCurrency(lease.securityDeposit)}\nStatus: ${lease.status || '—'}.`, tenant?.phone)}
                                    >
                                      WhatsApp
                                    </button>
                                    <button
                                      className="small-btn"
                                      type="button"
                                      onClick={() => openLeaseDocuments(lease)}
                                    >
                                      Documents
                                    </button>

                                    {String(lease.status).toLowerCase() !== 'terminated' ? (
                                      <button
                                        className="small-btn"
                                        type="button"
                                        onClick={() => handleRenewLease(lease)}
                                      >
                                        Renew
                                      </button>
                                    ) : null}


                                    {String(lease.status).toLowerCase() !== 'terminated' ? (
                                      <button
                                        className="small-btn danger"
                                        type="button"
                                        onClick={() => handleTerminateLease(lease)}
                                      >
                                        {role === 'manager' ? 'Request termination' : 'Terminate'}
                                      </button>
                                    ) : null}
                                    {role === 'admin' && String(lease.status).toLowerCase() === 'terminated' ? (
                                      <button
                                        className="small-btn danger"
                                        type="button"
                                        onClick={() => handleDeleteLease(lease)}
                                      >
                                        Delete
                                      </button>
                                    ) : null}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState
                        title="No lease records"
                        message="Lease details will appear here once a resident is assigned."
                      />
                    )}
                  </div>
                </section>

                {selectedLeaseForDocuments ? (
                  <section className="panel">
                    <div className="panel-header">
                      <div>
                        <h3>Documents — Unit {selectedLeaseForDocuments.unitNumber}</h3>
                        <p>Files stay attached to this lease, including after the tenant signs a later lease.</p>
                      </div>
                      <button
                        className="secondary-btn"
                        type="button"
                        onClick={() => {
                          setSelectedLeaseForDocuments(null);
                          setEditingLeaseDocument(null);
                          setLeaseDocuments([]);
                                                setLeaseDocumentAccessUrl('');
                          setLeaseDocumentQrDataUrl('');
                          setLeaseDocumentsError('');
                        }}
                      >
                        Close
                      </button>
                    </div>

                    {leaseDocumentsError ? <p className="error-text" role="alert">{leaseDocumentsError}</p> : null}
                    {leaseDocumentsLoading ? <p role="status">Loading lease documents…</p> : null}
                    {['admin', 'manager'].includes(role) ? (
                      <TenantQrShare unitNumber={selectedLeaseForDocuments.unitNumber ?? selectedLeaseForDocuments.unit_number} />
                    ) : null}

                    {['admin', 'manager'].includes(role) ? (
                      <LeaseSigning
                        lease={selectedLeaseForDocuments}
                        requestJson={requestJson}
                        onCompleted={() => refreshLeaseDocuments(selectedLeaseForDocuments.id)}
                      />
                    ) : null}

                    {['admin', 'manager'].includes(role) && editingLeaseDocument ? (
                      <LeaseDocumentEditor
                        lease={selectedLeaseForDocuments}
                        document={editingLeaseDocument}
                        requestJson={requestJson}
                        requestPdf={requestPdf}
                        requestDocumentDownload={requestDocumentDownload}
                        onClose={() => setEditingLeaseDocument(null)}
                        onSaved={async (result) => {
                          setEditingLeaseDocument(null);
                          setInfoMessage(result.message || 'A separate edited PDF copy was saved. The original remains unchanged.');
                          try {
                            await refreshLeaseDocuments(selectedLeaseForDocuments.id);
                          } catch {
                            setLeaseDocumentsError('The edited PDF was saved, but the document list could not be refreshed. Close and reopen this lease to reload it.');
                          }
                        }}
                      />
                    ) : null}

                    {['admin', 'manager'].includes(role) ? (
                      <form className="crud-form" onSubmit={handleLeaseDocumentsUpload}>
                        <label>
                          Add lease documents (PDF, JPG, PNG, Word .docx; maximum 10 MB each, up to five files)
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            multiple
                            onChange={(event) => setLeaseDocumentFiles(Array.from(event.target.files || []))}
                          />
                        </label>
                        {leaseDocumentFiles.length ? (
                          <p className="muted">{leaseDocumentFiles.length} file(s) selected.</p>
                        ) : null}
                        <div className="form-actions">
                          <button className="primary-btn" type="submit" disabled={!leaseDocumentFiles.length || leaseDocumentsUploading}>
                            {leaseDocumentsUploading ? 'Uploading…' : 'Upload documents'}
                          </button>
                        </div>
                      </form>
                    ) : null}

                    <div className="stacked-sections">
                      {leaseDocuments.some((document) => document.documentType === 'signed_lease') ? (
                        <>
                          <h4>Automatically generated signed lease</h4>
                          <p className="muted">If an older signed PDF is missing the standard agreement clauses, generate a corrected archival copy using the signatures already stored. The original signed PDF will remain preserved.</p>
                          <div className="form-actions">
                            <button
                              className="small-btn"
                              type="button"
                              onClick={regenerateCorrectedSignedLease}
                              disabled={signedLeaseRegenerating || leaseDocumentsLoading}
                            >
                              {signedLeaseRegenerating ? 'Generating corrected copy…' : 'Generate corrected signed lease'}
                            </button>
                          </div>
                          {leaseDocuments.filter((document) => document.documentType === 'signed_lease').map((document) => (
                            <div className="panel" key={document.id}>
                              <strong>{document.originalName}</strong>
                              <p className="muted">Signed lease agreement · {(Number(document.fileSize || 0) / (1024 * 1024)).toFixed(2)} MB</p>
                              <p className="muted">{document.createdAt ? `Added ${formatDateTime(document.createdAt)}` : ''}</p>
                              <div className="form-actions">
                                <button className="small-btn" type="button" onClick={() => openLeaseDocumentFile(document, false)}>Open / Print</button>
                                <button className="small-btn" type="button" onClick={() => openLeaseDocumentFile(document, true)}>Download PDF</button>
                                {document.mimeType === 'application/pdf' && ['admin', 'manager'].includes(role) ? (
                                  <button className="small-btn" type="button" onClick={() => { setEditingLeaseDocument(document); }}>Edit PDF</button>
                                ) : null}
                                {['admin', 'manager'].includes(role) ? (
                                  <button className="small-btn danger-btn" type="button" disabled={leaseDocumentsLoading} onClick={() => deleteLeaseDocument(document)}>Delete file</button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </>
                      ) : null}
                      {leaseDocuments.some((document) => document.documentType !== 'signed_lease') ? (
                        <>
                          <h4>Manually uploaded documents</h4>
                          {leaseDocuments.filter((document) => document.documentType !== 'signed_lease').map((document) => (
                            <div className="panel" key={document.id}>
                              <strong>{document.originalName}</strong>
                              <p className="muted">
                                {document.mimeType} · {(Number(document.fileSize || 0) / (1024 * 1024)).toFixed(2)} MB
                                {document.createdAt ? ` · Added ${formatDateTime(document.createdAt)}` : ''}
                              </p>
                              <div className="form-actions">
                                {document.mimeType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? <button className="small-btn" type="button" onClick={() => openLeaseDocumentFile(document, false)}>Open / Print</button> : null}
                                <button className="small-btn" type="button" onClick={() => openLeaseDocumentFile(document, true)}>{document.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? 'Download Word' : 'Download'}</button>
                                {document.mimeType === 'application/pdf' && ['admin', 'manager'].includes(role) ? (
                                  <button className="small-btn" type="button" onClick={() => { setEditingLeaseDocument(document); }}>Edit PDF</button>
                                ) : null}
                                {(['admin', 'manager'].includes(role) && !(role === 'manager' && document.documentType === 'signed_lease')) ? (
                                  <button className="small-btn danger-btn" type="button" disabled={leaseDocumentsLoading} onClick={() => deleteLeaseDocument(document)}>Delete file</button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </>
                      ) : null}
                      {!leaseDocumentsLoading && !leaseDocumentsError && !leaseDocuments.length ? (
                        <EmptyState title="No lease documents" message="The signed lease, revised Word documents, and manually uploaded supporting documents will appear here." />
                      ) : null}
                    </div>

                    <div className="panel" style={{ marginTop: '16px' }}>
                      <div className="panel-header">
                        <h4>Lease QR access</h4>
                        <span className={`tag ${leaseDocumentAccessStatus.enabled ? 'paid' : 'neutral'}`}>
                          {leaseDocumentAccessStatus.enabled ? 'Link active' : 'Link not active'}
                        </span>
                      </div>
                      <p className="muted">
                        Anyone who obtains the QR code or link can view every document attached to this lease. The link does not expire automatically.
                      </p>
                      <div className="form-actions">
                        <button
                          className="primary-btn"
                          type="button"
                          disabled={leaseDocumentAccessBusy}
                          onClick={() => prepareLeaseDocumentAccess(false)}
                        >
                          {leaseDocumentAccessBusy ? 'Please wait…' : 'Show QR / Link'}
                        </button>
                        {['admin', 'manager'].includes(role) && (leaseDocumentAccessStatus.enabled || leaseDocumentAccessStatus.revokedAt) ? (
                          <>
                            <button
                              className="small-btn"
                              type="button"
                              disabled={leaseDocumentAccessBusy}
                              onClick={() => prepareLeaseDocumentAccess(true)}
                            >
                              Regenerate link
                            </button>
                            {leaseDocumentAccessStatus.enabled ? (
                              <button
                                className="small-btn danger"
                                type="button"
                                disabled={leaseDocumentAccessBusy}
                                onClick={revokeLeaseDocumentAccess}
                              >
                                Revoke link
                              </button>
                            ) : null}
                          </>
                        ) : null}
                      </div>

                      {leaseDocumentQrDataUrl ? (
                        <div style={{ marginTop: '16px', textAlign: 'center' }}>
                          <img src={leaseDocumentQrDataUrl} alt="Lease document QR code" style={{ width: '190px', maxWidth: '100%' }} />
                          <p>
                            <a href={leaseDocumentAccessUrl} target="_blank" rel="noopener noreferrer">{leaseDocumentAccessUrl}</a>
                          </p>
                          <button className="small-btn" type="button" onClick={copyLeaseDocumentLink}>Copy link</button>
                        </div>
                      ) : null}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : null}

            {activeTab === 'deposits' ? (
        <div className="stacked-sections">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Security Deposits</h2>
                <p>Manage agreed deposits separately from monthly rent.</p>
              </div>
            </div>

            <div className="crud-form">
              <div className="form-grid">
                <label>
                  Lease
                  <select
                    value={selectedDepositLeaseId}
                    onChange={(event) => {
                      setSelectedDepositLeaseId(event.target.value);
                      setDepositSummary(null);
                    }}
                  >
                    <option value="">Select a lease</option>
                    {(dashboard?.leases || []).map((lease) => (
                      <option key={lease.id} value={lease.id}>
                        {`Unit ${lease.unit_number ?? lease.unitNumber ?? lease.unit_id ?? 'â€”'} â€” ${lease.tenant_name ?? lease.tenantName ?? lease.tenant_id ?? 'Tenant'} `}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="small-btn"
                  disabled={!selectedDepositLeaseId || depositLoading}
                  onClick={() => loadSecurityDeposit(selectedDepositLeaseId)}
                >
                  {depositLoading ? 'Loading...' : 'Load Deposit Records'}
                </button>
              </div>
            </div>

            {depositSummary && (
              <>
                <div className="form-grid">
                  <div>
                    <strong>Agreed deposit</strong>
                    <p>{formatCurrency(depositSummary.agreedDeposit)}</p>
                  </div>
                  <div>
                    <strong>Deposit received</strong>
                    <p>{formatCurrency(depositSummary.depositReceived)}</p>
                  </div>
                  <div>
                    <strong>Outstanding deposit</strong>
                    <p>{formatCurrency(depositSummary.outstandingDeposit)}</p>
                  </div>
                  <div>
                    <strong>Total deductions</strong>
                    <p>{formatCurrency(depositSummary.totalDeductions)}</p>
                  </div>
                  <div>
                    <strong>Total refunded</strong>
                    <p>{formatCurrency(depositSummary.totalRefunded)}</p>
                  </div>
                  <div>
                    <strong>Available deposit</strong>
                    <p>{formatCurrency(depositSummary.availableDeposit)}</p>
                  </div>
                </div>

                {(role === 'admin' || role === 'manager') && (
                  <form className="crud-form" onSubmit={handleDepositSubmit}>
                    <h3>Record a Deposit Transaction</h3>

                    <div className="form-grid">
                      <label>
                        Transaction type
                        <select
                          value={depositForm.type}
                          onChange={(event) =>
                            setDepositForm((previous) => ({
                              ...previous,
                              type: event.target.value,
                            }))
                          }
                        >
                          <option value="payment">Deposit payment received</option>
                          <option value="deduction">Move-out deduction</option>
                          <option value="refund">Deposit refund</option>
                        </select>
                      </label>

                      <label>
                        Amount
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={depositForm.amount}
                          onChange={(event) =>
                            setDepositForm((previous) => ({
                              ...previous,
                              amount: event.target.value,
                            }))
                          }
                          placeholder="0.00"
                        />
                      </label>

                      <label>
                        Transaction date
                        <input
                          type="date"
                          required
                          value={depositForm.transactionDate}
                          onChange={(event) =>
                            setDepositForm((previous) => ({
                              ...previous,
                              transactionDate: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        Notes / deduction reason
                        <input
                          type="text"
                          maxLength="1000"
                          value={depositForm.notes}
                          onChange={(event) =>
                            setDepositForm((previous) => ({
                              ...previous,
                              notes: event.target.value,
                            }))
                          }
                          placeholder="Payment reference or reason for deduction/refund"
                        />
                      </label>
                    </div>

                    <div className="form-actions">
                      <button
                        type="submit"
                        className="small-btn"
                        disabled={depositLoading}
                      >
                        {role === 'manager' && depositForm.type === 'refund' ? 'Submit refund request' : 'Record Transaction'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Notes</th>
                        <th>Recorded by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(depositSummary.transactions || []).length === 0 ? (
                        <tr>
                          <td colSpan="5">No security-deposit transactions recorded.</td>
                        </tr>
                      ) : (
                        depositSummary.transactions.map((transaction) => (
                          <tr key={transaction.id}>
                            <td>
                              {formatDateTime(
                                transaction.transaction_date ??
                                transaction.transactionDate ??
                                transaction.created_at
                              )}
                            </td>
                            <td>
                              {String(
                                transaction.transaction_type ??
                                transaction.transactionType ??
                                transaction.type ??
                                ''
                              ).replace(/_/g, ' ')}
                            </td>
                            <td>{formatCurrency(transaction.amount)}</td>
                            <td>{transaction.notes || 'â€”'}</td>
                            <td>{transaction.recorded_by ?? transaction.recordedBy ?? 'â€”'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === 'payments' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <h3>{editingPaymentId ? 'Edit payment' : 'Add payment'}</h3>
                  </div>
                  <form className="crud-form" onSubmit={handlePaymentSubmit}>
                    <div className="form-grid">
                      <label>
                        Tenant
                        <select
                          value={paymentForm.tenantId}
                          onChange={(e) => {
                            const selectedTenant = tenants.find((tenant) => String(tenant.id) === e.target.value);
                            const selectedUnit = units.find((unit) => (
                              (selectedTenant?.unitId && String(unit.id) === String(selectedTenant.unitId))
                              || Number(unit.unitNumber) === Number(selectedTenant?.unitNumber)
                            ));
                            setPaymentForm((prev) => ({
                              ...prev,
                              tenantId: e.target.value,
                              unitId: selectedUnit?.id || '',
                              unitNumber: selectedUnit ? String(selectedUnit.unitNumber) : '',
                            }));
                          }}
                          required
                        >
                          <option value="">Select a tenant</option>
                          {tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}
                        </select>
                      </label>
                      <label>
                        Assigned unit
                        <input value={paymentForm.unitNumber ? `Unit ${paymentForm.unitNumber}` : 'Select a tenant'} readOnly required />
                      </label>
                      <label>
                        Amount Due
                        <input type="number" min="0" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentValue('amount', e.target.value)} required />
                      </label>
                      <label>
                        Amount Paid
                        <input type="number" min="0" step="0.01" value={paymentForm.paidAmount} onChange={(e) => setPaymentValue('paidAmount', e.target.value)} />
                      </label>
                      <label>
                        Remaining Balance
                        <input type="text" value={formatCurrency(Math.max(0, Number(paymentForm.amount || 0) - Number(paymentForm.paidAmount || 0)))} readOnly />
                      </label>
                      <label>
                        Due date
                        <input type="date" value={paymentForm.dueDate} onChange={(e) => setPaymentValue('dueDate', e.target.value)} required />
                      </label>
                      <label>
                        Paid date
                        <input type="date" value={paymentForm.paidDate} onChange={(e) => setPaymentValue('paidDate', e.target.value)} required={Number(paymentForm.paidAmount || 0) > 0} />
                      </label>
                      <label>
                        Status
                        <select value={paymentForm.status} onChange={(e) => setPaymentValue('status', e.target.value)}>
                          <option value="Outstanding">Outstanding</option>
                          <option value="Paid">Paid</option>
                          <option value="Overdue">Overdue</option>
                        </select>
                      </label>
                      <label>
                        Payment method
                        <select value={paymentForm.method} onChange={(e) => setPaymentValue('method', e.target.value)} required={Number(paymentForm.paidAmount || 0) > 0}>
                          <option value="Cash">Cash</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Mobile Money">Mobile Money</option>
                          <option value="Other">Other</option>
                        </select>
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="primary-btn">{editingPaymentId ? 'Save payment' : 'Add payment'}</button>
                      {editingPaymentId ? (
                        <button type="button" className="secondary-btn" onClick={() => { setEditingPaymentId(null); setPaymentForm(emptyPaymentForm); }}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </form>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Payment history</h3>
                    {role !== 'manager' ? (
                      <button className="secondary-btn" type="button" onClick={exportPaymentsToExcel} disabled={!dashboard}>
                        Export to Excel
                      </button>
                    ) : null}
                  </div>
                  <div className="table-wrap">
                    {payments.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Unit</th>
                            <th>Amount Due</th>
                            <th>Amount Paid</th>
                            <th>Remaining</th>
                            <th>Due date</th>
                            <th>Paid date</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {payments.map((payment) => (
                            <tr key={payment.id}>
                              <td>{payment.unitNumber}</td>
                              <td>{formatCurrency(payment.amount)}</td>
                              <td>{formatCurrency(payment.paidAmount)}</td>
                              <td>{formatCurrency(payment.remainingAmount)}</td>
                              <td>{payment.dueDate}</td>
                              <td>{payment.paidDate || '—'}</td>
                              <td><span className={`tag ${getStatusClass(payment.status)}`}>{payment.status}</span></td>
                              <td className="action-cell">
                                <button className="small-btn" onClick={() => printPaymentReceipt(payment)}>Print Receipt</button>
                                <button className="small-btn" onClick={() => {
                                  const tenant = tenants.find((item) => String(item.id) === String(payment.tenantId));
                                  shareViaWhatsApp(`Hello ${tenant?.name || 'Tenant'}, this is Riiroow Apartments regarding Unit ${payment.unitNumber}.\nAmount due: ${formatCurrency(payment.amount)}\nAmount paid: ${formatCurrency(payment.paidAmount)}\nRemaining balance: ${formatCurrency(payment.remainingAmount)}\nDue date: ${payment.dueDate || '—'}\nStatus: ${payment.status}.`, tenant?.phone);
                                }}>WhatsApp</button>
                                <button className="small-btn" onClick={() => beginEditPayment(payment)}>Edit</button>
                                {role === 'admin' ? <button className="small-btn danger" onClick={() => deletePayment(payment.id)}>Delete</button> : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState title="No payment records" message="Record upcoming rent or payment activity here." />
                    )}
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === 'financial' ? (
              <FinancialManagement
                requestJson={requestJson}
                canWrite={role === 'admin'}
                dashboard={dashboard}
              />
            ) : null}

            {activeTab === 'businessIntelligence' && role === 'admin' ? (
              <BusinessIntelligence requestJson={requestJson} dashboard={dashboard} />
            ) : null}

            {activeTab === 'propertyPassport' && ['admin', 'maintenance'].includes(role) ? (
              <PropertyPassport requestJson={requestJson} role={role} />
            ) : null}

            {activeTab === 'propertyOperations' && ['admin', 'manager'].includes(role) ? (
              <PropertyOperations requestJson={requestJson} role={role} />
            ) : null}

            {activeTab === 'formerTenantRequests' && ['admin', 'manager'].includes(role) ? (
              <FormerTenantRequests requestJson={requestJson} />
            ) : null}

            {activeTab === 'documents' && ['admin', 'manager'].includes(role) ? (
              <DocumentArchive requestJson={requestJson} token={token} role={role} />
            ) : null}

            {activeTab === 'propertyDocumentVault' && role === 'admin' ? (
              <PropertyDocumentVault requestJson={requestJson} token={token} role={role} />
            ) : null}

            {activeTab === 'paymentNotifications' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Payment Notifications</h2>
                      <p>Review tenant-submitted payment notifications. A notification is not proof that money has been received.</p>
                    </div>
                    <button type="button" className="secondary-btn" onClick={loadManagerPaymentNotifications} disabled={paymentNotificationsLoading}>
                      {paymentNotificationsLoading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>

                  {paymentNotificationsError ? <p className="error-text" role="alert">{paymentNotificationsError}</p> : null}

                  {paymentNotificationsLoading ? (
                    <p>Loading payment notifications...</p>
                  ) : managerPaymentNotifications.length === 0 ? (
                    <EmptyState title="No payment notifications" message="Tenant payment notifications will appear here when submitted." />
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Submitted</th>
                            <th>Tenant</th>
                            <th>Unit</th>
                            <th>Amount</th>
                            <th>Method</th>
                            <th>Reference</th>
                            <th>Status</th>
                            <th>Review note</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {managerPaymentNotifications.map((notification) => {
                            const status = notification.status || 'Pending Review';
                            const awaitingRentRecording = /verified\s*-\s*awaiting rent recording/i.test(String(status));
                            const pending = /^pending\b/i.test(String(status));
                            const busy = paymentReviewBusyId === String(notification.id);
                            return (
                              <tr key={notification.id}>
                                <td>{formatDateTime(notification.submitted_at || notification.created_at)}</td>
                                <td>{notification.tenant_name || '—'}</td>
                                <td>{notification.unit_number ?? '—'}</td>
                                <td>{formatCurrency(notification.amount)}</td>
                                <td>{notification.payment_method || '—'}</td>
                                <td>{notification.transaction_reference || '—'}</td>
                                <td>
  <span className={`tag ${getStatusClass(status)}`}>{status}</span>
</td>
<td>
  {pending ? (
    <textarea
      aria-label={`Review note for payment notification ${notification.id}`}
      rows="2"
      maxLength="1000"
      value={paymentReviewNote[notification.id] || ''}
      onChange={(event) => setPaymentReviewNote((previous) => ({
        ...previous,
        [notification.id]: event.target.value,
      }))}
    />
  ) : (
    notification.review_note || '—'
  )}
</td>
<td>
  {pending ? (
    <div className="form-actions">
      {role === 'admin' ? (
                                <button type="button" className="small-btn" onClick={() => setActiveTab('financial')}>Confirm and record receipt</button>
                              ) : (
                                <button type="button" className="small-btn" disabled={busy} onClick={() => handleManagerRecordNotification(notification)}>Confirm and record receipt</button>
                              )}
      <button type="button" className="small-btn danger" disabled={busy} onClick={() => handlePaymentNotificationReview(notification, 'Rejected')}>Reject</button>
    </div>
  ) : awaitingRentRecording ? (
    <div className="form-actions">
      <button type="button" className="small-btn" onClick={() => setActiveTab('financial')}>Continue receipt recording</button>
    </div>
  ) : 'Reviewed'}
  <button
    type="button"
    className="small-btn"
    onClick={() => {
      const tenant = tenants.find((item) => String(item.id) === String(notification.tenant_id));
      shareViaWhatsApp(`Riiroow Apartments payment notification\nTenant: ${notification.tenant_name || tenant?.name || '—'}\nUnit: ${notification.unit_number ?? '—'}\nAmount: ${formatCurrency(notification.amount)}\nMethod: ${notification.payment_method || '—'}\nReference: ${notification.transaction_reference || '—'}\nStatus: ${status}\n\nThis is a payment notification and not proof of receipt.`, tenant?.phone);
    }}
  >
    WhatsApp
  </button>
  {busy ? <p>Saving review...</p> : null}
</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            ) : null}

            {activeTab === 'moveOutRequests' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Move-out Requests</h2>
                      <p>Review requested move-out dates. Approving a request does not automatically terminate the lease.</p>
                    </div>
                    <button type="button" className="secondary-btn" onClick={loadManagerMoveOutRequests} disabled={moveOutRequestsLoading}>
                      {moveOutRequestsLoading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>

                  {moveOutRequestsError ? <p className="error-text" role="alert">{moveOutRequestsError}</p> : null}

                  {moveOutRequestsLoading ? (
                    <p>Loading move-out requests...</p>
                  ) : managerMoveOutRequests.length === 0 ? (
                    <EmptyState title="No move-out requests" message="Tenant move-out requests will appear here when submitted." />
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Submitted</th>
                            <th>Tenant</th>
                            <th>Unit</th>
                            <th>Requested date</th>
                            <th>Reason</th>
                            <th>Status</th>
                            <th>Review note</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {managerMoveOutRequests.map((request) => {
                            const status = request.status || 'Pending Review';
                            const pending = /pending/i.test(String(status));
                            const busy = moveOutReviewBusyId === String(request.id);
                            return (
                              <tr key={request.id}>
                                <td>{formatDateTime(request.submitted_at)}</td>
                                <td>{request.tenant_name || request.tenant_id || '—'}</td>
                                <td>{request.unit_number ?? '—'}</td>
                                <td>{request.requested_move_out_date || '—'}</td>
                                <td>{request.reason || '—'}</td>
                                <td><span className={`tag ${getStatusClass(status)}`}>{status}</span></td>
                                <td>
                                  {pending ? (
                                    <textarea
                                      aria-label={`Review note for move-out request ${request.id}`}
                                      rows="2"
                                      maxLength="1000"
                                      value={moveOutReviewNote[request.id] || ''}
                                      onChange={(event) => setMoveOutReviewNote((previous) => ({ ...previous, [request.id]: event.target.value }))}
                                    />
                                  ) : (request.review_note || '—')}
                                </td>
                                <td>
                                  {pending ? (
                                    <div className="form-actions">
                                      <button type="button" className="small-btn" disabled={busy} onClick={() => handleMoveOutRequestReview(request, 'Approved')}>Approve</button>
                                      <button type="button" className="small-btn danger" disabled={busy} onClick={() => handleMoveOutRequestReview(request, 'Rejected')}>Reject</button>
                                    </div>
                                  ) : 'Reviewed'}
                                  {busy ? <p>Saving review...</p> : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            ) : null}
            {activeTab === 'approvalRequests' ? <ApprovalRequests role={user?.role} token={token} onShare={shareViaWhatsApp} /> : null}
            {activeTab === 'maintenance' ? (
              <div className="stacked-sections">
                <section className="panel">
                  <div className="panel-header">
                    <h3>{editingMaintenanceId ? 'Edit maintenance request' : 'Add maintenance request'}</h3>
                  </div>
                  <form className="crud-form" onSubmit={handleMaintenanceSubmit}>
                    <div className="form-grid">
                      <label>
                        Unit number
                        <input type="number" min="101" value={maintenanceForm.unitNumber} onChange={(e) => setMaintenanceValue('unitNumber', e.target.value)} required />
                      </label>
                      <label>
                        Priority
                        <select value={maintenanceForm.priority} onChange={(e) => setMaintenanceValue('priority', e.target.value)}>
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Emergency">Emergency</option>
                        </select>
                      </label>
                      <label className="full-span">
                        Title
                        <input value={maintenanceForm.title} onChange={(e) => setMaintenanceValue('title', e.target.value)} required />
                      </label>
                      <label className="full-span">
                        Description
                        <textarea rows="3" value={maintenanceForm.description} onChange={(e) => setMaintenanceValue('description', e.target.value)} />
                      </label>
                      <label>
                        Status
                        <select value={maintenanceForm.status} onChange={(e) => setMaintenanceValue('status', e.target.value)}>
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Scheduled">Scheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </label>
                      <label>
                        Assigned technician
                        <input value={maintenanceForm.assignedTechnician} onChange={(e) => setMaintenanceValue('assignedTechnician', e.target.value)} />
                      </label>
                      <label>
                        Request date
                        <input type="date" value={maintenanceForm.requestDate} onChange={(e) => setMaintenanceValue('requestDate', e.target.value)} />
                      </label>
                      <label>
                        Due date
                        <input type="date" value={maintenanceForm.dueDate} onChange={(e) => setMaintenanceValue('dueDate', e.target.value)} />
                      </label>
                      <label>
                        Completion date
                        <input type="date" value={maintenanceForm.completionDate} onChange={(e) => setMaintenanceValue('completionDate', e.target.value)} />
                      </label>
                      <label>
                        Reminder date
                        <input type="datetime-local" value={maintenanceForm.reminderAt} onChange={(e) => setMaintenanceValue('reminderAt', e.target.value)} />
                      </label>
                      <label className="full-span">
                        Notes
                        <textarea rows="2" value={maintenanceForm.notes} onChange={(e) => setMaintenanceValue('notes', e.target.value)} />
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="primary-btn">{editingMaintenanceId ? 'Save request' : 'Add request'}</button>
                      {editingMaintenanceId ? (
                        <button type="button" className="secondary-btn" onClick={() => { setEditingMaintenanceId(null); setMaintenanceForm(emptyMaintenanceForm); }}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </form>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Maintenance overview</h3>
                  </div>

                  <div className="stats-grid">
                    {(() => {
                      const pendingMaintenance = maintenance.filter(
                        (item) => String(item.status).toLowerCase() === 'pending'
                      );
                      const inProgressMaintenance = maintenance.filter(
                        (item) => String(item.status).toLowerCase() === 'in progress'
                      );
                      const scheduledMaintenance = maintenance.filter(
                        (item) => String(item.status).toLowerCase() === 'scheduled'
                      );
                      const completedMaintenance = maintenance.filter((item) => {
                        const status = String(item.status).toLowerCase();
                        return status === 'completed' || status === 'resolved';
                      });
                      const urgentMaintenance = maintenance.filter((item) => {
                        const priority = String(item.priority).toLowerCase();
                        return priority === 'high' || priority === 'emergency';
                      });
                      const overdueMaintenance = maintenance.filter((item) => {
                        const status = String(item.status).toLowerCase();
                        return (
                          item.dueDate &&
                          String(item.dueDate).slice(0, 10) < todayIso() &&
                          status !== 'completed' &&
                          status !== 'resolved'
                        );
                      });

                      return (
                        <>
                          <div className="stat-card">
                            <span>Total Requests</span>
                            <strong>{maintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Pending</span>
                            <strong>{pendingMaintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>In Progress</span>
                            <strong>{inProgressMaintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Scheduled</span>
                            <strong>{scheduledMaintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Completed</span>
                            <strong>{completedMaintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Urgent</span>
                            <strong>{urgentMaintenance.length}</strong>
                          </div>

                          <div className="stat-card">
                            <span>Overdue</span>
                            <strong>{overdueMaintenance.length}</strong>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <h3>Maintenance requests</h3>
                  </div>
                  <div className="table-wrap">
                    {maintenance.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Unit</th>
                            <th>Title</th>
                            <th>Priority</th>
                            <th>Status</th>
                            <th>Technician</th>
                            <th>Requested</th>
                            <th>Due</th>
                            <th>Completed</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {maintenance.map((item) => (
                            <tr key={item.id}>
                              <td>{item.unitNumber}</td>
                              <td>{item.title}</td>
                              <td>{item.priority}</td>
                              <td><span className={`tag ${getStatusClass(item.status)}`}>{item.status}</span></td>
                              <td>{item.assignedTechnician || '—'}</td>
                              <td>{item.requestDate || '—'}</td>
                              <td>{item.dueDate || '—'}</td>
                              <td>{item.completionDate || '—'}</td>
                              <td className="action-cell">
                                {String(item.status).toLowerCase() !== 'in progress' && String(item.status).toLowerCase() !== 'completed' && String(item.status).toLowerCase() !== 'resolved' && (
                                  <button className="small-btn" onClick={() => updateMaintenanceStatus(item, 'In Progress')}>Start</button>
                                )}
                                {String(item.status).toLowerCase() !== 'scheduled' && String(item.status).toLowerCase() !== 'completed' && String(item.status).toLowerCase() !== 'resolved' && (
                                  <button className="small-btn" onClick={() => updateMaintenanceStatus(item, 'Scheduled')}>Schedule</button>
                                )}
                                {String(item.status).toLowerCase() !== 'completed' && String(item.status).toLowerCase() !== 'resolved' && (
                                  <button className="small-btn" onClick={() => updateMaintenanceStatus(item, 'Completed')}>Complete</button>
                                )}
                                <button className="small-btn" onClick={() => viewMaintenanceEvidence(item)}>View Attachments</button>
                                <button className="small-btn" onClick={() => shareViaWhatsApp(`Riiroow Apartments maintenance update — Unit ${item.unitNumber}\nIssue: ${item.title}\nPriority: ${item.priority}\nStatus: ${item.status}\nAssigned technician: ${item.assignedTechnician || 'Not assigned'}\nRequested: ${item.requestDate || '—'}\nDetails: ${item.description || '—'}`)}>WhatsApp</button>
                                <button className="small-btn" onClick={() => beginEditMaintenance(item)}>Edit</button>
                                <button className="small-btn danger" onClick={() => deleteMaintenance(item.id)}>Delete</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <EmptyState title="No maintenance requests" message="Track repairs and service work as they come in." />
                    )}
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === 'reports' ? (
              <div className="content-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <p className="eyebrow">Reports & Analytics</p>
                      <h2>Property performance</h2>
                    </div>
                    <button className="secondary-btn" type="button" onClick={exportReportsToExcel} disabled={!dashboard}>
                      Export to Excel
                    </button>
                  </div>

                  <div className="stats-grid">
                    <StatCard
                      label="Total Units"
                      value={String(stats.totalUnits ?? 0)}
                      detail={`${stats.occupiedUnits ?? 0} occupied · ${stats.vacantUnits ?? 0} vacant`}
                      tone="blue"
                    />
                    <StatCard
                      label="Occupancy Rate"
                      value={`${stats.occupancyRate ?? 0}%`}
                      detail="Current property occupancy"
                      tone="green"
                    />
                    <StatCard
                      label="Monthly Rent"
                      value={formatCurrency(stats.totalMonthlyRent)}
                      detail="Gross scheduled rent"
                      tone="green"
                    />
                    <StatCard
                      label="Paid"
                      value={formatCurrency(stats.paidPayments)}
                      detail="Recorded payments"
                      tone="blue"
                    />
                    <StatCard
                      label="Outstanding"
                      value={formatCurrency(stats.totalOutstanding)}
                      detail="Unpaid balances"
                      tone="amber"
                    />
                    <StatCard
                      label="Overdue"
                      value={formatCurrency(stats.totalOverdue)}
                      detail="Overdue balances"
                      tone="red"
                    />
                    <StatCard
                      label="Active Leases"
                      value={String(leases.filter((lease) => String(lease.status).toLowerCase() === 'active').length)}
                      detail={`${leases.length} total leases`}
                      tone="blue"
                    />
                    <StatCard
                      label="Open Maintenance"
                      value={String(stats.openMaintenance ?? 0)}
                      detail="Unresolved service requests"
                      tone="red"
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <p className="eyebrow">Portfolio summary</p>
                      <h2>Current operational snapshot</h2>
                    </div>
                  </div>

                  <div className="summary-list">
                    <div><span>Tenants</span><strong>{tenants.length}</strong></div>
                    <div><span>Leases</span><strong>{leases.length}</strong></div>
                    <div><span>Payments recorded</span><strong>{payments.length}</strong></div>
                    <div><span>Maintenance requests</span><strong>{maintenance.length}</strong></div>
                    <div><span>Occupied units</span><strong>{stats.occupiedUnits ?? 0}</strong></div>
                    <div><span>Vacant units</span><strong>{stats.vacantUnits ?? 0}</strong></div>
                  </div>
                </section>
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

function StatCard({ label, value, detail, tone }) {
  return (
    <div className={`stat-card ${tone}`}>
      <p>{label}</p>
      <h3>{value}</h3>
      <span>{detail}</span>


      
</div>
  );
}

function AppErrorBoundaryWrapped() {
  return (
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}

export default AppErrorBoundaryWrapped;
