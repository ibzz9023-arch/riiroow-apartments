import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DOCUMENT_TEMPLATES } from './documentTemplates.js';

export default function DocumentTemplateStudio({ requestJson, role, onGenerated }) {
  const [language, setLanguage] = useState('en');
  const [templateId, setTemplateId] = useState('');
  const [fields, setFields] = useState({});
  const [tenantContext, setTenantContext] = useState({ tenants: [], leases: [], units: [] });
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestJsonRef = useRef(requestJson);
  requestJsonRef.current = requestJson;
  const isAdmin = String(role || '').toLowerCase() === 'admin';
  const available = useMemo(() => DOCUMENT_TEMPLATES.filter((item) => !item.adminOnly || isAdmin), [isAdmin]);
  const selected = available.find((item) => item.id === templateId) || available[0] || null;

  useEffect(() => {
    if (!templateId && available.length) setTemplateId(available[0].id);
  }, [available, templateId]);

  useEffect(() => {
    requestJsonRef.current('/api/document-archive/template-context')
      .then((data) => setTenantContext({ tenants: data.tenants || [], leases: data.leases || [], units: data.units || [] }))
      .catch(() => setTenantContext({ tenants: [], leases: [], units: [] }));
  }, []);

  useEffect(() => {
    if (!selected) return;
    const tenant = tenantContext.tenants.find((item) => item.id === selectedTenantId);
    const unit = tenantContext.units.find((item) => item.id === selectedUnitId)
      || (tenant ? tenantContext.units.find((item) => String(item.unit_number) === String(tenant.unit_number)) : null);
    const lease = tenant ? (tenantContext.leases.find((item) => item.tenant_id === tenant.id && item.status === 'active')
      || tenantContext.leases.find((item) => item.tenant_id === tenant.id)) : null;
    const next = {};
    const autoFieldIds = [];
    for (const field of selected.fields) {
      const label = field.labelEn.toLowerCase();
      const isAutoField = /^(tenant full name|tenant name|applicant full name|unit number( \/ location)?|phone number|email address|floor|bedrooms|bathrooms|unit type|existing lease reference|original lease reference|lease reference|renewal start date|monthly rent \(usd\))$/.test(label);
      if (isAutoField) autoFieldIds.push(field.id);
      if (tenant && /^(tenant full name|tenant name|applicant full name)$/.test(label)) next[field.id] = tenant.name || '';
      else if (/^unit number( \/ location)?$/.test(label)) next[field.id] = tenant?.unit_number ?? lease?.unit_number ?? unit?.unit_number ?? '';
      else if (tenant && label === 'phone number') next[field.id] = tenant.phone || '';
      else if (tenant && label === 'email address') next[field.id] = tenant.email || '';
      else if (unit && label === 'floor') next[field.id] = unit.floor ?? '';
      else if (unit && label === 'bedrooms') next[field.id] = unit.bedrooms ?? '';
      else if (unit && label === 'bathrooms') next[field.id] = unit.bathrooms ?? '';
      else if (unit && label === 'unit type') next[field.id] = unit.unit_type || '';
      else if (label === 'existing lease reference' || label === 'original lease reference' || label === 'lease reference') next[field.id] = lease?.id || '';
      else if (label === 'renewal start date' && lease?.end_date) next[field.id] = lease.end_date;
      else if (label === 'monthly rent (usd)' && lease?.monthly_rent != null) next[field.id] = String(lease.monthly_rent);
    }
    setFields((current) => {
      const updated = { ...current };
      for (const id of autoFieldIds) updated[id] = '';
      return { ...updated, ...next };
    });
  }, [selected, selectedTenantId, selectedUnitId, tenantContext]);

  const updateField = (id, value) => setFields((current) => ({ ...current, [id]: value }));

  const generate = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson('/api/document-archive/generate', {
        method: 'POST',
        body: { templateId: selected.id, language, fields },
      });
      setNotice(language === 'so'
        ? 'Dukumentiga qabyo-qoraalka ah waa la sameeyay waxaana lagu kaydiyay Document & Records iyo Document Vault.'
        : 'Draft generated and saved to Document & Records and the Document Vault.');
      setFields({});
      if (onGenerated) await onGenerated(result.document);
    } catch (e) {
      setError(e.message || 'Unable to generate this document.');
    } finally {
      setBusy(false);
    }
  };

  const title = (item) => language === 'so' ? item.titleSo : item.titleEn;
  const label = (item) => language === 'so' ? item.labelSo : item.labelEn;

  return (
    <section className="panel document-template-studio">
      <div className="panel-header">
        <div>
          <h3>{language === 'so' ? 'Samee Dukumenti' : 'Generate a document'}</h3>
          <p>{language === 'so'
            ? 'Dooro foom, buuxi xogta, kadibna samee PDF qabyo ah oo si toos ah loogu kaydinayo kaydka dukumentiyada.'
            : 'Choose a template, complete its fields, and create a draft PDF saved directly to the document archive.'}</p>
        </div>
        <div className="document-template-language" role="group" aria-label="Document language">
          <button type="button" className={language === 'en' ? 'primary-btn' : 'secondary-btn'} onClick={() => setLanguage('en')}>English</button>
          <button type="button" className={language === 'so' ? 'primary-btn' : 'secondary-btn'} onClick={() => setLanguage('so')}>Soomaali</button>
        </div>
      </div>
      <form onSubmit={generate} className="document-template-form">
        <label className="document-template-wide">
          {language === 'so' ? 'Ka soo qaado diiwaanka guriga (ikhtiyaari)' : 'Prefill from an existing unit record (optional)'}
          <select value={selectedUnitId} onChange={(event) => setSelectedUnitId(event.target.value)}>
            <option value="">{language === 'so' ? 'Ha dooran guri' : 'Do not select a unit'}</option>
            {tenantContext.units.map((unit) => <option key={unit.id} value={unit.id}>Unit {unit.unit_number}</option>)}
          </select>
        </label>
        <label className="document-template-wide">
          {language === 'so' ? 'Ka soo qaado diiwaanka kiraystaha (ikhtiyaari)' : 'Prefill from an existing tenant record (optional)'}
          <select value={selectedTenantId} onChange={(event) => { const id = event.target.value; setSelectedTenantId(id); const tenant = tenantContext.tenants.find((item) => item.id === id); const unit = tenantContext.units.find((item) => String(item.unit_number) === String(tenant?.unit_number)); setSelectedUnitId(unit?.id || ''); }}>
            <option value="">{language === 'so' ? 'Ha dooran kirayste' : 'Do not select a tenant'}</option>
            {tenantContext.tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · Unit {tenant.unit_number || '—'}</option>)}
          </select>
        </label>
        <label className="document-template-wide">
          {language === 'so' ? 'Nooca dukumentiga' : 'Document type'}
          <select value={selected?.id || ''} onChange={(event) => { setTemplateId(event.target.value); setFields({}); }}>
            {available.map((item) => <option key={item.id} value={item.id}>{title(item)}</option>)}
          </select>
        </label>
        {selected?.fields.map((field) => (
          <label key={field.id}>
            {label(field)}
            {field.labelEn.toLowerCase().includes('description') || field.labelEn.toLowerCase().includes('summary') || field.labelEn.toLowerCase().includes('notes') || field.labelEn.toLowerCase().includes('terms') || field.labelEn.toLowerCase().includes('rules') || field.labelEn.toLowerCase().includes('actions') || field.labelEn.toLowerCase().includes('comments')
              ? <textarea rows={2} maxLength={3000} value={fields[field.id] || ''} onChange={(event) => updateField(field.id, event.target.value)} />
              : <input maxLength={3000} value={fields[field.id] || ''} onChange={(event) => updateField(field.id, event.target.value)} />}
          </label>
        ))}
        <div className="document-template-wide document-template-actions">
          <button type="submit" className="primary-btn" disabled={busy || !selected}>
            {busy ? (language === 'so' ? 'La samaynayaa…' : 'Generating…') : (language === 'so' ? 'Samee PDF oo kaydi' : 'Generate PDF & save')}
          </button>
          <span>{language === 'so' ? 'Dukumentigu wuxuu ahaanayaa qabyo ilaa dib loo eego lana saxiixo.' : 'The PDF remains a draft until reviewed and signed.'}</span>
        </div>
      </form>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {notice ? <p className="document-archive-notice" role="status">{notice}</p> : null}
    </section>
  );
}
