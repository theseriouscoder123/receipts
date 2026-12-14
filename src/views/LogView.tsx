import { useId, useMemo, useState } from 'react';
import { WITNESSES } from '../core/keys';
import { latestCheckpoint, verifyCheckpointSig, verifyCosig } from '../core/ledger';
import { Tree, leafHash, verifyInclusion } from '../core/merkle';
import { utf8ToBytes } from '../core/bytes';
import { fmtDate, useApp } from '../store';
import { Hash, Icon, PageHeader } from '../ui';

function benchmark(n = 100000) {
  const t0 = performance.now();
  const leaves = Array.from({ length: n }, (_, i) => leafHash(utf8ToBytes(`bench-${i}`)));
  const tree = new Tree(leaves);
  const root = tree.mth();
  const t1 = performance.now();
  const idx = Math.floor(n * 0.62);
  const proof = tree.inclusionProof(idx);
  const t2 = performance.now();
  const ok = verifyInclusion(leaves[idx], idx, n, proof, root);
  const t3 = performance.now();
  return { ok, build: Math.round(t1 - t0), verify: (t3 - t2).toFixed(2), hashes: proof.length };
}

export default function LogView() {
  const { t, state, locale } = useApp();
  const [q, setQ] = useState('');
  const [bench, setBench] = useState<ReturnType<typeof benchmark> | 'running' | null>(null);
  const searchId = useId();
  const latest = latestCheckpoint(state);
  const sigOk = latest ? verifyCheckpointSig(latest.cp) : false;

  const rows = useMemo(
    () =>
      state.log
        .map((entry, index) => ({ entry, index }))
        .filter((r) => !q.trim() || r.entry.rid.toLowerCase().includes(q.trim().toLowerCase()))
        .reverse(),
    [state.log, q],
  );

  const download = () => {
    if (!latest) return;
    const blob = new Blob([JSON.stringify(latest, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `checkpoint-${latest.cp.size}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHeader icon="account_tree" title={t('log.title')} lead={t('log.lead')} />

      <div className="ux4g-row">
        <div className="ux4g-col-12 ux4g-lg-col-7 ux4g-mb-l">
          <section className="ux4g-card ux4g-card-outline ux4g-card-vertical" aria-labelledby="cp-title">
            <div className="ux4g-card-body">
              <div className="ux4g-d-flex ux4g-jc-between ux4g-ai-center ux4g-flex-wrap ux4g-gap-s">
                <h2 id="cp-title" className="ux4g-heading-s-strong">
                  {t('log.checkpoint')}
                </h2>
                <button type="button" className="ux4g-btn-outline-primary ux4g-btn-s" onClick={download} disabled={!latest}>
                  <Icon name="download" /> {t('log.download')}
                </button>
              </div>
              {latest && (
                <dl className="r-dl ux4g-mt-m">
                  <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('log.size')}</dt>
                  <dd className="ux4g-body-m-strong">{new Intl.NumberFormat(locale).format(latest.cp.size)}</dd>
                  <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('log.root')}</dt>
                  <dd>
                    <code className="r-mono">{latest.cp.root}</code>
                  </dd>
                  <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('log.time')}</dt>
                  <dd className="ux4g-body-m-default">{fmtDate(latest.cp.ts, locale)}</dd>
                  <dt className="ux4g-label-m-default ux4g-text-neutral-secondary">{t('log.logSig')}</dt>
                  <dd>
                    <span className={`${sigOk ? 'ux4g-tag-tonal-success' : 'ux4g-tag-tonal-error'} ux4g-tag-s`}>
                      {sigOk ? t('log.valid') : t('log.invalid')}
                    </span>
                  </dd>
                </dl>
              )}
            </div>
          </section>
        </div>

        <div className="ux4g-col-12 ux4g-lg-col-5 ux4g-mb-l">
          <section className="ux4g-card ux4g-card-outline ux4g-card-vertical" aria-labelledby="wit-title">
            <div className="ux4g-card-body">
              <h2 id="wit-title" className="ux4g-heading-s-strong ux4g-mb-s">
                {t('log.witnesses')}
              </h2>
              <ul className="ux4g-grid ux4g-gap-s">
                {WITNESSES.map((w) => {
                  const ws = state.witnesses[w.id];
                  const signed = !!latest?.cosigs.find((c) => c.w === w.id && verifyCosig(latest.cp, c));
                  return (
                    <li key={w.id} className="ux4g-d-flex ux4g-gap-s ux4g-ai-start">
                      <Icon name={signed ? 'verified_user' : 'gpp_bad'} className={`r-icon-24 ${signed ? 'ux4g-text-success' : 'ux4g-text-error'}`} label={signed ? t('log.cosigned') : t('log.notCosigned')} />
                      <div>
                        <p className="ux4g-body-m-strong">{w.id}</p>
                        <p className="ux4g-body-s-default ux4g-text-neutral-secondary">{t('log.witnessSeen', { size: ws.size })}</p>
                        {ws.refused.length > 0 && <span className="ux4g-tag-tonal-error ux4g-tag-s">{t('log.refusals', { n: ws.refused.length })}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        </div>
      </div>

      <section aria-labelledby="entries-title">
        <div className="ux4g-d-flex ux4g-jc-between ux4g-ai-end ux4g-flex-wrap ux4g-gap-m ux4g-mb-m">
          <h2 id="entries-title" className="ux4g-heading-m-strong">
            {t('log.entries')}
          </h2>
          <div className="ux4g-input-container ux4g-input-m r-search">
            <label className="ux4g-label-m-default" htmlFor={searchId}>
              {t('log.search')}
            </label>
            <div className="ux4g-input">
              <Icon name="search" className="ux4g-input-leading-icon" />
              <input id={searchId} type="search" className="ux4g-input-input" placeholder={t('log.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="ux4g-table-responsive">
          <table className="ux4g-table ux4g-table-m ux4g-table-zebra-rows">
            <caption className="r-visually-hidden">{t('log.entries')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('log.col.idx')}</th>
                <th scope="col">{t('log.col.type')}</th>
                <th scope="col">{t('log.col.rid')}</th>
                <th scope="col">{t('log.col.dept')}</th>
                <th scope="col">{t('log.col.ver')}</th>
                <th scope="col">{t('log.col.commit')}</th>
                <th scope="col">{t('log.col.issued')}</th>
                <th scope="col">{t('log.col.logged')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ entry, index }) => (
                <tr key={index}>
                  <td>{index}</td>
                  <td>
                    <span className={`${entry.t === 'record' ? 'ux4g-tag-tonal-primary' : 'ux4g-tag-tonal-error'} ux4g-tag-s`}>
                      {t(`log.type.${entry.t}`)}
                    </span>
                  </td>
                  <td className="ux4g-text-nowrap">{entry.rid}</td>
                  <td>{t(`dept.${entry.dept}`)}</td>
                  <td>v{entry.ver}</td>
                  <td>{entry.commit ? <Hash value={entry.commit} /> : '—'}</td>
                  <td className="ux4g-text-nowrap">{fmtDate(entry.issuedAt, locale)}</td>
                  <td className="ux4g-text-nowrap">{fmtDate(entry.loggedAt, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-s">{t('log.none')}</p>}
      </section>

      <section className="ux4g-card ux4g-card-solid ux4g-card-vertical ux4g-mt-xl" aria-labelledby="bench-title">
        <div className="ux4g-card-body">
          <h2 id="bench-title" className="ux4g-heading-s-strong ux4g-d-flex ux4g-ai-center ux4g-gap-xs">
            <Icon name="speed" className="ux4g-text-primary r-icon-24" /> {t('log.bench')}
          </h2>
          <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs">{t('log.benchText')}</p>
          <div className="ux4g-d-flex ux4g-ai-center ux4g-gap-m ux4g-flex-wrap ux4g-mt-m">
            <button
              type="button"
              className="ux4g-btn-primary ux4g-btn-m"
              disabled={bench === 'running'}
              onClick={() => {
                setBench('running');
                setTimeout(() => setBench(benchmark()), 30);
              }}
            >
              <Icon name="play_arrow" /> {bench === 'running' ? t('log.benchRunning') : t('log.benchRun')}
            </button>
            <p className="ux4g-body-m-strong" role="status" aria-live="polite">
              {bench && bench !== 'running' && (
                <span className={bench.ok ? 'ux4g-text-success' : 'ux4g-text-error'}>
                  {t('log.benchResult', { build: bench.build, hashes: bench.hashes, verify: bench.verify })}
                </span>
              )}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
