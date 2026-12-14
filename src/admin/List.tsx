import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type Row,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Icon } from '@/islands/Icon'
import { reload, remove, reorder, useCollection } from './data'
import { Editor } from './Editor'
import { confirm } from './feedback'
import type { Resource } from './resources'
import { Heading, Status, sentence } from './ui'

export type Item = Record<string, unknown> & { id: string }

interface Props {
  resource: Resource
  locked?: (doc: Item) => string | undefined
  /** Extra buttons at the end of each row. */
  rowTools?: (doc: Item) => ReactNode
  /** Extra panels under the form. */
  panel?: (doc: Item | undefined, tools: { set: (name: string, value: unknown) => void }) => ReactNode
  children?: ReactNode
}

const TEXT_KINDS = ['text', 'telugu', 'textarea']

function DragRow({ row, sortable }: { row: Row<Item>; sortable: boolean }) {
  const { setNodeRef, attributes, listeners, transform, transition } = useSortable({
    id: row.id,
    disabled: !sortable,
  })
  return (
    <tr ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
      {sortable && (
        <td className="w-10">
          <button
            type="button"
            className="grid size-11 touch-none place-items-center"
            aria-label="Drag to reorder"
            {...attributes}
            {...listeners}
          >
            <Icon name="drag" />
          </button>
        </td>
      )}
      {row.getVisibleCells().map((cell) => (
        <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
      ))}
    </tr>
  )
}

export function List({ resource, locked, rowTools, panel, children }: Props) {
  const {
    collection,
    title,
    one,
    fields,
    columns: shown,
    defaults,
    sortable = false,
    autosaveWhen,
  } = resource
  const { docs, ready, error } = useCollection(collection)
  const { docs: members } = useCollection('members')
  const [filter, setFilter] = useState('')
  const [sorting, setSorting] = useState<SortingState>([])
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get('open'))

  const rows = useMemo(() => {
    const items = docs as unknown as Item[]
    return sortable ? [...items].sort((a, b) => Number(a.order) - Number(b.order)) : items
  }, [docs, sortable])

  const columns = useMemo((): ColumnDef<Item>[] => {
    const names = new Map(members.map((m) => [m.id, m.fullName]))
    return [
      {
        id: 'pick',
        enableSorting: false,
        header: ({ table }) => (
          <input
            type="checkbox"
            className="size-5"
            aria-label="Pick everything"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            className="size-5"
            aria-label="Pick this one"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
        ),
      },
      ...shown.map(
        ({ name, label, show }, i): ColumnDef<Item> => ({
          id: name,
          header: label,
          // Dates sort by their stored value, people by name.
          accessorFn: (doc) =>
            name === 'date' || name === 'birthDate'
              ? String(doc[name] ?? '')
              : (names.get(String(doc[name])) ?? doc[name] ?? ''),
          cell: ({ row, getValue }) => {
            const text = show ? show(row.original) : sentence(String(getValue()))
            return i === 0 ? (
              <button type="button" className="link min-h-11 text-left" onClick={() => setOpen(row.id)}>
                {text || 'Untitled'}
              </button>
            ) : (
              text
            )
          },
        }),
      ),
      { id: 'tools', enableSorting: false, header: '', cell: ({ row }) => rowTools?.(row.original) },
    ]
  }, [shown, members, rowTools])

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: filter, rowSelection: picked },
    getRowId: (doc) => doc.id,
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    onRowSelectionChange: setPicked,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })
  const visible = table.getRowModel().rows
  const chosen = Object.keys(picked).filter((id) => picked[id])
  const canDrag = sortable && !filter && sorting.length === 0

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const dropped = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = rows.map((doc) => doc.id)
    reorder(
      collection as Parameters<typeof reorder>[0],
      arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
    )
  }

  // "n" starts a new entry. App sends it, so typing in a field never triggers it.
  useEffect(() => {
    const start = () => setOpen('new')
    window.addEventListener('admin:new', start)
    return () => window.removeEventListener('admin:new', start)
  }, [])

  const removePicked = async () => {
    const label = chosen.length === 1 ? `This ${one}` : `${chosen.length} entries`
    if (
      await confirm(
        `Delete ${chosen.length === 1 ? `this ${one}` : label}?`,
        'It stays in the trash for 30 days, then it is gone.',
        'Delete',
      )
    ) {
      setPicked({})
      remove(collection, chosen, label)
    }
  }

  const doc = open && open !== 'new' ? rows.find((item) => item.id === open) : undefined
  const blanks = useMemo(
    () => ({
      ...Object.fromEntries(fields.filter((f) => TEXT_KINDS.includes(f.kind)).map((f) => [f.name, ''])),
      ...defaults,
    }),
    [fields, defaults],
  )

  return (
    <>
      <Heading title={title}>
        <button type="button" className="button" onClick={() => setOpen('new')}>
          Add {one}
        </button>
      </Heading>
      {children}
      <Status
        ready={ready}
        error={error}
        retry={() => reload(collection)}
        empty={rows.length === 0 && `Nothing here yet. Add the first ${one}.`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            type="search"
            className="input max-w-xs"
            placeholder="Filter"
            aria-label={`Filter ${title.toLowerCase()}`}
            data-filter
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <span className="label" role="status">
            {visible.length} of {rows.length}
          </span>
          {chosen.length > 0 && (
            <button type="button" className="button danger" onClick={removePicked}>
              Delete {chosen.length}
            </button>
          )}
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dropped}>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard */}
          <section className="relative overflow-x-auto" aria-label={title} tabIndex={0}>
            <table className="table">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {canDrag && (
                      <th>
                        <span className="sr-only">Order</span>
                      </th>
                    )}
                    {group.headers.map((header) => {
                      const direction = header.column.getIsSorted()
                      const content = flexRender(header.column.columnDef.header, header.getContext())
                      return (
                        <th
                          key={header.id}
                          aria-sort={
                            direction === 'asc'
                              ? 'ascending'
                              : direction === 'desc'
                                ? 'descending'
                                : undefined
                          }
                        >
                          {header.column.getCanSort() ? (
                            <button
                              type="button"
                              className="min-h-11"
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              {content} {direction === 'asc' ? '↑' : direction === 'desc' ? '↓' : ''}
                            </button>
                          ) : header.id === 'tools' ? (
                            <span className="sr-only">Tools</span>
                          ) : (
                            content
                          )}
                        </th>
                      )
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                <SortableContext items={visible.map((row) => row.id)} strategy={verticalListSortingStrategy}>
                  {visible.map((row) => (
                    <DragRow key={row.id} row={row} sortable={canDrag} />
                  ))}
                </SortableContext>
              </tbody>
            </table>
          </section>
        </DndContext>
      </Status>
      {(open === 'new' || doc) && (
        <Editor
          key={open}
          collection={collection}
          title={
            doc
              ? String(doc.fullName ?? doc.title ?? doc.name ?? doc.question ?? doc.email ?? sentence(one))
              : `New ${one}`
          }
          fields={fields}
          doc={doc}
          defaults={blanks}
          autosaveWhen={autosaveWhen}
          locked={doc && locked?.(doc)}
          onClose={() => setOpen(null)}
        >
          {panel && ((tools) => panel(doc, tools))}
        </Editor>
      )}
    </>
  )
}
