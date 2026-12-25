// The parts of CodeMirror 6 that MyBDC uses, in one file for the browser (window.CM)
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor, placeholder, Decoration, ViewPlugin, WidgetType, hoverTooltip, showTooltip, tooltips, gutter, GutterMarker } from '@codemirror/view';
import { EditorState, Compartment, StateField, StateEffect, Prec, EditorSelection, RangeSetBuilder, RangeSet } from '@codemirror/state';
import { history, historyKeymap, defaultKeymap, indentWithTab, toggleComment, undo, redo, indentMore, indentLess, copyLineDown, deleteLine, moveLineUp, moveLineDown } from '@codemirror/commands';
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, foldGutter, foldKeymap, codeFolding, foldAll, unfoldAll, StreamLanguage, syntaxTree, indentUnit, LanguageSupport } from '@codemirror/language';
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, startCompletion, acceptCompletion, completeFromList, snippetCompletion } from '@codemirror/autocomplete';
import { search, searchKeymap, highlightSelectionMatches, openSearchPanel, closeSearchPanel } from '@codemirror/search';
import { linter, lintGutter, setDiagnostics } from '@codemirror/lint';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { sql, SQLDialect } from '@codemirror/lang-sql';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/legacy-modes/mode/yaml';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { r } from '@codemirror/legacy-modes/mode/r';
import { scala } from '@codemirror/legacy-modes/mode/clike';
import { MergeView, unifiedMergeView } from '@codemirror/merge';
import { tags } from '@lezer/highlight';
// what the keys of Vim and Emacs need on top (term.js)
import { Direction, getDrawSelectionConfig, runScopeHandlers, showPanel } from '@codemirror/view';
import { MapMode } from '@codemirror/state';
import { cursorCharBackward, cursorCharForward, cursorCharLeft, cursorDocEnd, cursorDocStart, cursorGroupLeft, cursorGroupRight, cursorLineBoundaryBackward, cursorLineBoundaryForward, cursorLineDown, cursorLineEnd, cursorLineStart, cursorLineUp, cursorPageDown, cursorPageUp, deleteCharBackward, deleteCharForward, indentSelection, insertNewlineAndIndent, selectAll, selectCharBackward, selectCharForward, selectDocEnd, selectDocStart, selectGroupBackward, selectGroupForward, selectGroupLeft, selectGroupRight, selectLineDown, selectLineEnd, selectLineStart, selectLineUp, selectPageDown, selectPageUp, simplifySelection, splitLine, toggleLineComment, transposeChars } from '@codemirror/commands';
import { ensureSyntaxTree, foldCode, matchBrackets, StringStream } from '@codemirror/language';
import { completionStatus } from '@codemirror/autocomplete';
import { RegExpCursor, SearchQuery, setSearchQuery } from '@codemirror/search';
// a new line of YAML stands under the key of the line above it: behind the dash of a list, and one step further in after a key without a value
const yamlIndent = (state, after, cx) => { if (cx.simulatedBreak == null) return null; const l = cx.lineAt(cx.pos, -1).text; const m = /^(\s*)((?:- +)*)(.*)$/.exec(l); if (!m[3] && !m[2]) return m[1].length; const deep = /(?:^|\s|\w|["'])(?::|:\s+[|>][-+]?)\s*(?:#.*)?$/.test(m[3]); return m[1].length + m[2].length + (deep ? cx.unit : 0); };
window.CM = { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor, placeholder, Decoration, ViewPlugin, WidgetType, hoverTooltip, showTooltip, tooltips, gutter, GutterMarker,
  EditorState, Compartment, StateField, StateEffect, Prec, EditorSelection, RangeSetBuilder, RangeSet,
  history, historyKeymap, defaultKeymap, indentWithTab, toggleComment, undo, redo, indentMore, indentLess, copyLineDown, deleteLine, moveLineUp, moveLineDown,
  syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, foldGutter, foldKeymap, codeFolding, foldAll, unfoldAll, StreamLanguage, syntaxTree, indentUnit, LanguageSupport,
  autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, startCompletion, acceptCompletion, completeFromList, snippetCompletion,
  search, searchKeymap, highlightSelectionMatches, openSearchPanel, closeSearchPanel, linter, lintGutter, setDiagnostics,
  python, pythonLanguage, sql, SQLDialect, markdown, json, yaml: () => StreamLanguage.define({ ...yaml, indent: yamlIndent }), shell: () => StreamLanguage.define(shell), toml: () => StreamLanguage.define(toml), properties: () => StreamLanguage.define(properties), r: () => StreamLanguage.define(r), scala: () => StreamLanguage.define(scala), MergeView, unifiedMergeView, tags,
  Direction, getDrawSelectionConfig, runScopeHandlers, showPanel, MapMode, cursorCharBackward, cursorCharForward, cursorCharLeft, cursorDocEnd, cursorDocStart, cursorGroupLeft, cursorGroupRight, cursorLineBoundaryBackward, cursorLineBoundaryForward, cursorLineDown, cursorLineEnd, cursorLineStart, cursorLineUp, cursorPageDown, cursorPageUp, deleteCharBackward, deleteCharForward, indentSelection, insertNewlineAndIndent, selectAll, selectCharBackward, selectCharForward, selectDocEnd, selectDocStart, selectGroupBackward, selectGroupForward, selectGroupLeft, selectGroupRight, selectLineDown, selectLineEnd, selectLineStart, selectLineUp, selectPageDown, selectPageUp, simplifySelection, splitLine, toggleLineComment, transposeChars,
  ensureSyntaxTree, foldCode, matchBrackets, StringStream, completionStatus, RegExpCursor, SearchQuery, setSearchQuery };
