import React from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { frontOf, useTracks, useVersion } from '../../components/tracks';

export default function Footer() {
  const { newest, source, year } = useDocusaurusContext().siteConfig.customFields;
  const version = useVersion();
  const { pages } = useTracks(version.name);
  const mark = useBaseUrl('/img/mark.svg');
  // A page of the docs, in the version being read, if that version has it.
  const page = (id, label) => pages[id] && [label ?? pages[id].label, pages[id].path];
  const groups = [
    ['Docs', [['All the docs', frontOf(version).path], page('walkthroughs/tell-two-playlists-apart', 'Walkthroughs'), ['Search', '/search']]],
    ['Project', [['GitHub', source], ['Releases', `${source}/releases`], ['Report a problem', `${source}/issues/new`]]],
    ['About', [page('reference/privacy'), page('reference/limits'), ['Apache 2.0 license', `${source}/blob/main/LICENSE`]]],
  ];
  return (
    <footer className="foot">
      <div className="wide foot__groups">
        <div className="foot__about">
          <span className="foot__name">
            <img src={mark} alt="" width="28" height="28" />
            <span className="brand__name">
              Honey<em>crisp</em>
            </span>
          </span>
          <p className="small soft">
            Apple Music on your taskbar. These pages use no analytics, no cookies, and no fonts from anywhere
            else.
          </p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="meta">{title}</h2>
            <ul>
              {links.filter(Boolean).map(([label, to]) => (
                <li key={label}>
                  <Link to={to}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="wide">
        <p className="foot__legal">
          Apple Music is a trademark of Apple Inc. Honeycrisp is not affiliated with Apple or endorsed by it. ©{' '}
          {year} Ris Adams, Apache-2.0{newest && `, version ${newest}`}.
        </p>
      </div>
    </footer>
  );
}
