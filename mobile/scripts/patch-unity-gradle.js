// Automatically removes deprecated jcenter() from @azesmway/react-native-unity for Gradle 9+.
const fs = require('fs');
const path = require('path');

const gradlePath = path.join(
  __dirname,
  '..',
  'node_modules',
  '@azesmway',
  'react-native-unity',
  'android',
  'build.gradle',
);

if (fs.existsSync(gradlePath)) {
  const src = fs.readFileSync(gradlePath, 'utf8');
  if (src.includes('jcenter()')) {
    fs.writeFileSync(gradlePath, src.replace(/\r?\n\s*jcenter\(\)/g, ''), 'utf8');
    console.log('[postinstall] Patched @azesmway/react-native-unity build.gradle (removed jcenter() for Gradle 9)');
  }
}
