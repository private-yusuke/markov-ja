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
