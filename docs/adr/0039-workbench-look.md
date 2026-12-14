# 39. The workbench look: Glazecalc's palette, icons, panels and Appearance

Proposed, 2026-12-13.

## Context

The open vault worked, but looked like a form: system type, a row of plain buttons for the views,
the record's fields one under another with Save at the foot, × links to remove lines, and no
icons. Everything had the same weight, so it was hard to see at a glance where a recipe's
materials were, whether it was saved, or which view was open. Nothing could be changed about how
it looked.

Glazecalc, the web app this vault's chemistry comes from, has a look people already know: a
pottery palette (porcelain, bisque, iron and a glaze color), Lucide-style icons
(`client/app/shared/icon.ts`), cards with a heading and its icon, pill chips with a colored border
on hover, a "workbench" layout for the recipe page (the recipe with its formula and limits beside
it, kept in view), and Settings for light or dark and the palette.

## Decision

- **Glazecalc's palette, in light and dark** (`ui/styles.css`): porcelain background, bisque and
  iron, Glazecalc's six glazes for the main color (celadon by default, close to the teal the
  vault had; tenmoku, cobalt, oxblood, shino, ash), and its danger, warning and success colors.
  Each pair of text and background meets WCAG AA. The tints of each glaze are mixed ahead of time
  and written out, since macOS 12's WebKit (Safari 15) has no `color-mix()`; for the same reason
  nothing relies on `:has()`.
- **Type**: the computer's own UI font for controls, and its serif (New York, Iowan, Georgia) for
  headings, as Glazecalc sets headings in Lora. Nothing is downloaded or bundled.
- **Icons** (`ui/Icon.tsx`): stroke icons in Lucide's style, most of them Lucide's paths (ISC,
  THIRD-PARTY-NOTICES.md), as Glazecalc draws its own. Each is decorative: hidden from assistive
  technology and with no text, so every button keeps its words as its name, and the tests and the
  development screen file (ADR 11) read the same names as before. An icon-only button (the gear,
  a row's actions) has an `aria-label` with the words it had, and shows them as a tooltip.
- **Tooltips** (`data-tip`): on hover and keyboard focus, after a short wait; not on touch screens.
- **The workbench**: on a computer the bar stays at the top and the list, the open record and its
  chemistry scroll on their own, so the list and the unity formula stay beside a long recipe.
  The record's name, Save, Compare, Print and Delete, and whether it is saved, stay at the top of
  its pane (`EditorHead`); its parts are cards with a heading and an icon. Below 900 px it is one
  column, as before (ADR 31), with Glazecalc's peek bar: the unity formula's figures on one line
  kept at the top of the recipe, and a button down to the whole of it.
- **The bar's views are tabs**, now with Recipes, marked with `aria-current="page"`; choosing the
  open one keeps it open (it used to go back to recipes). Settings is a gear, the signed-in person
  an initial.
- **Appearance** (Settings): theme (like the computer, light or dark), the glaze, and spacing
  (comfortable or compact); and in the bar, two buttons that hide the list and the chemistry
  panes, for a recipe with room to itself, as an editor hides its side bars. Kept in the webview's local storage on this computer, like the recipe
  list's order, not in the vault: the lock screen shows it before anything is unlocked, and each
  computer can have its own (`ui/appearance.ts`, applied before the first paint in `main.tsx`).
- **⌘S or Ctrl+S** saves the open recipe, material, firing or mix when there is something to save
  (`useSaveShortcut`).
- **A preview page** (`ui/preview/`): the app in an ordinary browser with sample records and a
  fake core, for looking at screens and taking screenshots without building the Tauri app or
  making a vault. Development only; not built into the app.

## Consequences

- Paper is unchanged: printing drops the panes, cards and icons and stays black on white in every
  theme and glaze.
- The record's actions moved from its foot to its top. People who used the old screens find Save
  in a new place; ⌘S helps.
- One end-to-end step changed: the batch sheets view is now `(current)`, not `(pressed)`.
- The look has been checked in Chrome at computer and phone widths through the preview page, in
  light and dark, not yet in the app's own WebKit on macOS 12, Windows' WebView2 or a phone.
- Appearance is per computer. If people want it to follow them between computers, it can move
  into the vault's settings later.
