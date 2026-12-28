/** Simple line icons for categories, drawn in the category's accent colour. */
const PATHS = {
  flag: "M5 21V4M5 5h13l-3 4 3 4H5",
  up: "M3 17l6-6 4 4 8-8M15 7h6v6",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.8 3.5 5.6",
  calculator: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01",
  dice: "M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01",
  book: "M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2ZM12 6v14",
  hammer: "M13 4l7 7-3 3-7-7 3-3ZM11.5 8.5L3.5 16.5l4 4 8-8",
  reroll: "M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5",
  spark: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z",
  grid: "M4 4h6v6H4V4ZM14 4h6v6h-6V4ZM4 14h6v6H4v-6ZM14 14h6v6h-6v-6Z",
  gem: "M7 4h10l4 5-9 11L3 9l4-5ZM3 9h18M9 9l3 11 3-11",
  shield: "M12 3l8 3v6c0 4.5-3.3 7.7-8 9-4.7-1.3-8-4.5-8-9V6l8-3Z",
  leaf: "M6 18C4 10 10 4 20 4c0 10-6 16-14 14ZM4 20l9-9",
  bolt: "M13 3L5 14h6l-1 7 9-12h-6l0-6Z",
  key: "M8 20a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM11.2 12.3L20 3.5M16 7.5l3 3",
  coin: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8l3.5 4L12 16l-3.5-4L12 8Z",
};
export type CategoryIconName = keyof typeof PATHS;

export function CategoryIcon({ name }: { name: CategoryIconName }) {
  return (
    <svg className="cat__icon" viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
