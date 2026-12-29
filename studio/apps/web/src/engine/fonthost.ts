// Where Google's font files are asked for: Google itself in the editor, this machine's own font cache when the studio's engine runs
// on the render server (its browser can't reach the internet at all — the render service brings the fonts).
let base = "https://fonts.googleapis.com/";
export const setFontHost = (b: string) => { base = b; };
export const gfont = (q: string) => base + q;
