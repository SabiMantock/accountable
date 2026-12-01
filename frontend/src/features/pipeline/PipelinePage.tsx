import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { errorMessage } from "../../lib/api";
import { money } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { QueryState } from "../../ui/QueryState";
import { useToast } from "../../ui/Toasts";
import { dealKeys, moveDeal, useDeals, type DealRow } from "../deals/api";
import { useNewDeal } from "../deals/NewDealProvider";
import { OPEN_STAGES, stage as stageOf, STAGES, type StageKey } from "../deals/stages";
import { applyMove, dropIndex, openTotals, toColumns, totals } from "./board";
import { DealCard, DragCard } from "./DealCard";
import {
  describePlace,
  findCard,
  INSTRUCTIONS,
  laneCoordinates,
  placeCard,
  samePlace,
  say,
  type Lanes,
  type Place,
} from "./keyboard";
import { Lane } from "./Lane";
import styles from "./PipelinePage.module.css";

type Move = { id: number; name: string; stage: StageKey; index: number };

/** The move, shown on the board at once and put back if the server says no (PIPE-5). */
function useMoveDeal() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, stage, index }: Move) => moveDeal(id, stage, index),
    onMutate: async ({ id, stage, index }) => {
      // A refetch already on its way would overwrite the move, so it's stopped first;
      // with none running, the board moves without waiting.
      if (queryClient.isFetching({ queryKey: dealKeys.all }))
        await queryClient.cancelQueries({ queryKey: dealKeys.all });
      const previous = queryClient.getQueryData<DealRow[]>(dealKeys.all);
      if (previous) queryClient.setQueryData(dealKeys.all, applyMove(previous, id, stage, index));
      return { previous };
    },
    onError: (error, move, context) => {
      if (context?.previous) queryClient.setQueryData(dealKeys.all, context.previous);
      toast({ message: `${move.name} wasn't moved. ${errorMessage(error)}`, tone: "error" });
    },
  });
}

function lanesOf(deals: DealRow[], previous?: Lanes): Lanes {
  const columns = toColumns(deals);
  return Object.fromEntries(
    STAGES.map((s) => {
      const ids = columns[s.key].map((d) => d.id);
      const before = previous?.[s.key];
      // Keep the old array when nothing in the lane changed, so its cards don't re-render.
      return [s.key, before && before.length === ids.length && before.every((id, i) => id === ids[i]) ? before : ids];
    }),
  ) as Lanes;
}

/** The lanes as saved. Each change of deals starts from the lanes before it (see lanesOf). */
function useSavedLanes(deals: DealRow[]): Lanes {
  const [saved, setSaved] = useState(() => ({ deals, lanes: lanesOf(deals) }));
  if (saved.deals === deals) return saved.lanes;
  const lanes = lanesOf(deals, saved.lanes);
  setSaved({ deals, lanes });
  return lanes;
}

// The board as a whole is a drop area too, so that a pointer over nothing is off the
// board, and letting go there puts the card back.
const BOARD = "board";

// The mouse is over a card, else a lane, else the board (the gaps between lanes). The
// keyboard places a card by lane and place.
const underPointer: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return [];
  const within = pointerWithin(args);
  const cards = within.filter((c) => typeof c.id === "number");
  if (cards.length) return cards;
  const lanes = within.filter((c) => c.id !== BOARD);
  return lanes.length ? lanes : within;
};

function BoardArea({ children }: { children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: BOARD });
  return (
    <div ref={setNodeRef} className={styles.board} data-testid="board">
      {children}
    </div>
  );
}

// Stable objects: new ones on each render would make every card on the board re-render.
const POINTER_OPTIONS = { activationConstraint: { distance: 6 } };
const KEYBOARD_CODES = { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] };
const ACCESSIBILITY = {
  // The board says each step itself, from the lanes rather than the screen.
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
  screenReaderInstructions: { draggable: INSTRUCTIONS },
};

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type LaneCardsProps = {
  ids: number[];
  byId: Map<number, DealRow>;
  onMove: (deal: DealRow, stage: StageKey) => void;
  wasDragged: () => boolean;
};

// A move re-renders the board several times (the new data, the saved lanes, the save
// starting, the announcement), so a lane's cards are only listed again when they change (PERF-3).
const LaneCards = memo(function LaneCards({ ids, byId, onMove, wasDragged }: LaneCardsProps) {
  return ids.map((id) => {
    const deal = byId.get(id);
    if (!deal) return null;
    return <DealCard key={id} deal={deal} onMove={onMove} wasDragged={wasDragged} />;
  });
});

export function PipelinePage() {
  usePageTitle("Pipeline");
  const deals = useDeals();
  return (
    <div className={styles.pipeline}>
      <QueryState queries={[deals]}>{() => <Board deals={deals.data!} />}</QueryState>
    </div>
  );
}

function Board({ deals }: { deals: DealRow[] }) {
  const { mutate } = useMoveDeal();
  const openNewDeal = useNewDeal();
  const [preview, setPreview] = useState<Lanes | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [offBoard, setOffBoard] = useState(false);
  const [message, setMessage] = useState("");
  const previewRef = useRef<Lanes | null>(null);
  const keyboardDrag = useRef(false);
  const draggedAt = useRef(0);
  // Focus goes back to the card (or its menu button) once it's in the lane it went to.
  const focusAfter = useRef<{ id: number; stage: StageKey; menu?: boolean } | null>(null);
  // After a drop, the board keeps showing where the card landed until the cache has the move,
  // so the card never flickers back to where it started.
  const settling = useRef<{ id: number; place: Place } | null>(null);
  const activeRef = useRef<number | null>(null);
  const laneNodes = useRef(new Map<StageKey, HTMLElement>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // The pointer's position is kept too, since where in a lane a card lands depends on its
  // height (dropIndex).
  const collisions = useCallback<CollisionDetection>((args) => {
    pointer.current = args.pointerCoordinates;
    return underPointer(args);
  }, []);

  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);
  const byIdRef = useRef(byId);
  useLayoutEffect(() => {
    byIdRef.current = byId;
  }, [byId]);
  const saved = useSavedLanes(deals);
  const lanes = preview ?? saved;
  const columns = useMemo(() => toColumns(deals), [deals]);
  const open = openTotals(deals);

  const show = useCallback((next: Lanes | null) => {
    previewRef.current = next;
    setPreview(next);
  }, []);
  const nameOf = useCallback((id: number) => byIdRef.current.get(id)?.name ?? "The card", []);

  const coordinates = useCallback<KeyboardCoordinateGetter>(
    (event, args) =>
      laneCoordinates({
        lanes: () => previewRef.current,
        moveTo: (place: Place) => {
          const id = Number(activeRef.current);
          const next = placeCard(previewRef.current!, id, place);
          show(next);
          setMessage(say.moved(nameOf(id), describePlace(next, place)));
        },
        cardNode: (id) => document.querySelector<HTMLElement>(`[data-card-id="${id}"]`),
        laneNode: (stage) => laneNodes.current.get(stage) ?? null,
      })(event, args),
    [nameOf, show],
  );

  const keyboardOptions = useMemo(
    () => ({
      coordinateGetter: coordinates,
      keyboardCodes: KEYBOARD_CODES,
      scrollBehavior: reducedMotion() ? ("auto" as const) : ("smooth" as const),
    }),
    [coordinates],
  );
  const sensors = useSensors(useSensor(PointerSensor, POINTER_OPTIONS), useSensor(KeyboardSensor, keyboardOptions));

  useEffect(() => {
    const landing = settling.current;
    if (!landing) return;
    if (samePlace(findCard(saved, landing.id), landing.place)) {
      settling.current = null;
      show(null);
    }
  }, [saved, show]);

  // After a keyboard drop or a move from the menu, keep focus on the card in its new lane.
  useEffect(() => {
    const target = focusAfter.current;
    if (!target || findCard(saved, target.id)?.stage !== target.stage) return;
    const card = document.querySelector<HTMLElement>(`[data-card-id="${target.id}"]`);
    if (!card) return;
    focusAfter.current = null;
    const node = target.menu ? card.querySelector<HTMLElement>("button[aria-label^='Actions for']") : card;
    node?.focus();
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });

  // While moving with the keyboard, keep the card's new place in view.
  useEffect(() => {
    if (!preview || activeId === null || !keyboardDrag.current) return;
    document.querySelector(`[data-card-id="${activeId}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [preview, activeId]);

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    const id = Number(active.id);
    keyboardDrag.current = activatorEvent instanceof KeyboardEvent;
    activeRef.current = id;
    setActiveId(id);
    show(saved);
    if (keyboardDrag.current) setMessage(say.pickedUp(nameOf(id), describePlace(saved, findCard(saved, id)!)));
  }

  // Runs on every pointer move, not only when the card under the pointer changes,
  // so "above or below" follows where the pointer is now.
  function onDragMove({ active, over }: DragMoveEvent) {
    if (keyboardDrag.current || !previewRef.current) return;
    // Off the board, letting go puts the card back, so the board shows it back in its
    // own place, with no lane tinted.
    setOffBoard(!over);
    if (!over) {
      if (previewRef.current !== saved) show(saved);
      return;
    }
    // Between lanes, the card stays where it was last shown.
    if (over.id === BOARD || !pointer.current) return;
    const id = Number(active.id);
    const current = previewRef.current;
    // The lane the pointer is over, or the lane of the card it's over. Where in the lane
    // follows the pointer's height, so a card let go between two cards or on the heading
    // lands there, not at the end of the lane (PIPE-4).
    const stage =
      typeof over.id === "string"
        ? (over.id.replace("lane:", "") as StageKey)
        : findCard(current, Number(over.id))?.stage;
    if (!stage) return;
    const place: Place = { stage, index: indexInLane(stage, id, pointer.current.y) };
    if (samePlace(findCard(current, id), place)) return;
    show(placeCard(current, id, place));
  }

  /** Where the dragged card lands at height `y` in a lane, from the other cards as the board shows them. */
  function indexInLane(stage: StageKey, id: number, y: number): number {
    const list = laneNodes.current.get(stage)?.querySelector("ul");
    if (!list) return 0;
    const middles = [...list.querySelectorAll<HTMLElement>(":scope > li[data-card-id]")]
      .filter((li) => Number(li.dataset.cardId) !== id)
      .map((li) => {
        const rect = li.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
    return dropIndex(middles, y, list.getBoundingClientRect().top);
  }

  /** The card was dropped in a new place, as `final` shows it. */
  function land(id: number, from: Place, place: Place, final: Lanes) {
    const name = nameOf(id);
    if (keyboardDrag.current) focusAfter.current = { id, stage: place.stage };
    settling.current = { id, place };
    mutate(
      { id, name, stage: place.stage, index: place.index },
      {
        // If the save fails, the cache is put back; stop showing the drop too.
        onError: () => {
          settling.current = null;
          show(null);
          if (focusAfter.current) focusAfter.current.stage = from.stage;
        },
      },
    );
    if (keyboardDrag.current) setMessage(say.dropped(name, describePlace(final, place)));
  }

  /** The card was dropped where it was, or put back. */
  function stay(id: number, from: Place | null, dropped: boolean) {
    show(null);
    if (!keyboardDrag.current || !from) return;
    focusAfter.current = { id, stage: from.stage };
    const where = describePlace(saved, from);
    setMessage(dropped ? say.dropped(nameOf(id), where) : say.putBack(nameOf(id), where));
  }

  function finish(dropped: boolean) {
    const id = activeRef.current!;
    const final = previewRef.current;
    const place = final ? findCard(final, id) : null;
    const from = findCard(saved, id);
    setActiveId(null);
    setOffBoard(false);
    activeRef.current = null;
    draggedAt.current = Date.now();
    if (dropped && place && from && !samePlace(place, from)) land(id, from, place, final!);
    else stay(id, from, dropped);
  }

  const moveFromMenu = useCallback(
    (deal: DealRow, stage: StageKey) => {
      focusAfter.current = { id: deal.id, stage, menu: true };
      mutate({ id: deal.id, name: deal.name, stage, index: 0 });
      setMessage(say.movedFromMenu(deal.name, stageOf(stage).name));
    },
    [mutate],
  );
  const wasDragged = useCallback(() => Date.now() - draggedAt.current < 300, []);

  const active = activeId !== null ? byId.get(activeId) : undefined;
  const overStage = active && preview && !offBoard ? findCard(preview, active.id)?.stage : undefined;

  return (
    <>
      <header className={styles.head}>
        <h1>Pipeline</h1>
        <div className={styles.strip}>
          <div className={styles.figures}>
            <div>
              <b>{open.count}</b> open deals
            </div>
            <div>
              <b>{money(open.value)}</b> total value
            </div>
            <div>
              <b>{money(open.expected)}</b> expected revenue
            </div>
          </div>
          <div
            className={styles.bar}
            role="img"
            aria-label={`Open value by stage: ${OPEN_STAGES.map((s) => `${stageOf(s).name} ${money(totals(columns[s]).value)}`).join(", ")}`}
          >
            {OPEN_STAGES.map((s) => (
              <i key={s} style={{ background: stageOf(s).color, flexGrow: totals(columns[s]).value }} />
            ))}
          </div>
        </div>
      </header>

      <DndContext
        sensors={sensors}
        collisionDetection={collisions}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        // A mouse drop off the board puts the card back. A keyboard drop is never "over"
        // anything, since the keyboard places the card by lane and place.
        onDragEnd={({ over }: DragEndEvent) => finish(keyboardDrag.current || over !== null)}
        onDragCancel={() => finish(false)}
        accessibility={ACCESSIBILITY}
      >
        <BoardArea>
          {STAGES.map((s) => (
            <Lane
              key={s.key}
              stage={s}
              ids={lanes[s.key]}
              totals={totals(columns[s.key])}
              highlighted={overStage === s.key}
              onAdd={() => openNewDeal({ stage: s.key })}
              laneRef={(node) => (node ? laneNodes.current.set(s.key, node) : laneNodes.current.delete(s.key))}
            >
              <LaneCards ids={lanes[s.key]} byId={byId} onMove={moveFromMenu} wasDragged={wasDragged} />
            </Lane>
          ))}
        </BoardArea>
        <DragOverlay dropAnimation={reducedMotion() ? null : undefined}>
          {active ? <DragCard deal={active} /> : null}
        </DragOverlay>
      </DndContext>

      <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true" data-testid="board-announcer">
        {message}
      </div>
    </>
  );
}
