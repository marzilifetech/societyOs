// Local rules for footguns this repo has already stepped on. Each rule says
// which incident it exists for, so it can be deleted when the cause is gone.

/** @type {import('eslint').Rule.RuleModule} */
const noConstantsIsDevice = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow `Constants.isDevice` from expo-constants — the field was removed and is always undefined.',
    },
    messages: {
      removed:
        '`Constants.isDevice` no longer exists in expo-constants (always undefined), so this check is always false on real phones. ' +
        'It silently stopped staff-app from ever registering a push token. Use `Device.isDevice` from expo-device if you truly need it.',
    },
    schema: [],
  },
  create(context) {
    /** Local names bound to expo-constants' default export. */
    const constantsNames = new Set();
    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'expo-constants') return;
        for (const spec of node.specifiers) {
          if (spec.type === 'ImportDefaultSpecifier' || spec.type === 'ImportNamespaceSpecifier') {
            constantsNames.add(spec.local.name);
          }
        }
      },
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          constantsNames.has(node.object.name) &&
          !node.computed &&
          node.property.type === 'Identifier' &&
          node.property.name === 'isDevice'
        ) {
          context.report({ node, messageId: 'removed' });
        }
      },
      VariableDeclarator(node) {
        // const { isDevice } = Constants;
        if (
          node.id.type === 'ObjectPattern' &&
          node.init?.type === 'Identifier' &&
          constantsNames.has(node.init.name) &&
          node.id.properties.some(
            (p) =>
              p.type === 'Property' && p.key.type === 'Identifier' && p.key.name === 'isDevice',
          )
        ) {
          context.report({ node, messageId: 'removed' });
        }
      },
    };
  },
};

module.exports = {
  meta: { name: '@marzi/eslint-plugin-local' },
  rules: { 'no-constants-is-device': noConstantsIsDevice },
};
