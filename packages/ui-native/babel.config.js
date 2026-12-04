// Tests only. In the apps, Metro compiles this package with each app's own
// babel config (NativeWind jsxImportSource included).
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
