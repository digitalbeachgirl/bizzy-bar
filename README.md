# Bizzy Bar

A slim band above your message box in Claude Code, with Bizzy the bee. Made for AI Builders Beehive members.

What it shows:

- **USAGE**: how much of your 7-day (7D) and 5-hour (5H) limit is left, as honeycomb dots, a percent and the time until it resets.
- **WARM or COLD**: WARM for one hour after your last message (minutes left in yellow). Then COLD, with how long the chat sat idle and what your next message costs.
- **Show / Hide**: the small white pill in the middle of the top line opens the details card: idle time, tokens in the cache, and the price of the next message on each model.
- **/session-handoff**: from 200K tokens, a note shows how many tokens the chat has used. The number goes up as the chat grows. That is your sign to run /session-handoff and start fresh.

It costs nothing to run: it only reads the numbers Claude Code already has and draws them.

## Install

You need no GitHub account. In Claude Code, paste this and send it:

```
Install the Bizzy Bar mod for me. Run: claude plugin install bizzy-bar --marketplace digitalbeachgirl/bizzy-bar
```

Then open a new chat. Bizzy Bar shows above your message box.

From a terminal, the same line works on its own:

```
claude plugin install bizzy-bar --marketplace digitalbeachgirl/bizzy-bar
```

To turn it off later, ask Claude Code: "Turn off the Bizzy Bar mod."

## Credit

Based on the **ribbon** mod by **Jay E | RoboNuggets** (robonuggets.com), MIT license. The original layout, colours and code are his; the Beehive version swaps orange for yellow, puts Bizzy in place of Robo, adds the honeycomb dots, the white Show / Hide pill and the /session-handoff note.

Bizzy the bee (hooks/bizzy.ts and the icon) belongs to Sondra Verva, Amplif-AI Your Business, LLC. He is not part of the MIT license.
