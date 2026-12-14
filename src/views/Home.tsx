import { latestCheckpoint } from '../core/ledger';
import { runMonitor } from '../core/monitor';
import { WITNESSES } from '../core/keys';
import { useApp, type Route } from '../store';
import { Icon, Stat } from '../ui';

const STEPS = [
  { n: 1, icon: 'post_add' },
  { n: 2, icon: 'tag' },
  { n: 3, icon: 'qr_code_2' },
  { n: 4, icon: 'verified' },
  { n: 5, icon: 'visibility' },
];

const CARDS: { route: Route; icon: string }[] = [
  { route: 'issue', icon: 'post_add' },
  { route: 'verify', icon: 'verified' },
  { route: 'log', icon: 'account_tree' },
  { route: 'lab', icon: 'science' },
];

export default function Home() {
  const { t, state, go, locale } = useApp();
  const latest = latestCheckpoint(state);
  const findings = runMonitor(state).length;
  const num = (n: number) => new Intl.NumberFormat(locale).format(n);

  return (
    <>
      <section className="ux4g-row ux4g-ai-center ux4g-mb-xl" aria-labelledby="home-title">
        <div className="ux4g-col-12 ux4g-lg-col-8">
          <h1 id="home-title" className="ux4g-heading-2xl-strong ux4g-text-neutral-primary">
            {t('home.title')}
          </h1>
          <p className="ux4g-body-l-default ux4g-text-neutral-secondary ux4g-mt-s r-measure">{t('home.lead')}</p>
          <div className="ux4g-d-flex ux4g-flex-wrap ux4g-gap-s ux4g-mt-l">
            <button type="button" className="ux4g-btn-primary ux4g-btn-l" onClick={() => go('issue')}>
              <Icon name="post_add" /> {t('home.ctaIssue')}
            </button>
            <button type="button" className="ux4g-btn-outline-primary ux4g-btn-l" onClick={() => go('verify')}>
              <Icon name="verified" /> {t('home.ctaVerify')}
            </button>
          </div>
        </div>
      </section>

      <section aria-labelledby="status-title" className="ux4g-mb-xl">
        <h2 id="status-title" className="ux4g-heading-s-strong ux4g-mb-s">
          {t('home.status')}
        </h2>
        <div className="ux4g-grid ux4g-grid-cols-1 ux4g-sm-grid-cols-2 ux4g-lg-grid-cols-4 ux4g-gap-m">
          <Stat icon="list_alt" label={t('home.entries')} value={num(state.log.length)} />
          <Stat icon="flag" label={t('home.checkpoint')} value={latest ? `#${num(latest.cp.size)}` : '—'} />
          <Stat icon="handshake" label={t('home.witnesses')} value={`${latest?.cosigs.length ?? 0} / ${WITNESSES.length}`} />
          <Stat
            icon={findings ? 'gpp_maybe' : 'gpp_good'}
            label={t('home.monitor')}
            value={<span className={findings ? 'ux4g-text-error' : 'ux4g-text-success'}>{num(findings)}</span>}
          />
        </div>
      </section>

      <section aria-labelledby="how-title" className="ux4g-mb-xl">
        <h2 id="how-title" className="ux4g-heading-s-strong ux4g-mb-s">
          {t('home.how')}
        </h2>
        <ol className="ux4g-grid ux4g-grid-cols-1 ux4g-md-grid-cols-5 ux4g-gap-m r-steps">
          {STEPS.map((s) => (
            <li key={s.n} className="ux4g-card ux4g-card-solid ux4g-card-vertical">
              <div className="ux4g-card-body">
                <span className="r-step-badge" aria-hidden="true">
                  <Icon name={s.icon} className="r-icon-24" />
                </span>
                <p className="ux4g-title-s-strong ux4g-mt-s">
                  <span className="ux4g-text-primary">{s.n}. </span>
                  {t(`home.step${s.n}.t`)}
                </p>
                <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs">{t(`home.step${s.n}.d`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="screens-title">
        <h2 id="screens-title" className="ux4g-heading-s-strong ux4g-mb-s">
          {t('home.screens')}
        </h2>
        <div className="ux4g-grid ux4g-grid-cols-1 ux4g-md-grid-cols-2 ux4g-gap-m">
          {CARDS.map((c) => (
            <div key={c.route} className="ux4g-card ux4g-card-outline ux4g-card-horizontal">
              <div className="ux4g-card-body ux4g-d-flex ux4g-gap-m ux4g-ai-start">
                <span className="r-step-badge" aria-hidden="true">
                  <Icon name={c.icon} className="r-icon-24" />
                </span>
                <div>
                  <h3 className="ux4g-title-m-strong">{t(`nav.${c.route}`)}</h3>
                  <p className="ux4g-body-m-default ux4g-text-neutral-secondary ux4g-mt-2xs">{t(`home.card.${c.route}`)}</p>
                  <a className="ux4g-text-link-m ux4g-d-flex ux4g-ai-center ux4g-gap-2xs ux4g-mt-s" href={`#/${c.route}`}>
                    {t('home.open')}: {t(`nav.${c.route}`)} <Icon name="arrow_forward" />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
