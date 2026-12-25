// Writes js/dbx-icons.js: the Lucide icons (https://lucide.dev, ISC licence) that the SAP Databricks screens use.
import fs from 'node:fs';
const NAMES = `file-output file-input text-search wand hammer panel-right-close panel-right-open image-plus list-restart pause folder-x bug step-forward arrow-down-to-dot arrow-up-from-dot redo-dot grip-horizontal minimize expand shrink skip-forward clipboard-paste chevrons-down-up chevrons-up-down replace replace-all case-sensitive regex whole-word pin-off cloud-download text pilcrow eraser app-window
  activity arrow-down arrow-left arrow-right arrow-up arrow-up-down beaker bell binary blocks book-open bot boxes braces brain building cable calendar calendar-clock calendar-days chart-area chart-bar chart-column chart-line chart-no-axes-column chart-pie chart-scatter
  check chevron-down chevron-left chevron-right chevron-up circle circle-alert circle-check circle-dot circle-help circle-pause circle-play circle-plus gavel list-x align-left messages-square user-pen shield-alert coins arrow-up-right scan-eye circle-stop circle-user circle-x clipboard clipboard-list clock cloud cloud-cog cloud-off code columns-2 columns-3 command compass copy copy-plus corner-down-right corner-down-left cpu
  credit-card database download ellipsis ellipsis-vertical external-link eye eye-off file file-chart-column file-code file-image file-json file-search file-text file-up filter flag flask-conical focus folder folder-git-2 folder-input folder-open folder-plus gauge gift git-branch git-commit-horizontal git-merge git-pull-request git-pull-request-draft git-pull-request-closed key building-2 file-clock file-down globe
  grid-2x2 grid-3x3 grip-vertical hard-drive hash history house image inbox info key-round keyboard languages layers layers-2 layout-dashboard layout-grid layout-panel-left library life-buoy lightbulb link list list-checks list-filter list-ordered list-plus list-tree loader-circle lock lock-open log-out
  mail map map-pin maximize maximize-2 merge message-circle message-circle-more message-circle-plus message-square message-square-text mic minimize-2 minus monitor moon mouse-pointer-click network notebook notebook-pen notebook-text package panel-bottom panel-left panel-right paperclip at-sign pencil pin play plug plus puzzle quote redo-2 refresh-cw repeat rocket rotate-ccw route
  save scale scan-search scan-text scissors search send server settings settings-2 shapes share share-2 shield shield-check sigma signal sliders-horizontal sliders-vertical sparkle sparkles split square square-check square-function square-minus square-pen square-plus square-terminal star star-off store sun
  table table-2 table-properties tag tags target terminal text-cursor-input thumbs-down thumbs-up timer toggle-left trash-2 trending-up triangle-alert type undo-2 unplug upload user user-plus user-round user-round-cog users users-round variable wand-sparkles waypoints webhook workflow wrap-text wrench x zap zoom-in zoom-out
  book-user alarm-clock atom party-popper landmark construction shopping-basket tree-palm concierge-bell carrot forklift crown flag-triangle-right sandwich brain-circuit hourglass blend microscope moon-star plane flame piggy-bank pill orbit sprout popcorn presentation rainbow medal receipt ruler sailboat scan-face scroll footprints snowflake stamp sword tv tent ticket tractor traffic-cone train-front tree-pine luggage axis-3d
  bell-off bell-ring calendar-check calendar-plus chart-bar-stacked chart-candlestick chart-column-big chart-column-stacked chevrons-left chevrons-right circle-slash database-zap file-x folder-search search-code trophy earth truck factory shuffle arrow-down-wide-narrow arrow-up-narrow-wide chart-no-axes-combined box unlink combine rows-3 circle-dashed bell-dot list-end circle-off circle-minus heart-pulse chart-gantt ban circle-ellipsis timer-off calendar-range infinity clock-alert spline bold italic strikethrough heading text-quote`.split(/\s+/);
const dir = new URL('./node_modules/lucide-static/icons/', import.meta.url); const out = {}; const missing = [];
for (const n of NAMES) {
  const f = new URL(n + '.svg', dir); if (!fs.existsSync(f)) { missing.push(n); continue; }
  out[n] = fs.readFileSync(f, 'utf8').replace(/<!--.*?-->/gs, '').replace(/<\/?svg[^>]*>/gs, '').replace(/\s*\n\s*/g, '').replace(/ \/>/g, '/>').trim();
}
if (missing.length) { console.error('not in Lucide: ' + missing.join(', ')); process.exitCode = 1; }
const body = Object.entries(out).map(([k, v]) => `  '${k}': '${v}',`).join('\n');
fs.writeFileSync(new URL('../../js/dbx-icons.js', import.meta.url), `/* Icons for the SAP Databricks screens, made by tools/cm/icons.js from Lucide (https://lucide.dev).
   ISC License, Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other
   copyright (c) for Lucide are held by Lucide Contributors 2022. Permission to use, copy, modify, and/or distribute this
   software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this
   permission notice appear in all copies. The software is provided "as is", without warranty of any kind. */
'use strict';
const DIC = {
${body}
};
`);
console.log(Object.keys(out).length + ' icons');
