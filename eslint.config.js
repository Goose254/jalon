import js from '@eslint/js'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import importPlugin from 'eslint-plugin-import'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const LOCAL_TYPE_MESSAGE =
  'Extraire ce type dans le types.ts du dossier (Props -> {Composant}Props, interface -> type).'

const LOCAL_TYPE_SELECTORS = [
  'Program > TSTypeAliasDeclaration',
  'Program > TSInterfaceDeclaration',
  'Program > ExportNamedDeclaration > TSTypeAliasDeclaration',
  'Program > ExportNamedDeclaration > TSInterfaceDeclaration',
].map((selector) => ({ selector, message: LOCAL_TYPE_MESSAGE }))

const DIV_SELECTOR = {
  selector: "JSXOpeningElement[name.name='div']",
  message: 'Utiliser <Box> de Mantine à la place de <div>.',
}

// Web : paquets, puis fichiers du projet (`@/...` et `@tests/...`) ; aucun chemin relatif.
const WEB_IMPORT_GROUPS = ['builtin', 'external', 'internal']

const WEB_IMPORT_PATH_GROUPS = [
  // Paquets `react` / `react-*` épinglés en tête du groupe external
  { pattern: 'react', group: 'external', position: 'before' },
  { pattern: 'react/**', group: 'external', position: 'before' },
  { pattern: 'react-*', group: 'external', position: 'before' },
  { pattern: 'react-*/**', group: 'external', position: 'before' },
  // Alias vers src/ et tests/, à ne pas confondre avec un paquet `@scope/...`
  { pattern: '@/**', group: 'internal' },
  { pattern: '@tests/**', group: 'internal' },
]

const RELATIVE_IMPORT_PATTERN = {
  group: ['.', '..', './*', '../*'],
  message: "Importer depuis src/ avec l'alias @/... plutôt qu'avec un chemin relatif.",
}

const MANTINE_BUTTON_PATH = {
  name: '@mantine/core',
  importNames: ['Button'],
  message: 'Utiliser PrimaryButton (filled), SecondaryButton (light) ou DefaultButton (autres).',
}

const PRISMA_MESSAGE =
  "Le client Prisma ne s'importe que depuis src/database/ ou un fichier *.repo.ts."

const MAX_LINES = ['error', { max: 300, skipBlankLines: true, skipComments: true }]

export default defineConfig([
  globalIgnores([
    '**/dist',
    '**/coverage',
    '**/node_modules',
    '**/playwright-report',
    '**/test-results',
    'apps/api/src/database/generated',
    '.ai',
    '.claude',
  ]),

  // ---------------------------------------------------------------------------
  // Tout le TypeScript : règles de base et règles avec types
  // ---------------------------------------------------------------------------
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      // `type` plutôt que `interface`
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      // `Type[]` plutôt que `Array<Type>`
      '@typescript-eslint/array-type': ['error', { default: 'array' }],
      // `const nom = () => {}` plutôt que `function nom() {}`
      'func-style': ['error', 'expression'],
      'prefer-arrow-callback': 'error',
      'import/no-duplicates': 'error',
    },
    plugins: {
      import: importPlugin,
    },
  },

  // ---------------------------------------------------------------------------
  // API et paquet partagé : imports de paquets, puis imports relatifs
  // ---------------------------------------------------------------------------
  {
    files: ['apps/api/**/*.ts', 'packages/shared/**/*.ts', 'packages/editor/**/*.ts'],
    rules: {
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', ['parent', 'sibling', 'index']],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: false },
        },
      ],
    },
  },
  {
    files: [
      'apps/api/src/**/*.ts',
      'packages/shared/src/**/*.ts',
      'packages/editor/src/**/*.ts',
      'apps/web/src/**/*.{ts,tsx}',
    ],
    rules: {
      'max-lines': MAX_LINES,
    },
  },
  {
    // Un import de type reste séparé de l'import de valeur : les métadonnées de décorateurs l'exigent.
    files: ['apps/api/**/*.ts'],
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports', prefer: 'type-imports' },
      ],
    },
  },

  {
    // Le client Prisma ne s'importe que depuis src/database/ et les fichiers *.repo.ts.
    files: ['apps/api/**/*.ts'],
    ignores: ['apps/api/src/database/**', 'apps/api/**/*.repo.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@prisma/client', '@prisma/client/*'], message: PRISMA_MESSAGE },
            {
              group: ['**/database/generated', '**/database/generated/**'],
              message: PRISMA_MESSAGE,
            },
          ],
        },
      ],
    },
  },

  // ---------------------------------------------------------------------------
  // Web : React, hooks, accessibilité et règles du front
  // ---------------------------------------------------------------------------
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactRefresh.configs.vite],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.flat.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // TypeScript fournit déjà le typage des props
      'react/prop-types': 'off',
      'react/self-closing-comp': 'error',
      'react/jsx-no-useless-fragment': 'error',
      'jsx-a11y/no-autofocus': ['error', { ignoreNonDOM: true }],
      'import/order': [
        'error',
        {
          groups: WEB_IMPORT_GROUPS,
          pathGroups: WEB_IMPORT_PATH_GROUPS,
          pathGroupsExcludedImportTypes: [],
          distinctGroup: false,
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: false },
        },
      ],
      'no-restricted-imports': [
        'error',
        { paths: [MANTINE_BUTTON_PATH], patterns: [RELATIVE_IMPORT_PATTERN] },
      ],
    },
  },
  {
    // Modules de constantes : le plugin react-refresh y voit à tort des composants.
    files: [
      '**/enums.{ts,tsx}',
      '**/*.enums.{ts,tsx}',
      '**/constants.{ts,tsx}',
      '**/*.constants.{ts,tsx}',
    ],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // Typage explicite des fonctions et des paramètres dans le code de l'application
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
          allowExpressions: false,
          allowTypedFunctionExpressions: false,
          allowHigherOrderFunctions: false,
        },
      ],
      '@typescript-eslint/typedef': ['error', { arrowParameter: true }],
    },
  },
  {
    // Les wrappers du projet encapsulent le Button Mantine brut que le thème configure.
    files: ['apps/web/src/components/ui/atoms/buttons/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [RELATIVE_IMPORT_PATTERN] }],
    },
  },
  {
    // Un composant ne déclare aucun type (il va dans types.ts) ; aucun texte d'interface en dur.
    files: ['apps/web/src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...LOCAL_TYPE_SELECTORS, DIV_SELECTOR],
      'react/jsx-no-literals': 'error',
    },
  },

  eslintConfigPrettier,
])
