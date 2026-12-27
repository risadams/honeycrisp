import React, { useEffect, useMemo, useRef, useState } from 'react';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { usePluginData } from '@docusaurus/useGlobalData';
import { useVersions } from '@docusaurus/plugin-content-docs/client';
import Layout from '@theme/Layout';
import { IdleDock } from '../components/Dock';
import { useSearchKeys } from '../components/search';

// The search: the docs for one version, in the browser. The indexes are made by
// src/plugins/search-index.js. The docs are a couple of dozen pages, so every result is
// fetched, and the chips that narrow them to one part of the docs work on what's already here.

const most = 40;
const tries = ['heart', 'tray', 'playlist', 'shuffle'];
const none = { total: 0, groups: [], pages: {} };

// One index, loaded the first time it's searched.
const loaded = {};
function load(url) {
  loaded[url] ??= import(/* webpackIgnore: true */ `${url}/pagefind.js`).catch((error) => {
    delete loaded[url];
    throw error;
  });
  return loaded[url];
}

// The results for some words: null while they're on their way, false if they can't be had.
function useResults(set, words) {
  const url = useBaseUrl(`/pagefind/${set}`);
  const [found, setFound] = useState(null);

  useEffect(() => {
    let wanted = true;
    setFound(null);
    if (words) {
      load(url)
        .then((index) => index.search(words))
        .then(async ({ results }) => {
          const hits = await Promise.all(results.slice(0, most).map((result) => result.data()));
          if (wanted) {
            setFound(hits);
          }
        })
        .catch(() => wanted && setFound(false));
    }
    return () => {
      wanted = false;
    };
  }, [url, words]);

  return found;
}

function Hit({ hit, page }) {
  // The headings the words are under, besides the page's own title.
  const parts = hit.sub_results.filter(({ url }) => url.includes('#')).slice(0, 3);
  return (
    <li>
      <Link className="hit" to={hit.url}>
        {page && (
          <span className="meta">
            Track {page.no} · {page.part} · {page.min} min
          </span>
        )}
        <strong>{hit.meta.title}</strong>
        {/* The page's own words, already escaped by Pagefind, with the matches in <mark>. */}
        <span className="hit__words" dangerouslySetInnerHTML={{ __html: hit.excerpt }} />
      </Link>
      {parts.length > 0 && (
        <ul className="hit__parts">
          {parts.map(({ url, title }) => (
            <li key={url}>
              {/* Made by the search, so there's nothing for the build to check. */}
              <Link to={url} data-noBrokenLinkCheck>
                {title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default function Search() {
  const { newest } = useDocusaurusContext().siteConfig.customFields;
  const versions = useVersions(undefined);
  const all = usePluginData('honeycrisp-tracks');
  const keys = useSearchKeys();
  const [version, setVersion] = useState(newest ?? 'current');
  const [typed, setTyped] = useState('');
  const [words, setWords] = useState('');
  const [part, setPart] = useState(null);
  const box = useRef(null);
  const found = useResults(version, words);
  const tracks = all[version] ?? none;

  // What the address asks for: the version, and after the #, the words.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('docs');
    if (versions.some(({ name }) => name === asked)) {
      setVersion(asked);
    }
    let from = '';
    try {
      from = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      // Not something this page wrote.
    }
    setTyped(from);
    setWords(from.trim());
    box.current.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keep = (name, text) => {
    const query = name === (newest ?? 'current') ? '' : `?docs=${name}`;
    const hash = text ? `#${encodeURIComponent(text)}` : '';
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${query}${hash}`);
  };
  const type = (text) => {
    setTyped(text);
    keep(version, text);
  };

  // Search when the typing pauses. New words are for every part of the docs again.
  useEffect(() => {
    const wait = setTimeout(() => {
      setWords(typed.trim());
      setPart(null);
    }, 150);
    return () => clearTimeout(wait);
  }, [typed]);

  // Each result with what the track list knows about its page, and how many each part has.
  const byPath = useMemo(
    () => Object.fromEntries(Object.values(tracks.pages).map((page) => [page.path, page])),
    [tracks],
  );
  const hits = (found || []).map((hit) => ({ hit, page: byPath[hit.url] }));
  const parts = tracks.groups
    .map(({ label }) => [label, hits.filter(({ page }) => page?.part === label).length])
    .filter(([, count]) => count > 0);
  const shown = part ? hits.filter(({ page }) => page?.part === part) : hits;

  const label = versions.find(({ name }) => name === version).label;
  let status = '';
  if (found === false) {
    status = 'The search couldn’t load. Reload the page to try again.';
  } else if (words && found) {
    status = `${hits.length === 1 ? '1 page' : `${hits.length} pages`} for “${words}”${newest ? ` in the docs for ${label}` : ''}`;
  }

  return (
    <Layout title="Search" description="Search Honeycrisp's docs.">
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <main className="search wide">
        <div className="search__main">
          <span className="hand">look it up</span>
          <h1>
            <label htmlFor="search-words">Search</label>
          </h1>
          <form role="search" onSubmit={(event) => event.preventDefault()}>
            <div className="ask ask--box">
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M16.5 16.5 21 21" />
              </svg>
              <input
                id="search-words"
                ref={box}
                type="search"
                autoComplete="off"
                spellCheck="false"
                placeholder="A word, a button, a setting"
                value={typed}
                onChange={(event) => type(event.target.value)}
              />
            </div>
            {versions.length > 1 && (
              <label className="search__version">
                <span className="meta">Docs for</span>{' '}
                <select
                  value={version}
                  onChange={(event) => {
                    setVersion(event.target.value);
                    setPart(null);
                    keep(event.target.value, typed);
                  }}
                >
                  {versions.map(({ name, label: text }) => (
                    <option key={name} value={name}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </form>
          <p className="search__status" role="status">
            {status}
          </p>

          {words && found && hits.length > 0 && (
            <>
              {parts.length > 1 && (
                <div className="chips" role="group" aria-label="Show results from">
                  <button type="button" className="chip" aria-pressed={part === null} onClick={() => setPart(null)}>
                    Everything <span className="meta">{hits.length}</span>
                  </button>
                  {parts.map(([name, count]) => (
                    <button
                      type="button"
                      key={name}
                      className="chip"
                      aria-pressed={part === name}
                      onClick={() => setPart(name)}
                    >
                      {name} <span className="meta">{count}</span>
                    </button>
                  ))}
                </div>
              )}
              <ul className="hits">
                {shown.map(({ hit, page }) => (
                  <Hit key={hit.url} hit={hit} page={page} />
                ))}
              </ul>
            </>
          )}
          {words && found && hits.length === 0 && (
            <div className="search__empty">
              <span className="hand">nothing by that name</span>
              <p>Try fewer words, or one of the words on a button. The docs use the app’s own labels.</p>
            </div>
          )}
        </div>

        <aside className="search__side" aria-label="About the search">
          <section>
            <span className="hand">try one of these</span>
            <div className="chips">
              {tries.map((word) => (
                <button type="button" key={word} className="chip chip--small" onClick={() => type(word)}>
                  {word}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h2 className="meta">Keys</h2>
            <dl className="search__keys">
              <dt>
                <kbd>{keys}</kbd>
              </dt>
              <dd>Come here from any page</dd>
              <dt>
                <kbd>Tab</kbd>
              </dt>
              <dd>Step through the results</dd>
              <dt>
                <kbd>Enter</kbd>
              </dt>
              <dd>Open the one you’re on</dd>
            </dl>
          </section>
          <aside className="aside aside--important">
            <p className="aside__title">where your words go</p>
            <p>
              Nowhere. The search runs in your browser; the site only sees which parts of its index and which
              results were fetched.
            </p>
          </aside>
        </aside>
      </main>
      <IdleDock tracks={tracks} />
    </Layout>
  );
}
