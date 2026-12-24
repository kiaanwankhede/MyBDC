/* Genie Code: the sample skills. One is there for the whole workspace, one belongs to the user.
   The texts stay here until somebody changes the files (WF.sam in js/dbx-wf.js). */
(() => {
  const OB = DX.ob; const WF = DX.wf; const F = '```';
  WF.sam['skill-quality'] = `---
name: data-quality-check
description: "Checks whether a table can be trusted: size, missing values, copies of rows, outliers and the age of the data. Use it for a data quality check or a data quality report, or when somebody asks whether a table is complete, clean, up to date or can be trusted."
---

# Data quality check

The report is for people who do not know SQL.

## Steps

1. Find the table that the user means. Ask for it when the request names none.
2. Count the rows and the copies of rows:

   ${F}sql
   SELECT
     count(*) AS rows,
     count(*) - (SELECT count(*) FROM (SELECT DISTINCT * FROM {table})) AS copies
   FROM {table}
   ${F}

3. Count the missing values of every column.
4. Look for outliers.
5. If the table has a date column, check the age of the newest row:

   ${F}sql
   SELECT
     max({date_column}) AS newest_row,
     datediff(current_date(), max({date_column})) AS days_old,
     CASE WHEN datediff(current_date(), max({date_column})) <= 31 THEN 'OK' ELSE 'Look at it' END AS status
   FROM {table}
   ${F}

6. Write the report.

## Report

- Use a table with the columns Check, Result and Status.
- Add one sentence that says whether the data can be used.

## Edge cases

- Never change or delete rows. This check only reads.

## Examples

- "Check the data quality of samples.bakehouse.media_customer_reviews"
- "Is the table bestrun_ml.procurement.supplier_contacts complete and up to date?"
`;
  WF.sam['skill-sales'] = `---
name: sales-update
description: "Writes the update about the sales of the bakeries for the team. Use it when somebody asks for the \\"sales update\\" or the \\"weekly update\\"."
---

# Sales update of the bakeries

## Data

- The sales are in samples.bakehouse.sales_transactions.
- "Sales" means the sum of totalPrice.

## Steps

1. Show the total sales per week.
2. Show the top 3 products by sales.
3. Show the top 3 cities by sales.
4. Write the update as a message to the team.

## Message

- Start with "Hi team,".
- At most 7 sentences.
- End with "Ask me if you want to see the numbers of one shop."
`;
  OB.seed('genie-skills', w => {
    if (!w.sample) return; const at = d => new Date(Date.now() - d * 864e5).toISOString(); const who = n => (DX.accOf(w).users.find(x => x.mail.startsWith(n)) || { mail: S.me.email }).mail; const size = k => new TextEncoder().encode(WF.sam[k]).length; const id = k => OB.sid(w, 'genie/' + k);
    const dir = (k, p, n, own, d, acl) => OB.all(w)[id(k)] || OB.mk(w, 'folder', { id: id(k), p, n, own, by: own, at: at(d), upd: at(d), ...(acl ? { acl } : {}) }); const file = (k, p, n, own, d, sam) => OB.all(w)[id(k)] || OB.mk(w, 'file', { id: id(k), p, n, own, by: own, at: at(d), upd: at(d), size: size(sam), sam });
    const put = (g, p, own, d, name, sam, acl) => { const a = dir(g, p, '.assistant', own, d, acl); const s = dir(g + '/skills', a.id, 'skills', own, d); const f = dir(g + '/' + name, s.id, name, own, d); file(g + '/' + name + '/file', f.id, 'SKILL.md', own, d, sam); };
    put('ws', '0', w.name === 'bestrun-finance' ? who('dana') : who('sam'), 34, 'data-quality-check', 'skill-quality', [{ who: 'users', l: 'VIEW' }]); if (w.name === 'bestrun-ml') put('me', OB.home(w).id, DX.me(w), 9, 'sales-update', 'skill-sales');
  });
})();
