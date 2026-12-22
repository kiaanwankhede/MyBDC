# MyBDC

A clickable practice copy of **SAP Business Data Cloud** for learning, for people who have no access to a real system.
Open it at https://kiaanwankhede.github.io/MyBDC/, or download the repository and open `index.html`. No server is needed.
It is a companion to [MyBTP](https://kiaanwankhede.github.io/MyBTP/).

**Nothing here is real.** It is not made by SAP and not connected to SAP. All data is made up, and everything you do is
saved only in your browser. To start again, open the profile menu (top right) and choose *Reset sample data*.

## Screens so far

| Area | What you can do |
|---|---|
| Home | See installed content and the latest content, notifications, support, settings (language, themes) |
| Intelligent Content and Data Packages | Install, open, update, repair and uninstall intelligent content. Activate, update and deactivate data products |
| Catalog & Marketplace | Search and filter 169 data products, see details, APIs, versions, impact and lineage. Request access through a cart, then install, reinstall or end access. Search assets of SAP Datasphere and SAP Analytics Cloud, publish and enrich them. Create glossaries, terms, KPIs and tags, or import terms and KPIs from Excel. Synchronize source systems, change the authorized user, read the extraction logs |
| Governance | Approve or reject access requests, switch on auto-approval, write terms and conditions, edit the domain |
| System Landscape | See the systems of a formation and test connections |
| Security | Create, import, export, deactivate and delete users, assign roles, build custom roles with their permissions, map SAML attributes, filter, download and delete the activity log |
| System | Session timeout, authentication with your own identity provider, notifications and email server, About |
| Monitoring | Follow data loads, the Data Flow Monitor, the run history, and download error records |

## For developers

- Plain HTML, CSS and JavaScript with no build step. `js/core.js` is the router and forms, `js/data.js` the sample data, `js/orca.js` the frame, `js/orca-search.js` the search page, `js/xlsx-lite.js` the Excel reader, `js/bdc-*.js` the cockpit.
- `vendor/ui5.js` is a bundle of SAP's open-source UI5 Web Components (Apache-2.0). Rebuild it with `npm ci && npm run build` in `tools/ui5`.
- Tests: `node tests/flows.js [name filter]` (needs Playwright).
- What is guessed because no public source shows it: [GUESSES.md](GUESSES.md).
