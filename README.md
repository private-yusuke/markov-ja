# markov-ja

## Requirements

You need to install MeCab before using this package.

## How to use

```
$ npm install -S markov-ja
```

Try this:

```javascript
const MarkovJa = require('markov-ja')

var markov = new MarkovJa()

// Maybe you want to load the database from file…?
const path = 'triplets_db.json'
markov.loadDatabase(fs.readFileSync(path, 'utf-8'))

var text = fs.readFileSync('in.txt', 'utf-8')
markov.learn(text)

// Now your original texts are generated with the power of markov chain
console.log(markov.generate().join('\n'))

// Maybe you want to save the database to file…?
fs.writeFileSync(path, markov.exportDatabase(), 'utf-8')
```

```javascript
// You can change the options for mecab command
markov.mecab.commandOptions = '-d /usr/local/lib/mecab/dic/mecab-ipadic-neologd/'
```

For more information, please see my source code.

There are Japanese jsdoc in the code.

## Saved databases

Triplets without commas keep their existing comma-separated keys. If a token
contains a comma, its triplet is stored as a JSON array string so token
boundaries survive export and reload. Older keys with ambiguous, unescaped
commas are skipped during generation. Relearn those sentences from the
original text to recover them.

`loadDatabase` resets the model to an empty object if the input is invalid
JSON, is not an object of counts, or contains a non-positive or non-finite count.

## Development

Use the latest patch release of Node.js 22, 24, or 26.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm pack
```

The unit tests supply their own tokenization, so they run without the MeCab
executable. The library and the `test.js` example still require MeCab.
TypeScript checks the JavaScript and its JSDoc without emitting files.
