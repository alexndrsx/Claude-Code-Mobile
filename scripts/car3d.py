"""Low-poly Falcon ute, rendered from the scene's own camera.

The hand-drawn turntables kept getting the tray's foreshortening wrong because
nothing forced one cell to agree with the next.  Geometry can't disagree with
itself, so the car is built once here as a mesh in metres and every heading is
the same mesh seen from the same camera.

The camera is not invented: it is the one already measured off the artwork's
cones (horizon 0.4134, eye height 1.438 m, focal 1.3821 scene-heights), so a
sprite rendered here drops onto the pan at the right size with no fudging.

Nothing is anti-aliased and every face lands on a fixed per-material ramp, so
the output is flat-colour pixel art rather than a downsampled 3D render.
"""

import math

import numpy as np

# --- everything tunable ----------------------------------------------------

CFG = {
    # the scene's camera, measured off the cones in the artwork
    "camera": {
        "focal": 1.3821,        # scene-heights
        "height": 1.438,        # metres above the pan
        "sceneH": 941,          # artwork height in px
        "refDepth": 9.0,        # the lap's nearest point, so nothing is ever upscaled
    },
    # sunset sun, taken from where it sits in sky.png (x 465, y 249 of 1672x941)
    "sun": {"azimuth": -15.9, "elevation": 6.1},
    "light": {
        "ambient": 0.24,
        "sky": 0.42,            # cool light from the dome
        "bounce": 0.16,         # warm light kicked back off the wet pan
        "sun": 0.95,            # the backlight that rims the edges
        "sunPower": 2.6,        # tighter falloff keeps the rim narrow
        "aoFloor": 0.52,        # how dark it gets right down at the pan
        "aoSpan": 0.45,         # metres over which that shading lifts
    },
    "body": {
        "length": 5.00,
        "width": 1.86,
        "roof": 1.45,
        "wheelbase": 3.10,
        "track": 1.58,
    },
    "wheel": {
        "radius": 0.345,
        "width": 0.235,
        "rim": 0.205,
        "spokes": 5,
        "segments": 16,
    },
}

RAD = math.pi / 180.0


# --- palette ---------------------------------------------------------------
# Ramps sampled off the original car.png: a charcoal ute against a low sun, so
# most of it is near-black and the top of every ramp is warm rim light.

# Each ramp is written as ten anchor colours and then resampled to this many
# steps. The dither picks between neighbouring steps, so anchors alone leave
# too big a jump between them and the shading reads as grain rather than tone.
RAMP_STEPS = 22


def _ramp(*hexes):
    base = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in hexes], dtype=float)
    t = np.linspace(0, len(base) - 1, RAMP_STEPS)
    lo = np.floor(t).astype(int)
    hi = np.minimum(lo + 1, len(base) - 1)
    f = (t - lo)[:, None]
    return np.round(base[lo] * (1 - f) + base[hi] * f)


RAMPS = {
    "tread":  _ramp("#070708", "#0b0b0d", "#101013", "#161619", "#1d1d22",
                    "#26262d", "#35353d", "#504a53", "#786a60", "#a89078"),
    "body":   _ramp("#0b0a0e", "#151419", "#201f26", "#2e2d34", "#403e45",
                    "#585560", "#7c7069", "#ab8d76", "#e2c39b", "#f8f0e0"),
    "roof":   _ramp("#0c0c13", "#16161e", "#22222c", "#31313d", "#454451",
                    "#5f5e69", "#847770", "#b5947c", "#e8c9a1", "#f8f0e4"),
    "glass":  _ramp("#08090e", "#0e1016", "#161a22", "#222a35", "#36404d",
                    "#525f6b", "#7d8a94", "#b3bcc2", "#e6dfd2", "#f8f0e0"),
    "tyre":   _ramp("#050506", "#08080a", "#0c0c0f", "#111114", "#17171b",
                    "#1f1f25", "#2c2c33", "#454049", "#6b6058", "#9c8570"),
    "rim":    _ramp("#0f0f14", "#1a1a21", "#2a2a33", "#414149", "#5c5c64",
                    "#7e7e85", "#a3a19f", "#c8c3b8", "#e8ddc8", "#f8f0e0"),
    "arch":   _ramp("#040406", "#070709", "#0a0a0d", "#0e0e12", "#131318",
                    "#191920", "#212129", "#2b2b33", "#3a3740", "#4d4650"),
    "under":  _ramp("#030304", "#050507", "#08080a", "#0b0b0e", "#0f0f13",
                    "#141419", "#1a1a20", "#222229", "#2c2b33", "#3a3740"),
    "chrome": _ramp("#14141a", "#23232b", "#3a3a43", "#57575f", "#76767d",
                    "#96969b", "#b8b6b2", "#d8d2c6", "#f0e6d2", "#fff8ec"),
    "lamp":   _ramp("#2b2016", "#3a2b1c", "#4d3922", "#654a2b", "#816036",
                    "#a07945", "#bd9459", "#d6b075", "#eccf9c", "#f8e8c4"),
    "cone":   _ramp("#4a1a0b", "#5f2410", "#782f15", "#943c1a", "#b04a20",
                    "#c85c27", "#dc7433", "#ec9147", "#f6b571", "#fcd9a4"),
    "band":   _ramp("#38342e", "#4a453d", "#5e584e", "#756d61", "#8d8476",
                    "#a69c8c", "#c0b5a3", "#d8ceba", "#eee5d3", "#fdf6e6"),
    "tail":   _ramp("#1c0507", "#280809", "#360b0c", "#480f10", "#5d1415",
                    "#761b1a", "#912622", "#ad3a2c", "#c85e42", "#e08d63"),
}


# --- mesh ------------------------------------------------------------------

class Mesh:
    """Vertices in metres, faces as index loops with a material name."""

    def __init__(self):
        self.verts = []
        self.faces = []

    def add(self, xyz):
        self.verts.append(xyz)
        return len(self.verts) - 1

    def ring(self, pts):
        return [self.add(p) for p in pts]

    def face(self, idx, mat, double=False):
        if len(idx) >= 3:
            self.faces.append((list(idx), mat, double))

    def orient(self, centre, first=0):
        """Flip faces added since `first` so their normals point away from `centre`.

        The shell's loft winds itself correctly, but the wheels and the trim
        boxes are easy to write inside-out, and a back-facing quad simply
        vanishes.  For a shape that is star-shaped about `centre` — which a
        wheel and a box both are — pointing outward is unambiguous.
        """
        centre = np.asarray(centre, dtype=float)
        v = np.array(self.verts, dtype=float)
        for k in range(first, len(self.faces)):
            idx, mat, double = self.faces[k]
            q = v[idx]
            n = np.cross(q[1] - q[0], q[2] - q[0])
            if np.dot(n, q.mean(axis=0) - centre) < 0:
                self.faces[k] = (list(reversed(idx)), mat, double)

    def arrays(self):
        return np.array(self.verts, dtype=float), self.faces


def _lerp_profile(keys, x):
    """Linear interpolation through a table keyed on x (descending)."""
    if x >= keys[0][0]:
        return keys[0][1:]
    if x <= keys[-1][0]:
        return keys[-1][1:]
    for (xa, *a), (xb, *b) in zip(keys, keys[1:]):
        if xb <= x <= xa:
            t = 0.0 if xa == xb else (xa - x) / (xa - xb)
            return [pa + (pb - pa) * t for pa, pb in zip(a, b)]
    return keys[-1][1:]


# The body is a run of cross-sections.  Each one is (x, side half-width,
# top-plane half-width, top height): a flat vertical flank, a chamfered
# shoulder and a flat deck, which is what gives the sprite a hard highlight
# line down its length instead of the melted look a rounded loft produces.
BODY_KEYS = [
    (2.500, 0.790, 0.700, 0.858),   # bumper face
    (2.468, 0.868, 0.792, 0.906),
    (2.392, 0.906, 0.834, 0.942),   # bonnet leading edge
    (2.100, 0.925, 0.845, 0.966),
    (1.720, 0.930, 0.860, 0.978),   # front guard
    (1.140, 0.930, 0.865, 0.995),   # cowl
    (1.060, 0.930, 0.870, 1.000),
    (0.300, 0.930, 0.895, 1.010),   # door
    (-0.720, 0.930, 0.895, 1.010),  # back of the cab
    (-0.840, 0.930, 0.905, 1.075),  # tray front rail
    (-1.550, 0.930, 0.905, 1.080),
    (-2.200, 0.925, 0.900, 1.072),  # tray rear
    (-2.404, 0.892, 0.822, 0.995),  # tailgate
    (-2.500, 0.800, 0.710, 0.880),
]

# The cab, above the waist.  Steep top planes come out as glass automatically,
# so the windscreen and rear window fall out of the rake rather than being
# placed by hand.
CAB_KEYS = [
    (1.100, 0.815, 0.760, 1.030),   # windscreen base, at the cowl
    (0.900, 0.808, 0.755, 1.140),
    (0.640, 0.800, 0.750, 1.300),
    (0.400, 0.795, 0.762, 1.400),
    (0.220, 0.790, 0.775, 1.445),   # roof front
    (-0.300, 0.790, 0.775, 1.450),  # roof rear
    (-0.470, 0.795, 0.760, 1.400),
    (-0.640, 0.805, 0.750, 1.230),
    (-0.760, 0.815, 0.760, 1.040),  # back of the cab
]

WAIST_Z = 1.005
AXLES = (1.55, -1.55)
ROCKER_Z = 0.305
ARCH_R = 0.415          # wheel arch opening, struck from the rocker line
TUB_FRONT, TUB_BACK = -0.895, -2.270
TUB_WALL = 0.105
TUB_FLOOR = 0.760


def floor_z(x):
    """Underbody height — a circular opening over each axle is the wheel arch."""
    z = ROCKER_Z
    for ax in AXLES:
        t = abs(x - ax)
        if t < ARCH_R:
            z = max(z, ROCKER_Z + math.sqrt(ARCH_R * ARCH_R - t * t))
    return z


def tub_open(x):
    """0 outside the tray, 1 inside it, ramped over the tray's end walls."""
    if x > TUB_FRONT:
        return max(0.0, 1.0 - (x - TUB_FRONT) / 0.05)
    if x < TUB_BACK:
        return max(0.0, 1.0 - (TUB_BACK - x) / 0.05)
    return 1.0


def body_section(x):
    """A full cross-section: outer shell plus, inside the tray, its interior.

    Point count never changes, so consecutive sections loft straight into
    quads.  Outside the tray the interior points collapse onto the centreline
    and the same ring seals the deck over the bonnet and the cab.
    """
    w, wt, z1 = _lerp_profile(BODY_KEYS, x)
    z0 = floor_z(x)
    shoulder = min(0.085, (z1 - z0) * 0.24)
    flare = min(0.15, (z1 - z0) * 0.3)

    right = [
        (0.0, z0),                      # underbody centre
        (w * 0.80, z0),                 # underbody
        (w - 0.055, z0 + 0.025),        # rocker
        (w, z0 + flare),                # bottom of the flank
        (w, z1 - shoulder),             # top of the flank
        (wt, z1),                       # chamfered shoulder
    ]
    t = tub_open(x)
    wi = max(0.0, wt - TUB_WALL) * t
    zf = z1 + (TUB_FLOOR - z1) * t
    inner = [(wi, z1), (wi, zf), (0.0, zf), (-wi, zf), (-wi, z1)]
    left = [(-y, z) for (y, z) in reversed(right[1:])]

    mats = ["under", "under", "body", "body", "body",       # underbody up the flank
            "body", "arch", "body", "body", "arch", "body",  # deck and tray interior
            "body", "body", "body", "under", "under"]
    return right + inner + left, mats


def cab_section(x):
    """The cab shell above the waist: an open arc from the waist over the roof."""
    w, wt, z1 = _lerp_profile(CAB_KEYS, x)
    shoulder = min(0.07, max(0.012, (z1 - WAIST_Z) * 0.30))
    right = [
        (w, WAIST_Z),
        (w, min(z1 - shoulder, WAIST_Z + 0.055)),   # painted rail under the glass
        (w, z1 - shoulder),
        (wt, z1),
        (0.0, z1),
    ]
    return right + [(-y, z) for (y, z) in reversed(right[:-1])]


def _xs(a, b, coarse=0.15, fine=0.05):
    """Sample x from a to b, tighter where the arches and tray walls bend."""
    marks = sorted({a, b, TUB_FRONT, TUB_FRONT + 0.05, TUB_BACK, TUB_BACK - 0.05}
                   | {ax + d * ARCH_R for ax in AXLES
                      for d in (-1, -0.75, -0.4, 0.0, 0.4, 0.75, 1)}
                   | {k[0] for k in BODY_KEYS}, reverse=True)
    marks = [m for m in marks if b - 1e-9 <= m <= a + 1e-9]
    out = []
    for m0, m1 in zip(marks, marks[1:]):
        near = (any(abs(m0 - ax) < ARCH_R + 0.1 for ax in AXLES)
                or TUB_BACK - 0.2 < m0 < TUB_FRONT + 0.2)
        n = max(1, int(math.ceil((m0 - m1) / (fine if near else coarse))))
        out += [m0 + (m1 - m0) * i / n for i in range(n)]
    out.append(marks[-1])
    return out
# --- parts -----------------------------------------------------------------

class Part:
    """A mesh plus where it sits: wheels get their own steer and spin."""

    def __init__(self, verts, faces, offset=(0, 0, 0), steer=0.0, spin=0.0, flip=False):
        self.verts = np.asarray(verts, dtype=float)
        self.faces = faces
        self.offset = np.asarray(offset, dtype=float)
        self.steer = steer
        self.spin = spin
        self.flip = flip

    def placed(self):
        v = self.verts
        if self.spin:
            c, s = math.cos(self.spin), math.sin(self.spin)
            v = np.column_stack([v[:, 0] * c - v[:, 2] * s, v[:, 1], v[:, 0] * s + v[:, 2] * c])
        if self.flip:
            v = np.column_stack([v[:, 0], -v[:, 1], v[:, 2]])
        if self.steer:
            c, s = math.cos(self.steer), math.sin(self.steer)
            v = np.column_stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2]])
        return v + self.offset


def build_shell():
    """Body, tray interior and cab as one lofted shell."""
    m = Mesh()
    rings, mats = [], None
    for x in _xs(2.50, -2.50):
        pts, mats = body_section(x)
        rings.append(m.ring([(x, y, z) for (y, z) in pts]))
    for a, b in zip(rings, rings[1:]):
        n = len(a)
        for i in range(n):
            j = (i + 1) % n
            if a[i] == a[j] and b[i] == b[j]:
                continue
            m.face([a[i], a[j], b[j], b[i]], mats[i])
    m.face(list(reversed(rings[0])), "body")     # nose cap
    m.face(list(rings[-1]), "body")              # tail cap

    verts = m.verts
    cab = [m.ring([(x, y, z) for (y, z) in cab_section(x)])
           for x in _xs(CAB_KEYS[0][0], CAB_KEYS[-1][0], coarse=0.075, fine=0.055)]
    rail = {0, len(cab[0]) - 2}
    pillar = {2, len(cab[0]) - 4}
    for a, b in zip(cab, cab[1:]):
        for i in range(len(a) - 1):
            quad = [a[i], a[i + 1], b[i + 1], b[i]]
            if i in rail or i in pillar:
                mat = "body"                     # waist rail and roof drip rail
            elif i in (1, len(a) - 3):
                mat = "glass"                    # side glass
            else:
                # a steep deck panel is a screen, a flat one is the roof
                p0, p1, p2 = (np.array(verts[k]) for k in quad[:3])
                nz = np.cross(p1 - p0, p2 - p0)
                nz = abs(nz[2]) / (np.linalg.norm(nz) + 1e-12)
                mat = "roof" if nz > 0.70 else "glass"
            m.face(quad, mat)
    m.face(list(reversed(cab[0])), "glass")      # windscreen cap
    m.face(list(cab[-1]), "glass")               # rear window cap
    return m


def build_wheel():
    """A wheel in its own space: axle on y, spin about it."""
    w = CFG["wheel"]
    radius, width, rim = w["radius"], w["width"], w["rim"]
    spokes, seg = w["spokes"], w["segments"]
    hw, dish = width / 2, 0.035
    m = Mesh()
    dish_walls = []

    def at(a, r, y):
        return m.add((r * math.cos(a), y, r * math.sin(a)))

    for i in range(seg):
        a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        m.face([at(a0, radius, hw), at(a1, radius, hw),
                at(a1, radius, -hw), at(a0, radius, -hw)],
               "tread" if i % 2 else "tyre")     # blocks so the tread reads as turning
        m.face([at(a0, radius, hw), at(a1, radius, hw),
                at(a1, rim, hw), at(a0, rim, hw)], "tyre")
        m.face([at(a0, rim, -hw), at(a1, rim, -hw),
                at(a1, radius, -hw), at(a0, radius, -hw)], "tyre")
        dish_walls.append(len(m.faces))
        m.face([at(a0, rim, hw), at(a1, rim, hw),
                at(a1, rim, hw - dish), at(a0, rim, hw - dish)], "rim", double=True)
        dish_walls.append(len(m.faces))
        m.face([at(a0, rim, -hw + dish), at(a1, rim, -hw + dish),
                at(a1, rim, -hw), at(a0, rim, -hw)], "rim", double=True)

    for side, sy in ((1, hw - dish), (-1, -hw + dish)):
        hub = m.add((0.0, sy, 0.0))
        for i in range(spokes * 2):
            a0 = 2 * math.pi * i / (spokes * 2)
            a1 = 2 * math.pi * (i + 1) / (spokes * 2)
            m.face([hub, at(a0, rim, sy), at(a1, rim, sy)],
                   "rim" if i % 2 else "tyre")
    m.orient((0.0, 0.0, 0.0))
    for k in dish_walls:                      # the dish is a recess, seen from inside
        idx, mat, _ = m.faces[k]
        m.faces[k] = (idx, mat, True)
    return m


def build_cone(height=0.75, base=0.170, tip=0.022, flange=0.170, sides=14):
    """A witch's hat. It is a solid of revolution, so one sprite serves every
    position on the pan — only its size changes with depth."""
    m = Mesh()
    bands = [(0.000, flange * 1.55, "cone"), (0.028, flange * 1.55, "cone"),
             (0.030, base, "cone"), (0.395, base * 0.545, "cone"),
             (0.400, base * 0.540, "band"), (0.520, base * 0.415, "band"),
             (0.525, base * 0.410, "cone"), (height, tip, "cone")]
    rings = [m.ring([(r * math.cos(2 * math.pi * i / sides), r * math.sin(2 * math.pi * i / sides), z)
                     for i in range(sides)]) for z, r, _ in bands]
    for (a, b), (_, _, mat) in zip(zip(rings, rings[1:]), bands[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            m.face([a[i], a[j], b[j], b[i]], mat)
    m.face(list(rings[-1]), "cone")
    m.orient((0.0, 0.0, height * 0.35))
    m.face(list(reversed(rings[0])), "under")      # never seen, closes the solid
    return m


def _box(m, x0, x1, y0, y1, z0, z1, mat):
    first = len(m.faces)
    v = {}
    for xi, x in ((0, x0), (1, x1)):
        for yi, y in ((0, y0), (1, y1)):
            for zi, z in ((0, z0), (1, z1)):
                v[(xi, yi, zi)] = m.add((x, y, z))
    for f in (((0, 0, 0), (0, 1, 0), (0, 1, 1), (0, 0, 1)),
              ((1, 0, 0), (1, 0, 1), (1, 1, 1), (1, 1, 0)),
              ((0, 0, 0), (0, 0, 1), (1, 0, 1), (1, 0, 0)),
              ((0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)),
              ((0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)),
              ((0, 0, 1), (0, 1, 1), (1, 1, 1), (1, 0, 1))):
        m.face([v[i] for i in f], mat)
    m.orient(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), first)


def _plate(m, x, y0, y1, z0, z1, mat):
    """A flat panel on the nose or tail cap — lamps sit on the bodywork, not in it."""
    m.face([m.add((x, y0, z0)), m.add((x, y1, z0)),
            m.add((x, y1, z1)), m.add((x, y0, z1))], mat, double=True)


def build_trim():
    """Lamps, grille and mirrors — the details that name the silhouette."""
    m = Mesh()
    nose, tail = 2.503, -2.503
    for sy in (1, -1):
        _plate(m, nose, sy * 0.300, sy * 0.690, 0.714, 0.812, "lamp")
        _plate(m, tail, sy * 0.300, sy * 0.720, 0.690, 0.828, "tail")
        _box(m, 0.860, 0.995, sy * 0.855, sy * 1.035, 1.012, 1.118, "body")
    _plate(m, nose, -0.255, 0.255, 0.700, 0.808, "tyre")        # grille
    _plate(m, nose, -0.655, 0.655, 0.505, 0.625, "tyre")        # front valance
    _plate(m, tail, -0.670, 0.670, 0.505, 0.625, "tyre")
    return m
# --- camera, shading, rasteriser -------------------------------------------

CFG["tone"] = {"lo": 0.40, "hi": 1.35, "gamma": 0.75}


def sun_vector():
    az, el = CFG["sun"]["azimuth"] * RAD, CFG["sun"]["elevation"] * RAD
    return np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)])


def focal_px():
    return CFG["camera"]["focal"] * CFG["camera"]["sceneH"]


def to_world(v, heading, depth):
    """Car-local (x forward, y left, z up) to camera space (X right, Y up, Z in)."""
    c, s = math.cos(heading), math.sin(heading)
    return np.column_stack([
        v[:, 0] * s - v[:, 1] * c,
        v[:, 2] - CFG["camera"]["height"],
        v[:, 0] * c + v[:, 1] * s + depth,
    ])


def project(world, cx, cy):
    f = focal_px()
    invz = 1.0 / np.maximum(world[:, 2], 1e-3)
    return np.column_stack([cx + f * world[:, 0] * invz,
                            cy - f * world[:, 1] * invz,
                            invz])


# The artwork is dithered a pixel at a time rather than drawn in flat blocks,
# so a face shaded to one solid colour reads as vector art beside it. Breaking
# each face across the two ramp steps it falls between is what makes the car
# belong to the same picture.
#
# A 4x4 ordered matrix would be the textbook choice, but the sprite is drawn
# at roughly half size for most of the lap and nearest-neighbour sampling
# turns a regular threshold grid into a moire checkerboard. A noise tile has
# nothing to beat against, and it is closer to how the artwork dithers anyway.
# An ordered matrix would be the textbook choice, but the sprite is drawn at
# roughly half size for most of the lap and nearest-neighbour sampling turns a
# regular threshold grid into a moire checkerboard. Noise has nothing to beat
# against, and it is closer to how the artwork itself dithers.
DITHER = np.random.default_rng(20240824).random((128, 128))


def shade(normal, mat, height=1.0):
    """Flat shading, snapped to the material's ramp so the output stays flat art.

    Backlit: the sun sits in front of the camera, so most of the car is sky and
    bounce light and only the sunward edges take the warm key.  `height` is the
    face's height above the pan, which fakes the contact darkening under the
    sills and inside the arches.
    """
    L = CFG["light"]
    S = sun_vector()
    sun = max(0.0, float(np.dot(normal, S)))
    sky = 0.5 + 0.5 * normal[1]
    ao = L["aoFloor"] + (1.0 - L["aoFloor"]) * min(1.0, max(0.0, height) / L["aoSpan"])
    v = ao * (L["ambient"] + L["sky"] * sky + L["bounce"] * (1.0 - sky)
              + L["sun"] * sun ** L["sunPower"])
    ramp = RAMPS[mat]
    t = CFG["tone"]
    u = (v - t["lo"]) / (t["hi"] - t["lo"])
    pos = max(0.0, min(1.0, u)) ** t["gamma"] * (len(ramp) - 1)
    lo = int(math.floor(pos))
    hi = min(lo + 1, len(ramp) - 1)
    return ramp[lo], ramp[hi], pos - lo


def raster(tri, lo, hi, frac, rgb, zbuf):
    """One triangle, no anti-aliasing, painted through a 1/z buffer.

    Every pixel lands on one of two ramp steps; the ordered threshold decides
    which. Edges stay hard - this dithers the shading, never the silhouette.
    """
    H, W = zbuf.shape
    x0, y0, w0 = tri[0]
    x1, y1, w1 = tri[1]
    x2, y2, w2 = tri[2]
    minx = max(0, int(math.floor(min(x0, x1, x2))))
    maxx = min(W - 1, int(math.ceil(max(x0, x1, x2))))
    miny = max(0, int(math.floor(min(y0, y1, y2))))
    maxy = min(H - 1, int(math.ceil(max(y0, y1, y2))))
    if minx > maxx or miny > maxy:
        return
    det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(det) < 1e-9:
        return
    X = np.arange(minx, maxx + 1) + 0.5
    Y = (np.arange(miny, maxy + 1) + 0.5)[:, None]
    l0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / det
    l1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / det
    l2 = 1.0 - l0 - l1
    inside = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
    if not inside.any():
        return
    iz = l0 * w0 + l1 * w1 + l2 * w2
    view = zbuf[miny:maxy + 1, minx:maxx + 1]
    hit = inside & (iz > view)
    if not hit.any():
        return
    view[hit] = iz[hit]
    th = DITHER[np.ix_(np.arange(miny, maxy + 1) % 128, np.arange(minx, maxx + 1) % 128)]
    rgb[miny:maxy + 1, minx:maxx + 1][hit] = np.where((frac > th)[..., None], hi, lo)[hit]


def render(parts, heading, size, anchor, depth=None):
    """Rasterise every part at one heading into an RGBA array."""
    depth = depth if depth is not None else CFG["camera"]["refDepth"]
    W, H = size
    f = focal_px()
    cx = anchor[0]
    cy = anchor[1] - f * CFG["camera"]["height"] / depth
    rgb = np.zeros((H, W, 3), dtype=np.uint8)
    zbuf = np.zeros((H, W), dtype=float)

    for part in parts:
        local = part.placed()
        world = to_world(local, heading, depth)
        scr = project(world, cx, cy)
        for idx, mat, double in part.faces:
            p = world[idx]
            n = np.cross(p[1] - p[0], p[2] - p[0])
            ln = np.linalg.norm(n)
            if ln < 1e-12:
                continue
            n /= ln
            centre = p.mean(axis=0)
            facing = float(np.dot(n, centre))
            if facing > 0:
                if not double:
                    continue
                n = -n
            lo, hi, frac = shade(n, mat, float(local[idx, 2].mean()))
            s = scr[idx]
            for k in range(1, len(idx) - 1):
                raster((s[0], s[k], s[k + 1]), lo, hi, frac, rgb, zbuf)

    out = np.zeros((H, W, 4), dtype=np.uint8)
    out[..., :3] = rgb
    out[..., 3] = np.where(zbuf > 0, 255, 0)
    return out
