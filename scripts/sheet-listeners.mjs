// SPDX-License-Identifier: GPL-3.0-only
// Source guards for the listener forms used by the sheets. Keep simple string
// literals (event names), but ignore examples in comments and quoted code.
function listenerSource(text) {
  return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, value => {
    if (value.startsWith("/")) return value.replace(/[^\n]/g, " ");
    const literal = value.slice(1, -1);
    return /^\w+$/.test(literal) ? JSON.stringify(literal) : '""' + value.replace(/[^\n]/g, "");
  });
}

// Split only at top level. Callbacks can span lines and contain calls, object
// literals and even other listener registrations.
function argumentsAt(source, start) {
  const args = [];
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (!depth && (ch === "," || ch === ")" || ch === "}")) {
      args.push(source.slice(start, i).trim());
      if (ch !== ",") return args;
      start = i + 1;
    } else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
  }
  return [];
}

function registrations(source) {
  const calls = [];
  for (const match of source.matchAll(/(?:\.\s*(addEventListener|on|onDom)|\b(addEventListener|bind|on))\s*(?:\?\.)?\s*\(/g)) {
    const args = argumentsAt(source, match.index + match[0].length);
    const method = match[1] ?? match[2];
    const scoped = method === "onDom" || (match[1] === "on" && !args[0]?.startsWith('"'));
    const target = scoped ? args.shift() : source.slice(0, match.index).match(/[\w$.]+\??$/)?.[0] ?? "";
    calls.push({method, target, args, index: match.index});
  }
  return calls;
}

export function pointerListeners(text) {
  const source = listenerSource(text);
  const found = [];
  for (const {method, target, args: [event, handler]} of registrations(source)) {
    if (!/^"(?:click|auxclick|dblclick|contextmenu|wheel|mouse\w+|(?:global)?pointer\w+|drag\w*|drop|touch\w+)"$/.test(event)) continue;
    found.push({method, target, event: event.slice(1, -1), handler});
  }
  return found;
}

function hasSignal(options) {
  if (!options?.startsWith("{") || !options.endsWith("}")) return false;
  return argumentsAt(options, 1).some(property => /^(?:signal$|(?:signal|"signal")\s*:\s*(?!undefined\b|null\b)\S)/.test(property));
}

// A declaration inside a block that has already closed cannot supply options.
function sharedSignal(source, index, options) {
  if (!options || !/^\w+$/.test(options)) return false;
  const declarations = new RegExp("\\bconst\\s+" + options + "\\s*=\\s*(\\{[^;]+\\})\\s*;?", "g");
  const binding = [...source.slice(0, index).matchAll(declarations)].at(-1);
  if (!binding || !hasSignal(binding[1])) return false;
  let depth = 0;
  for (let i = binding.index + binding[0].length; i < index; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth < 0) return false;
  }
  return true;
}

// The legacy sheet passes a single options argument to its _bind* methods.
// Check every call site, including the early render pass with its own signal.
function recordOptions(source, index, options) {
  const before = source.slice(0, index);
  const method = [...before.matchAll(/^    (?:async )?(\w+)\(([^)]*)\)\s*\{/gm)].at(-1);
  if (!method || method[2] !== options || !method[1].startsWith("_bind")) return false;
  const calls = [...source.matchAll(new RegExp("this\\." + method[1] + "\\s*\\(", "g"))];
  return calls.length > 0 && calls.every(call => {
    const [arg] = argumentsAt(source, call.index + call[0].length);
    return hasSignal(arg) || sharedSignal(source, call.index, arg);
  });
}

// These long-lived subscriptions are disposed by the registry, independently
// of each render's AbortController. Require the corresponding removal as well.
function trackedCleanup(name, source, {index, target, args}) {
  const signature = target + ".removeEventListener(" + args.join() + ")";
  const registry = name === "module/sheets/sheet-lifecycle.mjs" && ["target", "list"].includes(target);
  const catalogue = name === "module/sheets/equipment-catalogue.mjs" && target === "this.coordinator";
  if (!registry && !catalogue) return false;
  const cleanup = registry ? /this\._cleanups\.push\(\(\)=>\{[^}]*\}/ : /registry\.track\(\(\)=>\{[^}]*\}/;
  return source.slice(index).match(cleanup)?.[0].includes(signature);
}

export function sheetListenerIssues(name, text) {
  if (!/^module\/sheets\/.*\.m?js$/.test(name) || !text.includes("addEventListener")) return [];
  const source = listenerSource(text);
  const issues = [];
  for (const call of registrations(source)) {
    const {method, args, index} = call;
    if (method !== "addEventListener") continue;
    const options = args[2];
    if (hasSignal(options) || sharedSignal(source, index, options)) continue;
    if (options === "resolved" && name === "module/sheets/sheet-lifecycle.mjs" &&
        /const resolved=typeof options==="boolean"\?\{capture:options,signal:this\.signal\}:\{\.\.\.\(options\?\?\{\}\),signal:this\.signal\};\s*target$/.test(source.slice(0, index))) continue;
    if (name === "module/sheets/record-sheet.mjs" && recordOptions(source, index, options)) continue;
    if (trackedCleanup(name, source, call)) continue;
    issues.push(name + ":" + source.slice(0, index).split("\n").length + ": addEventListener needs { signal } or DomBindingScope.on");
  }
  return issues;
}
