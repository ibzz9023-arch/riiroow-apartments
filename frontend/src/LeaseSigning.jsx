import React, { useEffect, useRef, useState } from 'react';

const tenantTranslations = {
 en: {
  title:'Smart Lease Signing', review:'Review and sign lease', continueManager:'Continue manager signing', intro:'Handwrite directly on the screen. The server records each signer’s date and time independently.', close:'Close', preparing:'Preparing signing session…', archived:'Lease signed and archived', bothSaved:'Both signatures have been saved. You can now view or download your signed lease below.', view:'View Signed Lease', download:'Download Signed Lease', preparingPdf:'Preparing PDF…', tenant:'Tenant', manager:'Manager', tenantSigned:'Tenant signed:', managerSigned:'Manager signed:', correctedPreparing:'Preparing corrected copy…', correctedCopy:'Create corrected PDF copy', legacy:'This lease was signed before secure signature retention was added. Its original signed PDF is preserved, but the original signature files are unavailable for safe regeneration.', notPrepared:'Management has not prepared this lease for signing yet. Please contact the property manager.', checkAgain:'Check again', tenantReceived:'Tenant signature received', signatureRecorded:'Your handwritten signature has been securely recorded. Management can sign independently when ready.', refresh:'Refresh signing status', managerReceived:'Management signature received', managerSignedInfo:'The manager has signed this lease. The tenant can review and sign independently through the PIN-verified unit QR portal.', bothReceived:'Both signatures received', archivePending:'Your signature and the manager’s signature have been saved. Management is completing the final PDF archive.', finalPending:'Both signatures are saved. The final PDF still needs to be generated or uploaded.', retrying:'Retrying…', retryPdf:'Retry PDF generation', reviewComplete:'Review the complete lease before signing', openLease:'Open Lease', downloadLease:'Download Lease', cannotPreview:'This lease file cannot be previewed in the browser. Download it to review the complete agreement before signing.', notUploaded:'Management has not uploaded a lease document for review yet. Please contact the property manager before signing.', reviewBefore:'Review lease before signing', unit:'Unit', starts:'Lease starts', ends:'Lease ends', rent:'Monthly rent', deposit:'Security deposit', tenantSigMgmt:'Tenant signature — management has already signed', tenantSig:'Tenant signature', managerSigTenant:'Management signature — tenant has already signed', tenantSigning:'Tenant signing: {name}. Review the complete lease and sign when ready.', managerSigning:'The authorized manager can review and sign this lease independently, before or after the tenant.', managerHand:'Manager handwritten signature', pen:'Use Apple Pencil or your finger to write naturally. Your signature is captured as handwritten pen strokes.', undo:'Undo', clear:'Clear', tenantConfirm:'The tenant confirms that they reviewed this lease and are signing it voluntarily.', managerConfirm:'I confirm that I am the authorized manager and approve this lease for signing.', saving:'Saving signature…', confirmTenant:'Confirm tenant signature', confirmManager:'Confirm manager signature', enterSignature:'Please write the signature before continuing.', unableStart:'Unable to start lease signing.', unableRefresh:'Unable to refresh signing status.', missingLink:'The signed lease link was not returned.', allowPopups:'Please allow pop-ups to open or download your signed lease.', unableOpen:'Unable to open the signed lease PDF.', unableSave:'Unable to save this signature.', unableFinalize:'Unable to generate the signed lease PDF.', correctedAdded:'A corrected signed-lease copy was added to the lease documents.', unableCorrect:'Unable to regenerate the signed lease PDF.', signatureArea:'{signer} handwritten signature area', uploadSignature:'Or upload a signature photo', invalidSignatureImage:'Choose a valid PNG, JPG or WebP signature image under 5 MB.', signerTenant:'Tenant', signerManager:'Manager'
 },
 so: {
  title:'Saxiixa Heshiiska Casriga ah', review:'Dib u eeg oo saxiix heshiiska', continueManager:'Sii wad saxiixa maareeyaha', intro:'Si toos ah shaashadda ugu qor saxiixaaga. Server-ku si gooni ah ayuu u diiwaangeliyaa taariikhda iyo waqtiga saxiix kasta.', close:'Xir', preparing:'Waxaa la diyaarinayaa kulanka saxiixa…', archived:'Heshiiska waa la saxiixay waana la kaydiyey', bothSaved:'Labada saxiix waa la kaydiyey. Hadda waxaad hoos ka daawan kartaa ama kala soo bixi kartaa heshiiska saxiixan.', view:'Daawo Heshiiska Saxiixan', download:'Soo Degso Heshiiska Saxiixan', preparingPdf:'PDF-ga ayaa la diyaarinayaa…', tenant:'Kirayste', manager:'Maareeye', tenantSigned:'Kiraystuhu saxiixay:', managerSigned:'Maareeyuhu saxiixay:', correctedPreparing:'Nuqulka la saxay ayaa la diyaarinayaa…', correctedCopy:'Samee nuqul PDF oo la saxay', legacy:'Heshiiskan waxaa la saxiixay ka hor inta aan la hirgelin kaydinta saxiixyada ammaan ah. PDF-gii asalka ahaa waa la ilaaliyey, balse faylasha saxiixa asalka ah lama hayo si ammaan ah dib loogu sameeyo.', notPrepared:'Maamulka weli uma diyaarin heshiiskan saxiixa. Fadlan la xiriir maareeyaha guriga.', checkAgain:'Mar kale hubi', tenantReceived:'Saxiixa kiraystaha waa la helay', signatureRecorded:'Saxiixaaga gacanta lagu qoray si ammaan ah ayaa loo diiwaangeliyey. Maamulka ayaa isaguna saxiixi kara marka uu diyaar yahay.', refresh:'Cusboonaysii xaaladda saxiixa', managerReceived:'Saxiixa maamulka waa la helay', managerSignedInfo:'Maareeyuhu wuu saxiixay heshiiskan. Kiraystuhu si gooni ah ayuu u eegi karaa una saxiixi karaa isagoo adeegsanaya QR-ga Unugga ee PIN-ka lagu xaqiijiyey.', bothReceived:'Labada saxiix waa la helay', archivePending:'Saxiixaaga iyo kan maareeyaha waa la kaydiyey. Maamulka ayaa dhammaystiraya kaydinta PDF-ga ugu dambeeya.', finalPending:'Labada saxiix waa la kaydiyey. PDF-ga ugu dambeeya weli waa in la sameeyo ama la soo geliyo.', retrying:'Mar kale ayaa la isku dayayaa…', retryPdf:'Mar kale samee PDF-ga', reviewComplete:'Dib u eeg heshiiska oo dhan ka hor saxiixa', openLease:'Fur Heshiiska', downloadLease:'Soo Degso Heshiiska', cannotPreview:'Heshiiskan laguma daawan karo biraawsarka. Soo degso si aad u akhrido heshiiska oo dhan ka hor saxiixa.', notUploaded:'Maamulka weli ma soo gelin dukumentiga heshiiska si loo eego. Fadlan la xiriir maareeyaha ka hor saxiixa.', reviewBefore:'Dib u eeg heshiiska ka hor saxiixa', unit:'Unug', starts:'Heshiisku bilaabmayo', ends:'Heshiisku dhammaanayo', rent:'Kirada billaha ah', deposit:'Debaajiga dammaanadda', tenantSigMgmt:'Saxiixa kiraystaha — maamulka horay ayuu u saxiixay', tenantSig:'Saxiixa kiraystaha', managerSigTenant:'Saxiixa maamulka — kiraystuhu horay ayuu u saxiixay', tenantSigning:'Kiraystaha saxiixaya: {name}. Dib u eeg heshiiska oo dhan, kadibna saxiix markaad diyaar tahay.', managerSigning:'Maareeyaha loo idmaday wuxuu dib u eegi karaa oo saxiixi karaa heshiiskan, ka hor ama ka dib kiraystaha.', managerHand:'Saxiixa gacanta ee maareeyaha', pen:'Isticmaal Apple Pencil ama fartaada si dabiici ah ugu qor. Saxiixa waxaa loo kaydinayaa xarriiqo qalin-gacmeed ah.', undo:'Ka noqo', clear:'Tirtir', tenantConfirm:'Kiraystuhu wuxuu xaqiijinayaa inuu dib u eegay heshiiskan oo uu si ikhtiyaari ah u saxiixayo.', managerConfirm:'Waxaan xaqiijinayaa inaan ahay maareeyaha loo idmaday, isla markaana aan oggolahay heshiiskan.', saving:'Saxiixa ayaa la kaydinayaa…', confirmTenant:'Xaqiiji saxiixa kiraystaha', confirmManager:'Xaqiiji saxiixa maareeyaha', enterSignature:'Fadlan qor saxiixa ka hor intaadan sii wadin.', unableStart:'Lama bilaabi karo saxiixa heshiiska.', unableRefresh:'Lama cusboonaysiin karo xaaladda saxiixa.', missingLink:'Lama helin xiriirka heshiiska saxiixan.', allowPopups:'Fadlan oggolow daaqadaha soo booda si aad u furto ama u soo dejiso heshiiska saxiixan.', unableOpen:'Lama furi karo PDF-ga heshiiska saxiixan.', unableSave:'Saxiixa lama kaydin karo.', unableFinalize:'Lama samayn karo PDF-ga heshiiska saxiixan.', correctedAdded:'Nuqul heshiis saxiixan oo la saxay ayaa lagu daray dukumentiyada heshiiska.', unableCorrect:'Lama samayn karo PDF-ga heshiiska ee la saxay.', signatureArea:'Meesha saxiixa gacanta ee {signer}', uploadSignature:'Ama soo geli sawirka saxiixa', invalidSignatureImage:'Dooro sawir saxiix oo PNG, JPG ama WebP ah oo ka yar 5 MB.', signerTenant:'Kirayste', signerManager:'Maareeye'
 },
 ar: {
  title:'التوقيع الذكي لعقد الإيجار', review:'مراجعة عقد الإيجار وتوقيعه', continueManager:'متابعة توقيع المدير', intro:'اكتب توقيعك مباشرة على الشاشة. يسجل الخادم تاريخ ووقت كل توقيع بشكل مستقل.', close:'إغلاق', preparing:'جارٍ إعداد جلسة التوقيع…', archived:'تم توقيع عقد الإيجار وأرشفته', bothSaved:'تم حفظ التوقيعين. يمكنك الآن عرض عقد الإيجار الموقع أو تنزيله أدناه.', view:'عرض عقد الإيجار الموقع', download:'تنزيل عقد الإيجار الموقع', preparingPdf:'جارٍ إعداد PDF…', tenant:'المستأجر', manager:'المدير', tenantSigned:'توقيع المستأجر:', managerSigned:'توقيع المدير:', correctedPreparing:'جارٍ إعداد النسخة المصححة…', correctedCopy:'إنشاء نسخة PDF مصححة', legacy:'تم توقيع هذا العقد قبل إضافة الحفظ الآمن للتوقيعات. تم الاحتفاظ بملف PDF الموقع الأصلي، لكن ملفات التوقيع الأصلية غير متاحة لإعادة الإنشاء بأمان.', notPrepared:'لم تُعد الإدارة هذا العقد للتوقيع بعد. يُرجى التواصل مع مدير العقار.', checkAgain:'تحقق مرة أخرى', tenantReceived:'تم استلام توقيع المستأجر', signatureRecorded:'تم حفظ توقيعك المكتوب بخط اليد بأمان. يمكن للإدارة التوقيع بشكل مستقل عندما تكون مستعدة.', refresh:'تحديث حالة التوقيع', managerReceived:'تم استلام توقيع الإدارة', managerSignedInfo:'وقع المدير هذا العقد. يمكن للمستأجر مراجعته وتوقيعه بشكل مستقل عبر بوابة QR الخاصة بالوحدة بعد التحقق من PIN.', bothReceived:'تم استلام التوقيعين', archivePending:'تم حفظ توقيعك وتوقيع المدير. تعمل الإدارة على إكمال أرشفة ملف PDF النهائي.', finalPending:'تم حفظ التوقيعين. لا يزال يتعين إنشاء ملف PDF النهائي أو تحميله.', retrying:'جارٍ إعادة المحاولة…', retryPdf:'إعادة إنشاء PDF', reviewComplete:'راجع عقد الإيجار كاملًا قبل التوقيع', openLease:'فتح عقد الإيجار', downloadLease:'تنزيل عقد الإيجار', cannotPreview:'لا يمكن معاينة ملف العقد في المتصفح. قم بتنزيله لمراجعة الاتفاقية كاملة قبل التوقيع.', notUploaded:'لم ترفع الإدارة مستند عقد الإيجار للمراجعة بعد. يُرجى التواصل مع مدير العقار قبل التوقيع.', reviewBefore:'مراجعة العقد قبل التوقيع', unit:'الوحدة', starts:'بداية العقد', ends:'نهاية العقد', rent:'الإيجار الشهري', deposit:'مبلغ التأمين', tenantSigMgmt:'توقيع المستأجر — وقعت الإدارة بالفعل', tenantSig:'توقيع المستأجر', managerSigTenant:'توقيع الإدارة — وقع المستأجر بالفعل', tenantSigning:'توقيع المستأجر: {name}. راجع العقد كاملًا ووقع عندما تكون مستعدًا.', managerSigning:'يمكن للمدير المفوض مراجعة هذا العقد وتوقيعه بشكل مستقل، قبل المستأجر أو بعده.', managerHand:'توقيع المدير بخط اليد', pen:'استخدم Apple Pencil أو إصبعك للكتابة بشكل طبيعي. يتم التقاط توقيعك كخطوط قلم مكتوبة يدويًا.', undo:'تراجع', clear:'مسح', tenantConfirm:'يؤكد المستأجر أنه راجع هذا العقد ويوقعه طوعًا.', managerConfirm:'أؤكد أنني المدير المفوض وأوافق على هذا العقد للتوقيع.', saving:'جارٍ حفظ التوقيع…', confirmTenant:'تأكيد توقيع المستأجر', confirmManager:'تأكيد توقيع المدير', enterSignature:'يرجى كتابة التوقيع قبل المتابعة.', unableStart:'تعذر بدء توقيع عقد الإيجار.', unableRefresh:'تعذر تحديث حالة التوقيع.', missingLink:'لم يتم إرجاع رابط عقد الإيجار الموقع.', allowPopups:'يرجى السماح بالنوافذ المنبثقة لفتح عقد الإيجار الموقع أو تنزيله.', unableOpen:'تعذر فتح ملف PDF لعقد الإيجار الموقع.', unableSave:'تعذر حفظ هذا التوقيع.', unableFinalize:'تعذر إنشاء ملف PDF لعقد الإيجار الموقع.', correctedAdded:'تمت إضافة نسخة مصححة من عقد الإيجار الموقع إلى مستندات العقد.', unableCorrect:'تعذر إعادة إنشاء ملف PDF المصحح.', signatureArea:'منطقة توقيع {signer} بخط اليد', uploadSignature:'أو ارفع صورة التوقيع', invalidSignatureImage:'اختر صورة توقيع بصيغة PNG أو JPG أو WebP وأقل من 5 ميغابايت.', signerTenant:'المستأجر', signerManager:'المدير'
 }
};

const canvasWidth = 1400;
const canvasHeight = 420;

export default function LeaseSigning({ lease, requestJson, onCompleted, tenantAccessToken = '', unitNumber = '', language = 'en' }) {
  const [open, setOpen] = useState(Boolean(tenantAccessToken));
  const [session, setSession] = useState(null);
  const [tenantLease, setTenantLease] = useState(null);
  const [sourceDocument, setSourceDocument] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const canvasRef = useRef(null);
  const uploadedSignatureRef = useRef(null);
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef(null);

  const isTenantFlow = Boolean(tenantAccessToken);
  const displayLease = lease || tenantLease || {};
  const signerType = isTenantFlow ? 'tenant' : 'manager';
  const selectedSourceDocument = sourceDocument && sourceDocument.mode === (session?.sourceDocumentMode || 'generated') ? sourceDocument : null;
  const signerName = signerType === 'tenant' ? session?.tenantName : 'Authorized manager';
  const t = tenantTranslations[language] || tenantTranslations.en;
  const formatSignedAt = (value) => value ? new Intl.DateTimeFormat(({ en: 'en-US', so: 'so-SO', ar: 'ar' })[language] || 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

  useEffect(() => {
    if (!open || (!tenantAccessToken && !lease?.id)) return;
    let active = true;
    setLoading(true);
    setError('');
    const endpoint = isTenantFlow
      ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing`
      : `/api/leases/${encodeURIComponent(lease.id)}/signing/start`;
    requestJson(endpoint, {
      method: isTenantFlow ? 'GET' : 'POST',
      body: isTenantFlow ? undefined : {},
      headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
    })
      .then((data) => {
        if (active) {
          setSession(data.session || null);
          if (data.lease) setTenantLease(data.lease);
          setSourceDocument(data.sourceDocument || null);
        }
      })
      .catch((loadError) => {
        if (active) setError(isTenantFlow ? t.unableStart : (loadError.message || t.unableStart));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [open, lease?.id, tenantAccessToken, unitNumber]);

  const refreshSigningStatus = async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = isTenantFlow
        ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing`
        : `/api/leases/${encodeURIComponent(lease.id)}/signing`;
      const data = await requestJson(endpoint, {
        method: 'GET',
        headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
      });
      setSession(data.session || null);
      if (data.lease) setTenantLease(data.lease);
      setSourceDocument(data.sourceDocument || null);
    } catch (refreshError) {
      setError(isTenantFlow ? t.unableRefresh : (refreshError.message || t.unableRefresh));
    } finally {
      setLoading(false);
    }
  };
  const selectOriginalLease = async () => {
    if (isTenantFlow || !session?.id || saving) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/source`,
        { method: 'POST', body: { mode: 'generated' } }
      );
      setSession(data.session || null);
      setSourceDocument(data.sourceDocument || null);
      setSuccessMessage('The original Riiroow-generated lease is selected for signing.');
    } catch (selectionError) {
      setError(selectionError.message || 'Unable to select the original Riiroow lease.');
    } finally {
      setSaving(false);
    }
  };

  const uploadCustomLease = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' || file.size < 1 || file.size > 9 * 1024 * 1024) {
      setError('Choose a PDF file no larger than 9 MB.');
      return;
    }
    if (isTenantFlow || !session?.id || saving) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const form = new FormData();
      form.append('document', file, file.name);
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/custom-document`,
        { method: 'POST', body: form }
      );
      setSession(data.session || null);
      if (data.session?.sourceDocumentMode !== 'custom' || data.sourceDocument?.mode !== 'custom' || !data.sourceDocument?.previewUrl) {
        setSourceDocument(null);
        throw new Error('The custom PDF was uploaded, but the server did not return it as the selected review document. The original lease is hidden until the custom PDF can be loaded. Refresh and try again.');
      }
      setSourceDocument(data.sourceDocument);
      setSuccessMessage('Custom lease uploaded and selected. Review this exact PDF before signing.');
    } catch (uploadError) {
      setError(uploadError.message || 'Unable to upload the custom lease PDF.');
    } finally {
      setSaving(false);
    }
  };


  const openSignedLease = async (download = false) => {
    if (!session?.id || !isTenantFlow) return;
    const newWindow = window.open('about:blank', '_blank');
    setDocumentLoading(true);
    setError('');
    try {
      const endpoint = `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing/${encodeURIComponent(session.id)}/final-document${download ? '?download=1' : ''}`;
      const data = await requestJson(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${tenantAccessToken}` },
      });
      if (!data.url) throw new Error(t.missingLink);
      if (newWindow) {
        newWindow.opener = null;
        newWindow.location.href = data.url;
      } else {
        throw new Error(t.allowPopups);
      }
    } catch (documentError) {
      newWindow?.close();
      setError(t.unableOpen);
    } finally {
      setDocumentLoading(false);
    }
  };

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const drawStrokes = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#171717';
    strokesRef.current.forEach((stroke) => {
      if (!stroke.length) return;
      context.beginPath();
      if (stroke.length === 1) {
        context.arc(stroke[0].x, stroke[0].y, 2.5, 0, Math.PI * 2);
        context.fill();
        return;
      }
      context.moveTo(stroke[0].x, stroke[0].y);
      stroke.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.stroke();
    });
    if (uploadedSignatureRef.current) {
      const image = uploadedSignatureRef.current;
      const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }
  };

  const startStroke = (event) => {
    if (saving || drawingRef.current) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(event.pointerId);
    drawingRef.current = true;
    activePointerIdRef.current = event.pointerId;
    activeStrokeRef.current = [pointFromEvent(event)];
    const context = canvas.getContext('2d');
    const point = activeStrokeRef.current[0];
    // Render a dot immediately so a deliberate tap is still a visible mark.
    context.beginPath();
    context.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
    context.fillStyle = '#171717';
    context.fill();
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#171717';
  };

  const continueStroke = (event) => {
    if (!drawingRef.current || !activeStrokeRef.current || event.pointerId !== activePointerIdRef.current) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    activeStrokeRef.current.push(point);
    const context = canvasRef.current.getContext('2d');
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const finishStroke = (event) => {
    if (!drawingRef.current || !activeStrokeRef.current || event.pointerId !== activePointerIdRef.current) return;
    event.preventDefault();
    strokesRef.current.push(activeStrokeRef.current);
    activeStrokeRef.current = null;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    setHasInk(true);
  };

  const clearSignature = () => {
    uploadedSignatureRef.current = null;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    setHasInk(false);
    drawStrokes();
  };

  const undoStroke = () => {
    if (strokesRef.current.length) strokesRef.current.pop();
    else uploadedSignatureRef.current = null;
    setHasInk(strokesRef.current.length > 0 || Boolean(uploadedSignatureRef.current));
    drawStrokes();
  };

  const uploadSignatureImage = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      setError(t.invalidSignatureImage);
      return;
    }
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      if (!image.naturalWidth || image.naturalWidth > 3000 || !image.naturalHeight || image.naturalHeight > 1200) {
        setError(t.invalidSignatureImage);
        return;
      }
      uploadedSignatureRef.current = image;
      strokesRef.current = [];
      drawStrokes();
      const pngDataUrl = canvasRef.current?.toDataURL('image/png');
      if (!pngDataUrl || pngDataUrl.length > 2796300) {
        uploadedSignatureRef.current = null;
        drawStrokes();
        setHasInk(false);
        setError(t.invalidSignatureImage);
        return;
      }
      setHasInk(true);
      setError('');
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError(t.invalidSignatureImage);
    };
    image.src = objectUrl;
  };

  const saveSignature = async () => {
    if (!canvasRef.current || (!strokesRef.current.length && !uploadedSignatureRef.current) || !session?.id) {
      setError(t.enterSignature);
      return;
    }
    if (!selectedSourceDocument?.mode || !selectedSourceDocument?.versionHash) {
      setError('Review the selected lease PDF before signing.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const signatureDataUrl = canvasRef.current.toDataURL('image/png');
      const signatureEndpoint = isTenantFlow
        ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing/${encodeURIComponent(session.id)}/signature`
        : `/api/leases/${encodeURIComponent(lease.id)}/signing/${encodeURIComponent(session.id)}/signature`;
      const data = await requestJson(signatureEndpoint, {
        method: 'POST',
        headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
        body: { signerType, signatureDataUrl, confirmed: true, sourceDocumentMode: selectedSourceDocument.mode, sourceDocumentVersion: selectedSourceDocument.versionHash },
      });
      setSession(data.session || null);
      clearSignature();
      setConfirmed(false);
      if (data.session?.status === 'signed') onCompleted?.();
    } catch (saveError) {
      setError(isTenantFlow ? t.unableSave : (saveError.message || t.unableSave));
    } finally {
      setSaving(false);
    }
  };

  const retryFinalDocument = async () => {
    if (!session?.id) return;
    setSaving(true);
    setError('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/finalize`,
        { method: 'POST', body: {} }
      );
      setSession(data.session || null);
      if (data.session?.status === 'signed') onCompleted?.();
    } catch (retryError) {
      setError(retryError.message || t.unableFinalize);
    } finally {
      setSaving(false);
    }
  };
  const regenerateSignedPdf = async () => {
    if (isTenantFlow || !session?.id || !displayLease.id) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/regenerate-pdf`,
        { method: 'POST', body: {} }
      );
      setSuccessMessage(data.message || t.correctedAdded);
      onCompleted?.();
    } catch (regenerateError) {
      setError(regenerateError.message || t.unableCorrect);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className="panel" style={{ marginTop: '14px' }}>
        <div className="panel-header">
          <div>
            <h4>{t.title}</h4>
            <p className="muted">Tenant signs through the PIN-verified unit QR portal; management signs separately using the manager account.</p>
          </div>
          <button className="primary-btn" type="button" onClick={() => setOpen(true)}>
            {isTenantFlow ? t.review : t.continueManager}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="panel" style={{ marginTop: '14px' }}>
      <div className="panel-header">
        <div>
          <h4>{t.title}</h4>
          <p className="muted">{t.intro}</p>
        </div>
        <button className="small-btn" type="button" onClick={() => { clearSignature(); setConfirmed(false); setOpen(false); }} disabled={saving}>{t.close}</button>
      </div>

      {loading ? <p role="status">{t.preparing}</p> : null}
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {successMessage ? <p className="success-text" role="status">{successMessage}</p> : null}

      {!loading && !isTenantFlow && session && !session.managerSignedAt && !session.tenantSignedAt && session.status !== 'signed' ? (
        <div className="panel" style={{ marginBottom: '12px' }}>
          <strong>Choose the lease document to sign</strong>
          <p className="muted">Use the original Riiroow lease or upload a PDF you edited and translated in Word. The selected document will be locked when either party signs.</p>
          <p className="muted">Currently selected: <strong>{session.sourceDocumentMode === 'custom' ? 'Custom uploaded PDF' : 'Original Riiroow lease'}</strong></p>
          <div className="form-actions">
            <button className="small-btn" type="button" onClick={selectOriginalLease} disabled={saving || session.sourceDocumentMode !== 'custom'}>
              Use original Riiroow lease
            </button>
            <label className="small-btn" style={{ display: 'inline-flex', alignItems: 'center', cursor: saving ? 'not-allowed' : 'pointer' }}>
              Upload custom lease PDF
              <input type="file" accept="application/pdf,.pdf" onChange={uploadCustomLease} disabled={saving} style={{ display: 'none' }} />
            </label>
          </div>
          <p className="muted">PDF only · Maximum 9 MB · Up to 100 pages. Uploading a replacement is disabled after either signature.</p>
        </div>
      ) : null}

      {!loading && session?.documentReady ? (
        <div className="empty-state" role="status">
          <h4>{t.archived}</h4>
          <p>{t.bothSaved}</p>
          {isTenantFlow ? (
            <div className="form-actions">
              <button className="small-btn" type="button" onClick={() => openSignedLease(false)} disabled={documentLoading}>
                {documentLoading ? t.preparingPdf : t.view}
              </button>
              <button className="small-btn" type="button" onClick={() => openSignedLease(true)} disabled={documentLoading}>
                {documentLoading ? t.preparingPdf : t.download}
              </button>
            </div>
          ) : null}
          <p className="muted">{t.tenant}: {session.tenantSignedAt ? formatSignedAt(session.tenantSignedAt) : '—'}</p>
          <p className="muted">{t.manager}: {session.managerSignedAt ? formatSignedAt(session.managerSignedAt) : '—'}</p>
          {!isTenantFlow && session.canRegeneratePdf ? (
            <div className="form-actions">
              <button className="small-btn" type="button" onClick={regenerateSignedPdf} disabled={saving}>
                {saving ? t.correctedPreparing : t.correctedCopy}
              </button>
            </div>
          ) : null}
          {!isTenantFlow && !session.canRegeneratePdf ? (
            <p className="muted">{t.legacy}</p>
          ) : null}
        </div>
      ) : null}

      {!loading && !session && isTenantFlow ? (
        <div role="status" className="empty-state">
          <p>{t.notPrepared}</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>{t.checkAgain}</button>
        </div>
      ) : null}
      {!loading && isTenantFlow && session?.tenantSignedAt && !session?.managerSignedAt ? (
        <div role="status" className="empty-state">
          <h4>{t.tenantReceived}</h4>
          <p>{t.signatureRecorded}</p>
          <p className="muted">{t.tenantSigned} {formatSignedAt(session.tenantSignedAt)}</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>{t.refresh}</button>
        </div>
      ) : null}
      {!loading && !isTenantFlow && session?.managerSignedAt && !session?.tenantSignedAt ? (
        <div role="status" className="empty-state">
          <h4>{t.managerReceived}</h4>
          <p>{t.managerSignedInfo}</p>
          <p className="muted">{t.managerSigned} {formatSignedAt(session.managerSignedAt)}</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>Refresh signing status</button>
        </div>
      ) : null}

      {!loading && isTenantFlow && session?.tenantSignedAt && session?.managerSignedAt && !session?.documentReady ? (
        <div role="status" className="empty-state">
          <h4>{t.bothReceived}</h4>
          <p>{t.archivePending}</p>
        </div>
      ) : null}
      {!loading && !isTenantFlow && session?.tenantSignedAt && session?.managerSignedAt && !session?.documentReady ? (
        <div>
          <p>{t.finalPending}</p>
          <div className="form-actions">
            <button className="primary-btn" type="button" onClick={retryFinalDocument} disabled={saving}>
              {saving ? t.retrying : t.retryPdf}
            </button>
          </div>
        </div>
      ) : null}

      {!loading && selectedSourceDocument ? (
        <div className="panel qr-lease-source-panel" style={{ marginBottom: '12px' }}>
          <strong>{t.reviewComplete}</strong>
          <p className="muted">{selectedSourceDocument.name}</p>
          {selectedSourceDocument.mimeType === 'application/pdf' ? (
            <iframe className="qr-lease-source-preview" title={t.reviewComplete} src={selectedSourceDocument.previewUrl} />
          ) : selectedSourceDocument.mimeType?.startsWith('image/') ? (
            <img className="qr-lease-source-image" src={sourceDocument.previewUrl} alt={t.reviewComplete} />
          ) : (
            <p className="muted">{t.cannotPreview}</p>
          )}
          <div className="form-actions">
            <a className="small-btn" href={selectedSourceDocument.previewUrl} target="_blank" rel="noopener noreferrer">{t.openLease}</a>
            <a className="small-btn" href={selectedSourceDocument.downloadUrl}>{t.downloadLease}</a>
            <button type="button" className="small-btn" onClick={refreshSigningStatus} disabled={loading || saving}>{loading ? 'Refreshing…' : 'Refresh preview link'}</button>
          </div>
        </div>
      ) : null}
      {!loading && session?.sourceDocumentMode === 'custom' && !selectedSourceDocument ? (
        <div className="empty-state" role="alert">
          <p>The custom lease PDF is selected, but its preview could not be loaded. The original Riiroow lease is intentionally hidden so nobody reviews or signs the wrong document. Refresh the signing screen or upload the custom PDF again.</p>
        </div>
      ) : null}
      {!loading && isTenantFlow && !selectedSourceDocument ? (
        <div className="empty-state" role="status">
          <p>{t.notUploaded}</p>
        </div>
      ) : null}

      {!loading && session && session.status !== 'signed' && session.status !== 'document_pending' && (isTenantFlow ? !session.tenantSignedAt : !session.managerSignedAt) ? (
        <div>
          <div className="panel" style={{ marginBottom: '12px' }}>
            <strong>{t.reviewBefore}</strong>
            <div className="form-grid" style={{ marginTop: '10px' }}>
              <div><span className="muted">{t.tenant}</span><p>{displayLease.tenantName || displayLease.tenant_name || session.tenantName || '—'}</p></div>
              <div><span className="muted">{t.unit}</span><p>{displayLease.unitNumber ?? displayLease.unit_number ?? '—'}</p></div>
              <div><span className="muted">{t.starts}</span><p>{displayLease.startDate || displayLease.start_date || '—'}</p></div>
              <div><span className="muted">{t.ends}</span><p>{displayLease.endDate || displayLease.end_date || '—'}</p></div>
              <div><span className="muted">{t.rent}</span><p>{displayLease.monthlyRent ?? displayLease.monthly_rent ?? '—'}</p></div>
              <div><span className="muted">{t.deposit}</span><p>{displayLease.securityDeposit ?? displayLease.security_deposit ?? '—'}</p></div>
            </div>
            {displayLease.notes ? <p className="muted">{displayLease.notes}</p> : null}
          </div>
          <div className="panel" style={{ background: 'var(--panel-alt)', marginBottom: '12px' }}>
            <strong>{signerType === 'tenant' ? (session.managerSignedAt ? t.tenantSigMgmt : t.tenantSig) : (session.tenantSignedAt ? t.managerSigTenant : t.manager)}</strong>
            <p className="muted" style={{ marginBottom: 0 }}>
              {signerType === 'tenant'
                ? t.tenantSigning.replace('{name}', signerName || t.tenant)
                : t.managerSigning}
            </p>
            {session.tenantSignedAt ? <p className="muted">{t.tenantSigned} {formatSignedAt(session.tenantSignedAt)}</p> : null}
          </div>

          <label style={{ display: 'block', marginBottom: '8px' }}>
            {signerType === 'tenant' ? t.tenantSig : t.managerHand}
          </label>
          <div style={{
            border: '1px solid var(--border)',
            borderRadius: '12px',
            background: '#ffffff',
            overflow: 'hidden',
            touchAction: 'none',
          }}>
            <canvas
              ref={canvasRef}
              width={canvasWidth}
              height={canvasHeight}
              aria-label={t.signatureArea.replace('{signer}', signerType === 'tenant' ? t.signerTenant : t.signerManager)}
              onPointerDown={startStroke}
              onPointerMove={continueStroke}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              style={{ display: 'block', width: '100%', height: '210px', touchAction: 'none', cursor: 'crosshair' }}
            />
          </div>
          <p className="muted">{t.pen}</p>
          <label className="small-btn" style={{ display: 'inline-flex', alignItems: 'center', cursor: saving ? 'not-allowed' : 'pointer', marginBottom: '10px' }}>
            {t.uploadSignature}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadSignatureImage} disabled={saving} style={{ display: 'none' }} />
          </label>
          <div className="form-actions">
            <button className="small-btn" type="button" onClick={undoStroke} disabled={!hasInk || saving}>{t.undo}</button>
            <button className="small-btn" type="button" onClick={clearSignature} disabled={saving}>{t.clear}</button>
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>
              {signerType === 'tenant'
                ? t.tenantConfirm
                : t.managerConfirm}
            </span>
          </label>
          <button className="primary-btn" type="button" onClick={saveSignature} disabled={!confirmed || saving || !hasInk || !selectedSourceDocument?.versionHash}>
            {saving ? t.saving : signerType === 'tenant' ? t.confirmTenant : t.confirmManager}
          </button>
        </div>
      ) : null}
    </section>
  );
}
