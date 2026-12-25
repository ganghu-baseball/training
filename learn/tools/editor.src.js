// 程式碼編輯器。由 tools/build_editor.mjs 用 esbuild 打包成 vendor/editor.js。
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection, highlightSpecialChars, placeholder } from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap, indentMore, indentLess, insertTab } from "@codemirror/commands";
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting, HighlightStyle, StreamLanguage } from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { python } from "@codemirror/legacy-modes/mode/python";
import { r } from "@codemirror/legacy-modes/mode/r";
import { tags as t } from "@lezer/highlight";

const colors = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword], color: "var(--c-key)", fontWeight: "600" },
  { tag: [t.string, t.special(t.string)], color: "var(--c-str)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--c-num)" },
  { tag: [t.comment], color: "var(--c-com)" },
  { tag: [t.definition(t.variableName), t.function(t.variableName), t.standard(t.variableName)], color: "var(--c-fn)" },
  { tag: [t.operator, t.punctuation], color: "var(--c-op)" },
]);
const look = EditorView.theme({
  "&": { color: "var(--ink)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "1.65" },
  ".cm-content": { padding: "12px 0", caretColor: "var(--ink)" },
  ".cm-line": { padding: "0 14px 0 6px" },
  ".cm-gutters": { backgroundColor: "transparent", color: "var(--c-com)", border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "34px", padding: "0 6px 0 8px" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  "&.cm-focused .cm-activeLine": { backgroundColor: "var(--line-on)" },
  ".cm-cursor": { borderLeftColor: "var(--ink)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "var(--sel)" },
  ".cm-selectionMatch": { backgroundColor: "var(--line-on)" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--sel)", outline: "1px solid var(--c-com)" },
  ".cm-placeholder": { color: "var(--c-com)" },
  ".cm-errline": { backgroundColor: "var(--bad-bg)" },
});

export function editor({ parent, doc = "", lang = "py", label = "程式碼", onRun, onChange, onFocus, hint = "" }) {
  const wrap = new Compartment(), unit = lang === "py" ? "    " : "  ";
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(), highlightSpecialChars(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightActiveLine(), highlightSelectionMatches(),
        StreamLanguage.define(lang === "py" ? python : r), syntaxHighlighting(colors), look, indentUnit.of(unit), EditorState.tabSize.of(unit.length), wrap.of([]),
        hint ? placeholder(hint) : [],
        EditorView.contentAttributes.of({ "aria-label": label, autocapitalize: "off", autocorrect: "off", spellcheck: "false" }),
        keymap.of([
          { key: "Mod-Enter", run: () => (onRun?.(), true) }, { key: "Shift-Enter", run: () => (onRun?.(), true) },
          { key: "Tab", run: (v) => v.state.selection.main.empty ? (v.dispatch(v.state.replaceSelection(unit)), true) : indentMore(v), shift: indentLess },
          { key: "Escape", run: (v) => (v.contentDOM.blur(), true) },
          ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap,
        ]),
        EditorView.updateListener.of((u) => { if (u.docChanged) onChange?.(u.state.doc.toString()); if (u.focusChanged) onFocus?.(u.view.hasFocus); }),
      ],
    }),
  });
  return {
    view, get: () => view.state.doc.toString(), focus: () => view.focus(),
    set: (s) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: s } }),
    // 手機符號列：成對的括號和引號，游標停在中間
    type(s) {
      const pair = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" }[s], { from, to } = view.state.selection.main, mid = view.state.sliceDoc(from, to);
      view.dispatch({ changes: { from, to, insert: pair ? s + mid + pair : s }, selection: { anchor: from + s.length + (pair ? mid.length : 0) }, scrollIntoView: true, userEvent: "input.type" }); view.focus();
    },
    goto(line) { const l = view.state.doc.line(Math.min(Math.max(1, line), view.state.doc.lines)); view.dispatch({ selection: { anchor: l.to }, effects: EditorView.scrollIntoView(l.from, { y: "center" }) }); view.focus(); },
    destroy: () => view.destroy(),
  };
}

// 靜態程式碼上色（課文裡不能執行的片段、解答）
export function paint(code, lang) {
  const p = lang === "r" ? r : lang === "py" || lang === "python" ? python : null; if (!p) return null;
  const out = document.createDocumentFragment(), st = p.startState ? p.startState(4) : {}, cls = { keyword: "key", string: "str", number: "num", atom: "num", comment: "com", builtin: "fn", def: "fn", operator: "op", "variable-2": "", variable: "" };
  code.split("\n").forEach((line, n) => {
    if (n) out.append("\n");
    const s = new Stream(line); if (s.eol() && p.blankLine) p.blankLine(st, 4);
    while (!s.eol()) {
      const k = p.token(st.__proto__ ? st : st, s), txt = s.current(); s.start = s.pos; if (!txt) { s.next(); continue; }
      const c = cls[(k || "").split(" ")[0]];
      if (c) { const e = document.createElement("span"); e.className = "t-" + c; e.textContent = txt; out.append(e); } else out.append(txt);
    }
  });
  return out;
}
import { StringStream } from "@codemirror/language";
class Stream extends StringStream { constructor(s) { super(s, 4, 2); } }
