const { readFile, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

const rule = "-keepclassmembers class androidx.work.impl.WorkDatabase_Impl { public <init>(); }";

module.exports = function withWorkManagerProguard(config) {
  return withDangerousMod(config, ["android", async (config) => {
    const path = join(config.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
    const contents = await readFile(path, "utf8");
    if (!contents.includes(rule)) {
      // AndroidX Room calls this generated constructor by reflection.
      await writeFile(path, `${contents.trimEnd()}\n\n${rule}\n`);
    }
    return config;
  }]);
};
