import { useMemo, useState } from 'react';
import { DEPTS, type Dept } from '../core/keys';
import { correctRecord, currentVersion, historyOf, issueRecord, revokeRecord, type DbRecord } from '../core/ledger';
import { makeReceipt } from '../core/receipt';
import { fmtDate, useApp } from '../store';
import { Alert, Icon, PageHeader, ReceiptCard, SelectField, StatusTag, TextField } from '../ui';

export const FIELDS: Record<Dept, string[]> = {
  revenue: ['owner', 'village', 'survey', 'area'],
  rti: ['applicant', 'subject', 'decision'],
  cert: ['holder', 'district', 'type'],
};

const EXAMPLES: Record<Dept, Record<string, string>> = {
  revenue: { owner: 'Priya Shinde', village: 'Baner', survey: '41/3', area: '0.45 ha' },
  rti: { applicant: 'Imran Khan', subject: 'Streetlight repairs, Ward 7', decision: 'Information provided' },
  cert: { holder: 'Neha Pawar', district: 'Pune', type: 'Domicile' },
};

type Panel = { kind: 'receipt' | 'correct' | 'history'; rid: string } | null;

export default function Issue() {
  const { t, state, update, locale } = useApp();
  const [dept, setDept] = useState<Dept>('revenue');
  const [values, setValues] = useState<Record<string, string>>(EXAMPLES.revenue);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const missing = FIELDS[dept].filter((f) => !values[f]?.trim());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing.length) return;
    const rid = update((s) => issueRecord(s, { dept, fields: Object.fromEntries(FIELDS[dept].map((f) => [f, values[f].trim()])) }).rid);
    setTried(false);
    setDone(rid);
    setPanel({ kind: 'receipt', rid });
  };

  const latestByRid = useMemo(() => {
    const m = new Map<string, DbRecord>();
    for (const r of state.db) {
      const cur = m.get(r.rid);
      if (!cur || r.ver > cur.ver) m.set(r.rid, r);
    }
    return [...m.values()].reverse();
  }, [state.db]);

  const panelRecord = panel ? currentVersion(state, panel.rid) : undefined;
  const receipt = useMemo(() => {
    if (!panel || panel.kind !== 'receipt' || !panelRecord || panelRecord.leaf === null) return null;
    try {
      return makeReceipt(state, panelRecord);
    } catch {
      return null;
    }
  }, [panel, panelRecord, state]);

  const doneRec = done ? currentVersion(state, done) : undefined;
  const latestCosigs = state.checkpoints[state.checkpoints.length - 1]?.cosigs.length ?? 0;

  return (
    <>
      <PageHeader icon="post_add" title={t('issue.title')} lead={t('issue.lead')} />

      <div className="ux4g-row">
        <div className="ux4g-col-12 ux4g-lg-col-5 ux4g-mb-l">
          <form className="ux4g-card ux4g-card-outline ux4g-card-vertical" onSubmit={submit} noValidate aria-labelledby="form-title">
            <div className="ux4g-card-body ux4g-grid ux4g-gap-m">
              <h2 id="form-title" className="ux4g-heading-s-strong">
                {t('issue.form')}
              </h2>
              <SelectField
                label={t('issue.dept')}
                value={dept}
                onChange={(v) => {
                  const d = v as Dept;
                  setDept(d);
                  setValues(EXAMPLES[d]);
                  setTried(false);
                }}
                options={DEPTS.map((d) => ({ value: d, label: `${t(`dept.${d}`)} · ${t(`kind.${d}`)}` }))}
              />
              {FIELDS[dept].map((f) => (
                <TextField
                  key={`${dept}-${f}`}
                  label={t(`f.${f}`)}
                  value={values[f] ?? ''}
                  required
                  error={tried && !values[f]?.trim() ? t('issue.required') : undefined}
                  onChange={(v) => setValues((p) => ({ ...p, [f]: v }))}
                />
              ))}
              {tried && missing.length > 0 && <Alert kind="error" live title={t('issue.required')} />}
              <button type="submit" className="ux4g-btn-primary ux4g-btn-m ux4g-w-100">
                <Icon name="add_task" /> {t('issue.submit')}
              </button>
            </div>
          </form>
        </div>

        <div className="ux4g-col-12 ux4g-lg-col-7 ux4g-mb-l">
          {done && doneRec && doneRec.leaf !== null && panel?.rid === done && (
            <div className="ux4g-mb-m">
              <Alert kind="success" live title={t('issue.done', { rid: done, idx: doneRec.leaf, n: latestCosigs })} />
            </div>
          )}
          {panel?.kind === 'receipt' && receipt && <ReceiptCard receipt={receipt} />}

          {panel?.kind === 'correct' && panelRecord && (
            <form
              className="ux4g-card ux4g-card-outline ux4g-card-vertical"
              aria-labelledby="correct-title"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = Object.fromEntries(FIELDS[panelRecord.dept].map((f) => [f, (draft[f] ?? '').trim()]));
                if (Object.values(fields).some((v) => !v)) return;
                update((s) => {
                  correctRecord(s, panelRecord.rid, fields);
                });
                setDone(null);
                setPanel({ kind: 'receipt', rid: panelRecord.rid });
              }}
            >
              <div className="ux4g-card-body ux4g-grid ux4g-gap-m">
                <h2 id="correct-title" className="ux4g-heading-s-strong">
                  {t('issue.correctTitle', { rid: panelRecord.rid })}
                </h2>
                <Alert kind="info">{t('issue.correctNote')}</Alert>
                {FIELDS[panelRecord.dept].map((f) => (
                  <TextField key={f} label={t(`f.${f}`)} value={draft[f] ?? ''} required onChange={(v) => setDraft((p) => ({ ...p, [f]: v }))} />
                ))}
                <div className="ux4g-d-flex ux4g-gap-s ux4g-flex-wrap">
                  <button type="submit" className="ux4g-btn-primary ux4g-btn-m">
                    <Icon name="history_edu" /> {t('issue.saveCorrection')}
                  </button>
                  <button type="button" className="ux4g-btn-outline-neutral ux4g-btn-m" onClick={() => setPanel(null)}>
                    {t('issue.cancel')}
                  </button>
                </div>
              </div>
            </form>
          )}

          {panel?.kind === 'history' && (
            <section className="ux4g-card ux4g-card-outline ux4g-card-vertical" aria-labelledby="hist-title">
              <div className="ux4g-card-body">
                <h2 id="hist-title" className="ux4g-heading-s-strong ux4g-mb-m">
                  {t('issue.historyTitle', { rid: panel.rid })}
                </h2>
                <ol className="ux4g-journey-timeline ux4g-journey-timeline--vertical">
                  {historyOf(state, panel.rid).map(({ index, entry }, i, arr) => (
                    <li
                      key={index}
                      className={`ux4g-journey-step ${i === arr.length - 1 ? 'ux4g-journey-step-active' : 'ux4g-journey-step-completed'}`}
                    >
                      <span className="ux4g-journey-indicator">
                        <Icon name={entry.t === 'revocation' ? 'block' : 'check'} />
                      </span>
                      <div className="ux4g-journey-card ux4g-journey-card--standard">
                        <div className="ux4g-journey-info">
                          <p className="ux4g-journey-title">
                            {entry.t === 'revocation' ? t('log.type.revocation') : `${t('log.type.record')} v${entry.ver}`} · #{index}
                          </p>
                          <p className="ux4g-journey-date">{fmtDate(entry.loggedAt, locale)}</p>
                          {entry.commit && (
                            <p className="ux4g-journey-description">
                              <code className="r-mono">{entry.commit}</code>
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}

          {!panel && (
            <div className="ux4g-empty-state">
              <Icon name="receipt_long" className="ux4g-empty-state-icon" />
              <div className="ux4g-empty-state-content">
                <p className="ux4g-title-l-strong">{t('issue.receipt')}</p>
                <p className="ux4g-body-m-default">{t('issue.empty')}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="records-title" className="ux4g-mt-l">
        <h2 id="records-title" className="ux4g-heading-m-strong">
          {t('issue.records')}
        </h2>
        <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs ux4g-mb-m">{t('issue.recordsNote')}</p>
        <div className="ux4g-table-responsive">
          <table className="ux4g-table ux4g-table-m ux4g-table-zebra-rows">
            <thead>
              <tr>
                <th scope="col">{t('log.col.rid')}</th>
                <th scope="col">{t('log.col.dept')}</th>
                <th scope="col">{t('log.col.ver')}</th>
                <th scope="col">{t('log.col.issued')}</th>
                <th scope="col">{t('col.status')}</th>
                <th scope="col">
                  <span className="r-visually-hidden">{t('col.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {latestByRid.map((r) => {
                const name = r.fields[FIELDS[r.dept][0]];
                return (
                  <tr key={r.rid}>
                    <td>
                      <span className="ux4g-body-m-strong r-block">{r.rid}</span>
                      <span className="ux4g-body-s-default ux4g-text-neutral-secondary">{name}</span>
                    </td>
                    <td>{t(`kind.${r.dept}`)}</td>
                    <td>v{r.ver}</td>
                    <td className="ux4g-text-nowrap">{fmtDate(r.issuedAt, locale)}</td>
                    <td>
                      <StatusTag status={r.status} />
                    </td>
                    <td>
                      <div className="ux4g-d-flex ux4g-ai-center ux4g-gap-2xs">
                        <button
                          type="button"
                          className="ux4g-btn-tonal-primary ux4g-btn-s ux4g-text-nowrap"
                          disabled={r.leaf === null}
                          onClick={() => {
                            setDone(null);
                            setPanel({ kind: 'receipt', rid: r.rid });
                          }}
                        >
                          <Icon name="qr_code_2" /> {t('issue.receipt')}
                        </button>
                        <button
                          type="button"
                          className="ux4g-icon-btn ux4g-icon-btn-text-primary ux4g-icon-btn-s"
                          aria-label={`${t('issue.history')}: ${r.rid}`}
                          title={t('issue.history')}
                          onClick={() => setPanel({ kind: 'history', rid: r.rid })}
                        >
                          <Icon name="timeline" />
                        </button>
                        <button
                          type="button"
                          className="ux4g-icon-btn ux4g-icon-btn-text-primary ux4g-icon-btn-s"
                          aria-label={`${t('issue.correct')}: ${r.rid}`}
                          title={t('issue.correct')}
                          disabled={r.status !== 'active' || r.leaf === null}
                          onClick={() => {
                            setDraft({ ...r.fields });
                            setPanel({ kind: 'correct', rid: r.rid });
                          }}
                        >
                          <Icon name="edit" />
                        </button>
                        <button
                          type="button"
                          className="ux4g-icon-btn ux4g-icon-btn-text-primary ux4g-icon-btn-s"
                          aria-label={`${t('issue.revoke')}: ${r.rid}`}
                          title={t('issue.revoke')}
                          disabled={r.status !== 'active' || r.leaf === null}
                          onClick={() => {
                            if (!window.confirm(t('issue.confirmRevoke', { rid: r.rid }))) return;
                            update((s) => revokeRecord(s, r.rid));
                            setPanel({ kind: 'history', rid: r.rid });
                          }}
                        >
                          <Icon name="block" className="ux4g-text-error" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
