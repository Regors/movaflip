import {packager} from '@electron/packager'
import {flipFuses, FuseVersion, FuseV1Options} from '@electron/fuses'
import path from 'node:path'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
const {devDependencies} = JSON.parse(await readFile('package.json','utf8'))
const [platform=process.platform,arch=process.arch] = process.argv.slice(2)
// "Select and press" needs koffi's native build for the target. npm installs
// only the host's, so build each platform on that platform (see the CI) or
// add the package by hand: npm install --no-save @koromix/koffi-<platform>-<arch>
const native = `node_modules/@koromix/koffi-${platform}-${arch}`
if (!existsSync(native)) {
  console.error(`Missing ${native}: MovaFlip for ${platform}-${arch} would fall back to manual copying.`)
  if (!process.env.MOVAFLIP_ALLOW_FALLBACK) process.exit(1)
}
const bundles = await packager({
  name: 'MovaFlip', dir: '.', out: 'release', platform, arch, overwrite:true,
  appBundleId:'app.movaflip.layout', appCategoryType:'public.app-category.productivity',
  icon:'assets/icon', asar:{unpack:'**/*.node'}, prune:false,
  electronVersion:devDependencies.electron,
  electronZipDir:process.env.MOVAFLIP_ELECTRON_ZIPS ?? process.env.LUMA_ELECTRON_ZIPS,
  // Only what runs: the app, its pages, tray icons, licences, and koffi with
  // the native build for this platform (npm installs only the matching one).
  ignore: [/^\/(?!desktop(?:\/|$)|dist(?:\/|$)|assets(?:\/|$)|package\.json$|NOTICES\.md$|licenses(?:\/|$)|node_modules(?:\/|$))/,
    /^\/node_modules\/(?!koffi(?:\/|$)|@koromix(?:\/|$)|uiohook-napi(?:\/|$)|node-gyp-build(?:\/|$))/, /^\/assets\/(?!tray)/,
    new RegExp(`^/node_modules/uiohook-napi/(?:src|libuiohook|binding\\.gyp|prebuilds/(?!${platform}-${arch}(?:/|$)))`),
    /^\/node_modules\/koffi\/(?:vendor|doc)(?:\/|$)/,
    new RegExp(`^/node_modules/@koromix/(?!koffi-${platform}-${arch}(?:/|$))`)],
})
// Harden the binary: no running as plain Node, no NODE_OPTIONS or inspector
// flags, and only the bundled app.asar, checked against its hash. Signing
// (later) seals this; until then it stops casual patching of the app files.
for (const bundle of bundles) {
  const binary = platform === 'darwin' ? path.join(bundle, 'MovaFlip.app') : path.join(bundle, platform === 'win32' ? 'MovaFlip.exe' : 'MovaFlip')
  await flipFuses(binary, {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: platform === 'darwin',
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: platform !== 'linux',
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.EnableCookieEncryption]: true
  })
}
console.log(bundles)
