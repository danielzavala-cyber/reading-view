# Reading View

Reading View gives you a small panel for changing colors and text size across websites in Chrome. You can try a setting on one page or save it for that site.

[Set up Reading View in Chrome](https://danielzavala-cyber.github.io/reading-view/)

The setup page guides you through adding Tampermonkey, allowing user scripts and installing Reading View. Once installed, open or refresh a normal web page and choose **Reading view**. To change automatic updates, open Tampermonkey’s Dashboard and check **Settings**.

## Standalone Chrome extension

[Download Reading-View-Chrome.zip](https://danielzavala-cyber.github.io/reading-view/Reading-View-Chrome.zip) for a local installation where your browser allows it. Extract the ZIP to a folder you can keep. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. Refresh a website to see **Reading view**. The standalone extension receives updates manually.

## Publish an update

1. Edit and test `Reading-View.user.js`.
2. Increase its `@version` and commit the script to `main`. Keep the existing `@updateURL` and `@downloadURL` so installed copies can find it.
3. After GitHub Pages deploys, open the [published script](https://danielzavala-cyber.github.io/reading-view/Reading-View.user.js) and check the version. Tampermonkey can install that release on its next update check when automatic installation is enabled.
