import React, { useCallback, useEffect, useRef, useState } from 'react';
import HandoverSignaturePad from './HandoverSignaturePad.jsx';

const dateLabel = (value, language = 'en') => value ? new Intl.DateTimeFormat(({ en: 'en-GB', so: 'so-SO', ar: 'ar' })[language] || 'en-GB', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const copy = {
  en: {
    tenantRecords: 'Tenant records', preview: 'Preview in browser', openPdf: 'Open PDF separately', closePreview: 'Close preview',
    signPrompt: 'Review the generated PDF above, then sign the property handover', signedArchive: 'Your signature is recorded. The signed handover PDF is now archived.',
    signedRetry: 'Your signature is recorded. Management can retry final PDF generation from the handover record.',
    acknowledged: 'Acknowledgement recorded.', loadError: 'Unable to load your handover and history records.',
    correctionError: 'Unable to submit correction request.', acknowledgementError: 'Unable to record acknowledgement.',
    statusDraft: 'Draft', statusCompleted: 'Completed', statusPending: 'Pending', statusInProgress: 'In progress',
    title: 'Handover & Property History', intro: 'Review your apartment condition records and ask management to correct a factual error.',
    back: 'Back to Services', handovers: 'Apartment handovers', history: 'Documented tenant history',
    noneHandover: 'No handover records are currently available for this lease.', noneHistory: 'No documented tenant history is available.',
    status: 'Status', room: 'Room condition', inventory: 'Inventory', keys: 'Keys / access items', water: 'Water meter', electricity: 'Electricity meter',
    notes: 'Notes', managerAck: 'Manager acknowledgement', tenantAck: 'Your acknowledgement', pending: 'Pending',
    acknowledge: 'Acknowledge reviewed handover', acknowledgeConfirm: 'Confirm that you have reviewed this handover record? This records your acknowledgement, not agreement with any separate financial claim.',
    correctionTitle: 'Request a correction', correctionIntro: 'If a factual detail is incorrect, identify the record and explain what should be corrected. Management will review your request.',
    record: 'Record', choose: 'Choose a record', requested: 'Requested correction', submit: 'Submit correction request', submitting: 'Submitting…',
    submitted: 'Your correction request has been submitted for management review.', noEvidence: 'No evidence attached.',
    draftDocument: 'Review the generated handover draft (PDF) before signing', signedDocument: 'Download final signed handover (PDF)', editedDocument: 'Additional edited PDF version', evidence: 'Inspection evidence',
    date: 'Date', type: 'Type', summary: 'Summary', resolution: 'Resolution', reviewed: 'Reviewed',
  },
  so: {
    tenantRecords: 'Diiwaannada kiraystaha', preview: 'Ku eeg biraawsarka', openPdf: 'PDF gooni u fur', closePreview: 'Xir eegista',
    signPrompt: 'Dib u eeg PDF-ga kore, kadibna saxiix wareejinta guriga', signedArchive: 'Saxiixaaga waa la diiwaangeliyey. PDF-ga wareejinta ee saxiixan hadda waa la kaydiyey.',
    signedRetry: 'Saxiixaaga waa la diiwaangeliyey. Maamulka ayaa mar kale ka samayn kara PDF-ga kama dambaysta ah diiwaanka wareejinta.',
    acknowledged: 'Xaqiijinta waa la diiwaangeliyey.', loadError: 'Lama soo gelin karo diiwaannada wareejinta iyo taariikhda.',
    correctionError: 'Lama gudbin karo codsiga sixitaanka.', acknowledgementError: 'Lama diiwaangelin karo xaqiijinta.',
    statusDraft: 'Qabyo', statusCompleted: 'Dhammaystiran', statusPending: 'Sugaya', statusInProgress: 'Socda',
    title: 'Wareejinta iyo Taariikhda Guriga', intro: 'Dib u eeg diiwaanka xaaladda gurigaaga, kana codso maamulka inuu saxo xog khaldan.',
    back: 'Ku Laabo Adeegyada', handovers: 'Diiwaanka wareejinta guriga', history: 'Taariikhda kiraystaha',
    noneHandover: 'Ma jiro diiwaan wareejin oo hadda u diyaar ah heshiiskan.', noneHistory: 'Ma jiro taariikh kirayste oo la diiwaangeliyey.',
    status: 'Xaaladda', room: 'Xaaladda qolalka', inventory: 'Alaabta guriga', keys: 'Furayaasha / gelitaanka', water: 'Mitirka biyaha', electricity: 'Mitirka korontada',
    notes: 'Faahfaahin', managerAck: 'Xaqiijinta maareeyaha', tenantAck: 'Xaqiijintaada', pending: 'Sugaya',
    acknowledge: 'Xaqiiji inaad dib u eegtay diiwaanka', acknowledgeConfirm: 'Ma xaqiijinaysaa inaad dib u eegtay diiwaanka wareejinta? Tani waa xaqiijin dib-u-eegis, mana aha oggolaansho sheegasho lacageed oo gaar ah.',
    correctionTitle: 'Codso sixitaanka diiwaanka', correctionIntro: 'Haddii xog khaldan ku jirto, dooro diiwaanka oo sharax waxa la saxayo. Maamulka ayaa dib u eegaya codsigaaga.',
    record: 'Diiwaanka', choose: 'Dooro diiwaan', requested: 'Sixitaanka la codsanayo', submit: 'Gudbi codsiga sixitaanka', submitting: 'Waa la gudbinayaa…',
    submitted: 'Codsigaaga sixitaanka waxaa loo gudbiyey maamulka.', noEvidence: 'Wax caddayn ah laguma darin.',
    draftDocument: 'Dib u eeg qabyo-qoraalka wareejinta (PDF) ka hor saxiixa', signedDocument: 'Soo dejiso dukumentiga wareejinta ee la saxiixay (PDF)', editedDocument: 'Nuqul PDF ah oo dheeraad ah', evidence: 'Caddaynta kormeerka',
    date: 'Taariikh', type: 'Nooc', summary: 'Soo koobid', resolution: 'Xallinta', reviewed: 'Dib loo eegay',
  },
  ar: {
    tenantRecords: 'سجلات المستأجر', preview: 'معاينة في المتصفح', openPdf: 'فتح PDF بشكل منفصل', closePreview: 'إغلاق المعاينة',
    signPrompt: 'راجع ملف PDF أعلاه ثم وقّع على تسليم العقار', signedArchive: 'تم تسجيل توقيعك وأرشفة ملف PDF الخاص بالتسليم الموقع.',
    signedRetry: 'تم تسجيل توقيعك. يمكن للإدارة إعادة إنشاء ملف PDF النهائي من سجل التسليم.',
    acknowledged: 'تم تسجيل الإقرار.', loadError: 'تعذر تحميل سجلات التسليم والسجل التاريخي.',
    correctionError: 'تعذر إرسال طلب التصحيح.', acknowledgementError: 'تعذر تسجيل الإقرار.',
    statusDraft: 'مسودة', statusCompleted: 'مكتمل', statusPending: 'قيد الانتظار', statusInProgress: 'قيد التنفيذ',
    title: 'سجل تسليم الشقة وتاريخها', intro: 'راجع سجلات حالة شقتك واطلب من الإدارة تصحيح أي معلومة غير دقيقة.',
    back: 'العودة إلى الخدمات', handovers: 'سجلات تسليم الشقة', history: 'السجل الموثق للمستأجر',
    noneHandover: 'لا توجد سجلات تسليم متاحة لهذا العقد حاليًا.', noneHistory: 'لا يوجد سجل موثق للمستأجر.',
    status: 'الحالة', room: 'حالة الغرف', inventory: 'الموجودات', keys: 'المفاتيح / عناصر الدخول', water: 'عداد المياه', electricity: 'عداد الكهرباء',
    notes: 'ملاحظات', managerAck: 'إقرار الإدارة', tenantAck: 'إقرارك', pending: 'قيد الانتظار',
    acknowledge: 'تأكيد مراجعة سجل التسليم', acknowledgeConfirm: 'هل تؤكد أنك راجعت سجل التسليم؟ هذا يثبت المراجعة ولا يعني الموافقة على أي مطالبة مالية منفصلة.',
    correctionTitle: 'طلب تصحيح', correctionIntro: 'إذا كانت هناك معلومة غير صحيحة، اختر السجل واشرح ما يجب تصحيحه. ستراجع الإدارة طلبك.',
    record: 'السجل', choose: 'اختر سجلًا', requested: 'التصحيح المطلوب', submit: 'إرسال طلب التصحيح', submitting: 'جارٍ الإرسال…',
    submitted: 'تم إرسال طلب التصحيح إلى الإدارة للمراجعة.', noEvidence: 'لا توجد مرفقات.',
    draftDocument: 'راجع مسودة التسليم المولدة (PDF) قبل التوقيع', signedDocument: 'تنزيل محضر التسليم النهائي الموقع (PDF)', editedDocument: 'نسخة PDF إضافية معدلة', evidence: 'أدلة الفحص',
    date: 'التاريخ', type: 'النوع', summary: 'الملخص', resolution: 'المعالجة', reviewed: 'تمت المراجعة',
  },
};

export default function TenantHandoverPortal({ requestJson, token, unitNumber, language = 'en', backLabel, onBack }) {
  const t = copy[language] || copy.en;
  const formatDate = (value) => dateLabel(value, language);
  const translateStatus = (value) => ({ draft: t.statusDraft, completed: t.statusCompleted, pending: t.statusPending, 'in progress': t.statusInProgress })[String(value || '').toLowerCase()] || value || '—';
  const [handovers, setHandovers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [correctionEntryId, setCorrectionEntryId] = useState('');
  const [correctionText, setCorrectionText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewDocument, setPreviewDocument] = useState(null);
  const requestRef = useRef(requestJson);
  useEffect(() => { requestRef.current = requestJson; }, [requestJson]);

  const tenantRequest = useCallback((path, options = {}) => requestRef.current(path, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  }), [token]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [handoverData, historyData] = await Promise.all([
        tenantRequest(`/api/handovers/tenant/${encodeURIComponent(unitNumber)}/current`),
        tenantRequest(`/api/tenant-history/tenant/${encodeURIComponent(unitNumber)}`),
      ]);
      setHandovers(handoverData.handovers || []);
      setEntries(historyData.entries || []);
    } catch (loadError) {
      setError(t.loadError);
    }
  }, [tenantRequest, unitNumber]);

  useEffect(() => { void load(); }, [load]);

  const submitCorrection = async (event) => {
    event.preventDefault();
    if (!correctionEntryId || !correctionText.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await tenantRequest(`/api/tenant-history/tenant/${encodeURIComponent(unitNumber)}/corrections`, {
        method: 'POST',
        body: { historyEntryId: correctionEntryId, requestedCorrection: correctionText.trim() },
      });
      setCorrectionEntryId('');
      setCorrectionText('');
      setNotice(t.submitted);
    } catch (submitError) {
      setError(t.correctionError);
    } finally { setBusy(false); }
  };

  const acknowledge = async (handover) => {
    if (!window.confirm(t.acknowledgeConfirm)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await tenantRequest(`/api/handovers/tenant/${encodeURIComponent(unitNumber)}/${encodeURIComponent(handover.id)}/acknowledge`, { method: 'POST', body: {} });
      setNotice(t.acknowledged);
      await load();
    } catch (ackError) { setError(t.acknowledgementError); }
    finally { setBusy(false); }
  };

  return (
    <section className="panel qr-form-panel" dir={language === 'ar' ? 'rtl' : 'ltr'} style={{ marginTop: '16px' }}>
      <div className="panel-header">
        <div><p className="eyebrow">{t.tenantRecords}</p><h3>{t.title}</h3><p>{t.intro}</p></div>
        <button className="small-btn" type="button" onClick={() => onBack?.()}>{backLabel || t.back}</button>
      </div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {notice ? <p className="success-text" role="status">{notice}</p> : null}

      <h4>{t.handovers}</h4>
      {handovers.length ? handovers.map((item) => (
        <article key={item.id} style={{ border: '1px solid var(--border-color, #ddd)', borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <strong>{item.handover_type} — {formatDate(item.handover_date)}</strong>
          <p>{t.status}: {translateStatus(item.status)}</p>
          <p>{t.room}: {Array.isArray(item.room_conditions) ? item.room_conditions.map((room) => [room.room, room.condition, room.notes].filter(Boolean).join(': ')).join('; ') || '—' : '—'}</p>
          <p>{t.inventory}: {Array.isArray(item.inventory) ? item.inventory.map((entry) => [entry.item, entry.condition].filter(Boolean).join(' — ')).filter(Boolean).join(', ') || '—' : '—'}</p>
          <p>{t.keys}: {Array.isArray(item.keys_and_access_items) ? item.keys_and_access_items.map((entry) => [entry.item, entry.quantity].filter(Boolean).join(' — ')).filter(Boolean).join(', ') || '—' : '—'}</p>
          <p>{t.water}: {item.meter_readings?.water ?? '—'} · {t.electricity}: {item.meter_readings?.electricity ?? '—'}</p>
          <p>{t.notes}: {item.notes || '—'}</p>
          <p>{t.managerAck}: {item.manager_signed_at ? dateLabel(item.manager_signed_at) : t.pending}</p>
          <p>{t.tenantAck}: {item.tenant_signed_at ? dateLabel(item.tenant_signed_at) : t.pending}</p>
          {item.evidence?.length ? (
            <div style={{ marginTop: 12 }}>
              <strong>{t.evidence}</strong>
              <div className="handover-evidence-preview">
                {item.evidence.map((file) => {
                  const caption = String(file.caption || '');
                  const isOriginal = caption === 'HANDOVER_DOCUMENT:ORIGINAL';
                  const isSigned = caption === 'HANDOVER_DOCUMENT:SIGNED';
                  const isEdited = caption.startsWith('HANDOVER_DOCUMENT:EDITED:');
                  const isDocument = isOriginal || isSigned || isEdited;
                  const label = isOriginal ? t.draftDocument : isSigned ? t.signedDocument
                    : isEdited ? `${t.editedDocument} ${caption.split(':').pop()}` : file.original_name;
                  return isDocument ? (
                    <div key={file.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '8px 0' }}>
                      <span>{label}</span>
                      <button type="button" className="small-btn" onClick={() => setPreviewDocument({ id: file.id, url: file.url, label })}>{t.preview}</button>
                      <a href={file.url} target="_blank" rel="noreferrer">{t.openPdf}</a>
                      {previewDocument?.id === file.id ? <div style={{ flexBasis: '100%', marginTop: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <strong>{label}</strong>
                          <button type="button" className="small-btn" onClick={() => setPreviewDocument(null)}>{t.closePreview}</button>
                        </div>
                        <iframe title={label} src={file.url} style={{ width: '100%', height: 'min(75vh, 900px)', border: '1px solid var(--border-color, #ddd)', borderRadius: 8, background: '#fff' }} />
                      </div> : null}
                    </div>
                  ) : (
                    <a key={file.id} href={file.url} target="_blank" rel="noreferrer" style={{ display: 'inline-block', margin: '6px 10px 6px 0' }}>
                      <img src={file.url} alt={file.original_name} loading="lazy" style={{ maxWidth: 120, maxHeight: 100, objectFit: 'cover', display: 'block' }} />
                    </a>
                  );
                })}
              </div>
            </div>
          ) : <p className="muted">{t.noEvidence}</p>}
          {item.manager_signed_at && !item.tenant_signed_at && item.status === 'Draft' ? (
            <HandoverSignaturePad
              requestJson={tenantRequest}
              endpoint={`/api/handovers/tenant/${encodeURIComponent(unitNumber)}/${encodeURIComponent(item.id)}/signing/tenant`}
              headers={{ Authorization: `Bearer ${token}` }}
              signerType="tenant"
              label={t.signPrompt}
              language={language}
              onCompleted={async (result) => { setNotice(result.signedDocumentReady ? t.signedArchive : t.signedRetry); await load(); }}
            />
          ) : null}
          {item.status === 'Completed' && !item.tenant_acknowledged_at ? <button type="button" className="primary-btn" disabled={busy} onClick={() => void acknowledge(item)}>{t.acknowledge}</button> : null}
        </article>
      )) : <p className="muted">{t.noneHandover}</p>}

      <h4>{t.history}</h4>
      {entries.length ? <div className="table-wrap"><table><thead><tr><th>{t.date}</th><th>{t.type}</th><th>{t.summary}</th><th>{t.resolution}</th></tr></thead><tbody>{entries.map((item) => <tr key={item.id}><td>{formatDate(item.event_date)}</td><td>{item.entry_type}</td><td><strong>{item.summary}</strong><br />{item.details}</td><td>{item.resolution_status}<br />{item.resolution_notes}</td></tr>)}</tbody></table></div> : <p className="muted">{t.noneHistory}</p>}

      {entries.length ? <form className="crud-form" onSubmit={submitCorrection} style={{ marginTop: 18 }}>
        <h4>{t.correctionTitle}</h4>
        <p>{t.correctionIntro}</p>
        <label>{t.record}<select required value={correctionEntryId} onChange={(event) => setCorrectionEntryId(event.target.value)}><option value="">{t.choose}</option>{entries.map((item) => <option key={item.id} value={item.id}>{formatDate(item.event_date)} — {item.summary}</option>)}</select></label>
        <label>{t.requested}<textarea required rows="3" maxLength={2000} value={correctionText} onChange={(event) => setCorrectionText(event.target.value)} placeholder={t.requested} /></label>
        <div className="form-actions"><button type="submit" className="primary-btn" disabled={busy || !correctionEntryId || !correctionText.trim()}>{busy ? t.submitting : t.submit}</button></div>
      </form> : null}
    </section>
  );
}
