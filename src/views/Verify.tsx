import { useEffect, useId, useState } from 'react';
import jsQR from 'jsqr';
import { latestCheckpoint } from '../core/ledger';
import { decodeReceipt, encodeReceipt, liveStatus, makeReceipt, verifyOffline, type Check, type Receipt } from '../core/receipt';
import { useApp } from '../store';
import { Alert, Icon, PageHeader } from '../ui';

type Mode = 'paste' | 'scan';

async function readQr(file: File): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(img.data, img.width, img.height)?.data ?? null;
}

export default function Verify() {
  const { t, state, handoff, clearHandoff } = useApp();
  const [mode, setMode] = useState<Mode>('scan');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ receipt: Receipt; ok: boolean; checks: Check[] } | null>(null);
  const taId = useId();
  const fileId = useId();

  const run = (raw: string) => {
    setError(null);
    setResult(null);
    try {
      const receipt = decodeReceipt(raw);
      const v = verifyOffline(receipt);
      setResult({ receipt, ...v });
    } catch {
      setError(t('verify.bad'));
    }
  };

  useEffect(() => {
    if (handoff) {
      setText(handoff);
      setMode('paste');
      run(handoff);
      clearHandoff();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoff]);

  const sample = () => {
    const rec = [...state.db].reverse().find((r) => r.leaf !== null && r.status === 'active');
    if (!rec || !latestCheckpoint(state)) return;
    const s = encodeReceipt(makeReceipt(state, rec));
    setText(s);
    setMode('paste');
    run(s);
  };

  const live = result ? liveStatus(state, result.receipt) : null;

  return (
    <>
      <PageHeader icon="verified" title={t('verify.title')} lead={t('verify.lead')} />
      <div className="ux4g-row">
        <div className="ux4g-col-12 ux4g-lg-col-5 ux4g-mb-l">
          <section className="ux4g-card ux4g-card-outline ux4g-card-vertical" aria-label={t('verify.title')}>
            <div className="ux4g-card-body">
              <div className="ux4g-tab ux4g-tab-underline ux4g-tab-m">
                <ul className="ux4g-tab-list" role="tablist">
                  {(['scan', 'paste'] as Mode[]).map((m) => (
                    <li
                      key={m}
                      role="tab"
                      tabIndex={mode === m ? 0 : -1}
                      aria-selected={mode === m}
                      aria-controls={`panel-${m}`}
                      id={`tab-${m}`}
                      className={`ux4g-tab-item ${mode === m ? 'is-active' : ''}`}
                      onClick={() => setMode(m)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                          const next = m === 'paste' ? 'scan' : 'paste';
                          setMode(next);
                          document.getElementById(`tab-${next}`)?.focus();
                        }
                        if (e.key === 'Enter' || e.key === ' ') setMode(m);
                      }}
                    >
                      <Icon name={m === 'paste' ? 'content_paste' : 'qr_code_scanner'} /> {t(`verify.${m}`)}
                    </li>
                  ))}
                </ul>
              </div>

              {mode === 'paste' ? (
                <div id="panel-paste" role="tabpanel" aria-labelledby="tab-paste" className="ux4g-mt-m">
                  <div className="ux4g-textarea-container ux4g-textarea-m">
                    <label className="ux4g-label-m-default" htmlFor={taId}>
                      {t('verify.pasteLabel')}
                    </label>
                    <textarea
                      id={taId}
                      className="ux4g-textarea-input r-mono"
                      rows={7}
                      value={text}
                      aria-describedby={`${taId}-help`}
                      onChange={(e) => setText(e.target.value)}
                    />
                    <p id={`${taId}-help`} className="ux4g-body-s-default ux4g-text-neutral-secondary">
                      {t('verify.pasteHelp')}
                    </p>
                  </div>
                  <div className="ux4g-d-flex ux4g-flex-wrap ux4g-gap-s ux4g-mt-m">
                    <button type="button" className="ux4g-btn-primary ux4g-btn-m" onClick={() => run(text)} disabled={!text.trim()}>
                      <Icon name="verified" /> {t('verify.run')}
                    </button>
                    <button type="button" className="ux4g-btn-outline-primary ux4g-btn-m" onClick={sample}>
                      <Icon name="auto_awesome" /> {t('verify.sample')}
                    </button>
                  </div>
                </div>
              ) : (
                <div id="panel-scan" role="tabpanel" aria-labelledby="tab-scan" className="ux4g-mt-m">
                  <div className="ux4g-input-container ux4g-input-m">
                    <label className="ux4g-label-m-default" htmlFor={fileId}>
                      {t('verify.scanLabel')}
                    </label>
                    <input
                      id={fileId}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="ux4g-body-m-default"
                      aria-describedby={`${fileId}-help`}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setResult(null);
                        const data = await readQr(f).catch(() => null);
                        if (!data) {
                          setError(t('verify.noQr'));
                          return;
                        }
                        setText(data);
                        run(data);
                      }}
                    />
                    <p id={`${fileId}-help`} className="ux4g-body-s-default ux4g-text-neutral-secondary">
                      {t('verify.scanHelp')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="ux4g-col-12 ux4g-lg-col-7 ux4g-mb-l" aria-live="polite">
          {error && <Alert kind="error" live title={error} />}
          {result && (
            <div className="ux4g-grid ux4g-gap-m">
              <section className={`r-verdict ux4g-d-flex ux4g-gap-m ux4g-ai-center ${result.ok ? '' : 'r-fail'}`} role="status" aria-label={t('verify.verdict')}>
                <Icon name={result.ok ? 'verified' : 'gpp_bad'} className={`r-icon-48 ${result.ok ? 'ux4g-text-success' : 'ux4g-text-error'}`} />
                <div>
                  <h2 className="ux4g-heading-m-strong ux4g-text-neutral-primary">{result.ok ? t('verify.okTitle') : t('verify.failTitle')}</h2>
                  <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs">
                    {result.ok ? t('verify.okText', { rid: result.receipt.rec.rid, size: result.receipt.cp.size }) : t('verify.failText')}
                  </p>
                  <p className="ux4g-label-m-strong ux4g-text-neutral-primary ux4g-mt-xs">
                    {result.receipt.rec.rid} · v{result.receipt.rec.ver} · {result.checks.filter((c) => c.ok).length}/{result.checks.length}
                  </p>
                </div>
              </section>

              <section className="ux4g-card ux4g-card-outline ux4g-card-vertical" aria-labelledby="checks-title">
                <div className="ux4g-card-body">
                  <h2 id="checks-title" className="ux4g-heading-s-strong ux4g-mb-s">
                    {t('verify.checks')}
                  </h2>
                  <ul className="r-checklist r-checklist-tight">
                    {result.checks.map((c) => {
                      const state = c.ok ? 'ok' : c.warn ? 'warn' : 'fail';
                      const icon = { ok: 'check_circle', warn: 'warning', fail: 'cancel' }[state];
                      const color = { ok: 'ux4g-text-success', warn: 'ux4g-text-warning', fail: 'ux4g-text-error' }[state];
                      const word = t(`chk.${state === 'ok' ? 'pass' : state}`);
                      return (
                        <li key={c.id} className="ux4g-d-flex ux4g-gap-s ux4g-ai-center r-check-row">
                          <Icon name={icon} className={`${color} r-icon-24`} label={word} />
                          <span className="ux4g-body-m-default">{t(`check.${c.id}`, c.detail)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>

              {live && (
                <Alert
                  kind={
                    live.kind === 'current' ? 'success' : live.kind === 'unknown-log' ? 'info' : live.kind === 'superseded' ? 'warning' : 'error'
                  }
                  title={t('verify.live')}
                >
                  {live.kind === 'current' && t('live.current', { latest: live.latest })}
                  {live.kind === 'superseded' && t('live.superseded', { byVer: live.byVer })}
                  {live.kind === 'revoked' && t('live.revoked')}
                  {live.kind === 'fork' && t('live.fork')}
                  {live.kind === 'unknown-log' && t('live.unknown')}
                </Alert>
              )}

              <section className="ux4g-card ux4g-card-solid ux4g-card-vertical" aria-labelledby="limits-title">
                <div className="ux4g-card-body">
                  <h2 id="limits-title" className="ux4g-title-m-strong ux4g-d-flex ux4g-ai-center ux4g-gap-xs">
                    <Icon name="info" className="ux4g-text-warning r-icon-20" /> {t('verify.limits')}
                  </h2>
                  <ul className="r-bullets ux4g-mt-xs">
                    <li className="ux4g-body-m-default">{t('verify.limit1')}</li>
                    <li className="ux4g-body-m-default">{t('verify.limit2')}</li>
                    <li className="ux4g-body-m-default">{t('verify.limit3')}</li>
                  </ul>
                </div>
              </section>
            </div>
          )}
          {!result && !error && (
            <div className="ux4g-empty-state">
              <Icon name="qr_code_scanner" className="ux4g-empty-state-icon" />
              <div className="ux4g-empty-state-content">
                <p className="ux4g-title-l-strong">{t('verify.run')}</p>
                <p className="ux4g-body-m-default">{t('verify.empty')}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
