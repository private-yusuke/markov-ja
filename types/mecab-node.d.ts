declare module 'mecab-node' {
  class MeCab {
    command: string
    commandOptions: string | null
    wakachiSync (text: string): string[][]
  }

  export = MeCab
}
