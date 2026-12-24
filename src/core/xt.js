/**
 * core/xt.js
 *
 * XT — registry of element types (each type provides prims, draw, build3, panel, spec …), Russian type names (TN),
 * network-view flags and the default extension data of a project.
 */
/**
 * @typedef {object} ElementType  Contract of an element type registered as XT[type]. Every member is optional
 * unless noted; the generic code (picking, snapping, rendering, 3D, properties, specification, checks) calls
 * whatever the type provides.
 *
 * Roles (checked by tools/xt-contract.js): a record that has any hook of a role has all of them.
 * @role plan  prims draw — a type that is on the plan is picked, snapped and drawn
 * @role ports portsOf followPorts — a type with ports: the links before the change and their move after it
 * @role mapoff mapOff mapOffGroup — a hosted opening: the check of a copy and the same for the group
 * @requires cutFrame cut — a frame of a cut belongs to a cut of the type
 * @requires k3own k3
 * @requires k3tail k3
 * @requires panelAfter panel
 * @requires dialogPanel panel
 * @requires mirror map
 * @requires basic fields
 * @requires build3 k3 — the 3D model has its cache key (a type without 3D has k3 returning null and no build3)
 *
 * Geometry on the plan
 * @property {string|null} layer          default layer of new elements of this type
 * @property {(e)=>Prim[]} prims          plan primitives ({t:'s',a,b} segments, arcs) for picking, snapping, trim
 * @property {(e,p)=>number|null} dist    distance from point p to the element (negative = inside), null = not hit
 * @property {(e,p)=>boolean} inside      point-in-element test for window/crossing selection
 * @property {(e)=>{p,k,area?}[]} keys   snap key points (k: 'end' | 'mid' | 'ins' | 'cen' | 'quad' | …; area — capture radius of a 'cen' around the point, mm)
 * @property {string} ovl              the calculation overlay this element is (id of core/overlays.js): in the state «нет» it is not drawn, not picked, gives no snaps (it is still calculated); «тускло» — drawn paler
 * @property {(e)=>boolean} snapOnly      the snaps of this element are only its keys: no «Ближайшая» / «Нормаль» / «Пересечение» by its prims and no snaps to the edges of its 3D (lights)
 * @property {(e)=>Point[]} dimPts         the measured points of a dimension on the plan: an element on one of them is placed by it (blocks/building/walls/frame-slide.js tells about it before a shift). Type: dim
 * @property {(e)=>Point[]} sample        points that represent the element (zoom extents, box selection)
 * @property {(n,e,f,dA)=>void} map       copy geometry of e into n mapped by f (move/rotate/mirror/scale), dA = rotation
 * @property {(n,e,f,th)=>void} mirror    called after map when the element is mirrored (f = reflection, th = mirror angle): fixes what a plain map cannot (a wall swaps its ends)
 * @property {(e,set)=>Grip[]} grips      editable grips: [{p, apply: set((n, p) => …)}]
 * @property {(e)=>boolean} arcEdges      the outline `e.pts` of the element keeps arc segments as bulges in `e.b` (one per point, as in a polyline): the vertex editing (drafting/vertex-edit.js) keeps `e.b` in step with `e.pts`, and the menu of an edge grip offers «Дуга» / «Выпрямить». Types: pline, shole (a free outline)
 * @property {(e,color,o,ghost,col)=>void} draw  draw on the plan (ctx, w2s, view.k); o = {sel, hover}
 * 3D
 * @property {(e)=>any} k3                cache key: the 3D model is rebuilt only when JSON(k3) changes; null = no 3D
 * @property {boolean} k3own              k3 returns the whole key (the key is JSON(k3)); otherwise the key is JSON([e, k3(e)])
 * @property {(e)=>string} k3tail         string appended to the cache key (what the model depends on besides k3: cables ending in a box, hops of a wire); '' = nothing
 * @property {(e)=>THREE.Object3D} build3 3D model (usually MB → meshGroup)
 * @property {(e)=>THREE.Object3D} parts3 exploded / "parts" model for the object dialog and views
 * Cutters, frames and holes (what an element cuts out of floors, ceilings, slabs and the 3D cutaway)
 * @property {(e,where:'floor'|'ceil')=>Point[]|Point[][]|null} cut  plan outline ({x,y}) the element cuts out of the finish of the level: 'floor' — the layout of the floor covering, 'ceil' — ceilings (a rail in a niche, a column, a radiator, a shaft, a glass sill); null or < 3 points — no cut; an array of outlines — several cutters (a wall: the pieces between its openings). Read by blocks/building/slabs/plan-cutters.js (planCutters, one try/catch per element; a `CUTK['type:kind']` entry of the same file takes precedence). Types: col, curtain, rad, shole, vshaft, glass (assigned after the record: XT.glass.cut), wall ('floor' only: the body of the wall minus the openings down to the floor), gbody and solid ('floor' only: the footprint of a body that stands on the floor)
 * @property {(e)=>({def:boolean}|null)} floorFin  the element has the property «Чистовой пол под элементом» (`e.finUnder`, true / false; `def` is the value of an element that has none): the top finishing layer of the floor (the covering with its glue, grout and underlay, the layout) goes under it (true) or is cut out (false); the screed, the self-levelling layer, the waterproofing, the sound and heat layers always go under it (a wall body is the only thing that cuts them). null — the element has no such property (a bath of the free-standing kind, a wall that is not in an island). The generic panel of the properties adds the check mark (ui/properties.js). Types: col, gbody, solid, fix (the kinds that FIXK gives `floorFin`: bath, shower), wall (an island of walls: blocks/building/walls/wall-islands.js)
 * @property {boolean} floorFinFoot  with `floorFin`: the `cut(e,'floor')` (or CUTK) of the element is its footprint, and the generic code turns it from a cutter of the whole floor into a cutter of the finish only (planCutters: no cutter for 'floor', the footprint for 'cover' when the property is off). Without it the type gives the cutters itself (a wall: its body for 'floor', the inside of an island for 'cover'). Types: col, gbody, solid, fix
 * @property {(e,where:'floor'|'ceil')=>({depth:number,kind:string}|null)} cutFrame  the cut of this element has its own frame (a curtain niche: edge track, hangers, a board of `depth` mm); kind 'prof' — the edges are held by a profile of a library: no track, no board; null — no frame. Read by blocks/building/slabs/ceilings.js (frameEdgesOf: the edges of the ceiling cut that run along a framed cutter) and blocks/finishes/checks-finishes.js. Types: curtain, trim, hvu (needs `cut`)
 * @property {(e,level)=>({polys:Point[][],z0:number,z1:number}|null)} slabHole  the hole the element makes itself in the slabs it crosses (a riser, a vent shaft): contours in the plan and the height range from the floor of `level`, mm; null — no hole. Read by blocks/building/slabs/slab-pass.js for every element of every level that crosses a slab by height. Types: fix (passes to FIXK[kind].slabHole: the riser kinds of plumbing/risers.js), vshaft, asm (the vertical pipes of an assembly that leave their level: assembly/asm-type.js)
 * @property {(e)=>Array<{a:number[],b:number[],r?:number,sec?:number[][],rh?:number,d?:number,i?:number,sewer?:boolean,thru?:boolean,own?:number[],label?:string,wall?:number,trim?:boolean,noTrim?:boolean,no?:string,fall?:number,word?:{nom:string,acc:string,gen:string}}>} frameBodies  what the studs of the framed walls are fitted to: the runs of an engineering route or a box sunk into the wall (blocks/building/walls/frame-bodies.js; unlike `bodies` they are not checked against each other). A run a–b ([x, y, z], z from the floor of the level, mm) — a capsule of the radius r with the insulation, or with `sec` (two half-vectors of a rectangular section) a bar with square ends; rh — the radius with the sleeve (the hole in a stud), d — the nominal size, sewer — the sewage (never through the studs along the wall), thru — may pass through the studs, fall — the least slope from a to b its holes must keep, no — the words why it may not pass, own — ids of the walls it is laid in on purpose, wall — the only wall it is judged in (a niche), trim — wider than a bay it gets a framed opening, noTrim — the frame of a build-up makes no trimmers round it, i — the run of the element, label — the name for the remarks, word — the words for the buttons. The element puts the remarks itself by its check rule (frameIssues of building). Types: pipe, fix (passes to FIXK[kind].frameBodies: the risers), asm, dev (the backboxes, the flush panel), duct, acl, ac
 * @property {(e)=>Array<{a:number[],b:number[],r:number,rh?:number,d?:number,i?:number,sewer?:boolean,thru?:boolean,own?:number[],label?:string}>} frameBodies  the bodies of an engineering route the studs of the framed walls are fitted to (blocks/building/walls/frame-bodies.js; unlike `bodies` they are not checked against each other): capsules a–b ([x, y, z], z from the floor of the level, mm) of the radius r with the insulation; rh — the radius with the sleeve (the hole in a stud), d — the nominal size, sewer — the sewage (never through the studs along the wall), thru — may pass through the studs, own — ids of the walls it is laid in on purpose, i — the run of the element, label — the name for the remarks. Types: pipe, fix (passes to FIXK[kind].frameBodies: the risers), asm
 * @property {(e)=>Array<{poly:number[][],z0:number,z1:number}|{a:number[],b:number[],r:number,label?:string}>} routeBodies  the bodies a route assembled from a sketch («Собрать» of the MEP mode, plumbing/asm-sewer-route.js pkrEnv) goes round, for a type that has no `frameBodies` (without the hook those are read): prisms — an outline [[x, y], …] of the plan with the heights z0…z1 from the floor of the level, or capsules a–b of the radius r, mm. Type: duct
 * @property {(e)=>Array<{wall:object,p:number[],d:number[],n?:number[],r?:number,w?:number,h?:number,depth?:number,row?:object}>} wallPass  the holes the element makes itself in the walls it passes (a duct, a pipe): for every pass the wall entity, the point [x, y, z] of the axis on the centre surface of the wall (mm, z from the floor of the level), the 3D direction of the axis and the size of the hole — the radius `r` of a round one or `w` × `h` of a rectangular one; `depth` — a blind hole of this depth from the face the axis goes in by (the niche of a backbox), `row` — { n, pitch, r, a, vert }: such holes in a row, the bridges between them cut `2a` wide. The wall cuts a straight channel along that axis through its build-up and its finish (blocks/building/walls/wall-passes.js: `wallPasses`, `wallPassCuts` → `mb.cuts`; the cache key of the 3D of the wall follows the passes). Types: duct, pipe, dev (the backboxes), asm (given by the system of the assembly: `wallPass` of asmSystem)
 * @property {(e,w)=>Array<{x0:number,x1:number,z0:number,z1:number,side:number,depth:number,raw?:number,n:string,id:number,noFrame?:boolean}>} wallNiches  the niches the element cuts into the build-up of the wall `w` (wall frame: x along the axis from w.a, z from the wall bottom, depth from the structural face of the side ±1): the layers and the sheets of the wall are cut there (walls.js wallNiches → wallOpeningNiches: 3D, sections, the sheet layout). Type: trim (a recessed profile whose section goes deeper than the finish)
 * @property {(e,w,side:number)=>({x0:number,x1:number,z0:number,z1:number}|null)} faceCut  the part of the face of the wall `w` (side ±1) where the element takes the place of the finish — the finish of the zones ends at it (finishing.js sideObstacles; x along the axis, z absolute height, mm). Type: trim (a recessed profile: the groove in the finish)
 * @property {(l,M,c,hz:number[])=>object|null} hwPlan  the hardware models of a door leaf and their mortises (shaped cuts of MB.cuts in the leaf and the frame): `buildDoor3` asks it before it sweeps the frame and builds the leaf; `subs` of the plan — the parts with a motion of their own for the opening animation, [{ grp, at(angle) → (x, y, z) → point of the door }]. Type: door (blocks/building/openings/door-models.js doorHwPlan)
 * @property {(e)=>({pts:Point[],z0:number,z1:number}|null)} cutSpan  the height range { z0, z1 } (mm) and the plan points of a body that the 3D cutaway cuts like a column: the part above the cut height is clipped and capped, a body wholly above the cut is hidden. Read by blocks/view3d/cutaway.js (the same hook decides which entities the cut of walls skips). Types: col, beam
 * Ports (things that follow the element)
 * @property {(e)=>Link[]} portsOf        the connections that stand on the element before it changes: [{ d: connected entity, i: point index, … }] (duct ends at the spigots of a unit: { d, i, key, old }; taps on a main duct: { d, i, seg, u }). Read together with `followPorts` by blocks/commands/commands.js (move/rotate/copy of a selection and the grip stretch) and uikit/forms.js (a field typed in the panel); the plumbing function `portsOf(f)` of plumbing/pipes.js is another thing (connection points of a fixture, it is not this hook). Types: hvu, ac, duct
 * @property {(e,links:Link[])=>void} followPorts  after the element changed: moves the connected ends found by `portsOf` to the new places (a duct end to its spigot, a tap to the same run and parameter of the main). Called only where `portsOf` exists too. Types: hvu, ac, duct
 * Features of single types (called by name, XT.<type>.hook(e); no generic caller unless said)
 * @property {(e)=>Array<{a:number[],b:number[],r:number,part?:string}|{mn:number[],mx:number[],part?:string}>} bodies  the bodies of the element for the intersection checks (R14), in the level: capsules { a, b, r } (the axis [x, y, z] of a pipe or of an arm of a fitting, mm — x, y of the plan, z over the floor of the level — and its radius) or boxes { mn, mx }; `part` — the id of the part of the element the body belongs to. A route asks the obstacles of any type the same way, without knowing the type by name. Read by blocks/assembly/asm-type.js (asmClashOthers: an assembly against the other elements that give bodies; the check rule «assembly»). Type: asm
 * @property {(e)=>Array<[string,string]>} checks  the checks of the element that its own panel and the check rules read: [['bad'|'warn'|'info', text]]. No generic caller: blocks/hvac/checks-hvac.js calls hvChecks (hvu) directly, the panels call the type's function (hvChecks, acalcChecks); the checks of `ac` (acChecks) are not a hook. Types: hvu, acalc
 * @property {(e)=>any} calc               the calculation of the element (glass: the report with the issues, the result is the same as glassCalcOf(e)); no generic caller — glass-view and the panel call glassCalcOf. Type: glass
 * @property {(e,short?:boolean)=>string} label  caption text of the element (hvu: the kind, the size, the machine); read through the exported hvLabel by blocks/hvac/air-calc.js and blocks/hvac/air-units.js (the 3D tag, the panel, the specification, the drawing captions of ventLabel); no generic caller. Type: hvu
 * @property {(kind:string)=>string[]} family   the kinds a fixture may be switched to (its family); read by the command of the fixture (commands/element-commands.js mkFix). Type: fix
 * @property {(e)=>Point} dir              unit vector of the viewing direction of a section (the normal of its line, flipped by e.flip); read by views, sheet-render, network-view, drafting/annotations. Type: sect
 * @property {(e)=>{r:number,a0:number,a1:number,sw:number,val:number,tp:Point}} geo  geometry of an angular dimension (radius, the angles of its ends, the sweep, the value in degrees, the point of the caption); read by blocks/drafting/entities.js (prims, dist, draw, panel). Type: adim
 * @property {(e)=>Point|null} pt          the point of the element on its host (a load on a wall); null when the host is gone; read by reinforcement.js and building/checks-building.js. Type: load
 * @property {(e)=>[Point,Point][]} segs   the line segments of the element on its host (a reinforcement: a bar or a plate); [] when the host is gone; read by reinforcement.js and building/checks-building.js. Type: reinf
 * @property {(e)=>Point[]} poly           plan polygon of the body of a beam (with the fire protection); read by structure.js, hvac/air-units.js, electrical/routing.js and checks-electrical.js. Type: beam
 * @property {(e,mode:string)=>Array<[number[],number[]]>} ledSegs  where a LED strip can be laid along the element: segments [[x,y,z],[x,y,z]] by the mode ('top', 'shelves', …); read by blocks/electrical/led-lines.js (the strip with `src`, the choice «Где» in its panel). A third item {w,t,sec} of a segment — the strip lies in the groove of a profile: its box across, mm, and its long edges [[from,to],…] round the section (no profile of its own then); null — the element has no place for a strip (the click of «Подсветка» passes it by). Types: casework, wniche, trim, curtain
 * @property {(o)=>object[]} srcLines       the LED strips made from the element `o` (their `src`); read by finishes/fergipps.js (a diffuser glows when there is a strip in the profile). Type: ledline
 * @property {(o)=>object} srcAdd         adds an LED strip that lies in the groove of the profile `o` and follows it (the button «Лента в профиль» of finishes/trims.js); returns the strip. Type: ledline
 * @property {(text:string)=>object[]} findProf  library sections by a part of the name: the text typed in the command ПРОФИЛЬ (commands/element-commands.js). Type: trim
 * @property {(a,b)=>({back:number,slot:boolean}|null)} ceilEdge  the library profile that holds the edge a→b of a plasterboard sheet: `back` — how far over the sheet its body goes from the edge, mm, `slot` — open above the sheet (no board up to the slab); null — an ordinary edge. Read by building/slabs/ceilings.js (no perimeter track there). Type: trim
 * @property {(ceil)=>{p:{x:number,y:number},r:number}[]} ceilHoles  the round holes the elements of the type cut in a ceiling (the recessed spots drawn by a model: the sheet and the film are really cut in the 3D). Read by building/slabs/ceilings.js buildCeil3. Type: dev
 * @property {(e)=>({P:number,U:number,target:string,…}|null)} lvLoad  the low-voltage load the element carries (LED line: watts, volts, the supply it is fed from); read by blocks/electrical/power-supplies.js for the power supply selection and the low-voltage plan. Type: ledline
 * @property {(e)=>({units:any[],title:string,hw:any,kit?:any,plan?:any})} furn  the drawing model of a piece of furniture (units, title, hardware, kit, plan); read by furnModel in blocks/furniture/furniture-drawings.js. Types: casework, kisland
 * Behaviour of copies and project opening
 * @property {(n,except)=>string} mapOff   after mapEnt (move/copy/rotate/mirror): why the copy `n` cannot stand ('' = it can; an opening without a wall or on a taken place); `except` = Set of ids whose originals leave, or null for a copy. Read by core/entity-geometry.js (mapOffGroup → mapOff). Types: opening, door, window (the shared hostedOpening record)
 * @property {(pairs:Array<[any,any]>,leaving:Set|null)=>string[]} mapOffGroup  the same for the whole group of pairs [original, copy] judged by the final places together; returns the messages aligned with the pairs. The function itself is the grouping key (pairs with the same function go to one call); read by core/entity-geometry.js (mapOffGroup) and drafting/modify-commands.js. Types: opening, door, window
 * @property {(host,t:number,o:{w:number,h:number,sill:number})=>(number|null)} slot  the free place on the wall `host`: the centre along the wall nearest to the wished one t for an opening of the size o (null — it fits nowhere beside the others); read by the command of an opening (commands/commands.js, XT.door.slot; the function is openingSlot of opening-place.js). Types: door, window (the shared hostedOpening record)
 * @property {boolean} lazyDefaults       the panel fills in its defaults later (by the panel, not when the project is opened): app/migrate.js (settleDefaults) does not call `panel` for it on opening. Type: floorz
 * Properties and data
 * @property {(e)=>string} group          one-line description for the project browser
 * @property {(e)=>string} name           name of the element in the «Выбрано» line of the properties panel (default: TN[type])
 * @property {(e)=>string} panel          HTML of the properties panel (use xGroups / xRows from ui/forms.js)
 * @property {(e)=>string} panelAfter     HTML under the properties table (button rows): after «Параметры объекта…», before the issues
 * @property {(e)=>string} dialogPanel    HTML of the form in the object dialog when it differs from `panel` (default: panel)
 * @property {(e)=>'el'|'vt'} mepTab      tab of the engineering dialog opened by the button #bMEPopen (default: 'vt' when net === 'vt', else 'el')
 * @property {(e)=>Field[]} fields        simple fields for the generic properties table
 * @property {string[]} basic            keys of `fields` that the phone panel shows at once (the rest — under «Дополнительно»; a field may also carry `adv: true|false`); default: the first six and the plain sizes
 * @property {(e,k)=>any} get             value of a simple field (see `fields`) when it differs from e[k] (a default); undefined = read e[k]
 * @property {(e,k,raw)=>boolean} set    a simple field with its own rule (fieldSet asks the type first): true = handled here, the generic code does not write it
 * @property {(e)=>number} zMax           the highest axis height the element may be given (the underside of the slab over it minus its own half-height): the fields «Отметка …» are held under it
 * @property {(e,key,value)=>({lo?:number,hi?:number,why?:string,whyLo?:string}|null)} zLim the range of the typed value of the height field `key` (v59.164): the form and `fieldSet` hold the value inside it with a note in the log, the getter that draws it uses `heldZ` (building/slabs/z-limit.js); null — the field is not limited
 * @property {(e)=>({x0:number,y0:number,x1:number,y1:number}|Array<{x0:number,y0:number,x1:number,y1:number}>|null)} labelBox  the screen box(es) of the caption the element draws on the plan (px; the same text, font and point as the draw, via view2d captionBox); null or [] — no caption drawn now. The LED callouts (electrical/led-lines) keep off these boxes
 * @property {(e,path,value,old)=>void} onSet called after a form field changed (derived values, normalisation); `old` — the value of the field before the change
 * @property {(el,e,changed)=>void} bind     binds the controls of the panel after it was rendered (buttons, selects of its own)
 * @property {(e,action,el,button)=>void} action  buttons with data-xa="action" in the panel
 * @property {(e,row,ctx)=>any} specThumb  miniature of a specification row (ui/spec-thumbs.js): true — the object itself (build3 alone), false — nothing, { lib: id } — a model of the library, { sample: {k:'swatch', col, tile} } — a plate of a finish; undefined — the default rules; ctx = { first, primary } (primary: the row is the first row of every element it lists)
 * @property {(e)=>(null|{W:number,V:number,name:string})} elecLoad  a 230 V consumer that the element carries and that needs a socket next to it (furniture with SERVO-DRIVE: the power supply, 72 W); the electrical check «Нет розетки у мебели» reads it, the element is measured by its `dist`
 * @property {(e)=>(null|{p:{x:number,y:number},z:number})} wirePort  the point where a wire of the electrics joins the element (a LED strip: the feed point): a wire with `from` / `to` = the id of the element ends there, relinkWires moves its end after the point moves
 * @property {(e,p,tol)=>(null|{p:{x:number,y:number},z:number,d:number,set:object})} wireJoin  a wire ended at the body of the element joins the element itself: the nearest place of it to the point `p` within `tol` mm (a LED strip: its start / end / middle or a point by hand); `set` is what the command puts into the element (the feed), `d` the distance
 * @property {(e)=>number} groupLoad  the power the element takes from its group of the panel (`e.group`), W at 230 V: groupStats adds it to the group like a device (a LED strip: power of the strip over the efficiency of the power supply)
 * @property {(e,put)=>void} spec         specification rows: put(section, key, {name, u}, row => {row.q += …})
 * @property {(e,cat)=>[string,string,string|null]} ifc  IFC export: [class, predefined type, property set]
 * @property {(a,b)=>boolean} like      are two elements of this type «alike» for the tool «Копирование свойств» (default: the same `kind`; dim — always, pipe — the same family of systems)
 * @property {boolean} matchStyle        all properties of the type are one group «Стиль текста / размера» for «Копирование свойств»
 * @property {string[]} matchSkip         keys of the panel that «Копирование свойств» never copies for this type (links, a text that belongs to the object)
 * @property {(e)=>MatchItem[]} matchExtra  properties the panel shows by its own controls: [{k, l, g, put(dst)}] — put writes the property of e into dst
 * @property {(e)=>null|IfcSolid[]} ifcSolids  IFC export: the element as solids instead of the triangles of its mesh — { k:'disk', pts:[[x,y,z]], r, col } (a disk swept along a polyline), { k:'bar', a, b, w, h, col } (a rectangular bar between two points), { k:'ext', pts:[[x,y]], holes?, z0, depth, col } (a prism over a plan outline); null — use the mesh
 * Behaviour flags and hooks
 * @property {boolean} hosted             lives on a host element (e.host): moved/copied/deleted with it
 * @property {(e,w,L:number)=>void} hostFlip  the host wall `w` was flipped (flipWall of building/walls/walls.js: its ends swapped, the length `L` along the old axis): the element stays where it is in the room — the place along the wall becomes L − t, the side of the wall changes sign. Called by flipWall for every element with e.host = w.id. Types: door, window (the shared hostedOpening record), opening, wniche, dev
 * @property {string|((e)=>string)} net   engineering network for the network view ('el', 'water', …)
 * @property {string} topKind            the switch of «Потолок» in 3D that hides the element ('beam' — «Ригели»; the other kinds are decided by view3d/cutaway.js)
 * @property {boolean} struct             load-bearing structure
 * @property {boolean} anno               annotation (not part of the model)
 * @property {(e)=>string|null} needsAccess  why the element needs a revision hatch (blocks/building/structure/revision-hatches.js)
 * @property {(e)=>boolean} hasCabinet   the fixture has its own service cabinet, so a concealed one needs no hatch (a manifold node)
 * @property {(e)=>{poly:Point[],top:number}[]} surf  surfaces that things can be placed over (tables, counters): plan polygon and height of the top above the floor, mm (the height checks of pendant lights)
 * @property {(e)=>{p,z}[]} accessPoints  points a revision hatch must reach
 */

/** @type {Record<string, ElementType>} Registry of element types; each feature module adds its own: XT.track = {…}. */
export const XT = {};
/** Russian names of element types (project browser, properties); feature modules add their own: TN.glass = '…'. */
export const TN = {
  line: 'Отрезок',
  pline: 'Полилиния',
  circle: 'Круг',
  arc: 'Дуга',
  dim: 'Размер',
  text: 'Текст',
  wall: 'Стена',
  door: 'Дверь',
  window: 'Окно',
  slab: 'Перекрытие',
  inst: 'Объект',
  dev: 'Устройство',
  wire: 'Кабельная трасса',
  duct: 'Воздуховод',
  ceil: 'Потолок',
  trim: 'Переходный элемент',
  col: 'Колонна',
  beam: 'Ригель',
  gbody: 'Тело из ГКЛ (старое)',
  solid: 'Тело',
  reinf: 'Усиление',
  load: 'Нагрузка',
  pipe: 'Трубопровод',
  fix: 'Сантехприбор',
  note: 'Выноска',
  sect: 'Разрез',
  node: 'Узел'
};
/** Starting value of S.x of a new project; fv — version of the fonts of the drawing text: 2 = Montserrat by default (an older project has no fv and keeps IBM Plex Sans, see docFont). */
export function defaultX(fv = 2) {
  return {
    fv,
    ascale: 50,
    panel: { auto: true, mods: [], box: 0, head: { relay: true, surge: false, uzoF: true, meter: false } },
    coll: {
      auto: true,
      outs: { hvs: [], gvs: [] },
      ex: { valves: true, filter: true, reducer: true, meter: true, aquastop: false }
    },
    clip: null,
    cut: { mode: 'off', h: 400 },
    top: {},
    screed: 60
  };
}
export const NV = {
  on: false,
  f: { el: true, low: true, hvs: true, gvs: true, k: true, ot: true, vt: true, str: true }
};
export const NVN = {
  el: ['Электрика', '#c97cf0'],
  low: ['Слаботочка', '#62c7f0'],
  hvs: ['ХВС', '#4a8ef0'],
  gvs: ['ГВС', '#e8584f'],
  k: ['Канализация', '#a08060'],
  ot: ['Отопление', '#d36ac9'],
  vt: ['Вентиляция', '#5b8def'],
  str: ['Усиления', '#e07a5f']
};
