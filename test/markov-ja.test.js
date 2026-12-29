const assert = require('node:assert/strict')
const { test } = require('node:test')
const MarkovJa = require('..')

test('an empty model terminates generation and honors the requested count', () => {
  const markov = new MarkovJa()

  assert.deepEqual(markov.getFirstTriplet(), [null, null, MarkovJa.END])
  assert.deepEqual(markov.getTriplet('猫', 'が'), [null, null, MarkovJa.END])
  assert.deepEqual(markov.generate(), ['', '', '', '', ''])
  assert.deepEqual(markov.generate(0), [])
})

test('learn trims input and counts repeated triplets within each sentence', () => {
  const markov = new MarkovJa()
  markov.mecab.wakachiSync = text => {
    assert.equal(text, '猫が寝る。\n短い。\n猫が寝る。')
    return [['猫', 'が', '寝る', '。'], ['短い', '。'], ['猫', 'が', '寝る', '。']]
  }

  markov.learn('  猫が寝る。\n短い。\n猫が寝る。\n')

  assert.deepEqual(markov.rootTriplet, {
    '猫,が,寝る': 2,
    'が,寝る,。': 2,
    '__BEGINNING_OF_SENTENCE__,猫,が': 2,
    '寝る,。,__END_OF_SENTENCE__': 2
  })
  assert.deepEqual(markov.generate(2), ['猫が寝る。', '猫が寝る。'])
})

test('databases round-trip using the existing comma-separated keys', () => {
  const markov = new MarkovJa()
  const data = '{"雨,が,降る":1,"__BEGINNING_OF_SENTENCE__,雨,が":1,"が,降る,__END_OF_SENTENCE__":1}'

  markov.loadDatabase(data)
  assert.equal(markov.exportDatabase(), data)
  assert.equal(markov.generateSentence(), '雨が降る')

  markov.loadDatabase('invalid JSON')
  assert.equal(markov.exportDatabase(), '{}')
})

test('a comma token survives learning, generation, export and removal', () => {
  const markov = new MarkovJa()
  markov.mecab.wakachiSync = () => [['1', ',', '000', '円']]
  markov.learn('1,000円')
  const copy = new MarkovJa()
  copy.loadDatabase(markov.exportDatabase())

  assert.deepEqual(copy.getFirstTriplet(), [MarkovJa.BEGIN, '1', ','])
  assert.deepEqual(copy.getTriplet('1', ','), ['1', ',', '000'])
  assert.equal(copy.generateSentence(), '1,000円')

  copy.mecab.wakachiSync = () => [[',']]
  copy.removeTriplets(',')
  assert.deepEqual(copy.rootTriplet, { '000,円,__END_OF_SENTENCE__': 1 })
})

test('commas inside different tokens do not merge distinct triplets', () => {
  const markov = new MarkovJa()
  const first = ['a,b', 'c', 'd']
  const second = ['a', 'b,c', 'd']
  markov.makeTriplet([first, second, first])

  assert.deepEqual(markov.getTriplet('a,b', 'c'), first)
  assert.deepEqual(markov.getTriplet('a', 'b,c'), second)
  assert.deepEqual(Object.values(markov.getChainFromDB(['a,b', 'c'])[0]), [2])
  assert.deepEqual(markov.getTriplet('b,c', 'd'), ['b,c', 'd', MarkovJa.END])
})

test('ambiguous legacy keys do not interfere with valid chains', () => {
  const markov = new MarkovJa()
  const data = '{"1,,,000":1,"1,日,目":2}'
  markov.loadDatabase(data)
  assert.deepEqual(markov.getChainFromDB(['1']), [{ '1,日,目': 2 }])
  assert.equal(markov.exportDatabase(), data)
})

test('loadDatabase resets the model for invalid objects or counts', () => {
  const markov = new MarkovJa()
  for (const data of [
    'null', '[]', '123', 'true', '"text"', '{"a,b,c":null}', '{"a,b,c":"2"}',
    '{"a,b,c":0}', '{"a,b,c":-1}', '{"a,b,c":1e400}', '{"a,b,c":1,"d,e,f":false}'
  ]) {
    markov.makeTriplet([['a', 'b', 'c']])
    markov.loadDatabase(data)
    assert.deepEqual(markov.rootTriplet, {}, data)
    assert.equal(markov.generateSentence(), '')
  }
})

test('selection weights matching continuations by their observed counts', t => {
  const markov = new MarkovJa()
  markov.makeTriplet([['猫', 'が', '寝る'], ['猫', 'が', '寝る'], ['猫', 'が', '鳴く'], ['犬', 'が', '吠える']])

  const random = t.mock.method(Math, 'random', () => 0.6)
  assert.deepEqual(markov.getTriplet('猫', 'が'), ['猫', 'が', '寝る'])
  random.mock.mockImplementation(() => 0.7)
  assert.deepEqual(markov.getTriplet('猫', 'が'), ['猫', 'が', '鳴く'])
})

test('removeTriplets drops affected chains and leaves other sentences usable', () => {
  const markov = new MarkovJa()
  markov.makeTriplet([['猫', 'が', '寝る'], ['犬', 'は', '走る']])
  markov.mecab.wakachiSync = () => [['猫', '寝る', '']]

  markov.removeTriplets('猫寝る')

  assert.deepEqual(markov.getChainFromDB(['猫']), [])
  assert.deepEqual(markov.getChainFromDB(['が', '寝る']), [])
  assert.equal(markov.generateSentence(), '犬は走る')
})
