import React from 'react';
import DocSidebarItems from '@theme/DocSidebarItems';

// A group of the menu: its name, as the side of a record is named, and its tracks. Groups
// don't fold away, since the whole list is short enough to see at once.
export default function DocSidebarItemCategory({ item, onItemClick, activePath, level }) {
  return (
    <li className="tracks__group">
      <h2 className="tracks__side">{item.label}</h2>
      <ul>
        <DocSidebarItems items={item.items} onItemClick={onItemClick} activePath={activePath} level={level + 1} />
      </ul>
    </li>
  );
}
