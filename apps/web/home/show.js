// Runs in dist/home.html and dist/pages before the app has loaded: puts the ready-made page (build.mjs) on screen.
import { fillIn } from './fill-in.js';
import * as own from './pick.js';

const { pick, prepare, fill = () => ({ year: new Date().getFullYear() }) } = own;

/** The same steps as apply in build.mjs: first find every place, then change them. */
function change(page, changes, today = {}) {
  const steps = changes.map((step) => {
    const node = step.at.reduce((parent, i) => parent.childNodes[i], page);
    return { ...step, node, gone: [...node.childNodes].slice(step.from, step.from + step.drop), before: node.childNodes[step.from + step.drop] ?? null };
  });
  for (const { node, set, html, gone, before } of steps) {
    for (const name in set) set[name] === null ? node.removeAttribute(name) : node.setAttribute(name, fillIn(set[name], today));
    if (html === undefined) continue;
    gone.forEach((child) => child.remove());
    const range = document.createRange();
    range.selectNodeContents(node);
    node.insertBefore(range.createContextualFragment(fillIn(html, today)), before);
  }
}

const root = document.getElementById('root');
const state = pick(PAGE);
// The home page waits in a template. Every other page is on screen already, in the first language, so that it can be read
// without scripts.
const template = document.getElementById('home');
// The app draws the page: until then #root shows the same as on every other page.
if (!state) root.replaceChildren(document.getElementById('waiting').content);
else {
  prepare(state);
  const page = template?.content ?? document.createDocumentFragment();
  if (!template) page.append(...root.childNodes);
  const { words, daily = [], ...rest } = CHANGES[state.lang];
  change(page, words);
  change(page, daily, fill(state));
  change(page, Object.entries(state).flatMap(([axis, value]) => rest[`${axis}=${value}`] ?? []));

  // The main photo starts at once. The others start once the app script is here, so they don't slow it down.
  const pictures = [...page.querySelectorAll('img:not([fetchpriority="high"])')].flatMap((img) => [...img.parentNode.querySelectorAll(':scope > source'), img]);
  const waiting = pictures.flatMap((picture) =>
    ['srcset', 'src'].flatMap((name) => {
      const source = picture.getAttributeNode(name);
      if (!source || /^data:|\.svg$/.test(source.value)) return [];
      picture.removeAttributeNode(source);
      return () => picture.setAttributeNode(source);
    }),
  );
  const app = document.querySelector('script[type="module"]:not([async])');
  for (const event of ['load', 'error']) app.addEventListener(event, () => waiting.splice(0).forEach((start) => start()));

  // Links work at once. What is typed, chosen or pressed before the app is here is handed over when it is (src/main.tsx).
  const fields = [...page.querySelectorAll('input:not([type="checkbox"], [type="radio"]), textarea, select')].map((field) => [field, field.value]);
  // Kept at every key, because React puts a text area with a first text back to that text.
  const typed = new Map();
  const keep = ({ target }) => typed.set(target, [target.value, target.selectionStart]);
  root.addEventListener('input', keep, true);
  // A choice in a list comes as two events. When the app arrives before the second one is through, it hears that one itself.
  let choosing;
  root.addEventListener('input', ({ target }) => (choosing = target.tagName === 'SELECT' && target), true);
  document.addEventListener('change', () => (choosing = null));
  let press;
  const hold = (event) => {
    const button = event.type === 'submit' ? event.target : event.target.closest('button, input[type="checkbox"], input[type="radio"]');
    if (!button) return;
    event.preventDefault();
    press = () => (event.type === 'submit' ? button.requestSubmit(event.submitter) : button.click());
  };
  for (const type of ['click', 'submit']) root.addEventListener(type, hold, true);
  root.addEventListener('app-ready', () => {
    root.removeEventListener('input', keep, true);
    for (const type of ['click', 'submit']) root.removeEventListener(type, hold, true);
    for (const [field, before] of fields) {
      const [now, kept] = typed.get(field) ?? [field.value];
      if (now === before || field === choosing) continue;
      const caret = field.value === now ? field.selectionStart : kept;
      field.value = before;
      // Past React's own setter, so React sees a change.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, now);
      if (typeof caret === 'number') field.setSelectionRange(caret, caret);
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      // React writes the text once more after this, which moves the cursor to the end. It has to be back before the next key,
      // and a timer is too late for that. Where the app itself changed the text, the cursor stays where the app put it.
      if (typeof caret === 'number') queueMicrotask(() => field.value === now && field.setSelectionRange(caret, caret));
    }
    if (press) setTimeout(press);
  }, { once: true });
  root.setAttribute('data-ready-made', '');
  root.replaceChildren(page);
}
