import React from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useDocsVersion } from '@docusaurus/plugin-content-docs/client';
import DocVersionBanner from '@theme/DocVersionBanner';
import Heading from '@theme/Heading';
import panelShot from '@site/../docs/img/panel-light.webp';
import discoverShot from '@site/../docs/img/discover-dark.webp';
import taskbarShot from '@site/../docs/img/taskbar-hover-dark.webp';
import { Cover, IdleDock } from './Dock';
import { useSearchKeys, useSearchUrl } from './search';
import { useTracks } from './tracks';
import VersionMenu from './VersionMenu';

// The front of the docs, for each version. It's drawn from that version's own track list, so
// it only ever offers pages the version has. What docs/README.md says is for a reader on GitHub.

// The first pages, each as what a newcomer gets from it. One that isn't here shows what its
// own first paragraph says.
const starts = {
  'what-it-is': 'Apple Music on the taskbar, and why you might want it there.',
  'getting-it': "There's no installer yet. One script builds it and starts it.",
  'signing-in': "On Apple's own page. Honeycrisp never sees your password.",
  tour: 'The bar, the panel and Settings, numbered, in pictures.',
};

// Each walkthrough as something a reader would say they want.
const jobs = {
  'walkthroughs/tell-two-playlists-apart': ['Tell two playlists with one name apart', 'The line under each cover does it.'],
  'walkthroughs/favorites-on-shuffle': ['Play my favorites on shuffle', 'Open Favorites and press one button.'],
  'walkthroughs/keep-a-song': ['Keep a song I just heard', 'The heart on the bar, without opening anything.'],
  'walkthroughs/find-something-new': ['Find something new to play', 'Your station, and what Apple Music picked for you.'],
  'walkthroughs/taskbar-back': ['Get my taskbar back', 'Move Honeycrisp to the tray, and back again.'],
};

export default function Front() {
  const { version, label } = useDocsVersion();
  const tracks = useTracks(version);
  const searchUrl = useSearchUrl();
  const searchKeys = useSearchKeys();
  const { newest } = useDocusaurusContext().siteConfig.customFields;

  const next = version === 'current';
  const page = (id) => tracks.pages[id];
  const [start, ...rest] = tracks.groups;
  const walkthroughs = rest.find((group) => group.label === 'Walkthroughs');
  const guide = rest.filter((group) => group !== walkthroughs);
  const changed = Object.values(tracks.pages).filter(({ mark }) => mark);
  const mark = changed[0]?.mark;

  return (
    <>
      <div className="front">
        <header className="wide front__top">
          <div className="front__words">
            <DocVersionBanner />
            <span className="hand front__hand">the liner notes</span>
            <h1>
              What do you want to <em>hear?</em>
            </h1>
            <p className="lede">
              Honeycrisp puts Apple Music on the Windows taskbar. These pages cover every part of it
              {newest ? ', and there’s one set for each release.' : '.'}
            </p>
            <Link className="ask ask--big" to={searchUrl}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M16.5 16.5 21 21" />
              </svg>
              <span>Search the docs{newest && ` for ${label}`}</span>
              <kbd>{searchKeys}</kbd>
            </Link>
            {newest && (
              <div className="front__version">
                <VersionMenu before="Docs for " />
                <span className="small soft">
                  {next ? 'What main has now. ' : version === newest ? 'The newest release. ' : ''}
                  Pick the one that matches your app.
                </span>
              </div>
            )}
          </div>
          <div className="front__shots" aria-hidden="true">
            <span className="splash splash--rose" />
            <span className="splash splash--teal" />
            <img className="shot front__shot--back" src={discoverShot} alt="" width="250" height="450" />
            <img className="shot front__shot--front" src={panelShot} alt="" width="300" height="540" />
          </div>
        </header>

        <figure className="wide front__taskbar">
          <figcaption className="hand">it lives down here, next to the clock</figcaption>
          <div className="front__strip">
            <img
              src={taskbarShot}
              alt="A Windows taskbar with Honeycrisp on it: the cover, the song and its play buttons, beside the clock"
              width="720"
              height="48"
            />
          </div>
        </figure>

        <div className="wide doors">
          {start && (
            <section aria-labelledby="start">
              <span className="hand">start with these</span>
              <Heading as="h2" id="start">
                New here
              </Heading>
              <ol>
                {start.pages.map((id, at) => (
                  <li key={id}>
                    <Link className="door door--step" to={page(id).path}>
                      <span className="door__no" aria-hidden="true">
                        {at + 1}
                      </span>
                      <span>
                        <strong>{page(id).label}</strong>
                        <span className="small soft">{starts[id] || page(id).about}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {walkthroughs && (
            <section aria-labelledby="jobs">
              <span className="hand">a few steps each</span>
              <Heading as="h2" id="jobs">
                I want to…
              </Heading>
              <ul>
                {walkthroughs.pages.map((id) => {
                  const [job, how] = jobs[id] || [page(id).label, page(id).about];
                  return (
                    <li key={id}>
                      <Link className="door" to={page(id).path}>
                        <strong>{job}</strong>
                        <span className="small soft">{how}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="doors__all" aria-labelledby="guide">
            <span className="hand">the whole record</span>
            <Heading as="h2" id="guide">
              Every part of it
            </Heading>
            {mark && (
              <p className="small soft">
                <b className="mark">{mark}</b> marks a page that{' '}
                {next ? 'has changed since the newest release.' : 'changed in this release.'}
              </p>
            )}
            <div className="doors__groups">
              {guide.map((group) => (
                <div key={group.label}>
                  <h3 className="meta">{group.label}</h3>
                  <ul>
                    {group.pages.map((id) => (
                      <li key={id}>
                        <Link className="door door--line" to={page(id).path}>
                          {page(id).label}
                          {page(id).mark && <b className="mark">{page(id).mark}</b>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        {changed.length > 0 && (
          <section className="news" aria-labelledby="new">
            <div className="wide news__row">
              <div className="news__about">
                <span className="hand">lately</span>
                <Heading as="h2" id="new">
                  {next ? `Since ${newest}` : `New in ${mark}`}
                </Heading>
                <p className="small soft">
                  {changed.length === 1 ? 'One page' : `${changed.length} pages`}{' '}
                  {next ? 'have changed on main and are in no release yet.' : 'changed with this release.'}
                </p>
              </div>
              <ul className="news__pages">
                {changed.slice(0, 6).map(({ path, label: name, about, changed: when }) => (
                  <li key={path}>
                    <Link className="door news__page" to={path}>
                      <Cover />
                      <span>
                        <strong>{name}</strong>
                        <span className="small soft">{about}</span>
                        <span className="meta">{when}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>
      <IdleDock tracks={tracks} />
    </>
  );
}
