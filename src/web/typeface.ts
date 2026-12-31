// The Japanese typeface is cut into 120 files, and the rules that name them are several times the
// rest of the stylesheet. A page does not wait for them: they load beside it, and a Japanese title
// is in the device's typeface until then, as it is until the file for its characters arrives.
import("@fontsource-variable/noto-sans-jp/wght.css").catch(() => {
  // The device's typeface stays.
});
