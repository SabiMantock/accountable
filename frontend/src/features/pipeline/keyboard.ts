// Moving a card with the keyboard (A11Y-7). dnd-kit's own keyboard coordinates
// pick targets by position on screen, which goes wrong when lanes scroll or are
// empty (risk 1). Here the arrow keys work from the card's lane and place:
// Up and Down move it within its lane, Left and Right to the same place in the
// next lane. The board shows the card where it will land as it moves.
import type { KeyboardCoordinateGetter } from "@dnd-kit/core";
import { stage as stageOf, STAGE_KEYS, type StageKey } from "../deals/stages";

/** Card ids in each lane, top to bottom. */
export type Lanes = Record<StageKey, number[]>;
export type Place = { stage: StageKey; index: number };

const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

export function findCard(lanes: Lanes, id: number): Place | null {
  for (const stage of STAGE_KEYS) {
    const index = lanes[stage].indexOf(id);
    if (index >= 0) return { stage, index };
  }
  return null;
}

export function samePlace(a: Place | null, b: Place): boolean {
  return a !== null && a.stage === b.stage && a.index === b.index;
}

/** Where an arrow key takes the card, or null when it's already at the edge. */
export function nextPlace(lanes: Lanes, id: number, key: string): Place | null {
  const at = findCard(lanes, id);
  if (!at) return null;
  const length = lanes[at.stage].length;
  if (key === "ArrowUp") return at.index > 0 ? { stage: at.stage, index: at.index - 1 } : null;
  if (key === "ArrowDown") return at.index < length - 1 ? { stage: at.stage, index: at.index + 1 } : null;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const next = STAGE_KEYS.indexOf(at.stage) + (key === "ArrowRight" ? 1 : -1);
    if (next < 0 || next >= STAGE_KEYS.length) return null;
    const stage = STAGE_KEYS[next];
    return { stage, index: Math.min(at.index, lanes[stage].length) };
  }
  return null;
}

/** The lanes with the card taken out and put in at `place`. */
export function placeCard(lanes: Lanes, id: number, place: Place): Lanes {
  const next = Object.fromEntries(STAGE_KEYS.map((s) => [s, lanes[s].filter((x) => x !== id)])) as Lanes;
  const column = next[place.stage];
  column.splice(Math.max(0, Math.min(place.index, column.length)), 0, id);
  return next;
}

/** "Proposal, position 2 of 5". */
export function describePlace(lanes: Lanes, place: Place): string {
  return `${stageOf(place.stage).name}, position ${place.index + 1} of ${lanes[place.stage].length}`;
}

export const say = {
  pickedUp: (name: string, where: string) => `Picked up ${name}. ${where}.`,
  moved: (name: string, where: string) => `${name}: ${where}.`,
  dropped: (name: string, where: string) => `Dropped ${name}. ${where}.`,
  putBack: (name: string, where: string) => `Put ${name} back. ${where}.`,
  movedFromMenu: (name: string, stageName: string) => `Moved ${name} to the top of ${stageName}.`,
};

export const INSTRUCTIONS =
  "To move this card, press Space to pick it up. Use the arrow keys to move it within its column or to the next one, " +
  "Space to drop it, or Escape to put it back. The card's menu is another way to change its stage.";

type Controller = {
  /** The lanes as the board shows them during the drag. */
  lanes: () => Lanes | null;
  /** Shows the card at its new place and says where it is. */
  moveTo: (place: Place) => void;
  cardNode: (id: number) => HTMLElement | null;
  laneNode: (stage: StageKey) => HTMLElement | null;
};

/** dnd-kit's keyboard sensor asks this where the card goes on each key press. */
export function laneCoordinates(controller: Controller): KeyboardCoordinateGetter {
  return (event, { active, currentCoordinates }) => {
    if (!ARROWS.includes(event.code)) return undefined;
    event.preventDefault();
    const lanes = controller.lanes();
    const id = Number(active);
    if (!lanes) return currentCoordinates;
    const at = findCard(lanes, id);
    const place = nextPlace(lanes, id, event.code);
    if (!at || !place) return currentCoordinates;

    // The card it moves past (same lane), or the one now at that place in the next
    // lane, marks where it lands; with none, it's the end of the lane.
    const neighbour = place.stage === at.stage ? lanes[at.stage][place.index] : lanes[place.stage][place.index];
    controller.moveTo(place);
    const node = neighbour !== undefined ? controller.cardNode(neighbour) : controller.laneNode(place.stage);
    const rect = node?.getBoundingClientRect();
    if (!rect) return currentCoordinates;
    return { x: rect.left, y: neighbour !== undefined ? rect.top : rect.bottom - 48 };
  };
}
