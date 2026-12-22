<p align="center">
  <img src="assets/holocraft.png" alt="" width="88" height="88">
</p>

<h1 align="center">HoloCraft</h1>

<p align="center">
  Turn a Litematica schematic or Bedrock structure into a hologram you can build against in Minecraft Bedrock.
</p>

<p align="center">
  <strong><a href="https://sagarchaulagai.github.io/holocraft/">Open HoloCraft</a></strong>
  ·
  <a href="https://sagarchaulagai.github.io/holocraft/wiki.html">Read the wiki</a>
  ·
  <a href="#conversion-api">Conversion API</a>
</p>

![The Pinewood cabin in HoloCraft’s 3D preview, with layer controls and pack settings](assets/preview.png)

HoloCraft reads `.litematic` and `.mcstructure` files in your browser and exports a `.holocraft.mcpack` resource pack. Your files stay on your device. The hologram shows where each block goes while you place the blocks yourself.

## Your first hologram

1. [Open HoloCraft](https://sagarchaulagai.github.io/holocraft/) in your browser. Try the **Pinewood cabin** example or choose **Import structure** to load your own build.
2. Drag to orbit and scroll to zoom. Right-click a block to inspect its layer. Keep **Cushion**, **Red**, and **HUD + item controls** selected for your first pack.
3. Choose **Export pack**. Open the downloaded `.holocraft.mcpack` file with Minecraft Bedrock and activate it under your world's **Resource Packs**.
4. Place a red cushion near your build site. Press **F10** or tap **Tools** to adjust the hologram. Swing a feather in empty air to hide or show it.

## Choose how to build

- **Classic** lets you see the entire structure, isolate one layer, or show everything up to a chosen height.
- **Smart Build** groups placements into steps. Preview the next step and check which materials you need before you start. This mode is experimental.
- Use **Separate packs** to switch between two to four builds on one red cushion. Download and activate every pack, with the first one above the others in the resource pack list.

## In-game controls

With **HUD + item controls** enabled, stand near the cushion and use the keyboard, touch buttons, or an item swing in empty air.

| Action | Control |
| --- | --- |
| Open tools | **F10** or **Tools** |
| View materials | **Tab** or **List** |
| Move forward or back one layer in Classic | Swing leather to advance. Sneak and swing to go back. |
| Rotate by 90° | Swing a copper ingot |
| Check block placement | Swing an iron ingot |

**Large builds** open in Single view automatically above 8,192 occupied blocks. With the default controls, one pack contains all layers of the build. Use leather to move between layers and paper to show them all. Placement checks cover the selected layer. Fixed placement exports only the visible selection.

A project can contain up to **65,536 occupied blocks** across all its structures. Each structure can span up to **128 blocks per axis**. See the [HoloCraft wiki](https://sagarchaulagai.github.io/holocraft/wiki.html) for texture packs, placement, Smart Build controls, and troubleshooting.

## Conversion API

Convert one `.litematic` or `.mcstructure` file into a `.holocraft.mcpack` with the same Classic, red cushion, HUD and item controls as the editor. Both APIs accept up to 16 MiB per structure.

### Browser

Import the [JavaScript module](https://sagarchaulagai.github.io/holocraft/api.js) from a web page. The conversion runs in a browser worker and keeps the file on the device.

```html
<input type="file" id="structure" accept=".litematic,.mcstructure">
<script type="module">
  import { convert } from "https://sagarchaulagai.github.io/holocraft/api.js";

  document.querySelector("#structure").onchange = async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const pack = await convert(file);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pack);
      link.download = pack.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (error) {
      alert(error.message);
    }
  };
</script>
```

### HTTP

GitHub Pages hosts the browser module. To receive HTTP uploads, run `npm start` from the repository root with Node.js 24.2 or later. No packages are required. The server listens on `127.0.0.1:3000` by default.

```sh
curl --fail --show-error -F "file=@house.litematic" http://127.0.0.1:3000/api/convert -o house.holocraft.mcpack
```

Use `curl.exe` in Windows PowerShell. For Bedrock files, replace `house.litematic` with `house.mcstructure`. The server processes the upload in memory and returns the pack as a binary attachment. See the [API reference](https://sagarchaulagai.github.io/holocraft/wiki.html#api) for raw uploads, limits and errors. Run `npm test` to check both formats.

## License

Copyright © 2026 Sagar Prasad Chaulagain. All rights reserved. See the [license](LICENSE) for permissions and restrictions.

HoloCraft is an unofficial project and is not affiliated with Mojang or Microsoft.
