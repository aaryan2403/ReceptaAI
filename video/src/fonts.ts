// Inter (SIL Open Font License 1.1), bundled locally from @fontsource/inter.
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

for (const weight of ["400", "500", "600", "700", "800"]) {
  loadFont({ family: "Inter", url: staticFile(`fonts/Inter-${weight}.woff2`), weight });
}
