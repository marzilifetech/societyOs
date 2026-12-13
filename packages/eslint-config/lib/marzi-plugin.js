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

// React Native components that NativeWind's JSX wrapper (react-native-css-interop
// 0.1.22) swaps for a plain `(props) => interop(..., ref = undefined)` function.
// On RN 0.81 / React 19 these take `ref` as an ordinary prop, and the wrapper
// spreads `ref: undefined` over it — so the ref is null on a phone. Jest never
// sees it: the wrapper skips its component registry under NODE_ENV=test.
// Pressable is memo()'d, which the wrapper forwardRef's, so it is not listed.
const REF_DROPPING_COMPONENTS = new Set([
  'ActivityIndicator',
  'Image',
  'SafeAreaView',
  'ScrollView',
  'Switch',
  'Text',
  'TextInput',
  'TouchableHighlight',
  'TouchableOpacity',
  'TouchableWithoutFeedback',
  'View',
]);

/** @type {import('eslint').Rule.RuleModule} */
const refNeedsCssInteropOff = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require `cssInterop={false}` on a React Native element that takes a `ref`, because NativeWind drops the ref on a phone.',
    },
    messages: {
      refDropped:
        "NativeWind's JSX wrapper drops this `ref` on RN 0.81, so it is null on a phone (tests still pass). " +
        'It once meant tapping the PIN field never brought the keyboard back. Add `cssInterop={false}` and style it with `style`.',
      classNameIgnored:
        '`cssInterop={false}` turns class names off for this element, so this one would be silently ignored. Use `style` instead.',
    },
    schema: [],
  },
  create(context) {
    /** Local name → React Native component name, for named imports. */
    const named = new Map();
    /** Local names bound to the whole module (`import * as RN`). */
    const namespaces = new Set();

    /** @returns {string | null} the RN component an element name refers to */
    function resolve(name) {
      if (name.type === 'JSXIdentifier') return named.get(name.name) ?? null;
      if (
        name.type === 'JSXMemberExpression' &&
        name.object.type === 'JSXIdentifier' &&
        namespaces.has(name.object.name)
      ) {
        return name.property.name;
      }
      return null;
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react-native') return;
        for (const spec of node.specifiers) {
          if (spec.type === 'ImportSpecifier' && spec.imported.type === 'Identifier') {
            named.set(spec.local.name, spec.imported.name);
          } else if (spec.type === 'ImportNamespaceSpecifier') {
            namespaces.add(spec.local.name);
          }
        }
      },
      JSXOpeningElement(node) {
        const component = resolve(node.name);
        if (!component || !REF_DROPPING_COMPONENTS.has(component)) return;

        const attrs = node.attributes.filter((a) => a.type === 'JSXAttribute');
        const attr = (n) => attrs.find((a) => a.name.type === 'JSXIdentifier' && a.name.name === n);
        if (!attr('ref')) return;

        const optOut = attr('cssInterop');
        const optedOut =
          optOut?.value?.type === 'JSXExpressionContainer' &&
          optOut.value.expression.type === 'Literal' &&
          optOut.value.expression.value === false;
        if (!optedOut) {
          context.report({ node, messageId: 'refDropped' });
          return;
        }

        const classProp = attrs.find(
          (a) => a.name.type === 'JSXIdentifier' && /(^c|C)lassName$/.test(a.name.name),
        );
        if (classProp) context.report({ node: classProp, messageId: 'classNameIgnored' });
      },
    };
  },
};

module.exports = {
  meta: { name: '@marzi/eslint-plugin-local' },
  rules: {
    'no-constants-is-device': noConstantsIsDevice,
    'ref-needs-css-interop-off': refNeedsCssInteropOff,
  },
};
