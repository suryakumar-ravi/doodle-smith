# doodle-smith text format, version 1

A drawing packs to a small JSON object. Its steps are text made of printable ASCII characters, so it travels in any JSON or text field.

```json
{ "v": 1, "w": 360, "h": 480, "ink": "p012020<...> f3<...>", "hex": "1:3A7D44" }
```

| Field | |
|---|---|
| `v` | The format version: `1`. A reader treats a missing `v` as 1. |
| `w`, `h` | The pad's width and height in px: whole numbers from 1 to 1900. |
| `ink` | The steps, in order. |
| `hex` | Present only when a step is in a colour outside the palette. |

## Palette and sizes

Writer and reader agree on a **palette** of 1 to 10 colours and a **number of sizes** from 1 to 10. The defaults are doodle-smith's `DEFAULT_PALETTE`, in order:

```
0 #000000   1 #FFFFFF   2 #9E9E9E   3 #E53935   4 #FB8C00
5 #FDD835   6 #43A047   7 #1E88E5   8 #8E24AA   9 #6D4C41
```

and 4 sizes. A colour digit is a colour's index in the palette; a size digit is an index into the kit's sizes. The format stores the index, not the width, so the same drawing can be shown with a different kit.

## `ink`

Steps separated by single spaces. An empty `ink` is a drawing with no steps.

| Step | Text |
|---|---|
| Pen | `p`, colour digit, size digit, then its points |
| Eraser | `e`, size digit, then its points |
| Fill | `f`, colour digit, then its loops separated by `,` |

Digits are the characters `0` to `9`. A pen or eraser has at least one point; each loop of a fill has at least three.

### Points

Each point is four characters: two for x, then two for y. A coordinate is a number `v` from 0 to 4095, written as two base-64 digits, high digit first, where a digit `d` (0 to 63) is the character with code `48 + d` (from `0` to `o`):

```
v = (code(first) - 48) * 64 + (code(second) - 48)
coordinate in px = v / 2 - 64
```

So coordinates go in half-px steps from -64 to 1983.5: up to 64 px before the pad's edge, so a stroke run off the pad keeps going out of sight. Writers round to the nearest half px and clamp to that range.

Example: the point (0, 0) is `v = 128` for each coordinate, digits 2 and 0, so `2020`. A size-1 pen dot there in palette colour 0 is `p012020`.

## `hex`

For each step in a colour outside the palette, in step order: the step's index in `ink` (counting from 0, no leading zeros), `:`, and the colour's six upper-case hex digits, separated by single spaces.

```
"hex": "0:2050D0 3:FF9EC0"
```

The step's colour digit in `ink` is then the palette colour nearest to it (the smallest sum of red, green and blue differences; the lower index on a tie). A reader that ignores `hex` still draws the step in a close colour.

Eraser steps have no colour and never appear in `hex`. Indices must rise strictly and name a pen or fill step.

## Reading

A reader rejects the whole drawing when anything is off: an unknown kind of step, a digit outside the palette or sizes, a point that is not four valid characters, a fill loop under three points, a malformed or out-of-order `hex` entry, a side outside 1 to 1900, a `v` other than 1, or `ink` or `hex` longer than its limit (60,000 characters by default).

## Drawing

- A pen stroke is drawn with round caps and joins at its size's width, in its colour.
- An eraser stroke is drawn the same way at the size's width times the kit's eraser factor, in the paper's colour, or clearing to what is under the drawing when there is no paper.
- A fill is drawn as one path of its loops with the even-odd rule.
- A stroke's path: a single point is a dot. Otherwise a line from the first point to the midpoint of the first two, a quadratic curve through each later point to the midpoint after it, and a line to the last point.
