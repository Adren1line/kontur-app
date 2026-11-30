import { CMDS } from './commands.js';
import { TOOL_SVG } from '../../ui/toolbar.js';
import { CMDHELP, FLY, TT } from '../../ui/workspaces.js';

/**
 * commands/tools.js
 *
 * Tool catalog API: defineTools() registers command, icon, tooltip, help and flyout of a tool in one place.
 */




/**
 * Registers tools. Each tool is described once, next to the code that implements it:
 *
 *   defineTools({
 *     track: {
 *       command: { t: 'ТРЕК', m: mkTrack, a: ['track', 'трек'] }, // command-line name, factory, aliases
 *       title: 'Трековое освещение · ТРЕК',                        // toolbar tooltip
 *       icon: '<path d="…"/>',                                     // 20×20 SVG paths of the toolbar button
 *       help: 'Трек: точки трассы…',                               // help shown while the command runs
 *       fly: () => [[label, run], …]                               // optional flyout of the toolbar button
 *     }
 *   });
 *
 * Fills the shared tables CMDS (commands/commands.js), TOOL_SVG (ui/toolbar.js), TT / CMDHELP / FLY (ui/workspaces.js).
 * Which tools a workspace shows is configured in WS (ui/workspaces.js).
 */
export function defineTools(defs) {
  for (const [id, d] of Object.entries(defs)) {
    if (d.command) CMDS[id] = d.command;
    if (d.title) TT[id] = d.title;
    if (d.icon) TOOL_SVG[id] = d.icon;
    if (d.help) CMDHELP[id] = d.help;
    if (d.fly) FLY[id] = d.fly;
  }
}

