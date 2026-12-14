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

/** Decorative: a receipt with its QR code, a verified seal and the Merkle path it proves. */
function HeroArt() {
  const qr = [
    '1110111', '1000101', '1011101', '1010001', '1011101', '1000101', '1110111',
  ];
  return (
    <svg className="r-hero-art" viewBox="0 0 320 300" aria-hidden="true" focusable="false">
      <rect className="r-art-card" x="30" y="20" width="200" height="250" rx="14" />
      <rect className="r-art-head" x="30" y="20" width="200" height="44" rx="14" />
      <rect className="r-art-head" x="30" y="44" width="200" height="20" />
      <rect className="r-art-line" x="50" y="34" width="90" height="10" rx="5" opacity="0.6" />
      <rect className="r-art-line-strong" x="50" y="84" width="120" height="10" rx="5" />
      <rect className="r-art-line" x="50" y="104" width="160" height="8" rx="4" />
      <rect className="r-art-line" x="50" y="120" width="140" height="8" rx="4" />
      <rect className="r-art-line" x="50" y="136" width="150" height="8" rx="4" />
      {qr.map((row, y) =>
        row.split('').map((c, x) => (c === '1' ? <rect key={`${x}-${y}`} className="r-art-qr" x={50 + x * 11} y={162 + y * 11} width="10" height="10" rx="1.5" /> : null)),
      )}
      <rect className="r-art-line" x="140" y="170" width="70" height="8" rx="4" />
      <rect className="r-art-line" x="140" y="186" width="56" height="8" rx="4" />
      <circle className="r-art-seal" cx="214" cy="236" r="30" />
      <path className="r-art-tick" d="M200 236l10 10 18-19" />
      <line className="r-art-edge" x1="282" y1="60" x2="258" y2="100" />
      <line className="r-art-edge" x1="282" y1="60" x2="306" y2="100" />
      <line className="r-art-edge" x1="258" y1="100" x2="246" y2="140" />
      <line className="r-art-edge" x1="258" y1="100" x2="270" y2="140" />
      <circle className="r-art-node" cx="282" cy="60" r="11" />
      <circle className="r-art-node" cx="258" cy="100" r="10" />
      <circle className="r-art-node" cx="306" cy="100" r="10" />
      <circle className="r-art-node" cx="246" cy="140" r="9" />
      <circle className="r-art-node-hit" cx="270" cy="140" r="9" />
    </svg>
  );
}

export default function Home() {
  const { t, state, go, locale } = useApp();
  const latest = latestCheckpoint(state);
  const findings = runMonitor(state).length;
  const num = (n: number) => new Intl.NumberFormat(locale).format(n);

  return (
    <>
      <section className="ux4g-row ux4g-ai-center ux4g-mb-xl r-hero" aria-labelledby="home-title">
        <div className="ux4g-col-12 ux4g-lg-col-7">
          <p className="ux4g-label-m-strong r-eyebrow ux4g-mb-xs">{t('home.eyebrow')}</p>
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
        <div className="ux4g-col-12 ux4g-lg-col-5 ux4g-mt-l">
          <HeroArt />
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
