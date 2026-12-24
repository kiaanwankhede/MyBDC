// Writes a short fingerprint of the content behind the address of every script and style sheet in index.html (js/core.js?v=1a2b3c4d).
// Browsers keep files for ten minutes. Without the fingerprint somebody who had the app open before an update gets old and new files mixed.
// Run it before every commit: node tools/stamp.js     node tools/stamp.js --check only says whether index.html is up to date.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..'); const PAGE = path.join(ROOT, 'index.html');
// what the app loads when it needs it, with the function hashed() of js/core.js. A folder counts as one file
const LATER = ['vendor/cm.js', 'vendor/term.js', 'vendor/doc.js', 'js/dbx-job-out.js', 'js/dbx-ml-rec.js', 'js/dbx-maps.js', 'js/dbx-pyw.js', 'js/dbx-llm.js', 'js/dbx-llm-kb.js', 'js/dbx-llm-tr.js', 'js/dbx-llm-chat.js', 'js/dbx-llm-sql.js', 'js/dbx-llm-judge.js', 'js/dbx-gc-kb.js', 'js/dbx-gc-fix.js', 'js/dbx-gc-fixpy.js', 'js/dbx-gc-conv.js', 'js/dbx-gc-code.js', 'js/dbx-gc-doc.js', 'js/dbx-gc-lib.js', 'js/dbx-gc-next.js', 'js/dbx-gc-nextpy.js', 'js/dbx-gc-ds.js', 'js/dbx-gc-ds2.js', 'js/dbx-gc-ds3.js', 'js/dbx-gc-ds4.js', 'js/dbx-gc-skmk.js', 'py', 'vendor/py-mlflow.zip', 'vendor/py-dbsdk.zip'];

const files = p => fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter(n => n !== '__pycache__').sort().flatMap(n => files(path.join(p, n))) : [p];
const print = p => {
  const h = crypto.createHash('sha1');
  files(path.join(ROOT, p)).forEach(f => h.update(path.relative(ROOT, f)).update(fs.readFileSync(f))); return h.digest('hex').slice(0, 8);
};
const old = fs.readFileSync(PAGE, 'utf8');
const page = old.replace(/(<script src="|<link rel="stylesheet" href=")([^"?]+)(\?v=\w+)?"/g, (m, tag, p) => `${tag}${p}?v=${print(p)}"`)
  .replace(/const STAMP = .*?;/, () => `const STAMP = ${JSON.stringify(Object.fromEntries(LATER.map(p => [p, print(p)])))};`);

if (process.argv.includes('--check')) { console.log(page === old ? 'index.html is up to date' : 'index.html is out of date: run node tools/stamp.js'); process.exit(page === old ? 0 : 1); }
if (page !== old) fs.writeFileSync(PAGE, page);
console.log(page === old ? 'nothing to do' : 'index.html written');
