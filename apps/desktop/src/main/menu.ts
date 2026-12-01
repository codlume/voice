import { Menu, type MenuItemConstructorOptions } from "electron";

import type { ZoomStep } from "../shared/zoom.ts";
import { uiText } from "./ui-text.ts";

// The zoom roles would zoom whichever page has focus, for this launch only.
export function applicationMenuTemplate(
  zoom: (step: ZoomStep) => void,
  { development }: { development: boolean },
): MenuItemConstructorOptions[] {
  const developer: MenuItemConstructorOptions[] = development
    ? [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
      ]
    : [];
  return [
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "fileMenu" },
    { role: "editMenu" },
    {
      label: uiText("menuView"),
      submenu: [
        ...developer,
        {
          id: "zoom-reset",
          label: uiText("menuActualSize"),
          accelerator: "CmdOrCtrl+0",
          click: () => zoom("reset"),
        },
        {
          id: "zoom-in",
          label: uiText("menuZoomIn"),
          accelerator: "CmdOrCtrl+=",
          click: () => zoom("in"),
        },
        // Cmd+Shift+= types "+" on most layouts, which "=" does not match.
        {
          id: "zoom-in-plus",
          label: uiText("menuZoomIn"),
          accelerator: "CmdOrCtrl+Plus",
          visible: false,
          click: () => zoom("in"),
        },
        {
          id: "zoom-out",
          label: uiText("menuZoomOut"),
          accelerator: "CmdOrCtrl+-",
          click: () => zoom("out"),
        },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
  ];
}

export function createApplicationMenu(
  zoom: (step: ZoomStep) => void,
  options: { development: boolean },
): Menu {
  return Menu.buildFromTemplate(applicationMenuTemplate(zoom, options));
}
