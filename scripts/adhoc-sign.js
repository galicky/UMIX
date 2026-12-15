// electron-builder afterPack hook.
// Without a signing certificate (e.g. on CI) the macOS bundle ends up with a broken
// signature, and Gatekeeper reports the downloaded app as "damaged". An ad-hoc
// signature ties to no identity but keeps the bundle valid.
// When a real certificate is configured, electron-builder re-signs over this.
const { execFileSync } = require("child_process");
const path = require("path");

exports.default = async function adhocSign(context) {
  if (context.electronPlatformName !== "darwin") return;
  const app = path.join(context.appOutDir, context.packager.appInfo.productFilename + ".app");
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], { stdio: "inherit" });
};
