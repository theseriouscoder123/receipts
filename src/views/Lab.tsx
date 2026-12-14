import { useState } from 'react';
import { runMonitor, type Finding } from '../core/monitor';
import { ATTACKS, runAttack, type AttackId } from '../core/tamper';
import { fmtDate, useApp } from '../store';
import { Alert, Icon, PageHeader } from '../ui';

const ATTACK_ICON: Record<AttackId, string> = {
  edit: 'edit',
  delete: 'delete',
  backdate: 'event_busy',
  rewrite: 'history',
  split: 'call_split',
  rogue: 'key_off',
};

export default function Lab() {
  const { t, state, update, reset, locale } = useApp();
  const [msg, setMsg] = useState<string | null>(null);
  const [findings, setFindings] = useState<Finding[] | null>(null);

  const attack = (id: AttackId) => {
    try {
      const rid = update((s) => runAttack(s, id).rid ?? '');
      setMsg(t('lab.ran', { name: t(`atk.${id}.t`), rid }));
      setFindings(null);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const fmtEvidence = (k: string, v: string | number) =>
    (k === 'claimedIssue' || k === 'firstLogged') && typeof v === 'number' ? fmtDate(v, locale) : String(v);

  return (
    <>
      <PageHeader icon="science" title={t('lab.title')} lead={t('lab.lead')} />

      <div className="ux4g-row">
        <section className="ux4g-col-12 ux4g-lg-col-7 ux4g-mb-l" aria-labelledby="atk-title">
          <h2 id="atk-title" className="ux4g-heading-m-strong ux4g-mb-m">
            {t('lab.attacks')}
          </h2>
          <div className="ux4g-grid ux4g-grid-cols-1 ux4g-md-grid-cols-2 ux4g-gap-m">
            {ATTACKS.map((id) => (
              <div key={id} className="ux4g-card ux4g-card-outline ux4g-card-vertical">
                <div className="ux4g-card-body ux4g-d-flex ux4g-gap-s ux4g-ai-start">
                  <span className="r-step-badge r-danger" aria-hidden="true">
                    <Icon name={ATTACK_ICON[id]} className="r-icon-24" />
                  </span>
                  <div>
                    <h3 className="ux4g-title-m-strong">{t(`atk.${id}.t`)}</h3>
                    <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs">{t(`atk.${id}.d`)}</p>
                    <button type="button" className="ux4g-btn-outline-danger ux4g-btn-s ux4g-mt-s" onClick={() => attack(id)}>
                      <Icon name="bolt" /> {t('lab.run')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {msg && (
            <div className="ux4g-mt-m">
              <Alert kind="warning" live title={msg} />
            </div>
          )}
        </section>

        <section className="ux4g-col-12 ux4g-lg-col-5 ux4g-mb-l" aria-labelledby="mon-title">
          <div className="ux4g-card ux4g-card-outline ux4g-card-vertical">
            <div className="ux4g-card-body">
              <h2 id="mon-title" className="ux4g-heading-m-strong ux4g-d-flex ux4g-ai-center ux4g-gap-xs">
                <Icon name="monitor_heart" className="ux4g-text-primary r-icon-24" /> {t('lab.monitor')}
              </h2>
              <div className="ux4g-d-flex ux4g-gap-s ux4g-flex-wrap ux4g-mt-m">
                <button type="button" className="ux4g-btn-primary ux4g-btn-m" onClick={() => setFindings(runMonitor(state))}>
                  <Icon name="manage_search" /> {t('lab.runMonitor')}
                </button>
                <button
                  type="button"
                  className="ux4g-btn-outline-neutral ux4g-btn-m"
                  onClick={() => {
                    if (!window.confirm(t('lab.confirmReset'))) return;
                    reset();
                    setFindings(null);
                    setMsg(null);
                  }}
                >
                  <Icon name="restart_alt" /> {t('lab.reset')}
                </button>
              </div>

              <div className="ux4g-mt-m" aria-live="polite">
                {findings && findings.length === 0 && <Alert kind="success" title={t('lab.clean')} />}
                {findings && findings.length > 0 && (
                  <div className="ux4g-grid ux4g-gap-s">
                    <p className="ux4g-title-s-strong ux4g-text-error">{t('lab.findings', { n: findings.length })}</p>
                    {findings.map((f, i) => (
                      <Alert key={i} kind="error" title={t(`fd.${f.kind}`, { rid: f.rid ?? '', days: f.evidence.days ?? '' })}>
                        <details>
                          <summary className="ux4g-label-m-default r-summary">{t('lab.evidence')}</summary>
                          <dl className="r-dl r-dl-compact ux4g-mt-xs">
                            {Object.entries(f.evidence).map(([k, v]) => (
                              <div key={k} className="r-contents">
                                <dt className="ux4g-body-s-strong">{k}</dt>
                                <dd className="r-mono">{fmtEvidence(k, v)}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      </Alert>
                    ))}
                    <p className="ux4g-body-s-default ux4g-text-neutral-secondary">{t('lab.note')}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
