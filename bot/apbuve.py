"""Apbūves laukums no model.json (tāpat kā lapā un redaktorā): uzzīmētie apbūves kontūri, citādi mājas kontūra; plus terases ar ķeksi "ieskaitīt apbūvē"."""


def poly_area(p):
    if not p or len(p) < 3:
        return 0.0
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2e6


def apb_m2(m):
    a = m.get('apbuve')
    if a and isinstance(a[0], (list, tuple)) and a[0] and isinstance(a[0][0], (int, float)):
        a = [{'poly': a}]   # vecais formāts: viens poligons
    L = [e['poly'] for e in (a or []) if isinstance(e, dict) and len(e.get('poly') or []) > 2]
    W, D = m.get('W', 0) or 0, m.get('D', 0) or 0
    base = sum(poly_area(p) for p in L) if L else poly_area(m.get('poly') if len(m.get('poly') or []) > 2 else [[0, 0], [W, 0], [W, D], [0, D]])
    ter = sum(poly_area(t.get('poly')) for t in (m.get('terraces') or []) if t.get('apb'))
    return base + ter
