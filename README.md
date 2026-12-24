# Bizzy Bar

A slim band above your message box in Claude Code, with Bizzy the bee. Made for AI Builders Beehive members.

What it shows:

- **USAGE**: how much of your 7-day (7D) and 5-hour (5H) limit is left, as honeycomb dots, a percent and the time until it resets.
- **WARM or COLD**: WARM for one hour after your last message (minutes left in yellow). Then COLD, with how long the chat sat idle and what your next message costs.
- **Show / Hide**: the small white pill in the middle of the top line opens the details card: idle time, tokens in the cache, and the price of the next message on each model.
- **/session-handoff**: from 200K tokens, a note shows how many tokens the chat has used. The number goes up as the chat grows. That is your sign to run /session-handoff and start fresh.

It costs nothing to run: it only reads the numbers Claude Code already has and draws them.

## Install

You do not need to sign up for anything. In the Claude app, click **Code** at the top, not Chat. Start a new chat, paste this and send it:

```
Install the Bizzy Bar mod for me.
Step 1: download https://github.com/digitalbeachgirl/bizzy-bar/archive/HEAD.zip and unzip it.
Put the files in a folder named bizzy-bar in my home folder,
so the .claude-plugin folder is directly inside bizzy-bar.
Step 2: run claude plugin marketplace add with the full path of that folder.
Step 3: run claude plugin install bizzy-bar@beehive.
If the claude command is not found,
use the program at the path in the CLAUDE_CODE_EXECPATH environment variable.
If you cannot run these steps on my real computer,
make me one install file I can double-click that does all the steps for me.
Keep the file simple: plain commands only, no script hidden inside another script.
(Windows: one .cmd file. Mac: one .command file.)
The file must find Claude Code by itself. If the claude command is not found,
it must search for the copy inside the Claude desktop app, in a folder named claude-code
(Windows: anywhere under AppData. Mac: under Library/Application Support/Claude).
Tell me exactly where the file is.
Keep the bizzy-bar folder. Tell me when it is done.
```

Did Claude make you an install file? That is normal on some computers. Double-click the file. It does the last steps for you.

Then open a new chat. Bizzy Bar shows above your message box.

Do you use a terminal? This one line also works:

```
claude plugin install bizzy-bar --marketplace digitalbeachgirl/bizzy-bar
```

To turn it off later, ask Claude Code: "Turn off the Bizzy Bar mod."

## Credit

Based on the **ribbon** mod by **Jay E | RoboNuggets** (robonuggets.com), MIT license. The original layout, colours and code are his; the Beehive version swaps orange for yellow, puts Bizzy in place of Robo, adds the honeycomb dots, the white Show / Hide pill and the /session-handoff note.

Bizzy the bee (hooks/bizzy.ts and the icon) belongs to Sondra Verva, Amplif-AI Your Business, LLC. He is not part of the MIT license.
