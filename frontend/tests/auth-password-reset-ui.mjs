// Exercises the real modal with controlled Clerk responses, including hard-to-create breach states.
import { build } from "../../backend/node_modules/esbuild/lib/main.js";
import { chromium, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..");
const out = path.resolve(root, "../artifacts/auth-reset");
await mkdir(out, { recursive: true });
const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {StudentlyAuthModal} from './components/auth/StudentlyAuthModal';
function Host(){const [visible,setVisible]=useState(true);return <StudentlyAuthModal visible={visible}
onClose={()=>setVisible(false)} onSuccess={()=>{window.completed=true}}/>}
createRoot(document.getElementById('root')).render(<Host/>);`;
const stubs = {
  clerk: `const scenario=new URLSearchParams(location.search).get('case');window.calls=[];window.events=[];
const fail=code=>{throw {errors:[{code,longMessage:'Clerk validation failed'}]};};
const signIn={status:null,createdSessionId:null,
async create(p){window.calls.push(['signIn.create',p.strategy||'password']);
if(p.strategy==='reset_password_email_code'){this.status='needs_first_factor';return this;}
if(scenario==='breached-login')fail('form_password_pwned');
this.status='complete';this.createdSessionId='sess_test';return this;},
async attemptFirstFactor(p){window.calls.push(['attemptFirstFactor',p.strategy]);
if(p.code!=='424242')fail('form_code_incorrect');
if(scenario==='reset-weak'&&!window.weakSeen){window.weakSeen=true;fail('form_password_not_strong_enough');}
this.status='complete';this.createdSessionId='sess_test';return this;}};
const signUp={status:null,createdSessionId:null,
async create(){window.calls.push(['signUp.create']);
if(scenario==='breached-signup')fail('form_password_pwned');
if(scenario==='weak-signup')fail('form_password_not_strong_enough');
if(scenario==='existing')fail('form_identifier_exists');return this;},
async prepareEmailAddressVerification(){window.calls.push(['prepareEmailAddressVerification']);},
async attemptEmailAddressVerification(){this.status='complete';this.createdSessionId='sess_test';return this;}};
const clerk={loaded:true,client:{signIn,signUp}};
export const useClerk=()=>clerk;export const useAuth=()=>({isLoaded:true});export const useOAuth=({strategy})=>({startOAuthFlow:async()=>{
window.calls.push(['oauth',strategy]);return {authSessionResult:{type:'cancel'}};}});`,
  web: `export const maybeCompleteAuthSession=()=>{};`,
  auth: `export const useAuthSession=()=>({syncWithBackend:async()=>({id:'user_test'})});`,
  userApi: `export class UserApiError extends Error{}`,
  clerkAuth: `export const isAlreadySignedInError=()=>false;
export const activateClerkSession=async(_clerk,id)=>{window.calls.push(['activate',id]);};
export const completeOAuthSession=async()=>false;export const startWebOAuthRedirect=async(_c,s)=>{window.calls.push(['oauth',s]);};`,
  enabled: `export const CLERK_SETUP_MESSAGE='setup';export const useClerkEnabled=()=>true;`,
  session: `export const getLastAuthProvider=async()=>null;export const setLastAuthProvider=async()=>{};
export const setPendingAuthProvider=async()=>{};`,
  icons: `export const Ionicons=()=>null;`,
  safeArea: `export const useSafeAreaInsets=()=>({top:0,bottom:0,left:0,right:0});
export const SafeAreaProvider=({children})=>children;export const SafeAreaView=({children})=>children;`,
  network: `export const useNetwork=()=>({isOnline:true,isOffline:false,refreshConnectivity:async()=>true,subscribeReconnect:()=>()=>{}});`,
  analytics: `export const track=(name,props)=>window.events.push([name,props]);`,
};
const bundle = await build({
  absWorkingDir: root, stdin: { contents: entry, loader: "tsx", resolveDir: root }, bundle: true, write: false,
  format: "iife", platform: "browser", jsx: "automatic", loader: { ".png": "dataurl" },
  define: { "process.env.NODE_ENV": '"test"', __DEV__: "true" }, alias: { "react-native": "react-native-web" },
  plugins: [{ name: "auth-stubs", setup(b) {
    const rules = [[/^@clerk\/expo$/, "clerk"], [/^expo-web-browser$/, "web"], [/AuthSessionProvider$/, "auth"],
      [/auth\/userApi$/, "userApi"], [/lib\/clerkAuth$/, "clerkAuth"], [/lib\/clerkEnabled$/, "enabled"],
      [/lib\/session$/, "session"], [/^@expo\/vector-icons$/, "icons"],
      [/^react-native-safe-area-context$/, "safeArea"], [/NetworkProvider$/, "network"], [/analytics\/analytics$/, "analytics"]];
    for (const [filter, id] of rules) b.onResolve({ filter }, () => ({ path: id, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path: id }) => ({ contents: stubs[id], resolveDir: root, loader: "tsx" }));
  }}],
});
const server = createServer((req, res) => {
  if (req.url === "/bundle.js") { res.setHeader("content-type", "text/javascript"); res.end(bundle.outputFiles[0].text); return; }
  res.setHeader("content-type", "text/html");
  res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{font-family:Arial,sans-serif!important}body{margin:0;background:#eef1f5}</style><div id="root"></div><script src="/bundle.js"></script>');
});
server.listen(0, "127.0.0.1"); await once(server, "listening");
const browser = await chromium.launch({ channel: "msedge", headless: true });
const checks = [];
try {
  for (const width of [390, 1440]) {
    for (const scenario of ["breached-signup", "weak-signup", "existing", "breached-login", "reset-weak", "normal", "oauth"]) {
      const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 1000 } });
      const errors = []; page.on("pageerror", e => errors.push(e.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/?case=${scenario}`);
      const text = value => page.getByText(value, { exact: true }).last();
      const fill = (placeholder, value) => page.getByPlaceholder(placeholder).fill(value);
      const shot = state => process.env.CAPTURE_AUTH_SCREENSHOTS === "1"
        ? page.screenshot({ path: path.join(out, `mock-web-${width}-${state}.png`), animations: "disabled" })
        : Promise.resolve();
      await expect(page.getByLabel("Scale: 1.0 / 1.1")).toBeVisible();
      if (scenario === "oauth") {
        for (const provider of ["Google", "Apple", "Facebook"]) {
          await text("Continue with " + provider).click();
          await expect.poll(() => page.evaluate(() => window.calls.length)).toBeGreaterThan(0);
          assert((await page.evaluate(() => window.calls)).some(c => c[1] === "oauth_" + provider.toLowerCase()));
        }
        checks.push({ width, scenario, passed: true }); await page.close(); continue;
      }
      if (scenario === "breached-signup" || scenario === "weak-signup" || scenario === "existing") {
        await text("Sign up").click();
        await fill("Enter your email address", "test@example.com");
        await fill("Create a password", "Studently-Valid-827!");
        await fill("Re-enter your password", "Studently-Valid-827!");
        await text("Continue").click();
        if (scenario === "existing") {
          await expect(text("You already have an account")).toBeVisible(); await shot("already-exists");
          await text("Sign in").click(); await expect(page.getByPlaceholder("Enter your email address")).toHaveValue("test@example.com");
        } else {
          await expect(page.getByText(scenario === "breached-signup" ? /appeared in a data breach/ : "Clerk validation failed")).toBeVisible();
          assert.equal(await page.evaluate(() => window.calls.some(c => c[0] === "prepareEmailAddressVerification")), false);
        }
      } else {
        await shot("forgot-password");
        await fill("Enter your email address", "test@example.com");
        if (scenario !== "reset-weak") {
          await fill("Enter your password", "Studently-Valid-827!");
          await text("Sign in").click();
        }
        if (scenario === "breached-login") {
          await expect(page.getByText(/This password appeared in a data breach/)).toBeVisible();
          await shot("breached-password"); await text("Reset password").click();
          await expect(page.getByPlaceholder("Enter your email address")).toHaveValue("test@example.com");
        } else if (scenario === "reset-weak") {
          await text("Forgot password?").click(); await text("Send reset code").click();
          await fill("6-digit code", "424242"); await text("Continue").click();
          await fill("Create a password", "Studently-Changed-943!"); await fill("Re-enter your password", "Studently-Changed-943!");
          await text("Set password and sign in").click();
          await expect(page.getByText("Clerk validation failed")).toBeVisible();
          await text("Set password and sign in").click();
          await expect.poll(() => page.evaluate(() => window.completed)).toBe(true);
          checks.push({ width, scenario, passed: true }); await page.close(); continue;
        } else {
          await expect.poll(() => page.evaluate(() => window.completed)).toBe(true);
          checks.push({ width, scenario, passed: true }); await page.close(); continue;
        }
      }
      if (scenario === "breached-login" || scenario === "existing") {
        if (scenario === "existing") await text("Forgot password?").click();
        await text("Send reset code").click();
        await expect(page.getByPlaceholder("6-digit code")).toBeVisible(); await shot("reset-code");
        await fill("6-digit code", "111111"); await text("Continue").click();
        await expect(text("Set a new password")).toBeVisible(); await shot("new-password");
        await fill("Create a password", "Studently-Changed-943!"); await fill("Re-enter your password", "Studently-Changed-943!");
        await text("Set password and sign in").click();
        await expect(page.getByText(/Incorrect code|doesn't match/)).toBeVisible();
        await fill("6-digit code", "424242"); await text("Continue").click();
        await fill("Create a password", "Studently-Changed-943!"); await fill("Re-enter your password", "Studently-Changed-943!");
        await text("Set password and sign in").click();
        await expect.poll(() => page.evaluate(() => window.completed)).toBe(true);
        const events = await page.evaluate(() => window.events);
        assert.equal(events.filter(([name]) => name === "auth_password_reset_started").length, 1);
        assert.equal(events.filter(([name]) => name === "auth_password_reset_completed").length, 1);
        assert(!JSON.stringify(events).includes("test@example.com"));
      }
      assert.deepEqual(errors, []); checks.push({ width, scenario, passed: true }); await page.close();
    }
  }
  await writeFile(path.join(out, "mock-web-results.json"), JSON.stringify(checks, null, 2));
  console.log(`Passed ${checks.length} modal scenarios`);
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
