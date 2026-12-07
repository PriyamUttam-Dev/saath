// Signs release builds with the same Play upload key as the first Android app, so this one installs as an update.
// The key and its passwords stay in client/android (off git); nothing secret is written here.
const { withAppBuildGradle } = require('expo/config-plugins')

const SIGNING = `
    def saathKeys = rootProject.file("../../client/android/keystore.properties")
    def saathKey = new Properties()
    if (saathKeys.exists()) saathKey.load(new FileInputStream(saathKeys))
    signingConfigs {
        saath {
            if (saathKeys.exists()) {
                storeFile new File(saathKeys.parentFile, saathKey["storeFile"])
                storePassword saathKey["storePassword"]
                keyAlias saathKey["keyAlias"]
                keyPassword saathKey["keyPassword"]
            }
        }
`

module.exports = (config) => withAppBuildGradle(config, (mod) => {
  let gradle = mod.modResults.contents
  if (!gradle.includes('saathKeys')) {
    gradle = gradle.replace(/\n\s*signingConfigs \{\n/, `\n${SIGNING}`)
    gradle = gradle.replace(/(release \{[^}]*?)signingConfig signingConfigs\.debug/, '$1signingConfig saathKeys.exists() ? signingConfigs.saath : signingConfigs.debug')
  }
  mod.modResults.contents = gradle
  return mod
})

// The server names its alert icon ic_stat_saath (the first app's name for it). expo-notifications calls its copy
// notification_icon, so the same picture is added under the server's name too.
const { withDangerousMod } = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')

const withAlertIcon = (config) => withDangerousMod(config, ['android', (mod) => {
  const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/drawable-xxxhdpi')
  fs.mkdirSync(dir, { recursive: true })
  fs.copyFileSync(path.join(mod.modRequest.projectRoot, 'assets/notification-icon.png'), path.join(dir, 'ic_stat_saath.png'))
  return mod
}])

const withSigning = module.exports
module.exports = (config) => withAlertIcon(withSigning(config))
