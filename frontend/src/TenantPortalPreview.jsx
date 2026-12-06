import React, { useState } from 'react';
import './TenantPortalPreview.css';

const services = [
  { id: 'maintenance', icon: '⌁', title: 'Maintenance', description: 'Report a repair or an issue in your apartment.', tag: 'Photo · Video · Voice', tone: 'gold' },
  { id: 'payment', icon: '$', title: 'Payment notification', description: 'Let management know about a payment you have made.', tag: 'Manager review required', tone: 'green' },
  { id: 'moveout', icon: '↗', title: 'Move-out request', description: 'Send your requested move-out date to management.', tag: 'Request only', tone: 'blue' },
  { id: 'handover', icon: '▤', title: 'Handover & property history', description: 'View your available handover records and property history.', tag: 'Records', tone: 'purple' },
  { id: 'lease', icon: '▧', title: 'Review & sign lease', description: 'Open your lease review and signing options.', tag: 'Lease documents', tone: 'gold' },
];

const detailCopy = {
  maintenance: ['Report a maintenance issue', 'Tell management what needs attention. You can add a description and supporting photo, video or voice recording.'],
  payment: ['Notify management of a payment', 'Submit the amount, payment method and optional transaction reference. A notification is not a receipt or confirmation.'],
  moveout: ['Request to move out', 'Choose your requested date and provide a reason. Sending a request does not terminate your lease.'],
  handover: ['Handover & property history', 'Review the handover records made available to you for this apartment.'],
};

export default function TenantPortalPreview({ unitNumber = '101' }) {
  const [active, setActive] = useState('home');
  const [leaseAction, setLeaseAction] = useState('');
  const [language, setLanguage] = useState('English');
  const [notice, setNotice] = useState(false);
  const selected = services.find((service) => service.id === active);

  const openService = (id) => {
    setActive(id);
    setLeaseAction('');
  };
  const goHome = () => {
    setActive('home');
    setLeaseAction('');
  };

  return (
    <main className="tenant-preview">
      <div className="tenant-preview-device">
        <header className="tenant-preview-header">
          <div className="tenant-preview-brand">
            <img src={import.meta.env.BASE_URL + 'riiroow-logo.png'} alt="Riiroow Apartments" />
            <div><span>RESIDENT PORTAL</span><strong>Riiroow Apartments</strong></div>
          </div>
          <button className="tenant-preview-language" type="button" onClick={() => setLanguage(language === 'English' ? 'Somali' : language === 'Somali' ? 'Arabic' : 'English')} aria-label="Change preview language">{language === 'English' ? 'EN' : language === 'Somali' ? 'SO' : 'AR'}⌄</button>
        </header>

        <div className="tenant-preview-content">
          <div className="tenant-preview-unitline"><span>YOUR APARTMENT</span><span className="tenant-preview-secure"><i /> Secure portal</span></div>
          <h1>Welcome home</h1>
          <p className="tenant-preview-subtitle">Your apartment services, all in one place.</p>

          {active === 'home' ? (
            <>
              <section className="tenant-preview-homecard">
                <div className="tenant-preview-homecard-top"><span>APARTMENT</span><span className="tenant-preview-live">● ACTIVE</span></div>
                <div className="tenant-preview-unitnumber">{unitNumber}</div>
                <div className="tenant-preview-homecard-bottom"><span>Riiroow Apartments</span><span>Tenant access</span></div>
                <div className="tenant-preview-card-decoration" />
              </section>

              <div className="tenant-preview-section-heading"><div><span>WHAT DO YOU NEED?</span><h2>Apartment services</h2></div><span className="tenant-preview-count">05 SERVICES</span></div>
              <div className="tenant-preview-services">
                {services.map((service) => (
                  <button key={service.id} type="button" className="tenant-preview-service" onClick={() => openService(service.id)}>
                    <span className={'tenant-preview-service-icon ' + service.tone}>{service.icon}</span>
                    <span className="tenant-preview-service-copy"><strong>{service.title}</strong><small>{service.description}</small></span>
                    <span className="tenant-preview-chevron">›</span>
                  </button>
                ))}
              </div>

              <button className="tenant-preview-notice" type="button" onClick={() => setNotice(!notice)}>
                <span className="tenant-preview-notice-icon">i</span>
                <span><strong>A quick reminder</strong><small>{notice ? 'Your payment notification is sent to management for review. It is not an automatic payment receipt.' : 'Payment notifications are reviewed by property management before being verified.'}</small></span>
                <span className="tenant-preview-chevron">{notice ? '−' : '+'}</span>
              </button>
            </>
          ) : active === 'lease' ? (
            <section className="tenant-preview-detail">
              <button className="tenant-preview-back" type="button" onClick={goHome}>← Back to services</button>
              <div className="tenant-preview-detail-icon">▧</div>
              <span className="tenant-preview-overline">LEASE AGREEMENT</span>
              <h2>Review &amp; Sign Lease</h2>
              <p>Choose what you would like to do with your lease for Unit {unitNumber}.</p>
              <button className="tenant-preview-action primary" type="button" onClick={() => setLeaseAction('review')}><span>▤</span><span><strong>Review Lease</strong><small>Read the agreement and its clauses</small></span><b>›</b></button>
              <button className="tenant-preview-action" type="button" onClick={() => setLeaseAction('sign')}><span>✎</span><span><strong>Sign Lease</strong><small>Continue to the signing process</small></span><b>›</b></button>
              {leaseAction ? <div className="tenant-preview-inline-note"><strong>{leaseAction === 'review' ? 'Lease review preview' : 'Lease signing preview'}</strong><p>{leaseAction === 'review' ? 'This is where the tenant will open and read the lease before signing.' : 'This is where the existing tenant signing experience will be opened.'}</p><small>Preview only — no lease is opened or signed here.</small></div> : null}
            </section>
          ) : (
            <section className="tenant-preview-detail">
              <button className="tenant-preview-back" type="button" onClick={goHome}>← Back to services</button>
              <div className="tenant-preview-detail-icon">{selected?.icon}</div>
              <span className="tenant-preview-overline">UNIT {unitNumber} · TENANT SERVICE</span>
              <h2>{detailCopy[active]?.[0]}</h2>
              <p>{detailCopy[active]?.[1]}</p>
              <div className="tenant-preview-placeholder"><span>✦</span><strong>Existing service form</strong><small>The current Riiroow service and submission flow will remain connected when the approved design is implemented.</small></div>
              <span className="tenant-preview-previewlabel">VISUAL PREVIEW ONLY</span>
            </section>
          )}
        </div>

        <footer className="tenant-preview-footer">
          <button type="button" className={active === 'home' ? 'active' : ''} onClick={goHome}><span>⌂</span><small>Home</small></button>
          <button type="button" className={active !== 'home' && active !== 'lease' ? 'active' : ''} onClick={() => setActive('maintenance')}><span>▦</span><small>Services</small></button>
          <button type="button" className={active === 'lease' ? 'active' : ''} onClick={() => openService('lease')}><span>▤</span><small>Lease</small></button>
        </footer>
      </div>
      <p className="tenant-preview-caption">DESIGN PREVIEW · NOT CONNECTED TO LIVE TENANT ACTIONS</p>
    </main>
  );
}
