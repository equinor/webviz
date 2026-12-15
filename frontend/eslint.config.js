import eslintCore from "@eslint/js";
import reactPlugin from "@eslint-react/eslint-plugin";
import pluginQuery from "@tanstack/eslint-plugin-query";
import { defineConfig } from "eslint/config";
import configPrettier from "eslint-config-prettier";
import * as importPlugin from "eslint-plugin-import-x";
import globals from "globals";
import eslintTypescript from "typescript-eslint";

const LODASH_CHAIN_IMPORT_RESTRICTION = {
    name: "lodash-es",
    importNames: ["chain"],
    message:
        "`lodash-es` is meant to be tree-shaken, therefore importing `chain` from lodash-es causes issues in production. Do not import `chain` from lodash-es",
};

const JOTAI_TANSTACK_QUERY_IMPORT_RESTRICTION = {
    name: "jotai-tanstack-query",
    message:
        "Use `atomWithQuery`/`atomWithQueries` from `@framework/utils/atomUtils`: their results carry the query key and label, e.g. for `useLogQueries`.",
};

export default defineConfig(
    // Plugins --------------------------------------------------------------------------
    eslintCore.configs.recommended,
    eslintTypescript.configs.recommended,
    reactPlugin.configs["recommended-typescript"],
    importPlugin.flatConfigs.recommended,
    pluginQuery.configs["flat/recommended"],
    // Configure typescript resolver
    // ! Make sure "eslint-import-resolver-typescript" is installed
    {
        settings: {
            "import-x/resolver": {
                // always try to resolve types under `<root>@types` directory even it doesn't contain any source code, like `@types/unist`
                typescript: { alwaysTryTypes: true },
            },
        },
    },

    // Specify react version (stops a warning when running lint)
    { settings: { react: { version: "detect" } } },
    // Make import plugin work with typescript files
    {
        files: ["**/*.{ts,tsx}"],
        extends: [importPlugin.flatConfigs.recommended, importPlugin.flatConfigs.typescript],
    },

    // ! Make sure prettier is *after* other plugins, so it can override
    configPrettier,

    { ignores: ["scripts/", "playwright/", "coverage/", "dist/"] },

    // Other configs  -------------------------------------------------------------------
    {
        languageOptions: {
            sourceType: "module",
            ecmaVersion: 8,
            parser: eslintTypescript.parser,
            globals: { ...globals.browser, ...globals.es2021, ...globals.node },
        },
    },
    // Custom rules ---------------------------------------------------------------------
    {
        // generate-api will use the project linter config. However, the generated code occasionally uses bare-bones ts-comments, so we need to relax the rule a bit for this folder specifically
        files: ["src/api/**"],
        rules: { "@typescript-eslint/ban-ts-comment": "off" },
    },
    {
        // Lodash-es exposes the "chain" utility in its typing, but the function will fail due to tree-shaking in production. This rule config should flag any use of chain as an error.
        // jotai-tanstack-query is wrapped by the framework, so query results carry their key and label
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    paths: [LODASH_CHAIN_IMPORT_RESTRICTION, JOTAI_TANSTACK_QUERY_IMPORT_RESTRICTION],
                },
            ],
            "no-restricted-syntax": [
                "error",
                {
                    selector: "MemberExpression[object.name='_'][property.name='chain']",
                    message:
                        "`lodash-es` is meant to be tree-shaken, therefore `_.chain` causes issues in production. Do not use `_.chain`",
                },
                {
                    selector: "CallExpression[callee.name='_']",
                    message:
                        "`lodash-es` is meant to be tree-shaken, therefore `_(value)` is equivalent of using `_.chain` which causes issues in production. Do not use `_.chain`",
                },
            ],
        },
    },
    {
        // The framework's wrapper of jotai-tanstack-query, and the query client hydration, use it directly
        files: [
            "src/framework/utils/atomUtils.ts",
            "src/framework/internal/components/HydrateQueryClientAtom/hydrateQueryClientAtom.tsx",
        ],
        rules: {
            "no-restricted-imports": ["error", { paths: [LODASH_CHAIN_IMPORT_RESTRICTION] }],
        },
    },
    {
        rules: {
            "@typescript-eslint/no-unused-expressions": ["warn", { allowShortCircuit: true, allowTernary: true }], // Allow some useful "unused" expressions, such as `foo && foo()`
            "@typescript-eslint/consistent-type-imports": "warn",
            "@typescript-eslint/no-explicit-any": "off",
            "no-console": ["error", { allow: ["debug", "info", "warn", "error"] }],
            "import-x/no-named-as-default-member": "off", // Conflicts with us requiring always using the react default
            "import-x/order": [
                "warn",
                {
                    groups: [
                        "builtin", // Node.js builtins: fs, path, etc.
                        "external", // Packages from node_modules
                        "internal", // Aliased paths (e.g. @, @core)
                        "parent", // ../
                        "sibling", // ./file
                        "index", // ./index
                    ],
                    pathGroups: [
                        { pattern: "react", group: "external", position: "before" },
                        { pattern: "@core/**", group: "internal", position: "before" },
                        { pattern: "@components/**", group: "internal", position: "before" },
                        { pattern: "@shared-types/**", group: "internal", position: "before" },

                        { pattern: "@assets/**", group: "internal", position: "before" },
                        { pattern: "@docs/**", group: "internal", position: "after" },
                        { pattern: "@/**", group: "internal" }, // fallback for anything else under @
                    ],
                    pathGroupsExcludedImportTypes: ["react"],
                    alphabetize: { order: "asc", caseInsensitive: true },
                    "newlines-between": "always",
                },
            ],
        },
    },

    // Playwright test fixtures use conventions that trip up React/lint rules ------------
    {
        files: ["tests/e2e/**/*.ts"],
        rules: {
            // Playwright's `use` fixture callback is not a React hook.
            "@eslint-react/rules-of-hooks": "off",
            // Fixtures that don't consume other fixtures use `async ({}, use) => {}`.
            "no-empty-pattern": "off",
            // Allow `_`-prefixed fixture dependencies that are requested only for setup ordering.
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
        },
    },
);
