import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { State } from './core/ledger';
import { LANGS, translate, type Lang } from './i18n';
import { AppContext, ROUTES, clearState, loadState, saveState, type Ctx, type Route } from './store';
import { Icon } from './ui';
import Home from './views/Home';
import Issue from './views/Issue';
import Verify from './views/Verify';
import LogView from './views/LogView';
import Lab from './views/Lab';
import { seededState } from './core/ledger';

const NAV: { route: Route; icon: string }[] = [
  { route: 'home', icon: 'home' },
  { route: 'issue', icon: 'post_add' },
  { route: 'verify', icon: 'verified' },
  { route: 'log', icon: 'account_tree' },
  { route: 'lab', icon: 'science' },
];

const TEXT_SCALES = ['87.5%', '100%', '112.5%', '125%'];

function routeFromHash(): Route {
  const r = window.location.hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'home';
}

function pref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function setPref(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [state, setState] = useState<State>(loadState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [lang, setLang] = useState<Lang>(() => pref<Lang>('receipts-lang', ['en', 'hi', 'mr'], 'en'));
  const [theme, setTheme] = useState<'light' | 'dark'>(() => pref('receipts-theme', ['light', 'dark'] as const, 'light'));
  const [scale, setScale] = useState<number>(1);
  const [handoff, setHandoff] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    setPref('receipts-lang', lang);
  }, [lang]);
  useEffect(() => {
    // UX4G 3.x keys its dark tokens off data-theme, data-mode and .dark in different modules.
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-mode', theme);
    root.classList.toggle('dark', theme === 'dark');
    setPref('receipts-theme', theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.style.fontSize = TEXT_SCALES[scale];
  }, [scale]);

  const locale = LANGS.find((l) => l.id === lang)!.locale;
  const t = useCallback((k: string, v?: Record<string, string | number>) => translate(lang, k, v), [lang]);

  useEffect(() => {
    document.title = `${t(`nav.${route}`)} · Receipts`;
    const main = document.getElementById('main-content');
    main?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [route, t]);

  // Mutations run synchronously on a copy of the latest state, so callers get
  // their result immediately (e.g. the new record id) and React re-renders once.
  const update = useCallback(<T,>(fn: (d: State) => T): T => {
    const draft = structuredClone(stateRef.current);
    const out = fn(draft);
    stateRef.current = draft;
    saveState(draft);
    setState(draft);
    return out;
  }, []);

  const ctx: Ctx = useMemo(
    () => ({
      lang,
      locale,
      t,
      state,
      update,
      reset: () => {
        clearState();
        const fresh = seededState();
        saveState(fresh);
        stateRef.current = fresh;
        setState(fresh);
      },
      go: (r, receiptText) => {
        if (receiptText) setHandoff(receiptText);
        window.location.hash = `#/${r}`;
      },
      handoff,
      clearHandoff: () => setHandoff(null),
    }),
    [lang, locale, t, state, update, handoff],
  );

  const View = { home: Home, issue: Issue, verify: Verify, log: LogView, lab: Lab }[route];

  return (
    <AppContext.Provider value={ctx}>
      <div className="ux4g-topbar">
        <div className="ux4g-topbar__wrap ux4g-container ux4g-d-flex ux4g-ai-center ux4g-jc-between ux4g-flex-wrap">
          <div className="ux4g-d-flex ux4g-ai-center ux4g-flex-wrap">
          <a href="#main-content" className="ux4g-topbar__skip ux4g-label-m-default" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>
            {t('a11y.skip')}
          </a>
          <div className="ux4g-topbar__group ux4g-d-flex ux4g-ai-center" role="group" aria-label={t('a11y.textDefault')}>
            <button type="button" className="ux4g-topbar__iconbtn" aria-label={t('a11y.textSmaller')} disabled={scale === 0} onClick={() => setScale((s) => Math.max(0, s - 1))}>
              A-
            </button>
            <button type="button" className="ux4g-topbar__iconbtn" aria-label={t('a11y.textDefault')} onClick={() => setScale(1)}>
              A
            </button>
            <button type="button" className="ux4g-topbar__iconbtn" aria-label={t('a11y.textLarger')} disabled={scale === TEXT_SCALES.length - 1} onClick={() => setScale((s) => Math.min(TEXT_SCALES.length - 1, s + 1))}>
              A+
            </button>
          </div>
          </div>
          <div className="ux4g-topbar__group ux4g-d-flex ux4g-ai-center">
            <button
              type="button"
              className="ux4g-topbar__iconbtn"
              aria-label={t('a11y.theme')}
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme((m) => (m === 'dark' ? 'light' : 'dark'))}
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} />
            </button>
            <label className="ux4g-topbar__select ux4g-d-flex ux4g-ai-center">
              <Icon name="translate" />
              <span className="r-visually-hidden">{t('a11y.language')}</span>
              <select className="ux4g-topbar__selectbtn r-langselect" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                {LANGS.map((l) => (
                  <option key={l.id} value={l.id} lang={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      <header className="r-header">
        <nav className="ux4g-navbar" aria-label={t('nav.label')}>
          <div className="ux4g-navbar-wrap ux4g-container ux4g-flex-wrap ux4g-gap-s">
            <a href="#/home" className="ux4g-d-flex ux4g-ai-center ux4g-gap-s r-brand">
              <svg className="ux4g-navbar-logo" viewBox="0 0 40 40" role="img" aria-label="Receipts">
                <rect x="6" y="3" width="28" height="34" rx="3" className="r-logo-paper" />
                <path d="M11 11h18M11 17h18M11 23h11" className="r-logo-lines" />
                <circle cx="28" cy="28" r="7" className="r-logo-seal" />
                <path d="M24.8 28l2.2 2.2 4.2-4.4" className="r-logo-tick" />
              </svg>
              <span>
                <span className="ux4g-title-m-strong ux4g-text-neutral-primary r-block">Receipts</span>
                <span className="ux4g-body-xs-default ux4g-text-neutral-secondary r-block">{t('brand.tag')}</span>
              </span>
            </a>
            <ul className="ux4g-navbar-links r-navlinks">
              {NAV.map((n) => (
                <li key={n.route}>
                  <a
                    href={`#/${n.route}`}
                    className={`ux4g-d-flex ux4g-ai-center ux4g-gap-xs r-navlink ${route === n.route ? 'r-active' : ''}`}
                    aria-current={route === n.route ? 'page' : undefined}
                  >
                    <Icon name={n.icon} className="r-icon-20" />
                    <span className="ux4g-label-l-default ux4g-text-nowrap">{t(`nav.${n.route}`)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
        <div className="r-notice">
          <p className="ux4g-container ux4g-body-s-default ux4g-d-flex ux4g-ai-center ux4g-gap-xs">
            <Icon name="science" className="r-icon-20" />
            {t('notice')}
          </p>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="ux4g-container r-main">
        <View />
      </main>

      <footer className="ux4g-footer-wrapper ux4g-footer-dark">
        <div className="ux4g-footer-row ux4g-container">
          <div className="ux4g-row">
            <div className="ux4g-col-12 ux4g-md-col-7">
              <p className="ux4g-title-s-strong">Receipts</p>
              <p className="ux4g-body-m-default ux4g-mt-xs">{t('footer.about')}</p>
              <p className="ux4g-body-m-default ux4g-mt-xs">{t('footer.team')}</p>
            </div>
            <div className="ux4g-col-12 ux4g-md-col-5">
              <p className="ux4g-body-m-default">{t('footer.ux4g')}</p>
              <p className="ux4g-body-xs-default ux4g-mt-xs">{t('footer.disclaimer')}</p>
            </div>
          </div>
        </div>
      </footer>
    </AppContext.Provider>
  );
}
