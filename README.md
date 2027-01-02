# snug

Plan a house to scale in the browser. Load a floor plan, then add, resize, rotate and drag
furniture to see what fits. Everything is in millimetres.

- Walls, doors with their swing, folding doors, windows, stairs and the stairwell above them
- Rectangles, round shapes, L shapes and C shapes
- Items that overlap a wall, the stairs, a door swing or each other turn red. Items in front of a
  window turn amber. Heights count, so a wall unit can sit above a counter.
- More than one floor, in one shared coordinate system
- Saved in the browser, or on the snug server as one plan that everyone shares. Open and Export read
  and write a plan as JSON.

## Run it

```sh
just install
just dev
```

`just test` runs the tests. `just lint` runs the format checks, the type check and `go vet`.
`just fmt` formats.

## Your own house

`plans/` is ignored by git, so drawings and measurements stay off the repository.
`just dev` opens `/?plan=/plans/house.json`, which loads that file the first time. After that the
copy saved in the browser wins. Use Open to load the file again.

`just plan` runs `plans/build.ts` if you keep a script that writes `plans/house.json`. It
overwrites that file, so once you edit walls in the app, Export is the copy to keep.

## One shared plan

`just serve` builds the app and runs the snug server on <http://localhost:8080>. The server keeps
one plan in `.data/`, and every browser that opens it sees and edits that plan.

- A browser looks for the others' changes every 30 seconds and when its window gets focus.
- If two people change the plan at once, the second save is refused. That person chooses between
  "Load theirs" and "Keep mine".
- Every change saves itself, and the toolbar says "Saved" once it has. A save that fails is tried
  again until it works, with up to 30 seconds between tries.
- The server keeps the last 20 saves as files, named by revision.
- A plan's original drawings are not part of the build. Upload each one once and the server keeps
  it beside the plan and serves it at `/plans/<name>`:
  `curl -X PUT --data-binary @ground.png http://localhost:8080/api/drawings/ground.png`
- The server has no login of its own. Put it behind one.
- The toolbar and the side panel show the version the image was built from. A local build says
  `dev`.

The image at `ghcr.io/jigsmiths/snug` runs the same server on port 8080 as user 1000 and keeps the
plan in `/data`. Mount a volume there.

## Walls, doors and windows

- Click a wall, door or window to edit its sizes in the side panel
- Wall tool: drag to draw a wall. It stays horizontal or vertical and snaps to nearby wall faces
  and ends.
- Door and Window tools: click a wall to place one. It is locked in place; untick "Locked in
  place" in the side panel to slide it along the wall, resize it or delete it.
- Escape goes back to the Select tool

## Areas

- Each room name shows the area of the walled space around it, measured between wall faces
- With nothing selected, the side panel lists the rooms on the floor, the total of the ticked
  rooms and the footprint including walls. Untick a room, such as the garage, to leave it out.
- Doors and gaps do not join rooms. Names that share one space share one area.
- A space with a missing wall reads as not walled in. Perimeter walls do not enclose a room.
- Low walls divide rooms like full-height ones
- The stair opening is taken out of the upper floor
- A room's note from the plan file shows in the panel as the drawing's figure, not on the canvas

## Site

- A plan file can carry a site: the erf boundary, building lines, paving, pergolas and service
  points. It is drawn under the house and "Fit site" zooms out to it.
- Boundary and yard walls are ordinary walls marked "Perimeter or yard wall" in the wall panel.
  They take doors and gates like any wall, and "Fit" leaves them out.
- Perimeter walls and pergola posts are solid, so outdoor furniture gets gap readouts and overlap
  warnings. Anything that crosses the erf boundary turns red.
- Click a site feature to see its sides and area. Site features are not edited in the app.
- "Import site" copies the site and the perimeter walls, with their gates, out of a plan file.
  House walls, furniture and sockets stay as they are. Perimeter walls already in the plan are
  replaced.

## Printing and PDF

- "Print" opens the print settings: this floor or all floors, house only or the whole site, fit to
  page or a true scale (1:50, 1:100, 1:200), A4 or A3, and furniture sizes on or off.
- For a PDF, choose "Save as PDF" in the browser's print window. Keep its scale at 100%, or a true
  scale will be off.
- Each page has a title block with the scale and a scale bar. What is ticked under Show is what
  prints. Selections, gap readouts and problem colours do not print.
- A plan bigger than the paper at a true scale continues onto more pages, left to right and then
  top to bottom. Neighbouring pages repeat a 10 mm strip so they can be lined up and taped. The
  dialog says how many pages to expect.

## Sockets, switches and lights

- Pick one from the Electrical menu, then click a wall. It stays active so you can place several.
  Lights and extractor fans go anywhere on the ceiling. Distribution boards go on a wall.
- Each one is locked in place so a stray drag cannot move it. Untick "Locked in place" in the side
  panel to drag it along its wall, change its height, side or type, or delete it.
- To show which lights a switch turns on, select the switch, press "Choose lights" and click the
  lights. A dashed line joins each pair. Change floor while choosing to reach lights upstairs.
- Furniture that stands in front of a socket or switch at its height turns amber

## On a phone

- Below tablet width the plan fills the screen and the side panel becomes a sheet at the bottom.
  Tap its line to open or hide it.
- One finger pans or drags furniture. Two fingers pinch to zoom.
- Below 1280 px wide the toolbar has two rows. The second scrolls sideways, and Import site,
  Open, Export and Print are under Menu.
- Tap an item and a bar above the plan offers nudge arrows, Rotate, Flip, Duplicate and Delete.
- To select several items, pick Select several under Menu and tap each one, then tap Done. Or
  hold a finger on empty floor until a box appears and drag it over them.
- A tap near a wall, door or socket selects it, so you need not hit it exactly.

## Keys

- Drag to move, drag the background to pan, pinch or Ctrl + scroll to zoom
- Shift + click adds an item to the selection or takes it out. Shift + drag on empty floor
  selects everything the box touches. Drag any selected item to move them all; R, arrows, Delete
  and Duplicate act on the whole group.
- R rotates 90 degrees, F flips, arrow keys nudge 10 mm (Shift for 100 mm)
- Delete removes the selection. Cmd + Z undoes, Shift + Cmd + Z redoes.
- Hold Alt while dragging to turn snapping off
