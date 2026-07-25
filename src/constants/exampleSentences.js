// Example sentences live in their own module so boot (Today) does not pull
// ~1.2 MB of sentence JSON. Study / legacy import this when they need it.
import EXAMPLE_SENTENCES from '../example-sentences.json';

export { EXAMPLE_SENTENCES };
export default EXAMPLE_SENTENCES;
