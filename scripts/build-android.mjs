// Builds the Android APK (debug): web build, Capacitor sync, Gradle. Result: android-apk/Chessgraal.apk.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const run = (command, cwd = root) => execSync(command, { cwd, stdio: "inherit", env });

const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
const jdkRoot = "C:\\Program Files\\Microsoft";
const jdk = process.env.JAVA_HOME || (existsSync(jdkRoot) ? readdirSync(jdkRoot).filter((name) => name.startsWith("jdk-21")).map((name) => join(jdkRoot, name))[0] : undefined);
if (!existsSync(sdk)) throw new Error(`SDK Android introuvable : ${sdk}`);
if (!jdk) throw new Error("JDK 21 introuvable (winget install Microsoft.OpenJDK.21).");
const env = { ...process.env, ANDROID_HOME: sdk, JAVA_HOME: jdk };

writeFileSync(join(root, "android", "local.properties"), `sdk.dir=${sdk.replaceAll("\\", "/")}\n`);
run("npm run build");
// Source maps are only of use to Sentry, which reads them from the website: no weight added to the APK.
for (const file of readdirSync(join(root, "dist"), { recursive: true })) if (file.endsWith(".map")) rmSync(join(root, "dist", file));
run("npx cap sync android");
run(process.platform === "win32" ? ".\\gradlew.bat assembleDebug" : "./gradlew assembleDebug", join(root, "android"));

mkdirSync(join(root, "android-apk"), { recursive: true });
copyFileSync(join(root, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk"), join(root, "android-apk", "Chessgraal.apk"));
console.log("\nAPK prêt : android-apk/Chessgraal.apk");
