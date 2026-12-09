import { Router } from 'express';

const router = Router();
const CACHE_KEY = () => new Date().toISOString().slice(0, 10);
let cache = { key: null, data: null };

// Alternate between medium-hard (4) and hard (5), using UTC days for consistency.
function dailyDifficulty(key) {
  const dayNumber = Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);
  return dayNumber % 2 === 0 ? 4 : 5;
}

function dailyIndex(key, length) {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % length;
}

// Challenging local fallbacks, grouped to match the API difficulty for the day.
const FALLBACK_WORDS = {
  4: [
    { word: 'perspicacious', definition: 'Having a ready insight into and understanding of things.', example: 'Her perspicacious observations helped solve the mystery.' },
    { word: 'mellifluous', definition: 'Pleasantly smooth and musical to hear.', example: 'The speaker had a mellifluous voice.' },
    { word: 'recondite', definition: 'Little known or obscure; requiring special knowledge to understand.', example: 'The lecture explored a recondite branch of mathematics.' },
  ],
  5: [
    { word: 'defenestration', definition: 'The act of throwing someone or something out of a window.', example: 'The novel opens with the defenestration of a royal adviser.' },
    { word: 'ultracrepidarian', definition: 'Giving opinions on matters beyond one’s knowledge.', example: 'The debate was derailed by an ultracrepidarian commentator.' },
    { word: 'sesquipedalian', definition: 'Characterized by long words; long-winded.', example: 'His sesquipedalian speech left the audience reaching for a dictionary.' },
  ],
};

const MAX_WORD_ATTEMPTS = 5;

router.get('/', async (_req, res) => {
  const key = CACHE_KEY();
  if (cache.key === key && cache.data) {
    return res.json(cache.data);
  }
  const difficulty = dailyDifficulty(key);
  try {
    for (let attempt = 0; attempt < MAX_WORD_ATTEMPTS; attempt++) {
      const resp = await fetch(`https://random-word-api.herokuapp.com/word?diff=${difficulty}`, { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) throw new Error('Word API error');
      const [word] = await resp.json();
      if (!word) continue;
      const defResp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`, { signal: AbortSignal.timeout(8000) });
      let definition = '';
      let example = '';
      if (defResp.ok) {
        const entries = await defResp.json();
        const first = entries[0];
        if (first?.meanings?.[0]?.definitions?.[0]) {
          definition = first.meanings[0].definitions[0].definition || '';
          example = first.meanings[0].definitions[0].example || '';
        }
      }
      if (definition) {
        const data = { word, definition, example, updatedAt: new Date().toISOString() };
        cache = { key, data };
        return res.json(data);
      }
    }
    throw new Error('No word with definition found');
  } catch {
    const words = FALLBACK_WORDS[difficulty];
    const one = words[dailyIndex(key, words.length)];
    const data = { ...one, updatedAt: new Date().toISOString() };
    cache = { key, data };
    res.json(data);
  }
});

export default router;
