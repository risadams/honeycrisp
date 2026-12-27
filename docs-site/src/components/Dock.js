import React, { useEffect, useRef } from 'react';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import Bars from './Bars';

// The dock: what you're reading, along the bottom edge of the window, the way Honeycrisp sits on
// the taskbar. The previous and next page are its transport buttons, and its seek line shows
// how far down the page you are.

export function Cover() {
  return (
    <span className="cover" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

const icon = { width: 20, height: 20, viewBox: '0 0 24 24', 'aria-hidden': true };
const Back = () => (
  <svg {...icon}>
    <path d="M18 6.5v11L9.5 12Z" />
    <path d="M6.5 6.5v11" />
  </svg>
);
const Forward = () => (
  <svg {...icon}>
    <path d="M6 6.5v11l8.5-5.500Z" />
    <path d="M17.5 6.5v11" />
  </svg>
);

// Keeps the seek line at the reader's place, without drawing the page again as it scrolls.
function useSeek() {
  const line = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => {
    let asked = 0;
    const draw = () => {
      asked = 0;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const at = room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0;
      line.current?.style.setProperty('--at', String(at));
      line.current?.setAttribute('aria-valuenow', String(Math.round(at * 100)));
    };
    const ask = () => {
      asked ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(asked);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [pathname]);
  return line;
}

// page is the track being read, from the track list; without one the dock is idle, and next is
// where to start. previous and next each have a title and a permalink.
export default function Dock({ page, total, previous, next }) {
  const line = useSeek();
  return (
    <div className="dock" role="region" aria-label={page ? 'Now reading' : 'Start reading'}>
      <span
        className="dock__seek"
        ref={line}
        role="progressbar"
        aria-label="How far down the page you are"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
      >
        <i />
      </span>
      <div className="dock__row wide">
        <Cover />
        <div className="dock__now">
          <span className="dock__kicker">
            {page && <Bars />}
            <span className="meta">
              {page ? (
                <>
                  <span className="dock__long">Now reading · </span>track {Number(page.no)} of {total}
                  <span className="dock__long"> · {page.min} min</span>
                </>
              ) : (
                'Nothing open yet'
              )}
            </span>
          </span>
          <strong>{page ? page.title : 'Pick a page, or start at track 01'}</strong>
        </div>
        {previous && (
          <Link className="dock__step" to={previous.permalink} aria-label={`Previous page: ${previous.title}`}>
            <Back />
            <span className="dock__words">
              <span className="meta">Previous</span>
              <span>{previous.title}</span>
            </span>
          </Link>
        )}
        {next && (
          <Link
            className="dock__step dock__step--on"
            to={next.permalink}
            aria-label={`${page ? 'Next page' : 'Start'}: ${next.title}`}
          >
            <span className="dock__words">
              <span className="meta">{page ? 'Next' : 'Start'}</span>
              <span>{next.title}</span>
            </span>
            <span className="play" aria-hidden="true">
              <Forward />
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}

// The dock with nothing playing, for the front page, the search and a page that isn't there.
export function IdleDock({ tracks }) {
  const first = tracks.groups[0]?.pages[0];
  const start = first && { title: tracks.pages[first].label, permalink: tracks.pages[first].path };
  return <Dock total={tracks.total} next={start} />;
}
