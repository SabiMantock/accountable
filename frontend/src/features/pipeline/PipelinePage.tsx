import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "../../lib/api";
import { money } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { QueryState } from "../../ui/QueryState";
import { useToast } from "../../ui/Toasts";
import { dealKeys, moveDeal, useDeals, type DealRow } from "../deals/api";
import { useNewDeal } from "../deals/NewDealProvider";
import { OPEN_STAGES, stage as stageOf, STAGES, type StageKey } from "../deals/stages";
import { applyMove, openTotals, toColumns, totals } from "./board";
import { DealCard, DragCard } from "./DealCard";
import { describePlace, findCard, INSTRUCTIONS, laneCoordinates, placeCard, say, type Lanes, type Place } from "./keyboard";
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
      if (queryClient.isFetching({ queryKey: dealKeys.all })) await queryClient.cancelQueries({ queryKey: dealKeys.all });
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

// The mouse places a card by what it's over; the keyboard places it by lane and place.
const collisions: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return [];
  const within = pointerWithin(args);
  const cards = within.filter((c) => typeof c.id === "number");
  return cards.length ? cards : within;
};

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

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  const move = useMoveDeal();
  const openNewDeal = useNewDeal();
  const [preview, setPreview] = useState<Lanes | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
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

  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);
  const byIdRef = useRef(byId);
  byIdRef.current = byId;
  const lastLanes = useRef<Lanes | undefined>(undefined);
  const saved = useMemo(() => (lastLanes.current = lanesOf(deals, lastLanes.current)), [deals]);
  const lanes = preview ?? saved;
  const columns = useMemo(() => toColumns(deals), [deals]);
  const open = openTotals(deals);

  const show = useCallback((next: Lanes | null) => {
    previewRef.current = next;
    setPreview(next);
  }, []);
  const nameOf = useCallback((id: number) => byIdRef.current.get(id)?.name ?? "The card", []);

  const coordinates = useMemo(
    () =>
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
      }),
    [nameOf, show],
  );

  const keyboardOptions = useMemo(
    () => ({ coordinateGetter: coordinates, keyboardCodes: KEYBOARD_CODES, scrollBehavior: reducedMotion() ? ("auto" as const) : ("smooth" as const) }),
    [coordinates],
  );
  const sensors = useSensors(useSensor(PointerSensor, POINTER_OPTIONS), useSensor(KeyboardSensor, keyboardOptions));

  useEffect(() => {
    const landing = settling.current;
    if (!landing) return;
    const at = findCard(saved, landing.id);
    if (at && at.stage === landing.place.stage && at.index === landing.place.index) {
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
    if (keyboardDrag.current || !over || !previewRef.current) return;
    const id = Number(active.id);
    const current = previewRef.current;
    let place: Place;
    if (typeof over.id === "string") {
      const stage = over.id.replace("lane:", "") as StageKey;
      place = { stage, index: current[stage].filter((x) => x !== id).length };
    } else {
      if (over.id === id) return;
      const at = findCard(current, Number(over.id))!;
      const without = current[at.stage].filter((x) => x !== id);
      const translated = active.rect.current.translated;
      const below = translated ? translated.top + translated.height / 2 > over.rect.top + over.rect.height / 2 : false;
      place = { stage: at.stage, index: without.indexOf(Number(over.id)) + (below ? 1 : 0) };
    }
    const now = findCard(current, id);
    if (now && now.stage === place.stage && now.index === place.index) return;
    show(placeCard(current, id, place));
  }

  function finish(dropped: boolean) {
    const id = activeRef.current!;
    const final = previewRef.current;
    const place = final ? findCard(final, id) : null;
    const from = findCard(saved, id);
    const name = nameOf(id);
    setActiveId(null);
    activeRef.current = null;
    draggedAt.current = Date.now();
    const moved = dropped && place && from && (place.stage !== from.stage || place.index !== from.index);
    if (keyboardDrag.current && from) focusAfter.current = { id, stage: moved ? place.stage : from.stage };
    if (!moved) {
      show(null);
      if (keyboardDrag.current && from && !dropped) setMessage(say.putBack(name, describePlace(saved, from)));
      if (keyboardDrag.current && from && dropped) setMessage(say.dropped(name, describePlace(saved, from)));
      return;
    }
    settling.current = { id, place };
    move.mutate(
      { id, name, stage: place.stage, index: place.index },
      {
        // If the save fails, the cache is put back; stop showing the drop too.
        onError: () => {
          settling.current = null;
          show(null);
          if (focusAfter.current && from) focusAfter.current.stage = from.stage;
        },
      },
    );
    if (keyboardDrag.current) setMessage(say.dropped(name, describePlace(final!, place)));
  }

  const mutate = useRef(move.mutate);
  mutate.current = move.mutate;
  const moveFromMenu = useCallback((deal: DealRow, stage: StageKey) => {
    focusAfter.current = { id: deal.id, stage, menu: true };
    mutate.current({ id: deal.id, name: deal.name, stage, index: 0 });
    setMessage(say.movedFromMenu(deal.name, stageOf(stage).name));
  }, []);
  const wasDragged = useCallback(() => Date.now() - draggedAt.current < 300, []);

  const active = activeId !== null ? byId.get(activeId) : undefined;
  const overStage = active && preview ? findCard(preview, active.id)?.stage : undefined;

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
        onDragEnd={({ active: a }: DragEndEvent) => a && finish(true)}
        onDragCancel={() => finish(false)}
        accessibility={ACCESSIBILITY}
      >
        <div className={styles.board} data-testid="board">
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
              {lanes[s.key].map((id) => {
                const deal = byId.get(id);
                if (!deal) return null;
                return <DealCard key={id} deal={deal} onMove={moveFromMenu} wasDragged={wasDragged} />;
              })}
            </Lane>
          ))}
        </div>
        <DragOverlay dropAnimation={reducedMotion() ? null : undefined}>{active ? <DragCard deal={active} /> : null}</DragOverlay>
      </DndContext>

      <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true" data-testid="board-announcer">
        {message}
      </div>
    </>
  );
}
