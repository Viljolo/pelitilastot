const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const sharedSrc = path.resolve(projectRoot, '../packages/shared/src');
const directSrc = path.resolve(projectRoot, 'src/direct');
const config = getDefaultConfig(projectRoot);

config.watchFolders = [path.resolve(projectRoot, '../packages/shared')];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const origin = context.originModulePath ?? '';
  // Shared code and the on-device adapters (src/direct) use Node-style `.js` specifiers.
  const fromShared = origin.startsWith(sharedSrc) || origin.startsWith(directSrc);
  const rewritten =
    fromShared && moduleName.startsWith('.') && moduleName.endsWith('.js')
      ? moduleName.slice(0, -3)
      : moduleName;
  if (defaultResolve) return defaultResolve(context, rewritten, platform);
  return context.resolveRequest(context, rewritten, platform);
};

module.exports = config;
