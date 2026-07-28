/**
 * The surface every panel in the app sits on.
 *
 * This existed as an eight-way copy of the same Tailwind string, so a change to the
 * app's surface treatment had to be found and repeated in eight files. Callers append
 * their own layout and padding after it; nothing here conflicts with what they add.
 *
 * The page header in `HomePage` deliberately does not use this — it carries a darker
 * `dark:bg-black/80` to separate itself from the panels below it.
 */
export const CARD_SURFACE =
  "rounded-3xl border border-white/80 bg-white/90 shadow-sm shadow-neutral-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-neutral-950";
