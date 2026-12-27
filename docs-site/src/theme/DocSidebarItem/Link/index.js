import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import { isActiveSidebarItem } from '@docusaurus/plugin-content-docs/client';
import Bars from '../../../components/Bars';
import { useTracks } from '../../../components/tracks';

// A page in the menu, as a track: its number, its name, how long it takes to read, and a mark
// if this release changed it. The page you're on has the sound bars where its number was.
export default function DocSidebarItemLink({ item, onItemClick, activePath }) {
  const { href, label, docId } = item;
  const page = useTracks().pages[docId];
  const on = isActiveSidebarItem(item, activePath);
  return (
    <li>
      <Link
        className={clsx('track', on && 'track--on')}
        aria-current={on ? 'page' : undefined}
        to={href}
        onClick={onItemClick ? () => onItemClick(item) : undefined}
      >
        <span className="track__no">{on ? <Bars /> : page?.no}</span>
        <span className="track__name">
          {label}
          {page?.mark && <b className="mark">{page.mark}</b>}
        </span>
        <span className="track__min">{page && `${page.min} min`}</span>
      </Link>
    </li>
  );
}
