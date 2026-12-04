/**
 * Codemod `text-import` (plan §4.5): React Native's `Text` → @marzi/ui-native's.
 *
 * ui-native's Text is a drop-in superset — every RN prop works — that draws
 * the brand face (Bricolage, one file per weight) once fonts load, keeps the
 * system face for Indic scripts, and caps OS font scaling at 2×. It changes
 * nothing else: no size, no colour unless a `variant`/`tone` is passed, and a
 * NativeWind font class still owns the face.
 *
 * Only the import moves; JSX is untouched. An alias is kept
 * (`Text as RNText`), an existing @marzi/ui-native import is joined, and a
 * react-native import that only held Text is removed. `TextInput`,
 * `Animated.Text` and type imports are not touched.
 *
 * Usage (dry run first):
 *   npx jscodeshift -t scripts/codemods/text-import.cjs --extensions=tsx,ts \
 *     --parser=tsx --dry --print apps/<app>/app apps/<app>/src
 * Tests: node --test scripts/codemods/text-import.test.mjs
 */
const UI_NATIVE = '@marzi/ui-native';

module.exports = function textImport(file, api) {
  const j = api.jscodeshift;
  const root = j(file.source);

  const fromUiNative = root.find(j.ImportDeclaration, {
    source: { value: UI_NATIVE },
    importKind: (kind) => kind !== 'type',
  });
  const alreadyThere = fromUiNative
    .find(j.ImportSpecifier, { imported: { name: 'Text' } })
    .size();
  if (alreadyThere > 0) return undefined;

  let local = null;
  let rnImport = null;
  root
    .find(j.ImportDeclaration, { source: { value: 'react-native' } })
    .filter((path) => path.node.importKind !== 'type')
    .forEach((path) => {
      const specifiers = path.node.specifiers ?? [];
      const text = specifiers.find(
        (s) =>
          s.type === 'ImportSpecifier' && s.imported.name === 'Text' && s.importKind !== 'type',
      );
      if (!text) return;
      local = text.local ? text.local.name : 'Text';
      path.node.specifiers = specifiers.filter((s) => s !== text);
      rnImport = path;
    });
  if (!local) return undefined;

  const specifier =
    local === 'Text'
      ? j.importSpecifier(j.identifier('Text'))
      : j.importSpecifier(j.identifier('Text'), j.identifier(local));

  if (fromUiNative.size() > 0) {
    const decl = fromUiNative.get().node;
    decl.specifiers = [...(decl.specifiers ?? []), specifier];
  } else {
    j(rnImport).insertAfter(j.importDeclaration([specifier], j.literal(UI_NATIVE)));
  }
  if (rnImport.node.specifiers.length === 0) j(rnImport).remove();

  return root.toSource({ quote: 'single' });
};

module.exports.parser = 'tsx';
