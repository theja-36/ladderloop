# Third-Party Notices

lol is based on Reactive Resume (MIT, Copyright (c) 2026 Amruth Pillai). The full license text is in `LICENSE` and `third_party/reactive-resume/LICENSE`.

The list below was generated on 2026-11-17 with `pnpm -r licenses list --prod --json` from the dependency tree locked in `pnpm-lock.yaml`. It covers production dependencies only. **It is a summary, not the full notice bundle:** the license texts themselves must be collected from each package and shipped with distributed builds before launch (tracked in `docs/progress.md`).

## Licenses needing specific handling

- `@img/sharp-libvips-*`: LGPL-3.0-or-later. A dynamically loaded native library used unmodified through `sharp`. Ship the notice and do not statically link a modified copy.
- `@resvg/resvg-wasm`, `lightningcss`: MPL-2.0. File-level copyleft applies only to modified MPL files.
- `@fontsource*` fonts: OFL-1.1. Keep the license with the font files.
- `node-forge`: dual BSD-3-Clause OR GPL-2.0. This project elects **BSD-3-Clause**.
- `caniuse-lite`: CC-BY-4.0. Attribution only.

## Production dependencies

1362 packages.

| Package | Version(s) | License |
|---|---|---|
| `2g` | 1.0.1 | MIT |
| `@ai-sdk/anthropic` | 4.0.104 | Apache-2.0 |
| `@ai-sdk/cerebras` | 3.0.92 | Apache-2.0 |
| `@ai-sdk/cohere` | 4.0.83 | Apache-2.0 |
| `@ai-sdk/deepseek` | 3.0.86 | Apache-2.0 |
| `@ai-sdk/fireworks` | 3.0.95 | Apache-2.0 |
| `@ai-sdk/gateway` | 4.0.145 | Apache-2.0 |
| `@ai-sdk/google` | 4.0.120 | Apache-2.0 |
| `@ai-sdk/groq` | 4.0.83 | Apache-2.0 |
| `@ai-sdk/mcp` | 2.0.99 | Apache-2.0 |
| `@ai-sdk/mistral` | 4.0.86 | Apache-2.0 |
| `@ai-sdk/openai` | 4.0.117 | Apache-2.0 |
| `@ai-sdk/openai-compatible` | 3.0.92 | Apache-2.0 |
| `@ai-sdk/perplexity` | 5.0.34 | Apache-2.0 |
| `@ai-sdk/provider` | 4.0.38 | Apache-2.0 |
| `@ai-sdk/provider-utils` | 5.0.81 | Apache-2.0 |
| `@ai-sdk/react` | 4.0.176 | Apache-2.0 |
| `@ai-sdk/togetherai` | 3.0.93 | Apache-2.0 |
| `@ai-sdk/xai` | 5.0.45 | Apache-2.0 |
| `@asamuzakjp/css-color` | 3.2.0 | MIT |
| `@aws-sdk/checksums` | 3.1002.5 | Apache-2.0 |
| `@aws-sdk/client-s3` | 3.1168.0 | Apache-2.0 |
| `@aws-sdk/core` | 3.981.0 | Apache-2.0 |
| `@aws-sdk/credential-provider-env` | 3.972.84 | Apache-2.0 |
| `@aws-sdk/credential-provider-http` | 3.972.86 | Apache-2.0 |
| `@aws-sdk/credential-provider-ini` | 3.973.30 | Apache-2.0 |
| `@aws-sdk/credential-provider-login` | 3.972.92 | Apache-2.0 |
| `@aws-sdk/credential-provider-node` | 3.972.97 | Apache-2.0 |
| `@aws-sdk/credential-provider-process` | 3.972.84 | Apache-2.0 |
| `@aws-sdk/credential-provider-sso` | 3.973.28 | Apache-2.0 |
| `@aws-sdk/credential-provider-web-identity` | 3.972.90 | Apache-2.0 |
| `@aws-sdk/middleware-sdk-s3` | 3.972.89 | Apache-2.0 |
| `@aws-sdk/nested-clients` | 3.998.3 | Apache-2.0 |
| `@aws-sdk/signature-v4-multi-region` | 3.996.52 | Apache-2.0 |
| `@aws-sdk/token-providers` | 3.1166.0 | Apache-2.0 |
| `@aws-sdk/types` | 3.975.1 | Apache-2.0 |
| `@aws-sdk/xml-builder` | 3.972.43 | Apache-2.0 |
| `@aws/lambda-invoke-store` | 0.3.0 | Apache-2.0 |
| `@babel/code-frame` | 7.29.7 | MIT |
| `@babel/compat-data` | 7.29.7 | MIT |
| `@babel/core` | 7.29.13 | MIT |
| `@babel/generator` | 7.29.14 | MIT |
| `@babel/helper-annotate-as-pure` | 7.29.7 | MIT |
| `@babel/helper-compilation-targets` | 7.29.13 | MIT |
| `@babel/helper-create-class-features-plugin` | 7.29.13 | MIT |
| `@babel/helper-create-regexp-features-plugin` | 7.29.14 | MIT |
| `@babel/helper-define-polyfill-provider` | 0.6.8 | MIT |
| `@babel/helper-globals` | 7.29.7 | MIT |
| `@babel/helper-member-expression-to-functions` | 7.29.14 | MIT |
| `@babel/helper-module-imports` | 7.29.7 | MIT |
| `@babel/helper-module-transforms` | 7.29.14 | MIT |
| `@babel/helper-optimise-call-expression` | 7.29.7 | MIT |
| `@babel/helper-plugin-utils` | 7.29.7 | MIT |
| `@babel/helper-remap-async-to-generator` | 7.29.7 | MIT |
| `@babel/helper-replace-supers` | 7.29.7 | MIT |
| `@babel/helper-skip-transparent-expression-wrappers` | 7.29.13 | MIT |
| `@babel/helper-string-parser` | 7.29.14 | MIT |
| `@babel/helper-validator-identifier` | 7.29.7 | MIT |
| `@babel/helper-validator-option` | 7.29.7 | MIT |
| `@babel/helper-wrap-function` | 7.29.14 | MIT |
| `@babel/helpers` | 7.29.14 | MIT |
| `@babel/parser` | 7.29.2, 7.29.14 | MIT |
| `@babel/plugin-proposal-decorators` | 7.29.7 | MIT |
| `@babel/plugin-proposal-export-default-from` | 7.29.7 | MIT |
| `@babel/plugin-syntax-async-generators` | 7.8.4 | MIT |
| `@babel/plugin-syntax-bigint` | 7.8.3 | MIT |
| `@babel/plugin-syntax-class-properties` | 7.12.13 | MIT |
| `@babel/plugin-syntax-class-static-block` | 7.14.5 | MIT |
| `@babel/plugin-syntax-decorators` | 7.29.7 | MIT |
| `@babel/plugin-syntax-dynamic-import` | 7.8.3 | MIT |
| `@babel/plugin-syntax-export-default-from` | 7.29.7 | MIT |
| `@babel/plugin-syntax-flow` | 7.29.7 | MIT |
| `@babel/plugin-syntax-import-attributes` | 7.29.7 | MIT |
| `@babel/plugin-syntax-import-meta` | 7.10.4 | MIT |
| `@babel/plugin-syntax-json-strings` | 7.8.3 | MIT |
| `@babel/plugin-syntax-jsx` | 7.29.7 | MIT |
| `@babel/plugin-syntax-logical-assignment-operators` | 7.10.4 | MIT |
| `@babel/plugin-syntax-nullish-coalescing-operator` | 7.8.3 | MIT |
| `@babel/plugin-syntax-numeric-separator` | 7.10.4 | MIT |
| `@babel/plugin-syntax-object-rest-spread` | 7.8.3 | MIT |
| `@babel/plugin-syntax-optional-catch-binding` | 7.8.3 | MIT |
| `@babel/plugin-syntax-optional-chaining` | 7.8.3 | MIT |
| `@babel/plugin-syntax-private-property-in-object` | 7.14.5 | MIT |
| `@babel/plugin-syntax-top-level-await` | 7.14.5 | MIT |
| `@babel/plugin-syntax-typescript` | 7.29.7 | MIT |
| `@babel/plugin-transform-arrow-functions` | 7.29.7 | MIT |
| `@babel/plugin-transform-async-generator-functions` | 7.29.7 | MIT |
| `@babel/plugin-transform-async-to-generator` | 7.29.7 | MIT |
| `@babel/plugin-transform-block-scoping` | 7.29.13 | MIT |
| `@babel/plugin-transform-class-properties` | 7.29.7 | MIT |
| `@babel/plugin-transform-class-static-block` | 7.29.14 | MIT |
| `@babel/plugin-transform-classes` | 7.29.11 | MIT |
| `@babel/plugin-transform-destructuring` | 7.29.13 | MIT |
| `@babel/plugin-transform-export-namespace-from` | 7.29.7 | MIT |
| `@babel/plugin-transform-flow-strip-types` | 7.29.7 | MIT |
| `@babel/plugin-transform-for-of` | 7.29.13 | MIT |
| `@babel/plugin-transform-logical-assignment-operators` | 7.29.7 | MIT |
| `@babel/plugin-transform-modules-commonjs` | 7.29.14 | MIT |
| `@babel/plugin-transform-named-capturing-groups-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-nullish-coalescing-operator` | 7.29.7 | MIT |
| `@babel/plugin-transform-object-rest-spread` | 7.29.7 | MIT |
| `@babel/plugin-transform-optional-catch-binding` | 7.29.7 | MIT |
| `@babel/plugin-transform-optional-chaining` | 7.29.7 | MIT |
| `@babel/plugin-transform-parameters` | 7.29.7 | MIT |
| `@babel/plugin-transform-private-methods` | 7.29.7 | MIT |
| `@babel/plugin-transform-private-property-in-object` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-display-name` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx-development` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx-self` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx-source` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-pure-annotations` | 7.29.7 | MIT |
| `@babel/plugin-transform-regenerator` | 7.29.8 | MIT |
| `@babel/plugin-transform-runtime` | 7.29.7 | MIT |
| `@babel/plugin-transform-shorthand-properties` | 7.29.7 | MIT |
| `@babel/plugin-transform-template-literals` | 7.29.7 | MIT |
| `@babel/plugin-transform-typescript` | 7.29.9 | MIT |
| `@babel/plugin-transform-unicode-regex` | 7.29.7 | MIT |
| `@babel/preset-typescript` | 7.29.7 | MIT |
| `@babel/runtime` | 7.29.14, 8.1.2 | MIT |
| `@babel/template` | 7.29.7 | MIT |
| `@babel/traverse` | 7.29.0, 7.29.14 | MIT |
| `@babel/types` | 7.29.14 | MIT |
| `@base-ui/react` | 1.9.0 | MIT |
| `@base-ui/utils` | 0.5.0 | MIT |
| `@bcoe/v8-coverage` | 0.2.3 | MIT |
| `@better-auth/api-key` | 1.7.23 | MIT |
| `@better-auth/core` | 1.7.23 | MIT |
| `@better-auth/drizzle-adapter` | 1.7.23 | MIT |
| `@better-auth/infra` | 0.4.30 | MIT |
| `@better-auth/kysely-adapter` | 1.7.23 | MIT |
| `@better-auth/memory-adapter` | 1.7.23 | MIT |
| `@better-auth/mongo-adapter` | 1.7.23 | MIT |
| `@better-auth/oauth-provider` | 1.7.23 | MIT |
| `@better-auth/passkey` | 1.7.23 | MIT |
| `@better-auth/prisma-adapter` | 1.7.23 | MIT |
| `@better-auth/telemetry` | 1.7.23 | MIT |
| `@better-auth/utils` | 0.5.1 | MIT |
| `@better-fetch/fetch` | 1.3.2, 1.3.3 | MIT |
| `@blazediff/core` | 1.10.0 | MIT |
| `@bramus/specificity` | 2.4.3 | MIT |
| `@cloudflare/workers-types` | 5.20261113.1 | MIT OR Apache-2.0 |
| `@codemirror/autocomplete` | 6.20.4 | MIT |
| `@codemirror/commands` | 6.11.1 | MIT |
| `@codemirror/lang-css` | 6.3.1 | MIT |
| `@codemirror/language` | 6.13.1 | MIT |
| `@codemirror/search` | 6.7.2 | MIT |
| `@codemirror/state` | 6.7.6 | MIT |
| `@codemirror/streamparser` | 6.0.0 | MIT |
| `@codemirror/view` | 6.43.15 | MIT |
| `@csstools/color-helpers` | 5.1.0 | MIT-0 |
| `@csstools/css-calc` | 2.1.4 | MIT |
| `@csstools/css-color-parser` | 3.1.0 | MIT |
| `@csstools/css-parser-algorithms` | 3.0.5 | MIT |
| `@csstools/css-tokenizer` | 3.0.4 | MIT |
| `@dnd-kit/accessibility` | 3.1.1 | MIT |
| `@dnd-kit/core` | 6.3.1 | MIT |
| `@dnd-kit/sortable` | 10.0.0 | MIT |
| `@dnd-kit/utilities` | 3.2.2 | MIT |
| `@dotenvx/dotenvx` | 1.75.1 | BSD-3-Clause |
| `@dotenvx/primitives` | 0.8.0 | BSD-3-Clause |
| `@drizzle-team/brocli` | 0.12.1 | Apache-2.0 |
| `@esbuild/darwin-arm64` | 0.28.2 | MIT |
| `@expo/cli` | 58.1.20 | MIT |
| `@expo/code-signing-certificates` | 0.0.7 | MIT |
| `@expo/config` | 58.0.12 | MIT |
| `@expo/config-plugins` | 58.0.13 | MIT |
| `@expo/config-types` | 58.0.3 | MIT |
| `@expo/devcert` | 1.2.2 | MIT |
| `@expo/devtools` | 58.0.2 | MIT |
| `@expo/dom-webview` | 58.0.2 | MIT |
| `@expo/env` | 2.6.0 | MIT |
| `@expo/fingerprint` | 0.21.10 | MIT |
| `@expo/image-utils` | 0.8.17, 0.12.7 | MIT |
| `@expo/inline-modules` | 0.2.10 | MIT |
| `@expo/json-file` | 11.2.1 | MIT |
| `@expo/local-build-cache-provider` | 58.0.12 | MIT |
| `@expo/log-box` | 58.0.15 | MIT |
| `@expo/log-box-utils` | 58.0.2 | MIT |
| `@expo/metro` | 58.0.0 | MIT |
| `@expo/metro-config` | 58.0.22 | MIT |
| `@expo/metro-file-map` | 58.0.6 | MIT |
| `@expo/metro-runtime` | 58.0.17 | MIT |
| `@expo/osascript` | 2.8.1 | MIT |
| `@expo/package-manager` | 1.14.2 | MIT |
| `@expo/platforms` | 58.0.1 | MIT |
| `@expo/plist` | 0.10.2 | MIT |
| `@expo/prebuild-config` | 58.0.20 | MIT |
| `@expo/require-utils` | 55.0.8, 58.0.6 | MIT |
| `@expo/router-server` | 58.0.22 | MIT |
| `@expo/schema-utils` | 58.0.3 | MIT |
| `@expo/sdk-runtime-versions` | 1.0.1 | MIT |
| `@expo/spawn-async` | 1.8.0 | MIT |
| `@expo/sudo-prompt` | 9.3.2 | MIT |
| `@expo/ws-tunnel` | 2.0.1 | MIT |
| `@expo/xcpretty` | 4.4.7 | MIT |
| `@floating-ui/core` | 1.8.0 | MIT |
| `@floating-ui/dom` | 1.8.0 | MIT |
| `@floating-ui/react-dom` | 2.1.9 | MIT |
| `@floating-ui/utils` | 0.2.12 | MIT |
| `@fontsource-variable/figtree` | 5.3.0 | OFL-1.1 ⚠︎ |
| `@fontsource-variable/geist-mono` | 5.3.0 | OFL-1.1 ⚠︎ |
| `@fontsource/instrument-serif` | 5.3.0 | OFL-1.1 ⚠︎ |
| `@formatjs/bigdecimal` | 0.2.10 | MIT |
| `@formatjs/fast-memoize` | 3.1.7 | MIT |
| `@formatjs/intl-displaynames` | 8.0.3 | MIT |
| `@formatjs/intl-getcanonicallocales` | 3.3.1 | MIT |
| `@formatjs/intl-locale` | 5.4.3 | MIT |
| `@formatjs/intl-localematcher` | 0.10.1 | MIT |
| `@formatjs/intl-pluralrules` | 7.0.4 | MIT |
| `@formatjs/intl-relativetimeformat` | 13.0.3 | MIT |
| `@formatjs/intl-supportedvaluesof` | 3.0.1 | MIT |
| `@formepdf/core` | 0.31.0 | MIT |
| `@formepdf/react` | 0.31.0 | MIT |
| `@formepdf/shared` | 0.31.0 | MIT |
| `@hexagon/base64` | 1.1.28 | MIT |
| `@hono/node-server` | 2.1.8 | MIT |
| `@img/colour` | 1.1.0 | MIT |
| `@img/sharp-darwin-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later ⚠︎ |
| `@ioredis/commands` | 2.0.0 | MIT |
| `@isaacs/cliui` | 8.0.2 | ISC |
| `@isaacs/nonrecursive-glob-match` | 1.1.0 | BlueOak-1.0.0 |
| `@isaacs/ttlcache` | 1.4.1 | ISC |
| `@istanbuljs/load-nyc-config` | 1.1.0 | ISC |
| `@istanbuljs/schema` | 0.1.6 | MIT |
| `@jest/console` | 30.5.2 | MIT |
| `@jest/core` | 30.5.2 | MIT |
| `@jest/diff-sequences` | 30.5.0 | MIT |
| `@jest/environment` | 30.5.2 | MIT |
| `@jest/expect` | 30.5.2 | MIT |
| `@jest/expect-utils` | 30.5.2 | MIT |
| `@jest/fake-timers` | 30.5.2 | MIT |
| `@jest/get-type` | 30.5.0 | MIT |
| `@jest/globals` | 30.5.2 | MIT |
| `@jest/pattern` | 30.5.0 | MIT |
| `@jest/reporters` | 30.5.2 | MIT |
| `@jest/schemas` | 29.6.3, 30.5.0 | MIT |
| `@jest/snapshot-utils` | 30.5.1 | MIT |
| `@jest/source-map` | 30.5.2 | MIT |
| `@jest/test-result` | 30.5.2 | MIT |
| `@jest/test-sequencer` | 30.5.2 | MIT |
| `@jest/transform` | 30.5.2 | MIT |
| `@jest/types` | 29.6.3, 30.5.1 | MIT |
| `@jridgewell/gen-mapping` | 0.3.13 | MIT |
| `@jridgewell/remapping` | 2.3.5 | MIT |
| `@jridgewell/resolve-uri` | 3.1.3 | MIT |
| `@jridgewell/source-map` | 0.3.11 | MIT |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT |
| `@js-temporal/polyfill` | 0.5.1 | ISC |
| `@levischuck/tiny-cbor` | 0.2.11 | MIT |
| `@lezer/common` | 1.5.5 | MIT |
| `@lezer/css` | 1.3.9 | MIT |
| `@lezer/highlight` | 1.2.5 | MIT |
| `@lezer/lr` | 1.4.12 | MIT |
| `@lingui/babel-plugin-lingui-macro` | 6.12.0 | MIT |
| `@lingui/conf` | 6.12.0 | MIT |
| `@lingui/core` | 6.12.0 | MIT |
| `@lingui/message-utils` | 6.12.0 | MIT |
| `@lingui/react` | 6.12.0 | MIT |
| `@marijn/find-cluster-break` | 1.0.4 | MIT |
| `@messageformat/date-skeleton` | 1.1.0 | MIT |
| `@messageformat/parser` | 5.2.0 | MIT |
| `@modelcontextprotocol/core` | 2.4.0 | Apache-2.0 |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT |
| `@modelcontextprotocol/server` | 2.4.0 | Apache-2.0 |
| `@napi-rs/canvas` | 1.1.1 | MIT |
| `@napi-rs/canvas-darwin-arm64` | 1.1.1 | MIT |
| `@noble/ciphers` | 2.4.0 | MIT |
| `@noble/hashes` | 2.4.0 | MIT |
| `@nodelib/fs.scandir` | 2.1.5 | MIT |
| `@nodelib/fs.stat` | 2.0.5 | MIT |
| `@nodelib/fs.walk` | 1.2.8 | MIT |
| `@noxcturnal/noxcturnal-darwin-arm64` | 0.1.13 | MIT |
| `@orpc/client` | 1.16.2 | MIT |
| `@orpc/contract` | 1.16.2 | MIT |
| `@orpc/experimental-ratelimit` | 1.16.2 | MIT |
| `@orpc/interop` | 1.16.2 | MIT |
| `@orpc/json-schema` | 1.16.2 | MIT |
| `@orpc/openapi` | 1.16.2 | MIT |
| `@orpc/openapi-client` | 1.16.2 | MIT |
| `@orpc/server` | 1.16.2 | MIT |
| `@orpc/shared` | 1.16.2 | MIT |
| `@orpc/standard-server` | 1.16.2 | MIT |
| `@orpc/standard-server-aws-lambda` | 1.16.2 | MIT |
| `@orpc/standard-server-fastify` | 1.16.2 | MIT |
| `@orpc/standard-server-fetch` | 1.16.2 | MIT |
| `@orpc/standard-server-node` | 1.16.2 | MIT |
| `@orpc/standard-server-peer` | 1.16.2 | MIT |
| `@orpc/tanstack-query` | 1.16.2 | MIT |
| `@orpc/zod` | 1.16.2 | MIT |
| `@oxc-project/runtime` | 0.158.0 | MIT |
| `@oxc-project/types` | 0.154.0, 0.158.0 | MIT |
| `@parcel/watcher` | 2.6.0 | MIT |
| `@parcel/watcher-darwin-arm64` | 2.6.0 | MIT |
| `@pdf-lib/standard-fonts` | 1.0.0 | MIT |
| `@pdf-lib/upng` | 1.0.1 | MIT |
| `@peculiar/asn1-android` | 2.11.1 | MIT |
| `@peculiar/asn1-cms` | 2.11.1 | MIT |
| `@peculiar/asn1-csr` | 2.11.1 | MIT |
| `@peculiar/asn1-ecc` | 2.11.1 | MIT |
| `@peculiar/asn1-pfx` | 2.11.1 | MIT |
| `@peculiar/asn1-pkcs8` | 2.11.1 | MIT |
| `@peculiar/asn1-pkcs9` | 2.11.1 | MIT |
| `@peculiar/asn1-rsa` | 2.11.1 | MIT |
| `@peculiar/asn1-schema` | 2.11.1 | MIT |
| `@peculiar/asn1-x509` | 2.11.1 | MIT |
| `@peculiar/asn1-x509-attr` | 2.11.1 | MIT |
| `@peculiar/utils` | 2.0.3 | MIT |
| `@peculiar/x509` | 1.14.3 | MIT |
| `@phosphor-icons/react` | 2.1.10 | MIT |
| `@phosphor-icons/web` | 2.1.2 | MIT |
| `@pkgjs/parseargs` | 0.11.0 | MIT |
| `@pkgr/core` | 0.3.6 | MIT |
| `@polka/url` | 1.0.0-next.29 | MIT |
| `@radix-ui/primitive` | 1.2.0 | MIT |
| `@radix-ui/react-collection` | 1.2.0 | MIT |
| `@radix-ui/react-compose-refs` | 1.1.5 | MIT |
| `@radix-ui/react-context` | 1.3.0 | MIT |
| `@radix-ui/react-dialog` | 1.3.1 | MIT |
| `@radix-ui/react-direction` | 1.2.0 | MIT |
| `@radix-ui/react-dismissable-layer` | 1.2.1 | MIT |
| `@radix-ui/react-focus-guards` | 1.2.0 | MIT |
| `@radix-ui/react-focus-scope` | 1.3.1 | MIT |
| `@radix-ui/react-id` | 1.1.4 | MIT |
| `@radix-ui/react-portal` | 1.2.0 | MIT |
| `@radix-ui/react-presence` | 1.1.11 | MIT |
| `@radix-ui/react-primitive` | 2.2.0 | MIT |
| `@radix-ui/react-roving-focus` | 1.2.1 | MIT |
| `@radix-ui/react-slot` | 1.5.0 | MIT |
| `@radix-ui/react-tabs` | 1.2.1 | MIT |
| `@radix-ui/react-use-callback-ref` | 1.1.5 | MIT |
| `@radix-ui/react-use-controllable-state` | 1.3.0 | MIT |
| `@radix-ui/react-use-effect-event` | 0.0.5 | MIT |
| `@radix-ui/react-use-is-hydrated` | 0.1.3 | MIT |
| `@radix-ui/react-use-layout-effect` | 1.1.4 | MIT |
| `@react-email/render` | 2.3.1 | MIT |
| `@react-native-community/datetimepicker` | 9.3.0 | MIT |
| `@react-native-masked-view/masked-view` | 0.3.2 | MIT |
| `@react-native/asset-utils` | 0.88.1 | MIT |
| `@react-native/babel-plugin-codegen` | 0.88.1 | MIT |
| `@react-native/babel-preset` | 0.88.1 | MIT |
| `@react-native/codegen` | 0.88.1 | MIT |
| `@react-native/community-cli-plugin` | 0.88.1 | MIT |
| `@react-native/debugger-frontend` | 0.88.1 | BSD-3-Clause |
| `@react-native/debugger-shell` | 0.88.1 | MIT |
| `@react-native/dev-middleware` | 0.88.1 | MIT |
| `@react-native/gradle-plugin` | 0.88.1 | MIT |
| `@react-native/js-polyfills` | 0.88.1 | MIT |
| `@react-native/metro-babel-transformer` | 0.88.1 | MIT |
| `@react-native/metro-config` | 0.88.1 | MIT |
| `@react-native/normalize-colors` | 0.88.1 | MIT |
| `@react-native/virtualized-lists` | 0.88.1 | MIT |
| `@resvg/resvg-wasm` | 2.6.2 | MPL-2.0 ⚠︎ |
| `@sec-ant/readable-stream` | 0.4.1 | MIT |
| `@selderee/plugin-htmlparser2` | 0.12.0 | MIT |
| `@shadcn/react` | 0.3.1 | MIT |
| `@shadcn/registry` | 0.2.1 | MIT |
| `@simplewebauthn/browser` | 13.3.0 | MIT |
| `@simplewebauthn/server` | 13.3.3 | MIT |
| `@sinclair/typebox` | 0.27.12, 0.34.52 | MIT |
| `@sindresorhus/merge-streams` | 4.0.0 | MIT |
| `@sindresorhus/slugify` | 4.0.1 | MIT |
| `@sindresorhus/transliterate` | 3.0.0 | MIT |
| `@sinonjs/commons` | 3.0.1 | BSD-3-Clause |
| `@sinonjs/fake-timers` | 15.4.0 | BSD-3-Clause |
| `@smithy/core` | 3.40.0 | Apache-2.0 |
| `@smithy/credential-provider-imds` | 4.5.2 | Apache-2.0 |
| `@smithy/fetch-http-handler` | 5.8.1 | Apache-2.0 |
| `@smithy/node-http-handler` | 4.14.2 | Apache-2.0 |
| `@smithy/signature-v4` | 5.7.5 | Apache-2.0 |
| `@smithy/types` | 4.20.0 | Apache-2.0 |
| `@socket.io/component-emitter` | 3.1.2 | MIT |
| `@standard-schema/spec` | 1.1.0 | MIT |
| `@t3-oss/env-core` | 0.13.11 | MIT |
| `@tailwindcss/node` | 4.3.5 | MIT |
| `@tailwindcss/oxide` | 4.3.5 | MIT |
| `@tailwindcss/oxide-darwin-arm64` | 4.3.5 | MIT |
| `@tailwindcss/oxide-wasm32-wasi` | 4.3.5 | MIT |
| `@tailwindcss/vite` | 4.3.5 | MIT |
| `@tanstack/devtools-event-client` | 0.4.4 | MIT |
| `@tanstack/form-core` | 1.33.5 | MIT |
| `@tanstack/history` | 1.162.5 | MIT |
| `@tanstack/hotkeys` | 0.29.0 | MIT |
| `@tanstack/pacer-lite` | 0.1.1 | MIT |
| `@tanstack/query-core` | 5.107.1 | MIT |
| `@tanstack/react-form` | 1.33.5 | MIT |
| `@tanstack/react-hotkeys` | 0.25.0 | MIT |
| `@tanstack/react-query` | 5.107.1 | MIT |
| `@tanstack/react-router` | 1.170.46 | MIT |
| `@tanstack/react-store` | 0.11.2 | MIT |
| `@tanstack/router-core` | 1.171.39 | MIT |
| `@tanstack/store` | 0.11.2 | MIT |
| `@testing-library/dom` | 10.4.2 | MIT |
| `@testing-library/react-native` | 14.1.0 | MIT |
| `@testing-library/user-event` | 14.6.10 | MIT |
| `@tiptap/core` | 3.34.0 | MIT |
| `@tiptap/extension-blockquote` | 3.34.0 | MIT |
| `@tiptap/extension-bold` | 3.34.0 | MIT |
| `@tiptap/extension-bubble-menu` | 3.34.0 | MIT |
| `@tiptap/extension-bullet-list` | 3.34.0 | MIT |
| `@tiptap/extension-code` | 3.34.0 | MIT |
| `@tiptap/extension-code-block` | 3.34.0 | MIT |
| `@tiptap/extension-color` | 3.34.0 | MIT |
| `@tiptap/extension-document` | 3.34.0 | MIT |
| `@tiptap/extension-dropcursor` | 3.34.0 | MIT |
| `@tiptap/extension-floating-menu` | 3.34.0 | MIT |
| `@tiptap/extension-gapcursor` | 3.34.0 | MIT |
| `@tiptap/extension-hard-break` | 3.34.0 | MIT |
| `@tiptap/extension-heading` | 3.34.0 | MIT |
| `@tiptap/extension-highlight` | 3.34.0 | MIT |
| `@tiptap/extension-horizontal-rule` | 3.34.0 | MIT |
| `@tiptap/extension-italic` | 3.34.0 | MIT |
| `@tiptap/extension-link` | 3.34.0 | MIT |
| `@tiptap/extension-list` | 3.34.0 | MIT |
| `@tiptap/extension-list-item` | 3.34.0 | MIT |
| `@tiptap/extension-list-keymap` | 3.34.0 | MIT |
| `@tiptap/extension-ordered-list` | 3.34.0 | MIT |
| `@tiptap/extension-paragraph` | 3.34.0 | MIT |
| `@tiptap/extension-strike` | 3.34.0 | MIT |
| `@tiptap/extension-table` | 3.34.0 | MIT |
| `@tiptap/extension-text` | 3.34.0 | MIT |
| `@tiptap/extension-text-align` | 3.34.0 | MIT |
| `@tiptap/extension-text-style` | 3.34.0 | MIT |
| `@tiptap/extension-underline` | 3.34.0 | MIT |
| `@tiptap/extensions` | 3.34.0 | MIT |
| `@tiptap/pm` | 3.34.0 | MIT |
| `@tiptap/react` | 3.34.0 | MIT |
| `@tiptap/starter-kit` | 3.34.0 | MIT |
| `@ts-morph/common` | 0.27.0 | MIT |
| `@types/aria-query` | 5.0.4 | MIT |
| `@types/babel__core` | 7.20.5 | MIT |
| `@types/babel__generator` | 7.27.0 | MIT |
| `@types/babel__template` | 7.4.4 | MIT |
| `@types/babel__traverse` | 7.28.0 | MIT |
| `@types/chai` | 5.2.3 | MIT |
| `@types/cors` | 2.8.19 | MIT |
| `@types/debug` | 4.1.13 | MIT |
| `@types/deep-eql` | 4.0.2 | MIT |
| `@types/estree` | 1.0.10 | MIT |
| `@types/estree-jsx` | 1.0.5 | MIT |
| `@types/hast` | 3.0.5 | MIT |
| `@types/istanbul-lib-coverage` | 2.0.6 | MIT |
| `@types/istanbul-lib-report` | 3.0.3 | MIT |
| `@types/istanbul-reports` | 3.0.4 | MIT |
| `@types/js-cookie` | 3.0.6 | MIT |
| `@types/json-schema` | 7.0.15 | MIT |
| `@types/mdast` | 4.0.4 | MIT |
| `@types/ms` | 2.1.0 | MIT |
| `@types/node` | 26.6.6 | MIT |
| `@types/parse-json` | 4.0.2 | MIT |
| `@types/react` | 19.3.0 | MIT |
| `@types/react-dom` | 19.3.0 | MIT |
| `@types/react-reconciler` | 0.33.1 | MIT |
| `@types/react-test-renderer` | 19.3.1 | MIT |
| `@types/stack-utils` | 2.0.3 | MIT |
| `@types/unist` | 2.0.11, 3.0.3 | MIT |
| `@types/use-sync-external-store` | 0.0.6 | MIT |
| `@types/validate-npm-package-name` | 4.0.2 | MIT |
| `@types/ws` | 8.18.2 | MIT |
| `@types/yargs` | 17.0.35 | MIT |
| `@types/yargs-parser` | 21.0.3 | MIT |
| `@uiw/color-convert` | 2.10.3 | MIT |
| `@uiw/react-color-alpha` | 2.10.3 | MIT |
| `@uiw/react-color-colorful` | 2.10.3 | MIT |
| `@uiw/react-color-hue` | 2.10.3 | MIT |
| `@uiw/react-color-saturation` | 2.10.3 | MIT |
| `@uiw/react-drag-event-interactive` | 2.10.3 | MIT |
| `@ungap/structured-clone` | 1.4.0 | ISC |
| `@unrs/resolver-binding-darwin-arm64` | 1.13.0 | MIT |
| `@vercel/blob` | 2.9.0 | Apache-2.0 |
| `@vercel/cli-config` | 0.3.1, 0.4.0 | Apache-2.0 |
| `@vercel/cli-exec` | 1.0.1 | Apache-2.0 |
| `@vercel/functions` | 3.11.2 | Apache-2.0 |
| `@vercel/oidc` | 3.2.0, 3.8.10, 4.0.9 | Apache-2.0 |
| `@vitest/browser` | 5.1.0 | MIT |
| `@vitest/browser-preview` | 5.1.0 | MIT |
| `@vitest/mocker` | 5.1.0 | MIT |
| `@vitest/pretty-format` | 5.1.0 | MIT |
| `@vitest/spy` | 5.1.0 | MIT |
| `@vitest/ui` | 5.1.0 | MIT |
| `@vitest/utils` | 5.1.0 | MIT |
| `@voidzero-dev/vite-plus-core` | 1.6.0 | MIT |
| `@voidzero-dev/vite-plus-darwin-arm64` | 1.6.0 | MIT |
| `@workflow/serde` | 4.1.0 | Apache-2.0 |
| `@xmldom/xmldom` | 0.8.15, 0.9.12 | MIT |
| `@yuku-core/binding-darwin-arm64` | 0.19.0 | MIT |
| `@yuku-toolchain/types` | 0.19.0 | MIT |
| `abort-controller` | 3.0.0 | MIT |
| `accepts` | 1.3.8, 2.0.0 | MIT |
| `acorn` | 8.19.0 | MIT |
| `agent-base` | 7.1.4 | MIT |
| `agent-cli-detector` | 0.1.7 | MIT |
| `ai` | 7.0.172 | Apache-2.0 |
| `ajv` | 8.20.0 | MIT |
| `ajv-formats` | 2.1.1, 3.0.1 | MIT |
| `ajv-keywords` | 5.1.0 | MIT |
| `anser` | 1.4.10 | MIT |
| `ansi-colors` | 4.1.3 | MIT |
| `ansi-escapes` | 4.3.2 | MIT |
| `ansi-regex` | 4.1.1, 5.0.1, 6.6.0 | MIT |
| `ansi-styles` | 3.2.1, 4.3.0, 5.2.0, 6.2.3 | MIT |
| `anymatch` | 3.1.3 | ISC |
| `arg` | 5.0.2 | MIT |
| `argparse` | 1.0.10 | MIT |
| `argparse` | 2.0.1 | Python-2.0 ⚠︎ |
| `aria-hidden` | 1.2.6 | MIT |
| `aria-query` | 5.3.0 | Apache-2.0 |
| `asap` | 2.0.6 | MIT |
| `asn1js` | 3.1.0 | BSD-3-Clause |
| `assertion-error` | 2.0.1 | MIT |
| `ast-types` | 0.16.3 | MIT |
| `async-retry` | 1.3.3 | MIT |
| `atomically` | 1.7.0, 2.1.1 | MIT |
| `await-lock` | 2.2.2 | MIT |
| `babel-jest` | 30.5.2 | MIT |
| `babel-plugin-istanbul` | 8.0.0 | BSD-3-Clause |
| `babel-plugin-jest-hoist` | 30.5.0 | MIT |
| `babel-plugin-macros` | 3.1.0 | MIT |
| `babel-plugin-polyfill-corejs2` | 0.4.17 | MIT |
| `babel-plugin-polyfill-corejs3` | 0.13.0 | MIT |
| `babel-plugin-polyfill-regenerator` | 0.6.8 | MIT |
| `babel-plugin-react-compiler` | 1.0.0 | MIT |
| `babel-plugin-react-native-web` | 0.21.4 | MIT |
| `babel-plugin-syntax-hermes-parser` | 0.36.1 | MIT |
| `babel-plugin-transform-flow-enums` | 0.0.2 | MIT |
| `babel-preset-current-node-syntax` | 1.2.0 | MIT |
| `babel-preset-expo` | 58.0.25 | MIT |
| `babel-preset-jest` | 30.5.0 | MIT |
| `badgin` | 1.2.3 | MIT |
| `bail` | 2.0.2 | MIT |
| `balanced-match` | 1.0.2, 4.0.4 | MIT |
| `base64-js` | 1.5.1 | MIT |
| `baseline-browser-mapping` | 2.11.37 | Apache-2.0 |
| `bcryptjs` | 3.0.3 | BSD-3-Clause |
| `better-auth` | 1.7.23 | MIT |
| `better-call` | 1.4.5 | MIT |
| `big-integer` | 1.6.52 | Unlicense |
| `body-parser` | 2.4.0 | MIT |
| `boolbase` | 1.0.0 | ISC |
| `bowser` | 2.15.0 | MIT |
| `bplist-creator` | 0.1.0 | MIT |
| `bplist-parser` | 0.3.1, 0.3.2 | MIT |
| `brace-expansion` | 2.1.8, 5.0.13 | MIT |
| `braces` | 3.0.3 | MIT |
| `browserslist` | 4.29.5 | MIT |
| `bser` | 2.1.2 | MIT |
| `buffer-from` | 1.1.2 | MIT |
| `bundle-name` | 4.1.1 | MIT |
| `bytes` | 3.1.2 | MIT |
| `call-bind-apply-helpers` | 1.0.2 | MIT |
| `call-bound` | 1.0.4 | MIT |
| `callsites` | 3.1.0 | MIT |
| `camelcase` | 5.3.1, 6.3.0 | MIT |
| `caniuse-lite` | 1.0.30001826 | CC-BY-4.0 ⚠︎ |
| `ccount` | 2.0.1 | MIT |
| `chai` | 6.3.0 | MIT |
| `chalk` | 2.4.2, 4.1.2, 5.6.2 | MIT |
| `char-regex` | 1.0.2 | MIT |
| `character-entities` | 2.0.2 | MIT |
| `character-entities-html4` | 2.1.0 | MIT |
| `character-entities-legacy` | 3.0.0 | MIT |
| `character-reference-invalid` | 2.0.1 | MIT |
| `chokidar` | 5.0.0 | MIT |
| `ci-info` | 3.9.0, 4.5.0 | MIT |
| `citty` | 0.2.2 | MIT |
| `cjs-module-lexer` | 2.3.0 | MIT |
| `class-variance-authority` | 0.7.1 | Apache-2.0 |
| `cli-cursor` | 2.1.0, 5.0.0 | MIT |
| `cli-spinners` | 2.9.2 | MIT |
| `client-only` | 0.0.1 | MIT |
| `cliui` | 8.0.1 | ISC |
| `clone` | 1.0.4 | MIT |
| `clsx` | 2.1.1 | MIT |
| `cluster-key-slot` | 1.1.1 | Apache-2.0 |
| `cmdk` | 1.1.1 | MIT |
| `cn` | 0.2.6, 0.5.2 | MIT |
| `co` | 4.6.0 | MIT |
| `code-block-writer` | 13.0.3 | MIT |
| `collect-v8-coverage` | 1.0.3 | MIT |
| `color` | 4.2.3 | MIT |
| `color-convert` | 1.9.3, 2.0.1 | MIT |
| `color-name` | 1.1.3, 1.1.4 | MIT |
| `color-string` | 1.9.1 | MIT |
| `comma-separated-tokens` | 2.0.3 | MIT |
| `commander` | 2.20.3, 7.2.0, 11.1.0, 12.1.0, 13.1.0, 14.0.3 | MIT |
| `compressible` | 2.0.18 | MIT |
| `compression` | 1.8.2 | MIT |
| `conf` | 10.2.0, 15.1.0 | MIT |
| `connect` | 3.7.0 | MIT |
| `content-disposition` | 2.0.1 | MIT |
| `content-type` | 1.0.5, 2.1.0 | MIT |
| `convert-source-map` | 2.0.0 | MIT |
| `cookie` | 0.7.2, 1.1.1 | MIT |
| `cookie-es` | 3.1.1 | MIT |
| `cookie-signature` | 1.2.2 | MIT |
| `core-js-compat` | 3.51.0 | MIT |
| `cors` | 2.8.6 | MIT |
| `cosmiconfig` | 7.1.0 | MIT |
| `crelt` | 1.0.7 | MIT |
| `cross-spawn` | 7.0.6 | MIT |
| `css-select` | 5.2.2 | BSD-2-Clause |
| `css-tree` | 1.1.3, 3.2.1 | MIT |
| `css-what` | 6.2.2 | BSD-2-Clause |
| `cssstyle` | 4.6.0 | MIT |
| `csstype` | 3.2.3 | MIT |
| `data-urls` | 5.0.0 | MIT |
| `dayjs` | 1.11.23 | MIT |
| `debounce-fn` | 4.0.0, 6.0.0 | MIT |
| `debug` | 2.6.9, 3.2.7, 4.4.3 | MIT |
| `decimal.js` | 10.6.0 | MIT |
| `decode-named-character-reference` | 1.3.0 | MIT |
| `dedent` | 1.7.2 | MIT |
| `deepmerge` | 4.3.1 | MIT |
| `deepmerge-ts` | 8.0.2 | BSD-3-Clause |
| `default-browser` | 5.5.1 | MIT |
| `default-browser-id` | 5.0.1 | MIT |
| `defaults` | 1.0.4 | MIT |
| `define-lazy-prop` | 2.0.0, 3.0.0 | MIT |
| `defu` | 6.1.7 | MIT |
| `denque` | 2.1.0 | Apache-2.0 |
| `depd` | 2.0.0 | MIT |
| `dequal` | 2.0.3 | MIT |
| `destroy` | 1.2.0 | MIT |
| `detect-libc` | 2.1.2 | Apache-2.0 |
| `detect-newline` | 3.1.0 | MIT |
| `detect-node-es` | 1.1.0 | MIT |
| `devlop` | 1.1.0 | MIT |
| `diff` | 8.0.4 | BSD-3-Clause |
| `dnssd-advertise` | 1.1.6 | MIT |
| `docx` | 9.15.3 | MIT |
| `dom-accessibility-api` | 0.5.16 | MIT |
| `dom-serializer` | 2.0.0, 3.1.1 | MIT |
| `domelementtype` | 2.3.0, 3.0.0 | BSD-2-Clause |
| `domhandler` | 5.0.3, 6.0.1 | BSD-2-Clause |
| `domutils` | 3.2.2, 4.0.2 | BSD-2-Clause |
| `dot-prop` | 6.0.1, 10.2.0 | MIT |
| `dotenv` | 17.4.2 | BSD-2-Clause |
| `drizzle-kit` | 1.0.0-rc.4 | MIT |
| `drizzle-orm` | 1.0.0-rc.4 | Apache-2.0 |
| `drizzle-zod` | 1.0.0-beta.14-a36c63d | Apache-2.0 |
| `dunder-proto` | 1.0.1 | MIT |
| `eastasianwidth` | 0.2.0 | MIT |
| `ee-first` | 1.1.1 | MIT |
| `electron-to-chromium` | 1.5.485 | ISC |
| `emittery` | 0.13.1 | MIT |
| `emoji-regex` | 8.0.0, 9.2.2, 10.6.0 | MIT |
| `encodeurl` | 1.0.4, 2.0.3 | MIT |
| `engine.io` | 6.6.11 | MIT |
| `engine.io-parser` | 5.2.3 | MIT |
| `enhanced-resolve` | 5.27.0 | MIT |
| `enquirer` | 2.4.1 | MIT |
| `entities` | 4.5.0, 6.0.1, 7.0.1, 8.1.0 | BSD-2-Clause |
| `env-paths` | 2.2.1, 3.0.0 | MIT |
| `error-ex` | 1.3.4 | MIT |
| `error-stack-parser` | 2.1.4 | MIT |
| `es-define-property` | 1.0.1 | MIT |
| `es-errors` | 1.3.0 | MIT |
| `es-module-lexer` | 2.3.2 | MIT |
| `es-object-atoms` | 1.1.2 | MIT |
| `es-toolkit` | 1.53.2 | MIT |
| `esbuild` | 0.28.2 | MIT |
| `escalade` | 3.2.0 | MIT |
| `escape-html` | 1.0.3 | MIT |
| `escape-string-regexp` | 1.0.5, 2.0.0, 4.0.0, 5.0.0 | MIT |
| `esprima` | 4.0.1 | BSD-2-Clause |
| `estree-util-is-identifier-name` | 3.0.0 | MIT |
| `estree-walker` | 3.0.3 | MIT |
| `etag` | 1.8.1 | MIT |
| `event-target-shim` | 5.0.1 | MIT |
| `eventsource` | 3.0.7 | MIT |
| `eventsource-parser` | 3.1.1 | MIT |
| `execa` | 5.1.1, 9.6.1 | MIT |
| `exit-x` | 0.2.2 | MIT |
| `expect` | 30.5.2 | MIT |
| `expect-type` | 1.4.0 | Apache-2.0 |
| `expo` | 58.0.25 | MIT |
| `expo-application` | 58.1.2 | MIT |
| `expo-asset` | 58.0.21 | MIT |
| `expo-audio` | 58.0.12 | MIT |
| `expo-auth-session` | 58.0.18 | MIT |
| `expo-background-task` | 58.0.13 | MIT |
| `expo-build-properties` | 58.0.12 | MIT |
| `expo-clipboard` | 58.0.4 | MIT |
| `expo-constants` | 58.0.16 | MIT |
| `expo-crypto` | 58.0.8 | MIT |
| `expo-dev-client` | 58.0.20 | MIT |
| `expo-dev-launcher` | 58.0.20 | MIT |
| `expo-dev-menu` | 58.0.13 | MIT |
| `expo-dev-menu-interface` | 58.0.2 | MIT |
| `expo-document-picker` | 58.0.5 | MIT |
| `expo-file-system` | 58.0.13 | MIT |
| `expo-font` | 58.0.12 | MIT |
| `expo-glass-effect` | 58.0.5 | MIT |
| `expo-haptics` | 58.0.8 | MIT |
| `expo-image` | 58.0.18 | MIT |
| `expo-image-loader` | 58.0.3 | MIT |
| `expo-image-picker` | 58.0.10 | MIT |
| `expo-json-utils` | 58.0.1 | MIT |
| `expo-keep-awake` | 58.0.4 | MIT |
| `expo-linking` | 58.0.17 | MIT |
| `expo-localization` | 58.0.5 | MIT |
| `expo-manifests` | 58.0.1 | MIT |
| `expo-modules-autolinking` | 58.1.0 | MIT |
| `expo-modules-cli` | 0.5.0 | MIT |
| `expo-modules-core` | 58.1.0 | MIT |
| `expo-modules-jsi` | 58.0.23 | MIT |
| `expo-modules-macros` | 0.33.0 | MIT |
| `expo-network` | 58.0.5 | MIT |
| `expo-notifications` | 58.1.9 | MIT |
| `expo-print` | 58.0.9 | MIT |
| `expo-quick-actions` | 6.0.2 | MIT |
| `expo-router` | 58.0.31 | MIT |
| `expo-secure-store` | 58.0.3 | MIT |
| `expo-server` | 58.1.0 | MIT |
| `expo-sharing` | 58.0.23 | MIT |
| `expo-splash-screen` | 58.0.14 | MIT |
| `expo-sqlite` | 58.0.17 | MIT |
| `expo-status-bar` | 58.0.5 | MIT |
| `expo-system-ui` | 58.0.7 | MIT |
| `expo-task-manager` | 58.0.14 | MIT |
| `expo-updates-interface` | 58.0.1 | MIT |
| `expo-web-browser` | 58.0.8 | MIT |
| `exponential-backoff` | 3.1.3 | Apache-2.0 |
| `express` | 5.3.0 | MIT |
| `express-rate-limit` | 8.7.4 | MIT |
| `extend` | 3.0.2 | MIT |
| `fast-deep-equal` | 3.1.3 | MIT |
| `fast-equals` | 5.4.5 | MIT |
| `fast-glob` | 3.3.3 | MIT |
| `fast-json-patch` | 3.1.1 | MIT |
| `fast-json-stable-stringify` | 2.1.0 | MIT |
| `fast-png` | 8.0.0 | MIT |
| `fast-uri` | 3.1.9 | BSD-3-Clause |
| `fastq` | 1.20.3 | ISC |
| `fb-dotslash` | 0.5.8 | (MIT OR Apache-2.0) |
| `fb-watchman` | 2.0.4 | MIT |
| `fdir` | 6.5.0 | MIT |
| `fetch-nodeshim` | 0.4.10 | MIT |
| `fflate` | 0.8.3 | MIT |
| `figures` | 6.1.0 | MIT |
| `fill-range` | 7.1.1 | MIT |
| `finalhandler` | 1.1.2, 2.1.1 | MIT |
| `find-up` | 3.0.0, 4.1.0 | MIT |
| `flatted` | 3.4.4 | ISC |
| `flow-enums-runtime` | 0.0.6 | MIT |
| `flow-estree` | 0.327.0, 0.331.0, 0.336.0 | MIT |
| `flow-parser` | 0.327.0, 0.331.0, 0.336.0 | MIT |
| `foreground-child` | 3.3.1 | ISC |
| `forwarded` | 0.2.0 | MIT |
| `framer-motion` | 14.14.0 | MIT |
| `fresh` | 0.5.2, 2.0.0 | MIT |
| `fs-extra` | 11.4.1 | MIT |
| `fsevents` | 2.3.3 | MIT |
| `function-bind` | 1.1.2 | MIT |
| `fuse.js` | 7.5.0 | Apache-2.0 |
| `fuzzysort` | 3.1.0 | MIT |
| `gensync` | 1.0.0-beta.2 | MIT |
| `get-caller-file` | 2.0.5 | ISC |
| `get-east-asian-width` | 1.7.0 | MIT |
| `get-intrinsic` | 1.3.0 | MIT |
| `get-nonce` | 1.0.1 | MIT |
| `get-own-enumerable-keys` | 1.0.0 | MIT |
| `get-package-type` | 0.1.0 | MIT |
| `get-proto` | 1.0.1 | MIT |
| `get-stream` | 6.0.1, 9.0.1 | MIT |
| `get-tsconfig` | 4.14.3 | MIT |
| `getenv` | 2.0.0 | MIT |
| `glob` | 10.5.0 | ISC |
| `glob` | 13.0.7, 14.0.6 | BlueOak-1.0.0 |
| `glob-parent` | 5.1.2 | ISC |
| `gopd` | 1.2.0 | MIT |
| `graceful-fs` | 4.2.12 | BlueOak-1.0.0 |
| `harfbuzzjs` | 1.6.4 | MIT |
| `has-flag` | 3.0.0, 4.0.0 | MIT |
| `has-symbols` | 1.1.0 | MIT |
| `hasown` | 2.0.4 | MIT |
| `hast-util-to-jsx-runtime` | 2.3.7 | MIT |
| `hast-util-whitespace` | 3.0.0 | MIT |
| `hermes-compiler` | 260318099.0.5 | MIT |
| `hermes-estree` | 0.36.1 | MIT |
| `hermes-parser` | 0.36.1 | MIT |
| `hono` | 4.13.18 | MIT |
| `hosted-git-info` | 7.0.2 | ISC |
| `html-encoding-sniffer` | 4.0.0 | MIT |
| `html-escaper` | 2.0.2 | MIT |
| `html-to-text` | 10.0.1 | MIT |
| `html-url-attributes` | 3.0.1 | MIT |
| `html5parser` | 3.0.0 | MIT |
| `htmlparser2` | 10.1.0, 12.0.0 | MIT |
| `http-errors` | 2.0.1 | MIT |
| `http-proxy-agent` | 7.0.2 | MIT |
| `https-proxy-agent` | 7.0.6 | MIT |
| `human-signals` | 2.1.0, 8.0.1 | Apache-2.0 |
| `iconv-lite` | 0.6.3, 0.7.3 | MIT |
| `ignore` | 5.3.2 | MIT |
| `immer` | 11.2.10 | MIT |
| `import-fresh` | 3.3.1 | MIT |
| `import-local` | 3.2.0 | MIT |
| `imurmurhash` | 0.1.4 | MIT |
| `indent-string` | 4.0.0 | MIT |
| `inherits` | 2.0.4 | ISC |
| `inline-style-parser` | 0.2.9 | MIT |
| `invariant` | 2.2.4 | MIT |
| `iobuffer` | 6.0.1 | MIT |
| `ioredis` | 6.0.0 | MIT |
| `ip-address` | 10.7.6 | MIT |
| `ipaddr.js` | 1.9.1 | MIT |
| `is-alphabetical` | 2.0.1 | MIT |
| `is-alphanumerical` | 2.0.1 | MIT |
| `is-arrayish` | 0.2.1, 0.3.4 | MIT |
| `is-buffer` | 2.0.5 | MIT |
| `is-core-module` | 2.18.0 | MIT |
| `is-decimal` | 2.0.1 | MIT |
| `is-docker` | 2.2.1, 3.0.0 | MIT |
| `is-extglob` | 2.1.1 | MIT |
| `is-fullwidth-code-point` | 3.0.0 | MIT |
| `is-generator-fn` | 2.1.0 | MIT |
| `is-glob` | 4.0.3 | MIT |
| `is-hexadecimal` | 2.0.1 | MIT |
| `is-in-ssh` | 1.0.0 | MIT |
| `is-inside-container` | 1.0.0 | MIT |
| `is-interactive` | 2.0.0 | MIT |
| `is-node-process` | 1.2.0 | MIT |
| `is-number` | 7.0.0 | MIT |
| `is-obj` | 2.0.0, 3.0.0 | MIT |
| `is-plain-obj` | 4.1.0 | MIT |
| `is-plain-object` | 5.1.0 | MIT |
| `is-potential-custom-element-name` | 1.0.1 | MIT |
| `is-promise` | 4.0.0 | MIT |
| `is-regexp` | 3.1.0 | MIT |
| `is-stream` | 2.0.1, 4.0.1 | MIT |
| `is-unicode-supported` | 1.3.0, 2.1.0 | MIT |
| `is-wsl` | 2.2.0, 3.1.1 | MIT |
| `isbot` | 5.2.3 | Unlicense |
| `isexe` | 2.0.0 | ISC |
| `isexe` | 3.1.5 | BlueOak-1.0.0 |
| `istanbul-lib-coverage` | 3.2.2 | BSD-3-Clause |
| `istanbul-lib-instrument` | 6.0.3 | BSD-3-Clause |
| `istanbul-lib-report` | 3.0.1 | BSD-3-Clause |
| `istanbul-lib-source-maps` | 5.0.6 | BSD-3-Clause |
| `istanbul-reports` | 3.2.0 | BSD-3-Clause |
| `jackspeak` | 3.4.3 | BlueOak-1.0.0 |
| `jest` | 30.5.2 | MIT |
| `jest-changed-files` | 30.5.1 | MIT |
| `jest-circus` | 30.5.2 | MIT |
| `jest-cli` | 30.5.2 | MIT |
| `jest-config` | 30.5.2 | MIT |
| `jest-diff` | 30.5.2 | MIT |
| `jest-docblock` | 30.5.0 | MIT |
| `jest-each` | 30.5.2 | MIT |
| `jest-environment-node` | 30.5.2 | MIT |
| `jest-get-type` | 29.6.3 | MIT |
| `jest-haste-map` | 30.5.1 | MIT |
| `jest-leak-detector` | 30.5.1 | MIT |
| `jest-matcher-utils` | 30.5.2 | MIT |
| `jest-message-util` | 30.5.1 | MIT |
| `jest-mock` | 30.5.2 | MIT |
| `jest-regex-util` | 30.5.0 | MIT |
| `jest-resolve` | 30.5.1 | MIT |
| `jest-resolve-dependencies` | 30.5.2 | MIT |
| `jest-runner` | 30.5.2 | MIT |
| `jest-runtime` | 30.5.2 | MIT |
| `jest-snapshot` | 30.5.2 | MIT |
| `jest-util` | 29.7.0, 30.5.1 | MIT |
| `jest-validate` | 29.7.0, 30.5.1 | MIT |
| `jest-watcher` | 30.5.2 | MIT |
| `jest-worker` | 29.7.0, 30.5.1 | MIT |
| `jimp-compact` | 0.16.1 | MIT |
| `jiti` | 2.6.1, 2.7.0 | MIT |
| `jose` | 5.10.0, 6.2.17 | MIT |
| `js-cookie` | 3.0.8 | MIT |
| `js-tokens` | 4.0.0 | MIT |
| `js-yaml` | 3.15.2, 4.3.2 | MIT |
| `jsbi` | 4.3.2 | Apache-2.0 |
| `jsc-safe-url` | 0.2.4 | 0BSD |
| `jsdom` | 26.1.0 | MIT |
| `jsesc` | 3.1.0 | MIT |
| `json-parse-even-better-errors` | 2.3.1 | MIT |
| `json-schema` | 0.4.0 | (AFL-2.1 OR BSD-3-Clause) |
| `json-schema-traverse` | 1.0.0 | MIT |
| `json-schema-typed` | 7.0.3, 8.0.2 | BSD-2-Clause |
| `json5` | 2.2.3 | MIT |
| `jsonfile` | 6.2.1 | MIT |
| `jsonrepair` | 3.15.0 | ISC |
| `kleur` | 3.0.3, 4.1.5 | MIT |
| `kysely` | 0.29.9 | MIT |
| `lan-network` | 0.2.1 | MIT |
| `launder` | 1.7.2 | MIT |
| `leac` | 0.7.0 | MIT |
| `leven` | 3.1.0 | MIT |
| `libphonenumber-js` | 1.13.16 | MIT |
| `lightningcss` | 1.33.0 | MPL-2.0 ⚠︎ |
| `lightningcss-darwin-arm64` | 1.33.0 | MPL-2.0 ⚠︎ |
| `lilconfig` | 3.1.5 | MIT |
| `lines-and-columns` | 1.2.4 | MIT |
| `linkifyjs` | 4.4.0 | MIT |
| `locate-path` | 3.0.0, 5.0.0 | MIT |
| `lodash.debounce` | 4.0.8 | MIT |
| `lodash.throttle` | 4.1.1 | MIT |
| `log-symbols` | 2.2.0, 6.0.0, 7.0.1 | MIT |
| `longest-streak` | 3.1.0 | MIT |
| `loose-envify` | 1.4.0 | MIT |
| `lru-cache` | 5.1.1, 10.4.3 | ISC |
| `lru-cache` | 11.5.3 | BlueOak-1.0.0 |
| `lz-string` | 1.5.0 | MIT |
| `magic-string` | 1.4.5 | MIT |
| `make-dir` | 4.0.0 | MIT |
| `makeerror` | 1.0.12 | BSD-3-Clause |
| `markdown-table` | 3.1.0 | MIT |
| `marked` | 15.0.12 | MIT |
| `math-intrinsics` | 1.1.0 | MIT |
| `mdast-util-find-and-replace` | 3.0.4 | MIT |
| `mdast-util-from-markdown` | 2.1.0 | MIT |
| `mdast-util-gfm` | 3.1.0 | MIT |
| `mdast-util-gfm-autolink-literal` | 2.1.0 | MIT |
| `mdast-util-gfm-footnote` | 2.1.0 | MIT |
| `mdast-util-gfm-strikethrough` | 2.0.1 | MIT |
| `mdast-util-gfm-table` | 2.0.1 | MIT |
| `mdast-util-gfm-task-list-item` | 2.0.1 | MIT |
| `mdast-util-mdx-expression` | 2.0.1 | MIT |
| `mdast-util-mdx-jsx` | 3.2.1 | MIT |
| `mdast-util-mdxjs-esm` | 2.0.1 | MIT |
| `mdast-util-phrasing` | 4.1.0 | MIT |
| `mdast-util-to-hast` | 13.2.2 | MIT |
| `mdast-util-to-markdown` | 2.2.3 | MIT |
| `mdast-util-to-string` | 4.0.0 | MIT |
| `mdn-data` | 2.0.14, 2.27.1 | CC0-1.0 |
| `media-typer` | 1.1.1 | MIT |
| `memoize-one` | 5.2.1 | MIT |
| `merge-descriptors` | 2.0.0 | MIT |
| `merge-stream` | 2.0.0 | MIT |
| `merge2` | 1.4.1 | MIT |
| `metro` | 0.87.1, 0.87.3 | MIT |
| `metro-babel-transformer` | 0.87.1, 0.87.3 | MIT |
| `metro-cache` | 0.87.1, 0.87.3 | MIT |
| `metro-cache-key` | 0.87.1, 0.87.3 | MIT |
| `metro-config` | 0.87.1, 0.87.3 | MIT |
| `metro-core` | 0.87.1, 0.87.3 | MIT |
| `metro-file-map` | 0.87.1, 0.87.3 | MIT |
| `metro-minify-terser` | 0.87.1, 0.87.3 | MIT |
| `metro-resolver` | 0.87.1, 0.87.3 | MIT |
| `metro-runtime` | 0.87.1, 0.87.3 | MIT |
| `metro-source-map` | 0.87.1, 0.87.3 | MIT |
| `metro-symbolicate` | 0.87.1, 0.87.3 | MIT |
| `metro-transform-plugins` | 0.87.1, 0.87.3 | MIT |
| `metro-transform-worker` | 0.87.1, 0.87.3 | MIT |
| `micromark` | 4.0.3 | MIT |
| `micromark-core-commonmark` | 2.0.4 | MIT |
| `micromark-extension-gfm` | 3.0.0 | MIT |
| `micromark-extension-gfm-autolink-literal` | 2.1.0 | MIT |
| `micromark-extension-gfm-footnote` | 2.1.0 | MIT |
| `micromark-extension-gfm-strikethrough` | 2.1.0 | MIT |
| `micromark-extension-gfm-table` | 2.1.2 | MIT |
| `micromark-extension-gfm-tagfilter` | 2.0.0 | MIT |
| `micromark-extension-gfm-task-list-item` | 2.1.0 | MIT |
| `micromark-factory-destination` | 2.0.1 | MIT |
| `micromark-factory-label` | 2.0.1 | MIT |
| `micromark-factory-space` | 2.1.0 | MIT |
| `micromark-factory-title` | 2.0.1 | MIT |
| `micromark-factory-whitespace` | 2.0.1 | MIT |
| `micromark-util-character` | 2.1.1 | MIT |
| `micromark-util-chunked` | 2.0.1 | MIT |
| `micromark-util-classify-character` | 2.0.1 | MIT |
| `micromark-util-combine-extensions` | 2.0.1 | MIT |
| `micromark-util-decode-numeric-character-reference` | 2.0.2 | MIT |
| `micromark-util-decode-string` | 2.0.1 | MIT |
| `micromark-util-edit-map` | 1.0.0 | MIT |
| `micromark-util-encode` | 2.0.1 | MIT |
| `micromark-util-html-tag-name` | 2.0.1 | MIT |
| `micromark-util-normalize-identifier` | 2.0.1 | MIT |
| `micromark-util-resolve-all` | 2.0.1 | MIT |
| `micromark-util-sanitize-uri` | 2.0.1 | MIT |
| `micromark-util-subtokenize` | 2.1.0 | MIT |
| `micromark-util-symbol` | 2.0.1 | MIT |
| `micromark-util-types` | 2.0.3 | MIT |
| `micromatch` | 4.0.8 | MIT |
| `mime` | 1.6.0 | MIT |
| `mime-db` | 1.52.0, 1.54.0 | MIT |
| `mime-types` | 2.1.35, 3.0.2 | MIT |
| `mimic-fn` | 1.2.0, 2.1.0, 3.1.0 | MIT |
| `mimic-function` | 5.0.1 | MIT |
| `min-indent` | 1.0.1 | MIT |
| `minimatch` | 9.0.9 | ISC |
| `minimatch` | 10.2.6, 11.0.8 | BlueOak-1.0.0 |
| `minimist` | 1.2.8 | MIT |
| `minipass` | 7.1.3 | BlueOak-1.0.0 |
| `moo` | 0.5.3 | BSD-3-Clause |
| `motion` | 14.14.0 | MIT |
| `motion-dom` | 14.14.0 | MIT |
| `motion-utils` | 14.7.0 | MIT |
| `mrmime` | 2.0.1 | MIT |
| `ms` | 2.0.0, 2.1.3 | MIT |
| `multitars` | 1.0.2 | MIT |
| `nanoid` | 3.3.20, 6.0.2 | MIT |
| `nanostores` | 1.5.5 | MIT |
| `napi-postinstall` | 0.3.8 | MIT |
| `natural-compare` | 1.4.0 | MIT |
| `negotiator` | 0.6.3, 0.6.4, 1.1.0 | MIT |
| `node-addon-api` | 7.1.1 | MIT |
| `node-forge` | 1.4.3 | (BSD-3-Clause OR GPL-2.0) ⚠︎ |
| `node-html-parser` | 9.0.7 | MIT |
| `node-int64` | 0.4.0 | MIT |
| `node-releases` | 2.0.64 | MIT |
| `nodemailer` | 10.5.0 | MIT-0 |
| `normalize-path` | 3.0.0 | MIT |
| `normalize-wheel` | 1.0.1 | BSD-3-Clause |
| `noxcturnal` | 0.1.13 | MIT |
| `npm-package-arg` | 11.0.3 | ISC |
| `npm-run-path` | 4.0.1, 6.0.0 | MIT |
| `nth-check` | 2.1.1 | BSD-2-Clause |
| `nullthrows` | 1.1.1 | MIT |
| `nwsapi` | 2.2.28 | MIT |
| `nypm` | 0.6.6 | MIT |
| `ob1` | 0.87.1, 0.87.3 | MIT |
| `object-assign` | 4.1.1 | MIT |
| `object-inspect` | 1.13.4 | MIT |
| `object-treeify` | 1.1.33 | MIT |
| `obug` | 3.0.0 | MIT |
| `ollama-ai-provider-v2` | 4.1.0 | Apache-2.0 |
| `on-finished` | 2.3.0, 2.4.2 | MIT |
| `on-headers` | 1.1.0 | MIT |
| `once` | 1.4.0 | ISC |
| `onetime` | 2.0.1, 5.1.2, 7.0.0 | MIT |
| `open` | 8.4.2, 11.0.4 | MIT |
| `openapi-types` | 12.1.3 | MIT |
| `ora` | 3.4.0, 8.2.0 | MIT |
| `orderedmap` | 2.1.1 | MIT |
| `os-paths` | 4.4.0 | MIT |
| `p-limit` | 2.3.0, 3.1.0 | MIT |
| `p-locate` | 3.0.0, 4.1.0 | MIT |
| `p-try` | 2.2.0 | MIT |
| `package-json-from-dist` | 1.0.1 | BlueOak-1.0.0 |
| `pako` | 1.0.11 | (MIT AND Zlib) |
| `parent-module` | 1.0.1 | MIT |
| `parse-entities` | 4.0.2 | MIT |
| `parse-json` | 5.2.0 | MIT |
| `parse-ms` | 4.0.0 | MIT |
| `parse-png` | 2.1.0 | MIT |
| `parse-srcset` | 1.0.2 | MIT |
| `parse5` | 7.3.0 | MIT |
| `parseley` | 0.13.1 | MIT |
| `parseurl` | 1.3.3 | MIT |
| `path-browserify` | 1.0.1 | MIT |
| `path-exists` | 3.0.0, 4.0.0 | MIT |
| `path-key` | 3.1.1, 4.0.0 | MIT |
| `path-parse` | 1.0.7 | MIT |
| `path-scurry` | 1.11.1, 2.0.2, 3.0.0 | BlueOak-1.0.0 |
| `path-to-regexp` | 8.4.2 | MIT |
| `path-type` | 4.0.0 | MIT |
| `pathe` | 2.0.3 | MIT |
| `pdf-lib` | 1.17.1 | MIT |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 |
| `peberminta` | 0.10.0 | MIT |
| `pg` | 8.23.1 | MIT |
| `pg-cloudflare` | 1.4.1 | MIT |
| `pg-connection-string` | 2.14.1 | MIT |
| `pg-int8` | 1.0.1 | ISC |
| `pg-pool` | 3.14.0 | MIT |
| `pg-protocol` | 1.16.1 | MIT |
| `pg-types` | 2.2.0 | MIT |
| `pgpass` | 1.0.5 | MIT |
| `picocolors` | 1.1.1 | ISC |
| `picomatch` | 2.3.2, 4.0.7 | MIT |
| `picospinner` | 3.1.2 | MIT |
| `pirates` | 4.0.7 | MIT |
| `pkce-challenge` | 5.0.1 | MIT |
| `pkg-dir` | 4.2.0 | MIT |
| `pkg-up` | 3.1.0 | MIT |
| `plist` | 3.1.1 | MIT |
| `pngjs` | 3.4.0, 7.0.0 | MIT |
| `postcss` | 8.5.32 | MIT |
| `postcss-selector-parser` | 7.2.1 | MIT |
| `postgres-array` | 2.0.0 | MIT |
| `postgres-bytea` | 1.0.1 | MIT |
| `postgres-date` | 1.0.7 | MIT |
| `postgres-interval` | 1.2.0 | MIT |
| `powershell-utils` | 0.2.1 | MIT |
| `prettier` | 3.10.1 | MIT |
| `pretty-format` | 27.5.1, 29.7.0, 30.5.1 | MIT |
| `pretty-ms` | 9.3.1 | MIT |
| `prismjs` | 1.30.0 | MIT |
| `proc-log` | 4.2.0 | ISC |
| `progress` | 2.0.3 | MIT |
| `promise` | 8.3.0 | MIT |
| `prompts` | 2.4.2 | MIT |
| `property-information` | 7.2.0 | MIT |
| `prosemirror-changeset` | 2.4.6 | MIT |
| `prosemirror-commands` | 1.7.2 | MIT |
| `prosemirror-dropcursor` | 1.8.4 | MIT |
| `prosemirror-gapcursor` | 1.4.1 | MIT |
| `prosemirror-history` | 1.5.1 | MIT |
| `prosemirror-inputrules` | 1.6.0 | MIT |
| `prosemirror-keymap` | 1.2.3 | MIT |
| `prosemirror-model` | 1.25.13 | MIT |
| `prosemirror-schema-list` | 1.6.0 | MIT |
| `prosemirror-state` | 1.4.4 | MIT |
| `prosemirror-tables` | 1.8.5 | MIT |
| `prosemirror-transform` | 1.12.5 | MIT |
| `prosemirror-view` | 1.42.9 | MIT |
| `proxy-addr` | 2.0.8 | MIT |
| `punycode` | 2.3.1 | MIT |
| `pure-rand` | 7.0.1 | MIT |
| `pvtsutils` | 1.3.6 | MIT |
| `pvutils` | 1.2.0 | MIT |
| `qrcode.react` | 4.2.0 | ISC |
| `qs` | 6.17.1 | BSD-3-Clause |
| `queue-microtask` | 1.2.3 | MIT |
| `radash` | 12.1.1 | MIT |
| `range-parser` | 1.2.1, 1.3.0 | MIT |
| `raw-body` | 3.0.2 | MIT |
| `react` | 19.3.1 | MIT |
| `react-devtools-core` | 6.1.5 | MIT |
| `react-dom` | 19.3.1 | MIT |
| `react-easy-crop` | 6.2.5 | MIT |
| `react-email` | 6.11.13 | MIT |
| `react-fast-compare` | 3.2.2 | MIT |
| `react-freeze` | 1.0.4 | MIT |
| `react-is` | 17.0.2, 18.3.1, 19.3.1 | MIT |
| `react-markdown` | 10.1.0 | MIT |
| `react-native` | 0.88.1 | MIT |
| `react-native-drawer-layout` | 4.2.12 | MIT |
| `react-native-gesture-handler` | 3.5.0 | MIT |
| `react-native-is-edge-to-edge` | 1.3.1 | MIT |
| `react-native-keyboard-controller` | 1.23.0 | MIT |
| `react-native-reanimated` | 4.7.1 | MIT |
| `react-native-safe-area-context` | 5.11.1 | MIT |
| `react-native-screens` | 4.30.1 | MIT |
| `react-native-svg` | 15.16.1 | MIT |
| `react-native-worklets` | 0.13.1 | MIT |
| `react-reconciler` | 0.34.0 | MIT |
| `react-refresh` | 0.14.2 | MIT |
| `react-remove-scroll` | 2.7.2 | MIT |
| `react-remove-scroll-bar` | 2.3.8 | MIT |
| `react-style-singleton` | 2.2.3 | MIT |
| `react-window` | 2.5.3 | MIT |
| `readdirp` | 5.1.1 | MIT |
| `recast` | 0.23.21 | MIT |
| `redent` | 3.0.0 | MIT |
| `redis-errors` | 1.2.0 | MIT |
| `reflect-metadata` | 0.2.2 | Apache-2.0 |
| `regenerate` | 1.5.0 | MIT |
| `regenerate-unicode-properties` | 10.3.0 | MIT |
| `regenerator-runtime` | 0.13.11 | MIT |
| `regexpu-core` | 6.5.4 | MIT |
| `regjsgen` | 0.8.0 | MIT |
| `regjsparser` | 0.14.1 | BSD-2-Clause |
| `remark-gfm` | 4.0.1 | MIT |
| `remark-parse` | 11.0.0 | MIT |
| `remark-rehype` | 11.1.2 | MIT |
| `remark-stringify` | 11.0.0 | MIT |
| `require-directory` | 2.1.1 | MIT |
| `require-from-string` | 2.0.2 | MIT |
| `reselect` | 5.3.0 | MIT |
| `resolve` | 1.22.14 | MIT |
| `resolve-cwd` | 3.0.0 | MIT |
| `resolve-from` | 4.0.0, 5.0.0 | MIT |
| `resolve-pkg-maps` | 1.0.0 | MIT |
| `resolve-workspace-root` | 2.0.1 | MIT |
| `restore-cursor` | 2.0.0, 5.1.0 | MIT |
| `resumable-stream` | 2.2.13 | ISC |
| `retry` | 0.13.1 | MIT |
| `reusify` | 1.1.0 | MIT |
| `rope-sequence` | 1.3.4 | MIT |
| `rou3` | 0.7.12, 0.9.2 | MIT |
| `router` | 2.2.0 | MIT |
| `rrweb-cssom` | 0.8.0 | MIT |
| `rtl-detect` | 1.1.2 | BSD-3-Clause |
| `run-applescript` | 7.1.0 | MIT |
| `run-parallel` | 1.2.0 | MIT |
| `safe-buffer` | 5.2.1 | MIT |
| `safer-buffer` | 2.1.2 | MIT |
| `sandbox-cli-detector` | 0.2.0 | MIT |
| `sanitize-html` | 2.18.2 | MIT |
| `sax` | 1.6.1 | BlueOak-1.0.0 |
| `saxes` | 6.0.0 | ISC |
| `scheduler` | 0.28.0 | MIT |
| `schema-utils` | 4.8.3 | MIT |
| `selderee` | 0.12.0 | MIT |
| `semver` | 6.3.2, 7.8.6 | ISC |
| `send` | 0.19.2, 1.2.1 | MIT |
| `serialize-error` | 2.1.0 | MIT |
| `seroval` | 1.6.12, 1.8.1 | MIT |
| `seroval-plugins` | 1.6.12, 1.8.0 | MIT |
| `serve-static` | 1.16.3, 2.2.1 | MIT |
| `server-only` | 0.0.1 | MIT |
| `set-cookie-parser` | 3.2.2 | MIT |
| `setprototypeof` | 1.2.0 | ISC |
| `sf-symbols-typescript` | 2.2.0 | MIT |
| `shadcn` | 4.23.0 | MIT |
| `sharp` | 0.35.5 | Apache-2.0 |
| `shebang-command` | 2.0.0 | MIT |
| `shebang-regex` | 3.0.0 | MIT |
| `shell-quote` | 1.12.0 | MIT |
| `side-channel` | 1.1.1 | MIT |
| `side-channel-list` | 1.0.1 | MIT |
| `side-channel-map` | 1.0.1 | MIT |
| `side-channel-weakmap` | 1.0.2 | MIT |
| `signal-exit` | 3.0.7, 4.1.0 | ISC |
| `simple-plist` | 1.3.1 | MIT |
| `simple-swizzle` | 0.2.4 | MIT |
| `sirv` | 3.0.2 | MIT |
| `sisteransi` | 1.0.5 | MIT |
| `slash` | 3.0.0 | MIT |
| `slugify` | 1.6.9 | MIT |
| `smart-buffer` | 4.2.0 | MIT |
| `socket.io` | 4.8.4 | MIT |
| `socket.io-adapter` | 2.5.8 | MIT |
| `socket.io-parser` | 4.2.7 | MIT |
| `socks` | 2.8.10 | MIT |
| `solid-js` | 1.9.19 | MIT |
| `source-map` | 0.5.7, 0.6.1 | BSD-3-Clause |
| `source-map-js` | 1.2.2 | BSD-3-Clause |
| `source-map-support` | 0.5.21 | MIT |
| `space-separated-tokens` | 2.0.2 | MIT |
| `split2` | 4.2.0 | ISC |
| `sprintf-js` | 1.0.3 | BSD-3-Clause |
| `stack-utils` | 2.0.6 | MIT |
| `stackframe` | 1.3.4 | MIT |
| `stacktrace-parser` | 0.1.11 | MIT |
| `standard-as-callback` | 2.1.0 | MIT |
| `standard-navigation` | 0.0.5 | MIT |
| `statuses` | 1.5.0, 2.0.2 | MIT |
| `std-env` | 4.3.0 | MIT |
| `stdin-discarder` | 0.2.2 | MIT |
| `stream-buffers` | 2.2.0 | Unlicense |
| `string-length` | 4.0.2 | MIT |
| `string-width` | 4.2.3, 5.1.2, 7.2.0 | MIT |
| `stringify-entities` | 4.0.4 | MIT |
| `stringify-object` | 5.0.0 | BSD-2-Clause |
| `strip-ansi` | 5.2.0, 6.0.1, 7.2.0 | MIT |
| `strip-bom` | 3.0.0, 4.0.0 | MIT |
| `strip-final-newline` | 2.0.0, 4.0.0 | MIT |
| `strip-indent` | 3.0.0 | MIT |
| `strip-json-comments` | 3.1.1 | MIT |
| `structured-headers` | 0.4.1 | MIT |
| `stubborn-fs` | 2.0.0 | MIT |
| `stubborn-utils` | 1.0.2 | MIT |
| `style-mod` | 4.1.4 | MIT |
| `style-to-object` | 2.0.2 | MIT |
| `supports-color` | 5.5.0, 7.2.0, 8.1.1, 10.2.2 | MIT |
| `supports-hyperlinks` | 2.3.0 | MIT |
| `supports-preserve-symlinks-flag` | 1.0.0 | MIT |
| `swr` | 2.5.1 | MIT |
| `symbol-tree` | 3.2.4 | MIT |
| `synckit` | 0.11.13 | MIT |
| `systeminformation` | 5.33.22 | MIT |
| `tagged-tag` | 1.0.0 | MIT |
| `tailwindcss` | 4.3.5 | MIT |
| `tapable` | 2.3.4 | MIT |
| `terminal-link` | 2.1.1 | MIT |
| `terser` | 5.51.2 | BSD-2-Clause |
| `test-exclude` | 7.0.2 | ISC |
| `test-renderer` | 1.3.0 | MIT |
| `throat` | 5.0.0 | MIT |
| `throttleit` | 2.1.0 | MIT |
| `tiny-invariant` | 1.3.3 | MIT |
| `tinybench` | 6.2.3 | MIT |
| `tinyexec` | 1.3.1 | MIT |
| `tinyglobby` | 0.2.17 | MIT |
| `tinyrainbow` | 3.2.0 | MIT |
| `tldts` | 6.1.86 | MIT |
| `tldts-core` | 6.1.86 | MIT |
| `tmpl` | 1.0.5 | BSD-3-Clause |
| `to-regex-range` | 5.0.1 | MIT |
| `toidentifier` | 1.0.1 | MIT |
| `tokenx` | 2.2.0 | MIT |
| `toqr` | 0.1.1 | MIT |
| `totalist` | 3.0.1 | MIT |
| `tough-cookie` | 5.1.2 | BSD-3-Clause |
| `tr46` | 5.1.1 | MIT |
| `trim-lines` | 3.0.1 | MIT |
| `trough` | 2.2.0 | MIT |
| `ts-morph` | 26.0.0 | MIT |
| `ts-pattern` | 5.9.2 | MIT |
| `tsconfig-paths` | 4.2.0 | MIT |
| `tslib` | 1.14.1, 2.9.1 | 0BSD |
| `tsx` | 4.23.15 | MIT |
| `tsyringe` | 4.10.0 | MIT |
| `tw-animate-css` | 1.4.0 | MIT |
| `type-detect` | 4.0.8 | MIT |
| `type-fest` | 0.7.1, 0.21.3, 4.41.0, 5.10.0 | (MIT OR CC0-1.0) |
| `type-is` | 2.1.0 | MIT |
| `uint8array-extras` | 1.6.0 | MIT |
| `undici` | 6.29.1, 7.30.2 | MIT |
| `undici-types` | 8.9.0 | MIT |
| `unicode-canonical-property-names-ecmascript` | 2.0.1 | MIT |
| `unicode-match-property-ecmascript` | 2.0.0 | MIT |
| `unicode-match-property-value-ecmascript` | 2.2.1 | MIT |
| `unicode-property-aliases-ecmascript` | 2.2.0 | MIT |
| `unicorn-magic` | 0.3.0 | MIT |
| `unified` | 11.0.5 | MIT |
| `unimodules-app-loader` | 58.0.2 | MIT |
| `unique-names-generator` | 4.7.1 | MIT |
| `unist-util-is` | 6.0.1 | MIT |
| `unist-util-position` | 5.0.0 | MIT |
| `unist-util-stringify-position` | 4.0.0 | MIT |
| `unist-util-visit` | 5.2.0 | MIT |
| `unist-util-visit-parents` | 6.1.0 | MIT |
| `universalify` | 2.0.1 | MIT |
| `unpipe` | 1.0.0 | MIT |
| `unrs-resolver` | 1.13.0 | MIT |
| `update-browserslist-db` | 1.3.4 | MIT |
| `use-callback-ref` | 1.3.3 | MIT |
| `use-latest-callback` | 0.2.6 | MIT |
| `use-sidecar` | 1.1.3 | MIT |
| `use-sync-external-store` | 1.7.0 | MIT |
| `usehooks-ts` | 3.1.1 | MIT |
| `util-deprecate` | 1.0.2 | MIT |
| `utils-merge` | 1.0.1 | MIT |
| `uuid` | 14.0.3 | MIT |
| `v8-to-istanbul` | 9.3.0 | ISC |
| `validate-npm-package-name` | 5.0.1, 7.0.2 | ISC |
| `vary` | 1.1.2 | MIT |
| `vfile` | 6.0.3 | MIT |
| `vfile-message` | 4.0.4 | MIT |
| `vitest` | 5.1.0 | MIT |
| `vlq` | 1.0.1 | MIT |
| `w3c-keyname` | 2.2.8 | MIT |
| `w3c-xmlserializer` | 5.0.0 | MIT |
| `walker` | 1.0.8 | Apache-2.0 |
| `warn-once` | 0.1.1 | MIT |
| `wcwidth` | 1.0.1 | MIT |
| `webidl-conversions` | 7.0.0 | BSD-2-Clause |
| `whatwg-encoding` | 3.1.1 | MIT |
| `whatwg-fetch` | 3.6.20 | MIT |
| `whatwg-mimetype` | 4.0.0 | MIT |
| `whatwg-url` | 14.2.0 | MIT |
| `whatwg-url-minimum` | 0.2.0 | MIT |
| `when-exit` | 2.1.5 | MIT |
| `which` | 2.0.2, 4.0.0 | ISC |
| `why-is-node-running` | 3.2.1 | MIT |
| `wildcard-match` | 5.1.6 | ISC |
| `wink-porter2-stemmer` | 2.0.1 | MIT |
| `wrap-ansi` | 7.0.0, 8.1.0 | MIT |
| `wrappy` | 1.0.2 | ISC |
| `write-file-atomic` | 5.0.1 | ISC |
| `ws` | 7.5.14, 8.21.3, 8.23.0 | MIT |
| `wsl-utils` | 1.0.1 | MIT |
| `xcode` | 4.0.0 | Apache-2.0 |
| `xdg-app-paths` | 5.1.0, 5.5.1 | MIT |
| `xdg-portable` | 7.3.0 | MIT |
| `xml-name-validator` | 5.0.0 | Apache-2.0 |
| `xml2js` | 0.6.0 | MIT |
| `xmlbuilder` | 11.0.1, 15.1.1 | MIT |
| `xmlchars` | 2.2.0 | MIT |
| `xtend` | 4.0.2 | MIT |
| `y18n` | 5.0.8 | ISC |
| `yallist` | 3.1.1 | ISC |
| `yaml` | 1.10.3, 2.9.1 | ISC |
| `yargs` | 17.7.3 | MIT |
| `yargs-parser` | 21.1.1 | ISC |
| `yocto-queue` | 0.1.0 | MIT |
| `yocto-spinner` | 1.2.2 | MIT |
| `yoctocolors` | 2.2.0 | MIT |
| `yuku-core` | 0.19.0 | MIT |
| `yuku-parser` | 0.19.0 | MIT |
| `zod` | 4.6.7 | MIT |
| `zod-to-json-schema` | 3.25.2 | ISC |
| `zustand` | 5.1.0 | MIT |
| `zwitch` | 2.0.4 | MIT |
