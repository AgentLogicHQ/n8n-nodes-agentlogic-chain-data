module.exports = {
  root: true,
  env: { es2021: true, node: true },
  parser: '@typescript-eslint/parser',
  parserOptions: { project: ['./tsconfig.json'], sourceType: 'module' },
  ignorePatterns: ['dist/**', 'node_modules/**', 'test/**', '.eslintrc.js'],
  overrides: [
    {
      files: ['credentials/**/*.ts'],
      plugins: ['eslint-plugin-n8n-nodes-base'],
      extends: ['plugin:n8n-nodes-base/credentials'],
      rules: {
        // The field IS camelCase; the rule's autofix mangles URL string
        // values, so it is disabled for this package.
        'n8n-nodes-base/cred-class-field-documentation-url-miscased': 'off',
      },
    },
    {
      files: ['nodes/**/*.ts'],
      plugins: ['eslint-plugin-n8n-nodes-base'],
      extends: ['plugin:n8n-nodes-base/nodes'],
      rules: {
        // In this node "token" means an ERC-20 token contract address,
        // a public value, not a secret; password masking would be wrong.
        'n8n-nodes-base/node-param-type-options-password-missing': 'off',
      },
    },
  ],
};
