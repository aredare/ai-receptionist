import { readFileSync } from 'node:fs';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

// The invented business: its FAQ, services, open slots and the person calls are handed to.
export const loadBusiness = () => read('business.json');

// The invented sample callers that the demo plays.
export const loadCallers = () => read('callers.json').callers;
