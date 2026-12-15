// Learn more https://docs.expo.dev/guides/customizing-metro
const fs = require("fs");
const path = require("path");
const gracefulFs = require("graceful-fs");
const { FileStore } = require("metro-cache");
const { getDefaultConfig } = require("expo/metro-config");

// Windows hits EMFILE when Metro's cache store opens thousands of `.mp`
// files in parallel (web + SSR + native). Queue the extras instead of crashing.
gracefulFs.gracefulify(fs);

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Windows export workers can stall before their first transform. In-process
// transforms complete reliably; keep the existing worker count for development.
const windowsExport = process.platform === "win32" && process.argv.includes("export");
config.maxWorkers = windowsExport ? 0 : process.platform === "win32" ? 2 : Math.min(4, config.maxWorkers || 4);

if (process.platform === "win32") {
  // Keep the transform cache on disk. An empty cacheStores list makes every
  // code change retransform the whole graph, and the phone drops the request
  // before that finishes. graceful-fs above queues the file opens so Windows
  // does not throw EMFILE.
  config.cacheStores = [
    new FileStore({
      root: path.join(__dirname, ".metro-cache"),
    }),
  ];
  if (config.watcher?.unstable_autoSaveCache) {
    config.watcher.unstable_autoSaveCache.enabled = false;
  }
}

const existingBlock = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlock)
    ? existingBlock
    : existingBlock
      ? [existingBlock]
      : []),
  /[\\/]assets[\\/]benefits[\\/]_tmp_[^\\/]+[\\/].*/,
  /[\\/]archive[\\/].*/,
];

// ---------------------------------------------------------------------------
// Fix: react-native-svg v15 ships a `"react-native": "src/index.ts"` field
// in its package.json.  Metro follows that entry point and then fails to
// resolve internal relative imports (e.g. `./lib/extract/types`) on Windows.
//
// We intercept every request whose origin is inside react-native-svg/src and
// redirect the root import to the pre-compiled CommonJS build instead.
// ---------------------------------------------------------------------------
const rnsvgCommonJS = path.resolve(
  __dirname,
  "node_modules",
  "react-native-svg",
  "lib",
  "commonjs",
  "index.js",
);

// thinking-orbs 0.3.2 nests its export conditions (`import.default`).
// Metro fails that package instead of using dist/index.es.js.
const thinkingOrbsWeb = path.resolve(
  __dirname,
  "node_modules",
  "thinking-orbs",
  "dist",
  "index.es.js",
);

const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // SSR selects tslib's Node ESM wrapper, whose default import of its
  // __esModule-marked CommonJS file is undefined under Metro interop.
  // Use tslib's equivalent, self-contained ESM entry for web and SSR.
  if (moduleName === "tslib" && platform === "web") {
    return {
      filePath: require.resolve("tslib/tslib.es6.mjs"),
      type: "sourceFile",
    };
  }

  // When anything imports "react-native-svg" by name, send it straight to
  // the pre-compiled CommonJS bundle so Metro never enters the src/ tree.
  if (moduleName === "react-native-svg") {
    return { filePath: rnsvgCommonJS, type: "sourceFile" };
  }

  if (moduleName === "thinking-orbs") {
    return { filePath: thinkingOrbsWeb, type: "sourceFile" };
  }

  // glisse is a DOM/web-only Liquid Glass library. Resolve directly to its
  // compiled CJS entry on web (works in both Metro SPA and Node static SSR)
  // and guard against accidental native bundling on iOS/Android.
  if (moduleName === "glisse") {
    if (platform !== "web") {
      throw new Error(
        'glisse is web-only and must only be imported from ".web.tsx" modules.',
      );
    }
    return {
      filePath: path.resolve(__dirname, "node_modules/glisse/dist/index.cjs"),
      type: "sourceFile",
    };
  }
  if (moduleName === "glisse/styles.css") {
    return {
      filePath: path.resolve(__dirname, "node_modules/glisse/dist/styles.css"),
      type: "sourceFile",
    };
  }

  // Native SVG rendering shares the orb math without importing its DOM renderer.
  if (moduleName === "thinking-orbs/engine") {
    return {
      filePath: path.resolve(__dirname, "node_modules/thinking-orbs/dist/engine.cjs"),
      type: "sourceFile",
    };
  }

  // The ESM entry imports metadata.min.json.js, which Metro cannot resolve.
  // The CommonJS entry loads the same metadata as JSON.
  if (moduleName === "libphonenumber-js") {
    return {
      filePath: path.resolve(__dirname, "node_modules/libphonenumber-js/index.cjs"),
      type: "sourceFile",
    };
  }
  if (
    moduleName === "libphonenumber-js/examples.mobile.json" ||
    moduleName === "libphonenumber-js/mobile/examples"
  ) {
    return {
      filePath: path.resolve(__dirname, "node_modules/libphonenumber-js/examples.mobile.json"),
      type: "sourceFile",
    };
  }

  // Default resolver
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

// Allow local OAuth popups to close and send session tokens back to the main window
config.server = {
  enhanceMiddleware: (metroMiddleware) => {
    return (req, res, next) => {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
      return metroMiddleware(req, res, next);
    };
  },
};

module.exports = config;
