import importX from 'eslint-plugin-import-x'
import { defaultFilePatterns, neostandard } from 'neostandard'

export default [
  ...neostandard({ ts: true }),
  {
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' }
  },
  {
    files: defaultFilePatterns.all,
    plugins: { 'import-x': importX },
    rules: {
      // Keep Standard's import checks and the rules relaxed by neostandard.
      'import-x/export': 'error',
      'import-x/first': 'error',
      'import-x/no-absolute-path': ['error', { commonjs: true, esmodule: true }],
      'import-x/no-duplicates': 'error',
      'import-x/no-named-default': 'error',
      'import-x/no-webpack-loader-syntax': 'error',
      '@stylistic/comma-dangle': ['error', 'never'],
      '@stylistic/no-multi-spaces': ['error', { ignoreEOLComments: false }],
      'dot-notation': 'error',
      'n/no-deprecated-api': 'error',
      'n/no-missing-require': 'error',
      'n/no-extraneous-require': 'error',
      'promise/catch-or-return': 'error'
    }
  }
]
