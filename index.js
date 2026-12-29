const MeCab = require('mecab-node')

/** @typedef {Record<string, number>} TripletCounts */
/** @typedef {[string, string, string] | [null, null, string]} Triplet */

/** @param {string[]} tokens */
function encodeTriplet (tokens) {
  return tokens.some(token => token.includes(',')) ? JSON.stringify(tokens) : tokens.join(',')
}

/**
 * Legacy keys have exactly two commas. JSON keys also contain a comma in a token.
 * @param {string} key
 * @returns {string[]}
 */
function decodeTriplet (key) {
  const parts = key.split(',')
  if (parts.length === 3) return parts
  if (!key.startsWith('[')) return []

  try {
    const tokens = JSON.parse(key)
    if (Array.isArray(tokens) && tokens.length === 3 && tokens.every(token => typeof token === 'string')) {
      return tokens
    }
  } catch {
    // An old key with extra unescaped commas cannot be split reliably.
  }
  return []
}

/**
 * @class MarkovJa
 * @classdesc マルコフ連鎖を日本語で行うためのクラスです。
 * @prop {MeCab} mecab MeCab のインスタンスです。
 * @prop {TripletCounts} rootTriplet 単語の接続の羅列。
 */
class MarkovJa {
  static get BEGIN () {
    return '__BEGINNING_OF_SENTENCE__'
  }

  static get END () {
    return '__END_OF_SENTENCE__'
  }

  /**
   * 日本語用マルコフ連鎖のクラスのコンストラクタです。
   */
  constructor () {
    this.mecab = new MeCab()
    /** @type {TripletCounts} */
    this.rootTriplet = {}
  }

  /**
   * 与えられたデータベースを読み込みます。
   * @param {string} data JSON 形式のデータベース。
   */
  loadDatabase (data) {
    try {
      const counts = JSON.parse(data)
      const valid = counts !== null && typeof counts === 'object' && !Array.isArray(counts) &&
        Object.values(counts).every(count => Number.isFinite(count) && count > 0)
      this.rootTriplet = valid ? counts : {}
    } catch (e) {
      this.rootTriplet = {}
    }
  }

  /**
   * 分かち書き(形態素解析)を行います。
   * @param {string} text 形態素解析をするテキスト(multi-line allowed)
   * @returns {Array<Array<string>>} 一行ずつ分かち書きをしたテキスト(Array)を配列に格納したもの
   */
  morphplogicalAnalysis (text) {
    return this.mecab.wakachiSync(text.trim())
  }

  /**
   * 学習を行います。
   * @param {string} str 学習させるテキスト(multi-line allowed)
   */
  learn (str) {
    this.makeTriplet(this.morphplogicalAnalysis(str))
  }

  /**
   * 分かち書きをしたテキストを用いて rootTriplet を更新します。
   * @param {Array<Array<string>>} arr 分かち書きをしたテキスト(result of morphplogicalAnalysis)
   */
  makeTriplet (arr) {
    for (const array of arr) {
      if (array.length < 3) continue
      for (let i = 0; i < array.length - 2; i++) {
        const triplet = encodeTriplet(array.slice(i, i + 3))
        if (!this.rootTriplet[triplet]) {
          this.rootTriplet[triplet] = 1
        } else {
          this.rootTriplet[triplet]++
        }
      }
      let triplet = encodeTriplet([MarkovJa.BEGIN, array[0], array[1]])
      if (!this.rootTriplet[triplet]) {
        this.rootTriplet[triplet] = 1
      } else {
        this.rootTriplet[triplet] += 1
      }

      triplet = encodeTriplet([
        array[array.length - 2],
        array[array.length - 1],
        MarkovJa.END
      ])
      if (!this.rootTriplet[triplet]) {
        this.rootTriplet[triplet] = 1
      } else {
        this.rootTriplet[triplet] += 1
      }
    }
  }

  /**
   * データベースをエクスポートします。
   */
  exportDatabase () {
    return JSON.stringify(this.rootTriplet)
  }

  /**
   * マルコフ連鎖で文章を生成します。
   * @param {number} n 生成する文の数(非負整数に限る)
   */
  generate (n = 5) {
    const generatedLines = []
    for (let i = 0; i < n; i++) {
      const text = this.generateSentence()
      generatedLines.push(text)
    }
    return generatedLines
  }

  /**
   * マルコフ連鎖で文を生成します。
   */
  generateSentence () {
    const firstTriplet = this.getFirstTriplet()
    if (firstTriplet[1] === null) return ''
    const morphemes = [firstTriplet[1], firstTriplet[2]]

    while (morphemes[morphemes.length - 1] !== MarkovJa.END) {
      const prefix1 = morphemes[morphemes.length - 2]
      const prefix2 = morphemes[morphemes.length - 1]
      const triplet = this.getTriplet(prefix1, prefix2)
      morphemes.push(triplet[2])
    }
    const result = morphemes.slice(0, morphemes.length - 1).join('')
    return result
  }

  /**
   * 次に繋がる文章の要素を取得します。
   * @param {string} prefix1 単語
   * @param {string} prefix2 prefix1の次に繋がる単語
   * @returns {Triplet}
   */
  getTriplet (prefix1, prefix2) {
    const prefixes = [prefix1, prefix2]
    const chains = this.getChainFromDB(prefixes)
    const tmp = this.getProbableTriplet(chains)
    if (!tmp) {
      return [null, null, MarkovJa.END]
    }
    const triplet = decodeTriplet(Object.keys(tmp)[0])
    return [triplet[0], triplet[1], triplet[2]]
  }

  /**
   * 引数の単語にうまく接続できる単語の羅列をデータベースから取得します。
   * @param {Array<string>} prefixes それぞれがこの順に繋がる単語の列
   */
  getChainFromDB (prefixes) {
    const res = []
    if (prefixes.length === 1) {
      for (const kelem of Object.keys(this.rootTriplet)) {
        if (decodeTriplet(kelem)[0] === prefixes[0]) {
          res.push({ [kelem]: this.rootTriplet[kelem] })
        }
      }
    } else if (prefixes.length === 2) {
      for (const kelem of Object.keys(this.rootTriplet)) {
        const spl = decodeTriplet(kelem)
        if (spl[0] === prefixes[0] && spl[1] === prefixes[1]) {
          res.push({ [kelem]: this.rootTriplet[kelem] })
        }
      }
    }
    return res
  }

  /**
   * 与えられたチェーン(単語の繋がりの配列)から、確率的に一つだけ単語の繋がりを抽出します。
   * このとき、各要素が選ばれる確率は、学習データで頻度が高く出たものがより高いです。
   * @param {TripletCounts[]} chains 同じ単語から始まる単語の繋がりとその出現回数。
   * @returns {TripletCounts | undefined}
   */
  getProbableTriplet (chains) {
    const probability = []
    const iter = chains.entries()
    for (const elem of iter) {
      for (let j = 0; j < Object.values(elem[1])[0]; j++) {
        probability.push(elem[0])
      }
    }
    const chainIndex =
      probability[Math.floor(Math.random() * probability.length)]
    return chains[chainIndex]
  }

  /**
   * 文頭にふさわしい単語の繋がりをランダムに抽出します。(see getProbableTriplet)
   * @returns {Triplet}
   */
  getFirstTriplet () {
    const prefixes = [MarkovJa.BEGIN]
    const chains = this.getChainFromDB(prefixes)
    const triplet = this.getProbableTriplet(chains)
    if (!triplet) {
      return [null, null, MarkovJa.END]
    }

    const triplets = decodeTriplet(Object.keys(triplet)[0])
    return [triplets[0], triplets[1], triplets[2]]
  }

  /**
   * 与えられた文章に含まれる形態素を含むようなチェーンを削除します。
   * @param {string} str 消す形態素を含む文章
   */
  removeTriplets (str) {
    const sentences = this.morphplogicalAnalysis(str)
    sentences.forEach((sentence) => {
      sentence.forEach((morpheme) => {
        if (!morpheme) {
          return
        }
        for (const kelem of Object.keys(this.rootTriplet)) {
          const spl = decodeTriplet(kelem)
          if (spl.indexOf(morpheme) >= 0) {
            delete this.rootTriplet[kelem]
          }
        }
      })
    })
  }
}

module.exports = MarkovJa
