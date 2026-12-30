# GRE word map

A 3D map of vocabulary words. Words with similar meanings sit close together, and opposites sit far apart. Negative words are on the left, neutral words in the middle and positive words on the right. Drag to turn it, scroll to zoom, and click a word for its meaning.

## Add a word

Edit `words.json` and add an entry, with a comma between entries:

```json
{
  "word": "your word",
  "tone": "neutral",
  "part": "adjective",
  "meaning": "What it means, in your own words.",
  "example": "A sentence that uses it.",
  "near": { "clear": 0.7 },
  "opposite": ["convoluted"]
}
```

- `tone` is `negative`, `neutral` or `positive`, and decides which group the word goes in. Without it, the word is neutral.
- `near` is how close the meanings are, from just above 0 (loosely related) to 1 (nearly identical).
- `opposite` lists antonyms.
- Each relationship only needs to be written on one of the two words.
- A relationship to a word that is not on the map yet is ignored until you add that word.

## Embed it

```html
<iframe src="https://artificial-autonomy.github.io/gre-word-map/English.html" title="GRE word map"
  style="width:100%;height:600px;border:0" loading="lazy"></iframe>
```

## Run it locally

Run `python -m http.server` in this folder, then open http://localhost:8000/English.html. Opening `English.html` directly does not work, because browsers block it from reading `words.json`.
