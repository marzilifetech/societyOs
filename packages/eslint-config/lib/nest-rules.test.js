// Run: node lib/nest-rules.test.js (also run by `pnpm test` in this package).
//
// Pins the backend's inline-@Body() ban. For its first year the selector
// never matched — 42 inline body types passed lint while the docs called it
// an error — because a parameter's decorator sits INSIDE the parameter node,
// not beside it. These cases fail if the selector stops matching again.
const { RuleTester } = require('eslint');
const tsParser = require('@typescript-eslint/parser');

const { INLINE_BODY_SELECTOR } = require('./rules');

const tester = new RuleTester({
  languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: 'module' },
});

const coreRule = require('eslint/use-at-your-own-risk').builtinRules.get('no-restricted-syntax');

const options = [{ selector: INLINE_BODY_SELECTOR, message: 'inline body' }];

tester.run('no-restricted-syntax: inline @Body()', coreRule, {
  valid: [
    { code: 'class C { update(@Body() dto: UpdateStatusDto) {} }', options },
    { code: "class C { list(@Query() q: { page: string }, @Param('id') id: string) {} }", options },
    { code: 'function plain(body: { status: string }) { return body; }', options },
  ],
  invalid: [
    {
      code: 'class C { update(@Body() body: { status: string }) {} }',
      options,
      errors: [{ message: 'inline body' }],
    },
    {
      code: "class C { send(@Param('id') id: string, @Body() dto: { to: string; text?: string }) {} }",
      options,
      errors: [{ message: 'inline body' }],
    },
    {
      code: "class C { patch(@Body('note') note: { text: string }) {} }",
      options,
      errors: [{ message: 'inline body' }],
    },
  ],
});

console.log('nest rules: all RuleTester cases pass');
