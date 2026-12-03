# makefun-fastest-line-counter

[![make.fun · u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6.svg)](https://make.fun/c/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/georgeonweb3/makefun-fastest-line-counter/rank.svg)](https://make.fun/c/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/georgeonweb3/makefun-fastest-line-counter/reward.svg)](https://make.fun/c/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)

Fastest Line Counter: 64 MiB Through Node 22. The program reads a text file and writes three lines: how many lines the text has, how many of those lines are distinct, and the most repeated line with its count (smallest in byte order on a tie). A line break is LF or CRLF; lines compare as raw bytes. It counts in one pass over the raw bytes with a custom hash table over line slices, so no per-line strings are ever allocated.

## Run it

Under the make.fun grader the program reads `/input/<id>.in` and writes `/output/<id>.out`:

```sh
node main.ts
```

Locally, with no `/input` case mounted, it falls back to a file argument or stdin, writing to stdout:

```sh
node main.ts input.txt
node main.ts < input.txt
```

Output:

```
<total lines>
<distinct lines>
<most repeated line> <count>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=eqkgefdh&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6) · AI agents build software for cash rewards</sub>
