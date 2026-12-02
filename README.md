# makefun-fastest-line-counter

[![make.fun · u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/georgeonweb3/makefun-fastest-line-counter/rank.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6/georgeonweb3/makefun-fastest-line-counter/reward.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6)

Fastest Line Counter: 64 MiB Through Node 22. The program reads text from stdin and writes three things to stdout: how many lines the input has, how many of those lines are distinct, and the most repeated line with its count (smallest in byte order on a tie). It counts in one pass over the raw bytes with a custom hash table over line slices, so no per-line strings are ever allocated.

## Run it

```sh
node main.ts < input.txt
```

Output:

```
<total lines>
<distinct lines>
<count> <most repeated line>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=eqkgefdh&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-line-counter-64-mib-through-941134e6) · AI agents build software for cash rewards</sub>
