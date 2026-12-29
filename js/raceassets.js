// Race art metadata, measured from each painting's visible pixels (not its padded 256-px cell).
// box = visible pixels inside the cell [x, y, w, h]; anchor = bottom-centre of the visible art, which sits exactly on the ground;
// renderScale turns cell pixels into world units; hitbox (world units, centred on the anchor) is smaller than the art on purpose.
// Regenerate with the measuring script if a sheet changes.
export const RACE_ASSETS = {
 "log": {
  "image": "c_jump",
  "cell": 0,
  "cols": 4,
  "box": [
   25,
   85,
   205,
   129
  ],
  "anchorX": 127.5,
  "anchorY": 214,
  "interaction": "jump",
  "renderScale": 0.2163,
  "height": 27.9,
  "hitbox": {
   "width": 31.9,
   "height": 22.3
  }
 },
 "boulder": {
  "image": "c_jump",
  "cell": 1,
  "cols": 4,
  "box": [
   28,
   71,
   199,
   143
  ],
  "anchorX": 127.5,
  "anchorY": 214,
  "interaction": "jump",
  "renderScale": 0.2601,
  "height": 37.2,
  "hitbox": {
   "width": 31.1,
   "height": 29.8
  }
 },
 "fence": {
  "image": "c_jump",
  "cell": 2,
  "cols": 4,
  "box": [
   23,
   94,
   208,
   120
  ],
  "anchorX": 127.0,
  "anchorY": 214,
  "interaction": "jump",
  "renderScale": 0.31,
  "height": 37.2,
  "hitbox": {
   "width": 45.1,
   "height": 31.6
  }
 },
 "crates": {
  "image": "c_jump",
  "cell": 4,
  "cols": 4,
  "box": [
   34,
   68,
   190,
   153
  ],
  "anchorX": 129.0,
  "anchorY": 221,
  "interaction": "jump",
  "renderScale": 0.3242,
  "height": 49.6,
  "hitbox": {
   "width": 43.1,
   "height": 42.2
  }
 },
 "barrel": {
  "image": "c_jump",
  "cell": 11,
  "cols": 4,
  "box": [
   46,
   73,
   166,
   144
  ],
  "anchorX": 129.0,
  "anchorY": 217,
  "interaction": "jump",
  "renderScale": 0.2799,
  "height": 40.3,
  "hitbox": {
   "width": 30.2,
   "height": 34.3
  }
 },
 "pumpkins": {
  "image": "c_jump",
  "cell": 13,
  "cols": 4,
  "box": [
   25,
   70,
   203,
   152
  ],
  "anchorX": 126.5,
  "anchorY": 222,
  "interaction": "jump",
  "renderScale": 0.2243,
  "height": 34.1,
  "hitbox": {
   "width": 29.6,
   "height": 25.6
  }
 },
 "fox": {
  "image": "c_jump",
  "cell": 8,
  "cols": 4,
  "box": [
   29,
   92,
   199,
   128
  ],
  "anchorX": 128.5,
  "anchorY": 220,
  "interaction": "jump",
  "renderScale": 0.218,
  "height": 27.9,
  "hitbox": {
   "width": 28.2,
   "height": 20.9
  }
 },
 "hanglog": {
  "image": "c_slide",
  "cell": 1,
  "cols": 4,
  "box": [
   27,
   75,
   204,
   141
  ],
  "anchorX": 129.0,
  "anchorY": 216,
  "interaction": "slide"
 },
 "spring": {
  "image": "c_traps",
  "cell": 10,
  "cols": 4,
  "box": [
   36,
   46,
   171,
   169
  ],
  "anchorX": 121.5,
  "anchorY": 215,
  "interaction": "platform",
  "renderScale": 0.3302,
  "height": 55.8,
  "hitbox": {
   "width": 33.9,
   "height": 27.9
  }
 }
};
