# When to use it

What the skill is good at, what it costs and when something smaller will do.
The runs behind each statement are in [evidence.md](evidence.md).

**Where it helps.** Line length in a wide face (`66ch` in Verdana sets 81
characters; the skill counts lines). Fluid type under zoom when the brief
fixes the sizes (`type-scale.js --fit` keeps both and passes the zoom bar; on
a held-out case every run with the skill met all three checks, none without
it). Right-to-left audits that convert text flow and leave decoration alone.
Dense product UI: tabular figures, numbers aligned at the end, tracked
capitals, truncated text, contrast in both colour schemes. Links marked by
colour alone; leading too tight for the line length. Teams: one report with
rule ids and a verdict that can gate a pull request.

**What it costs.** 7% to 25% more tokens and up to twice the time per task,
measured across every experiment; `npm install` and a Chromium download for
the measuring scripts; a CC BY-NC 4.0 text whose use in paid client work is
not settled ([below](#can-i-use-it-in-paid-work)).

**When to skip it.** Fluid type under zoom on its own, where one sentence
("check that it still grows at least 1.6× at 200% zoom") matched the skill on
the held-out case; one-off questions a current model answers well; logos,
drawing icons or fonts, build setup.

Installed in a project, it loaded before the agent's first edit on every
typography prompt with Opus 5.5 (26 of 26) and on 15 of 16 with Sonnet 5.5,
and never on a near miss ([spec 0016](../specs/0016-triggering-in-session.md),
repeated on 5 November 2026); other type or design skills installed alongside
it were not tested, so name it when you want it for certain.

## Can I use it in paid work?

The scripts, MIT, can be used anywhere. The
text is CC BY-NC 4.0, which restricts uses primarily intended for commercial
advantage. Whether an agent consulting it during paid client work is such a
use has not been settled with the rights holders; this page does not
settle it. If it matters for your work, read the license or ask before you
rely on it.

See [LICENSE](../LICENSE); the skill folder carries its own copy of the
notices, so an installed skill keeps them. Contributions take the license of
the files they change
([CONTRIBUTING.md](../CONTRIBUTING.md#licensing-of-contributions)).
