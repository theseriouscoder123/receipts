import { useEffect, useId, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { encodeReceipt, type Receipt } from './core/receipt';
import type { RecordStatus } from './core/ledger';
import { shortHash } from './core/bytes';
import { useApp } from './store';

/** Material icon, as UX4G specifies (24px slots, decorative unless labelled). */
export function Icon({ name, label, className = '' }: { name: string; label?: string; className?: string }) {
  return (
    <span className={`ux4g-icon-outlined ${className}`} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined}>
      {name}
    </span>
  );
}

export function StatusTag({ status }: { status: RecordStatus }) {
  const { t } = useApp();
  const cls = status === 'active' ? 'ux4g-tag-tonal-success' : status === 'revoked' ? 'ux4g-tag-tonal-error' : 'ux4g-tag-tonal-warning';
  return <span className={`${cls} ux4g-tag-s`}>{t(`tag.${status}`)}</span>;
}

export function Alert({
  kind,
  title,
  children,
  live = false,
}: {
  kind: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children?: ReactNode;
  live?: boolean;
}) {
  const icon = { info: 'info', success: 'check_circle', warning: 'warning', error: 'error' }[kind];
  return (
    <div className={`ux4g-alert ux4g-alert-${kind} ux4g-alert-wide r-alert-stack`} role={live ? (kind === 'error' ? 'alert' : 'status') : undefined}>
      <span className="ux4g-alert-icon">
        <Icon name={icon} />
      </span>
      <div className="ux4g-alert-content">
        {title && <p className="ux4g-alert-title">{title}</p>}
        {children && <div className="ux4g-alert-message">{children}</div>}
      </div>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  error,
  helper,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  error?: string;
  helper?: string;
  required?: boolean;
}) {
  const id = useId();
  const help = error ?? helper;
  return (
    <div className={`ux4g-input-container ux4g-input-m ${error ? 'ux4g-input-error' : 'ux4g-input-default'}`}>
      <label className="ux4g-label-m-default" htmlFor={id}>
        {label}
      </label>
      <div className="ux4g-input">
        <input
          id={id}
          className="ux4g-input-input"
          value={value}
          placeholder={placeholder}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={help ? `${id}-help` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {help && (
        <p id={`${id}-help`} className={`ux4g-body-s-default ${error ? 'ux4g-text-error' : 'ux4g-text-neutral-secondary'}`}>
          {help}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="ux4g-input-container ux4g-input-m">
      <label className="ux4g-label-m-default" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="ux4g-form-select ux4g-form-select-m" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Hash({ value, n = 8 }: { value: string; n?: number }) {
  return (
    <code className="r-mono" title={value}>
      {shortHash(value, n)}
    </code>
  );
}

export function Stat({ label, value, icon }: { label: string; value: ReactNode; icon: string }) {
  return (
    <div className="ux4g-card ux4g-card-outline ux4g-card-vertical">
      <div className="ux4g-card-body">
        <div className="ux4g-d-flex ux4g-ai-center ux4g-gap-s">
          <Icon name={icon} className="ux4g-text-primary r-icon-20" />
          <p className="ux4g-label-m-default ux4g-text-neutral-secondary">{label}</p>
        </div>
        <p className="ux4g-heading-m-strong ux4g-text-neutral-primary ux4g-mt-xs">{value}</p>
      </div>
    </div>
  );
}

export function ReceiptCard({ receipt }: { receipt: Receipt }) {
  const { t, go } = useApp();
  const text = encodeReceipt(receipt);
  const [qr, setQr] = useState<string>('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 480 })
      .then((url) => live && setQr(url))
      .catch(() => live && setQr(''));
    return () => {
      live = false;
    };
  }, [text]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the text is still available via the verifier hand-off */
    }
  };

  const rid = receipt.rec.rid;
  return (
    <section className="ux4g-card ux4g-card-outline ux4g-card-vertical r-receipt" aria-labelledby="receipt-title">
      <div className="ux4g-card-body">
        <div className="ux4g-d-flex ux4g-jc-between ux4g-ai-center ux4g-gap-s ux4g-flex-wrap">
          <h2 id="receipt-title" className="ux4g-heading-s-strong ux4g-d-flex ux4g-ai-center ux4g-gap-xs">
            <Icon name="receipt_long" className="ux4g-text-primary r-icon-24" />
            {t('receipt.title', { rid })}
          </h2>
          <span className="ux4g-tag-outline-neutral ux4g-tag-s">{t('receipt.mock')}</span>
        </div>
        <div className="ux4g-row ux4g-mt-m">
          <div className="ux4g-col-12 ux4g-md-col-5">
            {qr ? <img className="r-qr" src={qr} alt={t('receipt.qrAlt', { rid })} /> : <div className="r-qr" aria-hidden="true" />}
          </div>
          <div className="ux4g-col-12 ux4g-md-col-7">
            <dl className="r-dl">
              <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('receipt.version')}</dt>
              <dd className="ux4g-body-m-strong">v{receipt.rec.ver}</dd>
              <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('receipt.position')}</dt>
              <dd className="ux4g-body-m-strong">#{receipt.idx}</dd>
              <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('receipt.checkpoint')}</dt>
              <dd className="ux4g-body-m-strong">{receipt.cp.size}</dd>
              <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('receipt.proof')}</dt>
              <dd className="ux4g-body-m-strong">{receipt.proof.length}</dd>
              <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('receipt.bytes')}</dt>
              <dd className="ux4g-body-m-strong">{(text.length / 1024).toFixed(2)} KB</dd>
            </dl>
            <div className="ux4g-d-flex ux4g-flex-wrap ux4g-gap-s ux4g-mt-m">
              <a className="ux4g-btn-outline-primary ux4g-btn-s" href={qr || undefined} download={`receipt-${rid.replace(/\//g, '-')}.png`} aria-disabled={!qr}>
                <Icon name="download" /> {t('receipt.download')}
              </a>
              <button type="button" className="ux4g-btn-outline-primary ux4g-btn-s" onClick={copy}>
                <Icon name="content_copy" /> {t('receipt.copy')}
              </button>
              <button type="button" className="ux4g-btn-primary ux4g-btn-s" onClick={() => go('verify', text)}>
                <Icon name="verified" /> {t('receipt.verify')}
              </button>
            </div>
            <p className="ux4g-body-s-default ux4g-text-success ux4g-mt-xs" role="status" aria-live="polite">
              {copied ? t('receipt.copied') : ''}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PageHeader({ title, lead, icon }: { title: string; lead: string; icon: string }) {
  return (
    <header className="ux4g-mb-l">
      <h1 className="ux4g-heading-xl-strong ux4g-text-neutral-primary ux4g-d-flex ux4g-ai-center ux4g-gap-s">
        <Icon name={icon} className="ux4g-text-primary r-icon-32" />
        {title}
      </h1>
      <p className="ux4g-body-l-default ux4g-text-neutral-secondary ux4g-mt-xs r-measure">{lead}</p>
    </header>
  );
}
