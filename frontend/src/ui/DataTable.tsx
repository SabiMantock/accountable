import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Search, Trash2, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button, IconButton } from "./Button";
import { EmptyState } from "./EmptyState";
import { compareValues, isEmpty, matchesSearch, PAGE_SIZE, pageCount, pageLabel, type Cell } from "./table";
import styles from "./DataTable.module.css";
import searchField from "./SearchField.module.css";

export type Column<T> = {
  id: string;
  header: string;
  /** The value sorted on. Empty values (null, undefined, "") always go last. */
  value: (row: T) => Cell;
  /** What the cell shows. Defaults to the value. */
  cell?: (row: T) => ReactNode;
  /** Numbers and money: right-aligned in JetBrains Mono. */
  numeric?: boolean;
};

type Props<T extends { id: number }> = {
  /** "organization" and "organizations", for the search label and the empty messages. */
  noun: { one: string; many: string };
  rows: T[];
  /** How many records there are before any search or filter, for "No deals yet." */
  total: number;
  columns: Column<T>[];
  /** The fields the search looks in (TBL-7). */
  searchFields: (row: T) => Cell[];
  query: string;
  onQueryChange: (query: string) => void;
  defaultSort?: string;
  rowName: (row: T) => string;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  newButton: ReactNode;
  toolbar?: ReactNode;
  /** Shown when a filter, not the search, leaves no rows. */
  filteredEmpty?: string;
};

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

/** A table with a search box, sortable headings, 25 rows a page, and Edit and Delete on each row. */
export function DataTable<T extends { id: number }>(props: Props<T>) {
  const { noun, rows, total, columns, searchFields, query, onQueryChange, rowName, onEdit, onDelete } = props;
  const [sorting, setSorting] = useState<SortingState>([{ id: props.defaultSort ?? columns[0].id, desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE });

  const found = useMemo(
    () => rows.filter((row) => matchesSearch(searchFields(row), query)),
    [rows, searchFields, query],
  );

  // Keep the page in range when rows go away, after a delete or a filter. Setting state here,
  // before anything is shown, makes React render again at once with the page in range.
  const lastPage = pageCount(found.length) - 1;
  if (pagination.pageIndex > lastPage) setPagination((p) => ({ ...p, pageIndex: lastPage }));

  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return helper.columns(
      columns.map((column) =>
        helper.accessor(
          (row: T) => {
            const value = column.value(row);
            return isEmpty(value) ? undefined : value;
          },
          {
            id: column.id,
            header: column.header,
            sortFn: (a, b, id) => compareValues(a.getValue(id) as Cell, b.getValue(id) as Cell),
            sortUndefined: "last",
            sortDescFirst: false,
          },
        ),
      ),
    );
  }, [columns]);

  const table = useTable({
    features,
    columns: tableColumns,
    data: found,
    getRowId: (row) => String(row.id),
    state: { sorting, pagination },
    onSortingChange: (updater) => {
      setSorting(updater);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onPaginationChange: setPagination,
    enableSortingRemoval: false,
    enableMultiSort: false,
    autoResetPageIndex: false,
  });

  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const searchId = `search-${noun.many}`;

  function search(text: string) {
    onQueryChange(text);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }

  let empty: ReactNode = null;
  if (total === 0) {
    empty = <EmptyState message={`No ${noun.many} yet.`}>{props.newButton}</EmptyState>;
  } else if (found.length === 0 && query.trim()) {
    empty = (
      <EmptyState message={`No ${noun.many} match "${query.trim()}"`}>
        <Button variant="secondary" icon={<X aria-hidden="true" />} onClick={() => search("")}>
          Clear search
        </Button>
      </EmptyState>
    );
  } else if (found.length === 0) {
    empty = <EmptyState message={props.filteredEmpty ?? `No ${noun.many} to show.`} />;
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <div className={[searchField.field, styles.search].join(" ")}>
          <Search aria-hidden="true" />
          <label htmlFor={searchId} className="sr-only">
            Search {noun.many}
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={`Search ${noun.many}`}
            autoComplete="off"
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {props.toolbar}
      </div>

      {empty ?? (
        <>
          <table className={styles.table}>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const column = byId.get(header.column.id)!;
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className={column.numeric ? styles.numeric : undefined}
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      >
                        <button type="button" className={styles.sort} onClick={header.column.getToggleSortingHandler()}>
                          {column.header}
                          {sorted === "asc" ? <ArrowUp aria-hidden="true" /> : null}
                          {sorted === "desc" ? <ArrowDown aria-hidden="true" /> : null}
                        </button>
                      </th>
                    );
                  })}
                  <th className={styles.actionsHead}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const record = row.original;
                const name = rowName(record);
                return (
                  <tr key={row.id}>
                    {columns.map((column) => (
                      <td key={column.id} className={column.numeric ? styles.numeric : undefined}>
                        {column.cell ? column.cell(record) : (column.value(record) ?? "")}
                      </td>
                    ))}
                    <td className={styles.actions}>
                      <IconButton
                        label={`Edit ${name}`}
                        icon={<Pencil aria-hidden="true" />}
                        onClick={() => onEdit(record)}
                      />
                      <IconButton
                        label={`Delete ${name}`}
                        tone="danger"
                        icon={<Trash2 aria-hidden="true" />}
                        onClick={() => onDelete(record)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={styles.pager}>
            <span className={styles.pageLabel} aria-live="polite">
              {pageLabel(pagination.pageIndex, found.length)}
            </span>
            <div className={styles.pageButtons}>
              <Button variant="secondary" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
                Previous
              </Button>
              <Button variant="secondary" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** "No organization" in muted italics, for a missing link. */
export function Missing({ children }: { children: ReactNode }) {
  return <span className={styles.missing}>{children}</span>;
}
