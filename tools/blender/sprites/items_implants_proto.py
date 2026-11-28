"""Scratch variants for the heart and spine (not committed)."""
import math
from .items_implants import HEART, HEART_D, BODY, BODY_D, EYE

H = (0.7071, -0.7071)   # across the screen
D = (0.7071, 0.7071)    # toward the viewer


def pt(h, d, z):
    return (H[0] * h + D[0] * d, H[1] * h + D[1] * d, z)


def heart_a(q):
    """Anatomical: a tilted body, apex down-left, a dark atrium, thick vessels on top."""
    x, y, z = pt(0.0, 0.0, 0.17); q.blob(x, y, z, (0.11, 0.11, 0.13), HEART, tilt=(0.25, 0.25))
    x, y, z = pt(-0.06, 0.02, 0.07); q.blob(x, y, z, (0.065, 0.065, 0.07), HEART)
    x, y, z = pt(0.08, -0.03, 0.24); q.blob(x, y, z, (0.06, 0.06, 0.065), HEART_D)
    x, y, z = pt(0.0, 0.0, 0.15); q.blob(x, y, z, (0.112, 0.112, 0.016), q.lit, tilt=(0.25, 0.25))
    arch = [pt(-0.01, -0.01, 0.26), pt(-0.01, -0.01, 0.36), pt(0.04, -0.02, 0.41), pt(0.1, -0.03, 0.38), pt(0.12, -0.03, 0.31)]
    for a, b in zip(arch, arch[1:]):
        q.tube(a, b, 0.036, q.joint)
    q.tube(pt(-0.06, 0.02, 0.24), pt(-0.09, 0.03, 0.34), 0.03, HEART_D)
    q.tube(pt(0.06, -0.06, 0.28), pt(0.065, -0.07, 0.36), 0.024, BODY_D)


def heart_b(q):
    """Pump: a red heart in a gunmetal cradle, a white cap on top with two pipes, a lit core light."""
    for s in (1, -1):
        x, y, z = pt(0.05 * s, 0.0, 0.2); q.blob(x, y, z, (0.08, 0.08, 0.085), HEART)
    q.blob(0.0, 0.0, 0.13, (0.085, 0.085, 0.12), HEART)
    q.blob(0.0, 0.0, 0.16, (0.098, 0.098, 0.022), BODY)
    q.blob(0.0, 0.0, 0.1, (0.07, 0.07, 0.018), BODY)
    x, y, z = pt(0.0, 0.085, 0.16); q.ball(x, y, z - 0.02, 0.022, q.lit)
    q.disc(0.0, 0.0, 0.27, 0.06, 0.03, q.joint, top=EYE)
    q.tube(pt(-0.03, 0.0, 0.29), pt(-0.03, 0.0, 0.36), 0.022, q.joint)
    q.tube(pt(0.03, 0.0, 0.29), pt(0.05, 0.0, 0.34), 0.018, q.joint)


def heart_c(q):
    """Organ only: a plump, slightly tilted red heart with a darker side, short white stubs, a lit seam."""
    x, y, z = pt(0.0, 0.0, 0.16); q.blob(x, y, z, (0.12, 0.1, 0.14), HEART, tilt=(0.3, 0.3))
    x, y, z = pt(0.07, -0.02, 0.2); q.blob(x, y, z, (0.07, 0.08, 0.1), HEART_D, tilt=(0.3, 0.3))
    x, y, z = pt(0.0, 0.0, 0.17); q.blob(x, y, z, (0.124, 0.104, 0.014), q.lit, tilt=(0.3, 0.3))
    q.tube(pt(-0.02, 0.0, 0.27), pt(-0.02, 0.0, 0.35), 0.034, q.joint)
    q.tube(pt(-0.02, 0.0, 0.35), pt(0.04, 0.0, 0.37), 0.032, q.joint)
    q.tube(pt(0.04, 0.0, 0.37), pt(0.08, 0.0, 0.33), 0.03, q.joint)
    q.tube(pt(-0.07, 0.0, 0.25), pt(-0.09, 0.0, 0.32), 0.022, q.joint)


def spine_a(q):
    """Standing up: seven vertebrae stacked in a gentle S, wings across, lit discs between."""
    for i in range(7):
        z = 0.02 + i * 0.062; s = 1.0 - i * 0.05; h = 0.03 * math.sin(i * 0.9)
        x, y, _ = pt(h, 0.0, 0)
        q.disc(x, y, z, 0.05 * s, 0.04, q.joint, top=EYE)
        q.box(x, y, z + 0.008, (0.02, 0.17 * s, 0.022), q.joint, rz=-math.pi / 4 + math.pi / 2, bevel=0.004)
        bx, by, _ = pt(h, -0.07 * s, 0)
        q.tube((x, y, z + 0.02), (bx, by, z + 0.0), 0.014, q.joint)
        if i < 6:
            q.disc(x, y, z + 0.04, 0.04 * s, 0.022, q.lit)


def spine_b(q):
    """Lying across the screen, straight: vertebrae with upright spikes, wings toward the viewer, a lit cable alongside."""
    for i in range(7):
        h = (i - 3) * 0.072; s = 1.0 - abs(i - 2) * 0.04
        a, b = pt(h - 0.022, 0, 0.045), pt(h + 0.022, 0, 0.045)
        q.tube(a, b, 0.045 * s, q.joint, cap=EYE)
        x, y, _ = pt(h, 0, 0)
        q.box(x, y, 0.035, (0.022, 0.19 * s, 0.02), q.joint, rz=math.pi / 4, bevel=0.004)
        q.tube(pt(h, 0, 0.08), pt(h, 0, 0.14 * s), 0.016, q.joint)
        if i < 6:
            q.tube(pt(h + 0.024, 0, 0.045), pt(h + 0.048, 0, 0.045), 0.033, BODY_D)
    q.tube(pt(-0.24, 0.06, 0.02), pt(0.24, 0.06, 0.02), 0.012, q.lit)


def spine_c(q):
    """Standing up in profile: an S column, spikes pointing to the side so the comb shows, a lit cable down the front."""
    pts = []
    for i in range(8):
        z = 0.02 + i * 0.054; s = 1.0 - i * 0.045; h = 0.035 * math.sin(i * 0.8)
        pts.append((h, z, s))
        x, y, _ = pt(h, 0, 0)
        q.disc(x, y, z, 0.045 * s, 0.036, q.joint, top=EYE)
        q.tube(pt(h - 0.03, 0, z + 0.02), pt(h - 0.1 * s, 0, z - 0.005), 0.015, q.joint)
        if i < 7:
            q.disc(x, y, z + 0.036, 0.035 * s, 0.018, BODY_D)
    for (h0, z0, _), (h1, z1, _) in zip(pts, pts[1:]):
        q.tube(pt(h0 + 0.05, 0.02, z0 + 0.02), pt(h1 + 0.05, 0.02, z1 + 0.02), 0.011, q.lit)


def heart_d(q):
    """Like the anatomical-heart emoji: a big tilted red body, a darker atrium, a thick red aortic arch and blue veins."""
    x, y, z = pt(0.0, 0.0, 0.17); q.blob(x, y, z, (0.13, 0.12, 0.15), HEART, tilt=(0.3, 0.3))
    x, y, z = pt(-0.07, 0.03, 0.07); q.blob(x, y, z, (0.07, 0.07, 0.07), HEART)
    x, y, z = pt(0.09, -0.02, 0.26); q.blob(x, y, z, (0.065, 0.06, 0.07), HEART_D)
    x, y, z = pt(0.0, 0.0, 0.15); q.blob(x, y, z, (0.132, 0.122, 0.016), q.lit, tilt=(0.3, 0.3))
    arch = [pt(-0.02, -0.01, 0.28), pt(-0.03, -0.01, 0.37), pt(0.01, -0.02, 0.42), pt(0.06, -0.03, 0.4), pt(0.07, -0.03, 0.33)]
    for a, b in zip(arch, arch[1:]):
        q.tube(a, b, 0.038, "medRed")
    q.tube(pt(-0.02, -0.01, 0.27), pt(-0.02, -0.01, 0.3), 0.042, q.joint)
    q.tube(pt(0.1, -0.04, 0.3), pt(0.11, -0.05, 0.4), 0.03, "imVein")
    q.tube(pt(-0.09, 0.0, 0.25), pt(-0.12, 0.0, 0.33), 0.028, "imVein")
    q.tube(pt(-0.12, 0.0, 0.33), pt(-0.15, 0.0, 0.33), 0.026, "imVein")


def spine_d(q):
    """Standing up, bigger: eight vertebrae in an S across the screen, wide wings, spikes back, thin lit discs."""
    for i in range(8):
        z = 0.02 + i * 0.06; s = 1.05 - i * 0.05; h = 0.045 * math.sin(i * 0.75 - 0.4)
        x, y, _ = pt(h, 0.0, 0)
        q.disc(x, y, z, 0.055 * s, 0.042, q.joint, top=EYE)
        q.box(x, y, z + 0.01, (0.022, 0.2 * s, 0.022), q.joint, rz=math.pi / 4, bevel=0.004)
        q.tube(pt(h, -0.03, z + 0.03), pt(h, -0.09 * s, z + 0.005), 0.016, q.joint)
        if i < 7:
            q.disc(x, y, z + 0.042, 0.045 * s, 0.018, q.lit)
