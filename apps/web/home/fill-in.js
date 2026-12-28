/** Puts today's values into the {places} for them. */
export const fillIn = (text, today) => text.replace(/\{(\w+)\}/g, (all, name) => today[name] ?? all);
