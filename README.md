# Reading View

Reading View gives you a small panel for changing colors and text size across websites in Chrome. You can try a setting on one page or save it for that site.

[Set up Reading View in Chrome](https://danielzavala-cyber.github.io/reading-view/)

The setup page guides you through adding Tampermonkey, allowing user scripts and installing Reading View. Once installed, open or refresh a normal web page and choose **Reading view**. To change automatic updates, open Tampermonkey’s Dashboard and check **Settings**.

## Publish an update

1. Edit and test `Reading-View.user.js`.
2. Increase its `@version` and commit the script to `main`. Keep the existing `@updateURL` and `@downloadURL` so installed copies can find it.
3. After GitHub Pages deploys, open the [published script](https://danielzavala-cyber.github.io/reading-view/Reading-View.user.js) and check the version. Tampermonkey can install that release on its next update check when automatic installation is enabled.
