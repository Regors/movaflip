const fs = require('node:fs')
const path = require('node:path')

// Copy the old Luma data folder (settings, personal dictionary, window state)
// into the new MovaKey one, once. The saved cloud key stays behind: the OS key
// store binds it to the old app name, so the person signs in again.
function migrate(legacy, target) {
  if (fs.existsSync(path.join(target,'Local Storage')) || !fs.existsSync(legacy)) return false
  try {
    fs.cpSync(legacy, target, {recursive:true, force:false,
      filter:file=>!/(?:^|[\\/])(?:assistant\.bin(?:\.tmp)?|Singleton\w*)$/.test(file)})
    return true
  } catch { return false }
}
module.exports = {migrate}
