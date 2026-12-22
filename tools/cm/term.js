// Builds vendor/term.js: the terminal (window.XT). The keys of Vim and Emacs use the CodeMirror of vendor/cm.js, so that there is only one copy of it
import { build } from 'esbuild';

const shared = { name: 'shared', setup(b) { b.onResolve({ filter: /^@codemirror\/(state|view|commands|language|search|autocomplete)$/ }, a => ({ path: a.path, namespace: 'cm' })); b.onLoad({ filter: /.*/, namespace: 'cm' }, () => ({ contents: 'module.exports = window.CM;', loader: 'js' })); } };
const code = `
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import css from '@xterm/xterm/css/xterm.css';
import { vim, Vim, getCM } from '@replit/codemirror-vim';
import { emacs, EmacsHandler } from '@replit/codemirror-emacs';
window.XT = { Terminal, FitAddon, css, vim, Vim, getCM, emacs, EmacsHandler };
`;
await build({ stdin: { contents: code, resolveDir: process.argv[2] || '.', loader: 'js' }, bundle: true, minify: true, format: 'iife', target: 'es2020', legalComments: 'none', loader: { '.css': 'text' }, plugins: [shared], outfile: process.argv[3] || '../../vendor/term.js' });
