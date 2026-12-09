import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      // The gRPC loader and Playwright surfaces are untyped in a few places.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
