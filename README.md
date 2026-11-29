# Feed Cleaner for Facebook

A userscript (Tampermonkey / Violentmonkey) that cleans up the Facebook feed. It hides:

- **Sponsored** and "Paid partnership" posts
- the **Sponsored** block in the right-hand column
- **People you may know**
- **Suggested for you**, **Reels** trays and **Follow / Join** suggestions (each can be switched off)

A small 🧹 counter in the bottom-left shows how many posts were hidden. Hover over it to see the breakdown.

## Why it still works when other blockers don't

Facebook makes "Sponsored" hard to read on purpose:
- It draws the label as a small picture instead of text.
- It splits the word into scrambled letters.
- It even plants hidden, scrambled "Sponsored" letters inside normal posts to trick blockers into hiding them.

This script doesn't trust the page's text. It works out what is actually drawn on screen, and it recognises the shape of the ad label link itself. So it isn't fooled by the planted letters.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/). In Chrome, open `chrome://extensions`, then **Tampermonkey → Details**, and turn on **Allow User Scripts**.
2. Install the script from its Greasy Fork page, or open [`feed-cleaner-for-facebook.user.js`](feed-cleaner-for-facebook.user.js) here and click **Raw**.
3. Reload Facebook.

## Settings

Click the Tampermonkey icon while you're on Facebook. Each option turns on or off (✅/⬜) and the page reloads.

**To check what it hid:** click the 🧹 counter. A thin grey bar then marks each hidden post and says why it was hidden. Click a bar to show that post.

## An ad got through, or a normal post was hidden?

1. In the Tampermonkey menu, turn on **Debug: Alt+click a missed ad to save a report**.
2. Hold **Alt** and click the post's "Sponsored" label, or its name. A small `feed-cleaner-report-….json` file downloads.
   It records only the layout of the top of that one post: tags, positions and short pieces of text.
   If the post says something like "Sam likes this", that name will be in it, so check before sharing.
3. Click **Send it on GitHub** in the message that pops up, or use **🐞 Report a problem** in the Tampermonkey menu.
   That opens a short [report form](../../issues/new?template=report.yml). Drag the file in. A free GitHub account is needed.
   No GitHub account? Post on the script's Greasy Fork **Feedback** tab and paste the file's text there.
   **Advanced:** **📮 Send Alt+click reports straight to…** in the menu sends reports to an address you choose, instead of saving a file.
   It's off by default. The script never sends anything anywhere unless you set this yourself.
4. Turn the debug option off again. While it's on, Alt+click doesn't open links.

## Licence

MIT
