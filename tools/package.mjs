import {packager} from '@electron/packager'
import {readFile} from 'node:fs/promises'
const {devDependencies} = JSON.parse(await readFile('package.json','utf8'))
const [platform=process.platform,arch=process.arch] = process.argv.slice(2)
const bundles = await packager({
  name: 'MovaKey', dir: '.', out: 'release', platform, arch, overwrite:true,
  appBundleId:'app.movakey.layout', appCategoryType:'public.app-category.productivity',
  icon:'assets/icon', asar:true, prune:false,
  electronVersion:devDependencies.electron,
  electronZipDir:process.env.MOVAKEY_ELECTRON_ZIPS ?? process.env.LUMA_ELECTRON_ZIPS,
  ignore: [/^\/(?!desktop(?:\/|$)|dist(?:\/|$)|package\.json$|NOTICES\.md$|licenses(?:\/|$))/],
})
console.log(bundles)
