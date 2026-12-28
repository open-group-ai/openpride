// Runs in dist/home.html before the app has loaded: puts the ready-made home page (build.mjs) on screen.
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
const state = pick();
// The app draws the page: until then #root shows the same as on every other page.
if (!state) root.innerHTML = document.getElementById('waiting').textContent;
else {
  prepare(state);
  const page = document.getElementById('home').content;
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
      const [now, caret] = typed.get(field) ?? [field.value, field.selectionStart];
      if (now === before) continue;
      field.value = before;
      // Past React's own setter, so React sees a change.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, now);
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      // Later: React writes the text once more after this.
      if (typeof caret === 'number') setTimeout(() => field.setSelectionRange(caret, caret));
    }
    if (press) setTimeout(press);
  }, { once: true });
  root.setAttribute('data-ready-made', '');
  root.replaceChildren(page);
}
