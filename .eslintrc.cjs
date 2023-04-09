module.exports = {
  env: {
    commonjs: true,
    es2021: true,
    node: true,
    mocha: true,
  },
  globals: {
    FormData: 'readonly',
  },
  extends: [
    'eslint:recommended',
    'airbnb',
  ],
  parserOptions: {
    ecmaVersion: 13,
  },
  rules: {
    'max-classes-per-file': 'off',
    'import/extensions': ['error', 'ignorePackages'],
    'no-plusplus': ['error', { allowForLoopAfterthoughts: true }],
    'no-param-reassign': ['error', { props: false }],
  },
};
