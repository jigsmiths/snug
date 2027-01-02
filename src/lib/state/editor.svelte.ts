import { moveItems, turnItemsQuarter } from '../geometry/group'
import { copySite, emptyPlan, newId } from '../model/plan'
import { dropDeadLinks, toggleLink } from '../model/switching'
import type {
  Fitting,
  FittingKind,
  Floor,
  Item,
  Opening,
  Plan,
  Point,
  SiteFeature,
  Wall,
} from '../model/types'

export type Selection =
  | { kind: 'none' }
  | { kind: 'items'; ids: string[] }
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'fitting'; id: string }
  | { kind: 'site'; id: string }

export type Tool =
  | { kind: 'select' }
  | { kind: 'wall' }
  | { kind: 'opening'; opening: 'door' | 'window' }
  | { kind: 'fitting'; fitting: FittingKind }
  | { kind: 'choose-lights'; switchId: string }

export type PressOnItem = 'selects-only-it' | 'adds-or-removes-it'

export const NUDGE_MM = 10

const HISTORY_LIMIT = 100
const DUPLICATE_OFFSET_MM = 300

export class Editor {
  plan = $state<Plan>(emptyPlan())
  floorId = $state('')
  selection = $state<Selection>({ kind: 'none' })
  tool = $state<Tool>({ kind: 'select' })
  pressOnItem = $state<PressOnItem>('selects-only-it')
  revision = $state(0)
  openCount = $state(0)

  #past = $state.raw<Plan[]>([])
  #future = $state.raw<Plan[]>([])

  constructor() {
    this.floorId = this.plan.floors[0].id
  }

  get floor(): Floor {
    return this.plan.floors.find((f) => f.id === this.floorId) ?? this.plan.floors[0]
  }

  get selectedItems(): Item[] {
    const selection = this.selection
    if (selection.kind !== 'items') return []
    return this.floor.items.filter((i) => selection.ids.includes(i.id))
  }

  /** The selected item when exactly one is selected. */
  get selectedItem(): Item | undefined {
    const items = this.selectedItems
    return items.length === 1 ? items[0] : undefined
  }

  get selectedWall(): Wall | undefined {
    const selection = this.selection
    if (selection.kind !== 'wall') return undefined
    return this.floor.walls.find((w) => w.id === selection.id)
  }

  get selectedOpening(): Opening | undefined {
    const selection = this.selection
    if (selection.kind !== 'opening') return undefined
    return this.floor.openings.find((o) => o.id === selection.id)
  }

  get selectedFitting(): Fitting | undefined {
    const selection = this.selection
    if (selection.kind !== 'fitting') return undefined
    return this.floor.fittings.find((f) => f.id === selection.id)
  }

  get selectedSiteFeature(): SiteFeature | undefined {
    const selection = this.selection
    if (selection.kind !== 'site') return undefined
    return this.plan.site.find((f) => f.id === selection.id)
  }

  get hasUnsavedWork(): boolean {
    return this.revision > 0
  }

  get canUndo(): boolean {
    return this.#past.length > 0
  }

  get canRedo(): boolean {
    return this.#future.length > 0
  }

  open(plan: Plan) {
    this.plan = plan
    this.floorId = plan.floors[0].id
    this.selection = { kind: 'none' }
    this.#past = []
    this.#future = []
    this.revision++
    this.openCount++
  }

  showTheirPlan(plan: Plan) {
    const floorId = this.floorId
    this.plan = plan
    this.floorId = plan.floors.some((f) => f.id === floorId) ? floorId : plan.floors[0].id
    this.selection = { kind: 'none' }
    this.#past = []
    this.#future = []
  }

  saveUndoPoint() {
    this.#past = [...this.#past.slice(-(HISTORY_LIMIT - 1)), $state.snapshot(this.plan)]
    this.#future = []
    this.revision++
  }

  change(edit: () => void) {
    this.saveUndoPoint()
    edit()
  }

  undo() {
    const previous = this.#past.at(-1)
    if (!previous) return
    this.#future = [...this.#future, $state.snapshot(this.plan)]
    this.#past = this.#past.slice(0, -1)
    this.plan = previous
    this.revision++
  }

  abandonLastChange() {
    const previous = this.#past.at(-1)
    if (!previous) return
    this.#past = this.#past.slice(0, -1)
    this.plan = previous
    this.revision++
  }

  redo() {
    const next = this.#future.at(-1)
    if (!next) return
    this.#past = [...this.#past, $state.snapshot(this.plan)]
    this.#future = this.#future.slice(0, -1)
    this.plan = next
    this.revision++
  }

  showFloor(id: string) {
    this.floorId = id
    this.selection = { kind: 'none' }
  }

  select(id: string) {
    this.selectItems([id])
  }

  selectItems(ids: string[]) {
    this.selection = ids.length > 0 ? { kind: 'items', ids } : { kind: 'none' }
  }

  /** Adds an item to the selected group or takes it out. Locked items never join a group. */
  toggleItem(id: string) {
    const item = this.floor.items.find((i) => i.id === id)
    if (!item || item.locked) return
    const ids = this.selectedItems.filter((i) => !i.locked).map((i) => i.id)
    this.selectItems(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id])
  }

  clearSelection() {
    this.selection = { kind: 'none' }
  }

  addItem(item: Item) {
    this.change(() => this.floor.items.push(item))
    this.select(item.id)
  }

  selectWall(id: string) {
    this.selection = { kind: 'wall', id }
  }

  selectOpening(id: string) {
    this.selection = { kind: 'opening', id }
  }

  addWall(wall: Wall) {
    this.change(() => this.floor.walls.push(wall))
    this.selectWall(wall.id)
  }

  addOpening(opening: Opening) {
    this.change(() => this.floor.openings.push(opening))
    this.selectOpening(opening.id)
  }

  selectFitting(id: string) {
    this.selection = { kind: 'fitting', id }
  }

  addFitting(fitting: Fitting) {
    this.change(() => this.floor.fittings.push(fitting))
    this.selectFitting(fitting.id)
  }

  toggleSwitchLink(switchId: string, lightId: string) {
    this.change(() => toggleLink(this.plan, switchId, lightId))
  }

  selectSiteFeature(id: string) {
    this.selection = { kind: 'site', id }
  }

  importSite(from: Plan) {
    this.change(() => copySite(this.plan, from))
    this.clearSelection()
  }

  replaceOpening(opening: Opening) {
    this.change(() => {
      this.floor.openings = this.floor.openings.map((o) => (o.id === opening.id ? opening : o))
    })
  }

  removeSelected() {
    const floor = this.floor
    const selection = this.selection
    const fixed = selection.kind === 'none' || selection.kind === 'site'
    const locked =
      this.selectedItems.some((i) => i.locked) ||
      this.selectedFitting?.locked ||
      this.selectedOpening?.locked
    if (fixed || locked) return
    this.change(() => {
      if (selection.kind === 'items') {
        floor.items = floor.items.filter((i) => !selection.ids.includes(i.id))
      } else if (selection.kind === 'opening') {
        floor.openings = floor.openings.filter((o) => o.id !== selection.id)
      } else if (selection.kind === 'fitting') {
        floor.fittings = floor.fittings.filter((f) => f.id !== selection.id)
      } else {
        floor.walls = floor.walls.filter((w) => w.id !== selection.id)
        floor.openings = floor.openings.filter((o) => o.wallId !== selection.id)
        floor.fittings = floor.fittings.filter(
          (f) => f.mount.kind !== 'wall' || f.mount.wallId !== selection.id,
        )
      }
      dropDeadLinks(this.plan)
    })
    this.clearSelection()
  }

  get canMoveSelectedItems(): boolean {
    const items = this.selectedItems
    return items.length > 0 && !items.some((item) => item.locked)
  }

  turnSelected() {
    const items = this.selectedItems
    if (this.canMoveSelectedItems) this.change(() => turnItemsQuarter(items))
  }

  nudgeSelected(by: Point) {
    const items = this.selectedItems
    if (this.canMoveSelectedItems) this.change(() => moveItems(items, by))
  }

  flipSelected() {
    const only = this.selectedItem
    if (only && !only.locked) this.change(() => (only.flipped = !only.flipped))
  }

  duplicateSelected() {
    const items = this.selectedItems
    if (items.length === 0) return
    const copies = items.map((item): Item => ({
      ...$state.snapshot(item),
      id: newId(),
      center: { x: item.center.x + DUPLICATE_OFFSET_MM, y: item.center.y + DUPLICATE_OFFSET_MM },
      locked: false,
    }))
    this.change(() => this.floor.items.push(...copies))
    this.selectItems(copies.map((copy) => copy.id))
  }
}
