import { classIcon } from "../data/classes";

/** A player's class icon in a raid group. Without a class it's an empty space of the same size. */
export function ClassIcon({ className }: { className?: string }) {
  const src = classIcon(className);
  // Not draggable: dragging a picture would get in the way of moving the player.
  return src ? <img className="classicon" src={src} alt="" title={className} width={26} height={26} draggable={false} /> : <span className="classicon" />;
}
