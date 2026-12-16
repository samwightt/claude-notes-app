import sharp from "sharp";

const circles = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#103060"/><stop offset="1" stop-color="#f0c040"/></linearGradient></defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <circle cx="200" cy="150" r="120" fill="#e03030"/>
  <rect x="450" y="300" width="300" height="250" fill="#20a050"/>
</svg>`;

const stripes = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <rect width="800" height="600" fill="#f0f0f0"/>
  <rect x="0" y="400" width="800" height="200" fill="#202020"/>
  <circle cx="650" cy="100" r="140" fill="#101010"/>
  <rect x="60" y="60" width="200" height="500" fill="#808080"/>
</svg>`;

export const renderCircles = () => sharp(Buffer.from(circles)).png().toBuffer();
export const renderStripes = () => sharp(Buffer.from(stripes)).png().toBuffer();

export async function resizedJpegCopy(original: Uint8Array) {
  return sharp(original).resize(320, 240).jpeg({ quality: 60 }).toBuffer();
}
